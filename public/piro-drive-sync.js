/**
 * PIRO Studio · Puente Ligero de Hidratacion en Caliente desde Buzon Drive (Apps Script)
 * 100% Offline-First, cero CDNs, cero escrituras a Firebase Storage al hidratar.
 * Todas las llamadas usan POST text/plain;charset=utf-8 con token en el cuerpo JSON.
 */
import GeokatuDB from './core-db.js?v=376';

const CLAVE_CFG_BUZON = 'piro_buzon_drive_cfg_v1';
const PREF_POR_REVISAR = 'por_revisar/';
const PREF_BORRADOR_CAL = 'borrador_cal/';
const CLAVE_DEV_ID_BUZON = 'piro_buzon_device_id_v1';
const ESTADOS_EXCLUIDOS_BUZON = { descartado: 1, archivado: 1, publicado: 1, error: 1 };
const CLAVE_RECHAZOS_BUZON = 'piro_buzon_rechazos_v1';

function leerMapaRechazosBuzon() {
  try {
    const raw = localStorage.getItem(CLAVE_RECHAZOS_BUZON);
    const obj = raw ? JSON.parse(raw) : {};
    return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
  } catch (e) { return {}; }
}

function claveRechazoBuzon(proy, ent, lote, ranura) {
  return [normalizarSlugBuzon(proy || 'pirobonianos'), normalizarSlugBuzon(ent || ''), normalizarSlugBuzon(lote || 'lote_base'), normalizarSlugBuzon(ranura || '')].join('|');
}

function entradasRechazoBuzon(reg) {
  return Array.isArray(reg) ? reg : (reg && typeof reg === 'object' ? [reg] : []);
}

export function registrarRechazoBuzonLocal(item) {
  if (!item) return false;
  const sha = String(item.sha256_remoto || item.sha256 || '').trim().toLowerCase();
  const idEnt = String(item.id_entrega || item.entrega_id || '').trim();
  const ent = item.personajeId || item.escenarioId || item.entidad;
  const slot = item.ranura || item.slot;
  if ((!sha && !idEnt) || !normalizarSlugBuzon(ent) || !normalizarSlugBuzon(slot)) return false;
  const k = claveRechazoBuzon(item.proyectoId || item.proyecto, ent, item.loteId || item.lote_id, slot);
  const mp = leerMapaRechazosBuzon();
  const regs = entradasRechazoBuzon(mp[k]);
  if (regs.some(function(r) { return r && r.sha === sha && r.id === idEnt; })) return true;
  mp[k] = regs.concat({ sha: sha, id: idEnt, ts: Date.now() });
  try { localStorage.setItem(CLAVE_RECHAZOS_BUZON, JSON.stringify(mp)); }
  catch (e) { return false; }
  return true;
}

export function esEntregaRechazadaLocal(proy, ent, lote, ranura, sha, idEnt) {
  const mp = leerMapaRechazosBuzon();
  const s = String(sha || '').trim().toLowerCase();
  const id = String(idEnt || '').trim();
  return entradasRechazoBuzon(mp[claveRechazoBuzon(proy, ent, lote, ranura)]).some(function(reg) {
    if (!reg) return false;
    if (reg.sha && s) return reg.sha === s;
    return Boolean(reg.id && id && reg.id === id);
  });
}

export async function detectarEscleroticasEnBlobPiro(blob, ranura, opts) {
  const sk = normalizarSlugBuzon(ranura || '');
  if (!blob || !sk || sk.indexOf('ojos_') !== 0 || sk.indexOf('cerrad') >= 0 || typeof document === 'undefined') {
    return { pupila_dinamica: false, escleroticas: [] };
  }
  const urlTmp = URL.createObjectURL(blob);
  try {
    const im = await new Promise(function(resolve, reject) {
      const img = new Image();
      img.onload = function() { resolve(img); };
      img.onerror = function() { reject(new Error('PNG ojos ilegible')); };
      img.src = urlTmp;
    });
    const w = 1000, h = 1600;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    cv.width = 1; cv.height = 1;
    const vis = new Uint8Array(w * h), q = new Int32Array(w * h), islas = [];
    const esBlanco = function(i4) {
      if (d[i4 + 3] <= 175) return false;
      const r = d[i4], g = d[i4 + 1], b = d[i4 + 2];
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      return r > 188 && g > 188 && b > 188 && (mx - mn) < 48;
    };
    for (let y = 40; y < 900; y++) {
      for (let x = 120; x < 880; x++) {
        const idx = y * w + x;
        if (vis[idx] || !esBlanco(idx * 4)) continue;
        let qh = 0, qt = 0, minX = x, maxX = x, minY = y, maxY = y, cnt = 0;
        vis[idx] = 1; q[qt++] = idx;
        while (qh < qt) {
          const p = q[qh++], px = p % w, py = (p - px) / w; cnt++;
          if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py;
          if (px > 0) { const n1 = p - 1; if (!vis[n1] && esBlanco(n1 * 4)) { vis[n1] = 1; q[qt++] = n1; } }
          if (px + 1 < w) { const n2 = p + 1; if (!vis[n2] && esBlanco(n2 * 4)) { vis[n2] = 1; q[qt++] = n2; } }
          if (py > 0) { const n3 = p - w; if (!vis[n3] && esBlanco(n3 * 4)) { vis[n3] = 1; q[qt++] = n3; } }
          if (py + 1 < h) { const n4 = p + w; if (!vis[n4] && esBlanco(n4 * 4)) { vis[n4] = 1; q[qt++] = n4; } }
        }
        const bw = maxX - minX + 1, bh = maxY - minY + 1;
        if (cnt >= 35 && bw >= 7 && bh >= 5 && bw <= 180 && bh <= 140) {
          islas.push({ cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, rx: bw / 2, ry: bh / 2, area: cnt });
        }
      }
    }
    islas.sort(function(a, b) { return b.area - a.area; });
    const defMax = sk.indexOf('_perfil_') >= 0 ? 1 : 2;
    const maxOjos = Math.max(1, Math.min(6, Number(opts && opts.maxOjos) || defMax));
    const elegidas = islas.slice(0, maxOjos).sort(function(a, b) { return a.cx - b.cx; }).map(function(e) {
      return { cx: Math.round(e.cx), cy: Math.round(e.cy), rx: Math.round(e.rx), ry: Math.round(e.ry) };
    });
    return { pupila_dinamica: elegidas.length > 0, escleroticas: elegidas };
  } catch (e) {
    return { pupila_dinamica: false, escleroticas: [] };
  } finally {
    URL.revokeObjectURL(urlTmp);
  }
}

