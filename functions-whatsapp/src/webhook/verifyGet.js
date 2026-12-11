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

function validarComercioIdQuery(raw) {
  if (raw === undefined || raw === null || raw === '') {
    return { presente: false, ok: true, comercioId: '' };
  }
  if (typeof raw !== 'string') {
    return { presente: true, ok: false, comercioId: '', error: 'COMERCIO_ID_INVALIDO' };
  }
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(raw) || raw === 'plataforma') {
    return { presente: true, ok: false, comercioId: '', error: 'COMERCIO_ID_INVALIDO' };
  }
  return { presente: true, ok: true, comercioId: raw };
}

module.exports = {
  manejarVerificacionGet,
  validarComercioIdQuery,
};
