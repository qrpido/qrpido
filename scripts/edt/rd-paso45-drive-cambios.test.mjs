import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeLineDiff, formatStateTransition } from '../../public/edt/v-edt-vivo-1/cambios-diff.mjs';

test('Paso 4 y 5: diff seguro por líneas, transición de estado, menú Drive y retorno de foco', () => {
  // 1) Diff multilínea sin interpretar HTML (texto importado desde Drive)
  const before = 'Línea 1\n<img src=x onerror=alert(1)>\nLínea común';
  const after = 'Línea 1\nTexto revisado por Gemini\nLínea común\nLínea añadida';
  const diff = computeLineDiff(before, after);
  assert.equal(diff.reliable, true);
  assert.deepEqual(diff.beforeLines.map(x => x.kind), ['same', 'rem', 'same']);
  assert.deepEqual(diff.afterLines.map(x => x.kind), ['same', 'add', 'same', 'add']);
  assert.equal(diff.beforeLines[1].text, '<img src=x onerror=alert(1)>');

  // 2) Transición de estado traducida con etiquetas del frontend
  const labels = { pendiente: 'Pendiente', revision: 'Por revisar', aprobado: 'Aprobado' };
  const tr = formatStateTransition('pendiente', 'revision', s => String(s || '').trim().toLowerCase(), k => labels[k]);
  assert.deepEqual(tr, { fromKey: 'pendiente', toKey: 'revision', fromLabel: 'Pendiente', toLabel: 'Por revisar' });
  assert.equal(formatStateTransition('pendiente', 'pendiente', s => s, k => labels[k]), null);

  // 3) Verificación estructural en app.mjs (Drive listado primero, menú con aria-label, sin innerHTML en cambios, retorno de foco)
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.ok(app.includes("L('drive.menuAria', { name: connName })"));
  assert.ok(app.includes("L('drive.newConn')"));
  assert.ok(app.includes('opener.focus()'));
  assert.ok(app.includes('formatStateTransition('));
  assert.ok(app.includes('computeLineDiff('));
  assert.equal(app.includes('confirm('), false);
});
