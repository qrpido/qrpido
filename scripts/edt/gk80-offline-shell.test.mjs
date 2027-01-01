import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('GK80 sw-edt.js precachea /edt y excluye /edt-api y origenes externos', () => {
  const sw = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  assert.match(sw, /edt-sovereign-gk80r4/);
  assert.match(sw, /\/edt\/v-edt-vivo-1\/boveda-local\.mjs\?v=gk80r2/);
  assert.match(sw, /\/edt\/v-edt-vivo-1\/lock-ui\.mjs\?v=gk80r2/);
  assert.match(sw, /url\.pathname\.startsWith\('\/edt-api'\)/);
  assert.match(sw, /url\.origin !== self\.location\.origin/);
});

test('GK80 firebase.json expone Service-Worker-Allowed /edt solo para /edt/sw-edt.js', () => {
  const fb = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  const hosting = Array.isArray(fb.hosting) ? fb.hosting[0] : fb.hosting;
  const rule = (hosting.headers || []).find(h => h.source === '/edt/sw-edt.js');
  assert.ok(rule, 'Falta regla /edt/sw-edt.js en firebase.json');
  assert.ok(rule.headers.some(h => h.key === 'Service-Worker-Allowed' && h.value === '/edt'));
});

test('GK80 edt.html y app.mjs cablean modo 100% local, candado PIN/Patron y SW', () => {
  const html = fs.readFileSync('public/edt.html', 'utf8');
  assert.match(html, /id="btn-offline-enter"/);
  assert.match(html, /app\.mjs\?v=[a-z0-9._-]+/);
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /from '\.\/boveda-local\.mjs\?v=gk80r2'/);
  assert.match(app, /from '\.\/lock-ui\.mjs\?v=gk80r2'/);
  assert.match(app, /navigator\.serviceWorker\.register\('\/edt\/sw-edt\.js', \{ scope: '\/edt' \}\)/);
  assert.match(app, /async function entrarModoLocal\(\)/);
  assert.match(app, /async function modalConfigurarCandado\(\)/);
  assert.doesNotMatch(fs.readFileSync('public/edt/v-edt-vivo-1/lock-ui.mjs', 'utf8'), /el\('select'/);
});
