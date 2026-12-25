// GEOKATU Super App · Cascaron Multimodal Lateral sobre EDT Studio (SA-12)
// No modifica app.mjs ni el flujo de agentes DOT/Astra. 100% Offline-First, LRU 2 iframes, popstate y sync nube.

import {
  CATALOGO_MODULOS,
  PERFILES_PROYECTO,
  MAX_LIVE_FRAMES,
  normalizarClaveProyecto,
  alternarModuloConfig,
  cambiarPerfilProyecto,
  construirUrlModulo,
  gestionarPoolFrames,
  calcularResumenTabla,
  exportarTablaCsv,
  validarImportacionTablas,
  cargarProyectoLocal,
  guardarProyectoLocal,
  cargarStatsCacheLocal,
} from './superapp-tablas.mjs?v=sa12';

import {
  sincronizarProyectoNube,
  cargarAnalyticsWhatsApp,
  suscribirSesionFirebase,
  precalentarAuthFirebase,
  authRapidoListo,
  iniciarSesionGoogleRapido,
  cargarBilleteraCliente,
  cargarBilleteraCacheLocal,
  verificarAccesoGeo,
  cargarAccesoGeoCacheLocal,
} from './superapp-sync.mjs?v=sa12';

import {
  POLITICA_COMERCIAL,
  evaluarEstadoBilletera,
} from './superapp-billetera.mjs?v=sa12';

import {
  EVENTOS_KATU,
  crearBusKatu,
} from '../../katu/katu-bus.mjs?v=sa12';

import {
  renderVistaConfiguracionKatu,
} from '../../katu/katu-config.mjs?v=sa12';

import {
  crearControladorOnboardingKatu,
  renderVistaHubKatu,
} from '../../katu/katu-onboarding.mjs?v=sa12';

import {
  obtenerBlueprint,
  cargarEstadoOnboarding,
  calcularProgresoOnboarding,
} from '../../katu/katu-blueprints.mjs?v=sa12';

import {
  responderKatuCmv,
} from '../../katu/katu-cmv-brain.mjs?v=sa12';

const ICONOS_SVG = {
  hub: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
  pyrorig: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  grid: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  edt: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5M3 16l9 5 9-5"/></svg>',
  tablas: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="9" x2="9" y2="21"/></svg>',
  whatsapp: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  catalogo: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
  pos: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  wms: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/></svg>',
  config: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  agenda: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  mapa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/></svg>',
  topografia: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><polyline points="17 7 21 7 21 11"/></svg>',
  metricas: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
  close: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
  reload: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
  expand: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
  cloud: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/><line x1="8" y1="23" x2="16" y2="23"/></svg>',
  send: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5"/><polyline points="5 12 12 5 19 12"/></svg>',
  geoPin: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
  katuSpark: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  shield: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>',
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
  frameLru: [],
  syncStatus: 'local',
  syncTimer: 0,
  waStats: null,
  waLoading: false,
  historyGuardActive: false,
  demoModeRequest: false,
  swReadyCount: 0,
  wallet: null,
  walletLoading: false,
  geoAccess: { autorizado: false, motivo: 'sin_verificar', nivel: 'invitado' },
  geoChecking: false,
  katuBus: null,
  onboardingCtrl: null,
  usuarioAutenticado: false,
  authResuelto: false,
  usuarioUid: '',
  usuarioEmail: '',
  drawerTab: 'herramientas',
  herramientaActiva: '',
  appMedidaViewport: 'movil',
  katuModalOpen: false,
  katuRespuesta: null,
  katuEscuchando: false,
  katuReconocimiento: null,
  inspectMode: false,
  inspectPuntos: [],
  inspectNota: '',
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


function esRaizKatu() {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname || '/';
  return p === '/' || p === '/index.html';
}

function etiquetaRaizActiva() {
  return esRaizKatu() ? 'KATU' : 'EDT';
}

function blindarMarcaCabeceraKatu() {
  if (!esRaizKatu()) return;
  const titleEl = document.getElementById('hdr-title');
  const subEl = document.getElementById('hdr-sub');
  if (titleEl && (titleEl.textContent || '').trim() === 'EDT Studio') {
    titleEl.textContent = 'KATU';
  }
  if (subEl) {
    const subTxt = (subEl.textContent || '').trim();
    if (!subTxt || subTxt === 'GEOKATU · Proyectos' || subTxt === 'GEOKATU') {
      subEl.textContent = 'GEO | KATU · Negocios';
    }
  }
}


function detectarSiTieneProyectosEnRaiz() {
  const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);
  if (ob && ob.blueprintId && (ob.completado || ob.paso === 'probando_producto' || ob.paso === 'activar_plan')) {
    return true;
  }
  if (typeof document === 'undefined') return false;
  const vp = document.getElementById('viewport');
  const txt = (vp?.textContent || '').trim();
  if (/MIS PROYECTOS\s*\(\s*0\s*\)/i.test(txt) || /MY PROJECTS\s*\(\s*0\s*\)/i.test(txt)) {
    return false;
  }
  const match = txt.match(/MIS PROYECTOS\s*\(\s*(\d+)\s*\)/i) || txt.match(/MY PROJECTS\s*\(\s*(\d+)\s*\)/i);
  if (match) return Number(match[1]) > 0;
  return Boolean(state.spaceId);
}

function obtenerHerramientasVisiblesUsuario() {
  const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);
  if (ob && ob.blueprintId) {
    const bp = obtenerBlueprint(ob.blueprintId);
    const list = bp.modulos.filter((id) => id !== 'hub');
    return bp.id === 'app_medida' ? list : list.filter((id) => id !== 'edt');
  }
  if (!detectarSiTieneProyectosEnRaiz()) return [];
  const activas = (state.config?.modulosActivos || []).filter((id) => id !== 'hub' && id !== 'mapa' && id !== 'edt');
  return activas.length ? activas : ['whatsapp', 'tablas', 'config'];
}

function obtenerContextoCmvActual() {
  const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);
  const tieneProyectos = detectarSiTieneProyectosEnRaiz();
  const bp = ob.blueprintId ? obtenerBlueprint(ob.blueprintId) : null;
  const prog = ob.blueprintId ? calcularProgresoOnboarding(ob) : { porcentaje: 0, siguiente: null };
  return {
    nombre: ob.usuarioNombre || (state.usuarioEmail ? state.usuarioEmail.split('@')[0] : 'Creador'),
    tieneProyectos,
    blueprintId: ob.blueprintId || '',
    bpTitulo: ob.proyectoNombre || bp?.titulo || state.projectTitle,
    porcentaje: prog.porcentaje,
    siguienteTitulo: prog.siguiente?.titulo || '',
    moduloPrincipal: bp?.moduloPrueba || 'whatsapp',
  };
}

function detectarContextoEdt() {
  const titleEl = document.getElementById('hdr-title');
  const rawTitle = (titleEl?.textContent || '').trim();
  const qs = new URLSearchParams(window.location.search);
  const urlSpace = (qs.get('spaceId') || qs.get('proyectoEdtId') || '').trim();
  const nombre = rawTitle && rawTitle !== 'EDT Studio' && rawTitle !== 'KATU' ? rawTitle : 'Proyecto Principal';
  const key = normalizarClaveProyecto(urlSpace || nombre);
  return { key, nombre, spaceId: urlSpace };
}

function persistirYProgramarSync({ inmediato = false } = {}) {
  if (!state.config) return;
  state.config = guardarProyectoLocal(state.config, globalThis.localStorage, { marcarPendiente: true });
  state.syncStatus = 'pendiente';
  window.clearTimeout(state.syncTimer);
  state.syncTimer = window.setTimeout(() => {
    void ejecutarSyncNube({ silencioso: true });
  }, inmediato ? 150 : 1200);
}

async function ejecutarSyncNube({ silencioso = false } = {}) {
  if (!state.config) return;
  const proyectoAntes = state.projectKey;
  state.syncStatus = 'sincronizando';
  if (state.activeModule === 'tablas') actualizarBadgeSync();

  const res = await sincronizarProyectoNube(state.config);
  if (state.projectKey !== proyectoAntes) return;

  if (res.ok && res.config) {
    state.config = guardarProyectoLocal(res.config, globalThis.localStorage, { marcarPendiente: false });
    state.syncStatus = 'nube';
    if (!state.config.tablas.some((t) => t.id === state.activeTableId)) {
      state.activeTableId = state.config.tablas[0]?.id || '';
    }
    renderSidebar();
    if (state.activeModule === 'tablas') renderTablasVista();
    if (!silencioso) {
      mostrarAviso(res.estado === 'descargado' ? 'Proyecto actualizado desde la nube.' : 'Tablas respaldadas en la nube.');
    }
  } else {
    state.syncStatus = state.config.pendingSync ? 'local_pendiente' : 'local';
    if (state.activeModule === 'tablas') actualizarBadgeSync();
    if (!silencioso) mostrarAviso('Guardado 100 % local (sin conexion o sin sesion nube).');
  }
}

async function refrescarMetricasWhatsApp({ forzar = false } = {}) {
  if (!state.config) return;
  if (state.waLoading && !forzar) return;
  const key = state.projectKey;
  state.waLoading = true;
  if (!state.waStats) {
    state.waStats = cargarStatsCacheLocal(key);
  }
  const data = await cargarAnalyticsWhatsApp(key, { comercioId: state.config.comercioId || '' });
  state.waLoading = false;
  if (state.projectKey !== key) return;
  state.waStats = data;
  if (state.activeModule === 'tablas') renderTablasVista();
}


async function refrescarBilletera({ forzar = false } = {}) {
  if (!state.config) return;
  if (state.walletLoading && !forzar) return;
  const key = state.projectKey;
  state.walletLoading = true;
  if (!state.wallet) {
    const raw = cargarBilleteraCacheLocal(key);
    state.wallet = raw ? evaluarEstadoBilletera({ ...raw, _fuente: 'cache_offline' }) : evaluarEstadoBilletera({});
  }
  const data = await cargarBilleteraCliente(key);
  state.walletLoading = false;
  if (state.projectKey !== key) return;
  state.wallet = data;
  if (state.activeModule === 'tablas') renderTablasVista();
}

async function refrescarAccesoGeo({ forzar = false } = {}) {
  if (state.geoChecking && !forzar) return;
  state.geoChecking = true;
  const res = await verificarAccesoGeo();
  state.geoChecking = false;
  state.geoAccess = res;
  actualizarSwitcherDual();
  if (state.activeModule === 'mapa') {
    renderModuloGeo();
  }
}

function actualizarSwitcherDual() {
  const sw = document.getElementById('sa-dual-switch');
  if (!sw) return;
  const enGeo = state.activeModule === 'mapa';
  const btnGeo = sw.querySelector('[data-shell="geo"]');
  const btnKatu = sw.querySelector('[data-shell="katu"]');
  if (btnGeo) btnGeo.setAttribute('aria-pressed', String(enGeo));
  if (btnKatu) btnKatu.setAttribute('aria-pressed', String(!enGeo));
}

