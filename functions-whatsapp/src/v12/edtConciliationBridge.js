'use strict';

/**
 * GEOKATU GWA-12 · Puente de Conciliacion Financiera y Tickets EDT Studio.
 * - Ninguna captura de pantalla aprueba ni cierra una venta por si sola.
 * - Anti-duplicados por receipt_hash en wa12_receipt_hashes.
 * - Espejo automatico en edt_espacios/{proyecto_edt_id}/tickets (ticketType: 'financiero').
 */

const crypto = require('node:crypto');
const {
  COLECCIONES_V12,
  DEFAULT_LOCK_TTL_MS,
  sha256Hex,
  sanitizarIdDoc,
  construirIdempotencyKey,
  formatearCop,
  liberarCupoAtomico,
  cerrarVentaIdempotente,
} = require('./commercialEngine');

const ESTADOS_TICKET_CONCILIACION = Object.freeze({
  PENDIENTE_REVISION: 'PENDIENTE_REVISION',
  APROBADO_CONCILIADO: 'APROBADO_CONCILIADO',
  RECHAZADO_SIN_FONDO: 'RECHAZADO_SIN_FONDO',
  DIFERENCIA_MONTO: 'DIFERENCIA_MONTO',
  EXPIRADO: 'EXPIRADO',
});

const ESTADOS_RESOLUCION_PERMITIDOS = new Set([
  ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO,
  ESTADOS_TICKET_CONCILIACION.RECHAZADO_SIN_FONDO,
  ESTADOS_TICKET_CONCILIACION.DIFERENCIA_MONTO,
  ESTADOS_TICKET_CONCILIACION.EXPIRADO,
]);

function calcularHashComprobante({ buffer, texto = '', mediaId = '', monto = 0, referencia = '' }) {
  if (Buffer.isBuffer(buffer) && buffer.length > 0) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  }
  const semilla = [
    String(mediaId || '').trim(),
    String(referencia || '').trim().toUpperCase(),
    String(Math.round(Number(monto) || 0)),
    String(texto || '').trim().toLowerCase().slice(0, 400),
  ].join('|');
  return sha256Hex(semilla);
}

function extraerDatosCandidatosTexto(texto = '') {
  const s = String(texto || '');
  const refMatch = s.match(/(?:ref(?:erencia)?|comprobante|cus|aprobacion|nro|numero)[:#\s-]*([A-Za-z0-9_-]{5,32})/i);
  const montoMatch = s.match(/\$?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,8})\b/);
  const bancoMatch = s.match(/\b(bancolombia|nequi|daviplata|davivienda|bbva|bogota|occidente|av\s*villas|pse|bre-b)\b/i);

  let montoCop = 0;
  if (montoMatch) {
    montoCop = Number(String(montoMatch[1]).replace(/[.,]/g, '')) || 0;
  }

  return {
    referenceCandidate: refMatch ? refMatch[1].trim().toUpperCase() : '',
    amountCandidateCop: montoCop,
    bankEntity: bancoMatch ? bancoMatch[1].toUpperCase() : 'NO_DETECTADO',
  };
}

