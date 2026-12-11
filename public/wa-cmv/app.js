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
