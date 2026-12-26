'use strict';

/**
 * GEOKATU GWA-12 · Telemetria Buzz (0 PII), Informes Proactivos al Dueno
 * y Ciclo Frontera (ZIP -> Modelo Frontera -> Parche JSON con Allowlist Estricta).
 */

const {
  FieldValue: { increment: inc },
} = require('firebase-admin/firestore');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');
const { COLECCIONES_V12, sanitizarIdDoc } = require('./commercialEngine');

const ALLOWLIST_CLAVES = Object.freeze([
  'faq_responses',
  'cross_sell_rules',
  'retoma_copy',
  'schedule_buffers',
  'out_of_stock_alternatives',
]);

const ALLOWLIST_SET = new Set(ALLOWLIST_CLAVES);

const CLAVES_PROHIBIDAS_RX =
  /(precio|price|costo|cost|tarifa|impuesto|iva|tax|secret|token|api_?key|password|credential|boveda|vault|estado_pago|pagado|aprobado|saldo|limites|phone_number_id|waba_id|__proto__|constructor|prototype)/i;

const SECRETOS_VALOR_RX =
  /(AIza[0-9A-Za-z\-_]{25,}|sk-[A-Za-z0-9_-]{16,}|EAA[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

function detectarBuzzFlags({ texto = '', capa = '', sinStockSku = '', pagoFriccion = false } = {}) {
  const s = String(texto || '').toLowerCase();
  let intent_flag = 'consulta';
  if (/\b(comprar|pedir|orden|llevo|quiero|pollo|combo)\b/.test(s)) intent_flag = 'compra';
  else if (/\b(cita|agendar|horario|cupo|turno)\b/.test(s)) intent_flag = 'agenda';
  else if (/\b(pague|comprobante|transferi|nequi|wompi)\b/.test(s)) intent_flag = 'pago';
  else if (/\b(cancelar|reagendar|cambiar)\b/.test(s)) intent_flag = 'cambio_cancelacion';

  let urgency_flag = 'normal';
  if (/\b(ya|urgente|ahora|hoy|rapido|enseguida)\b/.test(s)) urgency_flag = 'alta';

  let objection_flag = 'ninguna';
  if (sinStockSku) objection_flag = 'producto_agotado';
  else if (pagoFriccion) objection_flag = 'friccion_pago';
  else if (/\b(caro|descuento|rebaja|demorado|demora|costoso)\b/.test(s)) objection_flag = 'precio_o_tiempo';

  return {
    intent_flag,
    urgency_flag,
    objection_flag,
    huella_capa: String(capa || 'CAPA_0').toUpperCase(),
  };
}

function registrarBuzzEnBatch({
  db,
  batch,
  comercioId,
  tsMs = Date.now(),
  flags = null,
  horaCol = '',
  sinStockSku = '',
  abandono = false,
  pagoFriccion = false,
}) {
  if (!db || !batch || !comercioId) return null;
  const periodo = obtenerPeriodoMensual(tsMs);
  const docId = `${sanitizarIdDoc(comercioId, 64)}_${periodo}`;
  const payload = {
    comercioId: sanitizarIdDoc(comercioId, 64),
    periodo,
    actualizado_en_ms: tsMs,
  };

  if (flags) {
    payload.muestras_buzz = inc(1);
    if (flags.intent_flag) payload.intents = { [sanitizarIdDoc(flags.intent_flag, 32)]: inc(1) };
    if (flags.urgency_flag) payload.urgencias = { [sanitizarIdDoc(flags.urgency_flag, 24)]: inc(1) };
    if (flags.objection_flag && flags.objection_flag !== 'ninguna') {
      payload.objeciones = { [sanitizarIdDoc(flags.objection_flag, 32)]: inc(1) };
    }
  }
  if (sinStockSku) {
    payload.agotados_pedidos = { [sanitizarIdDoc(sinStockSku, 48)]: inc(1) };
  }
  if (abandono) {
    payload.abandonos_total = inc(1);
    if (horaCol) payload.abandonos_por_hora = { [sanitizarIdDoc(horaCol, 12)]: inc(1) };
  }
  if (pagoFriccion) {
    payload.fricciones_pago = inc(1);
  }

  batch.set(db.collection(COLECCIONES_V12.buzz).doc(docId), payload, { merge: true });
  return { docId, periodo };
}

function generarInformeProactivoOwner({ buzzDoc = {}, statsDoc = {}, reglasDoc = {}, modoOperativo = 'comercio_ventas' } = {}) {
  const recomendaciones = [];

  const abandonosHora = buzzDoc.abandonos_por_hora && typeof buzzDoc.abandonos_por_hora === 'object'
    ? Object.entries(buzzDoc.abandonos_por_hora).sort((a, b) => Number(b[1]) - Number(a[1]))
    : [];
  if (abandonosHora.length > 0) {
    const [horaPico, cant] = abandonosHora[0];
    recomendaciones.push({
      prioridad: 'alta',
      area: 'retoma',
      hallazgo: `Mayor abandono detectado en la franja ${horaPico} (${cant} sesiones inactivas).`,
      accion_sugerida: 'Ajusta retoma_copy.retoma_1 con un mensaje más directo y oferta rápida en esa franja.',
    });
  }

  const agotados = buzzDoc.agotados_pedidos && typeof buzzDoc.agotados_pedidos === 'object'
    ? Object.entries(buzzDoc.agotados_pedidos).sort((a, b) => Number(b[1]) - Number(a[1]))
    : [];
  if (agotados.length > 0) {
    const [skuTop, veces] = agotados[0];
    recomendaciones.push({
      prioridad: 'alta',
      area: 'inventario',
      hallazgo: `El artículo ${skuTop} fue solicitado ${veces} veces estando agotado.`,
      accion_sugerida: 'Reabastece stock en WMS o define una alternativa automática en out_of_stock_alternatives.',
    });
  }

  const friccionPago = Number(buzzDoc.fricciones_pago || 0);
  if (friccionPago >= 3) {
    recomendaciones.push({
      prioridad: 'media',
      area: 'pagos',
      hallazgo: `Se registraron ${friccionPago} fricciones o rechazos en comprobantes de pago.`,
      accion_sugerida: 'Prioriza enlace Wompi/Bold en lugar de captura manual para cerrar ventas sin espera.',
    });
  }

  const crossCount = Array.isArray(reglasDoc.cross_sell_rules) ? reglasDoc.cross_sell_rules.length : 0;
  if (crossCount === 0) {
    recomendaciones.push({
      prioridad: 'media',
      area: 'conversion',
      hallazgo: 'No tienes reglas de venta cruzada configuradas todavía.',
      accion_sugerida:
        modoOperativo === 'servicios_citas'
          ? 'Agrega 2 o 3 sugerencias en cross_sell_rules (ej. consulta -> valoración preventiva o servicio complementario).'
          : modoOperativo === 'soporte_campana' || modoOperativo === 'atencion_general'
            ? 'Agrega sugerencias de continuidad o servicios complementarios en cross_sell_rules según tu operación.'
            : 'Agrega 2 o 3 pares en cross_sell_rules (ej. plato principal -> bebida) para subir ticket promedio.',
    });
  }

  return {
    periodo: buzzDoc.periodo || statsDoc.periodo || obtenerPeriodoMensual(),
    resumen: {
      muestras_buzz: Number(buzzDoc.muestras_buzz || 0),
      abandonos_total: Number(buzzDoc.abandonos_total || 0),
      fricciones_pago: friccionPago,
      turnos_totales: Number(statsDoc.turnos_total || 0),
      fuera_horario: Number(statsDoc.fuera_horario_total || 0),
    },
    recomendaciones,
  };
}

function construirPaqueteAuditoriaFrontera({ comercioId, tenant = {}, buzzDoc = {}, statsDoc = {}, reglasDoc = {} }) {
  const informe = generarInformeProactivoOwner({ buzzDoc, statsDoc, reglasDoc, modoOperativo: tenant.modo_operativo || 'comercio_ventas' });
  const huellaBuzz = {
    schema: 'GEOKATU-BUZZ-EXPORT/1',
    comercioId,
    modo_operativo: tenant.modo_operativo || 'comercio_ventas',
    periodo: informe.periodo,
    metricas_sin_pii: {
      buzz: {
        muestras_buzz: Number(buzzDoc.muestras_buzz || 0),
        intents: buzzDoc.intents || {},
        urgencias: buzzDoc.urgencias || {},
        objeciones: buzzDoc.objeciones || {},
        agotados_pedidos: buzzDoc.agotados_pedidos || {},
        abandonos_por_hora: buzzDoc.abandonos_por_hora || {},
        fricciones_pago: Number(buzzDoc.fricciones_pago || 0),
      },
      stats: {
        turnos_total: Number(statsDoc.turnos_total || 0),
        capas: statsDoc.capas || {},
        motivos_humano: statsDoc.motivos_humano || {},
        cierres: statsDoc.cierres || {},
      },
    },
    recomendaciones_detectadas: informe.recomendaciones,
  };

  const reglasActuales = {};
  for (const k of ALLOWLIST_CLAVES) {
    if (reglasDoc && Object.prototype.hasOwnProperty.call(reglasDoc, k)) {
      reglasActuales[k] = reglasDoc[k];
    }
  }

  const instruccion = [
    '# INSTRUCCION DE AUDITORIA GEOKATU (CICLO FRONTERA ZIP -> JSON)',
    '',
    'Analiza `huella_buzz.json` y `reglas_actuales.json` adjuntos y devuelve UN UNICO bloque JSON valido para reimportar en GEOKATU.',
    '',
    '## REGLAS ESTRICTAS DE VALIDACION (ALLOWLIST)',
    'Solo puedes incluir estas 5 claves de primer nivel (cualquier otra clave sera rechazada automaticamente):',
    '1. `faq_responses`: arreglo de hasta 25 objetos `{ "id": string, "triggers": [string], "reply": string }`',
    '2. `cross_sell_rules`: arreglo de hasta 20 objetos `{ "trigger": string, "suggestion": string }` (max 1 sugerencia por producto)',
    '3. `retoma_copy`: objeto `{ "retoma_1": string, "retoma_2": string }` (cortos, naturales, con opcion de cancelar)',
    '4. `schedule_buffers`: objeto `{ "hora_inicio": int(0..23), "hora_fin": int(1..24), "duracion_default_min": int(15..180), "capacidad_simultanea": int(1..20), "festivos": ["YYYY-MM-DD"] }`',
    '5. `out_of_stock_alternatives`: mapa `{ "sku_o_nombre": "texto de alternativa recomendada" }`',
    '',
    '## PROHIBICIONES ABSOLUTAS',
    '- NO incluyas precios, costos, impuestos, descuentos, secretos, tokens ni estados de pago.',
    '- NO incluyas datos personales ni telefonos de clientes.',
    '- Responde exclusivamente con JSON valido listo para guardar como `parche_geokatu.json`.',
  ].join('\n');

  return {
    schema: 'GEOKATU-ZIP-BUNDLE/1',
    comercioId,
    allowlist: [...ALLOWLIST_CLAVES],
    files: {
      'huella_buzz.json': JSON.stringify(huellaBuzz, null, 2),
      'reglas_actuales.json': JSON.stringify(reglasActuales, null, 2),
      'INSTRUCCION_MODELO_FRONTERA.md': instruccion,
    },
  };
}

function inspeccionarRiesgoProfundo(obj, ruta = '', rechazadas = [], profundidad = 0) {
  if (profundidad > 5) {
    rechazadas.push(`${ruta || 'raiz'}:PROFUNDIDAD_EXCEDIDA`);
    return;
  }
  if (obj === null || obj === undefined) return;
  if (typeof obj === 'string') {
    if (SECRETOS_VALOR_RX.test(obj)) {
      rechazadas.push(`${ruta || 'valor'}:SECRETO_DETECTADO`);
    }
    return;
  }
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i += 1) {
      inspeccionarRiesgoProfundo(obj[i], `${ruta}[${i}]`, rechazadas, profundidad + 1);
    }
    return;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) {
      if (CLAVES_PROHIBIDAS_RX.test(k)) {
        rechazadas.push(`${ruta ? ruta + '.' : ''}${k}:CLAVE_PROHIBIDA`);
        continue;
      }
      inspeccionarRiesgoProfundo(v, ruta ? `${ruta}.${k}` : k, rechazadas, profundidad + 1);
    }
  }
}

