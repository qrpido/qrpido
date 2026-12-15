import { crearKatu } from './katu-personaje.mjs?v=katu09';
import { normState, computeDependencyStatus } from './hierarchy.mjs?v=gk26';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v != null && v !== false) n.setAttribute(k, String(v));
  }
  for (const c of kids.flat()) {
    if (c != null && c !== false) n.append(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return n;
}

export function evaluateKatuState({ view = 'inicio', proj = null, projects = [], online = true, liveFull = false, now = Date.now(), staleMs = 24 * 60 * 60 * 1000 } = {}) {
  if (liveFull) return { hidden: true, mood: 'guide', msgKey: 'katu.msgPreview', vars: {}, ctaKey: '', action: 'none' };
  if (!online) return { mood: 'alert', signKey: 'katu.signStop', msgKey: 'katu.msgOffline', vars: {}, ctaKey: 'katu.ctaPlatMap', action: 'platformMap' };

  if (view === 'proyecto' && proj) {
    const tickets = proj.tickets || [];
    if (!tickets.length) {
      return { mood: 'guide', msgKey: 'katu.msgNoTasks', vars: {}, ctaKey: 'katu.ctaNewTask', action: 'newTask' };
    }
    const depMap = computeDependencyStatus(tickets);
    const reviews = tickets.filter(t => normState(t.state) === 'revision' || t.deliveryState === 'recibida');
    const blocked = tickets.filter(t => normState(t.state) === 'bloqueado' || depMap.get(t.id)?.isDepBlocked);
    const available = tickets.filter(t => depMap.get(t.id)?.isAvailable).sort((a, b) => a.id.localeCompare(b.id));
    const approved = tickets.filter(t => normState(t.state) === 'aprobado').length;
    const pct = Math.round((approved / tickets.length) * 100);

    if (reviews.length > 0) {
      return {
        mood: 'alert', signKey: 'katu.signReview',
        msgKey: 'katu.msgReview', vars: { count: reviews.length },
        ctaKey: 'katu.ctaReview', action: 'openTicket', targetId: reviews[0].id,
        highlightSelector: '#edt-active-ticket'
      };
    }
    if (blocked.length > 0) {
      return {
        mood: 'sad', signKey: 'katu.signStop',
        msgKey: 'katu.msgBlocked', vars: { count: blocked.length },
        ctaKey: 'katu.ctaBlocked', action: 'filterBlocked', targetId: blocked[0].id
      };
    }
    const lastEvByTicket = new Map();
    for (const ev of proj.events || []) {
      const tid = ev?.ticketId || ev?.ticket;
      const ts = Date.parse(ev?.at || '');
      if (tid && Number.isFinite(ts) && ts > (lastEvByTicket.get(tid) || 0)) lastEvByTicket.set(tid, ts);
    }
    const stalled = tickets.filter(t => {
      if (normState(t.state) !== 'activo') return false;
      const tsRaw = typeof t.updatedAt === 'number' ? t.updatedAt : Date.parse(t.updatedAt || '');
      const lastTs = Math.max(Number.isFinite(tsRaw) ? tsRaw : 0, lastEvByTicket.get(t.id) || 0);
      return lastTs > 0 && (now - lastTs) >= staleMs;
    });
    if (stalled.length > 0) {
      return {
        mood: 'sad', signKey: 'katu.signStalled',
        msgKey: 'katu.msgStalled', vars: { count: stalled.length, id: stalled[0].id },
        ctaKey: 'katu.ctaNext', ctaVars: { id: stalled[0].id },
        action: 'openTicket', targetId: stalled[0].id,
        highlightSelector: '#edt-active-ticket'
      };
    }
    if (pct === 100) {
      return {
        mood: 'happy', signKey: 'katu.signWin',
        msgKey: 'katu.msgWin', vars: {},
        ctaKey: 'katu.ctaMap', action: 'projectMap'
      };
    }
    const milestones = [25, 50, 75, 100];
    const target = milestones.find(m => pct < m) || 100;
    const left = Math.max(1, Math.ceil((target / 100) * tickets.length) - approved);
    if (available.length > 0 && left <= 2) {
      return {
        mood: 'excited', signKey: 'katu.signGo',
        msgKey: 'katu.msgAlmost', vars: { left, target, id: available[0].id },
        ctaKey: 'katu.ctaNext', ctaVars: { id: available[0].id },
        action: 'openTicket', targetId: available[0].id
      };
    }
    if (available.length > 0) {
      return {
        mood: 'excited',
        msgKey: 'katu.msgReady', vars: { count: available.length, id: available[0].id },
        ctaKey: 'katu.ctaNext', ctaVars: { id: available[0].id },
        action: 'openTicket', targetId: available[0].id
      };
    }
    return { mood: 'guide', msgKey: 'katu.msgReady', vars: { count: tickets.length - approved, id: tickets[0].id }, ctaKey: 'katu.ctaMap', action: 'projectMap' };
  }

  if (view === 'agentes') {
    return { mood: 'guide', msgKey: 'katu.msgTeam', vars: {}, ctaKey: 'katu.ctaDrive', action: 'openDrive' };
  }
  if (view === 'vivo') {
    return { mood: 'guide', msgKey: 'katu.msgPreview', vars: {}, ctaKey: 'katu.ctaInspect', action: 'toggleDevice' };
  }
  if (!projects.length) {
    return { mood: 'excited', msgKey: 'katu.msgNoProj', vars: {}, ctaKey: 'katu.ctaNewProj', action: 'newProject' };
  }
  return { mood: 'happy', msgKey: 'katu.msgPickProj', vars: { count: projects.length }, ctaKey: 'katu.ctaPlatMap', action: 'platformMap' };
}

export function resolveKatuCommand(rawQuery, { proj = null } = {}) {
  const q = String(rawQuery || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const tickets = proj?.tickets || [];
  const depMap = computeDependencyStatus(tickets);
  const avail = tickets.filter(t => depMap.get(t.id)?.isAvailable).sort((a, b) => a.id.localeCompare(b.id));
  const blocked = tickets.filter(t => normState(t.state) === 'bloqueado' || depMap.get(t.id)?.isDepBlocked);

  if (!q || /ayuda|help|faq|pregunta|como|how/.test(q)) {
    return { action: 'faq', replyKey: 'katu.ansFallback', vars: {} };
  }
  if (/sigue|next|disponible|available|hacer|libre|ready/.test(q)) {
    if (avail.length) return { action: 'openTicket', targetId: avail[0].id, replyKey: 'katu.ansNext', vars: { id: avail[0].id } };
    return { action: 'none', replyKey: 'katu.ansNoneAvail', vars: {} };
  }
  if (/bloq|block|detenid|stop|fren/.test(q)) {
    if (blocked.length) return { action: 'filterBlocked', targetId: blocked[0].id, replyKey: 'katu.ansBlocked', vars: { count: blocked.length } };
    return { action: 'none', replyKey: 'katu.ansNoBlocked', vars: {} };
  }
  if (/mapa|map|ruta|grafo|nivel/.test(q)) {
    return { action: proj ? 'projectMap' : 'platformMap', replyKey: 'katu.ctaMap', vars: {} };
  }
  if (/nueva tarea|new task|crear tarea|ticket/.test(q)) {
    return { action: proj ? 'newTask' : 'newProject', replyKey: proj ? 'katu.ctaNewTask' : 'katu.ctaNewProj', vars: {} };
  }
  if (/drive|puente|bridge|llave|key|agente/.test(q)) {
    return { action: 'openDrive', replyKey: 'katu.ctaDrive', vars: {} };
  }
  if (/previa|preview|vivo|movil|mobile|pc|desktop/.test(q)) {
    return { action: 'openPreview', replyKey: 'katu.ctaInspect', vars: {} };
  }
  if (/revis|review|entreg|aprob/.test(q)) {
    const rev = tickets.find(t => normState(t.state) === 'revision' || t.deliveryState === 'recibida');
    if (rev) return { action: 'openTicket', targetId: rev.id, replyKey: 'katu.msgReview', vars: { count: 1 } };
  }
  return { action: 'none', replyKey: 'katu.ansFallback', vars: {} };
}

export function buildKatuSvg(mood = 'happy', signText = '') {
  const accent = mood === 'sad' ? '#f59e0b' : mood === 'alert' ? '#ef4444' : mood === 'happy' ? '#00ff64' : '#ff6b00';
  const svg = svgEl('svg', { viewBox: '0 0 72 72', class: 'katu-svg katu-mood-' + mood, 'aria-hidden': 'true' });

  // Antena con pulso
  svg.append(
    svgEl('line', { x1: 36, y1: 15, x2: 36, y2: 7, stroke: accent, 'stroke-width': 3, 'stroke-linecap': 'round' }),
    svgEl('circle', { cx: 36, cy: 6, r: 4, fill: accent, class: 'katu-antenna' })
  );

  // Cuerpo geométrico redondeado estilo GEOKATU
  svg.append(
    svgEl('rect', { x: 14, y: 15, width: 44, height: 40, rx: 15, fill: '#111827', stroke: accent, 'stroke-width': 2.6 }),
    svgEl('rect', { x: 20, y: 22, width: 32, height: 22, rx: 8, fill: '#07090e', stroke: 'rgba(255,255,255,0.12)', 'stroke-width': 1 })
  );

  // Ojos según emoción
  if (mood === 'sad') {
    svg.append(
      svgEl('path', { d: 'M 25 32 Q 29 29 32 32', fill: 'none', stroke: accent, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
      svgEl('path', { d: 'M 40 32 Q 43 29 47 32', fill: 'none', stroke: accent, 'stroke-width': 2.4, 'stroke-linecap': 'round' }),
      svgEl('path', { d: 'M 30 40 Q 36 36 42 40', fill: 'none', stroke: accent, 'stroke-width': 2.2, 'stroke-linecap': 'round' })
    );
  } else if (mood === 'alert') {
    svg.append(
      svgEl('circle', { cx: 29, cy: 31, r: 3.4, fill: accent }),
      svgEl('circle', { cx: 43, cy: 31, r: 3.4, fill: accent }),
      svgEl('line', { x1: 31, y1: 39, x2: 41, y2: 39, stroke: accent, 'stroke-width': 2.4, 'stroke-linecap': 'round' })
    );
  } else if (mood === 'happy' || mood === 'excited') {
    svg.append(
      svgEl('path', { d: 'M 26 32 Q 29 27 32 32', fill: 'none', stroke: accent, 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
      svgEl('path', { d: 'M 40 32 Q 43 27 46 32', fill: 'none', stroke: accent, 'stroke-width': 2.5, 'stroke-linecap': 'round' }),
      svgEl('path', { d: 'M 29 37 Q 36 43 43 37', fill: 'none', stroke: accent, 'stroke-width': 2.4, 'stroke-linecap': 'round' })
    );
  } else {
    svg.append(
      svgEl('circle', { cx: 29, cy: 32, r: 3, fill: '#38bdf8' }),
      svgEl('circle', { cx: 43, cy: 32, r: 3, fill: '#38bdf8' }),
      svgEl('path', { d: 'M 31 38 Q 36 41 41 38', fill: 'none', stroke: '#38bdf8', 'stroke-width': 2, 'stroke-linecap': 'round' })
    );
  }

  // Cartel pequeño flotante si hay estado de aviso
  if (signText) {
    svg.append(
      svgEl('rect', { x: 10, y: 54, width: 52, height: 15, rx: 6, fill: accent }),
      svgEl('text', { x: 36, y: 64.5, 'text-anchor': 'middle', fill: '#0b0e14', 'font-size': '8.2', 'font-weight': '800', 'font-family': 'Arial,system-ui,sans-serif' }, signText.slice(0, 10))
    );
  }
  return svg;
}

function katuActionIcon(name) {
  const paths = {
    Next: [
      'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
      'M7 3v4M17 3v4M3 10h18M9 15l2 2 4-4'
    ],
    Blocked: [
      'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
      'M5.7 5.7l12.6 12.6'
    ],
    Map: [
      'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z',
      'M15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
    ],
    Help: [
      'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Z',
      'M9 9a3 3 0 0 1 6 0c0 2-3 2-3 5M12 17h.01'
    ]
  };

  const icon = svgEl('svg', {
    viewBox: '0 0 24 24',
    class: 'katu-action-icon',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.8',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true'
  });

  for (const d of paths[name]) {
    icon.appendChild(svgEl('path', { d }));
  }
  return icon;
}

export function createKatuController({ el, L, micButton, onAction }) {
  let root = null;
  let open = false;
  let customReply = null;
  let lastCtx = null;

  function highlight(sel) {
    if (!sel) return;
    const target = document.querySelector(sel);
    if (!target) return;
    target.classList.remove('katu-spot');
    void target.offsetWidth;
    target.classList.add('katu-spot');
    setTimeout(() => target.classList.remove('katu-spot'), 2400);
  }

  function ensureRoot() {
    if (!root) {
      root = document.getElementById('katu-root');
      if (!root) {
        root = document.createElement('div');
        root.id = 'katu-root';
        root.className = 'katu-dock';
        document.body.append(root);
      }
    }
    return root;
  }

  function update(ctx) {
    lastCtx = ctx;
    const host = ensureRoot();
    if (!ctx.enabled || !ctx.loggedIn) {
      host.hidden = true;
      host.replaceChildren();
      return;
    }
    const st = evaluateKatuState(ctx);
    if (st.hidden) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    const signTxt = st.signKey ? L(st.signKey)() : '';
    const hasAlert = st.mood === 'sad' || st.mood === 'alert' || st.mood === 'excited';

    const fab = el('button', {
      cls: 'katu-fab' + (ctx.online === false ? ' is-sleeping' : hasAlert ? ' has-alert' : ''),
      type: 'button',
      'aria-label': L('katu.open'),
      on: { click: () => { open = !open; customReply = null; update(lastCtx); } }
    }, crearKatu(ctx.online === false ? 'sleep' : st.mood, 54));
    if (signTxt && ctx.online !== false) {
      fab.title = signTxt;
      fab.setAttribute('aria-label', L('katu.open')() + ' · ' + signTxt);
    }

    host.classList.toggle('katu-expanded', open);
    if (!open) {
      host.replaceChildren(fab);
      return;
    }

    const askIn = el('input', { type: 'text', placeholder: L('katu.askPh') });
    const runQuery = text => {
      const cmd = resolveKatuCommand(text, { proj: ctx.proj });
      customReply = L(cmd.replyKey, cmd.vars);
      if (cmd.action && cmd.action !== 'none') {
        open = false;
        update(lastCtx);
        onAction(cmd.action, cmd.targetId);
        return;
      }
      update(lastCtx);
    };
    askIn.addEventListener('keydown', e => {
      if (e.key === 'Enter' && askIn.value.trim()) {
        e.preventDefault();
        runQuery(askIn.value);
      }
    });

    const closePanel = () => {
      open = false;
      customReply = null;
      update(lastCtx);
      host.querySelector('.katu-fab')?.focus();
    };

    const bubble = el('section', {
      cls: 'katu-bubble katu-sheet',
      'aria-label': L('katu.name')
    },
      el('div', { cls: 'katu-grip', 'aria-hidden': 'true' }),
      el('div', { cls: 'row-between' },
        el('div', { cls: 'katu-identity' },
          crearKatu(ctx.online === false ? 'sleep' : st.mood, 48),
          el('strong', {}, L('katu.name'))
        ),
        el('button', {
          cls: 'katu-close',
          type: 'button',
          'aria-label': L('katu.hide'),
          on: { click: closePanel }
        }, '×')
      ),
      el('p', { cls: 'katu-msg' }, customReply || L(st.msgKey, st.vars)),
      st.ctaKey ? el('button', {
        cls: 'btn primary sm full',
        type: 'button',
        on: {
          click: () => {
            open = false;
            update(lastCtx);
            onAction(st.action, st.targetId);
            if (st.highlightSelector) setTimeout(() => highlight(st.highlightSelector), 120);
          }
        }
      }, L(st.ctaKey, st.ctaVars || {})) : false,
      el('div', { cls: 'katu-shortcuts' },
        el('button', { cls: 'chip', type: 'button', on: { click: () => runQuery('sigue') } }, katuActionIcon('Next'), L('katu.quickNext')),
        el('button', { cls: 'chip', type: 'button', on: { click: () => runQuery('bloqueadas') } }, katuActionIcon('Blocked'), L('katu.quickBlocked')),
        el('button', { cls: 'chip', type: 'button', on: { click: () => runQuery('mapa') } }, katuActionIcon('Map'), L('katu.quickMap')),
        el('button', { cls: 'chip', type: 'button', on: { click: () => runQuery('ayuda') } }, katuActionIcon('Help'), L('katu.quickHelp'))
      ),
      el('div', { cls: 'katu-ask-row' },
        askIn,
        typeof micButton === 'function' ? micButton(askIn) : false,
        el('button', {
          cls: 'katu-send',
          type: 'button',
          'aria-label': L('katu.send'),
          on: { click: () => askIn.value.trim() && runQuery(askIn.value) }
        }, '↑')
      )
    );

    bubble.addEventListener('keydown', event => {
      if (event.key === 'Escape') closePanel();
    });
    host.replaceChildren(bubble);
  }

  return { update, highlight };
}
