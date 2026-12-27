'use strict';

const { normalizarTextoMatch } = require('../playbooks/playbookEngine');
const { disponible, paginaProductos } = require('./inventario');

const CACHE_POR_DB = new WeakMap();
const PROMESAS_INDICE_EN_CURSO = new WeakMap();
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MAX_CANDIDATOS_DEFAULT = 5;
const MAX_RESUMEN_DOCS = 20;
const PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA = 20;

function obtenerMapaWeak(weak, db) {
  if (!db || (typeof db !== 'object' && typeof db !== 'function')) return null;
  let m = weak.get(db);
  if (!m) {
    m = new Map();
    weak.set(db, m);
  }
  return m;
}

function limpiarCacheIndice(db = null, comercioId = null) {
  if (!db) return;
  for (const w of [CACHE_POR_DB, PROMESAS_INDICE_EN_CURSO]) {
    const m = w.get(db);
    if (!m) continue;
    if (comercioId) m.delete(String(comercioId));
    else m.clear();
  }
}

function normalizarTokenVersion(val) {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s !== '' ? s : null;
}

/**
 * H5 + I1: Versión compuesta obligatoria [catalogo_version, catalogo_estructura_rev].
 */
function construirVersionIndice(obj = {}) {
  if (!obj || typeof obj !== 'object') return JSON.stringify([null, null]);
  const cv = normalizarTokenVersion(obj.catalogo_version);
  const er = normalizarTokenVersion(obj.catalogo_estructura_rev);
  return JSON.stringify([cv, er]);
}

function tieneVersionDefinida(versionComp) {
  return Boolean(versionComp && versionComp !== '[null,null]');
}

function parsearTuplaVersion(str) {
  if (typeof str !== 'string' || !str.trim().startsWith('[')) return null;
  try {
    const arr = JSON.parse(str);
    if (Array.isArray(arr) && arr.length === 2) {
      return [normalizarTokenVersion(arr[0]), normalizarTokenVersion(arr[1])];
    }
  } catch {}
  return null;
}

/**
 * I1.2: Validación estricta de comercio, versión editorial y revisión estructural.
 * - Rechaza paquetes de otro comercio.
 * - Si Firestore tiene catalogo_estructura_rev, un paquete sin revisión estructural
 *   (formato legado { v, id, p }) JAMÁS se acredita como vigente.
 */
function validarVersionPaquete(paquete, versionEsperada, metaEsperada = {}, comercioIdEsperado = '') {
  if (!paquete || typeof paquete !== 'object') return false;

  const expectedCom = String(comercioIdEsperado || '').trim();
  const paqCom = String(paquete.comercioId ?? paquete.id ?? '').trim();
  if (expectedCom && paqCom && paqCom !== expectedCom) {
    return false;
  }

  const cvEsp = normalizarTokenVersion(metaEsperada.catalogo_version);
  const erEsp = normalizarTokenVersion(metaEsperada.catalogo_estructura_rev);

  if (Array.isArray(paquete)) {
    return !tieneVersionDefinida(versionEsperada);
  }

  const tuplaIdx = parsearTuplaVersion(paquete.version_indice);
  const paqCv = normalizarTokenVersion(paquete.catalogo_version ?? (tuplaIdx ? tuplaIdx[0] : null) ?? paquete.v);
  const paqEr = normalizarTokenVersion(paquete.catalogo_estructura_rev ?? (tuplaIdx ? tuplaIdx[1] : null));

  // Regla I1.2: si existe revisión estructural en Firestore, el paquete DEBE declararla y coincidir exactamente
  if (erEsp !== null) {
    if (paqEr === null || paqEr !== erEsp) {
      return false;
    }
  } else if (paqEr !== null) {
    return false;
  }

  // Coincidencia de versión editorial cuando existe en Firestore
  if (cvEsp !== null) {
    if (paqCv === null || paqCv !== cvEsp) {
      return false;
    }
  }

  // Si declara version_indice explícita y existe versión esperada, debe coincidir exactamente
  if (typeof paquete.version_indice === 'string' && paquete.version_indice.trim() && tieneVersionDefinida(versionEsperada)) {
    if (paquete.version_indice.trim() !== versionEsperada) {
      return false;
    }
  }

  return true;
}

