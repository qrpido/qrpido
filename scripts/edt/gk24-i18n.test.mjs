import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('GK-24: catálogo ES/EN íntegro (297 claves), sin imports rotos ni false en DOM', () => {
  const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));
  const esKeys = Object.keys(dict.es).sort();
  const enKeys = Object.keys(dict.en).sort();
  assert.ok(esKeys.length >= 297);
  assert.deepEqual(esKeys, enKeys);
  assert.equal(dict.es['file.empty'], 'Ningún archivo seleccionado');

  const vars = s => JSON.stringify(s.match(/\{\w+\}/g)?.sort() || []);
  for (const k of esKeys) {
    assert.ok(dict.es[k].trim(), `es.${k} vacío`);
    assert.ok(dict.en[k].trim(), `en.${k} vacío`);
    assert.equal(vars(dict.es[k]), vars(dict.en[k]), `placeholders distintos en ${k}`);
  }

  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  const html = fs.readFileSync('public/edt.html', 'utf8');
  const css = fs.readFileSync('public/edt/v-edt-vivo-1/edt-vivo.css', 'utf8');

  assert.equal(app.includes('./i18n.mjs'), false);
  assert.equal(app.includes('about:blank'), false);
  assert.equal(app.includes("e?.message==='DEMO'"), false);
  assert.equal(app.includes('faceBox.append(reviewBar,'), false);
  assert.ok(app.includes("from './api.mjs'"));
  assert.match(html, /edt-vivo\.css\?v=[a-z0-9_-]+/i);
  assert.match(html, /app\.mjs\?v=[a-z0-9_-]+/i);
  assert.ok(css.includes('.lang-toggle'));
});