function asegurarSwitcherDualTopbar() {
  const topbar = document.querySelector('#app-shell .topbar');
  const actions = document.getElementById('hdr-actions');
  if (!topbar || !actions || document.getElementById('sa-dual-switch')) return;

  const nav = document.createElement('div');
  nav.id = 'sa-dual-switch';
  nav.className = 'sa-dual-switch';
  nav.setAttribute('role', 'group');
  nav.setAttribute('aria-label', 'Cambiar entre GEO y KATU');

  const btnGeo = document.createElement('button');
  btnGeo.type = 'button';
  btnGeo.className = 'sa-dual-btn';
  btnGeo.dataset.shell = 'geo';
  btnGeo.setAttribute('aria-pressed', 'false');
  btnGeo.innerHTML = `${ICONOS_SVG.geoPin}<span>GEO</span>`;
  btnGeo.addEventListener('click', () => activarModulo('mapa'));

  const btnKatu = document.createElement('button');
  btnKatu.type = 'button';
  btnKatu.className = 'sa-dual-btn';
  btnKatu.dataset.shell = 'katu';
  btnKatu.setAttribute('aria-pressed', 'true');
  btnKatu.innerHTML = `${ICONOS_SVG.katuSpark}<span>KATU</span>`;
  btnKatu.addEventListener('click', () => {
    if (state.activeModule === 'mapa') activarModulo('edt');
  });

  nav.append(btnGeo, btnKatu);
  if (esRaizKatu()) {
    topbar.prepend(nav);
  } else {
    topbar.insertBefore(nav, actions);
  }
  actualizarSwitcherDual();
}

function renderModuloGeo() {
  if (state.geoAccess?.autorizado) {
    const gate = document.querySelector('#sa-stage #sa-geo-gate');
    if (gate) gate.hidden = true;
    renderIframeModulo('mapa');
    return;
  }

  const host = document.getElementById('sa-stage');
  if (!host) return;
  const frameWrap = host.querySelector('#sa-frame-wrap');
  if (frameWrap) frameWrap.hidden = true;
  const barOld = host.querySelector('#sa-stage-bar');
  if (barOld) barOld.hidden = true;
  const tablasWrap = host.querySelector('#sa-tablas-root');
  if (tablasWrap) tablasWrap.hidden = true;
  const cfgWrap = host.querySelector('#sa-config-root');
  if (cfgWrap) cfgWrap.hidden = true;
  const hubWrap = host.querySelector('#sa-hub-root');
  if (hubWrap) hubWrap.hidden = true;
  const toolsOld = host.querySelector('#sa-tools-root');
  if (toolsOld) toolsOld.hidden = true;

  let gate = host.querySelector('#sa-geo-gate');
  if (!gate) {
    gate = document.createElement('div');
    gate.id = 'sa-geo-gate';
    gate.className = 'sa-geo-gate';
    host.append(gate);
  }
  gate.hidden = false;
  gate.replaceChildren();

  const card = document.createElement('section');
  card.className = 'card sa-geo-card';

  const ico = document.createElement('div');
  ico.className = 'sa-geo-ico';
  ico.innerHTML = ICONOS_SVG.shield;

  const pill = document.createElement('span');
  pill.className = 'sa-stat-pill';
  pill.textContent = 'Acceso exclusivo clientes verificados';

  const h2 = document.createElement('h2');
  h2.className = 'sa-geo-title';
  h2.textContent = 'Ventana GEO · Territorio real GEOKATU';

  const p = document.createElement('p');
  p.className = 'sa-geo-desc';
  p.textContent = 'GEO muestra el mapa vectorial offline y los comercios verificados en terreno. Completa tu verificacion KYC o inicia sesion con tu cuenta verificada para desbloquearlo.';

  const actions = document.createElement('div');
  actions.className = 'sa-geo-actions';

  const linkKyc = document.createElement('a');
  linkKyc.className = 'btn sm primary sa-link-btn';
  linkKyc.href = '/kyc';
  linkKyc.textContent = 'Verificar cuenta (KYC)';

  const btnRetry = document.createElement('button');
  btnRetry.type = 'button';
  btnRetry.className = 'btn sm ghost';
  btnRetry.textContent = state.geoChecking ? 'Verificando...' : 'Comprobar acceso';
  btnRetry.addEventListener('click', () => void refrescarAccesoGeo({ forzar: true }));

  const btnBack = document.createElement('button');
  btnBack.type = 'button';
  btnBack.className = 'btn sm ghost';
  btnBack.textContent = 'Volver a KATU';
  btnBack.addEventListener('click', () => activarModulo('edt'));

  actions.append(linkKyc, btnRetry, btnBack);
  card.append(ico, pill, h2, p, actions);
  gate.append(card);
}

function construirTarjetaBilleteraPrepago() {
  const card = document.createElement('section');
  card.className = 'card sa-wallet-card';
  const w = state.wallet || evaluarEstadoBilletera({});

  const head = document.createElement('div');
  head.className = 'row-between';

  const left = document.createElement('div');
  const h3 = document.createElement('h3');
  h3.className = 'sa-wa-title';
  h3.textContent = 'Billetera KATU y Garantia';
  const sub = document.createElement('small');
  sub.className = 'sa-wa-sub';
  sub.textContent = `Plan prepago · Instalacion $${formatearNumero(POLITICA_COMERCIAL.instalacionCop)} (3 meses garantia) · Recargas $${formatearNumero(POLITICA_COMERCIAL.recargaEstandarCop)}`;
  left.append(h3, sub);

  const badge = document.createElement('span');
  badge.className = 'sa-wallet-badge sa-wallet-' + w.estado;
  badge.textContent = w.etiqueta;

  head.append(left, badge);
  card.append(head);

  const grid = document.createElement('div');
  grid.className = 'sa-wallet-grid';
  const items = [
    ['Saldo protegido', '$' + formatearNumero(w.saldoCop) + ' COP'],
    ['Tokens disponibles', formatearNumero(w.tokensDisponibles)],
    ['Inactividad (limite 30d)', `${w.diasInactivo} / ${POLITICA_COMERCIAL.diasHibernacion} dias`],
    ['Devolucion garantizada', `${POLITICA_COMERCIAL.devolucionDiasCalendario} dias calendario`],
  ];
  for (const [lbl, val] of items) {
    const box = document.createElement('div');
    box.className = 'sa-wallet-stat';
    const sp = document.createElement('span');
    sp.textContent = lbl;
    const st = document.createElement('strong');
    st.textContent = val;
    box.append(sp, st);
    grid.append(box);
  }
  card.append(grid);

  const msg = document.createElement('p');
  msg.className = 'sa-wallet-msg';
  msg.textContent = w.mensaje;
  card.append(msg);

  if (w.ultimoTxSui || w.ultimoHashLibro) {
    const proof = document.createElement('small');
    proof.className = 'sa-wallet-proof';
    const tx = w.ultimoTxSui ? `SUI: ${w.ultimoTxSui.slice(0, 18)}...` : '';
    const h = w.ultimoHashLibro ? `Hash: ${w.ultimoHashLibro.slice(0, 16)}...` : '';
    proof.textContent = ['Libro inmutable', tx, h].filter(Boolean).join(' · ');
    card.append(proof);
  }

  const foot = document.createElement('div');
  foot.className = 'row-between sa-wa-foot';

  const btnSync = document.createElement('button');
  btnSync.type = 'button';
  btnSync.className = 'btn sm ghost';
  btnSync.textContent = state.walletLoading ? '...' : 'Actualizar saldo';
  btnSync.addEventListener('click', () => void refrescarBilletera({ forzar: true }));

  const rightBtns = document.createElement('div');
  rightBtns.className = 'row-gap';

  if (w.puedeReactivar) {
    const btnReact = document.createElement('button');
    btnReact.type = 'button';
    btnReact.className = 'btn sm primary';
    btnReact.textContent = 'Reactivar Agente';
    btnReact.addEventListener('click', () => activarModulo('whatsapp'));
    rightBtns.append(btnReact);
  } else {
    const btnRecarga = document.createElement('button');
    btnRecarga.type = 'button';
    btnRecarga.className = 'btn sm primary';
    btnRecarga.textContent = 'Recargar $50.000';
    btnRecarga.addEventListener('click', () => {
      mostrarAviso('Recarga prepago ($50.000 COP) se acredita con sello contable en Billeteras_IA.');
    });
    rightBtns.append(btnRecarga);
  }

  foot.append(btnSync, rightBtns);
  card.append(foot);
  return card;
}

function notificarContextoAFrames() {
  if (!state.config) return;
  const payload = {
    type: 'geokatu:superapp:context',
    projectKey: state.projectKey,
    projectTitle: state.projectTitle,
    perfil: state.config.perfil,
    spaceId: state.spaceId,
    comercioId: state.config.comercioId || '',
    theme: document.documentElement.getAttribute('data-theme') || 'dark',
    autenticado: Boolean(state.usuarioAutenticado),
    email: state.usuarioEmail || '',
  };
  for (const frame of state.frames.values()) {
    try {
      frame.contentWindow?.postMessage(payload, window.location.origin);
    } catch {
      // Ignorar frame aun cargando
    }
  }
}

function desmontarFrame(moduloId) {
  const fr = state.frames.get(moduloId);
  if (!fr) return;
  try {
    fr.src = 'about:blank';
  } catch {
    // Ignorar error de limpieza
  }
  fr.remove();
  state.frames.delete(moduloId);
}

function sincronizarProyectoDesdeEdt() {
  blindarMarcaCabeceraKatu();
  const ctx = detectarContextoEdt();
  if (state.config && state.projectKey === ctx.key && state.projectTitle === ctx.nombre) return;
  const cambioProyecto = state.projectKey !== ctx.key;
  state.projectKey = ctx.key;
  state.projectTitle = ctx.nombre;
  state.spaceId = ctx.spaceId;
  state.config = cargarProyectoLocal(ctx.key, { nombre: ctx.nombre, perfil: 'comercio' });
  if (Array.isArray(state.config.modulosActivos) && state.config.modulosActivos.includes('oficina')) {
    state.config.modulosActivos = state.config.modulosActivos.map((m) => (m === 'oficina' ? 'config' : m));
  }
  state.config.nombre = ctx.nombre;
  state.waStats = cargarStatsCacheLocal(ctx.key);
  state.syncStatus = state.config.pendingSync ? 'local_pendiente' : state.config.ultimoSyncMs ? 'nube' : 'local';

  if (!state.config.tablas.some((t) => t.id === state.activeTableId)) {
    state.activeTableId = state.config.tablas[0]?.id || '';
  }

  if (cambioProyecto) {
    // Al cambiar de proyecto activo, propagar nuevo contexto a iframes existentes
    notificarContextoAFrames();
    void ejecutarSyncNube({ silencioso: true });
  }

  renderSidebar();
  if (state.activeModule === 'tablas') {
    renderTablasVista();
    void refrescarMetricasWhatsApp();
  }
}

