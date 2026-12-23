// GEOKATU Super App · Cascaron Multimodal Lateral sobre EDT Studio (SA-01)
// No modifica app.mjs ni el flujo de agentes DOT/Astra. 100% Offline-First, cero CDN, cero dialogos nativos.

import {
  CATALOGO_MODULOS,
  PERFILES_PROYECTO,
  normalizarClaveProyecto,
  alternarModuloConfig,
  cambiarPerfilProyecto,
  construirUrlModulo,
  calcularResumenTabla,
  exportarTablaCsv,
  validarImportacionTablas,
  cargarProyectoLocal,
  guardarProyectoLocal,
} from './superapp-tablas.mjs?v=sa1';

const ICONOS_SVG = {
  grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  edt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5M3 16l9 5 9-5"/></svg>',
  tablas: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/></svg>',
  whatsapp: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  catalogo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  pos: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  wms: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
  oficina: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg>',
  agenda: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  mapa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>',
  topografia: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><polyline points="17 7 21 7 21 11"/></svg>',
  metricas: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
};

const state = {
  projectKey: 'proyecto_general',
  projectTitle: 'Mi Proyecto',
  spaceId: '',
  config: null,
  activeModule: 'edt',
  activeTableId: '',
  drawerOpen: false,
  editConfigOpen: false,
  confirmDeleteRow: '',
  frames: new Map(),
};

function formatearNumero(n) {
  try {
    return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 }).format(Number(n || 0));
  } catch {
    return String(n || 0);
  }
}

function mostrarAviso(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  window.clearTimeout(mostrarAviso._t);
  mostrarAviso._t = window.setTimeout(() => {
    el.hidden = true;
  }, 2600);
}

function detectarContextoEdt() {
  const titleEl = document.getElementById('hdr-title');
  const rawTitle = (titleEl?.textContent || '').trim();
  const qs = new URLSearchParams(window.location.search);
  const urlSpace = (qs.get('spaceId') || qs.get('proyectoEdtId') || '').trim();
  const nombre = rawTitle && rawTitle !== 'EDT Studio' ? rawTitle : 'Proyecto Principal';
  const key = normalizarClaveProyecto(urlSpace || nombre);
  return { key, nombre, spaceId: urlSpace };
}

function sincronizarProyectoDesdeEdt() {
  const ctx = detectarContextoEdt();
  if (state.config && state.projectKey === ctx.key && state.projectTitle === ctx.nombre) return;
  state.projectKey = ctx.key;
  state.projectTitle = ctx.nombre;
  state.spaceId = ctx.spaceId;
  state.config = cargarProyectoLocal(ctx.key, { nombre: ctx.nombre, perfil: 'comercio' });
  state.config.nombre = ctx.nombre;
  if (!state.config.tablas.some((t) => t.id === state.activeTableId)) {
    state.activeTableId = state.config.tablas[0]?.id || '';
  }
  renderSidebar();
  if (state.activeModule === 'tablas') renderTablasVista();
}

function asegurarBotonesTopbar() {
  const actions = document.getElementById('hdr-actions');
  if (!actions || document.getElementById('sa-btn-drawer')) return;
  const btn = document.createElement('button');
  btn.id = 'sa-btn-drawer';
  btn.type = 'button';
  btn.className = 'icon-btn sa-trigger-btn';
  btn.setAttribute('aria-label', 'Abrir sub-ventanas GEOKATU');
  btn.setAttribute('title', 'Sub-ventanas del proyecto');
  btn.innerHTML = ICONOS_SVG.grid;
  btn.addEventListener('click', () => {
    state.drawerOpen = !state.drawerOpen;
    actualizarEstadoDrawer();
  });
  actions.prepend(btn);
}

function actualizarEstadoDrawer() {
  const backdrop = document.getElementById('sa-drawer-backdrop');
  const drawer = document.getElementById('sa-drawer');
  const shell = document.getElementById('app-shell');
  if (backdrop) backdrop.hidden = !state.drawerOpen;
  if (drawer) drawer.classList.toggle('is-open', state.drawerOpen);
  if (shell) shell.classList.toggle('sa-desktop-open', state.drawerOpen);
}

