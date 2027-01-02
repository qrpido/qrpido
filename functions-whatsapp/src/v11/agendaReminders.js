'use strict';

const HORAS_PERMITIDAS = [48, 24, 12, 6, 4, 2, 1];
const ESTADOS_ACTIVOS = new Set(['confirmada', 'pendiente_auditoria']);
const MSG_DEFAULT =
  'Hola {CLIENTE}, te recordamos tu cita en {NEGOCIO} el {FECHA} a las {HORA}. '
  + '¿Confirmas tu asistencia? Responde SI para confirmar, REAGENDAR para cambiarla o CANCELAR para liberar el cupo.';

function normalizarConfigRecordatorios(tenant = {}) {
  const raw = (tenant && tenant.agenda_recordatorios && typeof tenant.agenda_recordatorios === 'object')
    ? tenant.agenda_recordatorios
    : {};
  const horasRaw = Array.isArray(raw.horas_antes) ? raw.horas_antes : [24, 2];
  const horas = [...new Set(
    horasRaw.map(Number).filter((h) => HORAS_PERMITIDAS.includes(h))
  )].sort((a, b) => b - a);
  const mensaje = String(raw.mensaje || '').trim().replace(/[<>\\x00-\\x1f]/g, '').slice(0, 420) || MSG_DEFAULT;
  const plantillaMeta = String(raw.plantilla_meta || 'recordatorio_cita')
    .trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 60) || 'recordatorio_cita';
  return {
    activo: raw.activo === true,
    horas_antes: horas.length ? horas : [24, 2],
    mensaje,
    plantilla_meta: plantillaMeta,
    auto_liberar_no_confirma: raw.auto_liberar_no_confirma === true,
    horas_limite_cancelar: Math.max(1, Math.min(24, Math.floor(Number(raw.horas_limite_cancelar || 2)))),
  };
}

function renderMensajeRecordatorio(plantilla, data = {}) {
  const base = String(plantilla || MSG_DEFAULT);
  const rep = {
    '{NEGOCIO}': String(data.negocio || 'nuestro negocio'),
    '{CLIENTE}': String(data.cliente || 'hola'),
    '{SERVICIO}': String(data.servicio || 'tu cita'),
    '{FECHA}': String(data.fecha || ''),
    '{HORA}': String(data.hora || ''),
    '{CODIGO}': String(data.codigo || ''),
  };
  let out = base;
  for (const [k, v] of Object.entries(rep)) {
    out = out.split(k).join(v);
  }
  return out.replace(/\bHola hola\b/i, 'Hola').trim();
}

async function ejecutarBarridoRecordatoriosAgenda({
  db,
  ahoraMs = Date.now(),
  sendWithin24h = null,
}) {
  const lecturasPorComercio = {};
  let lecturasGlobalesInfra = 0;
  let enviados = 0;
  let pendientesPlantilla = 0;

  if (!db || typeof sendWithin24h !== 'function') {
    return { enviados, pendientesPlantilla, lecturasGlobalesInfra, lecturasPorComercio };
  }

  const tSnap = await db.collection('wa_tenants')
    .where('agenda_recordatorios.activo', '==', true)
    .limit(50)
    .get()
    .catch(() => ({ docs: [] }));
  lecturasGlobalesInfra += Math.max(1, (tSnap.docs || []).length);

  for (const tDoc of (tSnap.docs || [])) {
    const uid = tDoc.id;
    const t = tDoc.data() || {};
    if (t.activo === false || t.pausa_global?.activa === true) continue;
    if (t.capacidades?.agenda_bloques !== true) continue;

    const cfg = normalizarConfigRecordatorios(t);
    if (!cfg.activo || !cfg.horas_antes.length) continue;

    const maxH = Math.max(...cfg.horas_antes);
    const minMs = ahoraMs + 10 * 60000;
    const maxMs = ahoraMs + maxH * 3600000 + 10 * 60000;
    const citasCol = db.collection('wa_agenda').doc(uid).collection('citas');
    const cSnap = await citasCol
      .where('slotStartMs', '>', minMs)
      .where('slotStartMs', '<=', maxMs)
      .limit(80)
      .get()
      .catch(() => ({ docs: [] }));
    lecturasPorComercio[uid] = (lecturasPorComercio[uid] || 0) + Math.max(1, (cSnap.docs || []).length);

    const negocio = t.variables_negocio?.nombre_negocio || t.config?.nombre_comercial || 'nuestro negocio';
    const horasAsc = [...cfg.horas_antes].sort((a, b) => a - b);

    for (const cDoc of (cSnap.docs || [])) {
      const c = cDoc.data() || {};
      if (!ESTADOS_ACTIVOS.has(c.estado)) continue;
      if (c.confirmacion_asistencia === 'confirmada_cliente') continue;
      const chatHash = String(c.chatHash || '').trim();
      if (!chatHash || chatHash === 'anon' || chatHash.startsWith('manual_')) continue;

      const restMs = Number(c.slotStartMs || 0) - ahoraMs;
      if (restMs <= 10 * 60000) continue;

      const hito = horasAsc.find((h) => restMs <= h * 3600000);
      if (!hito) continue;
      const k = hito + 'h';
      const prevMap = (c.recordatorios_enviados && typeof c.recordatorios_enviados === 'object')
        ? c.recordatorios_enviados : {};
      if (prevMap[k]) continue;

      const texto = renderMensajeRecordatorio(cfg.mensaje, {
        negocio,
        cliente: c.cliente_nombre || '',
        servicio: c.servicio || c.notas_cliente || 'tu cita',
        fecha: c.fecha,
        hora: c.hora,
        codigo: c.codigo,
      });

      const res = await sendWithin24h(uid, chatHash, texto, {
        idempotencyKey: `ag_rem_${uid}_${cDoc.id}_${k}`,
        layer: 'AGENDA_RECORDATORIO',
        tags: ['@Recordatorio'],
      }).catch(() => ({ ok: false, motivo: 'ERROR_ENVIO' }));

      const canal = res.ok
        ? 'ventana_24h'
        : (res.requierePlantillaMeta ? 'requiere_plantilla_meta' : 'error_envio');
      if (res.ok) enviados++;
      else if (res.requierePlantillaMeta) pendientesPlantilla++;

      await cDoc.ref.set({
        recordatorios_enviados: { ...prevMap, [k]: ahoraMs },
        ultimo_recordatorio_ms: ahoraMs,
        ultimo_recordatorio_hito: k,
        ultimo_recordatorio_canal: canal,
        plantilla_meta_sugerida: cfg.plantilla_meta,
        confirmacion_asistencia: c.confirmacion_asistencia || 'pendiente',
        actualizado_en_ms: ahoraMs,
      }, { merge: true }).catch(() => {});
    }
  }

  return { enviados, pendientesPlantilla, lecturasGlobalesInfra, lecturasPorComercio };
}

module.exports = {
  HORAS_PERMITIDAS,
  MSG_DEFAULT,
  normalizarConfigRecordatorios,
  renderMensajeRecordatorio,
  ejecutarBarridoRecordatoriosAgenda,
};