function construirEntradaIndice(raw, fallbackId = '') {
  if (!raw || typeof raw !== 'object' || raw.activo === false || raw.eliminado === true) return null;
  const id = String(raw.id_prod || raw.id || fallbackId || '').trim();
  const nombre = String(raw.nombre || raw.titulo || '').trim();
  if (!id || !nombre) return null;
  const sku = String(raw.sku || raw.codigo_barras || id).trim();
  const categoria = String(raw.categoria || '').trim();
  const descripcion = String(raw.descripcion || raw.cuerpo_articulo || raw.cuerpo_texto || '').trim().slice(0, 160);
  const sinonimos = Array.isArray(raw.sinonimos) ? raw.sinonimos.join(' ') : String(raw.sinonimos || '');
  const precioNum = Number(raw.precio);
  return {
    id,
    sku,
    nombre,
    categoria,
    precio: Number.isFinite(precioNum) && precioNum > 0 ? Math.round(precioNum) : null,
    disponibleHint: raw.disponible !== false && raw.agotado !== true,
    nomN: normalizarTextoMatch(nombre),
    skuN: normalizarTextoMatch(sku),
    catN: normalizarTextoMatch(categoria),
    descN: normalizarTextoMatch(`${descripcion} ${sinonimos}`),
  };
}

function puntuarEntradasIndice(entries, tokens = [], queryNorm = '') {
  if (!Array.isArray(entries) || !entries.length) return [];
  const toks = Array.isArray(tokens) ? tokens.filter(Boolean) : [];
  if (!toks.length && !queryNorm) {
    return entries.map((e) => ({ entry: e, score: e.disponibleHint ? 10 : 1, hits: 0 }));
  }
  const scored = [];
  for (const e of entries) {
    let score = 0;
    let hits = 0;
    if (queryNorm && e.nomN.includes(queryNorm)) {
      score += 60;
      hits += 1;
    }
    const palabrasNom = e.nomN.split(' ');
    for (const tok of toks) {
      if (e.skuN === tok) { score += 100; hits += 1; }
      else if (palabrasNom.includes(tok)) { score += 40; hits += 1; }
      else if (e.nomN.includes(tok)) { score += 25; hits += 1; }
      else if (e.catN.includes(tok)) { score += 15; hits += 1; }
      else if (e.descN.includes(tok)) { score += 8; hits += 1; }
    }
    if (score > 0) scored.push({ entry: e, score, hits });
  }
  scored.sort(
    (a, b) =>
      b.hits - a.hits ||
      b.score - a.score ||
      (b.entry.disponibleHint ? 1 : 0) - (a.entry.disponibleHint ? 1 : 0),
  );
  return scored;
}

function normalizarDocProducto(id, raw) {
  const p = raw || {};
  if (p.activo === false || p.eliminado === true) return null;
  const nombre = String(p.nombre || p.titulo || '').trim();
  if (!nombre) return null;
  const precioNum = Number(p.precio);
  const precio = Number.isFinite(precioNum) && precioNum > 0 ? Math.round(precioNum) : null;
  const stock = disponible(p);
  return {
    productoId: String(id),
    sku: String(p.sku || p.codigo_barras || id).trim(),
    nombre,
    categoria: String(p.categoria || '').trim(),
    descripcion: String(p.descripcion || p.cuerpo_articulo || '').trim(),
    precio,
    moneda: String(p.moneda || 'COP').trim() || 'COP',
    duracion_min: Number.isFinite(Number(p.duracion_min)) ? Number(p.duracion_min) : 45,
    stock,
    disponible: stock > 0 && precio !== null,
  };
}

async function leerProductosPorIds(dirDoc, ids = [], metricas = null) {
  const unicos = Array.from(new Set(ids.map((x) => String(x || '').trim()).filter(Boolean)));
  if (!unicos.length) return [];
  const base = dirDoc.collection('productos');
  if (!base || typeof base.doc !== 'function') return null;

  const snaps = await Promise.all(unicos.map((id) => base.doc(id).get()));
  if (metricas) {
    metricas.lecturas_inventario = (metricas.lecturas_inventario || 0) + unicos.length;
    metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + snaps.filter((s) => s && s.exists).length;
  }

  const out = [];
  for (let i = 0; i < snaps.length; i++) {
    const snap = snaps[i];
    if (!snap || !snap.exists) continue;
    const norm = normalizarDocProducto(snap.id || unicos[i], snap.data());
    if (norm) out.push(norm);
  }
  return out;
}

