'use strict';

const crypto = require('node:crypto');
const { normalizarTextoMatch: n } = require('../playbooks/playbookEngine');
const { buildButtons, buildOptions } = require('./interactive');
const { obtenerBloquesExternos, sincronizarEventoExterno } = require('./calendarSync');

const COL_OFFSET_MS = 5 * 3600000;
const DRAFT_TTL_MS = 15 * 60000;
const ESTADOS_ACTIVOS = new Set(['confirmada', 'pendiente_auditoria']);
const DIAS_SEM = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};

function normalizarConfigAgenda(tenant = {}) {
  const raw = (tenant.agenda_config && typeof tenant.agenda_config === 'object')
    ? tenant.agenda_config
    : (tenant.config?.agenda && typeof tenant.config.agenda === 'object' ? tenant.config.agenda : {});
  const dias = Array.isArray(raw.dias_laborales) && raw.dias_laborales.length
    ? [...new Set(raw.dias_laborales.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
    : [1, 2, 3, 4, 5, 6];
  const horaInicio = Number.isInteger(Number(raw.hora_inicio)) ? Math.max(0, Math.min(22, Number(raw.hora_inicio))) : 8;
  const horaFin = Number.isInteger(Number(raw.hora_fin)) ? Math.max(horaInicio + 1, Math.min(23, Number(raw.hora_fin))) : 18;
  const duracionMin = [15, 20, 30, 45, 60, 90, 120].includes(Number(raw.duracion_min)) ? Number(raw.duracion_min) : 30;
  const capacidad = Math.max(1, Math.min(10, Math.floor(Number(raw.capacidad_simultanea || 1))));
  return {
    dias_laborales: dias,
    hora_inicio: horaInicio,
    hora_fin: horaFin,
    duracion_min: duracionMin,
    capacidad_simultanea: capacidad,
    requiere_auditoria: raw.requiere_auditoria === true,
    dias_horizonte: Math.max(3, Math.min(90, Number(raw.dias_horizonte || 30))),
    dias_reserva_max: Math.max(30, Math.min(90, Number(raw.dias_reserva_max || 90))),
  };
}

function colDateParts(ms) {
  const d = new Date(ms - COL_OFFSET_MS);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    dow: d.getUTCDay(),
    hh: d.getUTCHours(),
    mm: d.getUTCMinutes(),
  };
}

function pad2(x) { return String(x).padStart(2, '0'); }
function fmtFecha(y, m, d) { return `${y}-${pad2(m)}-${pad2(d)}`; }
function fmtHora(hh, mm) { return `${pad2(hh)}:${pad2(mm)}`; }
function fmtCorto(fechaStr, hora) {
  const [, m, d] = fechaStr.split('-');
  return `${d}/${m} ${hora}`;
}

function addDaysFecha(fechaStr, delta) {
  const [y, m, d] = fechaStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return {
    fecha: fmtFecha(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()),
    dow: dt.getUTCDay(),
  };
}

function slotToUtcMs(fechaStr, hh, mm) {
  const [y, m, d] = fechaStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm, 0) + COL_OFFSET_MS;
}

function generarSlotsDia(cfg) {
  const slots = [];
  for (let min = cfg.hora_inicio * 60; min + cfg.duracion_min <= cfg.hora_fin * 60; min += cfg.duracion_min) {
    slots.push({ hh: Math.floor(min / 60), mm: min % 60, hora: fmtHora(Math.floor(min / 60), min % 60) });
  }
  return slots;
}

