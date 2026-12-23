// GEOKATU Super App · Puente Embebido WhatsApp CMV (SA-04)
// Se activa solo cuando la vista corre dentro del cascaron EDT (?embed=1 o iframe SAMEORIGIN).
// 0 dependencias externas, 0 dialogos nativos, 0 almacenamiento de chats.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var qs = new URLSearchParams(window.location.search);
  var isEmbedded = qs.get('embed') === '1' || window.self !== window.top;
  if (!isEmbedded) return;

  document.documentElement.dataset.saEmbed = '1';

  var RUTA_A_MODULO = {
    '/negocio.html': 'catalogo',
    '/negocio': 'catalogo',
    '/pos.html': 'pos',
    '/pos': 'pos',
    '/stock.html': 'wms',
    '/stock': 'wms',
    '/oficina.html': 'oficina',
    '/oficina': 'oficina',
    '/agenda.html': 'agenda',
    '/agenda': 'agenda',
    '/geo.html': 'mapa',
    '/geo': 'mapa',
    '/index.html': 'edt',
    '/': 'edt',
    '/topografia.html': 'topografia',
    '/topografia': 'topografia',
    '/metricas.html': 'metricas',
    '/metricas': 'metricas',
  };

  function avisarPadre(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch {
      // Ignorar si no existe cascaron padre
    }
  }

  // Recibir contexto del proyecto activo desde el cascaron EDT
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

  // Navegar enlaces internos del ecosistema dentro del cascaron Super App sin abrir pestanas sueltas
  document.addEventListener('click', function (ev) {
    var link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (link) {
      try {
        var targetUrl = new URL(link.getAttribute('href'), window.location.origin);
        if (targetUrl.origin === window.location.origin) {
          var modId = RUTA_A_MODULO[targetUrl.pathname];
          if (modId) {
            ev.preventDefault();
            avisarPadre({ type: 'geokatu:superapp:navigate', modulo: modId });
            return;
          }
        }
      } catch {
        // Dejar comportamiento por defecto si URL no es valida
      }
    }

    // Refrescar Pulso WhatsApp en EDT tras aprobar en Tinder o cerrar/actualizar
    var btn = ev.target && ev.target.closest ? ev.target.closest('button') : null;
    if (btn && (btn.id === 'btn-audit-approve' || btn.id === 'btn-demo-play')) {
      window.setTimeout(function () {
        avisarPadre({ type: 'geokatu:superapp:sync-stats' });
      }, 600);
    }
  });

  // Cuando se importa un respaldo JSON (ej. cmv_clinica_dental_sonrisa_pinares.json), notificar al padre
  document.addEventListener('change', function (ev) {
    var el = ev.target;
    if (el && el.id === 'input-import-json' && el.files && el.files.length > 0) {
      window.setTimeout(function () {
        avisarPadre({
          type: 'geokatu:superapp:toast',
          text: 'Respaldo cargado en Agente WhatsApp. Listo para aprobar en tarjetas y demo.',
        });
        avisarPadre({ type: 'geokatu:superapp:sync-stats' });
      }, 450);
    }
  });

  // Si llega con ?demo=1, enfocar tarjeta de demostracion en vivo al terminar de montar
  if (qs.get('demo') === '1') {
    window.addEventListener('load', function () {
      window.setTimeout(function () {
        var demoCard = document.getElementById('card-demo-ecosistema');
        if (demoCard && typeof demoCard.scrollIntoView === 'function') {
          demoCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 350);
    });
  }
})();
