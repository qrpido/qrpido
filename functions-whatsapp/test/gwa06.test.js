'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const HTML_PATH = path.join(PUBLIC_DIR, 'geokatu-whatsapp-cmv.html');
const CSS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/styles.css');
const JS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/app.js');

test('GWA-06: Auditoría estricta de UI Vanilla JS Offline-First (0 CDN, 0 emojis, 0 alert/confirm/prompt, 0 secretos)', async (t) => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const js = fs.readFileSync(JS_PATH, 'utf8');
  const combined = `${html}\n${css}\n${js}`;

  await t.test('Cero dependencias CDN externas (http:// o https://)', () => {
    assert.equal(/https?:\/\//i.test(combined), false, 'Se detectó URL externa o CDN en la UI');
  });

  await t.test('Cero emojis nativos Unicode en HTML, CSS y JS', () => {
    const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRx.test(combined), false, 'Se detectó emoji nativo en la UI');
  });

  await t.test('Cero llamadas a alert(), confirm() o prompt()', () => {
    assert.equal(/\b(alert|confirm|prompt)\s*\(/i.test(js), false, 'Se detectó diálogo bloqueante nativo');
  });

  await t.test('Cero exposición de secretos Meta/Gemini y aislamiento estricto por comercioId', () => {
    assert.equal(/WA_META_ACCESS_TOKEN|WA_META_APP_SECRET|GEMINI_API_KEY|EAA[A-Za-z0-9]{15,}/i.test(combined), false);
    assert.match(js, /p\.comercioId === estado\.comercioId/);
    assert.match(js, /c\.comercioId === estado\.comercioId/);
  });

  await t.test('Cumple estética dark glassmorphism, proporción áurea, micro-SVG inline y protección contra desborde horizontal', () => {
    assert.match(css, /backdrop-filter:\s*blur\(/);
    assert.match(css, /1\.618fr/);
    assert.match(css, /overflow-x:\s*hidden/);
    assert.match(html, /<svg\b/);
    assert.match(html, /id="btn-toggle-bot"/);
    assert.match(html, /id="preordenes-list"/);
    assert.match(html, /id="conversaciones-list"/);
    assert.match(html, /id="form-config"/);
  });
});
