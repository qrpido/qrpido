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
    store,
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

test('GK-27: siguiente_ticket (con deps + claim), reportar_bloqueo (devuelve siguiente) y firma de author en bitácora', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T16:30:00Z');
  const master = 's'.repeat(64);
  db.set('edt_espacios/proj-pyrorig', { schema: 1, ownerUid: 'uid-zamyr', name: 'PYRORIG', goal: 'Rig universal' });
  db.set('edt_espacios/proj-pyrorig/tickets/R15', { id: 'R15', title: 'Peso', mission: 'Ingeniería / Locomoción', state: 'pendiente', deps: [], criteria: ['Test 24fps'] });
  db.set('edt_espacios/proj-pyrorig/tickets/R16A', { id: 'R16A', title: 'Secundario', mission: 'Ingeniería / Locomoción', state: 'pendiente', deps: ['R15'] });
  db.set('edt_espacios/proj-pyrorig/tickets/F01', { id: 'F01', title: 'Fábrica base', mission: 'Ingeniería / Fábrica', state: 'pendiente', deps: [] });

  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-zamyr' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const callJson = async (h, headers, body) => {
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'DOT-Bridge' });
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', k.json.secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': k.json.bridgeId }, body);
  };

  // 1. DOT pide siguiente_ticket en Locomoción con claim:true -> recibe R15 (ignora R16A porque depende de R15)
  const nxt = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-pyrorig', op: 'siguiente_ticket',
    payload: { mission: 'Locomoción', claim: true, author: 'DOT' }
  });
  assert.equal(nxt.status, 200);
  assert.equal(nxt.json.result.claimed, true);
  assert.equal(nxt.json.result.ticket.id, 'R15');
  assert.equal(nxt.json.result.ticket.assignedTo, 'DOT');
  assert.equal(db.get('edt_espacios/proj-pyrorig/tickets/R15').state, 'activo');

  // 2. DOT reporta bloqueo en R15 -> pasa a bloqueado y recibe F01 como siguiente tarea independiente
  const blk = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-pyrorig', op: 'reportar_bloqueo',
    payload: { ticketId: 'R15', reason: 'Falta definir parámetro de inercia con Astra', blockedBy: ['ASTRA'], author: 'DOT' }
  });
  assert.equal(blk.status, 200);
  assert.equal(blk.json.result.state, 'bloqueado');
  assert.equal(blk.json.result.nextAvailable.id, 'F01');

  // 3. ASTRA comenta en R15 y queda firmado en eventos
  const cm = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-pyrorig', op: 'comentar_ticket',
    payload: { ticketId: 'R15', body: 'Usar factor amortiguado 0.35', author: 'ASTRA' }
  });
  assert.equal(cm.status, 200);
  assert.equal(cm.json.result.author, 'ASTRA');

  // 4. Comprobar eventos en bitácora con firmas DOT y ASTRA
  const evs = [...db.store.entries()]
    .filter(([k]) => k.startsWith('edt_espacios/proj-pyrorig/eventos/'))
    .map(([, v]) => v);
  assert.ok(evs.some(e => e.actorLabel === 'DOT' && e.event.includes('[BLOQUEO]')));
  assert.ok(evs.some(e => e.actorLabel === 'ASTRA' && e.event.includes('0.35')));
});
