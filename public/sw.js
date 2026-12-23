/**
 * GEOKATU SERVICE WORKER - ARQUITECTURA OFFLINE-FIRST Y VECTORIAL
 * Versión: geokatu-cache-v25-pwa-geokatu
 * Soporte: PMTiles (Range Requests), Matriz Comercial y URLs Limpias
 */

const CACHE_NAME = 'geokatu-cache-v25-pwa-geokatu';
const MAP_CACHE_NAME = 'geokatu-map-tiles-v3';

// 1. Módulos esenciales del ecosistema GEOKATU (Cero 404, precarga inmediata)
const urlsToCache = [
    '/', '/negocio', '/negocio.html', '/negocio.css', '/catalogo-experiencia.css',
        '/terminal', '/terminal.html', '/terminal-shell.js', '/scanner-hub.js', '/html5-qrcode.min.js', '/qrcode.min.js',
    '/pos', '/pos.html', '/pos.js', '/estilos-pos.css',
    '/oficina', '/oficina.html', '/oficinaempleado.html', '/auth-gate.js',
    '/stock', '/stock.html', '/stock.css', '/inventario', '/inventario.html', '/inventario.js', '/inventario.css',
        '/mapatienda', '/mapatienda.html', '/mapatienda.css',
    '/inmueble', '/inmueble.html', '/inmobiliaria', '/inmobiliaria.html', '/inmobiliaria.js',
    '/catalogo-experiencia.js', '/branding-cuarzos.js', '/arranque-geokatu.js',
    '/manifest.json', '/marca-geokatu.svg', '/assets/icon-192.png', '/assets/icon-512.png',
    '/assets/icon-metricas.png', '/assets/icon-pos.png', '/assets/icon-oficina.png', '/onboarding-core.js', '/estudio-imagen-universal.js', '/core-db.js', '/firebase-config.js', '/motor-mapa.js',
    '/auth-mando.js', '/profiler.js', '/ui-estilos.css', '/pines.css', '/maplibre-gl.js', '/maplibre-gl.css', '/pmtiles.js', '/estilo-fresco.json', '/operaciones-integridad.js',
    // SA-03: Agente WhatsApp CMV y sub-ventanas Super App 100% Offline-First
    '/geokatu-whatsapp-cmv', '/geokatu-whatsapp-cmv.html',
    '/wa-cmv/manifest.json', '/wa-cmv/styles.css', '/wa-cmv/app.js', '/wa-cmv/wizard.js',
    '/wa-cmv/auditor-tinder.js', '/wa-cmv/portal.js', '/wa-cmv/embed-bridge.js',
    '/wa-cmv/sdk/firebase-app-compat.js', '/wa-cmv/sdk/firebase-auth-compat.js', '/wa-cmv/sdk/firebase-firestore-compat.js',
    '/agenda', '/agenda.html', '/topografia', '/topografia.html', '/metricas', '/metricas.html',
    // SA-04: Shell Dual GEO | KATU en / + motor EDT completo Offline-First
    '/index.html', '/geo', '/geo.html', '/edt', '/edt.html',
    '/edt/v-edt-vivo-1/manifest-edt.json', '/edt/v-edt-vivo-1/marca-geokatu.svg',
    '/edt/v-edt-vivo-1/edt-vivo.css?v=gk80r4', '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
    '/edt/v-edt-vivo-1/superapp-shell.css?v=sa5', '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa5',
    '/edt/v-edt-vivo-1/superapp-tablas.mjs?v=sa5', '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa5',
    '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa5', '/edt/v-edt-vivo-1/api.mjs',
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
    // SA-05: Nucleo limpio KATU (Bus + Embed + Configuracion/Branding + WMS Produccion)
    '/wms', '/wms.html',
    '/katu/katu-bus.mjs?v=sa5', '/katu/katu-embed.js?v=sa5',
    '/katu/katu-config.mjs?v=sa5', '/katu/katu-wms.mjs?v=sa5',
    '/katu/katu-wms-ui.mjs?v=sa5', '/katu/katu-wms.css?v=sa5',
    ...['app','firestore','auth','analytics','storage','database','functions','app-check'].map(name =>
        'https://www.gstatic.com/firebasejs/10.8.0/firebase-' + name + '.js')
];

// Instalación atómica y tolerante a fallos
self.addEventListener('install', event => {
    // La nueva versión toma el control en la próxima sesión sin pestañas de la versión anterior, sin mezclar módulos abiertos.
    event.waitUntil(
        caches.open(CACHE_NAME).then(async cache => {
            // Cuatro descargas simultáneas: sin bloquear una detrás de otra.
            const pendientes = urlsToCache.slice();
            await Promise.all(Array.from({length: 4}, async () => {
              while (pendientes.length) {
                const url = pendientes.shift();
                try {
                    await cache.add(url);
                } catch (err) {
                    console.warn(`[SW Precache Omitido]: ${url} no se pudo precargar.`);
                }
              }
            }));
        })
    );
});

