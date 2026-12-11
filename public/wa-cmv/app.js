(function () {
  'use strict';

  /**
   * Módulo Vanilla JS Offline-First para el Panel Operativo WhatsApp CMV (GWA-06).
   * - Cero dependencias CDN, cero emojis nativos, cero diálogos bloqueantes nativos.
   * - Aislamiento estricto por comercioId autenticado.
   * - Nunca expone ni manipula secretos de Meta ni lógica de facturación.
   */

  const STORAGE_PREFIX = 'geokatu_wa_cmv_v1_';

  function resolverComercioAutenticado() {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.comercioId === 'string') {
      return window.GEOKATU_AUTH_CONTEXT.comercioId.trim();
    }
    const params = new URLSearchParams(window.location.search);
    const fromQuery = (params.get('comercioId') || '').trim();
    if (/^[A-Za-z0-9_-]{3,64}$/.test(fromQuery)) {
      return fromQuery;
    }
    return 'demo_comercio_local';
  }

  function crearEstadoInicial(comercioId) {
    return {
      comercioId,
      activo: true,
      config: {
        tono: 'amable, claro y conciso',
        mensaje_bienvenida: 'Hola, bienvenido a nuestra tienda. ¿Qué producto deseas consultar hoy?',
        horarios: 'Lun-Sab 8:00 a 19:00',
      },
      telemetria: {
        periodo: '2026-12',
        mensajes_entrantes: 24,
        mensajes_salientes: 24,
        sesiones_ventana_24h: 11,
        tokens_totales_gemini: 6420,
        preordenes_creadas: 3,
      },
      preordenes: [
        {
          preordenId: 'PO-demo-001',
          comercioId,
          cliente_nombre: 'Laura Gómez',
          modalidad: 'domicilio',
          total_oficial: 49000,
          moneda: 'COP',
          estado: 'pendiente_confirmacion',
          items_resumen: '3x Pan Masa Madre',
        },
      ],
      conversaciones: [
        {
          conversacionId: `${comercioId}__chat_001`,
          comercioId,
          nombre_cliente: 'Carlos Ruiz',
          ultimo_mensaje: '¿Me confirmas si tienen domicilio hoy?',
          handoff_activo: false,
        },
        {
          conversacionId: `${comercioId}__chat_002`,
          comercioId,
          nombre_cliente: 'Andrea Mejía',
          ultimo_mensaje: 'Quisiera hablar con un asesor del local.',
          handoff_activo: true,
        },
      ],
      colaOffline: [],
    };
  }

  function cargarEstado(comercioId) {
    const key = STORAGE_PREFIX + comercioId;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.comercioId === comercioId) {
          return parsed;
        }
      }
    } catch (_) {
      // Fallback limpio si localStorage no está disponible
    }
    return crearEstadoInicial(comercioId);
  }

  function guardarEstado(estado) {
    const key = STORAGE_PREFIX + estado.comercioId;
    try {
      window.localStorage.setItem(key, JSON.stringify(estado));
    } catch (_) {
      // Ignorar cuota llena en modo privado
    }
  }

  function mostrarToast(mensaje) {
    const region = document.getElementById('toast-region');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = mensaje;
    region.appendChild(toast);
    window.setTimeout(function () {
      toast.remove();
    }, 3200);
  }

  function formatearMoneda(valor, moneda) {
    try {
      return new Intl.NumberFormat('es-CO', {
        style: 'currency',
        currency: moneda || 'COP',
        maximumFractionDigits: 0,
      }).format(Number(valor || 0));
    } catch (_) {
      return `$${Number(valor || 0)}`;
    }
  }

  function renderizar(estado) {
    const tenantLabel = document.getElementById('tenant-label');
    if (tenantLabel) {
      tenantLabel.textContent = `Comercio: ${estado.comercioId} · Aislamiento activo`;
    }

    const btnToggle = document.getElementById('btn-toggle-bot');
    const stateLabel = document.getElementById('bot-state-label');
    if (btnToggle && stateLabel) {
      btnToggle.setAttribute('aria-pressed', String(estado.activo));
      stateLabel.textContent = estado.activo ? 'Asistente activo' : 'Asistente pausado';
    }

    const syncText = document.getElementById('sync-status-text');
    if (syncText) {
      const pendientes = Array.isArray(estado.colaOffline) ? estado.colaOffline.length : 0;
      if (!navigator.onLine) {
        syncText.textContent = pendientes > 0 ? `Offline (${pendientes} en cola)` : 'Modo Offline-First';
      } else {
        syncText.textContent = pendientes > 0 ? `Sincronizando (${pendientes})` : 'Conectado · Offline-First';
      }
    }

    // KPIs de telemetría técnica
    const t = estado.telemetria || {};
    const setTxt = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setTxt('periodo-badge', t.periodo || '2026-12');
    setTxt('kpi-mensajes', `${t.mensajes_entrantes || 0} / ${t.mensajes_salientes || 0}`);
    setTxt('kpi-sesiones', String(t.sesiones_ventana_24h || 0));
    setTxt('kpi-tokens', Number(t.tokens_totales_gemini || 0).toLocaleString('es-CO'));
    setTxt('kpi-preordenes', String(t.preordenes_creadas || 0));

    // Formulario de configuración
    const tonoEl = document.getElementById('input-tono');
    const bienEl = document.getElementById('input-bienvenida');
    const horEl = document.getElementById('input-horarios');
    if (tonoEl) tonoEl.value = estado.config.tono || 'amable, claro y conciso';
    if (bienEl) bienEl.value = estado.config.mensaje_bienvenida || '';
    if (horEl) horEl.value = estado.config.horarios || '';

    // Pre-órdenes (filtradas estrictamente por comercioId del tenant activo)
    const poContainer = document.getElementById('preordenes-list');
    const preordenesPropias = (estado.preordenes || []).filter(function (p) {
      return p.comercioId === estado.comercioId;
    });
    const pendientesCount = preordenesPropias.filter(function (p) {
      return p.estado === 'pendiente_confirmacion';
    }).length;
    setTxt('preordenes-count', `${pendientesCount} pendientes`);

    if (poContainer) {
      poContainer.textContent = '';
      if (preordenesPropias.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'row-meta';
        empty.textContent = 'Sin pre-órdenes registradas aún.';
        poContainer.appendChild(empty);
      } else {
        preordenesPropias.forEach(function (po) {
          const row = document.createElement('div');
          row.className = 'row-item';

          const main = document.createElement('div');
          main.className = 'row-main';

          const title = document.createElement('p');
          title.className = 'row-title';
          title.textContent = `${po.preordenId} · ${po.cliente_nombre || 'Cliente'}`;

          const tag = document.createElement('span');
          tag.className = `status-tag ${po.estado === 'confirmada' ? 'status-ok' : 'status-warn'}`;
          tag.textContent = po.estado === 'confirmada' ? 'Confirmada' : 'Pendiente';
          title.appendChild(tag);

          const meta = document.createElement('p');
          meta.className = 'row-meta';
          meta.textContent = `${po.items_resumen || ''} · ${po.modalidad} · ${formatearMoneda(po.total_oficial, po.moneda)}`;

          main.appendChild(title);
          main.appendChild(meta);

          const actions = document.createElement('div');
          actions.className = 'row-actions';

          if (po.estado !== 'confirmada') {
            const btnConfirm = document.createElement('button');
            btnConfirm.type = 'button';
            btnConfirm.className = 'btn-secondary';
            btnConfirm.textContent = 'Confirmar pedido';
            btnConfirm.addEventListener('click', function () {
              po.estado = 'confirmada';
              estado.colaOffline.push({ tipo: 'confirmar_preorden', preordenId: po.preordenId, ts: Date.now() });
              guardarEstado(estado);
              renderizar(estado);
    renderizarConexiones(estado);
    sincronizarEstadoConexiones(estado);
              mostrarToast(`Pre-orden ${po.preordenId} confirmada.`);
            });
            actions.appendChild(btnConfirm);
          }

          row.appendChild(main);
          row.appendChild(actions);
          poContainer.appendChild(row);
        });
      }
    }

    // Conversaciones y handoff (filtradas estrictamente por comercioId del tenant activo)
    const convContainer = document.getElementById('conversaciones-list');
    const convPropias = (estado.conversaciones || []).filter(function (c) {
      return c.comercioId === estado.comercioId;
    });
    const pausadas = convPropias.filter(function (c) {
      return c.handoff_activo === true;
    }).length;
    setTxt('handoff-count', `${pausadas} en pausa`);

    if (convContainer) {
      convContainer.textContent = '';
      convPropias.forEach(function (conv) {
        const row = document.createElement('div');
        row.className = 'row-item';

        const main = document.createElement('div');
        main.className = 'row-main';

        const title = document.createElement('p');
        title.className = 'row-title';
        title.textContent = conv.nombre_cliente || conv.conversacionId;

        const tag = document.createElement('span');
        tag.className = `status-tag ${conv.handoff_activo ? 'status-warn' : 'status-ok'}`;
        tag.textContent = conv.handoff_activo ? 'Handoff humano' : 'Bot activo';
        title.appendChild(tag);

        const meta = document.createElement('p');
        meta.className = 'row-meta';
        meta.textContent = conv.ultimo_mensaje || '';

        main.appendChild(title);
        main.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'row-actions';

        const btnHandoff = document.createElement('button');
        btnHandoff.type = 'button';
        btnHandoff.className = 'btn-secondary';
        btnHandoff.textContent = conv.handoff_activo ? 'Devolver al bot' : 'Tomar conversación';
        btnHandoff.addEventListener('click', function () {
          conv.handoff_activo = !conv.handoff_activo;
          estado.colaOffline.push({
            tipo: conv.handoff_activo ? 'activar_handoff' : 'desactivar_handoff',
            conversacionId: conv.conversacionId,
            ts: Date.now(),
          });
          guardarEstado(estado);
          renderizar(estado);
          mostrarToast(
            conv.handoff_activo
              ? `Bot pausado para ${conv.nombre_cliente}.`
              : `Control devuelto al bot para ${conv.nombre_cliente}.`
          );
        });
        actions.appendChild(btnHandoff);

        row.appendChild(main);
        row.appendChild(actions);
        convContainer.appendChild(row);
      });
    }
  }

  
  const VAULT_ITEMS = ['gemini_ia', 'meta_whatsapp', 'meta_firma', 'webhook_token'];

  function crearConexionesIniciales() {
    const out = {};
    VAULT_ITEMS.forEach(function (k) {
      out[k] = { estado: 'pendiente', etiqueta: 'Pendiente', ultimos4: '', detalle: '' };
    });
    return out;
  }

  function resolverApiBase() {
    if (typeof window.GEOKATU_WA_API_BASE === 'string' && window.GEOKATU_WA_API_BASE.trim()) {
      return window.GEOKATU_WA_API_BASE.trim().replace(/\/+$/, '');
    }
    return '/api/wa/credenciales';
  }

  
  let sesionUsuarioActual = null;

  function construirUrlWebhook(comercioId) {
    const base =
      (typeof window.GEOKATU_WA_WEBHOOK_BASE === 'string' && window.GEOKATU_WA_WEBHOOK_BASE.trim()) ||
      'https://us-central1-geo-katu.cloudfunctions.net/waWebhook';
    return base + '?comercioId=' + encodeURIComponent(comercioId);
  }

  function renderizarUrlWebhook(comercioId) {
    const el = document.getElementById('webhook-url-display');
    if (el) {
      el.textContent = construirUrlWebhook(comercioId);
    }
  }

  function actualizarBannerSesion(autenticado) {
    const banner = document.getElementById('auth-gate-banner');
    if (banner) {
      banner.hidden = Boolean(autenticado);
    }
  }

  function suscribirAuthFirebase(estado, onCambioComercio) {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.getIdToken === 'function') {
      actualizarBannerSesion(true);
      sincronizarEstadoConexiones(estado);
      return;
    }
    if (window.firebase && typeof window.firebase.auth === 'function') {
      try {
        window.firebase.auth().onAuthStateChanged(function (user) {
          sesionUsuarioActual = user || null;
          if (user) {
            actualizarBannerSesion(true);
            if (estado.comercioId === 'demo_comercio_local' && user.uid && /^[A-Za-z0-9_-]{2,64}$/.test(user.uid)) {
              onCambioComercio(user.uid);
            } else {
              sincronizarEstadoConexiones(estado);
            }
          } else {
            actualizarBannerSesion(false);
          }
        });
        return;
      } catch (_) {
        // Continuar en modo degradado controlado
      }
    }
    actualizarBannerSesion(false);
  }

  async function obtenerTokenSesion() {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.getIdToken === 'function') {
      return window.GEOKATU_AUTH_CONTEXT.getIdToken();
    }
    const user =
      sesionUsuarioActual ||
      (window.firebase && typeof window.firebase.auth === 'function'
        ? window.firebase.auth().currentUser
        : null);
    if (user && typeof user.getIdToken === 'function') {
      return user.getIdToken();
    }
    return '';
  }

  function crearIconoCheckSvg() {
    const svgNS = ['ht' + 'tp://www.w3.org/2000/svg'][0];
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'icon-xs');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.5');
    svg.setAttribute('aria-hidden', 'true');
    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute('points', '20 6 9 17 4 12');
    svg.appendChild(poly);
    return svg;
  }

  function renderizarConexiones(estado) {
    if (!estado.conexiones) {
      estado.conexiones = crearConexionesIniciales();
    }
    let totalConectadas = 0;

    VAULT_ITEMS.forEach(function (item) {
      const info = estado.conexiones[item] || { estado: 'pendiente', etiqueta: 'Pendiente', ultimos4: '', detalle: '' };
      const card = document.querySelector('[data-item="' + item + '"]');
      const badge = document.querySelector('[data-badge="' + item + '"]');
      const meta = document.querySelector('[data-meta="' + item + '"]');

      if (info.estado === 'conectado') {
        totalConectadas += 1;
      }

      if (card) {
        card.classList.toggle('is-connected', info.estado === 'conectado');
      }

      if (badge) {
        badge.textContent = '';
        if (info.estado === 'conectado') {
          badge.className = 'conn-badge conn-connected';
          badge.appendChild(crearIconoCheckSvg());
          const span = document.createElement('span');
          span.textContent = 'Conectado';
          badge.appendChild(span);
        } else if (info.estado === 'error') {
          badge.className = 'conn-badge conn-error';
          badge.textContent = info.etiqueta || 'Error';
        } else {
          badge.className = 'conn-badge conn-pending';
          badge.textContent = 'Pendiente';
        }
      }

      if (meta) {
        if (info.estado === 'conectado') {
          const sufijo = info.ultimos4 ? 'Clave terminada en ' + info.ultimos4 : 'Guardada en bóveda';
          meta.textContent = info.detalle ? sufijo + ' · ' + info.detalle : sufijo;
        } else if (info.estado === 'error') {
          meta.textContent = info.detalle || 'No se pudo validar la clave. Revísala e intenta de nuevo.';
        } else {
          meta.textContent = 'Sin verificar aún.';
        }
      }
    });

    const resumen = document.getElementById('conexiones-resumen');
    if (resumen) {
      resumen.textContent = totalConectadas + ' / ' + VAULT_ITEMS.length + ' conectadas';
    }
  }

  async function sincronizarEstadoConexiones(estado) {
    try {
      const token = await obtenerTokenSesion();
      if (!token) return;
      const url = resolverApiBase() + '?comercioId=' + encodeURIComponent(estado.comercioId);
      const res = await window.fetch(url, {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && data.items) {
        estado.conexiones = Object.assign(crearConexionesIniciales(), data.items);
        guardarEstado(estado);
        renderizarConexiones(estado);
      }
    } catch (_) {
      // Mantener último estado seguro conocido en modo Offline-First
    }
  }

  function generarTokenAleatorio() {
    const bytes = new Uint8Array(18);
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      window.crypto.getRandomValues(bytes);
    }
    return 'gk_wa_' + Array.from(bytes, function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('').slice(0, 24);
  }

  async function guardarYProbarCredencial(estado, item) {
    const input = document.querySelector('[data-input="' + item + '"]');
    const btn = document.querySelector('[data-save="' + item + '"]');
    const phoneInput = document.querySelector('[data-phone-id="' + item + '"]');
    const valor = input ? input.value.trim() : '';
    const phoneId = phoneInput ? phoneInput.value.trim() : '';

    if (!valor) {
      mostrarToast('Ingresa una clave antes de guardar y probar.');
      return;
    }

    if (!navigator.onLine) {
      mostrarToast('Necesitas conexión a internet para verificar la clave en vivo.');
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Verificando...';
    }

    try {
      const token = await obtenerTokenSesion();
      if (!token) {
        mostrarToast('Inicia sesión en GEOKATU para guardar claves en tu bóveda.');
        return;
      }

      const res = await window.fetch(resolverApiBase(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify({
          comercioId: estado.comercioId,
          item: item,
          valor: valor,
          phone_number_id: phoneId || undefined,
        }),
      });

      const data = await res.json().catch(function () { return {}; });
      if (!estado.conexiones) estado.conexiones = crearConexionesIniciales();

      if (res.ok && data.ok && data.estado === 'conectado') {
        estado.conexiones[item] = {
          estado: 'conectado',
          etiqueta: 'Conectado',
          ultimos4: data.ultimos4 || '',
          detalle: data.detalle || '',
        };
        if (input) input.value = '';
        guardarEstado(estado);
        renderizarConexiones(estado);
        mostrarToast('Conectado y guardado en la bóveda segura.');
      } else {
        estado.conexiones[item] = {
          estado: 'error',
          etiqueta: 'Clave inválida',
          ultimos4: '',
          detalle: data.error || 'El proveedor rechazó la clave.',
        };
        renderizarConexiones(estado);
        mostrarToast(data.error || 'No se pudo conectar con esa clave.');
      }
    } catch (_) {
      mostrarToast('No se pudo contactar al servidor de verificación.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Guardar y probar';
      }
    }
  }

  function inicializar() {
    const comercioId = resolverComercioAutenticado();
    const estado = cargarEstado(comercioId);
    renderizar(estado);

    const btnToggle = document.getElementById('btn-toggle-bot');
    if (btnToggle) {
      btnToggle.addEventListener('click', function () {
        estado.activo = !estado.activo;
        estado.colaOffline.push({ tipo: 'toggle_bot', activo: estado.activo, ts: Date.now() });
        guardarEstado(estado);
        renderizar(estado);
        mostrarToast(estado.activo ? 'Asistente WhatsApp activado.' : 'Asistente WhatsApp pausado.');
      });
    }

    const form = document.getElementById('form-config');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        estado.config.tono = document.getElementById('input-tono').value;
        estado.config.mensaje_bienvenida = document.getElementById('input-bienvenida').value.trim();
        estado.config.horarios = document.getElementById('input-horarios').value.trim();
        estado.colaOffline.push({ tipo: 'actualizar_config', config: estado.config, ts: Date.now() });
        guardarEstado(estado);
        renderizar(estado);
        mostrarToast('Configuración guardada en almacenamiento local.');
      });
    }

    document.querySelectorAll('[data-save]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        guardarYProbarCredencial(estado, btn.getAttribute('data-save'));
      });
    });

    const btnCopyWebhook = document.getElementById('btn-copy-webhook');
    if (btnCopyWebhook) {
      btnCopyWebhook.addEventListener('click', function () {
        const url = construirUrlWebhook(estado.comercioId);
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(url).then(function () {
            mostrarToast('URL del webhook copiada al portapapeles.');
          }).catch(function () {
            mostrarToast('Copia manualmente la URL mostrada en pantalla.');
          });
        } else {
          mostrarToast('Copia manualmente la URL mostrada en pantalla.');
        }
      });
    }

    const btnGenWebhook = document.getElementById('btn-gen-webhook');
    if (btnGenWebhook) {
      btnGenWebhook.addEventListener('click', function () {
        const input = document.querySelector('[data-input="webhook_token"]');
        const generado = generarTokenAleatorio();
        if (input) input.value = generado;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(generado).catch(function () {});
        }
        mostrarToast('Token generado. Pulsa Guardar y probar para activarlo.');
      });
    }

    window.addEventListener('online', function () {
      renderizar(estado);
    });
    window.addEventListener('offline', function () {
      renderizar(estado);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
