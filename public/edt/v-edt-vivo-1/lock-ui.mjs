// UI táctil de bloqueo local (PIN 4-8 dígitos y Patrón 3x3 estilo Binance).
// 100% inline SVG, cero emojis, cero <select>, cero alert/confirm.

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(doc, tag, attrs = {}) {
  const n = doc.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

export function createPatternPad({ doc = document, onChange = null, onComplete = null } = {}) {
  const size = 240;
  const coords = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      coords.push({ id: r * 3 + c, x: 40 + c * 80, y: 40 + r * 80 });
    }
  }
  const svg = svgEl(doc, 'svg', {
    viewBox: `0 0 ${size} ${size}`,
    width: size,
    height: size,
    role: 'application',
    'aria-label': 'Patrón de desbloqueo 3x3'
  });
  svg.style.touchAction = 'none';
  svg.style.userSelect = 'none';
  svg.style.display = 'block';
  svg.style.margin = '0 auto';
  svg.style.background = 'rgba(16,21,33,.65)';
  svg.style.borderRadius = '18px';
  svg.style.border = '1px solid rgba(255,255,255,.12)';

  const path = svgEl(doc, 'polyline', {
    fill: 'none',
    stroke: '#ff6b00',
    'stroke-width': 6,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    points: ''
  });
  svg.appendChild(path);

  const rings = [];
  const dots = [];
  for (const pt of coords) {
    const ring = svgEl(doc, 'circle', {
      cx: pt.x, cy: pt.y, r: 22,
      fill: 'rgba(255,255,255,.04)',
      stroke: 'rgba(255,255,255,.22)',
      'stroke-width': 2
    });
    const dot = svgEl(doc, 'circle', {
      cx: pt.x, cy: pt.y, r: 7,
      fill: '#94a3b8'
    });
    svg.appendChild(ring);
    svg.appendChild(dot);
    rings.push(ring);
    dots.push(dot);
  }

  let seq = [];
  let drawing = false;

  const paint = () => {
    const ptsStr = seq.map(i => `${coords[i].x},${coords[i].y}`).join(' ');
    path.setAttribute('points', ptsStr);
    for (let i = 0; i < 9; i++) {
      const on = seq.includes(i);
      rings[i].setAttribute('stroke', on ? '#ff6b00' : 'rgba(255,255,255,.22)');
      rings[i].setAttribute('fill', on ? 'rgba(255,107,0,.18)' : 'rgba(255,255,255,.04)');
      dots[i].setAttribute('fill', on ? '#ff8c2b' : '#94a3b8');
    }
    if (typeof onChange === 'function') onChange([...seq]);
  };

  const hitAt = (clientX, clientY) => {
    const rect = svg.getBoundingClientRect?.();
    if (!rect || !rect.width || !rect.height) return -1;
    const x = ((clientX - rect.left) / rect.width) * size;
    const y = ((clientY - rect.top) / rect.height) * size;
    for (const pt of coords) {
      if (Math.hypot(x - pt.x, y - pt.y) <= 28) return pt.id;
    }
    return -1;
  };

  const pushPoint = id => {
    if (id < 0 || seq.includes(id)) return;
    seq.push(id);
    paint();
  };

  const finish = () => {
    if (!drawing) return;
    drawing = false;
    const result = [...seq];
    if (typeof onComplete === 'function') onComplete(result);
  };

  svg.addEventListener?.('pointerdown', e => {
    e.preventDefault?.();
    drawing = true;
    seq = [];
    paint();
    svg.setPointerCapture?.(e.pointerId);
    pushPoint(hitAt(e.clientX, e.clientY));
  });
  svg.addEventListener?.('pointermove', e => {
    if (!drawing) return;
    pushPoint(hitAt(e.clientX, e.clientY));
  });
  svg.addEventListener?.('pointerup', finish);
  svg.addEventListener?.('pointercancel', finish);

  return {
    node: svg,
    getSequence: () => [...seq],
    reset: () => { seq = []; drawing = false; paint(); }
  };
}

export function createPinPad({ el, lang = 'es', minLen = 4, maxLen = 6, onSubmit }) {
  let digits = '';
  const dotsWrap = el('div', { cls: 'row-gap', style: 'justify-content:center;padding:8px 0' });
  const renderDots = () => {
    dotsWrap.replaceChildren(
      ...Array.from({ length: minLen }, (_, i) =>
        el('span', {
          style: `width:14px;height:14px;border-radius:99px;border:2px solid ${i < digits.length ? 'var(--accent,#ff6b00)' : 'var(--line)'};background:${i < digits.length ? 'var(--accent,#ff6b00)' : 'transparent'};display:inline-block`
        })
      )
    );
  };
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'];
  const grid = el(
    'div',
    { style: 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;max-width:240px;margin:0 auto' },
    ...keys.map(k =>
      el(
        'button',
        {
          cls: k === 'OK' ? 'btn primary' : 'btn ghost',
          type: 'button',
          style: 'min-height:48px;font-size:1.05rem',
          on: {
            click: () => {
              if (k === 'C') {
                digits = digits.slice(0, -1);
                renderDots();
                return;
              }
              if (k === 'OK') {
                if (digits.length >= minLen && typeof onSubmit === 'function') onSubmit(digits);
                return;
              }
              if (digits.length < maxLen) {
                digits += k;
                renderDots();
                if (digits.length === minLen && minLen === maxLen && typeof onSubmit === 'function') onSubmit(digits);
              }
            }
          }
        },
        k === 'C' ? (lang === 'en' ? 'Del' : 'Borrar') : k
      )
    )
  );
  renderDots();
  return {
    node: el('div', { cls: 'stack' }, dotsWrap, grid),
    getValue: () => digits,
    reset: () => { digits = ''; renderDots(); }
  };
}
