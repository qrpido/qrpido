'use strict';
const { obtenerPeriodoMensual, proyectarFilaUso, formatearCsvResumen } = require('./usageCounters');

function construirFilasResumen(docs = [], periodo = '') {
  return (Array.isArray(docs) ? docs : []).map((d) => {
    const data = (typeof d.data === 'function' ? d.data() : d.data) || {};
    const idDoc = String(d.id || '');
    const comercioId = data.comercioId || (periodo ? idDoc.replace('_' + periodo, '') : idDoc);
    return proyectarFilaUso(data, comercioId, periodo || data.periodo || '', idDoc);
  });
}

async function exportarResumenCsvPeriodo({ db, periodo = obtenerPeriodoMensual() }) {
  const snap = await db.collection('wa_telemetria_uso').where('periodo', '==', periodo).get();
  const filas = construirFilasResumen(snap?.docs || [], periodo);
  return formatearCsvResumen(filas, { incluirEficiencia: true });
}

if (require.main === module) {
  (async () => {
    const periodo = process.argv[2] || obtenerPeriodoMensual();
    const admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'geo-katu' });
    const db = admin.firestore();
    console.log(await exportarResumenCsvPeriodo({ db, periodo }));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

module.exports = {
  construirFilasResumen,
  exportarResumenCsvPeriodo,
};
