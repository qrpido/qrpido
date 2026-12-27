'use strict';

/**
 * GEOKATU GK45.3.2 (I1.5) · Diagnóstico de SOLO LECTURA para identificar
 * archivos catalogo_base.json históricos que carecen de metadatos estructurales
 * o están desactualizados frente a Directorio/{uid}.
 * Jamás modifica Firestore ni Storage.
 */

const { construirVersionIndice, validarVersionPaquete } = require('./catalogoIndex');

async function diagnosticarIndicesJsonComercios({
  db,
  fetchJson = null,
  comercioIds = null,
  limite = 100,
}) {
  const fetcher = typeof fetchJson === 'function'
    ? fetchJson
    : (typeof fetch === 'function' ? async (u) => { const r = await fetch(u); return r.ok ? r.json() : null; } : null);

  let docs = [];
  if (Array.isArray(comercioIds) && comercioIds.length) {
    const snaps = await Promise.all(comercioIds.map((id) => db.collection('Directorio').doc(String(id)).get()));
    docs = snaps.filter((s) => s && s.exists);
  } else {
    const snap = await db.collection('Directorio').limit(Math.max(1, Math.min(Number(limite) || 100, 500))).get();
    docs = snap?.docs || [];
  }

  const comercios = [];
  const resumen = {
    revisados: docs.length,
    vigentes: 0,
    requierenRegeneracion: 0,
    sinJson: 0,
    errorDescarga: 0,
    conIndiceCompactoVigente: 0,
  };

  for (const d of docs) {
    const uid = d.id;
    const data = d.data() || {};
    const metaRoot = {
      catalogo_version: data.catalogo_version ?? null,
      catalogo_estructura_rev: data.catalogo_estructura_rev ?? null,
    };
    const versionEsperada = construirVersionIndice(metaRoot);
    const urlJson = data.catalogo_json_url || null;

    let compactoVigente = false;
    try {
      const idxSnap = await db.collection('Directorio').doc(uid).collection('catalogo_indices').doc('compacto').get();
      if (idxSnap && idxSnap.exists) {
        compactoVigente = validarVersionPaquete(idxSnap.data(), versionEsperada, metaRoot, uid);
      }
    } catch {}
    if (compactoVigente) resumen.conIndiceCompactoVigente += 1;

    if (!urlJson) {
      resumen.sinJson += 1;
      comercios.push({
        comercioId: uid,
        nombre: data.nombre || null,
        estadoJson: 'sin_json',
        requiereRegeneracion: Boolean(metaRoot.catalogo_version != null || metaRoot.catalogo_estructura_rev != null),
        compactoVigente,
        versionEsperada,
      });
      continue;
    }

    if (!fetcher) {
      comercios.push({
        comercioId: uid,
        nombre: data.nombre || null,
        estadoJson: 'no_verificado_sin_fetcher',
        requiereRegeneracion: false,
        compactoVigente,
        versionEsperada,
      });
      continue;
    }

    try {
      const paq = await fetcher(urlJson);
      if (!paq || typeof paq !== 'object') {
        resumen.errorDescarga += 1;
        resumen.requierenRegeneracion += 1;
        comercios.push({
          comercioId: uid,
          nombre: data.nombre || null,
          estadoJson: 'json_inaccesible_o_invalido',
          requiereRegeneracion: true,
          compactoVigente,
          versionEsperada,
        });
        continue;
      }

      const paqCom = String(paq.comercioId ?? paq.id ?? '').trim();
      const tieneEr = paq.catalogo_estructura_rev !== undefined && paq.catalogo_estructura_rev !== null;
      const tieneVersionIdx = typeof paq.version_indice === 'string' && paq.version_indice.trim().length > 0;
      const valido = validarVersionPaquete(paq, versionEsperada, metaRoot, uid);

      let motivo = 'vigente';
      if (paqCom && paqCom !== uid) motivo = 'comercio_distinto';
      else if (!valido && metaRoot.catalogo_estructura_rev != null && !tieneEr) motivo = 'sin_metadatos_estructurales';
      else if (!valido) motivo = 'desactualizado';
      else if (!tieneVersionIdx) motivo = 'formato_legado_sin_version_compuesta';

      const requiereRegeneracion = motivo !== 'vigente';
      if (requiereRegeneracion) resumen.requierenRegeneracion += 1;
      else resumen.vigentes += 1;

      comercios.push({
        comercioId: uid,
        nombre: data.nombre || null,
        estadoJson: motivo,
        requiereRegeneracion,
        compactoVigente,
        versionEsperada,
        versionJson: paq.version_indice || null,
        estructuraRevJson: paq.catalogo_estructura_rev ?? null,
      });
    } catch (err) {
      resumen.errorDescarga += 1;
      resumen.requierenRegeneracion += 1;
      comercios.push({
        comercioId: uid,
        nombre: data.nombre || null,
        estadoJson: 'error_descarga',
        detalle: err.message,
        requiereRegeneracion: true,
        compactoVigente,
        versionEsperada,
      });
    }
  }

  return {
    soloLectura: true,
    resumen,
    comercios,
  };
}

if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'geo-katu' });
    const rep = await diagnosticarIndicesJsonComercios({ db: admin.firestore() });
    console.log(JSON.stringify(rep, null, 2));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

module.exports = {
  diagnosticarIndicesJsonComercios,
};
