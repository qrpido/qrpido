'use strict';

const crypto = require('node:crypto');

const FIRMA_RE = /^sha256=([0-9a-f]{64})$/i;

/**
 * Calcula el encabezado X-Hub-Signature-256 esperado por Meta Cloud API.
 * @param {Buffer} rawBody
 * @param {string} appSecret
 * @returns {string}
 */
function calcularFirmaMeta(rawBody, appSecret) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    throw new Error('RAW_BODY_INVALIDO');
  }
  if (typeof appSecret !== 'string' || appSecret.trim().length === 0) {
    throw new Error('APP_SECRET_INVALIDO');
  }
  const hex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  return `sha256=${hex}`;
}

/**
 * Verifica criptograficamente X-Hub-Signature-256 en tiempo constante (fail-closed).
 * @param {{ rawBody: Buffer, signatureHeader: string|undefined, appSecret: string|undefined }} params
 * @returns {{ ok: boolean, razon?: string }}
 */
function verificarFirmaMeta({ rawBody, signatureHeader, appSecret }) {
  if (typeof appSecret !== 'string' || appSecret.trim().length === 0) {
    return { ok: false, razon: 'APP_SECRET_AUSENTE' };
  }
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    return { ok: false, razon: 'RAW_BODY_AUSENTE' };
  }
  if (typeof signatureHeader !== 'string') {
    return { ok: false, razon: 'FIRMA_AUSENTE' };
  }
  const match = FIRMA_RE.exec(signatureHeader.trim());
  if (!match) {
    return { ok: false, razon: 'FIRMA_FORMATO_INVALIDO' };
  }

  const recibidaBuf = Buffer.from(match[1].toLowerCase(), 'hex');
  const esperadaBuf = crypto.createHmac('sha256', appSecret).update(rawBody).digest();

  if (recibidaBuf.length !== esperadaBuf.length) {
    return { ok: false, razon: 'FIRMA_LONGITUD_INVALIDA' };
  }
  if (!crypto.timingSafeEqual(recibidaBuf, esperadaBuf)) {
    return { ok: false, razon: 'FIRMA_INVALIDA' };
  }
  return { ok: true };
}

module.exports = {
  calcularFirmaMeta,
  verificarFirmaMeta,
};
