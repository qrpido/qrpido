import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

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
    async delete() { store.delete(parts.join('/')); }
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
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); },
        delete(r) { store.delete(r._k); }
      });
    }
  };
}

test('Cambios 12h: registra autor/fecha en bitácora, guarda copia efímera solo de modificados, restaura y purga tras 12h', async () => {
  const db = makeDb();
  const t0 = Date.parse('2026-12-14T02:00:00Z');
  let clockMs = t0;
  const master = 'k'.repeat(64);
  db.set('edt_espacios/proj-12h', { schema: 1, ownerUid: 'uid-owner', name: 'Memoria', goal: 'Test' });
  db.set('edt_espacios/proj-12h/tickets/T1', { id: 'T1', title: 'Original T1', goal: 'Texto viejo T1', mission: 'M1', state: 'pendiente', deps: [], criteria: ['C1'] });
  db.set('edt_espacios/proj-12h/tickets/T2', { id: 'T2', title: 'Sin cambios', goal: 'Igual', mission: 'M1', state: 'pendiente', deps: [], criteria: ['C2'] });

  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => clockMs });
  const send = async body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', master).update(`${clockMs}.${nonce}.${raw}`).digest('hex');
    let status = 0, json = null;
    await hOrden(
      { method: 'POST', headers: { 'content-type': 'application/json', 'x-edt-ts': String(clockMs), 'x-edt-nonce': nonce, 'x-edt-sig': sig }, rawBody: Buffer.from(raw) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  // 1. Modelo frontera (ASTRA) sobrescribe JSON: cambia T1, deja T2 idéntico
  const res = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-12h', op: 'importar_lote',
    payload: {
      onDuplicate: 'update', author: 'ASTRA', editedAt: '2026-12-14T02:00:00Z',
      tickets: [
        { id: 'T1', title: 'Original T1', goal: 'Texto nuevo por ASTRA', mission: 'M1', state: 'pendiente', deps: [], criteria: ['C1'] },
        { id: 'T2', title: 'Sin cambios', goal: 'Igual', mission: 'M1', state: 'pendiente', deps: [], criteria: ['C2'] }
      ]
    }
  });
  assert.equal(res.status, 200);
  assert.equal(res.json.result.updated, 1);
  assert.equal(res.json.result.skipped, 1);

  const changes = [...db.store.entries()].filter(([k]) => k.startsWith('edt_espacios/proj-12h/cambios_12h/'));
  assert.equal(changes.length, 1);
  const [, chDoc] = changes[0];
  assert.equal(chDoc.ticketId, 'T1');
  assert.equal(chDoc.author, 'ASTRA');
  assert.deepEqual(chDoc.fields, ['goal']);
  assert.equal(chDoc.prev.goal, 'Texto viejo T1');

  // Bitácora guarda solo la referencia sin el texto viejo
  const evs = [...db.store.entries()].filter(([k]) => k.startsWith('edt_espacios/proj-12h/eventos/')).map(([, v]) => v);
  assert.ok(evs.some(e => e.ticket === 'T1' && e.actorLabel === 'ASTRA' && e.event.includes('goal') && !e.event.includes('Texto viejo')));

  // 2. Antes de 12h: propietario puede leer la versión anterior
  const roots = db.collection('edt_espacios');
  const readOk = await ejecutarAccionOwnerEdt({
    db, roots, uid: 'uid-owner', now: () => new Date(t0 + 2 * 3600 * 1000).toISOString(),
    input: { action: 'leerCambio12hEdt', projectId: 'proj-12h', changeId: chDoc.id }
  });
  assert.equal(readOk.expired, false);
  assert.equal(readOk.change.prev.goal, 'Texto viejo T1');

  // 3. Pasadas 12h + 1min: se purga automáticamente el texto anterior, pero la bitácora permanece
  const readExp = await ejecutarAccionOwnerEdt({
    db, roots, uid: 'uid-owner', now: () => new Date(t0 + 12 * 3600 * 1000 + 60000).toISOString(),
    input: { action: 'leerCambio12hEdt', projectId: 'proj-12h', changeId: chDoc.id }
  });
  assert.equal(readExp.expired, true);
  assert.equal(readExp.change, null);
  assert.equal(db.get(`edt_espacios/proj-12h/cambios_12h/${chDoc.id}`), undefined);
  assert.ok([...db.store.entries()].some(([k]) => k.startsWith('edt_espacios/proj-12h/eventos/')));
});
