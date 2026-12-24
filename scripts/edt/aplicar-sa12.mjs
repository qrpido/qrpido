// Parche quirurgico e idempotente SA-12:
// 1) public/index.html y public/edt.html -> v=sa12
// 2) Conecta katu-embed.js?v=sa12 (Inspector Visual EDT + Buzon Drive) en PYRORIG y TODAS las apps internas
// 3) Actualiza katu-wa-zeroscroll.js?v=sa12 en geokatu-whatsapp-cmv.html
// 4) Actualiza public/sw.js -> geokatu-cache-v31-pwa-geokatu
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

reemplazarSiExiste('public/edt.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa12')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa12'),
);

reemplazarSiExiste('public/index.html', (html) =>
  html
    .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa12')
    .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa12')
    .replace(/katu-onboarding\.css\?v=sa\d+/g, 'katu-onboarding.css?v=sa12'),
);

reemplazarSiExiste('public/geokatu-whatsapp-cmv.html', (html) => {
  let out = html.replace(/<script src="\/katu\/katu-wa-zeroscroll\.js\?v=sa\d+" defer><\/script>\n?/g, '');
  if (!out.includes('/katu/katu-wa-zeroscroll.js?v=sa12')) {
    out = out.replace(/<\/body>/i, '  <script src="/katu/katu-wa-zeroscroll.js?v=sa12" defer></script>\n</body>');
  }
  return out;
});

// Conectar tuberias EDT (Inspector Visual + Buzon Drive) en PYRORIG y todas las apps internas
const embedTag = '<script src="/katu/katu-embed.js?v=sa12" defer></script>';
const paginasInternas = [
  'public/pyrorig.html',
  'public/pyrorig/index.html',
  'public/geokatu-whatsapp-cmv.html',
  'public/wms.html',
  'public/pos.html',
  'public/negocio.html',
  'public/agenda.html',
  'public/geo.html',
  'public/topografia.html',
  'public/oficinaempleado.html',
];
const conectadas = [];
for (const p of paginasInternas) {
  const ok = reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa12')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
  if (ok || fs.existsSync(p)) conectadas.push(p);
}
console.log('[SA-12] Tuberias EDT/KATU conectadas en:', conectadas.join(', '));

// 5. Inyectar meta-directiva obligatoria de Manual del Agente en index.html y edt.html
const metaManual = '  <meta name="agent-manual" content="/edt/MANUAL_AGENTE.md (OBLIGATORIO antes de operar)">\n  <link rel="describedby" href="/edt/MANUAL_AGENTE.md">';
for (const hPath of ['public/index.html', 'public/edt.html']) {
  reemplazarSiExiste(hPath, (html) => {
    if (html.includes('/edt/MANUAL_AGENTE.md')) return html;
    return html.replace('</head>', metaManual + '\n</head>');
  });
}

// 6. Señalar lectura obligatoria en AGENT.md si existe en la raiz
reemplazarSiExiste('AGENT.md', (md) => {
  if (md.includes('docs/edt/MANUAL_AGENTE.md')) return md;
  return '> **OBLIGATORIO ANTES DE EMPEZAR:** Lee y cumple `docs/edt/MANUAL_AGENTE.md` (también en `/edt/MANUAL_AGENTE.md`) antes de ejecutar cualquier tarea.\n\n' + md;
});

// 7. Asegurar precache de /edt/MANUAL_AGENTE.md en public/sw.js
reemplazarSiExiste('public/sw.js', (sw) => {
  let out = sw
    .replace(/geokatu-cache-v\d+-pwa-geokatu/g, 'geokatu-cache-v31-pwa-geokatu')
    .replace(/\?v=sa\d+/g, '?v=sa12');
  if (!out.includes("'/edt/MANUAL_AGENTE.md'")) {
    out = out.replace("  '/katu/katu-cmv-brain.mjs?v=sa12',", "  '/katu/katu-cmv-brain.mjs?v=sa12',\n  '/edt/MANUAL_AGENTE.md',");
  }
  return out;
});
console.log('[SA-12] public/sw.js actualizado a v31.');
