'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const HTML_PATH = path.join(PUBLIC_DIR, 'geokatu-whatsapp-cmv.html');
const CSS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/styles.css');
const JS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/app.js');

test('GWA-06 + GWA-09b: Auditoría estricta de UI Vanilla JS Offline-First (0 CDN, Auth /__/firebase/, 0 emojis, 0 alert/confirm/prompt, 0 secretos)', async (t) => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const js = fs.readFileSync(JS_PATH, 'utf8');
  const combined = `${html}\n${css}\n${js}`;

  await t.test('Cero dependencias CDN externas (scripts/links solo locales o /__/firebase/)', () => {
    assert.equal(/<(?:script|link)[^>]+https?:\/\//i.test(html), false, 'Se detectó CDN externo en HTML');
    assert.equal(/@import\s+[^;]*https?:\/\//i.test(css), false, 'Se detectó @import CDN en CSS');
    // Cualquier URL https en JS solo puede ser el endpoint propio de waWebhook para copiar en pantalla
    const urls = combined.match(/https?:\/\/[^\s'"`<>]+/gi) || [];
    for (const u of urls) {
      assert.equal(
        u,
        'https://us-central1-geo-katu.cloudfunctions.net/waWebhook',
        `URL externa no autorizada en UI: ${u}`
      );
    }
  });

  await t.test('Auth nativo de Firebase Hosting sin CDN y estado controlado sin sesión (GWA-09b)', () => {
    assert.match(html, /src="\/__\/firebase\/firebase-app-compat\.js"/);
    assert.match(html, /src="\/__\/firebase\/firebase-auth-compat\.js"/);
    assert.match(html, /src="\/__\/firebase\/init\.js"/);
    assert.match(html, /id="auth-gate-banner"/);
    assert.match(html, /Inicia sesión en GEOKATU/);
    assert.match(html, /id="webhook-url-display"/);
    assert.match(html, /id="btn-copy-webhook"/);
    assert.match(js, /onAuthStateChanged/);
    assert.match(js, /getIdToken/);
    assert.match(js, /\?comercioId=/);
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
