import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validatePin,
  validatePattern,
  createLocalStore
} from '../../public/edt/v-edt-vivo-1/boveda-local.mjs';

test('GK80 valida PIN (4-8 digitos) y Patron 3x3 (4-9 nodos unicos)', () => {
  assert.equal(validatePin('1234'), true);
  assert.equal(validatePin('048291'), true);
  assert.equal(validatePin('123'), false);
  assert.equal(validatePin('12ab'), false);

  assert.equal(validatePattern([0, 1, 2, 4, 6]), true);
  assert.equal(validatePattern([0, 1, 2]), false);
  assert.equal(validatePattern([0, 1, 1, 2]), false);
  assert.equal(validatePattern([0, 1, 2, 9]), false);
});

test('GK80 guarda PIN con PBKDF2 sin texto plano y aplica enfriamiento tras 5 fallos', async () => {
  const rawStore = new Map();
  const storage = {
    getItem: k => (rawStore.has(k) ? rawStore.get(k) : null),
    setItem: (k, v) => rawStore.set(k, String(v)),
    removeItem: k => rawStore.delete(k)
  };
  const store = createLocalStore({ idb: null, fallbackStorage: storage, iterations: 2000 });

  const setRes = await store.setLock({ kind: 'pin', secret: '4829', alias: 'Zamyr Offline' });
  assert.equal(setRes.ok, true);

  // Nunca debe aparecer el PIN en claro en el almacenamiento
  const serialized = [...rawStore.values()].join('\n');
  assert.ok(!serialized.includes('4829'));

  assert.equal((await store.verifyLock('4829')).ok, true);

  const t0 = 1_700_000_000_000;
  for (let i = 1; i <= 4; i++) {
    const r = await store.verifyLock('0000', t0 + i * 100);
    assert.equal(r.ok, false);
    assert.equal(r.error, 'CLAVE_INCORRECTA');
  }
  const locked = await store.verifyLock('0000', t0 + 500);
  assert.equal(locked.ok, false);
  assert.equal(locked.error, 'BLOQUEADO_TEMPORAL');
  assert.ok(locked.retryAfterMs >= 30000);

  // Incluso con el PIN correcto, bloquea hasta pasar los 30s
  const stillLocked = await store.verifyLock('4829', t0 + 5000);
  assert.equal(stillLocked.ok, false);
  assert.equal(stillLocked.error, 'BLOQUEADO_TEMPORAL');

  // Pasado el enfriamiento, desbloquea y reinicia contador
  const unlocked = await store.verifyLock('4829', t0 + 35000);
  assert.equal(unlocked.ok, true);
});

test('GK80 soporta Patron 3x3 y CRUD completo de proyectos EDT/1 sin internet', async () => {
  const store = createLocalStore({ idb: null, iterations: 2000 });
  await store.setLock({ kind: 'pattern', secret: [0, 3, 6, 7, 8] });
  assert.equal((await store.verifyLock([0, 3, 6, 7, 8])).ok, true);
  assert.equal((await store.verifyLock([0, 1, 2, 5])).ok, false);

  const created = await store.createProject({ activity: 'Contenido', goal: 'Guion offline en finca' });
  assert.equal(created.ok, true);
  assert.equal(created.bundle.project.mailbox.localOnly, true);

  const list = await store.listProjects();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, created.projectId);

  const exported = await store.exportPlan(created.projectId);
  assert.equal(exported.protocol, 'EDT/1');
  assert.equal(exported.tickets.length, 1);

  const imp = await store.importPlan({
    protocol: 'EDT/1',
    type: 'plan',
    projectId: 'camp-01',
    name: 'Campamento Sin Senal',
    tickets: [{ id: 'C-1', title: 'Organizar turnos', state: 'pendiente' }]
  });
  assert.equal(imp.count, 1);
  const loaded = await store.getProject('camp-01');
  assert.equal(loaded.project.name, 'Campamento Sin Senal');
  assert.equal((await store.listProjects()).length, 2);
});
