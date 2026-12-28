'use strict';
const { disponible } = require('./inventario');

let FieldValue = null;
try {
  ({ FieldValue } = require('firebase-admin/firestore'));
} catch {}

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
  const estaDisponible = disp > 0;

  const out = {
    id_prod: String(id),
    nombre,
    precio,
    categoria: String(raw.categoria || 'General').trim().slice(0, 64) || 'General',
    disponible: estaDisponible,
    agotado: !estaDisponible,
    estado_disponibilidad: estaDisponible ? 'disponible' : 'agotado',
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
  delete copia.disponibilidad_rev;
  return JSON.stringify(Object.keys(copia).sort().map((k) => [k, copia[k]]));
}

/**
 * GK45.3.3-A (J1): Firma de los campos compilados en catalogo_base.json / índice.
 * Excluye los campos cubiertos por delta ligero (precio y banderas de disponibilidad),
 * de modo que cualquier alta, baja o cambio editorial (nombre, categoría, imagen, código,
 * orden, layout, texto, pesable, etc.) incremente catalogo_estructura_rev sin multiplicar
 * descargas ante ventas o ajustes de stock/precio.
 */
function firmaEstructuralCompilada(doc) {
  if (!doc) return '';
  const copia = { ...doc };
  delete copia.actualizado_en_ms;
  delete copia.disponibilidad_rev;
  delete copia.precio;
  delete copia.disponible;
  delete copia.agotado;
  delete copia.estado_disponibilidad;
  delete copia.en_piso_venta;
  return JSON.stringify(Object.keys(copia).sort().map((k) => [k, copia[k]]));
}

/**
 * R4: Filtro previo seguro sin lecturas de Firestore.
 * Cuando before y after existen y producen una proyección pública idéntica (ej. solo cambia costo,
 * margen, proveedor o stock pasa de 10 a 9), omitir la transacción ahorra 3 lecturas y preserva
 * intacta la protección ante eventos fuera de orden, bajas, altas y duplicados.
 */
function esCambioPuramentePrivado(productoId, beforeData, afterData, uid) {
  if (!beforeData || !afterData || typeof beforeData !== 'object' || typeof afterData !== 'object') {
    return false;
  }
  const prevProj = proyectarProducto(productoId, beforeData, uid);
  const nextProj = proyectarProducto(productoId, afterData, uid);
  if (!prevProj || !nextProj) return false;
  return firmaPublica(prevProj) === firmaPublica(nextProj);
}

