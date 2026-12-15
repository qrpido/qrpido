import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';
import { findLinkedTickets } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function makeFakeDb(seed = {}) {
  const store = new Map(Object.entries(seed).map(([k, v]) => [k, structuredClone(v)]));
  const makeDocRef = (path) => ({
    id: path.split('/').pop(),
    path,
    collection: (sub) => makeColRef(`${path}/${sub}`),
    async get() {
      const has = store.has(path);
      return { exists: has, id: path.split('/').pop(), data: () => has ? structuredClone(store.get(path)) : undefined };
    }
  });
  const makeColRef = (path) => ({
    doc: (id) => makeDocRef(`${path}/${id}`),
    async get() {
      const prefix = path + '/';
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          docs.push({ id: k.slice(prefix.length), exists: true, data: () => structuredClone(v) });
        }
      }
      return { docs };
    }
  });
  return {
    store,
    collection: (name) => makeColRef(name),
    async runTransaction(fn) {
      const staged = new Map(store);
      const tx = {
        async get(ref) {
          const has = staged.has(ref.path);
          return { exists: has, id: ref.id, data: () => has ? structuredClone(staged.get(ref.path)) : undefined };
        },
        create(ref, data) {
          if (staged.has(ref.path)) throw new Error('ALREADY_EXISTS:' + ref.path);
          staged.set(ref.path, structuredClone(data));
        },
        update(ref, patch) {
          const cur = staged.get(ref.path);
          if (!cur) throw new Error('NOT_FOUND:' + ref.path);
          staged.set(ref.path, { ...cur, ...structuredClone(patch) });
        },
        delete(ref) { staged.delete(ref.path); }
      };
      const out = await fn(tx);
      store.clear();
      for (const [k, v] of staged.entries()) store.set(k, v);
      return out;
    }
  };
}

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const stable = (v) => JSON.stringify(v);

