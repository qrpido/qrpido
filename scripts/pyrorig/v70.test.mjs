import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { evaluarPersonaje } from '../../public/pyrorig/factory/progreso.mjs';
import { clasificarNombrePieza, autoVincularPersonaje } from '../../public/pyrorig/factory/autovincular.mjs';
import { revisarCara, canales, canalesAvanzados } from '../../public/pyrorig/factory/rostro.mjs';
import { validarMontaje } from '../../public/pyrorig/factory/articulado.mjs';
import { vincular } from '../../public/pyrorig/factory/geometria.mjs';
import { pivotes } from '../../public/pyrorig/factory/catalogo.mjs';
import { conectar, abrir, agregarOReemplazarPorNombre, listar } from '../../public/pyrorig/storage/local.mjs';
import { obra } from '../../public/pyrorig/core/obras.mjs';
import { verificarIntersticialSesion } from '../../public/pyrorig/ui/anuncio.mjs';
import { buildAiPrompt, normalizeVisualLink } from '../../public/edt/v-edt-vivo-1/annotator.mjs';
import { ejecutarAccionLienzoEdt } from '../../functions-edt/server/lienzo-edt.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { syncDrive61 } from '../../functions-edt/server/drive61-sync.mjs';
import { vault61 } from '../../functions-edt/server/drive61-vault.mjs';

globalThis.crypto ??= crypto.webcrypto;

function makeFakeDb() {
  const store = new Map();
  const docRef = path => ({
    id: path.split('/').pop(),
    path,
    collection: sub => colRef(path + '/' + sub),
    async get() {
      const val = store.get(path);
      return { exists: val !== undefined, id: path.split('/').pop(), data: () => (val === undefined ? undefined : structuredClone(val)) };
    }
  });
  const colRef = path => ({
    doc: id => docRef(path + '/' + id),
    async get() {
      const prefix = path + '/';
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
        }
      }
      return { docs };
    },
    limit() { return this; },
    orderBy() { return this; }
  });
  return {
    store,
    collection: name => colRef(name),
    async runTransaction(fn) {
      const tx = {
        get: ref => ref.get(),
        create: (ref, data) => { if (store.has(ref.path)) throw Error('ALREADY_EXISTS'); store.set(ref.path, structuredClone(data)); },
        set: (ref, data) => store.set(ref.path, structuredClone(data)),
        update: (ref, patch) => {
          const cur = store.get(ref.path) || {};
          store.set(ref.path, { ...cur, ...structuredClone(patch) });
        },
        delete: ref => store.delete(ref.path)
      };
      return await fn(tx);
    }
  };
}

test('v70: progreso.mjs acepta pelvis/caderaDel y desbloquea 25/25% y Listo 100%', async () => {
  const mkPieza = async (nombre, seed) => {
    const sha = crypto.createHash('sha256').update(seed).digest('hex');
    const p = { nombre, w: 600, h: 900, sha, original: new Blob([seed]), mini: new Blob([seed]) };
    await vincular(p, { fuente: sha, corte: { x: 0, y: 0, w: 600, h: 900 }, pivote: { x: 300, y: 450 } });
    return p;
  };
  const fotos = [];
  for (const v of ['vista_frente.png', 'vista_tres_cuartos.png', 'vista_perfil.png', 'vista_espalda_tres_cuartos.png', 'vista_espalda.png']) {
    fotos.push(await mkPieza('fernando_' + v, v));
  }
  const huesos = ['pelvis', 'torso', 'cabeza_1', 'brazo_1_hombro', 'brazo_1_codo', 'brazo_1_muneca', 'brazo_2_hombro', 'brazo_2_codo', 'brazo_2_muneca', 'pierna_1_cadera', 'pierna_1_rodilla', 'pierna_1_tobillo', 'pierna_2_cadera', 'pierna_2_rodilla', 'pierna_2_tobillo'];
  for (const h of huesos) fotos.push(await mkPieza('fernando_rig_' + h + '.png', 'rig_' + h));
  for (const g of ['abierta', 'agarre', 'puno', 'senalar']) {
    fotos.push(await mkPieza('mano_1_' + g + '.png', 'm1_' + g));
    fotos.push(await mkPieza('mano_2_' + g + '.png', 'm2_' + g));
  }
  for (const c of [...canales, ...canalesAvanzados]) {
    fotos.push(await mkPieza('fernando_' + c + '.png', 'face_' + c));
  }

  const f = { id: 'act1', nombre: 'Fernando Azules', boca: 'hocico', vistas: [] };
  const res = autoVincularPersonaje(f, fotos, { vistaObjetivo: 'frente' });
  assert.equal(res.vistasVinculadas, 5);
  assert.equal(res.huesosVinculados, 15);
  assert.equal(res.manosVinculadas, 8);
  assert.equal(res.canalesFaciales, 31);
  assert.equal(res.faltanRigFacial.length, 0);

  // Colocar los 17 pivotes reales del catálogo (#opcionesP: pelvis, caderaDel, etc. sin 'cadera')
  const vf = f.vistas.find(v => v.k === 'frente');
  vf.puntos = pivotes.map((k, i) => ({ k, x: 100 + i * 5, y: 100 + i * 10 }));

  const idx = new Map(fotos.map(p => [p.clave || p.sha, p]));
  validarMontaje(vf.montaje, idx);
  revisarCara(vf, vf.rostro, true, idx);

  const ev = evaluarPersonaje(f, idx);
  assert.equal(ev.pasos[0].pct, 25);
  assert.equal(ev.pasos[1].pct, 25);
  assert.equal(ev.pasos[2].pct, 25);
  assert.equal(ev.pasos[3].pct, 25);
  assert.equal(ev.porcentaje, 100);
  assert.equal(ev.etiqueta, 'Listo · 100 %');

  assert.equal(clasificarNombrePieza('03_Fernando_Azules_pupila_izq.png', 'Fernando Azules')?.canal, 'pupila_izq');
  assert.equal(clasificarNombrePieza('tres_cuartos__rig_torso.png')?.vista, 'tres_cuartos');
});

