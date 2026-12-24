// GEOKATU Super App · Sync Offline-First + AppCheck + onAuthStateChanged + Billeteras_IA + GEO Verificado (SA-10)
// Cero CDN extra, 0 PII, degrade 100% limpio en modo avion o sin sesion.

import {
  PERFILES_PROYECTO,
  CATALOGO_MODULOS,
  normalizarClaveProyecto,
  validarImportacionTablas,
  cargarStatsCacheLocal,
  guardarStatsCacheLocal,
} from './superapp-tablas.mjs?v=sa10';

import { evaluarEstadoBilletera } from './superapp-billetera.mjs?v=sa10';

export const FIRESTORE_PROJECT_ID = 'geo-katu';
export const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;
export const ORIGINS_AUTH = Object.freeze([
  'https://www.geokatu.com',
  'https://geokatu.com',
  'https://geo-katu.web.app',
  'https://geo-katu.firebaseapp.com',
]);
const ORIGINS_AUTH_SET = new Set(ORIGINS_AUTH);
const APP_CHECK_SITE_KEY = '6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18';
const DEFAULT_TOPE_CONV = 500;
const GEO_CACHE_KEY = 'geokatu.superapp.geo_access.v1';
const BILLETERA_CACHE_PREFIX = 'geokatu.superapp.wallet.v1.';

export function esOrigenAutorizado(origin = '') {
  return ORIGINS_AUTH_SET.has(String(origin || ''));
}

