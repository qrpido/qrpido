'use strict';

/**
 * GEOKATU GWA-12 · Motor de Retomas 24h y Liberacion TTL de Cupos.
 * Consultas de campo unico para operar sin indices compuestos bloqueantes.
 */

const {
  COLECCIONES_V12,
  liberarCupoAtomico,
  leerReglasComercio,
} = require('./commercialEngine');
const {
  ESTADOS_TICKET_CONCILIACION,
  resolverTicketConciliacion,
} = require('./edtConciliationBridge');
const { registrarBuzzEnBatch } = require('./buzzAndPatch');
const { calcularTiempoColombia } = require('../v11/huellas');

const VENTANA_RETOMA_1_MS = 15 * 60 * 1000;
const VENTANA_RETOMA_2_MS = 2 * 60 * 60 * 1000;
const CIERRE_INACTIVO_MS = 4 * 60 * 60 * 1000;
const ESTADOS_ACTIVOS_RETOMA = ['carrito_activo', 'cupo_bloqueado', 'esperando_pago'];

function construirCopyRetoma(nivel, session, reglas = {}) {
  const custom = reglas?.retoma_copy && typeof reglas.retoma_copy === 'object' ? reglas.retoma_copy : {};
  const producto = session.ultimo_producto_interes || 'tu pedido';

  if (nivel === 1) {
    if (typeof custom.retoma_1 === 'string' && custom.retoma_1.trim()) {
      return custom.retoma_1.trim().slice(0, 500);
    }
    return `Hola, seguimos guardando ${producto} por unos minutos más. ¿Confirmamos ahora para despacharte o apartar tu espacio?`;
  }

  if (typeof custom.retoma_2 === 'string' && custom.retoma_2.trim()) {
    return custom.retoma_2.trim().slice(0, 500);
  }
  return `Último aviso rápido sobre ${producto}: si todavía lo quieres, respóndeme por aquí y lo retomamos al instante. Si prefieres cerrar, escribe "cancelar conversación".`;
}

