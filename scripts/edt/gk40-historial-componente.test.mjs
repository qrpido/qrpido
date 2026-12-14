import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { sealSecret } from '../../functions-edt/server/puente-llaves.mjs';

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

test('GK-40: conserva historial por componente, separa actorUid de actorLabel, enlaza reapertura/corrección sin borrar previa y consulta lote de 2 tareas', async () => {
  const db = makeDb();
  const master = 'h'.repeat(64);
  const secAgent = 'a'.repeat(64);
  let clockMs = Date.parse('2026-12-14T04:00:00Z');

  db.set('edt_puente_llaves/br_aaaaaaaaaaaaaaaa', { active: true, uid: 'uid-agent', enc: sealSecret(secAgent, master) });
  db.set('edt_espacios/proj-40', { schema: 1, ownerUid: 'uid-owner', memberUids: ['uid-agent'], name: 'Memoria 40', goal: 'Test' });
  db.set('edt_espacios/proj-40/tickets/T1', { id: 'T1', title: 'Base T1', goal: 'V1', mission: 'M1', state: 'pendiente', deps: [], rev: 1 });
  db.set('edt_espacios/proj-40/tickets/T2', { id: 'T2', title: 'Base T2', goal: 'V1', mission: 'M1', state: 'pendiente', deps: [], rev: 1 });

  const h = makePuenteOrden({ db, secret: master, enabled: true, clock: () => clockMs });
  const send = async body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', secAgent).update(`${clockMs}.${nonce}.${raw}`).digest('hex');
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', 'x-edt-ts': String(clockMs), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': 'br_aaaaaaaaaaaaaaaa' }, rawBody: Buffer.from(raw) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    assert.equal(status, 200);
    return json;
  };

  // 1. Dos cambios en T1 + reapertura
  clockMs += 1000;
  await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-40', op: 'mover_estado', payload: { ticketId: 'T1', state: 'en_curso', author: 'Alias-Uno' } });
  clockMs += 1000;
  await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-40', op: 'registrar_entrega', payload: { ticketId: 'T1', notes: 'Entrega inicial', author: 'Alias-Dos' } });
  clockMs += 1000;
  await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-40', op: 'reabrir_ticket', payload: { ticketId: 'T1', reason: 'Corregir detalle', state: 'pendiente', author: 'Alias-Revisor' } });

  // 2. Importar lote modificando dos tareas (T1 y T2)
  clockMs += 1000;
  await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-40', op: 'importar_lote',
    payload: {
      onDuplicate: 'update', author: 'Alias-Lote', editedAt: new Date(clockMs).toISOString(),
      tickets: [
        { id: 'T1', goal: 'Objetivo corregido T1' },
        { id: 'T2', goal: 'Objetivo corregido T2' }
      ]
    }
  });

  // 3. Consultar historial individual de T1
  const histT1 = await ejecutarAccionOwnerEdt({
    db, roots: db.collection('edt_espacios'), uid: 'uid-owner', now: () => new Date(clockMs).toISOString(),
    input: { action: 'historialComponenteEdt', projectId: 'proj-40', ticketId: 'T1' }
  });
  assert.ok(histT1.count >= 4);
  for (const ev of histT1.entries) {
    assert.equal(ev.actorUid, 'uid-agent');
    assert.ok(ev.actorLabel.startsWith('Alias-'));
    assert.ok(ev.at);
    assert.ok(ev.component);
  }
  const reopenEv = histT1.entries.find(e => e.component === 'reapertura');
  assert.ok(reopenEv, 'Debe existir evento de reapertura');

  // 4. Consultar historial de lote y verificar que T2 también quedó registrada
  const histBatch = await ejecutarAccionOwnerEdt({
    db, roots: db.collection('edt_espacios'), uid: 'uid-owner', now: () => new Date(clockMs).toISOString(),
    input: { action: 'historialComponenteEdt', projectId: 'proj-40', component: 'lote' }
  });
  assert.equal(histBatch.count, 1);
  assert.equal(histBatch.entries[0].batchCount, 2);

  const histT2 = await ejecutarAccionOwnerEdt({
    db, roots: db.collection('edt_espacios'), uid: 'uid-owner', now: () => new Date(clockMs).toISOString(),
    input: { action: 'historialComponenteEdt', projectId: 'proj-40', ticketId: 'T2' }
  });
  assert.ok(histT2.entries.some(e => e.actorUid === 'uid-agent' && e.actorLabel === 'Alias-Lote' && e.revision === 2 && e.fields?.includes('goal')));
  const t1AfterReopen = histT1.entries.find(e => e.actorLabel === 'Alias-Lote' && e.fields?.includes('goal'));
  assert.equal(t1AfterReopen?.supersedes, reopenEv.id);
});
