// Parche quirurgico e idempotente SA-07 (cierra todos los P0/P1/P2/P3 de la auditoria INI):
// 1) public/sw.js -> geokatu-cache-v27-pwa-geokatu: 0 rutas .html en precache + clonarSinRedireccion() (adiós net::ERR_FAILED)
// 2) public/edt.html e index.html -> v=sa7
// 3) public/pos.html, negocio.html, agenda.html, geo.html -> katu-embed.js?v=sa7 + enlaces cleanUrls
// 4) public/oficinaempleado.html -> /wms y / (cleanUrls)
// 5) public/agenda.html y public/offline.html -> marca GEOKATU sin QRpido ni emoji 📡
// 6) public/firebase-config.js -> blindar getAnalytics() contra installations/app-offline
// 7) firebase.json -> Permissions-Policy camera=(self) y X-Frame-Options SAMEORIGIN para /wms y /wms.html (sin tocar COOP de gk61)
// 8) public/kyc.html -> evitar superposicion entre boton capturar y barra de error inferior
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

// 1. edt.html e index.html -> v=sa7
for (const p of ['public/edt.html', 'public/index.html']) {
  reemplazarSiExiste(p, (html) =>
    html
      .replace(/superapp-shell\.css\?v=sa\d+/g, 'superapp-shell.css?v=sa7')
      .replace(/superapp-shell\.mjs\?v=sa\d+/g, 'superapp-shell.mjs?v=sa7'),
  );
}
console.log('[SA-07] public/edt.html y public/index.html actualizados a v=sa7.');

// 2. katu-embed.js?v=sa7 en modulos sobrevivientes + cleanUrls
const embedTag = '<script src="/katu/katu-embed.js?v=sa7" defer></script>';
for (const p of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html']) {
  reemplazarSiExiste(p, (html) => {
    let out = html.replace(/<script src="\/katu\/katu-embed\.js\?v=sa\d+" defer><\/script>\n?/g, '');
    if (!out.includes('/katu/katu-embed.js?v=sa7')) {
      out = out.replace(/<\/body>/i, `  ${embedTag}\n</body>`);
    }
    return out;
  });
}

reemplazarSiExiste('public/pos.html', (html) =>
  html.replace("esEmpleado ? 'oficinaempleado.html' : '/'", "esEmpleado ? '/oficinaempleado' : '/'"),
);
reemplazarSiExiste('public/geo.html', (html) =>
  html.replace(
    '"urls": ["/", "/wms.html", "/oficinaempleado.html", "/negocio.html", "/pos.html"]',
    '"urls": ["/", "/wms", "/oficinaempleado", "/negocio", "/pos"]',
  ),
);
reemplazarSiExiste('public/oficinaempleado.html', (html) =>
  html.replace(/window\.location\.href='\/wms\.html'/g, "window.location.href='/wms'"),
);
console.log('[SA-07] katu-embed.js?v=sa7 y cleanUrls aplicados en pos, negocio, agenda, geo y oficinaempleado.');

// 3. Limpiar marca QRpido y emoji en agenda.html y offline.html
reemplazarSiExiste('public/agenda.html', (html) =>
  html.replace(/\|\s*QRpido/gi, '| GEOKATU').replace(/\bQRpido\b/g, 'GEOKATU').replace(/\bQRpidoDB\b/g, 'GeokatuDB'),
);
reemplazarSiExiste('public/offline.html', (html) =>
  html
    .replace(/\|\s*QRpido/gi, '| GEOKATU')
    .replace(/\bQRpido\b/g, 'GEOKATU')
    .replace(
      /📡/g,
      '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#ff8a35" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="2" y1="2" x2="22" y2="22"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 4.17-2.65"/><path d="M10.66 5c4.01-.36 8.14.9 11.34 3.76"/></svg>',
    ),
);
console.log('[SA-07] Marca legacy QRpido y emoji eliminados en agenda.html y offline.html.');

