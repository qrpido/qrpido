import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeAssignees, enqueueOfflineOp, readOfflineQueue, removeOfflineOps,
  applyOpsToProject, buildDeltaPacket, verifyDeltaPacket, reconcileDeltaPacket
} from '../../public/edt/v-edt-vivo-1/offline-deltas.mjs';

function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) };
}

test('Cola offline persiste por cuenta/proyecto y proyecta cambios optimistas', () => {
  const st = memStorage();
  enqueueOfflineOp(st, 'u1', 'p1', { opId: 'op_1', kind: 'create_ticket', ticket: { id: 'GK-90', title: 'Offline', ticketType: 'narrativo', assignees: ['Ana', 'Luis'] } });
  enqueueOfflineOp(st, 'u1', 'p1', { opId: 'op_2', kind: 'update_ticket', ticketId: 'GK-90', baseRev: 1, patch: { state: 'en_curso', notes: 'Borrador local', comment: 'Avance sin red' } });
  assert.equal(readOfflineQueue(st, 'u1', 'p1').length, 2);
  const proj = applyOpsToProject({ project: { id: 'p1' }, tickets: [], events: [] }, readOfflineQueue(st, 'u1', 'p1'));
  assert.equal(proj.tickets.length, 1);
  assert.equal(proj.tickets[0].state, 'en_curso');
  assert.equal(proj.tickets[0].assignees.length, 2);
  assert.equal(proj.tickets[0]._offlineDirty, true);
  assert.equal(proj.events.length, 2);
  removeOfflineOps(st, 'u1', 'p1', ['op_1']);
  assert.equal(readOfflineQueue(st, 'u1', 'p1').length, 1);
});

test('Paquete EDT-DELTA/1 valida SHA-256 y rechaza manipulacion', async () => {
  const pkt = await buildDeltaPacket({ projectId: 'p1', author: 'Clara', ops: [{ opId: 'op_a', kind: 'update_ticket', ticketId: 'T1', patch: { state: 'revision' } }] });
  assert.equal(pkt.protocol, 'EDT-DELTA/1');
  assert.equal((await verifyDeltaPacket(pkt)).ok, true);
  const tampered = structuredClone(pkt);
  tampered.ops[0].patch.state = 'aprobado';
  assert.equal((await verifyDeltaPacket(tampered)).error, 'HASH_NO_COINCIDE');
});

test('Conciliacion une assignees y detecta conflicto en rev desactualizada sin pisar', async () => {
  const baseProj = {
    project: { id: 'p1' },
    tickets: [{ id: 'T1', title: 'Base', notes: 'Version servidor', revision: 3, assignees: normalizeAssignees(['Ana']) }],
    events: []
  };
  const pkt = await buildDeltaPacket({
    projectId: 'p1', author: 'Mateo',
    ops: [{ opId: 'op_m', kind: 'update_ticket', ticketId: 'T1', baseRev: 1, patch: { notes: 'Version vieja', proof: 'Evidencia nueva', assignees: ['Luis'] } }]
  });
  const res = await reconcileDeltaPacket(baseProj, pkt);
  assert.equal(res.ok, true);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].field, 'notes');
  assert.equal(res.project.tickets[0].notes, 'Version servidor');
  assert.equal(res.project.tickets[0].proof, 'Evidencia nueva');
  assert.deepEqual(res.project.tickets[0].assignees.map(a => a.label), ['Ana', 'Luis']);
  assert.equal(res.appliedOps.length, 1);
  const res2 = await reconcileDeltaPacket(res.project, pkt);
  assert.equal(res2.applied.length, 0);
  assert.equal(res2.skipped[0].reason, 'YA_APLICADA');
  const merged = applyOpsToProject(baseProj, [{ opId: 'op_u', kind: 'assign_ticket', ticketId: 'T1', patch: { assignees: ['Carlos'] } }]);
  assert.deepEqual(merged.tickets[0].assignees.map(a => a.label), ['Ana', 'Carlos']);
});
