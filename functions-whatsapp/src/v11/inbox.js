'use strict';
const { createHash } = require('node:crypto');
const {
  FieldValue: { increment: inc },
} = require('firebase-admin/firestore');
const { resolverTenantActivo } = require('../security/tenantGate');
const { leerSecretoBoveda, cifrarValor, descifrarValor } = require('../security/credentialsVault');
const { obtenerPeriodoMensual, crearAcumuladorTelemetria, aplicarTelemetriaEnBatch } = require('../telemetry/usageCounters');
const { verificarYConsumirRateLimit } = require('../limits/rateLimiter');
const { graph, check } = require('./graph');
const { handoff } = require('./router');
const { buildMetaPayload } = require('./interactive');
const { transcribirNotaVoz } = require('./voiceTranscriber');
const { registrarHuellaEnBatch, normalizarEtiquetaCierre, calcularTiempoColombia } = require('./huellas');
const { COLECCIONES_V12 } = require('../v12/commercialEngine');
const {
  ESTADOS_ACTIVOS_RETOMA,
  esDespedidaOCierreUsuario,
  calcularProximaAccionMs,
} = require('../v12/retomaScheduler');
const {
  extraerDatosCandidatosTexto,
  calcularHashComprobante,
  crearTicketConciliacionEdt,
} = require('../v12/edtConciliationBridge');
const { registrarBuzzEnBatch } = require('../v12/buzzAndPatch');
const day = 86400000,
  hash = (x) => createHash('sha256').update(x).digest('hex');