function obtenerDeviceIdBuzon() {
  try {
    let id = localStorage.getItem(CLAVE_DEV_ID_BUZON);
    if (!id) { id = 'dev_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7); localStorage.setItem(CLAVE_DEV_ID_BUZON, id); }
    return id;
  } catch (e) { return 'dev_tmp'; }
}
let _pollingTimer = null;
let _hidratandoAhora = false;
let _visListenerActivo = false;
let _ultimoCfgPolling = null;

export function normalizarSlugBuzon(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function claveCompactaBuzon(s) {
  return normalizarSlugBuzon(s).replace(/_/g, '');
}

export function obtenerConfigBuzonDrive() {
  const def = { urlExec: '', token: '', pollingActivo: false, pollingSeg: 20 };
  try {
    const raw = localStorage.getItem(CLAVE_CFG_BUZON);
    if (raw) Object.assign(def, JSON.parse(raw));
  } catch (e) {}
  return def;
}

export function guardarConfigBuzonDrive(parcial) {
  const cfg = Object.assign(obtenerConfigBuzonDrive(), parcial || {});
  cfg.urlExec = String(cfg.urlExec || '').trim();
  cfg.token = String(cfg.token || '').trim();
  cfg.pollingActivo = Boolean(cfg.pollingActivo);
  cfg.pollingSeg = Math.max(10, Math.min(180, Number(cfg.pollingSeg) || 20));
  try { localStorage.setItem(CLAVE_CFG_BUZON, JSON.stringify(cfg)); } catch (e) {}
  return cfg;
}

export function estadoConfigBuzonDrive() {
  const cfg = obtenerConfigBuzonDrive();
  const urlValida = /^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/i.test(cfg.urlExec);
  return {
    configurado: Boolean(urlValida && cfg.token),
    urlValida: urlValida,
    tieneToken: Boolean(cfg.token),
    pollingActivo: Boolean(cfg.pollingActivo),
    pollingSeg: cfg.pollingSeg,
    urlExec: cfg.urlExec
  };
}

export function parsearNombreEntregaBuzon(nombreArchivo) {
  const base = String(nombreArchivo || '').trim().split('/').pop().replace(/\.png$/i, '');
  const partes = base.split('__').map(function(x) { return normalizarSlugBuzon(x); }).filter(Boolean);
  if (partes.length >= 3) {
    return { proyecto: partes[0], entidad: partes[1], slot: partes.slice(2).join('_') };
  }
  return { proyecto: '', entidad: '', slot: normalizarSlugBuzon(base) };
}

export async function llamarBuzonAppsScript(payload) {
  const cfg = obtenerConfigBuzonDrive();
  if (!cfg.urlExec || !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/i.test(cfg.urlExec)) {
    throw new Error('Configura una URL Web App valida de Apps Script terminada en /exec.');
  }
  if (!cfg.token) {
    throw new Error('Configura el TOKEN del Buzon Drive antes de conectar.');
  }
  if (!navigator.onLine) {
    throw new Error('Sin conexion a internet para consultar el Buzon Drive.');
  }
  const cuerpo = Object.assign({}, payload || {}, { token: cfg.token });
  const resp = await fetch(cfg.urlExec, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(cuerpo),
    redirect: 'follow'
  });
  if (!resp.ok) {
    throw new Error('Error HTTP ' + resp.status + ' del Buzon Apps Script.');
  }
  const txt = await resp.text();
  let data = null;
  try { data = JSON.parse(txt); } catch (e) {
    throw new Error('Respuesta no JSON del Apps Script (' + txt.slice(0, 90) + ').');
  }
  if (data && (data.ok === false || data.success === false || data.error)) {
    throw new Error(String(data.error || data.mensaje || 'Error reportado por el Buzon Drive.'));
  }
  return data || {};
}

function dataUrlABlobBinario(dataUrl, mimeFallback) {
  const raw = String(dataUrl || '').trim();
  if (!raw) throw new Error('Binario PNG vacio.');
  let mime = mimeFallback || 'image/png';
  let b64 = raw;
  if (raw.indexOf('data:') === 0 && raw.indexOf(',') > 0) {
    const idx = raw.indexOf(',');
    const m = raw.slice(0, idx).match(/^data:([^;]+)/i);
    if (m && m[1]) mime = m[1];
    b64 = raw.slice(idx + 1);
  }
  const bin = atob(b64.replace(/\s+/g, ''));
  const len = bin.length;
  const u8 = new Uint8Array(len);
  for (let i = 0; i < len; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

function coincideProyectoEntrega(entProy, proyectoObj) {
  const cEnt = claveCompactaBuzon(entProy);
  if (!cEnt || !proyectoObj) return true;
  const cId = claveCompactaBuzon(proyectoObj.id || '');
  const cNom = claveCompactaBuzon(proyectoObj.nombre || '');
  return cEnt === cId || (cNom && cEnt === cNom);
}

function normalizarItemResumen(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const nombre = String(raw.nombre || raw.archivo || raw.filename || raw.name || '').trim();
  const parsed = parsearNombreEntregaBuzon(nombre);
  const proyecto = normalizarSlugBuzon(raw.proyectoId || raw.proyecto_id || raw.proyecto || parsed.proyecto);
    const personajeId = String(raw.personajeId || raw.personaje_id || '').trim();
  const escenarioId = String(raw.escenarioId || raw.escenario_id || '').trim();
  const zonaId = normalizarSlugBuzon(raw.zonaId || raw.zona_id || raw.zona || '');
  const entidad = normalizarSlugBuzon(raw.entidad || raw.personaje || raw.escenario || personajeId || escenarioId || raw.entidad_id || parsed.entidad);
  const esEscenario = Boolean(escenarioId || String(raw.tipo_entidad || '').toLowerCase() === 'escenario' || entidad.indexOf('esc_') === 0);
  const loteId = normalizarSlugBuzon(raw.loteId || raw.lote_id || 'lote_base');
  const vista = normalizarSlugBuzon(raw.vista || '');
  const pose = normalizarSlugBuzon(raw.pose || '');
  const encuadre = normalizarSlugBuzon(raw.encuadre || '');
  const moldeId = String(raw.molde_id || raw.moldeId || '').trim();
  const moldeSha = String(raw.molde_sha || raw.moldeSha || raw.hash_molde || '').trim().toLowerCase();
  const slot = normalizarSlugBuzon(raw.ranura || raw.slot || raw.slot_id || parsed.slot);
  const estado = String(raw.estado || raw.status || '').trim().toLowerCase();
  const id = String(raw.id_entrega || raw.entrega_id || raw.id || raw.fileId || raw.archivo_id || nombre).trim();
  const sha256Rem = String(raw.sha256 || raw.hash || '').trim().toLowerCase();
  return {
        id: id,
    id_entrega: id,
    fileId: String(raw.driveFileId || raw.fileId || raw.archivo_id || raw.drive_id || raw.id || '').trim(),
    driveFileId: String(raw.driveFileId || raw.fileId || raw.archivo_id || raw.drive_id || '').trim(),
    nombre: nombre || (proyecto + '__' + entidad + '__' + slot + '.png'),
    proyecto: proyecto,
    entidad: entidad,
    slot: slot,
    estado: estado,
    bytes: Number(raw.bytes || raw.size) || 0,
        proyectoId: proyecto,
    personajeId: personajeId,
    escenarioId: escenarioId || (esEscenario ? entidad : ''),
    zonaId: zonaId,
    tipo_entidad: esEscenario ? 'escenario' : 'personaje',
    loteId: loteId,
    vista: vista,
    pose: pose,
    encuadre: encuadre,
    molde_id: moldeId,
    molde_sha: moldeSha,
    ranura: slot,
    sha256: sha256Rem,
    actualizado_en: String(raw.actualizado_en || raw.updatedAt || raw.modifiedTime || '')
  };
}

export async function consultarResumenBuzonDrive(proyectoObj) {
  const proySlug = normalizarSlugBuzon((proyectoObj && proyectoObj.id) || '');
  const res = await llamarBuzonAppsScript({ accion: 'resumen', proyecto: proySlug, proyectoId: proySlug, incluir_hidratados: true, dispositivo_id: obtenerDeviceIdBuzon() });
  const listaRaw = Array.isArray(res.entregas) ? res.entregas
    : (Array.isArray(res.items) ? res.items
      : (Array.isArray(res.archivos) ? res.archivos
        : (Array.isArray(res.data) ? res.data : [])));
  const todas = listaRaw.map(normalizarItemResumen).filter(Boolean);
  const delProyecto = todas.filter(function(it) { return coincideProyectoEntrega(it.proyecto, proyectoObj); });
  const vigentes = delProyecto.filter(function(it) { return !it.estado || !ESTADOS_EXCLUIDOS_BUZON[it.estado]; });
  const listasParaHtml = vigentes;
  return {
    raw: res,
    totalRemoto: todas.length,
    delProyecto: delProyecto,
    vigentes: vigentes,
    listasParaHtml: listasParaHtml
  };
}

export async function hidratarDesdeBuzonDrive(proyectoObj, opts, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  if (_hidratandoAhora) {
    return { ocupado: true, hidratadas: [], errores: [] };
  }
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.guardarActivoLocalPiro) {
    throw new Error('Falta soporte IndexedDB activos_blob en core-db.js (CHG-257).');
  }
  _hidratandoAhora = true;
  try {
    const proyIdNorm = normalizarSlugBuzon((proyectoObj && proyectoObj.id) || 'pirobonianos');
    prog(5, 'Consultando resumen en Buzon Drive...');
        const filtroTipo = String((opts && opts.soloTipoEntidad) || '').toLowerCase().trim();
    const filtroEsc = normalizarSlugBuzon((opts && opts.escenarioId) || '');
    const filtroPer = normalizarSlugBuzon((opts && opts.personajeId) || '');
    const soloEscModo = filtroTipo === 'escenario' || Boolean(filtroEsc);
    const resumen = await consultarResumenBuzonDrive(proyectoObj);
    const pendientesAll = resumen.vigentes || resumen.listasParaHtml || [];
    const pendientes = pendientesAll.filter(function(it) {
      if (!it) return false;
      const esEscF = Boolean(it.tipo_entidad === 'escenario' || it.escenarioId || String(it.entidad || '').indexOf('esc_') === 0);
      if (filtroTipo === 'escenario' && !esEscF) return false;
      if (filtroTipo === 'personaje' && esEscF) return false;
      if (filtroEsc && normalizarSlugBuzon(it.escenarioId || it.entidad) !== filtroEsc) return false;
      if (filtroPer && normalizarSlugBuzon(it.personajeId || it.entidad) !== filtroPer) return false;
      return true;
    });
    if (!pendientes.length) {
      const tagF = filtroEsc ? ('escenario ' + filtroEsc) : (soloEscModo ? 'escenarios' : ((proyectoObj && proyectoObj.nombre) || proyIdNorm));
      prog(100, 'Sin entregas vigentes en Buzon Drive para ' + tagF + '.');
      return { ocupado: false, totalPendientes: 0, hidratadas: [], reparadas: [], omitidas: [], errores: [], erroresDet: [], soloEscenario: soloEscModo, escenarioId: filtroEsc, resumen: resumen };
    }
    const hidratadas = [], reparadas = [], omitidas = [], diagnostico = [];
    const errores = [], erroresDet = [];
    for (let i = 0; i < pendientes.length; i++) {
      const it = pendientes[i];
      const pct = 10 + Math.round(((i + 1) / pendientes.length) * 84);
      prog(pct, 'Hidratando ' + (i + 1) + '/' + pendientes.length + ': ' + it.entidad + ' / ' + it.slot);
      try {
              const entKey = normalizarSlugBuzon(it.personajeId || it.escenarioId || it.entidad);
      const esEscenarioIt = Boolean(it.tipo_entidad === 'escenario' || it.escenarioId || entKey.indexOf('esc_') === 0);
      const loteKey = normalizarSlugBuzon(it.loteId || 'lote_base');
        const ranuraKey = normalizarSlugBuzon(it.ranura || it.slot);
        if (!entKey || !ranuraKey) {
          throw new Error('Nombre no cumple proyecto__entidad__slot.png (' + it.nombre + ')');
        }
        const claveIdbPre = PREF_POR_REVISAR + proyIdNorm + '/' + entKey + '/' + loteKey + '/' + ranuraKey;
        if (esEntregaRechazadaLocal(proyIdNorm, entKey, loteKey, ranuraKey, it.sha256, it.id_entrega)) { omitidas.push({ key: claveIdbPre, id_entrega: it.id_entrega, sha256: it.sha256 || '', proyectoId: proyIdNorm, personajeId: it.personajeId || '', entidad: entKey, loteId: loteKey, ranura: ranuraKey, nombre: it.nombre, rechazadaLocal: true }); continue; }
        const localPrev = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(claveIdbPre);
        const idLocalPrev = localPrev ? String(localPrev.id_entrega || localPrev.entrega_id || '') : '';
        const shaLocalPrev = localPrev ? String(localPrev.sha256 || '').toLowerCase() : '';
        const shaLocalRem = localPrev ? String(localPrev.sha256_remoto || shaLocalPrev).toLowerCase() : '';
              const vistaLoc = localPrev ? normalizarSlugBuzon(localPrev.vista || '') : '';
      const poseLoc = localPrev ? normalizarSlugBuzon(localPrev.pose || '') : '';
      const encLoc = localPrev ? normalizarSlugBuzon(localPrev.encuadre || '') : '';
      const mIdLoc = localPrev ? String(localPrev.molde_id || '').trim() : '';
      const mShaLoc = localPrev ? String(localPrev.molde_sha || '').trim().toLowerCase() : '';
      const ctxLocalPrev = localPrev ? [vistaLoc, poseLoc, encLoc].join('|') : '';
      const ctxRemIt = [it.vista || '', it.pose || '', it.encuadre || ''].join('|');
      const esMaestraIt = ranuraKey.indexOf('maestro_') === 0;
      const diagIt = { id_entrega: it.id_entrega, ranura: ranuraKey, loteId: loteKey, resumen: { vista: it.vista || '', pose: it.pose || '', encuadre: it.encuadre || '', molde_id: it.molde_id || '', molde_sha: it.molde_sha ? it.molde_sha.slice(0, 8) : '' }, traer_png: null, idb: null, paso: '', origen_perdida: '' };
      const yaMismoId = Boolean(localPrev && idLocalPrev && idLocalPrev === it.id_entrega);
      const yaMismoCtxSha = Boolean(localPrev && it.sha256 && shaLocalRem && shaLocalRem === it.sha256 && ctxLocalPrev === ctxRemIt);
      const yaMismoHash = Boolean((yaMismoId || yaMismoCtxSha) && it.sha256 && shaLocalRem && shaLocalRem === it.sha256);
      const yaSinHashRem = Boolean(yaMismoId && !it.sha256 && ((it.bytes > 0 && Number(localPrev.bytes) === it.bytes) || (it.actualizado_en && localPrev.actualizado_en_remoto === it.actualizado_en)));
      if (yaMismoHash || yaSinHashRem) {
        const vistaRep = it.vista || vistaLoc, poseRep = it.pose || poseLoc, encRep = it.encuadre || encLoc;
        const mIdRep = it.molde_id || mIdLoc, mShaRep = it.molde_sha || mShaLoc;
        const cambioMeta = (vistaRep !== vistaLoc) || (poseRep !== poseLoc) || (encRep !== encLoc) || (mIdRep !== mIdLoc) || (mShaRep !== mShaLoc);
        const maestraConAvisoViejo = Boolean(esMaestraIt && vistaRep && poseRep && encRep && (localPrev.estado_ajuste === 'contexto_incompleto' || (localPrev.validacion_molde && localPrev.validacion_molde.contexto_incompleto)));
        if (cambioMeta || maestraConAvisoViejo) {
          const patchMeta = { vista: vistaRep, pose: poseRep, encuadre: encRep, molde_id: mIdRep, molde_sha: mShaRep, actualizado_en_remoto: it.actualizado_en || localPrev.actualizado_en_remoto || '' };
          if (esMaestraIt) {
            if (vistaRep && poseRep && encRep) { patchMeta.estado_ajuste = 'referencia_maestra'; patchMeta.validacion_molde = null; }
          } else if (localPrev.estado_ajuste !== 'aceptado' && vistaRep && poseRep && encRep && mShaRep) {
            patchMeta.estado_ajuste = 'pendiente_ajuste'; patchMeta.validacion_molde = null;
          }
          await actualizarMetaActivoPorRevisar(claveIdbPre, patchMeta);
          diagIt.paso = 'reparada_metadatos';
          diagIt.idb = { vista: vistaRep, pose: poseRep, encuadre: encRep, molde_id: mIdRep, molde_sha: mShaRep ? mShaRep.slice(0, 8) : '' };
          diagnostico.push(diagIt);
          reparadas.push({ key: claveIdbPre, idbUrl: 'piro-idb://' + claveIdbPre, id_entrega: it.id_entrega, sha256: shaLocalPrev || it.sha256, proyectoId: proyIdNorm, personajeId: it.personajeId || localPrev.personajeId || '', entidad: entKey, loteId: loteKey, vista: vistaRep, pose: poseRep, encuadre: encRep, molde_id: mIdRep, molde_sha: mShaRep, ranura: ranuraKey, slot: ranuraKey, nombre: it.nombre, estado_ajuste: patchMeta.estado_ajuste || localPrev.estado_ajuste || '', esMaestra: esMaestraIt, soloMetadatos: true });
          continue;
        }
        diagIt.paso = 'omitida_igual';
        diagIt.idb = { vista: vistaLoc, pose: poseLoc, encuadre: encLoc, molde_id: mIdLoc, molde_sha: mShaLoc ? mShaLoc.slice(0, 8) : '' };
        if (!poseLoc || !encLoc || (!mShaLoc && !esMaestraIt)) diagIt.origen_perdida = (!it.pose && !it.encuadre) ? 'apps_script_resumen' : 'idb_sin_contexto';
        diagnostico.push(diagIt);
        omitidas.push({ key: claveIdbPre, id_entrega: it.id_entrega, sha256: shaLocalPrev || it.sha256, proyectoId: proyIdNorm, personajeId: it.personajeId || '', entidad: entKey, loteId: loteKey, vista: vistaLoc || it.vista || '', pose: poseLoc || it.pose || '', encuadre: encLoc || it.encuadre || '', molde_sha: mShaLoc || it.molde_sha || '', ranura: ranuraKey, nombre: it.nombre });
        continue;
      }
              const rPng = await llamarBuzonAppsScript({
        id_entrega: it.id_entrega,
        proyectoId: it.proyectoId || proyIdNorm,
        personajeId: it.personajeId || '',
        escenarioId: it.escenarioId || (esEscenarioIt ? entKey : ''),
        zonaId: it.zonaId || '',
        tipo_entidad: esEscenarioIt ? 'escenario' : 'personaje',
        loteId: loteKey,
        vista: it.vista || '',
        ranura: ranuraKey,
        accion: 'traer_png',
        proyecto: it.proyecto || proyIdNorm,
        entidad: it.entidad,
        slot: it.slot,
        nombre: it.nombre,
        id: it.id,
        entrega_id: it.id,
        driveFileId: it.driveFileId || it.fileId || '',
        archivo_id: it.driveFileId || it.fileId || it.id,
        fileId: it.driveFileId || it.fileId || it.id
      });
        const dataUrl = rPng.dataUrl || rPng.data_url || (rPng.base64 ? ('data:' + (rPng.mime || 'image/png') + ';base64,' + rPng.base64) : (rPng.b64 ? ('data:' + (rPng.mime || 'image/png') + ';base64,' + rPng.b64) : ''));
        if (!dataUrl) throw new Error('El Apps Script no devolvio dataUrl para ' + it.nombre);
        const blob = dataUrlABlobBinario(dataUrl, rPng.mime || 'image/png');
        const shaCalc = await GeokatuDB.PirobonianosService.obtenerHashSha256Blob(blob);
        const shaEsperado = String(rPng.sha256 || it.sha256 || '').trim().toLowerCase();
        if (esEntregaRechazadaLocal(proyIdNorm, entKey, loteKey, ranuraKey, shaCalc, it.id_entrega)) { omitidas.push({ key: claveIdbPre, id_entrega: it.id_entrega, sha256: shaCalc || '', proyectoId: proyIdNorm, personajeId: it.personajeId || '', entidad: entKey, loteId: loteKey, ranura: ranuraKey, nombre: it.nombre, rechazadaLocal: true }); continue; }
        if (shaEsperado && shaCalc && shaEsperado !== shaCalc) {
          throw new Error('Integridad SHA-256 invalida en ' + it.nombre);
        }
              const posePng = normalizarSlugBuzon(rPng.pose || '');
      const encPng = normalizarSlugBuzon(rPng.encuadre || '');
      const vistaPng = normalizarSlugBuzon(rPng.vista || '');
      const mIdPng = String(rPng.molde_id || rPng.moldeId || '').trim();
      const mShaPng = String(rPng.molde_sha || rPng.moldeSha || rPng.hash_molde || '').trim().toLowerCase();
      diagIt.traer_png = { vista: vistaPng, pose: posePng, encuadre: encPng, molde_id: mIdPng, molde_sha: mShaPng ? mShaPng.slice(0, 8) : '' };
      const poseEf = posePng || it.pose || '';
      const encEf = encPng || it.encuadre || '';
      const vistaEf = vistaPng || it.vista || '';
      const moldeIdEf = mIdPng || it.molde_id || '';
      const moldeShaEf = mShaPng || it.molde_sha || '';
      const ctxEf = [vistaEf, poseEf, encEf].join('|');
                  const escIdEf = String(rPng.escenarioId || rPng.escenario_id || it.escenarioId || (esEscenarioIt ? entKey : '')).trim();
      const zonaIdEf = normalizarSlugBuzon(rPng.zonaId || rPng.zona_id || it.zonaId || '');
      const esEscEf = Boolean(esEscenarioIt || String(rPng.tipo_entidad || '').toLowerCase() === 'escenario' || escIdEf);
      const estadoAjInit = esEscEf ? 'capa_escenario' : (esMaestraIt ? ((vistaEf && poseEf && encEf) ? 'referencia_maestra' : 'contexto_incompleto') : 'pendiente_ajuste');
      if ((yaMismoId || (localPrev && ctxLocalPrev === ctxEf)) && shaLocalRem && shaCalc && shaLocalRem === shaCalc) {
        const cambioMeta2 = (vistaEf !== vistaLoc) || (poseEf !== poseLoc) || (encEf !== encLoc) || (moldeIdEf !== mIdLoc) || (moldeShaEf !== mShaLoc);
        if (cambioMeta2) {
          const patch2 = { vista: vistaEf || vistaLoc, pose: poseEf || poseLoc, encuadre: encEf || encLoc, molde_id: moldeIdEf || mIdLoc, molde_sha: moldeShaEf || mShaLoc };
          if (esMaestraIt && patch2.vista && patch2.pose && patch2.encuadre) { patch2.estado_ajuste = 'referencia_maestra'; patch2.validacion_molde = null; }
          else if (!esMaestraIt && localPrev.estado_ajuste !== 'aceptado' && patch2.vista && patch2.pose && patch2.encuadre && patch2.molde_sha) { patch2.estado_ajuste = 'pendiente_ajuste'; patch2.validacion_molde = null; }
          await actualizarMetaActivoPorRevisar(claveIdbPre, patch2);
          diagIt.paso = 'reparada_metadatos'; diagIt.idb = { vista: patch2.vista, pose: patch2.pose, encuadre: patch2.encuadre, molde_id: patch2.molde_id, molde_sha: patch2.molde_sha ? patch2.molde_sha.slice(0, 8) : '' }; diagnostico.push(diagIt);
          reparadas.push({ key: claveIdbPre, idbUrl: 'piro-idb://' + claveIdbPre, id_entrega: it.id_entrega, sha256: shaLocalPrev || shaCalc, proyectoId: proyIdNorm, personajeId: it.personajeId || '', entidad: entKey, loteId: loteKey, vista: patch2.vista, pose: patch2.pose, encuadre: patch2.encuadre, molde_id: patch2.molde_id, molde_sha: patch2.molde_sha, ranura: ranuraKey, slot: ranuraKey, nombre: it.nombre, estado_ajuste: patch2.estado_ajuste || localPrev.estado_ajuste || '', esMaestra: esMaestraIt, soloMetadatos: true });
          continue;
        }
        diagIt.paso = 'omitida_igual'; diagIt.idb = { vista: vistaLoc, pose: poseLoc, encuadre: encLoc, molde_id: mIdLoc, molde_sha: mShaLoc ? mShaLoc.slice(0, 8) : '' }; diagnostico.push(diagIt);
        omitidas.push({ key: claveIdbPre, id_entrega: it.id_entrega, sha256: shaLocalPrev || shaCalc, proyectoId: proyIdNorm, personajeId: it.personajeId || '', entidad: entKey, loteId: loteKey, vista: vistaEf, pose: poseEf, encuadre: encEf, molde_sha: moldeShaEf, ranura: ranuraKey, nombre: it.nombre });
        continue;
      }
              const hashCambio = Boolean(localPrev && shaLocalPrev && shaCalc && shaLocalPrev !== shaCalc);
      const claveIdb = claveIdbPre;
      let ojosMetaH = { pupila_dinamica: false, escleroticas: [], escleroticas_sha: '' };
      if (ranuraKey.indexOf('ojos_') === 0) {
        const detO = await detectarEscleroticasEnBlobPiro(blob, ranuraKey);
        ojosMetaH = { pupila_dinamica: Boolean(detO.pupila_dinamica), escleroticas: detO.escleroticas || [], escleroticas_sha: shaCalc };
      }
        const saved = await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(claveIdb, blob, {
          origen: 'buzon_drive',
                          bandeja: 'por_revisar',
        proyectoId: proyIdNorm,
        personajeId: it.personajeId || '',
        escenarioId: escIdEf,
        zonaId: zonaIdEf,
        tipo_entidad: esEscEf ? 'escenario' : 'personaje',
        loteId: loteKey,
        ranura: ranuraKey,
        id_entrega: it.id_entrega,
        sha256: shaCalc,
          sha256_remoto: shaCalc,
          actualizado_en_remoto: it.actualizado_en || '',
          hash_cambio: hashCambio,
          proyecto: proyIdNorm,
          proyecto_archivo: it.proyecto || proyIdNorm,
          entidad: it.entidad,
          slot: it.slot,
          nombre_archivo: it.nombre,
          entrega_id: it.id,
          drive_file_id: it.fileId || '',
          vista: vistaEf,
        pose: poseEf,
        encuadre: encEf,
        molde_id: moldeIdEf,
        molde_sha: moldeShaEf,
                estado_revision: 'por_revisar',
                pupila_dinamica: ojosMetaH.pupila_dinamica,
        escleroticas: ojosMetaH.escleroticas,
        escleroticas_sha: ojosMetaH.escleroticas_sha,
        estado_ajuste: estadoAjInit,
        hidratado_en: new Date().toISOString(),
          mime: blob.type || 'image/png'
        });
        if (!saved || !saved.success) {
          throw new Error((saved && saved.error) || 'Error guardando en IndexedDB local.');
        }
        let notificado = true;
        try {
                  await llamarBuzonAppsScript({
          accion: 'actualizar_entrega',
          proyecto: it.proyecto || proyIdNorm,
          entidad: it.entidad,
          slot: it.slot,
          nombre: it.nombre,
          id: it.id,
          entrega_id: it.id,
          driveFileId: it.driveFileId || it.fileId || '',
          archivo_id: it.driveFileId || it.fileId || it.id,
          fileId: it.driveFileId || it.fileId || it.id,
          id_entrega: it.id_entrega,
          proyectoId: it.proyectoId || proyIdNorm,
          personajeId: it.personajeId || '',
          escenarioId: escIdEf,
          zonaId: zonaIdEf,
          tipo_entidad: esEscEf ? 'escenario' : 'personaje',
          loteId: loteKey,
          vista: it.vista || '',
          ranura: ranuraKey,
          estado: 'hidratado',
          acuse_solo: true,
          dispositivo_id: obtenerDeviceIdBuzon(),
          sha256: saved.sha256
        });
        } catch (eAct) {
          notificado = false;
          errores.push('Aviso estado en Drive (' + it.slot + '): ' + eAct.message);
        }
              diagIt.paso = 'hidratada';
      diagIt.idb = { vista: vistaEf, pose: poseEf, encuadre: encEf, molde_id: moldeIdEf, molde_sha: moldeShaEf ? moldeShaEf.slice(0, 8) : '' };
      if (!poseEf || !encEf || (!moldeShaEf && !esMaestraIt)) diagIt.origen_perdida = (!it.pose && !posePng) ? 'apps_script_resumen_y_traer_png' : 'respuesta_incompleta';
      diagnostico.push(diagIt);
      hidratadas.push({
        key: saved.key,
        idbUrl: saved.idbUrl,
        proyecto: proyIdNorm,
        entidad: it.entidad,
        slot: it.slot,
        nombre: it.nombre,
        bytes: saved.bytes,
                        sha256: saved.sha256,
        proyectoId: proyIdNorm,
        personajeId: it.personajeId || '',
        escenarioId: escIdEf,
        zonaId: zonaIdEf,
        tipo_entidad: esEscEf ? 'escenario' : 'personaje',
        loteId: loteKey,
        ranura: ranuraKey,
        vista: vistaEf,
        pose: poseEf,
        encuadre: encEf,
        molde_id: moldeIdEf,
        molde_sha: moldeShaEf,
                pupila_dinamica: ojosMetaH.pupila_dinamica,
        escleroticas: ojosMetaH.escleroticas,
        escleroticas_sha: ojosMetaH.escleroticas_sha,
        estado_ajuste: estadoAjInit,
        esMaestra: esMaestraIt,
        id_entrega: it.id_entrega,
        hashCambio: hashCambio,
        notificadoDrive: notificado
      });
            } catch (errIt) {
        const msgErr = (it.id_entrega || it.nombre) + ' (' + (it.ranura || it.slot || '') + '): ' + errIt.message;
        errores.push(msgErr);
        erroresDet.push({ id_entrega: it.id_entrega || '', entidad: it.escenarioId || it.personajeId || it.entidad || '', ranura: it.ranura || it.slot || '', tipo_entidad: it.tipo_entidad || 'personaje', error: String(errIt.message || errIt) });
      }
    }
    prog(100, 'Hidratadas ' + hidratadas.length + (reparadas.length ? (' · Reparadas ' + reparadas.length) : '') + ' · Omitidas ' + omitidas.length + (errores.length ? (' · Errores ' + errores.length) : '') + ' / ' + pendientes.length + '.');
    return { ocupado: false, totalPendientes: pendientes.length, hidratadas: hidratadas, reparadas: reparadas, omitidas: omitidas, errores: errores, erroresDet: erroresDet, soloEscenario: soloEscModo, escenarioId: filtroEsc, diagnostico: diagnostico, resumen: resumen };
  } finally {
    _hidratandoAhora = false;
  }
}

export async function listarBandejaPorRevisar(proyectoId) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.listarActivosLocalesPiro) {
    return { por_revisar: {}, lista: [], total: 0 };
  }
  const proyNorm = normalizarSlugBuzon(proyectoId || 'pirobonianos');
  const pref = PREF_POR_REVISAR + proyNorm + '/';
  const regs = await GeokatuDB.PirobonianosService.listarActivosLocalesPiro(pref, false);
  const porRevisar = {}, porLote = {};
  const lista = [];
  (regs || []).forEach(function(r) {
    if (!r || !r.key) return;
    const resto = String(r.key).slice(pref.length).split('/');
        const ent = normalizarSlugBuzon(r.personajeId || r.escenarioId || r.entidad || resto[0] || '');
    const esEscR = Boolean(r.tipo_entidad === 'escenario' || r.escenarioId || ent.indexOf('esc_') === 0);
    const lote = normalizarSlugBuzon(r.loteId || (resto.length >= 3 ? resto[1] : 'lote_base'));
    const sl = normalizarSlugBuzon(r.ranura || r.slot || (resto.length >= 3 ? resto[2] : resto[1]) || '');
    if (!ent || !sl) return;
    const item = {
      key: r.key,
      idbUrl: 'piro-idb://' + r.key,
      proyecto: proyNorm,
      entidad: ent,
      slot: sl,
      nombre_archivo: r.nombre_archivo || (proyNorm + '__' + ent + '__' + sl + '.png'),
      bytes: Number(r.bytes) || 0,
      sha256: r.sha256 || '',
            proyectoId: normalizarSlugBuzon(r.proyectoId || proyNorm),
      personajeId: String(r.personajeId || '').trim(),
      escenarioId: String(r.escenarioId || (esEscR ? ent : '')).trim(),
      zonaId: normalizarSlugBuzon(r.zonaId || ''),
      tipo_entidad: esEscR ? 'escenario' : 'personaje',
      loteId: lote,
      vista: normalizarSlugBuzon(r.vista || ''),
      ranura: sl,
      id_entrega: String(r.id_entrega || r.entrega_id || ''),
      entrega_id: String(r.id_entrega || r.entrega_id || ''),
      sha256_remoto: String(r.sha256_remoto || r.sha256 || ''),
      pose: normalizarSlugBuzon(r.pose || ''),
      encuadre: normalizarSlugBuzon(r.encuadre || ''),
      molde_id: String(r.molde_id || ''),
      molde_sha: String(r.molde_sha || ''),
            validacion_molde: (r.validacion_molde && typeof r.validacion_molde === 'object') ? r.validacion_molde : null,
      pupila_dinamica: Boolean(r.pupila_dinamica && sl.indexOf('cerrad') < 0),
      escleroticas: (Array.isArray(r.escleroticas) && sl.indexOf('cerrad') < 0) ? r.escleroticas : [],
      escleroticas_sha: String(r.escleroticas_sha || '').toLowerCase(),
      lado: String(r.lado || ''),
      agarre_lado: String(r.agarre_lado || ''),
      orden_solape: String(r.orden_solape || ''),
      estado_ajuste: String(r.estado_ajuste || ''),
      calibrado_en: String(r.calibrado_en || ''),
      origen: String(r.origen || ''),
      hidratado_en: r.hidratado_en || '',
      updatedAt: Number(r.updatedAt) || 0
    };
    if (!porLote[ent]) porLote[ent] = {};
    if (!porLote[ent][lote]) porLote[ent][lote] = {};
    porLote[ent][lote][sl] = item;
    if (!porRevisar[ent]) porRevisar[ent] = {};
    porRevisar[ent][sl] = item;
    lista.push(item);
  });
  lista.sort(function(a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
  return { por_revisar: porRevisar, por_lote: porLote, lista: lista, total: lista.length };
}

export async function asegurarEscleroticasPorRevisar(proyectoId, opts) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.leerActivoLocalPiro) return { actualizadas: 0, totalOjos: 0 };
  const band = await listarBandejaPorRevisar(proyectoId);
  const ojosItems = (band.lista || []).filter(function(it) { return it && String(it.ranura || it.slot || '').indexOf('ojos_') === 0; });
  let actualizadas = 0;
  const sellosPendientes = [];
  const idsSellados = new Set(opts?.ojosSellados?.ids || []);
  const aliasSellados = new Set(opts?.ojosSellados?.alias || []);
  for (let i = 0; i < ojosItems.length; i++) {
    const it = ojosItems[i], sk = it.ranura || it.slot || '', shaAct = String(it.sha256 || '').toLowerCase();
    const esCerr = sk.indexOf('cerrad') >= 0;
    const shaVigente = Boolean(shaAct && it.escleroticas_sha && it.escleroticas_sha === shaAct);
    const actorId = normalizarSlugBuzon(it.personajeId);
    const actorSellado = it.tipo_entidad === 'personaje' && (actorId ? idsSellados.has(actorId) :
      (idsSellados.has(it.entidad) || aliasSellados.has(claveCompactaBuzon(it.entidad))));
    if (actorSellado) {
      // Un recálculo de mantenimiento no puede convertir un sello ausente o viejo en uno aprobado.
      // La ingestión de un PNG nuevo y «Limpiar ojos» ya sellan explícitamente los bytes nuevos.
      if (!esCerr && (!shaVigente || !/^[a-f0-9]{64}$/.test(shaAct))) sellosPendientes.push({ key: it.key, ranura: sk, motivo: it.escleroticas_sha ? 'SHA_NO_COINCIDE' : 'SELLO_AUSENTE' });
      continue;
    }
    if (shaVigente && (!esCerr || !it.pupila_dinamica)) continue;
    if (esCerr) {
      await actualizarMetaActivoPorRevisar(it.key, { pupila_dinamica: false, escleroticas: [], escleroticas_sha: shaAct || 'cerrados' });
      actualizadas++;
      continue;
    }
    const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(it.key);
    if (!reg || !reg.blob) continue;
    const det = await detectarEscleroticasEnBlobPiro(reg.blob, sk, opts);
    await actualizarMetaActivoPorRevisar(it.key, { pupila_dinamica: Boolean(det.pupila_dinamica), escleroticas: det.escleroticas || [], escleroticas_sha: shaAct || String(reg.sha256 || '').toLowerCase() });
    actualizadas++;
  }
  return { actualizadas: actualizadas, totalOjos: ojosItems.length, sellosPendientes };
}