function activarModulo(moduloId) {
  state.activeModule = moduloId;
  const stage = document.getElementById('sa-stage');
  const viewport = document.getElementById('viewport');
  if (!stage || !viewport) return;

  if (moduloId === 'edt') {
    stage.hidden = true;
    viewport.hidden = false;
  } else {
    viewport.hidden = true;
    stage.hidden = false;
    if (moduloId === 'tablas') {
      renderTablasVista();
    } else {
      renderIframeModulo(moduloId);
    }
  }

  if (window.innerWidth < 1024) {
    state.drawerOpen = false;
    actualizarEstadoDrawer();
  }
  renderSidebar();
}

function renderIframeModulo(moduloId) {
  const host = document.getElementById('sa-stage');
  if (!host) return;
  const mod = CATALOGO_MODULOS.find((m) => m.id === moduloId);
  if (!mod) return;

  const url = construirUrlModulo(moduloId, {
    spaceId: state.spaceId,
    comercioId: state.config?.comercioId || '',
  });

  // Mantener barra de control superior + contenedor de iframes persistentes
  let frameWrap = host.querySelector('#sa-frame-wrap');
  if (!frameWrap) {
    host.replaceChildren();
    const bar = document.createElement('div');
    bar.className = 'sa-stage-bar';
    bar.id = 'sa-stage-bar';
    frameWrap = document.createElement('div');
    frameWrap.className = 'sa-frame-wrap';
    frameWrap.id = 'sa-frame-wrap';
    host.append(bar, frameWrap);
  } else {
    const tablasWrap = host.querySelector('#sa-tablas-root');
    if (tablasWrap) tablasWrap.hidden = true;
    frameWrap.hidden = false;
  }

  const bar = host.querySelector('#sa-stage-bar');
  bar.replaceChildren();
  const titleGroup = document.createElement('div');
  titleGroup.className = 'sa-stage-title';
  const strong = document.createElement('strong');
  strong.textContent = mod.titulo;
  const sub = document.createElement('small');
  sub.textContent = state.projectTitle + ' · ' + mod.subtitulo;
  titleGroup.append(strong, sub);

  const controls = document.createElement('div');
  controls.className = 'sa-stage-controls';

  const btnReload = document.createElement('button');
  btnReload.type = 'button';
  btnReload.className = 'btn sm ghost';
  btnReload.textContent = 'Recargar';
  btnReload.addEventListener('click', () => {
    const fr = state.frames.get(moduloId);
    if (fr) fr.src = url;
  });

  const linkFull = document.createElement('a');
  linkFull.className = 'btn sm ghost sa-link-btn';
  linkFull.href = url;
  linkFull.target = '_blank';
  linkFull.rel = 'noopener';
  linkFull.textContent = 'Pantalla completa';

  const btnBackEdt = document.createElement('button');
  btnBackEdt.type = 'button';
  btnBackEdt.className = 'btn sm primary';
  btnBackEdt.textContent = 'Volver a EDT';
  btnBackEdt.addEventListener('click', () => activarModulo('edt'));

  controls.append(btnReload, linkFull, btnBackEdt);
  bar.append(titleGroup, controls);

  // Ocultar otros iframes y mostrar/crear el activo
  for (const [id, fr] of state.frames.entries()) {
    fr.hidden = id !== moduloId;
  }
  let frame = state.frames.get(moduloId);
  if (!frame) {
    frame = document.createElement('iframe');
    frame.className = 'sa-iframe';
    frame.title = mod.titulo;
    frame.src = url;
    frame.loading = 'lazy';
    state.frames.set(moduloId, frame);
    frameWrap.append(frame);
  } else if (frame.dataset.url !== url) {
    frame.src = url;
  }
  frame.dataset.url = url;
  frame.hidden = false;
}