function asegurarBotonesTopbar() {
  const actions = document.getElementById('hdr-actions');
  if (!actions) return;
  asegurarSwitcherDualTopbar();
  if (esRaizKatu()) {
    const oldGrid = document.getElementById('sa-btn-drawer');
    if (oldGrid) oldGrid.remove();
    vincularBotonesNativosCabeceraRaiz(actions);
    return;
  }
  if (document.getElementById('sa-btn-drawer')) return;
  const btn = document.createElement('button');
  btn.id = 'sa-btn-drawer';
  btn.type = 'button';
  btn.className = 'icon-btn sa-trigger-btn';
  btn.setAttribute('aria-label', 'Abrir herramientas GEOKATU');
  btn.setAttribute('title', 'Herramientas del proyecto');
  btn.innerHTML = ICONOS_SVG.grid;
  btn.addEventListener('click', () => {
    establecerDrawer(!state.drawerOpen, { registrarHistorial: true });
  });
  actions.prepend(btn);
}

function vincularBotonesNativosCabeceraRaiz(actions) {
  if (!actions) return;
  const botones = Array.from(actions.querySelectorAll('button'));
  for (const b of botones) {
    if (b.dataset.sa11Bound) continue;
    const lbl = ((b.getAttribute('aria-label') || '') + ' ' + (b.getAttribute('title') || '') + ' ' + (b.textContent || '')).toLowerCase();
    const html = (b.innerHTML || '').toLowerCase();
    if (lbl.includes('?') || lbl.includes('ayuda') || lbl.includes('help') || lbl.includes('nota') || b.id.includes('help') || b.id.includes('annot')) {
      b.dataset.sa11Bound = 'help';
      b.setAttribute('aria-label', 'Ayuda inteligente KATU (?)');
      b.setAttribute('title', 'Ayuda inteligente KATU (?)');
      b.addEventListener(
        'click',
        (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          abrirModalKatuCmv('ayuda');
        },
        true,
      );
      continue;
    }
    if (
      lbl.includes('cuenta') ||
      lbl.includes('account') ||
      lbl.includes('perfil') ||
      lbl.includes('profile') ||
      lbl.includes('usuario') ||
      b.id.includes('account') ||
      b.id.includes('user') ||
      html.includes('m20 21v-2') ||
      html.includes('circle cx="12" cy="7"')
    ) {
      b.dataset.sa11Bound = 'profile';
      b.addEventListener(
        'click',
        (ev) => {
          if (state._bypassProfileIntercept) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          establecerDrawer(!state.drawerOpen, { registrarHistorial: true });
        },
        true,
      );
    }
  }
}

function empujarHistorialSiHaceFalta(vista) {
  try {
    const cur = window.history.state;
    const mismaVista = Boolean(cur && cur.saSuperApp === true && cur.vista === vista);
    if (!mismaVista) {
      window.history.pushState({ saSuperApp: true, vista }, '');
      state.historyGuardActive = true;
    }
  } catch {
    // Entornos restringidos
  }
}

function establecerDrawer(abierto, { registrarHistorial = false } = {}) {
  state.drawerOpen = Boolean(abierto);
  if (state.drawerOpen && registrarHistorial) {
    empujarHistorialSiHaceFalta('drawer');
  }
  actualizarEstadoDrawer();
}

function actualizarEstadoDrawer() {
  const backdrop = document.getElementById('sa-drawer-backdrop');
  const drawer = document.getElementById('sa-drawer');
  const shell = document.getElementById('app-shell');
  if (backdrop) backdrop.hidden = !state.drawerOpen;
  if (drawer) drawer.classList.toggle('is-open', state.drawerOpen);
  if (shell) shell.classList.toggle('sa-desktop-open', state.drawerOpen);
}

function activarModulo(moduloId, { desdePopstate = false } = {}) {
  state.activeModule = moduloId;
  const stage = document.getElementById('sa-stage');
  const viewport = document.getElementById('viewport');
  if (!stage || !viewport) return;

  if (moduloId === 'edt') {
    stage.hidden = true;
    viewport.hidden = false;
    state.historyGuardActive = false;
  } else {
    viewport.hidden = true;
    stage.hidden = false;
    if (!desdePopstate) empujarHistorialSiHaceFalta(moduloId);
    if (moduloId === 'herramientas') {
      renderHerramientasVista();
    } else if (moduloId === 'hub') {
      renderHubVista();
    } else if (moduloId === 'tablas') {
      renderTablasVista();
      void refrescarMetricasWhatsApp();
      void refrescarBilletera();
    } else if (moduloId === 'config') {
      renderConfiguracionVista();
    } else if (moduloId === 'mapa') {
      renderModuloGeo();
      if (!state.geoAccess?.autorizado) void refrescarAccesoGeo();
    } else {
      const gateOld = stage.querySelector('#sa-geo-gate');
      if (gateOld) gateOld.hidden = true;
      const cfgOld = stage.querySelector('#sa-config-root');
      if (cfgOld) cfgOld.hidden = true;
      const hubOld = stage.querySelector('#sa-hub-root');
      if (hubOld) hubOld.hidden = true;
      const toolsOld = stage.querySelector('#sa-tools-root');
      if (toolsOld) toolsOld.hidden = true;
      renderIframeModulo(moduloId);
    }
  }

  if (window.innerWidth < 1024) {
    state.drawerOpen = false;
    actualizarEstadoDrawer();
  }
  actualizarSwitcherDual();
  renderSidebar();
}

