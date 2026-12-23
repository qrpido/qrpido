(function () {
  'use strict';

  const VAULT_ITEMS = ['gemini_ia', 'meta_whatsapp', 'meta_firma', 'webhook_token'];
  const WEBHOOK_DIRECTO_GEN2 = 'https://wawebhook-ue4kncjvcq-uc.a.run.app';
  const MODO_LABELS = {
    comercio_ventas: 'Tienda',
    soporte_campana: 'Soporte',
    servicios_citas: 'Citas',
    atencion_general: 'General',
  };
  const PRESETS_LIMITES = {
    piloto: { conversaciones_24h_mes: 500, tokens_mes: 1500000 },
    base: { conversaciones_24h_mes: 1500, tokens_mes: 5000000 },
    pro: { conversaciones_24h_mes: 3500, tokens_mes: 12000000 },
  };

  const state = {
    user: null,
    isSuperAdmin: false,
    filtro: 'todos',
    busqueda: '',
    clientes: [],
    telemetria: [],
    mercado: [],
    clienteActivo: null,
    configGlobal: {
      wa_soporte_numero: '',
      wa_msg_codigo:
        'Hola, te escribimos de soporte KATU para activar tu asistente en {{telefono}}. Abre WhatsApp en KATU y pulsa Conectar con Meta. Verifica tu línea únicamente en Meta.',
      wa_modelo_ia_default: 'off',
      wa_trm_cop: 4100,
      wa_limite_conv_default: 1500,
      wa_limite_tokens_default: 5000000,
    },
  };

  function db() {
    return window.firebase && typeof window.firebase.firestore === 'function'
      ? window.firebase.firestore()
      : null;
  }

  function auth() {
    return window.firebase && typeof window.firebase.auth === 'function'
      ? window.firebase.auth()
      : null;
  }

  function periodoActual() {
    const d = new Date(Date.now()-18000000);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0');
  }

  function mostrarToast(msg) {
    const reg = document.getElementById('toast-region');
    if (!reg) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    reg.appendChild(el);
    window.setTimeout(function () {
      el.remove();
    }, 3400);
  }

  function setTxt(id, val) {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  }

  function activarTab(tabId) {
    document.querySelectorAll('#admin-dock .dock-btn').forEach(function (btn) {
      const act = btn.getAttribute('data-tab') === tabId;
      btn.classList.toggle('is-active', act);
      if (act) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    ['clientes', 'consumo', 'global'].forEach(function (id) {
      const v = document.getElementById('view-' + id);
      if (v) v.classList.toggle('is-active', id === tabId);
    });
  }

  function mostrarPuerta(titulo, desc, mostrarLogout) {
    const gate = document.getElementById('view-admin-gate');
    const dock = document.getElementById('admin-dock');
    if (gate) gate.classList.add('is-active');
    if (dock) dock.hidden = true;
    ['clientes', 'consumo', 'global'].forEach(function (id) {
      const v = document.getElementById('view-' + id);
      if (v) v.classList.remove('is-active');
    });
    setTxt('gate-title', titulo);
    setTxt('gate-desc', desc);
    setTxt('admin-role-badge', 'Bloqueado');
    const btnOut = document.getElementById('btn-admin-gate-logout');
    if (btnOut) btnOut.hidden = !mostrarLogout;
  }

  function mostrarConsola() {
    const gate = document.getElementById('view-admin-gate');
    const dock = document.getElementById('admin-dock');
    if (gate) gate.classList.remove('is-active');
    if (dock) dock.hidden = false;
    setTxt('admin-role-badge', 'SuperAdmin');
    setTxt('admin-email-label', (state.user && state.user.email) || 'SuperAdmin');
    activarTab('clientes');
  }

  async function verificarRolSuperAdmin(user) {
    const fs = db();
    if (!fs || !user) return false;
    try {
      const snap = await fs.collection('Usuarios_Admin').doc(user.uid).get();
      if (!snap.exists) return false;
      const d = snap.data() || {};
      return d.rol === 'superadmin';
    } catch (_) {
      return false;
    }
  }

  async function loginGoogle() {
    const a = auth();
    if (!a) return;
    const provider = new window.firebase.auth.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      await a.signInWithPopup(provider);
    } catch (err) {
      const code = (err && err.code) || '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        await a.signInWithRedirect(provider);
      } else if (code !== 'auth/popup-closed-by-user') {
        mostrarToast('No se pudo iniciar sesión.');
      }
    }
  }

  async function logoutGoogle() {
    const a = auth();
    if (!a) return;
    await a.signOut();
    mostrarToast('Sesión cerrada.');
  }

  async function cargarTodo() {
    const fs = db();
    if (!fs || !state.isSuperAdmin) return;

    // 1. Sistema/Configuracion
    try {
      const cfgSnap = await fs.collection('Sistema').doc('Configuracion').get();
      if (cfgSnap.exists) {
        const d = cfgSnap.data() || {};
        state.configGlobal = Object.assign({}, state.configGlobal, {
          wa_soporte_numero: String(d.wa_soporte_numero || ''),
          wa_msg_codigo: String(/c[oó]digo|d[ií]gitos/i.test(d.wa_msg_codigo||'') ? state.configGlobal.wa_msg_codigo : d.wa_msg_codigo || state.configGlobal.wa_msg_codigo),
          wa_modelo_ia_default: String(d.wa_modelo_ia_default || 'off'),
          wa_trm_cop: Number(d.wa_trm_cop || 4100),
          wa_limite_conv_default: Number(d.wa_limite_conv_default || 1500),
          wa_limite_tokens_default: Number(d.wa_limite_tokens_default || 5000000),
        });
      }
    } catch (_) {}

    // 2. wa_tenants
    try {
      const snap = await fs.collection('wa_tenants').limit(200).get();
      const lista = [];
      snap.forEach(function (doc) {
        const d = doc.data() || {};
        const estAct = d.phone_number_id
          ? 'activo'
          : d.estado_activacion || 'no_iniciado';
        lista.push({
          docId: doc.id,
          comercioId: d.comercioId || doc.id,
          nombre:
            (d.variables_negocio && d.variables_negocio.nombre_negocio) ||
            (d.perfil_encuesta && d.perfil_encuesta.respuestas && d.perfil_encuesta.respuestas.nombre_negocio) ||
            doc.id,
          telefono_solicitado: d.telefono_solicitado || '',
          phone_number_id: d.phone_number_id || '',
          modo_operativo: d.modo_operativo || 'comercio_ventas',
          estado_activacion: estAct,
          activo: d.activo !== false,
          proyecto_edt_id: d.proyecto_edt_id || '',
          playbooks_count: Array.isArray(d.playbooks) ? d.playbooks.length : 0,
          auditoria_pct: (d.auditoria_playbooks && Number(d.auditoria_playbooks.porcentaje || 0)) || 0,
          ia:d.ia_habilitada===true,suspend:d.servicio_suspendido===true,limites: d.limites || {},
          actualizado_en_ms: Number(d.actualizado_en_ms || d.creado_en_ms || 0),
        });
      });
      lista.sort(function (a, b) {
        const pA = a.estado_activacion === 'pendiente_activacion' ? 1 : 0;
        const pB = b.estado_activacion === 'pendiente_activacion' ? 1 : 0;
        if (pA !== pB) return pB - pA;
        return b.actualizado_en_ms - a.actualizado_en_ms;
      });
      state.clientes = lista;
    } catch (_) {
      mostrarToast('No se pudo leer la lista de clientes.');
    }

    // 3. wa_telemetria_uso (mes actual)
    try {
      const per = periodoActual();
      const tSnap = await fs.collection('wa_telemetria_uso').where('periodo', '==', per).limit(200).get();
      const tel = [];
      tSnap.forEach(function (doc) {
        const d = doc.data() || {};
        tel.push({
          docId: doc.id,
          comercioId: d.comercioId || doc.id.split('__')[0],
          mensajes_entrantes: Number(d.mensajes_entrantes || 0),
          mensajes_salientes: Number(d.mensajes_salientes || 0),
          sesiones_ventana_24h: Number(d.sesiones_ventana_24h || 0),
          costo:Number(d.costo_micro_usd||0), tokens_totales_gemini: Number(d.tokens_ia ?? d.tokens_totales_gemini ?? 0),
          turnos_capa0_cero_tokens: Number(d.turnos_capa0_cero_tokens || 0),
          turnos_capa1_playbook: Number(d.turnos_capa1_playbook || 0),
          turnos_capa2_ia: Number(d.turnos_capa2_ia || 0),
          tokens_ahorrados_est: Number(d.tokens_ahorrados_est || 0),
        });
      });
      tel.sort(function (a, b) {
        return b.tokens_totales_gemini - a.tokens_totales_gemini;
      });
      state.telemetria = tel;
    } catch (_) {}

    // 4. wa11_mercado (inteligencia anonima por nicho del mes actual)
    try {
      const perM = periodoActual();
      const mSnap = await fs.collection('wa11_mercado').where('periodo', '==', perM).limit(50).get();
      const merc = [];
      mSnap.forEach(function (doc) {
        const d = doc.data() || {};
        merc.push({
          nicho: d.nicho || doc.id.split('_')[0] || 'general',
          turnos: Number(d.turnos_total || 0),
          fuera_horario: Number(d.fuera_horario_total || 0),
          cierres_total: Number(d.cierres_total || 0),
          capas: d.capas || {},
          botones: d.botones || {},
          motivos_humano: d.motivos_humano || {},
          cierres: d.cierres || {},
        });
      });
      merc.sort(function (a, b) {
        return b.turnos - a.turnos;
      });
      state.mercado = merc;
    } catch (_) {}

    renderizarTodo();
  }

  function renderizarClientes() {
    const total = state.clientes.length;
    const pendientes = state.clientes.filter(function (c) {
      return c.estado_activacion === 'pendiente_activacion';
    }).length;
    const activos = state.clientes.filter(function (c) {
      return c.estado_activacion === 'activo';
    }).length;

    setTxt('adm-kpi-total', String(total));
    setTxt('adm-kpi-pendientes', String(pendientes));
    setTxt('adm-kpi-activos', String(activos));

    const q = state.busqueda.toLowerCase();
    const filtrados = state.clientes.filter(function (c) {
      if (state.filtro === 'pendiente_activacion' && c.estado_activacion !== 'pendiente_activacion') return false;
      if (state.filtro === 'activo' && c.estado_activacion !== 'activo') return false;
      if (state.filtro === 'pausados' && c.activo !== false) return false;
      if (!q) return true;
      const hay = [c.nombre, c.comercioId, c.telefono_solicitado, c.proyecto_edt_id, c.modo_operativo]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const list = document.getElementById('admin-clientes-list');
    if (!list) return;
    list.textContent = '';

    if (filtrados.length === 0) {
      const p = document.createElement('p');
      p.className = 'row-meta';
      p.textContent = 'No hay clientes que coincidan con este filtro.';
      list.appendChild(p);
      return;
    }

    filtrados.forEach(function (cli) {
      const row = document.createElement('div');
      row.className = 'row-item admin-tenant-card';

      const main = document.createElement('div');
      main.className = 'row-main';

      const title = document.createElement('p');
      title.className = 'row-title';
      title.textContent = cli.nombre;

      const badgeEst = document.createElement('span');
      badgeEst.className =
        'status-tag ' +
        (cli.estado_activacion === 'activo'
          ? 'status-ok'
          : cli.estado_activacion === 'pendiente_activacion'
            ? 'status-warn'
            : 'status-info');
      badgeEst.textContent =
        cli.estado_activacion === 'activo'
          ? 'Activo'
          : cli.estado_activacion === 'pendiente_activacion'
            ? 'Pendiente Nivel 4'
            : 'Sin activar';
      title.appendChild(badgeEst);

      if (!cli.activo) {
        const pauseTag = document.createElement('span');
        pauseTag.className = 'status-tag status-warn';
        pauseTag.textContent = 'OFF';
        title.appendChild(pauseTag);
      }

      const meta = document.createElement('p');
      meta.className = 'row-meta';
      const telTxt = cli.telefono_solicitado || 'Sin teléfono';
      const modoTxt = MODO_LABELS[cli.modo_operativo] || cli.modo_operativo;
      const katTxt = cli.proyecto_edt_id ? ' · KATU: ' + cli.proyecto_edt_id : '';
      meta.textContent = `${telTxt} · ${modoTxt} · ${cli.playbooks_count} resp (${cli.auditoria_pct}%)${katTxt}`;

      main.appendChild(title);
      main.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'admin-row-actions';

      if (cli.telefono_solicitado) {
        const btnWa = document.createElement('button');
        btnWa.type = 'button';
        btnWa.className = 'btn-ghost btn-xs';
        btnWa.textContent = 'WhatsApp';
        btnWa.addEventListener('click', function () {
          abrirWhatsAppCliente(cli);
        });
        actions.appendChild(btnWa);
      }

      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'btn-primary btn-xs';
      btnEdit.textContent = 'Gestionar';
      btnEdit.addEventListener('click', function () {
        abrirSheetCliente(cli);
      });
      actions.appendChild(btnEdit);

      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  function abrirWhatsAppCliente(cli) {
    const num = String(cli.telefono_solicitado || '').replace(/[^\d]/g, '');
    if (num.length < 10) {
      mostrarToast('Este cliente no tiene un número válido registrado.');
      return;
    }
    const msg = String(state.configGlobal.wa_msg_codigo || '').replace(
      '{{telefono}}',
      cli.telefono_solicitado || num
    );
    window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  }

  function renderizarConsumo() {
    setTxt('adm-periodo-badge', periodoActual());
    let msgs = 0;
    let tokens = 0;
    let capa0 = 0;
    let turnos = 0;

    state.telemetria.forEach(function (t) {
      msgs += t.mensajes_entrantes + t.mensajes_salientes;
      tokens += t.tokens_totales_gemini;
      capa0 += t.turnos_capa0_cero_tokens;
      turnos += t.turnos_capa0_cero_tokens + t.turnos_capa1_playbook + t.turnos_capa2_ia;
    });

    const pct0 = turnos > 0 ? Math.round((capa0 / turnos) * 100) : 0;
    // Coste registrado por proveedor, en millonésimas de USD.
    const costoCop = Math.round(state.telemetria.reduce((v,t)=>v+t.costo,0)/1000000 * (state.configGlobal.wa_trm_cop || 4100));

    setTxt('adm-tel-msgs', msgs.toLocaleString('es-CO'));
    setTxt('adm-tel-tokens', tokens.toLocaleString('es-CO'));
    setTxt('adm-tel-capa0', pct0 + '%');
    setTxt('adm-tel-costo', '$' + costoCop.toLocaleString('es-CO'));
    setTxt('adm-tel-count', state.telemetria.length + ' registros');

    const list = document.getElementById('admin-telemetria-list');
    if (!list) return;
    list.textContent = '';
    if (state.telemetria.length === 0) {
      const p = document.createElement('p');
      p.className = 'row-meta';
      p.textContent = 'Sin tráfico registrado en este periodo todavía.';
      list.appendChild(p);
      return;
    }

    state.telemetria.forEach(function (t) {
      const cli = state.clientes.find(function (c) {
        return c.comercioId === t.comercioId;
      });
      const row = document.createElement('div');
      row.className = 'row-item';
      const main = document.createElement('div');
      main.className = 'row-main';
      const title = document.createElement('p');
      title.className = 'row-title';
      title.textContent = (cli && cli.nombre) || t.comercioId;
      const meta = document.createElement('p');
      meta.className = 'row-meta';
      const cCop = Math.round(t.costo/1000000 * (state.configGlobal.wa_trm_cop || 4100));
      meta.textContent = `Msgs: ${t.mensajes_entrantes}/${t.mensajes_salientes} · Sesiones: ${t.sesiones_ventana_24h} · Tokens: ${t.tokens_totales_gemini.toLocaleString('es-CO')} (~$${cCop} COP)`;
      main.appendChild(title);
      main.appendChild(meta);
      row.appendChild(main);
      list.appendChild(row);
    });
  }

  function renderizarConfigGlobal() {
    const c = state.configGlobal;
    const setVal = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.value = val == null ? '' : String(val);
    };
    setVal('cfg-soporte-wa', c.wa_soporte_numero);
    setVal('cfg-msg-codigo', c.wa_msg_codigo);
    // El modelo efectivo se carga desde el endpoint protegido del portal.
    setVal('cfg-trm', c.wa_trm_cop);
    setVal('cfg-lim-conv', c.wa_limite_conv_default);
    setVal('cfg-lim-tokens', c.wa_limite_tokens_default);
  }

  function renderizarMercado() {
    const list = document.getElementById('admin-mercado-list');
    setTxt('adm-mercado-count', state.mercado.length + (state.mercado.length === 1 ? ' nicho' : ' nichos'));
    if (!list) return;
    list.replaceChildren();
    if (!state.mercado.length) {
      const p = document.createElement('p');
      p.className = 'row-meta';
      p.textContent = 'Aún no hay huellas por nicho este mes.';
      list.appendChild(p);
      return;
    }
    state.mercado.forEach(function (m) {
      const row = document.createElement('div');
      row.className = 'list-row';
      const main = document.createElement('div');
      main.className = 'row-main';
      const title = document.createElement('strong');
      title.textContent = String(m.nicho).replace(/_/g, ' ').toUpperCase();
      const topBtn = Object.entries(m.botones || {}).sort(function (a, b) { return b[1] - a[1]; })[0];
      const topMot = Object.entries(m.motivos_humano || {}).sort(function (a, b) { return b[1] - a[1]; })[0];
      const capa0 = Number((m.capas && m.capas.CAPA_0) || 0);
      const pct0 = m.turnos ? Math.round((capa0 / m.turnos) * 100) : 0;
      const meta = document.createElement('p');
      meta.className = 'row-meta';
      meta.textContent =
        `Turnos: ${m.turnos} · Capa 0: ${pct0}% · Fuera horario: ${m.fuera_horario} · Logros: ${m.cierres_total}` +
        (topBtn ? ` · Top botón: ${topBtn[0]} (${topBtn[1]})` : '') +
        (topMot ? ` · Top hueco: ${topMot[0]} (${topMot[1]})` : '');
      main.appendChild(title);
      main.appendChild(meta);
      row.appendChild(main);
      list.appendChild(row);
    });
  }

  function renderizarTodo() {
    renderizarClientes();
    renderizarConsumo();
    renderizarMercado();
    renderizarConfigGlobal();
  }

  function pintarBovedaCliente(items) {
    let conectadas = 0;
    VAULT_ITEMS.forEach(function (k) {
      const info = (items && items[k]) || { estado: 'pendiente', ultimos4: '', detalle: '' };
      if (info.estado === 'conectado') conectadas += 1;
      const card = document.querySelector('[data-adm-item="' + k + '"]');
      const badge = document.querySelector('[data-adm-badge="' + k + '"]');
      const meta = document.querySelector('[data-adm-meta="' + k + '"]');
      if (card) card.classList.toggle('is-connected', info.estado === 'conectado');
      if (badge) {
        badge.className =
          'conn-badge ' +
          (info.estado === 'conectado'
            ? 'conn-connected'
            : info.estado === 'error'
              ? 'conn-error'
              : 'conn-pending');
        badge.textContent =
          info.estado === 'conectado' ? 'Conectado' : info.estado === 'error' ? 'Error' : 'Pendiente';
      }
      if (meta) {
        if (info.estado === 'conectado') {
          meta.textContent = (info.ultimos4 ? 'Terminada en ' + info.ultimos4 : 'Guardada') + (info.detalle ? ' · ' + info.detalle : '');
        } else if (info.estado === 'error') {
          meta.textContent = info.detalle || 'Clave rechazada.';
        } else {
          meta.textContent = k === 'meta_whatsapp' ? 'Usa el Phone Number ID de arriba.' : 'Sin verificar.';
        }
      }
    });
    setTxt('cli-vault-resumen', conectadas + ' / ' + VAULT_ITEMS.length);
  }

  async function cargarBovedaCliente(comercioId) {
    pintarBovedaCliente(null);
    if (!state.user) return;
    try {
      const token = await state.user.getIdToken();
      const res = await window.fetch('/api/wa/credenciales?comercioId=' + encodeURIComponent(comercioId), {
        method: 'GET',
        headers: { Authorization: 'Bearer ' + token },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.ok && data.items) {
        pintarBovedaCliente(data.items);
      }
    } catch (_) {}
  }

  function abrirSheetCliente(cli) {
    state.clienteActivo = cli;
    setTxt('sheet-cli-title', cli.nombre);
    setTxt('sheet-cli-id', 'ID: ' + cli.comercioId);

    const setVal = function (id, val) {
      const el = document.getElementById(id);
      if (el) el.value = val == null ? '' : String(val);
    };
    setVal('cli-estado-activacion', cli.estado_activacion);
    setVal('cli-bot-activo', String(cli.activo));
    setVal('cli-telefono', cli.telefono_solicitado);
    setVal('cli-phone-id', cli.phone_number_id);
    setVal('cli-modo', cli.modo_operativo);
    setVal('cli-edt-id', cli.proyecto_edt_id);
    document.getElementById('v-ai').checked=cli.ia; document.getElementById('v-suspend').checked=cli.suspend; setVal('cli-lim-conv', (cli.limites && (cli.limites.conversaciones_24h_mes ?? cli.limites.max_conversaciones_mes)) || state.configGlobal.wa_limite_conv_default);
    setVal('cli-lim-tokens', (cli.limites && (cli.limites.tokens_mes ?? cli.limites.max_tokens_mes)) || state.configGlobal.wa_limite_tokens_default);

    const whUrl = WEBHOOK_DIRECTO_GEN2 + '?comercioId=' + encodeURIComponent(cli.comercioId);
    setTxt('cli-webhook-url', whUrl);
    const linkPanel = document.getElementById('link-sheet-abrir-panel');
    if (linkPanel) linkPanel.setAttribute('href', './geokatu-whatsapp-cmv.html?comercioId=' + encodeURIComponent(cli.comercioId));

    VAULT_ITEMS.forEach(function (k) {
      const inp = document.querySelector('[data-adm-input="' + k + '"]');
      if (inp) inp.value = '';
    });

    const sheet = document.getElementById('sheet-cliente');
    if (sheet) sheet.hidden = false;
    cargarBovedaCliente(cli.comercioId);
  }

  async function guardarCredencialCliente(item) {
    if (!state.clienteActivo || !state.user) return;
    const inp = document.querySelector('[data-adm-input="' + item + '"]');
    const btn = document.querySelector('[data-adm-save="' + item + '"]');
    const valor = inp ? inp.value.trim() : '';
    const phoneId = (document.getElementById('cli-phone-id')?.value || '').trim();

    if (!valor) {
      mostrarToast('Ingresa el valor antes de guardar.');
      return;
    }
    if (btn) {
      btn.disabled = true;
      btn.textContent = '...';
    }
    try {
      const token = await state.user.getIdToken();
      const res = await window.fetch('/api/wa/credenciales', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + token,
        },
        body: JSON.stringify({
          comercioId: state.clienteActivo.comercioId,
          item: item,
          valor: valor,
          phone_number_id: item === 'meta_whatsapp' ? phoneId || undefined : undefined,
        }),
      });
      const data = await res.json().catch(function () {
        return {};
      });
      if (res.ok && data.ok && data.estado === 'conectado') {
        if (inp) inp.value = '';
        if (item === 'meta_whatsapp' && phoneId) {
          await db()
            .collection('wa_tenants')
            .doc(state.clienteActivo.docId)
            .update({
              phone_number_id: phoneId,
              estado_activacion: 'activo',
              actualizado_en_ms: Date.now(),
            });
          const selEst = document.getElementById('cli-estado-activacion');
          if (selEst) selEst.value = 'activo';
        }
        mostrarToast('Credencial guardada y verificada en bóveda.');
        cargarBovedaCliente(state.clienteActivo.comercioId);
        cargarTodo();
      } else {
        mostrarToast(data.error || 'El proveedor rechazó esa credencial.');
      }
    } catch (_) {
      mostrarToast('Error de red al guardar credencial.');
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = 'Guardar';
      }
    }
  }

  function generarTokenWebhook() {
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

  function inicializar() {
    const a = auth();
    if (!a) {
      mostrarPuerta('Firebase no disponible', 'Recarga la página con conexión a internet.', false);
      return;
    }

    a.getRedirectResult().catch(function () {});
    a.onAuthStateChanged(async function (user) {
      state.user = user || null;
      if (!user) {
        state.isSuperAdmin = false;
        mostrarPuerta(
          'Acceso exclusivo SuperAdmin',
          'Inicia sesión con tu cuenta autorizada para administrar clientes y activaciones de WhatsApp.',
          false
        );
        return;
      }

      const ok = await verificarRolSuperAdmin(user);
      state.isSuperAdmin = ok;
      if (!ok) {
        mostrarPuerta(
          'Acceso restringido',
          `La cuenta ${user.email || user.uid} no tiene rol superadmin en Usuarios_Admin.`,
          true
        );
        return;
      }

      mostrarConsola();
      cargarTodo();
    });

    document.getElementById('btn-admin-google-login')?.addEventListener('click', loginGoogle);
    document.getElementById('btn-admin-gate-logout')?.addEventListener('click', logoutGoogle);
    document.getElementById('btn-admin-logout')?.addEventListener('click', logoutGoogle);
    document.getElementById('btn-admin-refresh')?.addEventListener('click', function () {
      if (state.isSuperAdmin) {
        cargarTodo();
        mostrarToast('Datos actualizados.');
      }
    });

    document.querySelectorAll('#admin-dock .dock-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activarTab(btn.getAttribute('data-tab'));
      });
    });

    document.getElementById('input-buscar-cliente')?.addEventListener('input', function (ev) {
      state.busqueda = ev.target.value.trim();
      renderizarClientes();
    });

    document.querySelectorAll('[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.filtro = btn.getAttribute('data-filter');
        document.querySelectorAll('[data-filter]').forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
        });
        renderizarClientes();
      });
    });

    document.getElementById('btn-sheet-cli-close')?.addEventListener('click', function () {
      document.getElementById('sheet-cliente').hidden = true;
    });

    document.getElementById('btn-sheet-wa-cliente')?.addEventListener('click', function () {
      if (state.clienteActivo) abrirWhatsAppCliente(state.clienteActivo);
    });

    document.querySelectorAll('[data-preset]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const p = PRESETS_LIMITES[btn.getAttribute('data-preset')];
        if (!p) return;
        const cEl = document.getElementById('cli-lim-conv');
        const tEl = document.getElementById('cli-lim-tokens');
        if (cEl) cEl.value = String(p.conversaciones_24h_mes);
        if (tEl) tEl.value = String(p.tokens_mes);
      });
    });

    document.getElementById('form-sheet-cliente')?.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      if (!state.clienteActivo || !state.isSuperAdmin) return;
      const btn = document.getElementById('btn-sheet-guardar-cli');
      if (btn) btn.disabled = true;
      try {
        const phoneId = (document.getElementById('cli-phone-id')?.value || '').trim();
        const maxConv = Math.max(50, parseInt(document.getElementById('cli-lim-conv')?.value || '1500', 10) || 1500);
        const maxTok = Math.max(100000, parseInt(document.getElementById('cli-lim-tokens')?.value || '5000000', 10) || 5000000);
        await db()
          .collection('wa_tenants')
          .doc(state.clienteActivo.docId)
          .update({
            ia_habilitada: document.getElementById('v-ai').checked, servicio_suspendido:document.getElementById('v-suspend').checked, estado_activacion: document.getElementById('cli-estado-activacion').value,
            activo: document.getElementById('cli-bot-activo').value === 'true',
            telefono_solicitado: (document.getElementById('cli-telefono')?.value || '').trim(),
            phone_number_id: phoneId || null,
            modo_operativo: document.getElementById('cli-modo').value,
            proyecto_edt_id: (document.getElementById('cli-edt-id')?.value || '').trim() || null,
            limites: {
              conversaciones_24h_mes: maxConv,
              tokens_mes: maxTok,
            },
            actualizado_en_ms: Date.now(),
          });
        mostrarToast('Cliente actualizado en Firestore.');
        await cargarTodo();
      } catch (_) {
        mostrarToast('Error guardando cambios del cliente.');
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById('btn-cli-copy-webhook')?.addEventListener('click', function () {
      const txt = (document.getElementById('cli-webhook-url')?.textContent || '').trim();
      if (txt && navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(function () {
          mostrarToast('Webhook copiado.');
        });
      }
    });

    document.getElementById('btn-cli-gen-webhook')?.addEventListener('click', function () {
      const inp = document.querySelector('[data-adm-input="webhook_token"]');
      const gen = generarTokenWebhook();
      if (inp) inp.value = gen;
      if (navigator.clipboard) navigator.clipboard.writeText(gen).catch(function () {});
      mostrarToast('Token generado. Pulsa Guardar.');
    });

    document.querySelectorAll('[data-adm-save]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        guardarCredencialCliente(btn.getAttribute('data-adm-save'));
      });
    });

    // Nuevo cliente manual
    document.getElementById('btn-nuevo-cliente')?.addEventListener('click', function () {
      document.getElementById('sheet-nuevo-cliente').hidden = false;
    });
    document.getElementById('btn-sheet-new-close')?.addEventListener('click', function () {
      document.getElementById('sheet-nuevo-cliente').hidden = true;
    });
    document.getElementById('form-nuevo-cliente')?.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      if (!state.isSuperAdmin) return;
      const cid = (document.getElementById('new-cli-id')?.value || '').trim();
      const nombre = (document.getElementById('new-cli-nombre')?.value || '').trim();
      const tel = (document.getElementById('new-cli-tel')?.value || '').trim();
      const modo = document.getElementById('new-cli-modo')?.value || 'comercio_ventas';
      if (!/^[A-Za-z0-9_-]{3,64}$/.test(cid) || !nombre) {
        mostrarToast('Ingresa un ID válido (sin espacios) y un nombre de negocio.');
        return;
      }
      try {
        const esCom = modo === 'comercio_ventas';
        await db()
          .collection('wa_tenants')
          .doc(cid)
          .set(
            {
              comercioId: cid,
              activo: true,
              modo_operativo: modo,
              capacidades: {
                catalogo_stock: esCom,
                preordenes: esCom,
                domicilios: esCom,
                agenda_bloques: !esCom,
                tipificacion_casos: !esCom,
              },
              variables_negocio: { nombre_negocio: nombre, nombre_agente: 'Asistente' },
              telefono_solicitado: tel,
              estado_activacion: tel ? 'pendiente_activacion' : 'no_iniciado',
              phone_number_id: null,
              limites: {
                conversaciones_24h_mes: state.configGlobal.wa_limite_conv_default,
                tokens_mes: state.configGlobal.wa_limite_tokens_default,
              },
              creado_en_ms: Date.now(),
              actualizado_en_ms: Date.now(),
            },
            { merge: true }
          );
        document.getElementById('sheet-nuevo-cliente').hidden = true;
        document.getElementById('form-nuevo-cliente').reset();
        mostrarToast('Cliente creado correctamente.');
        await cargarTodo();
      } catch (_) {
        mostrarToast('No se pudo crear el cliente.');
      }
    });

    // Guardar configuración global en Sistema/Configuracion
    document.getElementById('form-admin-global')?.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      if (!state.isSuperAdmin) return;
      const btn = document.getElementById('btn-guardar-global');
      if (btn) btn.disabled = true;
      try {
        const num = (document.getElementById('cfg-soporte-wa')?.value || '').replace(/[^\d]/g, '');
        const msg = (document.getElementById('cfg-msg-codigo')?.value || '').trim();
        const mod = (document.getElementById('cfg-modelo-ia')?.value || 'off').trim();
        const trm = Math.max(1000, parseInt(document.getElementById('cfg-trm')?.value || '4100', 10) || 4100);
        const lConv = Math.max(50, parseInt(document.getElementById('cfg-lim-conv')?.value || '1500', 10) || 1500);
        const lTok = Math.max(100000, parseInt(document.getElementById('cfg-lim-tokens')?.value || '5000000', 10) || 5000000);

        await db()
          .collection('Sistema')
          .doc('Configuracion')
          .set(
            {
              wa_soporte_numero: num,
              wa_msg_codigo: msg,
              wa_modelo_ia_default: mod,
              wa_trm_cop: trm,
              wa_limite_conv_default: lConv,
              wa_limite_tokens_default: lTok,
              wa_config_actualizado_ms: Date.now(),
            },
            { merge: true }
          );
        state.configGlobal.wa_soporte_numero = num;
        state.configGlobal.wa_msg_codigo = msg;
        state.configGlobal.wa_modelo_ia_default = mod;
        state.configGlobal.wa_trm_cop = trm;
        state.configGlobal.wa_limite_conv_default = lConv;
        state.configGlobal.wa_limite_tokens_default = lTok;
        mostrarToast('Configuración global guardada. Ya aplica para todos los clientes.');
        renderizarConsumo();
      } catch (_) {
        mostrarToast('No se pudo guardar en Sistema/Configuracion.');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', inicializar);
  } else {
    inicializar();
  }
})();
