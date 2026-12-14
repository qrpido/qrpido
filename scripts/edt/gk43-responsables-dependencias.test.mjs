import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';
import { sealSecret } from '../../functions-edt/server/puente-llaves.mjs';

function makeConcurrentDb() {
  const store = new Map();
  let lock = Promise.resolve();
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
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; }
  });
  return {
    store,
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    get(k) { return structuredClone(store.get(k)); },
    runTransaction(fn) {
      const next = lock.then(() => fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      }));
      lock = next.catch(() => {});
      return next;
    }
  };
}

test('GK-43: concurrencia deja un único responsable, respeta tareas asignadas, bloquea dependientes al reabrir y ofrece tarea independiente', async () => {
  const db = makeConcurrentDb();
  const master = 'm'.repeat(64);
  const now = Date.parse('2026-12-14T03:30:00Z');

  const secA = 'a'.repeat(64), secB = 'b'.repeat(64);
  db.set('edt_puente_llaves/br_1111111111111111', { active: true, uid: 'uid-A', enc: sealSecret(secA, master) });
  db.set('edt_puente_llaves/br_2222222222222222', { active: true, uid: 'uid-B', enc: sealSecret(secB, master) });

  db.set('edt_espacios/proj-43', { schema: 1, ownerUid: 'uid-A', memberUids: ['uid-B'], name: 'Coord', goal: 'Test' });
  db.set('edt_espacios/proj-43/tickets/T1', { id: 'T1', title: 'Base', state: 'aprobado', deps: [], rev: 2 });
  db.set('edt_espacios/proj-43/tickets/T2', { id: 'T2', title: 'Depende de T1', state: 'pendiente', deps: ['T1'], rev: 1 });
  db.set('edt_espacios/proj-43/tickets/T3', { id: 'T3', title: 'Independiente', state: 'pendiente', deps: [], rev: 1 });
  db.set('edt_espacios/proj-43/tickets/T4', { id: 'T4', title: 'Ya asignada a B', state: 'pendiente', deps: [], assignedUid: 'uid-B', assignedLabel: 'Agente-B', rev: 1 });

  const h = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });
  const send = async (bridgeId, signingSecret, body) => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', signingSecret).update(`${now}.${nonce}.${raw}`).digest('hex');
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': bridgeId }, rawBody: Buffer.from(raw) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  // 1. Dos solicitudes simultáneas sobre el mismo ticket disponible (T2) dejan un único responsable
  const [rA, rB] = await Promise.all([
    send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'siguiente_ticket', payload: { claim: true, author: 'Alias-A' } }),
    send('br_2222222222222222', secB, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'siguiente_ticket', payload: { claim: true, author: 'Alias-B' } })
  ]);
  const statuses = [rA.status, rB.status].sort();
  assert.deepEqual(statuses, [200, 409]);
  const winner = rA.status === 200 ? rA : rB;
  const expectedUid = rA.status === 200 ? 'uid-A' : 'uid-B';
  const expectedLabel = rA.status === 200 ? 'Alias-A' : 'Alias-B';
  assert.equal(winner.json.result.ticket.id, 'T2');
  assert.equal(winner.json.result.ticket.assignedUid, expectedUid);
  assert.equal(winner.json.result.ticket.assignedLabel, expectedLabel);

  // 2. Tarea ya asignada a uid-B (T4) no se ofrece a uid-A
  const peekA = await send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'siguiente_ticket', payload: { claim: false } });
  assert.equal(peekA.status, 200);
  assert.deepEqual(peekA.json.result.availableIds, ['T3']);

  // 3. Reabrir requisito T1 impide tomar dependiente T2 (vuelto a pendiente)
  await send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'reabrir_ticket', payload: { ticketId: 'T2', reason: 'Reintento', state: 'pendiente' } });
  await send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'reabrir_ticket', payload: { ticketId: 'T1', reason: 'Falta ajuste', state: 'pendiente' } });
  const afterReopen = await send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'siguiente_ticket', payload: { claim: false } });
  assert.ok(!afterReopen.json.result.availableIds.includes('T2'));

  // 4. Reportar bloqueo en T1 ofrece tarea independiente T3 (y no T2 bloqueada ni T4 asignada a otro)
  const blk = await send('br_1111111111111111', secA, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-43', op: 'reportar_bloqueo', payload: { ticketId: 'T1', reason: 'Esperando insumo', author: 'Alias-A' } });
  assert.equal(blk.status, 200);
  assert.equal(blk.json.result.nextAvailable?.id, 'T3');
});
