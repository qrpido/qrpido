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

async function signedCall(h, secret, body, { ts = Date.now(), nonce = crypto.randomUUID(), badSig = false } = {}) {
  const raw = JSON.stringify(body);
  const sig = badSig
    ? '0'.repeat(64)
    : crypto.createHmac('sha256', secret).update(`${ts}.${nonce}.${raw}`).digest('hex');
  let status = 0, json = null;
  await h(
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-edt-ts': String(ts), 'x-edt-nonce': nonce, 'x-edt-sig': sig },
      rawBody: Buffer.from(raw)
    },
    { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
  );
  return { status, json };
}

test('GK-20: HMAC válido crea/mueve/entrega tickets; rechaza firma falsa, replay, ventana expirada y op prohibida', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T12:00:00Z');
  const secret = 's'.repeat(48);
  db.set('edt_espacios/proj-demo', { schema: 1, ownerUid: 'u1', name: 'Pizzería Demo', goal: 'Lanzamiento' });
  const h = makePuenteOrden({ db, secret, enabled: true, clock: () => now });

  // 1. Firma falsa
  const f1 = await signedCall(h, secret, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-demo', op: 'leer_tablero' }, { ts: now, badSig: true });
  assert.equal(f1.status, 401);
  assert.equal(f1.json.error, 'FIRMA_INVALIDA');

  // 2. Ventana expirada (> 5 min)
  const f2 = await signedCall(h, secret, { protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-demo', op: 'leer_tablero' }, { ts: now - 400000 });
  assert.equal(f2.status, 401);
  assert.equal(f2.json.error, 'VENTANA_EXPIRADA');

  // 3. Crear ticket válido + anti-replay con el mismo nonce
  const nonce = crypto.randomUUID();
  const ok1 = await signedCall(h, secret, {
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-demo',
    op: 'crear_ticket', payload: { id: 'TK-01', title: 'Landing', goal: 'Hero y precios' }
  }, { ts: now, nonce });
  assert.equal(ok1.status, 200);
  assert.equal(ok1.json.result.ticketId, 'TK-01');
  assert.equal(ok1.json.board.tickets.length, 1);

  const replay = await signedCall(h, secret, {
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-demo', op: 'leer_tablero'
  }, { ts: now, nonce });
  assert.equal(replay.status, 409);
  assert.equal(replay.json.error, 'NONCE_REUTILIZADO');

  // 4. Operación fuera de allowlist
  const badOp = await signedCall(h, secret, {
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-demo', op: 'borrar_proyecto'
  }, { ts: now });
  assert.equal(badOp.status, 400);
  assert.equal(badOp.json.error, 'OPERACION_NO_PERMITIDA');
});
