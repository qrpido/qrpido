// Parche quirurgico e idempotente SA-04:
// 1) Mueve el mapa original public/index.html -> public/geo.html (solo la primera vez, 100% seguro)
// 2) Actualiza public/edt.html a v=sa4 y lo clona a public/index.html (Shell Dual GEO | KATU en /)
// 3) Actualiza firebase.json con COOP + Permissions-Policy en / e /index.html (sin tocar rewrites ni SAMEORIGIN)
// 4) Unifica public/sw.js (v24) con precache completo de /, /geo, /edt/v-edt-vivo-1/* y /wa-cmv/*
import fs from 'node:fs';

// 1. Respaldar mapa actual en public/geo.html (idempotente)
const indexPath = 'public/index.html';
const geoPath = 'public/geo.html';
const currentIndex = fs.readFileSync(indexPath, 'utf8');

if (!fs.existsSync(geoPath)) {
  if (currentIndex.includes('superapp-shell.mjs')) {
    throw new Error('Abortado: public/index.html ya es EDT y public/geo.html no existe.');
  }
  fs.writeFileSync(geoPath, currentIndex, 'utf8');
  console.log('[SA-04] Mapa original movido a public/geo.html (ruta /geo).');
} else {
  console.log('[SA-04] public/geo.html ya existe; se conserva intacto.');
}

// 2. Actualizar public/edt.html a v=sa4 y construir public/index.html (Shell Dual en /)
const edtPath = 'public/edt.html';
let edtHtml = fs.readFileSync(edtPath, 'utf8');
edtHtml = edtHtml
  .replace(/superapp-shell\.css\?v=sa[123]/g, 'superapp-shell.css?v=sa4')
  .replace(/superapp-shell\.mjs\?v=sa[123]/g, 'superapp-shell.mjs?v=sa4');
if (!edtHtml.includes('https://firestore.googleapis.com')) {
  edtHtml = edtHtml.replace(/connect-src 'self' /, "connect-src 'self' https://firestore.googleapis.com ");
}
fs.writeFileSync(edtPath, edtHtml, 'utf8');

const rootIndexHtml = edtHtml.replace(
  /<title>[^<]*<\/title>/,
  '<title>GEOKATU · GEO | KATU</title>',
);
fs.writeFileSync(indexPath, rootIndexHtml, 'utf8');
console.log('[SA-04] public/edt.html (v=sa4) y public/index.html (Shell Dual GEO | KATU) actualizados.');

// 3. firebase.json: asegurar COOP y Permissions-Policy en / e /index.html
const fbPath = 'firebase.json';
const fb = JSON.parse(fs.readFileSync(fbPath, 'utf8'));
fb.hosting = fb.hosting || {};
fb.hosting.headers = Array.isArray(fb.hosting.headers) ? fb.hosting.headers : [];

const tieneHeader = (src, key) =>
  fb.hosting.headers.some(
    (h) => h.source === src && Array.isArray(h.headers) && h.headers.some((x) => x.key === key),
  );

for (const src of ['/', '/index.html']) {
  if (!tieneHeader(src, 'Cross-Origin-Opener-Policy')) {
    fb.hosting.headers.unshift({
      source: src,
      headers: [{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }],
    });
  }
  if (!tieneHeader(src, 'Permissions-Policy')) {
    fb.hosting.headers.push({
      source: src,
      headers: [{ key: 'Permissions-Policy', value: 'geolocation=(self), camera=(self), microphone=(self)' }],
    });
  }
}
fs.writeFileSync(fbPath, JSON.stringify(fb, null, 2) + '\n', 'utf8');
console.log('[SA-04] firebase.json actualizado con COOP y Permissions-Policy para / e /index.html.');

// 4. public/sw.js -> v24 unificado con /geo y precache completo de EDT + SuperApp
const swPath = 'public/sw.js';
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw.replace(/geokatu-cache-v2[23]-pwa-geokatu/g, 'geokatu-cache-v24-pwa-geokatu');

if (!sw.includes('/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa4')) {
  const sa04Block = `    // SA-04: Shell Dual GEO | KATU en / + motor EDT completo Offline-First
    '/index.html', '/geo', '/geo.html', '/edt', '/edt.html',
    '/edt/v-edt-vivo-1/manifest-edt.json', '/edt/v-edt-vivo-1/marca-geokatu.svg',
    '/edt/v-edt-vivo-1/edt-vivo.css?v=gk80r4', '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
    '/edt/v-edt-vivo-1/superapp-shell.css?v=sa4', '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa4',
    '/edt/v-edt-vivo-1/superapp-tablas.mjs?v=sa4', '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa4',
    '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa4', '/edt/v-edt-vivo-1/api.mjs',
    '/edt/v-edt-vivo-1/boveda-local.mjs?v=gk80r2', '/edt/v-edt-vivo-1/lock-ui.mjs?v=gk80r2',
    '/edt/v-edt-vivo-1/p2p-sync.mjs?v=gk80r4', '/edt/v-edt-vivo-1/drive61.mjs?v=gk62c3',
    '/edt/v-edt-vivo-1/centro-visual.mjs?v=gk59c2', '/edt/v-edt-vivo-1/centro-informacion.mjs',
    '/edt/v-edt-vivo-1/hierarchy.mjs?v=gk45', '/edt/v-edt-vivo-1/katu.mjs?v=katu09',
    '/edt/v-edt-vivo-1/katu-personaje.mjs', '/edt/v-edt-vivo-1/annotator.mjs?v=gk39',
    '/edt/v-edt-vivo-1/evidencia.mjs?v=gk37', '/edt/v-edt-vivo-1/reabrir-punto.mjs?v=gk38',
    '/edt/v-edt-vivo-1/maps.mjs?v=rd3', '/edt/v-edt-vivo-1/cambios-diff.mjs?v=rd5',
    '/edt/v-edt-vivo-1/lienzo-ui.mjs?v=lz2', '/edt/v-edt-vivo-1/cache-local.mjs?v=gk46',
    '/edt/v-edt-vivo-1/ficha-tipo-ui.mjs?v=tt2', '/edt/v-edt-vivo-1/tipos-ticket.mjs?v=tt1',
    '/edt/v-edt-vivo-1/offline-deltas.mjs?v=gk60b', '/edt/v-edt-vivo-1/offline-ui.mjs?v=gk60b',
    '/edt/v-edt-vivo-1/EDT-Studio.es-en.json?v=gk618m',
    '/edt/v-edt-vivo-1/inter-400-latino.woff', '/edt/v-edt-vivo-1/inter-700-latino.woff',
    '/edt/v-edt-vivo-1/edt-inspector.js',
`;
  const anchor = "    ...['app','firestore'";
  if (!sw.includes(anchor)) {
    throw new Error('No se encontro ancla urlsToCache en public/sw.js');
  }
  sw = sw.replace(anchor, sa04Block + anchor);
}
fs.writeFileSync(swPath, sw, 'utf8');
console.log('[SA-04] public/sw.js actualizado a v24 unificado.');
