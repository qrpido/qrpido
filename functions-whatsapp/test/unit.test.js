'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { calcularFirmaMeta, verificarFirmaMeta } = require('../src/security/hmac');
const { normalizarLimitesTenant, DEFAULTS_LIMITES_TECNICOS } = require('../src/security/tenantGate');
const { manejarVerificacionGet } = require('../src/webhook/verifyGet');
const { extraerMensajesMeta } = require('../src/webhook/ingestPost');
const { VENTANA_24H_MS, estaEnVentana24h, puedeEnviarSaliente } = require('../src/webhook/ventana24h');
const { obtenerTokenMeta } = require('../src/meta/tokenAdapter');
const { enviarMensajeTextoMeta } = require('../src/meta/client');

const TEST_SECRET = 'test_app_secret_local_only';
const TEST_VERIFY = 'test_verify_token_local_only';
const TEST_ACCESS = 'test_access_token_local_only';

test('GET webhook: acepta subscribe con token valido y devuelve challenge', () => {
  const res = manejarVerificacionGet({
    query: { 'hub.mode': 'subscribe', 'hub.verify_token': TEST_VERIFY, 'hub.challenge': 'challenge_12345' },
    verifyToken: TEST_VERIFY,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body, 'challenge_12345');
});

test('GET webhook: rechaza fail-closed token invalido, modo invalido o secreto ausente', () => {
  assert.equal(
    manejarVerificacionGet({
      query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'incorrecto', 'hub.challenge': 'abc' },
      verifyToken: TEST_VERIFY,
    }).status,
    403
  );
  assert.equal(
    manejarVerificacionGet({
      query: { 'hub.mode': 'unsubscribe', 'hub.verify_token': TEST_VERIFY, 'hub.challenge': 'abc' },
      verifyToken: TEST_VERIFY,
    }).status,
    403
  );
  assert.equal(
    manejarVerificacionGet({
      query: { 'hub.mode': 'subscribe', 'hub.verify_token': TEST_VERIFY, 'hub.challenge': 'abc' },
      verifyToken: '',
    }).status,
    403
  );
});

test('HMAC-SHA256: valida firma correcta y rechaza fail-closed ausente, manipulada o invalida', () => {
  const rawBody = Buffer.from('{"object":"whatsapp_business_account","entry":[]}', 'utf8');
  const firmaValida = calcularFirmaMeta(rawBody, TEST_SECRET);

  assert.deepEqual(verificarFirmaMeta({ rawBody, signatureHeader: firmaValida, appSecret: TEST_SECRET }), { ok: true });
  assert.equal(verificarFirmaMeta({ rawBody, signatureHeader: undefined, appSecret: TEST_SECRET }).ok, false);
  assert.equal(verificarFirmaMeta({ rawBody, signatureHeader: 'sha256=1234', appSecret: TEST_SECRET }).ok, false);
  assert.equal(verificarFirmaMeta({ rawBody: Buffer.from(rawBody.toString() + ' '), signatureHeader: firmaValida, appSecret: TEST_SECRET }).ok, false);
  assert.equal(verificarFirmaMeta({ rawBody, signatureHeader: firmaValida, appSecret: '' }).ok, false);
});

test('extraerMensajesMeta: rechaza payloads malformados y extrae mensaje valido', () => {
  assert.equal(extraerMensajesMeta(null).ok, false);
  assert.equal(extraerMensajesMeta({ object: 'page', entry: [] }).ok, false);
  assert.equal(extraerMensajesMeta({ object: 'whatsapp_business_account', entry: 'bad' }).ok, false);

  const ok = extraerMensajesMeta({
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: '100200300' },
              contacts: [{ wa_id: '573001112233', profile: { name: 'Ana' } }],
              messages: [{ id: 'wamid.TEST001', from: '573001112233', timestamp: '1765450000', type: 'text', text: { body: 'Hola precio' } }],
            },
          },
        ],
      },
    ],
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.mensajes.length, 1);
  assert.equal(ok.mensajes[0].wamid, 'wamid.TEST001');
  assert.equal(ok.mensajes[0].phoneNumberId, '100200300');
  assert.equal(ok.mensajes[0].text, 'Hola precio');
});

test('normalizarLimitesTenant: defaults tecnicos permisivos (null = sin tope comercial)', () => {
  const lim = normalizarLimitesTenant(undefined);
  assert.deepEqual(lim, DEFAULTS_LIMITES_TECNICOS);
  assert.equal(lim.conversaciones_24h_mes, null);
  assert.equal(lim.tokens_mes, null);
  assert.equal(lim.permitir_fuera_ventana_24h, false);
});

test('obtenerTokenMeta: usa WA_META_ACCESS_TOKEN por defecto y soporta hook embedded_signup', async () => {
  const def = await obtenerTokenMeta({ comercioId: 'c1' }, { getDefaultAccessToken: () => TEST_ACCESS });
  assert.deepEqual(def, { token: TEST_ACCESS, modo: 'system_user_secret' });

  const emb = await obtenerTokenMeta(
    { comercioId: 'c2', meta_auth: { modo: 'embedded_signup' } },
    { resolveEmbeddedSignupToken: async (t) => `oauth_tok_${t.comercioId}` }
  );
  assert.deepEqual(emb, { token: 'oauth_tok_c2', modo: 'embedded_signup' });

  await assert.rejects(
    () => obtenerTokenMeta({ comercioId: 'c3' }, { getDefaultAccessToken: () => '' }),
    /WA_META_ACCESS_TOKEN_VACIO/
  );
});

test('ventana 24h y cliente Meta: permite dentro de 24h y bloquea texto fuera de ventana', async () => {
  const t0 = 1765450000000;
  const conv = { ventana_24h_expira_en_ms: t0 + VENTANA_24H_MS };
  const tenant = { comercioId: 'c1', phone_number_id: '100200300', limites: normalizarLimitesTenant({}) };

  assert.equal(estaEnVentana24h(conv, t0 + 1000), true);
  assert.equal(estaEnVentana24h(conv, t0 + VENTANA_24H_MS + 1), false);
  assert.equal(puedeEnviarSaliente(tenant, conv, { tipoMensaje: 'texto', nowMs: t0 + VENTANA_24H_MS + 1 }).permitido, false);

  const llamadas = [];
  const resOk = await enviarMensajeTextoMeta({
    tenant,
    to: '573001112233',
    text: 'Disponible en tienda',
    conversacion: conv,
    nowMs: t0 + 5000,
    deps: {
      getDefaultAccessToken: () => TEST_ACCESS,
      fetchImpl: async (url, opts) => {
        llamadas.push({ url, opts });
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.OUT1' }] }) };
      },
    },
  });
  assert.equal(resOk.ok, true);
  assert.equal(resOk.messageId, 'wamid.OUT1');
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].opts.headers.Authorization, `Bearer ${TEST_ACCESS}`);

  const resBloq = await enviarMensajeTextoMeta({
    tenant,
    to: '573001112233',
    text: 'Fuera de ventana',
    conversacion: conv,
    nowMs: t0 + VENTANA_24H_MS + 60000,
    deps: {
      getDefaultAccessToken: () => TEST_ACCESS,
      fetchImpl: async () => {
        throw new Error('NO_DEBE_LLAMAR_META');
      },
    },
  });
  assert.equal(resBloq.ok, false);
  assert.equal(resBloq.bloqueado, true);
});
