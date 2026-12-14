import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; }
  });
  return {
    store,
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
}

test('GK-44: reenvío con nonce nuevo y mismo orderId devuelve resultado previo (comentarios y entregas) sin duplicar eventos; contenido distinto falla 409', async () => {
  const db = makeDb();
  const master = 's'.repeat(64);
  let clockMs = Date.parse('2026-12-14T03:00:00Z');
  db.set('edt_espacios/proj-44', { schema: 1, ownerUid: 'uid-a', name: 'Idem', goal: 'Test' });
  db.set('edt_espacios/proj-44/tickets/T1', { id: 'T1', title: 'Base', state: 'pendiente', deps: [], rev: 1 });

  const h = makePuenteOrden({ db, secret: master, enabled: true, clock: () => clockMs });
  const call = async (body, customNonce) => {
    const raw = JSON.stringify(body);
    const nonce = customNonce || crypto.randomUUID();
    const sig = crypto.createHmac('sha256', master).update(`${clockMs}.${nonce}.${raw}`).digest('hex');
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', 'x-edt-ts': String(clockMs), 'x-edt-nonce': nonce, 'x-edt-sig': sig }, rawBody: Buffer.from(raw) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json, nonce };
  };

  const countPrefix = p => [...db.store.keys()].filter(k => k.startsWith(p)).length;

  // 1. Comentario: respuesta perdida -> reenvío con nonce nuevo y mismo orderId
  const orderComment = { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-44', op: 'comentar_ticket', payload: { ticketId: 'T1', body: 'Avance verificado', author: 'ASTRA' } };
  const r1 = await call(orderComment);
  assert.equal(r1.status, 200);
  assert.equal(r1.json.idempotentReplay, undefined);

  clockMs += 15000;
  const r2 = await call(orderComment); // nonce nuevo, mismo orderId
  assert.equal(r2.status, 200);
  assert.equal(r2.json.idempotentReplay, true);
  assert.equal(r2.json.result.commentId, r1.json.result.commentId);
  assert.equal(r2.json.appliedAt, r1.json.appliedAt);
  assert.equal(countPrefix('edt_espacios/proj-44/tickets/T1/comentarios/'), 1);
  assert.equal(countPrefix('edt_espacios/proj-44/eventos/'), 1);

  // 2. Mismo orderId con contenido distinto -> 409 ORDEN_CONFLICTO sin modificar nada
  const conflict = await call({ ...orderComment, payload: { ticketId: 'T1', body: 'Texto alterado', author: 'ASTRA' } });
  assert.equal(conflict.status, 409);
  assert.equal(conflict.json.error, 'ORDEN_CONFLICTO');
  assert.equal(countPrefix('edt_espacios/proj-44/tickets/T1/comentarios/'), 1);
  assert.equal(countPrefix('edt_espacios/proj-44/eventos/'), 1);

  // 3. Entrega: reenvío con nonce nuevo devuelve resultado previo con 1 único evento adicional
  const orderDelivery = { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-44', op: 'registrar_entrega', payload: { ticketId: 'T1', notes: 'Entrega finalizada', proof: 'sha:abc', author: 'DOT' } };
  const d1 = await call(orderDelivery);
  assert.equal(d1.status, 200);
  clockMs += 10000;
  const d2 = await call(orderDelivery);
  assert.equal(d2.status, 200);
  assert.equal(d2.json.idempotentReplay, true);
  assert.equal(d2.json.appliedAt, d1.json.appliedAt);
  assert.equal(countPrefix('edt_espacios/proj-44/eventos/'), 2);

  // 4. Reutilizar el mismo nonce sigue rechazándose con 409 NONCE_REUTILIZADO
  const replayNonce = await call(orderDelivery, d2.nonce);
  assert.equal(replayNonce.status, 409);
  assert.equal(replayNonce.json.error, 'NONCE_REUTILIZADO');

  // 5. Crear proyecto con ID autogenerado + reenvío devuelve exactamente el mismo projectId
  const orderProj = { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), op: 'crear_proyecto', payload: { ownerUid: 'uid-a', name: 'Proyecto Retry' } };
  const p1 = await call(orderProj);
  assert.equal(p1.status, 200);
  const p2 = await call(orderProj);
  assert.equal(p2.status, 200);
  assert.equal(p2.json.idempotentReplay, true);
  assert.equal(p2.json.result.projectId, p1.json.result.projectId);
});
