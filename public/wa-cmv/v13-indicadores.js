(function () {
  if (window.__GK13_IND_INIT) return;
  window.__GK13_IND_INIT = true;

  const LS_PREFIX = 'gk13_tel_v1_';
  const state = { uid: '', periodo: 'mes', buzz: null, consumo: null, heads: [], tickets: [], cargando: false };

  const SVG = {
    mic: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
    bolt: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
    warn: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
  };

  function lsKey(uid) { return LS_PREFIX + (uid || 'anon'); }
  function leerEventos(uid) {
    try { const a = JSON.parse(localStorage.getItem(lsKey(uid || state.uid)) || '[]'); return Array.isArray(a) ? a : []; }
    catch (_) { return []; }
  }
  function registrarEvento(tipo, meta) {
    const uid = state.uid || (window.firebase && firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.uid) || 'anon';
    const arr = leerEventos(uid);
    arr.push({ ts: Date.now(), tipo: String(tipo || 'accion'), meta: meta || {} });
    const cut = Date.now() - 35 * 86400000;
    try { localStorage.setItem(lsKey(uid), JSON.stringify(arr.filter((x) => x.ts >= cut).slice(-400))); } catch (_) {}
    if (document.getElementById('gk13-ind-root')) render();
  }

  async function postV11(action, body) {
    const u = window.firebase && firebase.auth && firebase.auth().currentUser;
    if (!u) return null;
    const tok = await u.getIdToken();
    const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok };
    try {
      if (window.firebase && firebase.appCheck) {
        const ac = await firebase.appCheck().getToken(false);
        if (ac && ac.token) headers['X-Firebase-AppCheck'] = ac.token;
      }
    } catch (_) {}
    const r = await fetch('/api/wa/v11/' + action, { method: 'POST', headers, body: JSON.stringify(body || {}) });
    if (!r.ok) return null;
    return r.json().catch(() => null);
  }

  function fmtNum(n) { return Math.max(0, Math.round(Number(n || 0))).toLocaleString('es-CO'); }
  function fmtCompact(n) {
    const v = Math.max(0, Number(n || 0));
    if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
    if (v >= 1000) return (v / 1000).toFixed(1) + 'k';
    return String(Math.round(v));
  }
  function fmtHoras(min) {
    const m = Math.max(0, Math.round(min));
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return r ? h + 'h ' + r + 'm' : h + 'h';
  }

  function sincronizarCardMes(c) {
    if (!c) return;
    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (c.periodo) setT('periodo-badge', c.periodo);
    setT('kpi-mensajes', fmtNum(c.mensajesUsados) + ' / ' + fmtNum(c.mensajesLimite));
    if (c.sesiones24h) setT('kpi-sesiones', fmtNum(c.sesiones24h));
    setT('kpi-capa0-pct', c.pctCeroCosto + '%');
    setT('kpi-tokens-ahorrados', fmtCompact(c.tokensAhorrados));
    setT('kpi-tokens', fmtCompact(c.tokensUsados));
  }

  function calcularMetricas() {
    const evs = leerEventos(state.uid);
    const now = Date.now();
    const lim = state.periodo === 'hoy' ? now - 86400000 : (state.periodo === 'semana' ? now - 7 * 86400000 : now - 30 * 86400000);
    const evFil = evs.filter((e) => e.ts >= lim);
    const r = (state.buzz && state.buzz.resumen) || {};
    const c = state.consumo || {
      periodo: (state.buzz && state.buzz.periodo) || '',
      planLabel: 'Plan Base',
      activo: true,
      mensajesUsados: Number(r.turnos_totales || 0),
      mensajesLimite: 1500,
      extraMsg: 0,
      pctMensajes: 0,
      alertaNivel: 'ok',
      tokensUsados: 0,
      tokensLimite: 1500000,
      pctTokens: 0,
      respuestasDeterministas: Number(r.turnos_totales || 0),
      turnosIa: 0,
      pctCeroCosto: 100,
      tokensAhorrados: 0,
      notasVoz: 0,
      erroresVoz: 0,
      vozHabilitada: true,
      sesiones24h: 0,
    };
    const turnosSrv = Math.max(Number(r.turnos_totales || 0), Number(c.mensajesUsados || 0));
    const turnos = state.periodo === 'mes' ? Math.max(turnosSrv, evFil.length) : evFil.length;
    const fuera = state.periodo === 'mes'
      ? Number(r.fuera_horario || 0)
      : evFil.filter((e) => { const h = new Date(e.ts).getHours(); return h < 8 || h >= 19; }).length;
    const aband = Number(r.abandonos_total || 0);
    const fric = Number(r.fricciones_pago || 0);
    const incid = aband + fric;
    const estPct = turnos > 0 ? Math.max(0, Math.min(100, Math.round(((turnos - Math.min(turnos, incid)) / turnos) * 100))) : 100;

    const activosHumano = state.heads.filter((h) => {
      const win = typeof h.windowOpen === 'boolean' ? h.windowOpen : Number(h.until || 0) > now;
      return !h.archived && win && h.human === true;
    }).length;
    const pendientesPago = state.tickets.filter((t) => {
      const s = String(t.status || t.estado || '').toUpperCase();
      return s.includes('PEND');
    }).length;

    const buckets = [];
    if (state.periodo === 'hoy') {
      const fr = [['00-06', 0, 6], ['06-12', 6, 12], ['12-18', 12, 18], ['18-24', 18, 24]];
      fr.forEach(([lbl, a, b]) => buckets.push({
        lbl, v: evFil.filter((e) => { const h = new Date(e.ts).getHours(); return h >= a && h < b; }).length,
      }));
    } else {
      const dias = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
      for (let i = 6; i >= 0; i--) {
        const d0 = new Date(now - i * 86400000); d0.setHours(0, 0, 0, 0);
        const t0 = d0.getTime(), t1 = t0 + 86400000;
        let v = evs.filter((e) => e.ts >= t0 && e.ts < t1).length;
        if (i === 0 && v === 0 && state.periodo === 'mes' && turnosSrv > 0) v = turnosSrv;
        buckets.push({ lbl: dias[d0.getDay()], v });
      }
    }
    return {
      c, turnos, minAhorro: turnos * 2.5, estPct, fuera, aband, fric,
      activosHumano, pendientesPago, buckets, periodoTxt: c.periodo || (state.buzz && state.buzz.periodo) || '',
    };
  }

  function svgBarras(buckets) {
    const W = 300, H = 104, padB = 20, maxV = Math.max(1, ...buckets.map((b) => b.v));
    const slot = W / buckets.length, bw = Math.min(28, slot * 0.56);
    const rects = buckets.map((b, i) => {
      const bh = Math.max(4, Math.round((b.v / maxV) * (H - padB - 16)));
      const x = Math.round(i * slot + (slot - bw) / 2), y = H - padB - bh;
      const col = b.v > 0 ? '#25d366' : 'rgba(255,255,255,.14)';
      return '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + bh + '" rx="5" fill="' + col + '"/>'
        + '<text x="' + (x + bw / 2) + '" y="' + (y - 4) + '" text-anchor="middle" fill="#cbd5e1" font-size="9" font-weight="700">' + b.v + '</text>'
        + '<text x="' + (x + bw / 2) + '" y="' + (H - 5) + '" text-anchor="middle" fill="#9aa7bd" font-size="9">' + b.lbl + '</text>';
    }).join('');
    return '<svg class="gk13-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Actividad">' + rects + '</svg>';
  }

  function svgDonut(pct, aband, fric) {
    const r = 34, circ = 2 * Math.PI * r, off = circ * (1 - pct / 100);
    return '<svg class="gk13-svg" viewBox="0 0 210 104" role="img" aria-label="Salud">'
      + '<circle cx="54" cy="52" r="' + r + '" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="10"/>'
      + '<circle cx="54" cy="52" r="' + r + '" fill="none" stroke="#25d366" stroke-width="10" stroke-linecap="round" stroke-dasharray="' + circ.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 54 52)"/>'
      + '<text x="54" y="56" text-anchor="middle" fill="#f3f6fb" font-size="15" font-weight="900">' + pct + '%</text>'
      + '<text x="108" y="34" fill="#cbd5e1" font-size="10" font-weight="700">Operación fluida</text>'
      + '<text x="108" y="54" fill="#ff8a33" font-size="10">Abandonos: ' + aband + '</text>'
      + '<text x="108" y="72" fill="#38bdf8" font-size="10">Fricción pago: ' + fric + '</text>'
      + '</svg>';
  }

  function irTab(tab) {
    const btn = document.querySelector('[data-tab="' + tab + '"]');
    if (btn) btn.click();
  }

  function render() {
    const root = document.getElementById('gk13-ind-root');
    if (!root) return;
    const m = calcularMetricas();
    const c = m.c;
    const pctBar = Math.min(100, Math.max(0, Number(c.pctMensajes || 0)));
    const lvlCls = c.alertaNivel === 'blocked' || c.alertaNivel === 'crit'
      ? 'is-crit'
      : (c.alertaNivel === 'warn' ? 'is-warn' : 'is-ok');

    const totMix = Math.max(1, Number(c.respuestasDeterministas || 0) + Number(c.turnosIa || 0) + Number(c.notasVoz || 0));
    const wDet = Math.round((Number(c.respuestasDeterministas || 0) / totMix) * 100);
    const wVoz = Math.round((Number(c.notasVoz || 0) / totMix) * 100);
    const wIa = Math.max(0, 100 - wDet - wVoz);

    const alertaHtml = c.alertaNivel !== 'ok'
      ? '<div class="gk13-alert ' + lvlCls + '">' + SVG.warn
        + '<span>'
        + (c.alertaNivel === 'blocked'
          ? 'Alcanzaste el 100% de tu cuota mensual. Agrega un paquete extra o sube de plan para mantener el asistente automático activo.'
          : 'Llevas ' + c.pctMensajes + '% de tu cuota mensual (' + fmtNum(c.mensajesUsados) + ' de ' + fmtNum(c.mensajesLimite) + '). Suma un paquete antes del corte.')
        + '</span>'
        + '<a class="gk13-cta" href="/planes.html?origen=cuota">Ampliar cuota</a></div>'
      : '';

    const mkPill = (id, lbl) => '<button type="button" class="gk13-pill ' + (state.periodo === id ? 'is-on' : '') + '" data-gk13-per="' + id + '">' + lbl + '</button>';

    root.innerHTML =
      '<div class="gk13-head">'
        + '<div class="gk13-title-col">'
          + '<h3 class="gk13-title"><span class="gk13-dot"></span><b class="gki-geo">GEO</b><b class="gki-katu">KATU</b> · Consumo y Cuota</h3>'
          + '<span class="gk13-plan-tag">' + c.planLabel + (c.activo ? ' · Activo' : ' · Pausado') + '</span>'
        + '</div>'
        + '<div class="gk13-pills">' + mkPill('hoy', 'Hoy') + mkPill('semana', '7 días') + mkPill('mes', 'Mes') + '</div>'
      + '</div>'

      + '<div class="gk13-quota">'
        + '<div class="gk13-q-row">'
          + '<span>Cuota mensual de respuestas (' + (m.periodoTxt || 'Mes actual') + ')</span>'
          + '<strong>' + fmtNum(c.mensajesUsados) + ' / ' + fmtNum(c.mensajesLimite) + ' <em class="gk13-pct ' + lvlCls + '">(' + c.pctMensajes + '%)</em></strong>'
        + '</div>'
        + '<div class="gk13-bar"><div class="gk13-bar-fill ' + lvlCls + '" style="width:' + pctBar + '%"></div></div>'
        + '<div class="gk13-q-sub">'
          + '<span>' + SVG.bolt + ' Tokens IA: <b>' + fmtCompact(c.tokensUsados) + '</b> / ' + fmtCompact(c.tokensLimite) + ' (' + c.pctTokens + '%)</span>'
          + '<span>' + SVG.mic + ' Notas de voz: <b>' + fmtNum(c.notasVoz) + '</b>' + (c.vozHabilitada ? '' : ' (desact.)') + '</span>'
        + '</div>'
        + alertaHtml
      + '</div>'

      + '<div class="gk13-mix">'
        + '<div class="gk13-q-row">'
          + '<span>Eficiencia del motor (ahorro en tokens)</span>'
          + '<strong>' + c.pctCeroCosto + '% a costo $0 IA</strong>'
        + '</div>'
        + '<div class="gk13-segbar" aria-label="Distribución de respuestas">'
          + '<span class="is-det" style="width:' + (totMix === 1 && !c.mensajesUsados ? 100 : wDet) + '%"></span>'
          + '<span class="is-ia" style="width:' + (totMix === 1 && !c.mensajesUsados ? 0 : wIa) + '%"></span>'
          + '<span class="is-voz" style="width:' + (totMix === 1 && !c.mensajesUsados ? 0 : wVoz) + '%"></span>'
        + '</div>'
        + '<div class="gk13-legend">'
          + '<span><i class="is-det"></i>Reglas $0: <b>' + fmtNum(c.respuestasDeterministas) + '</b></span>'
          + '<span><i class="is-ia"></i>IA: <b>' + fmtNum(c.turnosIa) + '</b></span>'
          + '<span><i class="is-voz"></i>Voz: <b>' + fmtNum(c.notasVoz) + '</b></span>'
          + '<span class="gk13-sav">Ahorro est.: <b>' + fmtCompact(c.tokensAhorrados) + ' tok</b></span>'
        + '</div>'
      + '</div>'

      + '<div class="gk13-kpis">'
        + '<div class="gk13-kpi"><div class="gk13-kpi-l">Atendidos</div><div class="gk13-kpi-v grn">' + fmtNum(m.turnos) + '</div><div class="gk13-kpi-s">Turnos / gestiones</div></div>'
        + '<div class="gk13-kpi"><div class="gk13-kpi-l">Tiempo ahorrado</div><div class="gk13-kpi-v org">' + fmtHoras(m.minAhorro) + '</div><div class="gk13-kpi-s">Est. 2.5 min/chat</div></div>'
        + '<div class="gk13-kpi"><div class="gk13-kpi-l">Estabilidad</div><div class="gk13-kpi-v sky">' + m.estPct + '%</div><div class="gk13-kpi-s">Sin fricción crítica</div></div>'
        + '<div class="gk13-kpi"><div class="gk13-kpi-l">Fuera de horario</div><div class="gk13-kpi-v">' + fmtNum(m.fuera) + '</div><div class="gk13-kpi-s">Captados 24/7</div></div>'
      + '</div>'

      + '<div class="gk13-charts">'
        + '<div class="gk13-box"><div class="gk13-box-h"><span>Ritmo de actividad</span><span>' + (state.periodo === 'hoy' ? 'Franjas' : 'Últimos 7 días') + '</span></div>' + svgBarras(m.buckets) + '</div>'
        + '<div class="gk13-box"><div class="gk13-box-h"><span>Salud operativa</span><span>' + (m.periodoTxt || 'Actual') + '</span></div>' + svgDonut(m.estPct, m.aband, m.fric) + '</div>'
      + '</div>'

      + '<div class="gk13-foot">'
        + '<div class="gk13-jumps">'
          + '<button type="button" class="gk13-jump" id="gk13-go-chats">Chats atención: <strong>' + m.activosHumano + '</strong></button>'
          + '<button type="button" class="gk13-jump" id="gk13-go-pagos">Pagos por verificar: <strong>' + m.pendientesPago + '</strong></button>'
        + '</div>'
        + '<div class="gk13-f-acts">'
          + '<a class="gk13-btn" href="/planes.html?origen=panel">Planes / +1.500</a>'
          + '<button type="button" class="gk13-btn" id="gk13-copy-rep">Copiar</button>'
          + '<button type="button" class="gk13-btn pri" id="gk13-ref-ind">' + (state.cargando ? '…' : 'Actualizar') + '</button>'
        + '</div>'
      + '</div>';

    root.querySelectorAll('[data-gk13-per]').forEach((b) => b.addEventListener('click', () => {
      state.periodo = b.getAttribute('data-gk13-per');
      render();
    }));
    const bRef = root.querySelector('#gk13-ref-ind');
    if (bRef) bRef.addEventListener('click', cargarDatos);
    const bCh = root.querySelector('#gk13-go-chats');
    if (bCh) bCh.addEventListener('click', () => irTab('handoff'));
    const bPg = root.querySelector('#gk13-go-pagos');
    if (bPg) bPg.addEventListener('click', () => irTab('gestiones'));
    const bCop = root.querySelector('#gk13-copy-rep');
    if (bCop) bCop.addEventListener('click', () => {
      const txt = 'GEOKATU · Consumo y Ahorro (' + state.periodo.toUpperCase() + ')\n'
        + 'Cuota: ' + fmtNum(c.mensajesUsados) + '/' + fmtNum(c.mensajesLimite) + ' (' + c.pctMensajes + '%)\n'
        + 'Motor $0 IA: ' + c.pctCeroCosto + '% | Notas voz: ' + c.notasVoz + ' | Ahorro est.: ' + fmtHoras(m.minAhorro) + ' | Estabilidad: ' + m.estPct + '%';
      if (navigator.clipboard) {
        navigator.clipboard.writeText(txt).then(() => {
          bCop.textContent = 'Copiado';
          setTimeout(() => { bCop.textContent = 'Copiar'; }, 1200);
        }).catch(() => {});
      }
    });
  }

  async function cargarDatos() {
    if (state.cargando) return;
    state.cargando = true;
    render();
    try {
      const [bRes, hRes, tRes] = await Promise.all([
        postV11('buzz-informe', {}),
        postV11('bandeja', {}),
        postV11('tickets-conciliacion', {}),
      ]);
      if (bRes && bRes.informe) state.buzz = bRes.informe;
      if (bRes && bRes.consumo) {
        state.consumo = bRes.consumo;
        sincronizarCardMes(bRes.consumo);
      }
      if (hRes && Array.isArray(hRes.heads)) state.heads = hRes.heads;
      if (tRes && Array.isArray(tRes.tickets)) state.tickets = tRes.tickets;
    } catch (_) {}
    state.cargando = false;
    render();
  }

  function montar() {
    if (document.getElementById('gk13-ind-root')) return;
    const host = document.querySelector('#view-estado .view-inner') || document.querySelector('#view-estado');
    if (!host) return;
    const box = document.createElement('section');
    box.id = 'gk13-ind-root';
    box.className = 'gk13-card';
    box.setAttribute('aria-label', 'Consumo, cuota y ahorro');
    const cardMes = document.getElementById('card-actividad-mes');
    if (cardMes && cardMes.parentNode === host) host.insertBefore(box, cardMes);
    else host.appendChild(box);
    render();
  }

  window.GK13 = { registrarEvento, leerEventos, refrescarIndicadores: cargarDatos };

  document.addEventListener('DOMContentLoaded', () => {
    montar();
    const hookAuth = () => {
      if (window.firebase && firebase.auth) {
        firebase.auth().onAuthStateChanged((u) => {
          state.uid = u ? u.uid : '';
          montar();
          if (u) cargarDatos();
        });
      }
    };
    hookAuth();
    setTimeout(hookAuth, 900);
  });
})();
