'use strict';

/**
 * GEOKATU GK45.3.1 (H7) · Diagnóstico de SOLO LECTURA para registros heredados GWA-12.
 * Jamás ejecuta .set(), .update() ni .delete() en Firestore.
 */

const { COLECCIONES_V12 } = require('./commercialEngine');
const { ESTADOS_ACTIVOS_RETOMA } = require('./retomaScheduler');
const { ESTADOS_TICKET_CONCILIACION } = require('./edtConciliationBridge');

async function diagnosticarRegistrosHeredadosV12({ db, ahoraMs = Date.now(), limite = 500 }) {
  const cap = Math.max(1, Math.min(Number(limite) || 500, 1000));

  const [sessSnap, tktSnap, lockSnap] = await Promise.all([
    db.collection(COLECCIONES_V12.sessions).where('estado_comercial', 'in', ESTADOS_ACTIVOS_RETOMA).limit(cap).get(),
    db.collection(COLECCIONES_V12.tickets).where('status', '==', ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION).limit(cap).get(),
    db.collection(COLECCIONES_V12.slotLocks).where('status', '==', 'BLOQUEADO').limit(cap).get(),
  ]);

  const sesionesSinProximaAccion = [];
  const sesionesCerrarOHumano = [];
  for (const d of sessSnap?.docs || []) {
    const s = d.data() || {};
    const tieneProxima = typeof s.proxima_accion_ms === 'number' && Number.isFinite(s.proxima_accion_ms);
    const ult = Number(s.last_user_msg_ms || s.actualizado_en_ms || 0);
    const ventanaHasta = Number(s.ventana_24h_expira_en_ms || (ult ? ult + 86400000 : 0));
    const fueraVentana = Boolean(ventanaHasta && ventanaHasta <= ahoraMs + 60000);
    if (s.handoff_activo === true || fueraVentana) {
      sesionesCerrarOHumano.push({
        id: d.id,
        comercioId: s.comercioId || null,
        motivo: s.handoff_activo === true ? 'handoff_activo' : 'ventana_24h_cerrada',
      });
    } else if (!tieneProxima) {
      sesionesSinProximaAccion.push({
        id: d.id,
        comercioId: s.comercioId || null,
        estado_comercial: s.estado_comercial || null,
      });
    }
  }

  const ticketsSinVencimiento = [];
  for (const d of tktSnap?.docs || []) {
    const t = d.data() || {};
    const valido = typeof t.expires_at_ms === 'number' && Number.isFinite(t.expires_at_ms) && t.expires_at_ms > 0;
    if (!valido) {
      ticketsSinVencimiento.push({ id: d.id, comercioId: t.comercioId || null });
    }
  }

  const bloqueosHeredados = [];
  for (const d of lockSnap?.docs || []) {
    const l = d.data() || {};
    const valido = typeof l.expires_at_ms === 'number' && Number.isFinite(l.expires_at_ms) && l.expires_at_ms > 0;
    if (!valido) {
      bloqueosHeredados.push({ id: d.id, comercioId: l.comercioId || null, slot_key: l.slot_key || null });
    }
  }

  const totalAfectados =
    sesionesSinProximaAccion.length +
    sesionesCerrarOHumano.length +
    ticketsSinVencimiento.length +
    bloqueosHeredados.length;

  return {
    soloLectura: true,
    ahoraMs,
    revisados: {
      sesiones: (sessSnap?.docs || []).length,
      tickets: (tktSnap?.docs || []).length,
      bloqueos: (lockSnap?.docs || []).length,
    },
    totales: {
      sesionesSinProximaAccion: sesionesSinProximaAccion.length,
      sesionesCerrarOHumano: sesionesCerrarOHumano.length,
      ticketsSinVencimiento: ticketsSinVencimiento.length,
      bloqueosHeredados: bloqueosHeredados.length,
      totalAfectados,
    },
    requiereMigracion: totalAfectados > 0,
    muestra: {
      sesionesSinProximaAccion: sesionesSinProximaAccion.slice(0, 20),
      sesionesCerrarOHumano: sesionesCerrarOHumano.slice(0, 20),
      ticketsSinVencimiento: ticketsSinVencimiento.slice(0, 20),
      bloqueosHeredados: bloqueosHeredados.slice(0, 20),
    },
  };
}

if (require.main === module) {
  (async () => {
    const admin = require('firebase-admin');
    if (!admin.apps.length) admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'geo-katu' });
    const rep = await diagnosticarRegistrosHeredadosV12({ db: admin.firestore() });
    console.log(JSON.stringify(rep, null, 2));
  })().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}

module.exports = {
  diagnosticarRegistrosHeredadosV12,
};
