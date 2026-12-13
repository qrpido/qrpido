import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makeEjecucion } from '../../functions-edt/server/ejecucion-ticket.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';

function makeMemDb() {
  const store = new Map();
  const keyOf = parts => parts.join('/');
  const makeRef = parts => ({
    id: parts[parts.length - 1],
    _key: keyOf(parts),
    collection: name => ({ doc: id => makeRef([...parts, name, id]) })
  });
  const clone = v => (v == null || typeof v !== "object" ? v : typeof v.toMillis === "function" ? v : Array.isArray(v) ? v.map(clone) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])));
  const applyUpdate = (cur, patch) => {
    const out = clone(cur);
    for (const [k, v] of Object.entries(patch)) {
      if (k.includes('.')) {
        const segs = k.split('.');
        let ref = out;
        for (let i = 0; i < segs.length - 1; i++) ref = (ref[segs[i]] ??= {});
        ref[segs[segs.length - 1]] = clone(v);
      } else out[k] = clone(v);
    }
    return out;
  };
  const db = {
    collection: name => ({ doc: id => makeRef([name, id]) }),
    set(path, data) { store.set(path, clone(data)); },
    get(path) { return store.get(path); },
    async runTransaction(fn) {
      const tx = {
        async get(ref) {
          const val = store.get(ref._key);
          return { exists: val !== undefined, data: () => clone(val) };
        },
        set(ref, data) { store.set(ref._key, clone(data)); },
        create(ref, data) {
          if (store.has(ref._key)) throw new Error('ALREADY_EXISTS:' + ref._key);
          store.set(ref._key, clone(data));
        },
        update(ref, patch) {
          const cur = store.get(ref._key);
          if (!cur) throw new Error('NOT_FOUND:' + ref._key);
          store.set(ref._key, applyUpdate(cur, patch));
        },
        delete(ref) { store.delete(ref._key); }
      };
      return fn(tx);
    }
  };
  return { db, store };
}

