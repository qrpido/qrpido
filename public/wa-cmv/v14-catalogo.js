(function () {
  if (window.__GK14_CAT_INIT) return;
  window.__GK14_CAT_INIT = true;

  const MONEDAS = ['COP', 'USD', 'VES', 'BRL', 'MXN', 'ARS', 'CLP'];
  const st = {
    user: null,
    items: [],
    filter: 'todos',
    q: '',
    busy: false,
    showForm: false,
    editId: '',
    moneda: 'COP',
    status: 'Inicia sesión para gestionar tu catálogo express.',
    tone: '',
  };

  const SVG = {
    plus: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    play: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
    ref: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/></svg>',
    edit: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
  };

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt !== undefined && txt !== null) n.textContent = String(txt);
    return n;
  }

  function fmtPrecio(v, mon) {
    const m = String(mon || 'COP').toUpperCase();
    const dec = (m === 'COP' || m === 'CLP') ? 0 : 2;
    const sym = { COP: '$', CLP: '$', USD: 'US$', VES: 'Bs. ', BRL: 'R$ ', MXN: '$', ARS: '$' }[m] || '$';
    return sym + Number(v || 0).toLocaleString('es-CO', { minimumFractionDigits: dec, maximumFractionDigits: dec })
      + ((m === 'COP' || m === 'CLP' || m === 'MXN' || m === 'ARS') ? ' ' + m : '');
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

  function setStatus(txt, tone) {
    st.status = txt || '';
    st.tone = tone || '';
    const n = document.getElementById('gkcat-status');
    if (n) { n.textContent = st.status; n.className = 'gkcat-status' + (st.tone ? ' is-' + st.tone : ''); }
  }

  function irAlSimulador(textoPrueba) {
    const sub = document.querySelector('[data-subtab="simulador"]');
    if (sub) sub.click();
    setTimeout(() => {
      const inp = document.getElementById('input-sim-msg');
      const form = document.getElementById('form-simulador');
      if (inp) {
        inp.value = textoPrueba || '¿Qué productos tienen disponibles y cuánto cuestan?';
        inp.focus();
        if (form && typeof form.requestSubmit === 'function') form.requestSubmit();
      }
    }, 120);
  }

  async function cargarCatalogo(silent) {
    if (!st.user) return;
    if (!silent) setStatus('Sincronizando catálogo con motor WhatsApp…');
    try {
      const d = await postApi('catalogo-express-listar', {});
      st.items = Array.isArray(d.items) ? d.items : [];
      render();
      if (!silent) {
        setStatus(st.items.length
          ? st.items.length + ' ítem(s) listos. Toca el estado para marcar Agotado en 1 segundo.'
          : 'Sin ítems todavía. Agrega tu primer producto o servicio arriba.', 'ok');
      }
    } catch (e) {
      if (!silent) setStatus('Error cargando catálogo: ' + e.message, 'err');
    }
  }

  function abrirForm(item) {
    st.showForm = true;
    st.editId = item ? item.id : '';
    st.moneda = (item && item.moneda) || st.moneda || 'COP';
    render();
    const setV = (id, v) => { const x = document.getElementById(id); if (x) x.value = v; };
    setV('gkcat-f-nom', item ? item.nombre : '');
    setV('gkcat-f-pre', item ? String(item.precio || '') : '');
    setV('gkcat-f-cat', item ? (item.categoria || 'General') : 'General');
    setV('gkcat-f-stk', item ? String(item.stock_actual ?? 10) : '10');
    setV('gkcat-f-alt', item ? (item.alternativa || '') : '');
    document.getElementById('gkcat-f-nom')?.focus();
  }

  function render() {
    const root = document.getElementById('gkcat-root');
    if (!root) return;
    const dispCnt = st.items.filter((x) => x.disponible).length;
    const agoCnt = st.items.length - dispCnt;

    const cPill = document.getElementById('gkcat-counts');
    if (cPill) cPill.textContent = dispCnt + ' disp. · ' + agoCnt + ' agot.';

    root.querySelectorAll('[data-gkcatf]').forEach((b) => {
      b.classList.toggle('is-active', b.getAttribute('data-gkcatf') === st.filter);
    });

    const fBox = document.getElementById('gkcat-form');
    if (fBox) {
      fBox.hidden = !st.showForm;
      const ttl = document.getElementById('gkcat-f-title');
      if (ttl) ttl.textContent = st.editId ? 'Editar ítem del catálogo' : 'Nuevo producto o servicio';
      fBox.querySelectorAll('[data-gkcatm]').forEach((b) => {
        b.classList.toggle('is-active', b.getAttribute('data-gkcatm') === st.moneda);
      });
    }

    const list = document.getElementById('gkcat-list');
    if (!list) return;
    list.replaceChildren();

    const q = st.q.trim().toLowerCase();
    const rows = st.items.filter((x) => {
      if (st.filter === 'disp' && !x.disponible) return false;
      if (st.filter === 'ago' && x.disponible) return false;
      if (q && !(x.nombre + ' ' + x.categoria + ' ' + x.alternativa).toLowerCase().includes(q)) return false;
      return true;
    });

    if (!rows.length) {
      list.append(el('div', 'gki-empty',
        st.items.length ? 'Sin resultados para este filtro.' : 'Tu catálogo express está vacío. Pulsa "+ Nuevo ítem" para cargar tus productos o servicios clave.'));
      return;
    }

    for (const item of rows) {
      const card = el('div', 'gkcat-row' + (item.disponible ? '' : ' is-ago'));
      const left = el('div', 'gkcat-info');
      const l1 = el('div', 'gkcat-l1');
      l1.append(el('strong', '', item.nombre), el('span', 'gkcat-cat', item.categoria || 'General'));
      const l2 = el('div', 'gkcat-l2');
      l2.append(
        el('span', 'gkcat-price', fmtPrecio(item.precio, item.moneda)),
        el('span', 'gkcat-stk', 'Stock: ' + item.stock_actual)
      );
      left.append(l1, l2);
      if (item.alternativa) {
        left.append(el('span', 'gkcat-alt', 'Si se agota sugiere: ' + item.alternativa));
      }

      const acts = el('div', 'gkcat-acts');
      const bTog = el('button', 'gkcat-tog ' + (item.disponible ? 'is-on' : 'is-off'), item.disponible ? 'Disponible' : 'Agotado');
      bTog.type = 'button';
      bTog.disabled = st.busy;
      bTog.onclick = async () => {
        if (st.busy) return;
        st.busy = true;
        const nextAgo = item.disponible;
        setStatus((nextAgo ? 'Marcando agotado: ' : 'Reactivando: ') + item.nombre + '…');
        try {
          await postApi('catalogo-express-toggle', { id: item.id, agotado: nextAgo });
          item.agotado_manual = nextAgo;
          item.disponible = !nextAgo;
          if (!nextAgo && item.stock_actual <= 0) item.stock_actual = 10;
          render();
          setStatus(item.nombre + (nextAgo ? ' marcado AGOTADO en vivo.' : ' disponible de nuevo en WhatsApp.'), 'ok');
          if (window.GK13 && window.GK13.registrarEvento) window.GK13.registrarEvento('catalogo_toggle', { id: item.id, agotado: nextAgo });
        } catch (e) {
          setStatus('Error cambiando estado: ' + e.message, 'err');
        } finally {
          st.busy = false;
        }
      };

      const bEd = el('button', 'gki-btn-ico gki-btn-sq');
      bEd.type = 'button';
      bEd.title = 'Editar precio o alternativa';
      bEd.innerHTML = SVG.edit;
      bEd.onclick = () => abrirForm(item);

      const bTry = el('button', 'gki-btn-ico gki-btn-sq');
      bTry.type = 'button';
      bTry.title = 'Probar este ítem en el Simulador';
      bTry.innerHTML = SVG.play;
      bTry.onclick = () => irAlSimulador('Hola, ¿tienen ' + item.nombre + ' y cuánto vale?');

      acts.append(bTog, bEd, bTry);
      card.append(left, acts);
      list.append(card);
    }
  }

  function montar() {
    if (document.getElementById('gkcat-root')) return;
    const host = document.querySelector('#subpanel-playbooks .view-inner');
    if (!host) return;

    const art = el('article', 'card glass gkcat-shell');
    art.id = 'gkcat-root';
    art.setAttribute('aria-label', 'Editor express de catálogo y stock');
    art.innerHTML =
      '<div class="gkcat-top">'
        + '<div class="gkcat-tw">'
          + '<span class="gkc-brand"><b class="gki-geo">GEO</b><b class="gki-katu">KATU</b> · Catálogo Express</span>'
          + '<span class="gkcat-pill" id="gkcat-counts">0 disp. · 0 agot.</span>'
        + '</div>'
        + '<div class="gkcat-top-acts">'
          + '<button type="button" class="gkc-scan-btn is-main" id="gkcat-btn-new">' + SVG.plus + '<span>Nuevo ítem</span></button>'
          + '<button type="button" class="gki-btn-ico" id="gkcat-btn-sim">' + SVG.play + '<span>Probar</span></button>'
          + '<button type="button" class="gki-btn-ico gki-btn-sq" id="gkcat-btn-ref" title="Actualizar catálogo" aria-label="Actualizar catálogo">' + SVG.ref + '</button>'
        + '</div>'
      + '</div>'
      + '<div class="gkcat-form" id="gkcat-form" hidden>'
        + '<strong class="gkcat-ftitle" id="gkcat-f-title">Nuevo producto o servicio</strong>'
        + '<div class="gkcat-fgrid">'
          + '<input type="text" id="gkcat-f-nom" class="gkc-inp" placeholder="Nombre (ej. Pollo asado entero / Limpieza dental)" maxlength="120" />'
          + '<input type="number" id="gkcat-f-pre" class="gkc-inp" placeholder="Precio" step="0.01" min="0" />'
          + '<input type="text" id="gkcat-f-cat" class="gkc-inp" placeholder="Categoría (ej. Combos)" maxlength="60" />'
          + '<input type="number" id="gkcat-f-stk" class="gkc-inp" placeholder="Stock inicial" min="0" />'
        + '</div>'
        + '<div class="gkcat-mon-bar">'
          + MONEDAS.map((m) => '<button type="button" class="v-chip" data-gkcatm="' + m + '">' + m + '</button>').join('')
        + '</div>'
        + '<input type="text" id="gkcat-f-alt" class="gkc-inp" placeholder="Alternativa automática si se agota (opcional, ej. Medio pollo + papas)" maxlength="140" />'
        + '<div class="gkcat-facts">'
          + '<button type="button" class="btn-primary btn-xs" id="gkcat-f-save">Guardar en catálogo</button>'
          + '<button type="button" class="btn-ghost btn-xs" id="gkcat-f-cancel">Cancelar</button>'
        + '</div>'
      + '</div>'
      + '<p class="gkcat-status" id="gkcat-status" role="status">' + st.status + '</p>'
      + '<div class="gki-search">'
        + '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'
        + '<input type="search" id="gkcat-search" placeholder="Buscar producto, servicio o categoría…" autocomplete="off" />'
      + '</div>'
      + '<div class="v-filter-chips gki-seg" role="group" aria-label="Filtrar catálogo">'
        + '<button type="button" class="v-chip is-active" data-gkcatf="todos">Todos</button>'
        + '<button type="button" class="v-chip" data-gkcatf="disp">Disponibles</button>'
        + '<button type="button" class="v-chip" data-gkcatf="ago">Agotados</button>'
      + '</div>'
      + '<div class="gkcat-list" id="gkcat-list"></div>';

    host.insertBefore(art, host.firstChild);

    document.getElementById('gkcat-btn-new').onclick = () => abrirForm(null);
    document.getElementById('gkcat-btn-sim').onclick = () => irAlSimulador('');
    document.getElementById('gkcat-btn-ref').onclick = () => cargarCatalogo(false);
    document.getElementById('gkcat-f-cancel').onclick = () => { st.showForm = false; st.editId = ''; render(); };
    document.getElementById('gkcat-search').oninput = (ev) => { st.q = ev.target.value; render(); };

    art.querySelectorAll('[data-gkcatf]').forEach((b) => {
      b.onclick = () => { st.filter = b.getAttribute('data-gkcatf') || 'todos'; render(); };
    });
    art.querySelectorAll('[data-gkcatm]').forEach((b) => {
      b.onclick = () => { st.moneda = b.getAttribute('data-gkcatm') || 'COP'; render(); };
    });

    document.getElementById('gkcat-f-save').onclick = async () => {
      if (st.busy) return;
      const nombre = (document.getElementById('gkcat-f-nom')?.value || '').trim();
      const precio = Number(document.getElementById('gkcat-f-pre')?.value || 0);
      if (nombre.length < 2) { setStatus('Escribe al menos 2 caracteres para el nombre.', 'err'); return; }
      st.busy = true;
      setStatus('Guardando ítem y actualizando índice del bot…');
      try {
        await postApi('catalogo-express-guardar', {
          id: st.editId || '',
          nombre,
          precio,
          moneda: st.moneda,
          categoria: (document.getElementById('gkcat-f-cat')?.value || 'General').trim(),
          stock_actual: Number(document.getElementById('gkcat-f-stk')?.value || 0),
          alternativa: (document.getElementById('gkcat-f-alt')?.value || '').trim(),
        });
        st.showForm = false;
        st.editId = '';
        await cargarCatalogo(true);
        setStatus('Guardado y publicado al instante en WhatsApp.', 'ok');
      } catch (e) {
        setStatus('No se pudo guardar: ' + e.message, 'err');
      } finally {
        st.busy = false;
      }
    };

    document.querySelectorAll('[data-subtab="playbooks"]').forEach((t) => {
      t.addEventListener('click', () => { if (st.user) cargarCatalogo(true); });
    });

    render();
  }

  function init() {
    montar();
    if (window.firebase && firebase.auth) {
      firebase.auth().onAuthStateChanged((u) => {
        st.user = u || null;
        if (u) cargarCatalogo(true);
        else { st.items = []; render(); }
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