export function obtenerMesActual(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function decodificarValorFirestore(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return String(v.stringValue);
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return Boolean(v.booleanValue);
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return String(v.timestampValue);
  if ('arrayValue' in v) {
    const arr = Array.isArray(v.arrayValue?.values) ? v.arrayValue.values : [];
    return arr.map((item) => decodificarValorFirestore(item));
  }
  if ('mapValue' in v) {
    const out = {};
    const fields = v.mapValue?.fields || {};
    for (const [k, val] of Object.entries(fields)) {
      out[k] = decodificarValorFirestore(val);
    }
    return out;
  }
  return null;
}

export function decodificarDocumentoFirestore(doc) {
  if (!doc || typeof doc !== 'object' || !doc.fields) return null;
  const out = {};
  for (const [k, val] of Object.entries(doc.fields)) {
    out[k] = decodificarValorFirestore(val);
  }
  return out;
}

export function evaluarAccesoGeo({ directorio = null, admin = null } = {}) {
  const admRol = String(admin?.rol || '').toLowerCase();
  if (['superadmin', 'admin', 'moderador'].includes(admRol)) {
    return { autorizado: true, motivo: 'admin', nivel: admRol };
  }
  const d = directorio && typeof directorio === 'object' ? directorio : null;
  if (!d) return { autorizado: false, motivo: 'sin_registro', nivel: 'invitado' };
  const kycOk = d.kyc_verificado === true;
  const premiumOk = d.premium === true;
  const mod = String(d.estado_moderacion || '').toLowerCase();
  const modOk = mod === 'aprobado' || mod === 'verificado' || mod === 'activo';
  if (kycOk || premiumOk || modOk) {
    return {
      autorizado: true,
      motivo: kycOk ? 'kyc_verificado' : premiumOk ? 'premium' : 'comercio_verificado',
      nivel: 'verificado',
    };
  }
  return { autorizado: false, motivo: 'verificacion_pendiente', nivel: mod || 'pendiente' };
}

export function construirHeadersFirestore({ token, appCheckToken = '', json = false } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (appCheckToken) headers['X-Firebase-AppCheck'] = appCheckToken;
  if (json) headers['Content-Type'] = 'application/json';
  return headers;
}

export function serializarProyectoFirestore(config, ownerUid) {
  const projectKey = normalizarClaveProyecto(config?.projectKey);
  const perfil = Object.hasOwn(PERFILES_PROYECTO, config?.perfil) ? config.perfil : 'comercio';
  const validIds = new Set(CATALOGO_MODULOS.map((m) => m.id));
  const mods = (Array.isArray(config?.modulosActivos) ? config.modulosActivos : ['edt', 'tablas'])
    .filter((id) => validIds.has(id))
    .slice(0, 20);
  if (!mods.includes('edt')) mods.unshift('edt');
  if (!mods.includes('tablas')) mods.splice(1, 0, 'tablas');

  const tablasStr = JSON.stringify(Array.isArray(config?.tablas) ? config.tablas : []);
  if (tablasStr.length > 200000) {
    throw new Error('TABLAS_EXCEDEN_200KB');
  }

  return {
    fields: {
      ownerUid: { stringValue: String(ownerUid || '') },
      projectKey: { stringValue: projectKey },
      nombre: { stringValue: String(config?.nombre || 'Mi Proyecto').trim().slice(0, 80) },
      perfil: { stringValue: perfil },
      comercioId: { stringValue: String(config?.comercioId || '').trim().slice(0, 64) },
      modulosActivos: {
        arrayValue: {
          values: mods.map((m) => ({ stringValue: m })),
        },
      },
      tablasJson: { stringValue: tablasStr },
      actualizadoEnMs: { integerValue: String(Math.max(1, Math.round(Number(config?.actualizadoEnMs || Date.now())))) },
    },
  };
}

export function deserializarProyectoFirestore(docData, fallbackKey = 'proyecto_general') {
  if (!docData || typeof docData !== 'object') return null;
  let tablas = [];
  if (typeof docData.tablasJson === 'string' && docData.tablasJson.trim()) {
    try {
      tablas = validarImportacionTablas(JSON.stringify({ tablas: JSON.parse(docData.tablasJson) }));
    } catch {
      tablas = [];
    }
  }
  const perfil = Object.hasOwn(PERFILES_PROYECTO, docData.perfil) ? docData.perfil : 'comercio';
  const validIds = new Set(CATALOGO_MODULOS.map((m) => m.id));
  const mods = Array.isArray(docData.modulosActivos)
    ? docData.modulosActivos.filter((id) => validIds.has(id))
    : [...PERFILES_PROYECTO[perfil].modulosDefault];
  if (!mods.includes('edt')) mods.unshift('edt');
  if (!mods.includes('tablas')) mods.splice(1, 0, 'tablas');

  return {
    version: 2,
    projectKey: normalizarClaveProyecto(docData.projectKey || fallbackKey),
    nombre: String(docData.nombre || 'Mi Proyecto').trim().slice(0, 80),
    perfil,
    comercioId: String(docData.comercioId || '').trim().slice(0, 64),
    modulosActivos: mods,
    tablas: tablas.length ? tablas : PERFILES_PROYECTO[perfil].tablasIniciales(),
    actualizadoEnMs: Number(docData.actualizadoEnMs || 0),
    pendingSync: false,
    ultimoSyncMs: Date.now(),
  };
}

export function resolverConflictoProyecto(localCfg, remoteCfg) {
  if (!remoteCfg) return { ganador: 'local', config: localCfg, subirLocal: Boolean(localCfg?.pendingSync) };
  if (!localCfg) return { ganador: 'nube', config: remoteCfg, subirLocal: false };
  const tsLocal = Number(localCfg.actualizadoEnMs || 0);
  const tsRemote = Number(remoteCfg.actualizadoEnMs || 0);
  if (tsRemote > tsLocal) {
    return { ganador: 'nube', config: remoteCfg, subirLocal: false };
  }
  if (tsLocal > tsRemote || localCfg.pendingSync) {
    return { ganador: 'local', config: localCfg, subirLocal: true };
  }
  return {
    ganador: 'sincronizado',
    config: { ...localCfg, pendingSync: false, ultimoSyncMs: Date.now() },
    subirLocal: false,
  };
}

function leerNumeroSeguro(obj, claves) {
  if (!obj || typeof obj !== 'object') return 0;
  for (const k of claves) {
    const n = Number(obj[k]);
    if (Number.isFinite(n) && n >= 0) return Math.round(n);
  }
  return 0;
}

export function extraerMetricasWhatsApp({ stats = null, telemetria = null, tenant = null, mes = '' } = {}) {
  const mesStr = mes || obtenerMesActual();
  const s = stats && typeof stats === 'object' ? stats : {};
  const tel = telemetria && typeof telemetria === 'object' ? telemetria : {};
  const ten = tenant && typeof tenant === 'object' ? tenant : {};

  const cierresMapa =
    (s.cierres && typeof s.cierres === 'object' && s.cierres) ||
    (s.logros && typeof s.logros === 'object' && s.logros) ||
    (s.etiquetas && typeof s.etiquetas === 'object' && s.etiquetas) ||
    s;

  const normalizarEtiqueta = (claves) => {
    let acc = 0;
    for (const [k, v] of Object.entries(cierresMapa)) {
      const clean = String(k).toLowerCase().replace(/^@/, '').trim();
      if (claves.includes(clean)) {
        const n = Number(v);
        if (Number.isFinite(n) && n > 0) acc += Math.round(n);
      }
    }
    return acc;
  };

  const logros = {
    pedido: normalizarEtiqueta(['pedido', 'pedidos']),
    confirma: normalizarEtiqueta(['confirma', 'confirmacion', 'confirmado']),
    reagenda: normalizarEtiqueta(['reagenda', 'reagendado']),
    consulta: normalizarEtiqueta(['consulta', 'consultas']),
    resuelto: normalizarEtiqueta(['resuelto', 'resueltos']),
  };

  const totalLogros =
    logros.pedido + logros.confirma + logros.reagenda + logros.consulta + logros.resuelto;

  const conversacionesMes = Math.max(
    leerNumeroSeguro(tel, ['conversaciones_24h', 'conversaciones_24h_mes', 'conversaciones', 'ventanas_24h']),
    leerNumeroSeguro(s, ['conversaciones_24h', 'conversaciones', 'chats_cerrados']),
  );

  const topeRaw = ten?.limites?.conversaciones_24h_mes;
  const topeMes = Number.isFinite(Number(topeRaw)) && Number(topeRaw) > 0 ? Math.round(Number(topeRaw)) : DEFAULT_TOPE_CONV;
  const porcentajeCuota = topeMes > 0 ? Math.min(100, Math.round((conversacionesMes / topeMes) * 100)) : 0;
  const nivelAlerta = conversacionesMes >= topeMes ? 'tope' : porcentajeCuota >= 80 ? 'alerta80' : 'normal';

  const respuestasBot = Math.max(
    leerNumeroSeguro(tel, ['mensajes_salida', 'respuestas_bot', 'turnos_ia', 'mensajes_enviados']),
    leerNumeroSeguro(s, ['respuestas_bot', 'respuestas', 'total_interacciones', 'total']),
  );

  const huecosDetectados =
    leerNumeroSeguro(s, ['huecos_total', 'sin_coincidencia', 'fallback_count']) ||
    (s.huecos && typeof s.huecos === 'object' ? Object.keys(s.huecos).length : 0);

  const estadoActivacion = String(ten.estado_activacion || (stats || telemetria ? 'activo' : 'sin_vincular'));
  const activo = Boolean(ten.activo === true || estadoActivacion === 'activo');

  return {
    mes: mesStr,
    fuente: stats || telemetria || tenant ? 'nube' : 'sin_datos',
    conectado: Boolean(stats || telemetria || tenant),
    activo,
    estadoActivacion,
    conversacionesMes,
    topeMes,
    porcentajeCuota,
    nivelAlerta,
    respuestasBot,
    totalLogros,
    huecosDetectados,
    logros,
    leidoEnMs: Date.now(),
  };
}

let cachedAuthRef = null;
let cachedAuthMod = null;
let cachedAppCheckInst = null;
let cachedAppCheckMod = null;

async function asegurarSdksFirebase() {
  if (typeof window === 'undefined' || !esOrigenAutorizado(window.location.origin)) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    if (!cachedAuthRef || !cachedAuthMod) {
      const [{ app }, authMod, checkMod] = await Promise.all([
        import('/firebase-config.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js').catch(() => null),
      ]);
      cachedAuthMod = authMod;
      cachedAuthRef = authMod.getAuth(app);
      if (checkMod) {
        cachedAppCheckMod = checkMod;
        try {
          cachedAppCheckInst = checkMod.initializeAppCheck(app, {
            provider: new checkMod.ReCaptchaV3Provider(APP_CHECK_SITE_KEY),
            isTokenAutoRefreshEnabled: true,
          });
        } catch {
          // Ya inicializado previamente por api.mjs
        }
      }
    }
    return {
      auth: cachedAuthRef,
      authMod: cachedAuthMod,
      appCheckInst: cachedAppCheckInst,
      appCheckMod: cachedAppCheckMod,
    };
  } catch {
    return null;
  }
}


