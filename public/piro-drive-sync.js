/**
 * PIRO Studio · Motor de Sincronizacion Asincrona con Google Drive API v3
 * 100% Offline-First, cero CDNs, scope exclusivo drive.file.
 * Arbol aislado: PIRO_Studio/Proyectos/<proyecto_id>/
 */
import GeokatuDB from './core-db.js';

export const DRIVE_SCOPE_FILE = 'https://www.googleapis.com/auth/drive.file';
const CLAVE_CFG_DRIVE = 'piro_drive_sync_cfg_v1';
const CLAVE_TOKEN_DRIVE = 'piro_drive_oauth_tok_v1';
const CLAVE_STATE_OAUTH = 'piro_drive_oauth_state_v1';
const API_DRIVE = 'https://www.googleapis.com/drive/v3';
const API_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

function slug(s, def) {
  const r = String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 42);
  return r || def || 'item';
}

function escapeQ(s) {
  return String(s || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function obtenerConfigDrive() {
  const def = { clientId: '', autoCheckAlAbrir: true, pausarTrasAncla: true, topeImagenes: 18, topeUsd: 3.0 };
  try {
    const raw = localStorage.getItem(CLAVE_CFG_DRIVE);
    if (raw) Object.assign(def, JSON.parse(raw));
  } catch (e) {}
  return def;
}

export function guardarConfigDrive(parcial) {
  const cfg = Object.assign(obtenerConfigDrive(), parcial || {});
  cfg.clientId = String(cfg.clientId || '').trim();
  cfg.topeImagenes = Math.max(1, Math.min(120, Number(cfg.topeImagenes) || 18));
  cfg.topeUsd = Math.max(0.1, Math.min(100, Number(cfg.topeUsd) || 3.0));
  cfg.pausarTrasAncla = Boolean(cfg.pausarTrasAncla);
  cfg.autoCheckAlAbrir = Boolean(cfg.autoCheckAlAbrir);
  try { localStorage.setItem(CLAVE_CFG_DRIVE, JSON.stringify(cfg)); } catch (e) {}
  return cfg;
}

function leerTokenGuardado() {
  try {
    const raw = localStorage.getItem(CLAVE_TOKEN_DRIVE);
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.accessToken) return null;
    return obj;
  } catch (e) { return null; }
}

function guardarTokenLocal(accessToken, expiresInSec, scope) {
  const ttl = Math.max(120, Number(expiresInSec) || 3500);
  const tok = {
    accessToken: String(accessToken || '').trim(),
    expiresAt: Date.now() + (ttl - 90) * 1000,
    scope: String(scope || DRIVE_SCOPE_FILE),
    updatedAt: Date.now()
  };
  try { localStorage.setItem(CLAVE_TOKEN_DRIVE, JSON.stringify(tok)); } catch (e) {}
  return tok;
}

export function desconectarDrive() {
  const tok = leerTokenGuardado();
  try { localStorage.removeItem(CLAVE_TOKEN_DRIVE); } catch (e) {}
  try { localStorage.removeItem(CLAVE_STATE_OAUTH); } catch (e) {}
  if (tok && tok.accessToken && navigator.onLine) {
    fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(tok.accessToken), { method: 'POST' }).catch(function() {});
  }
}

export function obtenerEstadoAuthDrive() {
  const cfg = obtenerConfigDrive();
  const tok = leerTokenGuardado();
  const ahora = Date.now();
  const vigente = Boolean(tok && tok.accessToken && tok.expiresAt > ahora);
  return {
    configurado: Boolean(cfg.clientId),
    conectado: vigente,
    expirado: Boolean(tok && tok.accessToken && tok.expiresAt <= ahora),
    minutosRestantes: vigente ? Math.max(0, Math.round((tok.expiresAt - ahora) / 60000)) : 0,
    clientId: cfg.clientId
  };
}

export function procesarCallbackOAuthDrive() {
  if (typeof window === 'undefined') return null;
  const hash = String(window.location.hash || '');
  if (hash.indexOf('access_token=') < 0 && hash.indexOf('error=') < 0) return null;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const accessToken = params.get('access_token');
  const expiresIn = params.get('expires_in');
  const scope = params.get('scope');
  const state = params.get('state');
  const err = params.get('error');
  const esperado = (function() { try { return localStorage.getItem(CLAVE_STATE_OAUTH) || ''; } catch (e) { return ''; } })();
  if (state && esperado && state !== esperado) return null;
  try { window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
  if (err) {
    if (window.opener && !window.opener.closed) {
      try { window.opener.postMessage({ tipo: 'PIRO_DRIVE_OAUTH_ERROR', error: err }, window.location.origin); } catch (eP) {}
      try { window.close(); } catch (eC) {}
    }
    return { ok: false, error: err };
  }
  if (!accessToken) return null;
  const tok = guardarTokenLocal(accessToken, expiresIn, scope);
  if (window.opener && !window.opener.closed) {
    try { window.opener.postMessage({ tipo: 'PIRO_DRIVE_OAUTH_TOKEN', token: tok }, window.location.origin); } catch (eP2) {}
    try { window.close(); } catch (eC2) {}
  }
  return { ok: true, token: tok };
}

export function iniciarOAuthDrive(opts) {
  const o = opts || {};
  const cfg = obtenerConfigDrive();
  const clientId = String(o.clientId || cfg.clientId || '').trim();
  if (!clientId) return Promise.reject(new Error('Configura primero tu OAuth Client ID de Google Cloud.'));
  if (!navigator.onLine) return Promise.reject(new Error('Sin conexion a internet para vincular Google Drive.'));
  const state = 'piro_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  try { localStorage.setItem(CLAVE_STATE_OAUTH, state); } catch (e) {}
  const redirectUri = window.location.origin + window.location.pathname;
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: DRIVE_SCOPE_FILE,
    include_granted_scopes: 'true',
    state: state
  });
  if (o.prompt) q.set('prompt', o.prompt);
  const authUrl = 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString();
  const popup = window.open(authUrl, 'piro_drive_oauth', 'width=500,height=640,menubar=no,toolbar=no,status=no');
  if (!popup) {
    window.location.href = authUrl;
    return Promise.reject(new Error('Redirigiendo para autorizar Google Drive...'));
  }
  const tsInicio = Date.now();
  return new Promise(function(resolve, reject) {
    let resuelto = false;
    const limpiar = function() {
      window.removeEventListener('message', onMsg);
      window.removeEventListener('storage', onStor);
      clearInterval(pollId);
      clearTimeout(toId);
    };
    const okFn = function(tok) {
      if (resuelto) return;
      resuelto = true; limpiar(); resolve(tok);
    };
    const errFn = function(msg) {
      if (resuelto) return;
      resuelto = true; limpiar(); reject(new Error(msg));
    };
    const onMsg = function(ev) {
      if (ev.origin !== window.location.origin || !ev.data) return;
      if (ev.data.tipo === 'PIRO_DRIVE_OAUTH_TOKEN' && ev.data.token && ev.data.token.accessToken) {
        guardarTokenLocal(ev.data.token.accessToken, Math.round((ev.data.token.expiresAt - Date.now()) / 1000) + 90, ev.data.token.scope);
        okFn(ev.data.token);
      } else if (ev.data.tipo === 'PIRO_DRIVE_OAUTH_ERROR') {
        errFn('Autorizacion rechazada: ' + (ev.data.error || 'cancelada'));
      }
    };
    const onStor = function(ev) {
      if (ev.key !== CLAVE_TOKEN_DRIVE) return;
      const t = leerTokenGuardado();
      if (t && t.updatedAt >= tsInicio && t.accessToken) okFn(t);
    };
    window.addEventListener('message', onMsg);
    window.addEventListener('storage', onStor);
    const pollId = setInterval(function() {
      const t = leerTokenGuardado();
      if (t && t.updatedAt >= tsInicio && t.accessToken) { okFn(t); return; }
      if (popup.closed) errFn('Ventana de autorizacion cerrada antes de completar el acceso.');
    }, 500);
    const toId = setTimeout(function() { errFn('Tiempo agotado esperando autorizacion de Google Drive.'); }, 180000);
  });
}

export async function asegurarTokenDrive(opts) {
  const o = opts || {};
  const tok = leerTokenGuardado();
  if (tok && tok.accessToken && tok.expiresAt > Date.now()) return tok.accessToken;
  if (o.soloSiVigente) return '';
  const cfg = obtenerConfigDrive();
  if (!cfg.clientId) throw new Error('Configura tu OAuth Client ID en el panel de Google Drive.');
  if (o.interactivo === false) {
    throw new Error('Tu sesion de Google Drive (1 hora) expiro. Pulsa "Vincular Google Drive" para renovar.');
  }
  const nuevo = await iniciarOAuthDrive({ clientId: cfg.clientId, prompt: o.prompt || '' });
  return nuevo.accessToken;
}