function renderIframeModulo(moduloId) {
  const host = document.getElementById('sa-stage');
  if (!host) return;
  const mod = CATALOGO_MODULOS.find((m) => m.id === moduloId);
  if (!mod) return;

  const usarDemo = moduloId === 'whatsapp' && state.demoModeRequest;
  if (usarDemo) state.demoModeRequest = false;
  const url = construirUrlModulo(moduloId, {
    spaceId: state.spaceId,
    comercioId: state.config?.comercioId || '',
    embed: true,
    demo: usarDemo,
  });

  // Mantener barra de control superior + contenedor de iframes persistentes (LRU <= 2)
  let bar = host.querySelector('#sa-stage-bar');
  let frameWrap = host.querySelector('#sa-frame-wrap');
  if (!frameWrap || !bar) {
    const tablasOld = host.querySelector('#sa-tablas-root');
    if (tablasOld) tablasOld.hidden = true;
    bar = document.createElement('div');
    bar.className = 'sa-stage-bar';
    bar.id = 'sa-stage-bar';
    frameWrap = document.createElement('div');
    frameWrap.className = 'sa-frame-wrap';
    frameWrap.id = 'sa-frame-wrap';
    host.prepend(bar, frameWrap);
  } else {
    const tablasWrap = host.querySelector('#sa-tablas-root');
    if (tablasWrap) tablasWrap.hidden = true;
    const hubWrap = host.querySelector('#sa-hub-root');
    if (hubWrap) hubWrap.hidden = true;
  }

  // Fix SA-02: restaurar siempre visibilidad de barra y contenedor tras volver de Tablas
  const toolsHide = host.querySelector('#sa-tools-root');
  if (toolsHide) toolsHide.hidden = true;
  bar.hidden = false;
  frameWrap.hidden = false;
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
  btnReload.className = 'btn sm ghost sa-ico-btn';
  btnReload.setAttribute('aria-label', 'Recargar sub-ventana');
  btnReload.setAttribute('title', 'Recargar');
  btnReload.innerHTML = ICONOS_SVG.reload;
  btnReload.addEventListener('click', () => {
    const fr = state.frames.get(moduloId);
    if (fr) fr.src = url;
  });

  const linkFull = document.createElement('button');
  linkFull.type = 'button';
  linkFull.className = 'btn sm ghost sa-ico-btn';
  linkFull.setAttribute('aria-label', 'Alternar pantalla completa');
  linkFull.setAttribute('title', 'Pantalla completa');
  linkFull.innerHTML = ICONOS_SVG.expand;
  linkFull.addEventListener('click', () => alternarPantallaCompletaInterna());

  const btnBackEdt = document.createElement('button');
  btnBackEdt.type = 'button';
  btnBackEdt.className = 'btn sm primary';
  btnBackEdt.textContent = etiquetaRaizActiva();
  btnBackEdt.addEventListener('click', () => activarModulo('edt'));

  controls.append(btnReload, linkFull, btnBackEdt);
  bar.append(titleGroup, controls);

  // Politica LRU (maximo 2 iframes vivos en DOM para proteger RAM movil)
  const pool = gestionarPoolFrames(state.frameLru, moduloId, MAX_LIVE_FRAMES, 'whatsapp');
  state.frameLru = pool.mantener;
  for (const viejoId of pool.desmontar) {
    desmontarFrame(viejoId);
  }

  for (const [id, fr] of state.frames.entries()) {
    fr.hidden = id !== moduloId;
  }

  let frame = state.frames.get(moduloId);
  if (!frame) {
    frame = document.createElement('iframe');
    frame.className = 'sa-iframe';
    frame.title = mod.titulo;
    frame.loading = 'lazy';
    frame.addEventListener('load', () => {
      try {
        if (frame.contentDocument?.documentElement) {
          frame.contentDocument.documentElement.dataset.saEmbed = '1';
        }
      } catch {
        // Ignorar si no aplica
      }
      notificarContextoAFrames();
    });
    frame.src = url;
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

function actualizarBadgeSync() {
  const badge = document.getElementById('sa-sync-pill');
  if (!badge) return;
  const mapa = {
    nube: 'Respaldado en nube',
    sincronizando: 'Sincronizando...',
    pendiente: 'Pendiente de subir',
    local_pendiente: 'Offline · pendiente sync',
    local: 'Modo local offline',
  };
  badge.textContent = mapa[state.syncStatus] || 'Modo local offline';
  badge.dataset.estado = state.syncStatus;
}

function construirTarjetaWhatsAppAnalytics() {
  const card = document.createElement('section');
  card.className = 'card sa-wa-card';
  const stats = state.waStats;

  const head = document.createElement('div');
  head.className = 'row-between';

  const left = document.createElement('div');
  const h3 = document.createElement('h3');
  h3.className = 'sa-wa-title';
  h3.textContent = 'Pulso Agente WhatsApp CMV';
  const sub = document.createElement('small');
  sub.className = 'sa-wa-sub';
  if (!stats) {
    sub.textContent = state.waLoading ? 'Consultando logros del mes...' : 'Sin lectura aun (100 % 0 PII)';
  } else {
    const origenTxt =
      stats.fuente === 'nube'
        ? 'En vivo · ' + stats.mes
        : stats.fuente === 'cache_offline'
          ? 'Ultima lectura offline · ' + stats.mes
          : 'Sin actividad registrada · ' + stats.mes;
    sub.textContent = origenTxt + ' · Canal: ' + stats.estadoActivacion;
  }
  left.append(h3, sub);

  const actions = document.createElement('div');
  actions.className = 'row-gap';

  const btnRefresh = document.createElement('button');
  btnRefresh.type = 'button';
  btnRefresh.className = 'btn sm ghost';
  btnRefresh.textContent = state.waLoading ? '...' : 'Actualizar';
  btnRefresh.addEventListener('click', () => void refrescarMetricasWhatsApp({ forzar: true }));

  const btnOpenWa = document.createElement('button');
  btnOpenWa.type = 'button';
  btnOpenWa.className = 'btn sm primary';
  btnOpenWa.textContent = 'Abrir Agente';
  btnOpenWa.addEventListener('click', () => activarModulo('whatsapp'));

  actions.append(btnRefresh, btnOpenWa);
  head.append(left, actions);
  card.append(head);

  if (stats) {
    // Barra de cuota mensual (500 conversaciones o tope de wa_tenants)
    const quotaWrap = document.createElement('div');
    quotaWrap.className = 'sa-quota-wrap';

    const quotaMeta = document.createElement('div');
    quotaMeta.className = 'row-between sa-quota-meta';
    const qLbl = document.createElement('span');
    qLbl.textContent = 'Conversaciones del mes (tope plan)';
    const qVal = document.createElement('strong');
    qVal.textContent = `${formatearNumero(stats.conversacionesMes)} / ${formatearNumero(stats.topeMes)} (${stats.porcentajeCuota}%)`;
    quotaMeta.append(qLbl, qVal);

    const track = document.createElement('div');
    track.className = 'sa-quota-track';
    const fill = document.createElement('div');
    fill.className = 'sa-quota-fill sa-quota-' + stats.nivelAlerta;
    fill.style.width = `${Math.max(2, Math.min(100, stats.porcentajeCuota))}%`;
    track.append(fill);

    quotaWrap.append(quotaMeta, track);
    card.append(quotaWrap);

    // Chips de logros tipificados (0 PII)
    const chips = document.createElement('div');
    chips.className = 'sa-chips-row';
    const logrosList = [
      ['@Pedido', stats.logros.pedido],
      ['@Confirma', stats.logros.confirma],
      ['@Reagenda', stats.logros.reagenda],
      ['@Consulta', stats.logros.consulta],
      ['@Resuelto', stats.logros.resuelto],
      ['Respuestas Bot', stats.respuestasBot],
    ];
    for (const [lbl, val] of logrosList) {
      const pill = document.createElement('span');
      pill.className = 'sa-stat-pill';
      pill.textContent = `${lbl}: ${formatearNumero(val)}`;
      chips.append(pill);
    }
    card.append(chips);

    // Puente directo: registrar corte del mes en la tabla activa
    const foot = document.createElement('div');
    foot.className = 'row-between sa-wa-foot';
    const note = document.createElement('small');
    note.textContent = `Logros cerrados: ${formatearNumero(stats.totalLogros)} · Huecos detectados: ${formatearNumero(stats.huecosDetectados)}`;
    const btnPass = document.createElement('button');
    btnPass.type = 'button';
    btnPass.className = 'btn sm ghost';
    btnPass.textContent = 'Registrar corte en tabla';
    btnPass.addEventListener('click', () => {
      const tActiva = state.config.tablas.find((t) => t.id === state.activeTableId) || state.config.tablas[0];
      if (!tActiva) return;
      const row = { id: 'wa_' + Date.now() };
      tActiva.columnas.forEach((col, idx) => {
        if (col.tipo === 'numero') {
          row[col.id] = stats.conversacionesMes;
        } else if (idx === 0) {
          row[col.id] = `Corte WA ${stats.mes}`;
        } else if (idx === 1) {
          row[col.id] = 'WhatsApp CMV';
        } else {
          row[col.id] = `Pedidos:${stats.logros.pedido} Conf:${stats.logros.confirma} Res:${stats.logros.resuelto}`;
        }
      });
      tActiva.filas.push(row);
      persistirYProgramarSync();
      renderTablasVista();
      mostrarAviso('Corte mensual de WhatsApp registrado en la tabla.');
    });
    foot.append(note, btnPass);
    card.append(foot);
  }

  return card;
}





const EDT_TICKETS_INSPECCION_KEY = 'geokatu.edt.tickets_inspeccion.v1';

function obtenerIframeVisibleActual() {
  const toolsFr = document.querySelector('#sa-tools-root iframe.sa-iframe');
  if (toolsFr) return toolsFr;
  for (const fr of state.frames.values()) {
    if (!fr.hidden) return fr;
  }
  return null;
}

function alternarInspeccionVisualEnFrame(forzar = null) {
  state.inspectMode = forzar === null ? !state.inspectMode : Boolean(forzar);
  const fr = obtenerIframeVisibleActual();
  try {
    fr?.contentWindow?.postMessage({ type: 'geokatu:edt:inspect-toggle', activo: state.inspectMode }, window.location.origin);
  } catch {
    // Ignorar
  }
  renderBarraInspeccionEdt();
  if (state.activeModule === 'herramientas') renderHerramientasVista();
  if (state.inspectMode) {
    mostrarAviso('Inspeccion activa: toca cualquier elemento de la app para senalarlo.');
  }
}

function guardarTicketDesdeInspeccion(tituloNota) {
  if (!state.inspectPuntos.length) {
    mostrarAviso('Toca primero al menos un elemento de la pantalla para senalarlo.');
    return;
  }
  try {
    const raw = localStorage.getItem(EDT_TICKETS_INSPECCION_KEY);
    const prev = raw ? JSON.parse(raw) : [];
    const lista = Array.isArray(prev) ? prev : [];
    const ticket = {
      id: 'INSP-' + String(Date.now()).slice(-5),
      projectKey: state.projectKey,
      titulo: String(tituloNota || 'Revision visual (' + state.inspectPuntos.length + ' puntos)').trim().slice(0, 120),
      puntos: [...state.inspectPuntos],
      creadoEnMs: Date.now(),
      estado: 'pendiente',
    };
    lista.unshift(ticket);
    localStorage.setItem(EDT_TICKETS_INSPECCION_KEY, JSON.stringify(lista.slice(0, 100)));
    state.inspectPuntos = [];
    state.inspectNota = '';
    alternarInspeccionVisualEnFrame(false);
    mostrarAviso(`Ticket ${ticket.id} creado con ${ticket.puntos.length} senalamiento(s) en EDT.`);
  } catch {
    mostrarAviso('No se pudo guardar el ticket local.');
  }
}

function renderBarraInspeccionEdt() {
  let bar = document.getElementById('sa-inspect-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'sa-inspect-bar';
    bar.className = 'sa-inspect-bar';
    document.body.append(bar);
  }
  const visible = state.inspectMode || state.inspectPuntos.length > 0;
  bar.hidden = !visible;
  if (!visible) return;
  bar.replaceChildren();

  const head = document.createElement('div');
  head.className = 'sa-inspect-head';
  head.innerHTML = `<div><strong>Inspector Visual EDT</strong><small> · ${state.inspectPuntos.length} punto(s) marcados</small></div>`;
  const btnStop = document.createElement('button');
  btnStop.type = 'button';
  btnStop.className = 'btn sm ghost';
  btnStop.textContent = 'Cerrar';
  btnStop.addEventListener('click', () => {
    state.inspectPuntos = [];
    alternarInspeccionVisualEnFrame(false);
  });
  head.append(btnStop);
  bar.append(head);

  if (state.inspectPuntos.length > 0) {
    const list = document.createElement('div');
    list.className = 'sa-inspect-list';
    state.inspectPuntos.forEach((p, i) => {
      const ch = document.createElement('span');
      ch.className = 'sa-inspect-chip';
      const ctxStr = p.contextoApp?.frame != null ? ` · Frame ${p.contextoApp.frame}` : '';
      ch.textContent = `#${i + 1} ${p.ruta} ${p.selector}${ctxStr}`;
      list.append(ch);
    });
    bar.append(list);
  }

  const row = document.createElement('div');
  row.className = 'sa-inspect-row';
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.value = state.inspectNota;
  inp.placeholder = 'Que debe corregir el agente en estos puntos?';
  inp.addEventListener('input', () => { state.inspectNota = inp.value; });

  const btnCreate = document.createElement('button');
  btnCreate.type = 'button';
  btnCreate.className = 'btn sm primary';
  btnCreate.textContent = 'Crear ticket';
  btnCreate.addEventListener('click', () => guardarTicketDesdeInspeccion(inp.value));

  row.append(inp, btnCreate);
  bar.append(row);
}

function alternarPantallaCompletaInterna(forzar = null) {
  const appShell = document.getElementById('app-shell');
  if (!appShell) return;
  const activo = forzar === null ? appShell.classList.toggle('sa-fullscreen') : (appShell.classList.toggle('sa-fullscreen', Boolean(forzar)), Boolean(forzar));
  let exitBtn = document.getElementById('sa-fs-exit');
  if (activo) {
    if (!exitBtn) {
      exitBtn = document.createElement('button');
      exitBtn.id = 'sa-fs-exit';
      exitBtn.type = 'button';
      exitBtn.className = 'sa-fs-exit';
      exitBtn.textContent = 'Reducir · ' + etiquetaRaizActiva();
      exitBtn.addEventListener('click', () => alternarPantallaCompletaInterna(false));
      document.body.append(exitBtn);
    }
    exitBtn.hidden = false;
  } else if (exitBtn) {
    exitBtn.hidden = true;
  }
}


function renderTablasEnContenedor(box) {
  if (!box || !state.config) return;
  box.replaceChildren();
  const body = document.createElement('div');
  body.className = 'sa-tablas-body';
  body.append(construirTarjetaBilleteraPrepago());
  if (state.config.modulosActivos.includes('whatsapp')) {
    body.append(construirTarjetaWhatsAppAnalytics());
  }
  const btnFull = document.createElement('button');
  btnFull.type = 'button';
  btnFull.className = 'btn primary full';
  btnFull.textContent = 'Abrir todas mis tablas y exportar CSV';
  btnFull.addEventListener('click', () => activarModulo('tablas'));
  body.append(btnFull);
  box.append(body);
}

function renderHerramientasVista() {
  const host = document.getElementById('sa-stage');
  if (!host || !state.config) return;
  for (const id of ['#sa-frame-wrap', '#sa-stage-bar', '#sa-geo-gate', '#sa-tablas-root', '#sa-config-root', '#sa-hub-root']) {
    const el = host.querySelector(id);
    if (el) el.hidden = true;
  }

  let root = host.querySelector('#sa-tools-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'sa-tools-root';
    root.className = 'sa-tools-root';
    host.append(root);
  }
  root.hidden = false;
  root.replaceChildren();

  const herramientas = obtenerHerramientasVisiblesUsuario();
  const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);

  if (!herramientas.length) {
    const wrap = document.createElement('div');
    wrap.className = 'sa-tools-empty';
    const card = document.createElement('div');
    card.className = 'sa-tools-empty-card';
    const ico = document.createElement('div');
    ico.className = 'sa-geo-ico';
    ico.innerHTML = ICONOS_SVG.grid;
    const h2 = document.createElement('h2');
    h2.textContent = 'Debes crear un proyecto nuevo';
    const p = document.createElement('p');
    p.textContent = 'Elige primero que quieres construir (Agente WhatsApp, Ventas POS, Finanzas, Serie Animada o Finca) y aqui apareceran solo tus herramientas listas para usar.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn primary full';
    btn.textContent = '+ Crear proyecto ahora';
    btn.addEventListener('click', () => state.onboardingCtrl?.abrirFlujoGuiado({ paso: 'elegir' }));
    card.append(ico, h2, p, btn);
    wrap.append(card);
    root.append(wrap);
    return;
  }

  if (!herramientas.includes(state.herramientaActiva)) {
    const bp = ob.blueprintId ? obtenerBlueprint(ob.blueprintId) : null;
    state.herramientaActiva =
      bp && herramientas.includes(bp.moduloPrueba) ? bp.moduloPrueba : herramientas[0];
  }

  const rail = document.createElement('div');
  rail.className = 'sa-app-rail';
  rail.setAttribute('role', 'tablist');
  rail.setAttribute('aria-label', 'Herramientas activas del proyecto');

  const nombresCortos = {
    whatsapp: 'WhatsApp',
    pos: 'Caja POS',
    wms: 'Bodega WMS',
    catalogo: 'Catalogo',
    tablas: 'Finanzas y Datos',
    config: 'Mi Negocio',
    pyrorig: 'PYRORIG',
    topografia: 'Topografia',
    edt: 'Tablero',
    agenda: 'Agenda',
  };

  for (const modId of herramientas) {
    const mod = CATALOGO_MODULOS.find((m) => m.id === modId);
    if (!mod) continue;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sa-app-pill';
    btn.setAttribute('aria-pressed', String(state.herramientaActiva === modId));
    btn.innerHTML = `<span class="sa-app-ico">${ICONOS_SVG[modId] || ICONOS_SVG.grid}</span><span>${nombresCortos[modId] || mod.titulo}</span>`;
    btn.addEventListener('click', () => {
      state.herramientaActiva = modId;
      renderHerramientasVista();
    });
    rail.append(btn);
  }

  if (ob.blueprintId === 'app_medida') {
    for (const vpMode of [['movil', 'Movil'], ['pc', 'PC']]) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'sa-app-pill';
      vb.setAttribute('aria-pressed', String(state.appMedidaViewport === vpMode[0]));
      vb.textContent = vpMode[1];
      vb.addEventListener('click', () => {
        state.appMedidaViewport = vpMode[0];
        renderHerramientasVista();
      });
      rail.append(vb);
    }
  }

  const btnInsp = document.createElement('button');
  btnInsp.type = 'button';
  btnInsp.className = 'sa-app-pill';
  btnInsp.setAttribute('aria-pressed', String(state.inspectMode));
  btnInsp.textContent = state.inspectMode ? 'Inspeccionando...' : 'Inspeccionar';
  btnInsp.addEventListener('click', () => alternarInspeccionVisualEnFrame());
  rail.append(btnInsp);

  const btnFs = document.createElement('button');
  btnFs.type = 'button';
  btnFs.className = 'sa-app-pill';
  btnFs.setAttribute('aria-label', 'Pantalla completa');
  btnFs.innerHTML = ICONOS_SVG.expand;
  btnFs.addEventListener('click', () => alternarPantallaCompletaInterna());
  rail.append(btnFs);

  root.append(rail);

  const canvas = document.createElement('div');
  canvas.className = 'sa-tools-canvas';
  root.append(canvas);

  const activa = state.herramientaActiva;
  const modObj = CATALOGO_MODULOS.find((m) => m.id === activa);
  if (activa === 'tablas') {
    const tBox = document.createElement('div');
    tBox.className = 'sa-tablas-root';
    canvas.append(tBox);
    renderTablasEnContenedor(tBox);
    return;
  }
  if (activa === 'edt') {
    const pBox = document.createElement('div');
    pBox.className = 'sa-tools-empty';
    pBox.innerHTML = '<div class="sa-tools-empty-card"><h2>Tablero de tu Aplicacion</h2><p>Vista ' + (state.appMedidaViewport === 'pc' ? 'PC (escritorio)' : 'Movil (360px)') + ' lista para probar tus entregas.</p></div>';
    const bOpen = document.createElement('button');
    bOpen.type = 'button';
    bOpen.className = 'btn primary';
    bOpen.textContent = 'Abrir Tablero de Tareas';
    bOpen.addEventListener('click', () => activarModulo('edt'));
    pBox.querySelector('.sa-tools-empty-card')?.append(bOpen);
    canvas.append(pBox);
    return;
  }
  if (activa === 'config') {
    renderVistaConfiguracionKatu(canvas, {
      projectTitle: state.projectTitle,
      onVolverEdt: () => activarModulo('edt'),
      onAbrirModulo: (mId) => activarModulo(mId),
      onAviso: (msg) => mostrarAviso(msg),
      onContextoActualizado: (ctx) => {
        state.katuBus?.emitir(EVENTOS_KATU.CONTEXTO_NEGOCIO, { contexto: ctx }, { aPadre: false, frames: Array.from(state.frames.values()) });
        notificarContextoAFrames();
      },
    });
    return;
  }
  if (modObj && modObj.tipo === 'iframe') {
    const url = construirUrlModulo(activa, {
      spaceId: state.spaceId,
      comercioId: state.config?.comercioId || '',
      embed: true,
      demo: activa === 'whatsapp' && !ob.pagado,
    });
    const fr = document.createElement('iframe');
    fr.className = 'sa-iframe';
    fr.title = modObj.titulo;
    fr.src = url;
    canvas.append(fr);
  }
}

