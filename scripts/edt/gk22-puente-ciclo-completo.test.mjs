import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
}

async function callJson(h, headers, body) {
  let status = 0, json = null;
  await h(
    { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
    { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
  );
  return { status, json };
}

test('GK-22: crear_proyecto -> crear_ticket -> comentar -> entrega -> reabrir -> entrega -> aprobar_entrega', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T14:00:00Z');
  const master = 'm'.repeat(64);
  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-user1' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'Puente User 1' });
  const { bridgeId, secret } = k.json;
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': bridgeId }, body);
  };

  // 1. Crear proyecto nuevo
  const p1 = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), op: 'crear_proyecto', payload: { name: 'Taller Moto', goal: 'MVP citas' } });
  assert.equal(p1.status, 200);
  const projectId = p1.json.result.projectId;

  // 2. Crear ticket
  const t1 = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'crear_ticket', payload: { id: 'TM-01', title: 'Agenda', goal: 'Slots 30m' } });
  assert.equal(t1.status, 200);

  // 3. No se puede aprobar antes de entregar -> 409
  const badApprove = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'aprobar_entrega', payload: { ticketId: 'TM-01' } });
  assert.equal(badApprove.status, 409);

  // 4. Comentar y entregar V1 -> en_revision
  const c1 = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'comentar_ticket', payload: { ticketId: 'TM-01', body: 'Arrancando estructura' } });
  assert.equal(c1.status, 200);
  const d1 = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'registrar_entrega', payload: { ticketId: 'TM-01', notes: 'V1 lista', proof: 'https://demo/v1' } });
  assert.equal(d1.json.result.state, 'en_revision');

  // 5. Reabrir -> pendiente, entregar V2 y aprobar -> hecho
  const r1 = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'reabrir_ticket', payload: { ticketId: 'TM-01', reason: 'Falta horario sábado' } });
  assert.equal(r1.json.result.state, 'pendiente');
  await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'registrar_entrega', payload: { ticketId: 'TM-01', notes: 'V2 con sábado' } });
  const okApprove = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId, op: 'aprobar_entrega', payload: { ticketId: 'TM-01', notes: 'Aprobado' } });
  assert.equal(okApprove.status, 200);
  assert.equal(okApprove.json.result.state, 'hecho');
});
