import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';
import { buildBoundedTicketContext } from '../../functions-edt/server/contexto-ticket.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

function memDb() {
  const s = new Map();
  const doc = p => ({
    id: p.split('/').pop(), path: p,
    collection: n => col(p + '/' + n),
    async get() { const d = s.get(p); return { id: this.id, exists: d !== undefined, data: () => d ? structuredClone(d) : undefined }; }
  });
  const col = pre => {
    const q = (fn = null, lim = 500) => ({
      where: (f, _op, v) => q(d => (!fn || fn(d)) && d[f] === v, lim),
      orderBy: () => q(fn, lim), startAfter: () => q(fn, lim), limit: n => q(fn, n),
      async get() {
        const docs = [...s.entries()]
          .filter(([k]) => k.startsWith(pre + '/') && !k.slice(pre.length + 1).includes('/'))
          .map(([k, v]) => ({ id: k.split('/').pop(), exists: true, data: () => structuredClone(v) }))
          .filter(d => !fn || fn(d.data())).sort((a, b) => a.id.localeCompare(b.id));
        return { docs: docs.slice(0, lim) };
      }
    });
    return { doc: id => doc(pre + '/' + id), ...q() };
  };
  return {
    store: s,
    db: {
      collection: n => col(n),
      async runTransaction(fn) {
        return fn({
          get: r => r.get(),
          create: (r, d) => { if (s.has(r.path)) throw new Error('EXISTS'); s.set(r.path, structuredClone(d)); },
          set: (r, d) => s.set(r.path, structuredClone(d)),
          update: (r, p) => s.set(r.path, { ...(s.get(r.path) || {}), ...structuredClone(p) }),
          delete: r => s.delete(r.path)
        });
      }
    }
  };
}

test('proyectarRiel y contexto-ticket conservan meta disperso y retrocompatibilidad', async () => {
  const narr = {
    id: 'L2-C01-E01', title: 'Clara detecta deriva', goal: 'Paralaje', mission: 'Libro 2', state: 'pendiente',
    ticketType: 'narrativo',
    meta: {
      reloj_utc: 'Día 01 · 02:14 UTC', hilo_narrativo: 'Clara / Santa Clara', pov: 'PER-05',
      canon_refs: { tec: ['TEC-08'], pistas_siembra: ['PIS-09'] },
      capa_narrativa: { percepcion_lector: 'Limpio', realidad_oculta: 'Soldado en HBM-04' },
      tension: 8, estado_canon: 'paralaje_l1'
    }
  };
  const leg = { id: 'GK-01', title: 'Legado', goal: '', mission: 'General', state: 'pendiente' };
  const riel = proyectarRiel([narr, leg], [], 'u1');
  assert.equal(riel.tickets[0].ticketType, 'narrativo');
  assert.equal(riel.tickets[0].meta.estado_canon, 'paralaje_l1');
  assert.equal('ticketType' in riel.tickets[1], false);
  const { db, store } = memDb();
  store.set('proyectos/p1/tickets/L2-C01-E01', narr);
  store.set('proyectos/p1/tickets/GK-01', leg);
  const ctx = await buildBoundedTicketContext(db.collection('proyectos').doc('p1'), 'L2-C01-E01');
  assert.equal(ctx.ticket.ticketType, 'narrativo');
  assert.ok(ctx.ticket.metaCrossRefs.includes('ref_tec:tec-08'));
  assert.match(ctx.ticket.metaSummary.join('\n'), /realidad_oculta: Soldado en HBM-04/);
  const ctxLeg = await buildBoundedTicketContext(db.collection('proyectos').doc('p1'), 'GK-01');
  assert.equal('meta' in ctxLeg.ticket, false);
});

test('acciones-edt: crear, editar, lote y exportar validan y conservan ticketType + meta', async () => {
  const { db, store } = memDb();
  const pid = 'alta-1111222233334444';
  store.set('proyectos/' + pid, { schema: 1, ownerUid: 'u1', name: 'Cruzando la frontera', goal: 'Trilogia' });
  const base = {
    db, roots: db.collection('proyectos'), uid: 'u1', now: () => '2026-12-17T04:00:00.000Z',
    digest: x => crypto.createHash('sha256').update(String(x)).digest('hex'), stable: v => JSON.stringify(v)
  };
  await ejecutarAccionOwnerEdt({ ...base, input: { action: 'crearTicketEdt', projectId: pid, ticket: {
    id: 'L2-01', title: 'Escena 1', mission: 'Libro 2', ticketType: 'narrativo',
    meta: { reloj_utc: 'Día 01 · 02:14 UTC', tension: 7, estado_canon: 'paralaje_l1', reloj_local: '' }
  } } });
  await ejecutarAccionOwnerEdt({ ...base, input: { action: 'actualizarTicketEdt', projectId: pid, ticketId: 'L2-01',
    patch: { meta: { reloj_utc: 'Día 01 · 02:14 UTC', tension: 9, estado_canon: 'avance_l2' } }
  } });
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({ ...base, input: { action: 'actualizarTicketEdt', projectId: pid, ticketId: 'L2-01', patch: { meta: { tension: 15 } } } }),
    e => /META_TENSION_INVALIDA/.test(String(e?.message || e?.error || e))
  );
  await ejecutarAccionOwnerEdt({ ...base, input: { action: 'importarLoteEdt', projectId: pid, onDuplicate: 'update', tickets: [
    { id: 'L2-02', title: 'Promo Short', mission: 'Marketing', ticketType: 'redes', meta: { plataformas: ['tiktok', 'youtube'], gancho_3s: 'La Luna no fallo sola' } },
    { id: 'LEG-01', title: 'Sin tipo', mission: 'General' }
  ] } });
  const exp = await ejecutarAccionOwnerEdt({ ...base, input: { action: 'exportarProyectoEdt', projectId: pid } });
  const by = Object.fromEntries(exp.plan.tickets.map(t => [t.id, t]));
  assert.equal(by['L2-01'].ticketType, 'narrativo');
  assert.equal(by['L2-01'].meta.tension, 9);
  assert.equal('reloj_local' in by['L2-01'].meta, false);
  assert.equal(by['L2-02'].ticketType, 'redes');
  assert.equal('ticketType' in by['LEG-01'], false);
});