// Activación y depuración de cachés antiguos
self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys().then(async cacheNames => {
            const actual = await caches.open(CACHE_NAME);
                        // Conserva solo recursos multimedia visitados; nunca arrastra JS/HTML/CSS antiguos ni evidencias privadas (C07/C22).
            for (const name of cacheNames.filter(n => n.startsWith('geokatu-cache-') && n !== CACHE_NAME)) {
                const anterior = await caches.open(name);
                for (const req of await anterior.keys()) {
                    const reqUrl = new URL(req.url);
                                        const esCodigoApp = reqUrl.origin === self.location.origin && (reqUrl.pathname === '/' || /\.(html|js|css|json)$/i.test(reqUrl.pathname) || !reqUrl.pathname.includes('.'));
                    const esEvidenciaPrivada = reqUrl.href.includes('boveda_pasarelas_evidencia') || reqUrl.href.includes('pirobonianos');
                    if (!esCodigoApp && !esEvidenciaPrivada && !(await actual.match(req))) {
                        const response = await anterior.match(req);
                        if (response) await actual.put(req, response);
                    }
                }
                await caches.delete(name);
            }
        }).then(() => self.clients.claim())
    );
});

// Interceptor de tráfico de red
self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    // El directorio público se renueva en red; IndexedDB decide si conserva la última copia válida.
    if (url.hostname === 'storage.googleapis.com' &&
        url.pathname === '/geo-katu.firebasestorage.app/directorio_matriz.json') return;

        // Bypass obligatorio para Firestore, Auth, Functions, Pasarelas (Bold/Wompi) y Evidencias Privadas (C07/C17)
    if (
        url.hostname.includes('firestore.googleapis.com') ||
        url.hostname.includes('identitytoolkit') ||
        url.hostname.includes('securetoken.googleapis.com') ||
        url.hostname.includes('cloudfunctions.net') ||
        url.hostname.includes('wompi.co') ||
        url.hostname.includes('bold.co') ||
        url.pathname.startsWith('/api/') ||
                url.pathname.startsWith('/pasarelas') ||
        url.pathname.startsWith('/piro-') ||
        url.pathname.startsWith('/pyrorig') ||
        url.href.includes('boveda_pasarelas_evidencia') ||
        url.href.includes('pirobonianos') ||
        (url.hostname.includes('firebasestorage.googleapis.com') && url.searchParams.get('alt') !== 'media')
    ) {
        return;
    }


    // A. ESTRATEGIA PARA MAPAS VECTORIALES (PMTILES CON HTTP RANGE REQUESTS)
    if (url.pathname.endsWith('.pmtiles')) {
        event.respondWith(
            caches.open(MAP_CACHE_NAME).then(async mapCache => {
                // Generar clave de fragmento por rango de bytes
                const rangeHeader = event.request.headers.get('range') || 'bytes=all';
                const keyURL = new URL(event.request.url);
                keyURL.searchParams.set('__gk_range', rangeHeader);
                const cacheKey = new Request(keyURL.href);
                const cachedFragment = await mapCache.match(cacheKey);
                if (cachedFragment) {
                    const headers = new Headers(cachedFragment.headers);
                    const status = Number(headers.get('x-gk-range-status') || 200);
                    headers.delete('x-gk-range-status');
                    return new Response(cachedFragment.body, {status, headers});
                }
                try {
                    const response = await fetch(event.request);
                    if (response.status === 200 || response.status === 206) {
                        const copy = response.clone();
                        const save = (async () => {
                            const headers = new Headers(copy.headers);
                            headers.set('x-gk-range-status', String(copy.status));
                            // Cache Storage rechaza 206; se reconstruye al leer, con Content-Range intacto.
                            await mapCache.put(cacheKey, new Response(await copy.arrayBuffer(), {status:200, headers}));
                            const keys = await mapCache.keys();
                            if (keys.length > 1200) await mapCache.delete(keys[0]);
                        })().catch(() => {});
                        await save;
                    }
                    return response;
                } catch (err) {
                    return new Response('Esta zona no está descargada', {status:503});
                }
            })
        );
        return;
    }

    // Solo recursos públicos conocidos. Las consultas conservan su identidad completa.
    const publico = url.origin === self.location.origin ||
        (['geokatu.com','www.geokatu.com'].includes(url.hostname) && /^\/(fonts|sprites)\//.test(url.pathname)) ||
        (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/')) ||
        url.hostname === 'storage.googleapis.com' ||
        (url.hostname === 'firebasestorage.googleapis.com' && url.searchParams.get('alt') === 'media');
    if (event.request.method !== 'GET' || !publico || event.request.headers.has('authorization')) return;
    const key = event.request.mode === 'navigate'
        ? new Request(url.origin + (url.pathname === '/index.html' ? '/' : url.pathname))
        : event.request;
    // Registrar waitUntil durante el evento mantiene vivas las actualizaciones de fondo.
    const work = (async () => {
        const cache = await caches.open(CACHE_NAME);
        const cached = await cache.match(key);
        const update = fetch(event.request).then(async response => {
            if (response.ok && response.status === 200 && response.type !== 'opaque') {
                try { await cache.put(key, response.clone()); } catch (_) {}
            }
            return response;
        }).catch(async () => {
            if (cached) return cached;
            if (event.request.mode === 'navigate') {
                const page = await cache.match(url.pathname + '.html');
                if (page) return page;
                return new Response('Esta página aún no está descargada. Conéctate para abrirla por primera vez.',
                    {status:503, headers:{'Content-Type':'text/plain; charset=utf-8'}});
            }
            return new Response('Recurso no disponible sin conexión', {status:503});
        });
        return {response: cached || update, update};
    })();
    event.respondWith(work.then(result => result.response));
    event.waitUntil(work.then(result => result.update).then(() => undefined));
});
