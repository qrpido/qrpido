'use strict';

/**
 * GEOKATU GK45.3.4 (K1 + K2 + K3) · Compilador y Publicador Autoritativo de Catálogo en Servidor.
 * - Sanea definitivamente productos en servidor usando proyectarProducto (0 campos privados).
 * - Publica catalogo_base_<sello>_<nonce>.json vía Admin SDK Storage sin abrir storage.rules al cliente.
 * - Vigila las 4 revisiones (catalogo_version, catalogo_estructura_rev, disponibilidad_version, precios_version)
 *   antes de paginar, después de paginar y dentro de la transacción final, impidiendo retrocesos.
 * - Mantiene retención controlada de las últimas N versiones válidas y elimina versiones históricas antiguas.
 */

const crypto = require('node:crypto');
const { proyectarProducto } = require('./catalogoPublico');

function normalizarRevEstructural(v) {
  if (v === undefined || v === null || v === '') return null;
  return String(v).trim() || null;
}

function normalizarRevNumerica(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function extraerRevisionesCatalogo(data = {}) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    catalogo_version: normalizarRevNumerica(d.catalogo_version),
    catalogo_estructura_rev: normalizarRevEstructural(d.catalogo_estructura_rev),
    disponibilidad_version: normalizarRevNumerica(d.disponibilidad_version),
    precios_version: normalizarRevNumerica(d.precios_version),
  };
}

function detectarCambioRevisiones(inicial, actual) {
  if (actual.catalogo_version !== inicial.catalogo_version) return 'catalogo_version_cambio';
  if (actual.catalogo_estructura_rev !== inicial.catalogo_estructura_rev) return 'revision_estructural_cambio';
  if (actual.disponibilidad_version !== inicial.disponibilidad_version) return 'disponibilidad_version_cambio';
  if (actual.precios_version !== inicial.precios_version) return 'precios_version_cambio';
  return null;
}

function maxRevisionNumerica(revs) {
  const estNum = revs.catalogo_estructura_rev !== null && Number.isFinite(Number(revs.catalogo_estructura_rev))
    ? Number(revs.catalogo_estructura_rev)
    : 0;
  return Math.max(
    revs.catalogo_version || 0,
    revs.disponibilidad_version || 0,
    revs.precios_version || 0,
    estNum,
  );
}

function calcularRetencionVersionesJson(historialPrevio, rutaPrevia, rutaNueva, conservarVersiones = 3) {
  const tope = Math.max(1, Math.min(Number(conservarVersiones) || 3, 10));
  const ordenadas = [];
  const vistas = new Set();
  const agregar = (r) => {
    const s = typeof r === 'string' ? r.trim() : '';
    if (!s || vistas.has(s)) return;
    vistas.add(s);
    ordenadas.push(s);
  };
  agregar(rutaNueva);
  agregar(rutaPrevia);
  if (Array.isArray(historialPrevio)) {
    for (const item of historialPrevio) agregar(item);
  }
  return {
    conservadas: ordenadas.slice(0, tope),
    obsoletas: ordenadas.slice(tope),
  };
}

async function subirJsonAdminStorage(bucket, ruta, contenido) {
  if (!bucket || typeof bucket.file !== 'function') {
    throw new Error('STORAGE_BUCKET_NO_DISPONIBLE');
  }
  const downloadToken = typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : crypto.randomBytes(16).toString('hex');
  const file = bucket.file(ruta);
  await file.save(Buffer.from(contenido, 'utf8'), {
    resumable: false,
    contentType: 'application/json; charset=utf-8',
    metadata: {
      cacheControl: 'public, max-age=31536000, immutable',
      metadata: {
        firebaseStorageDownloadTokens: downloadToken,
      },
    },
  });
  const bucketName = String(bucket.name || '').trim();
  const url = bucketName
    ? 'https://firebasestorage.googleapis.com/v0/b/' + encodeURIComponent(bucketName) + '/o/' + encodeURIComponent(ruta) + '?alt=media&token=' + encodeURIComponent(downloadToken)
    : 'https://storage.googleapis.com/' + ruta;
  return { url, ruta };
}