export async function precalentarAuthFirebase() {
  return Boolean(await asegurarSdksFirebase());
}

export function authRapidoListo() {
  return Boolean(cachedAuthRef && cachedAuthMod && typeof cachedAuthMod.signInWithPopup === 'function');
}

export async function iniciarSesionGoogleRapido() {
  const sdks = cachedAuthRef && cachedAuthMod
    ? { auth: cachedAuthRef, authMod: cachedAuthMod }
    : await asegurarSdksFirebase();
  if (!sdks || !sdks.auth || !sdks.authMod) return { ok: false, motivo: 'sdk_no_listo' };
  const provider = new sdks.authMod.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const res = await sdks.authMod.signInWithPopup(sdks.auth, provider);
    return { ok: true, user: res?.user || null };
  } catch (err) {
    const code = String(err?.code || '');
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await sdks.authMod.signInWithRedirect(sdks.auth, provider);
      return { ok: true, redirect: true };
    }
    return { ok: false, code, error: err };
  }
}

export async function suscribirSesionFirebase(onCambio) {
  const sdks = await asegurarSdksFirebase();
  if (!sdks || typeof sdks.authMod?.onAuthStateChanged !== 'function') return () => {};
  return sdks.authMod.onAuthStateChanged(sdks.auth, (user) => {
    try {
      onCambio(user || null);
    } catch {
      // No bloquear listener
    }
  });
}

