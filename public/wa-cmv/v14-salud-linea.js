(function () {
  if (window.__GK14_SALUD_INIT) return;
  window.__GK14_SALUD_INIT = true;

  const CATS = ['UTILITY', 'MARKETING', 'AUTHENTICATION'];
  const LANGS = ['es', 'es_CO', 'es_MX', 'en_US', 'pt_BR'];
  const VARS = ['{{1}}', '{{2}}', '{{3}}'];

  const st = {
    user: null,
    busy: false,
    salud: null,
    plantillas: [],
    showForm: false,
    editIdx: -1,
    fCat: 'UTILITY',
    fLang: 'es',
    status: 'Inicia sesión para consultar la salud de tu línea WhatsApp.',
    tone: '',
  };

  const SVG = {
    pulse: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>',
    pause: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    play: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
    ref: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    copy: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
    edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    del: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
  };

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function setStatus(txt, tone) {
    st.status = txt || '';
    st.tone = tone || '';
    const n = document.getElementById('gksal-status');
    if (n) {
      n.textContent = st.status;
      n.className = 'gksal-status' + (st.tone ? ' is-' + st.tone : '');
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

  async function cargarSalud(silent) {
    if (!st.user) return;
    if (!silent) setStatus('Verificando señal Meta, bóveda y ventanas 24 h…');
    try {
      const d = await postApi('salud-linea', {});
      st.salud = d.salud || null;
      st.plantillas = Array.isArray(st.salud?.plantillas) ? st.salud.plantillas.slice() : [];
      render();
      if (!silent) setStatus('Diagnóstico de línea actualizado.', 'ok');
    } catch (e) {
      if (!silent) setStatus('No se pudo leer el estado de línea: ' + e.message, 'err');
    }
  }

  async function guardarPausa(nextPausado) {
    if (st.busy || !st.user) return;
    const msgInp = document.getElementById('gksal-pausa-msg');
    const mensaje = (msgInp ? msgInp.value : (st.salud?.mensajePausa || '')).trim();
    st.busy = true;
    setStatus(nextPausado ? 'Activando pausa global del asistente…' : 'Reanudando piloto automático…');
    try {
      const r = await postApi('pausa-global', { pausado: nextPausado, mensaje });
      if (st.salud) {
        st.salud.pausado = r.pausado === true;
        st.salud.mensajePausa = r.mensaje || mensaje;
        st.salud.pausadoEnMs = r.actualizado_en_ms || Date.now();
        st.salud.semaforo = !st.salud.conectado ? 'sin_conectar'
          : (st.salud.pausado ? 'pausado' : (st.salud.enviosFallidos >= 3 ? 'alerta' : 'saludable'));
      }
      render();
      setStatus(r.pausado
        ? 'Asistente en pausa global. Tus mensajes entrantes pasan a atención manual.'
        : 'Piloto automático activo de nuevo en tu línea.', 'ok');
      if (window.GK13 && window.GK13.registrarEvento) {
        window.GK13.registrarEvento('pausa_global', { pausado: r.pausado === true });
      }
    } catch (e) {
      setStatus('Error cambiando pausa global: ' + e.message, 'err');
    } finally {
      st.busy = false;
    }
  }

  async function persistirPlantillas(nuevaLista, msgOk) {
    if (st.busy || !st.user) return;
    st.busy = true;
    setStatus('Guardando plantillas de reactivación…');
    try {
      const r = await postApi('plantillas-guardar', { plantillas: nuevaLista });
      st.plantillas = Array.isArray(r.plantillas) ? r.plantillas : nuevaLista;
      st.showForm = false;
      st.editIdx = -1;
      render();
      setStatus(msgOk || 'Plantillas sincronizadas.', 'ok');
    } catch (e) {
      setStatus('Error guardando plantillas: ' + e.message, 'err');
    } finally {
      st.busy = false;
    }
  }

  function abrirFormPlantilla(idx) {
    st.showForm = true;
    st.editIdx = typeof idx === 'number' ? idx : -1;
    const cur = st.editIdx >= 0 ? st.plantillas[st.editIdx] : null;
    st.fCat = (cur && cur.categoria) || 'UTILITY';
    st.fLang = (cur && cur.idioma) || 'es';
    render();
    const nInp = document.getElementById('gksal-tpl-nom');
    const tInp = document.getElementById('gksal-tpl-txt');
    if (nInp) nInp.value = cur ? (cur.nombre || '') : '';
    if (tInp) tInp.value = cur ? (cur.texto || '') : '';
    if (nInp) nInp.focus();
  }

  function insertarVar(tok) {
    const ta = document.getElementById('gksal-tpl-txt');
    if (!ta) return;
    const a = typeof ta.selectionStart === 'number' ? ta.selectionStart : ta.value.length;
    const b = typeof ta.selectionEnd === 'number' ? ta.selectionEnd : ta.value.length;
    ta.value = ta.value.slice(0, a) + tok + ta.value.slice(b);
    ta.focus();
    ta.setSelectionRange(a + tok.length, a + tok.length);
  }

  function render() {
    const root = document.getElementById('gksal-root');
    if (!root) return;
    const s = st.salud || {
      semaforo: 'sin_conectar',
      conectado: false,
      pausado: false,
      tokenOk: false,
      metaAppLista: false,
      coexistencia: false,
      phoneIdMask: '',
      wabaMask: '',
      mensajePausa: 'En este momento nuestro equipo está fuera de horario. Te responderemos apenas volvamos.',
      ventanasActivas: 0,
      ventanasVencidas: 0,
      enviosFallidos: 0,
    };

    const SEM = {
      saludable: { cls: 'is-ok', lbl: 'Línea saludable' },
      pausado: { cls: 'is-warn', lbl: 'Asistente en pausa' },
      alerta: { cls: 'is-err', lbl: 'Alerta de envíos' },
      sin_conectar: { cls: 'is-off', lbl: 'Sin conectar' },
    }[s.semaforo] || { cls: 'is-off', lbl: 'Sin conectar' };

    const pill = document.getElementById('gksal-sem-pill');
    if (pill) {
      pill.className = 'gksal-sem ' + SEM.cls;
      pill.textContent = SEM.lbl;
    }

    const checks = document.getElementById('gksal-checks');
    if (checks) {
      checks.replaceChildren();
      const rows = [
        ['App Meta', s.metaAppLista ? 'Lista' : 'Pendiente', s.metaAppLista],
        ['Token bóveda', s.tokenOk ? 'Cifrado' : 'Falta', s.tokenOk],
        ['ID Número', s.phoneIdMask || 'Sin asignar', Boolean(s.phoneIdMask)],
        ['Coexistencia', s.coexistencia ? 'Activa' : 'Cloud API', s.conectado],
      ];
      for (const [k, v, ok] of rows) {
        const c = el('div', 'gksal-chk ' + (ok ? 'is-ok' : 'is-off'));
        c.append(el('span', 'gksal-chk-k', k), el('strong', 'gksal-chk-v', v));
        checks.append(c);
      }
    }

    const setT = (id, v) => { const n = document.getElementById(id); if (n) n.textContent = String(v); };
    setT('gksal-k-act', s.ventanasActivas || 0);
    setT('gksal-k-ven', s.ventanasVencidas || 0);
    setT('gksal-k-err', s.enviosFallidos || 0);

    const bPausa = document.getElementById('gksal-btn-pausa');
    if (bPausa) {
      bPausa.className = 'gksal-pause-btn ' + (s.pausado ? 'is-resume' : 'is-pause');
      bPausa.innerHTML = (s.pausado ? SVG.play : SVG.pause)
        + '<span>' + (s.pausado ? 'Reanudar piloto automático' : 'Pausar asistente global') + '</span>';
    }
    const msgInp = document.getElementById('gksal-pausa-msg');
    if (msgInp && document.activeElement !== msgInp && s.mensajePausa) {
      msgInp.value = s.mensajePausa;
    }

    const fBox = document.getElementById('gksal-tpl-form');
    if (fBox) {
      fBox.hidden = !st.showForm;
      const ft = document.getElementById('gksal-tpl-ftitle');
      if (ft) ft.textContent = st.editIdx >= 0 ? 'Editar plantilla de reactivación' : 'Nueva plantilla de reactivación (> 24 h)';
      fBox.querySelectorAll('[data-gkcat]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-gkcat') === st.fCat);
      });
      fBox.querySelectorAll('[data-gklang]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-gklang') === st.fLang);
      });
    }

    const tList = document.getElementById('gksal-tpl-list');
    if (tList) {
      tList.replaceChildren();
      if (!st.plantillas.length) {
        tList.append(el('div', 'gki-empty', 'Aún no hay plantillas guardadas. Crea una para reabrir chats vencidos (> 24 h).'));
      } else {
        st.plantillas.forEach((tpl, idx) => {
          const row = el('div', 'gksal-tpl-row');
          const top = el('div', 'gksal-tpl-top');
          const idWrap = el('div', 'gksal-tpl-id');
          idWrap.append(
            el('strong', '', tpl.nombre || ('plantilla_' + (idx + 1))),
            el('span', 'gksal-tpl-tag', (tpl.categoria || 'UTILITY') + ' · ' + (tpl.idioma || 'es'))
          );
          const acts = el('div', 'gksal-tpl-acts');

          const bCop = el('button', 'gki-btn-ico gki-btn-sq');
          bCop.type = 'button';
          bCop.title = 'Copiar texto de plantilla';
          bCop.innerHTML = SVG.copy;
          bCop.onclick = () => {
            if (navigator.clipboard) {
              navigator.clipboard.writeText(tpl.texto || '').then(() => setStatus('Plantilla "' + tpl.nombre + '" copiada.', 'ok')).catch(() => {});
            }
          };

          const bEd = el('button', 'gki-btn-ico gki-btn-sq');
          bEd.type = 'button';
          bEd.title = 'Editar plantilla';
          bEd.innerHTML = SVG.edit;
          bEd.onclick = () => abrirFormPlantilla(idx);

          const bDel = el('button', 'gki-btn-ico gki-btn-sq gksal-btn-del');
          bDel.type = 'button';
          bDel.title = 'Eliminar plantilla';
          bDel.innerHTML = SVG.del;
          bDel.onclick = () => {
            const next = st.plantillas.filter((_, i) => i !== idx);
            persistirPlantillas(next, 'Plantilla eliminada.');
          };

          acts.append(bCop, bEd, bDel);
          top.append(idWrap, acts);
          row.append(top, el('p', 'gksal-tpl-txt', tpl.texto || ''));
          tList.append(row);
        });
      }
    }
  }

  function montar() {
    if (document.getElementById('gksal-root')) return;
    const host = document.querySelector('#view-conexiones .view-inner');
    if (!host) return;

    const art = el('article', 'card glass gksal-shell');
    art.id = 'gksal-root';
    art.setAttribute('aria-label', 'Salud de línea WhatsApp y pausa global');
    art.innerHTML =
      '<div class="gksal-top">'
        + '<div class="gksal-tw">'
          + '<span class="gkc-brand">' + SVG.pulse + ' <b class="gki-geo">GEO</b><b class="gki-katu">KATU</b> · Salud de Línea</span>'
          + '<span class="gksal-sem is-off" id="gksal-sem-pill">Sin conectar</span>'
        + '</div>'
        + '<button type="button" class="gki-btn-ico gki-btn-sq" id="gksal-btn-ref" title="Actualizar estado" aria-label="Actualizar estado">' + SVG.ref + '</button>'
      + '</div>'

      + '<div class="gksal-checks" id="gksal-checks"></div>'

      + '<div class="gksal-kpis">'
        + '<button type="button" class="gksal-kpi is-ok" data-gksal-jump="handoff"><strong id="gksal-k-act">0</strong><span>Ventanas 24 h</span></button>'
        + '<button type="button" class="gksal-kpi is-hist" data-gksal-jump="handoff"><strong id="gksal-k-ven">0</strong><span>Historial &gt; 24 h</span></button>'
        + '<button type="button" class="gksal-kpi is-err" data-gksal-jump="handoff"><strong id="gksal-k-err">0</strong><span>Envíos fallidos</span></button>'
      + '</div>'

      + '<div class="gksal-box">'
        + '<div class="gksal-box-hd"><b>Control de Pausa Global</b><span>Sin desconectar tu número</span></div>'
        + '<textarea id="gksal-pausa-msg" class="gkc-ta" rows="2" maxlength="260" placeholder="Mensaje de ausencia o atención manual…"></textarea>'
        + '<div class="gksal-pause-row">'
          + '<button type="button" class="gksal-pause-btn is-pause" id="gksal-btn-pausa">' + SVG.pause + '<span>Pausar asistente global</span></button>'
          + '<button type="button" class="btn-ghost btn-xs" id="gksal-btn-save-msg">Solo guardar mensaje</button>'
        + '</div>'
      + '</div>'

      + '<div class="gksal-box">'
        + '<div class="gksal-box-hd">'
          + '<b>Plantillas de Reactivación (&gt; 24 h)</b>'
          + '<button type="button" class="gkc-scan-btn is-main" id="gksal-btn-new-tpl">' + SVG.plus + '<span>Nueva</span></button>'
        + '</div>'
        + '<p class="gksal-help">Cuando un chat supera la ventana libre de 24 h de Meta, solo se puede reabrir con una plantilla aprobada en WhatsApp Manager.</p>'
        + '<div class="gksal-tpl-form" id="gksal-tpl-form" hidden>'
          + '<strong class="gkcat-ftitle" id="gksal-tpl-ftitle">Nueva plantilla</strong>'
          + '<input type="text" id="gksal-tpl-nom" class="gkc-inp" placeholder="nombre_plantilla_meta (minúsculas y guión bajo)" maxlength="60" />'
          + '<div class="gksal-chips-row">'
            + CATS.map((c) => '<button type="button" class="v-chip" data-gkcat="' + c + '">' + c + '</button>').join('')
          + '</div>'
          + '<div class="gksal-chips-row">'
            + LANGS.map((l) => '<button type="button" class="v-chip" data-gklang="' + l + '">' + l + '</button>').join('')
          + '</div>'
          + '<div class="gksal-chips-row">'
            + VARS.map((v) => '<button type="button" class="gk13-pb-chip" data-gkvar="' + v + '">+' + v + '</button>').join('')
          + '</div>'
          + '<textarea id="gksal-tpl-txt" class="gkc-ta" rows="3" maxlength="500" placeholder="Hola {{1}}, tu pedido en {{2}} sigue listo…"></textarea>'
          + '<div class="gksal-pause-row">'
            + '<button type="button" class="btn-primary btn-xs" id="gksal-tpl-save">Guardar plantilla</button>'
            + '<button type="button" class="btn-ghost btn-xs" id="gksal-tpl-cancel">Cancelar</button>'
          + '</div>'
        + '</div>'
        + '<div class="gksal-tpl-list" id="gksal-tpl-list"></div>'
      + '</div>'
      + '<p class="gksal-status" id="gksal-status" role="status">' + st.status + '</p>';

    const cardAct = document.getElementById('card-activacion-facil');
    if (cardAct && cardAct.parentNode === host) host.insertBefore(art, cardAct.nextSibling);
    else host.appendChild(art);

    document.getElementById('gksal-btn-ref').onclick = () => cargarSalud(false);
    document.getElementById('gksal-btn-pausa').onclick = () => guardarPausa(!(st.salud && st.salud.pausado));
    document.getElementById('gksal-btn-save-msg').onclick = () => guardarPausa(Boolean(st.salud && st.salud.pausado));
    document.getElementById('gksal-btn-new-tpl').onclick = () => abrirFormPlantilla(-1);
    document.getElementById('gksal-tpl-cancel').onclick = () => { st.showForm = false; st.editIdx = -1; render(); };

    art.querySelectorAll('[data-gksal-jump]').forEach((b) => {
      b.onclick = () => {
        const t = document.querySelector('[data-tab="' + b.getAttribute('data-gksal-jump') + '"]');
        if (t) t.click();
      };
    });
    art.querySelectorAll('[data-gkcat]').forEach((b) => {
      b.onclick = () => { st.fCat = b.getAttribute('data-gkcat') || 'UTILITY'; render(); };
    });
    art.querySelectorAll('[data-gklang]').forEach((b) => {
      b.onclick = () => { st.fLang = b.getAttribute('data-gklang') || 'es'; render(); };
    });
    art.querySelectorAll('[data-gkvar]').forEach((b) => {
      b.onclick = () => insertarVar(b.getAttribute('data-gkvar') || '');
    });

    document.getElementById('gksal-tpl-save').onclick = () => {
      const nombre = (document.getElementById('gksal-tpl-nom')?.value || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const texto = (document.getElementById('gksal-tpl-txt')?.value || '').trim();
      if (nombre.length < 2) { setStatus('Escribe un nombre válido para la plantilla.', 'err'); return; }
      if (texto.length < 8) { setStatus('Escribe el contenido de la plantilla (mín. 8 caracteres).', 'err'); return; }
      const item = {
        id: (st.editIdx >= 0 && st.plantillas[st.editIdx]?.id) || ('tpl_' + Date.now().toString(36)),
        nombre,
        categoria: st.fCat,
        idioma: st.fLang,
        texto,
      };
      const next = st.plantillas.slice();
      if (st.editIdx >= 0) next[st.editIdx] = item;
      else next.unshift(item);
      persistirPlantillas(next.slice(0, 12), 'Plantilla guardada.');
    };

    document.querySelectorAll('[data-tab="conexiones"]').forEach((t) => {
      t.addEventListener('click', () => { if (st.user) cargarSalud(true); });
    });

    render();
  }

  function init() {
    montar();
    if (window.firebase && firebase.auth) {
      firebase.auth().onAuthStateChanged((u) => {
        st.user = u || null;
        if (u) cargarSalud(true);
        else { st.salud = null; st.plantillas = []; render(); }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
