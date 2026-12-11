'use strict';

const crypto = require('node:crypto');

const VENTANA_24H_MS = 24 * 60 * 60 * 1000;

function construirIdConversacion(comercioId, waId) {
  const c = String(comercioId || '').trim();
  const w = String(waId || '').trim();
  if (!c || !w) throw new Error('CONVERSACION_ID_INVALIDO');
  const hash = crypto.createHash('sha256').update(`${c}:${w}`).digest('hex').slice(0, 32);
  return `${c}__${hash}`;
}

/**
 * Registra/actualiza la marca temporal de la ventana gratuita de 24h iniciada por el cliente.
 */
async function registrarMensajeEntranteVentana24h(db, { comercioId, waId, nombreCliente = '', timestampMensajeMs, nowMs = Date.now() }) {
  const conversacionId = construirIdConversacion(comercioId, waId);
  const baseMs = Number.isFinite(timestampMensajeMs) && timestampMensajeMs > 0 ? timestampMensajeMs : nowMs;
  const expiraEnMs = baseMs + VENTANA_24H_MS;
  const ref = db.collection('wa_conversaciones').doc(conversacionId);

  await ref.set(
    {
      comercioId,
      wa_id: String(waId),
      nombre_cliente: String(nombreCliente || '').slice(0, 120),
      ultimo_mensaje_cliente_en_ms: baseMs,
      ventana_24h_expira_en_ms: expiraEnMs,
      actualizado_en_ms: nowMs,
    },
    { merge: true }
  );

  const snap = await ref.get();
  return {
    conversacionId,
    conversacion: snap.data() || {
      comercioId,
      wa_id: String(waId),
      ultimo_mensaje_cliente_en_ms: baseMs,
      ventana_24h_expira_en_ms: expiraEnMs,
    },
  };
}

function estaEnVentana24h(conversacion, nowMs = Date.now()) {
  const expira = conversacion?.ventana_24h_expira_en_ms;
  return typeof expira === 'number' && Number.isFinite(expira) && nowMs <= expira;
}

function puedeEnviarSaliente(tenant, conversacion, { tipoMensaje = 'texto', nowMs = Date.now() } = {}) {
  if (estaEnVentana24h(conversacion, nowMs)) {
    return { permitido: true, motivo: 'dentro_ventana_24h' };
  }
  const permiteFuera = tenant?.limites?.permitir_fuera_ventana_24h === true;
  if (permiteFuera && tipoMensaje === 'plantilla') {
    return { permitido: true, motivo: 'plantilla_autorizada_fuera_24h' };
  }
  return { permitido: false, motivo: 'fuera_ventana_24h_bloqueado' };
}

module.exports = {
  VENTANA_24H_MS,
  construirIdConversacion,
  registrarMensajeEntranteVentana24h,
  estaEnVentana24h,
  puedeEnviarSaliente,
};
