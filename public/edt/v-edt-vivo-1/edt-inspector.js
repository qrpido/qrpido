(() => {
  if (window.__EDT_INSPECTOR__) return;
  const sc = document.currentScript;
  const state = {
    sessionId: sc?.dataset?.edtSession || '',
    projectId: sc?.dataset?.edtProject || '',
    editMode: sc?.dataset?.edtMode === '1',
    lastEl: null
  };
  window.__EDT_INSPECTOR__ = state;

  function describe(node) {
    const el = node?.closest?.('[data-edt-id]') || node;
    const tag = (el?.tagName || 'div').toLowerCase();
    const id = el?.id ? '#' + el.id : '';
    const clsRaw = typeof el?.className === 'string' ? el.className.trim() : '';
    const cls = clsRaw ? '.' + clsRaw.split(/\s+/).slice(0, 2).join('.') : '';
    const label = (el?.innerText || el?.getAttribute?.('aria-label') || el?.getAttribute?.('placeholder') || '').trim().slice(0, 60);
    return {
      componentId: el?.getAttribute?.('data-edt-id') || '',
      path: location.pathname && location.pathname !== 'srcdoc' ? location.pathname : '/',
      selector: tag + id + cls,
      id: el?.id || '',
      cls: clsRaw ? clsRaw.split(/\s+/)[0] : '',
      label
    };
  }

  function intercept(e) {
    if (!state.editMode) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    if (state.lastEl?.style) state.lastEl.style.outline = '';
    const target = e.target?.closest?.('[data-edt-id]') || e.target;
    state.lastEl = target;
    if (target?.style) target.style.outline = '2px solid #ff6b00';
    window.parent?.postMessage({
      type: 'edt:select',
      sessionId: state.sessionId,
      projectId: state.projectId,
      payload: describe(e.target)
    }, '*');
  }

  window.addEventListener('message', e => {
    if (e.source !== window.parent) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (state.sessionId && d.sessionId !== state.sessionId) return;
    if (d.type === 'edt:mode') {
      state.editMode = !!d.editMode;
      if (!state.editMode && state.lastEl?.style) { state.lastEl.style.outline = ''; state.lastEl = null; }
    }
  });

  document.addEventListener('click', intercept, true);
  document.addEventListener('submit', intercept, true);
})();
