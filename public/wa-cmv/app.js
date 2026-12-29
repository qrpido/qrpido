(function () {
  'use strict';

  /**
   * Módulo Vanilla JS Offline-First para KATU WhatsApp (GWA-10d · Nivel 4).
   * - Modo Humano (sin jerga técnica para dueños de negocio).
   * - Login directo con Google dentro de la app independiente.
   * - Activación Asistida Nivel 4: el cliente solo escribe su número de WhatsApp;
   *   la Bóveda Write-Only permanece intacta en el acordeón técnico de soporte.
   * - Persistencia real en Firestore (wa_tenants, wa_preordenes, wa_conversaciones, wa_telemetria_uso).
   * - Cero CDN externas, cero emojis nativos, cero alert/confirm/prompt, cero secretos en cliente.
   */

  const STORAGE_PREFIX = 'geokatu_wa_cmv_v2_';
  const VAULT_ITEMS = ['gemini_ia', 'meta_whatsapp', 'meta_firma', 'webhook_token'];
  const WEBHOOK_DIRECTO_GEN2 = 'https://wawebhook-ue4kncjvcq-uc.a.run.app';
  const MODO_LABELS = {
    comercio_ventas: 'Tienda',
    soporte_campana: 'Soporte',
    servicios_citas: 'Citas',
    atencion_general: 'General',
  };

  let sesionUsuarioActual = null;
  let wizardIndiceActual = 0;
  let auditorTinderCtrl = null;
  let tenantDocIdRemoto = null;
  let sincronizandoCola = false;
  let timerGuardadoTenant = null;
  let numeroSoporteGlobal = '';
  let usuarioEsSuperAdmin = false;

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
    const d = new Date(Date.now()-18000000);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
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

  function normalizarTelefono(valor) {
    const limpio = String(valor || '').replace(/[^\d+]/g, '').trim();
    if (!limpio) return '';
    const sinMas = limpio.replace(/\+/g, '');
    if (sinMas.length < 10 || sinMas.length > 15) return '';
    return '+' + sinMas;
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

  function normalizarTextoLanding(txt) {
    return String(txt || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function mapearPerfilLanding(categoria, negocio) {
    const cat = normalizarTextoLanding(categoria);
    const biz = normalizarTextoLanding(negocio);
    if (!cat && !biz) return null;

    const PERFIL_VENTAS_FULL = {
      modo_operativo: 'comercio_ventas',
      capacidades: {
        catalogo_stock: true,
        preordenes: true,
        domicilios: true,
        agenda_bloques: false,
        tipificacion_casos: false,
      },
    };
    const PERFIL_PEDIDOS_DOMICILIO = {
      modo_operativo: 'comercio_ventas',
      capacidades: {
        catalogo_stock: false,
        preordenes: true,
        domicilios: true,
        agenda_bloques: false,
        tipificacion_casos: false,
      },
    };
    const PERFIL_CITAS_PURA = {
      modo_operativo: 'servicios_citas',
      capacidades: {
        catalogo_stock: false,
        preordenes: false,
        domicilios: false,
        agenda_bloques: true,
        tipificacion_casos: false,
      },
    };
    const PERFIL_CITAS_CASOS = {
      modo_operativo: 'servicios_citas',
      capacidades: {
        catalogo_stock: false,
        preordenes: false,
        domicilios: false,
        agenda_bloques: true,
        tipificacion_casos: true,
      },
    };

    if (biz.includes('encomiendas') || biz.includes('domicilios') || biz.includes('lavanderia')) {
      return PERFIL_PEDIDOS_DOMICILIO;
    }
    if (biz.includes('taxis') || biz.includes('traslados') || biz.includes('taller mecanico')) {
      return PERFIL_CITAS_CASOS;
    }
    if (cat === 'salud y citas' || cat === 'hospedaje') {
      return PERFIL_CITAS_PURA;
    }
    if (cat === 'comida' || cat === 'tiendas') {
      return PERFIL_VENTAS_FULL;
    }
    if (cat === 'transporte y servicios') {
      return PERFIL_CITAS_CASOS;
    }
    if (
      biz.includes('veterinaria') ||
      biz.includes('odontologica') ||
      biz.includes('peluqueria') ||
      biz.includes('consultorio') ||
      biz.includes('hotel') ||
      biz.includes('motel') ||
      biz.includes('glamping') ||
      biz.includes('hostal')
    ) {
      return PERFIL_CITAS_PURA;
    }
    return PERFIL_VENTAS_FULL;
  }

  function resolverPreferenciaLanding() {
    let categoria = leerParametroUrl('categoria') || '';
    let negocio = leerParametroUrl('negocio') || '';
    const desdeUrl = Boolean(categoria || negocio);

    if (!desdeUrl) {
      try {
        const raw = window.localStorage.getItem('geokatu_pref_landing');
        if (raw) {
          const parsed = JSON.parse(raw);
          const reciente = parsed && (!parsed.ts || Date.now() - Number(parsed.ts) < 30 * 60 * 1000);
          if (reciente) {
            categoria = String(parsed.categoria || '').trim();
            negocio = String(parsed.negocio || '').trim();
          }
        }
      } catch (_) {
        // Sin acceso a localStorage
      }
    }

    const perfil = mapearPerfilLanding(categoria, negocio);
    if (!perfil) return null;
    return {
      categoria,
      negocio,
      desdeUrl,
      modo_operativo: perfil.modo_operativo,
      capacidades: Object.assign({}, perfil.capacidades),
    };
  }

  function crearEstadoInicial(comercioId, incluirDemo) {
    const esDemo = Boolean(incluirDemo);
    const proyectoEdtUrl = leerParametroUrl('proyectoEdtId') || leerParametroUrl('spaceId') || '';
    const prefLanding = resolverPreferenciaLanding();
    const modoInicial = prefLanding ? prefLanding.modo_operativo : 'comercio_ventas';
    const capsIniciales = prefLanding
      ? Object.assign({}, prefLanding.capacidades)
      : {
          catalogo_stock: true,
          preordenes: true,
          domicilios: true,
          agenda_bloques: false,
          tipificacion_casos: false,
        };
    return {
      comercioId,
      proyecto_edt_id: proyectoEdtUrl || null,
      telefono_solicitado: '',
      estado_activacion: 'no_iniciado',
      activacion_solicitada_en_ms: null,
      activo: !!esDemo,
      modo_operativo: modoInicial,
      capacidades: capsIniciales,
      variables_negocio: {
        nombre_negocio: esDemo ? 'Mi Negocio' : '',
        nombre_agente: 'Asistente',
        horarios: esDemo ? 'Lun-Sab 8:00 a 19:00' : '',
        rubro_landing: prefLanding ? (prefLanding.negocio || prefLanding.categoria) : '',
      },
      areas_transferencia: ['Asesor humano', 'Soporte'],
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
        solo_aprobadas: true,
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
        mensaje_bienvenida: 'Hola, gracias por escribirnos. ¿En qué te podemos ayudar hoy?',
        horarios: esDemo ? 'Lun-Sab 8:00 a 19:00' : '',
      },
      stats: null,
      telemetria: {
        periodo: periodoActualYYYYMM(),
        mensajes_entrantes: 0,
        mensajes_salientes: 0,
        sesiones_ventana_24h: 0,
        tokens_totales_gemini: 0,
        preordenes_creadas: 0,
        turnos_capa0_cero_tokens: 0,
        turnos_capa1_playbook: 0,
        turnos_capa2_ia: 0,
        tokens_ahorrados_est: 0,
      },
      preordenes: [], gestiones: [], conversaciones: [],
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
          const prefDemo = esDemo ? resolverPreferenciaLanding() : null;
          if (prefDemo && prefDemo.desdeUrl) {
            merged.modo_operativo = prefDemo.modo_operativo;
            merged.capacidades = Object.assign({}, prefDemo.capacidades);
            merged.variables_negocio = Object.assign({}, merged.variables_negocio, {
              rubro_landing: prefDemo.negocio || prefDemo.categoria,
            });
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
      window.localStorage.setItem(key, JSON.stringify({...estado,conversaciones:[],gestiones:[],preordenes:[]}));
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
    }, 3400);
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

  function actualizarBannerSesion(autenticado, user) {
    const bannerHome = document.getElementById('auth-home-banner');
    const bannerConn = document.getElementById('auth-gate-banner');
    const cardCuenta = document.getElementById('card-cuenta-activa');
    const emailTxt = document.getElementById('cuenta-email-texto');

    if (bannerHome) bannerHome.hidden = Boolean(autenticado);
    if (bannerConn) bannerConn.hidden = Boolean(autenticado);
    if (cardCuenta) cardCuenta.hidden = !autenticado;
    if (emailTxt && user) {
      emailTxt.textContent = user.email || user.displayName || 'Cuenta conectada';
    }
  }

  async function iniciarSesionConGoogle() {
    if (!navigator.onLine) {
      mostrarToast('Necesitas conexión a internet para iniciar sesión.');
      return;
    }
    if (!window.firebase || typeof window.firebase.auth !== 'function') {
      mostrarToast('El servicio de acceso aún está cargando. Intenta en un momento.');
      return;
    }
    const botones = document.querySelectorAll('[data-google-login]');
    botones.forEach(function (b) {
      b.disabled = true;
    });
    try {
      const auth = window.firebase.auth();
      const provider = new window.firebase.auth.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      try {
        await auth.signInWithPopup(provider);
        mostrarToast('Sesión iniciada correctamente.');
      } catch (err) {
        const code = (err && err.code) || '';
        if (
          code === 'auth/popup-blocked' ||
          code === 'auth/operation-not-supported-in-this-environment' ||
          code === 'auth/cancelled-popup-request'
        ) {
          await auth.signInWithRedirect(provider);
        } else if (code !== 'auth/popup-closed-by-user') {
          mostrarToast('No se pudo iniciar sesión con Google. Intenta de nuevo.');
        }
      }
    } finally {
      botones.forEach(function (b) {
        b.disabled = false;
      });
    }
  }

  async function cerrarSesionGoogle(estado) {
    if (!window.firebase || typeof window.firebase.auth !== 'function') return;
    try {
      await window.firebase.auth().signOut();
      sesionUsuarioActual = null;
      tenantDocIdRemoto = null;
      const demo = cargarEstado('demo_comercio_local');
      reemplazarEstadoEnSitio(estado, demo);
      resincronizarAuditorTinder(estado);
      actualizarBannerSesion(false, null);
      renderizar(estado);
      mostrarToast('Sesión cerrada.');
    } catch (_) {
      mostrarToast('No se pudo cerrar sesión.');
    }
  }

  // =========================================================================
  // SINCRONIZACIÓN REAL CON FIRESTORE (wa_tenants, wa_preordenes,
  // wa_conversaciones, wa_telemetria_uso) + COLA OFFLINE
  // =========================================================================
  function extraerPayloadOperativoTenant(estado) {
    const estAct =
      estado.estado_activacion === 'pendiente_activacion' ? 'pendiente_activacion' : 'no_iniciado';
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
      telefono_solicitado: estado.telefono_solicitado || '',
      estado_activacion: estado.estado_activacion === 'activo' ? 'activo' : estAct,
      activacion_solicitada_en_ms: estado.activacion_solicitada_en_ms || null,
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
        const updatePayload = Object.assign({}, payload);
        if(snap.data()?.wa11){delete updatePayload.estado_activacion;delete updatePayload.telefono_solicitado;}
        if (updatePayload.estado_activacion === 'activo') {
          delete updatePayload.estado_activacion;
        }
        await ref.update(updatePayload);
      } else {
        const createPayload = Object.assign(
          {
            comercioId: estado.comercioId,
            phone_number_id: null,
            creado_en_ms: Date.now(),
          },
          payload
        );
        if (createPayload.estado_activacion === 'activo') {
          createPayload.estado_activacion = 'pendiente_activacion';
        }
        await ref.set(createPayload);
      }
      tenantDocIdRemoto = docId;
      return true;
    } catch (_) {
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
        estado.verificacion_comercio=d.verificacion_comercio||{};
        estado.servicio_suspendido=!!d.servicio_suspendido;
        estado.bot_pausado_global=!!d.bot_pausado_global;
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
        if(d.wa11&&d.phone_number_id)estado.lineaGestionadaGK=true;
        if (typeof d.telefono_solicitado === 'string') {
          estado.telefono_solicitado = d.telefono_solicitado;
        }
        if (typeof d.estado_activacion === 'string') {
          estado.estado_activacion = d.estado_activacion;
        }
        if (typeof d.activacion_solicitada_en_ms === 'number') {
          estado.activacion_solicitada_en_ms = d.activacion_solicitada_en_ms;
        }
        if (d.phone_number_id) {
          estado.estado_activacion = 'activo';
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
      const telSnap = await db.collection('wa_telemetria_uso').doc(`${comercioId}_${periodo}`).get();
      if (telSnap.exists) {
        const td = telSnap.data() || {};
        estado.telemetria = {
          periodo,
          mensajes_entrantes: Number(td.mensajes_entrantes || 0),
          mensajes_salientes: Number(td.mensajes_salientes || 0),
          sesiones_ventana_24h: Number(td.sesiones_ventana_24h || 0),
          tokens_totales_gemini: Number(td.tokens_ia ?? td.tokens_totales_gemini ?? 0),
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

    // 2b. Huellas agregadas de botones y logros (wa11_stats, 1 lectura)
    try {
      const periodoStats = periodoActualYYYYMM();
      const stSnap = await db.collection('wa11_stats').doc(`${comercioId}_${periodoStats}`).get();
      estado.stats = stSnap.exists ? stSnap.data() || null : null;
    } catch (_) {
      // Mantener stats en null si no existe aun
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

    estado.conversaciones=[]; estado.gestiones=[];
    guardarEstado(estado);
    resincronizarAuditorTinder(estado);
    renderizar(estado);
    await vaciarColaOffline(estado);
  }

  async function cargarConfigGlobalSoporte() {
    const db = obtenerDb();
    if (!db || !navigator.onLine) return;
    try {
      const snap = await db.collection('Sistema').doc('Configuracion').get();
      if (snap.exists) {
        const d = snap.data() || {};
        if (typeof d.wa_soporte_numero === 'string' && d.wa_soporte_numero.trim()) {
          numeroSoporteGlobal = d.wa_soporte_numero.replace(/[^\d]/g, '');
        }
      }
    } catch (_) {
      // Continuar con respaldo local
    }
  }

  async function verificarAccesoSuperAdmin(user) {
    const btnAdmin = document.getElementById('btn-superadmin-panel');
    const db = obtenerDb();
    usuarioEsSuperAdmin = false;
    if (!db || !user) {
      if (btnAdmin) btnAdmin.hidden = true;
      return;
    }
    try {
      const snap = await db.collection('Usuarios_Admin').doc(user.uid).get();
      usuarioEsSuperAdmin = Boolean(snap.exists && (snap.data() || {}).rol === 'superadmin');
    } catch (_) {
      usuarioEsSuperAdmin = false;
    }
    if (btnAdmin) btnAdmin.hidden = !usuarioEsSuperAdmin;
  }

  function suscribirAuthFirebase(estado, onCambioComercio) {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.getIdToken === 'function') {
      actualizarBannerSesion(true, null);
      sincronizarEstadoConexiones(estado);
      hidratarDesdeFirestore(estado);
      return;
    }
    if (window.firebase && typeof window.firebase.auth === 'function') {
      try {
        window.firebase.auth().getRedirectResult().catch(function () {});
        window.firebase.auth().onAuthStateChanged(function (user) {
          if (sesionUsuarioActual?.uid !== user?.uid) tenantDocIdRemoto=null;
          if (!user && sesionUsuarioActual) onCambioComercio('demo_comercio_local');
          sesionUsuarioActual = user || null;
          if (user) {
            actualizarBannerSesion(true, user);
            verificarAccesoSuperAdmin(user);
            if (estado.comercioId !== user.uid && user.uid && /^[A-Za-z0-9_-]{2,64}$/.test(user.uid)) {
              onCambioComercio(user.uid);
            } else {
              sincronizarEstadoConexiones(estado);
              hidratarDesdeFirestore(estado);
            }
          } else {
            actualizarBannerSesion(false, null);
            verificarAccesoSuperAdmin(null);
          }
        });
        return;
      } catch (_) {
        // Continuar en modo degradado controlado
      }
    }
    actualizarBannerSesion(false, null);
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

  function renderizarActivacionFacil(estado) {
    const badge = document.getElementById('activacion-badge');
    const inputTel = document.getElementById('input-wa-telefono-solicitud');
    const btnActivar = document.getElementById('btn-solicitar-activacion');
    const box = document.getElementById('activacion-estado-box');
    const titulo = document.getElementById('activacion-estado-titulo');
    const detalle = document.getElementById('activacion-estado-detalle');
    const btnSoporte = document.getElementById('btn-soporte-activacion');

    const metaConectado =
      estado.conexiones &&
      estado.conexiones.meta_whatsapp &&
      estado.conexiones.meta_whatsapp.estado === 'conectado';

    const est = metaConectado || (estado.estado_activacion==='activo'&&estado.verificacion_comercio?.estado==='verificado') ? 'activo' : estado.estado_activacion==='pendiente_activacion'?'pendiente_activacion':'no_iniciado';

    if(inputTel)inputTel.readOnly=!!estado.lineaGestionadaGK;
    if(btnActivar)btnActivar.hidden=!!estado.lineaGestionadaGK;
    if (inputTel && document.activeElement !== inputTel) {
      inputTel.value = estado.telefono_solicitado || '';
    }

    if (badge) {
      badge.className = 'badge';
      if (est === 'activo') {
        badge.classList.add('badge-ok');
        badge.textContent = 'Línea vinculada';
      } else if (est === 'pendiente_activacion') {
        badge.classList.add('badge-warn');
        badge.textContent = 'En activación';
      } else {
        badge.textContent = 'Sin conectar';
      }
    }

    if (btnActivar) {
      btnActivar.textContent =
        est === 'activo'
          ? 'Actualizar número'
          : est === 'pendiente_activacion'
            ? 'Actualizar solicitud'
            : 'Activar mi WhatsApp';
    }

    if (box && titulo && detalle) {
      box.classList.remove('is-pending', 'is-active');
      if (est === 'activo') {
        box.hidden = false;
        box.classList.add('is-active');
        titulo.textContent = 'Línea vinculada';
        const telInfo = estado.telefono_solicitado ? `Número: ${estado.telefono_solicitado} · ` : '';
        detalle.textContent = `${telInfo}Verifica la recepción y el envío con un chat de prueba.`;
        if (btnSoporte) btnSoporte.hidden = true;
      } else if (est === 'pendiente_activacion') {
        box.hidden = false;
        box.classList.add('is-pending');
        titulo.textContent = `Solicitud recibida para ${estado.telefono_solicitado || 'tu número'}`;
        detalle.textContent =
          'Continúa con Meta para verificar tu línea.';
        if (btnSoporte) btnSoporte.hidden = false;
      } else {
        box.hidden = true;
      }
    }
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
      resumen.textContent = totalConectadas + ' / ' + VAULT_ITEMS.length;
    }

    renderizarActivacionFacil(estado);

    // Puente opcional KATU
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
        if (estado.conexiones.meta_whatsapp && estado.conexiones.meta_whatsapp.estado === 'conectado') {
          estado.estado_activacion = 'activo';
        }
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
        mostrarToast('Inicia sesión con Google para guardar claves en tu bóveda.');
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
        if (item === 'meta_whatsapp') {
          estado.estado_activacion = 'activo';
        }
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
      if (tagEl) tagEl.textContent = bObj ? `Paso ${bObj.numero} · ${bObj.titulo}` : q.bloque;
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
    if (resumen) resumen.textContent = `${activas} de ${pbs.length} respuestas activas`;
    if (!list) return;

    list.textContent = '';
    if (pbs.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'row-meta';
      empty.textContent = 'Aún no has creado tus respuestas automáticas. Responde las preguntas o pulsa "Crear respuestas".';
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
      modeTag.textContent = pb.modo === 'capa0_fijo' ? 'Instantánea' : 'Inteligente';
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
          mostrarToast(`Listo: creamos ${data.playbooks.length} respuestas automáticas. Revísalas deslizando.`);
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
        texto: `Hola, te saluda ${estado.variables_negocio.nombre_agente || 'nuestro asistente'} de ${estado.variables_negocio.nombre_negocio || 'nuestro negocio'}.`,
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
            texto: `Manejamos domicilios según tu zona (${estado.variables_negocio.costo_domicilio || 'tarifa vigente'}).`,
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
            ejemplo_cliente: 'Sí, confirmo mi cita para esa hora',
            modo: 'capa0_fijo',
            texto: 'Perfecto, hemos registrado tu confirmación en el horario acordado.',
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
        solo_aprobadas: true,
        ultimo_indice: 0,
      });
    }
    guardarEstado(estado);
    resincronizarAuditorTinder(estado);
    programarGuardadoTenantRemoto(estado);
    renderizar(estado);
    mostrarToast(`Preparamos ${estado.playbooks.length} respuestas de muestra. Desliza para aprobar o cambiar.`);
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
      const capaLabel =
        meta.capa_ejecutada === 'CAPA_0'
          ? 'Instantánea'
          : meta.capa_ejecutada === 'CAPA_1'
            ? 'Respuesta guiada'
            : 'Asistente IA';
      const items = [
        capaLabel,
        meta.etiqueta_cierre || null,
        meta.latencia_ms ? `${meta.latencia_ms} ms` : null,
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

    agregarBurbujaSimulador({rol:'bot',texto:sesionUsuarioActual?'No fue posible consultar el servidor. Revisa tu conexión e inténtalo de nuevo.':'Inicia sesión para probar las respuestas aprobadas.'});
  }

  function renderizar(estado) {
    const setTxt = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const nombreVisible =
      (estado.variables_negocio && estado.variables_negocio.nombre_negocio) ||
      (estado.comercioId === 'demo_comercio_local' ? 'Mi Asistente' : 'Mi Negocio');
    setTxt('tenant-label', nombreVisible);
    setTxt('modo-badge', MODO_LABELS[estado.modo_operativo] || 'Tienda');

    const revisadoGK=estado.playbooks?.some(p=>['aprobada','personalizada'].includes(p?.estado_auditoria)&&String(p.texto||'').trim())&&estado.playbooks.every(p=>['aprobada','personalizada','descartada'].includes(p?.estado_auditoria));
    const canalListo=Boolean(revisadoGK&&estado.activo&&sesionUsuarioActual&&estado.estado_activacion==='activo'&&estado.verificacion_comercio?.estado==='verificado'&&!estado.servicio_suspendido&&!estado.bot_pausado_global);
    const led = document.getElementById('bot-led');
    if (led) {
      led.classList.toggle('led-on', canalListo);
      led.classList.toggle('led-off', !canalListo);
    }

    const btnToggle = document.getElementById('btn-toggle-bot');
    const stateLabel = document.getElementById('bot-state-label');
    if (btnToggle && stateLabel) {
      btnToggle.setAttribute('aria-pressed', String(estado.activo));
      stateLabel.textContent = !estado.activo?'Pausado':canalListo?'Habilitado':sesionUsuarioActual?'En revisión':'Prueba';
    }

    const syncText = document.getElementById('sync-status-text');
    if (syncText) {
      const pendientes = Array.isArray(estado.colaOffline) ? estado.colaOffline.length : 0;
      syncText.textContent = !navigator.onLine
        ? pendientes > 0
          ? `Sin red (${pendientes})`
          : 'Sin red'
        : pendientes > 0
          ? `Guardando (${pendientes})`
          : sesionUsuarioActual
            ? 'Guardado'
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
    setTxt('perfil-progreso-badge', `Perfil ${(estado.perfil_encuesta && estado.perfil_encuesta.porcentaje) || 0}%`);

    const estWa =
      estado.conexiones &&
      estado.conexiones.meta_whatsapp &&
      estado.conexiones.meta_whatsapp.estado === 'conectado'
        ? 'WhatsApp activo'
        : estado.estado_activacion === 'pendiente_activacion'
          ? `WhatsApp en activación (${estado.telefono_solicitado})`
          : 'WhatsApp pendiente por conectar';
    const sufijoKatu = estado.proyecto_edt_id ? ` · Proyecto KATU: ${estado.proyecto_edt_id}` : '';
    setTxt(
      'resumen-capacidades-texto',
      `Tipo: ${MODO_LABELS[estado.modo_operativo] || 'Tienda'} · ${estWa}${sufijoKatu}.`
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
    setTxt('kpi-gestiones-label', labelDock3);
    setTxt('heading-preordenes', usaPreordenes ? 'Pedidos entrantes' : `${labelDock3} registradas`);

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
          empty.textContent = 'Aquí aparecerán los pedidos que tome tu asistente por WhatsApp.';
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
            tag.textContent = po.estado === 'confirmada' ? 'Confirmado' : 'Pendiente';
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
                mostrarToast(`Pedido ${po.preordenId} confirmado.`);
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
          empty.textContent = 'Aquí aparecerán las citas y gestiones confirmadas por WhatsApp.';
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
    setTxt('handoff-count', `${pausadas} atendidos por ti`);

    if (convContainer) {
      convContainer.textContent = '';
      if (convPropias.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'row-meta';
        empty.textContent = 'Cuando tus clientes te escriban por WhatsApp verás sus chats aquí.';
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
          tag.textContent = conv.handoff_activo ? 'Atiendes tú' : 'Asistente activo';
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
          btnHandoff.textContent = conv.handoff_activo ? 'Devolver al asistente' : 'Atender yo';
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
                ? `Asistente pausado para ${conv.nombre_cliente}. Puedes responderle directo.`
                : `El asistente volvió a atender a ${conv.nombre_cliente}.`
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
    renderizarAnalyticsYDemo(estado);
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
        texto.textContent = 'Responde las 12 preguntas rápidas y aprueba cómo le hablará tu asistente a tus clientes.';
      } else if (resumen.estado === 'completada') {
        texto.textContent = `Todas revisadas (${resumen.aprobadas} aprobadas, ${resumen.personalizadas} personalizadas).`;
      } else {
        texto.textContent = `Llevas ${resumen.revisadas} de ${resumen.total} respuestas revisadas (${resumen.porcentaje}%).`;
      }
    }
    if (btn) {
      btn.textContent =
        resumen.total === 0
          ? 'Empezar ahora'
          : resumen.estado === 'completada'
            ? 'Ver mis respuestas'
            : 'Continuar revisión';
    }
  }

  const MOTIVOS_HUMANO_LABELS = {
    pago: 'Verificación de pagos o comprobantes',
    cambios: 'Cambios, reagendamientos o cancelaciones',
    reclamo: 'Quejas o reclamos',
    humano: 'Solicitud directa de persona',
    adjunto: 'Adjuntos (audios, fotos o PDF)',
    duda: 'Consultas sin respuesta clara (duda)',
    sin_coincidencia: 'Preguntas nuevas sin plantilla',
    sin_saludo: 'Saludo sin plantilla aprobada',
    cuota: 'Límite mensual alcanzado',
    failed: 'Envíos rechazados por Meta',
    revision: 'Revisión manual preventiva',
  };

  let demoTimerId = null;

  function interpolarTextoDemo(texto, vars) {
    return String(texto || '').replace(/\{\{\s*([\w.-]+)\s*\}\}/g, function (_, k) {
      return vars && vars[k] ? String(vars[k]) : '';
    }).replace(/\s{2,}/g, ' ').trim();
  }

  function detenerDemoGuiada() {
    if (demoTimerId) {
      window.clearTimeout(demoTimerId);
      demoTimerId = null;
    }
    const btnPlay = document.getElementById('btn-demo-play');
    const btnStop = document.getElementById('btn-demo-stop');
    if (btnPlay) btnPlay.hidden = false;
    if (btnStop) btnStop.hidden = true;
  }

  function ejecutarDemoGuiada(estado) {
    detenerDemoGuiada();
    const stage = document.getElementById('demo-stage');
    const feed = document.getElementById('demo-chat-feed');
    const titleEl = document.getElementById('demo-stage-title');
    const stepEl = document.getElementById('demo-stage-step');
    const btnPlay = document.getElementById('btn-demo-play');
    const btnStop = document.getElementById('btn-demo-stop');
    if (!stage || !feed) return;

    const pbs = (Array.isArray(estado.playbooks) ? estado.playbooks : []).filter(function (p) {
      return p && p.activa !== false && p.texto;
    });
    if (!pbs.length) {
      mostrarToast('Primero carga un respaldo JSON o crea tus respuestas.');
      return;
    }

    // Elegir hasta 5 turnos representativos del perfil cargado
    const muestra = [];
    const saludo = pbs.find(function (p) { return p.id === 'pb_saludo'; });
    if (saludo) muestra.push(saludo);
    pbs.forEach(function (p) {
      if (muestra.length >= 5) return;
      if (p.id === 'pb_saludo' || p.id === 'pb_gracias_cierre') return;
      muestra.push(p);
    });
    const cierre = pbs.find(function (p) { return p.id === 'pb_gracias_cierre'; });
    if (cierre && muestra.length < 5) muestra.push(cierre);

    const vars = estado.variables_negocio || {};
    const nombreNeg = vars.nombre_negocio || 'Tu negocio';
    if (titleEl) titleEl.textContent = 'Demo en vivo · ' + nombreNeg;
    stage.hidden = false;
    feed.replaceChildren();
    if (btnPlay) btnPlay.hidden = true;
    if (btnStop) btnStop.hidden = false;

    let idx = 0;
    function siguienteTurno() {
      if (idx >= muestra.length) {
        detenerDemoGuiada();
        if (stepEl) stepEl.textContent = 'Demo completa (' + muestra.length + '/' + muestra.length + ')';
        return;
      }
      const pb = muestra[idx];
      idx += 1;
      if (stepEl) stepEl.textContent = idx + ' / ' + muestra.length;

      const pregunta = pb.ejemplo_cliente || (Array.isArray(pb.disparadores) && pb.disparadores[0]) || pb.titulo || 'Hola';
      const cliMsg = document.createElement('div');
      cliMsg.className = 'demo-bubble demo-bubble-in';
      cliMsg.textContent = pregunta;
      feed.appendChild(cliMsg);
      feed.scrollTop = feed.scrollHeight;

      demoTimerId = window.setTimeout(function () {
        const partes = [pb.encabezado_opc, pb.texto, pb.cierre_opc]
          .map(function (t) { return interpolarTextoDemo(t, vars); })
          .filter(Boolean);
        const botMsg = document.createElement('div');
        botMsg.className = 'demo-bubble demo-bubble-out';
        const pTxt = document.createElement('p');
        pTxt.textContent = partes.join(' ');
        const meta = document.createElement('small');
        const capaTxt = pb.dispara_handoff ? 'Paso a humano' : 'Capa 0 · $0 tokens';
        meta.textContent = capaTxt + (pb.etiqueta_cierre ? ' · ' + pb.etiqueta_cierre : '');
        botMsg.appendChild(pTxt);
        botMsg.appendChild(meta);
        feed.appendChild(botMsg);
        feed.scrollTop = feed.scrollHeight;

        demoTimerId = window.setTimeout(siguienteTurno, 1700);
      }, 850);
    }

    siguienteTurno();
  }

  function renderizarAnalyticsYDemo(estado) {
    const st = estado.stats || {};
    const setTxt = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const turnos = Number(st.turnos_total || 0);
    const cierresTotal = Number(st.cierres_total || 0);
    const fueraHorario = Number(st.fuera_horario_total || 0);
    setTxt('stats-turnos-total', String(turnos));
    setTxt('stats-cierres-total', String(cierresTotal));
    setTxt('stats-fuera-horario', String(fueraHorario));
    if (st.nicho) {
      setTxt('stats-nicho-badge', String(st.nicho).replace(/_/g, ' ') + ' · 0 PII');
    }

    const resumenEl = document.getElementById('stats-resumen-texto');
    if (resumenEl) {
      resumenEl.textContent =
        turnos > 0
          ? `${turnos} atenciones medidas este mes · ${fueraHorario} fuera de horario rescatadas sin almacenar chats privados.`
          : 'Aún sin tráfico real este mes. Cada respuesta automática y cada cierre manual sumarán aquí a $0 tokens.';
    }

    // Etiquetas de cierre
    const chipsHost = document.getElementById('stats-cierres-chips');
    if (chipsHost) {
      chipsHost.replaceChildren();
      const cierresMap = st.cierres && typeof st.cierres === 'object' ? st.cierres : {};
      const entries = Object.entries(cierresMap).sort(function (a, b) { return Number(b[1]) - Number(a[1]); });
      if (!entries.length) {
        const empty = document.createElement('span');
        empty.className = 'row-meta';
        empty.textContent = 'Sin logros cerrados todavía (@Pedido, @Confirma, @Consulta...).';
        chipsHost.appendChild(empty);
      } else {
        entries.forEach(function (pair) {
          const chip = document.createElement('span');
          chip.className = 'stats-chip';
          chip.textContent = '@' + pair[0] + ' · ' + pair[1];
          chipsHost.appendChild(chip);
        });
      }
    }

    // Mapa de titulos de playbooks
    const pbTitles = {};
    (Array.isArray(estado.playbooks) ? estado.playbooks : []).forEach(function (p) {
      if (p && p.id) pbTitles[p.id] = p.titulo || p.id;
    });

    // Top botones disparados
    const topHost = document.getElementById('stats-top-botones');
    if (topHost) {
      topHost.replaceChildren();
      const botMap = st.botones && typeof st.botones === 'object' ? st.botones : {};
      const topEntries = Object.entries(botMap)
        .sort(function (a, b) { return Number(b[1]) - Number(a[1]); })
        .slice(0, 5);
      if (!topEntries.length) {
        const p = document.createElement('p');
        p.className = 'row-meta';
        p.textContent = 'Aquí verás qué respuestas automáticas presionan más tus clientes.';
        topHost.appendChild(p);
      } else {
        topEntries.forEach(function (pair) {
          const row = document.createElement('div');
          row.className = 'stats-row';
          const nm = document.createElement('span');
          nm.textContent = pbTitles[pair[0]] || pair[0];
          const cnt = document.createElement('strong');
          cnt.textContent = pair[1] + 'x';
          row.appendChild(nm);
          row.appendChild(cnt);
          topHost.appendChild(row);
        });
      }
    }

    // Calibrador de huecos (motivos humano)
    const huecosHost = document.getElementById('stats-huecos-list');
    if (huecosHost) {
      huecosHost.replaceChildren();
      const motMap = st.motivos_humano && typeof st.motivos_humano === 'object' ? st.motivos_humano : {};
      const motEntries = Object.entries(motMap)
        .sort(function (a, b) { return Number(b[1]) - Number(a[1]); })
        .slice(0, 4);
      if (!motEntries.length) {
        const p = document.createElement('p');
        p.className = 'row-meta';
        p.textContent = 'Sin derivaciones pendientes por calibrar.';
        huecosHost.appendChild(p);
      } else {
        motEntries.forEach(function (pair) {
          const row = document.createElement('div');
          row.className = 'stats-row stats-row-warn';
          const nm = document.createElement('span');
          nm.textContent = MOTIVOS_HUMANO_LABELS[pair[0]] || pair[0];
          const cnt = document.createElement('strong');
          cnt.textContent = pair[1] + ' veces';
          row.appendChild(nm);
          row.appendChild(cnt);
          huecosHost.appendChild(row);
        });
      }
    }

    // Badge y enlaces del ecosistema GEOKATU
    const totalPbs = Array.isArray(estado.playbooks) ? estado.playbooks.length : 0;
    setTxt('demo-playbooks-badge', totalPbs + (totalPbs === 1 ? ' respuesta' : ' respuestas'));
    const cid = encodeURIComponent(estado.comercioId || '');
    const linkCat = document.getElementById('eco-link-catalogo');
    if (linkCat && cid && estado.comercioId !== 'demo_comercio_local') {
      linkCat.setAttribute('href', '/negocio.html?id=' + cid);
    }
    const linkEdt = document.getElementById('eco-link-edt');
    if (linkEdt && estado.proyecto_edt_id) {
      linkEdt.setAttribute('href', '/edt.html?spaceId=' + encodeURIComponent(estado.proyecto_edt_id));
    }
  }

  function inicializar() {
    const estado = cargarEstado(resolverComercioAutenticado());
    renderizar(estado);
    const prefInicio = resolverPreferenciaLanding();
    if (prefInicio && prefInicio.desdeUrl) {
      const etiquetaRubro = prefInicio.negocio || prefInicio.categoria;
      if (etiquetaRubro) {
        mostrarToast('Perfil precargado: ' + etiquetaRubro + '.');
      }
    }
    cargarConfigGlobalSoporte();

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

    document.querySelectorAll('[data-google-login]').forEach(function (btn) {
      btn.addEventListener('click', iniciarSesionConGoogle);
    });

    const btnLogout = document.getElementById('btn-cerrar-sesion');
    if (btnLogout) {
      btnLogout.addEventListener('click', function () {
        cerrarSesionGoogle(estado);
      });
    }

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

    const btnIrWaHome = document.getElementById('btn-ir-whatsapp-home');
    if (btnIrWaHome) {
      btnIrWaHome.addEventListener('click', function () {
        activarPestana('conexiones');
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

    // Nivel 4: Solicitud de Activación Asistida por número de WhatsApp
    const formActivarWa = document.getElementById('form-activar-whatsapp');
    if (formActivarWa) {
      formActivarWa.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        if (!sesionUsuarioActual && estado.comercioId === 'demo_comercio_local') {
          mostrarToast('Primero pulsa "Entrar con Google" para guardar tu número.');
          return;
        }
        const inputTel = document.getElementById('input-wa-telefono-solicitud');
        const telNorm = normalizarTelefono(inputTel ? inputTel.value : '');
        if (!telNorm) {
          mostrarToast('Escribe un número válido con indicativo (ej. +57 300 123 4567).');
          return;
        }
        const btn = document.getElementById('btn-solicitar-activacion');
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Guardando...';
        }
        try {
          estado.telefono_solicitado = telNorm;
          if (estado.estado_activacion !== 'activo') {
            estado.estado_activacion = 'pendiente_activacion';
          }
          estado.activacion_solicitada_en_ms = Date.now();
          guardarEstado(estado);
          const ok = await persistirTenantEnFirestore(estado);
          if (!ok) {
            estado.colaOffline.push({ tipo: 'sync_tenant', ts: Date.now() });
            guardarEstado(estado);
          }
          renderizar(estado);
          mostrarToast('Continúa con Meta.');
        } finally {
          if (btn) {
            btn.disabled = false;
            renderizarActivacionFacil(estado);
          }
        }
      });
    }

    const btnSoporteAct = document.getElementById('btn-soporte-activacion');
    if (btnSoporteAct) {
      btnSoporteAct.addEventListener('click', function () {
        const negocio = (estado.variables_negocio && estado.variables_negocio.nombre_negocio) || 'Mi Negocio';
        const resumen =
          'Hola, solicito activar mi asistente KATU WhatsApp. Negocio: ' +
          negocio +
          ' | Número: ' +
          (estado.telefono_solicitado || 'Sin número') +
          ' | ID: ' +
          estado.comercioId;
        const telSoporte =
          numeroSoporteGlobal ||
          (typeof window.GEOKATU_SOPORTE_WA === 'string'
            ? window.GEOKATU_SOPORTE_WA.replace(/[^\d]/g, '')
            : '');
        if (telSoporte.length >= 10) {
          const waUrl = 'https://wa.me/' + telSoporte + '?text=' + encodeURIComponent(resumen);
          window.open(waUrl, '_blank', 'noopener');
          return;
        }
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard
            .writeText(resumen)
            .then(function () {
              mostrarToast('Datos de activación copiados. Envíalos a tu asesor de soporte.');
            })
            .catch(function () {
              mostrarToast('Solicitud registrada en tu cuenta. Te contactaremos pronto.');
            });
        } else {
          mostrarToast('Solicitud registrada en tu cuenta. Te contactaremos pronto.');
        }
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
        mostrarToast(estado.activo ? 'Asistente encendido.' : 'Asistente en pausa.');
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
        mostrarToast(`Tipo actualizado a ${MODO_LABELS[estado.modo_operativo] || estado.modo_operativo}.`);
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
        a.download = `katu_whatsapp_respaldo_${estado.comercioId}.json`;
        a.click();
        window.setTimeout(function () {
          URL.revokeObjectURL(url);
        }, 1000);
        mostrarToast('Respaldo descargado (sin claves privadas).');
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
            mostrarToast('Respaldo cargado correctamente.');
          } catch (_) {
            mostrarToast('El archivo seleccionado no es un respaldo válido.');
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
        mostrarToast('Chat de prueba limpio.');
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
        mostrarToast('Cambios guardados.');
      });
    }

    const btnVincularEdt = document.getElementById('btn-vincular-edt');
    if (btnVincularEdt) {
      btnVincularEdt.addEventListener('click', function () {
        const inp = document.getElementById('input-proyecto-edt-id');
        const val = inp ? inp.value.trim() : '';
        if (val && !/^[A-Za-z0-9_-]{2,80}$/.test(val)) {
          mostrarToast('Código de proyecto KATU inválido.');
          return;
        }
        estado.proyecto_edt_id = val || null;
        guardarEstado(estado);
        programarGuardadoTenantRemoto(estado);
        renderizar(estado);
        mostrarToast(val ? `Conectado al proyecto KATU ${val}.` : 'Modo independiente activado.');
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
              mostrarToast('URL del webhook copiada.');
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

    const btnDemoPlay = document.getElementById('btn-demo-play');
    if (btnDemoPlay) {
      btnDemoPlay.addEventListener('click', function () {
        ejecutarDemoGuiada(estado);
      });
    }
    const btnDemoStop = document.getElementById('btn-demo-stop');
    if (btnDemoStop) {
      btnDemoStop.addEventListener('click', detenerDemoGuiada);
    }
    const btnCalibrar = document.getElementById('btn-stats-calibrar');
    if (btnCalibrar) {
      btnCalibrar.addEventListener('click', function () {
        activarPestana('cerebro');
        activarSubtab('playbooks');
      });
    }

    window.addEventListener('online', function () {
      renderizar(estado);
      vaciarColaOffline(estado);
    });
    window.addEventListener('offline', function () {
      renderizar(estado);
    });

    // __WACMV_AGENT_ADAPTER_V1__ · Control JSON directo de WhatsApp CMV (0 DOM, 0 secretos)
    (function registrarWaCmvEnBus() {
      function resumirTenant() {
        var pbs = Array.isArray(estado.playbooks) ? estado.playbooks : [];
        var aprobados = 0;
        var descartados = 0;
        for (var i = 0; i < pbs.length; i++) {
          if (pbs[i] && pbs[i].estado === 'aprobada') aprobados++;
          else if (pbs[i] && pbs[i].estado === 'descartada') descartados++;
        }
        return {
          comercioId: String(estado.comercioId || ''),
          modoOperativo: estado.modo_operativo || estado.modoOperativo || null,
          tono: estado.tono || null,
          totalPlaybooks: pbs.length,
          aprobados: aprobados,
          descartados: descartados,
          pendientes: Math.max(0, pbs.length - aprobados - descartados),
          conversaciones: Array.isArray(estado.conversaciones) ? estado.conversaciones.length : 0,
          preordenes: Array.isArray(estado.preordenes) ? estado.preordenes.length : 0,
          online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true
        };
      }
      function conectar(bus) {
        if (!bus || typeof bus.registerModule !== 'function') return;
        bus.registerModule('wa_cmv', {
          version: '1.1',
          descripcion: 'Operacion JSON viva de WhatsApp 24/7: estado, configuracion sin secretos, playbooks en lote y simulador.',
          flagsRecomendados: ['WA', 'ACTUALIZAR', 'APROBAR', 'RECHAZAR', 'SIMULAR', 'AUDITAR', 'VERIFICADO'],
          opsMeta: {
            'tenant.estado': { datos: 'ninguno', salida: 'Resumen operativo del comercio sin credenciales' },
            'tenant.configurar': { datos: '{ modoOperativo?, tono? }', salida: 'Actualiza parametros operativos y sincroniza' },
            'playbook.listar': { datos: '{ estadoFiltro? }', salida: 'Lista compacta de respuestas del asistente' },
            'playbook.aprobar_lote': { datos: '{ ids: string[], accion?: "aprobada"|"descartada" }', salida: 'Aprueba o descarta lote en 1 solo JSON' },
            'playbook.upsert': { datos: '{ id?, titulo?, pregunta, respuesta, estado? }', salida: 'Crea o edita una respuesta del asistente' },
            'vista.navegar': { datos: '{ pestana, subtab? }', salida: 'Cambia pestana/subtab interna' },
            'simulador.probar': { datos: '{ mensaje }', salida: 'Envia prueba al endpoint /api/wa/simular' }
          },
          state: resumirTenant,
          handlers: {
            'tenant.estado': function () {
              return { ok: true, resumen: resumirTenant(), flags: ['WA', 'AUDITAR', 'VERIFICADO'] };
            },
            'tenant.configurar': function (datos) {
              var antes = {
                modoOperativo: estado.modo_operativo || estado.modoOperativo || null,
                tono: estado.tono || null
              };
              if (datos && typeof datos.modoOperativo === 'string' && datos.modoOperativo.trim()) {
                estado.modo_operativo = datos.modoOperativo.trim().slice(0, 32);
                estado.modoOperativo = estado.modo_operativo;
              }
              if (datos && typeof datos.tono === 'string' && datos.tono.trim()) {
                estado.tono = datos.tono.trim().slice(0, 32);
              }
              var despues = {
                modoOperativo: estado.modo_operativo || estado.modoOperativo || null,
                tono: estado.tono || null
              };
              guardarEstado(estado);
              if (typeof programarGuardadoTenantRemoto === 'function') programarGuardadoTenantRemoto(estado);
              renderizar(estado);
              return { ok: true, antes: antes, despues: despues, resumen: despues, flags: ['WA', 'ACTUALIZAR', 'AUTO_AGENTE'] };
            },
            'playbook.listar': function (datos) {
              var filtro = datos && datos.estadoFiltro ? String(datos.estadoFiltro) : '';
              var pbs = Array.isArray(estado.playbooks) ? estado.playbooks : [];
              var out = [];
              for (var i = 0; i < pbs.length; i++) {
                var item = pbs[i];
                if (!item) continue;
                if (filtro && item.estado !== filtro) continue;
                out.push({
                  id: item.id || ('pb_' + i),
                  titulo: String(item.titulo || item.categoria || '').slice(0, 80),
                  pregunta: String(item.pregunta || item.disparador || '').slice(0, 140),
                  respuesta: String(item.respuesta || '').slice(0, 220),
                  estado: item.estado || 'pendiente'
                });
              }
              return { ok: true, resumen: { total: out.length, items: out }, flags: ['WA', 'AUDITAR', 'VERIFICADO'] };
            },
            'playbook.aprobar_lote': function (datos) {
              var ids = Array.isArray(datos && datos.ids) ? datos.ids.map(String) : [];
              var accion = datos && datos.accion === 'descartada' ? 'descartada' : 'aprobada';
              if (!ids.length) return { ok: false, resumen: { error: 'IDS_REQUERIDOS' } };
              var pbs = Array.isArray(estado.playbooks) ? estado.playbooks : [];
              var setIds = Object.create(null);
              for (var i = 0; i < ids.length; i++) setIds[ids[i]] = true;
              var antesResumen = resumirTenant();
              var modificados = [];
              for (var j = 0; j < pbs.length; j++) {
                if (pbs[j] && setIds[String(pbs[j].id)]) {
                  pbs[j].estado = accion;
                  modificados.push(String(pbs[j].id));
                }
              }
              guardarEstado(estado);
              if (typeof programarGuardadoTenantRemoto === 'function') programarGuardadoTenantRemoto(estado);
              renderizar(estado);
              var despuesResumen = resumirTenant();
              return {
                ok: true,
                antes: { aprobados: antesResumen.aprobados, descartados: antesResumen.descartados },
                despues: { aprobados: despuesResumen.aprobados, descartados: despuesResumen.descartados },
                resumen: { accion: accion, modificados: modificados.length, ids: modificados },
                flags: ['WA', accion === 'aprobada' ? 'APROBAR' : 'RECHAZAR', 'AUTO_AGENTE', 'VERIFICADO']
              };
            },
            'playbook.upsert': function (datos) {
              var pregunta = String((datos && datos.pregunta) || '').trim().slice(0, 240);
              var respuesta = String((datos && datos.respuesta) || '').trim().slice(0, 600);
              if (!pregunta || !respuesta) return { ok: false, resumen: { error: 'PREGUNTA_Y_RESPUESTA_REQUERIDAS' } };
              estado.playbooks = Array.isArray(estado.playbooks) ? estado.playbooks : [];
              var id = String((datos && datos.id) || ('pb_' + Date.now())).slice(0, 64);
              var existente = null;
              for (var i = 0; i < estado.playbooks.length; i++) {
                if (estado.playbooks[i] && String(estado.playbooks[i].id) === id) {
                  existente = estado.playbooks[i];
                  break;
                }
              }
              var antes = existente ? { id: existente.id, estado: existente.estado || 'pendiente' } : { id: null };
              if (existente) {
                existente.pregunta = pregunta;
                existente.respuesta = respuesta;
                if (datos && datos.titulo) existente.titulo = String(datos.titulo).slice(0, 80);
                if (datos && datos.estado) existente.estado = String(datos.estado).slice(0, 24);
              } else {
                estado.playbooks.push({
                  id: id,
                  titulo: String((datos && datos.titulo) || 'Respuesta JSON').slice(0, 80),
                  pregunta: pregunta,
                  respuesta: respuesta,
                  estado: String((datos && datos.estado) || 'pendiente').slice(0, 24)
                });
              }
              guardarEstado(estado);
              if (typeof programarGuardadoTenantRemoto === 'function') programarGuardadoTenantRemoto(estado);
              renderizar(estado);
              return {
                ok: true,
                antes: antes,
                despues: { id: id, estado: String((datos && datos.estado) || (existente && existente.estado) || 'pendiente') },
                resumen: { id: id, creado: !existente },
                flags: ['WA', existente ? 'ACTUALIZAR' : 'CREAR', 'AUTO_AGENTE']
              };
            },
            'vista.navegar': function (datos) {
              var pestana = String((datos && datos.pestana) || 'estado');
              if (typeof activarPestana === 'function') activarPestana(pestana);
              if (datos && datos.subtab && typeof activarSubtab === 'function') activarSubtab(String(datos.subtab));
              return { ok: true, resumen: { pestana: pestana, subtab: (datos && datos.subtab) || null }, flags: ['WA', 'AUTO_AGENTE'] };
            },
            'simulador.probar': async function (datos) {
              var texto = String((datos && datos.mensaje) || '').trim().slice(0, 500);
              if (!texto) return { ok: false, resumen: { error: 'MENSAJE_REQUERIDO' } };
              if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                return { ok: false, resumen: { error: 'SIN_CONEXION_PARA_SIMULADOR' } };
              }
              var token = '';
              try {
                if (typeof obtenerIdToken === 'function') token = await obtenerIdToken();
              } catch {
                token = '';
              }
              var headers = { 'Content-Type': 'application/json' };
              if (token) headers.Authorization = 'Bearer ' + token;
              var res = await window.fetch('/api/wa/simular', {
                method: 'POST',
                headers: headers,
                body: JSON.stringify({ comercioId: String(estado.comercioId || ''), mensaje: texto })
              });
              var body = await res.json().catch(function () { return {}; });
              return {
                ok: res.ok,
                resumen: { status: res.status, respuesta: body },
                flags: ['WA', 'SIMULAR', 'NUBE', 'AUTO_AGENTE']
              };
            }
          }
        });
      }
      if (window.GEOKATU_AGENT) conectar(window.GEOKATU_AGENT);
      else {
        window.__GEOKATU_AGENT_QUEUE__ = window.__GEOKATU_AGENT_QUEUE__ || [];
        window.__GEOKATU_AGENT_QUEUE__.push(conectar);
      }
    })();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();


// SA-10: hidratar contexto KATU en demo/local para que el header muestre el negocio recien configurado
(function () {
  function aplicarContextoKatuAlHeader() {
    try {
      var raw = localStorage.getItem('geokatu.katu.contexto.v1');
      if (!raw) return;
      var ctx = JSON.parse(raw);
      if (!ctx || !ctx.nombre || ctx.nombre === 'Mi Negocio') return;
      var titleEl = document.querySelector('#hdr-negocio, #negocio-nombre, .topbar-title, [data-negocio-titulo]');
      if (titleEl && /mi negocio|mi asistente/i.test(titleEl.textContent || '')) {
        titleEl.textContent = ctx.nombre + (ctx.nicho ? ' · ' + ctx.nicho : '');
      }
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      var node;
      while ((node = walker.nextNode())) {
        if (/MI Negocio/i.test(node.nodeValue || '')) {
          node.nodeValue = node.nodeValue.replace(/MI Negocio/gi, ctx.nombre);
        }
      }
    } catch {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      aplicarContextoKatuAlHeader();
      setTimeout(aplicarContextoKatuAlHeader, 500);
      setTimeout(aplicarContextoKatuAlHeader, 1400);
    });
  } else {
    aplicarContextoKatuAlHeader();
    setTimeout(aplicarContextoKatuAlHeader, 500);
  }
  window.addEventListener('message', function (ev) {
    if (ev.origin === window.location.origin && ev.data && ev.data.type && ev.data.type.indexOf('geokatu:') === 0) {
      setTimeout(aplicarContextoKatuAlHeader, 120);
    }
  });
})();
