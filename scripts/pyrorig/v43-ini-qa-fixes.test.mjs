import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { crearMontaje, poseEn } from '../../public/pyrorig/factory/articulado.mjs';
import { espejarFlexionTramo } from '../../public/pyrorig/factory/anatomia.mjs';
import { conectar, guardarObraNube, listar, listarObras, eliminarObraLocal } from '../../public/pyrorig/storage/local.mjs';

const sha = c => c.repeat(64);

test('P1 #2: Espejar flexión bloquea guardado silencioso con límites estrechos (5°-15° y 60°-70°) y auto-invierte desde Auto', () => {
  for (const [lo, hi, angIni] of [[5, 15, 5], [60, 70, 65]]) {
    const m = crearMontaje({ brazos: 4, piernas: 2, cabezas: 1 });
    m.huesos[0].pieza = sha('a');
    const codo = m.huesos.find(b => b.id === 'brazo_1_codo');
    const hombro = m.huesos.find(b => b.id === 'brazo_1_hombro');
    codo.min = lo; codo.max = hi;
    hombro.claves = [{ f: 0, a: 15 }];
    codo.claves = [{ f: 0, a: angIni }];
    const clAntes = structuredClone(codo.claves);

    // Con sentido=0 (Auto) debe detectar la rama actual y pedir la opuesta -> incompatible con [lo, hi]
    const prev = espejarFlexionTramo(m, 1000, 1600, 'brazo_1_muneca', { sentido: 0, alcance: 'cuadro', cuadro: 0, soloPrevia: true });
    assert.equal(prev.ok, false);
    assert.equal(prev.bloqueado, true);
    assert.equal(prev.incompatibles.length, 1);

    const ap = espejarFlexionTramo(m, 1000, 1600, 'brazo_1_muneca', { sentido: 0, alcance: 'cuadro', cuadro: 0, soloPrevia: false });
    assert.equal(ap.ok, false);
    assert.equal(ap.bloqueado, true);
    assert.deepEqual(codo.claves, clAntes, 'No debe guardar silenciosamente si hay incompatibilidad');
    assert.equal(m.flexiones, undefined, 'No debe persistir m.flexiones tras fallo incompatible');
  }
});

test('P2 #10: eliminarObraLocal borra obra, piezas y respaldo atómicamente sin afectar otras obras locales', async () => {
  const dbs = new Map();
  const prevIDB = globalThis.indexedDB, prevRange = globalThis.IDBKeyRange;
  globalThis.IDBKeyRange = { bound: (lo, hi) => ({ lo, hi }) };
  globalThis.indexedDB = {
    open(n) {
      const req = {
        result: {
          objectStoreNames: { contains: k => dbs.get(n)?.has(k) },
          createObjectStore: k => dbs.get(n).set(k, new Map()),
          close() {},
          transaction() {
            let data = structuredClone(dbs.get(n)), pending = 0, stop = false;
            function run(f) {
              pending++;
              const r = {};
              queueMicrotask(() => {
                if (stop) return;
                r.result = structuredClone(f()); r.onsuccess?.();
                if (!--pending && !stop) { dbs.set(n, data); t.oncomplete?.(); }
              });
              return r;
            }
            const t = {
              abort() { stop = true; t.onabort?.(); },
              objectStore: k => {
                const m = data.get(k);
                return {
                  delete: i => run(() => m.delete(i)),
                  add: (o, i) => run(() => { assert(!m.has(i)); m.set(i, o); }),
                  put: (o, i) => run(() => m.set(i, o)),
                  get: i => run(() => m.get(i)),
                  getAll: r => run(() => [...m].filter(([k2]) => !r || (k2 >= r.lo && k2 <= r.hi)).map(x => x[1])),
                  getAllKeys: r => run(() => [...m.keys()].filter(k2 => !r || (k2 >= r.lo && k2 <= r.hi)))
                };
              }
            };
            return t;
          }
        }
      };
      queueMicrotask(() => { if (!dbs.has(n)) { dbs.set(n, new Map()); req.onupgradeneeded(); } req.onsuccess(); });
      return req;
    }
  };
  try {
    const db = await conectar('pyrorig-v43-del-local');
    const p1 = { sha: sha('1'), clave: sha('1'), nombre: 'a.png', w: 64, h: 64 };
    const p2 = { sha: sha('2'), clave: sha('2'), nombre: 'b.png', w: 64, h: 64 };
    await guardarObraNube(db, { id: 'qa_ini_local', nombre: 'QA_INI_LOCAL', idea: '', version: 1, creada: 100, rev: 0, elenco: [], escenas: [] }, [p1]);
    await guardarObraNube(db, { id: 'piloto_ok', nombre: 'Piloto', idea: '', version: 1, creada: 200, rev: 0, elenco: [], escenas: [] }, [p2]);
    assert.equal((await listarObras(db)).length, 2);

    const res = await eliminarObraLocal(db, 'qa_ini_local');
    assert.equal(res.lista.length, 1);
    assert.equal(res.lista[0].id, 'piloto_ok');
    assert.equal((await listar(db, 'qa_ini_local')).length, 0);
    assert.equal((await listar(db, 'piloto_ok')).length, 1);
    db.close();
  } finally {
    globalThis.indexedDB = prevIDB;
    globalThis.IDBKeyRange = prevRange;
  }
});

test('P1 #1, #3, #4, #5 y P2 #6-#9: contratos de UI verificados en los módulos v43', () => {
  const ua = fs.readFileSync('public/pyrorig/ui/articulado.mjs', 'utf8');
  assert.match(ua, /oculto-submodal/);
  assert.match(ua, /Supervisor 2D/);
  assert.match(ua, /res\.respaldoFlex/);

  const ur = fs.readFileSync('public/pyrorig/ui/rostro.mjs', 'utf8');
  assert.match(ur, /canalesAvanzados/);
  assert.match(ur, /boca_interior/);
  assert.match(ur, /boca_lengua/);
  assert.match(ur, /boca_dientes/);

  const uact = fs.readFileSync('public/pyrorig/ui/actuacion.mjs', 'utf8');
  assert.match(uact, /v\.rostro\.zonas/);

  const ucmp = fs.readFileSync('public/pyrorig/ui/compartir.mjs', 'utf8');
  assert.match(ucmp, /usuarioActualNube/);
  assert.match(ucmp, /Seguir en modo local/);
  assert.match(ucmp, /setTimeout\(\(\)=>ok\(null\),1500\)/);
  const reSrc = fs.readFileSync('public/pyrorig/render/escenas.mjs', 'utf8');
  assert.match(reSrc, /h\*\.68\/im\.h/);

  const ue = fs.readFileSync('public/pyrorig/ui/escenas.mjs', 'utf8');
  assert.match(ue, /abrirMenuInteracciones/);
  assert.match(ue, /fpsBadge/);
  assert.match(ue, /cursor\.max=Number\(e\.duracion\)\|\|6;cursor\.value='0'/);

  const app = fs.readFileSync('public/pyrorig/app.mjs', 'utf8');
  assert.match(app, /abrirModalBorrarLocal/);
  assert.doesNotMatch(app, /window\.confirm/);
});
