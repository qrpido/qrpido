'use strict';

/**
 * Herramientas de solo lectura estrictamente acotadas al comercioId del tenant activo.
 * Nunca acepta un comercioId externo proveniente del modelo o del usuario final.
 */

function normalizarTexto(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function crearHerramientasCatalogoSoloLectura({ db, comercioId }) {
  if (!db) throw new Error('CATALOG_TOOLS_MISSING_DB');
  if (!comercioId || typeof comercioId !== 'string') {
    throw new Error('CATALOG_TOOLS_MISSING_COMERCIO_ID');
  }

  // comercioId queda sellado en el closure: imposible cruzar a otro comercio
  const tenantComercioId = comercioId.trim();

  async function obtenerInfoComercio() {
    const snap = await db.collection('Directorio').doc(tenantComercioId).get();
    if (!snap.exists) {
      return {
        encontrado: false,
        comercioId: tenantComercioId,
      };
    }
    const d = snap.data() || {};
    return {
      encontrado: true,
      comercioId: tenantComercioId,
      nombre: d.nombre || d.nombre_comercial || 'Comercio',
      categoria: d.categoria || null,
      direccion: d.direccion || null,
      horarios: d.horarios || d.horario_atencion || null,
      zonas_entrega: Array.isArray(d.zonas_entrega) ? d.zonas_entrega : [],
      costo_domicilio: typeof d.costo_domicilio === 'number' ? d.costo_domicilio : null,
      recogida_tienda: d.recogida_tienda !== false,
      moneda: d.moneda || 'COP',
    };
  }

  async function consultarProductos({ busqueda = '', limite = 20 } = {}) {
    const maxItems = Math.min(Math.max(Number(limite) || 20, 1), 50);
    const colRef = db
      .collection('Directorio')
      .doc(tenantComercioId)
      .collection('Inventario');

    const snap = await colRef.limit(100).get();
    const termino = normalizarTexto(busqueda);

    const resultados = [];
    for (const doc of snap.docs) {
      const p = doc.data() || {};
      if (p.activo === false) continue;

      const nombre = String(p.nombre || p.titulo || '').trim();
      const sku = String(p.sku || doc.id).trim();
      const categoria = String(p.categoria || '').trim();
      const descripcion = String(p.descripcion || '').trim();

      if (termino) {
        const haystack = normalizarTexto(`${nombre} ${sku} ${categoria} ${descripcion}`);
        if (!haystack.includes(termino)) continue;
      }

      const stockReal = Number.isFinite(Number(p.stock)) ? Math.max(0, Number(p.stock)) : 0;
      const precioOficial = Number.isFinite(Number(p.precio)) ? Number(p.precio) : null;

      resultados.push({
        productoId: doc.id,
        sku,
        nombre,
        categoria: categoria || null,
        precio: precioOficial,
        moneda: p.moneda || 'COP',
        stock: stockReal,
        disponible: stockReal > 0 && precioOficial !== null,
      });

      if (resultados.length >= maxItems) break;
    }

    return {
      comercioId: tenantComercioId,
      total: resultados.length,
      productos: resultados,
    };
  }

  async function verificarDisponibilidadProducto({ productoId }) {
    const pid = String(productoId || '').trim();
    if (!pid || pid.includes('/')) {
      return { encontrado: false, motivo: 'PRODUCTO_ID_INVALIDO' };
    }

    const snap = await db
      .collection('Directorio')
      .doc(tenantComercioId)
      .collection('Inventario')
      .doc(pid)
      .get();

    if (!snap.exists) {
      return { encontrado: false, productoId: pid, disponible: false, stock: 0 };
    }

    const p = snap.data() || {};
    if (p.activo === false) {
      return { encontrado: true, productoId: pid, disponible: false, stock: 0, motivo: 'INACTIVO' };
    }

    const stockReal = Number.isFinite(Number(p.stock)) ? Math.max(0, Number(p.stock)) : 0;
    const precioOficial = Number.isFinite(Number(p.precio)) ? Number(p.precio) : null;

    return {
      encontrado: true,
      comercioId: tenantComercioId,
      productoId: snap.id,
      sku: String(p.sku || snap.id),
      nombre: String(p.nombre || p.titulo || ''),
      precio: precioOficial,
      moneda: p.moneda || 'COP',
      stock: stockReal,
      disponible: stockReal > 0 && precioOficial !== null,
    };
  }

  return {
    comercioId: tenantComercioId,
    obtenerInfoComercio,
    consultarProductos,
    verificarDisponibilidadProducto,
  };
}

module.exports = {
  crearHerramientasCatalogoSoloLectura,
  normalizarTexto,
};
