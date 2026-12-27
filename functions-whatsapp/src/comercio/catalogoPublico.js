'use strict';
const { disponible } = require('./inventario');

const CAMPOS_PUBLICOS_STR = [
  ['imagen', 2048],
  ['cuerpo_texto', 2000],
  ['cuerpo_articulo', 500],
  ['unidad_medida', 24],
  ['layout', 32],
  ['hero_tamano_fuente', 16],
  ['hero_alineacion', 24],
  ['posicion_imagen', 24],
  ['etiqueta_retail', 40],
  ['badge_retail', 40],
  ['geohash', 32],
  ['tipo_modelo', 32],
  ['moneda', 8],
];

function proyectarProducto(id, raw, comercioId = '') {
  if (!id || !raw || raw.eliminado === true || raw.activo === false) return null;
  const nombre = String(raw.nombre || raw.titulo || '').trim().slice(0, 150);
  if (!nombre) return null;

  const precioNum = Number(raw.precio);
  const precio = Number.isFinite(precioNum) && precioNum >= 0 ? Math.round(precioNum) : 0;
  const disp = disponible(raw);
  const pisoRaw = raw.stock_piso ?? raw.stock_piso_venta ?? raw.stockPiso;
  const enPiso = disp > 0 && (pisoRaw == null ? raw.en_piso_venta !== false : Number(pisoRaw) > 0);

  const out = {
    id_prod: String(id),
    nombre,
    precio,
    categoria: String(raw.categoria || 'General').trim().slice(0, 64) || 'General',
    disponible: disp > 0,
    agotado: disp <= 0,
    en_piso_venta: Boolean(enPiso),
    es_pesable: raw.es_pesable === true,
    orden: Number.isFinite(Number(raw.orden)) ? Number(raw.orden) : 0,
  };
  if (comercioId) out.comercioId = String(comercioId);

  for (const [k, max] of CAMPOS_PUBLICOS_STR) {
    if (typeof raw[k] === 'string' && raw[k].trim()) {
      out[k] = raw[k].trim().slice(0, max);
    }
  }
  if (Array.isArray(raw.galeria) && raw.galeria.length > 0) {
    const gal = raw.galeria
      .filter((u) => typeof u === 'string' && u.trim())
      .map((u) => u.trim().slice(0, 2048))
      .slice(0, 4);
    if (gal.length > 0) out.galeria = gal;
  }
  if (raw.codigo_barras !== undefined && raw.codigo_barras !== null && String(raw.codigo_barras).trim()) {
    out.codigo_barras = String(raw.codigo_barras).trim().slice(0, 64);
  }
  for (const k of ['precio_anterior', 'descuento_pct', 'lat', 'lng']) {
    if (raw[k] !== undefined && raw[k] !== null && Number.isFinite(Number(raw[k]))) {
      out[k] = Number(raw[k]);
    }
  }
  return out;
}

function firmaPublica(doc) {
  if (!doc) return '';
  const copia = { ...doc };
  delete copia.actualizado_en_ms;
  return JSON.stringify(Object.keys(copia).sort().map((k) => [k, copia[k]]));
}

/**
 * Sincroniza la proyección pública leyendo el documento privado vigente
 * dentro de una transacción atómica, ignorando payloads retrasados o fuera de orden.
 */
async function sincronizarProductoPublico(db, uid, productoId, _beforeData, _afterData, ahoraMs = Date.now()) {
  const prodRef = db.doc('Directorio/' + uid + '/productos/' + productoId);
  const pubRef = db.doc('Directorio/' + uid + '/catalogo_publico/' + productoId);

  const ejecutar = async (reader, writer) => {
    const [prodSnap, pubSnap] = await Promise.all([reader.get(prodRef), reader.get(pubRef)]);
    const vigente = prodSnap.exists ? prodSnap.data() : null;
    const next = proyectarProducto(productoId, vigente, uid);

    if (!next) {
      if (!pubSnap.exists) return { accion: 'sin_cambios' };
      await writer.delete(pubRef);
      return { accion: 'eliminado' };
    }

    if (pubSnap.exists && firmaPublica(pubSnap.data()) === firmaPublica(next)) {
      return { accion: 'sin_cambios' };
    }

    await writer.set(pubRef, { ...next, actualizado_en_ms: ahoraMs }, { merge: false });
    return { accion: 'actualizado', doc: next };
  };

  if (typeof db.runTransaction === 'function') {
    return db.runTransaction((tx) => ejecutar(tx, tx));
  }
  const direct = {
    get: (ref) => ref.get(),
    set: (ref, data, opts) => ref.set(data, opts),
    delete: (ref) => ref.delete(),
  };
  return ejecutar(direct, direct);
}

async function sincronizarComercio(db, uid, { confirmar = false, ahoraMs = Date.now() } = {}) {
  const dir = db.doc('Directorio/' + uid);
  const [prodsSnap, pubSnap] = await Promise.all([
    dir.collection('productos').get(),
    dir.collection('catalogo_publico').get(),
  ]);
  const existentes = new Map(pubSnap.docs.map((d) => [d.id, d.data()]));
  const vivos = new Set();
  let actualizados = 0, sinCambios = 0, eliminados = 0;

  for (const d of prodsSnap.docs) {
    const next = proyectarProducto(d.id, d.data(), uid);
    if (!next) continue;
    vivos.add(d.id);
    const cur = existentes.get(d.id);
    if (cur && firmaPublica(cur) === firmaPublica(next)) {
      sinCambios++;
      continue;
    }
    actualizados++;
    if (confirmar) {
      await dir.collection('catalogo_publico').doc(d.id).set({ ...next, actualizado_en_ms: ahoraMs }, { merge: false });
    }
  }
  for (const id of existentes.keys()) {
    if (vivos.has(id)) continue;
    eliminados++;
    if (confirmar) await dir.collection('catalogo_publico').doc(id).delete();
  }
  return { uid, confirmar, actualizados, sinCambios, eliminados };
}

module.exports = { proyectarProducto, firmaPublica, sincronizarProductoPublico, sincronizarComercio };
