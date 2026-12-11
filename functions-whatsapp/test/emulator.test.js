'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('firebase-admin');

const { calcularFirmaMeta } = require('../src/security/hmac');
const { createWebhookHandler, enviarMensajeTextoMeta } = require('../index');

const TEST_SECRET = 'emu_app_secret_only';
const TEST_VERIFY = 'emu_verify_token_only';
const TEST_ACCESS = 'emu_access_token_only';

function crearResMock() {
  const res = {
    statusCode: 200,
    headers: {},
    body: null,
    status(code) { this.statusCode = code; return this; },
    set(k, v) { this.headers[k.toLowerCase()] = v; return this; },
    send(v) { this.body = v; return this; },
    json(v) { this.body = v; return this; },
  };
  return res;
}

function construirPayloadMeta({ phoneNumberId, wamid, from = '573009998877', text = 'Hola', ts = '1765450000' }) {
  return Buffer.from(
    JSON.stringify({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_demo',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { display_phone_number: '573001002000', phone_number_id: phoneNumberId },
                contacts: [{ wa_id: from, profile: { name: 'Cliente Piloto' } }],
                messages: [{ id: wamid, from, timestamp: ts, type: 'text', text: { body: text } }],
              },
            },
          ],
        },
      ],
    }),
    'utf8'
  );
}

