'use strict';

const admin = require('firebase-admin');
const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');

const { manejarVerificacionGet } = require('./src/webhook/verifyGet');
const { manejarWebhookPost } = require('./src/webhook/ingestPost');
const { obtenerTokenMeta } = require('./src/meta/tokenAdapter');
const { enviarMensajeTextoMeta } = require('./src/meta/client');
const { crearProcesadorCmv } = require('./src/cmv/cmvPipeline');

if (!admin.apps.length) {
  admin.initializeApp();
}

// Secretos declarados unicamente por nombre (Google Cloud Secret Manager; cero valores en codigo)
const WA_META_APP_SECRET = defineSecret('WA_META_APP_SECRET');
const WA_META_VERIFY_TOKEN = defineSecret('WA_META_VERIFY_TOKEN');
const WA_META_ACCESS_TOKEN = defineSecret('WA_META_ACCESS_TOKEN');
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

function createWebhookHandler(deps) {
  return async function waWebhookHandler(req, res) {
    try {
      if (req.method === 'GET') {
        const verifyToken = typeof deps.getVerifyToken === 'function' ? deps.getVerifyToken() : '';
        const out = manejarVerificacionGet({ query: req.query, verifyToken });
        res.status(out.status);
        if (out.contentType) res.set('Content-Type', out.contentType);
        return typeof out.body === 'string' ? res.send(out.body) : res.json(out.body);
      }

      if (req.method === 'POST') {
        const rawBody = Buffer.isBuffer(req.rawBody)
          ? req.rawBody
          : (typeof req.rawBody === 'string' ? Buffer.from(req.rawBody, 'utf8') : null);
        const signatureHeader =
          typeof req.get === 'function'
            ? req.get('x-hub-signature-256')
            : (req.headers?.['x-hub-signature-256'] || req.headers?.['X-Hub-Signature-256']);

        const out = await manejarWebhookPost({
          rawBody,
          signatureHeader,
          deps,
        });
        return res.status(out.status).json(out.body);
      }

      return res.status(405).json({ ok: false, error: 'METODO_NO_PERMITIDO' });
    } catch {
      return res.status(500).json({ ok: false, error: 'ERROR_INTERNO_WEBHOOK' });
    }
  };
}

const db = admin.firestore();
const procesadorCmv = crearProcesadorCmv({
  db,
  getGeminiApiKey: () => GEMINI_API_KEY.value(),
  getDefaultAccessToken: () => WA_META_ACCESS_TOKEN.value(),
});

const waWebhook = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 20,
    secrets: [WA_META_APP_SECRET, WA_META_VERIFY_TOKEN, WA_META_ACCESS_TOKEN, GEMINI_API_KEY],
  },
  createWebhookHandler({
    db,
    getAppSecret: () => WA_META_APP_SECRET.value(),
    getVerifyToken: () => WA_META_VERIFY_TOKEN.value(),
    getDefaultAccessToken: () => WA_META_ACCESS_TOKEN.value(),
    onMensajeValidado: procesadorCmv,
  })
);

module.exports = {
  waWebhook,
  createWebhookHandler,
  crearProcesadorCmv,
  obtenerTokenMeta,
  enviarMensajeTextoMeta,
};
