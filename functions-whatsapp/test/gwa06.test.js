'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const PUBLIC_DIR = path.resolve(__dirname, '../../public');
const HTML_PATH = path.join(PUBLIC_DIR, 'geokatu-whatsapp-cmv.html');
const CSS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/styles.css');
const JS_PATH = path.join(PUBLIC_DIR, 'wa-cmv/app.js');
const WIZ_PATH = path.join(PUBLIC_DIR, 'wa-cmv/wizard.js');
const AUD_PATH = path.join(PUBLIC_DIR, 'wa-cmv/auditor-tinder.js');

test('GWA-06 + GWA-09b + GWA-10 r6: Auditoría estricta de UI Zero-Scroll 100dvh (0 CDN, Auth /__/firebase/, 0 emojis, 0 dialogs, 0 secretos)', async (t) => {
  const html = fs.readFileSync(HTML_PATH, 'utf8');
  const css = fs.readFileSync(CSS_PATH, 'utf8');
  const js = fs.readFileSync(JS_PATH, 'utf8');
  const wiz = fs.readFileSync(WIZ_PATH, 'utf8');
  const aud = fs.readFileSync(AUD_PATH, 'utf8');
  const combined = `${html}\n${css}\n${js}\n${wiz}\n${aud}`;

  await t.test('Cero dependencias CDN externas (scripts/links solo locales o /__/firebase/)', () => {
    assert.equal(/<(?:script|link)[^>]+https?:\/\//i.test(html), false, 'Se detectó CDN externo en HTML');
    assert.equal(/@import\s+[^;]*https?:\/\//i.test(css), false, 'Se detectó @import CDN en CSS');
    const urls = combined.match(/https?:\/\/[^\s'"`<>]+/gi) || [];
    for (const u of urls) {
      assert.equal(
        u,
        'https://us-central1-geo-katu.cloudfunctions.net/waWebhook',
        `URL externa no autorizada en UI: ${u}`
      );
    }
  });

  await t.test('Auth nativo de Firebase Hosting sin CDN y carga de módulos desacoplados (wizard.js + auditor-tinder.js)', () => {
    assert.match(html, /src="\/__\/firebase\/firebase-app-compat\.js"/);
    assert.match(html, /src="\/__\/firebase\/firebase-auth-compat\.js"/);
    assert.match(html, /src="\/__\/firebase\/init\.js"/);
    assert.match(html, /src="\.\/wa-cmv\/wizard\.js"/);
    assert.match(html, /src="\.\/wa-cmv\/auditor-tinder\.js"/);
    assert.match(html, /id="auth-gate-banner"/);
    assert.match(html, /Inicia sesión en GEOKATU/);
    assert.match(html, /id="webhook-url-display"/);
    assert.match(html, /id="btn-copy-webhook"/);
    assert.match(js, /onAuthStateChanged/);
    assert.match(js, /getIdToken/);
    assert.match(js, /\?comercioId=/);
  });

  await t.test('Cero emojis nativos Unicode en HTML, CSS, app.js, wizard.js y auditor-tinder.js', () => {
    const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
    assert.equal(emojiRx.test(combined), false, 'Se detectó emoji nativo en la UI');
  });

  await t.test('Cero llamadas a alert(), confirm() o prompt()', () => {
    assert.equal(/\b(alert|confirm|prompt)\s*\(/i.test(`${js}\n${wiz}\n${aud}`), false, 'Se detectó diálogo bloqueante nativo');
  });

  await t.test('Cero exposición de secretos Meta/Gemini y aislamiento estricto por comercioId', () => {
    assert.equal(/WA_META_ACCESS_TOKEN|WA_META_APP_SECRET|GEMINI_API_KEY|EAA[A-Za-z0-9]{15,}/i.test(combined), false);
    assert.match(js, /p\.comercioId === estado\.comercioId/);
    assert.match(js, /c\.comercioId === estado\.comercioId/);
  });

  await t.test('Cumple arquitectura 100dvh Zero-Scroll, dark glassmorphism #07090e/#ff6b00, dock 5 pestañas y mecánica Tinder inmueble.html', () => {
    assert.match(css, /height:\s*100dvh/);
    assert.match(css, /overflow:\s*hidden/);
    assert.match(css, /overflow-x:\s*hidden/);
    assert.match(css, /backdrop-filter:\s*blur\(/);
    assert.match(css, /#07090e/i);
    assert.match(css, /#ff6b00/i);
    assert.match(css, /#00ff64/i);
    assert.match(css, /#facc15/i);
    assert.match(css, /safe-area-inset-bottom/);
    assert.match(html, /id="app-root"/);
    assert.match(html, /<svg\b/);
    assert.match(html, /id="card-tarea-auditoria"/);
    assert.match(html, /id="btn-continuar-auditoria"/);
    assert.match(html, /class="story-barras"/);
    assert.match(html, /id="sello-aprobar"/);
    assert.match(html, /id="sello-editar"/);
    assert.match(html, /id="btn-audit-rewind"/);
    assert.match(html, /class="bottom-sheet-contenido/);
    assert.match(html, /id="form-config"/);
    assert.match(html, /id="form-simulador"/);
    assert.match(html, /id="btn-export-json"/);
  });
});
