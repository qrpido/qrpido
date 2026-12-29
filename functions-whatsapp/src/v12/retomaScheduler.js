'use strict';

/**
 * GEOKATU GWA-12 / GK45.3.4 (K4) · Motor de Retomas 24h Universales y Liberación TTL de Cupos.
 * R5: Filtra vencimientos (expires_at_ms <= ahoraMs) y sesiones vencidas (proxima_accion_ms <= ahoraMs)
 * directamente en Firestore para evitar leer documentos activos que aún no requieren acción.
 * K4: Retoma cualquier chat abierto donde el bot fue el último en escribir esperando respuesta
 * del cliente (incluido saludo inicial), con N ciclos al día y freno ante despedida/cierre o handoff.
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
const { aplicarTelemetriaEnBatch } = require('../telemetry/usageCounters');
const COMERCIO_GLOBAL_SCHEDULER = '_infra_scheduler';

const VENTANA_RETOMA_1_MS = 15 * 60 * 1000;
const VENTANA_RETOMA_2_MS = 2 * 60 * 60 * 1000;
const CIERRE_INACTIVO_MS = 4 * 60 * 60 * 1000;
const ESTADOS_ACTIVOS_RETOMA = ['esperando_cliente', 'carrito_activo', 'cupo_bloqueado', 'esperando_pago'];
const ESTADOS_COMERCIALES_CARRITO = new Set(['carrito_activo', 'cupo_bloqueado', 'esperando_pago']);

function normalizarTextoSimple(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function esDespedidaOCierreUsuario(texto) {
  const s = normalizarTextoSimple(texto);
  if (!s) return false;
  // Cancelación o cierre explícito siempre frena retomas
  if (/\b(cancelar(\s+(conversacion|chat|pedido|todo))?|no\s+gracias|no\s+me\s+interesa|ya\s+no(\s+(quiero|necesito|me\s+interesa))?|dejalo\s+asi|olvidalo|cerrar\s+conversacion)\b/.test(s)) {
    return true;
  }
  // Si incluye pregunta o intención de consulta/compra nueva, no es despedida
  if (s.includes('?') || /\b(precio|cuanto|vale|tienen|tienes|quiero|necesito|disponible|catalogo|envio|domicilio|horario|donde|ubicacion|cita|agendar|comprar|pedir|pagar|transferencia|nequi|daviplata)\b/.test(s)) {
    return false;
  }
  // Despedidas o agradecimientos de cierre breves
  if (s.length <= 90 && /\b(gracias|muchas\s+gracias|mil\s+gracias|hasta\s+luego|hasta\s+pronto|chao|chau|adios|bye|nos\s+vemos|feliz\s+(dia|tarde|noche)|bendiciones|todo\s+claro|era\s+solo\s+eso|eso\s+era\s+todo|listo\s+gracias|perfecto\s+gracias|ok\s+gracias)\b/.test(s)) {
    return true;
  }
  return false;
}

function calcularProximaAccionMs(session = {}, ahoraMs = Date.now()) {
  if (!session || session.handoff_activo === true) return null;
  if (session.ultimo_emisor && session.ultimo_emisor !== 'bot') return null;
  if (session.estado_comercial && !ESTADOS_ACTIVOS_RETOMA.includes(session.estado_comercial)) return null;
  const ultimoUsuarioMs = Number(session.last_user_msg_ms || session.actualizado_en_ms || ahoraMs);
  const referenciaInactividadMs = Number(session.ultimo_bot_msg_ms || ultimoUsuarioMs);
  const retomaCount = Number(session.retoma_count || 0);
  const ventanaHastaMs = Number(session.ventana_24h_expira_en_ms || (ultimoUsuarioMs + 86400000));
  const cierreVentana = Math.max(0, ventanaHastaMs - 60000);

  let objetivo;
  if (retomaCount === 0) objetivo = referenciaInactividadMs + VENTANA_RETOMA_1_MS;
  else if (retomaCount === 1) objetivo = referenciaInactividadMs + VENTANA_RETOMA_2_MS;
  else objetivo = referenciaInactividadMs + CIERRE_INACTIVO_MS;

  return Math.min(objetivo, cierreVentana);
}

function construirCopyRetoma(nivel, session = {}, reglas = {}) {
  const custom = reglas?.retoma_copy && typeof reglas.retoma_copy === 'object' ? reglas.retoma_copy : {};
  const tieneContextoCompra = Boolean(session.ultimo_producto_interes) || ESTADOS_COMERCIALES_CARRITO.has(session.estado_comercial);
  const producto = session.ultimo_producto_interes || 'tu pedido';

  if (nivel === 1) {
    if (typeof custom.retoma_1 === 'string' && custom.retoma_1.trim()) {
      return custom.retoma_1.trim().slice(0, 500);
    }
    if (!tieneContextoCompra) {
      return 'Hola, sigo atento por aquí por si necesitas información o quieres ver alguna opción. ¿En qué te puedo ayudar?';
    }
    return `Hola, seguimos guardando ${producto} por unos minutos más. ¿Confirmamos ahora para despacharte o apartar tu espacio?`;
  }

  if (typeof custom.retoma_2 === 'string' && custom.retoma_2.trim()) {
    return custom.retoma_2.trim().slice(0, 500);
  }
  if (!tieneContextoCompra) {
    return 'Paso por última vez a confirmar si aún necesitas ayuda por aquí. Si prefieres cerrar esta conversación, escribe "cancelar conversación".';
  }
  return `Último aviso rápido sobre ${producto}: si todavía lo quieres, respóndeme por aquí y lo retomamos al instante. Si prefieres cerrar, escribe "cancelar conversación".`;
}

function sumarMapaLecturas(mapa, comercioId, delta = 1) {
  const cid = String(comercioId || '').trim();
  if (!cid || delta <= 0) return;
  mapa[cid] = (mapa[cid] || 0) + delta;
}

/**
 * I2: Consolida lecturas_programadas (y reintentos si existen) en UN SOLO batch,
 * separando el consumo atribuible a cada comercio del consumo global de infraestructura (_infra_scheduler).
 */
