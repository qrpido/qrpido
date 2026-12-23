// Parche quirurgico e idempotente SA-06:
// 1) Actualiza edt.html e index.html a v=sa6
// 2) Inyecta /katu/katu-embed.js?v=sa6 en pos.html, negocio.html, agenda.html y geo.html
// 3) Corrige enlaces a rutas legadas en pos.html, pos.js, geo.html y oficinaempleado.html
// 4) Limpia rutas muertas de public/sw.js y sube a geokatu-cache-v26-pwa-geokatu (0 404 en SW)
import fs from 'node:fs';

function reemplazarSiExiste(path, fn) {
  if (!fs.existsSync(path)) return false;
  const orig = fs.readFileSync(path, 'utf8');
  const next = fn(orig);
  if (next !== orig) {
    fs.writeFileSync(path, next, 'utf8');
    return true;
  }
  return false;
}

// 1. edt.html e index.html -> v=sa6
for (const p of ['public/edt.html', 'public/index.html']) {
  reemplazarSiExiste(p, (html) =>
    html
      .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa6')
      .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa6'),
  );
}
console.log('[SA-06] public/edt.html y public/index.html actualizados a v=sa6.');

// 2. Inyectar /katu/katu-embed.js?v=sa6 en modulos sobrevivientes
const embedTag = '<script src="/katu/katu-embed.js?v=sa6" defer></script>';
for (const p of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html']) {
  reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa6')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
}
console.log('[SA-06] katu-embed.js inyectado en pos.html, negocio.html, agenda.html y geo.html.');

// 3. Corregir referencias vivas a rutas eliminadas (oficina, mapatienda, posven, terminal)
reemplazarSiExiste('public/pos.html', (html) =>
  html
    .replace(/window\.irAPortalGeokatu\('mapatienda'\)/g, "window.irAPortalGeokatu('wms')")
    .replace(
      "window.location.href = esEmpleado ? 'oficinaempleado.html' : 'oficina.html';",
      "if (!esEmpleado && window.GEOKATU_EMBED?.activo) { window.GEOKATU_EMBED.navegar('config'); return; } window.location.href = esEmpleado ? 'oficinaempleado.html' : '/';",
    ),
);

reemplazarSiExiste('public/pos.js', (js) =>
  js.replace(
    "window.location.replace('/posven');",
    "console.warn('[Router POS] Modo multi-pais unificado en /pos (posven retirado).');",
  ),
);

reemplazarSiExiste('public/geo.html', (html) =>
  html.replace(
    '"urls": ["/terminal", "/oficina", "/oficinaempleado.html", "/negocio", "/metricas"]',
    '"urls": ["/", "/wms.html", "/oficinaempleado.html", "/negocio.html", "/pos.html"]',
  ),
);

reemplazarSiExiste('public/oficinaempleado.html', (html) =>
  html
    .replace(/onclick="window\.irPortalEmpleado\('mapatienda'\)"/g, "onclick=\"window.location.href='/wms.html'\"")
    .replace(/onclick="window\.location\.href='\/oficina'"/g, "onclick=\"window.location.href='/'\""),
);
console.log('[SA-06] Enlaces heredados saneados en pos.html, pos.js, geo.html y oficinaempleado.html.');

// 4. public/sw.js -> v26 limpio (sin rutas de Grupo A/B eliminadas + agrega katu-nube.mjs?v=sa6)
reemplazarSiExiste('public/sw.js', (sw) => {
  let out = sw
    .replace(/geokatu-cache-v2[2-5]-pwa-geokatu/g, 'geokatu-cache-v26-pwa-geokatu')
    .replace(/\?v=sa5/g, '?v=sa6');

  // Retirar precache de archivos eliminados (Grupo A y B) para garantizar 0 errores 404 al instalar SW
  const rutasMuertas = [
    "'/terminal',",
    "'/terminal.html',",
    "'/terminal-shell.js',",
    "'/oficina',",
    "'/oficina.html',",
    "'/stock',",
    "'/stock.html',",
    "'/stock.css',",
    "'/inventario',",
    "'/inventario.html',",
    "'/inventario.js',",
    "'/inventario.css',",
    "'/mapatienda',",
    "'/mapatienda.html',",
    "'/mapatienda.css',",
  ];
  for (const r of rutasMuertas) {
    out = out.replaceAll(r, '');
  }

  if (!out.includes('/katu/katu-nube.mjs?v=sa6')) {
    out = out.replace(
      "'/katu/katu-bus.mjs?v=sa6',",
      "'/katu/katu-bus.mjs?v=sa6', '/katu/katu-nube.mjs?v=sa6',",
    );
  }
  return out;
});
console.log('[SA-06] public/sw.js actualizado a v26 sin rutas muertas.');
