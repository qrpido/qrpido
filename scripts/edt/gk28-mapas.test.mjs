import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeProjectMapData, getPlatformConfigMap } from '../../public/edt/v-edt-vivo-1/maps.mjs';

test('GK-28: mapa por proyecto calcula capas topológicas, enlaces, hitos y alertas', () => {
  const tickets = [
    { id: 'A1', title: 'Base', mission: 'Core / Init', state: 'aprobado', deps: [] },
    { id: 'A2', title: 'Motor', mission: 'Core / Engine', state: 'revision', deps: ['A1'] },
    { id: 'A3', title: 'Export', mission: 'Core / Engine', state: 'pendiente', deps: ['A2'] },
    { id: 'B1', title: 'UI', mission: 'UI', state: 'pendiente', deps: ['A1'] }
  ];
  const d = computeProjectMapData({ id: 'proj-1', name: 'PYRORIG' }, tickets);
  assert.equal(d.total, 4);
  assert.equal(d.approved, 1);
  assert.equal(d.pct, 25);
  assert.equal(d.nextTarget, 50);
  assert.equal(d.neededApproved, 1);
  assert.equal(d.available, 1); // B1 lista (A1 aprobada)
  assert.equal(d.blocked, 1);   // A3 bloqueada por A2
  assert.equal(d.alertType, 'blocked');
  assert.equal(d.layers.length, 3); // L0: A1, L1: A2 & B1, L2: A3
  assert.equal(d.edges.length, 3);
});

test('GK-28: mapa general de plataforma calcula estaciones activas y claves i18n en ES/EN', () => {
  const cfg = getPlatformConfigMap({
    projects: [{ id: 'p1' }],
    user: { emailVerified: true },
    katuOn: true,
    bridgeKeys: [{ active: true }],
    online: true
  });
  assert.equal(cfg.done, 7);
  assert.equal(cfg.pct, 100);

  const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /\.\/maps\.mjs\?v=[a-z0-9_-]+/i);
  assert.ok(dict.es['map.platformBtn']);
  assert.ok(dict.en['map.platformBtn']);
});
