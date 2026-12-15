import { normState, buildModuleTree, computeDependencyStatus, parseModulePath } from './hierarchy.mjs?v=gk45';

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

export function paginateMapNodes(ordered = [], { page = 1, pageSize = 40, search = '', selectedId = null } = {}) {
  const size = Math.max(1, Number.isInteger(pageSize) ? pageSize : 40);
  const q = String(search || '').trim().toLowerCase();
  const matched = q
    ? ordered.filter(t =>
        String(t.id || '').toLowerCase().includes(q) ||
        String(t.title || '').toLowerCase().includes(q) ||
        String(t.mission || '').toLowerCase().includes(q)
      )
    : ordered;
  const totalItems = matched.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / size));
  let curPage = Number.isInteger(page) ? Math.min(totalPages, Math.max(1, page)) : 1;
  if (selectedId && !q && !Number.isInteger(page)) {
    const idx = matched.findIndex(t => t.id === selectedId);
    if (idx >= 0) curPage = Math.floor(idx / size) + 1;
  }
  const start = (curPage - 1) * size;
  const items = matched.slice(start, start + size);
  const selectedIndex = selectedId ? matched.findIndex(t => t.id === selectedId) : -1;
  const selectedPage = selectedIndex >= 0 ? Math.floor(selectedIndex / size) + 1 : null;
  return { page: curPage, pageSize: size, totalItems, totalPages, start, end: start + items.length, items, search: q, selectedPage };
}

export function computeProjectMapData(project, tickets = [], depMap = null, options = {}) {
  const allList = Array.isArray(options?.allTickets) ? options.allTickets : tickets;
  const resolvedDepMap = depMap || computeDependencyStatus(allList);
  const total = allList.length;
  let approved = 0, available = 0, blocked = 0, review = 0, active = 0;
  const cycles = [];
  const missingDepTickets = [];

  for (const t of allList) {
    const st = normState(t.state);
    const info = resolvedDepMap.get(t.id);
    if (st === 'aprobado') approved++;
    else if (st === 'bloqueado' || info?.isDepBlocked) blocked++;
    else if (st === 'revision') review++;
    else if (st === 'activo') active++;
    else if (info?.isAvailable) available++;
    if (info?.hasCycle) cycles.push({ id: t.id, path: info.cyclePath, explanation: info.blockExplanation });
    if (info?.missingDeps?.length) missingDepTickets.push({ id: t.id, missing: info.missingDeps, explanation: info.blockExplanation });
  }
  const pct = total ? Math.round((approved / total) * 100) : 0;
  const milestones = [25, 50, 75, 100];
  const nextTarget = milestones.find(m => pct < m) || 100;
  const neededApproved = total ? Math.max(1, Math.ceil((nextTarget / 100) * total) - approved) : 0;
  const level = Math.max(1, Math.floor(pct / 20) + 1);

  // Calcular capas topológicas usando el grafo completo (allList) para conservar referencias entre páginas y filtros
  const fullById = new Map(allList.map(t => [t.id, t]));
  const visById = new Map(tickets.map(t => [t.id, t]));
  const layerMemo = new Map();
  const visiting = new Set();
  const getLayer = id => {
    if (layerMemo.has(id)) return layerMemo.get(id);
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const info = resolvedDepMap.get(id);
    let lvl = 0;
    for (const d of info?.deps || []) {
      if (fullById.has(d)) lvl = Math.max(lvl, getLayer(d) + 1);
    }
    visiting.delete(id);
    layerMemo.set(id, lvl);
    return lvl;
  };

  const layersMap = new Map();
  const edges = [];
  const crossFilterDeps = [];
  for (const t of tickets) {
    const lvl = getLayer(t.id);
    if (!layersMap.has(lvl)) layersMap.set(lvl, []);
    layersMap.get(lvl).push(t);
    for (const d of resolvedDepMap.get(t.id)?.deps || []) {
      if (visById.has(d)) edges.push({ from: d, to: t.id });
      else if (fullById.has(d)) crossFilterDeps.push({ from: d, to: t.id });
    }
  }
  const layerKeys = [...layersMap.keys()].sort((a, b) => a - b);
  const layers = layerKeys.map(k => ({
    index: k,
    tickets: layersMap.get(k).sort((a, b) => a.id.localeCompare(b.id))
  }));

  const statusWeight = t => {
    const st = normState(t.state);
    const info = resolvedDepMap.get(t.id);
    if (st === 'aprobado') return 0;
    if (st === 'revision') return 1;
    if (st === 'activo') return 2;
    if (info?.isAvailable) return 3;
    if (st === 'bloqueado' || info?.isDepBlocked) return 5;
    return 4;
  };
  const ordered = [...tickets].sort((a, b) => {
    const la = layerMemo.get(a.id) || 0;
    const lb = layerMemo.get(b.id) || 0;
    if (la !== lb) return la - lb;
    const wa = statusWeight(a) - statusWeight(b);
    return wa !== 0 ? wa : a.id.localeCompare(b.id);
  });

  const pagination = paginateMapNodes(ordered, {
    page: options?.page,
    pageSize: options?.pageSize ?? 40,
    search: options?.search ?? '',
    selectedId: options?.selectedId ?? null
  });

  const alertType = blocked > 0 ? 'blocked' : review > 0 ? 'review' : available > 0 ? 'ready' : 'none';
  const alertCount = blocked > 0 ? blocked : review > 0 ? review : available;

  return {
    projectId: project?.id || '',
    total, globalTotal: total, filteredTotal: tickets.length,
    approved, globalApproved: approved, available, blocked, review, active, pct,
    level, nextTarget, neededApproved,
    alertType, alertCount,
    cycles, missingDepTickets, crossFilterDeps,
    layers, edges, ordered, pagination
  };
}

