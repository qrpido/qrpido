import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildP2pPacket,
  verifyP2pPacket,
  mergeP2pPacket,
  shareP2pPacket,
  bindNativeNearbyListener
} from '../../public/edt/v-edt-vivo-1/p2p-sync.mjs';

test('GK80 P2P construye paquete firmado EDT-P2P/1 y rechaza alteracion', async () => {
  const proj = {
    project: { id: 'loc-camp1', name: 'Campamento', goal: 'Sin señal' },
    tickets: [{ id: 'T-1', title: 'Agua', state: 'pendiente', revision: 1 }],
    events: [{ at: '2026-12-17T18:00:00Z', actorLabel: 'Zamyr', event: 'Inicio' }]
  };
  const pkt = await buildP2pPacket({ project: proj, sender: 'Zamyr' });
  assert.equal(pkt.protocol, 'EDT-P2P/1');
  assert.match(pkt.sha256, /^[a-f0-9]{64}$/);
  assert.equal((await verifyP2pPacket(pkt)).ok, true);

  const tampered = structuredClone(pkt);
  tampered.tickets[0].state = 'aprobado';
  assert.equal((await verifyP2pPacket(tampered)).error, 'HASH_NO_COINCIDE');
});

test('GK80 P2P concilia sin pisar conflictos, une assignees y crea nuevas tareas', async () => {
  const localProj = {
    project: { id: 'loc-camp1', name: 'Campamento', goal: 'Sin señal' },
    tickets: [
      { id: 'T-1', title: 'Agua', state: 'activo', notes: 'Nota local más reciente', proof: '', revision: 3, assignees: [{ id: 'ana', label: 'Ana' }] }
    ],
    events: []
  };
  const peerProj = {
    project: { id: 'loc-camp1', name: 'Campamento', goal: 'Sin señal' },
    tickets: [
      { id: 'T-1', title: 'Agua', state: 'activo', notes: 'Nota vieja del par', proof: 'Foto del tanque', revision: 2, assignees: [{ id: 'luis', label: 'Luis' }] },
      { id: 'T-2', title: 'Panel solar', state: 'pendiente', revision: 1, assignees: [{ id: 'clara', label: 'Clara' }] }
    ],
    events: [{ at: '2026-12-17T18:10:00Z', actorLabel: 'Luis', ticketId: 'T-2', event: 'Creada en campo' }]
  };

  const pkt = await buildP2pPacket({ project: peerProj, sender: 'Luis' });
  const res = await mergeP2pPacket(localProj, pkt);
  assert.equal(res.ok, true);
  assert.equal(res.created, 1);
  assert.equal(res.updated, 1);
  assert.equal(res.conflicts.length, 1);
  assert.equal(res.conflicts[0].field, 'notes');

  const t1 = res.project.tickets.find(t => t.id === 'T-1');
  assert.equal(t1.notes, 'Nota local más reciente');
  assert.equal(t1.proof, 'Foto del tanque');
  assert.deepEqual(t1.assignees.map(a => a.label), ['Ana', 'Luis']);
  assert.equal(res.appliedOps.length, 2);

  // Proyecto distinto debe ser rechazado
  const wrong = await mergeP2pPacket({ project: { id: 'otro-id' }, tickets: [], events: [] }, pkt);
  assert.equal(wrong.ok, false);
  assert.equal(wrong.error, 'PROYECTO_DISTINTO');
});

test('GK80 P2P usa puente nativo KatuNearby cuando esta disponible y escucha eventos entrantes', async () => {
  const sent = [];
  const listeners = new Map();
  const fakeWin = {
    KatuNearby: { sendPacket: async raw => { sent.push(raw); } },
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: ev => listeners.delete(ev)
  };
  const pkt = await buildP2pPacket({
    project: { project: { id: 'p1', name: 'Demo' }, tickets: [], events: [] },
    sender: 'NodoA'
  });
  const out = await shareP2pPacket({ packet: pkt, win: fakeWin, doc: null });
  assert.equal(out.ok, true);
  assert.equal(out.via, 'nearby_native');
  assert.equal(sent.length, 1);

  const received = [];
  const unbind = bindNativeNearbyListener({ win: fakeWin, onPacket: (raw, peer) => received.push({ raw, peer }) });
  listeners.get('katu:p2p-packet')({ detail: { raw: sent[0], peer: 'Redmi-B' } });
  assert.equal(received.length, 1);
  assert.equal(received[0].peer, 'Redmi-B');
  unbind();
  assert.equal(listeners.has('katu:p2p-packet'), false);
});

test('GK80 P2P cableado en app.mjs y precacheado en sw-edt.js sin select nativos', () => {
  const p2p = fs.readFileSync('public/edt/v-edt-vivo-1/p2p-sync.mjs', 'utf8');
  assert.doesNotMatch(p2p, /el\('select'/);
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /from '\.\/p2p-sync\.mjs\?v=gk80r3'/);
  assert.match(app, /'data-proj-action': 'p2p-sync'/);
  assert.match(app, /bindNativeNearbyListener/);
  const sw = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  assert.match(sw, /p2p-sync\.mjs\?v=gk80r3/);
});
