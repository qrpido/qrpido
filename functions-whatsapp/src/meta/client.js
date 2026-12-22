'use strict';

const { obtenerTokenMeta } = require('./tokenAdapter');
const { puedeEnviarSaliente } = require('../webhook/ventana24h');

const GRAPH_API_VERSION = require('../v11/graph').version;
const GRAPH_API_BASE = 'https://graph.facebook.com';

/**
 * Envia un mensaje de texto saliente por Meta WhatsApp Cloud API respetando
 * la ventana de servicio de 24h y obteniendo credenciales via obtenerTokenMeta(tenant).
 */
async function enviarMensajeTextoMeta({
  tenant,
  phoneNumberId,
  to,
  text,
  conversacion,
  nowMs = Date.now(),
  deps = {},
}) {
  const pid = String(phoneNumberId || tenant?.phone_number_id || '').trim();
  const destino = String(to || '').trim();
  const cuerpo = String(text || '').trim();

  if (!pid || !destino || !cuerpo) {
    throw new Error('PARAMETROS_ENVIO_META_INVALIDOS');
  }

  const permiso = puedeEnviarSaliente(tenant, conversacion, { tipoMensaje: 'texto', nowMs });
  if (!permiso.permitido) {
    return { ok: false, bloqueado: true, motivo: permiso.motivo };
  }

  const { token, modo } = await obtenerTokenMeta(tenant, deps);
  const fetchImpl = deps.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('FETCH_NO_DISPONIBLE');
  }

  const url = `${GRAPH_API_BASE}/${GRAPH_API_VERSION}/${encodeURIComponent(pid)}/messages`;
  const resp = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: destino,
      type: 'text',
      text: {
        preview_url: false,
        body: cuerpo.slice(0, 4096),
      },
    }),
  });

  const data = typeof resp.json === 'function' ? await resp.json().catch(() => null) : null;
  if (!resp.ok) {
    return {
      ok: false,
      bloqueado: false,
      status: resp.status,
      modoAuth: modo,
      error: data || 'META_API_ERROR',
    };
  }

  return {
    ok: true,
    status: resp.status,
    modoAuth: modo,
    messageId: data?.messages?.[0]?.id || null,
    raw: data,
  };
}

module.exports = {
  GRAPH_API_VERSION,
  enviarMensajeTextoMeta,
};
