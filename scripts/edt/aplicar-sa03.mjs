// Parche quirurgico e idempotente SA-03:
// 1) public/edt.html -> v=sa3
// 2) public/sw.js -> geokatu-cache-v23-pwa-geokatu + precache 100% offline de WhatsApp CMV y sub-ventanas
// 3) public/geokatu-whatsapp-cmv.html -> carga defer de ./wa-cmv/embed-bridge.js
// 4) public/wa-cmv/styles.css -> modo compacto ?embed=1 (sin doble barra)
import fs from 'node:fs';

// 1. public/edt.html
const edtPath = 'public/edt.html';
let edtHtml = fs.readFileSync(edtPath, 'utf8');
const edtBefore = edtHtml;
edtHtml = edtHtml
  .replace(/superapp-shell\.css\?v=sa[12]/g, 'superapp-shell.css?v=sa3')
  .replace(/superapp-shell\.mjs\?v=sa[12]/g, 'superapp-shell.mjs?v=sa3');
if (edtHtml !== edtBefore) {
  fs.writeFileSync(edtPath, edtHtml, 'utf8');
  console.log('[SA-03] public/edt.html actualizado a v=sa3.');
} else {
  console.log('[SA-03] public/edt.html ya estaba en v=sa3.');
}

// 2. public/sw.js (precache offline para WhatsApp CMV + sub-ventanas faltantes)
const swPath = 'public/sw.js';
let sw = fs.readFileSync(swPath, 'utf8');
const swBefore = sw;
sw = sw.replace(/geokatu-cache-v22-pwa-geokatu/g, 'geokatu-cache-v23-pwa-geokatu');

if (!sw.includes('/wa-cmv/embed-bridge.js')) {
  const waAssetsBlock = `    // SA-03: Agente WhatsApp CMV y sub-ventanas Super App 100% Offline-First
    '/geokatu-whatsapp-cmv', '/geokatu-whatsapp-cmv.html',
    '/wa-cmv/manifest.json', '/wa-cmv/styles.css', '/wa-cmv/app.js', '/wa-cmv/wizard.js',
    '/wa-cmv/auditor-tinder.js', '/wa-cmv/portal.js', '/wa-cmv/embed-bridge.js',
    '/wa-cmv/sdk/firebase-app-compat.js', '/wa-cmv/sdk/firebase-auth-compat.js', '/wa-cmv/sdk/firebase-firestore-compat.js',
    '/agenda', '/agenda.html', '/topografia', '/topografia.html', '/metricas', '/metricas.html',
`;
  const anchor = "    ...['app','firestore'";
  if (!sw.includes(anchor)) {
    throw new Error('No se encontro ancla urlsToCache en public/sw.js');
  }
  sw = sw.replace(anchor, waAssetsBlock + anchor);
}
if (sw !== swBefore) {
  fs.writeFileSync(swPath, sw, 'utf8');
  console.log('[SA-03] public/sw.js actualizado a v23 con precache de WhatsApp CMV y sub-ventanas.');
} else {
  console.log('[SA-03] public/sw.js ya estaba actualizado.');
}

// 3. public/geokatu-whatsapp-cmv.html (cargar embed-bridge.js con defer, 0 inline scripts)
const waHtmlPath = 'public/geokatu-whatsapp-cmv.html';
let waHtml = fs.readFileSync(waHtmlPath, 'utf8');
if (!waHtml.includes('./wa-cmv/embed-bridge.js')) {
  const tag = '  <script src="./wa-cmv/embed-bridge.js" defer></script>\n</body>';
  if (!waHtml.includes('</body>')) {
    throw new Error('No se encontro </body> en public/geokatu-whatsapp-cmv.html');
  }
  waHtml = waHtml.replace('</body>', tag);
  fs.writeFileSync(waHtmlPath, waHtml, 'utf8');
  console.log('[SA-03] public/geokatu-whatsapp-cmv.html enlazado con embed-bridge.js.');
} else {
  console.log('[SA-03] public/geokatu-whatsapp-cmv.html ya tenia embed-bridge.js.');
}

// 4. public/wa-cmv/styles.css (compactacion segura en ?embed=1)
const waCssPath = 'public/wa-cmv/styles.css';
let waCss = fs.readFileSync(waCssPath, 'utf8');
if (!waCss.includes('/* SA-03 EMBED COMPACT */')) {
  const embedCss = `
/* SA-03 EMBED COMPACT */
html[data-sa-embed="1"] #app-root {
  grid-template-rows: 38px minmax(0, 1fr) auto;
}
html[data-sa-embed="1"] .topbar {
  min-height: 38px;
  height: 38px;
  padding-top: 2px;
  padding-bottom: 2px;
}
html[data-sa-embed="1"] .topbar .icon-brand {
  display: none;
}
html[data-sa-embed="1"] .topbar .brand-title {
  font-size: 0.84rem;
}
`;
  waCss = waCss.trimEnd() + '\n' + embedCss;
  fs.writeFileSync(waCssPath, waCss, 'utf8');
  console.log('[SA-03] public/wa-cmv/styles.css actualizado con modo compacto ?embed=1.');
} else {
  console.log('[SA-03] public/wa-cmv/styles.css ya tenia modo compacto.');
}
