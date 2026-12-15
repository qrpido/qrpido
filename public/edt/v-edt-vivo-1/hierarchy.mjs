const STATE_ALIAS = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };

export function normState(s) {
  return STATE_ALIAS[s] || s || 'pendiente';
}

export function parseModulePath(mission) {
  const parts = String(mission || '')
    .split(/\s*(?:\/|>)\s*/)
    .map(s => s.trim())
    .filter(Boolean);
  return parts.length ? parts : ['General'];
}

export function listModules(tickets = []) {
  const set = new Set();
  for (const t of tickets) {
    set.add(parseModulePath(t?.mission).join(' / '));
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function computeDependencyStatus(tickets = []) {
  const byId = new Map();
  const unblocksMap = new Map();
  const rawGraph = new Map();
  for (const t of tickets) {
    if (!t?.id) continue;
    byId.set(t.id, t);
    unblocksMap.set(t.id, []);
    rawGraph.set(t.id, [...new Set((Array.isArray(t.deps) ? t.deps : []).map(d => String(d || '').trim()).filter(Boolean))]);
  }
  for (const t of tickets) {
    if (!t?.id) continue;
    const deps = (rawGraph.get(t.id) || []).filter(d => d !== t.id);
    for (const d of deps) {
      if (unblocksMap.has(d)) unblocksMap.get(d).push(t.id);
    }
  }

  const findCyclePath = (startId) => {
    const startDeps = rawGraph.get(startId) || [];
    if (startDeps.includes(startId)) return [startId, startId];
    const visited = new Set();
    const dfs = (cur, trail) => {
      for (const nxt of rawGraph.get(cur) || []) {
        if (nxt === startId) return [...trail, startId];
        if (!byId.has(nxt) || visited.has(nxt)) continue;
        visited.add(nxt);
        const found = dfs(nxt, [...trail, nxt]);
        if (found) return found;
      }
      return null;
    };
    return dfs(startId, [startId]) || [];
  };

  const result = new Map();
  for (const t of tickets) {
    if (!t?.id) continue;
    const state = normState(t.state);
    const rawDeps = rawGraph.get(t.id) || [];
    const selfDep = rawDeps.includes(t.id);
    const deps = rawDeps.filter(d => d !== t.id);
    const metDeps = [];
    const unmetDeps = [];
    const missingDeps = [];
    for (const d of deps) {
      const target = byId.get(d);
      if (!target) {
        missingDeps.push(d);
        unmetDeps.push(d);
      } else if (normState(target.state) === 'aprobado') {
        metDeps.push(d);
      } else {
        unmetDeps.push(d);
      }
    }
    const cyclePath = findCyclePath(t.id);
    const hasCycle = cyclePath.length > 0;
    const cycleDeps = hasCycle ? [cyclePath[1]].filter(Boolean) : [];
    const isApproved = state === 'aprobado';
    const isDepBlocked = !isApproved && (unmetDeps.length > 0 || hasCycle || selfDep);
    const isAvailable = state === 'pendiente' && unmetDeps.length === 0 && !hasCycle && !selfDep;
    const blockReason = isApproved
      ? ''
      : hasCycle
        ? 'cycle'
        : missingDeps.length > 0
          ? 'missing_dep'
          : unmetDeps.length > 0
            ? 'pending_dep'
            : state === 'bloqueado'
              ? 'manual_blocked'
              : '';
    const parts = [];
    if (hasCycle) parts.push('Ciclo de dependencias: ' + cyclePath.join(' → '));
    if (missingDeps.length) parts.push('Requisito(s) ausente(s): ' + missingDeps.join(', '));
    if (!hasCycle && !missingDeps.length && unmetDeps.length) parts.push('Pendiente de aprobar: ' + unmetDeps.join(', '));
    const blockExplanation = parts.join(' · ');
    const autoStatus = isApproved
      ? 'aprobado'
      : state === 'bloqueado'
        ? 'bloqueado'
        : isDepBlocked
          ? 'bloqueado_deps'
          : isAvailable
            ? 'disponible'
            : state;
    result.set(t.id, {
      id: t.id,
      state,
      deps,
      metDeps,
      unmetDeps,
      missingDeps,
      cyclePath,
      cycleDeps,
      hasCycle,
      blockReason,
      blockExplanation,
      unblocks: unblocksMap.get(t.id) || [],
      isApproved,
      isDepBlocked,
      isAvailable,
      autoStatus
    });
  }
  return result;
}

export function detectCycle(tickets = [], ticketId, candidateDeps = []) {
  const cleanDeps = [...new Set(candidateDeps.map(d => String(d || '').trim()).filter(Boolean))];
  if (cleanDeps.includes(ticketId)) return true;
  const graph = new Map();
  for (const t of tickets) {
    if (!t?.id) continue;
    graph.set(t.id, Array.isArray(t.deps) ? t.deps.map(d => String(d || '').trim()).filter(Boolean) : []);
  }
  graph.set(ticketId, cleanDeps);
  const visited = new Set();
  const stack = [...cleanDeps];
  while (stack.length) {
    const cur = stack.pop();
    if (cur === ticketId) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    for (const next of graph.get(cur) || []) stack.push(next);
  }
  return false;
}

export function buildModuleTree(tickets = [], depMap = computeDependencyStatus(tickets)) {
  const roots = new Map();
  for (const t of tickets) {
    const segs = parseModulePath(t?.mission);
    let level = roots;
    let node = null;
    const trail = [];
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      trail.push(seg);
      const path = trail.join(' / ');
      if (!level.has(seg)) {
        level.set(seg, {
          name: seg,
          path,
          depth: i,
          _childMap: new Map(),
          children: [],
          directTickets: [],
          stats: { total: 0, approved: 0, available: 0, blocked: 0, active: 0, review: 0, pct: 0 }
        });
      }
      node = level.get(seg);
      level = node._childMap;
    }
    node.directTickets.push(t);
  }

  function finalize(map) {
    const arr = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
    for (const n of arr) {
      n.children = finalize(n._childMap);
      delete n._childMap;
      const st = { total: 0, approved: 0, available: 0, blocked: 0, active: 0, review: 0, pct: 0 };
      for (const t of n.directTickets) {
        const info = depMap.get(t.id);
        const s = normState(t.state);
        st.total++;
        if (s === 'aprobado') st.approved++;
        else if (s === 'bloqueado' || info?.isDepBlocked) st.blocked++;
        else if (info?.isAvailable) st.available++;
        else if (s === 'activo') st.active++;
        else if (s === 'revision') st.review++;
      }
      for (const c of n.children) {
        st.total += c.stats.total;
        st.approved += c.stats.approved;
        st.available += c.stats.available;
        st.blocked += c.stats.blocked;
        st.active += c.stats.active;
        st.review += c.stats.review;
      }
      st.pct = st.total ? Math.round((st.approved / st.total) * 100) : 0;
      n.stats = st;
    }
    return arr;
  }

  return finalize(roots);
}
