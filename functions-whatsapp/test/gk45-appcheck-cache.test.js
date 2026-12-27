'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { evaluarAppCheck } = require('../src/security/appCheckMonitor');
const { handler } = require('../src/v11/portal');

function makeRes() {
  const headers = {};
  return {
    headers,
    statusCode: 200,
    body: null,
    set(k, v) { headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('App Check en modo monitoreo registra ausencia/error sin bloquear y valida token correcto', async () => {
  const logs = [];
  const res1 = makeRes();
  const r1 = await evaluarAppCheck({
    req: { get: () => '' },
    res: res1,
    verifyAppCheck: async () => ({ appId: 'app1' }),
    endpoint: 'test',
    uid: 'u1',
    enforce: false,
    log: (m) => logs.push(JSON.parse(m)),
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.status, 'missing');
  assert.equal(res1.headers['X-GK-AppCheck'], 'missing');
  assert.equal(logs[0].ev, 'app_check_audit');

  const res2 = makeRes();
  const r2 = await evaluarAppCheck({
    req: { get: () => 'tok_valido' },
    res: res2,
    verifyAppCheck: async (t) => { assert.equal(t, 'tok_valido'); return { appId: 'app1' }; },
    endpoint: 'test',
    uid: 'u1',
    enforce: true,
    log: () => {},
  });
  assert.equal(r2.ok, true);
  assert.equal(r2.status, 'ok');
  assert.equal(res2.headers['X-GK-AppCheck'], 'ok');
});

test('Portal rechaza 401 sin App Check solo cuando GK_APP_CHECK_ENFORCE=1', async () => {
  const prev = process.env.GK_APP_CHECK_ENFORCE;
  process.env.GK_APP_CHECK_ENFORCE = '1';
  try {
    const h = handler({
      db: {},
      key: () => '',
      box: {},
      verify: async () => ({ uid: 'tienda01' }),
      verifyAppCheck: async () => { throw new Error('bad'); },
    });
    const res = makeRes();
    await h({
      method: 'POST',
      path: '/api/wa/v11/comercio',
      is: () => true,
      get: (k) => (k.toLowerCase() === 'authorization' ? 'Bearer idtok' : ''),
      body: { accion: 'estado' },
    }, res);
    assert.equal(res.statusCode, 401);
    assert.equal(res.body.error, 'APP_CHECK_REQUERIDO');
  } finally {
    if (prev === undefined) delete process.env.GK_APP_CHECK_ENFORCE;
    else process.env.GK_APP_CHECK_ENFORCE = prev;
  }
});

test('WMS alta adjunta X-Firebase-AppCheck y Service Worker excluye /api/, /__/ y /sw.js', async () => {
  const w = await import('../../public/katu/katu-nube.mjs');
  let raw = '[]';
  const storage = { getItem: () => raw, setItem: (_, v) => { raw = v; } };
  w.encolarOperacionWms({ tipo: 'producto_upsert', id: 'p1', payload: { id: 'p1', nombre: 'Pan', precio: 1000, stockPiso: 2 } }, storage);
  let hdrs;
  await w.drenarColaWmsNube({
    storage,
    sesionOverride: { uid: 'u1', token: 'tok', appCheckToken: 'ac_test_123' },
    fetchImpl: async (url, o) => {
      if (url !== '/api/wa/v11/comercio') return { ok: false, status: 403 };
      hdrs = o.headers;
      return { ok: true, json: async () => ({ updateTime: 'r1' }) };
    },
  });
  assert.equal(hdrs['X-Firebase-AppCheck'], 'ac_test_123');

  const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
  assert.ok(sw.includes('geokatu-cache-v45-2-1-gk45'));
  assert.ok(sw.includes("startsWith('/api/')"));
  assert.ok(sw.includes("startsWith('/__/')"));
  assert.ok(sw.includes("=== '/sw.js'"));
});