function extraerFechaHora(rawText, normText, cfg, nowMs) {
  const nowP = colDateParts(nowMs);
  const hoyStr = fmtFecha(nowP.y, nowP.m, nowP.d);
  let fecha = null;

  const isoM = String(rawText || '').match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const dmyM = String(rawText || '').match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/);
  const textDateM = normText.match(/\b(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/);

  if (isoM) {
    fecha = `${isoM[1]}-${isoM[2]}-${isoM[3]}`;
  } else if (dmyM) {
    const dd = Number(dmyM[1]), mm = Number(dmyM[2]), yy = dmyM[3] ? Number(dmyM[3]) : nowP.y;
    if (dd >= 1 && dd <= 31 && mm >= 1 && mm <= 12) fecha = fmtFecha(yy, mm, dd);
  } else if (textDateM) {
    const dd = Number(textDateM[1]), mm = MESES[textDateM[2]];
    if (dd >= 1 && dd <= 31 && mm) {
      let yy = nowP.y;
      if (mm < nowP.m || (mm === nowP.m && dd < nowP.d)) yy += 1;
      fecha = fmtFecha(yy, mm, dd);
    }
  } else if (/\bpasado\s+manana\b/.test(normText)) {
    fecha = addDaysFecha(hoyStr, 2).fecha;
  } else if (/\bmanana\b/.test(normText)) {
    fecha = addDaysFecha(hoyStr, 1).fecha;
  } else if (/\bhoy\b/.test(normText)) {
    fecha = hoyStr;
  } else {
    for (let dow = 0; dow < 7; dow += 1) {
      if (new RegExp(`\\b${DIAS_SEM[dow]}\\b`).test(normText)) {
        let diff = (dow - nowP.dow + 7) % 7;
        if (diff === 0) diff = 7;
        fecha = addDaysFecha(hoyStr, diff).fecha;
        break;
      }
    }
  }

  let hh = null, mm = 0;
  const cleanRaw = String(rawText || '').toLowerCase();
  const hAmPm = cleanRaw.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?|am|pm)\b/);
  const h24 = cleanRaw.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  const hAlas = normText.match(/\b(?:a\s+las|las)\s+(\d{1,2})\b/);

  if (hAmPm) {
    hh = Number(hAmPm[1]);
    mm = hAmPm[2] ? Number(hAmPm[2]) : 0;
    const isPm = hAmPm[3].startsWith('p');
    if (isPm && hh < 12) hh += 12;
    if (!isPm && hh === 12) hh = 0;
  } else if (h24) {
    hh = Number(h24[1]);
    mm = Number(h24[2]);
  } else if (hAlas) {
    hh = Number(hAlas[1]);
    mm = 0;
    if (hh >= 1 && hh < cfg.hora_inicio && hh + 12 < cfg.hora_fin) hh += 12;
  }

  if (hh !== null && (hh < 0 || hh > 23 || mm < 0 || mm > 59)) {
    hh = null;
    mm = 0;
  }

  const hora = hh !== null ? fmtHora(hh, mm) : null;
  if (!fecha && hora) {
    const candidateMs = slotToUtcMs(hoyStr, hh, mm);
    fecha = candidateMs > nowMs + 10 * 60000 ? hoyStr : addDaysFecha(hoyStr, 1).fecha;
  }

  return { fecha, hh, mm, hora };
}

function extraerIndiceOpcion(normText) {
  if (/^(?:1|uno|la\s+1|el\s+1|primera|el\s+primero|la\s+primera|opcion\s+1|si\s+la\s+primera)$/.test(normText)) return 0;
  if (/^(?:2|dos|la\s+2|el\s+2|segunda|el\s+segundo|la\s+segunda|opcion\s+2)$/.test(normText)) return 1;
  if (/^(?:3|tres|la\s+3|el\s+3|tercera|el\s+tercero|la\s+tercera|opcion\s+3)$/.test(normText)) return 2;
  if (/^(?:4|cuatro|la\s+4|cuarta|opcion\s+4)$/.test(normText)) return 3;
  if (/^(?:5|cinco|la\s+5|quinta|opcion\s+5)$/.test(normText)) return 4;
  return -1;
}

function detectarIntencionAgenda(normText) {
  const esAgenda = /\b(cita|citas|agend\w*|reagend\w*|turno|turnos|reserva\w*|disponibilidad|horarios?\s+disponibles?|espacio|cupo|consulta\s+medica|consulta\s+veterinaria)\b/.test(normText);
  if (!esAgenda) return null;
  if (/\b(cancel\w*|anular|no\s+voy\s+a\s+poder)\b/.test(normText)) return 'cancelar';
  if (/\b(reagend\w*|cambiar\s+(la\s+)?cita|mover\s+(la\s+)?cita|otra\s+hora|otro\s+dia)\b/.test(normText)) return 'reagendar';
  if (/\b(mi\s+cita|mis\s+citas|que\s+hora\s+(es|tengo|quedo)\s+mi\s+cita|ver\s+mi\s+cita)\b/.test(normText)) return 'mi_cita';
  if (/\b(disponibilidad|horarios?\s+disponibles?|que\s+horas?\s+(tienen|hay)|cupos?)\b/.test(normText) && !/\b(agend\w*|reserv\w*|quiero\s+a\s+las)\b/.test(normText)) {
    return 'disponibilidad';
  }
  return 'agendar';
}

