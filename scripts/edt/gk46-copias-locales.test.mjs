import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cacheKeyForProjects,
  cacheKeyForProject,
  saveScopedCache,
  readScopedCache,
  clearAccountCache,
  clearLegacyUnscopedCache
} from '../../public/edt/v-edt-vivo-1/cache-local.mjs';

function makeMemoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key(i) { return [...map.keys()][i] ?? null; },
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(String(k)); },
    keys() { return [...map.keys()]; }
  };
}

test('GK-46: separa copias locales por cuenta (uid) y proyecto (projectId) sin colisiones ni fugas', () => {
  const st = makeMemoryStorage();
  st.setItem('edt_theme', 'dark');
  st.setItem('edt_map_mode', 'gamified');
  st.setItem('edt_cache_projects', JSON.stringify([{ id: 'LEGACY' }]));
  st.setItem('edt_cache_proj_p1', JSON.stringify({ project: { id: 'p1', name: 'Viejo' } }));

  const uidA = 'uid-cuenta-A';
  const uidB = 'uid-cuenta-B';

  // Cuenta A guarda lista de proyectos y dos proyectos distintos (p1 y p2)
  assert.equal(saveScopedCache(st, cacheKeyForProjects(uidA), [{ id: 'p1' }, { id: 'p2' }], { uid: uidA }), true);
  assert.equal(saveScopedCache(st, cacheKeyForProject(uidA, 'p1'), { project: { id: 'p1', name: 'Alfa' }, tickets: [{ id: 'A-1' }] }, { uid: uidA, projectId: 'p1' }), true);
  assert.equal(saveScopedCache(st, cacheKeyForProject(uidA, 'p2'), { project: { id: 'p2', name: 'Beta' }, tickets: [{ id: 'B-1' }] }, { uid: uidA, projectId: 'p2' }), true);

  // Cuenta A lee cada proyecto sin colisión
  assert.equal(readScopedCache(st, cacheKeyForProject(uidA, 'p1'), { expectedUid: uidA, expectedProjectId: 'p1' }).project.name, 'Alfa');
  assert.equal(readScopedCache(st, cacheKeyForProject(uidA, 'p2'), { expectedUid: uidA, expectedProjectId: 'p2' }).project.name, 'Beta');

  // Cuenta B NO puede leer la caché de Cuenta A ni siquiera pasando la clave de A
  assert.equal(readScopedCache(st, cacheKeyForProjects(uidB), { expectedUid: uidB }), null);
  assert.equal(readScopedCache(st, cacheKeyForProject(uidB, 'p1'), { expectedUid: uidB, expectedProjectId: 'p1' }), null);
  assert.equal(readScopedCache(st, cacheKeyForProject(uidA, 'p1'), { expectedUid: uidB, expectedProjectId: 'p1' }), null);

  // Clave heredada sin espacio de nombres es rechazada y purgada
  assert.equal(readScopedCache(st, 'edt_cache_proj_p1', { expectedUid: uidA, expectedProjectId: 'p1' }), null);
  const purgedLegacy = clearLegacyUnscopedCache(st);
  assert.equal(purgedLegacy, 2);
  assert.equal(st.getItem('edt_cache_projects'), null);
  assert.equal(st.getItem('edt_cache_proj_p1'), null);

  // Cuenta B guarda su propia versión de p1 sin pisar la de Cuenta A
  assert.equal(saveScopedCache(st, cacheKeyForProject(uidB, 'p1'), { project: { id: 'p1', name: 'Solo B' } }, { uid: uidB, projectId: 'p1' }), true);
  assert.equal(readScopedCache(st, cacheKeyForProject(uidA, 'p1'), { expectedUid: uidA, expectedProjectId: 'p1' }).project.name, 'Alfa');
  assert.equal(readScopedCache(st, cacheKeyForProject(uidB, 'p1'), { expectedUid: uidB, expectedProjectId: 'p1' }).project.name, 'Solo B');

  // Cerrar sesión de Cuenta A limpia solo las copias de A y preserva preferencias UI y caché de B
  clearAccountCache(st, uidA);
  assert.equal(readScopedCache(st, cacheKeyForProjects(uidA), { expectedUid: uidA }), null);
  assert.equal(readScopedCache(st, cacheKeyForProject(uidA, 'p1'), { expectedUid: uidA, expectedProjectId: 'p1' }), null);
  assert.equal(readScopedCache(st, cacheKeyForProject(uidB, 'p1'), { expectedUid: uidB, expectedProjectId: 'p1' }).project.name, 'Solo B');
  assert.equal(st.getItem('edt_theme'), 'dark');
  assert.equal(st.getItem('edt_map_mode'), 'gamified');
});
