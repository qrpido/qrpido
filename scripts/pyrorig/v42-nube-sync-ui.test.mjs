import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  planearBorradoProyectoNube,
  eliminarProyectoNube,
  planearSincronizacionCuenta
} from '../../public/pyrorig/connectors/compartido.mjs';
import { conectar, guardarObraNube, listar, listarObras } from '../../public/pyrorig/storage/local.mjs';

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(css|mjs|js|html)$/.test(e.name)) out.push(p);
  }
  return out;
}

test('P1 Borrado en nube: solo dueño, excluye otros módulos y protege archivos compartidos con otra obra', () => {
  const docObj = {
    nombre: 'Obra Desechable QA',
    rev: 3,
    ownerUid: 'uid_owner_1',
    ownerEmail: 'dueno@geokatu.com',
    piezasRef: [
      { path: 'pyrorig/pry_del_1/piezas/aaa' },
      { path: 'pyrorig/pry_del_1/piezas/compartida' },
      { path: 'Directorio/otro_modulo/no_tocar.png' }
    ],
    elenco: [{ vistas: [{ rostro: { vozRef: { path: 'pyrorig/pry_del_1/voces/v1' } } }] }],
    escenas: [{ id: '1' }],
    miembros: { 'colab@gmail.com': { rol: 'editor' } },
    agentes: { ag_1: { nombre: 'Dot' } }
  };
  const otros = [{
    id: 'pry_faro_2',
    data: { piezasRef: [{ path: 'pyrorig/pry_del_1/piezas/compartida' }] }
  }];

  // Rechaza si no es dueño
  assert.throws(() => planearBorradoProyectoNube({
    cloudId: 'pry_del_1', docObjetivo: docObj, uidActual: 'uid_ajeno', otrosDocs: otros
  }), /propietario/i);

  const plan = planearBorradoProyectoNube({
    cloudId: 'pry_del_1', docObjetivo: docObj, uidActual: 'uid_owner_1', otrosDocs: otros
  });
  assert.deepEqual(plan.rutasEliminar.sort(), ['pyrorig/pry_del_1/piezas/aaa', 'pyrorig/pry_del_1/voces/v1']);
  assert.deepEqual(plan.protegidasCompartidas, ['pyrorig/pry_del_1/piezas/compartida']);
  assert.deepEqual(plan.excluidasOtroModulo, ['Directorio/otro_modulo/no_tocar.png']);
  assert.equal(plan.agentes.length, 1);
  assert.equal(plan.colaboradores.length, 1);
});

test('P1 Borrado en nube: operación reanudable si falla a mitad y recibo comprobable tras re-listar', async () => {
  const docs = new Map([
    ['pry_temp_99', {
      nombre: 'Prueba Temporal', rev: 2, ownerUid: 'uid_1', ownerEmail: 'u@test.com',
      piezasRef: [{ path: 'pyrorig/pry_temp_99/piezas/p1' }, { path: 'pyrorig/pry_temp_99/piezas/p2' }],
      elenco: [], escenas: [], miembros: {}, agentes: { ag1: { nombre: 'Bot' } }
    }],
    ['pry_faro_ok', {
      nombre: 'FARO / 07', rev: 2, ownerUid: 'uid_1', ownerEmail: 'u@test.com',
      piezasRef: [{ path: 'pyrorig/pry_faro_ok/piezas/f1' }], elenco: [], escenas: []
    }]
  ]);
  const storageFiles = new Set(['pyrorig/pry_temp_99/piezas/p1', 'pyrorig/pry_temp_99/piezas/p2', 'pyrorig/pry_faro_ok/piezas/f1']);
  let falloSimulado = true;
  const revocados = [];

  const deps = {
    stCtx: {
      db: {}, storage: {},
      auth: { currentUser: { uid: 'uid_1', email: 'u@test.com' } },
      fsMod: {
        doc: (_, __, id) => ({ id }),
        collection: () => ({}),
        where: () => ({}),
        limit: () => ({}),
        query: () => ({}),
        getDoc: async r => ({ exists: () => docs.has(r.id), id: r.id, data: () => docs.get(r.id) }),
        getDocs: async () => ({ forEach: fn => { for (const [id, data] of docs) fn({ id, data: () => data }); } }),
        deleteDoc: async r => { docs.delete(r.id); }
      },
      stMod: {
        ref: (_, path) => ({ path }),
        deleteObject: async r => {
          if (r.path.endsWith('/p2') && falloSimulado) {
            falloSimulado = false;
            const e = Error('red cortada'); e.code = 'storage/retry-limit-exceeded'; throw e;
          }
          if (!storageFiles.has(r.path)) {
            const e = Error('no existe'); e.code = 'storage/object-not-found'; throw e;
          }
          storageFiles.delete(r.path);
        }
      }
    },
    listarRutas: async () => [],
    revocarAgente: async aid => { revocados.push(aid); },
    listarPost: async () => ({ proyectos: [...docs.keys()].map(id => ({ id })) })
  };

  // Intento 1: borra p1, falla en p2 -> el doc de Firestore sigue vivo para permitir reanudar
  await assert.rejects(() => eliminarProyectoNube('pry_temp_99', { deps }), /Limpieza interrumpida/);
  assert.equal(docs.has('pry_temp_99'), true, 'No debe borrar el doc en Firestore si falló Storage');
  assert.equal(storageFiles.has('pyrorig/pry_temp_99/piezas/p1'), false);
  assert.equal(storageFiles.has('pyrorig/pry_temp_99/piezas/p2'), true);

  // Intento 2 (reanudación): ignora object-not-found en p1, borra p2, borra doc y verifica ausencia al re-listar
  const recibo = await eliminarProyectoNube('pry_temp_99', { deps });
  assert.equal(recibo.eliminado, true);
  assert.equal(recibo.verificadoAusente, true);
  assert.equal(recibo.archivosYaAusentes, 1);
  assert.equal(recibo.archivosEliminados, 1);
  assert.equal(recibo.restantes, 1);
  assert.equal(docs.has('pry_faro_ok'), true, 'Las obras previas deben quedar intactas');
  assert.equal(storageFiles.has('pyrorig/pry_faro_ok/piezas/f1'), true);
  assert.ok(revocados.includes('ag1'));
});

