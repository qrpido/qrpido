// GEOKATU · Motor WMS de Produccion Offline-First (SA-12)
// Reemplaza stock.html, inventario.html, inventario.js y mapatienda.html.
// Compatible con firestore.rules (productos, stock_ubicaciones, Movimientos_Kardex).
// Cero CDN, cero select nativo, cero dialogos nativos, cero emojis.

let cuenta='';
export function fijarAmbitoWms(uid){cuenta=String(uid||'')}
export function ambitoWms(){return cuenta}
export function claveWms(k){return k+'.43.'+(cuenta?'uid.'+encodeURIComponent(cuenta):'local')}
export const WMS_INVENTARIO_KEY = 'geokatu.wms.inventario.v1';
export const WMS_KARDEX_KEY = 'geokatu.wms.kardex.v1';
export const WMS_COLA_KEY = 'geokatu.wms.cola.v1';

export const CAUSAS_SALIDA = Object.freeze([
  Object.freeze({ id: 'venta', titulo: 'Venta directa' }),
  Object.freeze({ id: 'merma', titulo: 'Merma / Averia' }),
  Object.freeze({ id: 'ajuste', titulo: 'Ajuste conteo' }),
  Object.freeze({ id: 'muestra', titulo: 'Consumo interno' }),
]);

export function normalizarSku(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function normalizarProductoWms(raw = {}) {
  const id = String(raw.id || 'sku_' + Date.now()).trim().slice(0, 64);
  const sku = normalizarSku(raw.sku || raw.codigo || id) || 'SKU-001';
  const stockPiso = Math.max(0, Math.round(Number(raw.stockPiso ?? raw.stock_piso ?? 0) * 1000) / 1000 || 0);
  const stockBodega = Math.max(0, Math.round(Number(raw.stockBodega ?? raw.stock_bodega ?? 0) * 1000) / 1000 || 0);
  const minimo = Math.max(0, Math.round(Number(raw.minimo ?? 3) * 1000) / 1000 || 0);
  const precio = Math.max(0, Math.round(Number(raw.precio ?? 0)) || 0);
  return {
    id,
    revisionNube:raw.revisionNube||'',
    sku,
    nombre: String(raw.nombre || 'Producto sin nombre').trim().slice(0, 120) || 'Producto sin nombre',
    categoria: String(raw.categoria || 'General').trim().slice(0, 48) || 'General',
    precio,
    stockPiso,
    stockBodega,
    stockTotal: Math.round((stockPiso + stockBodega) * 1000) / 1000,
    minimo,
    ubicacion: String(raw.ubicacion || 'B1-A1').trim().toUpperCase().slice(0, 32) || 'B1-A1',
    sedeId: String(raw.sedeId || 'principal').trim().slice(0, 48) || 'principal',
    actualizadoEnMs: Number(raw.actualizadoEnMs || Date.now()) || Date.now(),
  };
}

export function crearInventarioInicialWms() {
  return [];
}

export function cargarInventarioWmsLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(claveWms(WMS_INVENTARIO_KEY));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.map(normalizarProductoWms);
    }
  } catch {
    // Fallback
  }
  return crearInventarioInicialWms();
}

export function guardarInventarioWmsLocal(lista, storage = globalThis.localStorage) {
  const clean = (Array.isArray(lista) ? lista : []).slice(0, 2000).map(normalizarProductoWms);
  try {
    storage?.setItem(claveWms(WMS_INVENTARIO_KEY), JSON.stringify(clean));
  } catch {
    // Ignorar cuota
  }
  return clean;
}

export function cargarKardexLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(claveWms(WMS_KARDEX_KEY));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarKardexLocal(lista, storage = globalThis.localStorage) {
  const clean = (Array.isArray(lista) ? lista : []).slice(0, 1000);
  try {
    storage?.setItem(claveWms(WMS_KARDEX_KEY), JSON.stringify(clean));
  } catch {
    // Ignorar cuota
  }
  return clean;
}

/**
 * Aplica un movimiento atomico sobre un producto (entrada, salida o traslado bodega <-> piso)
 * y genera el registro inmutable de Kardex listo para Firestore Movimientos_Kardex.
 */
