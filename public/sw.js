// GEOKATU · Service Worker Raiz Unificado Offline-First (SA-07 · cleanUrls + 0 redirecciones en cache)
const CACHE_NAME = 'geokatu-cache-v45-3-2-gk45';
const urlsToCache = [
  '/manifest-geokatu.json','/katu/comercio.mjs','/katu/planes.mjs','/katu/catalogo-publico-policy.mjs',
  '/katu/catalogo-agente.mjs','/katu/caja-wa.mjs','/katu/agent-bus.js?v=2',
  '/',
  '/agenda',
  '/arranque-geokatu.js',
  '/assets/icon-192.png',
  '/assets/icon-512.png',
  '/assets/icon-maskable-192.png',
  '/assets/icon-maskable-512.png',
  '/assets/apple-touch-icon.png',
  '/assets/icon-metricas.png',
  '/assets/icon-oficina.png',
  '/assets/icon-pos.png',
  '/auth-gate.js',
  '/auth-mando.js',
  '/branding-cuarzos.js',
  '/catalogo-experiencia.css',
  '/catalogo-experiencia.js',
  '/core-db.js',
  '/edt',
  '/edt/v-edt-vivo-1/EDT-Studio.es-en.json?v=gk618m',
  '/edt/v-edt-vivo-1/annotator.mjs?v=gk39',
  '/edt/v-edt-vivo-1/api.mjs',
  '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
  '/edt/v-edt-vivo-1/boveda-local.mjs?v=gk80r2',
  '/edt/v-edt-vivo-1/cache-local.mjs?v=gk46',
  '/edt/v-edt-vivo-1/cambios-diff.mjs?v=rd5',
  '/edt/v-edt-vivo-1/centro-informacion.mjs',
  '/edt/v-edt-vivo-1/centro-visual.mjs?v=gk59c2',
  '/edt/v-edt-vivo-1/drive61.mjs?v=gk62c3',
  '/edt/v-edt-vivo-1/edt-inspector.js',
  '/edt/v-edt-vivo-1/edt-vivo.css?v=gk80r4',
  '/edt/v-edt-vivo-1/evidencia.mjs?v=gk37',
  '/edt/v-edt-vivo-1/ficha-tipo-ui.mjs?v=tt2',
  '/edt/v-edt-vivo-1/hierarchy.mjs?v=gk45',
  '/edt/v-edt-vivo-1/inter-400-latino.woff',
  '/edt/v-edt-vivo-1/inter-700-latino.woff',
  '/edt/v-edt-vivo-1/katu-personaje.mjs',
  '/edt/v-edt-vivo-1/katu.mjs?v=katu09',
  '/edt/v-edt-vivo-1/lienzo-ui.mjs?v=lz2',
  '/edt/v-edt-vivo-1/lock-ui.mjs?v=gk80r2',
  '/edt/v-edt-vivo-1/manifest-edt.json',
  '/edt/v-edt-vivo-1/maps.mjs?v=rd3',
  '/edt/v-edt-vivo-1/marca-geokatu.svg',
  '/edt/v-edt-vivo-1/marca-geokatu.svg?v=v6',
  '/edt/v-edt-vivo-1/offline-deltas.mjs?v=gk60b',
  '/edt/v-edt-vivo-1/offline-ui.mjs?v=gk60b',
  '/edt/v-edt-vivo-1/p2p-sync.mjs?v=gk80r4',
  '/edt/v-edt-vivo-1/reabrir-punto.mjs?v=gk38',
  '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-shell.css?v=sa12',
  '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-tablas.mjs?v=sa12',
  '/edt/v-edt-vivo-1/tipos-ticket.mjs?v=tt1',
  '/estilo-fresco.json',
  '/estilos-pos.css',
  '/estudio-imagen-universal.js',
  '/firebase-config.js',
  '/geo',
  '/geo-katu.firebasestorage.app/directorio_matriz.json',
  '/geokatu-whatsapp-cmv',
  '/html5-qrcode.min.js',
  '/katu/katu-bus.mjs?v=sa12',
  '/katu/katu-onboarding.css?v=v8',
  '/katu/katu-onboarding.mjs?v=sa12',
  '/katu/katu-blueprints.mjs?v=sa12',
  '/katu/katu-cmv-brain.mjs?v=sa12',
  '/edt/MANUAL_AGENTE.md',
  '/katu/katu-wa-zeroscroll.js?v=sa12',
  '/katu/katu-config.mjs?v=sa12',
  '/katu/katu-embed.js?v=sa12',
  '/katu/agent-bus.js?v=1',
  '/katu/katu-zip.mjs?v=v7',
  '/katu/katu-json-guard.mjs?v=v7',
  '/katu/geokatu-theme.css?v=v5d',
  '/katu/katu-tactile-select.js?v=v5',
  '/katu/katu-nube.mjs?v=sa12',
  '/katu/katu-wms-ui.mjs?v=sa12',
  '/katu/katu-wms.css?v=sa12',
  '/katu/katu-wms.mjs?v=sa12',
  '/kyc',
  '/manifest.json',
  '/maplibre-gl.css',
  '/maplibre-gl.js',
  '/marca-geokatu.svg',
  '/metricas',
  '/motor-mapa.js',
  '/negocio',
  '/negocio.css',
  '/offline',
  '/oficinaempleado',
  '/onboarding-core.js',
  '/operaciones-integridad.js',
  '/pasarelas',
  '/pines.css',
  '/pmtiles.js',
  '/pos',
  '/pos.js',
  '/profiler.js',
  '/pyrorig',
  '/qrcode.min.js',
  '/scanner-hub.js',
  '/terminos',
  '/topografia',
  '/tramites',
  '/ui-estilos.css',
  '/wa-cmv/app.js',
  '/wa-cmv/auditor-tinder.js',
  '/wa-cmv/embed-bridge.js',
  '/wa-cmv/manifest.json',
  '/wa-cmv/portal.js',
  '/wa-cmv/sdk/firebase-app-compat.js',
  '/wa-cmv/sdk/firebase-app-check-compat.js',
  '/wa-cmv/appcheck-init.js',
  '/wa-cmv/sdk/firebase-auth-compat.js',
  '/wa-cmv/sdk/firebase-firestore-compat.js',
  '/wa-cmv/styles.css',
  '/wa-cmv/wizard.js',
  '/wms',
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
  if (/\.html$/i.test(pathname)) {
    const clean = pathname.replace(/\.html$/i, '');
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
  if (url.pathname.startsWith('/edt-api') || url.pathname.startsWith('/wa-api') || url.pathname.startsWith('/api/') || url.pathname.startsWith('/__/') || url.pathname === '/sw.js') return;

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