async function consolidarTelemetriaProgramadaEnBatch({
  db,
  lecturasGlobalesInfra = 0,
  lecturasPorComercio = {},
  reintentosPorComercio = {},
  ahoraMs = Date.now(),
  comercioGlobalId = COMERCIO_GLOBAL_SCHEDULER,
}) {
  if (!db || typeof db.batch !== 'function') return { consolidado: false, escrituras: 0 };
  const comercios = new Set([
    ...Object.keys(lecturasPorComercio || {}),
    ...Object.keys(reintentosPorComercio || {}),
  ]);
  const hayGlobal = Number(lecturasGlobalesInfra || 0) > 0;
  if (!comercios.size && !hayGlobal) return { consolidado: false, escrituras: 0 };

  const batch = db.batch();
  let escrituras = 0;

  for (const cid of comercios) {
    const lp = Number(lecturasPorComercio?.[cid] || 0);
    const rt = Number(reintentosPorComercio?.[cid] || 0);
    if (lp <= 0 && rt <= 0) continue;
    aplicarTelemetriaEnBatch({
      db,
      batch,
      comercioId: cid,
      ahoraMs,
      eficiencia: {
        lecturas_programadas: lp,
        documentos_recuperados: lp,
        reintentos_transaccion: rt,
      },
    });
    escrituras += 1;
  }

  if (hayGlobal) {
    aplicarTelemetriaEnBatch({
      db,
      batch,
      comercioId: comercioGlobalId,
      ahoraMs,
      eficiencia: {
        lecturas_programadas: Number(lecturasGlobalesInfra),
      },
    });
    escrituras += 1;
  }

  if (escrituras > 0) await batch.commit();
  return { consolidado: escrituras > 0, escrituras };
}

