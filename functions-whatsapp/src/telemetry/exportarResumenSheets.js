'use strict';
const { obtenerPeriodoMensual, formatearCsvResumen } = require('./usageCounters');

if (require.main === module) {
  (async () => {
    const periodo = process.argv[2] || obtenerPeriodoMensual();
    const admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'geo-katu' });
    const db = admin.firestore();
    const snap = await db.collection('wa_telemetria_uso').where('periodo', '==', periodo).get();
    const filas = snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        comercioId: data.comercioId || d.id.replace('_' + periodo, ''),
        periodo,
        mensajes_entrantes: Number(data.mensajes_entrantes || 0),
        respuestas_deterministas: Number(
          data.respuestas_deterministas ??
            (Number(data.turnos_capa0_cero_tokens || 0) + Number(data.turnos_transaccionales || 0)),
        ),
        consultas_ia: Number(data.llamadas_ia ?? data.llamadas_gemini ?? 0),
        tokens_consumidos: Number(data.tokens_ia ?? data.tokens_totales_gemini ?? 0),
        intervenciones_humanas: Number(data.intervenciones_humanas || 0),
      };
    });
    console.log(formatearCsvResumen(filas));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
