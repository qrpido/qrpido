import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { esWebViewIncrustado, conectarDrive61, panelDrive61 } from '../../public/edt/v-edt-vivo-1/drive61.mjs';

test('GK70 manifest-edt.json y edt.html cumplen contrato PWA aislado', () => {
  const manifest = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/manifest-edt.json', 'utf8'));
  assert.equal(manifest.start_url, '/edt');
  assert.equal(manifest.scope, '/edt');
  assert.equal(manifest.display, 'standalone');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 1);
  const html = fs.readFileSync('public/edt.html', 'utf8');
  assert.match(html, /<link rel="manifest" href="\/edt\/v-edt-vivo-1\/manifest-edt\.json(?:\?v=[a-z0-9._-]+)?">/);
  assert.match(html, /manifest-src 'self'/);
});

test('GK70 esWebViewIncrustado detecta Android WebView e in-app browsers sin bloquear Chrome', () => {
  const wvAndroid = 'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/126.0.0.0 Mobile Safari/537.36';
  const wvIg = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Instagram 330.0.0.0';
  const chromeMob = 'Mozilla/5.0 (Linux; Android 14; Redmi Note 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  assert.equal(esWebViewIncrustado(wvAndroid), true);
  assert.equal(esWebViewIncrustado(wvIg), true);
  assert.equal(esWebViewIncrustado(chromeMob), false);
  assert.equal(esWebViewIncrustado(''), false);
});

test('GK70 conectarDrive61 y panelDrive61 bloquean OAuth en WebView sin cargar GIS', async () => {
  const wvUa = 'Mozilla/5.0 (Linux; Android 14; Mobile; wv) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
  let sent = 0, loads = 0;
  assert.throws(() => conectarDrive61({
    clientId: '123-demo.apps.googleusercontent.com',
    mode: 'conectado',
    userAgent: wvUa,
    send: () => { sent++; },
    oauth: { initCodeClient: () => ({ requestCode() {} }) }
  }), /WEBVIEW_PROHIBIDO/);
  assert.equal(sent, 0);

  const doc = { createElement: () => ({ isConnected: true, children: [], setAttribute() {}, append(...c) { this.children.push(...c); } }) };
  const box = panelDrive61({
    lang: 'es', uid: 'u1', currentUid: () => 'u1', permitido: () => true,
    userAgent: wvUa,
    api: async () => ({ ok: true, state: 'off', connected: false, clientId: '123-demo.apps.googleusercontent.com' }),
    load: async () => { loads++; return { initCodeClient: () => ({ requestCode() {} }) }; },
    doc
  });
  await box.children[3].onclick();
  assert.equal(loads, 0);
  assert.match(box.children[2].textContent, /WebView/);
});

test('GK70 guia Android existe y no incrusta secretos reales', () => {
  const doc = fs.readFileSync('scripts/edt/gk70-android-guia.md', 'utf8');
  assert.match(doc, /AuthorizationClient/);
  assert.match(doc, /EDT_DRIVE70_ANDROID_ON/);
  assert.doesNotMatch(doc, /GOCSPX-|AIza[0-9A-Za-z_-]{30,}|ghp_/);
});