async function driveFetch(url, opts, retryAuth) {
  const token = await asegurarTokenDrive({ interactivo: retryAuth !== false });
  const headers = Object.assign({}, (opts && opts.headers) || {}, { Authorization: 'Bearer ' + token });
  const resp = await fetch(url, Object.assign({}, opts || {}, { headers: headers }));
  if (resp.status === 401 && retryAuth !== false) {
    try { localStorage.removeItem(CLAVE_TOKEN_DRIVE); } catch (e) {}
    const t2 = await asegurarTokenDrive({ interactivo: true, prompt: '' });
    const h2 = Object.assign({}, (opts && opts.headers) || {}, { Authorization: 'Bearer ' + t2 });
    const resp2 = await fetch(url, Object.assign({}, opts || {}, { headers: h2 }));
    if (!resp2.ok) throw new Error('Drive API ' + resp2.status + ': ' + (await resp2.text()).slice(0, 180));
    return resp2;
  }
  if (!resp.ok) throw new Error('Drive API ' + resp.status + ': ' + (await resp.text()).slice(0, 200));
  return resp;
}

async function buscarElementoEnCarpeta(nombre, parentId, mimeType) {
  let q = "name = '" + escapeQ(nombre) + "' and trashed = false";
  if (parentId) q += " and '" + escapeQ(parentId) + "' in parents";
  if (mimeType) q += " and mimeType = '" + escapeQ(mimeType) + "'";
  const url = API_DRIVE + '/files?q=' + encodeURIComponent(q) + '&fields=files(id,name,mimeType,size,md5Checksum,modifiedTime)&pageSize=5';
  const r = await driveFetch(url, { method: 'GET' });
  const data = await r.json();
  return (data && Array.isArray(data.files) && data.files[0]) ? data.files[0] : null;
}

async function asegurarCarpeta(nombre, parentId) {
  const ex = await buscarElementoEnCarpeta(nombre, parentId, 'application/vnd.google-apps.folder');
  if (ex && ex.id) return ex.id;
  const meta = { name: nombre, mimeType: 'application/vnd.google-apps.folder' };
  if (parentId) meta.parents = [parentId];
  const r = await driveFetch(API_DRIVE + '/files?fields=id,name', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(meta)
  });
  const created = await r.json();
  return created.id;
}

async function asegurarRutaCarpetas(baseId, segmentos) {
  let cur = baseId;
  for (let i = 0; i < segmentos.length; i++) {
    const seg = String(segmentos[i] || '').trim();
    if (!seg) continue;
    cur = await asegurarCarpeta(seg, cur);
  }
  return cur;
}

export async function asegurarArbolProyectoDrive(proyectoId) {
  const pid = slug(proyectoId, 'pirobonianos');
  const rootId = await asegurarCarpeta('PIRO_Studio', null);
  const proyectosId = await asegurarCarpeta('Proyectos', rootId);
  const proyDirId = await asegurarCarpeta(pid, proyectosId);
  const colaId = await asegurarCarpeta('Cola_Agente', proyDirId);
  const perRootId = await asegurarCarpeta('Personajes', proyDirId);
  const escRootId = await asegurarCarpeta('Escenarios', proyDirId);
  const epiRootId = await asegurarCarpeta('Episodios', proyDirId);
  return { rootId, proyectosId, proyDirId, colaId, perRootId, escRootId, epiRootId, proyectoId: pid };
}

async function asegurarPlaceholderArchivoDrive(proyDirId, rutaRelativa, mimeType) {
  const partes = String(rutaRelativa || '').split('/').filter(Boolean);
  const nombre = partes.pop();
  if (!nombre) throw new Error('Ruta relativa invalida: ' + rutaRelativa);
  const parentId = await asegurarRutaCarpetas(proyDirId, partes);
  const existente = await buscarElementoEnCarpeta(nombre, parentId, null);
  if (existente && existente.id) {
    return { id: existente.id, existente: true, size: Number(existente.size) || 0, md5Checksum: existente.md5Checksum || '' };
  }
  const r = await driveFetch(API_DRIVE + '/files?fields=id,name,size', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nombre, parents: [parentId], mimeType: mimeType || 'image/png' })
  });
  const cr = await r.json();
  return { id: cr.id, existente: false, size: 0, md5Checksum: '' };
}

async function subirOActualizarArchivoDrive(proyDirId, rutaRelativa, blobOCadena, mimeType, driveIdConocido) {
  const blob = (blobOCadena instanceof Blob)
    ? blobOCadena
    : new Blob([typeof blobOCadena === 'string' ? blobOCadena : JSON.stringify(blobOCadena, null, 2)], { type: mimeType || 'application/json' });
  const mime = mimeType || blob.type || 'application/octet-stream';
  let fileId = driveIdConocido || '';
  if (!fileId) {
    const partes = String(rutaRelativa || '').split('/').filter(Boolean);
    const nombre = partes.pop();
    const parentId = await asegurarRutaCarpetas(proyDirId, partes);
    const ex = await buscarElementoEnCarpeta(nombre, parentId, null);
    if (ex && ex.id) {
      fileId = ex.id;
    } else {
      const boundary = 'piro_mp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
      const metaJson = JSON.stringify({ name: nombre, parents: [parentId], mimeType: mime });
      const bodyBlob = new Blob([
        '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metaJson + '\r\n',
        '--' + boundary + '\r\nContent-Type: ' + mime + '\r\n\r\n',
        blob,
        '\r\n--' + boundary + '--'
      ]);
      const rPost = await driveFetch(API_UPLOAD + '/files?uploadType=multipart&fields=id,name,size,md5Checksum,modifiedTime', {
        method: 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: bodyBlob
      });
      return await rPost.json();
    }
  }
  const rPatch = await driveFetch(API_UPLOAD + '/files/' + encodeURIComponent(fileId) + '?uploadType=media&fields=id,name,size,md5Checksum,modifiedTime', {
    method: 'PATCH',
    headers: { 'Content-Type': mime },
    body: blob
  });
  return await rPatch.json();
}

async function leerJsonDesdeDrivePorRuta(proyDirId, rutaRelativa) {
  const partes = String(rutaRelativa || '').split('/').filter(Boolean);
  const nombre = partes.pop();
  let cur = proyDirId;
  for (let i = 0; i < partes.length; i++) {
    const f = await buscarElementoEnCarpeta(partes[i], cur, 'application/vnd.google-apps.folder');
    if (!f || !f.id) return null;
    cur = f.id;
  }
  const arch = await buscarElementoEnCarpeta(nombre, cur, null);
  if (!arch || !arch.id) return null;
  const r = await driveFetch(API_DRIVE + '/files/' + encodeURIComponent(arch.id) + '?alt=media', { method: 'GET' });
  const txt = await r.text();
  try { return { fileId: arch.id, meta: arch, data: JSON.parse(txt) }; } catch (e) { return null; }
}

async function obtenerMetaArchivoDrive(fileId) {
  if (!fileId) return null;
  try {
    const r = await driveFetch(API_DRIVE + '/files/' + encodeURIComponent(fileId) + '?fields=id,name,size,md5Checksum,modifiedTime,trashed', { method: 'GET' });
    return await r.json();
  } catch (e) { return null; }
}

async function descargarBlobArchivoDrive(fileId) {
  const r = await driveFetch(API_DRIVE + '/files/' + encodeURIComponent(fileId) + '?alt=media', { method: 'GET' });
  return await r.blob();
}

// =========================================================================
// LIMPIADOR CHROMA SEGURO (VERDE #00FF00 / MAGENTA #FF00FF · CERO DANO ROPA OSCURA)
// =========================================================================
function blobAImagenCanvas(blob) {
  return new Promise(function(resolve, reject) {
    const u = URL.createObjectURL(blob);
    const im = new Image();
    im.onload = function() {
      const cv = document.createElement('canvas');
      cv.width = im.naturalWidth || im.width;
      cv.height = im.naturalHeight || im.height;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0);
      URL.revokeObjectURL(u);
      resolve({ canvas: cv, ctx: ctx, w: cv.width, h: cv.height });
    };
    im.onerror = function() { URL.revokeObjectURL(u); reject(new Error('PNG invalido o corrupto')); };
    im.src = u;
  });
}

function canvasABlobPng(cv) {
  return new Promise(function(resolve, reject) {
    cv.toBlob(function(b) {
      if (b) resolve(b);
      else reject(new Error('No se pudo codificar PNG limpio'));
    }, 'image/png');
  });
}