export function getPlatformConfigMap({ projects = [], user = null, katuOn = true, bridgeKeys = [], theme = 'dark', lang = 'es', online = true } = {}) {
  const activeBridge = (bridgeKeys || []).filter(k => k.active).length;
  const stations = [
    { id: 'account', labelKey: 'map.stAccount', ready: !!(user?.emailVerified || user?.email), detail: (lang.toUpperCase()) + ' · ' + theme, action: 'account' },
    { id: 'projects', labelKey: 'map.stProjects', ready: projects.length > 0, detail: String(projects.length), action: 'projects' },
    { id: 'team', labelKey: 'map.stTeam', ready: projects.length > 0, detail: 'Team', action: 'team' },
    { id: 'bridge', labelKey: 'map.stBridge', ready: activeBridge > 0, detail: activeBridge + ' key(s)', action: 'drive' },
    { id: 'preview', labelKey: 'map.stPreview', ready: true, detail: 'Móvil / PC', action: 'preview' },
    { id: 'katu', labelKey: 'map.stKatu', ready: !!katuOn, detail: katuOn ? 'ON' : 'OFF', action: 'account' },
    { id: 'offline', labelKey: 'map.stOffline', ready: true, detail: online ? 'Online' : 'Offline', action: 'none' }
  ];
  const done = stations.filter(s => s.ready).length;
  const pct = Math.round((done / stations.length) * 100);
  return { stations, done, total: stations.length, pct, online };
}

function statusColor(t, depMap) {
  const st = normState(t.state);
  const info = depMap.get(t.id);
  if (st === 'aprobado') return '#22c55e';
  if (st === 'bloqueado') return '#ef4444';
  if (info?.isDepBlocked) return '#f59e0b';
  if (st === 'revision') return '#ff6b00';
  if (st === 'activo') return '#38bdf8';
  if (info?.isAvailable) return '#00ff64';
  return '#94a3b8';
}