async function eliminarObjetoAdminStorage(bucket, ruta) {
  if (!bucket || !ruta || typeof bucket.file !== 'function') return;
  try {
    await bucket.file(ruta).delete({ ignoreNotFound: true });
  } catch {}
}

async function paginarProductosServidor(db, uid, tamanoPagina = 500) {
  const col = db.collection('Directorio').doc(uid).collection('productos');
  const paso = Math.max(50, Math.min(Number(tamanoPagina) || 500, 500));
  const docs = [];
  let ultimo = null;
  let paginas = 0;
  let lecturas = 0;

  while (true) {
    let q = col.orderBy('__name__');
    if (ultimo !== null) q = q.startAfter(ultimo);
    const snap = await q.limit(paso).get();
    paginas += 1;
    const lote = Array.isArray(snap?.docs) ? snap.docs : [];
    lecturas += Math.max(1, lote.length);
    for (const d of lote) {
      docs.push({ id: d.id, data: typeof d.data === 'function' ? (d.data() || {}) : (d.data || {}) });
    }
    if (lote.length < paso) break;
    ultimo = lote[lote.length - 1];
  }
  return { completo: true, docs, lecturas, paginas };
}

async function compilarYPublicarCatalogoServidor({
  db,
  bucket = null,
  uid,
  ahoraMs = () => Date.now(),
  generarNonce = () => crypto.randomBytes(4).toString('hex'),
  maxIntentos = 3,
  tamanoPagina = 500,
  conservarVersiones = 3,
  subirJsonOverride = null,
  eliminarObjetoOverride = null,
  onDespuesDePaginar = null,
  onAntesDeTransaccion = null,
  metricas = null,
} = {}) {
  const idStr = String(uid || '').trim();
  const lecturasEditorial = {
    estimadas: 0,
    raiz: 0,
    productos: 0,
    transaccion: 0,
    paginas: 0,
  };
  const totalLecturas = () => lecturasEditorial.raiz + lecturasEditorial.productos + lecturasEditorial.transaccion;

  const registrarMetricas = (reintentos) => {
    lecturasEditorial.estimadas = totalLecturas();
    if (metricas && typeof metricas === 'object') {
      metricas.coste_compilacion_editorial = (metricas.coste_compilacion_editorial || 0) + lecturasEditorial.estimadas;
      metricas.lecturas_compilacion_editorial = (metricas.lecturas_compilacion_editorial || 0) + lecturasEditorial.estimadas;
      if (reintentos > 0) {
        metricas.reintentos_transaccion = (metricas.reintentos_transaccion || 0) + reintentos;
      }
    }
  };

  const abortarConservando = (motivo, extra = {}) => {
    const intentos = extra.intentos || 0;
    const reintentos = Math.max(0, (intentos || 1) - 1);
    registrarMetricas(reintentos);
    return {
      success: false,
      publicado: false,
      pendiente: extra.marcarPendiente !== false,
      conservoUltimoValido: true,
      motivo,
      intentos,
      reintentos,
      lecturasEditorial: { ...lecturasEditorial },
      ...(extra.error ? { error: extra.error } : {}),
    };
  };

  if (!db || !idStr) return abortarConservando('comercio_invalido', { marcarPendiente: false });

  const dirRef = db.doc('Directorio/' + idStr);
  const topeIntentos = Math.max(1, Math.min(Number(maxIntentos) || 3, 5));
  const subir = typeof subirJsonOverride === 'function'
    ? subirJsonOverride
    : ({ ruta, contenido }) => subirJsonAdminStorage(bucket, ruta, contenido);
  const eliminar = typeof eliminarObjetoOverride === 'function'
    ? eliminarObjetoOverride
    : (ruta) => eliminarObjetoAdminStorage(bucket, ruta);

  for (let intento = 1; intento <= topeIntentos; intento++) {
    // 1. Lectura inicial de las 4 revisiones antes de paginar
    let snapInicial;
    try {
      lecturasEditorial.raiz += 1;
      snapInicial = await dirRef.get();
    } catch (err) {
      return abortarConservando('error_lectura_raiz_inicial', { intentos: intento, error: err?.message });
    }
    if (!snapInicial || !snapInicial.exists) {
      return abortarConservando('comercio_inexistente', { intentos: intento, marcarPendiente: false });
    }
    const revsInicial = extraerRevisionesCatalogo(snapInicial.data() || {});
    const revInicial = revsInicial.catalogo_estructura_rev;

    // 2. Paginación completa autoritativa en servidor
    let resProds;
    try {
      resProds = await paginarProductosServidor(db, idStr, tamanoPagina);
    } catch (err) {
      return abortarConservando('error_lectura_servidor', { intentos: intento, error: err?.message });
    }
    lecturasEditorial.productos += resProds.lecturas;
    lecturasEditorial.paginas += resProds.paginas;

    if (typeof onDespuesDePaginar === 'function') {
      await onDespuesDePaginar({ intento, revsInicial, totalLeidos: resProds.docs.length });
    }

    // 3. Revalidación de las 4 revisiones tras paginación
    let snapFinal;
    try {
      lecturasEditorial.raiz += 1;
      snapFinal = await dirRef.get();
    } catch (err) {
      return abortarConservando('error_lectura_raiz_final', { intentos: intento, error: err?.message });
    }
    if (!snapFinal || !snapFinal.exists) {
      return abortarConservando('comercio_inexistente', { intentos: intento, marcarPendiente: false });
    }
    const revsFinal = extraerRevisionesCatalogo(snapFinal.data() || {});
    const cambioPostPaginacion = detectarCambioRevisiones(revsInicial, revsFinal);
    if (cambioPostPaginacion) {
      if (intento < topeIntentos) continue;
      return abortarConservando('reintentos_agotados_cambio_concurrente', {
        intentos: intento,
        error: cambioPostPaginacion,
      });
    }

    // 4. Saneamiento definitivo en servidor (0 campos privados)
    const activos = [];
    for (const item of resProds.docs) {
      const proyectado = proyectarProducto(item.id, item.data, idStr);
      if (proyectado) activos.push(proyectado);
    }

    const mapaPrecios = {};
    const limiteMapa = Math.min(activos.length, 1000);
    for (let i = 0; i < limiteMapa; i++) {
      const p = activos[i];
      mapaPrecios[p.id_prod] = [Number(p.precio) || 0, p.agotado ? 1 : 0];
    }

    const maxRevPrev = maxRevisionNumerica(revsInicial);
    const sello = Math.max(Number(ahoraMs()) || Date.now(), maxRevPrev + 1);
    const versionIndice = JSON.stringify([String(sello), revInicial]);
    const nonce = String(generarNonce() || '').replace(/[^a-zA-Z0-9_-]/g, '') || 'n0';
    const rutaVersionada = 'productos/' + idStr + '/catalogo_base_' + sello + '_' + nonce + '.json';

    const paqueteJson = {
      v: sello,
      id: idStr,
      catalogo_version: sello,
      catalogo_estructura_rev: revInicial !== null && /^\d+$/.test(revInicial) ? Number(revInicial) : revInicial,
      disponibilidad_version: sello,
      precios_version: sello,
      version_indice: versionIndice,
      fuente: 'servidor_autoritativo',
      total: activos.length,
      p: activos,
    };
    const contenido = JSON.stringify(paqueteJson);

    // 5. Subida segura por Admin SDK (sin debilitar storage.rules)
    let subido;
    try {
      subido = await subir({ ruta: rutaVersionada, contenido, sello, nonce });
    } catch (err) {
      const msgErr = String(err?.code || err?.message || '');
      const esPermiso = /unauthorized|permission|forbidden|403/i.test(msgErr);
      return abortarConservando(esPermiso ? 'error_permisos_storage' : 'error_subida_storage', {
        intentos: intento,
        error: err?.message || msgErr,
      });
    }
    const urlJson = subido?.url;
    const rutaSubida = subido?.ruta || rutaVersionada;
    if (!urlJson) {
      return abortarConservando('error_url_storage', { intentos: intento });
    }

    if (typeof onAntesDeTransaccion === 'function') {
      await onAntesDeTransaccion({ intento, revsInicial, sello, rutaSubida, urlJson });
    }

    // 6. Transacción final de publicación sobre las 4 revisiones (cero retrocesos)
    let resTx;
    try {
      resTx = await db.runTransaction(async (tx) => {
        lecturasEditorial.transaccion += 1;
        const snapTx = await tx.get(dirRef);
        if (!snapTx || !snapTx.exists) {
          return { ok: false, conflicto: 'comercio_inexistente' };
        }
        const dTx = snapTx.data() || {};
        const revsTx = extraerRevisionesCatalogo(dTx);
        const verTx = revsTx.catalogo_version || 0;

        if (verTx >= sello || (revsInicial.catalogo_version !== null && revsTx.catalogo_version !== null && revsTx.catalogo_version > revsInicial.catalogo_version)) {
          return { ok: false, conflicto: 'publicacion_mas_reciente_existente', verTx };
        }
        const cambioTx = detectarCambioRevisiones(revsInicial, revsTx);
        if (cambioTx) {
          return { ok: false, conflicto: cambioTx, revsTx };
        }
        const maxRevTx = maxRevisionNumerica(revsTx);
        if (sello <= maxRevTx) {
          return { ok: false, conflicto: 'retroceso_version_bloqueado', maxRevTx };
        }

        const retencion = calcularRetencionVersionesJson(
          dTx.catalogo_json_historial,
          dTx.catalogo_json_ruta,
          rutaSubida,
          conservarVersiones,
        );

        tx.set(dirRef, {
          catalogo_json_url: urlJson,
          catalogo_json_ruta: rutaSubida,
          catalogo_json_historial: retencion.conservadas,
          catalogo_version: sello,
          precios_version: Math.max(sello, revsTx.precios_version || 0),
          disponibilidad_version: Math.max(sello, revsTx.disponibilidad_version || 0),
          mapa_precios: mapaPrecios,
          fecha_actualizacion: new Date(sello).toISOString(),
        }, { merge: true });

        return { ok: true, retencion };
      });
    } catch (err) {
      try { await eliminar(rutaSubida); } catch {}
      return abortarConservando('error_transaccion_publicacion', { intentos: intento, error: err?.message });
    }

    if (!resTx || !resTx.ok) {
      try { await eliminar(rutaSubida); } catch {}
      const reintentables = [
        'revision_estructural_cambio',
        'disponibilidad_version_cambio',
        'precios_version_cambio',
        'retroceso_version_bloqueado',
      ];
      if (reintentables.includes(resTx?.conflicto)) {
        if (intento < topeIntentos) continue;
        return abortarConservando('reintentos_agotados_conflicto_publicacion', {
          intentos: intento,
          error: resTx.conflicto,
        });
      }
      if (resTx?.conflicto === 'publicacion_mas_reciente_existente' || resTx?.conflicto === 'catalogo_version_cambio') {
        return abortarConservando('publicacion_obsoleta_descartada', {
          intentos: intento,
          marcarPendiente: false,
        });
      }
      return abortarConservando(resTx?.conflicto || 'conflicto_publicacion', { intentos: intento });
    }

    // 7. Limpieza segura de versiones históricas antiguas fuera de la ventana de retención
    const retencion = resTx.retencion || { conservadas: [rutaSubida], obsoletas: [] };
    const versionesLimpiadas = [];
    for (const rutaVieja of retencion.obsoletas) {
      try {
        await eliminar(rutaVieja);
        versionesLimpiadas.push(rutaVieja);
      } catch {}
    }

    const reintentos = intento - 1;
    registrarMetricas(reintentos);
    return {
      success: true,
      publicado: true,
      pendiente: false,
      conservoUltimoValido: false,
      fuente: 'servidor_autoritativo',
      version: sello,
      catalogo_version: sello,
      catalogo_estructura_rev: paqueteJson.catalogo_estructura_rev,
      disponibilidad_version: sello,
      precios_version: sello,
      version_indice: versionIndice,
      url: urlJson,
      ruta: rutaSubida,
      total: activos.length,
      intentos: intento,
      reintentos,
      versionesConservadas: retencion.conservadas,
      versionesLimpiadas,
      lecturasEditorial: { ...lecturasEditorial },
    };
  }

  return abortarConservando('reintentos_agotados', { intentos: topeIntentos });
}

module.exports = {
  extraerRevisionesCatalogo,
  detectarCambioRevisiones,
  calcularRetencionVersionesJson,
  compilarYPublicarCatalogoServidor,
};