async function cargarIndiceDesdeFuentes({ db, comercioId, tenant, fetchJson, ahoraMs, cached, metricas }) {
  const idStr = String(comercioId || '');
  const mapaDb = obtenerMapaWeak(CACHE_POR_DB, db);
  const dirDoc = db.collection('Directorio').doc(idStr);

  let metaRoot = {
    catalogo_version: tenant?.catalogo_version ?? null,
    catalogo_estructura_rev: tenant?.catalogo_estructura_rev ?? null,
  };
  let urlJson = tenant?.catalogo_json_url || null;

  if (typeof dirDoc.get === 'function') {
    try {
      const dirSnap = await dirDoc.get();
      if (metricas) metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + 1;
      if (dirSnap && dirSnap.exists) {
        const d = dirSnap.data() || {};
        if (metricas) metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + 1;
        urlJson = d.catalogo_json_url || urlJson;
        metaRoot = {
          catalogo_version: d.catalogo_version ?? metaRoot.catalogo_version,
          catalogo_estructura_rev: d.catalogo_estructura_rev ?? metaRoot.catalogo_estructura_rev,
        };
      }
    } catch {}
  }

  const versionEsperada = construirVersionIndice(metaRoot);

  // Si tras consultar raíz la versión compuesta y la URL no cambiaron, renovar TTL sin redescargar
  if (
    cached &&
    tieneVersionDefinida(versionEsperada) &&
    cached.version === versionEsperada &&
    (cached.urlJson || null) === (urlJson || null)
  ) {
    cached.fetchedAtMs = ahoraMs;
    if (metricas) metricas.cache_hits = (metricas.cache_hits || 0) + 1;
    return cached;
  }

  // Fuente 1 (preferida, 0 lecturas de subcolección): catalogo_base.json en Storage CDN
  const fetcher = typeof fetchJson === 'function'
    ? fetchJson
    : (typeof fetch === 'function' ? async (u) => { const r = await fetch(u); return r.ok ? r.json() : null; } : null);

  let jsonRechazado = false;
  if (urlJson && fetcher) {
    try {
      const sep = urlJson.includes('?') ? '&' : '?';
      const vQuery = tieneVersionDefinida(versionEsperada) ? versionEsperada : String(ahoraMs);
      const paquete = await fetcher(`${urlJson}${sep}v=${encodeURIComponent(vQuery)}`);
      const lista = Array.isArray(paquete) ? paquete : (Array.isArray(paquete?.p) ? paquete.p : null);
      if (lista && validarVersionPaquete(paquete, versionEsperada, metaRoot, idStr)) {
        const entries = lista.map((item) => construirEntradaIndice(item)).filter(Boolean);
        const rec = {
          version: tieneVersionDefinida(versionEsperada) ? versionEsperada : construirVersionIndice(paquete || {}),
          urlJson,
          origen: 'cdn_json',
          fetchedAtMs: ahoraMs,
          entries,
        };
        if (mapaDb) mapaDb.set(idStr, rec);
        if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
        return rec;
      }
      jsonRechazado = true;
    } catch {
      jsonRechazado = true;
    }
  }

  // Fuente 2 (I1.3 · 1 lectura Firestore): Directorio/{uid}/catalogo_indices/compacto vigente
  try {
    const idxCol = typeof dirDoc.collection === 'function' ? dirDoc.collection('catalogo_indices') : null;
    if (idxCol && typeof idxCol.doc === 'function') {
      const idxSnap = await idxCol.doc('compacto').get();
      if (metricas) metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + 1;
      if (idxSnap && idxSnap.exists) {
        if (metricas) metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + 1;
        const dIdx = idxSnap.data() || {};
        if (validarVersionPaquete(dIdx, versionEsperada, metaRoot, idStr)) {
          const lista = Array.isArray(dIdx.items) ? dIdx.items : (Array.isArray(dIdx.p) ? dIdx.p : []);
          const entries = lista.map((item) => construirEntradaIndice(item)).filter(Boolean);
          const rec = {
            version: tieneVersionDefinida(versionEsperada) ? versionEsperada : (dIdx.version_indice || construirVersionIndice(dIdx)),
            urlJson: urlJson || null,
            origen: 'indice_doc',
            fetchedAtMs: ahoraMs,
            entries,
          };
          if (mapaDb) mapaDb.set(idStr, rec);
          if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
          return rec;
        }
      }
    }
  } catch {}

  if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
  if (jsonRechazado && mapaDb) mapaDb.delete(idStr);
  return null;
}

