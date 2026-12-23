// Parche quirurgico e idempotente SA-05:
// 1) public/edt.html -> v=sa5 (conserva identidad EDT Studio para 100% compatibilidad GK-*)
// 2) public/index.html -> v=sa5 + identidad limpia GEOKATU · GEO | KATU
// 3) public/sw.js -> geokatu-cache-v25-pwa-geokatu con /wms.html y /katu/* en precache
import fs from 'node:fs';

// 1. public/edt.html
const edtPath = 'public/edt.html';
let edtHtml = fs.readFileSync(edtPath, 'utf8');
edtHtml = edtHtml
  .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa5')
  .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa5');
fs.writeFileSync(edtPath, edtHtml, 'utf8');

// 2. public/index.html (Identidad limpia GEOKATU · GEO | KATU sobre el motor unificado)
const indexHtml = edtHtml
  .replace(/<title>[^<]*<\/title>/, '<title>GEOKATU · GEO | KATU</title>')
  .replace(
    '<div><strong>EDT Studio</strong><span><span style="display:inline" data-msg="brand.by">por </span><b class="geo">GEO</b><b>KATU</b></span></div>',
    '<div><strong>KATU</strong><span><b class="geo">GEO</b><b>KATU</b> · Super App</span></div>',
  )
  .replace(
    '<span class="tag-pill" data-msg="brand.workspace">Mis proyectos</span>',
    '<span class="tag-pill">GEO | KATU</span>',
  )
  .replace(
    '<p class="eyebrow" data-msg="auth.eyebrow">Organiza tus proyectos</p>',
    '<p class="eyebrow">Automatiza y centraliza tu negocio</p>',
  )
  .replace(
    '<h1 data-msg="auth.headline">De la idea al resultado.</h1>',
    '<h1>Tu negocio 24/7 en un solo lugar.</h1>',
  )
  .replace(
    '<p class="muted" data-msg="auth.intro">Organiza tareas, trabaja con tu equipo y revisa las entregas desde el teléfono.</p>',
    '<p class="muted">Conecta tu agente WhatsApp, ventas POS, inventario WMS y territorio verificado GEO desde el telefono.</p>',
  )
  .replace(
    '<strong id="hdr-title">EDT Studio</strong><small id="hdr-sub">GEOKATU</small>',
    '<strong id="hdr-title">KATU</strong><small id="hdr-sub">GEOKATU</small>',
  );
fs.writeFileSync('public/index.html', indexHtml, 'utf8');
console.log('[SA-05] public/edt.html (v=sa5) y public/index.html (Identidad GEO | KATU) actualizados.');

// 3. public/sw.js -> v25 con carpeta /katu/* y /wms.html
const swPath = 'public/sw.js';
let sw = fs.readFileSync(swPath, 'utf8');
sw = sw
  .replace(/geokatu-cache-v2[234]-pwa-geokatu/g, 'geokatu-cache-v25-pwa-geokatu')
  .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa5')
  .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa5')
  .replace(/superapp-tablas\.mjs\?v=sa\d+/g, 'superapp-tablas.mjs?v=sa5')
  .replace(/superapp-sync\.mjs\?v=sa\d+/g, 'superapp-sync.mjs?v=sa5')
  .replace(/superapp-billetera\.mjs\?v=sa\d+/g, 'superapp-billetera.mjs?v=sa5');

if (!sw.includes('/katu/katu-bus.mjs?v=sa5')) {
  const katuBlock = `    // SA-05: Nucleo limpio KATU (Bus + Embed + Configuracion/Branding + WMS Produccion)
    '/wms', '/wms.html',
    '/katu/katu-bus.mjs?v=sa5', '/katu/katu-embed.js?v=sa5',
    '/katu/katu-config.mjs?v=sa5', '/katu/katu-wms.mjs?v=sa5',
    '/katu/katu-wms-ui.mjs?v=sa5', '/katu/katu-wms.css?v=sa5',
`;
  const anchor = "    ...['app','firestore'";
  if (!sw.includes(anchor)) {
    throw new Error('No se encontro ancla urlsToCache en public/sw.js');
  }
  sw = sw.replace(anchor, katuBlock + anchor);
}
fs.writeFileSync(swPath, sw, 'utf8');
console.log('[SA-05] public/sw.js actualizado a v25 con /katu/* y /wms.html.');