async function callHttp(handler, token, body) {
  let status = 0, json = null;
  const rawBody = Buffer.from(JSON.stringify(body), 'utf8');
  await handler(
    { method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' }, rawBody },
    { set() { return this; }, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
  );
  return { status, json };
}

test('GK-09/14: entregar v2 guarda version enRevision, aprobar promueve a aprobada, publicar y rollback funcionan', async () => {
  const { db, store } = makeMemDb();
  const sha = 'a'.repeat(64);
  const gen = 'c'.repeat(64);
  const orderId = crypto.randomUUID();
  const spaceId = 'proj-pizza';
  const ticketId = 'PZ-01';
  const nowMs = Date.parse('2026-12-13T05:00:00Z');
  const toTimestamp = ms => ({ toMillis: () => ms });

  db.set(`edt_espacios/${spaceId}`, { schema: 1, ownerUid: 'owner-1', name: 'Pizzería', goal: 'Pedidos' });
  db.set(`edt_espacios/${spaceId}/tickets/${ticketId}`, {
    id: ticketId, title: 'Botón pagar', goal: 'Crear botón', criteria: ['Funciona'], deps: [],
    state: 'activo', rev: 2, execRev: 1,
    assigned: { uid: 'agent-1', generation: gen, mode: 'manual-sin-gasto', orderId },
    lease: { uid: 'agent-1', generation: gen, until: toTimestamp(nowMs + 60_000), resourceKeys: [] }
  });
  db.set(`edt_vinculos_privados/${gen}`, { id: gen, state: 'aprobada', scope: 'ejecutor', requesterUid: 'agent-1', projectId: spaceId, ownerUid: 'owner-1' });
  const actorHash = crypto.createHash('sha256').update('agent-1').digest('hex');
  db.set(`edt_vinculos_usuarios/${actorHash}/permisos/${spaceId}`, { state: 'aprobada', scope: 'ejecutor', invitationId: gen });

  const handler = makeEjecucion({
    db,
    verifyToken: async tok => ({ uid: tok === 'tok-agent' ? 'agent-1' : 'owner-1' }),
    toTimestamp,
    clock: () => nowMs,
    manualOnly: true,
    recibosCanonicos: true
  });

  // 1. Entrega v2 rechaza payload malformado
  const bad = await callHttp(handler, 'tok-agent', {
    op: 'entregar', spaceId, ticketId, generation: gen, execRev: 1,
    notes: 'listo', proof: 'v1', requestId: crypto.randomUUID(),
    delivery: { schemaVersion: 99 }
  });
  assert.equal(bad.status, 400);
  assert.equal(bad.json.error, 'ENTREGA_V2_INVALIDA');

  // 2. Entrega v2 válida guarda versión PREVIEW-001 en enRevision (sin tocar aprobada/publicada)
  const htmlV1 = '<!doctype html><body><button id="btn-pagar" data-edt-id="checkout.pay">Pagar</button></body>';
  const ok = await callHttp(handler, 'tok-agent', {
    op: 'entregar', spaceId, ticketId, generation: gen, execRev: 1,
    notes: 'Botón pagar creado', proof: 'commit abc1234', requestId: crypto.randomUUID(),
    delivery: {
      schemaVersion: 2,
      artifact: { type: 'webapp', version: 1, baseVersion: 0, commit: 'abc1234', sha256: sha, previewId: 'PREVIEW-001', bundleHtml: htmlV1 },
      changes: [{ componentId: 'checkout.pay', route: '/checkout', selector: '#btn-pagar', action: 'created', summary: 'Creación del botón' }],
      evidence: { testsPassed: 4, testsFailed: 0 }
    }
  });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.previewId, 'PREVIEW-001');
  assert.equal(db.get(`edt_espacios/${spaceId}`).versions.enRevision, 'PREVIEW-001');
  assert.equal(db.get(`edt_espacios/${spaceId}`).versions.aprobada, undefined);
  assert.equal(db.get(`edt_espacios/${spaceId}`).versions.publicada, undefined);

  // 3. Aprobar promueve PREVIEW-001 a aprobada sin tocar publicada
  const appr = await callHttp(handler, 'tok-owner', {
    op: 'aprobar', spaceId, ticketId, execRev: 1, checks: [true], requestId: crypto.randomUUID()
  });
  assert.equal(appr.status, 200);
  assert.equal(db.get(`edt_espacios/${spaceId}`).versions.aprobada, 'PREVIEW-001');
  assert.equal(db.get(`edt_espacios/${spaceId}`).versions.publicada, undefined);

  // 4. Owner lee, publica V1, publica V2 y luego recupera V1
  const roots = db.collection('edt_espacios');
  const readV1 = await ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', now: () => '2026-12-13T05:05:00Z', input: { action: 'leerVersionEdt', projectId: spaceId, previewId: 'PREVIEW-001' } });
  assert.equal(readV1.version.artifact.bundleHtml, htmlV1);

  const pub1 = await ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', now: () => '2026-12-13T05:06:00Z', input: { action: 'publicarVersionEdt', projectId: spaceId, previewId: 'PREVIEW-001' } });
  assert.equal(pub1.publicada, 'PREVIEW-001');

  db.set(`edt_espacios/${spaceId}/versiones/PREVIEW-002`, { schemaVersion: 2, ticketId, artifact: { type: 'webapp', version: 2, previewId: 'PREVIEW-002', bundleHtml: '<h1>V2</h1>' }, changes: [] });
  const pub2 = await ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', now: () => '2026-12-13T05:07:00Z', input: { action: 'publicarVersionEdt', projectId: spaceId, previewId: 'PREVIEW-002' } });
  assert.equal(pub2.publicada, 'PREVIEW-002');
  assert.equal(pub2.anteriorPublicada, 'PREVIEW-001');

  const roll = await ejecutarAccionOwnerEdt({ db, roots, uid: 'owner-1', now: () => '2026-12-13T05:08:00Z', input: { action: 'recuperarVersionEdt', projectId: spaceId } });
  assert.equal(roll.publicada, 'PREVIEW-001');

  // 5. Proyección del riel arma componentHistory para checkout.pay
  const eventos = [...store.entries()]
    .filter(([k]) => k.startsWith(`edt_espacios/${spaceId}/eventos/`))
    .map(([k, event]) => ({ docId: k.split('/').pop(), event }));
  const riel = proyectarRiel([db.get(`edt_espacios/${spaceId}/tickets/${ticketId}`)], eventos, 'owner-1', db.get(`edt_espacios/${spaceId}`).versions);
  assert.equal(riel.versions.publicada, 'PREVIEW-001');
  assert.equal(riel.componentHistory['checkout.pay'].length, 1);
  assert.equal(riel.componentHistory['checkout.pay'][0].version, 1);
});
