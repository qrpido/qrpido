'use strict';

const crypto = require('node:crypto');

function compararConstante(a, b) {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
}

/**
 * Handshake GET de verificacion de webhook Meta Cloud API (fail-closed).
 * @param {{ query: Record<string, any>, verifyToken: string|undefined }} params
 */
function manejarVerificacionGet({ query, verifyToken }) {
  if (typeof verifyToken !== 'string' || verifyToken.trim().length === 0) {
    return { status: 403, contentType: 'application/json', body: { ok: false, error: 'VERIFY_TOKEN_NO_CONFIGURADO' } };
  }
  const q = query && typeof query === 'object' ? query : {};
  const mode = typeof q['hub.mode'] === 'string' ? q['hub.mode'].trim() : '';
  const token = typeof q['hub.verify_token'] === 'string' ? q['hub.verify_token'] : '';
  const challenge = typeof q['hub.challenge'] === 'string' ? q['hub.challenge'] : '';

  if (mode !== 'subscribe' || !token || !challenge || challenge.length > 256) {
    return { status: 403, contentType: 'application/json', body: { ok: false, error: 'VERIFICACION_INVALIDA' } };
  }
  if (!compararConstante(token, verifyToken)) {
    return { status: 403, contentType: 'application/json', body: { ok: false, error: 'TOKEN_INVALIDO' } };
  }

  return {
    status: 200,
    contentType: 'text/plain; charset=utf-8',
    body: challenge,
  };
}

module.exports = {
  manejarVerificacionGet,
};
