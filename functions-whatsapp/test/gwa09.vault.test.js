'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  cifrarValor,
  descifrarValor,
  guardarItemBoveda,
  obtenerEstadoSeguroBoveda,
  leerSecretoBoveda,
} = require('../src/security/credentialsVault');
const { createCredentialsApiHandler } = require('../src/security/credentialsApi');

function crearFakeDb() {
  const store = new Map();
  return {
    collection(col) {
      return {
        doc(id) {
          const key = `${col}/${id}`;
          return {
            async get() {
              const val = store.get(key);
              return { exists: Boolean(val), data: () => val };
            },
            async set(data, opts) {
              const prev = opts?.merge && store.get(key) ? store.get(key) : {};
              const merged = { ...prev, ...data };
              if (opts?.merge && prev.items && data.items) {
                merged.items = { ...prev.items, ...data.items };
              }
              store.set(key, merged);
            },
          };
        },
      };
    },
    _store: store,
  };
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

test('GWA-09: Bóveda AES-256-GCM cifra, descifra y detecta manipulación', () => {
  const vaultKey = 'llave_maestra_de_prueba_geokatu_2026';
  const secreto = 'clave_demo_super_secreta_9a4f';
  const cifrado = cifrarValor(secreto, vaultKey);

  assert.equal(cifrado.alg, 'aes-256-gcm');
  assert.notEqual(cifrado.data, secreto);
  assert.equal(descifrarValor(cifrado, vaultKey), secreto);

  // Manipular tag debe fallar fail-closed
  const corrupto = { ...cifrado, tag: Buffer.alloc(16, 1).toString('base64') };
  assert.throws(() => descifrarValor(corrupto, vaultKey));
});

test('GWA-09: Cualquier usuario dueño verifica clave en vivo, obtiene "Conectado" y nunca expone texto plano', async () => {
  const db = crearFakeDb();
  const vaultKey = 'llave_maestra_de_prueba_geokatu_2026';
  const secretoGemini = 'demo_gemini_key_valid_1234567890_9a4f';

  const handler = createCredentialsApiHandler({
    db,
    getVaultKey: () => vaultKey,
    verifyIdToken: async (tok) => {
      assert.equal(tok, 'id_token_usuario_normal');
      return { uid: 'comercio_panaderia', email: 'dueno@panaderia.co' };
    },
    fetchImpl: async (url) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return { ok: true, status: 200, json: async () => ({ models: [] }) };
      }
      if (url.includes('graph.facebook.com')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ display_phone_number: '+57 300 555 0101', verified_name: 'Panadería El Sol' }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    },
  });

  // 1. Guardar y verificar Gemini como usuario normal (sin ser superadmin)
  const res1 = crearFakeRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer id_token_usuario_normal' },
      body: { comercioId: 'comercio_panaderia', item: 'gemini_ia', valor: secretoGemini },
    },
    res1
  );

  assert.equal(res1.out.statusCode, 200);
  assert.equal(res1.out.body.ok, true);
  assert.equal(res1.out.body.estado, 'conectado');
  assert.equal(res1.out.body.etiqueta, 'Conectado');
  assert.equal(res1.out.body.ultimos4, '9a4f');
  assert.equal(JSON.stringify(res1.out.body).includes(secretoGemini), false);

  // 2. GET estado seguro nunca filtra clave ni texto cifrado
  const res2 = crearFakeRes();
  await handler(
    {
      method: 'GET',
      headers: { authorization: 'Bearer id_token_usuario_normal' },
      query: { comercioId: 'comercio_panaderia' },
    },
    res2
  );
  assert.equal(res2.out.statusCode, 200);
  assert.equal(res2.out.body.items.gemini_ia.estado, 'conectado');
  assert.equal(res2.out.body.items.gemini_ia.etiqueta, 'Conectado');
  assert.equal(JSON.stringify(res2.out.body).includes(secretoGemini), false);
  assert.equal(JSON.stringify(res2.out.body).includes('cifrado'), false);

  // 3. Precedencia: comercio propio > plataforma > fallback
  await guardarItemBoveda({
    db,
    scopeId: 'plataforma',
    item: 'gemini_ia',
    valor: 'clave_plataforma_respaldo_xxxx',
    vaultKey,
  });
  const resueltaComercio = await leerSecretoBoveda({
    db,
    comercioId: 'comercio_panaderia',
    item: 'gemini_ia',
    vaultKey,
  });
  assert.equal(resueltaComercio, secretoGemini);

  const resueltaOtro = await leerSecretoBoveda({
    db,
    comercioId: 'comercio_nuevo_sin_clave',
    item: 'gemini_ia',
    vaultKey,
  });
  assert.equal(resueltaOtro, 'clave_plataforma_respaldo_xxxx');

  // 4. Otro usuario NO puede tocar el comercio ajeno (403)
  const res403 = crearFakeRes();
  await handler(
    {
      method: 'GET',
      headers: { authorization: 'Bearer id_token_usuario_normal' },
      query: { comercioId: 'comercio_ajeno' },
    },
    res403
  );
  assert.equal(res403.out.statusCode, 403);
});

test('GWA-09: Clave rechazada por proveedor devuelve 422 y NO guarda estado conectado', async () => {
  const db = crearFakeDb();
  const handler = createCredentialsApiHandler({
    db,
    getVaultKey: () => 'llave_maestra_de_prueba_geokatu_2026',
    verifyIdToken: async () => ({ uid: 'comercio_abc' }),
    fetchImpl: async () => ({ ok: false, status: 401, json: async () => ({}) }),
  });

  const res = crearFakeRes();
  await handler(
    {
      method: 'POST',
      headers: { authorization: 'Bearer tok' },
      body: { comercioId: 'comercio_abc', item: 'gemini_ia', valor: 'clave_invalida_12345678901234567890' },
    },
    res
  );

  assert.equal(res.out.statusCode, 422);
  assert.equal(res.out.body.ok, false);
  assert.equal(res.out.body.estado, 'error');

  const estado = await obtenerEstadoSeguroBoveda({ db, scopeId: 'comercio_abc' });
  assert.equal(estado.gemini_ia.estado, 'pendiente');
});