function modeSwitcher({ el, L, mode, onMode }) {
  return el('div', { cls: 'seg' },
    el('button', { type: 'button', 'aria-pressed': mode === 'gamified', on: { click: () => onMode('gamified') } }, L('map.modeGame')),
    el('button', { type: 'button', 'aria-pressed': mode === 'simple', on: { click: () => onMode('simple') } }, L('map.modeSimple')),
    el('button', { type: 'button', 'aria-pressed': mode === 'tech', on: { click: () => onMode('tech') } }, L('map.modeTech'))
  );
}

export function renderProjectMap({ el, L, project, tickets = [], allTickets = null, depMap = null, mode = 'gamified', selectedId = null, page = 1, pageSize = 40, search = '', onMode, onSelect, onPage, onSearch }) {
  const fullList = Array.isArray(allTickets) ? allTickets : tickets;
  const resolvedDepMap = depMap || computeDependencyStatus(fullList);
  const wrap = el('div', { cls: 'map-card card stack' });
  wrap.append(modeSwitcher({ el, L, mode, onMode }));

  if (!tickets.length) {
    wrap.append(el('p', { cls: 'muted', style: 'margin:0' }, L('map.empty')));
    return wrap;
  }

  const data = computeProjectMapData(project, tickets, resolvedDepMap, { allTickets: fullList, page, pageSize, search, selectedId });
  depMap = resolvedDepMap;

  if (data.cycles.length || data.missingDepTickets.length) {
    wrap.append(el('div', { cls: 'map-nudge is-warn stack' },
      data.cycles.length ? el('small', {}, 'Ciclos detectados (' + data.cycles.length + '): ' + data.cycles.slice(0, 3).map(c => c.path.join(' → ')).join(' | ')) : false,
      data.missingDepTickets.length ? el('small', {}, 'Requisitos ausentes (' + data.missingDepTickets.length + '): ' + data.missingDepTickets.slice(0, 3).map(m => m.id + '→' + m.missing.join(',')).join(' | ')) : false
    ));
  }

  if (mode === 'gamified') {
    const nudge = data.pct === 100
      ? L('map.completedAll')
      : data.neededApproved === 1
        ? L('map.almostOne', { target: data.nextTarget })
        : L('map.almostThere', { left: data.neededApproved, target: data.nextTarget });

    const alertBanner = data.alertType === 'blocked'
      ? el('div', { cls: 'map-nudge is-warn' }, el('strong', {}, L('map.alertBlocked', { count: data.alertCount })))
      : data.alertType === 'review'
        ? el('div', { cls: 'map-nudge is-accent' }, el('strong', {}, L('map.alertReview', { count: data.alertCount })))
        : data.alertType === 'ready'
          ? el('div', { cls: 'map-nudge is-ok' }, el('strong', {}, L('map.alertReady', { count: data.alertCount })))
          : false;

    const header = el('div', { cls: 'map-game-hdr' },
      el('div', { cls: 'row-between' },
        el('span', { cls: 'pill', 'data-s': 'activo' }, L('map.level', { lvl: data.level })),
        el('strong', {}, `${data.pct}%`)
      ),
      el('p', { cls: 'map-quest-msg' }, nudge),
      alertBanner
    );

    // Ruta serpenteante en SVG paginada de a 40 nodos (permite localizar tareas 41, 201 y 501)
    const pg = data.pagination;
    const nodes = pg.items;
    const cols = 3, colW = 104, rowH = 78, padX = 56, padY = 42;
    const rows = Math.ceil(nodes.length / cols);
    const svgW = padX * 2 + (cols - 1) * colW;
    const svgH = padY * 2 + Math.max(0, rows - 1) * rowH + 22;

    const pts = nodes.map((t, i) => {
      const r = Math.floor(i / cols);
      const cRaw = i % cols;
      const c = r % 2 === 0 ? cRaw : (cols - 1 - cRaw);
      return { t, x: padX + c * colW, y: padY + r * rowH };
    });

    const pathD = pts.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(' ');
    const svg = svgEl('svg', { viewBox: `0 0 ${svgW} ${svgH}`, class: 'map-svg-quest', role: 'img', 'aria-label': project?.name || 'Map' });

    if (pts.length > 1) {
      svg.append(svgEl('path', { d: pathD, fill: 'none', stroke: 'rgba(148,163,184,0.28)', 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '8 8' }));
    }

    for (const p of pts) {
      const info = depMap.get(p.t.id);
      const st = normState(p.t.state);
      const col = statusColor(p.t, depMap);
      const isSel = p.t.id === selectedId;
      const g = svgEl('g', { class: 'map-node-g' + (isSel ? ' is-sel' : ''), tabindex: '0', role: 'button', 'aria-label': `${p.t.id} ${p.t.title || ''}` });
      g.addEventListener('click', () => onSelect(p.t.id));

      if (info?.isAvailable || st === 'activo' || isSel) {
        g.append(svgEl('circle', { cx: p.x, cy: p.y, r: 23, fill: 'none', stroke: col, 'stroke-width': isSel ? 3 : 2, opacity: isSel ? 0.95 : 0.45, class: info?.isAvailable ? 'map-pulse' : '' }));
      }
      g.append(svgEl('circle', { cx: p.x, cy: p.y, r: 17, fill: st === 'aprobado' ? col : '#111827', stroke: col, 'stroke-width': 3 }));

      // Micro-icono SVG dentro del nodo (check, candado o estrella/punto)
      if (st === 'aprobado') {
        g.append(svgEl('path', { d: `M ${p.x - 6} ${p.y} l 4 4 l 8 -8`, fill: 'none', stroke: '#07130b', 'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      } else if (st === 'bloqueado' || info?.isDepBlocked) {
        g.append(svgEl('rect', { x: p.x - 5, y: p.y - 1, width: 10, height: 8, rx: 2, fill: 'none', stroke: col, 'stroke-width': 2 }));
        g.append(svgEl('path', { d: `M ${p.x - 3} ${p.y - 1} v -3 a 3 3 0 0 1 6 0 v 3`, fill: 'none', stroke: col, 'stroke-width': 2 }));
      } else {
        g.append(svgEl('circle', { cx: p.x, cy: p.y, r: 5, fill: col }));
      }

      g.append(svgEl('text', { x: p.x, y: p.y + 31, 'text-anchor': 'middle', class: 'map-svg-lbl' }, p.t.id.slice(0, 10)));
      svg.append(g);
    }

    const pager = (pg.totalPages > 1 || search)
      ? el('div', { cls: 'row-between', style: 'flex-wrap:wrap;gap:6px' },
          onSearch ? el('input', { type: 'search', value: search, placeholder: 'Buscar ID o tarea (ej. T-501)', style: 'max-width:190px', on: { change: e => onSearch(e.target.value) } }) : false,
          el('div', { cls: 'row-gap' },
            el('button', { cls: 'btn ghost sm', type: 'button', disabled: pg.page <= 1, on: { click: () => onPage?.(pg.page - 1) } }, '←'),
            el('small', { cls: 'muted' }, `Página ${pg.page}/${pg.totalPages} · ${pg.start + 1}–${pg.end} de ${pg.totalItems}`),
            el('button', { cls: 'btn ghost sm', type: 'button', disabled: pg.page >= pg.totalPages, on: { click: () => onPage?.(pg.page + 1) } }, '→')
          )
        )
      : false;
    wrap.append(header, pager, el('div', { cls: 'map-canvas-box' }, svg), el('small', { cls: 'muted' }, L('map.tapHint')));
  } else if (mode === 'simple') {
    const tree = buildModuleTree(tickets, depMap);
    const grid = el('div', { cls: 'map-simple-grid' });
    const pushModules = nodes => {
      for (const n of nodes) {
        const direct = n.directTickets;
        if (direct.length || !n.children.length) {
          grid.append(el('div', { cls: 'map-mod-card' },
            el('div', { cls: 'row-between' },
              el('strong', {}, n.path),
              el('span', { cls: 'pill', 'data-s': n.stats.pct === 100 ? 'aprobado' : 'activo' }, `${n.stats.pct}%`)
            ),
            el('div', { cls: 'prog-bar', style: 'margin:4px 0 8px' }, el('i', { style: `width:${n.stats.pct}%` })),
            el('div', { cls: 'chips' }, ...direct.map(t => {
              const info = depMap.get(t.id);
              const cls = t.id === selectedId ? 'chip map-chip-sel' : 'chip';
              return el('button', {
                cls, type: 'button',
                'aria-pressed': t.id === selectedId,
                on: { click: () => onSelect(t.id) }
              }, (normState(t.state) === 'aprobado' ? '✓ ' : info?.isDepBlocked ? '× ' : info?.isAvailable ? '● ' : '') + t.id);
            }))
          ));
        }
        if (n.children.length) pushModules(n.children);
      }
    };
    pushModules(tree);
    wrap.append(grid, el('small', { cls: 'muted' }, L('map.tapHint')));
  } else {
    // Modo Avanzado / Técnico: DAG topológico con flechas de dependencias
    const statsRow = el('div', { cls: 'map-tech-stats' },
      el('div', { cls: 'ev-item' }, el('small', {}, L('map.techLayers')), el('strong', {}, String(data.layers.length))),
      el('div', { cls: 'ev-item' }, el('small', {}, L('map.techEdges')), el('strong', {}, String(data.edges.length))),
      el('div', { cls: 'ev-item' }, el('small', {}, L('map.techReady')), el('strong', {}, String(data.available))),
      el('div', { cls: 'ev-item' }, el('small', {}, L('map.techBlocked')), el('strong', {}, String(data.blocked)))
    );

    const colW = 148, rowH = 66, padX = 20, padY = 34, boxW = 112, boxH = 42;
    const maxRows = Math.max(1, ...data.layers.map(l => l.tickets.length));
    const svgW = Math.max(320, padX * 2 + data.layers.length * colW);
    const svgH = Math.max(170, padY + maxRows * rowH + 20);
    const svg = svgEl('svg', { width: svgW, height: svgH, viewBox: `0 0 ${svgW} ${svgH}`, class: 'map-svg-dag' });

    const defs = svgEl('defs', {},
      svgEl('marker', { id: 'edt-arrow', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' },
        svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: '#ff6b00' })
      )
    );
    svg.append(defs);

    const pos = new Map();
    data.layers.forEach((layer, ci) => {
      const lx = padX + ci * colW;
      svg.append(svgEl('text', { x: lx + boxW / 2, y: 18, 'text-anchor': 'middle', class: 'map-svg-layer' }, `L${layer.index}`));
      layer.tickets.forEach((t, ri) => {
        pos.set(t.id, { x: lx, y: padY + ri * rowH, t });
      });
    });

    for (const edge of data.edges) {
      const a = pos.get(edge.from), b = pos.get(edge.to);
      if (!a || !b) continue;
      const x1 = a.x + boxW, y1 = a.y + boxH / 2;
      const x2 = b.x, y2 = b.y + boxH / 2;
      const mx = (x1 + x2) / 2;
      const hi = edge.from === selectedId || edge.to === selectedId;
      svg.append(svgEl('path', {
        d: `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`,
        fill: 'none',
        stroke: hi ? '#ff6b00' : 'rgba(148,163,184,0.45)',
        'stroke-width': hi ? 2.5 : 1.5,
        'marker-end': 'url(#edt-arrow)'
      }));
    }

    for (const { x, y, t } of pos.values()) {
      const col = statusColor(t, depMap);
      const isSel = t.id === selectedId;
      const modShort = parseModulePath(t.mission).at(-1).slice(0, 14);
      const g = svgEl('g', { class: 'map-node-g' + (isSel ? ' is-sel' : ''), role: 'button', tabindex: '0' });
      g.addEventListener('click', () => onSelect(t.id));
      g.append(svgEl('rect', { x, y, width: boxW, height: boxH, rx: 9, fill: '#0f172a', stroke: isSel ? '#ff6b00' : col, 'stroke-width': isSel ? 2.6 : 1.6 }));
      g.append(svgEl('rect', { x, y, width: 5, height: boxH, rx: 2, fill: col }));
      g.append(svgEl('text', { x: x + 12, y: y + 17, class: 'map-dag-id' }, t.id.slice(0, 12)));
      g.append(svgEl('text', { x: x + 12, y: y + 32, class: 'map-dag-sub' }, modShort));
      svg.append(g);
    }

    wrap.append(
      statsRow,
      data.edges.length === 0 ? el('small', { cls: 'muted' }, L('map.noDeps')) : false,
      el('div', { cls: 'map-dag-scroll' }, svg),
      el('small', { cls: 'muted' }, L('map.tapHint'))
    );
  }

  return wrap;
}

export function renderPlatformMap({ el, L, ctx, mode = 'gamified', selectedStation = '', onSelectStation, onMode, onAction }) {
  const cfg = getPlatformConfigMap(ctx);
  const wrap = el('div', { cls: 'stack' });

  const topCard = el('div', { cls: 'card stack' },
    el('div', { cls: 'row-between' },
      el('strong', {}, L('map.readiness', { done: cfg.done, total: cfg.total, pct: cfg.pct })),
      el('span', { cls: 'pill', 'data-s': cfg.online ? 'aprobado' : 'revision' }, cfg.online ? L('map.netOnline') : L('map.netOffline'))
    ),
    el('div', { cls: 'prog-bar', style: 'margin:0' }, el('i', { style: `width:${cfg.pct}%` })),
    modeSwitcher({ el, L, mode, onMode })
  );

  const body = el('div', { cls: 'card stack' });

  const SHORT_KEY = {
    'map.stAccount': 'map.stAccountShort',
    'map.stProjects': 'map.stProjectsShort',
    'map.stTeam': 'map.stTeamShort',
    'map.stBridge': 'map.stBridgeShort',
    'map.stPreview': 'map.stPreviewShort',
    'map.stKatu': 'map.stKatuShort',
    'map.stOffline': 'map.stOfflineShort'
  };
  const stationId = s => s.id || s.labelKey;
  const actionLabel = s => s.action === 'drive' ? L('map.openConnections') : L('map.openStation');

  if (mode === 'gamified') {
    let activeKey = cfg.stations.some(s => stationId(s) === selectedStation)
      ? selectedStation
      : (cfg.stations[0] ? stationId(cfg.stations[0]) : '');

    const detailBox = el('div', { cls: 'plat-st-detail', 'aria-live': 'polite' });
    const btns = [];

    const paintDetail = () => {
      const cur = cfg.stations.find(s => stationId(s) === activeKey) || cfg.stations[0];
      if (!cur) return;
      for (const { key, btn } of btns) {
        const sel = key === activeKey;
        btn.classList.toggle('is-sel', sel);
        btn.setAttribute('aria-pressed', sel ? 'true' : 'false');
      }
      detailBox.replaceChildren(
        el('div', { cls: 'row-between' },
          el('strong', { cls: 'plat-st-detail-title' }, L(cur.labelKey)),
          el('span', { cls: 'pill', 'data-s': cur.ready ? 'aprobado' : 'revision' }, cur.ready ? L('map.stationReady') : L('map.stationPending'))
        ),
        cur.detail ? el('p', { cls: 'muted', style: 'margin:0' }, cur.detail) : false,
        cur.action !== 'none'
          ? el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary full', type: 'button', on: { click: () => onAction(cur.action) } }, actionLabel(cur))
            )
          : false
      );
    };

    const rail = el('div', { cls: 'plat-rail', role: 'group', 'aria-label': L('map.stationsAria') });
    for (const s of cfg.stations) {
      const key = stationId(s);
      const isSel = key === activeKey;
      const dot = el('span', { cls: 'plat-st-dot ' + (s.ready ? 'is-ready' : 'is-pending'), 'aria-hidden': 'true' },
        s.ready ? '✓' : '•'
      );
      const btn = el('button', {
        cls: 'plat-st-btn' + (isSel ? ' is-sel' : ''),
        type: 'button',
        'data-station': key,
        'data-ready': s.ready ? '1' : '0',
        'aria-pressed': isSel ? 'true' : 'false',
        on: {
          click: () => {
            activeKey = key;
            onSelectStation?.(key);
            paintDetail();
          }
        }
      },
        dot,
        el('span', { cls: 'plat-st-name' }, L(SHORT_KEY[s.labelKey] || s.labelKey)),
        el('span', { cls: 'pill plat-st-pill', 'data-s': s.ready ? 'aprobado' : 'revision' }, s.ready ? L('map.stationReady') : L('map.stationPending'))
      );
      btns.push({ key, btn });
      rail.append(btn);
    }

    paintDetail();
    body.append(rail, detailBox);
  } else if (mode === 'simple') {
    for (const s of cfg.stations) {
      body.append(el('div', { cls: 'ev-item row-between' },
        el('div', {},
          el('strong', {}, L(s.labelKey)),
          el('small', {}, s.detail)
        ),
        el('div', { cls: 'row-gap' },
          el('span', { cls: 'pill', 'data-s': s.ready ? 'aprobado' : 'revision' }, s.ready ? L('map.stationReady') : L('map.stationPending')),
          s.action !== 'none' ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => onAction(s.action) } }, actionLabel(s)) : false
        )
      ));
    }
  } else {
    // Mapa técnico de arquitectura GEOKATU / EDT Studio
    const svg = svgEl('svg', { viewBox: '0 0 360 280', class: 'map-svg-dag', style: 'width:100%;height:auto' });
    const boxes = [
      { id: 'pwa', x: 18, y: 16, w: 146, h: 48, title: 'PWA /edt', sub: 'Offline-First · ES/EN', c: '#ff6b00' },
      { id: 'auth', x: 196, y: 16, w: 146, h: 48, title: 'Auth + AppCheck', sub: 'Google / Email', c: '#38bdf8' },
      { id: 'sync', x: 18, y: 112, w: 146, h: 48, title: 'edtCuentaSync', sub: 'Proyectos · Lotes', c: '#22c55e' },
      { id: 'bridge', x: 196, y: 112, w: 146, h: 48, title: 'EDT-BRIDGE/1', sub: 'HMAC + AES-256', c: '#f59e0b' },
      { id: 'db', x: 18, y: 208, w: 146, h: 48, title: 'Firestore', sub: 'edt_espacios · llaves', c: '#a855f7' },
      { id: 'agents', x: 196, y: 208, w: 146, h: 48, title: 'Drive / Agentes', sub: 'Astra · Dot · Scripts', c: '#00ff64' }
    ];
    const links = [[91, 64, 91, 112], [164, 40, 196, 40], [269, 64, 269, 112], [91, 160, 91, 208], [269, 160, 269, 208], [164, 136, 196, 136]];
    for (const [x1, y1, x2, y2] of links) {
      svg.append(svgEl('line', { x1, y1, x2, y2, stroke: 'rgba(148,163,184,0.55)', 'stroke-width': 2, 'stroke-dasharray': '4 4' }));
    }
    for (const b of boxes) {
      svg.append(svgEl('rect', { x: b.x, y: b.y, width: b.w, height: b.h, rx: 10, fill: '#0f172a', stroke: b.c, 'stroke-width': 2 }));
      svg.append(svgEl('text', { x: b.x + 12, y: b.y + 21, class: 'map-dag-id' }, b.title));
      svg.append(svgEl('text', { x: b.x + 12, y: b.y + 37, class: 'map-dag-sub' }, b.sub));
    }
    body.append(
      el('strong', {}, L('map.archTitle')),
      el('div', { cls: 'map-canvas-box' }, svg),
      el('small', { cls: 'muted' }, L('map.archOffline', { net: cfg.online ? L('map.netOnline') : L('map.netOffline') }))
    );
  }

  wrap.append(topCard, body);
  return wrap;
}
