'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('firebase-admin');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-geokatu-wa';

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp({ projectId: PROJECT_ID });
  }
  return admin.firestore();
}

function crearJwtEmulador({ uid, email = '', emailVerified = true, extra = {} }) {
  const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      auth_time: nowSec,
      user_id: uid,
      sub: uid,
      iat: nowSec,
      exp: nowSec + 3600,
      email,
      email_verified: emailVerified,
      ...extra,
    })
  ).toString('base64url');
  return `${header}.${payload}.`;
}

async function firestoreRest({ method = 'GET', docPath, token = null, body = null, updateMask = null }) {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  let url = `http://${host}/v1/projects/${PROJECT_ID}/databases/(default)/documents/${docPath}`;
  if (Array.isArray(updateMask) && updateMask.length > 0) {
    const qs = updateMask.map((f) => `updateMask.fieldPaths=${encodeURIComponent(f)}`).join('&');
    url += `?${qs}`;
  }
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, ok: res.ok, text: await res.text() };
}

test('GWA-07 (Rules Engine Emulator): Denegación por defecto, aislamiento multi-tenant y escritura exclusiva de servidor', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('Requiere FIRESTORE_EMULATOR_HOST activo');
    return;
  }

  const db = getDb();

  // Sembrar identidades y documentos de prueba vía Admin SDK
  await db.collection('Usuarios_Admin').doc('uid_superadmin').set({ rol: 'superadmin' });
  await db.collection('Directorio').doc('comercio_a').set({
    nombre: 'Comercio A',
    uid_dueno: 'uid_dueno_a',
    owner_email: 'duenoa@geokatu.test',
  });
  await db.collection('Directorio').doc('comercio_b').set({
    nombre: 'Comercio B',
    uid_dueno: 'uid_dueno_b',
    owner_email: 'duenob@geokatu.test',
  });

  await db.collection('wa_tenants').doc('tenant_a').set({
    comercioId: 'comercio_a',
    phone_number_id: 'pn_a',
    activo: true,
    config: { tono: 'amable' },
    limites: { tokens_mes: null },
  });
  await db.collection('wa_conversaciones').doc('conv_a').set({
    comercioId: 'comercio_a',
    handoff_activo: false,
    actualizado_en_ms: 1000,
  });
  await db.collection('wa_preordenes').doc('po_a').set({
    comercioId: 'comercio_a',
    estado: 'pendiente_confirmacion',
    total_oficial: 49000,
    actualizado_en_ms: 1000,
  });
  await db.collection('wa_eventos_dedupe').doc('wamid_secret_1').set({
    comercioId: 'comercio_a',
    estado: 'procesado',
  });
  await db.collection('wa_telemetria_uso').doc('comercio_a__2026-12').set({
    comercioId: 'comercio_a',
    mensajes_entrantes: 10,
  });

  const jwtDuenoA = crearJwtEmulador({ uid: 'uid_dueno_a', email: 'duenoa@geokatu.test' });
  const jwtAtacanteB = crearJwtEmulador({ uid: 'uid_dueno_b', email: 'duenob@geokatu.test' });
  const jwtSuperAdmin = crearJwtEmulador({ uid: 'uid_superadmin', email: 'admin@geokatu.test' });

  await t.test('Usuario NO autenticado recibe 403 en todas las colecciones wa_* y en rutas arbitrarias', async () => {
    for (const p of [
      'wa_tenants/tenant_a',
      'wa_conversaciones/conv_a',
      'wa_preordenes/po_a',
      'wa_eventos_dedupe/wamid_secret_1',
      'wa_telemetria_uso/comercio_a__2026-12',
      'coleccion_desconocida/doc1',
    ]) {
      const r = await firestoreRest({ method: 'GET', docPath: p, token: null });
      assert.equal(r.status, 403, `Esperaba 403 sin auth en ${p}, obtuve ${r.status}`);
    }
  });

  await t.test('Aislamiento multi-tenant: Dueño B recibe 403 al leer o escribir documentos de Comercio A', async () => {
    for (const p of [
      'wa_tenants/tenant_a',
      'wa_conversaciones/conv_a',
      'wa_preordenes/po_a',
      'wa_telemetria_uso/comercio_a__2026-12',
    ]) {
      const r = await firestoreRest({ method: 'GET', docPath: p, token: jwtAtacanteB });
      assert.equal(r.status, 403, `Fuga cross-tenant detectada en GET ${p}: ${r.status}`);
    }

    // Intento de escritura cross-tenant en handoff de Comercio A
    const patchCross = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_conversaciones/conv_a',
      token: jwtAtacanteB,
      updateMask: ['handoff_activo'],
      body: { fields: { handoff_activo: { booleanValue: true } } },
    });
    assert.equal(patchCross.status, 403);
  });

  await t.test('Dueño A puede leer sus datos y alternar handoff/config, pero NO alterar totales, límites, dedupe ni telemetría', async () => {
    // Lectura permitida
    for (const p of [
      'wa_tenants/tenant_a',
      'wa_conversaciones/conv_a',
      'wa_preordenes/po_a',
      'wa_telemetria_uso/comercio_a__2026-12',
    ]) {
      const r = await firestoreRest({ method: 'GET', docPath: p, token: jwtDuenoA });
      assert.equal(r.status, 200, `Dueño A debería poder leer ${p}, obtuve ${r.status}: ${r.text}`);
    }

    // wa_eventos_dedupe siempre 403 incluso para dueño
    const rDedupe = await firestoreRest({
      method: 'GET',
      docPath: 'wa_eventos_dedupe/wamid_secret_1',
      token: jwtDuenoA,
    });
    assert.equal(rDedupe.status, 403);

    // Dueño A puede activar handoff en su conversación
    const rHandoffOk = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_conversaciones/conv_a',
      token: jwtDuenoA,
      updateMask: ['handoff_activo', 'actualizado_en_ms'],
      body: {
        fields: {
          handoff_activo: { booleanValue: true },
          actualizado_en_ms: { integerValue: '2000' },
        },
      },
    });
    assert.equal(rHandoffOk.status, 200);

    // Dueño A NO puede alterar total_oficial de una pre-orden (403)
    const rTamperTotal = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_preordenes/po_a',
      token: jwtDuenoA,
      updateMask: ['total_oficial'],
      body: { fields: { total_oficial: { integerValue: '1' } } },
    });
    assert.equal(rTamperTotal.status, 403);

    // Dueño A NO puede alterar wa_tenants.limites (403) ni escribir wa_telemetria_uso (403)
    const rTamperLimites = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_tenants/tenant_a',
      token: jwtDuenoA,
      updateMask: ['limites'],
      body: { fields: { limites: { mapValue: { fields: { tokens_mes: { integerValue: '9999999' } } } } } },
    });
    assert.equal(rTamperLimites.status, 403);

    const rWriteTel = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_telemetria_uso/comercio_a__2026-12',
      token: jwtDuenoA,
      updateMask: ['mensajes_entrantes'],
      body: { fields: { mensajes_entrantes: { integerValue: '0' } } },
    });
    assert.equal(rWriteTel.status, 403);
  });

  await t.test('SuperAdmin puede calibrar wa_tenants.limites pero sigue bloqueado en wa_eventos_dedupe', async () => {
    const rCal = await firestoreRest({
      method: 'PATCH',
      docPath: 'wa_tenants/tenant_a',
      token: jwtSuperAdmin,
      updateMask: ['limites'],
      body: { fields: { limites: { mapValue: { fields: { tokens_mes: { integerValue: '500000' } } } } } },
    });
    assert.equal(rCal.status, 200);

    const rDedupeAdmin = await firestoreRest({
      method: 'GET',
      docPath: 'wa_eventos_dedupe/wamid_secret_1',
      token: jwtSuperAdmin,
    });
    assert.equal(rDedupeAdmin.status, 403);
  });
});
