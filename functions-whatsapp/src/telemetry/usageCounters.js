'use strict';

/**
 * Contadores atómicos de uso por periodo en wa_telemetria_uso (GWA-05).
 * Usa FieldValue.increment() para garantizar exactitud bajo alta concurrencia sin colisiones.
 */

const { FieldValue } = require('firebase-admin/firestore');

function obtenerPeriodoYYYYMM(ahoraMs = Date.now()) {
  const d = new Date(ahoraMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function construirIdTelemetria(comercioId, periodo) {
  return `${comercioId}__${periodo}`;
}

async function registrarUsoAtomico({
  db,
  comercioId,
  ahoraMs = Date.now(),
  mensajesEntrantes = 0,
  mensajesSalientes = 0,
  sesionesVentana24h = 0,
  enviosFueraVentana24h = 0,
  tokensEntradaGemini = 0,
  tokensSalidaGemini = 0,
  llamadasGemini = 0,
  preordenesCreadas = 0,
  degradacionesLimite = 0,
  bloqueosRateLimit = 0,
}) {
  const periodo = obtenerPeriodoYYYYMM(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const ref = db.collection('wa_telemetria_uso').doc(docId);

  const payload = {
    comercioId,
    periodo,
    actualizado_en_ms: ahoraMs,
  };

  if (mensajesEntrantes) payload.mensajes_entrantes = FieldValue.increment(mensajesEntrantes);
  if (mensajesSalientes) payload.mensajes_salientes = FieldValue.increment(mensajesSalientes);
  if (sesionesVentana24h) payload.sesiones_ventana_24h = FieldValue.increment(sesionesVentana24h);
  if (enviosFueraVentana24h) payload.envios_fuera_ventana_24h = FieldValue.increment(enviosFueraVentana24h);
  if (tokensEntradaGemini) payload.tokens_entrada_gemini = FieldValue.increment(tokensEntradaGemini);
  if (tokensSalidaGemini) payload.tokens_salida_gemini = FieldValue.increment(tokensSalidaGemini);
  if (tokensEntradaGemini || tokensSalidaGemini) {
    payload.tokens_totales_gemini = FieldValue.increment(tokensEntradaGemini + tokensSalidaGemini);
  }
  if (llamadasGemini) payload.llamadas_gemini = FieldValue.increment(llamadasGemini);
  if (preordenesCreadas) payload.preordenes_creadas = FieldValue.increment(preordenesCreadas);
  if (degradacionesLimite) payload.degradaciones_limite = FieldValue.increment(degradacionesLimite);
  if (bloqueosRateLimit) payload.bloqueos_rate_limit = FieldValue.increment(bloqueosRateLimit);

  await ref.set(payload, { merge: true });
  return { docId, periodo };
}

async function leerUsoPeriodo({ db, comercioId, ahoraMs = Date.now() }) {
  const periodo = obtenerPeriodoYYYYMM(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const snap = await db.collection('wa_telemetria_uso').doc(docId).get();
  if (!snap.exists) {
    return {
      comercioId,
      periodo,
      mensajes_entrantes: 0,
      mensajes_salientes: 0,
      sesiones_ventana_24h: 0,
      envios_fuera_ventana_24h: 0,
      tokens_entrada_gemini: 0,
      tokens_salida_gemini: 0,
      tokens_totales_gemini: 0,
      llamadas_gemini: 0,
      preordenes_creadas: 0,
      degradaciones_limite: 0,
      bloqueos_rate_limit: 0,
    };
  }
  const d = snap.data() || {};
  return {
    comercioId,
    periodo,
    mensajes_entrantes: Number(d.mensajes_entrantes || 0),
    mensajes_salientes: Number(d.mensajes_salientes || 0),
    sesiones_ventana_24h: Number(d.sesiones_ventana_24h || 0),
    envios_fuera_ventana_24h: Number(d.envios_fuera_ventana_24h || 0),
    tokens_entrada_gemini: Number(d.tokens_entrada_gemini || 0),
    tokens_salida_gemini: Number(d.tokens_salida_gemini || 0),
    tokens_totales_gemini: Number(d.tokens_totales_gemini || 0),
    llamadas_gemini: Number(d.llamadas_gemini || 0),
    preordenes_creadas: Number(d.preordenes_creadas || 0),
    degradaciones_limite: Number(d.degradaciones_limite || 0),
    bloqueos_rate_limit: Number(d.bloqueos_rate_limit || 0),
  };
}

module.exports = {
  obtenerPeriodoYYYYMM,
  construirIdTelemetria,
  registrarUsoAtomico,
  leerUsoPeriodo,
};
