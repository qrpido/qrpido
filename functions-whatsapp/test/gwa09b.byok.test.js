'use strict';

/**
 * Pruebas automatizadas GWA-09b (HMAC BYOK fail-closed con ?comercioId en waWebhook).
 * Valida:
 *  1) GET/POST con ?comercioId malformado -> HTTP 400 antes de tocar Firestore.
 *  2) GET con ?comercioId válido -> lee exclusivamente scope comercioId y responde challenge.
 *  3) POST con ?comercioId válido y firma HMAC válida + tenant coincidente -> HTTP 200.
 *  4) POST con ?comercioId y firma HMAC inválida -> HTTP 401.
 *  5) GET/POST con ?comercioId sin secreto en bóveda del comercio (aun existiendo en plataforma) -> fail-closed 401/403 (0 fallback).
 *  6) POST con ?comercioId=comercio_a pero phone_number_id de comercio_b -> HTTP 403 CRUCE_TENANT_PROHIBIDO.
 *  7) Modo plataforma sin ?comercioId -> lee scope plataforma.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const admin = require('firebase-admin');

const { createWebhookHandler } = require('../index');
const { guardarItemBoveda, leerSecretoBoveda } = require('../src/security/credentialsVault');

const VAULT_KEY = 'llave_maestra_emulador_gwa09b_2026_geokatu';

function firmar(rawBody, secret) {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

function crearPayloadMeta({ phoneNumberId, wamid, from = '573001112233', text = 'Hola' }) {
  return Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_test',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: phoneNumberId },
                contacts: [{ wa_id: from, profile: { name: 'Cliente Test' } }],
                messages: [{ id: wamid, from, timestamp: '1765480000', type: 'text', text: { body: text } }],
              },
            },
          ],
        },
      ],
    }),
    'utf8'
  );
}

function crearFakeRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    set(k, v) { out.headers[k] = v; },
    status(c) { out.statusCode = c; return this; },
    json(b) { out.body = b; return this; },
    send(b) { out.body = b; return this; },
  };
}

test('GWA-09b: HMAC BYOK fail-closed en waWebhook con ?comercioId y modo plataforma', async (t) => {
  const usaEmulador = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
  let db;
  if (usaEmulador) {
    if (!admin.apps.length) {
      admin.initializeApp({ projectId: 'demo-geokatu-wa' });
    }
    db = admin.firestore();
  } else {
    // Fallback ligero solo si se corre sin emulador; en test:all siempre corre con emulador real
    const store = new Map();
    db = {
      collection(col) {
        return {
          doc(id) {
            const key = `${col}/${id}`;
            return {
              async get() {
                const v = store.get(key);
                return { exists: Boolean(v), id, data: () => v };
              },
              async set(d, opts) {
                const prev = opts?.merge && store.get(key) ? store.get(key) : {};
                const merged = { ...prev, ...d };
                if (opts?.merge && prev.items && d.items) merged.items = { ...prev.items, ...d.items };
                store.set(key, merged);
              },
              async create(d) {
                if (store.has(key)) { const err = new Error('ALREADY_EXISTS'); err.code = 6; throw err; }
                store.set(key, d);
              },
            };
          },
          where(field, op, val) {
            return {
              limit() {
                return {
                  async get() {
                    const docs = [];
                    for (const [k, v] of store.entries()) {
                      if (k.startsWith(`${col}/`) && op === '==' && v && v[field] === val) {
                        docs.push({ id: k.split('/')[1], data: () => v });
                      }
                    }
                    return { empty: docs.length === 0, docs };
                  },
                };
              },
            };
          },
        };
      },
      async runTransaction(fn) {
        return fn({
          async get(ref) { return ref.get(); },
          set(ref, d, o) { return ref.set(d, o); },
          create(ref, d) { return ref.create(d); },
        });
      },
    };
  }

  // Sembrar comercios y bóvedas en Firestore
  await db.collection('Directorio').doc('comercio_byok_a').set({ estado_moderacion: 'aprobado', nombre: 'Tienda A' });
  await db.collection('Directorio').doc('comercio_byok_b').set({ estado_moderacion: 'aprobado', nombre: 'Tienda B' });
  await db.collection('wa_tenants').doc('comercio_byok_a').set({
    comercioId: 'comercio_byok_a',
    activo: true,
    verificacion_comercio: { estado: 'verificado' },
    phone_number_id: '999000111',
  });
  await db.collection('wa_tenants').doc('comercio_byok_b').set({
    comercioId: 'comercio_byok_b',
    activo: true,
    verificacion_comercio: { estado: 'verificado' },
    phone_number_id: '999000222',
  });

  await guardarItemBoveda({
    db,
    scopeId: 'comercio_byok_a',
    item: 'webhook_token',
    valor: 'verify_token_comercio_a',
    vaultKey: VAULT_KEY,
  });
  await guardarItemBoveda({
    db,
    scopeId: 'comercio_byok_a',
    item: 'meta_firma',
    valor: 'app_secret_comercio_a_1234567890',
    vaultKey: VAULT_KEY,
  });
  await guardarItemBoveda({
    db,
    scopeId: 'plataforma',
    item: 'webhook_token',
    valor: 'verify_token_plataforma_global',
    vaultKey: VAULT_KEY,
  });
  await guardarItemBoveda({
    db,
    scopeId: 'plataforma',
    item: 'meta_firma',
    valor: 'app_secret_plataforma_1234567890',
    vaultKey: VAULT_KEY,
  });

  const handler = createWebhookHandler({
    db,
    getAppSecret: (comercioId) =>
      leerSecretoBoveda({
        db,
        comercioId,
        item: 'meta_firma',
        vaultKey: VAULT_KEY,
        soloScopeComercio: Boolean(comercioId),
      }),
    getVerifyToken: (comercioId) =>
      leerSecretoBoveda({
        db,
        comercioId,
        item: 'webhook_token',
        vaultKey: VAULT_KEY,
        soloScopeComercio: Boolean(comercioId),
      }),
  });

  await t.test('1. ?comercioId malformado devuelve HTTP 400 antes de tocar Firestore', async () => {
    const res = crearFakeRes();
    await handler({ method: 'GET', query: { comercioId: '../admin$bad' } }, res);
    assert.equal(res.out.statusCode, 400);
    assert.equal(res.out.body.error, 'COMERCIO_ID_INVALIDO');

    const resPost = crearFakeRes();
    await handler({ method: 'POST', query: { comercioId: 'plataforma' }, rawBody: Buffer.from('{}') }, resPost);
    assert.equal(resPost.out.statusCode, 400);
    assert.equal(resPost.out.body.error, 'COMERCIO_ID_INVALIDO');
  });

  await t.test('2. GET con ?comercioId válido verifica con token exclusivo del comercio', async () => {
    const res = crearFakeRes();
    await handler(
      {
        method: 'GET',
        query: {
          comercioId: 'comercio_byok_a',
          'hub.mode': 'subscribe',
          'hub.verify_token': 'verify_token_comercio_a',
          'hub.challenge': 'challenge_ok_a',
        },
      },
      res
    );
    assert.equal(res.out.statusCode, 200);
    assert.equal(res.out.body, 'challenge_ok_a');
  });

  await t.test('3. POST con ?comercioId válido, firma HMAC correcta y tenant coincidente -> HTTP 200', async () => {
    const rawBody = crearPayloadMeta({ phoneNumberId: '999000111', wamid: `wamid_byok_ok_${Date.now()}` });
    const res = crearFakeRes();
    await handler(
      {
        method: 'POST',
        query: { comercioId: 'comercio_byok_a' },
        rawBody,
        headers: { 'x-hub-signature-256': firmar(rawBody, 'app_secret_comercio_a_1234567890') },
      },
      res
    );
    assert.equal(res.out.statusCode, 200);
    assert.equal(res.out.body.ok, true);
    assert.equal(res.out.body.procesados.length, 1);
  });

  await t.test('4. POST con ?comercioId y firma HMAC inválida -> HTTP 401', async () => {
    const rawBody = crearPayloadMeta({ phoneNumberId: '999000111', wamid: `wamid_byok_bad_${Date.now()}` });
    const res = crearFakeRes();
    await handler(
      {
        method: 'POST',
        query: { comercioId: 'comercio_byok_a' },
        rawBody,
        headers: { 'x-hub-signature-256': firmar(rawBody, 'secreto_incorrecto') },
      },
      res
    );
    assert.equal(res.out.statusCode, 401);
  });

  await t.test('5. ?comercioId sin secreto en bóveda NO cae a plataforma (fail-closed 401/403)', async () => {
    // GET con token de plataforma pero pidiendo comercio_byok_b (que no tiene secreto propio)
    const resGet = crearFakeRes();
    await handler(
      {
        method: 'GET',
        query: {
          comercioId: 'comercio_byok_b',
          'hub.mode': 'subscribe',
          'hub.verify_token': 'verify_token_plataforma_global',
          'hub.challenge': 'challenge_should_fail',
        },
      },
      resGet
    );
    assert.equal(resGet.out.statusCode, 403);

    // POST firmado con secreto de plataforma pero pidiendo comercio_byok_b
    const rawBody = crearPayloadMeta({ phoneNumberId: '999000222', wamid: `wamid_nofallback_${Date.now()}` });
    const resPost = crearFakeRes();
    await handler(
      {
        method: 'POST',
        query: { comercioId: 'comercio_byok_b' },
        rawBody,
        headers: { 'x-hub-signature-256': firmar(rawBody, 'app_secret_plataforma_1234567890') },
      },
      resPost
    );
    assert.equal(resPost.out.statusCode, 401);
  });

  await t.test('6. Cruce entre tenants (?comercioId=comercio_byok_a con phone_number_id de comercio_byok_b) -> HTTP 403', async () => {
    const rawBody = crearPayloadMeta({ phoneNumberId: '999000222', wamid: `wamid_cruce_${Date.now()}` });
    const res = crearFakeRes();
    await handler(
      {
        method: 'POST',
        query: { comercioId: 'comercio_byok_a' },
        rawBody,
        headers: { 'x-hub-signature-256': firmar(rawBody, 'app_secret_comercio_a_1234567890') },
      },
      res
    );
    assert.equal(res.out.statusCode, 403);
    assert.equal(res.out.body.error, 'CRUCE_TENANT_PROHIBIDO');
  });

  await t.test('7. Modo plataforma (sin ?comercioId) usa scope plataforma correctamente', async () => {
    const resGet = crearFakeRes();
    await handler(
      {
        method: 'GET',
        query: {
          'hub.mode': 'subscribe',
          'hub.verify_token': 'verify_token_plataforma_global',
          'hub.challenge': 'challenge_plat',
        },
      },
      resGet
    );
    assert.equal(resGet.out.statusCode, 200);
    assert.equal(resGet.out.body, 'challenge_plat');

    const rawBody = crearPayloadMeta({ phoneNumberId: '999000222', wamid: `wamid_plat_${Date.now()}` });
    const resPost = crearFakeRes();
    await handler(
      {
        method: 'POST',
        query: {},
        rawBody,
        headers: { 'x-hub-signature-256': firmar(rawBody, 'app_secret_plataforma_1234567890') },
      },
      resPost
    );
    assert.equal(resPost.out.statusCode, 200);
    assert.equal(resPost.out.body.ok, true);
  });
});
