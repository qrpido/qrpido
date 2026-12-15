import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';

const digest = s => createHash('sha256').update(s).digest('hex');
const stable = v => JSON.stringify(v);

// 2 PNG mínimos válidos con bytes distintos
const PNG_A_BYTES = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082', 'hex');
const PNG_B_BYTES = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c4944415408d763f8cfc000000301010018dd8db00000000049454e44ae426082', 'hex');
const PNG_A_SHA = createHash('sha256').update(PNG_A_BYTES).digest('hex');
const PNG_B_SHA = createHash('sha256').update(PNG_B_BYTES).digest('hex');
const PNG_A_URL = 'data:image/png;base64,' + PNG_A_BYTES.toString('base64');
const PNG_B_URL = 'data:image/png;base64,' + PNG_B_BYTES.toString('base64');

function createMockDb() {
  const store = new Map();
  const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const makeSnap = (id, path) => ({
    id,
    get exists() { return store.has(path); },
    data: () => clone(store.get(path))
  });
  const colRef = prefix => ({
    doc: id => {
      const path = `${prefix}/${id}`;
      return {
        id,
        path,
        get: async () => makeSnap(id, path),
        set: async d => { store.set(path, clone(d)); },
        update: async d => { store.set(path, { ...(clone(store.get(path)) || {}), ...clone(d) }); },
        delete: async () => { store.delete(path); },
        collection: sub => colRef(`${path}/${sub}`)
      };
    },
    get: async () => {
      const docs = [];
      const pfx = prefix + '/';
      for (const [k, v] of store.entries()) {
        if (k.startsWith(pfx) && !k.slice(pfx.length).includes('/')) {
          docs.push({ id: k.slice(pfx.length), exists: true, data: () => clone(v) });
        }
      }
      return { docs };
    },
    orderBy() {
      return {
        limit(n) {
          const build = (afterId = null) => ({
            startAfter(doc) { return build(doc.id); },
            get: async () => {
              const all = (await colRef(prefix).get()).docs.sort((a, b) => a.id.localeCompare(b.id));
              const filtered = afterId ? all.filter(d => d.id > afterId) : all;
              return { docs: filtered.slice(0, n) };
            }
          });
          return build(null);
        }
      };
    },
    limit(n) {
      return { get: async () => ({ docs: (await colRef(prefix).get()).docs.slice(0, n) }) };
    }
  });

  const tx = {
    get: async ref => ref.get(),
    create: (ref, d) => { if (store.has(ref.path)) throw new Error('EXISTS'); store.set(ref.path, clone(d)); },
    set: (ref, d) => { store.set(ref.path, clone(d)); },
    update: (ref, d) => { store.set(ref.path, { ...(clone(store.get(ref.path)) || {}), ...clone(d) }); },
    delete: ref => { store.delete(ref.path); }
  };

  return {
    store,
    collection: name => colRef(name),
    runTransaction: async fn => fn(tx)
  };
}

