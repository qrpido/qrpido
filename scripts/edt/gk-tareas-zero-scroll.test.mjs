import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
const css = fs.readFileSync('public/edt/v-edt-vivo-1/edt-vivo.css', 'utf8');

test('Tareas Zero-Scroll: bloquea scroll vertical y conserva desplazamiento horizontal', () => {
  assert.match(css, /\.viewport\.is-proj-zero\{[^}]*overflow:hidden!important/);
  assert.match(css, /\.zt-deck\{[^}]*overflow-x:auto;overflow-y:hidden!important;scroll-snap-type:x mandatory/);
  assert.match(css, /\.zt-pane\{[^}]*overflow:hidden!important/);
  assert.match(css, /\.h-scroll\{[^}]*overflow-x:auto;overflow-y:hidden/);
});

test('Tareas Zero-Scroll: expone Drive/Buzon y Exportar/Importar JSON en franja superior compacta', () => {
  assert.match(app, /vp\.classList\.add\('is-proj-zero'\)/);
  assert.match(app, /vp\.classList\.remove\('is-proj-zero'\)/);
  assert.match(app, /'data-proj-action': 'mailbox'/);
  assert.match(app, /'data-proj-action': 'export'/);
  assert.match(app, /'data-proj-action': 'import'/);
  assert.match(app, /openBuzonModal/);
  assert.match(app, /renderMailboxCard\(S\.proj\)/);
  assert.match(app, /renderCentroVisual\(/);
});