const phase = { accepted: 1, sent: 2, failed: 3, delivered: 4, read: 5 };
function inbox({ db, key, route, api = graph, now = Date.now, transcribe = transcribirNotaVoz }) {
  const head = (uid, c) => db.doc('wa11_inbox/' + uid + '/wa11_chats/' + c);
  const sessDoc = (uid, c) => db.collection(COLECCIONES_V12.sessions).doc(uid + '__' + c);
  const msg = (h, id) => h.collection('wa11_text').doc(id);
  const counter = (uid, p) => db.doc('wa_telemetria_uso/' + uid + '_' + p);
  async function accept(messages, payload, scope) {
    for (const entry of payload.entry)
      for (const change of entry.changes) {
        const value = change.value || {},
          pid = value.metadata?.phone_number_id;
        if (change.field === 'smb_message_echoes' && pid) {
          const resolved = await resolverTenantActivo(db, pid);
          if (
            resolved.ok &&
            resolved.tenant.coexistencia &&
            (!scope || resolved.tenant.comercioId === scope)
          ) {
            const uid = resolved.tenant.comercioId;
            for (const e of value.message_echoes || []) {
              if (!e.id || !/^\d{6,18}$/.test(e.to)) continue;
              const h = head(uid, hash(uid + ':' + e.to)),
                r = msg(h, hash('echo:' + e.id)),
                at = Number(e.timestamp) * 1000;
              if (!Number.isFinite(at) || at + day <= now() || at > now() + 60000) continue;
              await db.runTransaction(async (tx) => {
                const a = (await tx.get(h)).data();
                if (!a || a.until <= now() || (await tx.get(r)).exists) return;
                tx.create(r, {
                  dir: 'owner',
                  status: 'sent',
                  at,
                  text: cifrarValor(e.text?.body?.trim() || '[Adjunto desde WhatsApp]', key()),
                  expiresAt: new Date(at + day),
                });
                tx.update(h, { human: true, epoch: inc(1), reason: 'manual', revision: inc(1) });
                tx.set(sessDoc(uid, hash(uid + ':' + e.to)), {
                  comercioId: uid,
                  chat: hash(uid + ':' + e.to),
                  handoff_activo: true,
                  handoff_motivo: 'echo_whatsapp',
                  ultimo_emisor: 'owner',
                  proxima_accion_ms: null,
                  actualizado_en_ms: now(),
                }, { merge: true });
              });
            }
          }
        }
        for (const st of value.statuses || []) {
          if (!Object.hasOwn(phase, st.status) || !st.id) continue;
          const lookup = await db.doc('wa11_receipts/' + hash(st.id)).get();
          const data = lookup.data();
          if (!data || data.pid !== pid || (scope && scope !== data.uid)) continue;
          const h = head(data.uid, data.chat),
            r = msg(h, data.item);
          await db.runTransaction(async (tx) => {
            const m = (await tx.get(r)).data(),
              a = (await tx.get(h)).data();
            if (!m || !a || phase[m.status] >= phase[st.status]) return;
            tx.update(r, { status: st.status });
            tx.update(h, {
              revision: inc(1),
              ...(st.status === 'failed' ? { human: true, reason: 'fallo_entrega' } : {}),
            });
          });
        }
      }
    for (const m of messages) {
      const resolved = await resolverTenantActivo(db, m.phoneNumberId);
      if (!resolved.ok) continue;
      const t = resolved.tenant,
        uid = t.comercioId;
      if (scope && uid !== scope) return { status: 403, body: { ok: false } };
      if (
        !/^\d{6,18}$/.test(m.from) ||
        !m.wamid ||
        !m.timestampMs ||
        m.timestampMs > now() + 60000 ||
        m.timestampMs + day <= now()
      )
        continue;
      const chat = hash(uid + ':' + m.from),
        item = hash(m.phoneNumberId + ':' + m.wamid);
      const h = head(uid, chat),
        r = msg(h, item),
        time = now(),
        p = obtenerPeriodoMensual(time),
        usage = counter(uid, p);
      const ts = Math.min(time, m.timestampMs);
      const dedupe = db.doc('wa_eventos_dedupe/' + item);
      try {
        await db.runTransaction(async (tx) => {
          if ((await tx.get(dedupe)).exists) {
            tx.set(usage, { periodo: p, comercioId: uid, duplicados_webhook: inc(1) }, { merge: true });
            return;
          }
          const a = (await tx.get(h)).data() || {};
          const fresh = ts >= (a.sessionUntil || 0);
          const used = fresh ? (await tx.get(usage)).data()?.sesiones_ventana_24h || 0 : 0;
          const over = fresh ? used >= (t.limites.conversaciones_24h_mes ?? 500) : !!a.over;
          const latest = ts >= (a.last || 0),
            last = Math.max(ts, a.last || 0);
          const human =
            (!!a.human && (!fresh || !['cuota', 'pausa', 'frecuencia'].includes(a.reason))) ||
            over ||
            !t.activo;
          tx.create(dedupe, { comercioId: uid, expiresAt: new Date(time + 3 * day) });
          tx.set(
            h,
            {
              last,
              until: last + day,
              expiresAt: new Date(last + 2 * day),
              sessionUntil: fresh ? ts + day : a.sessionUntil,
              over,
              pid: m.phoneNumberId,
              masked: '•••• ' + m.from.slice(-4),
              recipient: cifrarValor(m.from, key()),
              latest: latest ? item : a.latest,
              human,
              reason: over ? 'cuota' : !t.activo ? 'pausa' : a.reason || '',
              revision: inc(1),
            },
            { merge: true },
          );
          tx.set(
            usage,
            {
              periodo: p,
              comercioId: uid,
              mensajes_entrantes: inc(1),
              sesiones_ventana_24h: inc(fresh ? 1 : 0),
            },
            { merge: true },
          );
          tx.create(r, {
            at: ts,
            received: time,
            expiresAt: new Date(ts + day),
            dir: 'in',
            kind: m.type || 'text',
            ...(m.interactiveId ? { actionId: String(m.interactiveId).slice(0, 160) } : {}),
            ...(m.mediaId ? { mediaId: String(m.mediaId).slice(0, 128), mediaMime: String(m.mediaMime || 'audio/ogg').slice(0, 64) } : {}),
            ...(m.mediaSha256 ? { mediaSha256: String(m.mediaSha256).slice(0, 128) } : {}),
            text: cifrarValor(m.text.trim() || '[Adjunto o mensaje no textual]', key()),
            status: latest && !human ? 'queued' : 'manual',
            epoch: a.epoch || 0,
          });
        });

        {
          const textoEntrante = String(m.text || '').trim();
          const esDespedida = esDespedidaOCierreUsuario(textoEntrante);
          const patchSess = {
            comercioId: uid,
            chat,
            last_user_msg_ms: ts,
            ventana_24h_expira_en_ms: ts + day,
            ultimo_emisor: 'cliente',
            retoma_count: 0,
            proxima_accion_ms: null,
            actualizado_en_ms: time,
            expiresAt: new Date(time + 2 * day),
          };
          if (esDespedida) {
            patchSess.estado_comercial = 'CERRADO_USUARIO';
            patchSess.motivo_cierre = 'despedida_usuario';
          }
          await sessDoc(uid, chat).set(patchSess, { merge: true }).catch(() => {});
        }
      } catch (err) {
        const cid = item.slice(0, 16);
        console.error(JSON.stringify({ ev: 'wa_accept_error', correlationId: cid, tenantId: uid, messageId: item, error: String(err?.code || err?.message || 'TX_ERROR').slice(0, 120) }));
        await db.doc('wa11_dead_letter/' + uid + '_' + item).set({
          comercioId: uid,
          chat,
          item,
          stage: 'accept',
          correlationId: cid,
          error: String(err?.code || err?.message || 'TX_ERROR').slice(0, 200),
          at: time,
          expiresAt: new Date(time + 7 * day),
        }, { merge: true }).catch(() => {});
      }
    }
    return { status: 200, body: { ok: true } };
  }
  async function dispatch(uid, chat, item, text, mode, expected, decision = {}) {
    const h = head(uid, chat),
      r = msg(h, item),
      sRef = sessDoc(uid, chat),
      [aSnap, sSnap] = await Promise.all([h.get(), sRef.get().catch(() => null)]),
      a = aSnap.data(),
      sessActual = sSnap && sSnap.exists ? (sSnap.data() || {}) : {};
    check(a, 'CHAT_NO_DISPONIBLE');
    const resolved = await resolverTenantActivo(db, a.pid);
    check(resolved.ok && resolved.tenant.comercioId === uid, 'LINEA_NO_DISPONIBLE');
    const token = await leerSecretoBoveda({
      db,
      comercioId: uid,
      item: 'meta_whatsapp',
      vaultKey: key(),
      soloScopeComercio: true,
    });
    check(token, 'FALTA_TOKEN');
    const auto = mode === 'bot',
      time = now();
    const claimed = await db.runTransaction(async (tx) => {
      const curr = (await tx.get(h)).data(),
        old = (await tx.get(r)).data();
      if (old) return false;
      const tenant = (await tx.get(db.doc('wa_tenants/' + resolved.tenant.id))).data();
      check(
        tenant &&
          tenant.phone_number_id === a.pid &&
          !tenant.servicio_suspendido &&
          !tenant.bot_pausado_global,
        'LINEA_NO_DISPONIBLE',
      );
      check(curr && curr.until > now() + 2000 && curr.pid === a.pid, 'VENTANA_CERRADA');
      check((curr.busyUntil || 0) <= now(), 'ENVIO_EN_CURSO');
      if (auto) {
        if (
          !tenant.activo ||
          curr.human ||
          curr.latest !== expected.item ||
          (curr.epoch || 0) !== expected.epoch
        )
          return false;
        if (
          JSON.stringify(tenant.playbooks) !== JSON.stringify(expected.plays) ||
          JSON.stringify(tenant.variables_negocio) !== JSON.stringify(expected.vars)
        )
          return false;
      } else if (mode !== 'system') {
        check(curr.human && curr.epoch === expected.epoch, 'TOMA_EL_CHAT');
      }
      tx.create(r, {
        at: time,
        expiresAt: new Date(time + day),
        dir: mode === 'system' ? 'bot' : mode,
        text: cifrarValor(text, key()),
        status: 'sending',
        layer: decision.layer || 'MANUAL',
      });
      tx.update(h, {
        revision: inc(1),
        busyUntil: time + 16000,
        ...(decision.human ? { human: true, reason: decision.why } : {}),
      });
      return true;
    });
    if (!claimed) return { duplicate: true, status: (await r.get()).data()?.status || 'skipped' };
    let status = 'uncertain',
      id;
    try {
      if (now() + 500 >= a.until) status = 'failed';
      else {
        const payload = buildMetaPayload(
          descifrarValor(a.recipient, key()),
          text,
          auto ? decision.interactive || null : null,
        );
        const result = await api(a.pid + '/messages', token, payload);
        id = result.messages?.[0]?.id;
        if (id) status = 'accepted';
      }
    } catch (e) {
      if (e.publicCode?.startsWith('META_RECHAZO')) status = 'failed';
    }
    const p = obtenerPeriodoMensual(time),
      batch = db.batch();
    batch.update(r, { status });
    batch.update(h, {
      busyUntil: 0,
      revision: inc(1),
      ...(auto && id && decision.draft !== undefined ? { draft: decision.draft } : {}),
      ...(decision.human || !id ? { draft: null } : {}),
      ...(!id ? { human: true, reason: status } : {}),
    });
    if (id)
      batch.set(db.doc('wa11_receipts/' + hash(id)), {
        uid,
        chat,
        item,
        pid: a.pid,
        expiresAt: new Date(time + day),
      });
    aplicarTelemetriaEnBatch({
      db,
      batch,
      comercioId: uid,
      ahoraMs: time,
      mensajesSalientes: id ? 1 : 0,
      fallosEnvio: id ? 0 : 1,
      turnosCapa0CeroTokens: decision.layer === 'CAPA_0' ? 1 : 0,
      turnosCapa1Playbook: decision.layer === 'CAPA_1' ? 1 : 0,
      turnosTransaccionales: ['AGENDA_TX', 'CATALOGO_TX'].includes(decision.layer) ? 1 : 0,
      respuestasDeterministas: ['CAPA_0', 'AGENDA_TX', 'CATALOGO_TX'].includes(decision.layer) ? 1 : 0,
      intervencionesHumanas: decision.human || !id || !auto ? 1 : 0,
      eficiencia: decision.eficiencia || null,
    });
    registrarHuellaEnBatch({
      db,
      batch,
      comercioId: uid,
      tenant: resolved.tenant,
      tsMs: time,
      capa: decision.layer || (auto ? 'HUMANO' : 'MANUAL'),
      botones: Array.isArray(decision.ids) ? decision.ids : [],
      motivoHumano: decision.human ? (decision.why || 'revision') : (!id ? status : ''),
      etiquetasCierre: Array.isArray(decision.tags) ? decision.tags : [],
    });
    if (auto) {
      const pasaAHumano = decision.human === true || !id;
      const cerradoPorUsuario = decision.cierreUsuario === true || sessActual.estado_comercial === 'CERRADO_USUARIO' || sessActual.estado_comercial === 'CANCELADO_USUARIO';
      if (pasaAHumano) {
        batch.set(sRef, {
          comercioId: uid,
          chat,
          handoff_activo: true,
          handoff_motivo: decision.human ? (decision.why || 'handoff') : status,
          proxima_accion_ms: null,
          actualizado_en_ms: time,
        }, { merge: true });
      } else if (cerradoPorUsuario) {
        batch.set(sRef, {
          comercioId: uid,
          chat,
          handoff_activo: false,
          ultimo_emisor: 'bot',
          ultimo_bot_msg_ms: time,
          proxima_accion_ms: null,
          actualizado_en_ms: time,
        }, { merge: true });
      } else {
        const estadoObjetivo = ESTADOS_ACTIVOS_RETOMA.includes(sessActual.estado_comercial)
          ? sessActual.estado_comercial
          : 'esperando_cliente';
        const lastUserMs = Number(sessActual.last_user_msg_ms || a.last || time);
        const ventanaHastaMs = Number(sessActual.ventana_24h_expira_en_ms || a.until || (lastUserMs + day));
        const nextRetomaMs = calcularProximaAccionMs({
          ...sessActual,
          estado_comercial: estadoObjetivo,
          handoff_activo: false,
          ultimo_emisor: 'bot',
          ultimo_bot_msg_ms: time,
          last_user_msg_ms: lastUserMs,
          ventana_24h_expira_en_ms: ventanaHastaMs,
          retoma_count: 0,
        }, time);
        batch.set(sRef, {
          comercioId: uid,
          chat,
          estado_comercial: estadoObjetivo,
          handoff_activo: false,
          ultimo_emisor: 'bot',
          ultimo_bot_msg_ms: time,
          last_user_msg_ms: lastUserMs,
          ventana_24h_expira_en_ms: ventanaHastaMs,
          retoma_count: 0,
          proxima_accion_ms: nextRetomaMs,
          actualizado_en_ms: time,
          expiresAt: new Date(time + 2 * day),
        }, { merge: true });
      }
    } else if (mode === 'owner' && id) {
      batch.set(sRef, {
        comercioId: uid,
        chat,
        handoff_activo: true,
        ultimo_emisor: 'owner',
        proxima_accion_ms: null,
        actualizado_en_ms: time,
      }, { merge: true });
    }
    if (decision.buzzFlags || decision.sinStockSku || decision.pagoFriccion) {
      registrarBuzzEnBatch({
        db,
        batch,
        comercioId: uid,
        tsMs: time,
        flags: decision.buzzFlags || null,
        horaCol: calcularTiempoColombia(time).horaKey,
        sinStockSku: decision.sinStockSku || '',
        pagoFriccion: decision.pagoFriccion === true,
      });
    }
    await batch.commit();
    return { status };
  }

  async function sendSystemNotice(uid, chat, text, meta = {}) {
    const h = head(uid, chat);
    const a = (await h.get()).data();
    if (!a || !(a.until > now() + 2000)) {
      return { ok: false, motivo: 'VENTANA_CERRADA', requierePlantillaMeta: true };
    }
    const itemId = hash('sys:' + (meta.idempotencyKey || `${uid}:${chat}:${now()}`));
    try {
      const out = await dispatch(uid, chat, itemId, String(text || '').trim(), 'system', {}, {
        layer: meta.layer || 'SISTEMA',
        tags: Array.isArray(meta.tags) ? meta.tags : [],
      });
      return { ok: out.status === 'accepted' || out.duplicate === true, status: out.status };
    } catch (e) {
      return {
        ok: false,
        motivo: e.publicCode || e.message || 'ERROR_ENVIO_SISTEMA',
        requierePlantillaMeta: e.publicCode === 'VENTANA_CERRADA',
      };
    }
  }

  async function work(uid, chat, item) {
    const metricas = crearAcumuladorTelemetria();
    const h = head(uid, chat),
      r = msg(h, item);
    const mSnap = await r.get();
    metricas.lecturas_sesion += 1;
    const m = mSnap.data();
    if (m) metricas.documentos_recuperados += 1;
    if (!m || m.dir !== 'in' || m.status !== 'queued' || m.expiresAt.toMillis() <= now()) return;
    const aSnap = await h.get();
    metricas.lecturas_sesion += 1;
    const a = aSnap.data();
    if (a) metricas.documentos_recuperados += 1;
    if (!a || a.human || a.latest !== item || a.until <= now()) return;
    const outbox = msg(h, hash('bot:' + item));
    const priorSnap = await outbox.get();
    metricas.lecturas_sesion += 1;
    const prior = priorSnap.data();
    if (prior) metricas.documentos_recuperados += 1;
    if (prior) {
      if (prior.status === 'sending') {
        if (prior.at + 18000 > now()) throw Error('ENVIO_PENDIENTE');
        await outbox.update({ status: 'uncertain' });
        await h.update({ human: true, reason: 'uncertain', revision: inc(1) });
      }
      await r.update({ status: prior.status === 'sending' ? 'uncertain' : prior.status });
      return;
    }
    const resolved = await resolverTenantActivo(db, a.pid);
    if (!resolved.ok || resolved.tenant.comercioId !== uid) {
      await h.update({ human: true, reason: 'linea', revision: inc(1) });
      return;
    }
    const t = resolved.tenant;
    const rate = await verificarYConsumirRateLimit({
      db,
      comercioId: uid,
      clienteWaId: chat,
      limitesTenant: t.limites,
    });
    if (!rate.permitido) {
      await h.update({ human: true, reason: 'frecuencia', revision: inc(1) });
      return;
    }
    const history = await h
      .collection('wa11_text')
      .where('at', '>=', m.at - 3500)
      .orderBy('at', 'desc')
      .limit(8)
      .get();
    metricas.lecturas_sesion += Math.max(1, history.docs.length);
    metricas.documentos_recuperados += history.docs.length;
    metricas.documentos_utilizados += history.docs.length;
    const parts = history.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter(
        (x) =>
          x.dir === 'in' && x.status === 'queued' && x.epoch === m.epoch && x.received <= m.received,
      )
      .sort((x, y) => x.at - y.at || x.received - y.received);
    const activeDraft = a.draft && Number(a.draft.until || 0) > now() ? a.draft : null;
    const textoUnido = parts.map((x) => descifrarValor(x.text, key())).join(' ');
    const tieneComprobanteImg = parts.some((x) => x.kind === 'image' || x.kind === 'document');
    let decision;

    if (tieneComprobanteImg && t.v12_comercial === true) {
      const imgPart = parts.find((x) => x.kind === 'image' || x.kind === 'document') || {};
      const cand = extraerDatosCandidatosTexto(textoUnido);
      const rHash = calcularHashComprobante({
        mediaId: imgPart.mediaSha256 || imgPart.mediaId || item,
        monto: cand.amountCandidateCop,
        referencia: cand.referenceCandidate,
        texto: textoUnido,
      });
      const tktRes = await crearTicketConciliacionEdt({
        db,
        tenant: t,
        chat,
        amountCop: cand.amountCandidateCop,
        referenceCandidate: cand.referenceCandidate,
        receiptHash: rHash,
        bankEntity: cand.bankEntity,
        mediaId: imgPart.mediaId || '',
        ahoraMs: now(),
      });
      if (tktRes.duplicado) {
        decision = {
          text: 'Este comprobante ya fue registrado previamente en otra operación. Por favor verifica tu transferencia o envíanos un soporte diferente.',
          human: true,
          why: 'pago',
          layer: 'CONCILIACION',
          pagoFriccion: true,
        };
      } else {
        decision = {
          text: `Recibimos tu comprobante (Ticket ${tktRes.ticket?.ticket_id || 'en revisión'}). Estamos validando el ingreso real en cuenta y te confirmaremos por aquí en cuanto quede conciliado.`,
          human: false,
          why: 'pago',
          layer: 'CONCILIACION',
          ids: ['v12_ticket_conciliacion'],
          tags: ['Seguimiento'],
        };
      }
    } else if (parts.length && parts.every((x) => ['text', 'button', 'interactive'].includes(x.kind))) {
      decision = await route(t, textoUnido, false, {
        mensajeId: item,
        chat,
        nowMs: now(),
        actionId: [...parts].reverse().find((x) => x.actionId)?.actionId || '',
        draft: activeDraft,
        metricas,
      });
      if (decision.abrirTicketConciliacion && t.v12_comercial === true) {
        const cand = extraerDatosCandidatosTexto(textoUnido);
        const tktRes = await crearTicketConciliacionEdt({
          db,
          tenant: t,
          chat,
          amountCop: cand.amountCandidateCop,
          referenceCandidate: cand.referenceCandidate,
          bankEntity: cand.bankEntity,
          ahoraMs: now(),
        });
        if (tktRes.ok && tktRes.ticket?.ticket_id) {
          decision.text = `Registramos tu reporte de pago en el ticket ${tktRes.ticket.ticket_id}. El negocio verificará el ingreso en cuenta y te confirmará por aquí automáticamente.`;
          decision.human = false;
        }
      }
    } else if (parts.length && parts.every((x) => x.kind === 'audio' && x.mediaId) && t.capacidades?.notas_voz !== false) {
      const lastAudio = parts[parts.length - 1];
      const tr = await transcribe({
        db,
        tenant: t,
        comercioId: uid,
        mediaId: lastAudio.mediaId,
        mediaMime: lastAudio.mediaMime,
        key,
        nowMs: now(),
      });
      decision = tr.ok && tr.text
        ? await route(t, tr.text, false, { chat, nowMs: now(), actionId: '', draft: activeDraft, metricas })
        : handoff('audio');
    } else {
      decision = handoff('adjunto');
    }
    if (decision && typeof decision === 'object') decision.eficiencia = metricas;
    let out;
    try {
      out = await dispatch(
        uid,
        chat,
        hash('bot:' + item),
        decision.text,
        'bot',
        { item, epoch: m.epoch, plays: t.playbooks, vars: t.variables_negocio },
        decision,
      );
    } catch (e) {
      if (!e.publicCode || e.publicCode === 'ENVIO_EN_CURSO') throw e;
      await h.update({ human: true, reason: e.publicCode, revision: inc(1) });
      await r.update({ status: 'manual' });
      return;
    }
    if (out.status === 'skipped' && (await h.get()).data()?.latest === item)
      await h.update({ human: true, reason: 'revision', revision: inc(1) });
    await r.update({ status: out.status });
  }
  async function portal(uid, action, b) {
    check(/^[a-f0-9]{64}$/.test(b.chat), 'CHAT_INVALIDO');
    const h = head(uid, b.chat);
    if (action === 'historial') {
      const a = (await h.get()).data();
      check(a && a.until > now(), 'VENTANA_CERRADA');
      let q = h.collection('wa11_text').orderBy('at', 'desc').orderBy('__name__', 'desc');
      if (b.before) {
        check(Number.isSafeInteger(b.before.at) && /^[a-f0-9]{64}$/.test(b.before.id));
        q = q.startAfter(b.before.at, b.before.id);
      }
      const items = (await q.limit(60).get()).docs
        .filter((x) => x.data().expiresAt.toMillis() > now())
        .map((x) => {
          const { dir, text, at, status } = x.data();
          return {
            id: x.id,
            dir,
            at,
            status: status === 'sending' && now() > at + 18000 ? 'uncertain' : status,
            text: descifrarValor(text, key()),
          };
        });
      return { items: items.reverse(), human: a.human, epoch: a.epoch || 0, until: a.until };
    }
    if (action === 'control') {
      check(typeof b.human === 'boolean');
      await db.runTransaction(async (tx) => {
        const a = (await tx.get(h)).data();
        check(a && a.until > now(), 'VENTANA_CERRADA');
        check((a.epoch || 0) === b.epoch, 'ACTUALIZAR_CHAT');
        check(!(a.busyUntil > now()), 'ENVIO_EN_CURSO');
        check(b.human || !a.over, 'LIMITE_SESIONES');
        tx.update(h, {
          human: b.human,
          reason: b.human ? 'manual' : '',
          epoch: inc(1),
          revision: inc(1),
        });
        tx.set(sessDoc(uid, b.chat), {
          comercioId: uid,
          chat: b.chat,
          handoff_activo: b.human,
          handoff_motivo: b.human ? 'manual' : '',
          ...(b.human ? { proxima_accion_ms: null, ultimo_emisor: 'owner' } : {}),
          actualizado_en_ms: now(),
        }, { merge: true });
      });
      return { changed: true };
    }
    if (action === 'cerrar') {
      const etiqueta = normalizarEtiquetaCierre(b.etiqueta);
      check(Boolean(etiqueta), 'ETIQUETA_INVALIDA');
      const devolver = b.devolver !== false;
      const time = now();
      const tSnap = await db.doc('wa_tenants/' + uid).get();
      const tenantData = tSnap.exists ? tSnap.data() || {} : {};
      await db.runTransaction(async (tx) => {
        const a = (await tx.get(h)).data();
        check(a && a.until > time, 'VENTANA_CERRADA');
        check((a.epoch || 0) === b.epoch, 'ACTUALIZAR_CHAT');
        check(!(a.busyUntil > time), 'ENVIO_EN_CURSO');
        const nextHuman = devolver && !a.over ? false : a.human;
        tx.update(h, {
          human: nextHuman,
          reason: nextHuman ? (a.over ? 'cuota' : a.reason || 'manual') : '',
          lastTag: '@' + etiqueta,
          epoch: inc(1),
          revision: inc(1),
        });
        tx.set(sessDoc(uid, b.chat), {
          comercioId: uid,
          chat: b.chat,
          handoff_activo: nextHuman,
          estado_comercial: 'CERRADO_MANUAL',
          motivo_cierre: 'cierre_manual_' + etiqueta,
          proxima_accion_ms: null,
          actualizado_en_ms: time,
        }, { merge: true });
      });
      const batch = db.batch();
      registrarHuellaEnBatch({
        db,
        batch,
        comercioId: uid,
        tenant: tenantData,
        tsMs: time,
        capa: 'MANUAL',
        etiquetasCierre: [etiqueta],
        soloCierreManual: true,
      });
      await batch.commit();
      return { closed: true, etiqueta: '@' + etiqueta };
    }
    check(
      action === 'enviar' &&
        typeof b.text === 'string' &&
        b.text.trim() &&
        b.text.length <= 3500 &&
        /^[a-zA-Z0-9-]{16,70}$/.test(b.id),
    );
    return dispatch(uid, b.chat, hash('manual:' + b.id), b.text.trim(), 'owner', { epoch: b.epoch });
  }
  return { accept, work, portal, sendSystemNotice };
}
module.exports = { inbox, hash };