test('EDT-LIENZO/1 Corte 1: origen acreditado de un solo uso, reintento idempotente, preservación en Drive y sin falsificación', async () => {
  const db = createMockDb();
  const roots = db.collection('edt_espacios');
  const pid = 'esp_1111222233334444';
  const uid = 'owner_1';
  let clock = '2026-12-15T10:00:00.000Z';
  const now = () => clock;

  await roots.doc(pid).set({ schema: 1, ownerUid: uid, name: 'Café Norte', goal: 'POS', versions: { publicada: 'demo-v2' } });

  // 1) Ticket manual intentando falsificar origin desde cliente -> server ignora origin y marca manual
  const man = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'crearTicketEdt',
      projectId: pid,
      ticket: {
        id: 'POS-25',
        title: 'Revisar cierre de caja',
        origin: { kind: 'visor', accredited: true, selectionRefId: 'forged_12345678' },
        visualLinks: [{ selector: '#cobrar', path: '/caja' }]
      }
    }
  });
  assert.equal(man.lienzoEligible, false);

  const manLienzo = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerLienzoTicketEdt', projectId: pid, ticketId: 'POS-25' }
  });
  assert.equal(manLienzo.eligible, false);
  assert.equal(manLienzo.reason, 'SIN_ORIGEN_VISOR');

  // 2) Crear referencia de selección en servidor y consumirla en el alta con reintento idempotente
  const sel = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'crearReferenciaSeleccionEdt',
      projectId: pid,
      pageId: '/caja',
      baseVersion: 'demo-v2',
      componentId: 'btn-cobrar',
      instanceKey: 'caja01',
      selector: '#cobrar',
      layer: 'interfaz',
      kind: 'observado'
    }
  });
  assert.equal(sel.ok, true);
  assert.equal(sel.elementId, 'btn-cobrar@caja01');

  const reqPayload = {
    action: 'crearTicketEdt',
    projectId: pid,
    requestId: 'req_visor_0001',
    selectionRefId: sel.selectionRefId,
    ticket: {
      id: 'POS-24',
      title: 'Confirmar el importe al cobrar',
      visualLinks: [{ id: 'vl2', selector: '#cobrar', path: '/caja', componentId: 'btn-cobrar', instanceKey: 'caja01', layer: 'interfaz', kind: 'cambio', verified: false }]
    }
  };
  const vis1 = await ejecutarAccionOwnerEdt({ db, roots, uid, now, digest, stable, input: reqPayload });
  assert.equal(vis1.lienzoEligible, true);

  // Reintento idempotente con mismo requestId -> OK
  const visReplay = await ejecutarAccionOwnerEdt({ db, roots, uid, now, digest, stable, input: reqPayload });
  assert.equal(visReplay.idempotentReplay, true);
  assert.equal(visReplay.lienzoEligible, true);

  // Reutilizar la misma selectionRefId para otro ticket -> bloqueado (409)
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      db, roots, uid, now, digest, stable,
      input: {
        action: 'crearTicketEdt',
        projectId: pid,
        selectionRefId: sel.selectionRefId,
        ticket: { id: 'POS-26', title: 'Intento reutilizar selección' }
      }
    }),
    err => err.code === 'SELECCION_CONSUMIDA' && err.status === 409
  );

  // 3) Reimportar / editar desde lote conserva origen acreditado en POS-24 y no lo inventa en POS-25
  await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'importarLoteEdt',
      projectId: pid,
      onDuplicate: 'update',
      tickets: [
        { id: 'POS-24', title: 'Confirmar el importe al cobrar (editado Drive)', goal: 'Actualizado' },
        { id: 'POS-25', title: 'Revisar cierre de caja (editado Drive)' },
        { id: 'POS-27', title: 'Importado nuevo desde Drive' }
      ]
    }
  });
  const t24 = (await roots.doc(pid).collection('tickets').doc('POS-24').get()).data();
  const t25 = (await roots.doc(pid).collection('tickets').doc('POS-25').get()).data();
  const t27 = (await roots.doc(pid).collection('tickets').doc('POS-27').get()).data();
  assert.equal(t24.origin?.accredited, true);
  assert.equal(t24.visualLinks[0].verificationLabel, 'hipotesis');
  assert.equal(t25.origin?.accredited, false);
  assert.equal(t27.origin, undefined);

  // proyectarRiel solo expone lienzoEligible (no datos premium)
  const proj = proyectarRiel([t24, t25, t27], [], uid);
  assert.equal(proj.tickets.find(x => x.id === 'POS-24').lienzoEligible, true);
  assert.equal(proj.tickets.find(x => x.id === 'POS-25').lienzoEligible, false);
  assert.equal(proj.tickets.find(x => x.id === 'POS-27').lienzoEligible, false);
  assert.equal('snapshots' in proj.tickets[0], false);
});

