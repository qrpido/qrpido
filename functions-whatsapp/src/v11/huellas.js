'use strict';

/**
 * Motor de Huellas de Botones y Logros (GWA-11 · Corte 1).
 * - Costo IA: $0 tokens. Costo lectura panel Analytics: 1 lectura Firestore por mes.
 * - Privacidad radical: 0 nombres, 0 teléfonos, 0 texto de mensajes.
 * - Escribe atómicamente en:
 *   1) wa11_stats/{comercioId}_{YYYY-MM} (estadísticas accionables del dueño)
 *   2) wa11_mercado/{nicho}_{YYYY-MM} (inteligencia anónima por rubro para SuperAdmin)
 */

const {
  FieldValue: { increment: inc },
} = require('firebase-admin/firestore');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');

const ETIQUETAS_CIERRE_PERMITIDAS = new Set([
  'Pedido',
  'Confirma',
  'Reagenda',
  'Cancela',
  'Consulta',
  'Transferencia',
  'Seguimiento',
  'Resuelto',
]);

function sanitizarClave(valor, fallback = 'otros', maxLen = 40) {
  const limpio = String(valor || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return limpio || fallback;
}

function normalizarEtiquetaCierre(raw) {
  const clean = String(raw || '').trim().replace(/^@+/, '');
  if (!clean) return '';
  for (const ok of ETIQUETAS_CIERRE_PERMITIDAS) {
    if (ok.toLowerCase() === clean.toLowerCase()) return ok;
  }
  const slug = sanitizarClave(clean, '', 24);
  return slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : '';
}

function resolverNichoTenant(tenant) {
  const src = tenant || {};
  const candidato =
    src.nicho ||
    src.variables_negocio?.nicho ||
    src.perfil_encuesta?.respuestas?.nicho ||
    src.perfil_encuesta?.respuestas?.p03_rubro ||
    src.modo_operativo ||
    'general';
  return sanitizarClave(candidato, 'general', 32);
}

function calcularTiempoColombia(tsMs = Date.now()) {
  const d = new Date(Number(tsMs) - 5 * 3600000);
  const hora = d.getUTCHours();
  const dia = d.getUTCDay(); // 0=Dom .. 6=Sab
  return {
    periodo: obtenerPeriodoMensual(tsMs),
    hora,
    horaKey: 'h' + String(hora).padStart(2, '0'),
    diaKey: 'd' + String(dia),
  };
}

function esFueraDeHorario(horaCol, horariosTexto) {
  const txt = String(horariosTexto || '');
  const m = txt.match(/(\d{1,2})\s*(?::\d{2})?\s*(?:a|hasta|-|–)\s*(\d{1,2})/i);
  if (m) {
    let inicio = parseInt(m[1], 10);
    let fin = parseInt(m[2], 10);
    if (fin <= 12 && fin < inicio) fin += 12;
    if (Number.isFinite(inicio) && Number.isFinite(fin) && inicio >= 0 && fin <= 24 && inicio < fin) {
      return horaCol < inicio || horaCol >= fin;
    }
  }
  return horaCol < 8 || horaCol >= 19;
}

function construirPayloadHuella({
  comercioId,
  nicho,
  tsMs = Date.now(),
  horariosTexto = '',
  capa = '',
  botones = [],
  motivoHumano = '',
  etiquetasCierre = [],
  soloCierreManual = false,
}) {
  const t = calcularTiempoColombia(tsMs);
  const fueraHorario = esFueraDeHorario(t.hora, horariosTexto);
  const capaKey = sanitizarClave(capa || (soloCierreManual ? 'manual' : 'humano'), 'humano', 20).toUpperCase();

  const base = {
    periodo: t.periodo,
    actualizado_en_ms: tsMs,
  };

  if (!soloCierreManual) {
    base.turnos_total = inc(1);
    base.capas = { [capaKey]: inc(1) };
    base.horas = { [t.horaKey]: inc(1) };
    base.dias = { [t.diaKey]: inc(1) };
    if (fueraHorario) {
      base.fuera_horario_total = inc(1);
    }
  }

  const botonesUnicos = [
    ...new Set(
      (Array.isArray(botones) ? botones : [])
        .map((id) => sanitizarClave(id, '', 48))
        .filter(Boolean),
    ),
  ].slice(0, 4);
  if (botonesUnicos.length) {
    base.botones = {};
    for (const b of botonesUnicos) {
      base.botones[b] = inc(1);
    }
  }

  if (motivoHumano) {
    const motKey = sanitizarClave(motivoHumano, 'revision', 32);
    base.motivos_humano = { [motKey]: inc(1) };
  }

  const cierresUnicos = [
    ...new Set(
      (Array.isArray(etiquetasCierre) ? etiquetasCierre : [etiquetasCierre])
        .map(normalizarEtiquetaCierre)
        .filter(Boolean),
    ),
  ].slice(0, 3);
  if (cierresUnicos.length) {
    base.cierres = {};
    base.cierres_total = inc(cierresUnicos.length);
    for (const c of cierresUnicos) {
      base.cierres[c] = inc(1);
    }
  }

  const nichoLimpio = sanitizarClave(nicho, 'general', 32);
  const statsDoc = {
    ...base,
    comercioId,
    nicho: nichoLimpio,
  };

  const mercadoDoc = {
    ...base,
    nicho: nichoLimpio,
  };

  return {
    periodo: t.periodo,
    nicho: nichoLimpio,
    statsId: `${comercioId}_${t.periodo}`,
    mercadoId: `${nichoLimpio}_${t.periodo}`,
    statsDoc,
    mercadoDoc,
  };
}

function registrarHuellaEnBatch({
  db,
  batch,
  comercioId,
  tenant,
  tsMs = Date.now(),
  capa = '',
  botones = [],
  motivoHumano = '',
  etiquetasCierre = [],
  soloCierreManual = false,
}) {
  if (!db || !batch || !comercioId) return null;
  const nicho = resolverNichoTenant(tenant);
  const horariosTexto = tenant?.variables_negocio?.horarios || tenant?.config?.horarios || '';
  const data = construirPayloadHuella({
    comercioId,
    nicho,
    tsMs,
    horariosTexto,
    capa,
    botones,
    motivoHumano,
    etiquetasCierre,
    soloCierreManual,
  });

  batch.set(db.doc('wa11_stats/' + data.statsId), data.statsDoc, { merge: true });
  batch.set(db.doc('wa11_mercado/' + data.mercadoId), data.mercadoDoc, { merge: true });
  return data;
}

module.exports = {
  ETIQUETAS_CIERRE_PERMITIDAS,
  sanitizarClave,
  normalizarEtiquetaCierre,
  resolverNichoTenant,
  calcularTiempoColombia,
  esFueraDeHorario,
  construirPayloadHuella,
  registrarHuellaEnBatch,
};
