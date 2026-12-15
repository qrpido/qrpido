import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  sanitizeInternalRoute,
  resolveTargetWithIdentity,
  appendCorrectedReference
} from '../../public/edt/v-edt-vivo-1/reabrir-punto.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';

function makeEl({ tag = 'div', id = '', cls = '', edtId = '', text = '', rect = { left: 10, top: 20, width: 100, height: 100 }, contentDocument = null } = {}) {
  return {
    tagName: tag.toUpperCase(),
    id,
    className: cls,
    innerText: text,
    offsetWidth: rect.width,
    offsetHeight: rect.height,
    clientLeft: 0,
    clientTop: 0,
    clientWidth: rect.width,
    clientHeight: rect.height,
    naturalWidth: rect.width,
    naturalHeight: rect.height,
    contentDocument,
    getAttribute: (k) => (k === 'data-edt-id' ? (edtId || null) : null),
    getBoundingClientRect: () => ({ left: rect.left, top: rect.top, right: rect.left + rect.width, bottom: rect.top + rect.height, width: rect.width, height: rect.height })
  };
}

function makeDoc(map) {
  return {
    querySelectorAll(sel) {
      return map[sel] || [];
    }
  };
}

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

test('GK-38: valida rutas internas seguras y reabre la zona del cuello en otra sesión sin consultar el chat', () => {
  assert.equal(sanitizeInternalRoute('/piro-shell?view=vera45'), '/piro-shell?view=vera45');
  assert.equal(sanitizeInternalRoute('https://externo.example/piro-shell'), null);
  assert.equal(sanitizeInternalRoute('//externo.example/x'), null);
  assert.equal(sanitizeInternalRoute('javascript:alert(1)'), null);
  assert.equal(sanitizeInternalRoute('/piro-shell/../secreto'), null);

  const canvas = makeEl({ tag: 'canvas', id: 'rig-vera', edtId: 'vera-cuello-45', rect: { left: 20, top: 30, width: 400, height: 400 } });
  const innerDoc = makeDoc({ 'canvas#rig-vera': [canvas], '[data-edt-id="vera-cuello-45"]': [canvas] });
  const frameFabrica = makeEl({ tag: 'iframe', id: 'frame-fabrica', rect: { left: 50, top: 60, width: 500, height: 500 }, contentDocument: innerDoc });
  const shellDoc = makeDoc({ 'iframe#frame-fabrica': [frameFabrica] });

  const link = {
    id: 'pt_cuello_orig',
    selector: 'iframe#frame-fabrica → canvas#rig-vera',
    frameChain: ['iframe#frame-fabrica'],
    path: '/piro-shell',
    componentId: 'vera-cuello-45',
    version: 'prev_v1',
    regionRect: { x: 0.4, y: 0.3, w: 0.2, h: 0.15, canvasWidth: 1024, canvasHeight: 1024 }
  };
  const evidence = { id: 'ev_cuello', observed: 'Hueco en el cuello de Vera a 45°', version: 'prev_v1' };

  const res = resolveTargetWithIdentity({ rootDoc: shellDoc, link, evidence, currentVersion: 'prev_v1' });
  assert.equal(res.ok, true);
  assert.equal(res.target, canvas);
  // Pantalla: frame(50,60) + canvas(20,30) = (70,90), zona x=0.4*400=160 -> left=230, y=0.3*400=120 -> top=210
  assert.equal(res.screenRect.left, 230);
  assert.equal(res.screenRect.top, 210);
  assert.equal(res.screenRect.width, 80);
  assert.equal(res.screenRect.height, 60);
});

