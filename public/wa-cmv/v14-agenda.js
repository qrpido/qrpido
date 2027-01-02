(function () {
  if (window.__GK14_AGENDA_INIT) return;
  window.__GK14_AGENDA_INIT = true;

  const DIAS_LBL = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
  const HORAS_HITO = [48, 24, 12, 6, 4, 2, 1];
  const DURACIONES = [15, 20, 30, 45, 60, 90, 120];
  const VARS = ['{CLIENTE}', '{NEGOCIO}', '{SERVICIO}', '{FECHA}', '{HORA}', '{CODIGO}'];
  const MSG_DEF =
    'Hola {CLIENTE}, te recordamos tu cita en {NEGOCIO} el {FECHA} a las {HORA}. '
    + '¿Confirmas tu asistencia? Responde SI para confirmar, REAGENDAR para cambiarla o CANCELAR para liberar el cupo.';

  const SVG = {
    cal: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
    bell: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    link: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
    ref: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
    send: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>',
    chk: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="20 6 9 17 4 12"/></svg>',
  };

  function hoyColStr() {
    const d = new Date(Date.now() - 5 * 3600000);
    const p = (n) => String(n).padStart(2, '0');
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate());
  }

  function addDays(fechaStr, delta) {
    const [y, m, d] = String(fechaStr || hoyColStr()).split('-').map(Number);
    const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + delta));
    const p = (n) => String(n).padStart(2, '0');
    return {
      fecha: dt.getUTCFullYear() + '-' + p(dt.getUTCMonth() + 1) + '-' + p(dt.getUTCDate()),
      dia: p(dt.getUTCDate()),
      mes: p(dt.getUTCMonth() + 1),
      dow: dt.getUTCDay(),
    };
  }

  const st = {
    user: null,
    busy: false,
    vistaGestiones: 'agenda',
    vistaAuto: false,
    agendaActiva: false,
    hoyFecha: hoyColStr(),
    weekOffset: 0,
    selFecha: '',
    filter: 'proximas',
    citas: [],
    counts: { total: 0, hoy: 0, porConfirmar: 0, confirmadas: 0, canceladas: 0, recordatoriosEnviados: 0 },
    config: { dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18, duracion_min: 30, capacidad_simultanea: 1 },
    recordatorios: { activo: true, horas_antes: [24, 2], mensaje: MSG_DEF, plantilla_meta: 'recordatorio_cita' },
    ext: { conectado: false, tipo: 'ninguno', total_bloques: 0, actualizado_en_ms: null, ultimo_error: '' },
    panel: '',
    newFecha: hoyColStr(),
    newHora: '09:00',
    reagId: '',
    reagFecha: hoyColStr(),
    reagHora: '10:00',
    cancelArmId: '',
    lastCopyTxt: '',
    status: 'Inicia sesión para gestionar tu agenda y recordatorios.',
    tone: '',
  };

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function generarSlots(cfg) {
    const ini = Number(cfg.hora_inicio ?? 8) * 60;
    const fin = Number(cfg.hora_fin ?? 18) * 60;
    const dur = Math.max(15, Number(cfg.duracion_min || 30));
    const out = [];
    for (let m = ini; m + dur <= fin && out.length < 40; m += dur) {
      out.push(pad2(Math.floor(m / 60)) + ':' + pad2(m % 60));
    }
    return out.length ? out : ['09:00', '10:00', '11:00', '14:00', '15:00', '16:00'];
  }

  function setStatus(txt, tone) {
    st.status = txt || '';
    st.tone = tone || '';
    const n = document.getElementById('gkag-status');
    if (n) {
      n.textContent = st.status;
      n.className = 'gkag-status' + (st.tone ? ' is-' + st.tone : '');
    }
  }

  async function postApi(action, body) {
    const u = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!u) throw new Error('Inicia sesión primero.');
    const tok = await u.getIdToken();
    const r = await fetch('/api/wa/v11/' + action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
      body: JSON.stringify(body || {}),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.error || 'Error HTTP ' + r.status);
    return d;
  }

  function aplicarVistaGestiones(mode) {
    st.vistaGestiones = mode === 'pagos' ? 'pagos' : 'agenda';
    const ag = document.getElementById('gkag-root');
    const pk = document.getElementById('gkc-root');
    if (ag) ag.hidden = st.vistaGestiones !== 'agenda';
    if (pk) pk.hidden = st.vistaGestiones !== 'pagos';
    document.querySelectorAll('[data-gkagsw]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-gkagsw') === st.vistaGestiones);
    });
  }

  async function cargarAgenda(silent) {
    if (!st.user) return;
    if (!silent) setStatus('Sincronizando agenda y recordatorios…');
    try {
      const d = await postApi('agenda-panel', {});
      st.agendaActiva = d.agendaActiva === true;
      st.hoyFecha = d.hoyFecha || hoyColStr();
      if (!st.newFecha || st.newFecha < st.hoyFecha) st.newFecha = st.hoyFecha;
      if (!st.reagFecha || st.reagFecha < st.hoyFecha) st.reagFecha = st.hoyFecha;
      if (d.config) st.config = { ...st.config, ...d.config };
      if (d.recordatorios) st.recordatorios = { ...st.recordatorios, ...d.recordatorios };
      if (d.calendarioExterno) st.ext = d.calendarioExterno;
      st.counts = d.counts || st.counts;
      st.citas = Array.isArray(d.citas) ? d.citas : [];
      if (!st.vistaAuto) {
        st.vistaAuto = true;
        const modo = document.getElementById('select-modo-operativo')?.value || '';
        const prefAgenda = st.agendaActiva || modo === 'servicios_citas' || st.citas.length > 0;
        aplicarVistaGestiones(prefAgenda ? 'agenda' : 'pagos');
      }
      render();
      if (!silent) {
        setStatus(st.counts.porConfirmar
          ? st.counts.porConfirmar + ' cita(s) esperando confirmación del cliente.'
          : 'Agenda sincronizada al día.', 'ok');
      }
    } catch (e) {
      if (!silent) setStatus('Error al cargar agenda: ' + e.message, 'err');
    }
  }

  function renderPreviewMsg() {
    const pre = document.getElementById('gkag-rem-prev');
    const ta = document.getElementById('gkag-rem-msg');
    if (!pre || !ta) return;
    const raw = (ta.value || MSG_DEF);
    const out = raw
      .split('{CLIENTE}').join('Camila')
      .split('{NEGOCIO}').join('tu establecimiento')
      .split('{SERVICIO}').join('Valoración general')
      .split('{FECHA}').join(addDays(st.hoyFecha, 1).fecha)
      .split('{HORA}').join('10:00')
      .split('{CODIGO}').join('AG-4F2A');
    pre.textContent = out;
  }

  function insertarVarRem(tok) {
    const ta = document.getElementById('gkag-rem-msg');
    if (!ta) return;
    const a = typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
    const b = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
    ta.value = ta.value.slice(0, a) + tok + ta.value.slice(b);
    st.recordatorios.mensaje = ta.value;
    ta.focus();
    ta.setSelectionRange(a + tok.length, a + tok.length);
    renderPreviewMsg();
  }

  function renderStripDias() {
    const host = document.getElementById('gkag-days');
    if (!host) return;
    host.replaceChildren();
    const baseDelta = st.weekOffset * 7;
    const cntByDay = {};
    for (const c of st.citas) {
      if (c.estado === 'confirmada' || c.estado === 'pendiente_auditoria') {
        cntByDay[c.fecha] = (cntByDay[c.fecha] || 0) + 1;
      }
    }
    for (let i = 0; i < 7; i++) {
      const info = addDays(st.hoyFecha, baseDelta + i);
      const n = cntByDay[info.fecha] || 0;
      const btn = el('button', 'gkag-day'
        + (st.selFecha === info.fecha ? ' is-active' : '')
        + (info.fecha === st.hoyFecha ? ' is-today' : ''));
      btn.type = 'button';
      btn.append(
        el('span', 'gkag-day-w', DIAS_LBL[info.dow]),
        el('strong', 'gkag-day-n', info.dia),
        el('span', 'gkag-day-dot' + (n > 0 ? ' has-c' : ''), n > 0 ? String(n) : '')
      );
      btn.onclick = () => {
        st.selFecha = st.selFecha === info.fecha ? '' : info.fecha;
        render();
      };
      host.append(btn);
    }
    const lblAll = document.getElementById('gkag-day-clear');
    if (lblAll) lblAll.hidden = !st.selFecha;
  }

  function renderConfigPanel() {
    const box = document.getElementById('gkag-cfg-panel');
    if (!box) return;
    box.hidden = st.panel !== 'cfg';
    if (st.panel !== 'cfg') return;

    const bAct = document.getElementById('gkag-tog-agenda');
    if (bAct) {
      bAct.className = 'gkag-sw-btn ' + (st.agendaActiva ? 'is-on' : 'is-off');
      bAct.textContent = st.agendaActiva ? 'Agenda WhatsApp: ACTIVA' : 'Agenda WhatsApp: DESACTIVADA';
    }
    const bRem = document.getElementById('gkag-tog-rem');
    if (bRem) {
      bRem.className = 'gkag-sw-btn ' + (st.recordatorios.activo ? 'is-on' : 'is-off');
      bRem.textContent = st.recordatorios.activo ? 'Recordatorios proactivos: ACTIVOS' : 'Recordatorios proactivos: PAUSADOS';
    }

    box.querySelectorAll('[data-gkagh]').forEach((b) => {
      const h = Number(b.getAttribute('data-gkagh'));
      b.classList.toggle('is-active', Array.isArray(st.recordatorios.horas_antes) && st.recordatorios.horas_antes.includes(h));
    });
    box.querySelectorAll('[data-gkagdow]').forEach((b) => {
      const d = Number(b.getAttribute('data-gkagdow'));
      b.classList.toggle('is-active', Array.isArray(st.config.dias_laborales) && st.config.dias_laborales.includes(d));
    });
    box.querySelectorAll('[data-gkagdur]').forEach((b) => {
      const d = Number(b.getAttribute('data-gkagdur'));
      b.classList.toggle('is-active', Number(st.config.duracion_min) === d);
    });

    const setT = (id, v) => { const x = document.getElementById(id); if (x) x.textContent = v; };
    setT('gkag-hi-val', pad2(st.config.hora_inicio) + ':00');
    setT('gkag-hf-val', pad2(st.config.hora_fin) + ':00');
    setT('gkag-cap-val', String(st.config.capacidad_simultanea || 1));

    const ta = document.getElementById('gkag-rem-msg');
    if (ta && document.activeElement !== ta) ta.value = st.recordatorios.mensaje || MSG_DEF;
    const tpl = document.getElementById('gkag-rem-tpl');
    if (tpl && document.activeElement !== tpl) tpl.value = st.recordatorios.plantilla_meta || 'recordatorio_cita';
    renderPreviewMsg();
  }

  function renderSyncPanel() {
    const box = document.getElementById('gkag-sync-panel');
    if (!box) return;
    box.hidden = st.panel !== 'sync';
    if (st.panel !== 'sync') return;
    const info = document.getElementById('gkag-sync-info');
    if (info) {
      info.textContent = st.ext.conectado
        ? ('Conectado (' + String(st.ext.tipo || '').toUpperCase() + ') · ' + (st.ext.total_bloques || 0) + ' bloques ocupados sincronizados.')
        : 'Sin calendario externo vinculado. Pega el enlace secreto iCal (.ics) de Google Calendar, Outlook o Apple Calendar.';
    }
  }

  function renderNewPanel() {
    const box = document.getElementById('gkag-new-panel');
    if (!box) return;
    box.hidden = st.panel !== 'new';
    if (st.panel !== 'new') return;

    const dStrip = document.getElementById('gkag-new-days');
    if (dStrip) {
      dStrip.replaceChildren();
      for (let i = 0; i < 7; i++) {
        const info = addDays(st.hoyFecha, i);
        const b = el('button', 'v-chip' + (st.newFecha === info.fecha ? ' is-active' : ''),
          (i === 0 ? 'Hoy ' : (i === 1 ? 'Mañ ' : DIAS_LBL[info.dow] + ' ')) + info.dia + '/' + info.mes);
        b.type = 'button';
        b.onclick = () => { st.newFecha = info.fecha; renderNewPanel(); };
        dStrip.append(b);
      }
    }

    const sGrid = document.getElementById('gkag-new-slots');
    if (sGrid) {
      sGrid.replaceChildren();
      const cap = Math.max(1, Number(st.config.capacidad_simultanea || 1));
      const busyMap = {};
      for (const c of st.citas) {
        if (c.fecha === st.newFecha && (c.estado === 'confirmada' || c.estado === 'pendiente_auditoria')) {
          busyMap[c.hora] = (busyMap[c.hora] || 0) + 1;
        }
      }
      const slots = generarSlots(st.config);
      if (!slots.includes(st.newHora)) st.newHora = slots[0];
      for (const h of slots) {
        const lleno = (busyMap[h] || 0) >= cap;
        const b = el('button', 'gkag-slot' + (st.newHora === h ? ' is-active' : '') + (lleno ? ' is-full' : ''), h);
        b.type = 'button';
        b.disabled = lleno;
        b.onclick = () => { st.newHora = h; renderNewPanel(); };
        sGrid.append(b);
      }
    }
  }

  function renderLista() {
    const list = document.getElementById('gkag-list');
    if (!list) return;
    list.replaceChildren();

    const rows = st.citas.filter((c) => {
      const activa = c.estado === 'confirmada' || c.estado === 'pendiente_auditoria';
      if (st.selFecha && c.fecha !== st.selFecha) return false;
      if (st.filter === 'hoy' && (!activa || c.fecha !== st.hoyFecha)) return false;
      if (st.filter === 'por_confirmar' && (!activa || c.confirmacion_asistencia === 'confirmada_cliente')) return false;
      if (st.filter === 'confirmadas' && (!activa || c.confirmacion_asistencia !== 'confirmada_cliente')) return false;
      if (st.filter === 'proximas' && !activa) return false;
      if (st.filter === 'canceladas' && activa) return false;
      return true;
    });

    if (!rows.length) {
      list.append(el('div', 'gki-empty',
        st.selFecha
          ? 'Sin citas para el ' + st.selFecha + '. Pulsa "+ Nueva cita" para agendar un cupo.'
          : 'Sin citas para este filtro. Cuando un cliente agende por WhatsApp o crees una cita manual aparecerá aquí.'));
      return;
    }

    for (const c of rows) {
      const activa = c.estado === 'confirmada' || c.estado === 'pendiente_auditoria';
      const confCli = c.confirmacion_asistencia === 'confirmada_cliente';
      const card = el('div', 'gkag-card' + (!activa ? ' is-off' : (confCli ? ' is-conf' : '')));

      const top = el('div', 'gkag-c-top');
      const timeBox = el('div', 'gkag-c-time');
      timeBox.append(
        el('strong', '', c.hora || '--:--'),
        el('span', '', c.fecha || '')
      );
      const mid = el('div', 'gkag-c-mid');
      mid.append(
        el('strong', '', c.cliente_nombre || (c.origen === 'panel_manual' ? 'Cliente' : 'Cliente WhatsApp')),
        el('span', 'gkag-c-sub', (c.servicio || c.notas_cliente || 'Cita programada') + (c.codigo ? ' · ' + c.codigo : ''))
      );
      const pillCls = !activa ? 'gkc-pill is-warn' : (confCli ? 'gkc-pill is-ok' : 'gkc-pill is-pend');
      const pillTxt = !activa
        ? (c.estado === 'no_show' ? 'No asistió' : (c.estado === 'reagendada' ? 'Reagendada' : 'Cancelada'))
        : (confCli ? 'Confirmada' : 'Por confirmar');
      top.append(timeBox, mid, el('span', pillCls, pillTxt));
      card.append(top);

      const meta = el('div', 'gkag-c-meta');
      meta.append(el('span', 'gkc-tag', c.origen === 'panel_manual' ? 'Agenda manual' : 'Bot WhatsApp'));
      if (c.telefono_hint) meta.append(el('span', 'gkc-tag', c.telefono_hint));
      if (c.ultimo_recordatorio_ms) {
        const canalTxt = c.ultimo_recordatorio_canal === 'requiere_plantilla_meta'
          ? 'Recordatorio: usar plantilla > 24 h'
          : ('Recordatorio ' + (c.ultimo_recordatorio_hito || '') + ' enviado');
        meta.append(el('span', 'gkc-tag is-ocr', canalTxt));
      }
      card.append(meta);

      if (activa) {
        const acts = el('div', 'gkag-c-acts');

        if (!confCli) {
          const bOk = el('button', 'gkc-b is-ok');
          bOk.type = 'button';
          bOk.innerHTML = SVG.chk + ' <span>Confirmar</span>';
          bOk.onclick = () => ejecutarAccionCita(c.id, 'confirmar_asistencia');
          acts.append(bOk);
        }

        const bRem = el('button', 'gkc-b is-rem');
        bRem.type = 'button';
        bRem.innerHTML = SVG.send + ' <span>Recordar</span>';
        bRem.onclick = () => ejecutarAccionCita(c.id, 'enviar_recordatorio');
        acts.append(bRem);

        const bReag = el('button', 'gkc-b is-warn', st.reagId === c.id ? 'Cerrar' : 'Reagendar');
        bReag.type = 'button';
        bReag.onclick = () => {
          st.reagId = st.reagId === c.id ? '' : c.id;
          st.reagFecha = c.fecha >= st.hoyFecha ? c.fecha : st.hoyFecha;
          st.reagHora = c.hora || '09:00';
          renderLista();
        };
        acts.append(bReag);

        const armed = st.cancelArmId === c.id;
        const bCan = el('button', 'gkc-b is-rej', armed ? '¿Liberar cupo?' : 'Cancelar');
        bCan.type = 'button';
        bCan.onclick = () => {
          if (!armed) {
            st.cancelArmId = c.id;
            renderLista();
            return;
          }
          st.cancelArmId = '';
          ejecutarAccionCita(c.id, 'cancelar');
        };
        acts.append(bCan);

        const bNs = el('button', 'gkc-b is-mute', 'No asistió');
        bNs.type = 'button';
        bNs.onclick = () => ejecutarAccionCita(c.id, 'no_show');
        acts.append(bNs);

        card.append(acts);

        if (st.reagId === c.id) {
          const rBox = el('div', 'gkag-reag-box');
          const rDays = el('div', 'gkag-chips-row');
          for (let i = 0; i < 6; i++) {
            const inf = addDays(st.hoyFecha, i);
            const db = el('button', 'v-chip' + (st.reagFecha === inf.fecha ? ' is-active' : ''), DIAS_LBL[inf.dow] + ' ' + inf.dia + '/' + inf.mes);
            db.type = 'button';
            db.onclick = () => { st.reagFecha = inf.fecha; renderLista(); };
            rDays.append(db);
          }
          const rSlots = el('div', 'gkag-slots-mini');
          for (const h of generarSlots(st.config).slice(0, 16)) {
            const sb = el('button', 'gkag-slot' + (st.reagHora === h ? ' is-active' : ''), h);
            sb.type = 'button';
            sb.onclick = () => { st.reagHora = h; renderLista(); };
            rSlots.append(sb);
          }
          const rOk = el('button', 'btn-primary btn-xs', 'Mover a ' + st.reagFecha + ' ' + st.reagHora);
          rOk.type = 'button';
          rOk.onclick = () => ejecutarAccionCita(c.id, 'reagendar', { nuevaFecha: st.reagFecha, nuevaHora: st.reagHora });
          rBox.append(rDays, rSlots, rOk);
          card.append(rBox);
        }
      }

      list.append(card);
    }
  }

  async function ejecutarAccionCita(citaId, op, extra) {
    if (st.busy) return;
    st.busy = true;
    setStatus('Actualizando cita…');
    try {
      const r = await postApi('agenda-cita-estado', { citaId, op, ...(extra || {}) });
      st.reagId = '';
      st.cancelArmId = '';
      if (op === 'enviar_recordatorio') {
        st.lastCopyTxt = r.texto || '';
        if (r.enviado) {
          setStatus('Recordatorio proactivo enviado por WhatsApp al cliente.', 'ok');
        } else {
          if (navigator.clipboard && r.texto) navigator.clipboard.writeText(r.texto).catch(() => {});
          setStatus(r.requierePlantillaMeta
            ? 'Chat fuera de ventana 24 h: usa la plantilla "' + (r.plantillaMeta || 'recordatorio_cita') + '". Texto copiado al portapapeles.'
            : 'Cita manual: texto del recordatorio copiado para enviarlo por WhatsApp.', 'ok');
        }
      } else if (op === 'cancelar') {
        setStatus('Cita cancelada y cupo liberado al instante en el bot.', 'ok');
      } else if (op === 'confirmar_asistencia') {
        setStatus('Asistencia confirmada.', 'ok');
      } else if (op === 'reagendar') {
        setStatus('Cita reagendada y recordatorios reiniciados.', 'ok');
      } else {
        setStatus('Cita marcada como no asistió.', 'ok');
      }
      await cargarAgenda(true);
    } catch (e) {
      setStatus('No se pudo actualizar la cita: ' + e.message, 'err');
    } finally {
      st.busy = false;
    }
  }

  function render() {
    const root = document.getElementById('gkag-root');
    if (!root) return;

    const pill = document.getElementById('gkag-state-pill');
    if (pill) {
      pill.textContent = st.agendaActiva
        ? (st.recordatorios.activo ? 'Activa · Recordatorios ON' : 'Agenda Activa')
        : 'Agenda desactivada';
      pill.className = 'gkc-bank-pill' + (st.agendaActiva ? ' is-on' : '');
    }

    const swCnt = document.getElementById('gkag-sw-cnt');
    if (swCnt) swCnt.textContent = st.counts.hoy ? (' (' + st.counts.hoy + ' hoy)') : '';

    const setT = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = String(v); };
    setT('gkag-k-hoy', st.counts.hoy || 0);
    setT('gkag-k-pend', st.counts.porConfirmar || 0);
    setT('gkag-k-conf', st.counts.confirmadas || 0);

    root.querySelectorAll('[data-gkagf]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-gkagf') === st.filter);
    });

    renderStripDias();
    renderConfigPanel();
    renderSyncPanel();
    renderNewPanel();
    renderLista();
  }

  function montar() {
    if (document.getElementById('gkag-root')) return;
    const host = document.querySelector('#view-gestiones .view-inner');
    if (!host) return;
    const gkc = document.getElementById('gkc-root');

    const sw = el('div', 'gkag-switcher');
    sw.id = 'gkag-switcher';
    sw.setAttribute('role', 'tablist');
    sw.innerHTML =
      '<button type="button" class="gkag-sw-tab is-active" data-gkagsw="agenda">' + SVG.cal + '<span>Agenda y Citas<em id="gkag-sw-cnt"></em></span></button>'
      + '<button type="button" class="gkag-sw-tab" data-gkagsw="pagos"><span>Pagos y Conciliación</span></button>';

    const art = el('article', 'card glass gkag-shell');
    art.id = 'gkag-root';
    art.setAttribute('aria-label', 'Calendario de citas y recordatorios proactivos');
    art.innerHTML =
      '<div class="gkag-top">'
        + '<div class="gkag-tw">'
          + '<span class="gkc-brand">' + SVG.cal + ' <b class="gki-geo">GEO</b><b class="gki-katu">KATU</b> · Agenda y Recordatorios</span>'
          + '<span class="gkc-bank-pill" id="gkag-state-pill">Agenda</span>'
        + '</div>'
        + '<div class="gkag-top-acts">'
          + '<button type="button" class="gkc-scan-btn is-main" id="gkag-btn-new">' + SVG.plus + '<span>Cita</span></button>'
          + '<button type="button" class="gki-btn-ico" id="gkag-btn-cfg">' + SVG.bell + '<span>Recordatorios</span></button>'
          + '<button type="button" class="gki-btn-ico gki-btn-sq" id="gkag-btn-sync" title="Sincronizar iCal / Google Calendar" aria-label="Sincronizar calendario">' + SVG.link + '</button>'
          + '<button type="button" class="gki-btn-ico gki-btn-sq" id="gkag-btn-ref" title="Actualizar agenda" aria-label="Actualizar agenda">' + SVG.ref + '</button>'
        + '</div>'
      + '</div>'

      + '<div class="gkag-kpis">'
        + '<button type="button" class="gkc-kpi is-ok" data-gkagk="hoy"><strong id="gkag-k-hoy">0</strong><span>Citas hoy</span></button>'
        + '<button type="button" class="gkc-kpi is-pend" data-gkagk="por_confirmar"><strong id="gkag-k-pend">0</strong><span>Por confirmar</span></button>'
        + '<button type="button" class="gkc-kpi is-ok" data-gkagk="confirmadas"><strong id="gkag-k-conf">0</strong><span>Confirmadas</span></button>'
      + '</div>'

      + '<div class="gkag-cal-bar">'
        + '<button type="button" class="gki-pg-b" id="gkag-wk-prev" aria-label="Semana anterior">&#8249;</button>'
        + '<div class="gkag-days" id="gkag-days"></div>'
        + '<button type="button" class="gki-pg-b" id="gkag-wk-next" aria-label="Semana siguiente">&#8250;</button>'
      + '</div>'
      + '<button type="button" class="btn-ghost btn-xs gkag-clear-day" id="gkag-day-clear" hidden>Ver todos los días próximos</button>'

      + '<div class="gkag-panel" id="gkag-cfg-panel" hidden>'
        + '<strong class="gkcat-ftitle">Recordatorios Proactivos y Horario de Atención</strong>'
        + '<div class="gkag-sw-row">'
          + '<button type="button" class="gkag-sw-btn is-on" id="gkag-tog-agenda">Agenda WhatsApp</button>'
          + '<button type="button" class="gkag-sw-btn is-on" id="gkag-tog-rem">Recordatorios proactivos</button>'
        + '</div>'
        + '<span class="gkag-lbl">Enviar recordatorio automático antes de la cita:</span>'
        + '<div class="gkag-chips-row">'
          + HORAS_HITO.map((h) => '<button type="button" class="v-chip" data-gkagh="' + h + '">' + h + ' h antes</button>').join('')
        + '</div>'
        + '<span class="gkag-lbl">Mensaje de confirmación (toca para insertar variable):</span>'
        + '<div class="gkag-chips-row">'
          + VARS.map((v) => '<button type="button" class="gk13-pb-chip" data-gkagv="' + v + '">+' + v + '</button>').join('')
        + '</div>'
        + '<textarea id="gkag-rem-msg" class="gkc-ta" rows="3" maxlength="420"></textarea>'
        + '<div class="gkag-prev-box"><span>Vista previa WhatsApp:</span><p id="gkag-rem-prev"></p></div>'
        + '<input type="text" id="gkag-rem-tpl" class="gkc-inp" placeholder="Plantilla Meta si pasaron > 24 h (ej. recordatorio_cita)" maxlength="60" />'
        + '<span class="gkag-lbl">Días laborales y duración del turno:</span>'
        + '<div class="gkag-chips-row">'
          + DIAS_LBL.map((l, i) => '<button type="button" class="v-chip" data-gkagdow="' + i + '">' + l + '</button>').join('')
        + '</div>'
        + '<div class="gkag-steppers">'
          + '<div class="gkag-step"><span>Abre</span><div><button type="button" id="gkag-hi-m">-</button><b id="gkag-hi-val">08:00</b><button type="button" id="gkag-hi-p">+</button></div></div>'
          + '<div class="gkag-step"><span>Cierra</span><div><button type="button" id="gkag-hf-m">-</button><b id="gkag-hf-val">18:00</b><button type="button" id="gkag-hf-p">+</button></div></div>'
          + '<div class="gkag-step"><span>Cupos</span><div><button type="button" id="gkag-cap-m">-</button><b id="gkag-cap-val">1</b><button type="button" id="gkag-cap-p">+</button></div></div>'
        + '</div>'
        + '<div class="gkag-chips-row">'
          + DURACIONES.map((d) => '<button type="button" class="v-chip" data-gkagdur="' + d + '">' + d + ' min</button>').join('')
        + '</div>'
        + '<div class="gkag-p-acts">'
          + '<button type="button" class="btn-primary btn-xs" id="gkag-cfg-save">Guardar agenda y recordatorios</button>'
          + '<button type="button" class="btn-ghost btn-xs" id="gkag-cfg-close">Cerrar</button>'
        + '</div>'
      + '</div>'

      + '<div class="gkag-panel" id="gkag-sync-panel" hidden>'
        + '<strong class="gkcat-ftitle">Sincronizar Calendario Externo (iCal / Google)</strong>'
        + '<p class="gkc-help" id="gkag-sync-info"></p>'
        + '<input type="url" id="gkag-ics-url" class="gkc-inp" placeholder="https://calendar.google.com/calendar/ical/.../basic.ics" />'
        + '<div class="gkag-p-acts">'
          + '<button type="button" class="btn-primary btn-xs" id="gkag-ics-save">Conectar iCal (.ics)</button>'
          + '<button type="button" class="btn-ghost btn-xs" id="gkag-sync-close">Cerrar</button>'
        + '</div>'
      + '</div>'

      + '<div class="gkag-panel" id="gkag-new-panel" hidden>'
        + '<strong class="gkcat-ftitle">Agendar cita manual</strong>'
        + '<div class="gkag-fgrid">'
          + '<input type="text" id="gkag-n-cli" class="gkc-inp" placeholder="Nombre del cliente o paciente" maxlength="90" />'
          + '<input type="text" id="gkag-n-srv" class="gkc-inp" placeholder="Servicio (ej. Limpieza dental)" maxlength="100" />'
          + '<input type="tel" id="gkag-n-tel" class="gkc-inp" placeholder="Teléfono WhatsApp (opcional)" maxlength="24" />'
          + '<input type="text" id="gkag-n-not" class="gkc-inp" placeholder="Nota / consultorio (opcional)" maxlength="200" />'
        + '</div>'
        + '<span class="gkag-lbl">Día y horario libre:</span>'
        + '<div class="gkag-chips-row" id="gkag-new-days"></div>'
        + '<div class="gkag-slots-grid" id="gkag-new-slots"></div>'
        + '<div class="gkag-p-acts">'
          + '<button type="button" class="btn-primary btn-xs" id="gkag-n-save">Confirmar cita</button>'
          + '<button type="button" class="btn-ghost btn-xs" id="gkag-n-close">Cancelar</button>'
        + '</div>'
      + '</div>'

      + '<p class="gkag-status" id="gkag-status" role="status">' + st.status + '</p>'

      + '<div class="v-filter-chips gki-seg" role="group" aria-label="Filtrar citas">'
        + '<button type="button" class="v-chip is-active" data-gkagf="proximas">Próximas</button>'
        + '<button type="button" class="v-chip" data-gkagf="por_confirmar">Por confirmar</button>'
        + '<button type="button" class="v-chip" data-gkagf="confirmadas">Confirmadas</button>'
        + '<button type="button" class="v-chip" data-gkagf="canceladas">Canceladas</button>'
      + '</div>'

      + '<div class="gkag-list" id="gkag-list"></div>';

    if (gkc && gkc.parentNode === host) {
      host.insertBefore(sw, gkc);
      host.insertBefore(art, gkc);
    } else {
      host.prepend(art);
      host.prepend(sw);
    }

    sw.querySelectorAll('[data-gkagsw]').forEach((b) => {
      b.onclick = () => aplicarVistaGestiones(b.getAttribute('data-gkagsw'));
    });

    document.addEventListener('click', (ev) => {
      if (ev.target && ev.target.closest && ev.target.closest('#gk13-go-pagos')) {
        aplicarVistaGestiones('pagos');
      }
    });

    document.getElementById('gkag-btn-ref').onclick = () => cargarAgenda(false);
    document.getElementById('gkag-btn-new').onclick = () => { st.panel = st.panel === 'new' ? '' : 'new'; render(); };
    document.getElementById('gkag-btn-cfg').onclick = () => { st.panel = st.panel === 'cfg' ? '' : 'cfg'; render(); };
    document.getElementById('gkag-btn-sync').onclick = () => { st.panel = st.panel === 'sync' ? '' : 'sync'; render(); };
    document.getElementById('gkag-cfg-close').onclick = () => { st.panel = ''; render(); };
    document.getElementById('gkag-sync-close').onclick = () => { st.panel = ''; render(); };
    document.getElementById('gkag-n-close').onclick = () => { st.panel = ''; render(); };
    document.getElementById('gkag-day-clear').onclick = () => { st.selFecha = ''; render(); };
    document.getElementById('gkag-wk-prev').onclick = () => { if (st.weekOffset > 0) { st.weekOffset--; renderStripDias(); } };
    document.getElementById('gkag-wk-next').onclick = () => { if (st.weekOffset < 11) { st.weekOffset++; renderStripDias(); } };

    art.querySelectorAll('[data-gkagf]').forEach((b) => {
      b.onclick = () => { st.filter = b.getAttribute('data-gkagf') || 'proximas'; render(); };
    });
    art.querySelectorAll('[data-gkagk]').forEach((b) => {
      b.onclick = () => { st.filter = b.getAttribute('data-gkagk') || 'proximas'; st.selFecha = ''; render(); };
    });

    document.getElementById('gkag-tog-agenda').onclick = () => { st.agendaActiva = !st.agendaActiva; renderConfigPanel(); };
    document.getElementById('gkag-tog-rem').onclick = () => { st.recordatorios.activo = !st.recordatorios.activo; renderConfigPanel(); };
    art.querySelectorAll('[data-gkagh]').forEach((b) => {
      b.onclick = () => {
        const h = Number(b.getAttribute('data-gkagh'));
        const set = new Set(st.recordatorios.horas_antes || []);
        if (set.has(h) && set.size > 1) set.delete(h); else set.add(h);
        st.recordatorios.horas_antes = [...set].sort((a, b2) => b2 - a);
        renderConfigPanel();
      };
    });
    art.querySelectorAll('[data-gkagv]').forEach((b) => {
      b.onclick = () => insertarVarRem(b.getAttribute('data-gkagv') || '');
    });
    document.getElementById('gkag-rem-msg').oninput = (ev) => {
      st.recordatorios.mensaje = ev.target.value;
      renderPreviewMsg();
    };
    art.querySelectorAll('[data-gkagdow]').forEach((b) => {
      b.onclick = () => {
        const d = Number(b.getAttribute('data-gkagdow'));
        const set = new Set(st.config.dias_laborales || []);
        if (set.has(d) && set.size > 1) set.delete(d); else set.add(d);
        st.config.dias_laborales = [...set].sort((a, b2) => a - b2);
        renderConfigPanel();
      };
    });
    art.querySelectorAll('[data-gkagdur]').forEach((b) => {
      b.onclick = () => { st.config.duracion_min = Number(b.getAttribute('data-gkagdur')); renderConfigPanel(); };
    });

    const step = (id, fn) => { document.getElementById(id).onclick = () => { fn(); renderConfigPanel(); }; };
    step('gkag-hi-m', () => { st.config.hora_inicio = Math.max(5, Number(st.config.hora_inicio) - 1); });
    step('gkag-hi-p', () => { st.config.hora_inicio = Math.min(Number(st.config.hora_fin) - 1, Number(st.config.hora_inicio) + 1); });
    step('gkag-hf-m', () => { st.config.hora_fin = Math.max(Number(st.config.hora_inicio) + 1, Number(st.config.hora_fin) - 1); });
    step('gkag-hf-p', () => { st.config.hora_fin = Math.min(23, Number(st.config.hora_fin) + 1); });
    step('gkag-cap-m', () => { st.config.capacidad_simultanea = Math.max(1, Number(st.config.capacidad_simultanea) - 1); });
    step('gkag-cap-p', () => { st.config.capacidad_simultanea = Math.min(10, Number(st.config.capacidad_simultanea) + 1); });

    document.getElementById('gkag-cfg-save').onclick = async () => {
      if (st.busy) return;
      st.busy = true;
      setStatus('Guardando horarios y recordatorios proactivos…');
      try {
        const mensaje = (document.getElementById('gkag-rem-msg')?.value || '').trim();
        const plantillaMeta = (document.getElementById('gkag-rem-tpl')?.value || 'recordatorio_cita').trim();
        const r = await postApi('agenda-config-guardar', {
          agendaActiva: st.agendaActiva,
          config: st.config,
          recordatorios: { ...st.recordatorios, mensaje, plantilla_meta: plantillaMeta },
        });
        st.agendaActiva = r.agendaActiva === true;
        st.config = r.config || st.config;
        st.recordatorios = r.recordatorios || st.recordatorios;
        st.panel = '';
        render();
        setStatus('Agenda y recordatorios guardados. El bot revisará citas cada 5 minutos.', 'ok');
      } catch (e) {
        setStatus('Error guardando configuración: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    document.getElementById('gkag-ics-save').onclick = async () => {
      if (st.busy) return;
      const url = (document.getElementById('gkag-ics-url')?.value || '').trim();
      if (!url.startsWith('https://')) { setStatus('La URL iCal debe empezar por https://', 'err'); return; }
      st.busy = true;
      setStatus('Validando y sincronizando calendario externo…');
      try {
        const r = await postApi('calendario', { op: 'conectar_ics', url });
        st.ext = { conectado: true, tipo: 'ics', total_bloques: r.total_bloques || 0 };
        document.getElementById('gkag-ics-url').value = '';
        st.panel = '';
        render();
        setStatus('Calendario conectado (' + (r.total_bloques || 0) + ' bloques ocupados sincronizados).', 'ok');
      } catch (e) {
        setStatus('No se pudo conectar iCal: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    document.getElementById('gkag-n-save').onclick = async () => {
      if (st.busy) return;
      const clienteNombre = (document.getElementById('gkag-n-cli')?.value || '').trim();
      if (clienteNombre.length < 2) { setStatus('Escribe el nombre del cliente o paciente.', 'err'); return; }
      st.busy = true;
      setStatus('Reservando cupo en tu agenda…');
      try {
        await postApi('agenda-cita-crear', {
          fecha: st.newFecha,
          hora: st.newHora,
          clienteNombre,
          servicio: (document.getElementById('gkag-n-srv')?.value || '').trim(),
          telefonoHint: (document.getElementById('gkag-n-tel')?.value || '').trim(),
          notas: (document.getElementById('gkag-n-not')?.value || '').trim(),
        });
        ['gkag-n-cli', 'gkag-n-srv', 'gkag-n-tel', 'gkag-n-not'].forEach((id) => {
          const x = document.getElementById(id); if (x) x.value = '';
        });
        st.panel = '';
        st.selFecha = st.newFecha;
        await cargarAgenda(true);
        setStatus('Cita agendada para ' + clienteNombre + ' (' + st.newFecha + ' ' + st.newHora + ').', 'ok');
      } catch (e) {
        setStatus('No se pudo agendar: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    document.querySelectorAll('[data-tab="gestiones"]').forEach((t) => {
      t.addEventListener('click', () => { if (st.user) cargarAgenda(true); });
    });

    aplicarVistaGestiones('agenda');
    render();
  }

  function init() {
    montar();
    if (window.firebase && firebase.auth) {
      firebase.auth().onAuthStateChanged((u) => {
        st.user = u || null;
        if (u) cargarAgenda(true);
        else { st.citas = []; render(); }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
