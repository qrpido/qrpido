'use strict';

/**
 * Contadores técnicos atómicos en wa_telemetria_uso/{comercioId}_{YYYY-MM} (GWA-05 + GWA-10).
 * - Estrictamente medición técnica (mensajes, sesiones 24h, tokens, llamadas, pre-órdenes, capas 0/1/2).
 * - Sin lógica de facturación, tarifas ni cobros en esta fase.
 */

const admin = require('firebase-admin');

// Referencia medida en pruebas GWA-07 para estimar tokens ahorrados en turnos Capa 0 ($0 tokens)
const TOKENS_ESTIMADOS_POR_TURNO_IA = 411;

function obtenerPeriodoMensual(ahoraMs = Date.now()) {
  const d = new Date(ahoraMs - 5*3600000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function construirIdTelemetria(comercioId, periodo) {
  return `${comercioId}_${periodo}`;
}

async function registrarUsoAtomico({
  db,
  comercioId,
  ahoraMs = Date.now(),
  mensajesEntrantes = 0,
  mensajesSalientes = 0,
  sesionesVentana24h = 0,
  tokensEntradaGemini = 0,
  tokensSalidaGemini = 0,
  llamadasGemini = 0,
  preordenesCreadas = 0,
  bloqueosRateLimit = 0,
  degradacionesLimite = 0,
  turnosCapa0CeroTokens = 0,
  turnosCapa1Playbook = 0,
  turnosCapa2Ia = 0,
  tokensAhorradosEst = 0,
  respuestasDeterministas = 0,
  intervencionesHumanas = 0,
}) {
  const periodo = obtenerPeriodoMensual(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const ref = db.collection('wa_telemetria_uso').doc(docId);
  const inc = admin.firestore.FieldValue.increment;

  const payload = {
    comercioId,
    periodo,
    actualizado_en_ms: ahoraMs,
  };

  if (mensajesEntrantes) payload.mensajes_entrantes = inc(mensajesEntrantes);
  if (mensajesSalientes) payload.mensajes_salientes = inc(mensajesSalientes);
  if (sesionesVentana24h) payload.sesiones_ventana_24h = inc(sesionesVentana24h);
  if (tokensEntradaGemini) payload.tokens_entrada_gemini = inc(tokensEntradaGemini);
  if (tokensSalidaGemini) payload.tokens_salida_gemini = inc(tokensSalidaGemini);
  if (tokensEntradaGemini || tokensSalidaGemini) {
    payload.tokens_totales_gemini = inc(tokensEntradaGemini + tokensSalidaGemini);
  }
  if (llamadasGemini) payload.llamadas_gemini = inc(llamadasGemini);
  if (preordenesCreadas) payload.preordenes_creadas = inc(preordenesCreadas);
  if (bloqueosRateLimit) payload.bloqueos_rate_limit = inc(bloqueosRateLimit);
  if (degradacionesLimite) payload.degradaciones_limite = inc(degradacionesLimite);
  if (turnosCapa0CeroTokens) payload.turnos_capa0_cero_tokens = inc(turnosCapa0CeroTokens);
  if (turnosCapa1Playbook) payload.turnos_capa1_playbook = inc(turnosCapa1Playbook);
  if (turnosCapa2Ia) payload.turnos_capa2_ia = inc(turnosCapa2Ia);
  if (tokensAhorradosEst) payload.tokens_ahorrados_est = inc(tokensAhorradosEst);
  if (respuestasDeterministas) payload.respuestas_deterministas = inc(respuestasDeterministas);
  if (intervencionesHumanas) payload.intervenciones_humanas = inc(intervencionesHumanas);

  await ref.set(payload, { merge: true });

  return { docId, periodo };
}

async function leerUsoPeriodo({ db, comercioId, ahoraMs = Date.now() }) {
  const periodo = obtenerPeriodoMensual(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const snap = await db.collection('wa_telemetria_uso').doc(docId).get();
  const data = snap.exists ? snap.data() : {};

  return {
    docId,
    comercioId,
    periodo,
    mensajes_entrantes: Number(data.mensajes_entrantes || 0),
    mensajes_salientes: Number(data.mensajes_salientes || 0),
    sesiones_ventana_24h: Number(data.sesiones_ventana_24h || 0),
    tokens_entrada_gemini: Number(data.tokens_entrada_gemini || 0),
    tokens_salida_gemini: Number(data.tokens_salida_gemini || 0),
    tokens_totales_gemini: Number(data.tokens_totales_gemini || 0),
    llamadas_gemini: Number(data.llamadas_gemini || 0),
    preordenes_creadas: Number(data.preordenes_creadas || 0),
    bloqueos_rate_limit: Number(data.bloqueos_rate_limit || 0),
    degradaciones_limite: Number(data.degradaciones_limite || 0),
    turnos_capa0_cero_tokens: Number(data.turnos_capa0_cero_tokens || 0),
    turnos_capa1_playbook: Number(data.turnos_capa1_playbook || 0),
    turnos_capa2_ia: Number(data.turnos_capa2_ia || 0),
    tokens_ahorrados_est: Number(data.tokens_ahorrados_est || 0),
    respuestas_deterministas: Number(
      data.respuestas_deterministas ??
        (Number(data.turnos_capa0_cero_tokens || 0) + Number(data.turnos_transaccionales || 0)),
    ),
    consultas_ia: Number(data.llamadas_ia ?? data.llamadas_gemini ?? 0),
    tokens_consumidos: Number(data.tokens_ia ?? data.tokens_totales_gemini ?? 0),
    intervenciones_humanas: Number(data.intervenciones_humanas || 0),
  };
}


function formatearCsvResumen(filas = []) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const head = [
    'comercioId',
    'periodo',
    'mensajes_recibidos',
    'respuestas_deterministas',
    'consultas_ia',
    'tokens_consumidos',
    'intervenciones_humanas',
  ].join(',');
  const body = filas.map((f) =>
    [
      esc(f.comercioId),
      esc(f.periodo),
      Number(f.mensajes_entrantes || 0),
      Number(f.respuestas_deterministas || 0),
      Number(f.consultas_ia || 0),
      Number(f.tokens_consumidos || 0),
      Number(f.intervenciones_humanas || 0),
    ].join(','),
  );
  return [head, ...body].join('\n');
}

module.exports = {
  formatearCsvResumen,
  TOKENS_ESTIMADOS_POR_TURNO_IA,
  obtenerPeriodoMensual,
  construirIdTelemetria,
  registrarUsoAtomico,
  leerUsoPeriodo,
  leerUsoMensual: leerUsoPeriodo,
};