async function listarOcupadosPorFecha(citasCol, fechaStr) {
  const snap = await citasCol.where('fecha', '==', fechaStr).get();
  const conteo = new Map();
  for (const doc of snap.docs || []) {
    const d = doc.data() || {};
    if (!ESTADOS_ACTIVOS.has(d.estado)) continue;
    conteo.set(d.hora, (conteo.get(d.hora) || 0) + 1);
  }
  return conteo;
}

function cuentaSolapamientoExterno(bloques, slotStartMs, duracionMin) {
  if (!Array.isArray(bloques) || !bloques.length) return 0;
  const slotEndMs = slotStartMs + duracionMin * 60000;
  let hits = 0;
  for (const b of bloques) {
    if (slotStartMs < b.endMs && slotEndMs > b.startMs) hits += 1;
  }
  return hits;
}

async function buscarProximosLibres({ citasCol, cfg, fechaBase, nowMs, limite = 3, bloquesExternos = [] }) {
  const nowP = colDateParts(nowMs);
  const hoyStr = fmtFecha(nowP.y, nowP.m, nowP.d);
  const inicio = fechaBase && fechaBase >= hoyStr ? fechaBase : hoyStr;
  const slotsBase = generarSlotsDia(cfg);
  const libres = [];

  for (let offset = 0; offset < cfg.dias_horizonte && libres.length < limite; offset += 1) {
    const { fecha, dow } = addDaysFecha(inicio, offset);
    if (!cfg.dias_laborales.includes(dow)) continue;
    const ocupados = await listarOcupadosPorFecha(citasCol, fecha);
    for (const sl of slotsBase) {
      const slMs = slotToUtcMs(fecha, sl.hh, sl.mm);
      if (slMs <= nowMs + 15 * 60000) continue;
      const extHits = cuentaSolapamientoExterno(bloquesExternos, slMs, cfg.duracion_min);
      if ((ocupados.get(sl.hora) || 0) + extHits < cfg.capacidad_simultanea) {
        libres.push({ fecha, hora: sl.hora });
        if (libres.length >= limite) break;
      }
    }
  }
  return libres;
}

async function buscarCitaActivaCliente(citasCol, chatHash, nowMs) {
  if (!chatHash) return null;
  const snap = await citasCol.where('chatHash', '==', chatHash).get();
  const activas = (snap.docs || [])
    .map((doc) => ({ id: doc.id, ref: citasCol.doc(doc.id), ...(doc.data() || {}) }))
    .filter((c) => ESTADOS_ACTIVOS.has(c.estado) && Number(c.slotStartMs || 0) > nowMs - 30 * 60000)
    .sort((a, b) => Number(a.slotStartMs || 0) - Number(b.slotStartMs || 0));
  return activas[0] || null;
}

function validarSlotSolicitado(fecha, hh, mm, cfg, nowMs) {
  if (!fecha || hh === null) return { ok: false, motivo: 'FALTA_FECHA_HORA' };
  const slotMs = slotToUtcMs(fecha, hh, mm);
  if (slotMs <= nowMs + 10 * 60000) return { ok: false, motivo: 'HORA_PASADA' };
  if (slotMs > nowMs + (cfg.dias_reserva_max || 90) * 86400000) return { ok: false, motivo: 'FUERA_HORIZONTE' };
  const dow = addDaysFecha(fecha, 0).dow;
  if (!cfg.dias_laborales.includes(dow)) return { ok: false, motivo: 'DIA_NO_LABORAL' };
  const minDia = hh * 60 + mm;
  const minIni = cfg.hora_inicio * 60;
  const minFin = cfg.hora_fin * 60;
  if (minDia < minIni || minDia + cfg.duracion_min > minFin) return { ok: false, motivo: 'FUERA_HORARIO' };
  if ((minDia - minIni) % cfg.duracion_min !== 0) return { ok: false, motivo: 'BLOQUE_NO_ALINEADO' };
  return { ok: true, slotMs };
}

function formatearOpciones(libres) {
  if (!libres.length) return 'No encontramos cupos disponibles en los proximos dias.';
  return libres.map((x, idx) => `${idx + 1}. ${x.fecha} a las ${x.hora}`).join('\n');
}

function construirInteractivoSlots(texto, libres, mode = 'book') {
  if (!libres.length) return null;
  const prefix = mode === 'reag' ? 'ag:reag' : 'ag:book';
  const opts = libres.map((sl) => ({
    id: `${prefix}:${sl.fecha}:${sl.hora}`,
    title: fmtCorto(sl.fecha, sl.hora),
    description: `${sl.fecha} · ${sl.hora}`,
  }));
  return buildOptions(texto, opts, {
    listButton: 'Elegir horario',
    sectionTitle: 'Horarios libres',
    footer: 'Toca un horario para confirmar',
  });
}

