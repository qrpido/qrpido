'use strict';

/**
 * Carrito conversacional validado en servidor y creación de pre-órdenes trazables (GWA-04).
 * - Recalcula 100% de precios, subtotales y totales directamente desde Firestore (Directorio/{comercioId}/Inventario).
 * - Ignora cualquier cifra de precio, descuento o total propuesta por el modelo o el cliente.
 * - Valida disponibilidad de stock real SIN descontar inventario definitivo hasta confirmación operativa.
 */

const crypto = require('crypto');

async function validarCarritoContraCatalogo({ db, comercioId, itemsSolicitados }) {
  if (!Array.isArray(itemsSolicitados) || itemsSolicitados.length === 0) {
    return { ok: false, motivo: 'CARRITO_VACIO', itemsValidos: [], rechazos: [], subtotal: 0 };
  }

  // Agrupar cantidades por productoId para evitar bypass sumando ítems repetidos
  const cantidadesPorId = new Map();
  for (const item of itemsSolicitados) {
    const pid = String(item?.productoId || '').trim();
    const cant = Math.floor(Number(item?.cantidad || 0));
    if (!pid || pid.includes('/') || cant <= 0) continue;
    cantidadesPorId.set(pid, (cantidadesPorId.get(pid) || 0) + cant);
  }

  if (cantidadesPorId.size === 0) {
    return { ok: false, motivo: 'ITEMS_INVALIDOS', itemsValidos: [], rechazos: [], subtotal: 0 };
  }

  const itemsValidos = [];
  const rechazos = [];
  let subtotal = 0;

  for (const [productoId, cantidad] of cantidadesPorId.entries()) {
    const snap = await db
      .collection('Directorio')
      .doc(comercioId)
      .collection('Inventario')
      .doc(productoId)
      .get();

    if (!snap.exists) {
      rechazos.push({ productoId, cantidad, motivo: 'PRODUCTO_NO_EXISTE' });
      continue;
    }

    const p = snap.data() || {};
    if (p.activo === false) {
      rechazos.push({ productoId, cantidad, motivo: 'PRODUCTO_INACTIVO' });
      continue;
    }

    const precioOficial = Number(p.precio);
    const stockReal = Math.max(0, Number(p.stock || 0));

    if (!Number.isFinite(precioOficial) || precioOficial < 0) {
      rechazos.push({ productoId, cantidad, motivo: 'PRECIO_NO_CONFIGURADO' });
      continue;
    }

    if (stockReal < cantidad) {
      rechazos.push({
        productoId,
        nombre: String(p.nombre || productoId),
        cantidadSolicitada: cantidad,
        stockDisponible: stockReal,
        motivo: stockReal === 0 ? 'SIN_STOCK' : 'STOCK_INSUFICIENTE',
      });
      continue;
    }

    const subtotalLinea = Math.round(precioOficial * cantidad * 100) / 100;
    subtotal = Math.round((subtotal + subtotalLinea) * 100) / 100;

    itemsValidos.push({
      productoId,
      sku: String(p.sku || productoId),
      nombre: String(p.nombre || p.titulo || productoId),
      cantidad,
      precio_unitario_oficial: precioOficial,
      subtotal_oficial: subtotalLinea,
      moneda: p.moneda || 'COP',
    });
  }

  return {
    ok: itemsValidos.length > 0 && rechazos.length === 0,
    motivo: rechazos.length > 0 ? 'VALIDACION_PARCIAL_O_RECHAZADA' : null,
    itemsValidos,
    rechazos,
    subtotal,
  };
}

async function guardarCarritoBorrador({ db, conversacionId, comercioId, itemsValidos, ahoraMs = Date.now() }) {
  await db
    .collection('wa_conversaciones')
    .doc(conversacionId)
    .set(
      {
        comercioId,
        carrito_borrador: itemsValidos,
        actualizado_en_ms: ahoraMs,
      },
      { merge: true }
    );
}

async function crearPreordenServidor({
  db,
  comercioId,
  conversacionId,
  clienteWaId,
  itemsSolicitados,
  datosEntrega = {},
  ahoraMs = Date.now(),
}) {
  const validacion = await validarCarritoContraCatalogo({
    db,
    comercioId,
    itemsSolicitados,
  });

  if (!validacion.ok) {
    return {
      ok: false,
      motivo: validacion.motivo,
      rechazos: validacion.rechazos,
      itemsValidos: validacion.itemsValidos,
    };
  }

  // Leer costo de domicilio oficial desde Directorio/{comercioId}
  const comercioSnap = await db.collection('Directorio').doc(comercioId).get();
  const comercioData = comercioSnap.exists ? comercioSnap.data() || {} : {};
  const modalidad = datosEntrega?.modalidad === 'domicilio' ? 'domicilio' : 'recogida';
  const costoDomicilio =
    modalidad === 'domicilio' && Number.isFinite(Number(comercioData.costo_domicilio))
      ? Number(comercioData.costo_domicilio)
      : 0;

  const totalOficial = Math.round((validacion.subtotal + costoDomicilio) * 100) / 100;
  const preordenId = `PO-${comercioId.slice(0, 8)}-${ahoraMs}-${crypto.randomBytes(3).toString('hex')}`;

  const preorden = {
    preordenId,
    comercioId,
    conversacionId,
    cliente_wa_id: clienteWaId,
    estado: 'pendiente_confirmacion',
    desconto_stock: false, // Garantía GWA-04: nunca descuenta stock definitivo automáticamente
    items: validacion.itemsValidos,
    subtotal_oficial: validacion.subtotal,
    costo_domicilio_oficial: costoDomicilio,
    total_oficial: totalOficial,
    moneda: comercioData.moneda || validacion.itemsValidos[0]?.moneda || 'COP',
    entrega: {
      modalidad,
      direccion: modalidad === 'domicilio' ? String(datosEntrega?.direccion || '').trim().slice(0, 300) : null,
      nombre_cliente: String(datosEntrega?.nombre || '').trim().slice(0, 120) || null,
      notas: String(datosEntrega?.notas || '').trim().slice(0, 300) || null,
    },
    creado_en_ms: ahoraMs,
    actualizado_en_ms: ahoraMs,
  };

  await db.collection('wa_preordenes').doc(preordenId).set(preorden);

  // Limpiar carrito borrador tras emitir pre-orden
  await db
    .collection('wa_conversaciones')
    .doc(conversacionId)
    .set(
      {
        carrito_borrador: [],
        ultima_preorden_id: preordenId,
        actualizado_en_ms: ahoraMs,
      },
      { merge: true }
    );

  return {
    ok: true,
    preorden,
  };
}

module.exports = {
  validarCarritoContraCatalogo,
  guardarCarritoBorrador,
  crearPreordenServidor,
};