async function ejecutarBarridoRetomas({
  db,
  sendWithin24h,
  ahoraMs = Date.now(),
  maxPorCorrida = 60,
}) {
  const resumen = {
    locksExpirados: 0,
    ticketsExpirados: 0,
    retomas1Enviadas: 0,
    retomas2Enviadas: 0,
    sesionesCerradasInactivo: 0,
    bloqueadosFuera24h: 0,
  };

  const locksSnap = await db
    .collection(COLECCIONES_V12.slotLocks)
    .where('status', '==', 'BLOQUEADO')
    .limit(Math.max(maxPorCorrida, 100))
    .get();

  for (const doc of locksSnap.docs) {
    const l = doc.data() || {};
    if (Number(l.expires_at_ms || 0) > ahoraMs) continue;
    const lib = await liberarCupoAtomico({
      db,
      comercioId: l.comercioId,
      slotKey: l.slot_key,
      motivo: 'ttl_15m_expirado',
      ahoraMs,
    });
    if (lib.liberado) resumen.locksExpirados += 1;
  }

  const tktSnap = await db
    .collection(COLECCIONES_V12.tickets)
    .where('status', '==', ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION)
    .limit(Math.max(maxPorCorrida, 100))
    .get();

  for (const doc of tktSnap.docs) {
    const t = doc.data() || {};
    if (Number(t.expires_at_ms || 0) > ahoraMs) continue;
    const res = await resolverTicketConciliacion({
      db,
      ticketId: doc.id,
      comercioId: t.comercioId,
      nuevoEstado: ESTADOS_TICKET_CONCILIACION.EXPIRADO,
      resolutionNote: 'Tiempo de espera vencido automaticamente',
      resueltoPor: 'sistema_ttl',
      ahoraMs,
    });
    if (res.ok && !res.idempotentReplay) resumen.ticketsExpirados += 1;
  }

  const sessSnap = await db
    .collection(COLECCIONES_V12.sessions)
    .where('estado_comercial', 'in', ESTADOS_ACTIVOS_RETOMA)
    .limit(maxPorCorrida)
    .get();

  const cacheReglas = new Map();
  for (const doc of sessSnap.docs) {
    const s = doc.data() || {};
    if (!s.comercioId || !s.chat) continue;
    if (s.handoff_activo === true) continue;

    const ultimoUsuarioMs = Number(s.last_user_msg_ms || s.actualizado_en_ms || 0);
    if (!ultimoUsuarioMs) continue;
    const inactivoMs = ahoraMs - ultimoUsuarioMs;
    const retomaCount = Number(s.retoma_count || 0);
    const ventanaHastaMs = Number(s.ventana_24h_expira_en_ms || (ultimoUsuarioMs + 86400000));
    const dentroVentana24h = ventanaHastaMs > ahoraMs + 60000;

    if (!dentroVentana24h) {
      resumen.bloqueadosFuera24h += 1;
      await doc.ref.set(
        {
          estado_comercial: 'INACTIVO_CERRADO',
          motivo_cierre: 'ventana_24h_cerrada',
          requiere_plantilla_meta: s.consent_flag === true,
          actualizado_en_ms: ahoraMs,
        },
        { merge: true }
      );
      if (s.slot_key) {
        await liberarCupoAtomico({ db, comercioId: s.comercioId, slotKey: s.slot_key, motivo: 'ventana_24h_cerrada', ahoraMs });
      }
      continue;
    }

    if (retomaCount >= 2 && inactivoMs >= CIERRE_INACTIVO_MS) {
      await doc.ref.set(
        {
          estado_comercial: 'INACTIVO_CERRADO',
          motivo_cierre: 'inactividad_sin_respuesta',
          actualizado_en_ms: ahoraMs,
        },
        { merge: true }
      );
      if (s.slot_key) {
        await liberarCupoAtomico({ db, comercioId: s.comercioId, slotKey: s.slot_key, motivo: 'inactivo_cerrado', ahoraMs });
      }
      const batch = db.batch();
      registrarBuzzEnBatch({
        db,
        batch,
        comercioId: s.comercioId,
        tsMs: ahoraMs,
        horaCol: calcularTiempoColombia(ahoraMs).horaKey,
        abandono: true,
      });
      await batch.commit();
      resumen.sesionesCerradasInactivo += 1;
      continue;
    }

    let nivelEnviar = 0;
    if (retomaCount === 0 && inactivoMs >= VENTANA_RETOMA_1_MS) {
      nivelEnviar = 1;
    } else if (retomaCount === 1 && inactivoMs >= VENTANA_RETOMA_2_MS) {
      nivelEnviar = 2;
    }
    if (!nivelEnviar) continue;

    if (!cacheReglas.has(s.comercioId)) {
      cacheReglas.set(s.comercioId, await leerReglasComercio(db, s.comercioId));
    }
    const copy = construirCopyRetoma(nivelEnviar, s, cacheReglas.get(s.comercioId));
    const envio =
      typeof sendWithin24h === 'function'
        ? await sendWithin24h(s.comercioId, s.chat, copy, {
            idempotencyKey: `retoma:${s.comercioId}:${s.chat}:${ultimoUsuarioMs}:r${nivelEnviar}`,
            layer: 'RETOMA',
          })
        : { ok: false, motivo: 'sin_emisor' };

    if (envio.ok) {
      await doc.ref.set(
        {
          retoma_count: nivelEnviar,
          ultima_retoma_en_ms: ahoraMs,
          actualizado_en_ms: ahoraMs,
        },
        { merge: true }
      );
      if (nivelEnviar === 1) resumen.retomas1Enviadas += 1;
      else resumen.retomas2Enviadas += 1;
    } else if (envio.requierePlantillaMeta) {
      resumen.bloqueadosFuera24h += 1;
      await doc.ref.set(
        {
          estado_comercial: 'INACTIVO_CERRADO',
          motivo_cierre: 'ventana_24h_cerrada',
          requiere_plantilla_meta: s.consent_flag === true,
          actualizado_en_ms: ahoraMs,
        },
        { merge: true }
      );
    }
  }

  return resumen;
}

module.exports = {
  VENTANA_RETOMA_1_MS,
  VENTANA_RETOMA_2_MS,
  CIERRE_INACTIVO_MS,
  ESTADOS_ACTIVOS_RETOMA,
  construirCopyRetoma,
  ejecutarBarridoRetomas,
};
