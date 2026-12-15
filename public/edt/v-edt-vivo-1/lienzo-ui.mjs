export const LIENZO_ENABLED = true;

export function createLienzoStore() {
  const metaCache = new Map();
  const imgCache = new Map();
  const kMeta = (uid, pid, tid) => `${uid || 'anon'}:${pid}:${tid}`;
  const kImg = (uid, pid, sid) => `${uid || 'anon'}:${pid}:img:${sid}`;
  return {
    getMeta(uid, pid, tid) { return metaCache.get(kMeta(uid, pid, tid)) || null; },
    setMeta(uid, pid, tid, val) { metaCache.set(kMeta(uid, pid, tid), val); },
    dropMeta(uid, pid, tid) { metaCache.delete(kMeta(uid, pid, tid)); },
    getImg(uid, pid, sid) { return imgCache.get(kImg(uid, pid, sid)) || null; },
    setImg(uid, pid, sid, val) { imgCache.set(kImg(uid, pid, sid), val); },
    clear() { metaCache.clear(); imgCache.clear(); },
    size() { return metaCache.size + imgCache.size; }
  };
}

export function getDirectNeighbors(relations = [], focusId = '', maxNodes = 8) {
  const clean = Array.isArray(relations) ? relations : [];
  if (!clean.length) return { nodes: [], edges: [] };
  const byId = new Map();
  const addNode = (id, title, kind, pageId) => {
    if (!id) return;
    if (!byId.has(id)) byId.set(id, { id, title: title || id, kind: kind || '', pageId: pageId || '' });
  };

  // Vecinos directos del elemento seleccionado; si no tiene aristas directas, mostrar las primeras aristas documentadas sin ciclos
  let edges = focusId ? clean.filter(r => r.from === focusId || r.to === focusId) : [];
  if (!edges.length) edges = clean.slice(0, maxNodes);

  const visited = new Set();
  const safeEdges = [];
  const orderedIds = [];
  const pushId = id => {
    if (!id || visited.has(id) || orderedIds.length >= maxNodes) return;
    visited.add(id);
    orderedIds.push(id);
  };

  for (const r of edges) {
    if (!r.from || !r.to || r.from === r.to) continue;
    const edgeKey = `${r.from}->${r.to}:${r.verb}`;
    if (safeEdges.some(e => `${e.from}->${e.to}:${e.verb}` === edgeKey)) continue;
    addNode(r.from, r.fromTitle, r.fromKind, r.pageId);
    addNode(r.to, r.toTitle, r.toKind, r.toPageId || r.pageId);
    pushId(r.from);
    pushId(r.to);
    safeEdges.push(r);
    if (safeEdges.length >= maxNodes) break;
  }

  return {
    nodes: orderedIds.map(id => byId.get(id)).filter(Boolean),
    edges: safeEdges
  };
}

function fmtShortDate(iso) {
  if (!iso || typeof iso !== 'string') return '';
  return iso.slice(0, 16).replace('T', ' ');
}

function labelForLayer(L, layer) {
  const map = { interfaz: 'lienzo.layerUi', logica: 'lienzo.layerLogic', datos: 'lienzo.layerData', integracion: 'lienzo.layerInteg' };
  return L(map[layer] || 'lienzo.layerUi')();
}

function labelForKind(L, kind) {
  const map = { observado: 'lienzo.kindObserved', cambio: 'lienzo.kindChange', hipotesis: 'lienzo.kindHypothesis', riesgo: 'lienzo.kindRisk', defecto: 'lienzo.kindDefect' };
  return L(map[kind] || 'lienzo.kindObserved')();
}

function labelForStatus(L, st) {
  const map = { vigente: 'lienzo.statusActive', reemplazado: 'lienzo.statusReplaced', pendiente: 'lienzo.statusPending' };
  return L(map[st] || 'lienzo.statusActive')();
}