test('Firebase Emulator Suite (Firestore): flujo completo GWA-02, dedupe wamid y fail-closed', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async (t) => {
  if (!admin.apps.length) {
    admin.initializeApp({ projectId: 'demo-geokatu-wa' });
  }
  const db = admin.firestore();

  // Sembrar comercio verificado + tenant activo y tenant inactivo en emulador
  await db.collection('Directorio').doc('comercio_pereira_01').set({
    nombre: 'Café Piloto Pereira',
    estado_moderacion: 'aprobado',
    kyc_verificado: true,
    dueno_registrado: true,
  });
  await db.collection('wa_tenants').doc('comercio_pereira_01').set({
    comercioId: 'comercio_pereira_01',
    phone_number_id: 'pid_activo_01',
    activo: true,
    bot_pausado_global: false,
    verificacion_comercio: { estado: 'verificado' },
    limites: { conversaciones_24h_mes: null, tokens_mes: null, permitir_fuera_ventana_24h: false },
  });

  await db.collection('Directorio').doc('comercio_inactivo_02').set({
    nombre: 'Tienda Pendiente',
    estado_moderacion: 'pendiente',
  });
  await db.collection('wa_tenants').doc('comercio_inactivo_02').set({
    comercioId: 'comercio_inactivo_02',
    phone_number_id: 'pid_inactivo_02',
    activo: false,
    verificacion_comercio: { estado: 'pendiente' },
  });

  await t.test('POST con firma invalida o ausente retorna 401 fail-closed sin tocar Firestore', async () => {
    const handler = createWebhookHandler({
      db,
      getAppSecret: () => TEST_SECRET,
      getVerifyToken: () => TEST_VERIFY,
      getDefaultAccessToken: () => TEST_ACCESS,
    });
    const rawBody = construirPayloadMeta({ phoneNumberId: 'pid_activo_01', wamid: 'wamid.NOAUTH' });
    const res = crearResMock();
    await handler({ method: 'POST', rawBody, headers: { 'x-hub-signature-256': 'sha256=' + '0'.repeat(64) } }, res);
    assert.equal(res.statusCode, 401);
    const dedupeSnap = await db.collection('wa_eventos_dedupe').doc('wamid.NOAUTH').get();
    assert.equal(dedupeSnap.exists, false);
  });

  await t.test('POST valido procesa 1 vez, registra ventana 24h y reintentos concurrentes del mismo wamid no duplican envio', async () => {
    const enviosMeta = [];
    const nowMs = 1765450005000;
    const handler = createWebhookHandler({
      db,
      now: () => nowMs,
      getAppSecret: () => TEST_SECRET,
      getVerifyToken: () => TEST_VERIFY,
      getDefaultAccessToken: () => TEST_ACCESS,
      onMensajeValidado: async ({ tenant, mensaje, conversacion }) => {
        const envio = await enviarMensajeTextoMeta({
          tenant,
          to: mensaje.from,
          text: `Recibido: ${mensaje.text}`,
          conversacion,
          nowMs,
          deps: {
            getDefaultAccessToken: () => TEST_ACCESS,
            fetchImpl: async (url, opts) => {
              enviosMeta.push({ url, body: JSON.parse(opts.body) });
              return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.REPLY_1' }] }) };
            },
          },
        });
        assert.equal(envio.ok, true);
      },
    });

    const rawBody = construirPayloadMeta({ phoneNumberId: 'pid_activo_01', wamid: 'wamid.CONCURRENTE_01', text: 'Tienen cafe?' });
    const firma = calcularFirmaMeta(rawBody, TEST_SECRET);

    // Disparar 3 reintentos concurrentes identicos de Meta
    const r1 = crearResMock();
    const r2 = crearResMock();
    const r3 = crearResMock();
    await Promise.all([
      handler({ method: 'POST', rawBody, headers: { 'x-hub-signature-256': firma } }, r1),
      handler({ method: 'POST', rawBody, headers: { 'x-hub-signature-256': firma } }, r2),
      handler({ method: 'POST', rawBody, headers: { 'x-hub-signature-256': firma } }, r3),
    ]);

    assert.equal(r1.statusCode, 200);
    assert.equal(r2.statusCode, 200);
    assert.equal(r3.statusCode, 200);
    assert.equal(enviosMeta.length, 1, 'Debe enviar exactamente 1 respuesta aunque lleguen 3 reintentos concurrentes');

    const totalProc = r1.body.procesados.length + r2.body.procesados.length + r3.body.procesados.length;
    const totalDup = r1.body.duplicados.length + r2.body.duplicados.length + r3.body.duplicados.length;
    assert.equal(totalProc, 1);
    assert.equal(totalDup, 2);

    const dedupeDoc = await db.collection('wa_eventos_dedupe').doc('wamid.CONCURRENTE_01').get();
    assert.equal(dedupeDoc.exists, true);
    assert.equal(dedupeDoc.data().estado, 'completado');

    const proc = [r1, r2, r3].find((r) => r.body.procesados.length === 1).body.procesados[0];
    const convDoc = await db.collection('wa_conversaciones').doc(proc.conversacionId).get();
    assert.equal(convDoc.exists, true);
    assert.equal(convDoc.data().comercioId, 'comercio_pereira_01');
    assert.equal(convDoc.data().ventana_24h_expira_en_ms, 1765450000 * 1000 + 24 * 60 * 60 * 1000);
  });

  await t.test('Tenant inactivo o desconocido es rechazado fail-closed sin invocar procesamiento ni enviar a Meta', async () => {
    let llamadas = 0;
    const handler = createWebhookHandler({
      db,
      getAppSecret: () => TEST_SECRET,
      getVerifyToken: () => TEST_VERIFY,
      getDefaultAccessToken: () => TEST_ACCESS,
      onMensajeValidado: async () => { llamadas += 1; },
    });

    const rawInactivo = construirPayloadMeta({ phoneNumberId: 'pid_inactivo_02', wamid: 'wamid.INACTIVO_01' });
    const res1 = crearResMock();
    await handler({ method: 'POST', rawBody: rawInactivo, headers: { 'x-hub-signature-256': calcularFirmaMeta(rawInactivo, TEST_SECRET) } }, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.body.procesados.length, 0);
    assert.equal(res1.body.ignorados[0].motivo, 'TENANT_INACTIVO');

    const rawDesconocido = construirPayloadMeta({ phoneNumberId: 'pid_no_existe', wamid: 'wamid.NOEXISTE_01' });
    const res2 = crearResMock();
    await handler({ method: 'POST', rawBody: rawDesconocido, headers: { 'x-hub-signature-256': calcularFirmaMeta(rawDesconocido, TEST_SECRET) } }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.procesados.length, 0);
    assert.equal(res2.body.ignorados[0].motivo, 'TENANT_NO_ENCONTRADO');
    assert.equal(llamadas, 0);
  });
});
