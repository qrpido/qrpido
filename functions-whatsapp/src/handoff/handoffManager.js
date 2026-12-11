'use strict';

/**
 * Gestor de escalamiento humano (handoff) por conversación (GWA-04).
 * - Pausa las respuestas automáticas del bot para un chat específico.
 * - Registra notificación para el comercio conservando todo el historial.
 * - Permite reactivación manual o automática por expiración de pausa.
 */

const DEFAULT_HANDOFF_PAUSA_MS = 60 * 60 * 1000; // 1 hora por defecto si se define expiración

async function activarHandoff({
  db,
  conversacionId,
  comercioId,
  clienteWaId,
  motivo = 'SOLICITUD_CLIENTE',
  activadoPor = 'cliente',
  duracionPausaMs = DEFAULT_HANDOFF_PAUSA_MS,
  ahoraMs = Date.now(),
}) {
  const pausaHastaMs =
    typeof duracionPausaMs === 'number' && duracionPausaMs > 0 ? ahoraMs + duracionPausaMs : null;

  const ref = db.collection('wa_conversaciones').doc(conversacionId);
  await ref.set(
    {
      comercioId,
      cliente_wa_id: clienteWaId,
      handoff_activo: true,
      handoff_motivo: String(motivo || 'SOLICITUD_CLIENTE').slice(0, 200),
      handoff_activado_por: activadoPor,
      handoff_activado_en_ms: ahoraMs,
      handoff_pausa_hasta_ms: pausaHastaMs,
      notificacion_comercio: {
        pendiente: true,
        tipo: 'handoff_solicitado',
        creada_en_ms: ahoraMs,
        motivo: String(motivo || 'SOLICITUD_CLIENTE').slice(0, 200),
      },
      actualizado_en_ms: ahoraMs,
    },
    { merge: true }
  );

  return {
    handoffActivo: true,
    pausaHastaMs,
    motivo,
  };
}

async function desactivarHandoff({
  db,
  conversacionId,
  reactivadoPor = 'comercio',
  ahoraMs = Date.now(),
}) {
  const ref = db.collection('wa_conversaciones').doc(conversacionId);
  await ref.set(
    {
      handoff_activo: false,
      handoff_pausa_hasta_ms: null,
      handoff_reactivado_por: reactivadoPor,
      handoff_reactivado_en_ms: ahoraMs,
      notificacion_comercio: {
        pendiente: false,
        resuelta_en_ms: ahoraMs,
      },
      actualizado_en_ms: ahoraMs,
    },
    { merge: true }
  );

  return { handoffActivo: false, reactivadoPor };
}

async function verificarHandoffActivo({ db, conversacionId, ahoraMs = Date.now() }) {
  const ref = db.collection('wa_conversaciones').doc(conversacionId);
  const snap = await ref.get();
  if (!snap.exists) {
    return { activo: false, expirado: false };
  }

  const d = snap.data() || {};
  if (d.handoff_activo !== true) {
    return { activo: false, expirado: false };
  }

  // Si tiene tiempo de expiración y ya venció, reactivar automáticamente sin perder historial
  if (typeof d.handoff_pausa_hasta_ms === 'number' && ahoraMs >= d.handoff_pausa_hasta_ms) {
    await desactivarHandoff({
      db,
      conversacionId,
      reactivadoPor: 'expiracion_automatica',
      ahoraMs,
    });
    return { activo: false, expirado: true };
  }

  return {
    activo: true,
    expirado: false,
    motivo: d.handoff_motivo || null,
    pausaHastaMs: d.handoff_pausa_hasta_ms || null,
  };
}

module.exports = {
  DEFAULT_HANDOFF_PAUSA_MS,
  activarHandoff,
  desactivarHandoff,
  verificarHandoffActivo,
};