function aplicarChromaFloodFillEnCtx(ctx, w, h, modoChroma, limpiarHuecosInternos) {
  const modo = String(modoChroma || 'ninguno').toLowerCase();
  if (modo !== 'verde' && modo !== 'magenta') return false;
  const id = ctx.getImageData(0, 0, w, h);
  const d = id.data;
  const esChroma = function(i) {
    const r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
    if (a < 15) return true;
    if (modo === 'magenta') return r > 110 && b > 110 && (Math.min(r, b) - g) > 34;
    return g > 110 && (g - Math.max(r, b)) > 34;
  };
  let bordeTransp = 0, bordeChroma = 0, bordeTot = 0;
  const muestrear = function(x, y) {
    const i = (y * w + x) * 4; bordeTot++;
    if (d[i + 3] < 20) bordeTransp++;
    else if (esChroma(i)) bordeChroma++;
  };
  const pxStep = Math.max(1, Math.floor(w / 40)), pyStep = Math.max(1, Math.floor(h / 40));
  for (let x = 0; x < w; x += pxStep) { muestrear(x, 0); muestrear(x, h - 1); }
  for (let y = 0; y < h; y += pyStep) { muestrear(0, y); muestrear(w - 1, y); }
  if (!limpiarHuecosInternos && bordeTot > 0 && bordeTransp > bordeTot * 0.7 && bordeChroma < bordeTot * 0.1) {
    return false;
  }
  const vis = new Uint8Array(w * h);
  const q = new Int32Array(w * h);
  let qh = 0, qt = 0;
  const push = function(x, y) {
    const p = y * w + x;
    if (!vis[p] && esChroma(p * 4)) { vis[p] = 1; q[qt++] = p; }
  };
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
  if (limpiarHuecosInternos) {
    for (let p = 0; p < w * h; p++) {
      const i = p * 4;
      if (d[i + 3] === 0) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const puro = modo === 'magenta'
        ? (r > 165 && b > 165 && (Math.min(r, b) - g) > 58)
        : (g > 165 && (g - Math.max(r, b)) > 58);
      if (puro) { d[i + 3] = 0; vis[p] = 1; }
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x, i = p * 4;
      if (d[i + 3] === 0) continue;
      if (vis[p - 1] || vis[p + 1] || vis[p - w] || vis[p + w]) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (modo === 'magenta') {
          const mn = Math.min(r, b);
          if (mn > g + 16) {
            if (r > g + 16) d[i] = Math.round((r + g) / 2);
            if (b > g + 16) d[i + 2] = Math.round((b + g) / 2);
            if (mn > 135 && (mn - g) > 48) d[i + 3] = Math.round(d[i + 3] * 0.35);
          }
        } else {
          const rb = Math.max(r, b);
          if (g > rb + 16) {
            d[i + 1] = rb;
            if (g > 135 && (g - rb) > 48) d[i + 3] = Math.round(d[i + 3] * 0.35);
          }
        }
      }
    }
  }
  ctx.putImageData(id, 0, 0);
  return true;
}

export async function limpiarChromaExternoSeguro(blob, modoChroma, limpiarHuecosInternos) {
  const modo = String(modoChroma || 'ninguno').toLowerCase();
  if (modo !== 'verde' && modo !== 'magenta') return { blob: blob, limpiado: false };
  const img = await blobAImagenCanvas(blob);
  try {
    const cambiado = aplicarChromaFloodFillEnCtx(img.ctx, img.w, img.h, modo, Boolean(limpiarHuecosInternos));
    if (!cambiado) return { blob: blob, limpiado: false };
    const outBlob = await canvasABlobPng(img.canvas);
    return { blob: outBlob, limpiado: true };
  } finally {
    img.canvas.width = 1; img.canvas.height = 1;
  }
}

function detectarBBoxCtx(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 28) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

function cajaDestinoBasicaPieza(per, tipoAnc, slotKey) {
  const sk = String(slotKey || '');
  let moldes = {};
  try {
    const raw = (per && per.pivotes && typeof per.pivotes === 'object') ? per.pivotes : (per && per.pivotes_json ? JSON.parse(per.pivotes_json) : null);
    if (raw && raw._moldes) moldes = raw._moldes;
  } catch (e) {}
  const mk = sk.indexOf('_frente') >= 0 ? 'cabeza_frente' : (sk.indexOf('_perfil') >= 0 ? 'cabeza_perfil' : (sk.indexOf('_espalda_3_4') >= 0 ? 'cabeza_espalda_3_4' : (sk.indexOf('_espalda') >= 0 ? 'cabeza_espalda' : 'cabeza_base')));
  const zMk = (moldes[mk] && moldes[mk].zonas) || (moldes.cabeza_base && moldes.cabeza_base.zonas) || {};
  const est = Math.max(90, Math.min(230, Number((per && per.encuesta_v2 && per.encuesta_v2.estatura_cm) || 175)));
  const altoFull = Math.round(1180 * (est / 175));
  if (sk.indexOf('maestro_') === 0) return { x: 180, y: 1480 - altoFull, w: 640, h: altoFull, bottomAlign: true };
  if (tipoAnc === 'cuerpo' || sk.indexOf('cuerpo_') === 0) {
    const zC = zMk.cuerpo && zMk.cuerpo.caja;
    return zC ? { x: zC.x, y: zC.y, w: Math.max(zC.w, 380), h: Math.max(300, 1480 - zC.y), bottomAlign: true } : { x: 200, y: 470, w: 600, h: 1010, bottomAlign: true };
  }
  if (tipoAnc === 'cabeza' || sk.indexOf('cabeza_') === 0) {
    const zCab = zMk.cabeza && zMk.cabeza.caja;
    return zCab ? Object.assign({}, zCab, { bottomAlign: true }) : { x: 355, y: 200, w: 290, h: 300, bottomAlign: true };
  }
  if (tipoAnc === 'ojos' || tipoAnc === 'ojos_frente' || sk.indexOf('ojos_') === 0) return (zMk.ojos && zMk.ojos.caja) || { x: 445, y: 315, w: 135, h: 68 };
  if (tipoAnc === 'cejas' || tipoAnc === 'cejas_frente' || sk.indexOf('cejas_') === 0) return (zMk.cejas && zMk.cejas.caja) || { x: 440, y: 285, w: 145, h: 42 };
  if (tipoAnc === 'boca' || sk.indexOf('boca_') === 0) return (zMk.boca && zMk.boca.caja) || { x: 455, y: 400, w: 96, h: 62 };
  if (tipoAnc === 'mano' || sk.indexOf('mano_') === 0) return (zMk.mano && zMk.mano.caja) || { x: 356, y: 926, w: 118, h: 124, topAlign: true };
  if (tipoAnc === 'brazo' || sk.indexOf('brazo') === 0) return (zMk.brazo && zMk.brazo.caja) || { x: 360, y: 535, w: 140, h: 420, topAlign: true };
  if (tipoAnc === 'pierna' || sk.indexOf('pierna_') === 0) return { x: 390, y: 900, w: 220, h: 580, bottomAlign: true };
  return { x: 200, y: 280, w: 600, h: 1180 };
}