async function ejecutarBarridoRetomas({
  db,
  sendWithin24h,
  ahoraMs = Date.now(),
  maxPorCorrida = 60,
  consolidarTelemetria = true,
}) {
  const resumen = {
    locksExpirados: 0,
    ticketsExpirados: 0,
    retomas1Enviadas: 0,
    retomas2Enviadas: 0,
    sesionesCerradasInactivo: 0,
    bloqueadosFuera24h: 0,
    lecturasProgramadas: 0,
    lecturasGlobalesInfra: 0,
    lecturasPorComercio: {},
  };

  const registrarLecturasQuery = (docs) => {
    if (!docs || docs.length === 0) {
      resumen.lecturasGlobalesInfra += 1;
      return;
    }
    for (const d of docs) {
      const data = (typeof d.data === 'function' ? d.data() : {}) || {};
      if (data.comercioId) sumarMapaLecturas(resumen.lecturasPorComercio, data.comercioId, 1);
      else resumen.lecturasGlobalesInfra += 1;
      resumen.lecturasProgramadas += 1;
    }
  };

  // 1. Solo locks de cupo ya vencidos
  const locksSnap = await db
    .collection(COLECCIONES_V12.slotLocks)
    .where('status', '==', 'BLOQUEADO')
    .where('expires_at_ms', '<=', ahoraMs)
    .orderBy('expires_at_ms', 'asc')
    .limit(Math.max(maxPorCorrida, 100))
    .get();
  registrarLecturasQuery(locksSnap.docs);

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

  // 2. Solo tickets de conciliación pendientes ya vencidos
  const tktSnap = await db
    .collection(COLECCIONES_V12.tickets)
    .where('status', '==', ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION)
    .where('expires_at_ms', '<=', ahoraMs)
    .orderBy('expires_at_ms', 'asc')
    .limit(Math.max(maxPorCorrida, 100))
    .get();
  registrarLecturasQuery(tktSnap.docs);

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

  // 3. Solo sesiones activas cuya proxima_accion_ms ya venció
  const sessSnap = await db
    .collection(COLECCIONES_V12.sessions)
    .where('estado_comercial', 'in', ESTADOS_ACTIVOS_RETOMA)
    .where('proxima_accion_ms', '<=', ahoraMs)
    .orderBy('proxima_accion_ms', 'asc')
    .limit(maxPorCorrida)
    .get();
  registrarLecturasQuery(sessSnap.docs);

  const cacheReglas = new Map();
  for (const doc of sessSnap.docs) {
    const s = doc.data() || {};
    if (!s.comercioId || !s.chat) continue;
    if (s.handoff_activo === true || (s.ultimo_emisor && s.ultimo_emisor !== 'bot')) {
      await doc.ref.set({ proxima_accion_ms: null, actualizado_en_ms: ahoraMs }, { merge: true });
      continue;
    }

    const ultimoUsuarioMs = Number(s.last_user_msg_ms || s.actualizado_en_ms || 0);
    if (!ultimoUsuarioMs) continue;
    const refInactividadMs = Number(s.ultimo_bot_msg_ms || ultimoUsuarioMs);
    const inactivoMs = ahoraMs - refInactividadMs;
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
          proxima_accion_ms: null,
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
          proxima_accion_ms: null,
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
    if (!nivelEnviar) {
      const nextMs = calcularProximaAccionMs(s, ahoraMs);
      if (nextMs && nextMs > ahoraMs) {
        await doc.ref.set({ proxima_accion_ms: nextMs, actualizado_en_ms: ahoraMs }, { merge: true });
      }
      continue;
    }

    if (!cacheReglas.has(s.comercioId)) {
      cacheReglas.set(s.comercioId, await leerReglasComercio(db, s.comercioId));
    }
    const copy = construirCopyRetoma(nivelEnviar, s, cacheReglas.get(s.comercioId));
    const envio =
      typeof sendWithin24h === 'function'
        ? await sendWithin24h(s.comercioId, s.chat, copy, {
            idempotencyKey: `retoma:${s.comercioId}:${s.chat}:${refInactividadMs}:r${nivelEnviar}`,
            layer: 'RETOMA',
          })
        : { ok: false, motivo: 'sin_emisor' };

    if (envio.ok) {
      const siguienteAccionMs = calcularProximaAccionMs({ ...s, retoma_count: nivelEnviar }, ahoraMs);
      await doc.ref.set(
        {
          retoma_count: nivelEnviar,
          ultima_retoma_en_ms: ahoraMs,
          proxima_accion_ms: siguienteAccionMs,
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
          proxima_accion_ms: null,
          actualizado_en_ms: ahoraMs,
        },
        { merge: true }
      );
    }
  }

  if (consolidarTelemetria) {
    resumen.telemetriaConsolidada = await consolidarTelemetriaProgramadaEnBatch({
      db,
      lecturasGlobalesInfra: resumen.lecturasGlobalesInfra,
      lecturasPorComercio: resumen.lecturasPorComercio,
      ahoraMs,
    });
  }
  return resumen;
}

module.exports = {
  VENTANA_RETOMA_1_MS,
  VENTANA_RETOMA_2_MS,
  CIERRE_INACTIVO_MS,
  ESTADOS_ACTIVOS_RETOMA,
  esDespedidaOCierreUsuario,
  calcularProximaAccionMs,
  construirCopyRetoma,
  COMERCIO_GLOBAL_SCHEDULER,
  consolidarTelemetriaProgramadaEnBatch,
  ejecutarBarridoRetomas,
};
