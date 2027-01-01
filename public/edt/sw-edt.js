// Service Worker soberano exclusivo de /edt (GK-80 + SA-12). No interfiere con POS, PIRO ni APIs.
const CACHE_NAME = 'edt-sovereign-gk80r4-sa12-v20';
const PRECACHE = [
  '/katu/agent-bus.js?v=2',
  '/katu/katu-zip.mjs?v=v7',
  '/katu/katu-json-guard.mjs?v=v7',
  '/katu/geokatu-theme.css?v=v5d',
  '/edt',
  '/edt.html',
  '/edt/MANUAL_AGENTE.md',
  '/edt/v-edt-vivo-1/manifest-edt.json',
  '/edt/v-edt-vivo-1/marca-geokatu.svg',
  '/edt/v-edt-vivo-1/marca-geokatu.svg?v=v6',
  '/edt/v-edt-vivo-1/icon-192.png',
  '/edt/v-edt-vivo-1/icon-512.png',
  '/edt/v-edt-vivo-1/icon-maskable-192.png',
  '/edt/v-edt-vivo-1/icon-maskable-512.png',
  '/edt/v-edt-vivo-1/edt-vivo.css?v=c7',
  '/edt/v-edt-vivo-1/app.mjs?v=c7',
  '/edt/v-edt-vivo-1/diccionario-base.mjs?v=m1',
  '/edt/v-edt-vivo-1/fuente-verdad.mjs?v=m1',
  '/edt/v-edt-vivo-1/centro-offline.mjs?v=m1',
  '/edt/v-edt-vivo-1/perfiles-proyecto.mjs?v=m1',
  '/edt/v-edt-vivo-1/proyectos-grafo.mjs?v=m2',
  '/edt/v-edt-vivo-1/proyectos-conectados-ui.mjs?v=m2',
  '/edt/v-edt-vivo-1/sync-estado.mjs?v=c1',
  '/edt/v-edt-vivo-1/lote-import.mjs?v=c2',
  '/edt/v-edt-vivo-1/inspector-anchor.mjs',
  '/edt/v-edt-vivo-1/reabrir-punto.mjs?v=c3',
  '/edt/v-edt-vivo-1/agente-contrato.mjs?v=c4',
  '/edt/v-edt-vivo-1/superapp-shell.css?v=sa12',
  '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-tablas.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa12',
  '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa12',
  '/edt/v-edt-vivo-1/videkode.css?v=vk6',
  '/edt/v-edt-vivo-1/videkode-motor.mjs?v=vk6',
  '/edt/v-edt-vivo-1/videkode-ui.mjs?v=vk6',
  '/edt/v-edt-vivo-1/videkode-bridge.js?v=vk6',
  '/edt/v-edt-vivo-1/api.mjs',
  '/edt/v-edt-vivo-1/boveda-local.mjs?v=gk80r2',
  '/edt/v-edt-vivo-1/lock-ui.mjs?v=gk80r2',
  '/edt/v-edt-vivo-1/p2p-sync.mjs?v=gk80r4',
  '/edt/v-edt-vivo-1/drive61.mjs?v=gk62c3',
  '/edt/v-edt-vivo-1/centro-visual.mjs?v=gk59c2',
  '/edt/v-edt-vivo-1/centro-informacion.mjs',
  '/edt/v-edt-vivo-1/hierarchy.mjs?v=gk45',
  '/edt/v-edt-vivo-1/katu.mjs?v=katu09',
  '/edt/v-edt-vivo-1/katu-personaje.mjs',
  '/edt/v-edt-vivo-1/annotator.mjs?v=gk39',
  '/edt/v-edt-vivo-1/evidencia.mjs?v=gk37',
  '/edt/v-edt-vivo-1/reabrir-punto.mjs?v=gk38',
  '/edt/v-edt-vivo-1/maps.mjs?v=rd3',
  '/edt/v-edt-vivo-1/cambios-diff.mjs?v=rd5',
  '/edt/v-edt-vivo-1/lienzo-ui.mjs?v=lz2',
  '/edt/v-edt-vivo-1/cache-local.mjs?v=gk46',
  '/edt/v-edt-vivo-1/ficha-tipo-ui.mjs?v=tt2',
  '/edt/v-edt-vivo-1/tipos-ticket.mjs?v=tt1',
  '/edt/v-edt-vivo-1/offline-deltas.mjs?v=gk60b',
  '/edt/v-edt-vivo-1/offline-ui.mjs?v=gk60b',
  '/edt/v-edt-vivo-1/EDT-Studio.es-en.json?v=gk618m',
  '/edt/v-edt-vivo-1/inter-400-latino.woff',
  '/edt/v-edt-vivo-1/inter-700-latino.woff',
  '/edt/v-edt-vivo-1/edt-inspector.js'
];

async function clonarSinRedireccion(res) {
  if (!res || !res.redirected) return res;
  const body = await res.clone().arrayBuffer();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: new Headers(res.headers) });
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const core = PRECACHE.filter(u => /\.(mjs|js|css|html)(\?|$)|^\/edt$/.test(u));
    const opt = PRECACHE.filter(u => !core.includes(u));
    await Promise.all(core.map(async url => {
      const r = await fetch(url, { redirect: 'follow' });
      if (!r || !r.ok) throw new Error('Precache fallo: ' + url);
      const ct = (r.headers?.get?.('content-type') || '').toLowerCase();
      if (/\.(mjs|js|css)(\?|$)/i.test(url) && ct.includes('text/html')) {
        throw new Error('HTML invalido para modulo: ' + url);
      }
      await cache.put(url, await clonarSinRedireccion(r));
    }));
    await Promise.allSettled(opt.map(async url => {
      const r = await fetch(url, { redirect: 'follow' });
      if (r && r.ok) await cache.put(url, await clonarSinRedireccion(r));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k.startsWith('edt-sovereign-') && k !== CACHE_NAME)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/edt-api')) return;
  const isDoc = req.mode === 'navigate' || url.pathname === '/edt' || url.pathname === '/edt.html';
  const isAsset = url.pathname.startsWith('/edt/v-edt-vivo-1/');
  if (!isDoc && !isAsset) return;

  if (isDoc) {
    event.respondWith(
      fetch(req)
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(c => c.put('/edt', copy)).catch(() => {});
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          const hit = (await cache.match('/edt')) || (await cache.match('/edt.html')); return hit ? clonarSinRedireccion(hit) : Response.error();
        })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async cache => {
      const hit = (await cache.match(req)) || (await cache.match(url.pathname, { ignoreSearch: true }));
      if (hit) {
        fetch(req).then(res => {
          if (res && res.ok) cache.put(req, res.clone());
        }).catch(() => {});
        return hit;
      }
      const net = await fetch(req);
      if (net && net.ok) cache.put(req, net.clone()).catch(() => {});
      return net;
    })
  );
});