function detenerVozKatu() {
  state.katuEscuchando = false;
  if (state.katuReconocimiento) {
    try { state.katuReconocimiento.stop(); } catch {}
    state.katuReconocimiento = null;
  }
}

function abrirModalKatuCmv(consultaInicial = '') {
  state.katuModalOpen = true;
  state.katuRespuesta = responderKatuCmv(consultaInicial, obtenerContextoCmvActual());
  renderModalKatuCmv();
}

function cerrarModalKatuCmv() {
  detenerVozKatu();
  state.katuModalOpen = false;
  const bg = document.getElementById('sa-katu-backdrop');
  if (bg) bg.hidden = true;
}

function ejecutarAccionKatuCmv(act) {
  if (!act) return;
  if (act.accion === 'preguntar') {
    state.katuRespuesta = responderKatuCmv(act.query || act.texto, obtenerContextoCmvActual());
    renderModalKatuCmv();
    return;
  }
  cerrarModalKatuCmv();
  if (act.accion === 'abrir_onboarding') {
    state.onboardingCtrl?.abrirFlujoGuiado({ paso: 'elegir', blueprintId: act.blueprintId || '' });
  } else if (act.accion === 'abrir_herramientas') {
    activarModulo('herramientas');
  } else if (act.accion === 'abrir_perfil') {
    state.drawerTab = 'negocio';
    establecerDrawer(true, { registrarHistorial: true });
    renderSidebar();
  } else if (act.accion === 'abrir_pago') {
    state.onboardingCtrl?.abrirPasoPago();
  } else if (act.accion === 'abrir_prompt_agente') {
    state.onboardingCtrl?.abrirPromptAgente();
  } else if (act.accion === 'abrir_url' && act.url) {
    window.open(act.url, '_blank', 'noopener');
  } else if (act.accion === 'abrir_modulo' && act.modulo) {
    activarModulo(act.modulo);
  }
}


const MANUAL_AGENTE_RUTA = '/edt/MANUAL_AGENTE.md';
let manualAgenteCache = '';

async function abrirManualAgenteObligatorio() {
  let bg = document.getElementById('sa-manual-agente-bg');
  if (!bg) {
    bg = document.createElement('div');
    bg.id = 'sa-manual-agente-bg';
    bg.className = 'sa-katu-backdrop';
    bg.addEventListener('click', (ev) => {
      if (ev.target === bg) bg.hidden = true;
    });
    document.body.append(bg);
  }
  bg.hidden = false;
  bg.replaceChildren();

  const sheet = document.createElement('div');
  sheet.className = 'sa-katu-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', 'Manual obligatorio del agente EDT');

  const head = document.createElement('div');
  head.className = 'sa-katu-head';
  head.innerHTML = '<div class="sa-katu-brand"><span class="sa-katu-avatar">' + ICONOS_SVG.shield + '</span><div><strong>Manual del Agente (Obligatorio)</strong><small>Lectura requerida antes de operar en EDT</small></div></div>';
  const btnX = document.createElement('button');
  btnX.type = 'button';
  btnX.className = 'icon-btn';
  btnX.setAttribute('aria-label', 'Cerrar manual del agente');
  btnX.innerHTML = ICONOS_SVG.close;
  btnX.addEventListener('click', () => { bg.hidden = true; });
  head.append(btnX);

  const pre = document.createElement('pre');
  pre.className = 'sa-cfg-pre';
  pre.style.maxHeight = '48dvh';
  pre.style.overflowY = 'auto';
  pre.style.whiteSpace = 'pre-wrap';
  pre.textContent = manualAgenteCache || 'Cargando manual operativo obligatorio...';

  const row = document.createElement('div');
  row.className = 'sa-seg-2';

  const btnCopy = document.createElement('button');
  btnCopy.type = 'button';
  btnCopy.className = 'btn sm primary';
  btnCopy.textContent = 'Copiar manual';
  btnCopy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(pre.textContent || '');
      mostrarAviso('Manual del agente copiado al portapapeles.');
    } catch {
      mostrarAviso('Abre el enlace para copiar el manual.');
    }
  });

  const linkOpen = document.createElement('a');
  linkOpen.className = 'btn sm ghost sa-link-btn';
  linkOpen.href = MANUAL_AGENTE_RUTA;
  linkOpen.target = '_blank';
  linkOpen.rel = 'noopener';
  linkOpen.textContent = 'Abrir /edt/MANUAL_AGENTE.md';

  row.append(btnCopy, linkOpen);
  sheet.append(head, pre, row);
  bg.append(sheet);

  if (!manualAgenteCache) {
    try {
      const r = await fetch(MANUAL_AGENTE_RUTA);
      if (r.ok) {
        manualAgenteCache = await r.text();
        pre.textContent = manualAgenteCache;
      }
    } catch {
      pre.textContent = 'No se pudo cargar sin conexion. Abre /edt/MANUAL_AGENTE.md con red para cachearlo.';
    }
  }
}

