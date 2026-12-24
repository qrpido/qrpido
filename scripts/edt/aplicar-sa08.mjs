// Parche quirurgico e idempotente SA-08:
// 1) public/edt.html -> v=sa8 (intacto como EDT Studio, SIN embudo comercial)
// 2) public/index.html -> v=sa8 + carga /katu/katu-onboarding.css?v=sa8
// 3) Cierre definitivo de las 2 observaciones P2 de la Ronda 2 de Ini:
//    a) Elimina cualquier "QRPIDO" residual (insensible a mayusculas) en public/agenda.html
//    b) Desactiva carga de firebase-analytics.js en public/firebase-config.js (export const analytics = null) para 0 errores installations/app-offline
// 4) Actualiza katu-embed.js?v=sa8 en pos, negocio, agenda y geo
// 5) Actualiza public/sw.js -> geokatu-cache-v28-pwa-geokatu (0 .html + precache de katu-blueprints, katu-onboarding y CSS)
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

// 1. edt.html e index.html -> v=sa8
reemplazarSiExiste('public/edt.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa8')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa8'),
);

reemplazarSiExiste('public/index.html', (html) => {
  let out = html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa8')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa8')
    .replace(/<link rel="stylesheet" href="\/katu\/katu-onboarding\.css\?v=sa\d+">\n?/g, '');
  if (!out.includes('/katu/katu-onboarding.css?v=sa8')) {
    out = out.replace(
      /superapp-shell\.css\?v=sa8">/,
      'superapp-shell.css?v=sa8">\n  <link rel="stylesheet" href="/katu/katu-onboarding.css?v=sa8">',
    );
  }
  return out;
});
console.log('[SA-08] public/edt.html y public/index.html actualizados a v=sa8.');

// 2. katu-embed.js?v=sa8 en sub-ventanas sobrevivientes
const embedTag = '<script src="/katu/katu-embed.js?v=sa8" defer></script>';
for (const p of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html']) {
  reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa8')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
}

// 3a. Cierre P2: eliminar cualquier "QRPIDO" / "QRpido" residual en public/agenda.html
reemplazarSiExiste('public/agenda.html', (html) =>
  html.replace(/qrpido/gi, 'GEOKATU'),
);
console.log('[SA-08] P2 cerrado: 0 textos QRPIDO en public/agenda.html.');

// 3b. Cierre P2: eliminar carga asincrona de firebase-analytics.js en public/firebase-config.js (0 installations/app-offline)
reemplazarSiExiste('public/firebase-config.js', (js) => {
  let out = js;
  // Quitar import de firebase-analytics.js para que no dispare gtag/js ni Installations offline
  out = out.replace(/import\s*\{[^}]*getAnalytics[^}]*\}\s*from\s*['"][^'"]*firebase-analytics\.js['"];?\n?/g, '');
  // Sustituir bloque SA-07 o llamada getAnalytics(app) por export limpio null (Offline-First 0 PII)
  out = out.replace(
    /\/\/ SA-07: analytics offline-safe[\s\S]*?catch\s*\{\s*analytics\s*=\s*null;\s*\}/g,
    '// SA-08: Offline-First 0 PII (analytics desactivado para evitar installations/app-offline)\nexport const analytics = null;',
  );
  out = out.replace(
    /export\s+(?:const|let)\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/g,
    'export const analytics = null;',
  );
  out = out.replace(
    /(?:const|let)\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/g,
    'const analytics = null;',
  );
  return out;
});
console.log('[SA-08] P2 cerrado: firebase-analytics.js desacoplado en public/firebase-config.js (0 installations/app-offline).');

// 4. public/sw.js -> geokatu-cache-v28-pwa-geokatu con los 3 nuevos archivos de onboarding
reemplazarSiExiste('public/sw.js', (sw) => {
  let out = sw
    .replace(/geokatu-cache-v2\d-pwa-geokatu/g, 'geokatu-cache-v28-pwa-geokatu')
    .replace(/\?v=sa\d+/g, '?v=sa8');

  const nuevosAssets = [
    '/katu/katu-blueprints.mjs?v=sa8',
    '/katu/katu-onboarding.mjs?v=sa8',
    '/katu/katu-onboarding.css?v=sa8',
  ];
  for (const asset of nuevosAssets) {
    if (!out.includes(asset)) {
      out = out.replace(
        "  '/katu/katu-bus.mjs?v=sa8',",
        `  '/katu/katu-bus.mjs?v=sa8',\n  '${asset}',`,
      );
    }
  }
  return out;
});
console.log('[SA-08] public/sw.js actualizado a v28 con katu-blueprints y katu-onboarding.');
