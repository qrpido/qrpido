'use strict';

const { verificarFirmaMeta } = require('../security/hmac');
const { validarComercioIdQuery } = require('./verifyGet');
const { resolverTenantActivo } = require('../security/tenantGate');
const { registrarEventoDedupeAtomico, marcarEstadoEventoDedupe } = require('./dedupe');
const { registrarMensajeEntranteVentana24h } = require('./ventana24h');

/**
 * Valida y extrae mensajes entrantes desde un payload oficial de Meta WhatsApp Cloud API.
 * Rechaza fail-closed payloads malformados.
 * Soporta texto, botones/listas interactivas, notas de voz (audio) y comprobantes (image/document).
 */
function extraerMensajesMeta(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'PAYLOAD_NO_OBJETO' };
  }
  if (payload.object !== 'whatsapp_business_account') {
    return { ok: false, error: 'OBJECT_NO_WHATSAPP' };
  }
  if (!Array.isArray(payload.entry)) {
    return { ok: false, error: 'ENTRY_NO_ARRAY' };
  }

  const mensajes = [];
  for (const entry of payload.entry) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.changes)) {
      return { ok: false, error: 'CHANGES_MALFORMADO' };
    }
    for (const change of entry.changes) {
      if (!change || typeof change !== 'object' || change.field !== 'messages') continue;
      const value = change.value;
      if (!value || typeof value !== 'object') {
        return { ok: false, error: 'VALUE_MALFORMADO' };
      }
      const phoneNumberId = value.metadata?.phone_number_id;
      const contacts = Array.isArray(value.contacts) ? value.contacts : [];
      const contactByWaId = new Map();
      for (const c of contacts) {
        if (c && typeof c.wa_id === 'string') {
          contactByWaId.set(c.wa_id, c.profile?.name || '');
        }
      }
      const incoming = Array.isArray(value.messages) ? value.messages : [];
      for (const m of incoming) {
        if (!m || typeof m !== 'object' || typeof m.id !== 'string' || typeof m.from !== 'string') {
          return { ok: false, error: 'MENSAJE_MALFORMADO' };
        }
        const tsSec = Number(m.timestamp);
        const timestampMs = Number.isFinite(tsSec) && tsSec > 0 ? tsSec * 1000 : null;
        const caption = String(m.image?.caption || m.document?.caption || '');
        const mediaId =
          m.type === 'audio'
            ? String(m.audio?.id || '').trim().slice(0, 128)
            : m.type === 'image'
              ? String(m.image?.id || '').trim().slice(0, 128)
              : m.type === 'document'
                ? String(m.document?.id || '').trim().slice(0, 128)
                : '';
        const mediaMime =
          m.type === 'audio'
            ? String(m.audio?.mime_type || 'audio/ogg').trim().slice(0, 64)
            : m.type === 'image'
              ? String(m.image?.mime_type || 'image/jpeg').trim().slice(0, 64)
              : m.type === 'document'
                ? String(m.document?.mime_type || 'application/pdf').trim().slice(0, 64)
                : '';
        const mediaSha256 = String(m.image?.sha256 || m.document?.sha256 || '').trim().slice(0, 128);

        mensajes.push({
          wamid: m.id.trim(),
          from: m.from.trim(),
          phoneNumberId: typeof phoneNumberId === 'string' ? phoneNumberId.trim() : '',
          type: typeof m.type === 'string' ? m.type : 'unknown',
          text:
            m.type === 'text'
              ? String(m.text?.body || '')
              : caption || String(m.interactive?.button_reply?.title || m.interactive?.list_reply?.title || m.button?.text || ''),
          interactiveId: String(m.interactive?.button_reply?.id || m.interactive?.list_reply?.id || m.button?.payload || '').trim().slice(0, 160),
          mediaId,
          mediaMime,
          mediaSha256,
          nombreCliente: contactByWaId.get(m.from) || '',
          timestampMs,
        });
      }
    }
  }

  return { ok: true, mensajes };
}

async function manejarWebhookPost({ rawBody, signatureHeader, comercioIdEsperado = '', deps }) {
  const checkScope = validarComercioIdQuery(comercioIdEsperado);
  if (!checkScope.ok) {
    return { status: 400, body: { ok: false, error: checkScope.error } };
  }
  const appSecret =
    typeof deps?.getAppSecret === 'function'
      ? await deps.getAppSecret(checkScope.comercioId)
      : deps?.appSecret;
  const verif = verificarFirmaMeta({ rawBody, signatureHeader, appSecret });
  if (!verif.ok) {
    return { status: 401, body: { ok: false, error: verif.razon } };
  }

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return { status: 400, body: { ok: false, error: 'JSON_INVALIDO' } };
  }

  const extraccion = extraerMensajesMeta(payload);
  if (!extraccion.ok) {
    return { status: 400, body: { ok: false, error: extraccion.error } };
  }

  if (deps.inbox) return deps.inbox.accept(extraccion.mensajes, payload, checkScope.comercioId);
  const db = deps.db;
  const nowMs = typeof deps.now === 'function' ? deps.now() : Date.now();
  const procesados = [];
  const duplicados = [];
  const ignorados = [];

  for (const mensaje of extraccion.mensajes) {
    const tenantRes = await resolverTenantActivo(db, mensaje.phoneNumberId);
    if (!tenantRes.ok) {
      ignorados.push({ wamid: mensaje.wamid, motivo: tenantRes.codigo });
      continue;
    }

    const { tenant } = tenantRes;
    if (checkScope.presente && tenant.comercioId !== checkScope.comercioId) {
      return {
        status: 403,
        body: { ok: false, error: 'CRUCE_TENANT_PROHIBIDO' },
      };
    }
    const dedupe = await registrarEventoDedupeAtomico(db, {
      wamid: mensaje.wamid,
      comercioId: tenant.comercioId,
      phoneNumberId: tenant.phone_number_id,
      nowMs,
    });

    if (dedupe.duplicado) {
      duplicados.push({ wamid: mensaje.wamid, comercioId: tenant.comercioId });
      continue;
    }

    try {
      const { conversacionId, conversacion } = await registrarMensajeEntranteVentana24h(db, {
        comercioId: tenant.comercioId,
        waId: mensaje.from,
        nombreCliente: mensaje.nombreCliente,
        timestampMensajeMs: mensaje.timestampMs,
        nowMs,
      });

      if (typeof deps.onMensajeValidado === 'function') {
        await deps.onMensajeValidado({ tenant, mensaje, conversacionId, conversacion });
      }

      await marcarEstadoEventoDedupe(db, mensaje.wamid, 'completado');
      procesados.push({
        wamid: mensaje.wamid,
        comercioId: tenant.comercioId,
        conversacionId,
        ventana_24h_expira_en_ms: conversacion.ventana_24h_expira_en_ms,
      });
    } catch (err) {
      await marcarEstadoEventoDedupe(db, mensaje.wamid, 'error', err?.message || 'ERROR_INTERNO');
      throw err;
    }
  }

  return {
    status: 200,
    body: {
      ok: true,
      procesados,
      duplicados,
      ignorados,
    },
  };
}

module.exports = {
  extraerMensajesMeta,
  manejarWebhookPost,
};