test('GK-36: guarda ticket + módulo + criterios + vínculos en 1 acción atómica, resiste reintento y fallo parcial, y resuelve consulta inversa tras recargar', async () => {
  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const uid = 'uid-owner-1';
  const db = makeFakeDb({
    [`edt_espacios/${pid}`]: { ownerUid: uid, memberUids: [], name: 'PyroRig', goal: 'Demo', schema: 1, revision: 1 }
  });
  const roots = db.collection('edt_espacios');
  const ctx = { db, roots, uid, now: () => '2026-12-14T17:30:00.000Z', digest, stable, env: {} };

  const points = [
    {
      id: 'pt_fab03_cuello',
      selector: 'iframe#frame-fabrica → canvas#rig-vera',
      path: '/piro-shell',
      view: 'vera-45deg',
      componentId: 'vera-cuello-45',
      label: 'Lienzo Vera 45°',
      note: 'Hueco visible en el cuello al rotar a 45°',
      frameChain: ['iframe#frame-fabrica'],
      region: false,
      regionRect: { x: 0.4, y: 0.3, w: 0.2, h: 0.15, canvasWidth: 1024, canvasHeight: 1024, scaleX: 0.5, scaleY: 0.5, view: 'vera-45deg', clipped: false }
    },
    {
      id: 'pt_fab01_contador',
      selector: 'iframe#frame-fabrica → span#lbl-presupuesto-in',
      path: '/piro-shell',
      view: 'fabrica',
      componentId: '',
      label: 'Presupuesto',
      note: 'Verificar actualización de presupuesto',
      frameChain: ['iframe#frame-fabrica'],
      region: false
    }
  ];

  // 1) Fallo parcial por punto inválido: no debe crear ticket ni vínculos ni eventos
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...ctx,
      input: {
        action: 'crearTicketEdt',
        projectId: pid,
        requestId: 'req_fallo_parcial_01',
        ticket: {
          id: 'FAB-03',
          title: 'Corregir cuello Vera 45°',
          mission: '02 · Ticket y evidencia',
          criteria: ['Cerrar hueco del cuello', 'Sin recorte al rotar'],
          refs: ['GK-35'],
          visualLinks: [points[0], { selector: '' }]
        }
      }
    }),
    err => err.code === 'VINCULO_INVALIDO'
  );
  assert.equal(db.store.has(`edt_espacios/${pid}/tickets/FAB-03`), false, 'Fallo parcial no deja ticket');
  assert.equal(db.store.has(`edt_espacios/${pid}/solicitudes_ticket/req_fallo_parcial_01`), false, 'Fallo parcial no deja recibo');

  // 2) Creación atómica válida con requestId
  const payload = {
    action: 'crearTicketEdt',
    projectId: pid,
    requestId: 'req_fab03_atomico_01',
    ticket: {
      id: 'FAB-03',
      title: 'Corregir cuello Vera 45°',
      goal: 'Ajustar unión cuello/torso en 45°',
      mission: '02 · Ticket y evidencia',
      criteria: ['Cerrar hueco del cuello', 'Sin recorte al rotar'],
      deps: ['GK-35'],
      refs: ['GK-34', 'GK-35'],
      visualLinks: points
    }
  };
  const r1 = await ejecutarAccionOwnerEdt({ ...ctx, input: payload });
  assert.equal(r1.ok, true);
  assert.equal(r1.ticketId, 'FAB-03');
  assert.equal(r1.linksCount, 2);
  assert.deepEqual(r1.refs, ['GK-34', 'GK-35']);

  const eventsAfterFirst = [...db.store.keys()].filter(k => k.includes('/eventos/'));
  assert.equal(eventsAfterFirst.length, 1);

  // 3) Reintento idempotente con el mismo requestId -> no duplica ticket ni eventos
  const r2 = await ejecutarAccionOwnerEdt({ ...ctx, input: payload });
  assert.equal(r2.ok, true);
  assert.equal(r2.ticketId, 'FAB-03');
  assert.equal(r2.idempotentReplay, true);
  const eventsAfterRetry = [...db.store.keys()].filter(k => k.includes('/eventos/'));
  assert.equal(eventsAfterRetry.length, 1, 'Reintento no duplica eventos');

  // 4) Reintento con mismo requestId pero contenido distinto -> rechazo 409
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...ctx,
      input: { ...payload, ticket: { ...payload.ticket, title: 'Otro título distinto' } }
    }),
    err => err.code === 'SOLICITUD_CONFLICTO' && err.status === 409
  );

  // 5) Recarga (proyectarRiel) conserva módulo, criterios, refs y visualLinks; consulta inversa encuentra FAB-03 en ambos puntos sin vincular a mano
  const ticketDocs = (await roots.doc(pid).collection('tickets').get()).docs.map(d => d.data());
  const eventDocs = (await roots.doc(pid).collection('eventos').get()).docs.map(d => ({ docId: d.id, event: d.data() }));
  const reopened = proyectarRiel(ticketDocs, eventDocs, uid, null);

  assert.equal(reopened.tickets.length, 1);
  assert.equal(reopened.tickets[0].mission, '02 · Ticket y evidencia');
  assert.deepEqual(reopened.tickets[0].criteria, ['Cerrar hueco del cuello', 'Sin recorte al rotar']);
  assert.deepEqual(reopened.tickets[0].refs, ['GK-34', 'GK-35']);
  assert.equal(reopened.tickets[0].visualLinks.length, 2);

  const hitCuello = findLinkedTickets(reopened.tickets, {
    selector: 'canvas#rig-vera',
    path: '/piro-shell',
    componentId: 'vera-cuello-45',
    frameChain: ['iframe#frame-fabrica']
  });
  assert.equal(hitCuello.exact.length, 1);
  assert.equal(hitCuello.exact[0].id, 'FAB-03');

  const hitContador = findLinkedTickets(reopened.tickets, {
    selector: 'span#lbl-presupuesto-in',
    path: '/piro-shell',
    componentId: '',
    frameChain: ['iframe#frame-fabrica']
  });
  assert.equal(hitContador.exact.length, 1);
  assert.equal(hitContador.exact[0].id, 'FAB-03');
});
