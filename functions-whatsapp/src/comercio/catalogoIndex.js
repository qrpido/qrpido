'use strict';

const { normalizarTextoMatch } = require('../playbooks/playbookEngine');
const { disponible, paginaProductos } = require('./inventario');

const CACHE_POR_DB = new WeakMap();
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MAX_CANDIDATOS_DEFAULT = 5;
const MAX_RESUMEN_DOCS = 20;

function obtenerMapaDb(db) {
  if (!db || (typeof db !== 'object' && typeof db !== 'function')) return null;
  let m = CACHE_POR_DB.get(db);
  if (!m) {
    m = new Map();
    CACHE_POR_DB.set(db, m);
  }
  return m;
}

function limpiarCacheIndice(db = null, comercioId = null) {
  if (!db) return;
  const m = CACHE_POR_DB.get(db);
  if (!m) return;
  if (comercioId) m.delete(String(comercioId));
  else m.clear();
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
  const mapaDb = obtenerMapaDb(db);
  const cached = mapaDb ? mapaDb.get(idStr) : null;

  let versionConocida = tenant?.catalogo_version || tenant?.catalogo_estructura_rev || null;
  let urlJson = tenant?.catalogo_json_url || null;

  // Si tenemos caché caliente dentro del TTL y la versión coincide (o no se indicó nueva versión)
  if (cached && ahoraMs - cached.fetchedAtMs < ttlMs && (!versionConocida || String(versionConocida) === String(cached.version))) {
    if (metricas) metricas.cache_hits = (metricas.cache_hits || 0) + 1;
    return cached;
  }

  const dirDoc = db.collection('Directorio').doc(idStr);
  // Leer documento raíz solo si aún no tenemos urlJson o versión
  if (!urlJson && typeof dirDoc.get === 'function') {
    try {
      const dirSnap = await dirDoc.get();
      if (dirSnap && dirSnap.exists) {
        const d = dirSnap.data() || {};
        urlJson = d.catalogo_json_url || null;
        versionConocida = d.catalogo_estructura_rev || d.catalogo_version || versionConocida;
        if (metricas) {
          metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + 1;
          metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + 1;
        }
        if (cached && versionConocida && String(versionConocida) === String(cached.version)) {
          cached.fetchedAtMs = ahoraMs;
          if (metricas) metricas.cache_hits = (metricas.cache_hits || 0) + 1;
          return cached;
        }
      }
    } catch {}
  }

  // Fuente 1 (preferida, 0 lecturas de subcolección): catalogo_base.json en Storage CDN
  const fetcher = typeof fetchJson === 'function'
    ? fetchJson
    : (typeof fetch === 'function' ? async (u) => { const r = await fetch(u); return r.ok ? r.json() : null; } : null);

  if (urlJson && fetcher) {
    try {
      const sep = urlJson.includes('?') ? '&' : '?';
      const paquete = await fetcher(`${urlJson}${sep}v=${encodeURIComponent(String(versionConocida || ahoraMs))}`);
      const lista = Array.isArray(paquete) ? paquete : (Array.isArray(paquete?.p) ? paquete.p : null);
      if (lista) {
        const entries = lista.map((item) => construirEntradaIndice(item)).filter(Boolean);
        const rec = {
          version: String(versionConocida || paquete?.v || 'cdn'),
          origen: 'cdn_json',
          fetchedAtMs: ahoraMs,
          entries,
        };
        if (mapaDb) mapaDb.set(idStr, rec);
        if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
        return rec;
      }
    } catch {}
  }

  // Fuente 2 (1 sola lectura Firestore): documento compacto Directorio/{uid}/catalogo_indices/compacto
  try {
    const idxCol = typeof dirDoc.collection === 'function' ? dirDoc.collection('catalogo_indices') : null;
    if (idxCol && typeof idxCol.doc === 'function') {
      const idxSnap = await idxCol.doc('compacto').get();
      if (idxSnap && idxSnap.exists) {
        if (metricas) {
          metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + 1;
          metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + 1;
        }
        const dIdx = idxSnap.data() || {};
        const lista = Array.isArray(dIdx.items) ? dIdx.items : (Array.isArray(dIdx.p) ? dIdx.p : []);
        const entries = lista.map((item) => construirEntradaIndice(item)).filter(Boolean);
        const rec = {
          version: String(versionConocida || dIdx.v || 'idx_doc'),
          origen: 'indice_doc',
          fetchedAtMs: ahoraMs,
          entries,
        };
        if (mapaDb) mapaDb.set(idStr, rec);
        if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
        return rec;
      }
    }
  } catch {}

  if (metricas) metricas.cache_misses = (metricas.cache_misses || 0) + 1;
  return null;
}

