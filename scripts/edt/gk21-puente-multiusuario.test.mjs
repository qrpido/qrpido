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
    collection: n => ({
      doc: id => ref([n, id]),
      where: (field, op, val) => ({
        limit: () => ({
          async get() {
            const prefix = n + '/';
            const docs = [];
            for (const [k, v] of store.entries()) {
              if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/') && v[field] === val) {
                docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
              }
            }
            return { docs };
          }
        })
      })
    }),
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

async function callJson(h, headers, body) {
  let status = 0, json = null;
  await h(
    { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
    { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
  );
  return { status, json };
}

test('GK-21: aislamiento multiusuario por bridgeId + revocación inmediata', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T13:00:00Z');
  const master = 'm'.repeat(64);
  db.set('edt_espacios/proj-a', { schema: 1, ownerUid: 'uid-A', name: 'Proyecto A', goal: 'A' });
  db.set('edt_espacios/proj-b', { schema: 1, ownerUid: 'uid-B', name: 'Proyecto B', goal: 'B' });

  const verifyIdToken = async t => ({ uid: t.slice(4, 9) });
  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  // 1. Usuario A crea su llave
  const cA = await callJson(hLlaves, { authorization: 'Bearer tok-uid-A-00000000000000000000' }, { op: 'crear', label: 'Drive A' });
  assert.equal(cA.status, 200);
  const { bridgeId, secret } = cA.json;

  // Helper para firmar como Usuario A
  const signA = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': bridgeId }, body);
  };

  // 2. Usuario A lee su propio proyecto -> 200
  const okA = await signA({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-a', op: 'leer_tablero' });
  assert.equal(okA.status, 200);

  // 3. Usuario A intenta leer proyecto de Usuario B -> 403 SIN_PERMISO
  const denyB = await signA({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-b', op: 'leer_tablero' });
  assert.equal(denyB.status, 403);
  assert.equal(denyB.json.error, 'SIN_PERMISO');

  // 4. Usuario B intenta revocar la llave de A -> 403
  const revB = await callJson(hLlaves, { authorization: 'Bearer tok-uid-B-00000000000000000000' }, { op: 'revocar', bridgeId });
  assert.equal(revB.status, 403);

  // 5. Usuario A revoca su llave -> 200 y deja de funcionar -> 401 LLAVE_REVOCADA
  const revA = await callJson(hLlaves, { authorization: 'Bearer tok-uid-A-00000000000000000000' }, { op: 'revocar', bridgeId });
  assert.equal(revA.status, 200);
  const afterRev = await signA({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-a', op: 'leer_tablero' });
  assert.equal(afterRev.status, 401);
  assert.equal(afterRev.json.error, 'LLAVE_REVOCADA');
});