async function recortarHojaPersonajeAIdb(proyectoId, per, blobHoja, metaHoja, fondoChroma, metaBase) {
  const gr = (metaHoja && metaHoja.grid) || { cols: 1, rows: 1, orden: 'lectura' };
  const cols = Math.max(1, Number(gr.cols) || 1);
  const rows = Math.max(1, Number(gr.rows) || 1);
  const piezasSpec = (metaHoja && Array.isArray(metaHoja.piezas)) ? metaHoja.piezas : [];
  if (cols * rows <= 1 || !piezasSpec.length) return [];
  const img = await blobAImagenCanvas(blobHoja);
  const resultados = [];
  try {
    aplicarChromaFloodFillEnCtx(img.ctx, img.w, img.h, fondoChroma, false);
    const cw = Math.floor(img.w / cols), ch = Math.floor(img.h / rows);
    for (let idx = 0; idx < piezasSpec.length; idx++) {
      const sp = piezasSpec[idx];
      const celIdx = (typeof sp.celda === 'number' && sp.celda >= 1 && sp.celda <= cols * rows) ? (sp.celda - 1) : idx;
      const r = Math.floor(celIdx / cols);
      let c = celIdx % cols;
      if (gr.orden === 'serpiente' && (r % 2 === 1)) c = cols - 1 - c;
      if (r >= rows) continue;
      const padX = cols > 1 ? Math.round(cw * 0.03) : 0;
      const padY = rows > 1 ? Math.round(ch * 0.03) : 0;
      const sx = c * cw + padX, sy = r * ch + padY;
      const sw = Math.max(8, cw - padX * 2), sh = Math.max(8, ch - padY * 2);
      const cvC = document.createElement('canvas'); cvC.width = sw; cvC.height = sh;
      const ctxC = cvC.getContext('2d', { willReadFrequently: true });
      ctxC.drawImage(img.canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const esFacial = /^(ojos|cejas|boca|mano)_/.test(String(sp.slot_key || ''));
      aplicarChromaFloodFillEnCtx(ctxC, sw, sh, fondoChroma, esFacial);
      const bb = detectarBBoxCtx(ctxC, sw, sh);
      if (!bb || bb.w < 5 || bb.h < 5) { cvC.width = 1; cvC.height = 1; continue; }
      const caja = cajaDestinoBasicaPieza(per, sp.tipo_anclaje, sp.slot_key);
      const cvOut = document.createElement('canvas'); cvOut.width = 1000; cvOut.height = 1600;
      const ctxO = cvOut.getContext('2d');
      const sc = Math.min(caja.w / bb.w, caja.h / bb.h);
      const dw = Math.round(bb.w * sc), dh = Math.round(bb.h * sc);
      const dx = Math.round(caja.x + (caja.w - dw) / 2);
      const dy = caja.topAlign ? Math.round(caja.y) : (caja.bottomAlign ? Math.round(caja.y + caja.h - dh) : Math.round(caja.y + (caja.h - dh) / 2));
      ctxO.drawImage(cvC, bb.x, bb.y, bb.w, bb.h, dx, dy, dw, dh);
      const pzBlob = await canvasABlobPng(cvOut);
      cvC.width = 1; cvC.height = 1;
      cvOut.width = 1; cvOut.height = 1;
      const sk = slug(sp.slot_key, 'pz_' + idx);
      const claveIdb = proyectoId + '/Personajes/' + per.id + '/piezas/' + sk + '.png';
      const saved = await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(claveIdb, pzBlob, Object.assign({}, metaBase, {
        slot_id: sk,
        entidad_tipo: 'personaje',
        entidad_id: per.id,
        mime: 'image/png'
      }));
      if (saved && saved.success) {
        resultados.push({ slot_key: sk, etiqueta: sp.etiqueta_ui || sk, zona_anclaje: sp.zona_anclaje || '', idbUrl: saved.idbUrl, sha256: saved.sha256 });
      }
    }
  } finally {
    img.canvas.width = 1; img.canvas.height = 1;
  }
  return resultados;
}

// =========================================================================
// CONTRATO ESTRICTO: Cola_Agente/orden_activa.json (schema_version 1.0)
// =========================================================================
export function construirOrdenAgente(proyecto, biblioteca, opts) {
  const o = opts || {};
  const cfg = obtenerConfigDrive();
  const proyId = slug(proyecto && proyecto.id, 'pirobonianos');
  const estiloGlobal = String((proyecto && proyecto.estilo_visual) || '2D animation style, clean black ink outlines, flat cel shading, no text.').trim();
  const soloFaltantes = o.soloFaltantes !== false;
  const incluirPersonajes = o.incluirPersonajes !== false;
  const incluirEscenarios = o.incluirEscenarios !== false;
  const incluirCrowd = Boolean(o.incluirCrowd);
  const incluirPlanos = o.incluirPlanos !== false;
  const topeImg = Math.max(1, Math.min(120, Number(o.tope_imagenes || cfg.topeImagenes) || 18));
  const topeUsd = Math.max(0.1, Math.min(100, Number(o.tope_usd || cfg.topeUsd) || 3.0));
  const pausarAncla = (typeof o.pausar_tras_ancla === 'boolean') ? o.pausar_tras_ancla : Boolean(cfg.pausarTrasAncla);
  const ahoraIso = new Date().toISOString();
  const tareas = [];

  const pushTarea = function(t) {
    if (tareas.length >= topeImg) return null;
    const item = {
      id_tarea: t.id_tarea,
      entidad_tipo: t.entidad_tipo,
      entidad_id: t.entidad_id,
      slot_id: t.slot_id,
      ruta_relativa: t.ruta_relativa,
      archivo_drive_id: t.archivo_drive_id || '',
      depende_de_tarea_id: t.depende_de_tarea_id || null,
      usar_como_referencia: Boolean(t.usar_como_referencia),
      aspecto: t.aspecto || '1:1',
      resolucion: t.resolucion || '1024x1024',
      fondo_chroma: t.fondo_chroma || 'ninguno',
      prompt: String(t.prompt || '').trim(),
      negativo: String(t.negativo || '3D render, realistic photo, text, watermark, grid lines, borders').trim(),
      estado: 'pendiente',
      intentos: 0,
      error_msg: '',
      actualizado_en: ahoraIso
    };
    if (t.meta_hoja) item.meta_hoja = t.meta_hoja;
    tareas.push(item);
    return item;
  };

  if (incluirPersonajes) {
    const pers = (biblioteca && Array.isArray(biblioteca.personajes)) ? biblioteca.personajes : [];
    pers.forEach(function(p) {
      if (!p || !p.id) return;
      if (o.personajeId && p.id !== o.personajeId) return;
      const pzs = p.piezas || {};
      const bp = p.blueprint_v2;
      const negPer = String((p.encuesta_v2 && p.encuesta_v2.restricciones_negativas) || '3D shading, gradients, text, grid lines, green spill');
      if (bp && Array.isArray(bp.lienzos) && bp.lienzos.length) {
        const anclaId = 't_per_' + p.id + '_01_' + slug(bp.lienzos[0].id_lienzo, 'turnaround_360');
        bp.lienzos.forEach(function(l, lIdx) {
          const piezasL = Array.isArray(l.piezas) ? l.piezas : [];
          const todasListas = piezasL.length > 0 && piezasL.every(function(sp) {
            const sk = slug(sp.slot_key, '');
            return Boolean(pzs[sk] && pzs[sk].url && String(pzs[sk].url).length > 4);
          });
          if (soloFaltantes && todasListas) return;
          const esAncla = lIdx === 0 || l.id_lienzo === 'turnaround_360' || l.id_lienzo === 'maestro_cuerpo';
          const gr = l.grid || { cols: 1, rows: 1, orden: 'lectura' };
          const cols = Number(gr.cols) || 1, rows = Number(gr.rows) || 1;
          const asp = (cols >= 4 && rows === 1) ? '16:9' : ((cols === 4 && rows === 3) ? '4:3' : '1:1');
          const res = asp === '16:9' ? '1536x1024' : '1024x1024';
          const idBase = slug(l.id_lienzo, 'hoja_' + (lIdx + 1));
          const tid = esAncla ? anclaId : ('t_per_' + p.id + '_' + String(lIdx + 1).padStart(2, '0') + '_' + idBase);
          const bibTxt = (esAncla || l.ref_mode === 'cuerpo') ? (bp.identidad_canonica_en || estiloGlobal) : (bp.estilo_visual_en || estiloGlobal);
          pushTarea({
            id_tarea: tid,
            entidad_tipo: 'personaje',
            entidad_id: p.id,
            slot_id: idBase,
            ruta_relativa: 'Personajes/' + p.id + '/piezas/' + String(lIdx + 1).padStart(2, '0') + '_' + idBase + '.png',
            depende_de_tarea_id: esAncla ? null : anclaId,
            usar_como_referencia: esAncla,
            aspecto: asp,
            resolucion: res,
            fondo_chroma: 'verde',
            prompt: bibTxt + ' ' + String(l.prompt_imagen_en || '') + ' Pure flat #00FF00 chroma green background, ZERO grid lines, ZERO text.',
            negativo: negPer,
            meta_hoja: { id_lienzo: l.id_lienzo, grid: gr, piezas: piezasL }
          });
        });
      } else {
        const yaTurn = Boolean(pzs.maestro_cuerpo && pzs.maestro_cuerpo.url);
        if (!soloFaltantes || !yaTurn) {
          const desc = [p.nombre, p.raza, p.contextura, p.pelaje, p.vestuario].filter(Boolean).join(', ');
          pushTarea({
            id_tarea: 't_per_' + p.id + '_01_turnaround_360',
            entidad_tipo: 'personaje',
            entidad_id: p.id,
            slot_id: 'turnaround_360',
            ruta_relativa: 'Personajes/' + p.id + '/piezas/01_turnaround_360.png',
            depende_de_tarea_id: null,
            usar_como_referencia: true,
            aspecto: '16:9',
            resolucion: '1536x1024',
            fondo_chroma: 'verde',
            prompt: estiloGlobal + ' 5-view full-body character turnaround (0 Front, 45 3/4 Right, 90 Profile Right, 135 Back 3/4, 180 Back) on pure flat #00FF00 chroma green. Character: ' + desc,
            negativo: negPer,
            meta_hoja: {
              id_lienzo: 'turnaround_360',
              grid: { cols: 5, rows: 1, orden: 'lectura' },
              piezas: [
                { celda: 1, slot_key: 'maestro_frente', etiqueta_ui: '0 Frente', tipo_anclaje: 'cuerpo' },
                { celda: 2, slot_key: 'maestro_cuerpo', etiqueta_ui: '45 3/4', tipo_anclaje: 'cuerpo' },
                { celda: 3, slot_key: 'maestro_perfil', etiqueta_ui: '90 Perfil', tipo_anclaje: 'cuerpo' },
                { celda: 4, slot_key: 'maestro_espalda_3_4', etiqueta_ui: '135 Esp 3/4', tipo_anclaje: 'cuerpo' },
                { celda: 5, slot_key: 'maestro_espalda', etiqueta_ui: '180 Espalda', tipo_anclaje: 'cuerpo' }
              ]
            }
          });
        }
      }
    });
  }

  if (incluirEscenarios) {
    const escs = (biblioteca && Array.isArray(biblioteca.escenarios)) ? biblioteca.escenarios : [];
    escs.forEach(function(e) {
      if (!e || !e.id) return;
      if (o.escenarioId && e.id !== o.escenarioId) return;
      const z1 = (e.zonas && e.zonas[0]) || {};
      const bpAmb = e.blueprint_amb;
      const bibAmb = (bpAmb && bpAmb.identidad_canonica_ambiente_en) || (estiloGlobal + ' Setting: ' + [e.nombre, e.iluminacion].filter(Boolean).join(', '));
      const anclaEscId = 't_esc_' + e.id + '_z2_medio';
      if (bpAmb && Array.isArray(bpAmb.capas) && bpAmb.capas.length) {
        const ordenCapas = bpAmb.capas.slice().sort(function(a, b) {
          return (a.tipo === 'fondo_z2' ? -1 : 0) - (b.tipo === 'fondo_z2' ? -1 : 0);
        });
        ordenCapas.forEach(function(c) {
          const yaOk = (c.tipo === 'fondo_z1' && z1.z1_lejano && z1.z1_lejano.url)
            || (c.tipo === 'fondo_z2' && ((z1.z2_medio && z1.z2_medio.url) || (z1.fondo && z1.fondo.url)))
            || (c.tipo === 'frente_z4' && ((z1.z4_frente && z1.z4_frente.url) || (z1.frente && z1.frente.url)))
            || (c.tipo === 'vivos_2x2' && Array.isArray(z1.elementos_vivos) && z1.elementos_vivos.length > 0)
            || (c.tipo === 'zona_02' && e.zonas && e.zonas[1] && ((e.zonas[1].z2_medio && e.zonas[1].z2_medio.url) || (e.zonas[1].fondo && e.zonas[1].fondo.url)));
          if (soloFaltantes && yaOk) return;
          const esZ2 = c.tipo === 'fondo_z2';
          const nomSlot = slug(c.id_capa || c.tipo, 'capa');
          pushTarea({
            id_tarea: esZ2 ? anclaEscId : ('t_esc_' + e.id + '_' + nomSlot),
            entidad_tipo: 'escenario',
            entidad_id: e.id,
            slot_id: c.tipo || nomSlot,
            ruta_relativa: 'Escenarios/' + e.id + '/capas/' + nomSlot + '.png',
            depende_de_tarea_id: esZ2 ? null : anclaEscId,
            usar_como_referencia: esZ2,
            aspecto: (e.encuesta_25d && String(e.encuesta_25d.formato_amb || '').indexOf('16:9') >= 0) ? '16:9' : '1:1',
            resolucion: (e.encuesta_25d && String(e.encuesta_25d.formato_amb || '').indexOf('16:9') >= 0) ? '1536x1024' : '1024x1024',
            fondo_chroma: c.chroma ? 'verde' : 'ninguno',
            prompt: bibAmb + ' ' + String(c.prompt_imagen_en || '') + (c.chroma ? ' Pure flat #00FF00 chroma green background.' : ' Full bleed background, ZERO characters, ZERO people.'),
            negativo: 'characters, people, animals, text, logos, watermarks'
          });
        });
      } else {
        const capasDef = [
          { slot: 'fondo_z2', arch: 'z2_medio.png', chroma: 'ninguno', ancla: true, ok: Boolean((z1.z2_medio && z1.z2_medio.url) || (z1.fondo && z1.fondo.url)), pr: 'Main midground interior/environment with clear floor space for 2 actors, ZERO characters.' },
          { slot: 'fondo_z1', arch: 'z1_fondo.png', chroma: 'ninguno', ancla: false, ok: Boolean(z1.z1_lejano && z1.z1_lejano.url), pr: 'Distant background horizon/sky/exterior seen behind midground, ZERO characters.' },
          { slot: 'frente_z4', arch: 'z4_frente.png', chroma: 'verde', ancla: false, ok: Boolean((z1.z4_frente && z1.z4_frente.url) || (z1.frente && z1.frente.url)), pr: 'Foreground framing props isolated at bottom on pure flat #00FF00 chroma green.' }
        ];
        capasDef.forEach(function(cd) {
          if (soloFaltantes && cd.ok) return;
          pushTarea({
            id_tarea: cd.ancla ? anclaEscId : ('t_esc_' + e.id + '_' + cd.slot),
            entidad_tipo: 'escenario',
            entidad_id: e.id,
            slot_id: cd.slot,
            ruta_relativa: 'Escenarios/' + e.id + '/capas/' + cd.arch,
            depende_de_tarea_id: cd.ancla ? null : anclaEscId,
            usar_como_referencia: cd.ancla,
            aspecto: '1:1',
            resolucion: '1024x1024',
            fondo_chroma: cd.chroma,
            prompt: bibAmb + ' ' + cd.pr,
            negativo: 'characters, people, text, logos'
          });
        });
      }
      if (incluirCrowd) {
        const cantCrowd = Math.max(1, Math.min(10, Number(o.cantidadCrowd) || 6));
        const actuales = Array.isArray(z1.crowd_sprites) ? z1.crowd_sprites : [];
        for (let ci = 1; ci <= cantCrowd; ci++) {
          if (soloFaltantes && actuales[ci - 1]) continue;
          const sid = 'crowd_' + String(ci).padStart(2, '0');
          pushTarea({
            id_tarea: 't_crowd_' + e.id + '_' + sid,
            entidad_tipo: 'crowd',
            entidad_id: e.id,
            slot_id: sid,
            ruta_relativa: 'Escenarios/' + e.id + '/capas/' + sid + '.png',
            depende_de_tarea_id: anclaEscId,
            usar_como_referencia: false,
            aspecto: '1:1',
            resolucion: '1024x1024',
            fondo_chroma: 'verde',
            prompt: estiloGlobal + ' Single distinct background extra bust/upper body (variant #' + ci + ' of ' + cantCrowd + ') for scene "' + (e.nombre || e.id) + '", seated/standing neutral posture, muted attire matching lighting (' + (e.iluminacion || 'neutral') + '), isolated centered on pure flat #00FF00 chroma green.',
            negativo: 'multiple people, text, logos, shadows on floor'
          });
        }
      }
    });
  }

  if (incluirPlanos) {
    const eps = (biblioteca && Array.isArray(biblioteca.guiones)) ? biblioteca.guiones : [];
    eps.forEach(function(ep) {
      if (!ep || !ep.id || !Array.isArray(ep.escenas)) return;
      if (o.episodioId && ep.id !== o.episodioId) return;
      const asp = ep.aspecto === '16:9' ? '16:9' : '9:16';
      const res = asp === '16:9' ? '1536x1024' : '1024x1536';
      ep.escenas.forEach(function(sc, idx) {
        if (!sc || sc.modo !== 'plano') return;
        if (soloFaltantes && sc.plano_url && String(sc.plano_url).length > 4) return;
        const num = String(idx + 1).padStart(2, '0');
        const per = (biblioteca.personajes || []).find(function(x) { return x.id === sc.actor; });
        const escObj = (biblioteca.escenarios || []).find(function(x) { return x.id === (sc.escenario || ep.escenario_id); });
        const pr = estiloGlobal + ' ' + (asp === '16:9' ? 'Horizontal 16:9 widescreen cinematic frame.' : 'Vertical 9:16 portrait cinematic frame.')
          + (per ? (' Character: ' + [per.nombre, per.raza, per.pelaje, per.vestuario].filter(Boolean).join(', ') + '.') : '')
          + (escObj ? (' Setting: ' + [escObj.nombre, escObj.iluminacion].filter(Boolean).join(', ') + '.') : '')
          + ' Action: ' + String(sc.prompt_plano || sc.texto || 'cinematic shot') + '.';
        pushTarea({
          id_tarea: 't_plano_' + ep.id + '_clip_' + num,
          entidad_tipo: 'plano',
          entidad_id: ep.id,
          slot_id: 'clip_' + num,
          ruta_relativa: 'Episodios/' + ep.id + '/planos/clip_' + num + '_plano.png',
          depende_de_tarea_id: null,
          usar_como_referencia: false,
          aspecto: asp,
          resolucion: res,
          fondo_chroma: 'ninguno',
          prompt: pr,
          negativo: 'text, subtitles, speech bubbles, watermark, 3D photo'
        });
      });
    });
  }

  return {
    schema_version: '1.0',
    proyecto_id: proyId,
    actualizado_en: ahoraIso,
    estilo_global: estiloGlobal,
    limites: {
      tope_imagenes: topeImg,
      tope_usd: topeUsd,
      pausar_tras_ancla: pausarAncla
    },
    tareas: tareas
  };
}

export async function exportarOrdenConPlaceholdersDrive(proyecto, biblioteca, opts, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  const orden = construirOrdenAgente(proyecto, biblioteca, opts);
  prog(5, 'Verificando arbol PIRO_Studio en Google Drive...');
  const arbol = await asegurarArbolProyectoDrive(orden.proyecto_id);
  const total = orden.tareas.length;
  for (let i = 0; i < total; i++) {
    const t = orden.tareas[i];
    prog(10 + Math.round(((i + 1) / Math.max(1, total)) * 72), 'Pre-creando placeholder ' + (i + 1) + '/' + total + ': ' + t.slot_id);
    const ph = await asegurarPlaceholderArchivoDrive(arbol.proyDirId, t.ruta_relativa, 'image/png');
    t.archivo_drive_id = ph.id;
    if (ph.existente && ph.size > 0) {
      t.estado = 'listo';
    }
  }
  prog(86, 'Subiendo metadata JSON de entidades...');
  const persUsados = new Set(orden.tareas.filter(function(x) { return x.entidad_tipo === 'personaje'; }).map(function(x) { return x.entidad_id; }));
  for (const pid of persUsados) {
    const per = (biblioteca.personajes || []).find(function(x) { return x.id === pid; });
    if (per) await subirOActualizarArchivoDrive(arbol.proyDirId, 'Personajes/' + pid + '/rig.json', per, 'application/json');
  }
  const escsUsados = new Set(orden.tareas.filter(function(x) { return x.entidad_tipo === 'escenario' || x.entidad_tipo === 'crowd'; }).map(function(x) { return x.entidad_id; }));
  for (const eid of escsUsados) {
    const escO = (biblioteca.escenarios || []).find(function(x) { return x.id === eid; });
    if (escO) await subirOActualizarArchivoDrive(arbol.proyDirId, 'Escenarios/' + eid + '/escenario.json', escO, 'application/json');
  }
  const epsUsados = new Set(orden.tareas.filter(function(x) { return x.entidad_tipo === 'plano'; }).map(function(x) { return x.entidad_id; }));
  for (const gid of epsUsados) {
    const epO = (biblioteca.guiones || []).find(function(x) { return x.id === gid; });
    if (epO) await subirOActualizarArchivoDrive(arbol.proyDirId, 'Episodios/' + gid + '/guion.json', epO, 'application/json');
  }
  prog(94, 'Escribiendo Cola_Agente/orden_activa.json...');
  const resOrd = await subirOActualizarArchivoDrive(arbol.proyDirId, 'Cola_Agente/orden_activa.json', orden, 'application/json');
  const exLog = await leerJsonDesdeDrivePorRuta(arbol.proyDirId, 'Cola_Agente/log_agente.json');
  if (!exLog) {
    await subirOActualizarArchivoDrive(arbol.proyDirId, 'Cola_Agente/log_agente.json', {
      schema_version: '1.0',
      proyecto_id: orden.proyecto_id,
      creado_en: orden.actualizado_en,
      gasto_usd_acumulado: 0,
      imagenes_generadas: 0,
      eventos: []
    }, 'application/json');
  }
  prog(100, 'Orden exportada: ' + total + ' tarea(s) con placeholders listos.');
  return { orden: orden, ordenDriveId: resOrd.id, proyectoDriveId: arbol.proyDirId, totalTareas: total };
}

export async function leerOrdenActivaDrive(proyectoId) {
  const arbol = await asegurarArbolProyectoDrive(proyectoId);
  const res = await leerJsonDesdeDrivePorRuta(arbol.proyDirId, 'Cola_Agente/orden_activa.json');
  return res ? { arbol: arbol, fileId: res.fileId, orden: res.data } : { arbol: arbol, fileId: '', orden: null };
}

async function leerManifestDrive(proyDirId, proyectoId) {
  const res = await leerJsonDesdeDrivePorRuta(proyDirId, '_manifest.json');
  if (res && res.data && typeof res.data === 'object') {
    if (!res.data.archivos) res.data.archivos = {};
    if (!res.data.importados_agente) res.data.importados_agente = {};
    return { fileId: res.fileId, data: res.data };
  }
  return {
    fileId: '',
    data: { schema_version: '1.0', proyecto_id: proyectoId, actualizado_en: new Date().toISOString(), archivos: {}, importados_agente: {} }
  };
}

export async function inspeccionarEntregasAgenteDrive(proyecto, biblioteca) {
  const pid = slug(proyecto && proyecto.id, 'pirobonianos');
  const { arbol, fileId, orden } = await leerOrdenActivaDrive(pid);
  if (!orden || !Array.isArray(orden.tareas)) {
    return { existeOrden: false, listas: [], pendientes: 0, errores: 0, aprobadas: 0, proyectoDriveId: arbol.proyDirId };
  }
  const manWrap = await leerManifestDrive(arbol.proyDirId, pid);
  const impMap = manWrap.data.importados_agente || {};
  const listas = [];
  let pendientes = 0, errores = 0, aprobadas = 0;
  for (let i = 0; i < orden.tareas.length; i++) {
    const t = orden.tareas[i];
    if (!t) continue;
    if (t.estado === 'aprobado') { aprobadas++; continue; }
    if (t.estado === 'error') { errores++; continue; }
    if (t.estado !== 'listo') { pendientes++; continue; }
    let meta = null;
    if (t.archivo_drive_id) meta = await obtenerMetaArchivoDrive(t.archivo_drive_id);
    if (!meta || meta.trashed) {
      const partes = String(t.ruta_relativa || '').split('/').filter(Boolean);
      const nom = partes.pop();
      let cur = arbol.proyDirId;
      for (let k = 0; k < partes.length && cur; k++) {
        const fd = await buscarElementoEnCarpeta(partes[k], cur, 'application/vnd.google-apps.folder');
        cur = fd ? fd.id : '';
      }
      if (cur && nom) meta = await buscarElementoEnCarpeta(nom, cur, null);
    }
    const bytes = Number(meta && meta.size) || 0;
    if (!meta || !meta.id || bytes <= 0) continue;
    const prevImp = impMap[t.id_tarea];
    const firma = meta.md5Checksum || (meta.modifiedTime + ':' + bytes);
    if (prevImp && prevImp.firma === firma) continue;
    listas.push({ tarea: t, driveId: meta.id, bytes: bytes, firma: firma, modifiedTime: meta.modifiedTime || '' });
  }
  return {
    existeOrden: true,
    ordenFileId: fileId,
    orden: orden,
    arbol: arbol,
    manifestWrap: manWrap,
    listas: listas,
    pendientes: pendientes,
    errores: errores,
    aprobadas: aprobadas
  };
}

function asignarActivoABiblioteca(biblioteca, proyectoId, tarea, idbUrl, sha256, piezasCortadas) {
  const ahora = Date.now();
  const sello = {
    url: idbUrl,
    soloLocal: true,
    pendiente_revision: true,
    origen_agente: true,
    tarea_id: tarea.id_tarea,
    drive_file_id: tarea.archivo_drive_id || '',
    sha256: sha256,
    updatedAt: ahora,
    assetRevision: ahora
  };
  if (tarea.entidad_tipo === 'personaje') {
    const per = (biblioteca.personajes || []).find(function(x) { return x.id === tarea.entidad_id; });
    if (!per) return false;
    if (!per.piezas) per.piezas = {};
    if (Array.isArray(piezasCortadas) && piezasCortadas.length > 0) {
      piezasCortadas.forEach(function(pc) {
        const prev = (per.piezas[pc.slot_key] && typeof per.piezas[pc.slot_key] === 'object') ? per.piezas[pc.slot_key] : {};
        per.piezas[pc.slot_key] = Object.assign({}, prev, sello, {
          url: pc.idbUrl,
          sha256: pc.sha256,
          etiqueta: pc.etiqueta || prev.etiqueta || pc.slot_key,
          hoja_origen_uri: idbUrl
        });
        if (pc.zona_anclaje) per.piezas[pc.slot_key].zona_anclaje = pc.zona_anclaje;
      });
    } else {
      const sk = slug(tarea.slot_id, 'pieza');
      const prevS = (per.piezas[sk] && typeof per.piezas[sk] === 'object') ? per.piezas[sk] : {};
      per.piezas[sk] = Object.assign({}, prevS, sello, { etiqueta: prevS.etiqueta || sk });
    }
    return true;
  }
  if (tarea.entidad_tipo === 'escenario' || tarea.entidad_tipo === 'crowd') {
    const esc = (biblioteca.escenarios || []).find(function(x) { return x.id === tarea.entidad_id; });
    if (!esc) return false;
    if (!Array.isArray(esc.zonas) || !esc.zonas.length) esc.zonas = [{ id: 'zona_01', nombre: 'Principal', elementos_vivos: [] }];
    const z1 = esc.zonas[0];
    if (tarea.entidad_tipo === 'crowd') {
      if (!Array.isArray(z1.crowd_sprites)) z1.crowd_sprites = [];
      const exIdx = z1.crowd_sprites.findIndex(function(x) { return (typeof x === 'object' && x && x.slot_id === tarea.slot_id) || x === idbUrl; });
      const regC = Object.assign({ slot_id: tarea.slot_id }, sello);
      if (exIdx >= 0) z1.crowd_sprites[exIdx] = regC; else z1.crowd_sprites.push(regC);
      return true;
    }
    const s = String(tarea.slot_id || '').toLowerCase();
    if (s === 'fondo_z1' || s === 'z1_lejano' || s === 'z1_fondo') z1.z1_lejano = sello;
    else if (s === 'frente_z4' || s === 'z4_frente') { z1.z4_frente = sello; z1.frente = sello; }
    else if (s === 'zona_02' || s === 'subzona_02') {
      let z2 = esc.zonas.find(function(z) { return z.id === 'zona_02'; });
      if (!z2) { z2 = { id: 'zona_02', nombre: 'Sub-escena 2', elementos_vivos: [] }; esc.zonas.push(z2); }
      z2.z2_medio = sello; z2.fondo = sello;
    } else {
      z1.z2_medio = sello; z1.fondo = sello;
    }
    return true;
  }
  if (tarea.entidad_tipo === 'plano') {
    const ep = (biblioteca.guiones || []).find(function(x) { return x.id === tarea.entidad_id; });
    if (!ep || !Array.isArray(ep.escenas)) return false;
    const m = String(tarea.slot_id || '').match(/(\d+)/);
    const idx = m ? (parseInt(m[1], 10) - 1) : -1;
    if (idx < 0 || !ep.escenas[idx]) return false;
    ep.escenas[idx].plano_url = idbUrl;
    ep.escenas[idx].modo = 'plano';
    ep.escenas[idx].plano_pendiente_revision = true;
    ep.escenas[idx].plano_origen_agente = true;
    ep.escenas[idx].plano_sha256 = sha256;
    return true;
  }
  return false;
}

export async function absorberEntregasAgenteDrive(proyecto, biblioteca, inspeccion, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  const pid = slug(proyecto && proyecto.id, 'pirobonianos');
  const insp = (inspeccion && Array.isArray(inspeccion.listas)) ? inspeccion : await inspeccionarEntregasAgenteDrive(proyecto, biblioteca);
  const listas = insp.listas || [];
  if (!listas.length) return { absorbidas: 0, piezas: 0, errores: [] };
  const manWrap = insp.manifestWrap || await leerManifestDrive(insp.arbol.proyDirId, pid);
  const errores = [];
  let absorbidas = 0, piezasTot = 0;

  for (let i = 0; i < listas.length; i++) {
    const it = listas[i];
    const t = it.tarea;
    prog(5 + Math.round(((i + 1) / listas.length) * 85), 'Absorbiendo ' + (i + 1) + '/' + listas.length + ': ' + t.slot_id);
    try {
      const rawBlob = await descargarBlobArchivoDrive(it.driveId);
      const modoChroma = String(t.fondo_chroma || 'ninguno').toLowerCase();
      let blobFinal = rawBlob;
      let piezasCortadas = [];
      const esHojaGrilla = Boolean(t.entidad_tipo === 'personaje' && t.meta_hoja && t.meta_hoja.grid && ((Number(t.meta_hoja.grid.cols) || 1) * (Number(t.meta_hoja.grid.rows) || 1) > 1));
      if (!esHojaGrilla && modoChroma !== 'ninguno') {
        const resCh = await limpiarChromaExternoSeguro(rawBlob, modoChroma, false);
        blobFinal = resCh.blob;
      }
      const claveRuta = pid + '/' + String(t.ruta_relativa || '').replace(/^\/+/, '');
      const saved = await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(claveRuta, blobFinal, {
        origen: 'drive_agente',
        tarea_id: t.id_tarea,
        drive_file_id: it.driveId,
        slot_id: t.slot_id,
        entidad_tipo: t.entidad_tipo,
        entidad_id: t.entidad_id,
        mime: 'image/png'
      });
      if (!saved || !saved.success) throw new Error((saved && saved.error) || 'Fallo IndexedDB');
      if (esHojaGrilla) {
        const perObj = (biblioteca.personajes || []).find(function(x) { return x.id === t.entidad_id; });
        if (perObj) {
          piezasCortadas = await recortarHojaPersonajeAIdb(pid, perObj, rawBlob, t.meta_hoja, modoChroma, {
            origen: 'drive_agente',
            tarea_id: t.id_tarea,
            drive_file_id: it.driveId
          });
          piezasTot += piezasCortadas.length;
        }
      } else {
        piezasTot++;
      }
      t.archivo_drive_id = it.driveId;
      asignarActivoABiblioteca(biblioteca, pid, t, saved.idbUrl, saved.sha256, piezasCortadas);
      manWrap.data.importados_agente[t.id_tarea] = {
        drive_id: it.driveId,
        firma: it.firma,
        sha256: saved.sha256,
        ruta_relativa: t.ruta_relativa,
        importado_en: new Date().toISOString()
      };
      absorbidas++;
    } catch (err) {
      errores.push(t.slot_id + ': ' + err.message);
    }
  }
  manWrap.data.actualizado_en = new Date().toISOString();
  prog(95, 'Actualizando _manifest.json en Drive...');
  await subirOActualizarArchivoDrive(insp.arbol.proyDirId, '_manifest.json', manWrap.data, 'application/json', manWrap.fileId);
  prog(100, 'Listo: ' + absorbidas + ' entrega(s) aplicadas (' + piezasTot + ' activo(s) en IndexedDB).');
  return { absorbidas: absorbidas, piezas: piezasTot, errores: errores };
}

export async function importarArchivosLocalesAgente(proyecto, biblioteca, fileList, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  const pid = slug(proyecto && proyecto.id, 'pirobonianos');
  const archivos = Array.from(fileList || []).filter(function(f) { return f && /^image\//i.test(f.type || '') || /\.png$/i.test(f.name || ''); });
  if (!archivos.length) return { importados: 0, sinCoincidencia: [] };
  const ordenVirtual = construirOrdenAgente(proyecto, biblioteca, { soloFaltantes: false, incluirCrowd: true, tope_imagenes: 120 });
  const porNombre = new Map();
  ordenVirtual.tareas.forEach(function(t) {
    const base = String(t.ruta_relativa || '').split('/').pop().toLowerCase();
    if (base) porNombre.set(base, t);
  });
  let importados = 0;
  const sinCoincidencia = [];
  for (let i = 0; i < archivos.length; i++) {
    const f = archivos[i];
    const nomL = String(f.name || '').toLowerCase();
    prog(Math.round(((i + 1) / archivos.length) * 95), 'Procesando local: ' + f.name);
    const t = porNombre.get(nomL);
    if (!t) { sinCoincidencia.push(f.name); continue; }
    const modoChroma = String(t.fondo_chroma || 'ninguno').toLowerCase();
    const esHojaGrilla = Boolean(t.entidad_tipo === 'personaje' && t.meta_hoja && t.meta_hoja.grid && ((Number(t.meta_hoja.grid.cols) || 1) * (Number(t.meta_hoja.grid.rows) || 1) > 1));
    let blobFinal = f;
    let piezasCortadas = [];
    if (!esHojaGrilla && modoChroma !== 'ninguno') {
      const resCh = await limpiarChromaExternoSeguro(f, modoChroma, false);
      blobFinal = resCh.blob;
    }
    const claveRuta = pid + '/' + String(t.ruta_relativa || '').replace(/^\/+/, '');
    const saved = await GeokatuDB.PirobonianosService.guardarActivoLocalPiro(claveRuta, blobFinal, {
      origen: 'import_local',
      tarea_id: t.id_tarea,
      slot_id: t.slot_id,
      entidad_tipo: t.entidad_tipo,
      entidad_id: t.entidad_id,
      mime: 'image/png'
    });
    if (saved && saved.success) {
      if (esHojaGrilla) {
        const perObj = (biblioteca.personajes || []).find(function(x) { return x.id === t.entidad_id; });
        if (perObj) piezasCortadas = await recortarHojaPersonajeAIdb(pid, perObj, f, t.meta_hoja, modoChroma, { origen: 'import_local', tarea_id: t.id_tarea });
      }
      asignarActivoABiblioteca(biblioteca, pid, t, saved.idbUrl, saved.sha256, piezasCortadas);
      importados++;
    }
  }
  prog(100, 'Importados ' + importados + ' archivo(s) locales.');
  return { importados: importados, sinCoincidencia: sinCoincidencia };
}

// =========================================================================
// COPIA DE SEGURIDAD DIFERENCIAL CON SHA-256 (_manifest.json · PATCH IN-PLACE)
// =========================================================================
export async function planificarCopiaDiferencialDrive(proyecto, biblioteca) {
  const pid = slug(proyecto && proyecto.id, 'pirobonianos');
  const arbol = await asegurarArbolProyectoDrive(pid);
  const manWrap = await leerManifestDrive(arbol.proyDirId, pid);
  const remotos = manWrap.data.archivos || {};
  const candidatos = [];

  const addJson = async function(rutaRel, obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const sha = await GeokatuDB.PirobonianosService.obtenerHashSha256Blob(blob);
    candidatos.push({ ruta: rutaRel, blob: blob, mime: 'application/json', sha256: sha, bytes: blob.size });
  };
  for (const p of (biblioteca.personajes || [])) {
    if (p && p.id) await addJson('Personajes/' + p.id + '/rig.json', p);
  }
  for (const e of (biblioteca.escenarios || [])) {
    if (e && e.id) await addJson('Escenarios/' + e.id + '/escenario.json', e);
  }
  for (const g of (biblioteca.guiones || [])) {
    if (g && g.id) await addJson('Episodios/' + g.id + '/guion.json', g);
  }
  const locales = await GeokatuDB.PirobonianosService.listarActivosLocalesPiro(pid + '/', true);
  for (let i = 0; i < locales.length; i++) {
    const loc = locales[i];
    if (!loc || !loc.blob) continue;
    const rutaRel = String(loc.key || '').slice(pid.length + 1);
    if (!rutaRel) continue;
    const sha = loc.sha256 || await GeokatuDB.PirobonianosService.obtenerHashSha256Blob(loc.blob);
    candidatos.push({ ruta: rutaRel, blob: loc.blob, mime: loc.mime || loc.blob.type || 'image/png', sha256: sha, bytes: Number(loc.blob.size) || 0 });
  }

  const nuevos = [], modificados = [], omitidos = [];
  let bytesSubir = 0;
  candidatos.forEach(function(c) {
    const prev = remotos[c.ruta];
    if (!prev || !prev.drive_id) { nuevos.push(c); bytesSubir += c.bytes; }
    else if (prev.sha256 !== c.sha256) { c.driveId = prev.drive_id; modificados.push(c); bytesSubir += c.bytes; }
    else { omitidos.push(c); }
  });
  return {
    proyectoId: pid,
    arbol: arbol,
    manifestWrap: manWrap,
    nuevos: nuevos,
    modificados: modificados,
    omitidos: omitidos,
    bytesSubir: bytesSubir
  };
}

export async function ejecutarCopiaDiferencialDrive(plan, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  if (!plan || !plan.arbol) throw new Error('Plan de copia diferencial invalido.');
  const cola = (plan.nuevos || []).concat(plan.modificados || []);
  const manWrap = plan.manifestWrap;
  let subidos = 0;
  for (let i = 0; i < cola.length; i++) {
    const c = cola[i];
    prog(Math.round(((i + 1) / Math.max(1, cola.length)) * 92), 'Subiendo ' + (i + 1) + '/' + cola.length + ': ' + c.ruta);
    const res = await subirOActualizarArchivoDrive(plan.arbol.proyDirId, c.ruta, c.blob, c.mime, c.driveId || '');
    manWrap.data.archivos[c.ruta] = {
      drive_id: res.id,
      sha256: c.sha256,
      bytes: c.bytes,
      updatedAt: new Date().toISOString()
    };
    subidos++;
  }
  manWrap.data.actualizado_en = new Date().toISOString();
  prog(96, 'Sellando _manifest.json...');
  await subirOActualizarArchivoDrive(plan.arbol.proyDirId, '_manifest.json', manWrap.data, 'application/json', manWrap.fileId);
  prog(100, 'Copia diferencial lista: ' + subidos + ' archivo(s) transferidos, ' + (plan.omitidos || []).length + ' sin cambios.');
  return { subidos: subidos, omitidos: (plan.omitidos || []).length };
}

// =========================================================================
// PUBLICACION SELECTIVA A FIREBASE STORAGE (ACTIVOS VALIDADO / LOCALES)
// =========================================================================
export async function publicarActivosLocalesAFirebase(proyecto, biblioteca, opts, onProg) {
  const prog = typeof onProg === 'function' ? onProg : function() {};
  const o = opts || {};
  const soloAprobados = o.soloAprobados === true;
  const bucket = (proyecto && proyecto.storageDir) || ('bib_' + slug(proyecto && proyecto.id, 'pirobonianos'));
  const tareasSubir = [];

  (biblioteca.personajes || []).forEach(function(p) {
    if (!p || !p.piezas) return;
    Object.keys(p.piezas).forEach(function(sk) {
      const pz = p.piezas[sk];
      if (!pz || typeof pz.url !== 'string' || pz.url.indexOf('piro-idb://') !== 0) return;
      if (soloAprobados && pz.pendiente_revision) return;
      tareasSubir.push({
        idbUrl: pz.url,
        rutaStorage: 'personajes/' + p.id + '/' + sk + '.png',
        nombre: sk + '.png',
        aplicar: function(urlHttps, rutaSt) {
          pz.url = urlHttps;
          pz.rutaStorage = rutaSt;
          pz.soloLocal = false;
          delete pz.pendiente_revision;
          pz.updatedAt = Date.now();
          pz.assetRevision = pz.updatedAt;
        }
      });
    });
  });

  (biblioteca.escenarios || []).forEach(function(e) {
    if (!e || !Array.isArray(e.zonas)) return;
    e.zonas.forEach(function(z) {
      ['z1_lejano', 'z2_medio', 'fondo', 'z4_frente', 'frente'].forEach(function(k) {
        const obj = z && z[k];
        if (!obj || typeof obj.url !== 'string' || obj.url.indexOf('piro-idb://') !== 0) return;
        if (soloAprobados && obj.pendiente_revision) return;
        tareasSubir.push({
          idbUrl: obj.url,
          rutaStorage: 'escenarios/' + e.id + '/' + z.id + '_' + k + '.png',
          nombre: z.id + '_' + k + '.png',
          aplicar: function(urlHttps) {
            obj.url = urlHttps;
            obj.soloLocal = false;
            delete obj.pendiente_revision;
          }
        });
      });
      if (Array.isArray(z && z.crowd_sprites)) {
        z.crowd_sprites.forEach(function(cs, idx) {
          const u = typeof cs === 'string' ? cs : (cs && cs.url);
          if (!u || u.indexOf('piro-idb://') !== 0) return;
          if (soloAprobados && cs && cs.pendiente_revision) return;
          tareasSubir.push({
            idbUrl: u,
            rutaStorage: 'escenarios/' + e.id + '/crowd_' + String(idx + 1).padStart(2, '0') + '.png',
            nombre: 'crowd_' + (idx + 1) + '.png',
            aplicar: function(urlHttps) {
              if (typeof cs === 'object' && cs) { cs.url = urlHttps; cs.soloLocal = false; delete cs.pendiente_revision; }
              else z.crowd_sprites[idx] = urlHttps;
            }
          });
        });
      }
    });
  });

  (biblioteca.guiones || []).forEach(function(g) {
    if (!g || !Array.isArray(g.escenas)) return;
    g.escenas.forEach(function(sc, idx) {
      if (!sc || typeof sc.plano_url !== 'string' || sc.plano_url.indexOf('piro-idb://') !== 0) return;
      if (soloAprobados && sc.plano_pendiente_revision) return;
      tareasSubir.push({
        idbUrl: sc.plano_url,
        rutaStorage: 'episodios/' + g.id + '/plano_' + String(idx + 1).padStart(2, '0') + '.png',
        nombre: 'plano_' + (idx + 1) + '.png',
        aplicar: function(urlHttps, rutaSt) {
          sc.plano_url = urlHttps;
          sc.plano_storage = rutaSt;
          delete sc.plano_pendiente_revision;
        }
      });
    });
  });

  if (!tareasSubir.length) return { publicados: 0, errores: [] };
  let publicados = 0;
  const errores = [];
  for (let i = 0; i < tareasSubir.length; i++) {
    const ts = tareasSubir[i];
    prog(Math.round(((i + 1) / tareasSubir.length) * 95), 'Publicando ' + (i + 1) + '/' + tareasSubir.length + ': ' + ts.nombre);
    try {
      const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(ts.idbUrl);
      if (!reg || !reg.blob) throw new Error('Blob local ausente');
      const fileObj = new File([reg.blob], ts.nombre, { type: reg.mime || 'image/png' });
      const up = await GeokatuDB.PirobonianosService.subirActivoPirobonianos(bucket, ts.rutaStorage, fileObj);
      if (!up || !up.success || !up.url) throw new Error((up && up.error) || 'Error subiendo a Storage');
      ts.aplicar(up.url, up.rutaStorage);
      publicados++;
    } catch (err) {
      errores.push(ts.nombre + ': ' + err.message);
    }
  }
  prog(100, 'Publicados ' + publicados + ' activo(s) en Firebase Storage.');
  return { publicados: publicados, errores: errores };
}
