// GEOKATU · Adaptador Universal ?embed=1 para Sub-ventanas del Shell GEO | KATU (SA-08)
// Cero dependencias externas, 0 CDN, 0 dialogos nativos, 0 emojis.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  // Evitar rechazo no controlado de Firebase Analytics Installations en modo offline
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    var code = r && typeof r === 'object' ? String(r.code || '') : '';
    var msg = r && typeof r === 'object' ? String(r.message || '') : String(r || '');
    if (code === 'installations/app-offline' || msg.indexOf('installations/app-offline') !== -1) {
      ev.preventDefault();
    }
  });

  var qs = new URLSearchParams(window.location.search);
  var isEmbedded = qs.get('embed') === '1' || window.self !== window.top;
  if (!isEmbedded) return;

  document.documentElement.dataset.saEmbed = '1';

  // Ocultar cabeceras redundantes en vistas heredadas embebidas sin romper su funcionalidad
  if (!document.getElementById('katu-embed-style')) {
    var st = document.createElement('style');
    st.id = 'katu-embed-style';
    st.textContent = [
      'html[data-sa-embed="1"] [data-ocultar-embed="1"]{display:none!important}',
      'html[data-sa-embed="1"] .btn-volver-oficina{display:none!important}',
    ].join('');
    (document.head || document.documentElement).appendChild(st);
  }

  var RUTA_A_MODULO = {
    '/geokatu-whatsapp-cmv.html': 'whatsapp',
    '/geokatu-whatsapp-cmv': 'whatsapp',
    '/negocio.html': 'catalogo',
    '/negocio': 'catalogo',
    '/pos.html': 'pos',
    '/pos': 'pos',
    '/wms.html': 'wms',
    '/wms': 'wms',
    '/stock.html': 'wms',
    '/stock': 'wms',
    '/inventario.html': 'wms',
    '/inventario': 'wms',
    '/mapatienda.html': 'wms',
    '/mapatienda': 'wms',
    '/oficina.html': 'config',
    '/oficina': 'config',
    '/gestion-negocio.html': 'config',
    '/agenda.html': 'agenda',
    '/agenda': 'agenda',
    '/geo.html': 'mapa',
    '/geo': 'mapa',
    '/topografia.html': 'topografia',
    '/topografia': 'topografia',
    '/index.html': 'edt',
    '/': 'edt',
  };

  function avisarPadre(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch {
      // Ignorar si no existe padre
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return;
    var msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'geokatu:superapp:context') {
      document.documentElement.dataset.saProject = String(msg.projectKey || '');
      if (msg.theme === 'light' || msg.theme === 'dark') {
        document.documentElement.dataset.saTheme = msg.theme;
      }
    }
  });

  document.addEventListener('click', function (ev) {
    var link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!link) return;
    if (link.target === '_blank') return;
    try {
      var targetUrl = new URL(link.getAttribute('href'), window.location.origin);
      if (targetUrl.origin !== window.location.origin) return;
      var modId = RUTA_A_MODULO[targetUrl.pathname];
      if (modId) {
        ev.preventDefault();
        avisarPadre({ type: 'geokatu:superapp:navigate', modulo: modId });
      }
    } catch {
      // Mantener navegacion estandar
    }
  });

  window.GEOKATU_EMBED = Object.freeze({
    activo: true,
    navegar: function (modulo) {
      var destino = RUTA_A_MODULO['/' + String(modulo || '').replace(/^\/+/, '')] || String(modulo || 'edt');
      avisarPadre({ type: 'geokatu:superapp:navigate', modulo: destino });
    },
    avisar: function (texto) {
      avisarPadre({ type: 'geokatu:superapp:toast', text: String(texto || '').slice(0, 120) });
    },
  });
})();