export function renderTicketReferences({
  el,
  L,
  ticket,
  projectId,
  uid = '',
  refTab = 'list',
  onRefTab,
  renderList,
  renderVisual,
  syncApi,
  lienzoStore,
  lienzoEnabled = LIENZO_ENABLED,
  toast = () => {}
}) {
  const canCanvas = Boolean(lienzoEnabled && ticket?.lienzoEligible === true);
  const tabs = canCanvas ? ['list', 'visual', 'canvas'] : ['list', 'visual'];
  const activeTab = tabs.includes(refTab) ? refTab : 'list';

  const tabLabels = {
    list: L('lienzo.tabList'),
    visual: L('lienzo.tabVisual'),
    canvas: L('lienzo.tabCanvas')
  };

  const nav = el('div', { cls: 'lz-subtabs', role: 'tablist', 'aria-label': L('lienzo.refsAria') },
    ...tabs.map(t => el('button', {
      type: 'button',
      role: 'tab',
      cls: 'lz-subtab' + (activeTab === t ? ' is-on' : ''),
      'data-reftab': t,
      'aria-selected': activeTab === t ? 'true' : 'false',
      'aria-pressed': activeTab === t ? 'true' : 'false',
      on: { click: () => onRefTab?.(t) }
    }, tabLabels[t]))
  );

  const panel = el('div', { cls: 'stack lz-ref-panel' });

  if (activeTab === 'list') {
    panel.append(renderList());
  } else if (activeTab === 'visual') {
    panel.append(renderVisual());
  } else {
    mountLienzoPanel({ el, L, panel, ticket, projectId, uid, syncApi, lienzoStore, toast });
  }

  return el('div', { cls: 'stack' }, nav, panel);
}

