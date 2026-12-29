'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  RESERVADOS,
  sugerirHandle,
  validarHandle,
  verificarDisponibilidadHandle,
  reservarHandle,
} = require('../src/v11/handles');
const portal = require('../src/v11/portal');

function crearDbMemoria() {
  const store = new Map();
  const makeRef = (p) => ({
    path: p,
    async get() {
      const val = store.get(p);
      return { exists: val !== undefined, data: () => (val ? structuredClone(val) : undefined) };
    },
    async set(data, opts) {
      const prev = opts?.merge && store.has(p) ? store.get(p) : {};
      store.set(p, Object.assign({}, prev, structuredClone(data)));
    },
    async delete() {
      store.delete(p);
    },
  });
  return {
    store,
    doc: makeRef,
    async runTransaction(fn) {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data, opts) => {
          const prev = opts?.merge && store.has(ref.path) ? store.get(ref.path) : {};
          store.set(ref.path, Object.assign({}, prev, structuredClone(data)));
        },
        delete: (ref) => {
          store.delete(ref.path);
        },
      };
      return fn(tx);
    },
  };
}

function crearRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    set(k, v) { this.headers[k] = v; },
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

test('Handles: validación de formato, sugerencias y bloqueo de rutas reservadas', () => {
  assert.equal(validarHandle('@Asadero_Rayo').ok, true);
  assert.equal(validarHandle('@Asadero_Rayo').handle, 'asadero_rayo');
  assert.equal(validarHandle('ab').error, 'LONGITUD_INVALIDA');
  assert.equal(validarHandle('mi.negocio').error, 'FORMATO_INVALIDO');
  assert.equal(validarHandle('-rayo').error, 'FORMATO_INVALIDO');
  assert.equal(validarHandle('rayo--1').error, 'FORMATO_INVALIDO');
  assert.equal(sugerirHandle('Panadería El Sol!'), 'panaderia-el-sol');

  for (const r of ['activar', 'admin', 'pos', 'wms', 'agenda', 'negocio', 'geokatu', 'api', 'edt']) {
    assert.equal(RESERVADOS.has(r), true, `${r} debe estar reservado`);
    assert.equal(validarHandle(r).error, 'HANDLE_RESERVADO');
  }
});

test('Handles: reserva atómica, unicidad y liberación al cambiar de @nombreusuario', async () => {
  const db = crearDbMemoria();

  const d1 = await verificarDisponibilidadHandle(db, 'uid_a', '@elrayo');
  assert.equal(d1.disponible, true);

  const r1 = await reservarHandle(db, 'uid_a', '@elrayo');
  assert.equal(r1.ok, true);
  assert.equal(r1.url, 'https://www.geokatu.com/elrayo');
  assert.equal(db.store.get('wa_tenants/uid_a').handle, 'elrayo');

  // Usuario B no puede apropiarse de @elrayo
  const d2 = await verificarDisponibilidadHandle(db, 'uid_b', 'elrayo');
  assert.equal(d2.disponible, false);
  assert.equal(d2.motivo, 'HANDLE_OCUPADO');

  const r2 = await reservarHandle(db, 'uid_b', 'elrayo');
  assert.equal(r2.ok, false);
  assert.equal(r2.status, 409);
  assert.equal(r2.error, 'HANDLE_OCUPADO');

  // Usuario A cambia a @elrayo_pereira y libera @elrayo
  const r3 = await reservarHandle(db, 'uid_a', 'elrayo_pereira');
  assert.equal(r3.ok, true);
  assert.equal(r3.anterior, 'elrayo');
  assert.equal(db.store.has('wa_handles/elrayo'), false);
  assert.equal(db.store.get('wa_handles/elrayo_pereira').comercioId, 'uid_a');

  // Ahora usuario B sí puede tomar @elrayo
  const r4 = await reservarHandle(db, 'uid_b', 'elrayo');
  assert.equal(r4.ok, true);
  assert.equal(db.store.get('wa_handles/elrayo').comercioId, 'uid_b');
});

test('Handles: endpoints en portal.js y blindaje en firestore.rules', async () => {
  const db = crearDbMemoria();
  const h = portal.handler({
    db,
    key: () => 'clave-prueba-32-caracteres-123456',
    box: {},
    verify: async (tok) => (tok === 'tokA' ? { uid: 'comercio_a' } : { uid: 'comercio_b' }),
    verifyAppCheck: async () => ({ appId: 'ok' }),
  });

  const req = (action, tok, body) => ({
    method: 'POST',
    path: '/api/wa/v11/' + action,
    body,
    is: (t) => t === 'application/json',
    get: (k) => (k.toLowerCase() === 'authorization' ? 'Bearer ' + tok : ''),
  });

  const res1 = crearRes();
  await h(req('handle-reservar', 'tokA', { handle: '@cafe_eje' }), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.handle, 'cafe_eje');

  const res2 = crearRes();
  await h(req('handle-reservar', 'tokB', { handle: '@cafe_eje' }), res2);
  assert.equal(res2.statusCode, 409);
  assert.equal(res2.body.error, 'HANDLE_OCUPADO');

  const rules = fs.readFileSync(path.resolve(__dirname, '../../firestore.rules'), 'utf8');
  assert.match(rules, /match \/wa_handles\/\{handle\}[\s\S]*allow get:\s*if true;[\s\S]*allow list:\s*if false;[\s\S]*allow create, update, delete:\s*if false;/);
});


test('Handles: rewrites en firebase.json y rutas absolutas en activar.html / negocio.html', () => {
  const root = path.resolve(__dirname, '../..');
  const fb = JSON.parse(fs.readFileSync(path.join(root, 'firebase.json'), 'utf8'));
  const rewrites = fb.hosting?.rewrites || [];
  const idxApi = rewrites.findIndex((r) => r.source === '/api/wa/v11/**');
  const idxPanel = rewrites.findIndex((r) => r.destination === '/activar.html' && r.regex);
  const idxVitrina = rewrites.findIndex((r) => r.destination === '/negocio.html' && r.regex);
  assert.ok(idxApi >= 0 && idxPanel > idxApi && idxVitrina > idxPanel, 'Orden de rewrites inválido');

  const rePanel = new RegExp(rewrites[idxPanel].regex);
  const reVitrina = new RegExp(rewrites[idxVitrina].regex);
  assert.equal(reVitrina.test('/elrayo'), true);
  assert.equal(reVitrina.test('/@elrayo/'), true);
  assert.equal(reVitrina.test('/wa-cmv/app.js'), false);
  assert.equal(reVitrina.test('/manifest.json'), false);
  assert.equal(rePanel.test('/elrayo/panel'), true);
  assert.equal(rePanel.test('/@elrayo/panel/'), true);

  const actHtml = fs.readFileSync(path.join(root, 'public/activar.html'), 'utf8');
  assert.equal(actHtml.includes('./wa-cmv/'), false, 'activar.html no debe usar rutas relativas ./wa-cmv/');

  const negHtml = fs.readFileSync(path.join(root, 'public/negocio.html'), 'utf8');
  assert.match(negHtml, /import\('\/core-db\.js'\)/);
  assert.match(negHtml, /resolverHandle/);
  assert.match(negHtml, /gk-handle-404-box/);
});
