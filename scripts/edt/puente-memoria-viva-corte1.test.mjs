import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';

function createMockDb() {
  const store = new Map();
  const makeSnap = (id, data) => ({ id, exists: data !== undefined, data: () => (data === undefined ? undefined : structuredClone(data)) });
  const docRef = path => ({
    id: path.split('/').pop(),
    path,
    async get() { return makeSnap(this.id, store.get(path)); },
    async update(patch) {
      const cur = store.get(path);
      if (!cur) throw new Error('NOT_FOUND:' + path);
      store.set(path, { ...structuredClone(cur), ...structuredClone(patch) });
    },
    async delete() { store.delete(path); },
    collection(name) { return colRef(`${path}/${name}`); }
  });
  const colRef = prefix => ({
    doc(id) { return docRef(`${prefix}/${id}`); },
    limit() { return this; },
    async get() {
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(prefix + '/')) continue;
        const rest = k.slice(prefix.length + 1);
        if (rest.includes('/')) continue;
        docs.push(makeSnap(rest, v));
      }
      return { docs };
    }
  });
  return {
    store,
    set(path, data) { store.set(path, structuredClone(data)); },
    get(path) { return store.get(path); },
    collection(name) { return colRef(name); },
    async runTransaction(fn) {
      const tx = {
        async get(ref) { return ref.get(); },
        create(ref, data) {
          if (store.has(ref.path)) throw new Error('ALREADY_EXISTS:' + ref.path);
          store.set(ref.path, structuredClone(data));
        },
        update(ref, patch) {
          const cur = store.get(ref.path);
          if (!cur) throw new Error('NOT_FOUND:' + ref.path);
          store.set(ref.path, { ...structuredClone(cur), ...structuredClone(patch) });
        },
        delete(ref) { store.delete(ref.path); }
      };
      return fn(tx);
    }
  };
}

function makeSignedSender(handler, secret, clockRef) {
  return async body => {
    const rawText = JSON.stringify(body);
    const ts = String(clockRef.ms);
    const nonce = randomUUID();
    const sig = createHmac('sha256', secret).update(`${ts}.${nonce}.${rawText}`).digest('hex');
    let statusCode = 200;
    let payload = null;
    const req = {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-edt-ts': ts,
        'x-edt-nonce': nonce,
        'x-edt-sig': sig
      },
      rawBody: Buffer.from(rawText, 'utf8')
    };
    const res = {
      setHeader() {},
      status(c) { statusCode = c; return this; },
      json(j) { payload = j; return this; }
    };
    await handler(req, res);
    return { status: statusCode, json: payload };
  };
}