test('v70: agregarOReemplazarPorNombre reemplaza PNG por nombre y actualiza referencias sin duplicar', async () => {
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
            const run = fn => {
              pending++;
              const r = {};
              queueMicrotask(() => {
                if (stop) return;
                r.result = structuredClone(fn());
                r.onsuccess?.();
                if (!--pending && !stop) { dbs.set(n, data); tx.oncomplete(); }
              });
              return r;
            };
            const tx = {
              abort() { stop = true; tx.onabort(); },
              objectStore: k => {
                const m = data.get(k);
                return {
                  delete: i => run(() => m.delete(i)),
                  add: (o, i) => run(() => { assert(!m.has(i)); m.set(i, o); }),
                  put: (o, i) => run(() => m.set(i, o)),
                  get: i => run(() => m.get(i)),
                  getAll: rg => run(() => [...m].filter(([k2]) => !rg || (k2 >= rg.lo && k2 <= rg.hi)).map(x => x[1]))
                };
              }
            };
            return tx;
          }
        }
      };
      queueMicrotask(() => { if (!dbs.has(n)) { dbs.set(n, new Map()); req.onupgradeneeded(); } req.onsuccess(); });
      return req;
    }
  };
  try {
    const db = await conectar('v70-rep-test');
    const sha1 = '1'.repeat(64), sha2 = '2'.repeat(64);
    const o = obra('Fernando V70');
    o.elenco = [{
      id: 'a1', nombre: 'Fernando', boca: 'hocico',
      vistas: [{
        k: 'frente', pieza: sha1, w: 500, h: 800, puntos: [],
        montaje: { version: 1, activo: true, frames: 48, huesos: [{ id: 'pelvis', padre: null, x: .5, y: .5, z: 0, s: 1, giro: 0, pieza: sha1, manos: { agarre: sha1 }, claves: [] }] },
        rostro: { zonas: {}, anclas: { ojos: { x: 250, y: 200, s: 1 } }, capas: { ojos_abiertos: { pieza: sha1, sha: sha1 } } }
      }]
    }];
    o.escenas = [{ id: 'e'.repeat(32), nombre: 'T1', formato: '16:9', duracion: 4, inicio: { x: 0, y: 0, z: 1 }, fin: { x: 0, y: 0, z: 1 }, capas: [{ pieza: sha1, x: 0, y: 0, s: 1, plano: 2, visible: true }] }];
    await abrir(db, o.id, o, [{ nombre: 'vista_frente.png', w: 500, h: 800, sha: sha1, original: new Blob(['v1']), mini: new Blob(['v1']) }]);

    const r = await agregarOReemplazarPorNombre(db, o.id, { nombre: 'vista_frente.png', w: 600, h: 900, sha: sha2, original: new Blob(['v2']), mini: new Blob(['v2']) });
    assert.equal(r.estado, 'reemplazada');
    assert.equal(r.referenciasActualizadas, true);
    const piezas = await listar(db, o.id);
    assert.equal(piezas.length, 1);
    assert.equal(piezas[0].sha, sha2);
    assert.equal(r.obra.elenco[0].vistas[0].pieza, sha2);
    assert.equal(r.obra.elenco[0].vistas[0].montaje.huesos[0].manos.agarre, sha2);
    assert.equal(r.obra.elenco[0].vistas[0].rostro.capas.ojos_abiertos.sha, sha2);
    assert.equal(r.obra.escenas[0].capas[0].pieza, sha2);
  } finally {
    globalThis.indexedDB = prevIDB;
    globalThis.IDBKeyRange = prevRange;
  }
});

