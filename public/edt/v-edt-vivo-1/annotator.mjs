export function buildAiPrompt({ notes = [], projectName = '', view = '', path = '', lang = 'es' } = {}) {
  const isEn = lang === 'en';
  const header = isEn
    ? `EDT Studio · Visual UI Change Request\nProject: ${projectName || 'General'}\nScreen: ${view || path || '/edt'}\n\nRequested changes (${notes.length}):`
    : `EDT Studio · Solicitud visual de cambios en interfaz\nProyecto: ${projectName || 'General'}\nPantalla: ${view || path || '/edt'}\n\nCambios solicitados (${notes.length}):`;
  const lines = notes.map((n, i) => {
    const idPart = n.componentId ? ` [data-edt-id="${n.componentId}"]` : '';
    const txtPart = n.label ? ` · "${n.label}"` : '';
    return `${i + 1}. ${n.selector || 'element'}${idPart}${txtPart}\n   -> ${n.note}`;
  });
  const footer = isEn
    ? '\nPlease review these UI elements, explain the exact code changes needed, and implement them.'
    : '\nPor favor revisa estos elementos de la interfaz, indica los cambios exactos en el código y aplícalos.';
  return [header, ...lines, footer].join('\n');
}

export function describeElement(el) {
  if (!el || !el.tagName) return { selector: 'element', componentId: '', label: '' };
  const target = el.closest?.('[data-edt-id]') || el;
  const tag = (target.tagName || 'div').toLowerCase();
  const id = target.id ? '#' + target.id : '';
  const clsRaw = typeof target.className === 'string' ? target.className.trim() : '';
  const cls = clsRaw ? '.' + clsRaw.split(/\s+/).filter(c => !c.startsWith('katu-')).slice(0, 2).join('.') : '';
  const label = (target.innerText || target.getAttribute?.('aria-label') || target.getAttribute?.('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return {
    selector: tag + id + cls,
    componentId: target.getAttribute?.('data-edt-id') || '',
    label
  };
}

export function createVisualAnnotator({ el, L, toast, micButton, getContext, onCreateTicket }) {
  let active = false;
  let picking = false;
  let selectedEl = null;
  let selectedInfo = null;
  let notes = [];
  let root = null;
  let maskNodes = null;
  let panel = null;

  function ensureRoot() {
    if (root) return root;
    root = document.createElement('div');
    root.id = 'edt-annotator-ui';
    root.className = 'ann-root';
    root.hidden = true;
    const top = el('div', { cls: 'ann-mask' });
    const bot = el('div', { cls: 'ann-mask' });
    const left = el('div', { cls: 'ann-mask' });
    const right = el('div', { cls: 'ann-mask' });
    const ring = el('div', { cls: 'ann-ring' });
    maskNodes = { top, bot, left, right, ring };
    panel = el('div', { cls: 'ann-panel stack' });
    root.append(top, bot, left, right, ring, panel);
    document.body.append(root);
    return root;
  }

  function updateSpotlight() {
    if (!maskNodes) return;
    const vw = window.innerWidth, vh = window.innerHeight;
    if (!selectedEl || !document.body.contains(selectedEl)) {
      maskNodes.top.style.cssText = `top:0;left:0;width:${vw}px;height:${vh}px`;
      maskNodes.bot.style.cssText = 'display:none';
      maskNodes.left.style.cssText = 'display:none';
      maskNodes.right.style.cssText = 'display:none';
      maskNodes.ring.style.cssText = 'display:none';
      return;
    }
    const r = selectedEl.getBoundingClientRect();
    const pad = 4;
    const t = Math.max(0, r.top - pad);
    const l = Math.max(0, r.left - pad);
    const b = Math.min(vh, r.bottom + pad);
    const ri = Math.min(vw, r.right + pad);
    const w = Math.max(0, ri - l);
    const h = Math.max(0, b - t);

    maskNodes.top.style.cssText = `top:0;left:0;width:${vw}px;height:${t}px`;
    maskNodes.bot.style.cssText = `top:${b}px;left:0;width:${vw}px;height:${Math.max(0, vh - b)}px`;
    maskNodes.left.style.cssText = `top:${t}px;left:0;width:${l}px;height:${h}px`;
    maskNodes.right.style.cssText = `top:${t}px;left:${ri}px;width:${Math.max(0, vw - ri)}px;height:${h}px`;
    maskNodes.ring.style.cssText = `top:${t}px;left:${l}px;width:${w}px;height:${h}px`;
  }

  function renderPanel() {
    ensureRoot();
    updateSpotlight();
    const noteIn = el('textarea', { placeholder: L('ann.notePh'), style: 'min-height:66px' });

    const saveCurrent = (continuePicking) => {
      const txt = noteIn.value.trim();
      if (!selectedInfo || !txt) return toast(L('ann.needNote'));
      notes.push({ ...selectedInfo, note: txt });
      selectedEl = null;
      selectedInfo = null;
      picking = continuePicking;
      renderPanel();
      if (continuePicking) toast(L('ann.tapNext'));
    };

    const shareAi = async () => {
      if (selectedInfo && noteIn.value.trim()) {
        notes.push({ ...selectedInfo, note: noteIn.value.trim() });
        selectedEl = null; selectedInfo = null;
      }
      if (!notes.length) return toast(L('ann.empty'));
      const ctx = getContext();
      const prompt = buildAiPrompt({ notes, projectName: ctx.projectName, view: ctx.view, path: location.pathname, lang: ctx.lang });
      let shared = false;
      if (navigator.share) {
        try { await navigator.share({ title: 'EDT Studio · AI Prompt', text: prompt }); shared = true; } catch {}
      }
      if (!shared) {
        try { await navigator.clipboard.writeText(prompt); toast(L('ann.copiedAi')); }
        catch { toast(L('clipboard.error')); }
      }
    };

    const makeTicket = () => {
      if (selectedInfo && noteIn.value.trim()) {
        notes.push({ ...selectedInfo, note: noteIn.value.trim() });
        selectedEl = null; selectedInfo = null;
      }
      if (!notes.length) return toast(L('ann.empty'));
      const ctx = getContext();
      const prompt = buildAiPrompt({ notes, projectName: ctx.projectName, view: ctx.view, path: location.pathname, lang: ctx.lang });
      const title = L('ann.ticketTitle', { count: notes.length })();
      stop();
      onCreateTicket({ title, goal: prompt });
    };

    const header = el('div', { cls: 'row-between' },
      el('strong', { style: 'font-size:.9rem' }, L('ann.title', { count: notes.length })),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: stop } }, L('common.close'))
    );

    const bodyNodes = [];
    if (picking && !selectedInfo) {
      bodyNodes.push(el('p', { cls: 'edt-hint' }, L('ann.pickHint')));
    } else if (selectedInfo) {
      bodyNodes.push(
        el('div', { cls: 'ev-item' },
          el('small', {}, selectedInfo.selector),
          el('strong', {}, selectedInfo.label || selectedInfo.componentId || selectedInfo.selector)
        ),
        noteIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => saveCurrent(true) } }, '+ ' + L('ann.addMore')()),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => saveCurrent(false) } }, L('ann.savePoint')),
          typeof micButton === 'function' ? micButton(noteIn) : false
        )
      );
    }

    if (notes.length) {
      bodyNodes.push(
        el('div', { cls: 'ann-list' }, ...notes.map((n, idx) =>
          el('div', { cls: 'ev-item row-between' },
            el('div', { style: 'min-width:0' },
              el('small', {}, `${idx + 1}. ${n.selector}`),
              el('span', {}, n.note)
            ),
            el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { notes.splice(idx, 1); renderPanel(); } } }, '×')
          )
        )),
        el('div', { cls: 'row-gap' },
          !picking && !selectedInfo ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { picking = true; renderPanel(); } } }, '+ ' + L('ann.addMore')()) : false,
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: shareAi } }, L('ann.shareAi')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: makeTicket } }, L('ann.createTicket'))
        )
      );
    }

    panel.replaceChildren(header, ...bodyNodes);
  }

  function onDocClick(e) {
    if (!active || !picking) return;
    if (root && root.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    selectedEl = e.target;
    selectedInfo = describeElement(e.target);
    picking = false;
    renderPanel();
  }

  function start() {
    ensureRoot();
    active = true;
    picking = true;
    selectedEl = null;
    selectedInfo = null;
    notes = [];
    root.hidden = false;
    document.addEventListener('click', onDocClick, true);
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);
    renderPanel();
    toast(L('ann.pickHint'));
  }

  function stop() {
    active = false;
    picking = false;
    selectedEl = null;
    selectedInfo = null;
    if (root) root.hidden = true;
    document.removeEventListener('click', onDocClick, true);
    window.removeEventListener('resize', updateSpotlight);
    window.removeEventListener('scroll', updateSpotlight, true);
  }

  return { start, stop, isActive: () => active };
}