function mountLienzoPanel({ el, L, panel, ticket, projectId, uid, syncApi, lienzoStore, toast }) {
  const state = {
    loading: true,
    error: '',
    data: null,
    pageId: '',
    snapshotId: '',
    selectedId: '',
    imgState: { loading: false, data: null }
  };

  const ensureImage = async (snap) => {
    if (!snap || !snap.snapshotId) {
      state.imgState = { loading: false, data: { available: false, verified: false, reason: 'CAPTURA_AUSENTE' } };
      paint();
      return;
    }
    if (snap.status === 'pendiente' || !snap.sha256) {
      state.imgState = { loading: false, data: { available: false, verified: false, reason: 'CAPTURA_PENDIENTE' } };
      paint();
      return;
    }
    const cached = lienzoStore?.getImg(uid, projectId, snap.snapshotId);
    if (cached) {
      state.imgState = { loading: false, data: cached };
      paint();
      return;
    }
    state.imgState = { loading: true, data: null };
    paint();
    try {
      const r = await syncApi({
        action: 'leerImagenLienzoEdt',
        projectId,
        ticketId: ticket.id,
        snapshotId: snap.snapshotId
      });
      if (r && r.available && r.verified) {
        lienzoStore?.setImg(uid, projectId, snap.snapshotId, r);
      }
      state.imgState = { loading: false, data: r || { available: false, verified: false, reason: 'CAPTURA_AUSENTE' } };
      paint();
    } catch (e) {
      if (e?.code === 'PLAN_REQUERIDO' || e?.status === 403) {
        lienzoStore?.clear();
        void loadMeta(true);
        return;
      }
      state.imgState = { loading: false, data: { available: false, verified: false, reason: e?.code || 'CAPTURA_AUSENTE' } };
      paint();
    }
  };

  const pickSnapshot = (snap) => {
    if (!snap) return;
    state.pageId = snap.pageId || '';
    state.snapshotId = snap.snapshotId || '';
    const targets = Array.isArray(snap.targets) ? snap.targets : [];
    const keep = targets.some(t => t.elementId === state.selectedId);
    if (!keep) state.selectedId = targets[0]?.elementId || '';
    void ensureImage(snap);
  };

  const loadMeta = async (force = false) => {
    state.loading = true;
    state.error = '';
    paint();
    try {
      let data = !force ? lienzoStore?.getMeta(uid, projectId, ticket.id) : null;
      if (!data) {
        data = await syncApi({
          action: 'leerLienzoTicketEdt',
          projectId,
          ticketId: ticket.id
        });
        if (data?.ok) lienzoStore?.setMeta(uid, projectId, ticket.id, data);
      }
      state.loading = false;
      state.data = data;
      if (data?.plan === 'mensual' && Array.isArray(data.snapshots) && data.snapshots.length) {
        const firstPage = data.pages?.[0]?.pageId || data.snapshots[0].pageId;
        const pageSnaps = data.snapshots.filter(s => s.pageId === firstPage);
        pickSnapshot(pageSnaps[pageSnaps.length - 1] || data.snapshots[data.snapshots.length - 1]);
      } else if (data?.plan === 'gratis' && data.snapshot) {
        pickSnapshot(data.snapshot);
      } else {
        paint();
      }
    } catch (e) {
      state.loading = false;
      state.error = e?.message || L('lienzo.errorLoad')();
      paint();
    }
  };

  const paint = () => {
    if (state.loading) {
      panel.replaceChildren(el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('lienzo.loading'))));
      return;
    }
    if (state.error) {
      panel.replaceChildren(el('div', { cls: 'ev-item stack' },
        el('small', { cls: 'status-msg' }, state.error),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadMeta(true) } }, L('common.refresh'))
      ));
      return;
    }
    const d = state.data;
    if (!d || d.eligible === false) {
      panel.replaceChildren(el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('lienzo.notEligible'))));
      return;
    }

    const renderUnavailableBox = (reason) => {
      const msgKey = reason === 'CAPTURA_PENDIENTE'
        ? 'lienzo.pendingCapture'
        : reason === 'HUELLA_INVALIDA'
          ? 'lienzo.invalidHash'
          : 'lienzo.missingCapture';
      return el('div', { cls: 'lz-empty-shot stack' },
        el('strong', {}, L(msgKey)),
        el('small', { cls: 'muted' }, L('lienzo.noLiveFallback'))
      );
    };

    const renderStageImage = (snap, interactive = false, targets = []) => {
      const [w, h] = Array.isArray(snap?.size) && snap.size[0] > 0 && snap.size[1] > 0 ? snap.size : [340, 238];
      if (state.imgState.loading) {
        return el('div', { cls: 'lz-stage' }, el('div', { cls: 'lz-empty-shot' }, el('small', { cls: 'muted' }, L('lienzo.loading'))));
      }
      const img = state.imgState.data;
      if (!img || !img.available || !img.verified || !img.dataUrl) {
        return el('div', { cls: 'lz-stage' }, renderUnavailableBox(img?.reason || (snap?.status === 'pendiente' ? 'CAPTURA_PENDIENTE' : 'CAPTURA_AUSENTE')));
      }
      const photo = el('div', { cls: 'lz-photo', style: `aspect-ratio:${w} / ${h}` },
        el('img', { src: img.dataUrl, alt: L('lienzo.shotAlt', { page: snap.pageId || '/' }) })
      );
      if (interactive) {
        targets.forEach((tg, idx) => {
          if (tg.opaqueRegion || !Array.isArray(tg.rect) || tg.rect.length !== 4) return;
          const [rx, ry, rw, rh] = tg.rect;
          const isSel = tg.elementId === state.selectedId;
          photo.append(el('button', {
            type: 'button',
            cls: 'lz-hit' + (isSel ? ' is-sel' : ''),
            'data-target': tg.elementId,
            'aria-pressed': isSel ? 'true' : 'false',
            'aria-label': L('lienzo.exploreElem', { name: tg.title || tg.elementId }),
            style: `left:${(rx * 100).toFixed(2)}%;top:${(ry * 100).toFixed(2)}%;width:${(rw * 100).toFixed(2)}%;height:${(rh * 100).toFixed(2)}%`,
            on: { click: () => selectTarget(tg.elementId, true) }
          }, el('span', { cls: 'lz-hit-num', 'aria-hidden': 'true' }, String(idx + 1))));
        });
      }
      return el('div', { cls: 'lz-stage' }, photo);
    };

    const selectTarget = (elemId, scrollDetail = false) => {
      state.selectedId = elemId;
      paint();
      if (scrollDetail && typeof window !== 'undefined' && window.innerWidth < 720) {
        const infoNode = typeof document !== 'undefined' ? document.getElementById('lz-detail-box') : null;
        infoNode?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    };

    // PLAN GRATIS
    if (d.plan !== 'mensual') {
      const snap = d.snapshot;
      const leftCard = el('section', { cls: 'lz-box stack' },
        el('div', { cls: 'row-between' },
          el('strong', {}, `${d.pageId || snap?.pageId || '/'} · ${L('lienzo.ticketsCount', { count: d.ticketCount || 1 })()}`),
          el('small', { cls: 'muted' }, L('lienzo.freeTopPage'))
        ),
        snap ? renderStageImage(snap, false, []) : renderUnavailableBox(d.reason || 'CAPTURA_AUSENTE')
      );
      const rightCard = el('section', { cls: 'lz-box stack' },
        el('span', { cls: 'eyebrow' }, L('lienzo.freeEyebrow')),
        el('h2', { style: 'margin:0' }, L('lienzo.freeTitle')),
        el('p', { cls: 'muted', style: 'margin:0' }, L('lienzo.freeDesc')),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadMeta(true) } }, L('common.refresh'))
      );
      panel.replaceChildren(el('div', { cls: 'lz-grid' }, leftCard, rightCard));
      return;
    }

    // PLAN MENSUAL
    const allSnaps = Array.isArray(d.snapshots) ? d.snapshots : [];
    const pages = Array.isArray(d.pages) ? d.pages : [];
    if (!allSnaps.length) {
      panel.replaceChildren(el('div', { cls: 'lz-box stack' },
        renderUnavailableBox('CAPTURA_AUSENTE'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadMeta(true) } }, L('common.refresh'))
      ));
      return;
    }

    const activeSnap = allSnaps.find(s => s.snapshotId === state.snapshotId) || allSnaps[allSnaps.length - 1];
    const pageSnaps = allSnaps.filter(s => s.pageId === activeSnap.pageId);
    const targets = Array.isArray(activeSnap.targets) ? activeSnap.targets : [];
    const relations = Array.isArray(activeSnap.relations) ? activeSnap.relations : [];
    const selTarget = targets.find(t => t.elementId === state.selectedId) || targets[0] || null;
    if (selTarget && state.selectedId !== selTarget.elementId) state.selectedId = selTarget.elementId;

    const pageSel = el('select', {
      cls: 'lz-select',
      'aria-label': L('lienzo.selectPage'),
      on: {
        change: e => {
          const nextPage = e.target.value;
          const nextList = allSnaps.filter(s => s.pageId === nextPage);
          if (nextList.length) pickSnapshot(nextList[nextList.length - 1]);
        }
      }
    }, ...pages.map(pg => el('option', {
      value: pg.pageId,
      selected: pg.pageId === activeSnap.pageId
    }, `${pg.pageId} · ${L('lienzo.ticketsCount', { count: pg.ticketCount })()}`)));

    const dateBar = pageSnaps.length > 1
      ? el('div', { cls: 'lz-date-bar', role: 'group', 'aria-label': L('lienzo.selectDate') },
          ...pageSnaps.map((s, idx) => el('button', {
            type: 'button',
            cls: 'btn sm ' + (s.snapshotId === activeSnap.snapshotId ? 'primary' : 'ghost'),
            'data-snap': s.snapshotId,
            'aria-pressed': s.snapshotId === activeSnap.snapshotId ? 'true' : 'false',
            on: { click: () => pickSnapshot(s) }
          }, pageSnaps.length === 2
            ? (idx === 0 ? L('lienzo.before') : L('lienzo.after'))
            : `${s.baseVersion || ('v' + (idx + 1))} · ${fmtShortDate(s.at).slice(5)}`))
        )
      : false;

    const keyBar = targets.length
      ? el('div', { cls: 'lz-keys' },
          ...targets.map((tg, idx) => el('button', {
            type: 'button',
            cls: 'btn lz-key-btn' + (tg.elementId === state.selectedId ? ' is-sel' : ''),
            'data-key': tg.elementId,
            'aria-pressed': tg.elementId === state.selectedId ? 'true' : 'false',
            on: { click: () => selectTarget(tg.elementId, true) }
          }, `${idx + 1} · ${tg.title || tg.elementId}`))
        )
      : false;

    const hashDetails = activeSnap.sha256
      ? el('details', { cls: 'compact-details lz-hash' },
          el('summary', {}, `${fmtShortDate(activeSnap.at)} · ${activeSnap.baseVersion} · SHA-256 ${activeSnap.sha256.slice(0, 8)}…`),
          el('code', { cls: 'lz-code' }, activeSnap.sha256),
          el('small', { cls: 'muted' }, L('lienzo.hashHint'))
        )
      : false;

    const leftCard = el('section', { cls: 'lz-box stack' },
      el('div', { cls: 'row-between' },
        pages.length > 1 ? pageSel : el('strong', {}, activeSnap.pageId),
        el('small', { cls: 'muted' }, L('lienzo.savedShot'))
      ),
      dateBar,
      renderStageImage(activeSnap, true, targets),
      keyBar,
      hashDetails
    );

    // Panel de detalle (aria-live) + Mapa de arquitectura documentado
    const graph = getDirectNeighbors(relations, state.selectedId);
    const selNodeOnly = !selTarget ? graph.nodes.find(n => n.id === state.selectedId) : null;
    const detailHeader = selTarget
      ? el('div', { cls: 'stack' },
          el('div', { cls: 'row-between' },
            el('span', { cls: 'eyebrow', style: 'margin:0' }, `${labelForLayer(L, selTarget.layer).toUpperCase()} · ${labelForKind(L, selTarget.kind).toUpperCase()}`),
            el('div', { cls: 'row-gap' },
              el('span', { cls: 'pill', 'data-s': selTarget.status === 'vigente' ? 'aprobado' : 'revision' }, labelForStatus(L, selTarget.status)),
              el('span', { cls: 'pill', 'data-s': selTarget.verified ? 'aprobado' : 'pendiente' }, selTarget.verified ? L('lienzo.verified') : L('lienzo.hypothesis'))
            )
          ),
          el('h2', { style: 'margin:0' }, selTarget.title || selTarget.elementId),
          el('p', { cls: 'muted', style: 'margin:0' }, selTarget.description || L('lienzo.noDescription')),
          selTarget.anchor ? el('code', { cls: 'lz-code' }, selTarget.anchor) : false,
          (selTarget.evidenceRefs?.length || selTarget.analysisRefs?.length)
            ? el('small', { cls: 'muted' }, `${L('lienzo.refsLabel')()}: ${[...(selTarget.evidenceRefs || []), ...(selTarget.analysisRefs || [])].join(', ')}`)
            : false
        )
      : selNodeOnly
        ? el('div', { cls: 'stack' },
            el('span', { cls: 'eyebrow', style: 'margin:0' }, L('lienzo.dataNode')),
            el('h2', { style: 'margin:0' }, selNodeOnly.title),
            el('p', { cls: 'muted', style: 'margin:0' }, L('lienzo.noDescription'))
          )
        : el('p', { cls: 'muted', style: 'margin:0' }, L('lienzo.noSelection'));

    const archNodes = [];
    graph.nodes.forEach((nd, i) => {
      if (i > 0) {
        const edge = graph.edges.find(e => e.to === nd.id || e.from === nd.id);
        if (edge) {
          archNodes.push(el('div', { cls: 'lz-edge' }, `${edge.verb} (${edge.version} · ${edge.evidenceRef})`));
        }
      }
      const isSel = nd.id === state.selectedId;
      archNodes.push(el('button', {
        type: 'button',
        cls: 'lz-node' + (isSel ? ' is-sel' : ''),
        'data-node': nd.id,
        'aria-pressed': isSel ? 'true' : 'false',
        on: {
          click: () => {
            if (nd.pageId && nd.pageId !== activeSnap.pageId) {
              const targetPageSnaps = allSnaps.filter(s => s.pageId === nd.pageId);
              if (targetPageSnaps.length) {
                state.selectedId = nd.id;
                pickSnapshot(targetPageSnaps[targetPageSnaps.length - 1]);
                return;
              }
            }
            selectTarget(nd.id, false);
          }
        }
      },
        el('strong', {}, nd.title),
        nd.kind ? el('span', { cls: 'lz-node-kind' }, nd.kind) : false
      ));
    });

    const otherPage = pages.find(pg => pg.pageId !== activeSnap.pageId);
    const jumpPageBtn = otherPage
      ? el('button', {
          type: 'button',
          cls: 'btn ghost full',
          on: {
            click: () => {
              const nextSnaps = allSnaps.filter(s => s.pageId === otherPage.pageId);
              if (nextSnaps.length) pickSnapshot(nextSnaps[nextSnaps.length - 1]);
            }
          }
        }, L('lienzo.jumpPage', { page: otherPage.pageId }))
      : false;

    const rightCard = el('section', { cls: 'lz-box stack', id: 'lz-detail-box' },
      el('div', { 'aria-live': 'polite' }, detailHeader),
      el('div', { cls: 'lz-arch stack' },
        el('h3', { style: 'margin:0' }, L('lienzo.archTitle')),
        graph.nodes.length
          ? el('div', { cls: 'stack' }, ...archNodes)
          : el('small', { cls: 'muted' }, L('lienzo.noRelations')),
        jumpPageBtn
      )
    );

    panel.replaceChildren(el('div', { cls: 'lz-grid' }, leftCard, rightCard));
  };

  void loadMeta(false);
}