function renderModalKatuCmv() {
  let bg = document.getElementById('sa-katu-backdrop');
  if (!bg) {
    bg = document.createElement('div');
    bg.id = 'sa-katu-backdrop';
    bg.className = 'sa-katu-backdrop';
    bg.addEventListener('click', (ev) => {
      if (ev.target === bg) cerrarModalKatuCmv();
    });
    document.body.append(bg);
  }
  bg.hidden = !state.katuModalOpen;
  if (!state.katuModalOpen) return;
  bg.replaceChildren();

  const res = state.katuRespuesta || responderKatuCmv('', obtenerContextoCmvActual());
  const sheet = document.createElement('div');
  sheet.className = 'sa-katu-sheet';
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-label', 'Asistente KATU');

  const head = document.createElement('div');
  head.className = 'sa-katu-head';
  const brand = document.createElement('div');
  brand.className = 'sa-katu-brand';
  const av = document.createElement('span');
  av.className = 'sa-katu-avatar';
  av.innerHTML = ICONOS_SVG.katuSpark;
  const bTxt = document.createElement('div');
  bTxt.innerHTML = '<strong>KATU · Guia Inteligente</strong><small>Respuesta instantanea · $0 costo offline</small>';
  brand.append(av, bTxt);

  const btnX = document.createElement('button');
  btnX.type = 'button';
  btnX.className = 'icon-btn';
  btnX.setAttribute('aria-label', 'Cerrar asistente KATU');
  btnX.innerHTML = ICONOS_SVG.close;
  btnX.addEventListener('click', cerrarModalKatuCmv);
  head.append(brand, btnX);

  const bubble = document.createElement('div');
  bubble.className = 'sa-katu-bubble';
  bubble.textContent = res.respuesta;

  const actWrap = document.createElement('div');
  actWrap.className = 'sa-katu-actions';
  for (const act of res.acciones || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = act.primario ? 'btn primary full' : 'btn ghost full';
    b.textContent = act.texto;
    b.addEventListener('click', () => ejecutarAccionKatuCmv(act));
    actWrap.append(b);
  }

  const qGrid = document.createElement('div');
  qGrid.className = 'sa-katu-quick';
  const temas = [
    ['Agente WhatsApp', 'como funciona whatsapp'],
    ['Ventas POS / WMS', 'ventas pos inventario'],
    ['Precios y Garantia', 'cuanto vale y garantia'],
    ['Mapa GEO / KYC', 'mapa geo kyc'],
  ];
  for (const [lbl, q] of temas) {
    const qb = document.createElement('button');
    qb.type = 'button';
    qb.className = 'btn sm ghost';
    qb.textContent = lbl;
    qb.addEventListener('click', () => {
      state.katuRespuesta = responderKatuCmv(q, obtenerContextoCmvActual());
      renderModalKatuCmv();
    });
    qGrid.append(qb);
  }

  const micBar = document.createElement('div');
  micBar.className = 'sa-katu-mic-status';
  micBar.hidden = !state.katuEscuchando;
  micBar.textContent = 'Escuchando... habla ahora';

  const rowIn = document.createElement('div');
  rowIn.className = 'sa-katu-input-row';
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.placeholder = 'Preguntale a KATU (ej. Hola Katu, precios, WhatsApp...)';
  const enviar = () => {
    const q = inp.value.trim();
    if (!q) return;
    state.katuRespuesta = responderKatuCmv(q, obtenerContextoCmvActual());
    renderModalKatuCmv();
  };
  inp.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') enviar();
  });

  const btnMic = document.createElement('button');
  btnMic.type = 'button';
  btnMic.className = 'sa-katu-mic-btn' + (state.katuEscuchando ? ' is-listening' : '');
  btnMic.setAttribute('aria-label', 'Hablar por microfono');
  btnMic.innerHTML = ICONOS_SVG.mic;
  btnMic.addEventListener('click', () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      mostrarAviso('Microfono no disponible en este navegador. Escribe tu pregunta.');
      return;
    }
    if (state.katuEscuchando) {
      detenerVozKatu();
      renderModalKatuCmv();
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'es-CO';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    state.katuReconocimiento = rec;
    state.katuEscuchando = true;
    renderModalKatuCmv();
    rec.onresult = (ev) => {
      const dicho = ev.results?.[0]?.[0]?.transcript || '';
      detenerVozKatu();
      state.katuRespuesta = responderKatuCmv(dicho, obtenerContextoCmvActual());
      renderModalKatuCmv();
    };
    rec.onerror = () => {
      detenerVozKatu();
      renderModalKatuCmv();
    };
    rec.onend = () => {
      if (state.katuEscuchando) {
        detenerVozKatu();
        renderModalKatuCmv();
      }
    };
    try { rec.start(); } catch { detenerVozKatu(); renderModalKatuCmv(); }
  });

  const btnSend = document.createElement('button');
  btnSend.type = 'button';
  btnSend.className = 'btn primary sa-ico-btn';
  btnSend.setAttribute('aria-label', 'Enviar pregunta a KATU');
  btnSend.innerHTML = ICONOS_SVG.send;
  btnSend.addEventListener('click', enviar);

  rowIn.append(inp, btnMic, btnSend);
  sheet.append(head, bubble, actWrap, qGrid, micBar, rowIn);
  bg.append(sheet);
}

function renderHubVista() {
  const host = document.getElementById('sa-stage');
  if (!host || !state.config) return;
  const frameWrap = host.querySelector('#sa-frame-wrap');
  if (frameWrap) frameWrap.hidden = true;
  const barOld = host.querySelector('#sa-stage-bar');
  if (barOld) barOld.hidden = true;
  const gateOld = host.querySelector('#sa-geo-gate');
  if (gateOld) gateOld.hidden = true;
  const tablasOld = host.querySelector('#sa-tablas-root');
  if (tablasOld) tablasOld.hidden = true;
  const cfgOld = host.querySelector('#sa-config-root');
  if (cfgOld) cfgOld.hidden = true;
  const toolsOld = host.querySelector('#sa-tools-root');
  if (toolsOld) toolsOld.hidden = true;

  let root = host.querySelector('#sa-hub-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'sa-hub-root';
    root.className = 'sa-tablas-root';
    host.append(root);
  }
  root.hidden = false;

  renderVistaHubKatu(root, {
    catalogoModulos: CATALOGO_MODULOS,
    modulosActivos: state.config.modulosActivos,
    uid: state.usuarioUid,
    onAbrirModulo: (modId) => activarModulo(modId),
    onAbrirFlujoGuiado: (opts) => state.onboardingCtrl?.abrirFlujoGuiado(opts),
    onAbrirPago: () => state.onboardingCtrl?.abrirPasoPago(),
    onAbrirPromptAgente: () => state.onboardingCtrl?.abrirPromptAgente(),
    onAviso: (msg) => mostrarAviso(msg),
  });
}

function renderConfiguracionVista() {
  const host = document.getElementById('sa-stage');
  if (!host || !state.config) return;
  const frameWrap = host.querySelector('#sa-frame-wrap');
  if (frameWrap) frameWrap.hidden = true;
  const barOld = host.querySelector('#sa-stage-bar');
  if (barOld) barOld.hidden = true;
  const gateOld = host.querySelector('#sa-geo-gate');
  if (gateOld) gateOld.hidden = true;
  const tablasOld = host.querySelector('#sa-tablas-root');
  if (tablasOld) tablasOld.hidden = true;
  const hubOld = host.querySelector('#sa-hub-root');
  if (hubOld) hubOld.hidden = true;
  const toolsOld = host.querySelector('#sa-tools-root');
  if (toolsOld) toolsOld.hidden = true;

  let root = host.querySelector('#sa-config-root');
  if (!root) {
    root = document.createElement('div');
    root.id = 'sa-config-root';
    root.className = 'sa-tablas-root';
    host.append(root);
  }
  root.hidden = false;

  renderVistaConfiguracionKatu(root, {
    projectTitle: state.projectTitle,
    onVolverEdt: () => activarModulo('edt'),
    onAbrirModulo: (modId) => activarModulo(modId),
    onAviso: (msg) => mostrarAviso(msg),
    onContextoActualizado: (ctx) => {
      if (state.katuBus) {
        state.katuBus.emitir(EVENTOS_KATU.CONTEXTO_NEGOCIO, { contexto: ctx }, { aPadre: false, frames: Array.from(state.frames.values()) });
      }
      notificarContextoAFrames();
    },
  });
}

