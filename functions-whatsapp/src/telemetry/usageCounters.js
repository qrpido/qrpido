'use strict';

/**
 * Contadores técnicos atómicos en wa_telemetria_uso/{comercioId}_{YYYY-MM} (GWA-05 + GWA-10 + GK45.3.1).
 * Consolida métricas de negocio y los 11 indicadores de eficiencia de Firestore en una sola escritura/batch.
 */

const admin = require('firebase-admin');

const TOKENS_ESTIMADOS_POR_TURNO_IA = 411;

const CAMPOS_EFICIENCIA = Object.freeze([
  'lecturas_catalogo',
  'lecturas_inventario',
  'lecturas_sesion',
  'lecturas_validacion_pedido',
  'lecturas_programadas',
  'cache_hits',
  'cache_misses',
  'documentos_recuperados',
  'documentos_utilizados',
  'reintentos_transaccion',
  'latencia_consulta_ms',
]);

function obtenerPeriodoMensual(ahoraMs = Date.now()) {
  const d = new Date(ahoraMs - 5 * 3600000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function construirIdTelemetria(comercioId, periodo) {
  return `${comercioId}_${periodo}`;
}

function crearAcumuladorTelemetria() {
  const acc = {};
  for (const k of CAMPOS_EFICIENCIA) acc[k] = 0;
  return acc;
}

function construirPayloadUso({
  comercioId,
  ahoraMs = Date.now(),
  mensajesEntrantes = 0,
  mensajesSalientes = 0,
  fallosEnvio = 0,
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
  turnosTransaccionales = 0,
  tokensAhorradosEst = 0,
  respuestasDeterministas = 0,
  intervencionesHumanas = 0,
  eficiencia = null,
}) {
  const periodo = obtenerPeriodoMensual(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const inc = admin.firestore.FieldValue.increment;

  const payload = {
    comercioId,
    periodo,
    actualizado_en_ms: ahoraMs,
  };

  if (mensajesEntrantes) payload.mensajes_entrantes = inc(mensajesEntrantes);
  if (mensajesSalientes) payload.mensajes_salientes = inc(mensajesSalientes);
  if (fallosEnvio) payload.fallos_envio = inc(fallosEnvio);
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
  if (turnosTransaccionales) payload.turnos_transaccionales = inc(turnosTransaccionales);
  if (tokensAhorradosEst) payload.tokens_ahorrados_est = inc(tokensAhorradosEst);
  if (respuestasDeterministas) payload.respuestas_deterministas = inc(respuestasDeterministas);
  if (intervencionesHumanas) payload.intervenciones_humanas = inc(intervencionesHumanas);

  if (eficiencia && typeof eficiencia === 'object') {
    for (const k of CAMPOS_EFICIENCIA) {
      const n = Math.round(Number(eficiencia[k] || 0));
      if (n > 0) payload[k] = inc(n);
    }
  }

  return { docId, periodo, payload };
}

function refTelemetria(db, docId) {
  return typeof db.collection === 'function'
    ? db.collection('wa_telemetria_uso').doc(docId)
    : db.doc('wa_telemetria_uso/' + docId);
}

function aplicarTelemetriaEnBatch({ db, batch, ...opts }) {
  const { docId, periodo, payload } = construirPayloadUso(opts);
  const ref = refTelemetria(db, docId);
  batch.set(ref, payload, { merge: true });
  return { docId, periodo, payload };
}

async function registrarUsoAtomico({ db, ...opts }) {
  const { docId, periodo, payload } = construirPayloadUso(opts);
  const ref = refTelemetria(db, docId);
  await ref.set(payload, { merge: true });
  return { docId, periodo };
}

function proyectarFilaUso(data = {}, comercioId = '', periodo = '', docId = '') {
  const out = {
    docId: docId || construirIdTelemetria(comercioId, periodo),
    comercioId,
    periodo,
    mensajes_entrantes: Number(data.mensajes_entrantes || 0),
    mensajes_salientes: Number(data.mensajes_salientes || 0),
    fallos_envio: Number(data.fallos_envio || 0),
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
    turnos_transaccionales: Number(data.turnos_transaccionales || 0),
    tokens_ahorrados_est: Number(data.tokens_ahorrados_est || 0),
    respuestas_deterministas: Number(
      data.respuestas_deterministas ??
        (Number(data.turnos_capa0_cero_tokens || 0) + Number(data.turnos_transaccionales || 0)),
    ),
    consultas_ia: Number(data.llamadas_ia ?? data.llamadas_gemini ?? 0),
    tokens_consumidos: Number(data.tokens_ia ?? data.tokens_totales_gemini ?? 0),
    intervenciones_humanas: Number(data.intervenciones_humanas || 0),
  };
  for (const k of CAMPOS_EFICIENCIA) {
    out[k] = Number(data[k] || 0);
  }
  return out;
}

async function leerUsoPeriodo({ db, comercioId, ahoraMs = Date.now() }) {
  const periodo = obtenerPeriodoMensual(ahoraMs);
  const docId = construirIdTelemetria(comercioId, periodo);
  const snap = await refTelemetria(db, docId).get();
  const data = snap && snap.exists ? snap.data() : {};
  return proyectarFilaUso(data, comercioId, periodo, docId);
}

function formatearCsvResumen(filas = [], { incluirEficiencia = true } = {}) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const baseCols = [
    'comercioId',
    'periodo',
    'mensajes_recibidos',
    'respuestas_deterministas',
    'consultas_ia',
    'tokens_consumidos',
    'intervenciones_humanas',
  ];
  const head = (incluirEficiencia ? [...baseCols, ...CAMPOS_EFICIENCIA] : baseCols).join(',');
  const body = filas.map((f) => {
    const baseVals = [
      esc(f.comercioId),
      esc(f.periodo),
      Number(f.mensajes_entrantes || 0),
      Number(f.respuestas_deterministas || 0),
      Number(f.consultas_ia || 0),
      Number(f.tokens_consumidos || 0),
      Number(f.intervenciones_humanas || 0),
    ];
    if (incluirEficiencia) {
      for (const k of CAMPOS_EFICIENCIA) baseVals.push(Number(f[k] || 0));
    }
    return baseVals.join(',');
  });
  return [head, ...body].join('\n');
}

/**
 * GK45.3.3-B (I2-A): Distingue expresamente lecturas estimadas por la aplicación,
 * lecturas observadas en emulador, lecturas facturadas (cuando exista evidencia),
 * coste de compilación editorial y coste de consulta del comprador.
 */
function construirResumenCostesEficiencia({
  escenario = 'general',
  comercioId = '',
  catalogoSkus = 0,
  metricasApp = {},
  lecturasObservadasEmulador = null,
  lecturasFacturadas = null,
  evidenciaFacturacion = 'no_disponible',
  costeCompilacionEditorial = 0,
  costeConsultaComprador = null,
  reintentosTransaccion = null,
} = {}) {
  const m = metricasApp && typeof metricasApp === 'object' ? metricasApp : {};
  const compradorCalculado =
    Number(m.lecturas_catalogo || 0) +
    Number(m.lecturas_inventario || 0) +
    Number(m.lecturas_sesion || 0) +
    Number(m.lecturas_validacion_pedido || 0);
  const costeComprador =
    costeConsultaComprador !== null && costeConsultaComprador !== undefined
      ? Number(costeConsultaComprador)
      : compradorCalculado;
  const costeEditorial = Number(costeCompilacionEditorial || 0);
  const programadas = Number(m.lecturas_programadas || 0);
  const estimadasApp = costeComprador + costeEditorial + programadas;

  return {
    escenario: String(escenario || 'general'),
    comercioId: String(comercioId || ''),
    catalogo_skus: Number(catalogoSkus || 0),
    lecturas_estimadas_app: estimadasApp,
    lecturas_observadas_emulador:
      lecturasObservadasEmulador === null || lecturasObservadasEmulador === undefined
        ? null
        : Number(lecturasObservadasEmulador),
    lecturas_facturadas:
      lecturasFacturadas === null || lecturasFacturadas === undefined
        ? null
        : Number(lecturasFacturadas),
    evidencia_facturacion: String(evidenciaFacturacion || 'no_disponible'),
    coste_compilacion_editorial: costeEditorial,
    coste_consulta_comprador: costeComprador,
    lecturas_programadas: programadas,
    reintentos_transaccion:
      reintentosTransaccion !== null && reintentosTransaccion !== undefined
        ? Number(reintentosTransaccion)
        : Number(m.reintentos_transaccion || 0),
  };
}

function formatearCsvCostesEficiencia(filas = []) {
  const esc = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const numONa = (v) => (v === null || v === undefined ? 'N/A' : Number(v));
  const cols = [
    'escenario',
    'comercioId',
    'catalogo_skus',
    'lecturas_estimadas_app',
    'lecturas_observadas_emulador',
    'lecturas_facturadas',
    'evidencia_facturacion',
    'coste_compilacion_editorial',
    'coste_consulta_comprador',
    'lecturas_programadas',
    'reintentos_transaccion',
  ];
  const body = (filas || []).map((f) => [
    esc(f.escenario),
    esc(f.comercioId),
    Number(f.catalogo_skus || 0),
    Number(f.lecturas_estimadas_app || 0),
    numONa(f.lecturas_observadas_emulador),
    numONa(f.lecturas_facturadas),
    esc(f.evidencia_facturacion || 'no_disponible'),
    Number(f.coste_compilacion_editorial || 0),
    Number(f.coste_consulta_comprador || 0),
    Number(f.lecturas_programadas || 0),
    Number(f.reintentos_transaccion || 0),
  ].join(','));
  return [cols.join(','), ...body].join('\n');
}

module.exports = {
  TOKENS_ESTIMADOS_POR_TURNO_IA,
  CAMPOS_EFICIENCIA,
  obtenerPeriodoMensual,
  construirIdTelemetria,
  crearAcumuladorTelemetria,
  construirPayloadUso,
  aplicarTelemetriaEnBatch,
  registrarUsoAtomico,
  proyectarFilaUso,
  leerUsoPeriodo,
  leerUsoMensual: leerUsoPeriodo,
  formatearCsvResumen,
  construirResumenCostesEficiencia,
  formatearCsvCostesEficiencia,
};
