import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { makePuenteLlaves } from '../../functions-edt/server/puente-llaves.mjs';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';

function makeDb() {
  const store = new Map();
  const ref = parts => ({
    id: parts.at(-1), _k: parts.join('/'),
    collection: n => ({
      doc: id => ref([...parts, n, id]),
      limit: () => ({
        async get() {
          const prefix = [...parts, n].join('/') + '/';
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
              docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
            }
          }
          return { docs };
        }
      })
    }),
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; },
    async set(v) { store.set(parts.join('/'), structuredClone(v)); },
    async update(p) { store.set(parts.join('/'), { ...store.get(parts.join('/')), ...structuredClone(p) }); }
  });
  return {
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    get(k) { return structuredClone(store.get(k)); },
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
}

test('GK-25: importarLoteEdt (skip, update parcial, validación deps) y exportarProyectoEdt', async () => {
  const db = makeDb();
  const roots = db.collection('edt_espacios');
  db.set('edt_espacios/proj-pyro', { schema: 1, ownerUid: 'uid-owner', name: 'PYRORIG', goal: 'Animación 2D' });
  db.set('edt_espacios/proj-pyro/tickets/R15', { id: 'R15', title: 'Peso original', goal: 'Viejo', mission: 'Locomoción', state: 'activo', rev: 2, criteria: ['C1'], deps: [] });

  const ctx = { db, roots, uid: 'uid-owner', now: () => '2026-12-13T16:00:00Z' };

  // 1. Modo skip: omite R15 existente, crea R16A y detecta dep faltante Z99
  const r1 = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: {
      action: 'importarLoteEdt',
      projectId: 'proj-pyro',
      onDuplicate: 'skip',
      tickets: [
        { id: 'R15', title: 'No debe sobrescribir' },
        { id: 'R16A', title: 'Movimiento secundario', mission: 'Locomoción', deps: ['R15', 'Z99'], state: 'en_curso' }
      ]
    }
  });
  assert.equal(r1.created, 1);
  assert.equal(r1.skipped, 1);
  assert.equal(r1.missingDeps.length, 1);
  assert.equal(r1.missingDeps[0].missing, 'Z99');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').title, 'Peso original');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R16A').state, 'activo');

  // 2. Modo update parcial: actualiza título de R15 sin perder su goal ni mission
  const r2 = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: {
      action: 'importarLoteEdt',
      projectId: 'proj-pyro',
      onDuplicate: 'update',
      tickets: [{ id: 'R15', title: 'Transferencia de peso v2' }]
    }
  });
  assert.equal(r2.updated, 1);
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').title, 'Transferencia de peso v2');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').goal, 'Viejo');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').rev, 3);

  // 3. Exportar proyecto completo EDT/1
  const exp = await ejecutarAccionOwnerEdt({ ...ctx, input: { action: 'exportarProyectoEdt', projectId: 'proj-pyro' } });
  assert.equal(exp.ok, true);
  assert.equal(exp.plan.protocol, 'EDT/1');
  assert.equal(exp.plan.tickets.length, 2);
});

test('GK-25: puente Drive importar_lote y exportar_proyecto con aislamiento por uid', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T16:00:00Z');
  const master = 'm'.repeat(64);
  db.set('edt_espacios/proj-1', { schema: 1, ownerUid: 'uid-A', name: 'PYRORIG', goal: 'Batch' });

  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-A' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const callJson = async (h, headers, body) => {
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'A' });
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', k.json.secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': k.json.bridgeId }, body);
  };

  const imp = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-1', op: 'importar_lote',
    payload: { tickets: [{ id: 'F01', title: 'Rig base', mission: 'Fábrica' }, { id: 'F02', title: 'Visemas', deps: ['F01'] }] }
  });
  assert.equal(imp.status, 200);
  assert.equal(imp.json.result.created, 2);

  const exp = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-1', op: 'exportar_proyecto' });
  assert.equal(exp.status, 200);
  assert.equal(exp.json.result.plan.tickets.length, 2);
});