test('EDT-LIENZO/1 Corte 1: SHA-256, deduplicación por proyecto, plan Gratis vs Mensual, vencimiento y corrupción', async () => {
  const db = createMockDb();
  const roots = db.collection('edt_espacios');
  const pid = 'esp_aaaabbbbccccdddd';
  const pid2 = 'esp_9999888877776666';
  const uid = 'owner_1';
  const intruder = 'intruder_9';
  let clock = '2026-12-14T09:10:00.000Z';
  const now = () => clock;

  await roots.doc(pid).set({ schema: 1, ownerUid: uid, name: 'Café Norte', goal: 'POS' });
  await roots.doc(pid2).set({ schema: 1, ownerUid: uid, name: 'Otro proyecto', goal: 'Aislado' });

  const sel = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'crearReferenciaSeleccionEdt', projectId: pid, pageId: '/caja', baseVersion: 'demo-v1', selector: '#cobrar', componentId: 'cobrar' }
  });
  await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'crearTicketEdt', projectId: pid, selectionRefId: sel.selectionRefId,
      ticket: {
        id: 'POS-24', title: 'Confirmar importe',
        visualLinks: [
          { selector: '#total', path: '/caja' },
          { selector: '#cobrar', path: '/caja' },
          { selector: '#enviar', path: '/recibo' }
        ]
      }
    }
  });
  // Un segundo ticket distinto en /recibo (2 tickets distintos en /recibo vs 1 ticket en /caja con 2 elementos -> /recibo gana en Gratis)
  await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'crearTicketEdt', projectId: pid,
      ticket: { id: 'POS-30', title: 'Ticket extra en recibo', visualLinks: [{ selector: '#folio', path: '/recibo' }] }
    }
  });

  // Huella incorrecta rechazada
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      db, roots, uid, now, digest, stable,
      input: {
        action: 'guardarCapturaLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's_bad',
        pageId: '/caja', baseVersion: 'demo-v1', imageDataUrl: PNG_A_URL, expectedSha256: '0'.repeat(64), size: [340, 238]
      }
    }),
    err => err.code === 'HUELLA_NO_COINCIDE'
  );

  // Guardar s1 (/caja) y s2 (/caja, mismos bytes -> deduplicado) y s3 (/recibo) y s4 (/admin restringida)
  const s1 = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'guardarCapturaLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's1',
      pageId: '/caja', baseVersion: 'demo-v1', imageDataUrl: PNG_A_URL, expectedSha256: PNG_A_SHA, size: [340, 238],
      targets: [{ elementId: 'cobrar', visualLinkId: 'vl2', rect: [0.047, 0.765, 0.906, 0.176], title: 'Cobrar', description: 'Abre confirmación', verified: true, analysisRefs: ['an_02'] }],
      relations: [{ from: 'total', to: 'cobrar', verb: 'muestra el importe en', version: 'demo-v1', evidenceRef: 'ev_1', pageId: '/caja' }]
    }
  });
  assert.equal(s1.deduplicated, false);

  clock = '2026-12-14T10:35:00.000Z';
  const s2 = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'guardarCapturaLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's2', supersedes: 's1',
      pageId: '/caja', baseVersion: 'demo-v2', imageDataUrl: PNG_A_URL, expectedSha256: PNG_A_SHA, size: [340, 238],
      targets: [{ elementId: 'cobrar', visualLinkId: 'vl2', rect: [0.047, 0.765, 0.906, 0.176], title: 'Cobrar $18.000', description: 'Muestra el importe', verified: true }],
      relations: [{ from: 'total', to: 'cobrar', verb: 'muestra el importe en', version: 'demo-v2', evidenceRef: 'ev_2', pageId: '/caja' }]
    }
  });
  assert.equal(s2.deduplicated, true);

  clock = '2026-12-14T10:36:00.000Z';
  await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'guardarCapturaLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's3',
      pageId: '/recibo', baseVersion: 'demo-v2', imageDataUrl: PNG_B_URL, expectedSha256: PNG_B_SHA, size: [340, 238],
      targets: [{ elementId: 'enviar', rect: [0.05, 0.76, 0.9, 0.18], title: 'Enviar recibo', verified: true }]
    }
  });
  await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: {
      action: 'guardarCapturaLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's4',
      pageId: '/admin', baseVersion: 'demo-v2', imageDataUrl: PNG_B_URL, expectedSha256: PNG_B_SHA, size: [340, 238], restricted: true
    }
  });

  // Plan GRATIS (incluso si el cliente intenta enviar plan: 'mensual') -> gana /recibo (2 tickets distintos vs 1 ticket en /caja con 2 elementos)
  const freeView = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerLienzoTicketEdt', projectId: pid, ticketId: 'POS-24', plan: 'mensual' }
  });
  assert.equal(freeView.plan, 'gratis');
  assert.equal(freeView.pageId, '/recibo');
  assert.equal(freeView.ticketCount, 2);
  assert.equal(freeView.snapshot.snapshotId, 's3');
  assert.equal('targets' in freeView.snapshot, false);
  assert.equal('relations' in freeView.snapshot, false);
  assert.equal('pages' in freeView, false);

  // Gratis puede leer imagen ganadora s3, pero NO s2 (/caja)
  const imgFreeOk = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerImagenLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's3' }
  });
  assert.equal(imgFreeOk.available, true);
  assert.equal(imgFreeOk.verified, true);
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      db, roots, uid, now, digest, stable,
      input: { action: 'leerImagenLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's2' }
    }),
    err => err.code === 'PLAN_REQUERIDO' && err.status === 403
  );

  // Intruso bloqueado (403)
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      db, roots, uid: intruder, now, digest, stable,
      input: { action: 'leerLienzoTicketEdt', projectId: pid, ticketId: 'POS-24' }
    }),
    err => err.code === 'ACCESO_DENEGADO' && err.status === 403
  );

  // Exportación y contextoTicketEdt no filtran datos premium del lienzo
  const exp = await ejecutarAccionOwnerEdt({ db, roots, uid, now, digest, stable, input: { action: 'exportarProyectoEdt', projectId: pid } });
  const expT = exp.plan.tickets.find(x => x.id === 'POS-24');
  assert.equal('snapshots' in expT, false);
  assert.equal('relations' in expT, false);
  const ctx = await ejecutarAccionOwnerEdt({ db, roots, uid, now, digest, stable, input: { action: 'contextoTicketEdt', projectId: pid, ticketId: 'POS-24' } });
  assert.equal('snapshots' in ctx, false);

  // Activar plan MENSUAL en servidor -> devuelve páginas (/recibo, /caja — sin /admin restringida), s1/s2/s3, targets y relations
  await db.collection('edt_suscripciones').doc(uid).set({
    tier: 'mensual', status: 'activa', expiresAt: '2026-12-20T00:00:00.000Z'
  });
  const paidView = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerLienzoTicketEdt', projectId: pid, ticketId: 'POS-24' }
  });
  assert.equal(paidView.plan, 'mensual');
  assert.deepEqual(paidView.pages.map(p => p.pageId), ['/recibo', '/caja']);
  assert.equal(paidView.snapshots.length, 3);
  assert.equal(paidView.snapshots[1].supersedes, 's1');
  assert.equal(paidView.snapshots[1].relations[0].verb, 'muestra el importe en');

  // Vence la suscripción -> vuelve automáticamente a gratis
  clock = '2026-12-21T00:00:00.000Z';
  const expiredView = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerLienzoTicketEdt', projectId: pid, ticketId: 'POS-24' }
  });
  assert.equal(expiredView.plan, 'gratis');

  // Corrupción de bytes en disco -> nunca se devuelve como verificada
  await roots.doc(pid).collection('lienzo_objetos').doc(PNG_B_SHA).update({ base64: PNG_A_BYTES.toString('base64') });
  const corrupt = await ejecutarAccionOwnerEdt({
    db, roots, uid, now, digest, stable,
    input: { action: 'leerImagenLienzoEdt', projectId: pid, ticketId: 'POS-24', snapshotId: 's3' }
  });
  assert.equal(corrupt.available, false);
  assert.equal(corrupt.verified, false);
  assert.equal(corrupt.reason, 'HUELLA_INVALIDA');

  // Aislamiento entre proyectos: pid2 no tiene el objeto de pid
  assert.equal((await roots.doc(pid2).collection('lienzo_objetos').doc(PNG_A_SHA).get()).exists, false);
});