function validarParcheJsonEstricto(rawPatch) {
  if (!rawPatch || typeof rawPatch !== 'object' || Array.isArray(rawPatch)) {
    return { ok: false, error: 'PARCHE_NO_ES_OBJETO', rechazadas: ['raiz'] };
  }

  const keys = Object.keys(rawPatch);
  if (!keys.length) {
    return { ok: false, error: 'PARCHE_VACIO', rechazadas: [] };
  }

  const rechazadas = [];
  for (const k of keys) {
    if (!ALLOWLIST_SET.has(k)) {
      rechazadas.push(`${k}:FUERA_DE_ALLOWLIST`);
    }
  }
  inspeccionarRiesgoProfundo(rawPatch, '', rechazadas, 0);

  if (rechazadas.length > 0) {
    return {
      ok: false,
      error: 'PARCHE_RECHAZADO_POR_SEGURIDAD',
      rechazadas,
    };
  }

  const clean = {};

  if (Object.prototype.hasOwnProperty.call(rawPatch, 'faq_responses')) {
    if (!Array.isArray(rawPatch.faq_responses) || rawPatch.faq_responses.length > 25) {
      return { ok: false, error: 'FAQ_RESPONSES_INVALIDO', rechazadas: ['faq_responses'] };
    }
    clean.faq_responses = rawPatch.faq_responses
      .filter((x) => x && typeof x === 'object' && typeof x.reply === 'string' && x.reply.trim())
      .map((x, idx) => ({
        id: sanitizarIdDoc(x.id || `faq_${idx + 1}`, 40),
        triggers: Array.isArray(x.triggers)
          ? x.triggers.slice(0, 8).map((t) => String(t || '').trim().slice(0, 60)).filter(Boolean)
          : [],
        reply: String(x.reply).trim().slice(0, 800),
      }));
  }

  if (Object.prototype.hasOwnProperty.call(rawPatch, 'cross_sell_rules')) {
    if (!Array.isArray(rawPatch.cross_sell_rules) || rawPatch.cross_sell_rules.length > 20) {
      return { ok: false, error: 'CROSS_SELL_INVALIDO', rechazadas: ['cross_sell_rules'] };
    }
    clean.cross_sell_rules = rawPatch.cross_sell_rules
      .filter((x) => x && typeof x === 'object' && typeof (x.suggestion || x.ofrecer) === 'string')
      .map((x) => ({
        trigger: String(x.trigger || x.cuando || '').trim().slice(0, 60),
        suggestion: String(x.suggestion || x.ofrecer).trim().slice(0, 180),
      }))
      .filter((x) => x.suggestion);
  }

  if (Object.prototype.hasOwnProperty.call(rawPatch, 'retoma_copy')) {
    const rc = rawPatch.retoma_copy;
    if (!rc || typeof rc !== 'object' || Array.isArray(rc)) {
      return { ok: false, error: 'RETOMA_COPY_INVALIDO', rechazadas: ['retoma_copy'] };
    }
    clean.retoma_copy = {};
    if (typeof rc.retoma_1 === 'string' && rc.retoma_1.trim()) {
      clean.retoma_copy.retoma_1 = rc.retoma_1.trim().slice(0, 500);
    }
    if (typeof rc.retoma_2 === 'string' && rc.retoma_2.trim()) {
      clean.retoma_copy.retoma_2 = rc.retoma_2.trim().slice(0, 500);
    }
  }

  if (Object.prototype.hasOwnProperty.call(rawPatch, 'schedule_buffers')) {
    const sb = rawPatch.schedule_buffers;
    if (!sb || typeof sb !== 'object' || Array.isArray(sb)) {
      return { ok: false, error: 'SCHEDULE_BUFFERS_INVALIDO', rechazadas: ['schedule_buffers'] };
    }
    const hIni = Number.isInteger(sb.hora_inicio) ? Math.max(0, Math.min(23, sb.hora_inicio)) : 8;
    const hFin = Number.isInteger(sb.hora_fin) ? Math.max(hIni + 1, Math.min(24, sb.hora_fin)) : 19;
    const dur = Number.isInteger(sb.duracion_default_min)
      ? Math.max(15, Math.min(180, sb.duracion_default_min))
      : 45;
    const cap = Number.isInteger(sb.capacidad_simultanea)
      ? Math.max(1, Math.min(20, sb.capacidad_simultanea))
      : 1;
    const festivos = Array.isArray(sb.festivos)
      ? sb.festivos.slice(0, 40).filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f)))
      : [];
    clean.schedule_buffers = {
      hora_inicio: hIni,
      hora_fin: hFin,
      duracion_default_min: dur,
      capacidad_simultanea: cap,
      festivos,
    };
  }

  if (Object.prototype.hasOwnProperty.call(rawPatch, 'out_of_stock_alternatives')) {
    const alt = rawPatch.out_of_stock_alternatives;
    if (!alt || typeof alt !== 'object' || Array.isArray(alt)) {
      return { ok: false, error: 'ALTERNATIVAS_INVALIDAS', rechazadas: ['out_of_stock_alternatives'] };
    }
    const cleanAlt = {};
    for (const [k, v] of Object.entries(alt).slice(0, 40)) {
      const ck = sanitizarIdDoc(k, 64);
      const cv = String(v || '').trim().slice(0, 240);
      if (ck && cv) cleanAlt[ck] = cv;
    }
    clean.out_of_stock_alternatives = cleanAlt;
  }

  if (!Object.keys(clean).length) {
    return { ok: false, error: 'PARCHE_SIN_CAMBIOS_VALIDOS', rechazadas: [] };
  }

  return { ok: true, sanitizedPatch: clean, aplicadas: Object.keys(clean) };
}

async function aplicarParcheJsonComercio({
  db,
  comercioId,
  rawPatch,
  actorUid = 'owner',
  ahoraMs = Date.now(),
}) {
  const val = validarParcheJsonEstricto(rawPatch);
  if (!val.ok) return val;

  const safeCom = sanitizarIdDoc(comercioId, 64);
  const ref = db.collection(COLECCIONES_V12.rules).doc(safeCom);
  await ref.set(
    {
      comercioId: safeCom,
      ...val.sanitizedPatch,
      ultimo_parche_por: String(actorUid).slice(0, 64),
      ultimo_parche_en_ms: ahoraMs,
    },
    { merge: true }
  );

  return {
    ok: true,
    comercioId: safeCom,
    aplicadas: val.aplicadas,
    sanitizedPatch: val.sanitizedPatch,
  };
}

module.exports = {
  ALLOWLIST_CLAVES,
  CLAVES_PROHIBIDAS_RX,
  detectarBuzzFlags,
  registrarBuzzEnBatch,
  generarInformeProactivoOwner,
  construirPaqueteAuditoriaFrontera,
  validarParcheJsonEstricto,
  aplicarParcheJsonComercio,
};
