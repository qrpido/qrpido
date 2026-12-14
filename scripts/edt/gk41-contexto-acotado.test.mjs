import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

function makePaginatedDb() {
  const store = new Map();
  const makeCol = parts => ({
    doc: id => ref([...parts, id]),
    orderBy() {
      const prefix = parts.join('/') + '/';
      const buildQuery = (lim, afterId) => ({
        limit: n => buildQuery(n, afterId),
        startAfter: doc => buildQuery(lim, doc.id),
        async get() {
          const all = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
              all.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
            }
          }
          all.sort((a, b) => a.id.localeCompare(b.id));
          const filtered = afterId ? all.filter(d => d.id > afterId) : all;
          return { docs: filtered.slice(0, lim) };
        }
      });
      return buildQuery(1000, null);
    },
    limit: n => makeCol(parts).orderBy('__name__').limit(n)
  });
  const ref = parts => ({
    id: parts.at(-1), _k: parts.join('/'),
    collection: n => makeCol([...parts, n]),
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; }
  });
  return {
    store,
    collection: n => makeCol([n]),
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

test('GK-41: con 501 tickets paginados encuentra T-501 y entrega contexto estrictamente acotado sin inflar con las otras 500 tareas', async () => {
  const db = makePaginatedDb();
  const master = 'c'.repeat(64);
  const now = Date.parse('2026-12-14T05:00:00Z');
  db.set('edt_espacios/proj-501', { schema: 1, ownerUid: 'uid-owner', name: 'Escala 501', goal: 'Test' });

  // 500 tickets ya aprobados + T-501 pendiente dependiendo de T-001
  for (let i = 1; i <= 500; i++) {
    const id = 'T-' + String(i).padStart(3, '0');
    db.set(`edt_espacios/proj-501/tickets/${id}`, {
      id, title: 'Tarea ' + id, goal: 'Objetivo ' + id, mission: 'M1',
      state: 'aprobado', deps: [], rev: 2, proof: i === 1 ? 'sha:base001' : ''
    });
  }
  db.set('edt_espacios/proj-501/tickets/T-501', {
    id: 'T-501', title: 'Ticket final 501', goal: 'Resolver cierre', mission: 'M9',
    state: 'pendiente', deps: ['T-001'], rev: 1, criteria: ['Criterio 501'],
    reopenReason: 'Ajustar formato', lastDelivery: { notes: 'Intento previo', proof: 'sha:prev' }
  });

  // 20 eventos de otros tickets + 2 eventos de T-501 (uno reemplazado por el otro)
  for (let i = 1; i <= 20; i++) {
    db.set(`edt_espacios/proj-501/eventos/ev-otro-${String(i).padStart(2, '0')}`, {
      ticket: 'T-002', component: 'ticket', event: 'Ruido ' + i, at: '2026-12-14T01:00:00Z'
    });
  }
  db.set('edt_espacios/proj-501/eventos/ev-501-a', {
    ticket: 'T-501', component: 'entrega', revision: 1, actorUid: 'uid-a', actorLabel: 'ASTRA',
    event: 'Entrega inicial', at: '2026-12-14T02:00:00Z'
  });
  db.set('edt_espacios/proj-501/eventos/ev-501-b', {
    ticket: 'T-501', component: 'reapertura', revision: 2, actorUid: 'uid-owner', actorLabel: 'Owner',
    event: 'Reabierto para ajuste', supersedes: 'ev-501-a', at: '2026-12-14T03:00:00Z'
  });

  const h = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });
  const send = async body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', master).update(`${now}.${nonce}.${raw}`).digest('hex');
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig }, rawBody: Buffer.from(raw) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  // 1. siguiente_ticket con compact + includeContext encuentra T-501 más allá del límite de 500
  const rNext = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-501', op: 'siguiente_ticket',
    payload: { claim: false, compact: true, includeContext: true }
  });
  assert.equal(rNext.status, 200);
  assert.equal(rNext.json.board, undefined);
  assert.equal(rNext.json.result.ticket.id, 'T-501');
  assert.equal(rNext.json.result.context.dependencies.length, 1);
  assert.equal(rNext.json.result.context.dependencies[0].id, 'T-001');
  assert.equal(rNext.json.result.context.dependencies[0].proof, 'sha:base001');
  assert.equal(rNext.json.result.context.recentEvents.length, 2);
  assert.equal(rNext.json.result.context.recentEvents[0].activeDecision, false);
  assert.equal(rNext.json.result.context.recentEvents[1].activeDecision, true);
  assert.equal(rNext.json.result.context.lastAttempt.reopenReason, 'Ajustar formato');
  assert.ok(!JSON.stringify(rNext.json).includes('T-250'));

  // 2. contextoTicketEdt desde API autenticada entrega el mismo contexto acotado
  const apiCtx = await ejecutarAccionOwnerEdt({
    db, roots: db.collection('edt_espacios'), uid: 'uid-owner', now: () => new Date(now).toISOString(),
    input: { action: 'contextoTicketEdt', projectId: 'proj-501', ticketId: 'T-501' }
  });
  assert.equal(apiCtx.ok, true);
  assert.equal(apiCtx.ticket.id, 'T-501');
  assert.equal(apiCtx.dependencies.length, 1);
  assert.equal(apiCtx.recentEvents.length, 2);
});