test('GK-38: detecta selector ambiguo, elemento movido y versión distinta mostrando evidencia original y opción de volver a señalar', () => {
  const b1 = makeEl({ tag: 'button', cls: 'btn-save', text: 'Guardar A' });
  const b2 = makeEl({ tag: 'button', cls: 'btn-save', text: 'Guardar B' });
  const movedCanvas = makeEl({ tag: 'canvas', id: 'rig-vera-v2', edtId: 'vera-cuello-45', rect: { left: 0, top: 0, width: 300, height: 300 } });
  const doc = makeDoc({
    'button.btn-save': [b1, b2],
    'canvas#rig-vera': [],
    '[data-edt-id="vera-cuello-45"]': [movedCanvas],
    'canvas#rig-estable': [movedCanvas]
  });
  const origEv = { id: 'ev_orig', observed: 'Hueco original en cuello', version: 'v1' };

  // 1) Selector ambiguo
  const amb = resolveTargetWithIdentity({
    rootDoc: doc,
    link: { id: 'pt_amb', selector: 'button.btn-save', path: '/piro-shell', version: 'v1' },
    evidence: origEv,
    currentVersion: 'v1'
  });
  assert.equal(amb.ok, false);
  assert.equal(amb.reason, 'ambiguous_selector');
  assert.equal(amb.matchCount, 2);
  assert.equal(amb.originalEvidence, origEv);
  assert.equal(amb.canReassign, true);

  // 2) Elemento movido (selector antiguo ausente, pero data-edt-id encontrado en nuevo nodo)
  const mov = resolveTargetWithIdentity({
    rootDoc: doc,
    link: { id: 'pt_mov', selector: 'canvas#rig-vera', componentId: 'vera-cuello-45', path: '/piro-shell', version: 'v1' },
    evidence: origEv,
    currentVersion: 'v1'
  });
  assert.equal(mov.ok, false);
  assert.equal(mov.reason, 'element_moved');
  assert.equal(mov.candidate, movedCanvas);
  assert.equal(mov.originalEvidence, origEv);
  assert.equal(mov.canReassign, true);

  // 3) Versión distinta
  const ver = resolveTargetWithIdentity({
    rootDoc: doc,
    link: { id: 'pt_ver', selector: 'canvas#rig-estable', componentId: 'vera-cuello-45', path: '/piro-shell', version: 'v1' },
    evidence: origEv,
    currentVersion: 'v2'
  });
  assert.equal(ver.ok, false);
  assert.equal(ver.reason, 'version_mismatch');
  assert.equal(ver.expectedVersion, 'v1');
  assert.equal(ver.actualVersion, 'v2');
  assert.equal(ver.originalEvidence, origEv);
  assert.equal(ver.canReassign, true);
});

test('GK-38: corregir una referencia visual conserva intactos la evidencia y el vínculo originales en cliente y servidor', async () => {
  const localUpdated = appendCorrectedReference(
    [{ id: 'pt_orig', selector: 'canvas#rig-vera', path: '/piro-shell', version: 'v1' }],
    { originalId: 'pt_orig', newLink: { selector: 'canvas#rig-vera-v2', path: '/piro-shell', version: 'v2' }, reason: 'version_mismatch' }
  );
  assert.equal(localUpdated.length, 2);
  assert.equal(localUpdated[0].selector, 'canvas#rig-vera');
  assert.equal(localUpdated[1].supersedes, 'pt_orig');

  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const uid = 'uid-owner-1';
  const db = makeFakeDb({
    [`edt_espacios/${pid}`]: { ownerUid: uid, memberUids: [], name: 'PyroRig', goal: 'Demo', schema: 1, revision: 1 }
  });
  const roots = db.collection('edt_espacios');
  const base = { db, roots, uid, now: () => '2026-12-14T18:20:00.000Z', digest, stable, env: {} };

  await ejecutarAccionOwnerEdt({
    ...base,
    input: {
      action: 'crearTicketEdt',
      projectId: pid,
      requestId: 'req_gk38_orig_01',
      ticket: {
        id: 'FAB-03',
        title: 'Cuello Vera 45°',
        mission: '02 · Ticket y evidencia',
        visualLinks: [{ id: 'pt_orig', selector: 'canvas#rig-vera', path: '/piro-shell', componentId: 'vera-cuello-45', version: 'v1' }],
        evidences: [{ id: 'ev_orig', observed: 'Hueco original en v1', version: 'v1', route: '/piro-shell' }]
      }
    }
  });

  const upd = await ejecutarAccionOwnerEdt({
    ...base,
    input: {
      action: 'actualizarTicketEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      patch: {
        correctVisualLink: {
          originalId: 'pt_orig',
          reason: 'Interfaz actualizada a v2',
          link: { selector: 'canvas#rig-vera-v2', path: '/piro-shell', componentId: 'vera-cuello-45', version: 'v2' }
        }
      }
    }
  });
  assert.equal(upd.ok, true);

  const tDocs = (await roots.doc(pid).collection('tickets').get()).docs.map(d => d.data());
  const eDocs = (await roots.doc(pid).collection('eventos').get()).docs.map(d => ({ docId: d.id, event: d.data() }));
  const proj = proyectarRiel(tDocs, eDocs, uid, null);
  const tk = proj.tickets[0];
  assert.equal(tk.visualLinks.length, 2, 'Conserva original y agrega corregida');
  assert.equal(tk.visualLinks[0].id, 'pt_orig');
  assert.equal(tk.visualLinks[0].selector, 'canvas#rig-vera');
  assert.equal(tk.visualLinks[1].supersedes, 'pt_orig');
  assert.equal(tk.visualLinks[1].selector, 'canvas#rig-vera-v2');
  assert.equal(tk.evidences.length, 1);
  assert.equal(tk.evidences[0].observed, 'Hueco original en v1', 'Evidencia original intacta');
});
