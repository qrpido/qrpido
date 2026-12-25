// PYRORIG · Service Worker 100% Offline-First (alcance aislado /pyrorig)
const CACHE = 'pyrorig-offline-v70-ab1';
const ASSETS = [
  '/katu/agent-bus.js?v=1',
  "/pyrorig/factory/progreso.mjs",
  "/pyrorig/factory/autovincular.mjs",
  "/pyrorig/core/produccion.mjs", "/pyrorig/ui/produccion.mjs",
  "/pyrorig/core/montaje.mjs",
  "/pyrorig/ui/montaje.mjs",
  "/pyrorig/render/mezcla.mjs",
  "/pyrorig/factory/dialogo.mjs",
  "/pyrorig/ui/dialogo.mjs",
  "/pyrorig/factory/intenciones.mjs",
  "/pyrorig/factory/despiece.mjs",
  "/pyrorig/ui/despiece.mjs",
  "/pyrorig/render/fotografia.mjs",
  "/pyrorig/factory/integridad.mjs",
  "/pyrorig/factory/anatomia.mjs",
  "/pyrorig/factory/organico.mjs",
  "/pyrorig/factory/interacciones.mjs",
  "/pyrorig/factory/supervisor.mjs",
  "/pyrorig/factory/cine.mjs",
  "/pyrorig/core/rendimiento.mjs",
  "/pyrorig/factory/curvas.mjs",
  "/pyrorig/factory/coarticulacion.mjs",
  "/pyrorig/factory/adn.mjs",
  "/pyrorig/render/piel.mjs",
  "/pyrorig/factory/articulado.mjs",
  "/pyrorig/render/articulado.mjs",
  "/pyrorig/ui/articulado.mjs",
  "/pyrorig/ui/articulado.css",

  "/pyrorig/ui/estudio-azul.css",
  "/pyrorig",
  "/pyrorig.html",
  "/edt/v-edt-vivo-1/inter-400-latino.woff",
  "/edt/v-edt-vivo-1/inter-700-latino.woff",
  "/pyrorig/app.mjs",
  "/pyrorig/connectors/boveda-ia.mjs",
  "/pyrorig/connectors/buzon-drive.mjs",
  "/pyrorig/connectors/compartido.mjs",
  "/pyrorig/connectors/katu.mjs",
  "/pyrorig/connectors/nube.mjs",
  "/pyrorig/core/base.mjs",
  "/pyrorig/core/escenas.mjs",
  "/pyrorig/core/obras.mjs",
  "/pyrorig/factory/actuacion.mjs",
  "/pyrorig/factory/catalogo.mjs",
  "/pyrorig/factory/chroma.mjs",
  "/pyrorig/ui/escultor3d.mjs",
  "/pyrorig/render/malla3d.mjs",
  "/pyrorig/factory/malla3d.mjs",
  "/pyrorig/ui/calibrador.mjs",
  "/pyrorig/factory/calibres.mjs",
  "/pyrorig/factory/cuerpo.mjs",
  "/pyrorig/factory/esqueleto.mjs",
  "/pyrorig/factory/expresiones-meme.mjs",
  "/pyrorig/factory/geometria.mjs",
  "/pyrorig/factory/gestos.mjs",
  "/pyrorig/factory/imagen.mjs",
  "/pyrorig/factory/ojos.mjs",
  "/pyrorig/factory/personajes.mjs",
  "/pyrorig/factory/registro.mjs",
  "/pyrorig/factory/rig-universal.mjs",
  "/pyrorig/factory/rostro.mjs",
  "/pyrorig/icono.svg",
  "/pyrorig/manifest.json",
  "/pyrorig/render/actuacion.mjs",
  "/pyrorig/render/ciclos.mjs",
  "/pyrorig/render/cinematica.mjs",
  "/pyrorig/render/cuerpo.mjs",
  "/pyrorig/render/escenas.mjs",
  "/pyrorig/render/gestos.mjs",
  "/pyrorig/core/monetizacion.mjs",
  "/pyrorig/render/uniones.mjs",
  "/pyrorig/render/webm-muxer.mjs",
  "/pyrorig/render/marchas/normal.mjs",
  "/pyrorig/render/marchas/cojeo.mjs",
  "/pyrorig/render/marchas/index.mjs",
  "/pyrorig/ui/anuncio.mjs",
  "/pyrorig/render/marcha.mjs",
  "/pyrorig/render/master.mjs",
  "/pyrorig/render/rostro.mjs",
  "/pyrorig/render/salida.mjs",
  "/pyrorig/render/visemas.mjs",
  "/pyrorig/storage/copias.mjs",
  "/pyrorig/storage/legado.mjs",
  "/pyrorig/storage/local.mjs",
  "/pyrorig/storage/proyecto.mjs",
  "/pyrorig/tests/actuacion.mjs",
  "/pyrorig/tests/diagnostico.mjs",
  "/pyrorig/tests/escenas.mjs",
  "/pyrorig/tests/gestos.mjs",
  "/pyrorig/tests/marcha.mjs",
  "/pyrorig/tests/personajes.mjs",
  "/pyrorig/tests/reemplazo.mjs",
  "/pyrorig/tests/registro.mjs",
  "/pyrorig/tests/rostro.mjs",
  "/pyrorig/tests/salida.mjs",
  "/pyrorig/ui/actuacion.css",
  "/pyrorig/ui/actuacion.mjs",
  "/pyrorig/ui/boveda.mjs",
  "/pyrorig/ui/buzon.mjs",
  "/pyrorig/ui/compartir.mjs",
  "/pyrorig/ui/copias.mjs",
  "/pyrorig/ui/cuerpo.css",
  "/pyrorig/ui/cuerpo.mjs",
  "/pyrorig/ui/dom.mjs",
  "/pyrorig/ui/escenas.css",
  "/pyrorig/ui/escenas.mjs",
  "/pyrorig/ui/esqueleto.mjs",
  "/pyrorig/ui/estudio.css",
  "/pyrorig/ui/fabrica.css",
  "/pyrorig/ui/fabrica.mjs",
  "/pyrorig/ui/geokatu.css",
  "/pyrorig/ui/gestos.mjs",
  "/pyrorig/ui/llama.css",
  "/pyrorig/ui/personajes.css",
  "/pyrorig/ui/personajes.mjs",
  "/pyrorig/ui/prompt-maestro.mjs",
  "/pyrorig/ui/registro.css",
  "/pyrorig/ui/registro.mjs",
  "/pyrorig/ui/rostro.css",
  "/pyrorig/ui/rostro.mjs",
  "/pyrorig/ui/tareas.mjs"
];