test('Corte 1 · Memoria viva: puente registra entrada y conserva recibo Drive, une files sin borrar, agrega comments y solo guarda 12h al reemplazar contenido previo', async () => {
  const db = createMockDb();
  const secret = 'm'.repeat(64);
  const clockRef = { ms: Date.parse('2026-12-16T01:30:00.000Z') };

  db.set('edt_espacios/proj-mv1', {
    schema: 1,
    ownerUid: 'uid-owner',
    name: 'Memoria Viva',
    goal: 'Prueba Corte 1',
    mailbox: { provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', dirty: true, lastSyncAt: '2026-12-14T17:23:00.000Z' }
  });
  db.set('edt_espacios/proj-mv1/tickets/T-1', {
    id: 'T-1',
    title: 'Ticket base',
    goal: 'Objetivo inicial',
    mission: 'Core',
    state: 'pendiente',
    deps: [],
    criteria: ['C1'],
    files: ['drive://captura-vieja.png'],
    proof: '',
    notes: ''
  });

  const handler = makePuenteOrden({ db, secret, enabled: true, clock: () => clockRef.ms });
  const send = makeSignedSender(handler, secret, clockRef);

  // 1) Solo adiciones nuevas (files nuevos, comment nuevo y proof que antes estaba vacío) -> NO crea cambios_12h, SÍ actualiza lastBridgeAt
  const r1 = await send({
    protocol: 'EDT-BRIDGE/1',
    orderId: randomUUID(),
    projectId: 'proj-mv1',
    op: 'importar_lote',
    payload: {
      onDuplicate: 'update',
      author: 'Gemini',
      tickets: [
        {
          id: 'T-1',
          proof: 'Evidencia inicial verificada',
          files: ['drive://captura-vieja.png', 'drive://render-nuevo.mp4', { title: 'doc-arquitectura.pdf' }],
          comments: ['Se agregaron entregables nuevos desde Drive.']
        }
      ]
    }
  });

  assert.equal(r1.status, 200, JSON.stringify(r1.json));
  assert.equal(r1.json.ok, true);
  assert.equal(r1.json.result.updated, 1);

  const projAfter1 = db.get('edt_espacios/proj-mv1');
  assert.equal(projAfter1.mailbox.lastBridgeAt, '2026-12-16T01:30:00.000Z');
  assert.equal(projAfter1.mailbox.lastSyncAt, '2026-12-14T17:23:00.000Z');
  assert.equal(projAfter1.mailbox.bridgeRev, 1);
  assert.equal(projAfter1.mailbox.dirty, true);

  const t1After1 = db.get('edt_espacios/proj-mv1/tickets/T-1');
  assert.deepEqual(t1After1.files, ['drive://captura-vieja.png', 'drive://render-nuevo.mp4', 'doc-arquitectura.pdf']);
  assert.equal(t1After1.proof, 'Evidencia inicial verificada');

  const cambiosAfter1 = [...db.store.entries()].filter(([k]) => k.startsWith('edt_espacios/proj-mv1/cambios_12h/'));
  assert.equal(cambiosAfter1.length, 0);

  const eventosAfter1 = [...db.store.entries()].filter(([k]) => k.startsWith('edt_espacios/proj-mv1/eventos/')).map(([, v]) => v);
  assert.ok(eventosAfter1.some(e => e.component === 'comentario' && e.event.includes('entregables nuevos')));

  // 2) Reemplazo real de contenido previo (goal y proof que ya tenían texto) -> SÍ crea cambios_12h solo con los campos reemplazados
  clockRef.ms = Date.parse('2026-12-16T02:00:00.000Z');
  const r2 = await send({
    protocol: 'EDT-BRIDGE/1',
    orderId: randomUUID(),
    projectId: 'proj-mv1',
    op: 'importar_lote',
    payload: {
      onDuplicate: 'update',
      author: 'Astra',
      tickets: [
        {
          id: 'T-1',
          goal: 'Objetivo refinado v2',
          proof: 'Evidencia v2 corregida',
          files: ['drive://imagen-extra.png']
        }
      ]
    }
  });

  assert.equal(r2.status, 200, JSON.stringify(r2.json));
  assert.equal(db.get('edt_espacios/proj-mv1').mailbox.lastBridgeAt, '2026-12-16T02:00:00.000Z');
  assert.equal(db.get('edt_espacios/proj-mv1').mailbox.lastSyncAt, '2026-12-14T17:23:00.000Z');
  assert.equal(db.get('edt_espacios/proj-mv1').mailbox.bridgeRev, 2);
  assert.equal(db.get('edt_espacios/proj-mv1').mailbox.dirty, true);

  const cambiosAfter2 = [...db.store.entries()].filter(([k]) => k.startsWith('edt_espacios/proj-mv1/cambios_12h/')).map(([, v]) => v);
  assert.equal(cambiosAfter2.length, 1);
  assert.deepEqual(cambiosAfter2[0].fields, ['goal', 'proof']);
  assert.equal(cambiosAfter2[0].prev.goal, 'Objetivo inicial');
  assert.equal(cambiosAfter2[0].prev.proof, 'Evidencia inicial verificada');
  assert.equal(cambiosAfter2[0].prev.files, undefined);
  assert.equal(db.get('edt_espacios/proj-mv1/tickets/T-1').files.length, 4);
});
