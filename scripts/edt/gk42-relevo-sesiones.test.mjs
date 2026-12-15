import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
    limit() { return this; },
    orderBy() { return this; },
    startAfter() { return this; },
    async get() {
      const prefix = path + '/';
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          docs.push({ id: k.slice(prefix.length), exists: true, data: () => structuredClone(v) });
        }
      }
      docs.sort((a, b) => a.id.localeCompare(b.id));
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

test('GK-42: relevo entre dos sesiones aisladas sin chat con análisis clasificado EDT-ANALISIS/1, recurso faltante y control de revisión', async () => {
  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const ownerUid = 'uid-sesion-1';
  const execUid = 'uid-sesion-2';

  const db = makeFakeDb({
    [`edt_espacios/${pid}`]: {
      ownerUid,
      memberUids: [],
      name: 'PyroRig · Vera',
      goal: 'Continuidad entre sesiones',
      schema: 1,
      revision: 1,
      versions: { publicada: 'v-edt-vivo-1@r1' }
    },
    [`edt_espacios/${pid}/vinculos/grant-exec-2`]: {
      id: 'grant-exec-2',
      state: 'activa',
      scope: 'ejecutor',
      memberUid: execUid
    }
  });
  const roots = db.collection('edt_espacios');
  let tick = 0;
  const now = () => `2026-12-14T19:0${++tick}:00.000Z`;
  const base = { db, roots, now, digest, stable, env: {} };

  // SESIÓN 1: crea ticket con vínculo visual y registra relevo + análisis clasificado + evidencia
  await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: {
      action: 'crearTicketEdt',
      projectId: pid,
      requestId: 'req_gk42_s1_01',
      ticket: {
        id: 'FAB-03',
        title: 'Corregir cuello Vera a 45°',
        mission: '03 · Memoria del proyecto',
        visualLinks: [{ id: 'pt_cuello', selector: 'iframe#frame-fabrica → canvas#rig-vera', path: '/piro-shell', componentId: 'vera-cuello-45', version: 'v-edt-vivo-1@r1' }]
      }
    }
  });

  const savedS1 = await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: {
      action: 'guardarRelevoEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      expectedRev: 1,
      actorLabel: 'Sesión 1 · Arquitecto',
      handoff: {
        lastVerifiedStep: 'Zona del cuello localizada y validada en /piro-shell (FAB-03).',
        nextAction: 'Aplicar offset +3px en cuello_45 y verificar giro 45°.',
        pieceRef: 'FAB-03:vera-cuello-45',
        adjustment: 'pivotY += 3 en capa cuello_45',
        resources: ['local/vera_45deg.png', 'local/rig_vera.json'],
        evidenceRefs: ['ev_cuello_45'],
        blockers: [],
        baseVersion: 'v-edt-vivo-1@r1'
      },
      evidences: [{
        id: 'ev_cuello_45',
        observed: 'Hueco de 6 px entre cuello y torso en vista 45°.',
        hypothesis: 'Pivote desplazado en cuello_45.',
        route: '/piro-shell',
        view: 'vera-45deg',
        version: 'v-edt-vivo-1@r1',
        pieceRef: 'FAB-03:vera-cuello-45',
        resources: ['local/vera_45deg.png']
      }],
      analysis: {
        baseVersion: 'v-edt-vivo-1@r1',
        items: [
          {
            id: 'an_obs_01',
            layer: 'interfaz',
            kind: 'observado',
            anchor: { type: 'selector', ref: 'canvas#rig-vera', componentId: 'vera-cuello-45', route: '/piro-shell' },
            summary: 'Se abre un hueco de 6 px al girar a 45°.',
            evidenceRef: 'ev_cuello_45'
          },
          {
            id: 'an_dec_02',
            layer: 'logica',
            kind: 'decision',
            anchor: { type: 'file', ref: 'rig_vera.json:42' },
            summary: 'Ajustar pivotY del cuello sin tocar la escala del torso.',
            rejectedOption: 'Escalar el torso completo (deformaba hombros).'
          }
        ]
      }
    }
  });
  assert.equal(savedS1.ok, true);
  assert.equal(savedS1.rev, 2);

  // SESIÓN 2 (aislada, sin historial de chat): recupera solo desde EDT
  // 2a) Falta un recurso local -> readiness indica exactamente cuál faltó
  const s2Missing = await ejecutarAccionOwnerEdt({
    ...base,
    uid: execUid,
    input: {
      action: 'contextoTicketEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      grantId: 'grant-exec-2',
      availableResources: ['local/rig_vera.json']
    }
  });
  assert.equal(s2Missing.ok, true);
  assert.equal(s2Missing.handoff.pieceRef, 'FAB-03:vera-cuello-45');
  assert.equal(s2Missing.handoff.adjustment, 'pivotY += 3 en capa cuello_45');
  assert.equal(s2Missing.handoff.nextAction, 'Aplicar offset +3px en cuello_45 y verificar giro 45°.');
  assert.equal(s2Missing.evidences.length, 1);
  assert.equal(s2Missing.evidences[0].id, 'ev_cuello_45');
  assert.equal(s2Missing.analysis.activeItems.length, 2);
  assert.deepEqual(s2Missing.analysis.byLayer, { interfaz: 1, logica: 1 });
  assert.equal(s2Missing.readiness.reproducible, false);
  assert.equal(s2Missing.readiness.missingData.some(m => m.field === 'resource' && m.path === 'local/vera_45deg.png'), true);

  // 2b) Con todos los recursos disponibles -> reproducible y pendiente de continuar
  const s2Ready = await ejecutarAccionOwnerEdt({
    ...base,
    uid: execUid,
    input: {
      action: 'contextoTicketEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      grantId: 'grant-exec-2',
      availableResources: ['local/rig_vera.json', 'local/vera_45deg.png']
    }
  });
  assert.equal(s2Ready.readiness.reproducible, true);
  assert.equal(s2Ready.readiness.workflowPhase, 'pendiente');
  assert.equal(s2Ready.readiness.canContinueWork, true);

  // 2c) Cambio de revisión: intentar guardar con expectedRev obsoleto (1) falla con 409 REVISION_CAMBIO
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...base,
      uid: execUid,
      input: {
        action: 'guardarRelevoEdt',
        projectId: pid,
        ticketId: 'FAB-03',
        grantId: 'grant-exec-2',
        expectedRev: 1,
        handoff: { lastVerifiedStep: 'x', nextAction: 'y' }
      }
    }),
    err => err.code === 'REVISION_CAMBIO' && err.status === 409
  );

  // 2d) Guardar corrección de decisión con supersedes conservando an_dec_02 en historial
  const savedS2 = await ejecutarAccionOwnerEdt({
    ...base,
    uid: execUid,
    input: {
      action: 'guardarRelevoEdt',
      projectId: pid,
      ticketId: 'FAB-03',
      grantId: 'grant-exec-2',
      expectedRev: 2,
      actorLabel: 'Sesión 2 · Ejecutor',
      handoff: {
        lastVerifiedStep: 'Offset +4px aplicado y probado en giro 45°.',
        nextAction: 'Revisión del propietario y aprobación.',
        pieceRef: 'FAB-03:vera-cuello-45',
        adjustment: 'pivotY += 4 en capa cuello_45',
        resources: ['local/vera_45deg.png', 'local/rig_vera.json'],
        evidenceRefs: ['ev_cuello_45'],
        baseVersion: 'v-edt-vivo-1@r1'
      },
      analysis: {
        items: [{
          id: 'an_dec_03',
          layer: 'logica',
          kind: 'decision',
          anchor: { type: 'file', ref: 'rig_vera.json:42' },
          summary: 'Se necesitó +4px en lugar de +3px para cerrar el borde a 45°.',
          supersedes: 'an_dec_02'
        }]
      }
    }
  });
  assert.equal(savedS2.rev, 3);

  const afterS2 = await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'FAB-03', expectedRev: 2 }
  });
  assert.equal(afterS2.readiness.revisionChanged, true, 'Detecta cambio de revisión entre sesiones');
  assert.equal(afterS2.analysis.activeItems.map(x => x.id).join(','), 'an_obs_01,an_dec_03');
  const replaced = afterS2.analysis.allItems.find(x => x.id === 'an_dec_02');
  assert.equal(replaced.effectiveStatus, 'reemplazado');
  assert.equal(replaced.replacedBy, 'an_dec_03');
});

