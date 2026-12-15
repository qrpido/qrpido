import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { prepareCaptureDraft, normalizeEvidence, auditEvidenceResources } from '../../public/edt/v-edt-vivo-1/evidencia.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';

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
const FAKE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('GK-37: recorte, ocultamiento de datos, descarte, separación observado/hipótesis y rechazo de DOM completo', () => {
  let lastRender = null;
  const draft = prepareCaptureDraft({
    sourceWidth: 1024,
    sourceHeight: 1024,
    regionRect: { x: 0.4, y: 0.3, w: 0.2, h: 0.15 },
    renderCropped: (spec) => { lastRender = spec; return FAKE_PNG; }
  });

  // Recortar región aprobada y ocultar zona con datos sensibles
  assert.equal(draft.setCrop({ x: 0.42, y: 0.31, w: 0.16, h: 0.12 }), true);
  assert.equal(draft.addRedaction({ x: 0.1, y: 0.05, w: 0.4, h: 0.15 }), true);
  const prev = draft.preview();
  assert.equal(prev.discarded, false);
  assert.equal(prev.capture, FAKE_PNG);
  assert.equal(lastRender.redactions.length, 1);
  assert.deepEqual(prev.crop, { x: 0.42, y: 0.31, w: 0.16, h: 0.12, canvasWidth: 1024, canvasHeight: 1024 });

  // Evidencia estructurada: separa observado de hipótesis y filtra claves sensibles en settings
  const ev = normalizeEvidence({
    id: 'ev_fab03_cuello',
    observed: 'Hueco de 6 px entre cuello y torso en ángulo 45°.',
    hypothesis: 'Posible pivote desplazado en capa cuello_45.',
    route: '/piro-shell',
    view: 'vera-45deg',
    version: 'v-edt-vivo-1@0c2fdf7',
    pieceRef: 'FAB-03:vera-cuello-45',
    scale: { x: 0.5, y: 0.5 },
    settings: { angle: 45, zoom: 1.25, authToken: 'NO_DEBE_GUARDARSE', secretKey: 'NO' },
    regionRect: prev.crop,
    redactions: prev.redactions,
    capture: prev.capture,
    resources: [{ id: 'r1', name: 'vera_45deg.png', path: 'assets/vera_45deg.png', kind: 'local' }]
  });
  assert.equal(ev.observed, 'Hueco de 6 px entre cuello y torso en ángulo 45°.');
  assert.equal(ev.hypothesis, 'Posible pivote desplazado en capa cuello_45.');
  assert.deepEqual(ev.settings, { angle: 45, zoom: 1.25 });

  // Descartar captura antes de adjuntar
  draft.discard();
  const afterDiscard = draft.preview();
  assert.equal(afterDiscard.discarded, true);
  assert.equal(afterDiscard.capture, null);

  // Prohibir volcado del DOM entero
  assert.throws(() => normalizeEvidence({ observed: 'ok', outerHTML: '<html><body>todo</body></html>' }), /DOM_COMPLETO_PROHIBIDO/);
  assert.throws(() => normalizeEvidence({ observed: '<html><body>dump</body></html>' }), /DOM_COMPLETO_PROHIBIDO/);
});

test('GK-37: evidencia se abre desde segunda cuenta autorizada, rechaza cuenta ajena e informa recurso local ausente', async () => {
  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const ownerUid = 'uid-owner-1';
  const colabUid = 'uid-colab-2';
  const intrusoUid = 'uid-intruso-3';

  const db = makeFakeDb({
    [`edt_espacios/${pid}`]: {
      ownerUid,
      memberUids: [colabUid],
      name: 'PyroRig Demo',
      goal: 'Prueba',
      schema: 1,
      revision: 1,
      versions: { publicada: 'prev_2026_12_14' }
    }
  });
  const roots = db.collection('edt_espacios');
  const base = { db, roots, now: () => '2026-12-14T18:00:00.000Z', digest, stable, env: {} };

  const ev = normalizeEvidence({
    id: 'ev_fab03_1',
    observed: 'Se ve hueco en el cuello de Vera a 45°.',
    hypothesis: 'Recorte del sprite cuello_45.',
    route: '/piro-shell',
    view: 'vera-45deg',
    version: 'prev_2026_12_14',
    pieceRef: 'FAB-03:cuello',
    scale: { x: 0.5, y: 0.5 },
    settings: { angle: 45 },
    regionRect: { x: 0.4, y: 0.3, w: 0.2, h: 0.15, canvasWidth: 1024, canvasHeight: 1024 },
    redactions: [{ x: 0.05, y: 0.05, w: 0.2, h: 0.1 }],
    capture: FAKE_PNG,
    resources: [
      { id: 'res_img', name: 'vera_45deg.png', path: 'local/vera_45deg.png', kind: 'local' },
      { id: 'res_rig', name: 'rig_vera.json', path: 'local/rig_vera.json', kind: 'local' }
    ]
  });

  // 1) Propietario adjunta evidencia al crear el ticket
  const created = await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: {
      action: 'crearTicketEdt',
      projectId: pid,
      requestId: 'req_gk37_ev_01',
      ticket: { id: 'FAB-03', title: 'Cuello Vera 45°', mission: '02 · Ticket y evidencia', evidences: [ev] }
    }
  });
  assert.equal(created.ok, true);

  // 2) Proyección conserva evidences
  const tDocs = (await roots.doc(pid).collection('tickets').get()).docs.map(d => d.data());
  const proj = proyectarRiel(tDocs, [], ownerUid, { publicada: 'prev_2026_12_14' });
  assert.equal(proj.tickets[0].evidences.length, 1);

  // 3) Segunda cuenta autorizada abre evidencia; solo tiene rig_vera.json -> indica exactamente qué recurso local falta
  const opened = await ejecutarAccionOwnerEdt({
    ...base,
    uid: colabUid,
    input: {
      action: 'leerEvidenciaEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      availableResources: ['local/rig_vera.json']
    }
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.evidences.length, 1);
  assert.equal(opened.evidences[0].observed, 'Se ve hueco en el cuello de Vera a 45°.');
  assert.equal(opened.evidences[0].hypothesis, 'Recorte del sprite cuello_45.');
  assert.equal(opened.evidences[0].capture, FAKE_PNG);
  assert.equal(opened.missingResources.length, 1);
  assert.equal(opened.missingResources[0].path, 'local/vera_45deg.png');

  const clientAudit = auditEvidenceResources(opened.evidences[0], ['local/rig_vera.json']);
  assert.equal(clientAudit.ok, false);
  assert.match(clientAudit.message, /local\/vera_45deg\.png/);

  // 4) Tercera cuenta sin autorización es rechazada con 403
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...base,
      uid: intrusoUid,
      input: { action: 'leerEvidenciaEdt', projectId: pid, ticketId: 'FAB-03' }
    }),
    err => err.code === 'ACCESO_DENEGADO' && err.status === 403
  );
});