test('P1 Sync dos sesiones: hidratación en BD vacía, preservación de montaje/flexiones y cero pérdida tras recarga', async () => {
  const dbs = new Map();
  const prevIDB = globalThis.indexedDB;
  const prevRange = globalThis.IDBKeyRange;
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
                  getAll: r => run(() => [...m].filter(([k2]) => !r || (k2 >= r.lo && k2 <= r.hi)).map(x => x[1]))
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
    const dbName = 'pyrorig-sync-v42-test';
    const db1 = await conectar(dbName);
    const pieza = { sha: 'a'.repeat(64), clave: 'a'.repeat(64), nombre: 'brazo.png', w: 64, h: 64 };
    const obraRev1 = {
      id: 'nube_pry_sync', nombre: 'FARO QA', idea: 'Guion v1', version: 1, creada: 1000, rev: 0,
      elenco: [{ id: '1'.repeat(32), nombre: 'FARO', vistas: [{ k: 'frente', montaje: { activo: true, flexiones: { pierna_1_tobillo: 1 }, marcas: [{ f: 10, tipo: 'impulso' }] } }] }],
      escenas: [], nube: { id: 'pry_sync', rev: 1, actualizadoEn: 1000 }
    };
    const g1 = await guardarObraNube(db1, obraRev1, [pieza]);
    assert.equal((await listar(db1, g1.id)).length, 1);

    // Sesión 2 sube rev 2 -> planearSincronizacionCuenta detecta actualización sin duplicar obra
    const plan = planearSincronizacionCuenta({
      remotos: [{ id: 'pry_sync', nombre: 'FARO QA', rev: 2, actualizadoEn: 2000 }],
      locales: await listarObras(db1)
    });
    assert.equal(plan.length, 1);
    assert.equal(plan[0].accion, 'actualizar');

    // Guardar rev 2 y simular recarga (reabrir BD)
    const g2 = await guardarObraNube(db1, { ...g1, idea: 'Guion v2', nube: { id: 'pry_sync', rev: 2, actualizadoEn: 2000 } }, [pieza]);
    db1.close();
    const dbRecarga = await conectar(dbName);
    const trasRecarga = await listarObras(dbRecarga);
    assert.equal(trasRecarga.length, 1);
    assert.equal(trasRecarga[0].idea, 'Guion v2');
    assert.equal(trasRecarga[0].elenco[0].vistas[0].montaje.flexiones.pierna_1_tobillo, 1);
    assert.equal((await listar(dbRecarga, g2.id)).length, 1);
    dbRecarga.close();
  } finally {
    globalThis.indexedDB = prevIDB;
    globalThis.IDBKeyRange = prevRange;
  }
});

test('P2 Pulido UI: cero referencias a Georgia y programación segura de intersticial fuera de modales/diagnóstico', () => {
  const archivos = [...walk('public/pyrorig'), 'public/pyrorig.html'];
  const hallazgos = [];
  for (const p of archivos) {
    if (/tests?\//.test(p)) continue;
    const src = fs.readFileSync(p, 'utf8');
    if (/georgia/i.test(src)) hallazgos.push(p);
  }
  assert.deepEqual(hallazgos, [], 'Quedó Georgia en: ' + hallazgos.join(', '));

  const appSrc = fs.readFileSync('public/pyrorig/app.mjs', 'utf8');
  assert.match(appSrc, /programarIntersticialSeguro/);
  assert.match(appSrc, /dialog\[open\]/);
});
