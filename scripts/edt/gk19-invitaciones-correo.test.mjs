import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makeVinculacion } from '../../functions-edt/server/invitaciones.mjs';

function makeDb() {
  const store = new Map();
  const ref = parts => ({
    id: parts.at(-1), _k: parts.join('/'),
    collection: n => ({ doc: id => ref([...parts, n, id]) }),
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; }
  });
  return {
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); },
        set(r, v) { store.set(r._k, structuredClone(v)); },
        delete(r) { store.delete(r._k); }
      });
    }
  };
}

async function call(h, tok, body) {
  let status = 0, json = null;
  await h(
    { method: 'POST', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, rawBody: Buffer.from(JSON.stringify(body)) },
    { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
  );
  return { status, json };
}

test('GK-19: invitación vinculada a correo no vence y exige correo exacto; clásica dura 7 días y devuelve VINCULO_EXPIRADO', async () => {
  const db = makeDb();
  let now = Date.parse('2026-12-13T09:00:00Z');
  db.set('edt_espacios/proj-1', { schema: 1, ownerUid: 'owner-1', name: 'Pizzería', goal: 'Demo' });
  const users = {
    owner: { uid: 'owner-1', email: 'qrpido@gmail.com', email_verified: true },
    ini: { uid: 'agent-ini', email: 'geokatu.colombia@gmail.com', email_verified: true },
    otro: { uid: 'agent-otro', email: 'otro@empresa.com', email_verified: true }
  };
  const h = makeVinculacion({ db, verifyToken: async t => users[t], enabled: true, clock: () => now });

  // 1. Invitación vinculada a correo (sin vencimiento)
  const c1 = await call(h, 'owner', { op: 'crear', projectId: 'proj-1', provider: 'chatgpt', scope: 'ejecutor', draftId: crypto.randomUUID(), targetEmail: 'GEOKATU.colombia@gmail.com' });
  assert.equal(c1.status, 200);
  assert.equal(c1.json.expiresAt, null);
  assert.equal(c1.json.targetEmail, 'geokatu.colombia@gmail.com');

  // Avanzar 1 año: sigue activa, rechaza otro correo, acepta correo exacto
  now += 365 * 24 * 60 * 60 * 1000;
  const wrong = await call(h, 'otro', { op: 'solicitar', code: c1.json.code, scope: 'ejecutor' });
  assert.equal(wrong.status, 403);
  assert.equal(wrong.json.error, 'CORREO_NO_COINCIDE');
  assert.ok(wrong.json.message);

  const ok = await call(h, 'ini', { op: 'solicitar', code: c1.json.code, scope: 'ejecutor' });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.status, 'solicitada');

  // Reusar el mismo código devuelve VINCULO_YA_USADO
  const again = await call(h, 'ini', { op: 'solicitar', code: c1.json.code, scope: 'ejecutor' });
  assert.equal(again.status, 409);
  assert.equal(again.json.error, 'VINCULO_YA_USADO');

  // 2. Invitación clásica: dura 7 días, después devuelve VINCULO_EXPIRADO
  const c2 = await call(h, 'owner', { op: 'crear', projectId: 'proj-1', provider: 'chatgpt', scope: 'ejecutor', draftId: crypto.randomUUID() });
  assert.equal(c2.status, 200);
  now += 8 * 24 * 60 * 60 * 1000;
  const exp = await call(h, 'ini', { op: 'solicitar', code: c2.json.code, scope: 'ejecutor' });
  assert.equal(exp.status, 410);
  assert.equal(exp.json.error, 'VINCULO_EXPIRADO');
});