async function obtenerIndiceComercio({
  db,
  comercioId,
  tenant = null,
  fetchJson = null,
  ahoraMs = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  metricas = null,
}) {
  const idStr = String(comercioId || '');
  const mapaDb = obtenerMapaWeak(CACHE_POR_DB, db);
  const cached = mapaDb ? mapaDb.get(idStr) : null;

  const versionHint = construirVersionIndice(tenant || {});
  const hintValido = tieneVersionDefinida(versionHint);
  const urlHint = tenant?.catalogo_json_url || null;

  if (
    cached &&
    ahoraMs - cached.fetchedAtMs < ttlMs &&
    (!hintValido || cached.version === versionHint) &&
    (!urlHint || cached.urlJson === urlHint)
  ) {
    if (metricas) metricas.cache_hits = (metricas.cache_hits || 0) + 1;
    return cached;
  }

  const mapaPromesas = obtenerMapaWeak(PROMESAS_INDICE_EN_CURSO, db);
  if (mapaPromesas && mapaPromesas.has(idStr)) {
    const resCompartido = await mapaPromesas.get(idStr);
    if (metricas && resCompartido) metricas.cache_hits = (metricas.cache_hits || 0) + 1;
    return resCompartido;
  }

  const tarea = cargarIndiceDesdeFuentes({ db, comercioId: idStr, tenant, fetchJson, ahoraMs, cached, metricas });
  if (mapaPromesas) mapaPromesas.set(idStr, tarea);
  try {
    return await tarea;
  } finally {
    if (mapaPromesas && mapaPromesas.get(idStr) === tarea) {
      mapaPromesas.delete(idStr);
    }
  }
}

/**
 * H4 + I1: Operación controlada independiente (fuera de mensajes interactivos)
 * para construir/reconstruir el índice compacto alineado a la versión compuesta vigente.
 */
async function reconstruirIndiceCompacto({ db, comercioId, ahoraMs = Date.now(), limite = 2500 }) {
  const idStr = String(comercioId || '');
  const dirDoc = db.collection('Directorio').doc(idStr);
  const dirSnap = typeof dirDoc.get === 'function' ? await dirDoc.get() : null;
  const dirData = dirSnap && dirSnap.exists ? dirSnap.data() || {} : {};
  const versionIndice = construirVersionIndice(dirData);
  const tope = Math.max(1, Math.min(Number(limite) || 2500, 2500));

  const base = typeof dirDoc.collection === 'function' ? dirDoc.collection('productos') : null;
  let docs = [];
  if (base && typeof base.limit === 'function') {
    const paso = Math.min(500, tope);
    let q = base.limit(paso);
    while (docs.length < tope) {
      const s = await q.get();
      const lote = s?.docs || [];
      if (!lote.length) break;
      docs.push(...lote);
      if (lote.length < paso || typeof base.startAfter !== 'function') break;
      q = base.startAfter(lote[lote.length - 1]).limit(Math.min(paso, tope - docs.length));
    }
    docs = docs.slice(0, tope);
  } else {
    const snap = await paginaProductos(dirDoc, null, false);
    docs = (snap?.docs || []).slice(0, tope);
  }
  const items = [];
  for (const d of docs) {
    const raw = d.data() || {};
    if (raw.activo === false || raw.eliminado === true) continue;
    const nombre = String(raw.nombre || raw.titulo || '').trim().slice(0, 120);
    if (!nombre) continue;
    items.push({
      id: d.id,
      sku: String(raw.sku || raw.codigo_barras || d.id).trim().slice(0, 48),
      nombre,
      categoria: String(raw.categoria || '').trim().slice(0, 48),
      precio: Number.isFinite(Number(raw.precio)) ? Math.round(Number(raw.precio)) : 0,
      disponible: disponible(raw) > 0,
    });
  }

  const payload = {
    comercioId: idStr,
    version_indice: versionIndice,
    catalogo_version: dirData.catalogo_version ?? null,
    catalogo_estructura_rev: dirData.catalogo_estructura_rev ?? null,
    actualizado_en_ms: ahoraMs,
    total: items.length,
    items,
  };
  await dirDoc.collection('catalogo_indices').doc('compacto').set(payload, { merge: false });

  const mapaDb = obtenerMapaWeak(CACHE_POR_DB, db);
  if (mapaDb) {
    mapaDb.set(idStr, {
      version: versionIndice,
      urlJson: dirData.catalogo_json_url || null,
      origen: 'indice_doc',
      fetchedAtMs: ahoraMs,
      entries: items.map((it) => construirEntradaIndice(it)).filter(Boolean),
    });
  }
  return { ok: true, comercioId: idStr, total: items.length, version_indice: versionIndice };
}

/**
 * R1 + H4 + H5 + I1: Resuelve productos con presupuesto estricto de lecturas.
 * - ID exacto: 1 lectura.
 * - Índice vigente (JSON validado o compacto): 0 barridos + <= 5 lecturas puntuales.
 * - Contingencia sin índice vigente: <= 20 documentos, sin reconstruir en línea,
 *   marcando indiceIncompleto + requiereReconstruccion cuando no hay cobertura completa.
 */