// 4. Blindar getAnalytics en public/firebase-config.js contra installations/app-offline
reemplazarSiExiste('public/firebase-config.js', (js) => {
  if (js.includes('SA-07: analytics offline-safe')) return js;
  let out = js;
  // Reemplazar llamadas directas getAnalytics(app) por version protegida en modo online + try/catch
  if (/export\s+const\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/.test(out)) {
    out = out.replace(
      /export\s+const\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/,
      `// SA-07: analytics offline-safe (evita Uncaught installations/app-offline)
export let analytics = null;
try {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    analytics = getAnalytics(app);
  }
} catch {
  analytics = null;
}`,
    );
  } else if (/const\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/.test(out)) {
    out = out.replace(
      /const\s+analytics\s*=\s*getAnalytics\(app\)\s*;?/,
      `// SA-07: analytics offline-safe (evita Uncaught installations/app-offline)
let analytics = null;
try {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) {
    analytics = getAnalytics(app);
  }
} catch {
  analytics = null;
}`,
    );
  }
  return out;
});
console.log('[SA-07] public/firebase-config.js blindado para modo offline.');

// 5. Evitar solapamiento del boton CAPTURAR FRENTE con la barra inferior de error en public/kyc.html
reemplazarSiExiste('public/kyc.html', (html) => {
  if (html.includes('id="sa07-kyc-fix"')) return html;
  const fixStyle =
    '  <style id="sa07-kyc-fix">body{padding-bottom:96px !important}#btn-capturar,.btn-capturar{margin-bottom:64px !important}</style>\n';
  return html.replace(/<\/head>/i, fixStyle + '</head>');
});

// 6. firebase.json: headers para /wms y /wms.html (sin tocar reglas COOP auditadas por gk61)
if (fs.existsSync('firebase.json')) {
  const fb = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  const headers = fb.hosting?.headers || [];
  for (const src of ['/wms', '/wms.html']) {
    if (!headers.some((h) => h.source === src)) {
      headers.push({
        source: src,
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Permissions-Policy', value: 'camera=(self)' },
        ],
      });
    }
  }
  fb.hosting.headers = headers;
  fs.writeFileSync('firebase.json', JSON.stringify(fb, null, 2) + '\n', 'utf8');
  console.log('[SA-07] firebase.json actualizado con cabeceras de seguridad para /wms y /wms.html.');
}

// 7. Reescribir public/sw.js -> geokatu-cache-v27-pwa-geokatu (0 .html en precache + clonarSinRedireccion)
const swPath = 'public/sw.js';
const swActual = fs.readFileSync(swPath, 'utf8');

// Extraer los assets estaticos no-HTML existentes (.js, .css, .json, .svg, .png, .woff, .wasm, etc.) para no perder nada de mapas/POS/Firebase
const encontrados = new Set();
const strRx = /['"](\/[^'"]+)['"]/g;
let m;
while ((m = strRx.exec(swActual)) !== null) {
  const ruta = m[1];
  if (ruta.startsWith('/edt-api')) continue;
  if (/\.html(\?|$)/i.test(ruta)) continue; // NUNCA precachear .html con cleanUrls: true
  if (
    /^\/(oficina|stock|inventario|mapatienda|terminal|qrpido|posven|facturaven|factura|tento|inyector|pulso|acceso|planeador|flota-operativa|transporte|boveda-conductor|boveda-usuario|inmobiliaria|inmueble|moderacion|piro-|edt-studio)(\/|$|\.)/i.test(
      ruta,
    )
  ) {
    continue;
  }
  encontrados.add(ruta.replace(/\?v=sa\d+/g, '?v=sa7'));
}

// Rutas limpias (cleanUrls) + nucleo KATU + EDT + WhatsApp CMV garantizados
const obligatorias = [
  '/',
  '/geo',
  '/edt',
  '/wms',
  '/pos',
  '/negocio',
  '/agenda',
  '/kyc',
  '/pasarelas',
  '/topografia',
  '/tramites',
  '/metricas',
  '/oficinaempleado',
  '/geokatu-whatsapp-cmv',
  '/terminos',
  '/offline',
  '/pyrorig',
  '/firebase-config.js',
  '/html5-qrcode.min.js',
  '/qrcode.min.js',
  '/wa-cmv/embed-bridge.js',
  '/edt/v-edt-vivo-1/edt-vivo.css?v=gk80r4',
  '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
  '/edt/v-edt-vivo-1/superapp-shell.css?v=sa7',
  '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa7',
  '/edt/v-edt-vivo-1/superapp-tablas.mjs?v=sa7',
  '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa7',
  '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa7',
  '/katu/katu-bus.mjs?v=sa7',
  '/katu/katu-nube.mjs?v=sa7',
  '/katu/katu-embed.js?v=sa7',
  '/katu/katu-config.mjs?v=sa7',
  '/katu/katu-wms.mjs?v=sa7',
  '/katu/katu-wms-ui.mjs?v=sa7',
  '/katu/katu-wms.css?v=sa7',
];