function descargarArchivo(nombre, contenido, tipoMime) {
  const blob = new Blob([contenido], { type: tipoMime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function construirGraficaSvg(barras, maximo) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const h = Math.max(44, barras.length * 30 + 10);
  svg.setAttribute('viewBox', `0 0 360 ${h}`);
  svg.setAttribute('class', 'sa-chart-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Grafica comparativa de valores de la tabla');

  const topMax = maximo > 0 ? maximo : 1;
  barras.forEach((b, i) => {
    const y = i * 30 + 8;
    const w = Math.max(4, Math.round((Math.max(0, b.valor) / topMax) * 180));

    const label = document.createElementNS(ns, 'text');
    label.setAttribute('x', '0');
    label.setAttribute('y', String(y + 13));
    label.setAttribute('class', 'sa-chart-label');
    label.textContent = b.etiqueta.slice(0, 18);

    const track = document.createElementNS(ns, 'rect');
    track.setAttribute('x', '118');
    track.setAttribute('y', String(y + 2));
    track.setAttribute('width', '180');
    track.setAttribute('height', '14');
    track.setAttribute('rx', '7');
    track.setAttribute('class', 'sa-chart-track');

    const bar = document.createElementNS(ns, 'rect');
    bar.setAttribute('x', '118');
    bar.setAttribute('y', String(y + 2));
    bar.setAttribute('width', String(w));
    bar.setAttribute('height', '14');
    bar.setAttribute('rx', '7');
    bar.setAttribute('class', 'sa-chart-bar');

    const val = document.createElementNS(ns, 'text');
    val.setAttribute('x', '356');
    val.setAttribute('y', String(y + 13));
    val.setAttribute('text-anchor', 'end');
    val.setAttribute('class', 'sa-chart-val');
    val.textContent = formatearNumero(b.valor);

    svg.append(label, track, bar, val);
  });
  return svg;
}

function renderTablasVista() {
  const host = document.getElementById('sa-stage');
  if (!host || !state.config) return;

  const frameWrap = host.querySelector('#sa-frame-wrap');
  if (frameWrap) frameWrap.hidden = true;
  const barOld = host.querySelector('#sa-stage-bar');
  if (barOld) barOld.hidden = true;

  let root = host.querySelector('#sa-tablas-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'sa-tablas-root';
    root.className = 'sa-tablas-root';
    host.append(root);
  }
  root.hidden = false;
  root.replaceChildren();

  const tablas = state.config.tablas || [];
  let tablaActiva = tablas.find((t) => t.id === state.activeTableId) || tablas[0];
  if (tablaActiva) state.activeTableId = tablaActiva.id;
  const resumen = tablaActiva ? calcularResumenTabla(tablaActiva) : null;

  // Cabecera
  const head = document.createElement('div');
  head.className = 'sa-stage-bar';
  const tg = document.createElement('div');
  tg.className = 'sa-stage-title';
  const h2 = document.createElement('strong');
  h2.textContent = 'Tablas y Analytics · ' + state.projectTitle;
  const sm = document.createElement('small');
  sm.textContent = 'Perfil: ' + (PERFILES_PROYECTO[state.config.perfil]?.titulo || 'Proyecto') + ' · 100 % Offline';
  tg.append(h2, sm);

  const btnBack = document.createElement('button');
  btnBack.type = 'button';
  btnBack.className = 'btn sm primary';
  btnBack.textContent = 'Volver a EDT';
  btnBack.addEventListener('click', () => activarModulo('edt'));
  head.append(tg, btnBack);
  root.append(head);

  const body = document.createElement('div');
  body.className = 'sa-tablas-body';

  // KPIs
  const kpis = document.createElement('div');
  kpis.className = 'sa-kpi-grid';
  const kpiItems = [
    ['Tablas activas', String(tablas.length)],
    ['Registros', String(resumen ? resumen.totalFilas : 0)],
    [resumen?.columnaNumerica || 'Total numerico', formatearNumero(resumen ? resumen.sumaNumerica : 0)],
    ['Sub-ventanas', String(state.config.modulosActivos.length)],
  ];
  for (const [lbl, val] of kpiItems) {
    const tile = document.createElement('div');
    tile.className = 'sa-kpi-tile';
    const sp = document.createElement('span');
    sp.textContent = lbl;
    const st = document.createElement('strong');
    st.textContent = val;
    tile.append(sp, st);
    kpis.append(tile);
  }
  body.append(kpis);

  // Selector de tablas por chips + crear tabla
  const tabBar = document.createElement('div');
  tabBar.className = 'sa-chips-row';
  for (const t of tablas) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'chip';
    chip.setAttribute('aria-pressed', String(t.id === state.activeTableId));
    chip.textContent = t.nombre + ' (' + (t.filas?.length || 0) + ')';
    chip.addEventListener('click', () => {
      state.activeTableId = t.id;
      state.confirmDeleteRow = '';
      renderTablasVista();
    });
    tabBar.append(chip);
  }
  const btnNewTable = document.createElement('button');
  btnNewTable.type = 'button';
  btnNewTable.className = 'btn sm ghost';
  btnNewTable.textContent = '+ Nueva tabla';
  btnNewTable.addEventListener('click', () => {
    const idx = tablas.length + 1;
    const nueva = {
      id: 'tbl_custom_' + Date.now(),
      nombre: 'Tabla ' + idx,
      columnas: [
        { id: 'concepto', titulo: 'Concepto', tipo: 'texto' },
        { id: 'categoria', titulo: 'Categoria', tipo: 'texto' },
        { id: 'valor', titulo: 'Valor', tipo: 'numero' },
        { id: 'estado', titulo: 'Estado', tipo: 'texto' },
      ],
      filas: [],
    };
    state.config.tablas.push(nueva);
    state.activeTableId = nueva.id;
    guardarProyectoLocal(state.config);
    renderTablasVista();
    mostrarAviso('Nueva tabla creada.');
  });
  tabBar.append(btnNewTable);
  body.append(tabBar);

  if (tablaActiva) {
    // Panel de tabla editable
    const card = document.createElement('section');
    card.className = 'card sa-table-card';

    const cardHead = document.createElement('div');
    cardHead.className = 'row-between';
    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'sa-table-title-input';
    nameInput.value = tablaActiva.nombre;
    nameInput.setAttribute('aria-label', 'Nombre de la tabla');
    nameInput.addEventListener('change', () => {
      tablaActiva.nombre = nameInput.value.trim().slice(0, 60) || 'Tabla';
      guardarProyectoLocal(state.config);
      renderTablasVista();
    });

    const ioRow = document.createElement('div');
    ioRow.className = 'row-gap';

    const btnCsv = document.createElement('button');
    btnCsv.type = 'button';
    btnCsv.className = 'btn sm ghost';
    btnCsv.textContent = 'CSV';
    btnCsv.addEventListener('click', () => {
      descargarArchivo(tablaActiva.id + '.csv', exportarTablaCsv(tablaActiva), 'text/csv;charset=utf-8');
      mostrarAviso('Tabla exportada a CSV.');
    });

    const btnJson = document.createElement('button');
    btnJson.type = 'button';
    btnJson.className = 'btn sm ghost';
    btnJson.textContent = 'Respaldar JSON';
    btnJson.addEventListener('click', () => {
      descargarArchivo(
        'geokatu_tablas_' + state.projectKey + '.json',
        JSON.stringify({ projectKey: state.projectKey, tablas: state.config.tablas }, null, 2),
        'application/json',
      );
      mostrarAviso('Respaldo JSON descargado.');
    });

    const importInput = document.createElement('input');
    importInput.type = 'file';
    importInput.accept = 'application/json,.json';
    importInput.hidden = true;
    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const importadas = validarImportacionTablas(String(reader.result || ''));
          state.config.tablas = importadas;
          state.activeTableId = importadas[0].id;
          guardarProyectoLocal(state.config);
          renderTablasVista();
          mostrarAviso('Tablas importadas correctamente.');
        } catch {
          mostrarAviso('Archivo JSON de tablas no valido.');
        }
      };
      reader.readAsText(f);
      importInput.value = '';
    });

    const btnImport = document.createElement('button');
    btnImport.type = 'button';
    btnImport.className = 'btn sm ghost';
    btnImport.textContent = 'Importar';
    btnImport.addEventListener('click', () => importInput.click());

    ioRow.append(btnCsv, btnJson, btnImport, importInput);
    cardHead.append(nameInput, ioRow);
    card.append(cardHead);

    // Agregar fila (sin formulario nativo por CSP form-action 'none')
    const addRow = document.createElement('div');
    addRow.className = 'sa-add-row';
    const inputs = {};
    for (const col of tablaActiva.columnas) {
      const inp = document.createElement('input');
      inp.type = col.tipo === 'numero' ? 'number' : 'text';
      inp.placeholder = col.titulo;
      inp.setAttribute('aria-label', col.titulo);
      inputs[col.id] = inp;
      addRow.append(inp);
    }
    const btnAdd = document.createElement('button');
    btnAdd.type = 'button';
    btnAdd.className = 'btn sm primary';
    btnAdd.textContent = '+ Agregar';
    btnAdd.addEventListener('click', () => {
      const row = { id: 'r_' + Date.now() };
      let tieneDato = false;
      for (const col of tablaActiva.columnas) {
        const raw = (inputs[col.id].value || '').trim();
        if (raw) tieneDato = true;
        row[col.id] = col.tipo === 'numero' ? Number(raw || 0) || 0 : raw.slice(0, 140);
      }
      if (!tieneDato) {
        mostrarAviso('Escribe al menos un dato para agregar la fila.');
        return;
      }
      tablaActiva.filas.push(row);
      guardarProyectoLocal(state.config);
      renderTablasVista();
    });
    addRow.append(btnAdd);
    card.append(addRow);

    // Tabla de registros
    const scroll = document.createElement('div');
    scroll.className = 'sa-table-scroll';
    const table = document.createElement('table');
    table.className = 'sa-data-table';
    const thead = document.createElement('thead');
    const trH = document.createElement('tr');
    for (const col of tablaActiva.columnas) {
      const th = document.createElement('th');
      th.textContent = col.titulo;
      trH.append(th);
    }
    const thAct = document.createElement('th');
    thAct.textContent = 'Accion';
    trH.append(thAct);
    thead.append(trH);
    table.append(thead);

    const tbody = document.createElement('tbody');
    for (const row of tablaActiva.filas) {
      const tr = document.createElement('tr');
      for (const col of tablaActiva.columnas) {
        const td = document.createElement('td');
        const cellInp = document.createElement('input');
        cellInp.type = col.tipo === 'numero' ? 'number' : 'text';
        cellInp.className = 'sa-cell-input';
        cellInp.value = row[col.id] ?? '';
        cellInp.setAttribute('aria-label', col.titulo);
        cellInp.addEventListener('change', () => {
          row[col.id] = col.tipo === 'numero' ? Number(cellInp.value || 0) || 0 : cellInp.value.slice(0, 140);
          guardarProyectoLocal(state.config);
          renderTablasVista();
        });
        td.append(cellInp);
        tr.append(td);
      }
      const tdAct = document.createElement('td');
      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn sm ghost sa-del-btn';
      const isConfirming = state.confirmDeleteRow === row.id;
      btnDel.textContent = isConfirming ? 'Confirmar' : 'Quitar';
      btnDel.addEventListener('click', () => {
        if (state.confirmDeleteRow !== row.id) {
          state.confirmDeleteRow = row.id;
          renderTablasVista();
          return;
        }
        tablaActiva.filas = tablaActiva.filas.filter((x) => x.id !== row.id);
        state.confirmDeleteRow = '';
        guardarProyectoLocal(state.config);
        renderTablasVista();
      });
      tdAct.append(btnDel);
      tr.append(tdAct);
      tbody.append(tr);
    }
    table.append(tbody);
    scroll.append(table);
    card.append(scroll);
    body.append(card);

    // Grafica SVG pura (cero CDN)
    if (resumen && resumen.barras.length > 0) {
      const chartCard = document.createElement('section');
      chartCard.className = 'card';
      const chTitle = document.createElement('h3');
      chTitle.textContent = 'Distribucion · ' + (resumen.columnaNumerica || 'Valores');
      chartCard.append(chTitle, construirGraficaSvg(resumen.barras, resumen.maximo));
      body.append(chartCard);
    }
  }

  root.append(body);
}

