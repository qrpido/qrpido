// GEOKATU · Adaptador Universal ?embed=1 + Inspector Visual EDT + Puente Buzon Drive para PYRORIG y Apps (SA-12)
// Cero dependencias externas, 0 CDN, 0 dialogos nativos, 0 emojis.
(function () {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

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
  if (isEmbedded) {
    document.documentElement.dataset.saEmbed = '1';
  }

  function avisarPadre(payload) {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(payload, window.location.origin);
      }
    } catch {
      // Sin padre accesible
    }
  }

  // 1. Auto-cargar /edt/v-edt-vivo-1/edt-inspector.js en todas las apps internas (PYRORIG, POS, WMS, etc.)
  //    para que el boton "Inspeccionar" de EDT funcione dentro del iframe.
  // 0. Auto-cargar GEOKATU Agent Bus v1 (protocolo dual JSON-primero para agentes)
  function cargarAgentBusSiFalta() {
    if (window.GEOKATU_AGENT || document.querySelector('script[src*="/katu/agent-bus.js"]')) return;
    var sc = document.createElement('script');
    sc.src = '/katu/agent-bus.js?v=1';
    sc.async = true;
    sc.onload = function () {
      avisarPadre({ type: 'geokatu:agent-bus:ready', path: window.location.pathname });
    };
    (document.head || document.documentElement).appendChild(sc);
  }
  cargarAgentBusSiFalta();

  function cargarInspectorEdtSiFalta() {
    if (!isEmbedded) return;
    if (window.__EDT_INSPECTOR_LOADED__ || document.querySelector('script[src*="edt-inspector.js"]')) return;
    var sc = document.createElement('script');
    sc.src = '/edt/v-edt-vivo-1/edt-inspector.js';
    sc.async = true;
    sc.onload = function () {
      window.__EDT_INSPECTOR_LOADED__ = true;
      avisarPadre({ type: 'geokatu:edt:inspector-ready', path: window.location.pathname });
    };
    (document.head || document.documentElement).appendChild(sc);
  }

  // 2. Modo inspeccion ligero propio (si el usuario activa "Inspeccionar" desde el carril Herramientas de KATU)
  var inspectActivo = false;
  var inspectHoverEl = null;

  function calcularSelectorSimple(el) {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return '#' + el.id;
    var tag = el.tagName.toLowerCase();
    var cls = typeof el.className === 'string'
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
      : '';
    return cls ? tag + '.' + cls : tag;
  }

  function actualizarMarcoHover(el) {
    var box = document.getElementById('gk-inspect-ring');
    if (!box) {
      box = document.createElement('div');
      box.id = 'gk-inspect-ring';
      box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483640;border:2px solid #ff8a35;background:rgba(255,138,53,.14);border-radius:6px;transition:all .08s ease';
      document.documentElement.appendChild(box);
    }
    if (!el || !inspectActivo) {
      box.style.display = 'none';
      return;
    }
    var r = el.getBoundingClientRect();
    box.style.display = 'block';
    box.style.left = Math.max(0, r.left) + 'px';
    box.style.top = Math.max(0, r.top) + 'px';
    box.style.width = Math.max(8, r.width) + 'px';
    box.style.height = Math.max(8, r.height) + 'px';
  }

  function establecerModoInspeccion(activo) {
    inspectActivo = Boolean(activo);
    document.documentElement.style.cursor = inspectActivo ? 'crosshair' : '';
    if (!inspectActivo) actualizarMarcoHover(null);
  }

  document.addEventListener(
    'pointermove',
    function (ev) {
      if (!inspectActivo) return;
      inspectHoverEl = ev.target;
      actualizarMarcoHover(inspectHoverEl);
    },
    true,
  );

  document.addEventListener(
    'click',
    function (ev) {
      if (!inspectActivo) return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      var el = ev.target;
      var rect = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
      // Si la app (ej. PYRORIG) expone estado de escena/frame, lo adjuntamos automaticamente al senalamiento!
      var contextoApp = null;
      try {
        if (typeof window.GEOKATU_APP_CONTEXT === 'function') contextoApp = window.GEOKATU_APP_CONTEXT();
        else if (window.PYRORIG_STATE) contextoApp = { escena: window.PYRORIG_STATE.escena || '', frame: window.PYRORIG_STATE.frame || 0 };
      } catch {
        contextoApp = null;
      }
      avisarPadre({
        type: 'geokatu:edt:inspect-picked',
        punto: {
          ruta: window.location.pathname,
          selector: calcularSelectorSimple(el),
          texto: String(el?.innerText || el?.getAttribute?.('aria-label') || el?.tagName || '').trim().slice(0, 80),
          rect: { x: Math.round(rect.left), y: Math.round(rect.top), w: Math.round(rect.width), h: Math.round(rect.height) },
          contextoApp: contextoApp,
          ts: Date.now(),
        },
      });
    },
    true,
  );

  if (isEmbedded && !document.getElementById('katu-embed-style')) {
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
    '/activar.html': 'whatsapp',
    '/activar': 'whatsapp',
    '/negocio.html': 'catalogo',
    '/negocio': 'catalogo',
    '/pos.html': 'pos',
    '/pos': 'pos',
    '/wms.html': 'wms',
    '/wms': 'wms',
    '/pyrorig.html': 'pyrorig',
    '/pyrorig': 'pyrorig',
    '/agenda.html': 'agenda',
    '/agenda': 'agenda',
    '/geo.html': 'mapa',
    '/geo': 'mapa',
    '/topografia.html': 'topografia',
    '/topografia': 'topografia',
    '/index.html': 'edt',
    '/': 'edt',
  };

  var drivePendientes = new Map();

  window.addEventListener('message', function (event) {
    if (event.origin !== window.location.origin) return;
    var msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'geokatu:superapp:context') {
      document.documentElement.dataset.saProject = String(msg.projectKey || '');
      if (msg.theme === 'light' || msg.theme === 'dark') {
        document.documentElement.dataset.saTheme = msg.theme;
      }
    } else if (msg.type === 'geokatu:edt:inspect-toggle') {
      establecerModoInspeccion(Boolean(msg.activo));
    } else if (msg.type === 'geokatu:edt:drive-inbox-res' && msg.reqId && drivePendientes.has(msg.reqId)) {
      var resolve = drivePendientes.get(msg.reqId);
      drivePendientes.delete(msg.reqId);
      resolve(msg);
    }
  });

  document.addEventListener('click', function (ev) {
    if (inspectActivo) return;
    var link = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!link || link.target === '_blank') return;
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

  // API publica para PYRORIG y cualquier app interna conectada a EDT
  window.GEOKATU_EDT_BRIDGE = Object.freeze({
    embebido: isEmbedded,
    manualObligatorio: true,
    manualUrl: '/edt/MANUAL_AGENTE.md',
    obtenerManualAgente: async function () {
      try {
        var r = await fetch('/edt/MANUAL_AGENTE.md');
        return r.ok ? await r.text() : '';
      } catch {
        return '';
      }
    },
    activarInspeccion: establecerModoInspeccion,
    reportarHallazgoVisual: function (punto) {
      avisarPadre({ type: 'geokatu:edt:inspect-picked', punto: punto || {} });
    },
    solicitarBuzonDrive: function (accion, payload) {
      return new Promise(function (resolve) {
        var reqId = 'drv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        drivePendientes.set(reqId, resolve);
        avisarPadre({
          type: 'geokatu:edt:drive-inbox-req',
          reqId: reqId,
          accion: String(accion || 'estado'),
          ruta: window.location.pathname,
          payload: payload || {},
        });
        setTimeout(function () {
          if (drivePendientes.has(reqId)) {
            drivePendientes.delete(reqId);
            resolve({ ok: false, motivo: 'timeout_puente_edt' });
          }
        }, 4000);
      });
    },
  });

  window.GEOKATU_EMBED = Object.freeze({
    activo: isEmbedded,
    navegar: function (modulo) {
      var destino = RUTA_A_MODULO['/' + String(modulo || '').replace(/^\/+/, '')] || String(modulo || 'edt');
      avisarPadre({ type: 'geokatu:superapp:navigate', modulo: destino });
    },
    avisar: function (texto) {
      avisarPadre({ type: 'geokatu:superapp:toast', text: String(texto || '').slice(0, 120) });
    },
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cargarInspectorEdtSiFalta);
  } else {
    cargarInspectorEdtSiFalta();
  }
})();