test('v70: PAUSA BREVE se omite en modo embebido (?embed=1) y buzon.mjs no usa Apps Script /exec', async () => {
  const prevWin = globalThis.window;
  globalThis.window = { self: {}, top: {} };
  try {
    const res = await verificarIntersticialSesion();
    assert.equal(res.omitido, true);
    assert.equal(res.motivo, 'embed');
  } finally {
    globalThis.window = prevWin;
  }

  const buzonUi = fs.readFileSync(new URL('../../public/pyrorig/ui/buzon.mjs', import.meta.url), 'utf8');
  const buzonConn = fs.readFileSync(new URL('../../public/pyrorig/connectors/buzon-drive.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(buzonUi, /script\.google\.com|\/exec|TOKEN SECRETO/);
  assert.doesNotMatch(buzonConn, /script\.google\.com|\/exec/);
  assert.match(buzonConn, /listar_activos/);
  assert.match(buzonConn, /descargar_activo/);
  assert.match(buzonConn, /subir_activo/);
});

test('v70 EDT: lienzo-edt acepta alta-*, acciones-edt acepta comentario largo y annotator conserva contextoApp', async () => {
  const db = makeFakeDb();
  const uid = 'u_owner_v70';
  const pid = 'alta-' + 'a'.repeat(48);
  const roots = db.collection('edt_espacios');
  db.store.set('edt_espacios/' + pid, { schema: 1, ownerUid: uid, name: 'Serie Piloto' });
  db.store.set('edt_espacios/' + pid + '/tickets/T-03', { id: 'T-03', title: 'Rig Fernando', state: 'bloqueado', rev: 1 });

  const sel = await ejecutarAccionLienzoEdt({
    db, roots, uid,
    input: { action: 'crearReferenciaSeleccionEdt', projectId: pid, pageId: '/pyrorig', selector: 'iframe → button.primary' },
    now: () => '2026-12-24T12:00:00.000Z',
    readAllCollectionDocs: async () => [],
    CAN_READ: () => true,
    OWN: (d, u) => d?.ownerUid === u,
    evId: () => 'ev-1'
  });
  assert.equal(sel.ok, true);
  assert.match(sel.selectionRefId, /^sel_/);

  const comentarioLargo = 'Hallazgo técnico detallado: ' + 'x'.repeat(2400);
  const upd = await ejecutarAccionOwnerEdt({
    db, roots, uid,
    input: { action: 'actualizarTicketEdt', projectId: pid, ticketId: 'T-03', patch: { comment: comentarioLargo } },
    now: () => '2026-12-24T12:01:00.000Z',
    digest: s => crypto.createHash('sha256').update(s).digest('hex'),
    stable: JSON.stringify
  });
  assert.equal(upd.ok, true);

  const vl = normalizeVisualLink({ selector: 'iframe → #abrirBuzonBtn', path: '/pyrorig', contextoApp: { modulo: 'escenas', escena: 'T1', frame: 36, token: 'SECRET_NO' } });
  assert.equal(vl.contextoApp.escena, 'T1');
  assert.equal(vl.contextoApp.frame, 36);
  assert.equal('token' in vl.contextoApp, false);

  const prompt = buildAiPrompt({ notes: [{ ...vl, note: 'Ajustar encuadre' }], path: '/pyrorig' });
  assert.match(prompt, /\[contextoApp:.*escena=T1.*frame=36/);
});

test('v70 EDT drive62: listar_activos, descargar_activo y subir_activo con aislamiento y 0 red en modo local', async () => {
  const db = makeFakeDb();
  const uid = 'u_drive_v70';
  const pid = 'alta-' + 'b'.repeat(48);
  const master = 'f'.repeat(64);
  const account = crypto.createHash('sha256').update('perm_123').digest('hex');
  const box = vault61(master).sellar(uid, account, 'ref_tok_test');
  const uHash = crypto.createHash('sha256').update(uid).digest('hex');
  const fKey = crypto.createHash('sha256').update(JSON.stringify([uid, account, pid])).digest('hex');
  const pHash = crypto.createHash('sha256').update(pid).digest('hex');

  const roots = db.collection('edt_espacios');
  db.store.set('edt_espacios/' + pid, { schema: 1, ownerUid: uid, name: 'Serie Piloto' });
  db.store.set('edt_drive61_private/' + uHash, { state: 'active', account, box });
  db.store.set('edt_drive61_private/' + uHash + '/policies/writer-' + pHash, { writer: 'drive61', account, rev: 2, busy: null });
  db.store.set('edt_drive61_private/' + uHash + '/folders/' + fKey, { key: fKey, folderId: 'folder_edt_12345' });

  const env = {
    EDT_DRIVE61_ON: 'true',
    EDT_DRIVE61_ORIGIN: 'https://www.geokatu.com',
    EDT_DRIVE61_MASTER: master,
    EDT_DRIVE61_CLIENT_ID: '123456-abc.apps.googleusercontent.com',
    EDT_DRIVE61_CLIENT_SECRET: 'sec_test_123'
  };
  const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);
  const calls = [];
  const http = async (url, opts = {}) => {
    calls.push({ url, method: opts.method || 'GET' });
    if (url.includes('oauth2.googleapis.com/token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'acc_tok_ok', scope: 'https://www.googleapis.com/auth/drive.file' }) };
    }
    if (url.includes('drive/v3/about')) {
      return { ok: true, status: 200, json: async () => ({ user: { permissionId: 'perm_123' } }) };
    }
    if (url.includes('/files/folder_edt_12345?fields=')) {
      return {
        ok: true, status: 200,
        json: async () => ({ id: 'folder_edt_12345', mimeType: 'application/vnd.google-apps.folder', trashed: false, ownedByMe: true, shared: false, capabilities: { canAddChildren: true }, appProperties: { edt61: fKey } })
      };
    }
    if (url.includes('upload/drive/v3/files')) {
      return { ok: true, status: 200, json: async () => ({ id: 'file_png_987654', name: 'vista_frente.png', mimeType: 'image/png', size: String(pngBytes.length) }) };
    }
    if (url.includes('/files/file_png_987654?fields=')) {
      return { ok: true, status: 200, json: async () => ({ id: 'file_png_987654', name: 'vista_frente.png', mimeType: 'image/png', trashed: false, size: String(pngBytes.length), parents: ['folder_edt_12345'] }) };
    }
    if (url.includes('/files/file_ajeno_99999?fields=')) {
      return { ok: true, status: 200, json: async () => ({ id: 'file_ajeno_99999', name: 'ajeno.png', mimeType: 'image/png', trashed: false, size: '12', parents: ['otra_carpeta_00000'] }) };
    }
    if (url.includes('/files/otra_carpeta_00000?fields=')) {
      return { ok: true, status: 200, json: async () => ({ id: 'otra_carpeta_00000', parents: [], trashed: false }) };
    }
    if (url.includes('/files/file_png_987654?alt=media')) {
      return { ok: true, status: 200, arrayBuffer: async () => pngBytes.buffer.slice(pngBytes.byteOffset, pngBytes.byteOffset + pngBytes.byteLength) };
    }
    if (url.includes('drive/v3/files?q=')) {
      const files = url.includes('vista_frente.png') ? [] : [{ id: 'file_png_987654', name: 'vista_frente.png', mimeType: 'image/png', size: String(pngBytes.length) }];
      return { ok: true, status: 200, json: async () => ({ files }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const up = await syncDrive61({ db, roots, uid, env, origin: 'https://www.geokatu.com', http, input: { action: 'drive62', op: 'subir_activo', projectId: pid, name: 'vista_frente.png', mimeType: 'image/png', dataBase64: pngBytes.toString('base64') } });
  assert.equal(up.ok, true);
  assert.equal(up.fileId, 'file_png_987654');

  const ls = await syncDrive61({ db, roots, uid, env, origin: 'https://www.geokatu.com', http, input: { action: 'drive62', op: 'listar_activos', projectId: pid } });
  assert.equal(ls.ok, true);
  assert.equal(ls.items.length, 1);
  assert.equal(ls.items[0].name, 'vista_frente.png');

  const dl = await syncDrive61({ db, roots, uid, env, origin: 'https://www.geokatu.com', http, input: { action: 'drive62', op: 'descargar_activo', projectId: pid, fileId: 'file_png_987654' } });
  assert.equal(dl.ok, true);
  assert.equal(Buffer.from(dl.dataBase64, 'base64').equals(pngBytes), true);

  const ajeno = await syncDrive61({ db, roots, uid, env, origin: 'https://www.geokatu.com', http, input: { action: 'drive62', op: 'descargar_activo', projectId: pid, fileId: 'file_ajeno_99999' } });
  assert.equal(ajeno.ok, false);
  assert.equal(ajeno.error, 'ACCESO_DENEGADO');

  // Modo local bloquea red con 0 llamadas HTTP
  db.store.set('edt_drive61_private/' + uHash + '/policies/writer-' + pHash, { writer: 'local', account: null, rev: 3, busy: null });
  const prevCalls = calls.length;
  const locRes = await syncDrive61({ db, roots, uid, env, origin: 'https://www.geokatu.com', http, input: { action: 'drive62', op: 'listar_activos', projectId: pid } });
  assert.equal(locRes.ok, false);
  assert.equal(locRes.error, 'RED_PROHIBIDA');
  assert.equal(calls.length, prevCalls);
});