for (const u of obligatorias) encontrados.add(u);
// Quitar posibles rutas de cache name o prefijos internos si fueron capturados
const urlsLimpias = Array.from(encontrados)
  .filter((u) => !u.includes('geokatu-cache-') && u !== '/sw.js' && !u.endsWith('/'))
  .sort();
urlsLimpias.unshift('/');

const swV27 = `// GEOKATU · Service Worker Raiz Unificado Offline-First (SA-07 · cleanUrls + 0 redirecciones en cache)
const CACHE_NAME = 'geokatu-cache-v27-pwa-geokatu';
const urlsToCache = [
${urlsLimpias.map((u) => `  '${u}',`).join('\n')}
];

async function clonarSinRedireccion(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().arrayBuffer();
  const headers = new Headers(res.headers);
  return new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

function normalizarRutaCleanUrl(pathname) {
  if (!pathname || pathname === '/index.html') return '/';
  if (/\\.html$/i.test(pathname)) {
    const clean = pathname.replace(/\\.html$/i, '');
    return clean || '/';
  }
  return pathname;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        urlsToCache.map(async (url) => {
          try {
            const res = await fetch(url, { redirect: 'follow', cache: 'no-cache' });
            if (res && res.ok) {
              await cache.put(url, await clonarSinRedireccion(res));
            }
          } catch {
            // No bloquear la instalacion si un asset secundario falla
          }
        }),
      ),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('geokatu-cache-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k)),
      ),
    ).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/edt-api') || url.pathname.startsWith('/wa-api')) return;

  // Navegaciones y cargas de iframe (mode === 'navigate'): Network-First con unwrap 301 y fallback cleanUrl
  if (req.mode === 'navigate') {
    const cleanPath = normalizarRutaCleanUrl(url.pathname);
    const fetchUrl = cleanPath + url.search;
    event.respondWith(
      fetch(fetchUrl, { redirect: 'follow' })
        .then(async (netRes) => {
          const limpia = await clonarSinRedireccion(netRes);
          if (limpia && limpia.ok) {
            const copy = limpia.clone();
            caches.open(CACHE_NAME).then((c) => c.put(cleanPath, copy)).catch(() => {});
          }
          return limpia;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const hit =
            (await cache.match(cleanPath)) ||
            (await cache.match(url.pathname)) ||
            (await cache.match('/offline')) ||
            (await cache.match('/'));
          return hit ? clonarSinRedireccion(hit) : Response.error();
        }),
    );
    return;
  }

  // Assets estaticos (JS, MJS, CSS, fuentes, JSON, SVG, PNG): Cache-First con refresco en segundo plano
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = (await cache.match(req)) || (await cache.match(url.pathname));
      if (hit) {
        fetch(req, { redirect: 'follow' })
          .then(async (netRes) => {
            if (netRes && netRes.ok) {
              await cache.put(req, await clonarSinRedireccion(netRes));
            }
          })
          .catch(() => {});
        return clonarSinRedireccion(hit);
      }
      try {
        const netRes = await fetch(req, { redirect: 'follow' });
        const limpia = await clonarSinRedireccion(netRes);
        if (limpia && limpia.ok) {
          cache.put(req, limpia.clone()).catch(() => {});
        }
        return limpia;
      } catch {
        return Response.error();
      }
    }),
  );
});
`;

fs.writeFileSync(swPath, swV27, 'utf8');
console.log(`[SA-07] public/sw.js reescrito a v27 (${urlsLimpias.length} rutas cleanUrls, 0 .html, unwrap 301).`);