export async function actualizarMetaActivoPorRevisar(claveOUri, patchMeta) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.leerActivoLocalPiro) return { success: false, error: 'IDB no disponible' };
  const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(claveOUri);
  if (!reg || !reg.blob) return { success: false, error: 'Registro no encontrado' };
  const meta = Object.assign({}, reg, patchMeta || {});
  delete meta.blob;
  return await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(reg.key, reg.blob, meta);
}

export async function descartarPiezaPorRevisar(claveOUri) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.borrarActivoLocalPiro) return false;
  return await GeokatuDB.PirobonianosService.borrarActivoLocalPiro(claveOUri);
}

export async function limpiarChromaPiezaPorRevisar(claveOUri) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService) return { success: false, error: 'Servicio IDB no disponible.' };
  const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(claveOUri);
  if (!reg || !reg.blob) return { success: false, error: 'Pieza no encontrada en IndexedDB.' };
  const url = URL.createObjectURL(reg.blob);
  const im = await new Promise(function(resolve, reject) {
    const i = new Image();
    i.onload = function() { URL.revokeObjectURL(url); resolve(i); };
    i.onerror = function() { URL.revokeObjectURL(url); reject(new Error('PNG invalido')); };
    i.src = url;
  });
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0);
  const id = ctx.getImageData(0, 0, w, h), d = id.data;
  const esVerde = function(idx) { return d[idx + 3] < 15 || (d[idx + 1] > 110 && (d[idx + 1] - Math.max(d[idx], d[idx + 2])) > 34); };
  const vis = new Uint8Array(w * h), q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const push = function(x, y) { const p = y * w + x; if (!vis[p] && esVerde(p * 4)) { vis[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (qh < qt) {
    const p = q[qh++], px = p % w, py = (p - px) / w;
    d[p * 4 + 3] = 0;
    if (px > 0) push(px - 1, py);
    if (px + 1 < w) push(px + 1, py);
    if (py > 0) push(px, py - 1);
    if (py + 1 < h) push(px, py + 1);
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, i = p * 4;
      if (d[i + 3] === 0) continue;
      if (vis[p - 1] || vis[p + 1] || vis[p - w] || vis[p + w]) {
        const rb = Math.max(d[i], d[i + 2]);
        if (d[i + 1] > rb + 16) {
          d[i + 1] = rb;
          if (d[i + 1] > 135 && (d[i + 1] - rb) > 48) d[i + 3] = Math.round(d[i + 3] * 0.35);
        }
      }
    }
  }
  ctx.putImageData(id, 0, 0);
  const blobLimpio = await new Promise(function(res) { cv.toBlob(res, 'image/png'); });
  cv.width = 1; cv.height = 1;
  if (!blobLimpio) return { success: false, error: 'Fallo al generar PNG limpio.' };
  const metaCopia = Object.assign({}, reg);
  delete metaCopia.blob;
  if (metaCopia.sha256 && !metaCopia.sha256_remoto) metaCopia.sha256_remoto = metaCopia.sha256;
  delete metaCopia.sha256;
  metaCopia.chroma_limpio = true;
  return await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(reg.key, blobLimpio, metaCopia);
}

export function claveBorradorCalibracion(proyectoId, personajeId, loteId) {
  return PREF_BORRADOR_CAL + normalizarSlugBuzon(proyectoId || 'pirobonianos') + '/' + normalizarSlugBuzon(personajeId || 'sin_per') + '/' + normalizarSlugBuzon(loteId || 'lote_base');
}

export async function leerBorradorCalibracion(proyectoId, personajeId, loteId) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.leerActivoLocalPiro) return null;
  const clave = claveBorradorCalibracion(proyectoId, personajeId, loteId);
  const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(clave);
  if (!reg || !reg.blob) return null;
  try {
    const txt = await reg.blob.text();
    return JSON.parse(txt);
  } catch (e) { return null; }
}

