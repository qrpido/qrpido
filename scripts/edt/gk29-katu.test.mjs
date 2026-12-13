import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evaluateKatuState, resolveKatuCommand } from '../../public/edt/v-edt-vivo-1/katu.mjs';

test('GK-29: KATU detecta entregas por revisar, bloqueos, cercanía de hito y modo offline', () => {
  const projReview = {
    project: { id: 'p1', name: 'PYRORIG' },
    tickets: [
      { id: 'R15', title: 'Peso', state: 'revision', deps: [] },
      { id: 'R16', title: 'Secundario', state: 'pendiente', deps: ['R15'] }
    ]
  };
  const s1 = evaluateKatuState({ view: 'proyecto', proj: projReview, projects: [{ id: 'p1' }], online: true });
  assert.equal(s1.mood, 'alert');
  assert.equal(s1.action, 'openTicket');
  assert.equal(s1.targetId, 'R15');

  const projBlocked = {
    project: { id: 'p1', name: 'PYRORIG' },
    tickets: [
      { id: 'R15', title: 'Peso', state: 'bloqueado', deps: [] },
      { id: 'R16', title: 'Secundario', state: 'pendiente', deps: ['R15'] }
    ]
  };
  const s2 = evaluateKatuState({ view: 'proyecto', proj: projBlocked, projects: [{ id: 'p1' }], online: true });
  assert.equal(s2.mood, 'sad');
  assert.equal(s2.action, 'filterBlocked');

  const projAlmost = {
    project: { id: 'p1', name: 'PYRORIG' },
    tickets: [
      { id: 'T1', title: 'A', state: 'aprobado', deps: [] },
      { id: 'T2', title: 'B', state: 'aprobado', deps: [] },
      { id: 'T3', title: 'C', state: 'aprobado', deps: [] },
      { id: 'T4', title: 'D', state: 'pendiente', deps: [] }
    ]
  };
  const s3 = evaluateKatuState({ view: 'proyecto', proj: projAlmost, projects: [{ id: 'p1' }], online: true });
  assert.equal(s3.mood, 'excited');
  assert.equal(s3.vars.left, 1);
  assert.equal(s3.vars.target, 100);
  assert.equal(s3.targetId, 'T4');

  const sOff = evaluateKatuState({ view: 'inicio', projects: [{ id: 'p1' }], online: false });
  assert.equal(sOff.mood, 'alert');
  assert.equal(sOff.msgKey, 'katu.msgOffline');
});

test('GK-29: comandos rápidos locales de KATU y paridad ES/EN', () => {
  const proj = {
    project: { id: 'p1' },
    tickets: [
      { id: 'A1', state: 'aprobado', deps: [] },
      { id: 'A2', state: 'pendiente', deps: ['A1'] },
      { id: 'A3', state: 'pendiente', deps: ['A2'] }
    ]
  };
  const r1 = resolveKatuCommand('¿qué sigue ahora?', { proj });
  assert.equal(r1.action, 'openTicket');
  assert.equal(r1.targetId, 'A2');

  const r2 = resolveKatuCommand('ver bloqueadas', { proj });
  assert.equal(r2.action, 'filterBlocked');
  assert.equal(r2.vars.count, 1);

  const r3 = resolveKatuCommand('open map', { proj });
  assert.equal(r3.action, 'projectMap');

  const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /\.\/katu\.mjs\?v=[a-z0-9_-]+/i);
  assert.ok(dict.es['katu.msgBlocked'] && dict.en['katu.msgBlocked']);
});

test('GK-30: KATU detecta tarea activa detenida por más de 24h', () => {
  const now = Date.parse('2026-12-13T17:00:00Z');
  const projStalled = {
    project: { id: 'p1', name: 'PYRORIG' },
    tickets: [
      { id: 'R15', title: 'Peso', state: 'activo', updatedAt: '2026-12-11T10:00:00Z', deps: [] }
    ],
    events: []
  };
  const s = evaluateKatuState({ view: 'proyecto', proj: projStalled, projects: [{ id: 'p1' }], online: true, now });
  assert.equal(s.mood, 'sad');
  assert.equal(s.msgKey, 'katu.msgStalled');
  assert.equal(s.targetId, 'R15');
});
