(function () {
  'use strict';

  /**
   * Módulo Vanilla JS Offline-First para la App Independiente GEOKATU WhatsApp CMV (GWA-10c).
   * - Arquitectura 100dvh Zero-Scroll, 5 pestañas en dock inferior, 4 sub-tabs en Cerebro.
   * - Persistencia real contra Firestore (wa_tenants, wa_preordenes, wa_conversaciones, wa_telemetria_uso)
   *   con respaldo localStorage y vaciado automático de colaOffline.
   * - Puente opcional con proyectos KATU (/edt) vía proyecto_edt_id.
   * - Cero dependencias CDN, cero emojis nativos, cero alert/confirm/prompt, cero secretos en cliente.
   */

  const STORAGE_PREFIX = 'geokatu_wa_cmv_v2_';
  const VAULT_ITEMS = ['gemini_ia', 'meta_whatsapp', 'meta_firma', 'webhook_token'];
  const WEBHOOK_DIRECTO_GEN2 = 'https://wawebhook-ue4kncjvcq-uc.a.run.app';
  const MODO_LABELS = {
    comercio_ventas: 'Retail',
    soporte_campana: 'Soporte BLIB',
    servicios_citas: 'Citas',
    atencion_general: 'General',
  };

  let sesionUsuarioActual = null;
  let wizardIndiceActual = 0;
  let auditorTinderCtrl = null;
  let tenantDocIdRemoto = null;
  let sincronizandoCola = false;
  let timerGuardadoTenant = null;

  function obtenerWizard() {
    return window.GeokatuWaWizard || null;
  }

  function obtenerAuditor() {
    return window.GeokatuWaAuditorTinder || null;
  }

  function obtenerDb() {
    if (window.firebase && typeof window.firebase.firestore === 'function') {
      try {
        return window.firebase.firestore();
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  function periodoActualYYYYMM() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }

  function leerParametroUrl(nombre) {
    try {
      const params = new URLSearchParams(window.location.search);
      const val = (params.get(nombre) || '').trim();
      if (/^[A-Za-z0-9_-]{2,80}$/.test(val)) return val;
    } catch (_) {
      // Ignorar URL inválida
    }
    return '';
  }

  function resolverComercioAutenticado() {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.comercioId === 'string') {
      return window.GEOKATU_AUTH_CONTEXT.comercioId.trim();
    }
    const fromQuery = leerParametroUrl('comercioId');
    if (fromQuery.length >= 3 && fromQuery.length <= 64) {
      return fromQuery;
    }
    return 'demo_comercio_local';
  }

  function crearConexionesIniciales() {
    const out = {};
    VAULT_ITEMS.forEach(function (k) {
      out[k] = { estado: 'pendiente', etiqueta: 'Pendiente', ultimos4: '', detalle: '' };
    });
    return out;
  }

  function crearEstadoInicial(comercioId, incluirDemo) {
    const esDemo = Boolean(incluirDemo);
    const proyectoEdtUrl = leerParametroUrl('proyectoEdtId') || leerParametroUrl('spaceId') || '';
    return {
      comercioId,
      proyecto_edt_id: proyectoEdtUrl || null,
      activo: true,
      modo_operativo: 'comercio_ventas',
      capacidades: {
        catalogo_stock: true,
        preordenes: true,
        domicilios: true,
        agenda_bloques: false,
        tipificacion_casos: false,
      },
      variables_negocio: {
        nombre_negocio: comercioId,
        nombre_agente: 'Asistente GEOKATU',
        horarios: 'Lun-Sab 8:00 a 19:00',
      },
      areas_transferencia: ['Asesor humano', 'Soporte especializado'],
      etiquetas_cierre: ['@Pedido', '@Consulta', '@Transferencia'],
      perfil_encuesta: {
        nivel: 'rapido',
        completada: false,
        porcentaje: 0,
        bloques: {},
        respuestas: {},
      },
      playbooks: [],
      auditoria_playbooks: {
        habilitada: true,
        solo_aprobadas: false,
        estado: 'pendiente',
        total: 0,
        revisadas: 0,
        aprobadas: 0,
        personalizadas: 0,
        descartadas: 0,
        porcentaje: 0,
        ultimo_indice: 0,
        actualizado_en_ms: Date.now(),
      },
      config: {
        tono: 'amable, claro y conciso',
        mensaje_bienvenida: 'Hola, bienvenido a nuestra tienda. ¿Qué producto deseas consultar hoy?',
        horarios: 'Lun-Sab 8:00 a 19:00',
      },
      telemetria: {
        periodo: periodoActualYYYYMM(),
        mensajes_entrantes: esDemo ? 24 : 0,
        mensajes_salientes: esDemo ? 24 : 0,
        sesiones_ventana_24h: esDemo ? 11 : 0,
        tokens_totales_gemini: esDemo ? 6420 : 0,
        preordenes_creadas: esDemo ? 3 : 0,
        turnos_capa0_cero_tokens: esDemo ? 14 : 0,
        turnos_capa1_playbook: esDemo ? 6 : 0,
        turnos_capa2_ia: esDemo ? 4 : 0,
        tokens_ahorrados_est: esDemo ? 5754 : 0,
      },
      preordenes: esDemo
        ? [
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
          ]
        : [],
      gestiones: esDemo
        ? [
            {
              casoId: 'CASO-001',
              comercioId,
              cliente_nombre: 'Camila Rojas',
              etiqueta_cierre: '@Confirma',
              resumen: 'Confirmó asistencia para franja mañana 09:00 - 11:00.',
            },
          ]
        : [],
      conversaciones: esDemo
        ? [
            {
              conversacionId: `${comercioId}__chat_001`,
              comercioId,
              nombre_cliente: 'Carlos Ruiz',
              ultimo_mensaje: '¿Me confirmas si tienen domicilio hoy?',
              ultima_etiqueta_cierre: '@Consulta',
              handoff_activo: false,
            },
          ]
        : [],
      conexiones: crearConexionesIniciales(),
      colaOffline: [],
    };
  }

  function cargarEstado(comercioId) {
    const esDemo = comercioId === 'demo_comercio_local';
    const base = crearEstadoInicial(comercioId, esDemo);
    const key = STORAGE_PREFIX + comercioId;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.comercioId === comercioId) {
          const merged = Object.assign(base, parsed);
          if (!esDemo && Array.isArray(merged.preordenes)) {
            merged.preordenes = merged.preordenes.filter(function (p) {
              return p && p.preordenId !== 'PO-demo-001';
            });
          }
          const edtUrl = leerParametroUrl('proyectoEdtId') || leerParametroUrl('spaceId');
          if (edtUrl && !merged.proyecto_edt_id) {
            merged.proyecto_edt_id = edtUrl;
          }
          return merged;
        }
      }
    } catch (_) {
      // Fallback limpio si localStorage no está disponible
    }
    return base;
  }

  function reemplazarEstadoEnSitio(destino, origen) {
    Object.keys(destino).forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(origen, k)) {
        delete destino[k];
      }
    });
    Object.assign(destino, origen);
  }

  function resincronizarAuditorTinder(estado) {
    const aud = obtenerAuditor();
    if (!auditorTinderCtrl || !auditorTinderCtrl.sesion || !aud) return;
    const ses = auditorTinderCtrl.sesion;
    ses.comercioId = estado.comercioId;
    ses.playbooks = Array.isArray(estado.playbooks) ? estado.playbooks : [];
    ses.historial = [];
    const resumen = aud.calcularResumenAuditoria(ses.playbooks, estado.auditoria_playbooks);
    const prevLocal = aud.cargarProgresoLocal(estado.comercioId);
    const baseIdx =
      prevLocal && Number.isInteger(prevLocal.ultimo_indice)
        ? prevLocal.ultimo_indice
        : resumen.ultimo_indice;
    ses.indice = aud.siguienteIndicePendiente(ses.playbooks, baseIdx);
    ses.resumen = Object.assign({}, resumen, { ultimo_indice: ses.indice });
    estado.auditoria_playbooks = ses.resumen;
    auditorTinderCtrl.refrescar();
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

  function activarPestana(tabId) {
    document.querySelectorAll('.dock-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-tab') === tabId;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    document.querySelectorAll('.tab-view').forEach(function (view) {
      view.classList.toggle('is-active', view.getAttribute('data-view') === tabId);
    });
  }

  function activarSubtab(subtabId) {
    document.querySelectorAll('.subtab-btn').forEach(function (btn) {
      const active = btn.getAttribute('data-subtab') === subtabId;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.subtab-panel').forEach(function (panel) {
      panel.classList.toggle('is-active', panel.getAttribute('data-subpanel') === subtabId);
    });
  }

  function resolverApiBase() {
    if (typeof window.GEOKATU_WA_API_BASE === 'string' && window.GEOKATU_WA_API_BASE.trim()) {
      return window.GEOKATU_WA_API_BASE.trim().replace(/\/+$/, '');
    }
    return '/api/wa/credenciales';
  }

  function construirUrlWebhook(comercioId) {
    const base =
      (typeof window.GEOKATU_WA_WEBHOOK_BASE === 'string' && window.GEOKATU_WA_WEBHOOK_BASE.trim()) ||
      WEBHOOK_DIRECTO_GEN2;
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

  // =========================================================================
  // SINCRONIZACIÓN REAL CON FIRESTORE (wa_tenants, wa_preordenes,
  // wa_conversaciones, wa_telemetria_uso) + COLA OFFLINE
  // =========================================================================
  function extraerPayloadOperativoTenant(estado) {
    return {
      activo: Boolean(estado.activo),
      modo_operativo: estado.modo_operativo || 'comercio_ventas',
      capacidades: estado.capacidades || {},
      variables_negocio: estado.variables_negocio || {},
      areas_transferencia: Array.isArray(estado.areas_transferencia) ? estado.areas_transferencia : [],
      etiquetas_cierre: Array.isArray(estado.etiquetas_cierre) ? estado.etiquetas_cierre : [],
      perfil_encuesta: estado.perfil_encuesta || {},
      playbooks: Array.isArray(estado.playbooks) ? estado.playbooks : [],
      auditoria_playbooks: estado.auditoria_playbooks || {},
      config: estado.config || {},
      proyecto_edt_id: estado.proyecto_edt_id || null,
      actualizado_en_ms: Date.now(),
    };
  }

  async function persistirTenantEnFirestore(estado) {
    const db = obtenerDb();
    if (!db || !sesionUsuarioActual || !navigator.onLine || estado.comercioId === 'demo_comercio_local') {
      return false;
    }
    const payload = extraerPayloadOperativoTenant(estado);
    const docId = tenantDocIdRemoto || estado.comercioId;
    const ref = db.collection('wa_tenants').doc(docId);

    try {
      const snap = await ref.get();
      if (snap.exists) {
        await ref.update(payload);
      } else {
        await ref.set(
          Object.assign(
            {
              comercioId: estado.comercioId,
              phone_number_id: null,
              creado_en_ms: Date.now(),
            },
            payload
          )
        );
      }
      tenantDocIdRemoto = docId;
      return true;
    } catch (_) {
      // Fallback mínimo si las reglas aún no se actualizaron en producción
      try {
        await ref.update({
          activo: payload.activo,
          config: payload.config,
          actualizado_en_ms: payload.actualizado_en_ms,
        });
        return true;
      } catch (_err2) {
        return false;
      }
    }
  }

  function programarGuardadoTenantRemoto(estado) {
    if (timerGuardadoTenant) window.clearTimeout(timerGuardadoTenant);
    timerGuardadoTenant = window.setTimeout(async function () {
      const ok = await persistirTenantEnFirestore(estado);
      if (!ok && sesionUsuarioActual && estado.comercioId !== 'demo_comercio_local') {
        const yaEnCola = estado.colaOffline.some(function (op) {
          return op.tipo === 'sync_tenant';
        });
        if (!yaEnCola) {
          estado.colaOffline.push({ tipo: 'sync_tenant', ts: Date.now() });
          guardarEstado(estado);
          renderizar(estado);
        }
      }
    }, 550);
  }

  async function vaciarColaOffline(estado) {
    const db = obtenerDb();
    if (!db || !sesionUsuarioActual || !navigator.onLine || sincronizandoCola) return;
    if (!Array.isArray(estado.colaOffline) || estado.colaOffline.length === 0) return;

    sincronizandoCola = true;
    const pendientesRestantes = [];
    try {
      for (let i = 0; i < estado.colaOffline.length; i += 1) {
        const op = estado.colaOffline[i];
        try {
          if (op.tipo === 'sync_tenant' || op.tipo === 'toggle_bot' || op.tipo === 'actualizar_config') {
            const ok = await persistirTenantEnFirestore(estado);
            if (!ok) pendientesRestantes.push(op);
          } else if (op.tipo === 'confirmar_preorden' && op.preordenId) {
            await db.collection('wa_preordenes').doc(op.preordenId).update({
              estado: 'confirmada',
              actualizado_en_ms: Date.now(),
            });
          } else if ((op.tipo === 'activar_handoff' || op.tipo === 'desactivar_handoff') && op.conversacionId) {
            const activar = op.tipo === 'activar_handoff';
            const patch = activar
              ? {
                  handoff_activo: true,
                  handoff_motivo: 'activado_desde_panel',
                  handoff_activado_por: sesionUsuarioActual.uid || estado.comercioId,
                  handoff_activado_en_ms: Date.now(),
                  actualizado_en_ms: Date.now(),
                }
              : {
                  handoff_activo: false,
                  handoff_reactivado_por: sesionUsuarioActual.uid || estado.comercioId,
                  handoff_reactivado_en_ms: Date.now(),
                  actualizado_en_ms: Date.now(),
                };
            await db.collection('wa_conversaciones').doc(op.conversacionId).update(patch);
          }
        } catch (_) {
          pendientesRestantes.push(op);
        }
      }
      estado.colaOffline = pendientesRestantes;
      guardarEstado(estado);
      renderizar(estado);
    } finally {
      sincronizandoCola = false;
    }
  }

  async function hidratarDesdeFirestore(estado) {
    const db = obtenerDb();
    if (!db || !sesionUsuarioActual || !navigator.onLine || estado.comercioId === 'demo_comercio_local') {
      return;
    }

    const comercioId = estado.comercioId;

    // 1. Tenant operativo (wa_tenants)
    try {
      let snapDoc = null;
      const directSnap = await db.collection('wa_tenants').doc(comercioId).get();
      if (directSnap.exists) {
        snapDoc = directSnap;
      } else {
        const qSnap = await db
          .collection('wa_tenants')
          .where('comercioId', '==', comercioId)
          .limit(1)
          .get();
        if (!qSnap.empty) snapDoc = qSnap.docs[0];
      }

      if (snapDoc) {
        tenantDocIdRemoto = snapDoc.id;
        const d = snapDoc.data() || {};
        if (typeof d.activo === 'boolean') estado.activo = d.activo;
        if (typeof d.modo_operativo === 'string') estado.modo_operativo = d.modo_operativo;
        if (d.capacidades && typeof d.capacidades === 'object') {
          estado.capacidades = Object.assign({}, estado.capacidades, d.capacidades);
        }
        if (d.variables_negocio && typeof d.variables_negocio === 'object') {
          estado.variables_negocio = Object.assign({}, estado.variables_negocio, d.variables_negocio);
        }
        if (Array.isArray(d.areas_transferencia)) estado.areas_transferencia = d.areas_transferencia;
        if (Array.isArray(d.etiquetas_cierre)) estado.etiquetas_cierre = d.etiquetas_cierre;
        if (d.perfil_encuesta && typeof d.perfil_encuesta === 'object') {
          estado.perfil_encuesta = Object.assign({}, estado.perfil_encuesta, d.perfil_encuesta);
        }
        if (Array.isArray(d.playbooks)) estado.playbooks = d.playbooks;
        if (d.auditoria_playbooks && typeof d.auditoria_playbooks === 'object') {
          estado.auditoria_playbooks = Object.assign({}, estado.auditoria_playbooks, d.auditoria_playbooks);
        }
        if (d.config && typeof d.config === 'object') {
          estado.config = Object.assign({}, estado.config, d.config);
        }
        if (typeof d.proyecto_edt_id === 'string' && d.proyecto_edt_id.trim()) {
          estado.proyecto_edt_id = d.proyecto_edt_id.trim();
        }
      } else {
        tenantDocIdRemoto = comercioId;
      }
    } catch (_) {
      // Continuar con estado local Offline-First
    }

    // 2. Telemetría mensual real (wa_telemetria_uso)
    try {
      const periodo = periodoActualYYYYMM();
      const telSnap = await db.collection('wa_telemetria_uso').doc(`${comercioId}__${periodo}`).get();
      if (telSnap.exists) {
        const td = telSnap.data() || {};
        estado.telemetria = {
          periodo,
          mensajes_entrantes: Number(td.mensajes_entrantes || 0),
          mensajes_salientes: Number(td.mensajes_salientes || 0),
          sesiones_ventana_24h: Number(td.sesiones_ventana_24h || 0),
          tokens_totales_gemini: Number(td.tokens_totales_gemini || 0),
          preordenes_creadas: Number(td.preordenes_creadas || 0),
          turnos_capa0_cero_tokens: Number(td.turnos_capa0_cero_tokens || 0),
          turnos_capa1_playbook: Number(td.turnos_capa1_playbook || 0),
          turnos_capa2_ia: Number(td.turnos_capa2_ia || 0),
          tokens_ahorrados_est: Number(td.tokens_ahorrados_est || 0),
        };
      }
    } catch (_) {
      // Mantener telemetría local
    }

    // 3. Pre-órdenes reales (wa_preordenes)
    try {
      const poSnap = await db
        .collection('wa_preordenes')
        .where('comercioId', '==', comercioId)
        .limit(40)
        .get();
      const preordenesReales = [];
      poSnap.forEach(function (doc) {
        const p = doc.data() || {};
        const itemsResumen = Array.isArray(p.items)
          ? p.items
              .map(function (it) {
                return `${it.cantidad || 1}x ${it.nombre || it.productoId || 'Ítem'}`;
              })
              .join(', ')
          : p.items_resumen || '';
        preordenesReales.push({
          preordenId: doc.id,
          comercioId: p.comercioId || comercioId,
          cliente_nombre: p.cliente_nombre || p.wa_id || 'Cliente',
          modalidad: p.modalidad || 'tienda',
          total_oficial: Number(p.total_oficial || 0),
          moneda: p.moneda || 'COP',
          estado: p.estado || 'pendiente_confirmacion',
          items_resumen: itemsResumen,
          actualizado_en_ms: Number(p.actualizado_en_ms || p.creado_en_ms || 0),
        });
      });
      preordenesReales.sort(function (a, b) {
        return (b.actualizado_en_ms || 0) - (a.actualizado_en_ms || 0);
      });
      estado.preordenes = preordenesReales;
    } catch (_) {
      // Mantener caché local
    }

    // 4. Conversaciones y gestiones tipificadas reales (wa_conversaciones)
    try {
      const cvSnap = await db
        .collection('wa_conversaciones')
        .where('comercioId', '==', comercioId)
        .limit(40)
        .get();
      const convReales = [];
      const gestionesReales = [];
      cvSnap.forEach(function (doc) {
        const c = doc.data() || {};
        const itemConv = {
          conversacionId: doc.id,
          comercioId: c.comercioId || comercioId,
          nombre_cliente: c.nombre_cliente || c.wa_id || doc.id,
          ultimo_mensaje: c.ultimo_mensaje || c.resumen_rodante || '',
          ultima_etiqueta_cierre: c.ultima_etiqueta_cierre || null,
          handoff_activo: c.handoff_activo === true,
          actualizado_en_ms: Number(c.actualizado_en_ms || 0),
        };
        convReales.push(itemConv);
        if (c.ultima_etiqueta_cierre || c.reporte_crm) {
          gestionesReales.push({
            casoId: doc.id.slice(-8),
            comercioId: itemConv.comercioId,
            cliente_nombre: itemConv.nombre_cliente,
            etiqueta_cierre: c.ultima_etiqueta_cierre || '@Seguimiento',
            resumen:
              (c.reporte_crm && c.reporte_crm.gestion_realizada) ||
              c.resumen_rodante ||
              c.ultimo_mensaje ||
              'Gestión registrada',
            actualizado_en_ms: itemConv.actualizado_en_ms,
          });
        }
      });
      convReales.sort(function (a, b) {
        return (b.actualizado_en_ms || 0) - (a.actualizado_en_ms || 0);
      });
      gestionesReales.sort(function (a, b) {
        return (b.actualizado_en_ms || 0) - (a.actualizado_en_ms || 0);
      });
      estado.conversaciones = convReales;
      estado.gestiones = gestionesReales;
    } catch (_) {
      // Mantener caché local
    }

    guardarEstado(estado);
    resincronizarAuditorTinder(estado);
    renderizar(estado);
    await vaciarColaOffline(estado);
  }

  function suscribirAuthFirebase(estado, onCambioComercio) {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.getIdToken === 'function') {
      actualizarBannerSesion(true);
      sincronizarEstadoConexiones(estado);
      hidratarDesdeFirestore(estado);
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
              hidratarDesdeFirestore(estado);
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

      if (info.estado === 'conectado') totalConectadas += 1;
      if (card) card.classList.toggle('is-connected', info.estado === 'conectado');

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

    // Puente opcional KATU (/edt)
    const edtBadge = document.getElementById('edt-vinculo-badge');
    const edtInput = document.getElementById('input-proyecto-edt-id');
    const edtLink = document.getElementById('link-abrir-edt');
    const edtId = (estado.proyecto_edt_id || '').trim();
    if (edtBadge) edtBadge.textContent = edtId ? 'Vinculado' : 'Independiente';
    if (edtInput && document.activeElement !== edtInput) edtInput.value = edtId;
    if (edtLink) {
      edtLink.setAttribute('href', edtId ? '/edt?space=' + encodeURIComponent(edtId) : '/edt');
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
    return (
      'gk_wa_' +
      Array.from(bytes, function (b) {
        return b.toString(16).padStart(2, '0');
      })
        .join('')
        .slice(0, 24)
    );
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
      const data = await res.json().catch(function () {
        return {};
      });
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

  function renderizarWizard(estado) {
    const wiz = obtenerWizard();
    if (!wiz) return;

    const nivel = estado.perfil_encuesta && estado.perfil_encuesta.nivel === 'profesional' ? 'profesional' : 'rapido';
    const preguntas = wiz.obtenerPreguntas({ modo_operativo: estado.modo_operativo, nivel });
    if (wizardIndiceActual >= preguntas.length) wizardIndiceActual = Math.max(0, preguntas.length - 1);
    if (wizardIndiceActual < 0) wizardIndiceActual = 0;

    const prog = wiz.calcularProgreso({
      modo_operativo: estado.modo_operativo,
      nivel,
      respuestas: estado.perfil_encuesta.respuestas || {},
    });
    estado.perfil_encuesta.porcentaje = prog.porcentaje;
    estado.perfil_encuesta.bloques = prog.bloques;
    estado.perfil_encuesta.completada = prog.porcentaje === 100;

    const btnRap = document.getElementById('btn-nivel-rapido');
    const btnPro = document.getElementById('btn-nivel-profesional');
    if (btnRap) btnRap.classList.toggle('is-active', nivel === 'rapido');
    if (btnPro) btnPro.classList.toggle('is-active', nivel === 'profesional');

    const rail = document.getElementById('wizard-block-rail');
    if (rail) {
      rail.hidden = nivel !== 'profesional';
      if (nivel === 'profesional') {
        rail.textContent = '';
        const qAct = preguntas[wizardIndiceActual];
        wiz.BLOQUES.forEach(function (b) {
          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'block-pill' + (qAct && qAct.bloque === b.id ? ' is-active' : '');
          pill.textContent = `B${b.numero} ${prog.bloques[b.id] || 0}%`;
          pill.title = b.titulo;
          pill.addEventListener('click', function () {
            const idx = preguntas.findIndex(function (q) {
              return q.bloque === b.id;
            });
            if (idx >= 0) {
              wizardIndiceActual = idx;
              renderizarWizard(estado);
            }
          });
          rail.appendChild(pill);
        });
      }
    }

    const q = preguntas[wizardIndiceActual];
    const stepEl = document.getElementById('wizard-step-counter');
    const pctEl = document.getElementById('wizard-progress-pct');
    const fillEl = document.getElementById('wizard-progress-fill');
    const tagEl = document.getElementById('wizard-block-tag');
    const qTextEl = document.getElementById('wizard-question-text');
    const qHelpEl = document.getElementById('wizard-question-help');
    const hostEl = document.getElementById('wizard-input-host');
    const btnFinish = document.getElementById('btn-wiz-finish');

    if (stepEl) stepEl.textContent = `Pregunta ${wizardIndiceActual + 1} de ${preguntas.length}`;
    if (pctEl) pctEl.textContent = `${prog.porcentaje}%`;
    if (fillEl) fillEl.style.width = `${prog.porcentaje}%`;

    if (q && hostEl) {
      const bObj = wiz.BLOQUES.find(function (b) {
        return b.id === q.bloque;
      });
      if (tagEl) tagEl.textContent = bObj ? `Bloque ${bObj.numero} · ${bObj.titulo}` : q.bloque;
      if (qTextEl) qTextEl.textContent = q.etiqueta;
      if (qHelpEl) qHelpEl.textContent = q.ayuda || '';

      hostEl.textContent = '';
      const valorActual = (estado.perfil_encuesta.respuestas && estado.perfil_encuesta.respuestas[q.id]) || '';
      let ctrl;

      if (q.tipo === 'select' && Array.isArray(q.opciones)) {
        ctrl = document.createElement('select');
        const emptyOpt = document.createElement('option');
        emptyOpt.value = '';
        emptyOpt.textContent = 'Selecciona una opción...';
        ctrl.appendChild(emptyOpt);
        q.opciones.forEach(function (op) {
          const opt = document.createElement('option');
          opt.value = op;
          opt.textContent = op;
          ctrl.appendChild(opt);
        });
        ctrl.value = valorActual;
      } else if (q.tipo === 'textarea') {
        ctrl = document.createElement('textarea');
        ctrl.rows = 3;
        ctrl.placeholder = q.placeholder || '';
        ctrl.value = valorActual;
      } else {
        ctrl = document.createElement('input');
        ctrl.type = 'text';
        ctrl.placeholder = q.placeholder || '';
        ctrl.value = valorActual;
      }

      ctrl.id = 'wizard-active-input';
      const aplicarValor = function () {
        estado.perfil_encuesta.respuestas[q.id] = ctrl.value.trim();
        estado.variables_negocio = wiz.derivarVariablesDesdeRespuestas(
          estado.perfil_encuesta.respuestas,
          estado.variables_negocio
        );
        wiz.guardarBorradorLocal(estado.comercioId, {
          modo_operativo: estado.modo_operativo,
          perfil_encuesta: estado.perfil_encuesta,
          variables_negocio: estado.variables_negocio,
        });
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
      };
      ctrl.addEventListener('input', aplicarValor);
      ctrl.addEventListener('change', aplicarValor);
      hostEl.appendChild(ctrl);
    }

    if (btnFinish) {
      btnFinish.hidden = wizardIndiceActual < preguntas.length - 1;
    }
  }

  function renderizarPlaybooks(estado) {
    const list = document.getElementById('playbooks-list');
    const resumen = document.getElementById('playbooks-resumen');
    const pbs = Array.isArray(estado.playbooks) ? estado.playbooks : [];
    const activas = pbs.filter(function (p) {
      return p.activa !== false;
    }).length;
    if (resumen) resumen.textContent = `${activas} / ${pbs.length} plantillas activas`;
    if (!list) return;

    list.textContent = '';
    if (pbs.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'row-meta';
      empty.textContent = 'Aún no has fabricado el banco de playbooks. Completa la Encuesta o pulsa "Fabricar Playbooks".';
      list.appendChild(empty);
      return;
    }

    pbs.forEach(function (pb) {
      const row = document.createElement('div');
      row.className = 'row-item';

      const main = document.createElement('div');
      main.className = 'row-main';

      const title = document.createElement('p');
      title.className = 'row-title';
      title.textContent = pb.titulo || pb.id;

      const modeTag = document.createElement('span');
      modeTag.className = 'status-tag ' + (pb.modo === 'capa0_fijo' ? 'status-ok' : 'status-info');
      modeTag.textContent = pb.modo === 'capa0_fijo' ? 'Capa 0 ($0)' : 'Capa 1';
      title.appendChild(modeTag);

      if (pb.etiqueta_cierre) {
        const et = document.createElement('span');
        et.className = 'status-tag status-warn';
        et.textContent = pb.etiqueta_cierre;
        title.appendChild(et);
      }

      const estAud = pb.estado_auditoria || 'pendiente';
      const audTag = document.createElement('span');
      audTag.className =
        'status-tag ' +
        (estAud === 'aprobada' || estAud === 'personalizada'
          ? 'status-ok'
          : estAud === 'descartada'
            ? 'status-warn'
            : 'status-info');
      audTag.textContent = estAud;
      title.appendChild(audTag);

      const meta = document.createElement('p');
      meta.className = 'row-meta';
      meta.textContent = pb.texto || '';

      main.appendChild(title);
      main.appendChild(meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = pb.activa === false ? 'Activar' : 'Pausar';
      btn.addEventListener('click', function () {
        pb.activa = pb.activa === false;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizarPlaybooks(estado);
      });

      row.appendChild(main);
      row.appendChild(btn);
      list.appendChild(row);
    });
  }

  async function fabricarPlaybooksRemotoOLocal(estado, abrirAuditoriaAlTerminar) {
    const btn = document.getElementById('btn-regenerar-playbooks');
    if (btn) btn.disabled = true;

    try {
      const token = await obtenerTokenSesion();
      if (token && navigator.onLine) {
        const res = await window.fetch('/api/wa/playbook-generar', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({
            comercioId: estado.comercioId,
            modo_operativo: estado.modo_operativo,
            capacidades: estado.capacidades,
            variables_negocio: estado.variables_negocio,
            areas_transferencia: estado.areas_transferencia,
            etiquetas_cierre: estado.etiquetas_cierre,
            perfil_encuesta: estado.perfil_encuesta,
          }),
        });
        const data = await res.json().catch(function () {
          return {};
        });
        if (res.ok && data.ok && Array.isArray(data.playbooks)) {
          estado.playbooks = data.playbooks;
          if (data.auditoria_playbooks) estado.auditoria_playbooks = data.auditoria_playbooks;
          guardarEstado(estado);
          resincronizarAuditorTinder(estado);
          programarGuardadoTenantRemoto(estado);
          renderizar(estado);
          mostrarToast(`Banco fabricado en servidor: ${data.playbooks.length} plantillas. Listo para auditar.`);
          if (abrirAuditoriaAlTerminar) activarSubtab('auditar');
          return;
        }
      }
    } catch (_) {
      // Fallback local controlado para modo demo/offline
    } finally {
      if (btn) btn.disabled = false;
    }

    const esComercio = estado.modo_operativo === 'comercio_ventas' && estado.capacidades.catalogo_stock;
    estado.playbooks = [
      {
        id: 'pb_saludo',
        categoria: 'bienvenida',
        titulo: 'Saludo inicial',
        disparadores: ['hola', 'buenas', 'buenos dias'],
        ejemplo_cliente: 'Hola, buenas tardes',
        modo: 'capa0_fijo',
        texto: `Hola, te saluda ${estado.variables_negocio.nombre_agente || 'nuestro asistente'} de ${estado.variables_negocio.nombre_negocio || estado.comercioId}.`,
        etiqueta_cierre: null,
        dispara_handoff: false,
        estado_auditoria: 'pendiente',
        activa: true,
      },
      {
        id: 'pb_horarios',
        categoria: 'informacion',
        titulo: 'Horarios de atención',
        disparadores: ['horario', 'horarios', 'estan abiertos'],
        ejemplo_cliente: '¿Cuál es su horario de atención hoy?',
        modo: 'capa0_fijo',
        texto: `Nuestro horario de atención es: ${estado.variables_negocio.horarios || estado.config.horarios}.`,
        etiqueta_cierre: esComercio ? '@Consulta' : null,
        dispara_handoff: false,
        estado_auditoria: 'pendiente',
        activa: true,
      },
      esComercio
        ? {
            id: 'pb_domicilios',
            categoria: 'operacion',
            titulo: 'Domicilios y envíos',
            disparadores: ['domicilio', 'envio'],
            ejemplo_cliente: '¿Hacen envíos a domicilio?',
            modo: 'capa0_fijo',
            texto: `Manejamos domicilios según zona (${estado.variables_negocio.costo_domicilio || 'tarifa vigente'}).`,
            etiqueta_cierre: '@Consulta',
            dispara_handoff: false,
            estado_auditoria: 'pendiente',
            activa: true,
          }
        : {
            id: 'pb_confirmar_cita',
            categoria: 'agenda',
            titulo: 'Confirmación de cita',
            disparadores: ['confirmo', 'confirmar cita', 'si confirmo'],
            ejemplo_cliente: 'Sí, confirmo la cita para esa franja',
            modo: 'capa0_fijo',
            texto: 'Perfecto, hemos registrado tu confirmación en la franja acordada.',
            etiqueta_cierre: '@Confirma',
            dispara_handoff: false,
            estado_auditoria: 'pendiente',
            activa: true,
          },
    ];
    const aud = obtenerAuditor();
    if (aud) {
      estado.auditoria_playbooks = aud.calcularResumenAuditoria(estado.playbooks, {
        habilitada: true,
        solo_aprobadas: Boolean(estado.auditoria_playbooks && estado.auditoria_playbooks.solo_aprobadas),
        ultimo_indice: 0,
      });
    }
    guardarEstado(estado);
    resincronizarAuditorTinder(estado);
    programarGuardadoTenantRemoto(estado);
    renderizar(estado);
    mostrarToast(`Banco local listo (${estado.playbooks.length} plantillas). Desliza en Auditar Tinder.`);
    if (abrirAuditoriaAlTerminar) activarSubtab('auditar');
  }

  function agregarBurbujaSimulador({ rol, texto, meta }) {
    const box = document.getElementById('sim-messages');
    if (!box) return;
    const bubble = document.createElement('div');
    bubble.className = 'sim-bubble ' + (rol === 'user' ? 'sim-bubble-user' : 'sim-bubble-bot');

    const body = document.createElement('div');
    body.textContent = texto;
    bubble.appendChild(body);

    if (meta && rol === 'bot') {
      const chips = document.createElement('div');
      chips.className = 'sim-meta-chips';
      const items = [
        meta.capa_ejecutada || 'CAPA_0',
        meta.plantilla_id ? `ID: ${meta.plantilla_id}` : null,
        meta.estado_auditoria_plantilla ? `Audit: ${meta.estado_auditoria_plantilla}` : null,
        meta.etiqueta_cierre || null,
        `${meta.tokens_usados || 0} tok`,
        `${meta.latencia_ms || 0} ms`,
      ].filter(Boolean);
      items.forEach(function (txt) {
        const c = document.createElement('span');
        c.className = 'sim-chip';
        c.textContent = txt;
        chips.appendChild(c);
      });
      bubble.appendChild(chips);
    }

    box.appendChild(bubble);
    box.scrollTop = box.scrollHeight;
  }

  async function enviarMensajeSimulador(estado, texto) {
    agregarBurbujaSimulador({ rol: 'user', texto });
    const inicio = Date.now();

    try {
      const token = await obtenerTokenSesion();
      if (token && navigator.onLine) {
        const res = await window.fetch('/api/wa/simular', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: 'Bearer ' + token,
          },
          body: JSON.stringify({
            comercioId: estado.comercioId,
            mensaje: texto,
            tenant_preview: {
              modo_operativo: estado.modo_operativo,
              capacidades: estado.capacidades,
              variables_negocio: estado.variables_negocio,
              areas_transferencia: estado.areas_transferencia,
              etiquetas_cierre: estado.etiquetas_cierre,
              perfil_encuesta: estado.perfil_encuesta,
              playbooks: estado.playbooks,
              auditoria_playbooks: estado.auditoria_playbooks,
              config: estado.config,
            },
          }),
        });
        const data = await res.json().catch(function () {
          return {};
        });
        if (res.ok && data.ok) {
          agregarBurbujaSimulador({ rol: 'bot', texto: data.respuesta || '', meta: data });
          return;
        }
      }
    } catch (_) {
      // Fallback local en modo sin sesión
    }

    const norm = texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const match = (estado.playbooks || []).find(function (pb) {
      return (
        pb &&
        pb.activa !== false &&
        pb.estado_auditoria !== 'descartada' &&
        Array.isArray(pb.disparadores) &&
        pb.disparadores.some(function (d) {
          const dn = String(d || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
          return dn && (norm === dn || norm.includes(dn));
        })
      );
    });

    if (match) {
      agregarBurbujaSimulador({
        rol: 'bot',
        texto: match.texto,
        meta: {
          capa_ejecutada: 'CAPA_0',
          plantilla_id: match.id,
          etiqueta_cierre: match.etiqueta_cierre || null,
          tokens_usados: 0,
          latencia_ms: Date.now() - inicio,
        },
      });
    } else {
      agregarBurbujaSimulador({
        rol: 'bot',
        texto: 'Sin coincidencia en Capa 0 local. Inicia sesión para evaluar Capa 1 / Capa 2 en el servidor de simulación.',
        meta: {
          capa_ejecutada: 'CAPA_2',
          plantilla_id: null,
          etiqueta_cierre: null,
          tokens_usados: 0,
          latencia_ms: Date.now() - inicio,
        },
      });
    }
  }

  function renderizar(estado) {
    const setTxt = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setTxt('tenant-label', (estado.variables_negocio && estado.variables_negocio.nombre_negocio) || estado.comercioId);
    setTxt('modo-badge', MODO_LABELS[estado.modo_operativo] || 'Retail');

    const led = document.getElementById('bot-led');
    if (led) {
      led.classList.toggle('led-on', Boolean(estado.activo));
      led.classList.toggle('led-off', !estado.activo);
    }

    const btnToggle = document.getElementById('btn-toggle-bot');
    const stateLabel = document.getElementById('bot-state-label');
    if (btnToggle && stateLabel) {
      btnToggle.setAttribute('aria-pressed', String(estado.activo));
      stateLabel.textContent = estado.activo ? 'ON' : 'OFF';
    }

    const syncText = document.getElementById('sync-status-text');
    if (syncText) {
      const pendientes = Array.isArray(estado.colaOffline) ? estado.colaOffline.length : 0;
      syncText.textContent = !navigator.onLine
        ? pendientes > 0
          ? `Offline (${pendientes})`
          : 'Offline'
        : pendientes > 0
          ? `Cola (${pendientes})`
          : sesionUsuarioActual
            ? 'Nube OK'
            : 'Demo';
    }

    const t = estado.telemetria || {};
    const totalTurnos =
      Number(t.turnos_capa0_cero_tokens || 0) +
      Number(t.turnos_capa1_playbook || 0) +
      Number(t.turnos_capa2_ia || 0);
    const pctCapa0 = totalTurnos > 0 ? Math.round((Number(t.turnos_capa0_cero_tokens || 0) / totalTurnos) * 100) : 0;

    setTxt('periodo-badge', t.periodo || periodoActualYYYYMM());
    setTxt('kpi-mensajes', `${t.mensajes_entrantes || 0} / ${t.mensajes_salientes || 0}`);
    setTxt('kpi-sesiones', String(t.sesiones_ventana_24h || 0));
    setTxt('kpi-tokens', Number(t.tokens_totales_gemini || 0).toLocaleString('es-CO'));
    setTxt('kpi-preordenes', String(t.preordenes_creadas || 0));
    setTxt('kpi-capa0-pct', `${pctCapa0}%`);
    setTxt('kpi-tokens-ahorrados', Number(t.tokens_ahorrados_est || 0).toLocaleString('es-CO'));
    setTxt('perfil-progreso-badge', `Encuesta ${(estado.perfil_encuesta && estado.perfil_encuesta.porcentaje) || 0}%`);

    const capsActivas = Object.keys(estado.capacidades || {}).filter(function (k) {
      return estado.capacidades[k] === true;
    });
    const sufijoKatu = estado.proyecto_edt_id ? ` · KATU: ${estado.proyecto_edt_id}` : '';
    setTxt(
      'resumen-capacidades-texto',
      `Modo activo: ${estado.modo_operativo} · Capacidades: ${capsActivas.join(', ') || 'básicas'}${sufijoKatu}.`
    );

    const selectModo = document.getElementById('select-modo-operativo');
    if (selectModo) selectModo.value = estado.modo_operativo;
    document.querySelectorAll('[data-cap]').forEach(function (chk) {
      const cap = chk.getAttribute('data-cap');
      chk.checked = Boolean(estado.capacidades && estado.capacidades[cap]);
    });

    const tonoEl = document.getElementById('input-tono');
    const bienEl = document.getElementById('input-bienvenida');
    const horEl = document.getElementById('input-horarios');
    const areasEl = document.getElementById('input-areas');
    const etiqEl = document.getElementById('input-etiquetas');
    if (tonoEl) tonoEl.value = estado.config.tono || 'amable, claro y conciso';
    if (bienEl) bienEl.value = estado.config.mensaje_bienvenida || '';
    if (horEl) horEl.value = estado.config.horarios || '';
    if (areasEl) areasEl.value = (estado.areas_transferencia || []).join(', ');
    if (etiqEl) etiqEl.value = (estado.etiquetas_cierre || []).join(', ');

    const usaPreordenes = Boolean(estado.capacidades && estado.capacidades.preordenes);
    const labelDock3 = usaPreordenes
      ? 'Pedidos'
      : estado.modo_operativo === 'servicios_citas'
        ? 'Citas'
        : 'Gestiones';
    setTxt('dock-gestiones-label', labelDock3);
    setTxt('kpi-gestiones-label', usaPreordenes ? 'Pre-órdenes' : 'Gestiones');
    setTxt('heading-preordenes', usaPreordenes ? 'Pre-órdenes entrantes' : `${labelDock3} tipificadas`);

    const poContainer = document.getElementById('preordenes-list');
    if (usaPreordenes) {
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
            row.appendChild(main);

            if (po.estado !== 'confirmada') {
              const btnConfirm = document.createElement('button');
              btnConfirm.type = 'button';
              btnConfirm.className = 'btn-secondary';
              btnConfirm.textContent = 'Confirmar';
              btnConfirm.addEventListener('click', function () {
                po.estado = 'confirmada';
                estado.colaOffline.push({ tipo: 'confirmar_preorden', preordenId: po.preordenId, ts: Date.now() });
                guardarEstado(estado);
                renderizar(estado);
                vaciarColaOffline(estado);
                mostrarToast(`Pre-orden ${po.preordenId} confirmada.`);
              });
              row.appendChild(btnConfirm);
            }

            poContainer.appendChild(row);
          });
        }
      }
    } else {
      const gestionesPropias = (estado.gestiones || []).filter(function (g) {
        return g.comercioId === estado.comercioId;
      });
      setTxt('preordenes-count', `${gestionesPropias.length} casos`);
      if (poContainer) {
        poContainer.textContent = '';
        if (gestionesPropias.length === 0) {
          const empty = document.createElement('p');
          empty.className = 'row-meta';
          empty.textContent = 'Sin gestiones tipificadas registradas aún.';
          poContainer.appendChild(empty);
        } else {
          gestionesPropias.forEach(function (g) {
            const row = document.createElement('div');
            row.className = 'row-item';
            const main = document.createElement('div');
            main.className = 'row-main';
            const title = document.createElement('p');
            title.className = 'row-title';
            title.textContent = `${g.casoId} · ${g.cliente_nombre}`;
            const tag = document.createElement('span');
            tag.className = 'status-tag status-info';
            tag.textContent = g.etiqueta_cierre || '@Seguimiento';
            title.appendChild(tag);
            const meta = document.createElement('p');
            meta.className = 'row-meta';
            meta.textContent = g.resumen || '';
            main.appendChild(title);
            main.appendChild(meta);
            row.appendChild(main);
            poContainer.appendChild(row);
          });
        }
      }
    }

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
      if (convPropias.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'row-meta';
        empty.textContent = 'Sin conversaciones activas aún. Conecta WhatsApp o usa el Simulador.';
        convContainer.appendChild(empty);
      } else {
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

          if (conv.ultima_etiqueta_cierre) {
            const et = document.createElement('span');
            et.className = 'status-tag status-info';
            et.textContent = conv.ultima_etiqueta_cierre;
            title.appendChild(et);
          }

          const meta = document.createElement('p');
          meta.className = 'row-meta';
          meta.textContent = conv.ultimo_mensaje || '';

          main.appendChild(title);
          main.appendChild(meta);

          const btnHandoff = document.createElement('button');
          btnHandoff.type = 'button';
          btnHandoff.className = 'btn-secondary';
          btnHandoff.textContent = conv.handoff_activo ? 'Devolver al bot' : 'Tomar chat';
          btnHandoff.addEventListener('click', function () {
            conv.handoff_activo = !conv.handoff_activo;
            estado.colaOffline.push({
              tipo: conv.handoff_activo ? 'activar_handoff' : 'desactivar_handoff',
              conversacionId: conv.conversacionId,
              ts: Date.now(),
            });
            guardarEstado(estado);
            renderizar(estado);
            vaciarColaOffline(estado);
            mostrarToast(
              conv.handoff_activo
                ? `Bot pausado para ${conv.nombre_cliente}.`
                : `Control devuelto al bot para ${conv.nombre_cliente}.`
            );
          });

          row.appendChild(main);
          row.appendChild(btnHandoff);
          convContainer.appendChild(row);
        });
      }
    }

    renderizarTarjetaAuditoria(estado);
    renderizarWizard(estado);
    renderizarPlaybooks(estado);
    if (auditorTinderCtrl) auditorTinderCtrl.refrescar();
    renderizarConexiones(estado);
    renderizarUrlWebhook(estado.comercioId);
  }

  function renderizarTarjetaAuditoria(estado) {
    const aud = obtenerAuditor();
    const resumen = aud
      ? aud.calcularResumenAuditoria(estado.playbooks || [], estado.auditoria_playbooks)
      : estado.auditoria_playbooks || { total: 0, revisadas: 0, porcentaje: 0, estado: 'pendiente' };
    estado.auditoria_playbooks = resumen;

    const card = document.getElementById('card-tarea-auditoria');
    const badge = document.getElementById('auditoria-estado-badge');
    const texto = document.getElementById('auditoria-estado-texto');
    const fill = document.getElementById('auditoria-estado-fill');
    const btn = document.getElementById('btn-continuar-auditoria');

    if (card) card.classList.toggle('is-completed', resumen.estado === 'completada');
    if (badge) badge.textContent = `${resumen.porcentaje}%`;
    if (fill) fill.style.width = `${resumen.porcentaje}%`;
    if (texto) {
      if (resumen.total === 0) {
        texto.textContent = 'Fabrica tu banco de Playbooks en Cerebro para auditar tus respuestas en modo Tinder.';
      } else if (resumen.estado === 'completada') {
        texto.textContent = `Auditoría completada (${resumen.aprobadas} aprobadas, ${resumen.personalizadas} personalizadas, ${resumen.descartadas} descartadas).`;
      } else {
        texto.textContent = `Llevas ${resumen.revisadas} de ${resumen.total} plantillas revisadas (${resumen.porcentaje}%). Continúa justo donde pausaste.`;
      }
    }
    if (btn) {
      btn.textContent =
        resumen.total === 0
          ? 'Ir a Encuesta y Fabricar'
          : resumen.estado === 'completada'
            ? 'Revisar Playbooks'
            : 'Continuar auditoría';
    }
  }

  function inicializar() {
    // Referencia estable para que auditorTinderCtrl y todos los listeners compartan siempre el mismo objeto
    const estado = cargarEstado(resolverComercioAutenticado());
    renderizar(estado);

    const aud = obtenerAuditor();
    if (aud) {
      auditorTinderCtrl = aud.montarAuditorTinder({
        contenedor: document.getElementById('subpanel-auditar'),
        bottomSheet: document.getElementById('audit-bottom-sheet'),
        estadoTenant: estado,
        onCambio: function (resumen) {
          estado.auditoria_playbooks = resumen;
          guardarEstado(estado);
          programarGuardadoTenantRemoto(estado);
          renderizarTarjetaAuditoria(estado);
          renderizarPlaybooks(estado);
        },
        onPausar: function () {
          activarPestana('estado');
        },
        onToast: mostrarToast,
      });
    }

    suscribirAuthFirebase(estado, function (nuevoComercioId) {
      const cargado = cargarEstado(nuevoComercioId);
      reemplazarEstadoEnSitio(estado, cargado);
      resincronizarAuditorTinder(estado);
      renderizar(estado);
      sincronizarEstadoConexiones(estado);
      hidratarDesdeFirestore(estado);
    });

    document.querySelectorAll('.dock-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activarPestana(btn.getAttribute('data-tab'));
      });
    });

    document.querySelectorAll('.subtab-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activarSubtab(btn.getAttribute('data-subtab'));
      });
    });

    const btnContinuarAud = document.getElementById('btn-continuar-auditoria');
    if (btnContinuarAud) {
      btnContinuarAud.addEventListener('click', function () {
        activarPestana('cerebro');
        if (!estado.playbooks || estado.playbooks.length === 0) {
          activarSubtab('encuesta');
        } else {
          activarSubtab('auditar');
          if (auditorTinderCtrl) auditorTinderCtrl.refrescar();
        }
      });
    }

    const btnIrEncuesta = document.getElementById('btn-ir-encuesta');
    if (btnIrEncuesta) {
      btnIrEncuesta.addEventListener('click', function () {
        activarPestana('cerebro');
        activarSubtab('encuesta');
      });
    }
    const btnIrSim = document.getElementById('btn-ir-simulador');
    if (btnIrSim) {
      btnIrSim.addEventListener('click', function () {
        activarPestana('cerebro');
        activarSubtab('simulador');
      });
    }

    const btnToggle = document.getElementById('btn-toggle-bot');
    if (btnToggle) {
      btnToggle.addEventListener('click', function () {
        estado.activo = !estado.activo;
        estado.colaOffline.push({ tipo: 'toggle_bot', activo: estado.activo, ts: Date.now() });
        guardarEstado(estado);
        renderizar(estado);
        vaciarColaOffline(estado);
        mostrarToast(estado.activo ? 'Asistente WhatsApp activado.' : 'Asistente WhatsApp pausado.');
      });
    }

    const selectModo = document.getElementById('select-modo-operativo');
    if (selectModo) {
      selectModo.addEventListener('change', function () {
        const wiz = obtenerWizard();
        estado.modo_operativo = selectModo.value;
        if (wiz && wiz.CAPACIDADES_BASE[estado.modo_operativo]) {
          estado.capacidades = Object.assign({}, wiz.CAPACIDADES_BASE[estado.modo_operativo]);
        }
        wizardIndiceActual = 0;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizar(estado);
        mostrarToast(`Modo actualizado a ${MODO_LABELS[estado.modo_operativo] || estado.modo_operativo}.`);
      });
    }

    document.querySelectorAll('[data-cap]').forEach(function (chk) {
      chk.addEventListener('change', function () {
        const cap = chk.getAttribute('data-cap');
        estado.capacidades[cap] = chk.checked;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizar(estado);
      });
    });

    const btnRap = document.getElementById('btn-nivel-rapido');
    const btnPro = document.getElementById('btn-nivel-profesional');
    if (btnRap) {
      btnRap.addEventListener('click', function () {
        estado.perfil_encuesta.nivel = 'rapido';
        wizardIndiceActual = 0;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizarWizard(estado);
      });
    }
    if (btnPro) {
      btnPro.addEventListener('click', function () {
        const wiz = obtenerWizard();
        if (wiz) {
          estado.perfil_encuesta = wiz.migrarRapidoAProfesional(estado.perfil_encuesta, estado.modo_operativo);
        } else {
          estado.perfil_encuesta.nivel = 'profesional';
        }
        wizardIndiceActual = 0;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizarWizard(estado);
      });
    }

    const btnPrev = document.getElementById('btn-wiz-prev');
    const btnSkip = document.getElementById('btn-wiz-skip');
    const btnNext = document.getElementById('btn-wiz-next');
    const btnFinish = document.getElementById('btn-wiz-finish');

    if (btnPrev) {
      btnPrev.addEventListener('click', function () {
        if (wizardIndiceActual > 0) {
          wizardIndiceActual -= 1;
          renderizarWizard(estado);
        }
      });
    }
    if (btnSkip) {
      btnSkip.addEventListener('click', function () {
        const wiz = obtenerWizard();
        const total = wiz
          ? wiz.obtenerPreguntas({ modo_operativo: estado.modo_operativo, nivel: estado.perfil_encuesta.nivel }).length
          : 12;
        if (wizardIndiceActual < total - 1) {
          wizardIndiceActual += 1;
          renderizarWizard(estado);
        }
      });
    }
    if (btnNext) {
      btnNext.addEventListener('click', function () {
        const wiz = obtenerWizard();
        const total = wiz
          ? wiz.obtenerPreguntas({ modo_operativo: estado.modo_operativo, nivel: estado.perfil_encuesta.nivel }).length
          : 12;
        if (wizardIndiceActual < total - 1) {
          wizardIndiceActual += 1;
          renderizarWizard(estado);
        } else {
          fabricarPlaybooksRemotoOLocal(estado, true);
        }
      });
    }
    if (btnFinish) {
      btnFinish.addEventListener('click', function () {
        fabricarPlaybooksRemotoOLocal(estado, true);
      });
    }

    const btnExport = document.getElementById('btn-export-json');
    if (btnExport) {
      btnExport.addEventListener('click', function () {
        const wiz = obtenerWizard();
        if (!wiz) return;
        const payload = wiz.exportarPerfilJson(estado);
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `geokatu_wa_perfil_${estado.comercioId}.json`;
        a.click();
        window.setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
        mostrarToast('Perfil JSON exportado sin secretos.');
      });
    }

    const inputImport = document.getElementById('input-import-json');
    if (inputImport) {
      inputImport.addEventListener('change', function () {
        const file = inputImport.files && inputImport.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const wiz = obtenerWizard();
            const importado = wiz.importarPerfilJson(String(reader.result || ''));
            estado.modo_operativo = importado.modo_operativo;
            estado.capacidades = importado.capacidades;
            estado.variables_negocio = importado.variables_negocio;
            estado.areas_transferencia = importado.areas_transferencia;
            estado.etiquetas_cierre = importado.etiquetas_cierre;
            estado.perfil_encuesta = importado.perfil_encuesta;
            if (importado.playbooks.length > 0) estado.playbooks = importado.playbooks;
            wizardIndiceActual = 0;
            guardarEstado(estado);
            resincronizarAuditorTinder(estado);
            programarGuardadoTenantRemoto(estado);
            renderizar(estado);
            mostrarToast('Perfil JSON importado y validado correctamente.');
          } catch (_) {
            mostrarToast('El archivo JSON no tiene un formato válido.');
          }
        };
        reader.readAsText(file);
        inputImport.value = '';
      });
    }

    const btnRegen = document.getElementById('btn-regenerar-playbooks');
    if (btnRegen) {
      btnRegen.addEventListener('click', function () {
        fabricarPlaybooksRemotoOLocal(estado, false);
      });
    }

    const formSim = document.getElementById('form-simulador');
    if (formSim) {
      formSim.addEventListener('submit', function (ev) {
        ev.preventDefault();
        const input = document.getElementById('input-sim-msg');
        const msg = input ? input.value.trim() : '';
        if (!msg) return;
        input.value = '';
        enviarMensajeSimulador(estado, msg);
      });
    }
    const btnSimReset = document.getElementById('btn-sim-reset');
    if (btnSimReset) {
      btnSimReset.addEventListener('click', function () {
        const box = document.getElementById('sim-messages');
        if (box) box.textContent = '';
        mostrarToast('Simulación reiniciada.');
      });
    }

    const form = document.getElementById('form-config');
    if (form) {
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        estado.config.tono = document.getElementById('input-tono').value;
        estado.config.mensaje_bienvenida = document.getElementById('input-bienvenida').value.trim();
        estado.config.horarios = document.getElementById('input-horarios').value.trim();
        estado.variables_negocio.horarios = estado.config.horarios;
        const areasRaw = document.getElementById('input-areas').value;
        const etiqRaw = document.getElementById('input-etiquetas').value;
        estado.areas_transferencia = areasRaw
          .split(',')
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
        estado.etiquetas_cierre = etiqRaw
          .split(',')
          .map(function (s) {
            return s.trim();
          })
          .filter(Boolean);
        estado.colaOffline.push({ tipo: 'actualizar_config', config: estado.config, ts: Date.now() });
        guardarEstado(estado);
        renderizar(estado);
        vaciarColaOffline(estado);
        mostrarToast('Configuración guardada y sincronizada.');
      });
    }

    const btnVincularEdt = document.getElementById('btn-vincular-edt');
    if (btnVincularEdt) {
      btnVincularEdt.addEventListener('click', function () {
        const inp = document.getElementById('input-proyecto-edt-id');
        const val = inp ? inp.value.trim() : '';
        if (val && !/^[A-Za-z0-9_-]{2,80}$/.test(val)) {
          mostrarToast('ID de proyecto KATU inválido (usa letras, números, guion o guion bajo).');
          return;
        }
        estado.proyecto_edt_id = val || null;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizar(estado);
        mostrarToast(val ? `Vinculado al proyecto KATU ${val}.` : 'Modo independiente activado.');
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
          navigator.clipboard
            .writeText(url)
            .then(function () {
              mostrarToast('URL del webhook copiada al portapapeles.');
            })
            .catch(function () {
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
      vaciarColaOffline(estado);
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