export async function guardarBorradorCalibracion(proyectoId, personajeId, loteId, datos) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.guardarActivoLocalPiro) {
    return { success: false, error: 'IndexedDB no disponible.' };
  }
  const clave = claveBorradorCalibracion(proyectoId, personajeId, loteId);
  const payload = Object.assign({}, datos || {}, {
    proyectoId: normalizarSlugBuzon(proyectoId || 'pirobonianos'),
    personajeId: String(personajeId || '').trim(),
    loteId: normalizarSlugBuzon(loteId || 'lote_base'),
    actualizado_en: new Date().toISOString()
  });
  const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
  return await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(clave, blob, {
    origen: 'borrador_calibracion',
    proyectoId: payload.proyectoId,
    personajeId: payload.personajeId,
    loteId: payload.loteId,
    mime: 'application/json'
  });
}

export async function borrarBorradorCalibracion(proyectoId, personajeId, loteId) {
  if (!GeokatuDB || !GeokatuDB.PirobonianosService || !GeokatuDB.PirobonianosService.borrarActivoLocalPiro) return false;
  return await GeokatuDB.PirobonianosService.borrarActivoLocalPiro(claveBorradorCalibracion(proyectoId, personajeId, loteId));
}

export function validarHashesBorradorCalibracion(borrador, loteMap) {
  if (!borrador || typeof borrador !== 'object') return { valido: true, cambiadas: [] };
  const guardados = (borrador.hashesPiezas && typeof borrador.hashesPiezas === 'object') ? borrador.hashesPiezas : {};
  const cambiadas = [];
  const actuales = loteMap || {};
  Object.keys(actuales).forEach(function(ran) {
    const it = actuales[ran];
    const hAct = String((it && it.sha256) || '').toLowerCase();
    const hPrev = String(guardados[ran] || '').toLowerCase();
    if (hPrev && hAct && hPrev !== hAct) cambiadas.push(ran);
  });
  return { valido: cambiadas.length === 0, cambiadas: cambiadas };
}

