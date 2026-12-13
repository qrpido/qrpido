import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildAiPrompt } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

test('GK-31: anotador visual genera prompt estructurado para IA con múltiples puntos', () => {
  const prompt = buildAiPrompt({
    projectName: 'PYRORIG',
    view: 'proyecto',
    lang: 'es',
    notes: [
      { selector: 'button.btn.primary', componentId: 'btn-save', label: 'Guardar', note: 'Hacerlo más grande' },
      { selector: 'div.card', componentId: '', label: 'Resumen', note: 'Quitar espacio extra arriba' }
    ]
  });
  assert.ok(prompt.includes('PYRORIG'));
  assert.ok(prompt.includes('1. button.btn.primary [data-edt-id="btn-save"]'));
  assert.ok(prompt.includes('Hacerlo más grande'));
  assert.ok(prompt.includes('2. div.card'));
});

test('GK-31: botón (?), etiquetas visibles en Nueva tarea y fix de voz en Android integrados', () => {
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));
  assert.ok(app.includes('rec.continuous = false'));
  assert.ok(app.includes("L('ann.helpBtn')"));
  assert.ok(app.includes("field('task.lblMod'"));
  assert.equal(Object.keys(dict.es).length, Object.keys(dict.en).length);
});