test('GK-42: respeta permisos (lector vs ejecutor vs intruso vs revocado) y distingue pendiente, en revisión y aprobado', async () => {
  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const ownerUid = 'uid-owner';
  const lectorUid = 'uid-lector';
  const revocadoUid = 'uid-revocado';
  const intrusoUid = 'uid-intruso';

  const db = makeFakeDb({
    [`edt_espacios/${pid}`]: { ownerUid, memberUids: [], name: 'Permisos', goal: 'Test', schema: 1, revision: 1 },
    [`edt_espacios/${pid}/vinculos/grant-lector`]: { id: 'grant-lector', state: 'activa', scope: 'lector', memberUid: lectorUid },
    [`edt_espacios/${pid}/vinculos/grant-revocado`]: { id: 'grant-revocado', state: 'revocada', scope: 'ejecutor', memberUid: revocadoUid }
  });
  const roots = db.collection('edt_espacios');
  const base = { db, roots, now: () => '2026-12-14T19:15:00.000Z', digest, stable, env: {} };

  await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: { action: 'crearTicketEdt', projectId: pid, ticket: { id: 'TK-1', title: 'Prueba estados', mission: '03 · Memoria del proyecto' } }
  });

  // Lector puede leer contexto, pero NO puede escribir relevo
  const lectorRead = await ejecutarAccionOwnerEdt({
    ...base,
    uid: lectorUid,
    input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'TK-1', grantId: 'grant-lector' }
  });
  assert.equal(lectorRead.ok, true);
  assert.equal(lectorRead.readiness.workflowPhase, 'pendiente');

  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...base,
      uid: lectorUid,
      input: { action: 'guardarRelevoEdt', projectId: pid, ticketId: 'TK-1', grantId: 'grant-lector', handoff: { lastVerifiedStep: 'a', nextAction: 'b' } }
    }),
    err => err.code === 'ACCESO_DENEGADO' && err.status === 403
  );

  // Intruso y vínculo revocado rechazados con 403
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({ ...base, uid: intrusoUid, input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'TK-1' } }),
    err => err.code === 'ACCESO_DENEGADO' && err.status === 403
  );
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({ ...base, uid: revocadoUid, input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'TK-1', grantId: 'grant-revocado' } }),
    err => err.code === 'ACCESO_DENEGADO' && err.status === 403
  );

  // Transiciones pendiente -> en revisión -> aprobado distinguidas con precisión
  await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: { action: 'actualizarTicketEdt', projectId: pid, ticketId: 'TK-1', patch: { state: 'revision' } }
  });
  const revCtx = await ejecutarAccionOwnerEdt({
    ...base,
    uid: lectorUid,
    input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'TK-1', grantId: 'grant-lector' }
  });
  assert.equal(revCtx.readiness.workflowPhase, 'en_revision');
  assert.equal(revCtx.readiness.needsOwnerReview, true);
  assert.equal(revCtx.readiness.canContinueWork, false);

  await ejecutarAccionOwnerEdt({
    ...base,
    uid: ownerUid,
    input: { action: 'actualizarTicketEdt', projectId: pid, ticketId: 'TK-1', patch: { state: 'aprobado' } }
  });
  const appCtx = await ejecutarAccionOwnerEdt({
    ...base,
    uid: lectorUid,
    input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'TK-1', grantId: 'grant-lector' }
  });
  assert.equal(appCtx.readiness.workflowPhase, 'aprobado');
  assert.equal(appCtx.readiness.alreadyApproved, true);
  assert.equal(appCtx.readiness.canContinueWork, false);

  // Proyección en tablero conserva handoff/analysis si existen
  const tDocs = (await roots.doc(pid).collection('tickets').get()).docs.map(d => d.data());
  const board = proyectarRiel(tDocs, [], ownerUid, null);
  assert.equal(board.tickets[0].state, 'aprobado');
});
