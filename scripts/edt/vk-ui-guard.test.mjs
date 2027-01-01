import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const files = [
  'public/edt/v-edt-vivo-1/videkode-motor.mjs',
  'public/edt/v-edt-vivo-1/videkode-ui.mjs',
  'public/edt/v-edt-vivo-1/videkode-bridge.js',
  'public/edt/v-edt-vivo-1/videkode.css',
  'public/edt/v-edt-vivo-1/centro-offline.mjs'
];

test('videKode UI: cero select nativos, cero alert/confirm/prompt y cero emojis', () => {
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    assert.doesNotMatch(src, /<select\b|\b(alert|confirm|prompt)\s*\(/i, `Nativo prohibido en ${f}`);
    if (f.includes('videkode')) assert.doesNotMatch(src, emojiRe, `Emoji detectado en ${f}`);
  }
});

test('videKode UI: rescate automatico, archivo permanente, puente directo al tablero y descarga/compartir IA', () => {
  const ui = fs.readFileSync('public/edt/v-edt-vivo-1/videkode-ui.mjs', 'utf8');
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.ok(ui.includes('vk_inspection_archive_v1') && ui.includes('vk_last_finished_inspection'));
  assert.ok(ui.includes('Guardar y Continuar') && ui.includes('Compartir con IA') && ui.includes('Descargar .md'));
  assert.ok(app.includes('window.__VK_EDT_BRIDGE__') && app.includes('saveInspectionTicket'));
  assert.ok(app.includes('ticketId: locTk.id,'), 'Falta fix locTk.id en catch offline de modalNuevoTicket');
});

test('videKode UI: cableado v=vk6 en edt.html y precache v20 en sw-edt.js', () => {
  const html = fs.readFileSync('public/edt.html', 'utf8');
  const sw = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  assert.match(html, /videkode\.css\?v=vk6/);
  assert.match(html, /videkode-ui\.mjs\?v=vk6/);
  assert.match(sw, /edt-sovereign-gk80r4-sa12-v20/);
  for (const a of ['videkode.css?v=vk6', 'videkode-motor.mjs?v=vk6', 'videkode-ui.mjs?v=vk6', 'videkode-bridge.js?v=vk6']) {
    assert.ok(sw.includes(a), `Falta en precache SW: ${a}`);
  }
});