/**
 * R1: Resuelve productos para WhatsApp (V11 y V12) minimizando lecturas Firestore:
 * - Por ID conocido (`objetivo`): 1 lectura puntual.
 * - Listado general (`resumen=true` sin tokens): índice caliente -> ≤ 5 lecturas puntuales; sin índice -> limit(20).
 * - Búsqueda por texto: índice compacto -> selecciona ≤ maxCandidatos (5) -> valida solo esos ≤ 5 docs por ID.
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

  // 1. Lectura puntual por ID exacto (1 lectura)
  if (objetivo && /^[a-zA-Z0-9_-]{1,96}$/.test(String(objetivo))) {
    const puntuales = await leerProductosPorIds(dirDoc, [String(objetivo)], metricas);
    if (puntuales !== null) {
      if (metricas) {
        metricas.documentos_utilizados = (metricas.documentos_utilizados || 0) + puntuales.length;
        metricas.latencia_consulta_ms = (metricas.latencia_consulta_ms || 0) + (Date.now() - t0);
      }
      return { items: puntuales, origen: 'id_puntual', desdeIndice: false };
    }
  }

  // 2. Búsqueda indexada o listado general sobre índice compacto (0 lecturas de barrido + ≤ 5 validaciones puntuales)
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
          sinCoincidenciaDirecta: Boolean((tokens.length || queryNorm) && !scored.length),
        };
      }
    }
  }

  // 3. Fallback acotado cuando no existe JSON/índice (ej. mocks heredados o comercio nuevo sin compilar)
  const usarResumen = Boolean(resumen || (!objetivo && !tokens.length && !queryNorm));
  const snap = await paginaProductos(dirDoc, objetivo, usarResumen);
  const docs = snap?.docs || [];
  if (metricas) {
    metricas.lecturas_catalogo = (metricas.lecturas_catalogo || 0) + docs.length;
    metricas.documentos_recuperados = (metricas.documentos_recuperados || 0) + docs.length;
  }

  // Si un comercio grande carece de JSON pero ya se leyó una página, cachear en RAM para las siguientes búsquedas
  if (!usarResumen && docs.length > MAX_RESUMEN_DOCS) {
    const mapaDb = obtenerMapaDb(db);
    if (mapaDb) {
      const entries = docs.map((d) => construirEntradaIndice(d.data(), d.id)).filter(Boolean);
      mapaDb.set(String(comercioId), {
        version: String(tenant?.catalogo_version || 'ram_fallback'),
        origen: 'ram_fallback',
        fetchedAtMs: ahoraMs,
        entries,
      });
    }
  }

  const items = [];
  for (const doc of docs) {
    const norm = normalizarDocProducto(doc.id, doc.data());
    if (norm) items.push(norm);
  }
  if (metricas) {
    metricas.documentos_utilizados = (metricas.documentos_utilizados || 0) + Math.min(items.length, capCand);
    metricas.latencia_consulta_ms = (metricas.latencia_consulta_ms || 0) + (Date.now() - t0);
  }
  return { items, origen: usarResumen ? 'resumen_acotado' : 'fallback_pagina', desdeIndice: false };
}

module.exports = {
  MAX_CANDIDATOS_DEFAULT,
  MAX_RESUMEN_DOCS,
  limpiarCacheIndice,
  construirEntradaIndice,
  puntuarEntradasIndice,
  obtenerIndiceComercio,
  leerProductosPorIds,
  consultarProductosAcotados,
};