export function aplicarMovimientoWms(producto, {
  tipo = 'entrada',
  zona = 'bodega',
  cantidad = 1,
  causa = 'reposicion',
  nota = '',
  ahoraMs = Date.now(),
} = {}) {
  const p = normalizarProductoWms(producto);
  const cant = Math.round(Number(cantidad) * 1000) / 1000;
  if (!Number.isFinite(cant) || cant <= 0) {
    throw new Error('CANTIDAD_INVALIDA');
  }

  let piso = p.stockPiso;
  let bodega = p.stockBodega;
  let tipoLimpio = tipo;

  if (tipo === 'entrada') {
    if (zona === 'piso') piso += cant;
    else bodega += cant;
  } else if (tipo === 'salida') {
    if (zona === 'piso') {
      if (piso < cant) throw new Error('STOCK_INSUFICIENTE_PISO');
      piso -= cant;
    } else {
      if (bodega < cant) throw new Error('STOCK_INSUFICIENTE_BODEGA');
      bodega -= cant;
    }
  } else if (tipo === 'traslado_a_piso') {
    if (bodega < cant) throw new Error('STOCK_INSUFICIENTE_BODEGA');
    bodega -= cant;
    piso += cant;
  } else if (tipo === 'traslado_a_bodega') {
    if (piso < cant) throw new Error('STOCK_INSUFICIENTE_PISO');
    piso -= cant;
    bodega += cant;
  } else {
    throw new Error('TIPO_MOVIMIENTO_INVALIDO');
  }

  const actualizado = normalizarProductoWms({
    ...p,
    stockPiso: piso,
    stockBodega: bodega,
    actualizadoEnMs: ahoraMs,
  });

  const movimiento = {
    id: 'kdx_' + ahoraMs + '_' + Math.random().toString(36).slice(2, 6),
    productoId: actualizado.id,
    sku: actualizado.sku,
    nombre: actualizado.nombre,
    tipo: tipoLimpio,
    zona,
    cantidad: cant,
    causa: String(causa || tipoLimpio).trim().slice(0, 40),
    nota: String(nota || '').trim().slice(0, 120),
    saldoPiso: actualizado.stockPiso,
    saldoBodega: actualizado.stockBodega,
    saldoTotal: actualizado.stockTotal,
    timestampMs: ahoraMs,
  };

  return { producto: actualizado, movimiento };
}

export function calcularResumenWms(productos = []) {
  const lista = Array.isArray(productos) ? productos : [];
  let totalPiso = 0;
  let totalBodega = 0;
  let alertasBajo = 0;
  let valorInventario = 0;
  for (const raw of lista) {
    const p = normalizarProductoWms(raw);
    totalPiso += p.stockPiso;
    totalBodega += p.stockBodega;
    if (p.stockTotal <= p.minimo) alertasBajo += 1;
    valorInventario += p.stockTotal * p.precio;
  }
  return {
    totalSkus: lista.length,
    totalPiso: Math.round(totalPiso * 1000) / 1000,
    totalBodega: Math.round(totalBodega * 1000) / 1000,
    alertasBajo,
    valorInventario: Math.round(valorInventario),
  };
}

export function filtrarProductosWms(productos = [], { busqueda = '', filtro = 'todos' } = {}) {
  const q = String(busqueda || '').trim().toLowerCase();
  return (Array.isArray(productos) ? productos : []).filter((raw) => {
    const p = normalizarProductoWms(raw);
    if (filtro === 'bajo' && p.stockTotal > p.minimo) return false;
    if (filtro === 'piso' && p.stockPiso <= 0) return false;
    if (filtro === 'bodega' && p.stockBodega <= 0) return false;
    if (!q) return true;
    return (
      p.sku.toLowerCase().includes(q) ||
      p.nombre.toLowerCase().includes(q) ||
      p.categoria.toLowerCase().includes(q) ||
      p.ubicacion.toLowerCase().includes(q)
    );
  });
}

export function exportarKardexCsv(movimientos = []) {
  const cols = ['Fecha', 'SKU', 'Producto', 'Tipo', 'Zona', 'Cantidad', 'Causa', 'SaldoPiso', 'SaldoBodega', 'SaldoTotal'];
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows = (Array.isArray(movimientos) ? movimientos : []).map((m) =>
    [
      new Date(Number(m.timestampMs || 0)).toISOString(),
      m.sku,
      m.nombre,
      m.tipo,
      m.zona,
      m.cantidad,
      m.causa,
      m.saldoPiso,
      m.saldoBodega,
      m.saldoTotal,
    ]
      .map(esc)
      .join(','),
  );
  return [cols.join(','), ...rows].join('\n');
}
