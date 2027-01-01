import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DEFAULT_ADN, sanitizeAdn, maskSecrets, interpolateCommand,
  validateGate, computeRouteProgress, diagnoseTerminal,
  buildPreviewUrl, normalizeTargetUrl, canonicalRoute,
  removeNoteAndReindex, buildInspectionMarkdown, buildInspectionJson,
  upsertArchiveEntry, exportMissionJson, normText, ROUTES
} from '../../public/edt/v-edt-vivo-1/videkode-motor.mjs';

test('videKode motor: censura secretos, sanitiza ADN y arranca con 0 enlaces inventados', () => {
  const dirty = 'Authorization: Bearer super_secret_token_999 apikey=AIzaSyA123456789012345678901234567890';
  const clean = maskSecrets(dirty);
  assert.doesNotMatch(clean, /super_secret_token_999/);
  assert.doesNotMatch(clean, /AIzaSyA/);
  const adn = sanitizeAdn({ domain: 'https://VideKode.com/ruta', projectId: 'VideKode-App' });
  assert.equal(adn.domain, 'videkode.com');
  assert.equal(adn.projectId, 'videkode-app');
  assert.deepEqual(adn.targets, []);
});

test('videKode motor: rutas canonicas, reordenamiento de marcas y export Markdown/JSON de inspeccion', () => {
  assert.equal(canonicalRoute('https://www.geokatu.com/pyrorig'), '/pyrorig');
  assert.equal(normalizeTargetUrl('https://www.'), '');
  const after = removeNoteAndReindex([{ id: 'a' }, { id: 'b' }, { id: 'c' }], 'b');
  assert.deepEqual(after.map(x => [x.id, x.order]), [['a', 1], ['c', 2]]);

  const entry = {
    id: 'insp-1', at: 1735732800000, title: 'Auditoria 2 vistas',
    projectName: 'videKode_', mission: 'Interfaz', ticketId: 'T-99',
    marks: [
      { tool: 'dom', route: 'https://www.geokatu.com/edt', selector: 'button#go', comment: 'Alinear boton' },
      { tool: 'rect', route: '/pyrorig', rect: { x: 5, y: 10, w: 80, h: 20 }, comment: 'Ajustar margen' }
    ]
  };
  const md = buildInspectionMarkdown(entry);
  assert.match(md, /# Auditoria 2 vistas[\s\S]*### #1 · DOM · `\/edt`[\s\S]*### #2 · Marco libre · `\/pyrorig`/);
  const js = buildInspectionJson(entry);
  assert.equal(js.format, 'videKode-inspection/1');
  assert.equal(js.marks.length, 2);
  const arch = upsertArchiveEntry([entry], { ...entry, title: 'Actualizada' });
  assert.equal(arch.length, 1);
  assert.equal(arch[0].title, 'Actualizada');
});

test('videKode motor: compuertas, diagnostico offline y cero nativos', () => {
  const mDom = ROUTES.r01_pwa.missions.find(m => m.id === 'M01');
  const mFb = ROUTES.r01_pwa.missions.find(m => m.id === 'M03');
  assert.equal(interpolateCommand(mFb.command, { ...DEFAULT_ADN, projectId: 'videkode-app' }), 'firebase use --add videkode-app');
  assert.equal(validateGate(mDom, 'videkode.com').level, 'comprobado');
  const d1 = diagnoseTerminal('PermissionError: Permission denied token=abcd123456');
  assert.equal(d1.matched, true);
  assert.doesNotMatch(d1.sanitizedLog, /abcd123456/);
  const prog = computeRouteProgress('r01_pwa', { M00: { passed: true, level: 'declarado', value: 'x' } });
  assert.equal(prog.current.id, 'M01');
  assert.equal(normText('Operación'), 'operacion');
  assert.equal(exportMissionJson({ projectName: 'videKode_', adn: DEFAULT_ADN, mission: prog.current, gateState: {} }).format, 'videKode-mission/1');
  const src = fs.readFileSync('public/edt/v-edt-vivo-1/videkode-motor.mjs', 'utf8');
  assert.doesNotMatch(src, /<select\b|\b(alert|confirm|prompt)\s*\(/i);
});