async function consultarProductosAcotados({
  db,
  comercioId,
  tenant = null,
  objetivo = null,
  tokens = [],
  queryNorm = '',
  resumen = false,
  maxCandidatos = MAX_CANDIDATOS_DEFAULT,
  fetchJson = null,
  ahoraMs = Date.now(),
  metricas = null,
}) {
  const t0 = Date.now();
  const dirDoc = db.collection('Directorio').doc(String(comercioId));
  const capCand = Math.max(1, Math.min(Number(maxCandidatos) || MAX_CANDIDATOS_DEFAULT, 12));

  // 1. Lectura puntual por ID exacto
  if (objetivo && /^[a-zA-Z0-9_-]{1,96}$/.test(String(objetivo))) {
    const puntuales = await leerProductosPorIds(dirDoc, [String(objetivo)], metricas);
    if (puntuales !== null) {
      if (metricas) {
        metricas.documentos_utilizados = (metricas.documentos_utilizados || 0) + puntuales.length;
        metricas.latencia_consulta_ms = (metricas.latencia_consulta_ms || 0) + (Date.now() - t0);
      }
      return {
        items: puntuales,
        origen: 'id_puntual',
        desdeIndice: false,
        indiceIncompleto: false,
        requiereReconstruccion: false,
      };
    }
  }

  // 2. Búsqueda indexada (JSON vigente o índice compacto vigente)
  const indice = await obtenerIndiceComercio({ db, comercioId, tenant, fetchJson, ahoraMs, metricas });
  if (indice && indice.entries.length > 0) {
    const baseProd = typeof dirDoc.collection === 'function' ? dirDoc.collection('productos') : null;
    if (baseProd && typeof baseProd.doc === 'function') {
      const scored = puntuarEntradasIndice(indice.entries, tokens, queryNorm);
      const candidatos = (scored.length ? scored : puntuarEntradasIndice(indice.entries, [], ''))
        .slice(0, capCand)
        .map((x) => x.entry.id);
      const validados = await leerProductosPorIds(dirDoc, candidatos, metricas);
      if (validados !== null) {
        if (metricas) {
          metricas.documentos_utilizados = (metricas.documentos_utilizados || 0) + validados.length;
          metricas.latencia_consulta_ms = (metricas.latencia_consulta_ms || 0) + (Date.now() - t0);
        }
        return {
          items: validados,
          origen: indice.origen + '+puntual',
          desdeIndice: true,
          indiceIncompleto: false,
          requiereReconstruccion: false,
          sinCoincidenciaDirecta: Boolean((tokens.length || queryNorm) && !scored.length),
        };
      }
    }
  }

  // 3. Contingencia estrictamente acotada (<= 20 documentos; jamás 2.000)
  const snap = await paginaProductos(dirDoc, objetivo, true);
  const docs = (snap?.docs || []).slice(0, PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA);
  if (metricas) {
    metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + Math.max(1, docs.length);
    metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + docs.length;
  }

  const items = [];
  for (const doc of docs) {
    const norm = normalizarDocProducto(doc.id, doc.data());
    if (norm) items.push(norm);
  }

  const catalogoTruncado = docs.length >= MAX_RESUMEN_DOCS;
  const hayBusquedaEspecifica = Boolean((Array.isArray(tokens) && tokens.length > 0) || queryNorm);
  let hayMatchEnMuestra = !hayBusquedaEspecifica;
  if (hayBusquedaEspecifica) {
    const entriesMuestra = items.map((it) => construirEntradaIndice({ ...it, id_prod: it.productoId })).filter(Boolean);
    hayMatchEnMuestra = puntuarEntradasIndice(entriesMuestra, tokens, queryNorm).length > 0;
  }

  const indiceIncompleto = Boolean(catalogoTruncado && hayBusquedaEspecifica && !hayMatchEnMuestra);
  if (metricas) {
    metricas.documentos_utilizados = (metricas.documentos_utilizados || 0) + Math.min(items.length, capCand);
    metricas.latencia_consulta_ms = (metricas.latencia_consulta_ms || 0) + (Date.now() - t0);
  }
  return {
    items,
    origen: resumen || !hayBusquedaEspecifica ? 'resumen_acotado' : 'contingencia_acotada',
    desdeIndice: false,
    indiceIncompleto,
    catalogoTruncado,
    requiereReconstruccion: Boolean(!indice),
  };
}

module.exports = {
  MAX_CANDIDATOS_DEFAULT,
  MAX_RESUMEN_DOCS,
  PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA,
  construirVersionIndice,
  validarVersionPaquete,
  limpiarCacheIndice,
  construirEntradaIndice,
  puntuarEntradasIndice,
  obtenerIndiceComercio,
  leerProductosPorIds,
  reconstruirIndiceCompacto,
  consultarProductosAcotados,
};