async function crearTicketConciliacionEdt({
  db,
  tenant,
  chat,
  orderId = '',
  amountCop = 0,
  referenceCandidate = '',
  receiptHash = '',
  bankEntity = '',
  mediaId = '',
  slotKey = '',
  ahoraMs = Date.now(),
}) {
  const comercioId = sanitizarIdDoc(tenant?.comercioId || '', 64);
  if (!db || !comercioId || !chat) {
    return { ok: false, motivo: 'PARAMETROS_TICKET_INVALIDOS' };
  }

  const hashFinal =
    /^[a-f0-9]{64}$/i.test(String(receiptHash || ''))
      ? String(receiptHash).toLowerCase()
      : calcularHashComprobante({ mediaId, monto: amountCop, referencia: referenceCandidate, texto: `${chat}:${ahoraMs}` });

  const orderFinal = sanitizarIdDoc(orderId || `ORD-${ahoraMs.toString(36).toUpperCase()}`, 48);
  const ticketId = `EDT-CONC-${ahoraMs.toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const idempotencyKey = construirIdempotencyKey(comercioId, referenceCandidate || orderFinal || ticketId);
  const hashDocRef = db.collection(COLECCIONES_V12.receiptHashes).doc(`${comercioId}__${hashFinal}`);
  const ticketRef = db.collection(COLECCIONES_V12.tickets).doc(ticketId);
  const expMs = ahoraMs + DEFAULT_LOCK_TTL_MS;

  const resultado = await db.runTransaction(async (tx) => {
    const prevHash = await tx.get(hashDocRef);
    if (prevHash.exists) {
      const hData = prevHash.data() || {};
      if (hData.order_id && hData.order_id !== orderFinal) {
        return {
          ok: false,
          duplicado: true,
          motivo: 'COMPROBANTE_DUPLICADO',
          ticketPrevioId: hData.ticket_id || '',
        };
      }
      if (hData.ticket_id) {
        const existingSnap = await tx.get(db.collection(COLECCIONES_V12.tickets).doc(hData.ticket_id));
        if (existingSnap.exists) {
          return {
            ok: true,
            idempotentReplay: true,
            ticket: existingSnap.data(),
          };
        }
      }
    }

    const ticketDoc = {
      ticket_id: ticketId,
      comercioId,
      proyecto_edt_id: tenant?.proyecto_edt_id || null,
      order_id: orderFinal,
      chat: String(chat),
      idempotency_key: idempotencyKey,
      reference_code: sanitizarIdDoc(referenceCandidate || orderFinal, 64),
      amount_cop: Math.round(Number(amountCop) || 0),
      monto_recibido_cop: 0,
      bank_entity: String(bankEntity || 'NO_DETECTADO').slice(0, 40),
      media_id: String(mediaId || '').slice(0, 128),
      receipt_hash: hashFinal,
      slot_key: String(slotKey || ''),
      status: ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION,
      resolution_note: '',
      notificacion_enviada_para: null,
      creado_en_ms: ahoraMs,
      actualizado_en_ms: ahoraMs,
      expires_at_ms: expMs,
      expiresAt: new Date(ahoraMs + 30 * 86400000),
    };

    tx.create(hashDocRef, {
      comercioId,
      receipt_hash: hashFinal,
      ticket_id: ticketId,
      order_id: orderFinal,
      creado_en_ms: ahoraMs,
      expiresAt: new Date(ahoraMs + 90 * 86400000),
    });
    tx.create(ticketRef, ticketDoc);

    const sessRef = db.collection(COLECCIONES_V12.sessions).doc(`${comercioId}__${chat}`);
    tx.set(
      sessRef,
      {
        comercioId,
        chat: String(chat),
        estado_comercial: 'esperando_pago',
        ultimo_ticket_id: ticketId,
        ultimo_order_id: orderFinal,
        actualizado_en_ms: ahoraMs,
        expiresAt: new Date(ahoraMs + 48 * 3600000),
      },
      { merge: true }
    );

    return { ok: true, idempotentReplay: false, ticket: ticketDoc };
  });

  if (resultado.ok && !resultado.idempotentReplay && tenant?.proyecto_edt_id) {
    try {
      const spaceId = String(tenant.proyecto_edt_id).trim();
      const spaceRef = db.collection('edt_espacios').doc(spaceId);
      const spaceSnap = await spaceRef.get();
      if (spaceSnap.exists) {
        await spaceRef.collection('tickets').doc(ticketId).set({
          id: ticketId,
          title: `Conciliar pago ${formatearCop(amountCop)} · ${orderFinal}`.slice(0, 140),
          goal: `Validar ingreso real en banco para orden ${orderFinal}. Referencia candidata: ${referenceCandidate || 'sin referencia'}. Hash comprobante: ${hashFinal.slice(0, 16)}.`,
          mission: 'Conciliacion_Pagos_WA',
          state: 'pendiente',
          rev: 1,
          ticketType: 'financiero',
          meta: {
            tipo_movimiento: 'ingreso_venta_wa',
            moneda: 'COP',
            monto_estimado: Math.round(Number(amountCop) || 0),
            medio_pago: String(bankEntity || 'transferencia'),
            estado_conciliacion: ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION,
          },
          criteria: [
            'Comprobar ingreso real en cuenta bancaria o pasarela.',
            'Validar coincidencia exacta del monto y referencia.',
            'Cambiar estado del ticket de conciliacion para notificar al cliente.',
          ],
          deps: [],
          checks: [],
          notes: '',
          proof: `wa12_conciliacion_tickets/${ticketId}`,
          createdAt: ahoraMs,
          updatedAt: ahoraMs,
          source: 'whatsapp-v12',
        });
      }
    } catch (_) {
      // No bloquear la creacion del ticket operativo si el espejo EDT falla
    }
  }

  return resultado;
}

async function resolverTicketConciliacion({
  db,
  ticketId,
  comercioId,
  nuevoEstado,
  montoRecibidoCop = null,
  resolutionNote = '',
  resueltoPor = 'operador',
  txExterno = '',
  ahoraMs = Date.now(),
}) {
  const estadoClean = String(nuevoEstado || '').trim().toUpperCase();
  if (!ESTADOS_RESOLUCION_PERMITIDOS.has(estadoClean)) {
    return { ok: false, error: 'ESTADO_RESOLUCION_INVALIDO' };
  }
  const safeTicket = sanitizarIdDoc(ticketId, 80);
  if (!safeTicket) return { ok: false, error: 'TICKET_ID_INVALIDO' };

  const ref = db.collection(COLECCIONES_V12.tickets).doc(safeTicket);
  const out = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: false, error: 'TICKET_NO_ENCONTRADO' };
    const cur = snap.data() || {};
    if (comercioId && cur.comercioId !== comercioId) {
      return { ok: false, error: 'PERMISO_DENEGADO' };
    }
    if (cur.status === ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO) {
      return { ok: true, idempotentReplay: true, ticket: cur };
    }

    const patch = {
      status: estadoClean,
      resolution_note: String(resolutionNote || '').trim().slice(0, 500),
      resuelto_por: String(resueltoPor || 'operador').slice(0, 64),
      resuelto_en_ms: ahoraMs,
      actualizado_en_ms: ahoraMs,
    };
    if (montoRecibidoCop !== null && montoRecibidoCop !== undefined && Number.isFinite(Number(montoRecibidoCop))) {
      patch.monto_recibido_cop = Math.max(0, Math.round(Number(montoRecibidoCop)));
    }
    if (txExterno) {
      patch.tx_externo = String(txExterno).slice(0, 120);
    }

    tx.update(ref, patch);
    return { ok: true, idempotentReplay: false, ticket: { ...cur, ...patch } };
  });

  if (out.ok && out.ticket?.proyecto_edt_id) {
    try {
      const edtState =
        estadoClean === ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO
          ? 'aprobado'
          : estadoClean === ESTADOS_TICKET_CONCILIACION.EXPIRADO
            ? 'bloqueado'
            : 'revision';
      await db
        .collection('edt_espacios')
        .doc(String(out.ticket.proyecto_edt_id))
        .collection('tickets')
        .doc(safeTicket)
        .set(
          {
            state: edtState,
            notes: out.ticket.resolution_note || `Estado conciliacion: ${estadoClean}`,
            updatedAt: ahoraMs,
          },
          { merge: true }
        );
    } catch (_) {
      // No bloquear resolucion operativa
    }
  }

  return out;
}

function construirMensajePorEstadoTicket(ticket) {
  const status = ticket.status;
  const orderRef = ticket.order_id || ticket.ticket_id;
  if (status === ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO) {
    const montoTxt = ticket.amount_cop > 0 ? ` por ${formatearCop(ticket.amount_cop)}` : '';
    return `Pago confirmado${montoTxt} para tu orden ${orderRef}. Tu venta quedó cerrada y registrada correctamente. Gracias por tu compra.`;
  }
  if (status === ESTADOS_TICKET_CONCILIACION.RECHAZADO_SIN_FONDO) {
    const nota = ticket.resolution_note ? ` Detalle: ${ticket.resolution_note}.` : '';
    return `No logramos verificar el ingreso correspondiente a la orden ${orderRef}.${nota} Por favor envíanos un comprobante legible o solicita un enlace de pago directo para continuar.`;
  }
  if (status === ESTADOS_TICKET_CONCILIACION.DIFERENCIA_MONTO) {
    const esperado = Math.round(Number(ticket.amount_cop) || 0);
    const recibido = Math.round(Number(ticket.monto_recibido_cop) || 0);
    const faltante = Math.max(0, esperado - recibido);
    const detalleMonto =
      faltante > 0
        ? ` Registramos ${formatearCop(recibido)} de ${formatearCop(esperado)} (saldo pendiente: ${formatearCop(faltante)}).`
        : '';
    return `Detectamos una diferencia de monto en tu orden ${orderRef}.${detalleMonto} ¿Deseas completar el saldo o ajustar el pedido?`;
  }
  if (status === ESTADOS_TICKET_CONCILIACION.EXPIRADO) {
    return `El tiempo de espera de tu reserva (${orderRef}) venció y liberamos el cupo. Si todavía deseas concretar tu compra, respóndenos y revisamos disponibilidad de inmediato.`;
  }
  return '';
}

async function procesarCambioEstadoTicket({
  db,
  beforeData,
  afterData,
  ticketId,
  notifyCustomer,
  ahoraMs = Date.now(),
}) {
  if (!afterData || !afterData.status) return { skipped: true, reason: 'sin_datos' };
  const prevStatus = beforeData?.status || '';
  const nextStatus = afterData.status;
  if (prevStatus === nextStatus) return { skipped: true, reason: 'sin_cambio_estado' };
  if (nextStatus === ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION) {
    return { skipped: true, reason: 'pendiente' };
  }
  if (afterData.notificacion_enviada_para === nextStatus) {
    return { skipped: true, reason: 'ya_notificado' };
  }

  let cierre = null;
  if (nextStatus === ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO) {
    cierre = await cerrarVentaIdempotente({
      db,
      comercioId: afterData.comercioId,
      orderId: afterData.order_id,
      referenceCode: afterData.reference_code || ticketId,
      montoPesos: afterData.monto_recibido_cop || afterData.amount_cop,
      txExterno: afterData.tx_externo || ticketId,
      origen: afterData.resuelto_por === 'webhook_pasarela' ? 'webhook_pasarela' : 'ticket_edt',
      slotKey: afterData.slot_key || '',
      chat: afterData.chat || '',
      ahoraMs,
    });
  } else if (nextStatus === ESTADOS_TICKET_CONCILIACION.EXPIRADO && afterData.slot_key) {
    await liberarCupoAtomico({
      db,
      comercioId: afterData.comercioId,
      slotKey: afterData.slot_key,
      motivo: 'ticket_expirado',
      ahoraMs,
    });
  }

  const texto = construirMensajePorEstadoTicket(afterData);
  let envio = { ok: false, motivo: 'sin_notificador' };
  if (texto && typeof notifyCustomer === 'function' && afterData.chat) {
    envio = await notifyCustomer(afterData.comercioId, afterData.chat, texto, {
      idempotencyKey: `ticket:${ticketId}:${nextStatus}`,
      layer: 'CONCILIACION',
      tags: nextStatus === ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO ? ['Pedido'] : ['Seguimiento'],
    });
  }

  await db
    .collection(COLECCIONES_V12.tickets)
    .doc(String(ticketId))
    .set(
      {
        notificacion_enviada_para: nextStatus,
        notificacion_enviada_en_ms: ahoraMs,
        notificacion_ok: envio.ok === true,
        requiere_plantilla_meta: envio.requierePlantillaMeta === true,
        notificacion_motivo: envio.motivo || (envio.ok ? 'enviado' : 'pendiente'),
      },
      { merge: true }
    );

  return { ok: true, status: nextStatus, cierre, envio };
}

async function sincronizarPagoConfirmadoPos({ db, comercioId, pagoData, ahoraMs = Date.now() }) {
  if (!db || !comercioId || !pagoData) return { skipped: true };
  if (pagoData.estado !== 'APROBADO_CONCILIADO') return { skipped: true };
  const refCode = String(pagoData.referencia || '').trim();
  const orderId = String(pagoData.orden_id || '').trim();
  if (!refCode.startsWith('GKWA_') && !orderId) return { skipped: true };

  let ticketSnap = null;
  if (orderId) {
    const q = await db
      .collection(COLECCIONES_V12.tickets)
      .where('order_id', '==', orderId)
      .limit(5)
      .get();
    const match = q.docs.find((d) => (d.data() || {}).comercioId === comercioId);
    if (match) ticketSnap = match;
  }

  if (ticketSnap) {
    return resolverTicketConciliacion({
      db,
      ticketId: ticketSnap.id,
      comercioId,
      nuevoEstado: ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO,
      montoRecibidoCop: Number(pagoData.monto_pesos || 0),
      resolutionNote: `Confirmado automaticamente por pasarela ${pagoData.pasarela || 'WOMPI'}`,
      resueltoPor: 'webhook_pasarela',
      txExterno: String(pagoData.transaccion_externa || pagoData.pago_id || ''),
      ahoraMs,
    });
  }

  if (refCode.startsWith('GKWA_')) {
    return cerrarVentaIdempotente({
      db,
      comercioId,
      orderId,
      referenceCode: refCode,
      montoPesos: Number(pagoData.monto_pesos || 0),
      txExterno: String(pagoData.transaccion_externa || pagoData.pago_id || ''),
      origen: 'webhook_pasarela',
      ahoraMs,
    });
  }

  return { skipped: true };
}

module.exports = {
  ESTADOS_TICKET_CONCILIACION,
  ESTADOS_RESOLUCION_PERMITIDOS,
  calcularHashComprobante,
  extraerDatosCandidatosTexto,
  crearTicketConciliacionEdt,
  resolverTicketConciliacion,
  construirMensajePorEstadoTicket,
  procesarCambioEstadoTicket,
  sincronizarPagoConfirmadoPos,
};