export async function archivarEntregaBuzon(item, estadoFinal) {
  if (!item || !estadoConfigBuzonDrive().configurado || !navigator.onLine) return { ok: false, omitido: true };
  const est = String(estadoFinal || 'archivado').trim().toLowerCase();
  return await llamarBuzonAppsScript({
    accion: 'actualizar_entrega',
    id: item.id_entrega || item.entrega_id || item.nombre_archivo,
    id_entrega: item.id_entrega || item.entrega_id || '',
    entrega_id: item.id_entrega || item.entrega_id || '',
    proyectoId: item.proyectoId || item.proyecto || '',
    personajeId: item.personajeId || '',
    entidad: item.entidad || '',
    loteId: item.loteId || 'lote_base',
    vista: item.vista || '',
    ranura: item.ranura || item.slot || '',
    slot: item.ranura || item.slot || '',
    nombre: item.nombre_archivo || '',
    sha256: item.sha256_remoto || item.sha256 || '',
    estado: est,
    dispositivo_id: obtenerDeviceIdBuzon()
  });
}

export async function subirReporteEdtADrive(nombreArchivo, contenidoTexto, meta) {
  if (!estadoConfigBuzonDrive().configurado) {
    throw new Error('Configura el Buzon Drive (URL /exec y TOKEN) antes de subir el reporte.');
  }
  const m = meta || {};
  return await llamarBuzonAppsScript({
    accion: 'guardar_reporte_edt',
    nombre: String(nombreArchivo || 'REPORTE_EDT.md').trim(),
    contenido: String(contenidoTexto || ''),
    proyectoId: normalizarSlugBuzon(m.proyectoId || 'pirobonianos'),
    proyectoNombre: String(m.proyectoNombre || ''),
    tableroId: String(m.tableroId || ''),
    tableroNombre: String(m.tableroNombre || ''),
    carpeta: String(m.carpeta || 'PIRO_REPORTES_EDT'),
    mime: 'text/markdown',
    dispositivo_id: obtenerDeviceIdBuzon()
  });
}