function renderTablasVista() {
  const host = document.getElementById('sa-stage');
  if (!host || !state.config) return;

  const frameWrap = host.querySelector('#sa-frame-wrap');
  if (frameWrap) frameWrap.hidden = true;
  const barOld = host.querySelector('#sa-stage-bar');
  if (barOld) barOld.hidden = true;
  const gateOld = host.querySelector('#sa-geo-gate');
  if (gateOld) gateOld.hidden = true;
  const cfgOld = host.querySelector('#sa-config-root');
  if (cfgOld) cfgOld.hidden = true;
  const hubOld = host.querySelector('#sa-hub-root');
  if (hubOld) hubOld.hidden = true;
  const toolsOld = host.querySelector('#sa-tools-root');
  if (toolsOld) toolsOld.hidden = true;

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
  sm.textContent = 'Perfil: ' + (PERFILES_PROYECTO[state.config.perfil]?.titulo || 'Proyecto') + ' · Offline-First';
  tg.append(h2, sm);

  const headActions = document.createElement('div');
  headActions.className = 'sa-stage-controls';

  const syncPill = document.createElement('span');
  syncPill.id = 'sa-sync-pill';
  syncPill.className = 'sa-sync-pill';

  const btnSync = document.createElement('button');
  btnSync.type = 'button';
  btnSync.className = 'btn sm ghost sa-ico-btn';
  btnSync.setAttribute('aria-label', 'Sincronizar tablas con la nube');
  btnSync.setAttribute('title', 'Sincronizar nube');
  btnSync.innerHTML = ICONOS_SVG.cloud;
  btnSync.addEventListener('click', () => void ejecutarSyncNube({ silencioso: false }));

  const btnBack = document.createElement('button');
  btnBack.type = 'button';
  btnBack.className = 'btn sm primary';
  btnBack.textContent = etiquetaRaizActiva();
  btnBack.addEventListener('click', () => activarModulo('edt'));

  headActions.append(syncPill, btnSync, btnBack);
  head.append(tg, headActions);
  root.append(head);
  actualizarBadgeSync();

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

  // Tarjeta de Billetera Prepago, Garantia 3M/60D e Hibernacion 30 dias
  body.append(construirTarjetaBilleteraPrepago());

  // Tarjeta de puente real con Agente WhatsApp CMV (cuando el modulo esta activo)
  if (state.config.modulosActivos.includes('whatsapp')) {
    body.append(construirTarjetaWhatsAppAnalytics());
  }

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
    persistirYProgramarSync();
    renderTablasVista();
    mostrarAviso('Nueva tabla creada.');
  });
  tabBar.append(btnNewTable);
  body.append(tabBar);

  if (tablaActiva) {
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
      persistirYProgramarSync();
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
          persistirYProgramarSync({ inmediato: true });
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
      persistirYProgramarSync();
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
          persistirYProgramarSync();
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
        persistirYProgramarSync();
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


function renderSidebarUsuarioRaiz(drawer) {
  const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);
  const bp = ob.blueprintId ? obtenerBlueprint(ob.blueprintId) : null;
  const prog = ob.blueprintId ? calcularProgresoOnboarding(ob) : null;
  const herramientas = obtenerHerramientasVisiblesUsuario();

  const top = document.createElement('div');
  top.className = 'sa-drawer-head';
  const meta = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = ob.proyectoNombre || bp?.titulo || 'Mi Espacio KATU';
  const sub = document.createElement('small');
  sub.textContent = state.usuarioEmail || 'Modo local offline';
  meta.append(title, sub);

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.className = 'icon-btn';
  btnClose.setAttribute('aria-label', 'Cerrar panel de usuario');
  btnClose.innerHTML = ICONOS_SVG.close;
  btnClose.addEventListener('click', () => establecerDrawer(false));
  top.append(meta, btnClose);
  drawer.append(top);

  const tabs = document.createElement('div');
  tabs.className = 'sa-drawer-tabs';
  for (const [id, lbl] of [['herramientas', 'Herramientas'], ['negocio', 'Mi Negocio'], ['cuenta', 'Cuenta']]) {
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'sa-drawer-tab';
    tb.setAttribute('aria-pressed', String(state.drawerTab === id));
    tb.textContent = lbl;
    tb.addEventListener('click', () => {
      state.drawerTab = id;
      renderSidebar();
    });
    tabs.append(tb);
  }
  drawer.append(tabs);

  const pane = document.createElement('div');
  pane.className = 'sa-drawer-pane';

  if (state.drawerTab === 'herramientas') {
    if (!herramientas.length) {
      const empty = document.createElement('div');
      empty.className = 'sa-drawer-empty';
      empty.innerHTML = '<strong>Aun no tienes herramientas activas</strong><small>Crea tu primer proyecto y aqui veras solo las herramientas que elegiste usar.</small>';
      const btnNew = document.createElement('button');
      btnNew.type = 'button';
      btnNew.className = 'btn sm primary full';
      btnNew.textContent = '+ Crear mi primer proyecto';
      btnNew.addEventListener('click', () => {
        establecerDrawer(false);
        state.onboardingCtrl?.abrirFlujoGuiado({ paso: 'elegir' });
      });
      empty.append(btnNew);
      pane.append(empty);
    } else {
      if (prog) {
        const pCard = document.createElement('div');
        pCard.className = 'sa-quota-wrap';
        const pMeta = document.createElement('div');
        pMeta.className = 'row-between sa-quota-meta';
        pMeta.innerHTML = `<span>Avance ${bp?.titulo || ''}</span><strong>${prog.porcentaje}%</strong>`;
        const pTrack = document.createElement('div');
        pTrack.className = 'sa-quota-track';
        const pFill = document.createElement('div');
        pFill.className = 'sa-quota-fill';
        pFill.style.width = `${Math.max(4, prog.porcentaje)}%`;
        pTrack.append(pFill);
        pCard.append(pMeta, pTrack);
        pane.append(pCard);
      }

      const grid = document.createElement('div');
      grid.className = 'sa-drawer-grid';
      for (const modId of herramientas.slice(0, 6)) {
        const mod = CATALOGO_MODULOS.find((m) => m.id === modId);
        if (!mod) continue;
        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = 'sa-tool-tile';
        tile.setAttribute('aria-current', state.activeModule === modId ? 'page' : 'false');
        tile.innerHTML = `<span class="sa-nav-ico">${ICONOS_SVG[modId] || ICONOS_SVG.grid}</span><strong>${mod.titulo}</strong><small>${mod.subtitulo}</small>`;
        tile.addEventListener('click', () => {
          state.herramientaActiva = modId;
          activarModulo(modId);
        });
        grid.append(tile);
      }
      pane.append(grid);
    }

    const foot = document.createElement('div');
    foot.className = 'sa-drawer-foot';
    const btnCreate = document.createElement('button');
    btnCreate.type = 'button';
    btnCreate.className = 'btn sm primary full';
    btnCreate.textContent = '+ Nuevo proyecto';
    btnCreate.addEventListener('click', () => {
      establecerDrawer(false);
      state.onboardingCtrl?.abrirFlujoGuiado({ paso: 'elegir' });
    });
    foot.append(btnCreate);
    pane.append(foot);
  } else if (state.drawerTab === 'negocio') {
    const grid = document.createElement('div');
    grid.className = 'sa-drawer-grid';
    const itemsNeg = [
      ['config', 'Identidad y Branding', 'Nombre, horario y color'],
      ['tablas', 'Billetera y Saldo', 'Plan $180k y garantia'],
    ];
    if (!bp || bp.id === 'whatsapp' || bp.id === 'pos_catalogo') {
      itemsNeg.push(['whatsapp', 'Agente WhatsApp', 'Respuestas y demo']);
    }
    if (bp && bp.id === 'pos_catalogo') {
      itemsNeg.push(['catalogo', 'Catalogo Virtual', 'Tu vitrina publica']);
    }
    itemsNeg.push(['mapa', 'Territorio GEO', 'Mapa verificado']);
    for (const [mId, t, s] of itemsNeg.slice(0, 6)) {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'sa-tool-tile';
      tile.innerHTML = `<span class="sa-nav-ico">${ICONOS_SVG[mId] || ICONOS_SVG.config}</span><strong>${t}</strong><small>${s}</small>`;
      tile.addEventListener('click', () => activarModulo(mId));
      grid.append(tile);
    }
    pane.append(grid);

    const foot = document.createElement('div');
    foot.className = 'sa-drawer-foot';
    const linkKyc = document.createElement('a');
    linkKyc.className = 'btn sm ghost full sa-link-btn';
    linkKyc.href = '/kyc';
    linkKyc.textContent = 'Verificacion de negocio (KYC)';
    foot.append(linkKyc);
    pane.append(foot);
  } else {
    const accBox = document.createElement('div');
    accBox.className = 'sa-section';
    const lbl = document.createElement('span');
    lbl.className = 'sa-section-label';
    lbl.textContent = state.usuarioAutenticado ? 'Sesion activa' : 'Modo local';
    const em = document.createElement('div');
    em.className = 'sa-acc-email';
    em.textContent = state.usuarioEmail || 'Sin cuenta Google vinculada';
    accBox.append(lbl, em);
    pane.append(accBox);

    const themeSec = document.createElement('div');
    themeSec.className = 'sa-section';
    const tLbl = document.createElement('span');
    tLbl.className = 'sa-section-label';
    tLbl.textContent = 'Apariencia';
    const tRow = document.createElement('div');
    tRow.className = 'sa-seg-2';
    const temaActual = document.documentElement.getAttribute('data-theme') || 'dark';
    for (const [val, txt] of [['dark', 'Oscuro'], ['light', 'Claro']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = val === temaActual ? 'btn sm primary' : 'btn sm ghost';
      b.textContent = txt;
      b.addEventListener('click', () => {
        document.documentElement.setAttribute('data-theme', val);
        try { localStorage.setItem('edt.theme', val); } catch {}
        renderSidebar();
      });
      tRow.append(b);
    }
    themeSec.append(tLbl, tRow);
    pane.append(themeSec);

    const foot = document.createElement('div');
    foot.className = 'sa-drawer-foot';

    const btnHelp = document.createElement('button');
    btnHelp.type = 'button';
    btnHelp.className = 'btn sm ghost full';
    btnHelp.textContent = 'Ayuda y Preguntas (KATU)';
    btnHelp.addEventListener('click', () => {
      establecerDrawer(false);
      abrirModalKatuCmv('ayuda');
    });

    const btnNativeAcc = document.createElement('button');
    btnNativeAcc.type = 'button';
    btnNativeAcc.className = 'btn sm ghost full';
    btnNativeAcc.textContent = 'Seguridad PIN / Cerrar sesion';
    btnNativeAcc.addEventListener('click', () => {
      establecerDrawer(false);
      const profBtn = document.querySelector('#hdr-actions button[data-sa11-bound="profile"]');
      if (profBtn) {
        state._bypassProfileIntercept = true;
        profBtn.click();
        state._bypassProfileIntercept = false;
      }
    });

    const btnManual = document.createElement('button');
    btnManual.type = 'button';
    btnManual.className = 'btn sm ghost full';
    btnManual.textContent = 'Manual del Agente (Obligatorio)';
    btnManual.addEventListener('click', () => {
      establecerDrawer(false);
      void abrirManualAgenteObligatorio();
    });

    foot.append(btnHelp, btnManual, btnNativeAcc);
    pane.append(foot);
  }

  drawer.append(pane);
}

function renderSidebar() {
  const drawer = document.getElementById('sa-drawer');
  if (!drawer || !state.config) return;
  drawer.replaceChildren();
  if (esRaizKatu()) {
    renderSidebarUsuarioRaiz(drawer);
    return;
  }

  const top = document.createElement('div');
  top.className = 'sa-drawer-head';
  const meta = document.createElement('div');
  const title = document.createElement('strong');
  title.textContent = state.projectTitle;
  const sub = document.createElement('small');
  sub.textContent = 'Super App · ' + (PERFILES_PROYECTO[state.config.perfil]?.titulo || 'Proyecto');
  meta.append(title, sub);

  const btnClose = document.createElement('button');
  btnClose.type = 'button';
  btnClose.className = 'icon-btn';
  btnClose.setAttribute('aria-label', 'Cerrar panel lateral');
  btnClose.innerHTML = ICONOS_SVG.close;
  btnClose.addEventListener('click', () => establecerDrawer(false));
  top.append(meta, btnClose);
  drawer.append(top);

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
      persistirYProgramarSync();
      notificarContextoAFrames();
      renderSidebar();
      if (state.activeModule === 'tablas') renderTablasVista();
      mostrarAviso('Perfil cambiado a ' + perfil.titulo + '.');
    });
    profChips.append(btn);
  }
  profSec.append(profLabel, profChips);
  drawer.append(profSec);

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
      persistirYProgramarSync({ inmediato: true });
      notificarContextoAFrames();
      void refrescarMetricasWhatsApp({ forzar: true });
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
        persistirYProgramarSync();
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

  // Acceso directo comercial: Demostracion Puerta a Puerta 100% Offline + estado de cache
  const demoSec = document.createElement('div');
  demoSec.className = 'sa-section sa-demo-sec';
  const demoLbl = document.createElement('span');
  demoLbl.className = 'sa-section-label';
  demoLbl.textContent = 'Venta puerta a puerta';

  const btnDemo = document.createElement('button');
  btnDemo.type = 'button';
  btnDemo.className = 'btn sm primary full';
  btnDemo.textContent = 'Abrir Demo Agente WhatsApp';
  btnDemo.addEventListener('click', () => {
    state.demoModeRequest = true;
    activarModulo('whatsapp');
    mostrarAviso('Demo lista: carga tu respaldo JSON o pulsa Ver demostracion.');
  });

  const swMeta = document.createElement('small');
  swMeta.className = 'sa-offline-meta';
  const onlineTxt = typeof navigator !== 'undefined' && navigator.onLine === false ? 'Modo avion activo' : 'En linea';
  swMeta.textContent = state.swReadyCount > 0
    ? `${onlineTxt} · Cache Offline lista (${state.swReadyCount} SW)`
    : `${onlineTxt} · Verificando cache Offline`;

  const btnGuia = document.createElement('button');
  btnGuia.type = 'button';
  btnGuia.className = 'btn sm ghost full';
  btnGuia.textContent = 'Asistente guiado de inicio';
  btnGuia.addEventListener('click', () => {
    establecerDrawer(false);
    state.onboardingCtrl?.abrirFlujoGuiado({ paso: 'elegir' });
  });

  const btnManualEdt = document.createElement('button');
  btnManualEdt.type = 'button';
  btnManualEdt.className = 'btn sm ghost full';
  btnManualEdt.textContent = 'Manual del Agente (Obligatorio)';
  btnManualEdt.addEventListener('click', () => {
    establecerDrawer(false);
    void abrirManualAgenteObligatorio();
  });

  demoSec.append(demoLbl, btnDemo, btnGuia, btnManualEdt, swMeta);
  drawer.append(demoSec);
}

