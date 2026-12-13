import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

function fakeDb(ownerUid = 'owner-1') {
  const events = [];
  const rootData = { schema: 1, ownerUid, name: 'GEOKATU', goal: 'Sprint 1' };
  const ticketData = { id: 'GK-08', title: 'Puente', state: 'revision', rev: 1 };
  const makeRef = (kind, id) => ({
    kind, id,
    collection: sub => ({ doc: subId => makeRef(sub, subId) })
  });
  const roots = { doc: id => makeRef('root', id) };
  const db = {
    async runTransaction(fn) {
      const tx = {
        async get(ref) {
          if (ref.kind === 'root' && ref.id === 'proj-1') return { exists: true, data: () => rootData };
          if (ref.kind === 'tickets' && ref.id === 'GK-08') return { exists: true, data: () => ticketData };
          return { exists: false, data: () => null };
        },
        create(ref, data) { if (ref.kind === 'eventos') events.push(data); },
        update() {}
      };
      return fn(tx);
    }
  };
  return { db, roots, events };
}

const VALID_SHA = 'a'.repeat(64);
const COMMIT_SHA = 'b'.repeat(40);

test('publicarRamaEdt bloquea no-propietario, ramas protegidas y rutas protegidas', async () => {
  const { db, roots } = fakeDb('owner-1');
  const baseInput = {
    action: 'publicarRamaEdt', projectId: 'proj-1', ticketId: 'GK-08',
    fileId: '1sIPkRFmmUQUMiijgVeYG6cm8yhAen8P8', expectedSha256: VALID_SHA,
    targetBranch: 'feat/gk-08', commitMessage: 'GK-08 test', allowedPaths: ['public/edt/v-edt-vivo-1/app.mjs']
  };
  await assert.rejects(() => ejecutarAccionOwnerEdt({ db, roots, uid: 'otro-user', input: baseInput, now: () => '2026-12-13T00:00:00Z', env: {} }), { code: 'ACCESO_DENEGADO' });
  await assert.rejects(() => ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', input: { ...baseInput, targetBranch: 'rescate-mapas' }, now: () => '2026-12-13T00:00:00Z', env: {} }), { code: 'RAMA_PROTEGIDA' });
  await assert.rejects(() => ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', input: { ...baseInput, targetBranch: 'main' }, now: () => '2026-12-13T00:00:00Z', env: {} }), { code: 'RAMA_PROTEGIDA' });
  await assert.rejects(() => ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', input: { ...baseInput, allowedPaths: ['public/pos.html'] }, now: () => '2026-12-13T00:00:00Z', env: {} }), { code: 'RUTA_PROTEGIDA' });
});

test('publicarRamaEdt llama al puente Apps Script y registra evento con SHA', async () => {
  const { db, roots, events } = fakeDb('owner-1');
  let calledUrl = '', sentBody = null;
  const fetchImpl = async (url, opts) => {
    calledUrl = url;
    sentBody = JSON.parse(opts.body);
    return { ok: true, status: 200, async json() { return { ok: true, branch: 'feat/gk-08', sha: COMMIT_SHA, filesCount: 1 }; } };
  };
  const res = await ejecutarAccionOwnerEdt({
    db, roots, uid: 'owner-1', now: () => '2026-12-13T00:00:00Z', fetchImpl,
    env: { EDT_APPSCRIPT_BRIDGE_URL: 'https://script.google.com/macros/s/demo/exec', EDT_APPSCRIPT_BRIDGE_SECRET: 'secreto-super-largo-1234' },
    input: {
      action: 'publicarRamaEdt', projectId: 'proj-1', ticketId: 'GK-08',
      fileId: '1sIPkRFmmUQUMiijgVeYG6cm8yhAen8P8', expectedSha256: VALID_SHA,
      targetBranch: 'feat/gk-08', commitMessage: 'GK-08 test', allowedPaths: ['public/edt/v-edt-vivo-1/app.mjs']
    }
  });
  assert.equal(res.ok, true);
  assert.equal(res.sha, COMMIT_SHA);
  assert.equal(calledUrl, 'https://script.google.com/macros/s/demo/exec');
  assert.equal(sentBody.secret, 'secreto-super-largo-1234');
  assert.equal(events.length, 1);
  assert.match(events[0].event, /Rama publicada: feat\/gk-08/);
});

test('desplegarVivoEdt bloquea rescate-mapas y dispara workflow_dispatch para edt-vivo', async () => {
  const { db, roots, events } = fakeDb('owner-1');
  await assert.rejects(() => ejecutarAccionOwnerEdt({
    db, roots, uid: 'owner-1', now: () => '2026-12-13T00:00:00Z', env: {},
    input: { action: 'desplegarVivoEdt', projectId: 'proj-1', ticketId: 'GK-08', ref: 'rescate-mapas', soloValidar: true }
  }), { code: 'RAMA_PROTEGIDA' });

  let payload = null;
  const fetchImpl = async (url, opts) => {
    payload = { url, body: JSON.parse(opts.body) };
    return { ok: true, status: 204 };
  };
  const res = await ejecutarAccionOwnerEdt({
    db, roots, uid: 'owner-1', now: () => '2026-12-13T00:00:00Z', fetchImpl,
    env: { EDT_GITHUB_PAT: 'github_pat_1234567890abcdef' },
    input: { action: 'desplegarVivoEdt', projectId: 'proj-1', ticketId: 'GK-08', ref: 'edt-vivo', soloValidar: true }
  });
  assert.equal(res.dispatched, true);
  assert.equal(payload.body.inputs.alcance, 'edt-vivo');
  assert.equal(payload.body.inputs.solo_validar, 'true');
  assert.equal(events.length, 1);
});

test('WebAppBridge.gs rechaza targetBranch rescate-mapas y main con PROTECTED_BRANCH_BLOCKED', () => {
  const code = fs.readFileSync('tools/apps-script/WebAppBridge.gs', 'utf8');
  const ctx = {
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k === 'BRIDGE_SECRET' ? 'secret-xyz-123456' : '') }) },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({ setMimeType: () => JSON.parse(txt) })
    },
    DriveApp: { getFileById: () => { throw new Error('NO_DEBE_LEER_DRIVE'); } },
    Utilities: {}, UrlFetchApp: {}
  };
  vm.runInNewContext(code, ctx);
  for (const badBranch of ['rescate-mapas', 'main', 'master', 'feat/../main']) {
    const out = ctx.doPost({
      postData: {
        contents: JSON.stringify({
          secret: 'secret-xyz-123456',
          fileId: '1sIPkRFmmUQUMiijgVeYG6cm8yhAen8P8',
          expectedSha256: VALID_SHA,
          baseBranch: 'edt-vivo',
          targetBranch: badBranch,
          commitMessage: 'Intento bloqueado',
          allowedPaths: ['public/edt/v-edt-vivo-1/app.mjs']
        })
      }
    });
    assert.equal(out.ok, false);
    assert.equal(out.code, 'PROTECTED_BRANCH_BLOCKED');
  }
});