async function reservarSlotAtomico({ db, citasCol, comercioId, chatHash, fecha, hh, mm, cfg, nowMs, sim }) {
  const hora = fmtHora(hh, mm);
  const hhmm = `${pad2(hh)}${pad2(mm)}`;
  const slotStartMs = slotToUtcMs(fecha, hh, mm);
  const refs = Array.from({ length: cfg.capacidad_simultanea }, (_, i) =>
    citasCol.doc(`${fecha}_${hhmm}_${i}`)
  );

  if (sim) {
    const snaps = await Promise.all(refs.map((r) => r.get()));
    const libre = snaps.find((s) => !s.exists || !ESTADOS_ACTIVOS.has(s.data()?.estado));
    if (!libre) return { ok: false, motivo: 'OCUPADO' };
    return {
      ok: true,
      slotId: libre.id,
      estado: cfg.requiere_auditoria ? 'pendiente_auditoria' : 'confirmada',
      codigo: `AG-SIM-${hhmm}`,
      fecha,
      hora,
      simulado: true,
    };
  }

  return db.runTransaction(async (tx) => {
    const snaps = await Promise.all(refs.map((r) => tx.get(r)));
    for (const s of snaps) {
      if (s.exists && ESTADOS_ACTIVOS.has(s.data()?.estado) && s.data()?.chatHash === chatHash) {
        return {
          ok: true,
          yaExistia: true,
          slotId: s.id,
          estado: s.data().estado,
          codigo: s.data().codigo,
          fecha,
          hora,
        };
      }
    }
    const idxLibre = snaps.findIndex((s) => !s.exists || !ESTADOS_ACTIVOS.has(s.data()?.estado));
    if (idxLibre === -1) return { ok: false, motivo: 'OCUPADO' };

    const estado = cfg.requiere_auditoria ? 'pendiente_auditoria' : 'confirmada';
    const codigo = `AG-${comercioId.slice(0, 6).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    tx.set(refs[idxLibre], {
      comercioId,
      slotId: refs[idxLibre].id,
      recursoIdx: idxLibre,
      chatHash: chatHash || 'anon',
      fecha,
      hora,
      slotStartMs,
      duracion_min: cfg.duracion_min,
      estado,
      codigo,
      creado_en_ms: nowMs,
      actualizado_en_ms: nowMs,
    });
    return { ok: true, slotId: refs[idxLibre].id, estado, codigo, fecha, hora };
  });
}

async function manejarAgendaV11({ db, tenant, message, norm, chat = '', sim = false, nowMs = Date.now(), actionId = '', draft = null, key = null, calendarSync = null }) {
  if (!db || !tenant?.comercioId || tenant?.capacidades?.agenda_bloques !== true) return null;

  const comercioId = tenant.comercioId;
  const nombreNegocio = tenant.variables_negocio?.nombre_negocio || tenant.config?.nombre_comercial || 'nuestro negocio';
  const cfg = normalizarConfigAgenda(tenant);
  const citasCol = db.collection('wa_agenda').doc(comercioId).collection('citas');
  const calGet = calendarSync?.obtenerBloquesExternos || obtenerBloquesExternos;
  const calPush = calendarSync?.sincronizarEventoExterno || sincronizarEventoExterno;
  const act = String(actionId || '').trim();
  const activeDraft = draft && Number(draft.until || 0) > nowMs ? draft : null;

  // 0a. Boton "Listo" tras reservar cita
  if (act === 'ag:done') {
    return {
      text: `Perfecto, tu cita en ${nombreNegocio} queda registrada. Te esperamos.`,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_detalles_listo'],
      tags: ['@Confirma'],
      draft: null,
    };
  }

  // 0b. Resolucion de draft activo para capturar nombre/motivo tras reservar
  if (!act && activeDraft?.kind === 'agenda_detalles' && activeDraft.slotId) {
    const pareceOtraIntencion = detectarIntencionAgenda(norm)
      || /\b(catalogo|productos?|precio|precios|pedir|pedido|comprar|stock|disponible|horario|direccion|ubicacion)\b/.test(norm);
    if (!pareceOtraIntencion) {
      if (/^(?:listo|ok|gracias|no|asi esta bien|todo bien)$/.test(norm)) {
        return {
          text: `Perfecto, dejamos tu cita ${activeDraft.codigo} (${activeDraft.fecha} a las ${activeDraft.hora}) lista en ${nombreNegocio}.`,
          human: false,
          layer: 'AGENDA_TX',
          ids: ['tx_agenda_detalles_listo'],
          tags: ['@Confirma'],
          draft: null,
        };
      }
      const detalle = String(message || '').trim().slice(0, 200);
      if (detalle.length >= 2) {
        if (!sim) {
          await citasCol.doc(activeDraft.slotId).set(
            { notas_cliente: detalle, actualizado_en_ms: nowMs },
            { merge: true }
          );
        }
        return {
          text: `Anotado para tu cita ${activeDraft.codigo} (${activeDraft.fecha} a las ${activeDraft.hora}) en ${nombreNegocio}: "${detalle}".${sim ? ' [Simulacion]' : ''}`,
          human: false,
          layer: 'AGENDA_TX',
          ids: ['tx_agenda_detalles_guardados'],
          tags: ['@Confirma'],
          draft: null,
        };
      }
    }
  }

  // Determinar intencion y fecha/hora desde boton exacto, draft activo o texto
  let intencion = null;
  let parsed = extraerFechaHora(message, norm, cfg, nowMs);

  const mBook = act.match(/^ag:(book|reag):(20\d{2}-\d{2}-\d{2}):([01]\d|2[0-3]):([0-5]\d)$/);
  if (mBook) {
    intencion = mBook[1] === 'reag' ? 'reagendar' : 'agendar';
    parsed = { fecha: mBook[2], hh: Number(mBook[3]), mm: Number(mBook[4]), hora: `${mBook[3]}:${mBook[4]}` };
  } else if (act === 'ag:menu') {
    intencion = 'disponibilidad';
  } else if (act === 'ag:reag_menu') {
    intencion = 'reagendar';
    parsed = { fecha: null, hh: null, mm: 0, hora: null };
  } else if (act === 'ag:cancel') {
    intencion = 'cancelar';
  } else {
    intencion = detectarIntencionAgenda(norm);
    // Resolucion de respuesta corta contra draft de horarios ofrecidos
    if (!intencion && activeDraft?.kind === 'agenda_slots' && Array.isArray(activeDraft.slots) && activeDraft.slots.length) {
      const idx = extraerIndiceOpcion(norm);
      if (idx >= 0 && activeDraft.slots[idx]) {
        const sl = activeDraft.slots[idx];
        const [hh, mm] = sl.hora.split(':').map(Number);
        intencion = activeDraft.mode === 'reag' ? 'reagendar' : 'agendar';
        parsed = { fecha: sl.fecha, hh, mm, hora: sl.hora };
      } else if (parsed.hh !== null) {
        const hit = activeDraft.slots.find((sl) => sl.hora === parsed.hora && (!parsed.fecha || sl.fecha === parsed.fecha));
        if (hit) {
          const [hh, mm] = hit.hora.split(':').map(Number);
          parsed = { fecha: hit.fecha, hh, mm, hora: hit.hora };
        }
        intencion = activeDraft.mode === 'reag' ? 'reagendar' : 'agendar';
      }
    }
  }

  // 0c. Respuesta directa a recordatorio proactivo de confirmacion de asistencia
  if (act === 'ag:asist_ok' || (!act && !intencion && /^(?:si|sí|si confirmo|confirmo|confirmado|confirmo asistencia|asisto|claro|dale|ok|ahi estare|allí estaré|voy|perfecto|de acuerdo|no puedo|no voy|cancelo|no asistire|no asistiré)\b/i.test(norm))) {
    const activaRem = await buscarCitaActivaCliente(citasCol, chat, nowMs);
    const remReciente = Boolean(
      activaRem &&
      Number(activaRem.ultimo_recordatorio_ms || 0) > 0 &&
      (nowMs - Number(activaRem.ultimo_recordatorio_ms || 0)) <= 48 * 3600000 &&
      activaRem.confirmacion_asistencia !== 'confirmada_cliente'
    );
    if (activaRem && (act === 'ag:asist_ok' || remReciente)) {
      const esNegativa = !act && /^(?:no puedo|no voy|cancelo|no asistire|no asistiré)\b/i.test(norm);
      if (esNegativa) {
        intencion = 'cancelar';
      } else {
        if (!sim) {
          await activaRem.ref.set({
            confirmacion_asistencia: 'confirmada_cliente',
            confirmada_cliente_en_ms: nowMs,
            actualizado_en_ms: nowMs,
          }, { merge: true });
        }
        return {
          text: `¡Excelente! Tu asistencia para la cita ${activaRem.codigo} el ${activaRem.fecha} a las ${activaRem.hora} en ${nombreNegocio} quedó confirmada. Te esperamos.${sim ? ' [Simulacion]' : ''}`,
          human: false,
          layer: 'AGENDA_TX',
          ids: ['tx_agenda_asistencia_confirmada'],
          tags: ['@Confirma'],
          draft: null,
        };
      }
    }
  }

  if (!intencion) return null;
  const bloquesExternos = await calGet({ db, tenant, key, nowMs });

  // 1. Ver mi cita
  if (intencion === 'mi_cita') {
    const activa = await buscarCitaActivaCliente(citasCol, chat, nowMs);
    if (!activa) {
      const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 3, bloquesExternos });
      const text = `No tienes ninguna cita activa en ${nombreNegocio}.\n\nProximos horarios disponibles:\n${formatearOpciones(libres)}`;
      return {
        text,
        interactive: construirInteractivoSlots(text, libres, 'book'),
        draft: libres.length ? { kind: 'agenda_slots', mode: 'book', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
        human: false,
        layer: 'AGENDA_TX',
        ids: ['tx_agenda_consulta'],
        tags: ['@Consulta'],
      };
    }
    const text = `Tu cita en ${nombreNegocio} esta programada para el ${activa.fecha} a las ${activa.hora} (codigo ${activa.codigo}, estado: ${activa.estado}).`;
    return {
      text,
      interactive: buildButtons(text, [
        { id: 'ag:reag_menu', title: 'Reagendar cita' },
        { id: 'ag:cancel', title: 'Cancelar cita' },
      ]),
      draft: null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_mi_cita'],
      tags: ['@Consulta'],
    };
  }

  // 2. Cancelar cita activa
  if (intencion === 'cancelar') {
    const activa = await buscarCitaActivaCliente(citasCol, chat, nowMs);
    if (!activa) {
      const text = `No encontramos una cita activa asociada a este chat en ${nombreNegocio}.`;
      return {
        text,
        interactive: buildButtons(text, [{ id: 'ag:menu', title: 'Agendar cita' }]),
        draft: null,
        human: false,
        layer: 'AGENDA_TX',
        ids: ['tx_agenda_sin_cita'],
        tags: ['@Consulta'],
      };
    }
    if (!sim) {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(activa.ref);
        if (!snap.exists || !ESTADOS_ACTIVOS.has(snap.data()?.estado)) return;
        tx.update(activa.ref, { estado: 'cancelada', actualizado_en_ms: nowMs });
      });
      await calPush({ db, tenant, key, op: 'cancelar', nowMs, cita: activa });
    }
    const text = `Listo, tu cita del ${activa.fecha} a las ${activa.hora} (codigo ${activa.codigo}) en ${nombreNegocio} fue cancelada y el cupo quedo liberado.${sim ? ' [Simulacion]' : ''}`;
    return {
      text,
      interactive: buildButtons(text, [{ id: 'ag:menu', title: 'Agendar otra' }]),
      draft: null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_cancelada'],
      tags: ['@Cancela'],
    };
  }

  // 3. Reagendar cita activa (atomico: libera viejo y ocupa nuevo)
  if (intencion === 'reagendar') {
    const activa = await buscarCitaActivaCliente(citasCol, chat, nowMs);
    if (!activa) {
      const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 3, bloquesExternos });
      const text = `No encontramos una cita previa activa para reagendar en ${nombreNegocio}. Elige un horario disponible:\n${formatearOpciones(libres)}`;
      return {
        text,
        interactive: construirInteractivoSlots(text, libres, 'book'),
        draft: libres.length ? { kind: 'agenda_slots', mode: 'book', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
        human: false,
        layer: 'AGENDA_TX',
        ids: ['tx_agenda_reagendar_sin_previa'],
        tags: ['@Consulta'],
      };
    }
    const val = validarSlotSolicitado(parsed.fecha, parsed.hh, parsed.mm, cfg, nowMs);
    if (!val.ok) {
      const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 5, bloquesExternos });
      const text = `Tu cita actual es el ${activa.fecha} a las ${activa.hora} (${activa.codigo}). Elige el nuevo horario:\n${formatearOpciones(libres)}`;
      return {
        text,
        interactive: construirInteractivoSlots(text, libres, 'reag'),
        draft: libres.length ? { kind: 'agenda_slots', mode: 'reag', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
        human: false,
        layer: 'AGENDA_TX',
        ids: ['tx_agenda_reagendar_opciones'],
        tags: ['@Reagenda'],
      };
    }

    const hhmm = `${pad2(parsed.hh)}${pad2(parsed.mm)}`;
    const newRefs = Array.from({ length: cfg.capacidad_simultanea }, (_, i) =>
      citasCol.doc(`${parsed.fecha}_${hhmm}_${i}`)
    );

    let resMov;
    const extBusyReag = cuentaSolapamientoExterno(bloquesExternos, val.slotMs, cfg.duracion_min);
    if (extBusyReag >= cfg.capacidad_simultanea) {
      resMov = { ok: false, motivo: 'OCUPADO_EXTERNO' };
    } else if (sim) {
      const snaps = await Promise.all(newRefs.map((r) => r.get()));
      const libre = snaps.find((s) => !s.exists || !ESTADOS_ACTIVOS.has(s.data()?.estado));
      resMov = libre
        ? { ok: true, slotId: libre.id, codigo: activa.codigo, estado: cfg.requiere_auditoria ? 'pendiente_auditoria' : 'confirmada' }
        : { ok: false, motivo: 'OCUPADO' };
    } else {
      resMov = await db.runTransaction(async (tx) => {
        const oldSnap = await tx.get(activa.ref);
        if (!oldSnap.exists || !ESTADOS_ACTIVOS.has(oldSnap.data()?.estado)) {
          return { ok: false, motivo: 'PREVIA_NO_ACTIVA' };
        }
        const snaps = await Promise.all(newRefs.map((r) => tx.get(r)));
        const idxLibre = snaps.findIndex((s) => !s.exists || !ESTADOS_ACTIVOS.has(s.data()?.estado));
        if (idxLibre === -1) return { ok: false, motivo: 'OCUPADO' };

        const estado = cfg.requiere_auditoria ? 'pendiente_auditoria' : 'confirmada';
        const codigo = `AG-${comercioId.slice(0, 6).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
        tx.update(activa.ref, { estado: 'reagendada', reagendada_a: newRefs[idxLibre].id, actualizado_en_ms: nowMs });
        tx.set(newRefs[idxLibre], {
          comercioId,
          slotId: newRefs[idxLibre].id,
          recursoIdx: idxLibre,
          chatHash: chat || 'anon',
          fecha: parsed.fecha,
          hora: parsed.hora,
          slotStartMs: val.slotMs,
          duracion_min: cfg.duracion_min,
          estado,
          codigo,
          notas_cliente: oldSnap.data()?.notas_cliente || '',
          reagendada_desde: activa.id,
          creado_en_ms: nowMs,
          actualizado_en_ms: nowMs,
        });
        return { ok: true, slotId: newRefs[idxLibre].id, codigo, estado };
      });
    }

    if (!resMov.ok) {
      const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 3, bloquesExternos });
      const text = `Disculpa, el horario ${parsed.fecha} a las ${parsed.hora} ya no esta disponible. Conservamos tu cita del ${activa.fecha} a las ${activa.hora}.\n\nAlternativas libres:\n${formatearOpciones(libres)}`;
      return {
        text,
        interactive: construirInteractivoSlots(text, libres, 'reag'),
        draft: libres.length ? { kind: 'agenda_slots', mode: 'reag', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
        human: false,
        layer: 'AGENDA_TX',
        ids: ['tx_agenda_reagendar_ocupado'],
        tags: ['@Reagenda'],
      };
    }

    if (!sim) {
      await calPush({ db, tenant, key, op: 'cancelar', nowMs, cita: activa });
      await calPush({
        db, tenant, key, op: 'crear', nowMs,
        cita: { slotId: resMov.slotId, codigo: resMov.codigo, slotStartMs: val.slotMs, duracion_min: cfg.duracion_min },
      });
    }
    const text = `Cita reagendada en ${nombreNegocio}.\n- Antes: ${activa.fecha} a las ${activa.hora} (liberada)\n- Nueva fecha: ${parsed.fecha} a las ${parsed.hora}\n- Codigo: ${resMov.codigo}${resMov.estado === 'pendiente_auditoria' ? ' (pendiente de confirmacion del comercio)' : ''}${sim ? ' [Simulacion]' : ''}`;
    return {
      text,
      interactive: buildButtons(text, [
        { id: 'ag:done', title: 'Listo' },
        { id: 'ag:cancel', title: 'Cancelar cita' },
      ]),
      draft: null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_reagendada'],
      tags: ['@Reagenda'],
    };
  }

  // 4. Consultar disponibilidad sin reservar
  if (intencion === 'disponibilidad' || !parsed.fecha || parsed.hh === null) {
    const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 5, bloquesExternos });
    const text = `Horarios disponibles en ${nombreNegocio} (bloques de ${cfg.duracion_min} min):\n${formatearOpciones(libres)}`;
    return {
      text,
      interactive: construirInteractivoSlots(text, libres, 'book'),
      draft: libres.length ? { kind: 'agenda_slots', mode: 'book', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_disponibilidad'],
      tags: ['@Consulta'],
    };
  }

  // 5. Agendar cita con validacion y transaccion atomica
  const val = validarSlotSolicitado(parsed.fecha, parsed.hh, parsed.mm, cfg, nowMs);
  if (!val.ok) {
    const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 3, bloquesExternos });
    const razonTxt = {
      DIA_NO_LABORAL: `no atendemos el dia ${parsed.fecha}`,
      FUERA_HORARIO: `nuestro horario de citas es de ${pad2(cfg.hora_inicio)}:00 a ${pad2(cfg.hora_fin)}:00`,
      HORA_PASADA: `el horario ${parsed.fecha} a las ${parsed.hora} ya paso`,
      BLOQUE_NO_ALINEADO: `nuestras citas se programan cada ${cfg.duracion_min} minutos`,
      FUERA_HORIZONTE: `solo podemos agendar citas con hasta ${cfg.dias_reserva_max || 90} dias de anticipacion`,
    }[val.motivo] || 'ese horario no esta habilitado';
    const text = `Disculpa, ${razonTxt}.\n\nProximos tramos disponibles en ${nombreNegocio}:\n${formatearOpciones(libres)}`;
    return {
      text,
      interactive: construirInteractivoSlots(text, libres, 'book'),
      draft: libres.length ? { kind: 'agenda_slots', mode: 'book', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_fuera_tramo'],
      tags: ['@Consulta'],
    };
  }

  const extBusy = cuentaSolapamientoExterno(bloquesExternos, val.slotMs, cfg.duracion_min);
  const res = extBusy >= cfg.capacidad_simultanea
    ? { ok: false, motivo: 'OCUPADO_EXTERNO' }
    : await reservarSlotAtomico({
        db, citasCol, comercioId, chatHash: chat,
        fecha: parsed.fecha, hh: parsed.hh, mm: parsed.mm,
        cfg, nowMs, sim,
      });
  if (res.ok && !sim && !res.yaExistia) {
    await calPush({
      db, tenant, key, op: 'crear', nowMs,
      cita: { slotId: res.slotId, codigo: res.codigo, slotStartMs: val.slotMs, duracion_min: cfg.duracion_min },
    });
  }

  if (!res.ok) {
    const libres = await buscarProximosLibres({ citasCol, cfg, fechaBase: parsed.fecha, nowMs, limite: 3, bloquesExternos });
    const text = `Disculpa, el cupo del ${parsed.fecha} a las ${parsed.hora} acaba de ocuparse en ${nombreNegocio}.\n\nTramos libres mas cercanos:\n${formatearOpciones(libres)}`;
    return {
      text,
      interactive: construirInteractivoSlots(text, libres, 'book'),
      draft: libres.length ? { kind: 'agenda_slots', mode: 'book', slots: libres, until: nowMs + DRAFT_TTL_MS } : null,
      human: false,
      layer: 'AGENDA_TX',
      ids: ['tx_agenda_ocupado'],
      tags: ['@Consulta'],
    };
  }

  const estadoMsg = res.estado === 'pendiente_auditoria'
    ? 'Estado: pendiente de confirmacion del comercio (tu cupo ya quedo separado).'
    : 'Estado: confirmada.';
  const text = `Cita registrada en ${nombreNegocio}.\n- Fecha: ${res.fecha} a las ${res.hora}\n- Codigo: ${res.codigo}\n- ${estadoMsg}\n\nEscribe tu nombre y motivo en un mensaje para anotarlo (o toca Listo).${sim ? ' [Simulacion]' : ''}`;

  return {
    text,
    interactive: buildButtons(text, [
      { id: 'ag:done', title: 'Listo' },
      { id: 'ag:cancel', title: 'Cancelar cita' },
    ]),
    draft: { kind: 'agenda_detalles', slotId: res.slotId, codigo: res.codigo, fecha: res.fecha, hora: res.hora, until: nowMs + DRAFT_TTL_MS },
    human: false,
    layer: 'AGENDA_TX',
    ids: ['tx_agenda_reservada'],
    tags: ['@Confirma'],
  };
}

module.exports = {
  normalizarConfigAgenda,
  extraerFechaHora,
  detectarIntencionAgenda,
  manejarAgendaV11,
};