async function obtenerSesionFirebase() {
  const sdks = await asegurarSdksFirebase();
  if (!sdks) return null;
  const user = sdks.auth?.currentUser;
  if (!user || !user.uid) return null;
  try {
    const token = await user.getIdToken();
    let appCheckToken = '';
    if (sdks.appCheckMod && sdks.appCheckInst && typeof sdks.appCheckMod.getToken === 'function') {
      const ac = await sdks.appCheckMod.getToken(sdks.appCheckInst, false).catch(() => null);
      appCheckToken = String(ac?.token || '');
    }
    return { uid: user.uid, token, appCheckToken };
  } catch {
    return null;
  }
}

async function fetchDocFirestore(rutaRelativa, sesion, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${FIRESTORE_BASE}/${rutaRelativa}`, {
    method: 'GET',
    cache: 'no-store',
    headers: construirHeadersFirestore({ token: sesion.token, appCheckToken: sesion.appCheckToken }),
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw new Error('FS_GET_' + res.status);
  const raw = await res.json();
  return decodificarDocumentoFirestore(raw);
}

async function patchDocFirestore(rutaRelativa, payload, sesion, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${FIRESTORE_BASE}/${rutaRelativa}`, {
    method: 'PATCH',
    cache: 'no-store',
    headers: construirHeadersFirestore({ token: sesion.token, appCheckToken: sesion.appCheckToken, json: true }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error('FS_PATCH_' + res.status);
  return true;
}

export async function sincronizarProyectoNube(localConfig, { fetchImpl = globalThis.fetch } = {}) {
  const sesion = await obtenerSesionFirebase();
  if (!sesion) {
    return { ok: false, estado: 'offline', config: localConfig };
  }
  const key = normalizarClaveProyecto(localConfig?.projectKey);
  const docPath = `superapp_proyectos/${encodeURIComponent(`${sesion.uid}__${key}`)}`;
  try {
    const remotoRaw = await fetchDocFirestore(docPath, sesion, fetchImpl);
    const remotoCfg = remotoRaw ? deserializarProyectoFirestore(remotoRaw, key) : null;
    const decision = resolverConflictoProyecto(localConfig, remotoCfg);

    if (decision.subirLocal) {
      const body = serializarProyectoFirestore(decision.config, sesion.uid);
      await patchDocFirestore(docPath, body, sesion, fetchImpl);
      return {
        ok: true,
        estado: 'subido',
        config: { ...decision.config, pendingSync: false, ultimoSyncMs: Date.now() },
      };
    }

    return {
      ok: true,
      estado: decision.ganador === 'nube' ? 'descargado' : 'sincronizado',
      config: decision.config,
    };
  } catch {
    return { ok: false, estado: 'pendiente', config: localConfig };
  }
}

export async function cargarAnalyticsWhatsApp(projectKey, { comercioId = '', fetchImpl = globalThis.fetch } = {}) {
  const cacheado = cargarStatsCacheLocal(projectKey);
  const sesion = await obtenerSesionFirebase();
  if (!sesion) {
    return cacheado
      ? { ...cacheado, fuente: 'cache_offline' }
      : extraerMetricasWhatsApp({ mes: obtenerMesActual() });
  }

  const targetId = String(comercioId || sesion.uid).trim();
  const mes = obtenerMesActual();
  const safeId = encodeURIComponent(targetId);

  try {
    const [stats, tel1, tenant] = await Promise.all([
      fetchDocFirestore(`wa11_stats/${safeId}_${mes}`, sesion, fetchImpl).catch(() => null),
      fetchDocFirestore(`wa_telemetria_uso/${safeId}_${mes}`, sesion, fetchImpl).catch(() => null),
      fetchDocFirestore(`wa_tenants/${safeId}`, sesion, fetchImpl).catch(() => null),
    ]);

    let telemetria = tel1;
    if (!telemetria) {
      telemetria = await fetchDocFirestore(`wa_telemetria_uso/${safeId}__${mes}`, sesion, fetchImpl).catch(() => null);
    }

    const resumen = extraerMetricasWhatsApp({ stats, telemetria, tenant, mes });
    guardarStatsCacheLocal(projectKey, resumen);
    return resumen;
  } catch {
    return cacheado
      ? { ...cacheado, fuente: 'cache_offline' }
      : extraerMetricasWhatsApp({ mes });
  }
}

export function cargarBilleteraCacheLocal(projectKey, storage = globalThis.localStorage) {
  const k = BILLETERA_CACHE_PREFIX + normalizarClaveProyecto(projectKey);
  try {
    const raw = storage?.getItem(k);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function cargarBilleteraCliente(projectKey, { fetchImpl = globalThis.fetch, storage = globalThis.localStorage } = {}) {
  const cacheado = cargarBilleteraCacheLocal(projectKey, storage);
  const sesion = await obtenerSesionFirebase();
  if (!sesion) {
    return cacheado
      ? evaluarEstadoBilletera({ ...cacheado, _fuente: 'cache_offline' })
      : evaluarEstadoBilletera({});
  }
  const safeUid = encodeURIComponent(sesion.uid);
  try {
    const doc = await fetchDocFirestore(`Billeteras_IA/${safeUid}`, sesion, fetchImpl);
    if (doc) {
      try {
        storage?.setItem(BILLETERA_CACHE_PREFIX + normalizarClaveProyecto(projectKey), JSON.stringify(doc));
      } catch {
        // Ignorar cuota llena
      }
      return evaluarEstadoBilletera({ ...doc, _fuente: 'nube' });
    }
    return evaluarEstadoBilletera({});
  } catch {
    return cacheado
      ? evaluarEstadoBilletera({ ...cacheado, _fuente: 'cache_offline' })
      : evaluarEstadoBilletera({});
  }
}

export function cargarAccesoGeoCacheLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(GEO_CACHE_KEY);
    return raw ? JSON.parse(raw) : { autorizado: false, motivo: 'sin_verificar', nivel: 'invitado' };
  } catch {
    return { autorizado: false, motivo: 'sin_verificar', nivel: 'invitado' };
  }
}

export async function verificarAccesoGeo({ fetchImpl = globalThis.fetch, storage = globalThis.localStorage } = {}) {
  const cacheado = cargarAccesoGeoCacheLocal(storage);
  const sesion = await obtenerSesionFirebase();
  if (!sesion) {
    return { ...cacheado, offline: true };
  }
  const safeUid = encodeURIComponent(sesion.uid);
  try {
    const [directorio, admin] = await Promise.all([
      fetchDocFirestore(`Directorio/${safeUid}`, sesion, fetchImpl).catch(() => null),
      fetchDocFirestore(`Usuarios_Admin/${safeUid}`, sesion, fetchImpl).catch(() => null),
    ]);
    const resultado = evaluarAccesoGeo({ directorio, admin });
    try {
      storage?.setItem(GEO_CACHE_KEY, JSON.stringify({ ...resultado, uid: sesion.uid, verificadoEnMs: Date.now() }));
    } catch {
      // Ignorar cuota
    }
    return { ...resultado, offline: false };
  } catch {
    return { ...cacheado, offline: true };
  }
}