export function detenerPollingBuzonDrive() {
  if (_pollingTimer) { clearInterval(_pollingTimer); _pollingTimer = null; }
}

export function configurarPollingBuzonDrive(getProyectoFn, onHidratadoFn) {
  detenerPollingBuzonDrive();
  _ultimoCfgPolling = { getProyectoFn: getProyectoFn, onHidratadoFn: onHidratadoFn };
  const cfg = obtenerConfigBuzonDrive();
  const est = estadoConfigBuzonDrive();
  if (!est.configurado || !cfg.pollingActivo) return false;
  const ejecutarTick = async function() {
    if (document.visibilityState === 'hidden' || !navigator.onLine || _hidratandoAhora) return;
    const proy = typeof getProyectoFn === 'function' ? getProyectoFn() : null;
    if (!proy || !proy.id) return;
    try {
      const res = await hidratarDesdeBuzonDrive(proy, {});
      if (res && res.hidratadas && res.hidratadas.length > 0 && typeof onHidratadoFn === 'function') {
        onHidratadoFn(res);
      }
    } catch (ePol) {}
  };
  _pollingTimer = setInterval(ejecutarTick, cfg.pollingSeg * 1000);
  if (!_visListenerActivo && typeof document !== 'undefined') {
    _visListenerActivo = true;
    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible' && _ultimoCfgPolling && obtenerConfigBuzonDrive().pollingActivo) {
        configurarPollingBuzonDrive(_ultimoCfgPolling.getProyectoFn, _ultimoCfgPolling.onHidratadoFn);
      }
    });
  }
  return true;
}
