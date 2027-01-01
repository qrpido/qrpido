(() => {
  if (window.__VIDEKODE_BRIDGE_V4__) return;
  window.__VIDEKODE_BRIDGE_V4__ = true;
  let active = false;
  let box = null, hLine = null, vLine = null, badge = null;

  const cleanPath = () =>
    ((location.pathname || '/').replace(/\/+$/, '') || '/') + (location.search || '');

  const ensureNodes = () => {
    if (box) return;
    box = document.createElement('div');
    Object.assign(box.style, {
      position: 'fixed', pointerEvents: 'none', zIndex: '2147483645',
      border: '2px solid #2563eb', background: 'rgba(37, 99, 235, 0.16)',
      borderRadius: '4px', display: 'none', boxSizing: 'border-box'
    });
    hLine = document.createElement('div');
    Object.assign(hLine.style, {
      position: 'fixed', left: '0', right: '0', height: '1px', pointerEvents: 'none',
      zIndex: '2147483644', borderTop: '1px dashed rgba(37, 99, 235, 0.72)', display: 'none'
    });
    vLine = document.createElement('div');
    Object.assign(vLine.style, {
      position: 'fixed', top: '0', bottom: '0', width: '1px', pointerEvents: 'none',
      zIndex: '2147483644', borderLeft: '1px dashed rgba(37, 99, 235, 0.72)', display: 'none'
    });
    badge = document.createElement('div');
    Object.assign(badge.style, {
      position: 'fixed', pointerEvents: 'none', zIndex: '2147483646',
      background: '#1d4ed8', color: '#ffffff', padding: '3px 7px', borderRadius: '5px',
      font: '600 11px/1.2 ui-monospace, SFMono-Regular, monospace', display: 'none',
      whiteSpace: 'nowrap', maxWidth: '88vw', overflow: 'hidden', textOverflow: 'ellipsis',
      boxShadow: '0 4px 12px rgba(29, 78, 216, 0.35)'
    });
    document.documentElement.append(hLine, vLine, box, badge);
  };

  const selOf = el => {
    if (!el || el.nodeType !== 1) return '';
    if (el.id) return el.tagName.toLowerCase() + '#' + el.id;
    const cls = typeof el.className === 'string'
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.')
      : '';
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  };

  const hideGuides = () => {
    if (!box) return;
    box.style.display = hLine.style.display = vLine.style.display = badge.style.display = 'none';
  };

  const paint = el => {
    ensureNodes();
    if (!el) { hideGuides(); return; }
    const r = el.getBoundingClientRect();
    Object.assign(box.style, {
      display: 'block', left: r.left + 'px', top: r.top + 'px',
      width: r.width + 'px', height: r.height + 'px'
    });
    Object.assign(hLine.style, { display: 'block', top: (r.top + r.height / 2) + 'px' });
    Object.assign(vLine.style, { display: 'block', left: (r.left + r.width / 2) + 'px' });
    badge.textContent = `${selOf(el)} | ${Math.round(r.width)}x${Math.round(r.height)} px`;
    Object.assign(badge.style, {
      display: 'block',
      left: Math.max(6, Math.min(r.left, innerWidth - 180)) + 'px',
      top: Math.max(6, r.top > 28 ? r.top - 24 : r.bottom + 6) + 'px'
    });
  };

  const send = (type, payload) => {
    try { window.parent?.postMessage({ source: 'videkode-bridge', type, payload }, '*'); } catch {}
  };

  let lastRoute = cleanPath();
  const emitRoute = () => {
    const cur = cleanPath();
    if (cur !== lastRoute) { lastRoute = cur; send('route', { path: cur, url: location.href }); }
  };
  window.addEventListener('popstate', emitRoute);
  window.addEventListener('hashchange', emitRoute);
  setInterval(emitRoute, 700);

  window.addEventListener('message', e => {
    const d = e.data;
    if (!d || d.target !== 'videkode-bridge') return;
    if (d.type === 'ping') send('pong', { url: location.href, path: cleanPath() });
    if (d.type === 'toggle') {
      active = !!d.active;
      if (!active) hideGuides();
    }
    if (d.type === 'clear') hideGuides();
  });

  document.addEventListener('click', e => {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.target;
    paint(el);
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const rx = Math.max(0, Math.min(100, (r.left / w) * 100));
    const ry = Math.max(0, Math.min(100, (r.top / h) * 100));
    const rw = Math.max(1, Math.min(100 - rx, (r.width / w) * 100));
    const rh = Math.max(1, Math.min(100 - ry, (r.height / h) * 100));
    send('inspect', {
      selector: selOf(el),
      tag: el.tagName.toLowerCase(),
      text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 90),
      size: Math.round(r.width) + 'x' + Math.round(r.height) + ' px',
      padding: cs.padding,
      radius: cs.borderRadius,
      path: cleanPath(),
      rect: { x: rx, y: ry, w: rw, h: rh },
      pinX: Math.max(4, Math.min(96, rx + rw)),
      pinY: Math.max(4, Math.min(96, ry))
    });
  }, true);

  send('ready', { url: location.href, path: cleanPath() });
})();