function renderSidebar() {
  const drawer = document.getElementById('sa-drawer');
  if (!drawer || !state.config) return;
  drawer.replaceChildren();

  const top = document.createElement('div');
  top.className = 'sa-drawer-head';
  const meta = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = state.projectTitle;
  const sub = document.createElement('small');
  sub.textContent = 'Super App GEOKATU · ' + (PERFILES_PROYECTO[state.config.perfil]?.titulo || 'Proyecto');
  meta.append(title, sub);

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.className = 'icon-btn';
  btnClose.setAttribute('aria-label', 'Cerrar panel lateral');
  btnClose.innerHTML = ICONOS_SVG.close;
  btnClose.addEventListener('click', () => {
    state.drawerOpen = false;
    actualizarEstadoDrawer();
  });
  top.append(meta, btnClose);
  drawer.append(top);

  // Selector de tipo de proyecto (chips tactiles nativos en JS)
  const profSec = document.createElement('div');
  profSec.className = 'sa-section';
  const profLabel = document.createElement('span');
  profLabel.className = 'sa-section-label';
  profLabel.textContent = 'Tipo de proyecto';
  const profChips = document.createElement('div');
  profChips.className = 'sa-chips-row';
  for (const perfil of Object.values(PERFILES_PROYECTO)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip sa-mini-chip';
    btn.setAttribute('aria-pressed', String(state.config.perfil === perfil.id));
    btn.textContent = perfil.titulo;
    btn.addEventListener('click', () => {
      state.config = cambiarPerfilProyecto(state.config, perfil.id, true);
      state.activeTableId = state.config.tablas[0]?.id || '';
      guardarProyectoLocal(state.config);
      renderSidebar();
      if (state.activeModule === 'tablas') renderTablasVista();
      mostrarAviso('Perfil cambiado a ' + perfil.titulo + '.');
    });
    profChips.append(btn);
  }
  profSec.append(profLabel, profChips);
  drawer.append(profSec);

  // Lista de sub-ventanas activas
  const navSec = document.createElement('div');
  navSec.className = 'sa-section';
  const navLabel = document.createElement('span');
  navLabel.className = 'sa-section-label';
  navLabel.textContent = 'Sub-ventanas del proyecto';
  const navList = document.createElement('div');
  navList.className = 'sa-nav-list';

  for (const modId of state.config.modulosActivos) {
    const mod = CATALOGO_MODULOS.find((m) => m.id === modId);
    if (!mod) continue;
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'sa-nav-item';
    item.setAttribute('aria-current', state.activeModule === mod.id ? 'page' : 'false');
    const ic = document.createElement('span');
    ic.className = 'sa-nav-ico';
    ic.innerHTML = ICONOS_SVG[mod.id] || ICONOS_SVG.grid;
    const txt = document.createElement('span');
    txt.className = 'sa-nav-txt';
    const st = document.createElement('strong');
    st.textContent = mod.titulo;
    const sm = document.createElement('small');
    sm.textContent = mod.subtitulo;
    txt.append(st, sm);
    item.append(ic, txt);
    item.addEventListener('click', () => activarModulo(mod.id));
    navList.append(item);
  }
  navSec.append(navLabel, navList);
  drawer.append(navSec);

  // Configuracion de modulos y comercioId vinculado
  const cfgSec = document.createElement('div');
  cfgSec.className = 'sa-section';
  const btnCfg = document.createElement('button');
  btnCfg.type = 'button';
  btnCfg.className = 'btn sm ghost full';
  btnCfg.textContent = state.editConfigOpen ? 'Ocultar configuracion de modulos' : 'Activar / quitar modulos';
  btnCfg.addEventListener('click', () => {
    state.editConfigOpen = !state.editConfigOpen;
    renderSidebar();
  });
  cfgSec.append(btnCfg);

  if (state.editConfigOpen) {
    const cidWrap = document.createElement('div');
    cidWrap.className = 'sa-cid-wrap';
    const cidLbl = document.createElement('small');
    cidLbl.textContent = 'ID de comercio vinculado (opcional para WhatsApp/Catalogo)';
    const cidInp = document.createElement('input');
    cidInp.type = 'text';
    cidInp.placeholder = 'Ej. uid del comercio o vacio';
    cidInp.value = state.config.comercioId || '';
    cidInp.addEventListener('change', () => {
      state.config.comercioId = cidInp.value.trim().slice(0, 64);
      guardarProyectoLocal(state.config);
      mostrarAviso('ID de comercio guardado.');
    });
    cidWrap.append(cidLbl, cidInp);
    cfgSec.append(cidWrap);

    const modGrid = document.createElement('div');
    modGrid.className = 'sa-chips-row';
    for (const mod of CATALOGO_MODULOS) {
      if (mod.fijo) continue;
      const active = state.config.modulosActivos.includes(mod.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip sa-mini-chip';
      chip.setAttribute('aria-pressed', String(active));
      chip.textContent = mod.titulo;
      chip.addEventListener('click', () => {
        state.config = alternarModuloConfig(state.config, mod.id);
        guardarProyectoLocal(state.config);
        if (!state.config.modulosActivos.includes(state.activeModule)) {
          activarModulo('edt');
        } else {
          renderSidebar();
        }
      });
      modGrid.append(chip);
    }
    cfgSec.append(modGrid);
  }
  drawer.append(cfgSec);
}

function montarCascaron() {
  const shell = document.getElementById('app-shell');
  const viewport = document.getElementById('viewport');
  if (!shell || !viewport || document.getElementById('sa-stage')) return;

  const stage = document.createElement('section');
  stage.id = 'sa-stage';
  stage.className = 'sa-stage';
  stage.hidden = true;
  stage.setAttribute('aria-label', 'Sub-ventana activa del proyecto');
  viewport.insertAdjacentElement('afterend', stage);

  const backdrop = document.createElement('div');
  backdrop.id = 'sa-drawer-backdrop';
  backdrop.className = 'sa-drawer-backdrop';
  backdrop.hidden = true;
  backdrop.addEventListener('click', () => {
    state.drawerOpen = false;
    actualizarEstadoDrawer();
  });

  const drawer = document.createElement('aside');
  drawer.id = 'sa-drawer';
  drawer.className = 'sa-drawer';
  drawer.setAttribute('aria-label', 'Sub-ventanas del proyecto');

  document.body.append(backdrop, drawer);

  // Cuando el usuario toca cualquier boton del dock nativo de EDT, volver a EDT limpio
  document.querySelectorAll('#dock button').forEach((b) => {
    b.addEventListener('click', () => {
      if (state.activeModule !== 'edt') activarModulo('edt');
    });
  });

  // Observar cambios de titulo/proyecto en EDT sin modificar app.mjs
  const hdrTitle = document.getElementById('hdr-title');
  const hdrActions = document.getElementById('hdr-actions');
  if (hdrTitle) {
    new MutationObserver(() => sincronizarProyectoDesdeEdt()).observe(hdrTitle, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  if (hdrActions) {
    new MutationObserver(() => asegurarBotonesTopbar()).observe(hdrActions, { childList: true });
  }

  asegurarBotonesTopbar();
  sincronizarProyectoDesdeEdt();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montarCascaron);
  } else {
    montarCascaron();
  }
}