self.addEventListener('install', ev => {
  ev.waitUntil(
    caches.open(CACHE).then(c => c.addAll([...new Set(ASSETS)].map(u => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', ev => {
  ev.waitUntil(
    caches.keys().then(ks => Promise.all(
      ks.filter(k => k.startsWith('pyrorig-offline-') && k !== CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', ev => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const esDoc = req.mode === 'navigate' || url.pathname === '/pyrorig' || url.pathname === '/pyrorig.html';
  const esAsset = url.pathname.startsWith('/pyrorig/') || url.pathname.startsWith('/edt/v-edt-vivo-1/inter-') || (url.pathname === '/katu/katu-embed.js' || url.pathname === '/katu/agent-bus.js');
  if (!esDoc && !esAsset) return;

  if (esDoc) {
    ev.respondWith(
      fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') {
          const cl = res.clone();
          caches.open(CACHE).then(c => c.put('/pyrorig.html', cl)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('/pyrorig.html'))
    );
    return;
  }

  ev.respondWith(
    caches.open(CACHE).then(async c => {
      const hit = await c.match(req, { ignoreSearch: true });
      const red = fetch(req).then(res => {
        if (res && res.ok && res.type === 'basic') c.put(req, res.clone()).catch(() => {});
        return res;
      }).catch(() => null);
      if (hit) return hit;
      const net = await red;
      return net || new Response('', { status: 503 });
    })
  );
});
