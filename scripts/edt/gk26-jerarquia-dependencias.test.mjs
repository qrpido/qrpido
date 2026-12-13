import test from 'node:test';
import assert from 'node:assert/strict';
import { buildModuleTree, computeDependencyStatus, detectCycle, parseModulePath } from '../../public/edt/v-edt-vivo-1/hierarchy.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

test('GK-26: jerarquía plegable por módulos con % independiente y estado Disponible/Bloqueada', () => {
  assert.deepEqual(parseModulePath('Ingeniería / Locomoción'), ['Ingeniería', 'Locomoción']);
  assert.deepEqual(parseModulePath('Producción > La entrevista > Guion'), ['Producción', 'La entrevista', 'Guion']);
  assert.deepEqual(parseModulePath(''), ['General']);

  const tickets = [
    { id: 'R15', title: 'Transferencia de peso', mission: 'Ingeniería / Locomoción', state: 'pendiente', deps: [] },
    { id: 'R16A', title: 'Movimiento secundario', mission: 'Ingeniería / Locomoción', state: 'pendiente', deps: ['R15'] },
    { id: 'R16B', title: 'Inercia de capas', mission: 'Ingeniería / Locomoción', state: 'pendiente', deps: ['R16A'] },
    { id: 'F01', title: 'Rig base', mission: 'Ingeniería / Fábrica', state: 'aprobado', deps: [] },
    { id: 'P01', title: 'Guion entrevista', mission: 'Producción / La entrevista / Guion', state: 'pendiente', deps: [] },
    { id: 'P02', title: 'Animación escena 1', mission: 'Producción / La entrevista / Animación', state: 'pendiente', deps: ['R15', 'P01'] }
  ];

  // Estado inicial: R15 y P01 disponibles; R16A, R16B y P02 bloqueadas por deps
  const d1 = computeDependencyStatus(tickets);
  assert.equal(d1.get('R15').autoStatus, 'disponible');
  assert.equal(d1.get('R15').isAvailable, true);
  assert.deepEqual(d1.get('R15').unblocks.sort(), ['P02', 'R16A']);
  assert.equal(d1.get('R16A').autoStatus, 'bloqueado_deps');
  assert.equal(d1.get('R16A').isDepBlocked, true);
  assert.deepEqual(d1.get('R16A').unmetDeps, ['R15']);
  assert.equal(d1.get('R16B').autoStatus, 'bloqueado_deps');
  assert.equal(d1.get('P01').autoStatus, 'disponible');
  assert.deepEqual(d1.get('P02').unmetDeps, ['R15', 'P01']);

  // Árbol con porcentajes independientes: Ingeniería tiene 1 aprobada de 4 (25%), Fábrica 1/1 (100%), Locomoción 0/3 (0%)
  const tree = buildModuleTree(tickets, d1);
  assert.equal(tree.length, 2);
  const ing = tree.find(n => n.name === 'Ingeniería');
  assert.equal(ing.stats.total, 4);
  assert.equal(ing.stats.approved, 1);
  assert.equal(ing.stats.pct, 25);
  assert.equal(ing.children.find(c => c.name === 'Fábrica').stats.pct, 100);
  assert.equal(ing.children.find(c => c.name === 'Locomoción').stats.pct, 0);

  // Al aprobar R15, R16A pasa automáticamente a Disponible; R16B y P02 siguen bloqueadas
  tickets[0].state = 'aprobado';
  const d2 = computeDependencyStatus(tickets);
  assert.equal(d2.get('R16A').autoStatus, 'disponible');
  assert.equal(d2.get('R16A').isAvailable, true);
  assert.equal(d2.get('R16B').autoStatus, 'bloqueado_deps');
  assert.deepEqual(d2.get('P02').unmetDeps, ['P01']);

  // Detección de ciclos
  assert.equal(detectCycle(tickets, 'R15', ['R15']), true);
  assert.equal(detectCycle(tickets, 'R15', ['R16B']), true);
  assert.equal(detectCycle(tickets, 'P02', ['F01']), false);
});

test('GK-26: actualizarTicketEdt persiste mission y deps deduplicadas sin autorreferencia', async () => {
  const store = new Map();
  store.set('edt_espacios/proj-pyro', { schema: 1, ownerUid: 'u1', name: 'PYRORIG' });
  store.set('edt_espacios/proj-pyro/tickets/R16A', { id: 'R16A', title: 'Secundario', mission: 'General', state: 'pendiente', rev: 1, deps: [] });
  const ref = parts => ({ _k: parts.join('/'), collection: n => ({ doc: id => ref([...parts, n, id]) }) });
  const db = {
    collection: n => ({ doc: id => ref([n, id]) }),
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
  const r = await ejecutarAccionOwnerEdt({
    db, roots: db.collection('edt_espacios'), uid: 'u1', now: () => '2026-12-13T16:10:00Z',
    input: { action: 'actualizarTicketEdt', projectId: 'proj-pyro', ticketId: 'R16A', patch: { mission: 'Ingeniería / Locomoción', deps: ['R15', 'R15', 'R16A'], state: 'en_curso' } }
  });
  assert.equal(r.ok, true);
  assert.equal(r.state, 'activo');
  const saved = store.get('edt_espacios/proj-pyro/tickets/R16A');
  assert.equal(saved.mission, 'Ingeniería / Locomoción');
  assert.deepEqual(saved.deps, ['R15']);
});