async function sincronizarProductoPublico(db, uid, productoId, beforeData, afterData, ahoraMs = Date.now(), opciones = {}) {
  if (!opciones?.forzarVerificacion && esCambioPuramentePrivado(productoId, beforeData, afterData, uid)) {
    return { accion: 'sin_cambios', omitidoPorFiltroPrevio: true, lecturas: 0 };
  }

  const dirRef = db.doc('Directorio/' + uid);
  const prodRef = db.doc('Directorio/' + uid + '/productos/' + productoId);
  const pubRef = db.doc('Directorio/' + uid + '/catalogo_publico/' + productoId);

  const ejecutar = async (reader, writer, onRead = null) => {
    if (onRead) onRead(3);
    const [prodSnap, pubSnap, dirSnap] = await Promise.all([
      reader.get(prodRef),
      reader.get(pubRef),
      reader.get(dirRef),
    ]);
    const vigente = prodSnap.exists ? prodSnap.data() : null;
    const next = proyectarProducto(productoId, vigente, uid);
    const dirData = dirSnap.exists ? (dirSnap.data() || {}) : null;
    const prevRev = Math.max(
      Number(dirData?.disponibilidad_version || 0) || 0,
      Number(dirData?.catalogo_estructura_rev || 0) || 0,
      Number(pubSnap.exists ? pubSnap.data()?.disponibilidad_rev : 0) || 0,
    );
    const nuevaRev = Math.max(ahoraMs, prevRev + 1);

    if (!next) {
      if (!pubSnap.exists) return { accion: 'sin_cambios', lecturas: 3 };
      await writer.delete(pubRef);
      if (dirSnap.exists) {
        const entradaBorrado = {
          disponibilidad_version: nuevaRev,
          catalogo_estructura_rev: nuevaRev,
        };
        if (FieldValue && typeof FieldValue.delete === 'function') {
          entradaBorrado.mapa_precios = { [productoId]: FieldValue.delete() };
        }
        await writer.set(dirRef, entradaBorrado, { merge: true });
      }
      return { accion: 'eliminado', disponibilidad_rev: nuevaRev, catalogo_estructura_rev: nuevaRev, lecturas: 3 };
    }

    if (pubSnap.exists && firmaPublica(pubSnap.data()) === firmaPublica(next)) {
      return { accion: 'sin_cambios', lecturas: 3 };
    }

    const esCreacion = !pubSnap.exists;
    const cambioEstructural = esCreacion || firmaEstructuralCompilada(pubSnap.data()) !== firmaEstructuralCompilada(next);
    const precioCambio = !pubSnap.exists || Number(pubSnap.data()?.precio) !== next.precio;
    const docPublico = { ...next, disponibilidad_rev: nuevaRev, actualizado_en_ms: ahoraMs };
    await writer.set(pubRef, docPublico, { merge: false });
    if (dirSnap.exists) {
      const patchDir = {
        disponibilidad_version: nuevaRev,
        mapa_precios: { [productoId]: [next.precio, next.disponible ? 0 : 1] },
      };
      if (cambioEstructural) patchDir.catalogo_estructura_rev = nuevaRev;
      if (precioCambio) patchDir.precios_version = nuevaRev;
      await writer.set(dirRef, patchDir, { merge: true });
    }
    return {
      accion: 'actualizado',
      doc: docPublico,
      disponibilidad_rev: nuevaRev,
      ...(cambioEstructural ? { catalogo_estructura_rev: nuevaRev } : {}),
      lecturas: 3,
    };
  };

  if (typeof db.runTransaction === 'function') {
    let intentos = 0;
    let lecturasAcumuladas = 0;
    try {
      const resTx = await db.runTransaction((tx) => {
        intentos += 1;
        return ejecutar(tx, tx, (n) => { lecturasAcumuladas += n; });
      });
      const reintentos = Math.max(0, intentos - 1);
      if (opciones && opciones.metricas) {
        opciones.metricas.lecturas_inventario = (opciones.metricas.lecturas_inventario || 0) + lecturasAcumuladas;
        if (reintentos > 0) {
          opciones.metricas.reintentos_transaccion = (opciones.metricas.reintentos_transaccion || 0) + reintentos;
        }
      }
      return resTx && typeof resTx === 'object'
        ? { ...resTx, lecturas: lecturasAcumuladas, intentos, reintentos }
        : resTx;
    } catch (err) {
      const reintentos = Math.max(0, intentos - 1);
      if (opciones && opciones.metricas) {
        opciones.metricas.lecturas_inventario = (opciones.metricas.lecturas_inventario || 0) + lecturasAcumuladas;
        if (reintentos > 0) {
          opciones.metricas.reintentos_transaccion = (opciones.metricas.reintentos_transaccion || 0) + reintentos;
        }
      }
      throw err;
    }
  }
  const direct = {
    get: (ref) => ref.get(),
    set: (ref, data, opts) => ref.set(data, opts),
    delete: (ref) => ref.delete(),
  };
  let lecturasDirectas = 0;
  const resDir = await ejecutar(direct, direct, (n) => { lecturasDirectas += n; });
  if (opciones && opciones.metricas) {
    opciones.metricas.lecturas_inventario = (opciones.metricas.lecturas_inventario || 0) + lecturasDirectas;
  }
  return resDir && typeof resDir === 'object' ? { ...resDir, lecturas: lecturasDirectas, intentos: 1, reintentos: 0 } : resDir;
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
      await dir.collection('catalogo_publico').doc(d.id).set(
        { ...next, disponibilidad_rev: ahoraMs, actualizado_en_ms: ahoraMs },
        { merge: false },
      );
    }
  }
  for (const id of existentes.keys()) {
    if (vivos.has(id)) continue;
    eliminados++;
    if (confirmar) await dir.collection('catalogo_publico').doc(id).delete();
  }
  return { uid, confirmar, actualizados, sinCambios, eliminados };
}

module.exports = {
  proyectarProducto,
  firmaPublica,
  firmaEstructuralCompilada,
  esCambioPuramentePrivado,
  sincronizarProductoPublico,
  sincronizarComercio,
};