function registrarPuentesVentana() {
  state.katuBus = crearBusKatu({
    onMensaje(msg) {
      if (msg.type === EVENTOS_KATU.STOCK_MOVIDO) {
        mostrarAviso(`WMS actualizado · SKU ${msg.sku || ''} (Total: ${msg.saldoTotal ?? ''})`);
      } else if (msg.type === EVENTOS_KATU.CATALOGO_ACTUALIZADO) {
        mostrarAviso('Catalogo y WMS sincronizados en KATU.');
      }
    },
  });
  window.addEventListener('popstate', () => {
    if (state.katuModalOpen) {
      cerrarModalKatuCmv();
      return;
    }
    const appShell = document.getElementById('app-shell');
    if (appShell && appShell.classList.contains('sa-fullscreen')) {
      alternarPantallaCompletaInterna(false);
      return;
    }
    if (state.drawerOpen) {
      state.drawerOpen = false;
      actualizarEstadoDrawer();
      return;
    }
    if (state.activeModule !== 'edt') {
      activarModulo('edt', { desdePopstate: true });
      actualizarSwitcherDual();
    }
  });

  let swipeX = 0;
  let swipeDesdeBorde = false;
  window.addEventListener(
    'touchstart',
    (ev) => {
      const x = ev.changedTouches?.[0]?.clientX ?? 999;
      swipeX = x;
      swipeDesdeBorde = x <= 28;
    },
    { passive: true },
  );
  window.addEventListener(
    'touchend',
    (ev) => {
      if (!esRaizKatu() || document.documentElement.dataset.kfOpen === '1') return;
      const xEnd = ev.changedTouches?.[0]?.clientX ?? swipeX;
      const dx = xEnd - swipeX;
      if (!state.drawerOpen && swipeDesdeBorde && dx > 58) {
        establecerDrawer(true, { registrarHistorial: true });
      } else if (state.drawerOpen && dx < -58) {
        establecerDrawer(false);
      }
    },
    { passive: true },
  );

  window.addEventListener('online', () => {
    if (state.config?.pendingSync) {
      void ejecutarSyncNube({ silencioso: true });
    }
    if (state.activeModule === 'tablas') {
      void refrescarMetricasWhatsApp({ forzar: true });
    }
  });

  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin) return;
    const msg = event.data;
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'geokatu:superapp:navigate' && typeof msg.modulo === 'string') {
      if (CATALOGO_MODULOS.some((m) => m.id === msg.modulo)) {
        activarModulo(msg.modulo);
      }
    } else if (msg.type === 'geokatu:superapp:toast' && typeof msg.text === 'string') {
      mostrarAviso(msg.text.slice(0, 120));
    } else if (msg.type === 'geokatu:superapp:sync-stats') {
      void refrescarMetricasWhatsApp({ forzar: true });
    } else if (msg.type === 'geokatu:edt:inspect-picked' && msg.punto) {
      state.inspectPuntos.push(msg.punto);
      renderBarraInspeccionEdt();
      mostrarAviso(`Punto #${state.inspectPuntos.length} marcado en ${msg.punto.ruta || 'app'}.`);
    } else if (msg.type === 'geokatu:edt:drive-inbox-req' && msg.reqId) {
      try {
        const ticketsRaw = localStorage.getItem(EDT_TICKETS_INSPECCION_KEY);
        const driveState = {
          ok: true,
          reqId: msg.reqId,
          type: 'geokatu:edt:drive-inbox-res',
          projectKey: state.projectKey,
          spaceId: state.spaceId,
          autenticado: Boolean(state.usuarioAutenticado),
          ticketsPendientes: ticketsRaw ? JSON.parse(ticketsRaw).length : 0,
          manualObligatorioUrl: MANUAL_AGENTE_RUTA,
        };
        event.source?.postMessage(driveState, window.location.origin);
      } catch {
        // Ignorar
      }
    }
  });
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
  backdrop.addEventListener('click', () => establecerDrawer(false));

  const drawer = document.createElement('aside');
  drawer.id = 'sa-drawer';
  drawer.className = 'sa-drawer';
  drawer.setAttribute('aria-label', 'Sub-ventanas del proyecto');
  document.body.append(backdrop, drawer);

  document.querySelectorAll('#dock button').forEach((b) => {
    b.addEventListener('click', () => {
      if (b.dataset.nav === 'vivo' && esRaizKatu()) return;
      document.querySelectorAll('#dock button').forEach((x) => {
        if (x === b) x.setAttribute('aria-current', 'page');
        else x.removeAttribute('aria-current');
      });
      if (state.activeModule !== 'edt') activarModulo('edt');
    });
  });

  const hdrTitle = document.getElementById('hdr-title');
  const hdrSub = document.getElementById('hdr-sub');
  const hdrActions = document.getElementById('hdr-actions');
  if (hdrTitle) {
    new MutationObserver(() => sincronizarProyectoDesdeEdt()).observe(hdrTitle, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  if (hdrSub) {
    new MutationObserver(() => blindarMarcaCabeceraKatu()).observe(hdrSub, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }
  if (hdrActions) {
    new MutationObserver(() => asegurarBotonesTopbar()).observe(hdrActions, { childList: true });
  }

  registrarPuentesVentana();
  asegurarBotonesTopbar();
  sincronizarProyectoDesdeEdt();
  state.geoAccess = cargarAccesoGeoCacheLocal();
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    // Garantizar SW raiz unificado en / (cubre KATU + GEO + WhatsApp CMV en telefonos nuevos)
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    navigator.serviceWorker.getRegistrations().then((regs) => {
      state.swReadyCount = Array.isArray(regs) ? regs.filter((r) => Boolean(r.active)).length : 0;
      renderSidebar();
    }).catch(() => {});
  }

  if (esRaizKatu()) {
    document.documentElement.dataset.katuRoot = '1';

    void precalentarAuthFirebase();

    const dispararGoogleInstantaneo = () => {
      if (authRapidoListo()) {
        mostrarAviso('Abriendo cuentas de Google...');
        void iniciarSesionGoogleRapido().then((res) => {
          if (!res.ok && res.code !== 'auth/popup-closed-by-user') {
            const btnG = document.getElementById('btn-google');
            if (btnG) btnG.click();
          }
        });
        return;
      }
      const btnG = document.getElementById('btn-google');
      if (btnG) btnG.click();
      else mostrarAviso('Inicia sesion con tu cuenta Google.');
    };

    const btnGoogleDom = document.getElementById('btn-google');
    if (btnGoogleDom && !btnGoogleDom.dataset.sa10Fast) {
      btnGoogleDom.dataset.sa10Fast = '1';
      btnGoogleDom.addEventListener(
        'click',
        (ev) => {
          if (!authRapidoListo()) return;
          ev.preventDefault();
          ev.stopImmediatePropagation();
          dispararGoogleInstantaneo();
        },
        true,
      );
    }

    const dockVivo = document.querySelector('#dock button[data-nav="vivo"]');
    if (dockVivo) {
      const spVivo = dockVivo.querySelector('span');
      if (spVivo) {
        spVivo.textContent = 'Herramientas';
        new MutationObserver(() => {
          if (spVivo.textContent !== 'Herramientas') spVivo.textContent = 'Herramientas';
        }).observe(spVivo, { childList: true, characterData: true, subtree: true });
      }
      dockVivo.addEventListener(
        'click',
        (ev) => {
          ev.preventDefault();
          ev.stopImmediatePropagation();
          document.querySelectorAll('#dock button').forEach((b) => {
            if (b === dockVivo) b.setAttribute('aria-current', 'page');
            else b.removeAttribute('aria-current');
          });
          activarModulo('herramientas');
        },
        true,
      );
    }

    document.addEventListener(
      'click',
      (ev) => {
        const katuFab = ev.target?.closest?.('.katu-fab, #katu-fab, [data-katu-fab]');
        if (!katuFab) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        abrirModalKatuCmv('');
      },
      true,
    );

    const authScreenVisible = () => {
      const a = document.getElementById('auth-screen');
      if (!a) return false;
      return !a.hidden && window.getComputedStyle(a).display !== 'none';
    };

    state.onboardingCtrl = crearControladorOnboardingKatu({
      estaAutenticado: () => state.usuarioAutenticado,
      obtenerUid: () => state.usuarioUid,
      tieneProyectos: () => detectarSiTieneProyectosEnRaiz(),
      onAplicarBlueprint: ({ blueprint, estado, tablaExtra }) => {
        if (!state.config) return;
        state.config = cambiarPerfilProyecto(state.config, blueprint.perfilBase, false);
        state.config.modulosActivos = [...blueprint.modulos];
        if (estado.proyectoNombre) state.config.nombre = estado.proyectoNombre;
        if (tablaExtra && !state.config.tablas.some((t) => t.id === tablaExtra.id)) {
          state.config.tablas.unshift(tablaExtra);
          state.activeTableId = tablaExtra.id;
        }
        persistirYProgramarSync({ inmediato: true });
        renderSidebar();
      },
      onAbrirModulo: (modId, { demo = false } = {}) => {
        if (demo) state.demoModeRequest = true;
        const authEl = document.getElementById('auth-screen');
        const shellEl = document.getElementById('app-shell');
        if (authEl && shellEl && !authEl.hidden) {
          authEl.hidden = true;
          shellEl.hidden = false;
        }
        state.herramientaActiva = modId;
        activarModulo(modId);
      },
      onAviso: (msg) => mostrarAviso(msg),
      onDispararGoogleAuth: dispararGoogleInstantaneo,
      onEntrarLocal: () => {
        const btnL = document.getElementById('btn-offline-enter') || document.getElementById('btn-local') || document.getElementById('btn-offline-local');
        if (btnL) btnL.click();
      },
    });

    const modoInicial = state.onboardingCtrl.evaluarInicioEnRaiz({ forzarAnonimo: !state.usuarioAutenticado });
    if (modoInicial === 'hub' && !authScreenVisible()) {
      activarModulo('hub');
    }

    const vpEl = document.getElementById('viewport');
    if (vpEl) {
      new MutationObserver(() => {
        if (!state.usuarioAutenticado || !state.authResuelto) return;
        const ob = cargarEstadoOnboarding(globalThis.localStorage, state.usuarioUid);
        if (!detectarSiTieneProyectosEnRaiz() && !ob.completado && !ob.omitido && !ob.esperandoAuth) {
          state.onboardingCtrl?.alAutenticarUsuario({ sinProyectos: true });
        }
      }).observe(vpEl, { childList: true, subtree: true });
    }
  }

  void suscribirSesionFirebase((user) => {
    state.authResuelto = true;
    state.usuarioAutenticado = Boolean(user);
    state.usuarioUid = user?.uid || '';
    state.usuarioEmail = user?.email || '';
    renderSidebar();
    if (!user) {
      state.onboardingCtrl?.evaluarInicioEnRaiz({ forzarAnonimo: true });
      return;
    }
    const sinProy = !detectarSiTieneProyectosEnRaiz();
    state.onboardingCtrl?.alAutenticarUsuario({ sinProyectos: sinProy });
    void ejecutarSyncNube({ silencioso: true });
    void refrescarAccesoGeo({ forzar: true });
    void refrescarBilletera({ forzar: true });
    if (state.activeModule === 'tablas') {
      void refrescarMetricasWhatsApp({ forzar: true });
    }
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montarCascaron);
  } else {
    montarCascaron();
  }
}
