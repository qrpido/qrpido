(function () {
  'use strict';

  var HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;
  var SEP_DOBLE_RE = /[-_]{2,}/;
  var RESERVADOS = new Set([
    'activar', 'admin', 'agenda', 'api', 'app', 'assets', 'auth', 'ayuda',
    'blog', 'checkout', 'cmv', 'consola', 'contacto', 'cuenta', 'demo',
    'directorio', 'docs', 'edt', 'edt-api', 'favicon', 'ftp', 'geo',
    'geokatu', 'geokatu-whatsapp-admin', 'geokatu-whatsapp-cmv', 'health',
    'home', 'index', 'inicio', 'inventario', 'katu', 'kyc', 'legal',
    'login', 'logout', 'mail', 'manifest', 'mapatienda', 'metricas',
    'negocio', 'negocios', 'oauth', 'offline', 'oficina', 'oficinaempleado',
    'onboarding', 'onboarding-geokatu', 'pagos', 'panel', 'pasarelas',
    'perfil', 'planes', 'pos', 'precios', 'privacidad', 'pyrorig',
    'pyrorig-api', 'registro', 'robots', 'root', 'sitemap', 'soporte',
    'status', 'stock', 'superadmin', 'sw', 'terminal', 'terminos', 'test',
    'tienda', 'tiendas', 'topografia', 'tramites', 'wa-api', 'wa-cmv',
    'webhook', 'webhooks', 'whatsapp', 'wms', 'www'
  ]);

  var MENSAJES_ERROR = {
    HANDLE_VACIO: 'Escribe tu nombre de usuario (3 a 30 caracteres).',
    LONGITUD_INVALIDA: 'Debe tener entre 3 y 30 caracteres.',
    FORMATO_INVALIDO: 'Usa solo letras, números, "-" o "_" (sin puntos ni espacios).',
    HANDLE_RESERVADO: 'Ese nombre está reservado por el sistema. Prueba otro.',
    HANDLE_OCUPADO: 'Ese @nombreusuario ya está tomado. Prueba otra variante.'
  };

  function limpiar(raw) {
    return String(raw || '').trim().replace(/^@+/, '').toLowerCase();
  }

  function validarLocal(raw) {
    var h = limpiar(raw);
    if (!h) return { ok: false, error: 'HANDLE_VACIO', handle: '' };
    if (h.length < 3 || h.length > 30) return { ok: false, error: 'LONGITUD_INVALIDA', handle: h };
    if (!HANDLE_RE.test(h) || SEP_DOBLE_RE.test(h)) return { ok: false, error: 'FORMATO_INVALIDO', handle: h };
    if (RESERVADOS.has(h)) return { ok: false, error: 'HANDLE_RESERVADO', handle: h };
    return { ok: true, handle: h };
  }

  function pintarRubroLanding() {
    var pill = document.getElementById('auth-rubro-pill');
    if (!pill) return;
    var etiqueta = '';
    try {
      var qs = new URLSearchParams(window.location.search || '');
      etiqueta = (qs.get('negocio') || qs.get('categoria') || '').trim();
      if (!etiqueta) {
        var raw = window.localStorage.getItem('geokatu_pref_landing');
        if (raw) {
          var p = JSON.parse(raw);
          if (p && (!p.ts || Date.now() - Number(p.ts) < 30 * 60 * 1000)) {
            etiqueta = String(p.negocio || p.categoria || '').trim();
          }
        }
      }
    } catch (_) {}
    if (etiqueta) {
      pill.textContent = 'Perfil listo: ' + etiqueta;
      pill.hidden = false;
    } else {
      pill.hidden = true;
    }
  }

  function montar() {
    pintarRubroLanding();
    var input = document.getElementById('input-handle-usuario');
    var badge = document.getElementById('handle-status-badge');
    var slugEl = document.getElementById('handle-preview-slug');
    var feedback = document.getElementById('handle-feedback');
    var btnReservar = document.getElementById('btn-handle-reservar');
    var btnCopiar = document.getElementById('btn-handle-copiar');
    if (!input || !badge || !slugEl || !feedback || !btnReservar || !btnCopiar) return;

    var userActual = null;
    var handleCertificado = '';
    var ultimoDisponible = '';
    var debounceTimer = null;
    var consultaSeq = 0;

    function setFeedback(texto, tipo) {
      feedback.textContent = texto;
      feedback.classList.remove('is-ok', 'is-err', 'is-warn');
      if (tipo) feedback.classList.add(tipo);
    }

    function setBadge(texto, ok) {
      badge.textContent = texto;
      badge.classList.toggle('badge-ok', Boolean(ok));
    }

    function actualizarEnlacesConHandle(h) {
      if (!h) return;
      try {
        window.localStorage.setItem('geokatu_handle_actual', h);
      } catch (_) {}
      var linkCat = document.getElementById('eco-link-catalogo');
      if (linkCat) linkCat.setAttribute('href', '/' + h);
      btnCopiar.hidden = false;
      try {
        if (window.top === window.self && window.history && window.history.replaceState) {
          var p = (window.location.pathname || '').replace(/\/+$/, '');
          if (p === '/activar' || p === '/activar.html' || /^\/@?[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]\/panel$/i.test(p)) {
            var destino = '/' + h + '/panel' + (window.location.search || '');
            if (window.location.pathname + (window.location.search || '') !== destino) {
              window.history.replaceState(null, '', destino);
            }
          }
        }
      } catch (_) {}
    }

    async function postHandle(action, body) {
      if (!userActual || !navigator.onLine) {
        throw new Error('Inicia sesión y comprueba tu conexión.');
      }
      var actor = userActual;
      var enviar = async function (refrescar) {
        var token = await actor.getIdToken(refrescar);
        var ac = typeof window.obtenerTokenAppCheckWa === 'function'
          ? await window.obtenerTokenAppCheckWa(refrescar)
          : '';
        var headers = {
          Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json'
        };
        if (ac) headers['X-Firebase-AppCheck'] = ac;
        return fetch('/api/wa/v11/' + action, {
          method: 'POST',
          headers: headers,
          cache: 'no-store',
          body: JSON.stringify(body || {})
        });
      };
      var res = await enviar(false);
      if (res.status === 401 && actor === userActual) res = await enviar(true);
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok && !data.motivo && !data.error) {
        throw new Error('No se pudo validar en el servidor.');
      }
      return data;
    }

    async function consultarDisponibilidad(h) {
      var seq = ++consultaSeq;
      setBadge('Verificando...', false);
      setFeedback('Comprobando disponibilidad de @' + h + '...', 'is-warn');
      btnReservar.disabled = true;

      try {
        var data = await postHandle('handle-disponible', { handle: h });
        if (seq !== consultaSeq) return;

        if (data.propio) {
          handleCertificado = data.handle || h;
          ultimoDisponible = handleCertificado;
          setBadge('Certificado', true);
          setFeedback('Este ya es tu enlace activo: www.geokatu.com/' + handleCertificado, 'is-ok');
          btnReservar.disabled = true;
          btnReservar.textContent = 'Enlace activo';
          actualizarEnlacesConHandle(handleCertificado);
          return;
        }

        if (data.disponible) {
          ultimoDisponible = data.handle || h;
          setBadge('Disponible', true);
          setFeedback('@' + ultimoDisponible + ' está libre. Pulsa certificar para reservarlo.', 'is-ok');
          btnReservar.disabled = false;
          btnReservar.textContent = handleCertificado ? 'Cambiar enlace' : 'Certificar enlace';
        } else {
          ultimoDisponible = '';
          setBadge('No disponible', false);
          var msg = MENSAJES_ERROR[data.motivo || data.error] || 'Ese nombre no está disponible.';
          if (data.sugerencia) msg += ' Sugerencia: @' + data.sugerencia;
          setFeedback(msg, 'is-err');
          btnReservar.disabled = true;
        }
      } catch (err) {
        if (seq !== consultaSeq) return;
        setBadge('Sin conexión', false);
        setFeedback(err.message || 'Error al verificar disponibilidad.', 'is-err');
        btnReservar.disabled = true;
      }
    }

    function evaluarEntrada() {
      clearTimeout(debounceTimer);
      var v = validarLocal(input.value);
      slugEl.textContent = v.handle || 'tunegocio';

      if (!v.ok) {
        ultimoDisponible = '';
        btnReservar.disabled = true;
        setBadge(handleCertificado ? 'Certificado' : 'Sin asignar', Boolean(handleCertificado));
        setFeedback(MENSAJES_ERROR[v.error] || 'Nombre inválido.', v.handle ? 'is-err' : '');
        return;
      }

      if (handleCertificado && v.handle === handleCertificado) {
        ultimoDisponible = handleCertificado;
        btnReservar.disabled = true;
        btnReservar.textContent = 'Enlace activo';
        setBadge('Certificado', true);
        setFeedback('Tu enlace activo es www.geokatu.com/' + handleCertificado, 'is-ok');
        return;
      }

      if (!userActual) {
        ultimoDisponible = '';
        btnReservar.disabled = true;
        setBadge('Inicia sesión', false);
        setFeedback('Formato válido. Entra con Google arriba para certificar @' + v.handle + '.', 'is-warn');
        return;
      }

      debounceTimer = setTimeout(function () {
        consultarDisponibilidad(v.handle);
      }, 400);
    }

    input.addEventListener('input', evaluarEntrada);

    btnReservar.addEventListener('click', async function () {
      var v = validarLocal(input.value);
      if (!v.ok || !userActual) return;
      btnReservar.disabled = true;
      btnReservar.textContent = 'Certificando...';
      setBadge('Guardando...', false);
      try {
        var res = await postHandle('handle-reservar', { handle: v.handle });
        if (!res.ok) {
          var errMsg = MENSAJES_ERROR[res.error] || 'No se pudo certificar este enlace.';
          setBadge('No disponible', false);
          setFeedback(errMsg, 'is-err');
          btnReservar.textContent = handleCertificado ? 'Cambiar enlace' : 'Certificar enlace';
          return;
        }
        handleCertificado = res.handle;
        ultimoDisponible = res.handle;
        input.value = res.handle;
        slugEl.textContent = res.handle;
        setBadge('Certificado', true);
        setFeedback('Enlace certificado: www.geokatu.com/' + res.handle, 'is-ok');
        btnReservar.textContent = 'Enlace activo';
        actualizarEnlacesConHandle(res.handle);
      } catch (err) {
        setBadge('Error', false);
        setFeedback(err.message || 'No se pudo guardar el enlace.', 'is-err');
        btnReservar.disabled = false;
        btnReservar.textContent = handleCertificado ? 'Cambiar enlace' : 'Certificar enlace';
      }
    });

    btnCopiar.addEventListener('click', function () {
      var h = handleCertificado || ultimoDisponible;
      if (!h) return;
      var url = 'https://www.geokatu.com/' + h;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          setFeedback('Copiado: ' + url, 'is-ok');
        }).catch(function () {
          setFeedback('Tu enlace: ' + url, 'is-ok');
        });
      } else {
        setFeedback('Tu enlace: ' + url, 'is-ok');
      }
    });

    async function cargarHandleActual(user) {
      if (!user || !window.firebase || !firebase.firestore) return;
      try {
        var snap = await firebase.firestore().collection('wa_tenants').doc(user.uid).get();
        var data = snap.exists ? (snap.data() || {}) : {};
        var h = typeof data.handle === 'string' ? limpiar(data.handle) : '';
        if (h) {
          handleCertificado = h;
          input.value = h;
          slugEl.textContent = h;
          setBadge('Certificado', true);
          setFeedback('Tu enlace activo es www.geokatu.com/' + h, 'is-ok');
          btnReservar.disabled = true;
          btnReservar.textContent = 'Enlace activo';
          actualizarEnlacesConHandle(h);
        } else if (input.value.trim()) {
          evaluarEntrada();
        }
      } catch (_) {
        // Sin conexión o tenant aún sin crear
      }
    }

    if (window.firebase && firebase.auth) {
      firebase.auth().onAuthStateChanged(function (u) {
        userActual = u || null;
        if (userActual) {
          cargarHandleActual(userActual);
        } else {
          handleCertificado = '';
          btnCopiar.hidden = true;
          evaluarEntrada();
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montar);
  } else {
    montar();
  }
})();
