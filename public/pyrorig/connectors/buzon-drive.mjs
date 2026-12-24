// PYRORIG v70 · Conector Buzón Drive conectado a Cloud Functions de EDT (/edt-api/cuenta/sync · drive61/drive62)
import { llamarEdtSync } from './nube.mjs';
import { detectarFondoVerde, limpiarChromaVerde } from '../factory/chroma.mjs';

const CLAVE_PROY = 'piro_buzon_edt_proj_v2';

export function obtenerProyectoEdtGuardado(obraId = '') {
  try {
    const raw = localStorage.getItem(CLAVE_PROY);
    const map = raw ? JSON.parse(raw) : {};
    return String(map[obraId || '_default'] || map._default || '').trim();
  } catch {
    return '';
  }
}

export function guardarProyectoEdt(obraId = '', projectId = '') {
  try {
    const raw = localStorage.getItem(CLAVE_PROY);
    const map = raw ? JSON.parse(raw) : {};
    const pid = String(projectId || '').trim();
    if (obraId) map[obraId] = pid;
    map._default = pid;
    localStorage.setItem(CLAVE_PROY, JSON.stringify(map));
  } catch {}
}

export async function consultarEstadoDriveEdt(api = llamarEdtSync) {
  const [entrada, drive] = await Promise.all([
    api({ action: 'abrirEntradaEdt' }),
    api({ action: 'drive61', op: 'estado' }).catch(e => ({ ok: false, state: 'off', connected: false, error: e?.code || e?.message || 'ERROR' }))
  ]);
  const proyectos = Array.isArray(entrada?.proyectos) ? entrada.proyectos : [];
  return {
    proyectos,
    driveConectado: Boolean(drive?.connected || drive?.state === 'active'),
    driveState: String(drive?.state || 'off'),
    driveError: drive?.error || ''
  };
}

export async function activarDriveEnProyectoEdt(projectId, api = llamarEdtSync) {
  return await api({ action: 'drive62', op: 'activar_escritor', projectId, writer: 'drive61' });
}

export async function listarActivosDriveEdt(projectId, api = llamarEdtSync) {
  if (!projectId) throw Error('Selecciona un proyecto EDT.');
  const res = await api({ action: 'drive62', op: 'listar_activos', projectId });
  return {
    projectId: res.projectId || projectId,
    folderId: res.folderId || '',
    writer: res.writer || 'legacy',
    aviso: res.aviso || '',
    items: Array.isArray(res.items) ? res.items : []
  };
}

export async function descargarActivoDriveEdt(projectId, fileId, nombreFallback = 'activo.png', api = llamarEdtSync) {
  if (!projectId || !fileId) throw Error('Falta proyecto o archivo de Drive.');
  const res = await api({ action: 'drive62', op: 'descargar_activo', projectId, fileId });
  const b64 = String(res?.dataBase64 || '').replace(/\s+/g, '');
  if (!b64) throw Error('El archivo de Drive llegó vacío.');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const mime = String(res.mimeType || 'image/png');
  const nombre = String(res.name || nombreFallback || 'activo.png').slice(0, 160);
  return { blob: new Blob([bytes], { type: mime }), nombre, mimeType: mime, sha256: res.sha256 || '' };
}

export async function subirActivoDriveEdt(projectId, file, api = llamarEdtSync) {
  if (!projectId || !file) throw Error('Selecciona proyecto y archivo.');
  const ab = await file.arrayBuffer();
  const bytes = new Uint8Array(ab);
  let bin = '';
  const paso = 0x8000;
  for (let i = 0; i < bytes.length; i += paso) {
    bin += String.fromCharCode(...bytes.subarray(i, i + paso));
  }
  return await api({
    action: 'drive62',
    op: 'subir_activo',
    projectId,
    name: String(file.name || 'pieza.png').slice(0, 160),
    mimeType: file.type || 'image/png',
    dataBase64: btoa(bin)
  });
}

export async function limpiarBlobChromaVerde(blob, { tolerancia = 36, bordePlano = true } = {}) {
  if (!blob || !/^image\//i.test(blob.type || '') || typeof document === 'undefined') {
    return { blob, limpiado: false };
  }
  const url = URL.createObjectURL(blob);
  const im = new Image();
  try {
    await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(Error('Imagen ilegible')); im.src = url; });
    const w = im.naturalWidth, h = im.naturalHeight;
    if (!w || !h) return { blob, limpiado: false };
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const det = detectarFondoVerde(imgData.data, w, h);
    if (!det.esVerde) return { blob, limpiado: false };
    limpiarChromaVerde(imgData.data, w, h, { tolerancia, bordePlano });
    ctx.putImageData(imgData, 0, 0);
    const outBlob = await new Promise(ok => cv.toBlob(ok, 'image/png'));
    cv.width = cv.height = 1;
    return outBlob ? { blob: outBlob, limpiado: true } : { blob, limpiado: false };
  } catch {
    return { blob, limpiado: false };
  } finally {
    URL.revokeObjectURL(url);
  }
}
