import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { enqueueOfflineOp, readOfflineQueue } from '../../public/edt/v-edt-vivo-1/offline-deltas.mjs';
import { isNetworkOfflineError, flushOfflineQueue } from '../../public/edt/v-edt-vivo-1/offline-ui.mjs';

function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('isNetworkOfflineError detecta corte real y nunca oculta errores HTTP del servidor', () => {
  assert.equal(isNetworkOfflineError(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkOfflineError({ message: 'Network request failed' }), true);
  assert.equal(isNetworkOfflineError({ status: 400, message: 'META_INVALIDA' }), false);
  assert.equal(isNetworkOfflineError({ status: 409, message: 'REVISION_CAMBIO' }), false);
  assert.equal(isNetworkOfflineError({ status: 500, message: 'INTERNAL' }), false);
});

test('flushOfflineQueue sincroniza en orden y detiene sin perder pendientes si cae la red', async () => {
  const st = memStorage();
  enqueueOfflineOp(st, 'u1', 'p1', { opId: 'op_1', kind: 'create_ticket', ticket: { id: 'L-1', title: 'Nueva', assignees: ['Ana'] } });
  enqueueOfflineOp(st, 'u1', 'p1', { opId: 'op_2', kind: 'update_ticket', ticketId: 'L-1', patch: { state: 'en_curso' } });
  enqueueOfflineOp(st, 'u1', 'p1', { opId: 'op_3', kind: 'assign_ticket', ticketId: 'L-1', patch: { assignees: ['Ana', 'Luis'] } });
  const calls = [];
  const res1 = await flushOfflineQueue({
    storage: st, uid: 'u1', projectId: 'p1', spaceId: 'sp1',
    syncApi: async req => {
      calls.push(req.action);
      if (calls.length === 2) throw new TypeError('Failed to fetch');
      return { ok: true };
    }
  });
  assert.equal(res1.synced, 1);
  assert.equal(res1.remaining, 2);
  assert.equal(readOfflineQueue(st, 'u1', 'p1').length, 2);

  const reqs = [];
  const res2 = await flushOfflineQueue({
    storage: st, uid: 'u1', projectId: 'p1', spaceId: 'sp1',
    syncApi: async req => { calls.push(req.action); reqs.push(req); return { ok: true }; }
  });
  assert.equal(res2.synced, 2);
  assert.equal(res2.remaining, 0);
  assert.deepEqual(calls, ['crearTicketEdt', 'actualizarTicketEdt', 'actualizarTicketEdt', 'actualizarTicketEdt']);
  assert.deepEqual(reqs[1].patch.assignees.map(a => a.label), ['Ana', 'Luis']);
});

test('app.mjs cablea cola offline, reconexion online y botones Offline / Delta', () => {
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /from '\.\/offline-deltas\.mjs\?v=gk60b'/);
  assert.match(app, /from '\.\/offline-ui\.mjs\?v=gk60b'/);
  const oui = fs.readFileSync('public/edt/v-edt-vivo-1/offline-ui.mjs', 'utf8');
  assert.doesNotMatch(oui, /el\('select'/);
  assert.match(oui, /res\.appliedOps/);
  assert.match(app, /data-proj-action': 'offline-delta'/);
  assert.match(app, /sincronizarPendientesOffline\(true\)/);
  assert.match(app, /applyOpsToProject\(data, _q\)/);
});
