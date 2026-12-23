// GEOKATU Super App · Sync Offline-First de Tablas + Puente Real de Logros WhatsApp CMV (SA-02)
// Cero CDN extra, 0 PII, degrade 100% limpio en modo avion o sin sesion.

import {
  PERFILES_PROYECTO,
  CATALOGO_MODULOS,
  normalizarClaveProyecto,
  validarImportacionTablas,
  cargarStatsCacheLocal,
  guardarStatsCacheLocal,
} from './superapp-tablas.mjs?v=sa2';

export const FIRESTORE_PROJECT_ID = 'geo-katu';
export const FIRESTORE_BASE = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/(default)/documents`;
const ORIGINS_AUTH = new Set(['https://www.geokatu.com', 'https://geokatu.com']);
const DEFAULT_TOPE_CONV = 500;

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

/**
 * Extrae exclusivamente contadores agregados (0 PII) de wa11_stats, wa_telemetria_uso y wa_tenants.
 */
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

  const huecosDetectados = leerNumeroSeguro(s, ['huecos_total', 'sin_coincidencia', 'fallback_count']) ||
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

async function obtenerSesionFirebase() {
  if (typeof window === 'undefined' || !ORIGINS_AUTH.has(window.location.origin)) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    if (!cachedAuthRef) {
      const [{ app }, authMod] = await Promise.all([
        import('/firebase-config.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
      ]);
      cachedAuthRef = authMod.getAuth(app);
    }
    const user = cachedAuthRef?.currentUser;
    if (!user || !user.uid) return null;
    const token = await user.getIdToken();
    return { uid: user.uid, token };
  } catch {
    return null;
  }
}

async function fetchDocFirestore(rutaRelativa, token, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${FIRESTORE_BASE}/${rutaRelativa}`, {
    method: 'GET',
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404 || res.status === 403) return null;
  if (!res.ok) throw new Error('FS_GET_' + res.status);
  const raw = await res.json();
  return decodificarDocumentoFirestore(raw);
}

async function patchDocFirestore(rutaRelativa, payload, token, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${FIRESTORE_BASE}/${rutaRelativa}`, {
    method: 'PATCH',
    cache: 'no-store',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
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
    const remotoRaw = await fetchDocFirestore(docPath, sesion.token, fetchImpl);
    const remotoCfg = remotoRaw ? deserializarProyectoFirestore(remotoRaw, key) : null;
    const decision = resolverConflictoProyecto(localConfig, remotoCfg);

    if (decision.subirLocal) {
      const body = serializarProyectoFirestore(decision.config, sesion.uid);
      await patchDocFirestore(docPath, body, sesion.token, fetchImpl);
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
      fetchDocFirestore(`wa11_stats/${safeId}_${mes}`, sesion.token, fetchImpl).catch(() => null),
      fetchDocFirestore(`wa_telemetria_uso/${safeId}_${mes}`, sesion.token, fetchImpl).catch(() => null),
      fetchDocFirestore(`wa_tenants/${safeId}`, sesion.token, fetchImpl).catch(() => null),
    ]);

    let telemetria = tel1;
    if (!telemetria) {
      telemetria = await fetchDocFirestore(`wa_telemetria_uso/${safeId}__${mes}`, sesion.token, fetchImpl).catch(() => null);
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
