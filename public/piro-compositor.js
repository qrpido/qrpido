/**
 * PIRO-COMPOSITOR 2D · Motor Unificado de Composición (Probador + Timeline)
 * Soporta marionetas modulares 1000x1600 con pivotes, prop anclado a mano,
 * múltiples actores simultáneos en plano, L-cuts y lip-sync por envolvente real.
 */

import GeokatuDB from './core-db.js?v=376';
import { POSES_MANO_PIRO, mapearSlotAPoseManoPiro, extraerEstiloManoPersonajePiro, evaluarPoseManoPiro, dibujarManoRigPiro, dibujarPropPatronV3Piro } from './piro-manos.js?v=355';
import { normalizarPerfilVocalV3, normalizarEstiloOjosV3, normalizarCalibracionRomV3, normalizarAcoplePropV3, resolverSegmentoVistaV3, ESTILOS_CAMINATA_V3, normalizarPerfilCaminataV3, resolverPerfilCaminataEventoV3 } from './piro-certificador-v3.js?v=392';
import { leerDescriptorSueloV16DePersonajePiro, resolverAnclajeSueloUnaVistaV16Piro, dibujarPiernaInfConTobilloV16Piro } from './piro-suelo-compositor-v1.js?v=401e';
import { leerDescriptoresManosBocaCompositorPiro, resolverAcopleManoMangaV142Piro, sobreponerPunoMangaSobreMunecaV142Piro, dibujarCapaSuperiorBigoteV142Piro, obtenerClaveBigoteSuperiorOptInPiro } from './piro-manos-boca-compositor-v1.js?v=l3a3';
import { leerDescriptorCaderaV12CompositorPiro, resolverAcopleCaderaPelvisV12Piro, dibujarPelvisPantalonV12Piro, cargarSpriteVerificadoCaderaV12Piro } from './piro-cadera-compositor-v1.js?v=l3b3';
export const PIRO_COMPOSITOR_VERSION = 'comp-385';
export { POSES_MANO_PIRO, mapearSlotAPoseManoPiro, extraerEstiloManoPersonajePiro };

const MAX_IMG_CACHE = 90;
const MAX_ENV_CACHE = 24;
const MAX_WELD_CACHE = 24;
const MAX_BAKE_CACHE = 20;
const MAX_GL_TEX_CACHE = 28;
const _imgCache = new Map();
const _envCache = new Map();
const _corsBloqueadas = new Set();
let _audioCtx = null;

function lruGet(map, k) {
  if (!map.has(k)) return undefined;
  const v = map.get(k);
  map.delete(k);
  map.set(k, v);
  return v;
}

function lruSet(map, k, v, maxSize) {
  if (map.has(k)) map.delete(k);
  map.set(k, v);
  const limReal = (map === _weldCache) ? Math.min(maxSize, MAX_WELD_CACHE) : ((map === _limbBakeCache) ? Math.min(maxSize, MAX_BAKE_CACHE) : maxSize);
  while (map.size > limReal) {
    const oldest = map.keys().next().value;
    const oldVal = map.get(oldest);
    map.delete(oldest);
    if (oldVal && typeof HTMLCanvasElement !== 'undefined' && oldVal instanceof HTMLCanvasElement) { oldVal.width = 1; oldVal.height = 1; }
  }
}

export function limpiarCacheCompositor() {
  _imgCache.clear();
  _imgInFlight.clear();
  _envCache.clear();
  _weldCache.clear();
  _hocMaskValCache.clear();
  _limpiarRecursosMallaPiro();
  _limpiarRecursosCinePiro();
  _corsBloqueadas.clear();
}

export function limpiarBloqueosCorsPiro() {
  _corsBloqueadas.clear();
}

export function obtenerBloqueosCorsPiro() {
  return Array.from(_corsBloqueadas);
}

export function obtenerEstadisticasCachePiro() {
  let sinCors = 0;
  _imgCache.forEach(function(im) { if (im && im._corsOk === false) sinCors++; });
  return { imagenes: _imgCache.size, envolventes: _envCache.size, weld: _weldCache.size, limbBake: _limbBakeCache.size, texturasGl: _meshGlTexMap.size, sinCorsCache: sinCors, bloqueadasExport: _corsBloqueadas.size };
}

export function obtenerEstadoMotorPiro() {
  const glOk = Boolean(_meshGl && !_meshGl.isContextLost());
  const motor = glOk ? 'webgl' : (_meshGlPerdido ? 'context_lost' : (_meshGlFallido ? 'canvas2d' : _meshGlModo));
  return { motor: motor, webglActivo: glOk, contextoPerdido: _meshGlPerdido, fallbacks2D: _meshGlFallbackAvisos, caches: obtenerEstadisticasCachePiro() };
}

export function hibernarCompositorPiro() {
  _imgCache.clear();
  _envCache.clear();
  _weldCache.forEach(function(cv) { if (cv && typeof HTMLCanvasElement !== 'undefined' && cv instanceof HTMLCanvasElement) { cv.width = 1; cv.height = 1; } });
  _weldCache.clear();
  _limpiarRecursosMallaPiro(true);
  _limpiarRecursosCinePiro(true);
  if (_headTmpCv) { _headTmpCv.width = 1; _headTmpCv.height = 1; _headTmpCv = null; }
  if (_jawTmpCv) { _jawTmpCv.width = 1; _jawTmpCv.height = 1; _jawTmpCv = null; }
  if (GeokatuDB && GeokatuDB.PirobonianosService && GeokatuDB.PirobonianosService.liberarUrlsActivosLocalesPiro) {
    try { GeokatuDB.PirobonianosService.liberarUrlsActivosLocalesPiro(); } catch (eLib) {}
  }
  _corsBloqueadas.clear();
}

const _weldCache = new Map();
const _hocMaskValCache = new Map();
let _headTmpCv = null;
let _jawTmpCv = null;
let _ultimoDiagHocicoPiro = null;
let _ultimoDiagFramePiro = null;

export function obtenerUltimoDiagnosticoFramePiro() {
  return _ultimoDiagFramePiro;
}

export function obtenerUltimoDiagnosticoHocicoPiro() {
  return _ultimoDiagHocicoPiro;
}

function cajasSeSuperponenPiro(a, b) {
  if (!a || !b) return false;
  return a.x < (b.x + b.w) && (a.x + a.w) > b.x && a.y < (b.y + b.h) && (a.y + a.h) > b.y;
}

function puntoEnCajaPiro(pt, c) {
  if (!pt || !c) return false;
  const px = Array.isArray(pt) ? Number(pt[0]) : Number(pt.x);
  const py = Array.isArray(pt) ? Number(pt[1]) : Number(pt.y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return false;
  return px >= c.x && px <= (c.x + c.w) && py >= c.y && py <= (c.y + c.h);
}

function obtenerZonasHocicoMoldePiro(moldeCab) {
  if (!moldeCab || typeof moldeCab !== 'object') return { mascara: null, trufa: null, marcaTrufa: null, poligono: null, mascaraUrl: '' };
  const zs = moldeCab.zonas || {};
  const mRaw = moldeCab.mascara_mandibula || (zs.mandibula_mascara && zs.mandibula_mascara.caja) || null;
  const tRaw = moldeCab.zona_trufa_fija || (zs.trufa_fija && zs.trufa_fija.caja) || null;
  const mascara = (mRaw && mRaw.w > 4 && mRaw.h > 4) ? mRaw : null;
  const trufa = (tRaw && tRaw.w > 4 && tRaw.h > 4) ? tRaw : null;
  const marcaTrufa = moldeCab.marca_trufa || (zs.trufa_fija && Array.isArray(zs.trufa_fija.puntos) && zs.trufa_fija.puntos[0]) || null;
  const poliRaw = moldeCab.mascara_mandibula_poligono || (zs.mandibula_mascara && zs.mandibula_mascara.poligono) || null;
  let poligono = null;
  if (Array.isArray(poliRaw) && poliRaw.length >= 3) {
    const pts = poliRaw.map(function(pt) {
      const x = Array.isArray(pt) ? Number(pt[0]) : Number(pt && pt.x);
      const y = Array.isArray(pt) ? Number(pt[1]) : Number(pt && pt.y);
      return (Number.isFinite(x) && Number.isFinite(y)) ? { x: x, y: y } : null;
    }).filter(Boolean);
    if (pts.length >= 3) poligono = pts;
  }
  const mascaraUrl = String(moldeCab.mascara_mandibula_url || (zs.mandibula_mascara && zs.mandibula_mascara.mascara_url) || '').trim();
  return { mascara: mascara, trufa: trufa, marcaTrufa: marcaTrufa, poligono: poligono, mascaraUrl: mascaraUrl };
}

export function esModoBocaHocicoPiro(personaje, bocaPzObj) {
  if (!personaje) return false;
  if (personaje.modo_boca === 'calcomania') return false;
  if (personaje.modo_boca === 'hocico') return true;
  if (bocaPzObj && bocaPzObj.es_hocico) return true;
  const enc = (personaje.encuesta_v2 && typeof personaje.encuesta_v2 === 'object') ? personaje.encuesta_v2 : {};
  const txt = [enc.especie, enc.subespecie_raza, enc.forma_rostro, personaje.raza, personaje.pelaje].filter(Boolean).join(' ').toLowerCase();
  return /(perro|canin|dalmat|collie|lobo|zorro|gato|animal|caballo|hocico|antropomorf|dog|wolf|fox|cat|muzzle|snout)/.test(txt);
}

function calcularDropMandibulaVisema(bocaKey) {
  const k = String(bocaKey || 'boca_cerrada').toLowerCase().replace(/^boca_(frente_|perfil_)?/, '');
  if (!k || k === 'cerrada' || k === 'mbp' || k === 'sonrisa' || k === 'molesta' || k === 'triste' || k === 'puchero' || k === 'sarcasmo' || k === 'ninguno') return 0;
  if (k === 's' || k === 'fv' || k === 'f_v' || k === 'dtn' || k === 'dientes') return 6;
  if (k === 'ee' || k === 'media' || k === 'r' || k === 'sh' || k === 'oo' || k === 'o_u') return 12;
  if (k === 'oh' || k === 'kg' || k === 'lth' || k === 'asco') return 17;
  if (k === 'aa' || k === 'abierta' || k === 'grito' || k === 'carcajada') return 23;
  return 10;
}

function obtenerPiezaSoldadaPiro(im, ptPivot, codoWHint) {
  if (!im || !ptPivot || im._corsOk === false || typeof document === 'undefined') return im;
  const srcKey = (im.src || '') + '|' + Math.round(ptPivot.x) + '|' + Math.round(ptPivot.y) + '|' + Math.round(Number(codoWHint) || 0);
  const hit = lruGet(_weldCache, srcKey);
  if (hit) return hit;
  try {
    const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 1600;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(im, 0, 0, 1000, 1600);
    const pcx = Math.max(0, Math.min(999, Math.round(ptPivot.x)));
    const pcy = Math.max(0, Math.min(1599, Math.round(ptPivot.y)));
    let rad = Number(codoWHint) > 12 ? Math.round(Number(codoWHint) / 2) : 0;
    const imgData = c.getImageData(0, 0, 1000, 1600), d = imgData.data;
    if (!rad) {
      let lx = pcx, rx = pcx;
      while (lx > Math.max(0, pcx - 90) && d[(pcy * 1000 + lx) * 4 + 3] > 40) lx--;
      while (rx < Math.min(999, pcx + 90) && d[(pcy * 1000 + rx) * 4 + 3] > 40) rx++;
      rad = Math.max(12, Math.min(85, Math.round((rx - lx) / 2)));
    }
    let inkT = 0, started = false;
    for (let y = Math.max(0, pcy - rad - 24); y <= pcy; y++) {
      const i4 = (y * 1000 + pcx) * 4;
      if (d[i4 + 3] > 60) {
        const lum = (d[i4] + d[i4 + 1] + d[i4 + 2]) / 3;
        if (lum < 94) { started = true; inkT++; }
        else break;
      }
    }
    if (inkT === 0) { lruSet(_weldCache, srcKey, im, 80); return im; }
    const er = Math.max(3, Math.min(11, inkT + 2));
    const x0 = Math.max(0, pcx - rad - 20), x1 = Math.min(999, pcx + rad + 20);
    const y0 = Math.max(0, pcy - rad - 20), y1 = Math.min(1599, pcy + 4);
    const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
    const aMask = new Uint8Array(rw * rh);
    for (let ly = 0; ly < rh; ly++) {
      const rowOff = (y0 + ly) * 1000;
      for (let lx = 0; lx < rw; lx++) {
        aMask[ly * rw + lx] = d[(rowOff + x0 + lx) * 4 + 3] > 40 ? 1 : 0;
      }
    }
    for (let ly = 0; ly < rh; ly++) {
      const gy = y0 + ly;
      if (gy > pcy + 1) continue;
      for (let lx = 0; lx < rw; lx++) {
        if (!aMask[ly * rw + lx]) continue;
        const gx = x0 + lx, i4 = (gy * 1000 + gx) * 4;
        const lum = (d[i4] + d[i4 + 1] + d[i4 + 2]) / 3;
        if (lum >= 98) continue;
        let strip = false;
        for (let st = 1; st <= er; st++) {
          const nly = ly - st;
          if (nly < 0 || !aMask[nly * rw + lx]) { strip = true; break; }
        }
        if (!strip && Math.abs(gx - pcx) > rad * 0.35) {
          const ddx = gx - pcx, ddy = gy - pcy, dist = Math.hypot(ddx, ddy);
          if (dist > 2 && (ddy / dist) < -0.22) {
            const ux = ddx / dist, uy = ddy / dist;
            for (let st = 1; st <= er; st++) {
              const nlx = Math.round(lx + ux * st), nly = Math.round(ly + uy * st);
              if (nly < 0 || nly >= rh || nlx < 0 || nlx >= rw || !aMask[nly * rw + nlx]) { strip = true; break; }
            }
          }
        }
        if (strip) d[i4 + 3] = 0;
      }
    }
    c.putImageData(imgData, 0, 0);
    lruSet(_weldCache, srcKey, cv, 80);
    return cv;
  } catch (eW) { return im; }
}

function validarCoberturaMascaraAnatomicaPiro(cabezaImg, bocaImg, zh, mascaraAnatImg) {
  const kVal = (cabezaImg.src || 'h') + '|' + (bocaImg.src || 'b') + '|' + (mascaraAnatImg ? (mascaraAnatImg.src || 'm') : 'p') + '|' + zh.mascara.x + ',' + zh.mascara.y + ',' + zh.mascara.w + ',' + zh.mascara.h;
  const hit = lruGet(_hocMaskValCache, kVal);
  if (hit) return hit;
  if (cabezaImg._corsOk === false || bocaImg._corsOk === false || (mascaraAnatImg && mascaraAnatImg._corsOk === false)) {
    const rSkip = { segura: true, huecos: 0, omitidaCors: true };
    lruSet(_hocMaskValCache, kVal, rSkip, 32);
    return rSkip;
  }
  try {
    const x0 = Math.max(0, Math.floor(zh.mascara.x)), y0 = Math.max(0, Math.floor(zh.mascara.y));
    const w = Math.max(1, Math.min(1000 - x0, Math.ceil(zh.mascara.w))), h = Math.max(1, Math.min(1600 - y0, Math.ceil(zh.mascara.h)));
    const cvH = document.createElement('canvas'); cvH.width = w; cvH.height = h;
    const cH = cvH.getContext('2d', { willReadFrequently: true });
    cH.drawImage(cabezaImg, x0, y0, w, h, 0, 0, w, h);
    const dOrig = cH.getImageData(0, 0, w, h).data;
    cH.save();
    if (zh.trufa) { cH.beginPath(); cH.rect(0, 0, w, h); cH.rect(zh.trufa.x - x0, zh.trufa.y - y0, zh.trufa.w, zh.trufa.h); cH.clip('evenodd'); }
    cH.globalCompositeOperation = 'destination-out';
    if (mascaraAnatImg) { cH.drawImage(mascaraAnatImg, x0, y0, w, h, 0, 0, w, h); }
    else if (zh.poligono) { cH.beginPath(); zh.poligono.forEach(function(pt, i) { if (i === 0) cH.moveTo(pt.x - x0, pt.y - y0); else cH.lineTo(pt.x - x0, pt.y - y0); }); cH.closePath(); cH.fill(); }
    cH.restore();
    cH.globalCompositeOperation = 'source-over';
    cH.drawImage(bocaImg, x0, y0, w, h, 0, 0, w, h);
    const dFin = cH.getImageData(0, 0, w, h).data;
    cvH.width = 1; cvH.height = 1;
    let huecosBordeFijo = 0;
    const limTop = Math.max(2, Math.round(h * 0.28)), limLat = Math.max(2, Math.round(w * 0.16));
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        if (py >= limTop && px >= limLat && px < (w - limLat)) continue;
        const idxA = (py * w + px) * 4 + 3;
        if (dOrig[idxA] > 220 && dFin[idxA] < 24) huecosBordeFijo++;
      }
    }
    const outV = { segura: huecosBordeFijo <= 16, huecos: huecosBordeFijo };
    lruSet(_hocMaskValCache, kVal, outV, 32);
    return outV;
  } catch (eV) {
    return { segura: true, huecos: 0 };
  }
}
function dibujarCabezaConMandibulaPiro(ctx, cabezaImg, bocaImg, bocaPzObj, bocaKey, zBocaC, cabezaKey, resBocaTf, ajBocaTot, ptBoca, drawFacialFn, usarHocico, moldeCab, diagOut, mascaraAnatImg) {
  if (!cabezaImg) { drawFacialFn(bocaImg, resBocaTf, ajBocaTot, ptBoca); return 0; }
  if (!usarHocico || !bocaImg || typeof document === 'undefined') {
    ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
    return 1;
  }
  const zh = obtenerZonasHocicoMoldePiro(moldeCab);
  const esFrenteP = cabezaKey === 'cabeza_frente';
  const esAlineadaP = Boolean(bocaPzObj && (bocaPzObj.es_hocico || bocaPzObj.alineado_1a1 || bocaPzObj.por_revisar || bocaPzObj.origen_agente || bocaPzObj.lote_id));
  if (!zh.mascara) {
    if (diagOut) { diagOut.estado = 'falta_mascara'; diagOut.mensaje = 'Hocico: falta mascara_mandibula en molde (' + cabezaKey + ') · cabeza conservada visible'; diagOut.trufa = zh.trufa; diagOut.marcaTrufa = zh.marcaTrufa; }
    ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
    return 1;
  }
  const invadeTrufa = Boolean((zh.trufa && cajasSeSuperponenPiro(zh.mascara, zh.trufa)) || (zh.marcaTrufa && puntoEnCajaPiro(zh.marcaTrufa, zh.mascara)));
  if (invadeTrufa) {
    if (diagOut) { diagOut.estado = 'invade_trufa'; diagOut.mensaje = 'Hocico: mascara_mandibula invade zona fija de trufa · recorte bloqueado'; diagOut.mascara = zh.mascara; diagOut.trufa = zh.trufa; diagOut.marcaTrufa = zh.marcaTrufa; }
    ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
    return 1;
  }
  const tienePoliAnat = Boolean(Array.isArray(zh.poligono) && zh.poligono.length >= 3);
  const tieneImgAnat = Boolean(mascaraAnatImg);
  if (esAlineadaP) {
    if (!tienePoliAnat && !tieneImgAnat) {
      if (diagOut) { diagOut.estado = 'ok_conservada'; diagOut.modo_mascara = 'cabeza_conservada_sin_mascara_anatomica'; diagOut.mensaje = 'Hocico OK: caja como limite de registro (sin mascara anatomica separada · cabeza conservada sin hueco)'; diagOut.mascara = zh.mascara; diagOut.trufa = zh.trufa; diagOut.marcaTrufa = zh.marcaTrufa; }
      ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
      return 1;
    }
    const covChk = validarCoberturaMascaraAnatomicaPiro(cabezaImg, bocaImg, zh, mascaraAnatImg);
    if (!covChk.segura) {
      if (diagOut) { diagOut.estado = 'ok_conservada'; diagOut.modo_mascara = 'cobertura_borde_fijo_conservada'; diagOut.huecos_evitados = covChk.huecos; diagOut.mensaje = 'Hocico: mascara anatomica dejaria ' + covChk.huecos + ' px transparentes en mejilla/cuello · cabeza conservada'; diagOut.mascara = zh.mascara; diagOut.trufa = zh.trufa; diagOut.marcaTrufa = zh.marcaTrufa; }
      ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
      return 1;
    }
  }
  if (diagOut) { diagOut.estado = 'ok'; diagOut.modo_mascara = tieneImgAnat ? 'mascara_alfa_png' : (tienePoliAnat ? 'contorno_anatomico_poligono' : 'drop_legado'); diagOut.mensaje = 'Hocico OK: ' + diagOut.modo_mascara + ' aislada fuera de trufa fija'; diagOut.mascara = zh.mascara; diagOut.trufa = zh.trufa; diagOut.marcaTrufa = zh.marcaTrufa; }
  const dropP = esAlineadaP ? 0 : calcularDropMandibulaVisema(bocaKey);
  if (!esAlineadaP && dropP <= 0) {
    ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
    return 1;
  }
  if (!_headTmpCv) { _headTmpCv = document.createElement('canvas'); _headTmpCv.width = 1000; _headTmpCv.height = 1600; }
  const hcP = _headTmpCv.getContext('2d');
  hcP.clearRect(0, 0, 1000, 1600);
  hcP.globalCompositeOperation = 'source-over';
  hcP.drawImage(cabezaImg, 0, 0, 1000, 1600);
  hcP.save();
  hcP.beginPath();
  hcP.rect(zh.mascara.x, zh.mascara.y, zh.mascara.w, zh.mascara.h);
  hcP.clip();
  if (zh.trufa) {
    hcP.beginPath();
    hcP.rect(0, 0, 1000, 1600);
    hcP.rect(zh.trufa.x, zh.trufa.y, zh.trufa.w, zh.trufa.h);
    hcP.clip('evenodd');
  }
  hcP.globalCompositeOperation = 'destination-out';
  if (tieneImgAnat) {
    hcP.drawImage(mascaraAnatImg, 0, 0, 1000, 1600);
  } else if (tienePoliAnat) {
    hcP.beginPath();
    zh.poligono.forEach(function(pt, idxP) { if (idxP === 0) hcP.moveTo(pt.x, pt.y); else hcP.lineTo(pt.x, pt.y); });
    hcP.closePath();
    hcP.fill();
  } else {
    hcP.beginPath();
    if (hcP.roundRect) hcP.roundRect(zh.mascara.x, zh.mascara.y, zh.mascara.w, zh.mascara.h, Math.round(Math.min(zh.mascara.w, zh.mascara.h) * 0.18));
    else hcP.rect(zh.mascara.x, zh.mascara.y, zh.mascara.w, zh.mascara.h);
    hcP.fill();
  }
  hcP.restore();
  ctx.drawImage(_headTmpCv, 0, 0, 1000, 1600);
  if (!esAlineadaP && dropP > 0) {
    if (!_jawTmpCv) { _jawTmpCv = document.createElement('canvas'); _jawTmpCv.width = 1000; _jawTmpCv.height = 1600; }
    const jcP = _jawTmpCv.getContext('2d');
    jcP.clearRect(0, 0, 1000, 1600);
    jcP.save();
    jcP.beginPath();
    if (jcP.roundRect) jcP.roundRect(zh.mascara.x, zh.mascara.y, zh.mascara.w, zh.mascara.h, Math.round(Math.min(zh.mascara.w, zh.mascara.h) * 0.16));
    else jcP.rect(zh.mascara.x, zh.mascara.y, zh.mascara.w, zh.mascara.h);
    jcP.clip();
    jcP.drawImage(cabezaImg, 0, 0, 1000, 1600);
    jcP.restore();
    ctx.save();
    if (zh.trufa) { ctx.beginPath(); ctx.rect(0, 0, 1000, 1600); ctx.rect(zh.trufa.x, zh.trufa.y, zh.trufa.w, zh.trufa.h); ctx.clip('evenodd'); }
    const hxP = esFrenteP ? (zh.mascara.x + zh.mascara.w / 2) : (zh.mascara.x + 10);
    ctx.translate(hxP, zh.mascara.y + dropP);
    if (!esFrenteP) ctx.rotate(((dropP * 0.28) * Math.PI) / 180);
    ctx.translate(-hxP, -zh.mascara.y);
    ctx.drawImage(_jawTmpCv, 0, 0, 1000, 1600);
    ctx.restore();
  }
  return 1;
  const zb = zBocaC || { x: 455, y: 400, w: 96, h: 62 };
  const esFrente = cabezaKey === 'cabeza_frente';
  const esSwapCompleto = Boolean(bocaPzObj && bocaPzObj.es_hocico);
  const drop = esSwapCompleto ? 0 : calcularDropMandibulaVisema(bocaKey);
  if (!esSwapCompleto && drop <= 0) {
    ctx.drawImage(cabezaImg, 0, 0, 1000, 1600);
    return 1;
  }
  if (!_headTmpCv) { _headTmpCv = document.createElement('canvas'); _headTmpCv.width = 1000; _headTmpCv.height = 1600; }
  const hc = _headTmpCv.getContext('2d');
  hc.clearRect(0, 0, 1000, 1600);
  hc.globalCompositeOperation = 'source-over';
  hc.drawImage(cabezaImg, 0, 0, 1000, 1600);
  const jx0 = Math.max(0, Math.round(zb.x - zb.w * (esFrente ? 0.32 : 0.20)));
  const jx1 = Math.min(1000, Math.round(zb.x + zb.w * (esFrente ? 1.32 : 1.48)));
  const jw = Math.max(24, jx1 - jx0);
  const ySplit = Math.round(zb.y + zb.h * (esSwapCompleto ? 0.18 : 0.44));
  const jy1 = Math.min(1600, Math.round(zb.y + zb.h * (esSwapCompleto ? 1.85 : 2.15)));
  const jh = Math.max(24, jy1 - ySplit);
  hc.save();
  hc.globalCompositeOperation = 'destination-out';
  hc.beginPath();
  if (hc.roundRect) hc.roundRect(jx0, ySplit, jw, jh, Math.round(Math.min(jw, jh) * 0.22));
  else hc.rect(jx0, ySplit, jw, jh);
  hc.fill();
  hc.restore();
  ctx.drawImage(_headTmpCv, 0, 0, 1000, 1600);
  if (!esSwapCompleto && drop > 0) {
    if (!_jawTmpCv) { _jawTmpCv = document.createElement('canvas'); _jawTmpCv.width = 1000; _jawTmpCv.height = 1600; }
    const jc = _jawTmpCv.getContext('2d');
    jc.clearRect(0, 0, 1000, 1600);
    jc.save();
    jc.beginPath();
    if (jc.roundRect) jc.roundRect(jx0, ySplit, jw, jh, Math.round(Math.min(jw, jh) * 0.20));
    else jc.rect(jx0, ySplit, jw, jh);
    jc.clip();
    jc.drawImage(cabezaImg, 0, 0, 1000, 1600);
    jc.restore();
    ctx.save();
    ctx.fillStyle = '#220b12';
    ctx.beginPath();
    const cavX = zb.x + zb.w * 0.08, cavW = zb.w * 0.84;
    if (ctx.roundRect) ctx.roundRect(cavX, ySplit - 3, cavW, drop + 12, 8);
    else ctx.rect(cavX, ySplit - 3, cavW, drop + 12);
    ctx.fill();
    ctx.restore();
    ctx.save();
    const hx = esFrente ? (zb.x + zb.w / 2) : (jx0 + 10);
    ctx.translate(hx, ySplit + drop);
    if (!esFrente) ctx.rotate(((drop * 0.28) * Math.PI) / 180);
    ctx.translate(-hx, -ySplit);
    ctx.drawImage(_jawTmpCv, 0, 0, 1000, 1600);
    ctx.restore();
  }
  return 1;
}

function obtenerPiezaSoldadaPiroV2(im, ptPivot, codoWHint) {
  if (!im || !ptPivot || im._corsOk === false || typeof document === 'undefined') return im;
  const srcKey = 'v2|' + (im.src || '') + '|' + Math.round(ptPivot.x) + '|' + Math.round(ptPivot.y) + '|' + Math.round(Number(codoWHint) || 0);
  const hit = lruGet(_weldCache, srcKey);
  if (hit) return hit;
  try {
    const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 1600;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(im, 0, 0, 1000, 1600);
    const pcx = Math.max(0, Math.min(999, Math.round(ptPivot.x)));
    const pcy = Math.max(0, Math.min(1599, Math.round(ptPivot.y)));
    const imgData = c.getImageData(0, 0, 1000, 1600), d = imgData.data;
    let rad = Number(codoWHint) > 12 ? Math.round(Number(codoWHint) / 2) : 0;
    if (!rad) {
      let lx = pcx, rx = pcx;
      while (lx > Math.max(0, pcx - 90) && d[(pcy * 1000 + lx) * 4 + 3] > 40) lx--;
      while (rx < Math.min(999, pcx + 90) && d[(pcy * 1000 + rx) * 4 + 3] > 40) rx++;
      rad = Math.max(12, Math.min(85, Math.round((rx - lx) / 2)));
    }
    let sumLum = 0, cntLum = 0;
    const ySamp = Math.min(1595, pcy + Math.max(4, Math.round(rad * 0.45)));
    for (let sx = Math.max(0, pcx - 4); sx <= Math.min(999, pcx + 4); sx++) {
      const iS = (ySamp * 1000 + sx) * 4;
      if (d[iS + 3] > 180) { sumLum += (d[iS] + d[iS + 1] + d[iS + 2]) / 3; cntLum++; }
    }
    const lumInterior = cntLum > 0 ? (sumLum / cntLum) : 140;
    if (lumInterior < 52) { lruSet(_weldCache, srcKey, im, 80); return im; }
    const esTintaNegra = function(idx4) {
      const r = d[idx4], g = d[idx4 + 1], b = d[idx4 + 2];
      const lum = (r + g + b) / 3;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      return lum < 46 && sat < 26 && lum < (lumInterior - 22);
    };
    let inkT = 0;
    for (let y = Math.max(0, pcy - rad - 24); y <= pcy; y++) {
      const i4 = (y * 1000 + pcx) * 4;
      if (d[i4 + 3] > 60) {
        if (esTintaNegra(i4)) { inkT++; if (inkT >= 7) break; }
        else break;
      }
    }
    if (inkT === 0) { lruSet(_weldCache, srcKey, im, 80); return im; }
    const er = Math.max(3, Math.min(7, inkT + 1));
    const x0 = Math.max(0, pcx - rad - 18), x1 = Math.min(999, pcx + rad + 18);
    const y0 = Math.max(0, pcy - rad - 18), y1 = Math.min(1599, pcy + 2);
    const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
    const aMask = new Uint8Array(rw * rh);
    for (let ly = 0; ly < rh; ly++) {
      const rowOff = (y0 + ly) * 1000;
      for (let lx = 0; lx < rw; lx++) aMask[ly * rw + lx] = d[(rowOff + x0 + lx) * 4 + 3] > 40 ? 1 : 0;
    }
    for (let ly = 0; ly < rh; ly++) {
      const gy = y0 + ly;
      if (gy > pcy) continue;
      for (let lx = 0; lx < rw; lx++) {
        if (!aMask[ly * rw + lx]) continue;
        const gx = x0 + lx, i4 = (gy * 1000 + gx) * 4;
        if (!esTintaNegra(i4)) continue;
        let strip = false;
        for (let st = 1; st <= er; st++) {
          const nly = ly - st;
          if (nly < 0 || !aMask[nly * rw + lx]) { strip = true; break; }
        }
        if (!strip && Math.abs(gx - pcx) > rad * 0.35) {
          const ddx = gx - pcx, ddy = gy - pcy, dist = Math.hypot(ddx, ddy);
          if (dist > 2 && (ddy / dist) < -0.25) {
            const ux = ddx / dist, uy = ddy / dist;
            for (let st = 1; st <= er; st++) {
              const nlx = Math.round(lx + ux * st), nly = Math.round(ly + uy * st);
              if (nly < 0 || nly >= rh || nlx < 0 || nlx >= rw || !aMask[nly * rw + nlx]) { strip = true; break; }
            }
          }
        }
        if (strip) d[i4 + 3] = 0;
      }
    }
    c.putImageData(imgData, 0, 0);
    lruSet(_weldCache, srcKey, cv, 80);
    return cv;
  } catch (eW) { return im; }
}

// =========================================================================
// FASE 1 PIRO v2: MOTOR WEBGL DE MALLA DEFORMABLE 2D (CURVA BEZIER / SPINE)
// =========================================================================
const _limbBakeCache = new Map();
let _meshGlCv = null, _meshGl = null, _meshProg = null, _meshPosBuf = null, _meshUvBuf = null, _meshIdxBuf = null;
let _meshLocPos = -1, _meshLocUv = -1, _meshLocTex = null, _meshGlFallido = false, _meshGlPerdido = false, _meshGlModo = 'pendiente', _meshGlFallbackAvisos = 0;
const _meshGlTexMap = new Map();

function _limpiarRecursosMallaPiro(liberarContexto) {
  _limbBakeCache.forEach(function(cv) { if (cv && typeof cv.width === 'number') { cv.width = 1; cv.height = 1; } });
  _limbBakeCache.clear();
  if (_meshGl) {
    _meshGlTexMap.forEach(function(tex) { try { _meshGl.deleteTexture(tex); } catch (e) {} });
    if (liberarContexto) {
      try {
        if (_meshPosBuf) _meshGl.deleteBuffer(_meshPosBuf);
        if (_meshUvBuf) _meshGl.deleteBuffer(_meshUvBuf);
        if (_meshIdxBuf) _meshGl.deleteBuffer(_meshIdxBuf);
        if (_meshProg) _meshGl.deleteProgram(_meshProg);
        const extL = _meshGl.getExtension('WEBGL_lose_context');
        if (extL) extL.loseContext();
      } catch (eCtx) {}
      _meshGl = null; _meshProg = null; _meshPosBuf = null; _meshUvBuf = null; _meshIdxBuf = null;
      _meshGlPerdido = false; _meshGlModo = 'pendiente';
      if (_meshGlCv) { _meshGlCv.width = 1; _meshGlCv.height = 1; _meshGlCv = null; }
    }
  }
  _meshGlTexMap.clear();
}

function _initWebGLMallaPiro() {
  if (_meshGlFallido || _meshGlPerdido || typeof document === 'undefined') return null;
  if (_meshGl && !_meshGl.isContextLost()) return _meshGl;
  try {
    _meshGlCv = document.createElement('canvas');
    _meshGlCv.width = 1000; _meshGlCv.height = 1600;
    const gl = _meshGlCv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) { _meshGlFallido = true; _meshGlModo = 'canvas2d'; return null; }
    _meshGlCv.addEventListener('webglcontextlost', function(ev) { if (ev && ev.preventDefault) ev.preventDefault(); _meshGlPerdido = true; _meshGlModo = 'context_lost'; _meshGlTexMap.clear(); _meshGl = null; if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') { try { window.dispatchEvent(new CustomEvent('piro:webgl-status', { detail: { motor: 'context_lost', webglActivo: false } })); } catch (eEv) {} } }, false);
    _meshGlCv.addEventListener('webglcontextrestored', function() { _meshGlPerdido = false; _meshGlFallido = false; _meshGlModo = 'pendiente'; _meshGl = null; if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') { try { window.dispatchEvent(new CustomEvent('piro:webgl-status', { detail: { motor: 'webgl_restored', webglActivo: true } })); } catch (eEv) {} } }, false);
    const vsSrc = 'attribute vec2 a_pos; attribute vec2 a_uv; varying vec2 v_uv; void main(){ vec2 clip = vec2((a_pos.x / 500.0) - 1.0, 1.0 - (a_pos.y / 800.0)); gl_Position = vec4(clip, 0.0, 1.0); v_uv = a_uv; }';
    const fsSrc = 'precision mediump float; uniform sampler2D u_tex; varying vec2 v_uv; void main(){ if(v_uv.x < 0.0 || v_uv.x > 1.0 || v_uv.y < 0.0 || v_uv.y > 1.0) discard; gl_FragColor = texture2D(u_tex, v_uv); }';
    const compSh = function(tipo, src) {
      const s = gl.createShader(tipo); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
      return s;
    };
    const vs = compSh(gl.VERTEX_SHADER, vsSrc), fs = compSh(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) { _meshGlFallido = true; return null; }
    const prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { _meshGlFallido = true; return null; }
    gl.useProgram(prog);
    _meshProg = prog;
    _meshLocPos = gl.getAttribLocation(prog, 'a_pos');
    _meshLocUv = gl.getAttribLocation(prog, 'a_uv');
    _meshLocTex = gl.getUniformLocation(prog, 'u_tex');
    _meshPosBuf = gl.createBuffer();
    _meshUvBuf = gl.createBuffer();
    _meshIdxBuf = gl.createBuffer();
    gl.viewport(0, 0, 1000, 1600);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    _meshGl = gl;
    _meshGlPerdido = false;
    _meshGlModo = 'webgl';
    _meshGlTexMap.clear();
    return gl;
  } catch (eGl) {
    _meshGlFallido = true;
    return null;
  }
}

function _obtenerTexturaGlPiro(gl, imgSrc, texKey) {
  const hit = lruGet(_meshGlTexMap, texKey);
  if (hit) return hit;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, imgSrc);
  while (_meshGlTexMap.size >= MAX_GL_TEX_CACHE) {
    const oldK = _meshGlTexMap.keys().next().value;
    const oldT = _meshGlTexMap.get(oldK);
    _meshGlTexMap.delete(oldK);
    if (oldT) { try { gl.deleteTexture(oldT); } catch (e) {} }
  }
  _meshGlTexMap.set(texKey, tex);
  return tex;
}

export function deformarPuntoCurva2HuesosPiro(qx, qy, p0, p1, p2, t0, ang0Deg, ang1Deg, jointRad) {
  const v0x = p1.x - p0.x, v0y = p1.y - p0.y;
  const L0 = Math.max(1, Math.hypot(v0x, v0y));
  const u0x = v0x / L0, u0y = v0y / L0, n0x = -u0y, n0y = u0x;
  const v1x = p2.x - p1.x, v1y = p2.y - p1.y;
  const L1 = Math.max(1, Math.hypot(v1x, v1y));
  const u1x = v1x / L1, u1y = v1y / L1, n1x = -u1y, n1y = u1x;
  const J = Math.max(10, Math.min(Number(jointRad) || 36, L0 * 0.44, L1 * 0.44));
  const rx0 = qx - p0.x, ry0 = qy - p0.y;
  const s0 = rx0 * u0x + ry0 * u0y, d0 = rx0 * n0x + ry0 * n0y;
  const rx1 = qx - p1.x, ry1 = qy - p1.y;
  const s1 = rx1 * u1x + ry1 * u1y, d1 = rx1 * n1x + ry1 * n1y;
  const a0 = ((Number(ang0Deg) || 0) * Math.PI) / 180;
  const c0 = Math.cos(a0), sn0 = Math.sin(a0);
  const a1 = (((Number(ang0Deg) || 0) + (Number(ang1Deg) || 0)) * Math.PI) / 180;
  const c1 = Math.cos(a1), sn1 = Math.sin(a1);
  const p0dx = t0.x, p0dy = t0.y;
  const p1dx = p0dx + (v0x * c0 - v0y * sn0), p1dy = p0dy + (v0x * sn0 + v0y * c0);
  if (s0 <= L0 - J) {
    return { x: p0dx + (rx0 * c0 - ry0 * sn0), y: p0dy + (rx0 * sn0 + ry0 * c0) };
  }
  if (s1 >= J) {
    return { x: p1dx + (rx1 * c1 - ry1 * sn1), y: p1dy + (rx1 * sn1 + ry1 * c1) };
  }
  const sBlend = 0.5 * ((s0 - (L0 - J)) + (s1 + J));
  const u = Math.max(0, Math.min(1, sBlend / (2 * J)));
  let d = d0 * (1 - u) + d1 * u;
  const ru0x = u0x * c0 - u0y * sn0, ru0y = u0x * sn0 + u0y * c0;
  const ru1x = u1x * c1 - u1y * sn1, ru1y = u1x * sn1 + u1y * c1;
  const c0x = p1dx - ru0x * J, c0y = p1dy - ru0y * J;
  const c2x = p1dx + ru1x * J, c2y = p1dy + ru1y * J;
  const om = 1 - u;
  const bx = om * om * c0x + 2 * om * u * p1dx + u * u * c2x;
  const by = om * om * c0y + 2 * om * u * p1dy + u * u * c2y;
  let tx = 2 * om * (p1dx - c0x) + 2 * u * (c2x - p1dx);
  let ty = 2 * om * (p1dy - c0y) + 2 * u * (c2y - p1dy);
  const tLen = Math.max(0.0001, Math.hypot(tx, ty));
  tx /= tLen; ty /= tLen;
  const nx = -ty, ny = tx;
  const angRad = ((Number(ang1Deg) || 0) * Math.PI) / 180;
  const cross = ru0x * ru1y - ru0y * ru1x;
  const innerSign = cross >= 0 ? 1 : -1;
    if (d * innerSign > 0 && Math.abs(angRad) > 0.35) {
    const bell = Math.sin(u * Math.PI);
    const maxIn = Math.max(18, J / Math.max(0.35, Math.tan(Math.min(1.28, Math.abs(angRad) * 0.5))));
    if (Math.abs(d) > maxIn * 0.90) {
      const dClamp = innerSign * (maxIn * 0.90 + (Math.abs(d) - maxIn * 0.90) * 0.48);
      d = d * (1 - bell) + dClamp * bell;
    }
  }
  return { x: bx + d * nx, y: by + d * ny };
}

function _construirMalla2HuesosPiro(p0, p1, p2, t0, ang0Deg, ang1Deg, opts) {
  const o = opts || {};
  const v0x = p1.x - p0.x, v0y = p1.y - p0.y, L0 = Math.max(1, Math.hypot(v0x, v0y));
  const u0x = v0x / L0, u0y = v0y / L0, n0x = -u0y, n0y = u0x;
  const v1x = p2.x - p1.x, v1y = p2.y - p1.y, L1 = Math.max(1, Math.hypot(v1x, v1y));
  const u1x = v1x / L1, u1y = v1y / L1, n1x = -u1y, n1y = u1x;
  const J = Math.max(10, Math.min(Number(o.jointRad) || 38, L0 * 0.44, L1 * 0.44));
  const halfW = Number(o.halfW) || 185;
  const padTop = Number(o.padTop) || 110;
  const padBot = Number(o.padBot) || 170;
    const cols = Number(o.cols) || 10;
  const stepsSeg = Number(o.segSteps) || 5;
  const stepsJoint = Number(o.jointSteps) || 12;
  const sList = [];
  const addSpan = function(a, b, steps, skipFirst) {
    for (let i = skipFirst ? 1 : 0; i <= steps; i++) sList.push(a + ((b - a) * i) / steps);
  };
  addSpan(-padTop, L0 - J, stepsSeg, false);
  addSpan(L0 - J, L0 + J, stepsJoint, true);
  addSpan(L0 + J, L0 + L1 + padBot, stepsSeg, true);
  const rows = sList.length;
  const posArr = new Float32Array(rows * (cols + 1) * 2);
  const uvArr = new Float32Array(rows * (cols + 1) * 2);
  let ptr = 0;
  for (let r = 0; r < rows; r++) {
    const s = sList[r];
    let cx, cy, nx, ny;
    if (s <= L0) {
      cx = p0.x + u0x * s; cy = p0.y + u0y * s; nx = n0x; ny = n0y;
    } else {
      const s2 = s - L0;
      cx = p1.x + u1x * s2; cy = p1.y + u1y * s2; nx = n1x; ny = n1y;
    }
    if (s > L0 - J && s < L0 + J) {
      const fN = (s - (L0 - J)) / (2 * J);
      const bxN = n0x * (1 - fN) + n1x * fN, byN = n0y * (1 - fN) + n1y * fN;
      const bLen = Math.max(0.0001, Math.hypot(bxN, byN));
      nx = bxN / bLen; ny = byN / bLen;
    }
    for (let c = 0; c <= cols; c++) {
      const dOff = -halfW + (2 * halfW * c) / cols;
      const qx = cx + nx * dOff, qy = cy + ny * dOff;
      const defPt = deformarPuntoCurva2HuesosPiro(qx, qy, p0, p1, p2, t0, ang0Deg, ang1Deg, J);
      posArr[ptr] = defPt.x; posArr[ptr + 1] = defPt.y;
      uvArr[ptr] = qx / 1000; uvArr[ptr + 1] = qy / 1600;
      ptr += 2;
    }
  }
  const idxArr = new Uint16Array((rows - 1) * cols * 6);
  let ip = 0, stride = cols + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      const i0 = r * stride + c, i1 = i0 + 1, i2 = i0 + stride, i3 = i2 + 1;
      idxArr[ip++] = i0; idxArr[ip++] = i1; idxArr[ip++] = i2;
      idxArr[ip++] = i1; idxArr[ip++] = i3; idxArr[ip++] = i2;
    }
  }
  return { pos: posArr, uv: uvArr, idx: idxArr };
}

function _dibujarMallaCanvas2DFallbackPiro(ctx, imgSrc, malla) {
  const pos = malla.pos, uv = malla.uv, idx = malla.idx;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 2, b = idx[i + 1] * 2, c = idx[i + 2] * 2;
    const x0 = pos[a], y0 = pos[a + 1], x1 = pos[b], y1 = pos[b + 1], x2 = pos[c], y2 = pos[c + 1];
    const u0 = uv[a] * 1000, v0 = uv[a + 1] * 1600, u1 = uv[b] * 1000, v1 = uv[b + 1] * 1600, u2 = uv[c] * 1000, v2 = uv[c + 1] * 1600;
    const denom = (u0 * (v1 - v2) + u1 * (v2 - v0) + u2 * (v0 - v1));
    if (Math.abs(denom) < 0.001) continue;
    const m11 = (x0 * (v1 - v2) + x1 * (v2 - v0) + x2 * (v0 - v1)) / denom;
    const m12 = (y0 * (v1 - v2) + y1 * (v2 - v0) + y2 * (v0 - v1)) / denom;
    const m21 = (x0 * (u2 - u1) + x1 * (u0 - u2) + x2 * (u1 - u0)) / denom;
    const m22 = (y0 * (u2 - u1) + y1 * (u0 - u2) + y2 * (u1 - u0)) / denom;
    const dx = (x0 * (u1 * v2 - u2 * v1) + x1 * (u2 * v0 - u0 * v2) + x2 * (u0 * v1 - u1 * v0)) / denom;
    const dy = (y0 * (u1 * v2 - u2 * v1) + y1 * (u2 * v0 - u0 * v2) + y2 * (u0 * v1 - u1 * v0)) / denom;
            const crossT = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    const sgnT = crossT >= 0 ? 1 : -1;
    const outNorm = function(ax, ay, bx, by) {
      const dxE = bx - ax, dyE = by - ay, lenE = Math.hypot(dxE, dyE) || 1;
      return { x: (dyE / lenE) * sgnT, y: (-dxE / lenE) * sgnT };
    };
    const n01 = outNorm(x0, y0, x1, y1), n12 = outNorm(x1, y1, x2, y2), n20 = outNorm(x2, y2, x0, y0);
    const shiftV = function(vx, vy, nA, nB) {
      const sx = nA.x + nB.x, sy = nA.y + nB.y;
      const d = Math.max(0.35, 1 + nA.x * nB.x + nA.y * nB.y);
      let ox = (sx * 1.25) / d, oy = (sy * 1.25) / d;
      const ol = Math.hypot(ox, oy);
      if (ol > 2.6) { ox = (ox / ol) * 2.6; oy = (oy / ol) * 2.6; }
      return [vx + ox, vy + oy];
    };
    const p0e = shiftV(x0, y0, n20, n01), p1e = shiftV(x1, y1, n01, n12), p2e = shiftV(x2, y2, n12, n20);
    ctx.save();
    ctx.beginPath(); ctx.moveTo(p0e[0], p0e[1]); ctx.lineTo(p1e[0], p1e[1]); ctx.lineTo(p2e[0], p2e[1]); ctx.closePath(); ctx.clip();
    ctx.transform(m11, m12, m21, m22, dx, dy);
    ctx.drawImage(imgSrc, 0, 0, 1000, 1600);
    ctx.restore();
  }
}

export function dibujarMalla2HuesosPiro(ctx, imgSrc, texKey, p0, p1, p2, t0, ang0Deg, ang1Deg, opts) {
  if (!ctx || !imgSrc) return false;
  if (Math.abs(Number(ang1Deg) || 0) < 0.35) {
    ctx.save();
    ctx.translate(t0.x, t0.y);
    if (Math.abs(Number(ang0Deg) || 0) > 0.01) ctx.rotate(((Number(ang0Deg) || 0) * Math.PI) / 180);
    ctx.drawImage(imgSrc, -p0.x, -p0.y, 1000, 1600);
    ctx.restore();
    return true;
  }
  const gl = (imgSrc._corsOk !== false) ? _initWebGLMallaPiro() : null;
  const optsMalla = gl ? opts : Object.assign({}, opts || {}, { cols: Math.min(Number(opts && opts.cols) || 10, 4), jointSteps: 6, segSteps: 3 });
  const malla = _construirMalla2HuesosPiro(p0, p1, p2, t0, ang0Deg, ang1Deg, optsMalla);
  if (gl) {
    try {
      const tex = _obtenerTexturaGlPiro(gl, imgSrc, texKey || imgSrc.src || 'tex_tmp');
      gl.useProgram(_meshProg);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(_meshLocTex, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, _meshPosBuf);
      gl.bufferData(gl.ARRAY_BUFFER, malla.pos, gl.STREAM_DRAW);
      gl.enableVertexAttribArray(_meshLocPos);
      gl.vertexAttribPointer(_meshLocPos, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, _meshUvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, malla.uv, gl.STREAM_DRAW);
      gl.enableVertexAttribArray(_meshLocUv);
      gl.vertexAttribPointer(_meshLocUv, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, _meshIdxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, malla.idx, gl.STREAM_DRAW);
      gl.drawElements(gl.TRIANGLES, malla.idx.length, gl.UNSIGNED_SHORT, 0);
      ctx.drawImage(_meshGlCv, 0, 0, 1000, 1600);
      return true;
    } catch (eR) {}
  }
  _meshGlFallbackAvisos++; if (!_meshGlPerdido && !gl && imgSrc._corsOk !== false) { _meshGlModo = 'canvas2d'; if (_meshGlFallbackAvisos === 1 && typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') { try { window.dispatchEvent(new CustomEvent('piro:webgl-status', { detail: { motor: 'canvas2d', webglActivo: false } })); } catch (eEv2) {} } }
  try { _dibujarMallaCanvas2DFallbackPiro(ctx, imgSrc, malla); return true; } catch (eF) { return false; }
}

function _obtenerLimbUnificadoPiro(imSup, imInf, ptRootB, ptMidB, codoW, ajSup, ajInf, soldarOn) {
  if (!imSup || !imInf || typeof document === 'undefined') return null;
  const kAj = JSON.stringify([ajSup || null, ajInf || null]);
  const bakeKey = 'bake|' + (imSup.src || 's') + '|' + (imInf.src || 'i') + '|' + Math.round(ptRootB.x) + ',' + Math.round(ptRootB.y) + '|' + Math.round(ptMidB.x) + ',' + Math.round(ptMidB.y) + '|' + Math.round(Number(codoW) || 0) + '|' + (soldarOn ? '1' : '0') + '|' + kAj;
  const hit = lruGet(_limbBakeCache, bakeKey);
  if (hit) return hit;
  const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 1600;
  const c = cv.getContext('2d');
  c.save(); aplicarTransformAjuste(c, ajSup, ptRootB.x, ptRootB.y); c.drawImage(imSup, 0, 0, 1000, 1600); c.restore();
  const imInfW = soldarOn ? obtenerPiezaSoldadaPiroV2(imInf, ptMidB, codoW) : imInf;
  c.save(); aplicarTransformAjuste(c, ajInf, ptMidB.x, ptMidB.y); c.drawImage(imInfW, 0, 0, 1000, 1600); c.restore();
  cv._corsOk = (imSup._corsOk !== false && imInf._corsOk !== false);
  cv._bakeKey = bakeKey;
  lruSet(_limbBakeCache, bakeKey, cv, 48);
  return cv;
}

// =========================================================================
// FASE 3 PIRO v2: COMPOSITOR CINEMATOGRAFICO (LUZ, RIM LIGHT, DOF, SMEAR, GRANO)
// =========================================================================
const _luzEscCache = new Map();
let _actorFxCv = null, _rimTmpCv = null, _granoTileCv = null;

let _bloomCv = null, _bloomBlurCv = null, _dofTmpCv = null, _piroFullFxActivo = true;

function _dibujarBlurOffscreenPiro(ctx, imgSrc, dx, dy, dw, dh, blurPx) {
  if (!ctx || !imgSrc || typeof document === 'undefined') return false;
  const b = Math.max(0.5, Number(blurPx) || 1);
  const factor = Math.max(1.6, Math.min(8, 1 + b * 1.15));
  const tw = Math.max(24, Math.min(640, Math.round(Math.abs(dw) / factor)));
  const th = Math.max(24, Math.min(640, Math.round(Math.abs(dh) / factor)));
  _dofTmpCv = _asegurarCanvasCinePiro(_dofTmpCv, tw, th);
  const dc = _dofTmpCv.getContext('2d');
  dc.setTransform(1, 0, 0, 1, 0, 0);
  dc.globalCompositeOperation = 'source-over';
  dc.globalAlpha = 1;
  dc.imageSmoothingEnabled = true;
  dc.clearRect(0, 0, tw, th);
  dc.drawImage(imgSrc, 0, 0, tw, th);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(_dofTmpCv, 0, 0, tw, th, dx, dy, dw, dh);
  ctx.restore();
  return true;
}

function _ruidoOrganicoPiro(t, seed) {
  const s = Number(seed) || 1.7;
  return Math.sin(t * 1.13 + s) * 0.50 + Math.sin(t * 2.41 + s * 1.9) * 0.32 + Math.sin(t * 4.37 + s * 0.6) * 0.18;
}

function _aplicarSombraVolumetricaActorPiro(ac, cfg, W, H, luz) {
  if (!luz) return;
  const sc = Number(cfg.scale) || 0.44;
  const cx = Number(cfg.x) || (W / 2), cy = Number(cfg.y) || (H * 0.55);
  const span = Math.max(90, 320 * sc);
  const dir = luz.rimDirX || 1;
  ac.save();
  ac.globalCompositeOperation = 'source-atop';
  const gDir = ac.createLinearGradient(cx + dir * span, cy - span * 0.35, cx - dir * span, cy + span * 0.55);
  const fOsc = luz.esOscura ? 0.36 : 0.20;
  gDir.addColorStop(0, 'rgba(0,0,0,0)');
  gDir.addColorStop(0.55, 'rgba(8,14,28,' + (fOsc * 0.35).toFixed(3) + ')');
  gDir.addColorStop(1, 'rgba(4,8,18,' + fOsc.toFixed(3) + ')');
  ac.fillStyle = gDir;
  ac.fillRect(0, 0, W, H);
  ac.restore();
}

function _dibujarGoboAnimadoPiro(ctx, goboId, W, H, tSeg, soloSobreActor) {
  const id = String(goboId || '').trim().toLowerCase();
  if (!id || id === 'ninguno') return;
  const t = Math.max(0, Number(tSeg) || 0);
  ctx.save();
  if (soloSobreActor) ctx.globalCompositeOperation = 'source-atop';
  if (id === 'pantalla') {
    const flk = 0.55 + 0.45 * (Math.sin(t * 17.3) * 0.4 + Math.sin(t * 7.1) * 0.6);
    const gP = ctx.createRadialGradient(W * 0.5, H * 0.46, 12, W * 0.5, H * 0.48, Math.max(W, H) * 0.68);
    gP.addColorStop(0, 'rgba(80,210,255,' + (0.20 * flk).toFixed(3) + ')');
    gP.addColorStop(1, 'rgba(10,30,60,0)');
    if (!soloSobreActor) ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = gP; ctx.fillRect(0, 0, W, H);
  } else if (id === 'persianas') {
    if (!soloSobreActor) ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = 'rgba(6,10,22,0.34)';
    const paso = Math.max(24, Math.round(H / 16));
    ctx.translate(W / 2, H / 2); ctx.rotate(-0.18); ctx.translate(-W / 2, -H / 2);
    for (let y = -H * 0.3; y < H * 1.3; y += paso) ctx.fillRect(-W * 0.3, y, W * 1.6, Math.round(paso * 0.44));
  } else if (id === 'lluvia_vidrio') {
    ctx.strokeStyle = 'rgba(175,220,255,0.22)'; ctx.lineWidth = 2;
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 97 + t * 55) % (W + 120)) - 60;
      const sy = ((i * 151 + t * (280 + (i % 5) * 45)) % (H + 140)) - 70;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - 10, sy + 42); ctx.stroke();
    }
  } else if (id === 'patrulla') {
    const fase = Math.sin(t * 9.5);
    const esRojo = fase >= 0;
    const intens = Math.pow(Math.abs(fase), 1.4) * 0.24;
    if (!soloSobreActor) ctx.globalCompositeOperation = 'screen';
    const gx = esRojo ? W * 0.18 : W * 0.82;
    const gPol = ctx.createRadialGradient(gx, H * 0.35, 10, gx, H * 0.45, Math.max(W, H) * 0.85);
    gPol.addColorStop(0, esRojo ? ('rgba(255,48,68,' + intens.toFixed(3) + ')') : ('rgba(48,135,255,' + intens.toFixed(3) + ')'));
    gPol.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gPol; ctx.fillRect(0, 0, W, H);
  } else if (id === 'emergencia') {
    const pul = 0.5 + 0.5 * Math.sin(t * 4.4);
    if (!soloSobreActor) ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = 'rgba(239,35,50,' + (0.06 + pul * 0.16).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

function _aplicarBloomHalationPiro(ctx, W, H, fuerza) {
  if (typeof document === 'undefined' || !fuerza || fuerza <= 0.01) return;
  try {
    const bw = Math.max(64, Math.round(W / 4)), bh = Math.max(64, Math.round(H / 4));
    _bloomCv = _asegurarCanvasCinePiro(_bloomCv, bw, bh);
    _bloomBlurCv = _asegurarCanvasCinePiro(_bloomBlurCv, bw, bh);
    const bc = _bloomCv.getContext('2d', { willReadFrequently: true });
    bc.clearRect(0, 0, bw, bh);
    bc.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, 0, 0, bw, bh);
    const id = bc.getImageData(0, 0, bw, bh), d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      if (lum < 178) { d[i] = 0; d[i + 1] = 0; d[i + 2] = 0; d[i + 3] = 0; }
      else { const k = (lum - 178) / 77; d[i] = Math.round(d[i] * k); d[i + 1] = Math.round(d[i + 1] * k); d[i + 2] = Math.round(d[i + 2] * k); d[i + 3] = 255; }
    }
    bc.putImageData(id, 0, 0);
    const b2 = _bloomBlurCv.getContext('2d');
    b2.clearRect(0, 0, bw, bh);
    b2.save();
    if (_dibujarBlurOffscreenPiro(b2, _bloomCv, 0, 0, bw, bh, 4.5)) { b2.restore(); ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = Math.min(0.42, fuerza); ctx.drawImage(_bloomBlurCv, 0, 0, W, H); ctx.restore(); return; }
    b2.drawImage(_bloomCv, 0, 0);
    b2.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.42, fuerza);
    ctx.drawImage(_bloomBlurCv, 0, 0, W, H);
    ctx.restore();
  } catch (eBl) {}
}

function _limpiarRecursosCinePiro(liberarCanvases) {
  if (liberarCanvases) {
    if (_actorFxCv) { _actorFxCv.width = 1; _actorFxCv.height = 1; _actorFxCv = null; }
    if (_rimTmpCv) { _rimTmpCv.width = 1; _rimTmpCv.height = 1; _rimTmpCv = null; }
    if (_bloomCv) { _bloomCv.width = 1; _bloomCv.height = 1; _bloomCv = null; }
    if (_bloomBlurCv) { _bloomBlurCv.width = 1; _bloomBlurCv.height = 1; _bloomBlurCv = null; }
    if (_dofTmpCv) { _dofTmpCv.width = 1; _dofTmpCv.height = 1; _dofTmpCv = null; }
    if (_granoTileCv) { _granoTileCv.width = 1; _granoTileCv.height = 1; _granoTileCv = null; }
  }
  _luzEscCache.clear();
}

function _asegurarCanvasCinePiro(refCv, W, H) {
  if (typeof document === 'undefined') return null;
  let cv = refCv;
  if (!cv) cv = document.createElement('canvas');
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  return cv;
}

export function analizarLuzEscenarioPiro(imRef, escObj, sc) {
  const txtLuz = [escObj && escObj.iluminacion, escObj && escObj.nombre, sc && sc.atmosfera].filter(Boolean).join(' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const key = ((imRef && imRef.src) || 'sin_img') + '|' + txtLuz;
  const hit = lruGet(_luzEscCache, key);
  if (hit) return hit;
  let amb = [210, 220, 232], rim = [180, 224, 255], lum = 135, rimDirX = 1;
  let muestreado = false;
  if (imRef && imRef._corsOk !== false && typeof document !== 'undefined') {
    try {
      const sCv = document.createElement('canvas'); sCv.width = 24; sCv.height = 24;
      const sCtx = sCv.getContext('2d', { willReadFrequently: true });
      sCtx.drawImage(imRef, 0, 0, 24, 24);
      const d = sCtx.getImageData(0, 0, 24, 24).data;
      let rS = 0, gS = 0, bS = 0, cnt = 0, lIzq = 0, lDer = 0;
      let rimR = 0, rimG = 0, rimB = 0, rimCnt = 0;
      for (let y = 0; y < 24; y++) {
        for (let x = 0; x < 24; x++) {
          const i = (y * 24 + x) * 4;
          if (d[i + 3] < 120) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2], l = (r * 0.3 + g * 0.59 + b * 0.11);
          rS += r; gS += g; bS += b; cnt++;
          if (x < 12) lIzq += l; else lDer += l;
          if (l > 145) { rimR += r; rimG += g; rimB += b; rimCnt++; }
        }
      }
      if (cnt > 12) {
        amb = [Math.round(rS / cnt), Math.round(gS / cnt), Math.round(bS / cnt)];
        lum = Math.round(amb[0] * 0.3 + amb[1] * 0.59 + amb[2] * 0.11);
        rimDirX = lDer >= lIzq ? 1 : -1;
        if (rimCnt > 4) {
          const rr = Math.round(rimR / rimCnt), rg = Math.round(rimG / rimCnt), rb = Math.round(rimB / rimCnt);
          rim = [Math.min(255, Math.round(rr * 1.15 + 35)), Math.min(255, Math.round(rg * 1.15 + 35)), Math.min(255, Math.round(rb * 1.15 + 35))];
        } else {
          rim = [Math.min(255, amb[0] + 85), Math.min(255, amb[1] + 95), Math.min(255, amb[2] + 115)];
        }
        muestreado = true;
      }
    } catch (eL) {}
  }
  if (!muestreado) {
    if (/(emergenc|alerta|roja|rojo|fuego|alarma)/.test(txtLuz)) { amb = [150, 72, 72]; rim = [255, 130, 120]; lum = 78; }
    else if (/(noche|oscuro|bunker|servidor|subsuelo|sotano|laboratorio|fluoresc|fria|neon|cyber|espacio|lunar)/.test(txtLuz)) { amb = [92, 132, 178]; rim = [135, 215, 255]; lum = 84; }
    else if (/(atardecer|tungsteno|calida|bar|cafe|oficina|madera|dorado)/.test(txtLuz)) { amb = [215, 170, 125]; rim = [255, 224, 165]; lum = 128; }
    else if (/(dia|parque|sol|exterior|estudio|noticias|tv)/.test(txtLuz)) { amb = [235, 240, 248]; rim = [255, 250, 232]; lum = 185; }
  }
  const esOscura = lum < 118;
  const ambAlpha = esOscura ? Math.min(0.26, 0.14 + ((118 - lum) / 118) * 0.12) : Math.max(0.06, 0.12 - ((lum - 118) / 260) * 0.06);
  const rimAlpha = esOscura ? 0.44 : 0.24;
  const perfil = {
    ambCss: 'rgb(' + amb[0] + ',' + amb[1] + ',' + amb[2] + ')',
    rimCss: 'rgb(' + rim[0] + ',' + rim[1] + ',' + rim[2] + ')',
    hazeCss: 'rgba(' + amb[0] + ',' + amb[1] + ',' + amb[2] + ',' + (esOscura ? '0.16' : '0.09') + ')',
    ambAlpha: Number(ambAlpha.toFixed(3)),
    rimAlpha: Number(rimAlpha.toFixed(3)),
    rimDirX: rimDirX,
    lum: lum,
    esOscura: esOscura
  };
  lruSet(_luzEscCache, key, perfil, 32);
  return perfil;
}

export function obtenerSuelasBaseRigPiro(per, pivS, cabKey) {
  const vistaS = vistaIdDesdeCabezaPiro(cabKey);
  const esV3S = Boolean(per && per.rig_estandar === 'v3');
  const segsS = per ? resolverSegmentosRigVistaPiro(per, vistaS, { estrictoV3: esV3S }) : null;
  const trasOcultoS = segsS ? (segsS.pierna_tras_sup.visibilidad === 'oculto') : (vistaS === 'perfil');
  const yPivD = pivS ? pivS.pie_delantero.y : 1465;
  const yPivT = pivS ? pivS.pie_trasero.y : 1465;
  let yDel = yPivD, yTras = yPivT;
  let bD = 0, bT = 0, bC = 0;
  const ms = per ? parsearMoldes(per) : null;
  let zs = ms && (ms[cabKey || 'cabeza_base'] || {}).zonas;
  if (!zs && per) {
    let rawM = null;
    if (per.pivotes && typeof per.pivotes === 'object') rawM = per.pivotes;
    else if (per.pivotes_json) { try { rawM = JSON.parse(per.pivotes_json); } catch (eM) {} }
    const ctxM = per._contexto_v3 || {}, poseM = ctxM.pose || 'pose_a', encM = ctxM.encuadre || 'cuerpo_entero';
    const estrM = rawM && rawM._moldes_estrictos && rawM._moldes_estrictos[vistaS + '|' + poseM + '|' + encM];
    if (estrM && estrM.zonas) zs = estrM.zonas;
  }
  const sd = pivS?.pie_delantero, st = pivS?.pie_trasero;
  if (zs) {
    const leerBot = function(zk) {
      const c = zs[zk] && zs[zk].caja;
      if (c && c.h > 40) { const bot = c.y + c.h; if (bot > 1150 && bot <= 1595) return Math.round(bot); }
      return 0;
    };
    bD = leerBot('pierna_del_inf');
    bT = trasOcultoS ? 0 : leerBot('pierna_tras_inf');
    bC = leerBot('cuerpo');
    if (bD && !sd?.marcado) yDel = bD;
    if (!trasOcultoS && bT && !st?.marcado) yTras = bT;
  }
  let yBase = trasOcultoS ? yDel : Math.max(yDel, yTras);
  if (!bD && !bT && bC > yBase) yBase = bC;
  if (!bD && !sd?.marcado && yBase > yDel) yDel = yBase;
  if (!trasOcultoS && !bT && !st?.marcado && yBase > yTras) yTras = yBase;
  return {
    ySueloBase: Math.round(yBase),
    yDel: Math.round(yDel),
    yTras: Math.round(trasOcultoS ? yDel : yTras),
    origenDel: sd?.marcado ? sd.origen : (bD ? 'caja_calzado' : bC ? 'caja_cuerpo' : 'default'),
    origenTras: trasOcultoS ? 'oculto' : (st?.marcado ? st.origen : (bT ? 'caja_calzado' : bC ? 'caja_cuerpo' : 'default'))
  };
}
function rotarSuela2HuesosPiro(pC, pR, pS, rM, rK) {
  const a0 = (rM * Math.PI) / 180, a1 = ((rM + rK) * Math.PI) / 180;
  const rx = pC.x + (pR.x - pC.x) * Math.cos(a0) - (pR.y - pC.y) * Math.sin(a0);
  const ry = pC.y + (pR.x - pC.x) * Math.sin(a0) + (pR.y - pC.y) * Math.cos(a0);
  return { x: rx + (pS.x - pR.x) * Math.cos(a1) - (pS.y - pR.y) * Math.sin(a1), y: ry + (pS.x - pR.x) * Math.sin(a1) + (pS.y - pR.y) * Math.cos(a1) };
}
function rotarRigidoTorsoPiro(pt, rotDeg) {
  const r = Number(rotDeg) || 0;
  if (!pt || Math.abs(r) < 1e-6) return { x: pt ? pt.x : 500, y: pt ? pt.y : 1465 };
  const a = (r * Math.PI) / 180, ca = Math.cos(a), sa = Math.sin(a);
  const dx = pt.x - 500, dy = pt.y - 880;
  return { x: 500 + dx * ca - dy * sa, y: 880 + dx * sa + dy * ca };
}
function calcularRotCueRigidoPiro(per, rotCueDeg) {
  const rotCue = Number(rotCueDeg) || 0;
  const usaMalla = Boolean(per && per.malla_deformable !== false);
  const rotSpine = (usaMalla && Math.abs(rotCue) > 0.2 && Math.abs(rotCue) <= 24) ? rotCue : 0;
  return rotSpine !== 0 ? 0 : rotCue;
}
function resolverIk2HuesosConDipPiro(pC, pR, pS, txPostRot, ySueloBase, rotRigDeg, bendSignOpt) {
  const bendSign = bendSignOpt === -1 ? -1 : 1;
  const L0 = Math.max(1, Math.hypot(pR.x - pC.x, pR.y - pC.y));
  const L1 = Math.max(1, Math.hypot(pS.x - pR.x, pS.y - pR.y));
  const maxReach = (L0 + L1) - 1.5;
  const pCRot = rotarRigidoTorsoPiro(pC, rotRigDeg);
  const dxRot = txPostRot - pCRot.x;
  let ryTgt = pCRot.y;
  if (Math.abs(dxRot) < maxReach - 1.0) {
    const maxDy = Math.sqrt(Math.max(1.0, maxReach * maxReach - dxRot * dxRot));
    ryTgt = Math.min(ySueloBase, pCRot.y + maxDy);
  }
  const targetRig = rotarRigidoTorsoPiro({ x: txPostRot, y: ryTgt }, -rotRigDeg);
  const th0Rest = Math.atan2(pR.y - pC.y, pR.x - pC.x);
  const th1Rest = Math.atan2(pS.y - pR.y, pS.x - pR.x);
  const tx = targetRig.x - pC.x, ty = targetRig.y - pC.y;
  const distRaw = Math.hypot(tx, ty);
  const minD = Math.abs(L0 - L1) + 2.0;
  const maxD = (L0 + L1) - 0.05;
  const dist = Math.max(minD, Math.min(maxD, distRaw));
  const errReachRig = distRaw > maxD ? (distRaw - maxD) : (distRaw < minD ? (minD - distRaw) : 0);
  const phiTarget = Math.atan2(ty, tx);
  const cosAlpha = Math.max(-1, Math.min(1, (L0 * L0 + dist * dist - L1 * L1) / (2 * L0 * dist)));
  const alpha = Math.acos(cosAlpha);
  const cosBeta = Math.max(-1, Math.min(1, (dist * dist - L0 * L0 - L1 * L1) / (2 * L0 * L1)));
  const beta = Math.acos(cosBeta);
  const th0 = phiTarget - bendSign * alpha;
  const th1 = th0 + bendSign * beta;
  const normDeg = function(d) { return ((((d + 180) % 360) + 360) % 360) - 180; };
  const rM = normDeg(((th0 - th0Rest) * 180) / Math.PI);
  const rK = normDeg((((th1 - th1Rest) - (th0 - th0Rest)) * 180) / Math.PI);
  const pChk = rotarSuela2HuesosPiro(pC, pR, pS, rM, rK);
  const rChk = rotarRigidoTorsoPiro(pChk, rotRigDeg);
  return { rM: rM, rK: rK, errReachRig: errReachRig, pChk: pChk, rChk: rChk };
}
function evaluarPoseCaminataVistaPiro(actDef, tPhase, tEnvRel, durEv, vistaId, perfilCamOpt) {
  const pf = perfilCamOpt || null;
  const neutro = !pf || pf.esNeutro !== false;
  const durBase = Math.max(0.2, Number(actDef && actDef.durCiclo) || 1.16);
  const dur = neutro ? durBase : (durBase / Math.max(0.5, Number(pf.ritmo) || 1));
  const tPh = ((Number(tPhase) % dur) + dur) % dur;
  const tPhRaw = neutro ? tPh : ((tPh / dur) * durBase);
  const psRaw = interpolarActuacion(actDef, tPhRaw, 0, true);
  if (!psRaw) return null;
  const rIn = Number(actDef.rampInSeg) || 0.22;
  const rOut = Number(actDef.rampOutSeg) || 0.22;
  const dEv = Number(durEv) || 0;
  const tER = Math.max(0, Number(tEnvRel) || 0);
  const envIn = rIn > 0 ? evaluarCurvaPiro('easeInOut', Math.min(1, tER / rIn)) : 1;
  const envOut = (rOut > 0 && dEv > 0) ? evaluarCurvaPiro('easeInOut', Math.min(1, Math.max(0, dEv - tER) / rOut)) : 1;
  const env = envIn * envOut;
  const uCiclo = tPh / dur;
  if (vistaId === 'frente' || vistaId === 'espalda') {
    const fase = Math.sin(uCiclo * Math.PI * 2);
    if (neutro) {
      return {
        modo: 'profundidad',
        rotCuerpo: 0,
        rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0,
        scaleX: 1,
        scaleY: 1 + Math.abs(fase) * 0.006 * env,
        liftDel: Math.max(0, -fase) * 26 * env,
        liftTras: Math.max(0, fase) * 26 * env,
        faseProfundidad: Number((Math.abs(fase) * env).toFixed(3))
      };
    }
    const kRebP = pf.rebote;
    return {
      modo: 'profundidad',
      rotCuerpo: 0,
      rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0,
      scaleX: 1,
      scaleY: 1 + Math.abs(fase) * 0.006 * kRebP * env,
      liftDel: Math.max(0, -fase) * 26 * kRebP * env,
      liftTras: Math.max(0, fase) * 26 * kRebP * env,
      faseProfundidad: Number((Math.abs(fase) * env).toFixed(3))
    };
  }
  const kAng = vistaId === 'perfil' ? 1.15 : 1.0;
  if (neutro) {
    return {
      modo: 'lateral',
      rotCuerpo: (psRaw.rotCuerpo || 0) * env,
      rotMusloDel: (psRaw.rotMusloDel || 0) * env * kAng,
      rotRodillaDel: (psRaw.rotRodillaDel || 0) * env * kAng,
      rotMusloTras: (psRaw.rotMusloTras || 0) * env * kAng,
      rotRodillaTras: (psRaw.rotRodillaTras || 0) * env * kAng,
      scaleX: 1 + ((psRaw.scaleX || 1) - 1) * env,
      scaleY: 1 + ((psRaw.scaleY || 1) - 1) * env,
      liftDel: 0, liftTras: 0, faseProfundidad: 0
    };
  }
  const kZ = pf.zancada, kReb = pf.rebote, kTor = pf.torso;
  const kKnee = kZ * (0.85 + 0.15 * kReb);
  return {
    modo: 'lateral',
    rotCuerpo: Math.max(-12, Math.min(16, (psRaw.rotCuerpo || 0) * kTor * env)),
    rotMusloDel: (psRaw.rotMusloDel || 0) * env * kAng * kZ,
    rotRodillaDel: (psRaw.rotRodillaDel || 0) * env * kAng * kKnee,
    rotMusloTras: (psRaw.rotMusloTras || 0) * env * kAng * kZ,
    rotRodillaTras: (psRaw.rotRodillaTras || 0) * env * kAng * kKnee,
    scaleX: 1 + ((psRaw.scaleX || 1) - 1) * kReb * env,
    scaleY: 1 + ((psRaw.scaleY || 1) - 1) * kReb * env,
    liftDel: 0, liftTras: 0, faseProfundidad: 0
  };
}
export function calcularPlanCaminata360Piro(per, cfg, pivAct, capsAct) {
  const spansRaw = cfg && Array.isArray(cfg.caminataSpans) ? cfg.caminataSpans : [];
  const actDef = ACTUACIONES_PIRO && ACTUACIONES_PIRO.caminar;
  const resVacio = { dxMundo: 0, ikActivo: false, ikPie: '', ikErrReachRig: 0, enVentanaGiro: false, rotCuerpoEf: null, rotMusloDel: null, rotRodillaDel: null, rotMusloTras: null, rotRodillaTras: null, liftDel: 0, liftTras: 0, faseProfundidad: 0, umbralPieY: 8, caminataDiag: null, spansDiag: [] };
  if (!spansRaw.length || !actDef || !per) return resVacio;
  const stepDtBase = Math.max(1 / 60, Math.min(1 / 12, Number(cfg.stepDtCaminata) || (1 / 24)));
  const esV3 = Boolean(cfg.estrictoV3 || per.rig_estandar === 'v3');
  const cabCur = cfg.cabeza || 'cabeza_base';
  const durCicloBase = Math.max(0.2, Number(actDef.durCiclo) || 1.16);
  const scRefVel = Number(cfg.scale) || 0.44;
  const perfBaseCfg = resolverPerfilCaminataEventoV3(per, cfg.perfilCaminata ? { caminata: cfg.perfilCaminata } : null);
  const tEvalGlobal = Number.isFinite(Number(cfg.tEvalCaminata)) ? Number(cfg.tEvalCaminata) : null;
  const cacheVista = {};
  const metaVista = function(sp) {
    const angSp = resolverAngulo360Piro(sp.angulo);
    const cabSp = (angSp && angSp.cabeza) ? angSp.cabeza : (sp.cabeza || cabCur);
    const vistaSp = vistaIdDesdeCabezaPiro(cabSp, sp.angulo);
    const flipSp = angSp ? Boolean(angSp.flipAuto) : Boolean(sp.flipX);
    const ck = cabSp + '|' + vistaSp;
    if (!cacheVista[ck]) {
      const pivSp = (cabSp === cabCur && pivAct) ? pivAct : parsearPivotes(per, cabSp);
      const suelasSp = obtenerSuelasBaseRigPiro(per, pivSp, cabSp);
      const capsSp = (capsAct && capsAct.vistaId === vistaSp && capsAct.estrictoV3 === esV3)
        ? capsAct
        : resolverCapacidadesRigPiro(per, vistaSp, { estrictoV3: esV3 });
      const baseOn = Boolean(cfg.piernas !== false && cfg.cuerpo !== 'cuerpo_sentado' && cfg.modoPiernas !== 'fijas');
      const trasOcSp = Boolean(capsSp.segmentos && capsSp.segmentos.pierna_tras_sup && capsSp.segmentos.pierna_tras_sup.visibilidad === 'oculto');
      cacheVista[ck] = {
        cab: cabSp, vista: vistaSp, piv: pivSp, suelas: suelasSp,
        usaDel: Boolean(baseOn && capsSp.piernasArtDel),
        usaTras: Boolean(baseOn && !trasOcSp && capsSp.piernasArtTras),
        trasOculto: trasOcSp,
        sDel0: { x: pivSp.pie_delantero.x, y: suelasSp.yDel },
        sTras0: { x: pivSp.pie_trasero.x, y: suelasSp.yTras }
      };
    }
    return Object.assign({ flip: flipSp, flipSign: flipSp ? -1 : 1 }, cacheVista[ck]);
  };
  const spans = spansRaw.filter(function(s) { return s && (Number(s.tFinEv || s.tFin || 0) - Number(s.t0 || 0)) > 1e-6; });
  if (!spans.length) return resVacio;
  const spansDiag = spans.map(function(s) {
    return { t0: Number((s.t0 || 0).toFixed(4)), tFin: Number((s.tFin || 0).toFixed(4)), tPhase0: Number((s.tPhase0 || 0).toFixed(4)), angulo: s.angulo || '', cabeza: s.cabeza || '' };
  });
  const grupos = [];
  for (let i = 0; i < spans.length; i++) {
    const s = spans[i];
    const gPrev = grupos.length ? grupos[grupos.length - 1] : null;
    if (gPrev && Math.abs(gPrev.tEv0 - Number(s.tEv0 !== undefined ? s.tEv0 : s.t0)) < 1e-4) gPrev.items.push(s);
    else grupos.push({ tEv0: Number(s.tEv0 !== undefined ? s.tEv0 : s.t0), durEv: Math.max(0, Number(s.durEv) || 0), items: [s] });
  }
  let dxMundo = 0;
  let ultEstado = null;
  for (let gi = 0; gi < grupos.length; gi++) {
    const gr = grupos[gi];
    const items = gr.items;
    const tStart = items[0].t0;
    const tFullEnd = items[items.length - 1].tFinEv !== undefined ? items[items.length - 1].tFinEv : items[items.length - 1].tFin;
    const tLim = tEvalGlobal !== null ? Math.min(tEvalGlobal, tFullEnd) : items[items.length - 1].tFin;
    if (tLim < tStart - 1e-6) continue;
    const perfGr = items[0].perfilCaminata ? normalizarPerfilCaminataV3(items[0].perfilCaminata) : perfBaseCfg;
    const neutroGr = perfGr.esNeutro !== false;
    const durCiclo = neutroGr ? durCicloBase : (durCicloBase / perfGr.ritmo);
    const subPasosGr = (!neutroGr && perfGr.ritmo > 1.25) ? 2 : 1;
    const stepDt = stepDtBase / subPasosGr;
    const umbralPieY = neutroGr ? 8 : Math.min(8, Math.max(4, 8 * perfGr.zancada * perfGr.zancada));
    const curvaGiro = function(u) { const _eG = evaluarCurvaPiro('easeInOut', u); return neutroGr ? _eG : (0.75 * u + 0.25 * _eG); };
    const metas = items.map(metaVista);
    const turns = [];
    for (let ti = 1; ti < items.length; ti++) {
      const mP = metas[ti - 1], mN = metas[ti];
      const latP = mP.vista !== 'frente' && mP.vista !== 'espalda';
      const latN = mN.vista !== 'frente' && mN.vista !== 'espalda';
      if (latP && latN && (mP.flip !== mN.flip || mP.vista !== mN.vista)) {
        const tfPrev = items[ti - 1].tFinEv !== undefined ? items[ti - 1].tFinEv : items[ti - 1].tFin;
        const tfNext = items[ti].tFinEv !== undefined ? items[ti].tFinEv : items[ti].tFin;
        const prevDur = Math.max(0.06, tfPrev - items[ti - 1].t0);
        const nextDur = Math.max(0.06, tfNext - items[ti].t0);
        turns.push({
          idx: ti,
          tGiro: items[ti].t0,
          preDur: Math.min(0.18, prevDur * 0.48),
          postDur: Math.min(0.16, nextDur * 0.46),
          flipChanged: mP.flip !== mN.flip,
          vistaPrev: mP.vista,
          vistaNext: mN.vista
        });
      }
    }
    for (let tj = 0; tj < turns.length - 1; tj++) {
      const tEnd1 = turns[tj].tGiro + turns[tj].postDur;
      const tStart2 = turns[tj + 1].tGiro - turns[tj + 1].preDur;
      if (tStart2 > tEnd1 && (tStart2 - tEnd1) <= 0.08) {
        const tMid = 0.5 * (tEnd1 + tStart2);
        turns[tj].postDur = tMid - turns[tj].tGiro;
        turns[tj + 1].preDur = turns[tj + 1].tGiro - tMid;
      }
    }
    const findItemIdx = function(ts) {
      for (let k = 0; k < items.length; k++) {
        const tfE = items[k].tFinEv !== undefined ? items[k].tFinEv : items[k].tFin;
        if (ts >= items[k].t0 - 1e-6 && ts < tfE - 1e-6) return k;
      }
      return items.length - 1;
    };
    const evalFkAt = function(ts, idx, phaseExtra) {
      const sp = items[idx], mt = metas[idx];
      const tPhaseBase = (Number(sp.tPhase0) || 0) + (ts - sp.t0);
      const tEnvRel = ts - gr.tEv0;
      const ps = evaluarPoseCaminataVistaPiro(actDef, tPhaseBase + phaseExtra, tEnvRel, gr.durEv, mt.vista, perfGr);
      const rotRigRaw = calcularRotCueRigidoPiro(per, ps ? ps.rotCuerpo : 0);
      const rotRig = (neutroGr || Math.abs(rotRigRaw) > 0.2) ? rotRigRaw : 0;
      const pDLoc = (ps && ps.modo === 'lateral' && mt.usaDel) ? rotarSuela2HuesosPiro(mt.piv.cadera_delantera, mt.piv.rodilla_delantera, mt.sDel0, ps.rotMusloDel, ps.rotRodillaDel) : mt.sDel0;
      const pTLoc = (ps && ps.modo === 'lateral' && (mt.usaTras || mt.trasOculto)) ? rotarSuela2HuesosPiro(mt.piv.cadera_trasera, mt.piv.rodilla_trasera, mt.sTras0, ps.rotMusloTras, ps.rotRodillaTras) : mt.sTras0;
      const rD = rotarRigidoTorsoPiro(pDLoc, rotRig);
      const rT = rotarRigidoTorsoPiro(pTLoc, rotRig);
      let pieInt = 'ambos';
      if (ps && ps.modo === 'lateral' && (mt.usaDel || mt.usaTras)) {
        if (!mt.usaTras) {
          pieInt = (Math.abs(rD.y - rT.y) > umbralPieY && rT.y > rD.y) ? 'trasero_oc' : 'delantero';
        } else if (Math.abs(rD.y - rT.y) > umbralPieY) {
          pieInt = rD.y >= rT.y ? 'delantero' : 'trasero';
        }
      }
      return { ps: ps, rotRig: rotRig, mt: mt, pDLoc: pDLoc, pTLoc: pTLoc, rD: rD, rT: rT, pieInt: pieInt };
    };
    // Los perfiles que combinan alta cadencia, zancada y rebote aplican control de pelvis en apoyo.
    const controlApoyoVeloz = !neutroGr && perfGr.ritmo > 1.25 && perfGr.zancada > 1.2 && perfGr.rebote > 1.15;
    let phaseExtra = 0;
    let activeTurn = null, turnAnchorWorldX = 0, turnPiePre = 'delantero', turnPiePost = 'delantero';
    let turnDxAtPre = 0, turnDxAtGiro = 0, turnDxTargetPost = 0, turnPhasePost = 0;
    let prevIdx = -1, prevPie = 'ambos', prevXD = 0, prevXT = 0, prevTs = tStart, prevDxVel = dxMundo, recorridoLatRig = 0, tLatAcum = 0, stanceAnchorPie = '', stanceAnchorWX = 0;
    const nSteps = Math.min(1440 * subPasosGr, Math.floor((tLim - tStart) / stepDt + 1e-6));
    const totalPasos = (tLim - (tStart + nSteps * stepDt)) > 1e-5 ? (nSteps + 1) : nSteps;
    for (let s = 0; s <= totalPasos; s++) {
      const ts = s <= nSteps ? (tStart + s * stepDt) : tLim;
      const dtPasoVel = s > 0 ? Math.max(0, ts - prevTs) : 0;
      const esUltimoPaso = (gi === grupos.length - 1) && (s === totalPasos) && (tEvalGlobal === null || tEvalGlobal <= tFullEnd + 1e-4);
      const idx = findItemIdx(ts);
      const mt = metas[idx];
      if (!mt.usaDel && !mt.usaTras) { prevIdx = idx; continue; }
      let curTurn = null, turnPhase = '';
      for (let ti = 0; ti < turns.length; ti++) {
        const tr = turns[ti];
        if (ts >= tr.tGiro - tr.preDur - 1e-5 && ts < tr.tGiro - 1e-5) { curTurn = tr; turnPhase = 'pre'; break; }
        if (ts >= tr.tGiro - 1e-5 && ts < tr.tGiro + tr.postDur - 1e-5) { curTurn = tr; turnPhase = 'post'; break; }
      }
      let fk = evalFkAt(ts, idx, phaseExtra);
      const sxPaso = (esUltimoPaso && Number(cfg.scaleX)) ? Number(cfg.scaleX) : (fk.ps ? fk.ps.scaleX : 1);
      const rotRigPaso = fk.rotRig;
      let xD = (fk.rD.x - 500) * sxPaso;
      let xT = (fk.rT.x - 500) * sxPaso;
      let ikRes = null;
      if (curTurn) { stanceAnchorPie = '';
        if (turnPhase === 'pre') {
          if (activeTurn !== curTurn) {
            const vieneDePost = Boolean(activeTurn && activeTurn !== curTurn);
            const prevAncPost = turnAnchorWorldX;
            const prevPiePost = turnPiePost;
            activeTurn = curTurn;
            if (!mt.usaTras) turnPiePre = 'delantero';
            else if (fk.pieInt === 'delantero' || fk.pieInt === 'trasero') turnPiePre = fk.pieInt;
            else turnPiePre = fk.rD.y >= fk.rT.y ? 'delantero' : 'trasero';
            if (vieneDePost && turnPiePre === prevPiePost) {
              turnAnchorWorldX = prevAncPost;
            } else {
              if (s > 0 && prevIdx === idx) {
                if (turnPiePre === 'delantero' && prevPie === 'delantero') dxMundo -= (xD - prevXD) * mt.flipSign;
                else if (turnPiePre === 'trasero' && prevPie === 'trasero') dxMundo -= (xT - prevXT) * mt.flipSign;
              }
              const xAncLoc = turnPiePre === 'delantero' ? xD : xT;
              turnAnchorWorldX = dxMundo + xAncLoc * mt.flipSign;
            }
            turnDxAtPre = dxMundo;
            turnDxAtGiro = curTurn.flipChanged ? turnAnchorWorldX : dxMundo;
            const mtNext = metas[curTurn.idx];
            if (!mtNext.usaTras) turnPiePost = 'delantero';
            else if (curTurn.flipChanged) turnPiePost = mt.usaTras ? (turnPiePre === 'delantero' ? 'trasero' : 'delantero') : 'trasero';
            else turnPiePost = turnPiePre;
            const tPostEnd = curTurn.tGiro + curTurn.postDur;
            const targetU = turnPiePost === 'delantero' ? 0.06 : 0.56;
            const spNext = items[curTurn.idx];
            const uBasePost = ((((Number(spNext.tPhase0) || 0) + (tPostEnd - spNext.t0)) % durCiclo) + durCiclo) % durCiclo / durCiclo;
            turnPhasePost = (((targetU - uBasePost) % 1) + 1) % 1 * durCiclo;
            const fkPE = evalFkAt(tPostEnd, curTurn.idx, turnPhasePost);
            const xPE = ((turnPiePost === 'delantero' ? fkPE.rD.x : fkPE.rT.x) - 500) * (fkPE.ps ? fkPE.ps.scaleX : 1);
            turnDxTargetPost = turnAnchorWorldX - xPE * mtNext.flipSign;
          }
          const uPre = Math.max(0, Math.min(1, (ts - (curTurn.tGiro - curTurn.preDur)) / Math.max(0.01, curTurn.preDur)));
          dxMundo = turnDxAtPre + (turnDxAtGiro - turnDxAtPre) * curvaGiro(uPre);
          const txPost = 500 + ((turnAnchorWorldX - dxMundo) * mt.flipSign) / Math.max(0.5, sxPaso);
          if (turnPiePre === 'delantero') {
            const sol = resolverIk2HuesosConDipPiro(mt.piv.cadera_delantera, mt.piv.rodilla_delantera, mt.sDel0, txPost, mt.suelas.ySueloBase, rotRigPaso, 1);
            ikRes = { pie: 'delantero', rMD: sol.rM, rRD: sol.rK, rMT: -3.0, rRT: 26.0, errReachRig: sol.errReachRig };
          } else {
            const sol = resolverIk2HuesosConDipPiro(mt.piv.cadera_trasera, mt.piv.rodilla_trasera, mt.sTras0, txPost, mt.suelas.ySueloBase, rotRigPaso, 1);
            ikRes = { pie: 'trasero', rMD: -3.0, rRD: 26.0, rMT: sol.rM, rRT: sol.rK, errReachRig: sol.errReachRig };
          }
          prevPie = turnPiePre;
          prevXD = turnPiePre === 'delantero' ? ((turnAnchorWorldX - dxMundo) * mt.flipSign) : xD;
          prevXT = turnPiePre === 'trasero' ? ((turnAnchorWorldX - dxMundo) * mt.flipSign) : xT;
        } else {
          if (activeTurn === curTurn) {
            phaseExtra = turnPhasePost;
            fk = evalFkAt(ts, idx, phaseExtra);
            xD = (fk.rD.x - 500) * sxPaso;
            xT = (fk.rT.x - 500) * sxPaso;
          }
          const uPost = Math.max(0, Math.min(1, (ts - curTurn.tGiro) / Math.max(0.01, curTurn.postDur)));
          dxMundo = turnDxAtGiro + (turnDxTargetPost - turnDxAtGiro) * curvaGiro(uPost);
          const txPost = 500 + ((turnAnchorWorldX - dxMundo) * mt.flipSign) / Math.max(0.5, sxPaso);
          if (turnPiePost === 'delantero') {
            const sol = resolverIk2HuesosConDipPiro(mt.piv.cadera_delantera, mt.piv.rodilla_delantera, mt.sDel0, txPost, mt.suelas.ySueloBase, fk.rotRig, 1);
            ikRes = { pie: 'delantero', rMD: sol.rM, rRD: sol.rK, rMT: fk.ps ? fk.ps.rotMusloTras : -3, rRT: Math.max(22, fk.ps ? fk.ps.rotRodillaTras : 26), errReachRig: sol.errReachRig };
          } else {
            const sol = resolverIk2HuesosConDipPiro(mt.piv.cadera_trasera, mt.piv.rodilla_trasera, mt.sTras0, txPost, mt.suelas.ySueloBase, fk.rotRig, 1);
            ikRes = { pie: 'trasero', rMD: fk.ps ? fk.ps.rotMusloDel : -3, rRD: Math.max(22, fk.ps ? fk.ps.rotRodillaDel : 26), rMT: sol.rM, rRT: sol.rK, errReachRig: sol.errReachRig };
          }
          prevPie = turnPiePost;
          prevXD = turnPiePost === 'delantero' ? ((turnAnchorWorldX - dxMundo) * mt.flipSign) : xD;
          prevXT = turnPiePost === 'trasero' ? ((turnAnchorWorldX - dxMundo) * mt.flipSign) : xT;
        }
      } else {
        const saleDeGiro = Boolean(activeTurn);
        activeTurn = null;
        if (!controlApoyoVeloz) {
          if (s > 0) {
            if (prevIdx === idx && fk.ps && fk.ps.modo === 'lateral') {
              if (fk.pieInt === 'delantero' && prevPie === 'delantero') dxMundo -= (xD - prevXD) * mt.flipSign;
              else if ((fk.pieInt === 'trasero' || fk.pieInt === 'trasero_oc') && (prevPie === 'trasero' || prevPie === 'trasero_oc')) dxMundo -= (xT - prevXT) * mt.flipSign;
            } else if (!neutroGr && prevIdx >= 0 && prevIdx !== idx && fk.ps && fk.ps.modo === 'profundidad') {
              const prevFlSign = metas[prevIdx] ? metas[prevIdx].flipSign : mt.flipSign;
              if (prevPie === 'delantero') dxMundo += (prevXD * prevFlSign) - (xD * mt.flipSign);
              else if (prevPie === 'trasero') dxMundo += (prevXT * prevFlSign) - (xT * mt.flipSign);
            }
          }
          prevPie = fk.pieInt; prevXD = xD; prevXT = xT;
        } else if (s > 0 && prevIdx >= 0 && prevIdx !== idx && fk.ps && fk.ps.modo === 'profundidad') {
          stanceAnchorPie = '';
          const prevFlSign = metas[prevIdx] ? metas[prevIdx].flipSign : mt.flipSign;
          if (prevPie === 'delantero') dxMundo += (prevXD * prevFlSign) - (xD * mt.flipSign);
          else if (prevPie === 'trasero') dxMundo += (prevXT * prevFlSign) - (xT * mt.flipSign);
          prevPie = fk.pieInt; prevXD = xD; prevXT = xT;
        } else if (fk.ps && fk.ps.modo === 'lateral') {
          if (fk.pieInt === 'delantero' || fk.pieInt === 'trasero') {
            const xCurSt = fk.pieInt === 'delantero' ? xD : xT;
            if (stanceAnchorPie !== fk.pieInt || prevIdx !== idx) {
              stanceAnchorPie = fk.pieInt;
              const heredaGiro = saleDeGiro && prevIdx === idx && prevPie === fk.pieInt;
              const xEntrada = heredaGiro ? (fk.pieInt === 'delantero' ? prevXD : prevXT) : xCurSt;
              stanceAnchorWX = dxMundo + xEntrada * mt.flipSign;
            }
            {
              const dxFkSt = stanceAnchorWX - xCurSt * mt.flipSign;
              const ddxSt = dxFkSt - dxMundo;
              // Acota el avance de la pelvis en espacio del rig, no el umbral de auditoría.
              // La pierna de apoyo mantiene su ancla mundial mediante IK.
              const avanceMaxRig = 540 * Math.max(0, ts - prevTs);
              const avanceRig = ddxSt * mt.flipSign;
              if (avanceRig < 0 || avanceRig > avanceMaxRig) {
                dxMundo += Math.min(avanceMaxRig, Math.max(0, avanceRig)) * mt.flipSign;
                const txPostSt = 500 + ((stanceAnchorWX - dxMundo) * mt.flipSign) / Math.max(0.5, sxPaso);
                if (fk.pieInt === 'delantero') {
                  const solSt = resolverIk2HuesosConDipPiro(mt.piv.cadera_delantera, mt.piv.rodilla_delantera, mt.sDel0, txPostSt, mt.suelas.ySueloBase, rotRigPaso, 1);
                  ikRes = { pie: 'delantero', rMD: solSt.rM, rRD: solSt.rK, rMT: fk.ps.rotMusloTras, rRT: fk.ps.rotRodillaTras, errReachRig: solSt.errReachRig };
                } else {
                  const solSt = resolverIk2HuesosConDipPiro(mt.piv.cadera_trasera, mt.piv.rodilla_trasera, mt.sTras0, txPostSt, mt.suelas.ySueloBase, rotRigPaso, 1);
                  ikRes = { pie: 'trasero', rMD: fk.ps.rotMusloDel, rRD: fk.ps.rotRodillaDel, rMT: solSt.rM, rRT: solSt.rK, errReachRig: solSt.errReachRig };
                }
              } else {
                dxMundo = dxFkSt;
              }
            }
            prevPie = fk.pieInt;
            prevXD = fk.pieInt === 'delantero' ? ((stanceAnchorWX - dxMundo) * mt.flipSign) : xD;
            prevXT = fk.pieInt === 'trasero' ? ((stanceAnchorWX - dxMundo) * mt.flipSign) : xT;
          } else if (fk.pieInt === 'trasero_oc') {
            stanceAnchorPie = '';
            if (s > 0 && prevIdx === idx && prevPie === 'trasero_oc') {
              const ddxOc = -(xT - prevXT) * mt.flipSign;
              if (ddxOc * mt.flipSign >= 0) dxMundo += Math.min(ddxOc * mt.flipSign, 540 * Math.max(0, ts - prevTs)) * mt.flipSign;
            }
            prevPie = fk.pieInt; prevXD = xD; prevXT = xT;
          } else {
            stanceAnchorPie = '';
            prevPie = fk.pieInt; prevXD = xD; prevXT = xT;
          }
        } else {
          stanceAnchorPie = '';
          prevPie = fk.pieInt; prevXD = xD; prevXT = xT;
        }
      }
      if (s > 0 && fk.ps && fk.ps.modo === 'lateral' && !curTurn) {
        recorridoLatRig += Math.abs(dxMundo - prevDxVel);
        tLatAcum += dtPasoVel;
      }
      prevIdx = idx;
      prevTs = ts;
      prevDxVel = dxMundo;
      if (esUltimoPaso) {
        const esProfUlt = Boolean(fk.ps && fk.ps.modo === 'profundidad');
        const cadenciaEf = Number((2 / durCiclo).toFixed(2));
        const velMundoEf = (!esProfUlt && tLatAcum > 0.04) ? Number(((recorridoLatRig * scRefVel) / tLatAcum).toFixed(2)) : 0;
        const longPasoEf = (!esProfUlt && cadenciaEf > 0 && velMundoEf > 0) ? Number((velMundoEf / cadenciaEf).toFixed(2)) : 0;
        ultEstado = {
          ikActivo: Boolean(ikRes),
          ikPie: ikRes ? ikRes.pie : '',
          ikErrReachRig: ikRes ? ikRes.errReachRig : 0,
          enVentanaGiro: Boolean(curTurn),
          rotCuerpoEf: fk.ps ? fk.ps.rotCuerpo : null,
          rotMusloDel: ikRes ? ikRes.rMD : (fk.ps ? fk.ps.rotMusloDel : null),
          rotRodillaDel: ikRes ? ikRes.rRD : (fk.ps ? fk.ps.rotRodillaDel : null),
          rotMusloTras: ikRes ? ikRes.rMT : (fk.ps ? fk.ps.rotMusloTras : null),
          rotRodillaTras: ikRes ? ikRes.rRT : (fk.ps ? fk.ps.rotRodillaTras : null),
          liftDel: fk.ps ? (fk.ps.liftDel || 0) : 0,
          liftTras: fk.ps ? (fk.ps.liftTras || 0) : 0,
          faseProfundidad: fk.ps ? (fk.ps.faseProfundidad || 0) : 0,
          umbralPieY: umbralPieY,
          caminataDiag: {
            estilo: perfGr.estilo,
            ritmo: perfGr.ritmo,
            zancada: perfGr.zancada,
            rebote: perfGr.rebote,
            torso: perfGr.torso,
            braceo: perfGr.braceo,
            esNeutro: neutroGr,
            durCicloEfSeg: Number(durCiclo.toFixed(3)),
            durPasoEfSeg: Number((durCiclo / 2).toFixed(3)),
            cadenciaPasosSeg: cadenciaEf,
            velocidadMundoPxSeg: velMundoEf,
            longitudPasoPx: longPasoEf,
            subPasos: subPasosGr
          },
          pieIntUlt: fk.pieInt
        };
      }
    }
  }
  return Object.assign({}, resVacio, ultEstado || {}, { dxMundo: dxMundo, spansDiag: spansDiag });
}
export function calcularDesplazamientoCaminataPiro(per, cfg, pivAct, capsAct) {
  return calcularPlanCaminata360Piro(per, cfg, pivAct, capsAct).dxMundo;
}
export function calcularContactoSueloActorPiro(per, cfgIn, pivOpt, capsOpt) {
  const cfg = cfgIn || {};
  const angC = resolverAngulo360Piro(cfg.angulo360);
  const cabKey = (angC && angC.cabeza) ? angC.cabeza : (cfg.cabeza || 'cabeza_base');
  const vistaId = vistaIdDesdeCabezaPiro(cabKey);
  const esV3 = Boolean(cfg.estrictoV3 || (per && per.rig_estandar === 'v3'));
  const capsP = capsOpt || ((cfg._capsResueltas && cfg._capsResueltas.vistaId === vistaId && cfg._capsResueltas.estrictoV3 === esV3) ? cfg._capsResueltas : (per ? resolverCapacidadesRigPiro(per, vistaId, { estrictoV3: esV3 }) : { piernasArtDel: false, piernasArtTras: false }));
  const trasOculto = Boolean(capsP && capsP.segmentos && capsP.segmentos.pierna_tras_sup ? (capsP.segmentos.pierna_tras_sup.visibilidad === 'oculto') : (vistaId === 'perfil'));
  const piv = pivOpt || parsearPivotes(per, cabKey);
  const suelas = obtenerSuelasBaseRigPiro(per, piv, cabKey);
  const ySueloBase = suelas.ySueloBase;
  const sxAnim = Number(cfg.scaleX) || 1, syAnim = Number(cfg.scaleY) || 1;
  const oyAnim = Number(cfg.offsetY) || 0;
  const sc = Number(cfg.scale) || 0.44;
  let planCam = null;
  if (Array.isArray(cfg.caminataSpans) && cfg.caminataSpans.length && cfg.anclarSuelo !== false && !cfg.modoLienzoCompleto) {
    planCam = calcularPlanCaminata360Piro(per, cfg, piv, capsP);
  }
  const enCaminar = cfg.actuacionActiva === 'caminar';
  const esVistaProf = enCaminar && (vistaId === 'frente' || vistaId === 'espalda');
  const rotCue = (planCam && enCaminar && Number.isFinite(planCam.rotCuerpoEf)) ? planCam.rotCuerpoEf : (esVistaProf ? 0 : (Number(cfg.rotCuerpo) || 0));
  const _neutroCamS = !planCam || !planCam.caminataDiag || planCam.caminataDiag.esNeutro !== false; const _rotCueRigRawS = calcularRotCueRigidoPiro(per, rotCue); const rotCueRigidoS = (_neutroCamS || Math.abs(_rotCueRigRawS) > 0.2) ? _rotCueRigRawS : 0;
  const rMD = (planCam && enCaminar && planCam.rotMusloDel !== null) ? planCam.rotMusloDel : (esVistaProf ? 0 : (Number(cfg.rotMusloDel) || 0));
  const rRD = (planCam && enCaminar && planCam.rotRodillaDel !== null) ? planCam.rotRodillaDel : (esVistaProf ? 0 : (Number(cfg.rotRodillaDel) || 0));
  const rMT = (planCam && enCaminar && planCam.rotMusloTras !== null) ? planCam.rotMusloTras : (esVistaProf ? 0 : (Number(cfg.rotMusloTras) || 0));
  const rRT = (planCam && enCaminar && planCam.rotRodillaTras !== null) ? planCam.rotRodillaTras : (esVistaProf ? 0 : (Number(cfg.rotRodillaTras) || 0));
  const liftDelEf = (planCam && enCaminar) ? (Number(planCam.liftDel) || 0) : 0;
  const liftTrasEf = (planCam && enCaminar) ? (Number(planCam.liftTras) || 0) : 0;
  const aplicarLiftPiernaPiro = function(pt, ptCad, liftLeg) {
    if (!pt || !ptCad || !(liftLeg > 0.5)) return pt;
    const syL = Math.max(0.86, 1 - (liftLeg / 420));
    return { x: pt.x, y: ptCad.y - liftLeg * 0.25 + (pt.y - ptCad.y) * syL };
  };
  const basePiernasOn = Boolean(cfg.piernas !== false && cfg.cuerpo !== 'cuerpo_sentado' && cfg.modoPiernas !== 'fijas');
  const usaPiernasArtDel = Boolean(basePiernasOn && capsP.piernasArtDel);
  const usaPiernasArtTras = Boolean(basePiernasOn && !trasOculto && capsP.piernasArtTras);
  const usaPiernasArt = usaPiernasArtDel || usaPiernasArtTras;
  const _flexLimS = _neutroCamS ? 0.5 : 1e-4;
  const hayFlexDel = (Math.abs(rMD) + Math.abs(rRD)) > _flexLimS;
  const hayFlexTras = (!trasOculto || enCaminar) && (Math.abs(rMT) + Math.abs(rRT)) > _flexLimS;
  const hayFlex = (usaPiernasArtDel && hayFlexDel) || (usaPiernasArtTras && hayFlexTras) || Boolean(planCam && planCam.ikActivo) || Math.abs(rotCueRigidoS) > (_neutroCamS ? 0.2 : 1e-4) || liftDelEf > 0.5 || liftTrasEf > 0.5;
  const sDel0 = { x: piv.pie_delantero.x, y: suelas.yDel };
  const sTras0 = { x: piv.pie_trasero.x, y: suelas.yTras };
  const pDLoc = aplicarLiftPiernaPiro((usaPiernasArtDel && hayFlexDel) ? rotarSuela2HuesosPiro(piv.cadera_delantera, piv.rodilla_delantera, sDel0, rMD, rRD) : sDel0, piv.cadera_delantera, usaPiernasArtDel ? liftDelEf : 0);
  const pTLoc = aplicarLiftPiernaPiro(((usaPiernasArtTras || (trasOculto && enCaminar)) && hayFlexTras) ? rotarSuela2HuesosPiro(piv.cadera_trasera, piv.rodilla_trasera, sTras0, rMT, rRT) : sTras0, piv.cadera_trasera, usaPiernasArtTras ? liftTrasEf : 0);
  const pD = rotarRigidoTorsoPiro(pDLoc, rotCueRigidoS);
  const pT = rotarRigidoTorsoPiro(pTLoc, rotCueRigidoS);
  const tob = (act, c, r, t, rm, rr, liftL) => {
    const ptL = aplicarLiftPiernaPiro(act ? rotarSuela2HuesosPiro(c, r, t, rm, rr) : { x: t.x, y: t.y }, c, liftL);
    const ptR = rotarRigidoTorsoPiro(ptL, rotCueRigidoS);
    return { x: ptR.x, y: ptR.y, origen: t.origen };
  };
  const tobilloDel = tob(usaPiernasArtDel && hayFlexDel, piv.cadera_delantera, piv.rodilla_delantera, piv.tobillo_delantero, rMD, rRD, usaPiernasArtDel ? liftDelEf : 0);
  const tobilloTras = trasOculto
    ? { x: piv.tobillo_trasero.x, y: piv.tobillo_trasero.y, origen: 'oculto', oculto: true }
    : tob(usaPiernasArtTras && hayFlexTras, piv.cadera_trasera, piv.rodilla_trasera, piv.tobillo_trasero, rMT, rRT, usaPiernasArtTras ? liftTrasEf : 0);
  let pieApoyo = trasOculto ? 'delantero' : 'ambos';
  let pApoyo = trasOculto ? pD : { x: (pD.x + pT.x) / 2, y: Math.max(pD.y, pT.y) };
  let pVuelo = null;
  if (planCam && planCam.ikActivo && (planCam.ikPie === 'delantero' || planCam.ikPie === 'trasero')) {
    pieApoyo = planCam.ikPie;
    pApoyo = pieApoyo === 'delantero' ? pD : pT;
    pVuelo = pieApoyo === 'delantero' ? pT : pD;
  } else if (esVistaProf) {
    if (usaPiernasArtTras && liftTrasEf > 0.5 && liftDelEf <= 0.5) {
      pieApoyo = 'delantero'; pApoyo = pD; pVuelo = pT;
    } else if (usaPiernasArtDel && liftDelEf > 0.5 && liftTrasEf <= 0.5) {
      pieApoyo = 'trasero'; pApoyo = pT; pVuelo = pD;
    } else {
      pieApoyo = 'ambos';
      pApoyo = { x: (pD.x + pT.x) / 2, y: Math.max(pD.y, pT.y) };
    }
  } else if (trasOculto && enCaminar && usaPiernasArtDel) {
    const _umbPieC = (planCam && Number.isFinite(planCam.umbralPieY)) ? planCam.umbralPieY : 8;
    if (Math.abs(pD.y - pT.y) > _umbPieC && pT.y > pD.y) {
      pieApoyo = 'ambos';
      pApoyo = pT;
      pVuelo = pD;
    } else {
      pieApoyo = 'delantero';
      pApoyo = pD;
      pVuelo = pT;
    }
  } else if (!trasOculto && usaPiernasArt && hayFlex && Math.abs(pD.y - pT.y) > ((planCam && Number.isFinite(planCam.umbralPieY)) ? planCam.umbralPieY : 8)) {
    if (pD.y >= pT.y) { pieApoyo = 'delantero'; pApoyo = pD; pVuelo = pT; }
    else { pieApoyo = 'trasero'; pApoyo = pT; pVuelo = pD; }
  }
  let dyAutoSuelo = 0;
  const dxAutoSuelo = planCam ? planCam.dxMundo : 0;
  const maxRodFlex = trasOculto ? Math.abs(rRD) : Math.max(Math.abs(rRD), Math.abs(rRT));
  const limSueloPos = maxRodFlex > 45 ? 280 : 95;
  const kAereo = oyAnim >= -6 ? 1 : (oyAnim <= -24 ? 0 : ((oyAnim + 24) / 18));
  const descSueloV16 = (!enCaminar && !(planCam && planCam.enVentanaGiro) && cfg.anclarSuelo !== false) ? leerDescriptorSueloV16DePersonajePiro(per, cfg) : null;
  let sueloV16Diag = null;
  if (descSueloV16 && usaPiernasArt && hayFlex) {
    sueloV16Diag = resolverAnclajeSueloUnaVistaV16Piro({ descriptor: descSueloV16, rMD: rMD, rRD: rRD, rMT: rMT, rRT: rRT, rotCueRigido: rotCueRigidoS, ySueloBase: ySueloBase, syAnim: syAnim, oyAnim: oyAnim, trasOculto: trasOculto, usaPiernasArtDel: usaPiernasArtDel, usaPiernasArtTras: usaPiernasArtTras, pD: pD, pT: pT, tobilloDel: tobilloDel, tobilloTras: tobilloTras, tobilloDelBase: piv.tobillo_delantero, tobilloTrasBase: piv.tobillo_trasero, yDelBase: suelas.yDel, yTrasBase: suelas.yTras, imInfDel: (cfg && cfg._imInfDelV16) || null, imInfTras: (cfg && cfg._imInfTrasV16) || null, ajInfDel: (cfg && cfg._ajInfDelV16) || null, ajInfTras: (cfg && cfg._ajInfTrasV16) || null, aplicarAjFn: aplicarTransformAjuste });
  }
  if (sueloV16Diag && sueloV16Diag.ok === true) {
    dyAutoSuelo = sueloV16Diag.dyAutoSuelo;
    pieApoyo = sueloV16Diag.pieApoyo;
    const pDEf = Number.isFinite(sueloV16Diag.ySuelaDelPostTobillo) ? { x: pD.x, y: sueloV16Diag.ySuelaDelPostTobillo } : pD;
    const pTEf = Number.isFinite(sueloV16Diag.ySuelaTrasPostTobillo) ? { x: pT.x, y: sueloV16Diag.ySuelaTrasPostTobillo } : pT;
    pApoyo = pieApoyo === 'delantero' ? pDEf : (pieApoyo === 'trasero' ? pTEf : { x: (pDEf.x + pTEf.x) / 2, y: Math.max(pDEf.y, pTEf.y) });
  } else if (usaPiernasArt && hayFlex && cfg.anclarSuelo !== false && kAereo > 0 && oyAnim < 65 && Math.abs(rotCue) <= 24) {
    dyAutoSuelo = Math.max(-42, Math.min(limSueloPos, (ySueloBase - pApoyo.y) * syAnim)) * kAereo;
  }
  const oyEf = oyAnim + dyAutoSuelo;
  const cfgX = Number(cfg.x) || 270, cfgY = Number(cfg.y) || 530;
  const flipSign = cfg.flipX ? -1 : 1;
  const panXRef = Number(cfg.panXActor) || 0, panYRef = Number(cfg.panYActor) || 0;
  const aMundoSuela = function(ptR) {
    const sxP = cfgX + dxAutoSuelo * sc + ((ptR.x - 500) * sxAnim) * sc * flipSign;
    const syP = cfgY + ((ySueloBase + oyEf + (ptR.y - ySueloBase) * syAnim) - 800) * sc;
    return { x: Number((sxP - panXRef).toFixed(2)), y: Number((syP - panYRef).toFixed(2)), scrX: sxP, scrY: syP };
  };
  const mAp = aMundoSuela(pApoyo);
  const mDel = aMundoSuela(pD);
  const mTras = trasOculto ? null : aMundoSuela(pT);
  const z0Y = cfgY + (ySueloBase - 800) * sc;
  const suelaX = mAp.scrX, suelaY = mAp.scrY;
  const suelaMundoX = mAp.x, suelaMundoY = mAp.y;
  const sombraX = suelaX, sombraY = z0Y;
  const gapPx = Number((sombraY - suelaY).toFixed(1));
  const vueloPx = pVuelo ? Number(Math.max(0, (pApoyo.y - pVuelo.y) * syAnim * sc).toFixed(1)) : 0;
  const ikErrReachPx = planCam ? Number((planCam.ikErrReachRig * sc).toFixed(2)) : 0;
  const pieApoyoFinal = gapPx > 6 ? 'vuelo' : pieApoyo;
  const pieElevado = (pieApoyoFinal === 'delantero' && pVuelo && vueloPx > 1) ? 'trasero' : ((pieApoyoFinal === 'trasero' && pVuelo && vueloPx > 1) ? 'delantero' : '');
  const contactoDobleFisico = (!trasOculto && pieApoyoFinal === 'ambos' && gapPx <= 6);
  return {
    vistaId: vistaId, ySueloBase: ySueloBase, tobilloDel, tobilloTras,
    origenSuelaDel: suelas.origenDel, origenSuelaTras: suelas.origenTras,
    dxAutoSuelo: Number(dxAutoSuelo.toFixed(2)), dyAutoSuelo: Number(dyAutoSuelo.toFixed(2)),
    pieApoyo: pieApoyoFinal, pieElevado: pieElevado, contactoDobleFisico: contactoDobleFisico, enVuelo: gapPx > 6,
    z0Y: z0Y, suelaX: suelaX, suelaY: suelaY, suelaMundoX: suelaMundoX, suelaMundoY: suelaMundoY,
    suelaDelMundo: { x: mDel.x, y: mDel.y },
    suelaTrasMundo: mTras ? { x: mTras.x, y: mTras.y } : null,
    sombraX: sombraX, sombraY: sombraY, gapPx: gapPx, vueloPx: vueloPx,
    rotCuerpoEf: (enCaminar && (esVistaProf || (planCam && Number.isFinite(planCam.rotCuerpoEf)))) ? rotCue : null,
    rotMusloDelEf: rMD, rotRodillaDelEf: rRD, rotMusloTrasEf: rMT, rotRodillaTrasEf: rRT,
    liftDel: liftDelEf, liftTras: liftTrasEf,
    faseProfundidad: planCam ? planCam.faseProfundidad : 0,
    ikActivo: Boolean(planCam && planCam.ikActivo),
    ikPie: planCam ? planCam.ikPie : '',
    ikErrReachPx: ikErrReachPx,
    enVentanaGiro: Boolean(planCam && planCam.enVentanaGiro),
    caminataDiag: planCam ? planCam.caminataDiag : null,
    caminataSpansDiag: planCam ? planCam.spansDiag : [],
    sueloV16: sueloV16Diag
  };
}
function _dibujarSombraPisoActorPiro(ctx, cfg, luz, per) {
  const sc = Number(cfg.scale) || 0.44;
  const cSuelo = calcularContactoSueloActorPiro(per, cfg);
  const footX = cSuelo.sombraX;
  const footY = cSuelo.sombraY;
  const altSalto = Math.max(0, cSuelo.sombraY - cSuelo.suelaY);
  const kSalto = Math.max(0.45, 1 - altSalto / 260);
  const rx = Math.max(36, 175 * sc * kSalto);
  const ry = Math.max(10, 32 * sc * kSalto);
  const op = ((luz && luz.esOscura) ? 0.48 : 0.34) * kSalto;
  ctx.save();
  ctx.translate(footX, footY);
  ctx.scale(1, ry / rx);
  const grd = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  grd.addColorStop(0, 'rgba(0,0,0,' + op.toFixed(3) + ')');
  grd.addColorStop(0.65, 'rgba(0,0,0,' + (op * 0.42).toFixed(3) + ')');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grd;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

async function _dibujarActorCinematograficoPiro(ctx, per, cfg, W, H, luz, cineOn, WOutOpt, HOutOpt) {
  const WOut = Math.max(W, Math.round(Number(WOutOpt) || W)), HOut = Math.max(H, Math.round(Number(HOutOpt) || H));
  const sxO = WOut / W, syO = HOut / H;
  if (!cineOn || typeof document === 'undefined') {
    return await dibujarMarionetaPiro(ctx, per, cfg);
  }
  _actorFxCv = _asegurarCanvasCinePiro(_actorFxCv, WOut, HOut);
  _rimTmpCv = _asegurarCanvasCinePiro(_rimTmpCv, WOut, HOut);
  const ac = _actorFxCv.getContext('2d');
  ac.setTransform(1, 0, 0, 1, 0, 0); ac.globalCompositeOperation = 'source-over'; ac.globalAlpha = 1; if (typeof ac.filter === 'string') ac.filter = 'none';
  ac.clearRect(0, 0, WOut, HOut);
  if (WOut !== W || HOut !== H) ac.scale(sxO, syO);
  const capas = await dibujarMarionetaPiro(ac, per, cfg);
  if (!capas) return 0;
  if (luz && luz.ambAlpha > 0.02) {
    ac.save();
    ac.globalCompositeOperation = 'source-atop';
    ac.globalAlpha = luz.ambAlpha;
    ac.fillStyle = luz.ambCss;
    ac.fillRect(0, 0, W, H);
    ac.restore();
  }
  if (luz && cfg.soloCapa !== 'brazo_frente') _aplicarSombraVolumetricaActorPiro(ac, cfg, W, H, luz);
  if (cfg.goboActor) _dibujarGoboAnimadoPiro(ac, cfg.goboActor, W, H, Number(cfg.tEscGobo) || 0, true);
  if (luz && luz.rimAlpha > 0.04 && cfg.soloCapa !== 'brazo_frente') {
    const rc = _rimTmpCv.getContext('2d');
    const rimPx = Math.max(2, Math.min(4.5, (Number(cfg.scale) || 0.44) * 7.5));
    rc.setTransform(1, 0, 0, 1, 0, 0); rc.globalCompositeOperation = 'source-over'; rc.globalAlpha = 1; if (typeof rc.filter === 'string') rc.filter = 'none';
    rc.clearRect(0, 0, WOut, HOut);
    rc.globalCompositeOperation = 'source-over';
    rc.drawImage(_actorFxCv, 0, 0);
    rc.globalCompositeOperation = 'source-in';
    rc.fillStyle = luz.rimCss;
    rc.fillRect(0, 0, WOut, HOut);
    rc.globalCompositeOperation = 'destination-out';
    rc.drawImage(_actorFxCv, -(luz.rimDirX || 1) * rimPx * sxO, rimPx * 0.42 * syO);
    ac.save();
    ac.globalCompositeOperation = 'screen';
    ac.globalAlpha = luz.rimAlpha;
    ac.drawImage(_rimTmpCv, 0, 0, WOut, HOut, 0, 0, W, H);
    ac.restore();
  }
  const smearAmt = Math.max(0, Math.min(1, Number(cfg.smearAmt) || 0));
  if (smearAmt > 0.08) {
    const dirS = (Number(cfg.smearDir) || (cfg.flipX ? -1 : 1));
    ctx.save();
    ctx.globalAlpha = 0.24 * smearAmt;
    ctx.drawImage(_actorFxCv, 0, 0, WOut, HOut, -dirS * 9 * smearAmt, 0, W, H);
    ctx.globalAlpha = 0.12 * smearAmt;
    ctx.drawImage(_actorFxCv, 0, 0, WOut, HOut, -dirS * 18 * smearAmt, 0, W, H);
    ctx.restore();
  }
  const blurAct = Math.max(0, Number(cfg.blurActorPx) || 0);
  const dimAct = Math.max(0, Math.min(0.65, Number(cfg.oscurecerActor) || 0));
  if (dimAct > 0.02) { ac.save(); ac.globalCompositeOperation = 'source-atop'; ac.fillStyle = 'rgba(4,7,14,' + dimAct.toFixed(2) + ')'; ac.fillRect(0, 0, W, H); ac.restore(); }
  if (blurAct >= 0.35 && cfg.fullFxBlur !== false) { _dibujarBlurOffscreenPiro(ctx, _actorFxCv, 0, 0, W, H, blurAct); }
  else ctx.drawImage(_actorFxCv, 0, 0, WOut, HOut, 0, 0, W, H);
  return capas;
}

function _dibujarGranoFilmicoPiro(ctx, W, H, tSeg, fuerza) {
  if (typeof document === 'undefined' || fuerza <= 0.005) return;
  if (!_granoTileCv) {
    _granoTileCv = document.createElement('canvas'); _granoTileCv.width = 128; _granoTileCv.height = 128;
    const gc = _granoTileCv.getContext('2d'), id = gc.createImageData(128, 128), d = id.data;
    let seed = 133791;
    for (let i = 0; i < d.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const v = (seed >>> 24) & 255;
      d[i] = v; d[i + 1] = v; d[i + 2] = v; d[i + 3] = 255;
    }
    gc.putImageData(id, 0, 0);
  }
  const fIdx = Math.floor(Math.max(0, Number(tSeg) || 0) * 24);
  const ox = (fIdx * 37) % 128, oy = (fIdx * 61) % 128;
  ctx.save();
  ctx.globalAlpha = Math.min(0.08, fuerza);
  ctx.globalCompositeOperation = 'overlay';
  const pat = ctx.createPattern(_granoTileCv, 'repeat');
  if (pat) {
    ctx.translate(-ox, -oy);
    ctx.fillStyle = pat;
    ctx.fillRect(ox, oy, W + 128, H + 128);
  }
  ctx.restore();
}

// =========================================================================
// MULTITUDES VIVAS 2.5D (40+ EXTRAS) + SPLIT-SCREEN + HUD BROADCAST TV/SCI-FI
// =========================================================================
export const CROWD_PRESETS_PIRO = {
  ninguno: 'Sin Multitud',
  conferencia_40: 'Conferencia Cerrada (42)',
  auditorio: 'Auditorio Oscuro (36)',
  oficina_redaccion: 'Redaccion / Oficina (14)',
  calle_nocturna: 'Calle Nocturna (18)',
  marcha_multitudinaria: 'Marcha Multitudinaria (28)'
};
export const GOBOS_PIRO = {
  ninguno: 'Sin Gobo',
  pantalla: 'Parpadeo Pantalla',
  persianas: 'Persianas Noir',
  lluvia_vidrio: 'Lluvia en Vidrio',
  patrulla: 'Patrulla Policia',
  emergencia: 'Alerta Roja'
};

function _resolverUrlsCrowdPiro(sc, g, zObj, bib) {
  const urls = [];
  const addU = function(u) { if (u && typeof u === 'string' && u.length > 5 && urls.indexOf(u) < 0) urls.push(u); };
  const addList = function(arr) {
    if (!Array.isArray(arr)) return;
    arr.forEach(function(x) { addU(typeof x === 'string' ? x : (x && x.url)); });
  };
  addList(sc && sc.crowd_sprites);
  addList(g && g.crowd_sprites);
  addList(zObj && zObj.crowd_sprites);
  if (!urls.length && bib && Array.isArray(bib.props)) {
    bib.props.forEach(function(pr) {
      if (!pr || !pr.archivo || !pr.archivo.url) return;
      const idL = String(pr.id || '').toLowerCase(), catL = String(pr.categoria || '').toLowerCase();
      if (catL === 'crowd' || idL.indexOf('crowd_') === 0 || idL.indexOf('extra_') === 0) addU(pr.archivo.url);
    });
  }
  return urls;
}

async function _dibujarMultitudPng25DPiro(ctx, presetId, W, H, panX, zoom, tSeg, luz, urlsSprites, corsOpt) {
  if (!Array.isArray(urlsSprites) || !urlsSprites.length) return false;
  const imgs = (await Promise.all(urlsSprites.map(function(u) { return cargarImagenPiro(u, corsOpt); }))).filter(Boolean);
  if (!imgs.length) return false;
  const id = String(presetId || 'conferencia_40').trim().toLowerCase();
  const t = Math.max(0, Number(tSeg) || 0);
  const cfgs = {
    conferencia_40: [
      { n: 16, yBase: 0.65, sc: 0.42, blur: _piroFullFxActivo ? 2.0 : 0, haze: 0.52, par: 0.34 },
      { n: 14, yBase: 0.74, sc: 0.56, blur: _piroFullFxActivo ? 1.2 : 0, haze: 0.34, par: 0.48 },
      { n: 12, yBase: 0.85, sc: 0.74, blur: _piroFullFxActivo ? 0.4 : 0, haze: 0.18, par: 0.64 }
    ],
    auditorio: [
      { n: 14, yBase: 0.62, sc: 0.38, blur: _piroFullFxActivo ? 2.2 : 0, haze: 0.60, par: 0.30 },
      { n: 12, yBase: 0.72, sc: 0.52, blur: _piroFullFxActivo ? 1.3 : 0, haze: 0.42, par: 0.46 },
      { n: 10, yBase: 0.84, sc: 0.70, blur: _piroFullFxActivo ? 0.5 : 0, haze: 0.22, par: 0.62 }
    ],
    oficina_redaccion: [
      { n: 8, yBase: 0.68, sc: 0.48, blur: _piroFullFxActivo ? 1.5 : 0, haze: 0.36, par: 0.36 },
      { n: 6, yBase: 0.79, sc: 0.62, blur: _piroFullFxActivo ? 0.7 : 0, haze: 0.20, par: 0.50 }
    ],
    calle_nocturna: [
      { n: 10, yBase: 0.70, sc: 0.46, blur: _piroFullFxActivo ? 1.8 : 0, haze: 0.48, par: 0.35 },
      { n: 8, yBase: 0.81, sc: 0.62, blur: _piroFullFxActivo ? 0.9 : 0, haze: 0.26, par: 0.52 }
    ],
    marcha_multitudinaria: [
      { n: 10, yBase: 0.66, sc: 0.42, blur: _piroFullFxActivo ? 1.8 : 0, haze: 0.46, par: 0.34 },
      { n: 10, yBase: 0.75, sc: 0.56, blur: _piroFullFxActivo ? 1.0 : 0, haze: 0.28, par: 0.50 },
      { n: 8, yBase: 0.85, sc: 0.72, blur: _piroFullFxActivo ? 0.4 : 0, haze: 0.14, par: 0.66 }
    ]
  };
  const filas = cfgs[id] || cfgs.conferencia_40;
  const ambCss = (luz && luz.ambCss) || 'rgb(14,22,38)';
  filas.forEach(function(fila, fi) {
    ctx.save();
    if (fila.blur >= 0.4 && typeof ctx.filter === 'string') ctx.filter = 'blur(' + fila.blur.toFixed(1) + 'px)';
    for (let i = 0; i < fila.n; i++) {
      const h = hashSemillaPiro(id + '_png_' + fi + '_' + i);
      const im = imgs[h % imgs.length];
      const fracX = (i + 0.5) / fila.n;
      const jitX = (((h % 100) / 100) - 0.5) * (W / fila.n) * 0.42;
      const esMovCrowdP = (id === 'calle_nocturna' || id === 'marcha_multitudinaria');
      const dirCrowdP = (id === 'marcha_multitudinaria') ? 1 : ((h & 1) ? 1 : -1);
      const velCrowdP = (id === 'marcha_multitudinaria') ? (22 + (h % 12)) : (14 + (h % 18));
      const walkOff = esMovCrowdP ? ((((t * velCrowdP * dirCrowdP) % (W + 180)) + (W + 180)) % (W + 180) - 90) : 0;
      const px = (esMovCrowdP ? ((((fracX * W + walkOff) % (W + 180)) + (W + 180)) % (W + 180) - 90) : (fracX * W + jitX)) + panX * fila.par;
      const fase = (h % 628) / 100;
      const resp = Math.sin(t * (1.7 + ((h % 7) * 0.12)) + fase);
      const nodCiclo = (t + fase) % (4.2 + (h % 5));
      const nod = (nodCiclo > 3.5 && nodCiclo < 4.15) ? Math.sin(((nodCiclo - 3.5) / 0.65) * Math.PI) * 0.045 : 0;
      const sc = fila.sc * zoom * (0.90 + ((h % 21) / 100));
      const hDraw = Math.max(48, 220 * sc);
      const wDraw = hDraw * (im.width / Math.max(1, im.height));
      const py = H * fila.yBase + (((h >> 4) % 24) - 12) * sc + resp * -1.6;
      ctx.save();
      ctx.translate(px, py);
      if ((h & 2) !== 0) ctx.scale(-1, 1);
      ctx.rotate(nod);
      ctx.scale(1 - resp * 0.006, 1 + resp * 0.012);
      ctx.drawImage(im, -wDraw / 2, -hDraw * 0.65, wDraw, hDraw);
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = fila.haze;
    ctx.fillStyle = ambCss;
    ctx.fillRect(0, H * (fila.yBase - 0.22), W, H * 0.44);
    ctx.restore();
  });
  return true;
}

function _dibujarMultitudViva25DPiro(ctx, presetId, W, H, panX, zoom, tSeg, luz) {
  const id = String(presetId || '').trim().toLowerCase();
  if (!id || id === 'ninguno') return;
  const t = Math.max(0, Number(tSeg) || 0);
  const cfgs = {
    conferencia_40: [
      { n: 16, yBase: 0.63, sc: 0.42, blur: 2.2, haze: 0.56, par: 0.34 },
      { n: 14, yBase: 0.72, sc: 0.56, blur: 1.3, haze: 0.38, par: 0.48 },
      { n: 12, yBase: 0.82, sc: 0.72, blur: 0.5, haze: 0.22, par: 0.64 }
    ],
    auditorio: [
      { n: 14, yBase: 0.60, sc: 0.38, blur: 2.4, haze: 0.64, par: 0.30 },
      { n: 12, yBase: 0.70, sc: 0.52, blur: 1.4, haze: 0.45, par: 0.46 },
      { n: 10, yBase: 0.81, sc: 0.68, blur: 0.6, haze: 0.26, par: 0.62 }
    ],
    oficina_redaccion: [
      { n: 8, yBase: 0.66, sc: 0.46, blur: 1.6, haze: 0.40, par: 0.36 },
      { n: 6, yBase: 0.76, sc: 0.60, blur: 0.8, haze: 0.24, par: 0.50 }
    ],
    calle_nocturna: [
      { n: 10, yBase: 0.68, sc: 0.44, blur: 1.9, haze: 0.52, par: 0.35 },
      { n: 8, yBase: 0.78, sc: 0.58, blur: 1.0, haze: 0.30, par: 0.52 }
    ],
    marcha_multitudinaria: [
      { n: 10, yBase: 0.64, sc: 0.40, blur: 2.0, haze: 0.50, par: 0.34 },
      { n: 10, yBase: 0.73, sc: 0.54, blur: 1.1, haze: 0.32, par: 0.50 },
      { n: 8, yBase: 0.83, sc: 0.70, blur: 0.4, haze: 0.16, par: 0.66 }
    ]
  };
  const filas = cfgs[id] || cfgs.conferencia_40;
  if (!_piroFullFxActivo) filas.forEach(function(f) { f.blur = 0; });
  const trajes = ['#1b2434', '#273042', '#202633', '#312b38', '#1d2d35', '#2a333e', '#362d2b'];
  const pieles = ['#c69478', '#a9795e', '#d8b094', '#8b5f47', '#dfb99d', '#b8886c'];
  const cabellos = ['#12151d', '#2b201b', '#3f342d', '#4f4f58', '#1c1816', '#61564a'];
  const ambCss = (luz && luz.ambCss) || 'rgb(14,22,38)';
  filas.forEach(function(fila, fi) {
    ctx.save();
    if (fila.blur >= 0.4 && typeof ctx.filter === 'string') ctx.filter = 'blur(' + fila.blur.toFixed(1) + 'px)';
    for (let i = 0; i < fila.n; i++) {
      const h = hashSemillaPiro(id + '_' + fi + '_' + i);
      const fracX = (i + 0.5) / fila.n;
      const jitX = (((h % 100) / 100) - 0.5) * (W / fila.n) * 0.42;
      const esMovCrowdV = (id === 'calle_nocturna' || id === 'marcha_multitudinaria');
      const dirCrowdV = (id === 'marcha_multitudinaria') ? 1 : ((h & 1) ? 1 : -1);
      const velCrowdV = (id === 'marcha_multitudinaria') ? (22 + (h % 12)) : (14 + (h % 18));
      const walkOff = esMovCrowdV ? ((((t * velCrowdV * dirCrowdV) % (W + 160)) + (W + 160)) % (W + 160) - 80) : 0;
      const px = (esMovCrowdV ? ((((fracX * W + walkOff) % (W + 160)) + (W + 160)) % (W + 160) - 80) : (fracX * W + jitX)) + panX * fila.par;
      const fase = (h % 628) / 100;
      const resp = Math.sin(t * (1.7 + ((h % 7) * 0.12)) + fase);
      const nodCiclo = (t + fase) % (4.2 + (h % 5));
      const nod = (nodCiclo > 3.5 && nodCiclo < 4.15) ? Math.sin(((nodCiclo - 3.5) / 0.65) * Math.PI) * 3.8 : 0;
      const sc = fila.sc * zoom * (0.90 + ((h % 21) / 100));
      const py = H * fila.yBase + (((h >> 4) % 24) - 12) * sc + resp * -1.4;
      const wHomb = 62 * sc, hTorso = 95 * sc, rCab = 17 * sc;
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = trajes[h % trajes.length];
      ctx.strokeStyle = 'rgba(0,0,0,0.65)'; ctx.lineWidth = Math.max(1, 1.5 * sc);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-wHomb / 2, 0, wHomb, hTorso, [20 * sc, 20 * sc, 4, 4]);
      else ctx.rect(-wHomb / 2, 0, wHomb, hTorso);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(226,232,240,0.22)';
      ctx.beginPath(); ctx.moveTo(-7 * sc, 2 * sc); ctx.lineTo(0, 18 * sc); ctx.lineTo(7 * sc, 2 * sc); ctx.closePath(); ctx.fill();
      ctx.save();
      ctx.translate(0, -14 * sc + nod * sc);
      ctx.rotate((((h % 9) - 4) * 0.015) + nod * 0.012);
      ctx.fillStyle = pieles[(h >> 3) % pieles.length];
      ctx.beginPath(); ctx.ellipse(0, 0, rCab * 0.88, rCab * 1.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = cabellos[(h >> 6) % cabellos.length];
      ctx.beginPath(); ctx.arc(0, -3 * sc, rCab * 0.94, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      if ((h % 7) === 0 && (id === 'conferencia_40' || id === 'auditorio' || id === 'oficina_redaccion')) {
        const glw = 0.22 + 0.14 * Math.sin(t * 6 + fase);
        ctx.fillStyle = 'rgba(110,210,255,' + glw.toFixed(2) + ')';
        ctx.fillRect(-10 * sc, 22 * sc, 20 * sc, 11 * sc);
      }
      ctx.restore();
      ctx.restore();
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = fila.haze;
    ctx.fillStyle = ambCss;
    ctx.fillRect(0, H * (fila.yBase - 0.14), W, H * 0.36);
    ctx.restore();
  });
}

async function _dibujarSplitScreenPiro(ctx, sc, g, bib, W, H, esH, tEsc, durEscAct, params, luzEsc, cineOn, renderList) {
  const modoSp = String(sc.split_screen || '').toLowerCase();
  if ((modoSp !== 'vertical' && modoSp !== 'diagonal') || renderList.length < 2) return false;
  const corsOpt = { strictCors: Boolean(params.modoExportacion) };
  const escList = bib.escenarios || [];
  const escObj = escList.find(function(e) { return e.id === (sc.escenario || g.escenario_id); }) || escList[0];
  const zObj = escObj ? ((escObj.zonas || []).find(function(z) { return z.id === (sc.zona || g.zona_id); }) || (escObj.zonas || [])[0]) : null;
  const imFondo = zObj && ((zObj.z2_medio && zObj.z2_medio.url) ? zObj.z2_medio : zObj.fondo) ? await cargarImagenPiro((zObj.z2_medio && zObj.z2_medio.url) ? zObj.z2_medio.url : zObj.fondo.url, corsOpt) : null;
  const escObj2 = sc.escenario_2 ? (escList.find(function(e) { return e.id === sc.escenario_2; }) || escObj) : escObj;
  const zObj2 = escObj2 ? ((escObj2.zonas || []).find(function(z) { return z.id === (sc.zona_2 || sc.zona || g.zona_id); }) || (escObj2.zonas || [])[0]) : zObj;
  const imFondo2 = (sc.escenario_2 && zObj2 && ((zObj2.z2_medio && zObj2.z2_medio.url) ? zObj2.z2_medio : zObj2.fondo)) ? await cargarImagenPiro((zObj2.z2_medio && zObj2.z2_medio.url) ? zObj2.z2_medio.url : zObj2.fondo.url, corsOpt) : imFondo;
  const diagShift = modoSp === 'diagonal' ? Math.round(W * 0.08) : 0;
  const tintes = ['rgba(20,55,95,0.22)', 'rgba(95,45,25,0.20)'];
  for (let pIdx = 0; pIdx < 2; pIdx++) {
    const it = renderList[pIdx];
    ctx.save();
    ctx.beginPath();
    if (pIdx === 0) {
      ctx.moveTo(0, 0); ctx.lineTo(W / 2 + diagShift, 0); ctx.lineTo(W / 2 - diagShift, H); ctx.lineTo(0, H);
    } else {
      ctx.moveTo(W / 2 + diagShift, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(W / 2 - diagShift, H);
    }
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = pIdx === 0 ? '#0b1220' : '#14111a';
    ctx.fillRect(0, 0, W, H);
    if (imFondo) {
      ctx.save();
      /* blur split-screen aplicado con _dibujarBlurOffscreenPiro */
      const bgS = Math.max(W, H) * 1.12;
      if (_piroFullFxActivo) _dibujarBlurOffscreenPiro(ctx, (pIdx === 1 && imFondo2) ? imFondo2 : imFondo, (pIdx === 0 ? -W * 0.15 : -W * 0.35), (H - bgS) / 2, bgS, bgS, 2); else ctx.drawImage((pIdx === 1 && imFondo2) ? imFondo2 : imFondo, (pIdx === 0 ? -W * 0.15 : -W * 0.35), (H - bgS) / 2, bgS, bgS);
      ctx.restore();
    }
    ctx.fillStyle = tintes[pIdx]; ctx.fillRect(0, 0, W, H);
    const cfgP = Object.assign({}, it.cfg, {
      x: pIdx === 0 ? (W * 0.25) : (W * 0.75),
      y: esH ? (H * 0.76) : (H * 0.64),
      scale: (esH ? 0.44 : 0.56),
      flipX: pIdx === 1,
      blurActorPx: 0,
      oscurecerActor: (params.hablanteActivoId && params.hablanteActivoId !== 'ninguno' && it.per.id !== params.hablanteActivoId) ? 0.22 : 0
    });
    await _dibujarActorCinematograficoPiro(ctx, it.per, cfgP, W, H, luzEsc, cineOn);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = '#000000'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(W / 2 + diagShift, -6); ctx.lineTo(W / 2 - diagShift, H + 6); ctx.stroke();
  ctx.strokeStyle = 'rgba(56,189,248,0.85)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(W / 2 + diagShift, -6); ctx.lineTo(W / 2 - diagShift, H + 6); ctx.stroke();
  ctx.restore();
  return true;
}

async function _dibujarBroadcastHudPiro(ctx, hudCfg, sc, W, H, esH, tSeg, corsOpt) {
  if (!hudCfg || typeof hudCfg !== 'object' || !hudCfg.modo || hudCfg.modo === 'ninguno') return;
  const t = Math.max(0, Number(tSeg) || 0);
  const modo = String(hudCfg.modo).toLowerCase();
  ctx.save();
  if (modo === 'noticias') {
    const padX = esH ? 24 : 14;
    const badgeTxt = String(hudCfg.badge || 'EN VIVO').toUpperCase();
    const cadenaTxt = String(hudCfg.cadena || 'PIRO NOTICIAS').toUpperCase();
    const titTxt = String(hudCfg.titular || sc.titular || 'ULTIMA HORA · ANALISIS ESPECIAL').toUpperCase();
    const subTxt = String(hudCfg.subtitular || sc.subtitular || 'Edicion especial en directo desde el estudio').trim();
    const tickerTxt = String(hudCfg.ticker || 'PIRO NOTICIAS · ACTUALIZACION EN TIEMPO REAL · RESUMEN DE LA SEMANA · SUSCRIBETE A @PIRONOTICIAS · ').trim();
    const pulVivo = 0.55 + 0.45 * Math.sin(t * 5.2);
    ctx.fillStyle = '#dc2626';
    if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(padX, 18, 92, 24, 4); ctx.fill(); } else ctx.fillRect(padX, 18, 92, 24);
    ctx.fillStyle = 'rgba(255,255,255,' + pulVivo.toFixed(2) + ')';
    ctx.beginPath(); ctx.arc(padX + 13, 30, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(badgeTxt.slice(0, 12), padX + 22, 30);
    ctx.fillStyle = 'rgba(9,15,29,0.88)';
    ctx.fillRect(padX + 94, 18, 124, 24);
    ctx.fillStyle = '#f8fafc'; ctx.font = '900 11px system-ui, sans-serif';
    ctx.fillText(cadenaTxt.slice(0, 16), padX + 102, 30);
    if (hudCfg.pip_url || sc.pip_url) {
      const imPip = await cargarImagenPiro(sc.pip_url || hudCfg.pip_url, corsOpt);
      if (imPip) {
        const pw = esH ? 240 : 176, ph = esH ? 138 : 112, px = W - pw - padX, py = esH ? 54 : 58;
        ctx.fillStyle = 'rgba(10,16,30,0.92)'; ctx.fillRect(px - 4, py - 4, pw + 8, ph + 8);
        ctx.drawImage(imPip, px, py, pw, ph);
        ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2.5; ctx.strokeRect(px - 2, py - 2, pw + 4, ph + 4);
      }
    }
    const tickH = 26, barH = esH ? 62 : 66, barY = H - tickH - barH - (esH ? 14 : 92);
    const grdBar = ctx.createLinearGradient(0, barY, W, barY);
    grdBar.addColorStop(0, 'rgba(12,24,52,0.95)'); grdBar.addColorStop(0.75, 'rgba(18,36,74,0.94)'); grdBar.addColorStop(1, 'rgba(185,28,28,0.92)');
    ctx.fillStyle = grdBar; ctx.fillRect(padX, barY, W - padX * 2, barH);
    ctx.fillStyle = '#f59e0b'; ctx.fillRect(padX, barY, 6, barH);
    ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + (esH ? 18 : 14) + 'px system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText(titTxt.slice(0, esH ? 56 : 36), padX + 16, barY + 10);
    ctx.fillStyle = '#cbd5e1'; ctx.font = '700 ' + (esH ? 12.5 : 11) + 'px system-ui, sans-serif';
    ctx.fillText(subTxt.slice(0, esH ? 74 : 46), padX + 16, barY + (esH ? 36 : 34));
    const tickY = barY + barH;
    ctx.fillStyle = '#090d18'; ctx.fillRect(padX, tickY, W - padX * 2, tickH);
    ctx.save(); ctx.beginPath(); ctx.rect(padX, tickY, W - padX * 2, tickH); ctx.clip();
    ctx.fillStyle = '#fde047'; ctx.font = '800 11.5px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const repTick = tickerTxt + '   ///   ' + tickerTxt + '   ///   ';
    const tw = Math.max(240, ctx.measureText(tickerTxt + '   ///   ').width);
    const offT = (t * 68) % tw;
    ctx.fillText(repTick, padX - offT, tickY + tickH / 2);
    ctx.restore();
  } else if (modo === 'espionaje') {
    const locTxt = String(hudCfg.titular || 'SECTOR CLASIFICADO · CAM-04').toUpperCase();
    const subTxt = String(hudCfg.subtitular || 'REC 24FPS · ENCRIPTADO').toUpperCase();
    ctx.strokeStyle = 'rgba(56,189,248,0.45)'; ctx.lineWidth = 1.5;
    const m = 18, l = 18;
    ctx.beginPath(); ctx.moveTo(m, m + l); ctx.lineTo(m, m); ctx.lineTo(m + l, m);
    ctx.moveTo(W - m - l, m); ctx.lineTo(W - m, m); ctx.lineTo(W - m, m + l);
    ctx.moveTo(m, H - m - l); ctx.lineTo(m, H - m); ctx.lineTo(m + l, H - m);
    ctx.moveTo(W - m - l, H - m); ctx.lineTo(W - m, H - m); ctx.lineTo(W - m, H - m - l); ctx.stroke();
    ctx.fillStyle = 'rgba(6,12,24,0.68)'; ctx.fillRect(28, 22, Math.min(W - 56, 290), 34);
    ctx.fillStyle = '#38bdf8'; ctx.font = '800 11px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(locTxt.slice(0, 34), 36, 27);
    ctx.fillStyle = '#94a3b8'; ctx.font = '700 10px monospace';
    ctx.fillText(subTxt.slice(0, 36) + ' · T+' + t.toFixed(1) + 's', 36, 42);
  }
  ctx.restore();
}

export const PIVOTES_DEFAULT = {
  cuello: { x: 500, y: 480 },
  hombro_trasero: { x: 555, y: 560 },
    codo_trasero: { x: 605, y: 710 },
  mano_trasera: { x: 635, y: 880 },
  hombro_delantero: { x: 440, y: 560 },
  codo_delantero: { x: 420, y: 720 },
    mano_delantera: { x: 415, y: 940 },
    cadera_delantera: { x: 465, y: 920 },
  cadera_trasera: { x: 535, y: 920 },
  rodilla_delantera: { x: 465, y: 1200 },
  rodilla_trasera: { x: 535, y: 1200 },
  tobillo_delantero: { x: 465, y: 1410 },
  tobillo_trasero: { x: 535, y: 1410 },
  pie_delantero: { x: 465, y: 1465 },
  pie_trasero: { x: 535, y: 1465 }
};

const _imgInFlight = new Map();

export async function resolverUrlRecursoPiro(url) {
  const s = String(url || '').trim();
  if (!s || s.indexOf('piro-idb://') !== 0) return s;
  if (GeokatuDB && GeokatuDB.PirobonianosService && GeokatuDB.PirobonianosService.resolverUrlActivoLocalPiro) {
    try { return (await GeokatuDB.PirobonianosService.resolverUrlActivoLocalPiro(s)) || ''; } catch (eIdb) { return ''; }
  }
  return '';
}

export function invalidarImagenCachePiro(url) {
  if (!url) return;
  _imgCache.delete(url);
  _imgInFlight.delete(url);
  _imgInFlight.delete(url + '|strict');
  _corsBloqueadas.delete(url);
  if (String(url).startsWith('piro-idb://')) GeokatuDB?.PirobonianosService?.invalidarUrlActivoLocalPiro?.(url);
}

export function cargarImagenPiro(url, opts) {
  const strictCors = Boolean(opts === true || (opts && opts.strictCors));
  if (!url) return Promise.resolve(null);
  const hit = lruGet(_imgCache, url);
  if (hit && (!strictCors || hit._corsOk === true)) return Promise.resolve(hit);
  const fKey = url + (strictCors ? '|strict' : '');
  if (_imgInFlight.has(fKey)) return _imgInFlight.get(fKey);
  if (String(url).indexOf('piro-idb://') === 0) {
    const promIdb = resolverUrlRecursoPiro(url).then(function(blobUrl) {
      if (_imgInFlight.get(fKey) !== promIdb) return cargarImagenPiro(url, opts);
      if (!blobUrl) { _imgInFlight.delete(fKey); return null; }
      return new Promise(function(resolve) {
        const finIdb = function(res) {
          if (_imgInFlight.get(fKey) !== promIdb) return resolve(cargarImagenPiro(url, opts));
          _imgInFlight.delete(fKey); resolve(res);
        };
        const imIdb = new Image();
        imIdb.onload = function() {
          if (_imgInFlight.get(fKey) !== promIdb) return finIdb(null);
          imIdb._corsOk = true;
          imIdb._idbKey = url;
          _corsBloqueadas.delete(url);
          lruSet(_imgCache, url, imIdb, MAX_IMG_CACHE);
          finIdb(imIdb);
        };
        imIdb.onerror = function() { finIdb(null); };
        imIdb.src = blobUrl;
      });
    });
    _imgInFlight.set(fKey, promIdb);
    return promIdb;
  }
  const prom = new Promise(function(resolve) {
    const fin = function(res) {
      if (_imgInFlight.get(fKey) !== prom) return resolve(cargarImagenPiro(url, opts));
      _imgInFlight.delete(fKey); resolve(res);
    };
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = function() {
      if (_imgInFlight.get(fKey) !== prom) return fin(null);
      im._corsOk = true;
      _corsBloqueadas.delete(url);
      lruSet(_imgCache, url, im, MAX_IMG_CACHE);
      fin(im);
    };
    im.onerror = function() {
      if (_imgInFlight.get(fKey) !== prom) return fin(null);
      if (strictCors) {
        _corsBloqueadas.add(url);
        fin(null);
        return;
      }
      const im2 = new Image();
      im2.onload = function() {
        if (_imgInFlight.get(fKey) !== prom) return fin(null);
        im2._corsOk = false;
        lruSet(_imgCache, url, im2, MAX_IMG_CACHE);
        fin(im2);
      };
      im2.onerror = function() { fin(null); };
      im2.src = url;
    };
    im.src = url;
  });
  _imgInFlight.set(fKey, prom);
  return prom;
}

export async function precargarPiezasPersonajePiro(personaje, extraUrls, opts) {
  const urls = new Set();
  const pzs = (personaje && personaje.piezas) || {};
  Object.keys(pzs).forEach(function(k) {
    if (k.indexOf('maestro_') === 0) return;
    const u = pzs[k] && pzs[k].url;
    if (u && typeof u === 'string' && u.length > 5) urls.add(u);
  });
  if (Array.isArray(extraUrls)) {
    extraUrls.forEach(function(u) { if (u && typeof u === 'string' && u.length > 5) urls.add(u); });
  }
  const lista = Array.from(urls);
  let ok = 0, fail = 0; const faltantes = [];
  for (let i = 0; i < lista.length; i += 8) {
    const lote = lista.slice(i, i + 8);
    await Promise.all(lote.map(async function(u) {
      const im = await cargarImagenPiro(u, opts);
      if (im) {
        if (typeof im.decode === 'function') { try { await im.decode(); } catch (eD) {} }
        ok++;
      } else { fail++; faltantes.push(u); }
    }));
  }
  return { total: lista.length, ok: ok, fail: fail, faltantes: faltantes };
}

export function parsearPivotes(p, cabezaKey) {
  let raw = null;
  if (p && p.pivotes && typeof p.pivotes === 'object') raw = p.pivotes;
  else if (p && p.pivotes_json) {
    try { raw = JSON.parse(p.pivotes_json); } catch (e) { raw = null; }
  }
    const cab=cabezaKey||'cabeza_base';
  const v=({cabeza_frente:'frente',cabeza_perfil:'perfil',cabeza_espalda_3_4:'espalda_3_4',cabeza_espalda:'espalda'})[cab]||'3_4';
  const ctx=p?._contexto_v3||{}, pose=ctx.pose||'pose_a', enc=ctx.encuadre||'cuerpo_entero';
  const estr=raw?._moldes_estrictos?.[v+'|'+pose+'|'+enc];
  const mk=raw?._moldes?.[pose==='pose_a'&&enc==='cuerpo_entero'?cab:cab+'__'+pose+'__'+enc];
  const base=raw?._moldes?.cabeza_base;
  const pt=function(value){
    const x=Array.isArray(value)?value[0]:value?.x, y=Array.isArray(value)?value[1]:value?.y;
    return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<1000&&y>=0&&y<1600 ? {x,y} : null;
  };
  const res={};
  Object.keys(PIVOTES_DEFAULT).forEach(k=>{
    const m=pt(estr?.pivotes?.[k])||pt(mk?.pivotes?.[k])||(k==='cuello'&&(pt(estr?.cuello)||pt(mk?.cuello)));
    const h=pt(raw?.[k])||pt(base?.pivotes?.[k]);
    res[k]=m ? {...m,marcado:true,origen:'calibrado'} : h ? {...h,marcado:true,origen:v==='3_4'?'calibrado':'heredado'} : {...PIVOTES_DEFAULT[k],marcado:false,origen:'default'};
  });
  if (!res.mano_trasera.marcado) {
    const dxAnt = res.mano_delantera.x - res.codo_delantero.x;
    const dyAnt = Math.max(90, res.mano_delantera.y - res.codo_delantero.y);
    res.mano_trasera = { x: Math.round(res.codo_trasero.x + dxAnt * 0.35), y: Math.round(res.codo_trasero.y + dyAnt), marcado: false };
  }
  if (!res.cadera_trasera.marcado) res.cadera_trasera = { x: Math.min(680, Math.round(res.cadera_delantera.x + 68)), y: res.cadera_delantera.y, marcado: false };
  if (!res.rodilla_delantera.marcado) res.rodilla_delantera = { x: res.cadera_delantera.x, y: Math.round((res.cadera_delantera.y + 1465) / 2), marcado: false };
  if (!res.rodilla_trasera.marcado) res.rodilla_trasera = { x: res.cadera_trasera.x, y: res.rodilla_delantera.y, marcado: false };
  for(const [l,t] of [['delantero','delantera'],['trasero','trasera']]){
    const rod=res['rodilla_'+t], pie=res['pie_'+l];
    const suela=pt(estr?.pivotes?.['suela_'+t])||pt(mk?.pivotes?.['suela_'+t]);
    if(suela) res['pie_'+l]={...suela,marcado:true,origen:'calibrado'};
    else if(!pie.marcado)res['pie_'+l]={x:rod.x,y:1465,marcado:false,origen:'default'};
    if(!res['tobillo_'+l].marcado) res['tobillo_'+l]=pie.marcado
      ? {x:pie.x,y:Math.max(rod.y+20,pie.y-45),marcado:false,origen:'heredado'}
      : {x:rod.x,y:1410,marcado:false,origen:'default'};
  }
  return res;
}

export const CUERPOS_ANGULO_STD_PIRO = ['cuerpo_base', 'cuerpo_frente', 'cuerpo_perfil', 'cuerpo_espalda_3_4', 'cuerpo_espalda'];

export function tieneUrlPiezaPiro(personaje, key) {
  const pzs = (personaje && personaje.piezas) || {};
  const o = pzs[key];
  return Boolean(o && typeof o.url === 'string' && o.url.trim().length > 4);
}

function vistaIdDesdeCabezaPiro(cabezaKey, angulo360) {
  const ang = angulo360 ? resolverAngulo360Piro(angulo360) : null;
  const k = String((ang && ang.cabeza) ? ang.cabeza : (cabezaKey || 'cabeza_base'));
  if (k === 'cabeza_frente') return 'frente';
  if (k === 'cabeza_perfil') return 'perfil';
  if (k === 'cabeza_espalda_3_4') return 'espalda_3_4';
  if (k === 'cabeza_espalda') return 'espalda';
  return '3_4';
}

export function resolverSegmentosRigVistaPiro(personaje, vistaId, opts) {
  const vId = vistaId || '3_4';
  const esV3 = Boolean((opts && opts.estrictoV3 !== undefined) ? opts.estrictoV3 : (personaje && personaje.rig_estandar === 'v3'));
  const segOpt = { estrictoV3: esV3 };
  return {
    vistaId: vId,
    estrictoV3: esV3,
    brazo_del_sup: resolverSegmentoVistaV3(personaje, vId, 'brazo_del_sup', segOpt),
    brazo_del_ant: resolverSegmentoVistaV3(personaje, vId, 'brazo_del_ant', segOpt),
    brazo_tras_sup: resolverSegmentoVistaV3(personaje, vId, 'brazo_tras_sup', segOpt),
    brazo_tras_ant: resolverSegmentoVistaV3(personaje, vId, 'brazo_tras_ant', segOpt),
    pierna_del_sup: resolverSegmentoVistaV3(personaje, vId, 'pierna_del_sup', segOpt),
    pierna_del_inf: resolverSegmentoVistaV3(personaje, vId, 'pierna_del_inf', segOpt),
    pierna_tras_sup: resolverSegmentoVistaV3(personaje, vId, 'pierna_tras_sup', segOpt),
    pierna_tras_inf: resolverSegmentoVistaV3(personaje, vId, 'pierna_tras_inf', segOpt)
  };
}

export function resolverCapacidadesRigPiro(personaje, vistaId, opts) {
  const o = opts || {};
  const vId = vistaId || o.vistaId || '3_4';
  const esV3 = Boolean(o.estrictoV3 !== undefined ? o.estrictoV3 : (personaje && personaje.rig_estandar === 'v3'));
  const segs = (o.segmentos && o.segmentos.vistaId === vId && o.segmentos.estrictoV3 === esV3)
    ? o.segmentos
    : resolverSegmentosRigVistaPiro(personaje, vId, { estrictoV3: esV3 });
  const segOk = function(sk) {
    const r = segs[sk];
    return Boolean(r && r.visibilidad === 'visible' && r.autorizado && r.slotUsado && tieneUrlPiezaPiro(personaje, r.slotUsado));
  };
  const artDel = segOk('brazo_del_sup') && segOk('brazo_del_ant');
  const artTras = segOk('brazo_tras_sup') && segOk('brazo_tras_ant');
  const legDel = segOk('pierna_del_sup') && segOk('pierna_del_inf');
  const legTras = segOk('pierna_tras_sup') && segOk('pierna_tras_inf');
  return {
    vistaId: vId,
    estrictoV3: esV3,
    segmentos: segs,
    artDelCompleto: artDel,
    artTrasCompleto: artTras,
    brazoDelCompleto: tieneUrlPiezaPiro(personaje, 'brazo_delantero_reposo') || tieneUrlPiezaPiro(personaje, 'brazo_delantero_prop'),
    brazoTrasCompleto: (segs.brazo_tras_sup.visibilidad !== 'oculto') && tieneUrlPiezaPiro(personaje, 'brazo_trasero_reposo'),
    tieneManoTras: (segs.brazo_tras_sup.visibilidad !== 'oculto') && tieneUrlPiezaPiro(personaje, 'mano_trasera'),
    tieneManoRel: tieneUrlPiezaPiro(personaje, 'mano_relajada'),
    piernasArtDel: legDel,
    piernasArtTras: legTras,
    piernasArtCompleto: legDel && ((segs.pierna_tras_sup.visibilidad === 'oculto') ? true : legTras),
    tieneTorsoArt: tieneUrlPiezaPiro(personaje, 'torso_base') || tieneUrlPiezaPiro(personaje, 'torso_frente') || tieneUrlPiezaPiro(personaje, 'torso_perfil') || tieneUrlPiezaPiro(personaje, 'torso_espalda_3_4') || tieneUrlPiezaPiro(personaje, 'torso_espalda')
  };
}

export function resolverModoBrazosPiro(personaje, brazoDelSol, brazoTrasSol, tieneProp, opts) {
  const o = opts || {};
  const vIdM = o.vistaId || '3_4';
  const caps = resolverCapacidadesRigPiro(personaje, vIdM, o);
  const segs = caps.segmentos;
  const trasOculto = Boolean(segs && segs.brazo_tras_sup && segs.brazo_tras_sup.visibilidad === 'oculto');
  const reqDel = Boolean(o.requiereManoDel);
  const reqTras = Boolean(o.requiereManoTras);
  const rawDel = String(brazoDelSol || '');
  const defDel = (tieneProp && tieneUrlPiezaPiro(personaje, 'brazo_delantero_prop')) ? 'brazo_delantero_prop' : 'brazo_delantero_reposo';
  let brazoDel = defDel;
  if (rawDel === 'ninguno' || rawDel.indexOf('trasero') >= 0) {
    brazoDel = 'ninguno';
  } else if (rawDel === 'articulado') {
    brazoDel = caps.artDelCompleto ? 'articulado' : defDel;
  } else if (!rawDel || rawDel === 'auto') {
    brazoDel = caps.artDelCompleto ? 'articulado' : defDel;
  } else {
    brazoDel = (tieneUrlPiezaPiro(personaje, rawDel) || !caps.artDelCompleto) ? rawDel : 'articulado';
  }
  if (reqDel && caps.artDelCompleto && brazoDel !== 'ninguno' && brazoDel !== 'brazos_cruzados' && brazoDel !== 'manos_cintura') {
    brazoDel = 'articulado';
  }
  const rawTras = String(brazoTrasSol || '');
  let brazoTras = trasOculto ? 'ninguno' : 'brazo_trasero_reposo';
  if (trasOculto || rawTras === 'ninguno') {
    brazoTras = 'ninguno';
  } else if (rawTras === 'articulado') {
    brazoTras = caps.artTrasCompleto ? 'articulado' : 'brazo_trasero_reposo';
  } else if (!rawTras || rawTras === 'auto') {
    brazoTras = (brazoDel === 'articulado' && caps.artTrasCompleto) ? 'articulado' : 'brazo_trasero_reposo';
  } else {
    brazoTras = (tieneUrlPiezaPiro(personaje, rawTras) || !caps.artTrasCompleto) ? rawTras : 'articulado';
  }
  if (!trasOculto && reqTras && caps.artTrasCompleto && brazoTras !== 'ninguno') {
    brazoTras = 'articulado';
  }
  const faltantesArtDel = [];
  if (!segs.brazo_del_sup.autorizado || !segs.brazo_del_sup.slotUsado) faltantesArtDel.push(segs.brazo_del_sup.motivo || 'brazo_del_sup');
  if (!segs.brazo_del_ant.autorizado || !segs.brazo_del_ant.slotUsado) faltantesArtDel.push(segs.brazo_del_ant.motivo || 'brazo_del_ant');
  const faltantesArtTras = [];
  if (!trasOculto) {
    if (!segs.brazo_tras_sup.autorizado || !segs.brazo_tras_sup.slotUsado) faltantesArtTras.push(segs.brazo_tras_sup.motivo || 'brazo_tras_sup');
    if (!segs.brazo_tras_ant.autorizado || !segs.brazo_tras_ant.slotUsado) faltantesArtTras.push(segs.brazo_tras_ant.motivo || 'brazo_tras_ant');
  }
  return { brazoDel: brazoDel, brazoTras: brazoTras, caps: caps, faltantesArtDel: faltantesArtDel, faltantesArtTras: faltantesArtTras };
}

export function resolverTorsoArtPiro(personaje, cuerpoKey, ang360, estrictoV3) {
  const esV3 = Boolean(estrictoV3 || (personaje && personaje.rig_estandar === 'v3'));
  const c = String(cuerpoKey || 'cuerpo_base');
  const suf = c === 'cuerpo_frente' ? 'frente' : (c === 'cuerpo_perfil' ? 'perfil' : (c === 'cuerpo_espalda_3_4' ? 'espalda_3_4' : (c === 'cuerpo_espalda' ? 'espalda' : 'base')));
  const cand = 'torso_' + suf;
  if (tieneUrlPiezaPiro(personaje, cand)) return cand;
  if (ang360 && ang360.cuerpo) {
    const cand2 = String(ang360.cuerpo).replace(/^cuerpo_/, 'torso_');
    if (tieneUrlPiezaPiro(personaje, cand2)) return cand2;
  }
  if (esV3 && cand !== 'torso_base') return '';
  return tieneUrlPiezaPiro(personaje, 'torso_base') ? 'torso_base' : '';
}

export function resolverCuerpoPiro(personaje, cuerpoSol, ang360) {
  const req = String(cuerpoSol || '').trim();
  const esStd = !req || CUERPOS_ANGULO_STD_PIRO.indexOf(req) >= 0;
  if (!esStd) {
    if (ang360 && ang360.id) {
      const suf = ang360.id === 'frente' ? '_frente' : ((ang360.id === 'perfil_der' || ang360.id === 'perfil_izq') ? '_perfil' : (ang360.id === 'espalda' ? '_espalda' : ((ang360.id === 'espalda_3_4_der' || ang360.id === 'espalda_3_4_izq') ? '_espalda_3_4' : '')));
      if (suf && tieneUrlPiezaPiro(personaje, req + suf)) return req + suf;
    }
    return req;
  }
    if (req && req !== 'cuerpo_base' && (!ang360 || ang360.cuerpo === 'cuerpo_base')) return req;
  if (ang360 && ang360.cuerpo) return ang360.cuerpo;
  return req || 'cuerpo_base';
}

export function resolverZonaAccesorioPiro(accKey, accObj) {
  if (!accKey) return '';
  const zExp = accObj && accObj.zona_anclaje ? String(accObj.zona_anclaje).toLowerCase().trim() : '';
  if (zExp === 'ojos' || zExp === 'cabeza_top' || zExp === 'cabeza') return 'cabeza';
  if (zExp === 'cuello' || zExp === 'torso') return 'torso';
  if (zExp === 'mano' || zExp === 'frente') return 'frente';
  const accTxt = ((accObj && accObj.etiqueta ? accObj.etiqueta : '') + ' ' + accKey).toLowerCase();
  if (/(gafa|lente|visor|audifon|gorra|sombrero|corona|diadema|casco|pelo|barba)/.test(accTxt)) return 'cabeza';
  if (/(hoodie|camis|chaquet|blazer|chaleco|abrigo|sueter|cadena|collar|corbata|vest)/.test(accTxt)) return 'torso';
  return 'frente';
}

export const ANGULOS_360_PIRO = {
  frente: { id: 'frente', nombre: '0° Frente', cabeza: 'cabeza_frente', cuerpo: 'cuerpo_frente', flipAuto: false, ocultarCara: false },
  '3_4_der': { id: '3_4_der', nombre: '45° 3/4 Der', cabeza: 'cabeza_base', cuerpo: 'cuerpo_base', flipAuto: false, ocultarCara: false },
  perfil_der: { id: 'perfil_der', nombre: '90° Perfil Der', cabeza: 'cabeza_perfil', cuerpo: 'cuerpo_perfil', flipAuto: false, ocultarCara: false },
  espalda_3_4_der: { id: 'espalda_3_4_der', nombre: '135° Esp 3/4 Der', cabeza: 'cabeza_espalda_3_4', cuerpo: 'cuerpo_espalda_3_4', flipAuto: false, ocultarCara: true },
  espalda: { id: 'espalda', nombre: '180° Espalda', cabeza: 'cabeza_espalda', cuerpo: 'cuerpo_espalda', flipAuto: false, ocultarCara: true },
  espalda_3_4_izq: { id: 'espalda_3_4_izq', nombre: '225° Esp 3/4 Izq', cabeza: 'cabeza_espalda_3_4', cuerpo: 'cuerpo_espalda_3_4', flipAuto: true, ocultarCara: true },
  perfil_izq: { id: 'perfil_izq', nombre: '270° Perfil Izq', cabeza: 'cabeza_perfil', cuerpo: 'cuerpo_perfil', flipAuto: true, ocultarCara: false },
  '3_4_izq': { id: '3_4_izq', nombre: '315° 3/4 Izq', cabeza: 'cabeza_base', cuerpo: 'cuerpo_base', flipAuto: true, ocultarCara: false }
};

export const CEJAS_PIRO = {
  neutro: 'Neutro', enojado: 'Enojado', triste: 'Triste', duda_izq: 'Duda Izq',
  duda_der: 'Duda Der', sorpresa: 'Sorpresa', coqueto: 'Coqueto', preocupado: 'Preocupado', sarcasmo: 'Sarcasmo'
};

export function resolverAngulo360Piro(anguloId) {
  if (!anguloId || !ANGULOS_360_PIRO[anguloId]) return null;
  return ANGULOS_360_PIRO[anguloId];
}

export function obtenerPerspectivaCabeza(cabezaKey) {
  const k = String(cabezaKey || 'cabeza_base');
  if (k === 'cabeza_frente') return 'frente';
  if (k === 'cabeza_perfil') return 'perfil';
  if (k === 'cabeza_espalda' || k === 'cabeza_espalda_3_4') return 'espalda';
  return '3_4';
}

export const AJUSTES_CAPA_KEYS = ['cuerpo', 'cabeza', 'ojos', 'cejas', 'boca', 'brazo', 'mano', 'pierna', 'acc'];

export function normalizarAjusteObjPiro(v) {
  return {
    dx: (v && typeof v.dx === 'number' && Number.isFinite(v.dx)) ? v.dx : 0,
    dy: (v && typeof v.dy === 'number' && Number.isFinite(v.dy)) ? v.dy : 0,
    sc: (v && typeof v.sc === 'number' && v.sc > 0.2 && v.sc < 3) ? v.sc : 1,
    rot: (v && typeof v.rot === 'number' && Number.isFinite(v.rot)) ? Math.max(-180, Math.min(180, v.rot)) : 0,
    flipX: Boolean(v && v.flipX)
  };
}

export function parsearAjustesCapas(p) {
  const raw = (p && p.ajustes_capas && typeof p.ajustes_capas === 'object') ? p.ajustes_capas : {};
  const out = {};
  AJUSTES_CAPA_KEYS.forEach(function(k) { out[k] = normalizarAjusteObjPiro(raw[k]); });
  return out;
}

export function parsearAjustePiezaPiro(p, slotKey, campoAlt) {
  const pzs = (p && p.piezas) || {};
  const pz = slotKey ? pzs[slotKey] : null;
  const raw = pz ? (campoAlt ? pz[campoAlt] : pz.ajuste) : null;
  return normalizarAjusteObjPiro(raw);
}

export function combinarAjustesPiro(a, b) {
  const x = normalizarAjusteObjPiro(a), y = normalizarAjusteObjPiro(b);
  return {
    dx: Number((x.dx + y.dx).toFixed(2)),
    dy: Number((x.dy + y.dy).toFixed(2)),
    sc: Math.max(0.2, Math.min(3, Number((x.sc * y.sc).toFixed(4)))),
    rot: Number((x.rot + y.rot).toFixed(2)),
    flipX: Boolean(x.flipX) !== Boolean(y.flipX)
  };
}

function aplicarTransformAjuste(ctx, aj, ax, ay) {
  if (!aj) return;
  const dx = Number(aj.dx) || 0, dy = Number(aj.dy) || 0;
  const sc = (typeof aj.sc === 'number' && aj.sc > 0.2 && aj.sc < 3) ? aj.sc : 1;
  const rot = Number(aj.rot) || 0, fl = Boolean(aj.flipX);
  if (dx === 0 && dy === 0 && sc === 1 && rot === 0 && !fl) return;
  ctx.translate(ax + dx, ay + dy);
  if (rot !== 0) ctx.rotate((rot * Math.PI) / 180);
  if (fl || sc !== 1) ctx.scale((fl ? -1 : 1) * sc, sc);
  ctx.translate(-ax, -ay);
}

export function parsearMoldes(p) {
  let raw = null;
  if (p && p.pivotes && typeof p.pivotes === 'object') raw = p.pivotes;
  else if (p && p.pivotes_json) {
    try { raw = JSON.parse(p.pivotes_json); } catch (e) { raw = null; }
  }
  const moldes = {};
  if (raw && raw._moldes && typeof raw._moldes === 'object') {
    Object.keys(raw._moldes).forEach(function(mk) {
      const m = raw._moldes[mk];
      if (m && typeof m === 'object') moldes[mk] = m;
    });
  }
  const cajasLegacy = (raw && raw._cajas && typeof raw._cajas === 'object') ? raw._cajas : null;
  if (cajasLegacy && !moldes.cabeza_base) {
    const zBase = {};
    ['ojos', 'boca', 'accesorio'].forEach(function(z) {
      if (cajasLegacy[z] && cajasLegacy[z].w > 4 && cajasLegacy[z].h > 4) {
        zBase[z] = { caja: cajasLegacy[z], puntos: [] };
      }
    });
    if (Object.keys(zBase).length > 0) {
      moldes.cabeza_base = { angulo: '3_4', zonas: zBase, calibrado: true };
    }
  }
  return moldes;
}

export function calcularTransformZona(cajaSrc, cajaDst) {
  if (!cajaSrc || !cajaDst || !(cajaSrc.w > 4) || !(cajaSrc.h > 4) || !(cajaDst.w > 4) || !(cajaDst.h > 4)) return null;
  const cxSrc = cajaSrc.x + cajaSrc.w / 2;
  const cySrc = cajaSrc.y + cajaSrc.h / 2;
  const cxDst = cajaDst.x + cajaDst.w / 2;
  const cyDst = cajaDst.y + cajaDst.h / 2;
  const sc = Math.min(cajaDst.w / cajaSrc.w, cajaDst.h / cajaSrc.h);
  return { cxSrc: cxSrc, cySrc: cySrc, cxDst: cxDst, cyDst: cyDst, scale: Math.max(0.45, Math.min(2.2, sc)) };
}

export function resolverPiezaPerspectiva(personaje, grupo, claveSolicitada, cabezaKey, opts) {
  const cfg = opts || {};
  const piezas = (personaje && personaje.piezas) || {};
  const persp = obtenerPerspectivaCabeza(cabezaKey);
  const pref = grupo === 'ojos' ? 'ojos_' : (grupo === 'cejas' ? 'cejas_' : 'boca_');
  const defBase = grupo === 'ojos' ? 'ojos_neutro' : (grupo === 'cejas' ? 'cejas_neutro' : 'boca_cerrada');
  const rawStr = String(claveSolicitada || defBase);
  const sinPref = rawStr.indexOf(pref) === 0 ? rawStr.slice(pref.length) : rawStr;
  const exprLimpia = sinPref.replace(/^(frente|perfil)_/, '') || (grupo === 'boca' ? 'cerrada' : 'neutro');
  const claveExacta = persp === '3_4' ? (pref + exprLimpia) : (pref + persp + '_' + exprLimpia);
  const claveDefaultPersp = persp === '3_4' ? defBase : (pref + persp + '_' + (grupo === 'boca' ? 'cerrada' : 'neutro'));

  if (piezas[claveExacta] && piezas[claveExacta].url) {
    return { key: claveExacta, url: piezas[claveExacta].url, esExacta: true, perspectiva: persp, transform: null };
  }
  if (persp === '3_4') {
    if (piezas[defBase] && piezas[defBase].url && !cfg.sinFallbackDefault) {
      return { key: defBase, url: piezas[defBase].url, esExacta: true, perspectiva: persp, transform: null };
    }
    return { key: claveExacta, url: null, esExacta: false, perspectiva: persp, transform: null };
  }
  if (piezas[claveDefaultPersp] && piezas[claveDefaultPersp].url && !cfg.sinFallbackDefault) {
    return { key: claveDefaultPersp, url: piezas[claveDefaultPersp].url, esExacta: true, perspectiva: persp, transform: null };
  }

  const moldes = parsearMoldes(personaje);
  const zonaKey = grupo === 'cejas' ? 'ojos' : grupo;
  const zSrc = moldes.cabeza_base && moldes.cabeza_base.zonas && moldes.cabeza_base.zonas[zonaKey] ? moldes.cabeza_base.zonas[zonaKey].caja : null;
  const zDst = moldes[cabezaKey] && moldes[cabezaKey].zonas && moldes[cabezaKey].zonas[zonaKey] ? moldes[cabezaKey].zonas[zonaKey].caja : null;
  const tf = calcularTransformZona(zSrc, zDst);

      if (cfg.soloPerspectiva) {
    if (persp === 'perfil' && !cfg.estrictoV3) {
      const k34P = pref + exprLimpia;
      const u34P = (piezas[k34P] && piezas[k34P].url) || (piezas[defBase] && piezas[defBase].url) || null;
      if (u34P) return { key: (piezas[k34P] && piezas[k34P].url) ? k34P : defBase, url: u34P, esExacta: false, adaptada: true, perspectiva: persp, transform: tf };
    }
    if (grupo === 'boca' && cfg.adaptarBocas && persp === 'frente' && tf) {
      const k34 = pref + exprLimpia;
      const u34 = (piezas[k34] && piezas[k34].url) || (piezas[defBase] && piezas[defBase].url) || null;
      if (u34) return { key: (piezas[k34] && piezas[k34].url) ? k34 : defBase, url: u34, esExacta: false, adaptada: true, perspectiva: persp, transform: tf };
    }
    return { key: claveExacta, url: null, esExacta: false, perspectiva: persp, transform: null };
  }

  const kFb = pref + exprLimpia;
  const uFb = (piezas[kFb] && piezas[kFb].url) || (piezas[defBase] && piezas[defBase].url) || null;
  if (uFb) {
    return { key: (piezas[kFb] && piezas[kFb].url) ? kFb : defBase, url: uFb, esExacta: false, adaptada: Boolean(tf), perspectiva: persp, transform: tf };
  }
  return { key: claveExacta, url: null, esExacta: false, perspectiva: persp, transform: null };
}

export function recalcularVisemasAcusticosPiro(env, lipsyncCfg) {
  if (!env || !Array.isArray(env.frames) || !env.frames.length) return [];
  const norm = env.frames, totalFrames = norm.length, rate = env.fps || 24;
  const lowR = env.lowR || [], midR = env.midR || [], highR = env.highR || [], zcrHzArr = env.zcrHzArr || [];
  const ls = (lipsyncCfg && typeof lipsyncCfg === 'object') ? lipsyncCfg : {};
  const piso = Number(env.pisoRuido) || 0;
  const umbAbrirBase = Number(ls.umbral_abrir) > 0.02 ? Number(ls.umbral_abrir) : 0.14;
  const umbCerrarBase = Number(ls.umbral_cerrar) > 0.01 ? Number(ls.umbral_cerrar) : 0.085;
  const umbAbrir = Math.max(umbAbrirBase, piso * 1.9);
  const umbCerrar = Math.min(umbAbrir * 0.92, Math.max(umbCerrarBase, piso * 1.25));
  const holdSeg = Math.max(0.055, Math.min(0.28, (Number(ls.hold_min_ms) || 120) / 1000));
  const rawVis = new Array(totalFrames);
  let activo = false;
  for (let f = 0; f < totalFrames; f++) {
    const a0 = norm[Math.max(0, f - 1)] || 0;
    const a1 = norm[f] || 0;
    const a2 = norm[Math.min(totalFrames - 1, f + 1)] || 0;
    const aSuave = a0 * 0.25 + a1 * 0.5 + a2 * 0.25;
    if (!activo && aSuave >= umbAbrir) activo = true;
    else if (activo && aSuave < umbCerrar) activo = false;
    if (!activo) { rawVis[f] = 'boca_cerrada'; continue; }
    const lo = lowR[f] || 0, mi = midR[f] || 0, hi = highR[f] || 0, zhz = zcrHzArr[f] || 1200;
    if (hi > 0.34 || zhz > 2400) rawVis[f] = aSuave > 0.30 ? 'boca_ee' : 'boca_s';
    else if (mi > 0.36 && aSuave > 0.44) rawVis[f] = 'boca_aa';
    else if (lo > 0.60 && zhz < 980) rawVis[f] = aSuave > 0.36 ? 'boca_oh' : 'boca_oo';
    else if (aSuave > 0.56) rawVis[f] = 'boca_aa';
    else if (aSuave > 0.26) rawVis[f] = lo > 0.48 ? 'boca_oh' : 'boca_ee';
    else rawVis[f] = 'boca_media';
  }
  const minHoldF = Math.max(2, Math.round(rate * holdSeg));
  const acustico = rawVis.slice();
  for (let f = 1; f < totalFrames - 1; f++) {
    if (acustico[f] !== acustico[f - 1] && acustico[f - 1] === acustico[f + 1]) acustico[f] = acustico[f - 1];
  }
  let curV = acustico[0] || 'boca_cerrada', holdCnt = 1;
  for (let f = 1; f < totalFrames; f++) {
    const cand = acustico[f];
    if (cand === curV) { holdCnt++; continue; }
    const esPausaReal = cand === 'boca_cerrada' && (f + 1 < totalFrames && acustico[f + 1] === 'boca_cerrada');
    const saliendoDePausa = curV === 'boca_cerrada';
    if (saliendoDePausa || esPausaReal || holdCnt >= minHoldF) {
      curV = cand; holdCnt = 1;
    } else {
      acustico[f] = curV; holdCnt++;
    }
  }
  return acustico;
}

export async function extraerEnvolventeAudio(url, fps, opts) {
  const rate = fps || 24;
  if (!url) return null;
  const o = opts || {};
  const lsCfg = o.lipsync || (o.personaje ? normalizarPerfilVocalV3(o.personaje).lipsync : null);
  const fLow = (lsCfg && Number(lsCfg.corte_grave_hz) >= 240) ? Math.round(Number(lsCfg.corte_grave_hz)) : 520;
  const fHigh = (lsCfg && Number(lsCfg.corte_agudo_hz) >= 1000) ? Math.round(Number(lsCfg.corte_agudo_hz)) : 1800;
  const key = url + '@' + rate + '@' + fLow + '_' + fHigh;
  const hitEnv = lruGet(_envCache, key);
  if (hitEnv) return hitEnv;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!_audioCtx) _audioCtx = new AC();
    let buf = null;
    if (String(url).indexOf('data:') === 0 && String(url).indexOf(';base64,') > 0) {
      const bin = atob(String(url).split(',')[1]);
      const u8 = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
      buf = u8.buffer;
    } else {
      const urlAudReal = (String(url).indexOf('piro-idb://') === 0) ? await resolverUrlRecursoPiro(url) : url;
      if (!urlAudReal) return null;
      const resp = await fetch(urlAudReal);
      if (!resp.ok) return null;
      buf = await resp.arrayBuffer();
    }
    const audioBuf = await _audioCtx.decodeAudioData(buf);
    const ch = audioBuf.getChannelData(0);
    const sr = audioBuf.sampleRate || 48000;
    const win = Math.max(1, Math.floor(sr / rate));
    const totalFrames = Math.max(1, Math.ceil(ch.length / win));
    const rms = new Float32Array(totalFrames);
    const lowR = new Float32Array(totalFrames);
    const midR = new Float32Array(totalFrames);
    const highR = new Float32Array(totalFrames);
    const zcrHzArr = new Float32Array(totalFrames);
    const aLow = 1 - Math.exp((-2 * Math.PI * fLow) / sr);
    const aMid = 1 - Math.exp((-2 * Math.PI * fHigh) / sr);
    let lp1 = 0, lp2 = 0;
    for (let f = 0; f < totalFrames; f++) {
      let sum = 0, sL = 0, sM = 0, sH = 0, zc = 0;
      const ini = f * win;
      const fin = Math.min(ch.length, ini + win);
      const n = Math.max(1, fin - ini);
      let prev = ini > 0 ? ch[ini - 1] : 0;
      for (let i = ini; i < fin; i++) {
        const x = ch[i];
        sum += x * x;
        lp1 += aLow * (x - lp1);
        lp2 += aMid * (x - lp2);
        const mBand = lp2 - lp1;
        const hBand = x - lp2;
        sL += lp1 * lp1;
        sM += mBand * mBand;
        sH += hBand * hBand;
        if ((x >= 0 && prev < 0) || (x < 0 && prev >= 0)) zc++;
        prev = x;
      }
      rms[f] = Math.sqrt(sum / n);
      const totE = sL + sM + sH + 1e-12;
      lowR[f] = sL / totE;
      midR[f] = sM / totE;
      highR[f] = sH / totE;
      zcrHzArr[f] = (zc / (2 * n)) * sr;
    }
    const sorted = Array.from(rms).sort(function(a, b) { return a - b; });
    const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] || 0.001;
    const p15 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.15))] || 0;
    const refMax = Math.max(0.002, p95);
    const norm = new Array(totalFrames);
    for (let f = 0; f < totalFrames; f++) norm[f] = Number(Math.min(1, rms[f] / refMax).toFixed(3));
    const piso = Math.min(0.08, p15 / refMax);
    const env = { fps: rate, duracion: audioBuf.duration, frames: norm, lowR: lowR, midR: midR, highR: highR, zcrHzArr: zcrHzArr, corteGraveHz: fLow, corteAgudoHz: fHigh, pisoRuido: Number(piso.toFixed(3)), _acCache: {} };
    env.acustico = recalcularVisemasAcusticosPiro(env, lsCfg);
    lruSet(_envCache, key, env, MAX_ENV_CACHE);
    return env;
  } catch (e) {
    return null;
  }
}

export function obtenerBocaDesdeEnvolvente(env, tiempoLocalSeg, textoFallback) {
  if (env && Array.isArray(env.frames) && env.frames.length > 0) {
    const idx = Math.floor(Math.max(0, tiempoLocalSeg) * (env.fps || 24));
    if (idx >= env.frames.length) return 'boca_cerrada';
    const amp = obtenerAmpSuavizadaEnvPiro(env, tiempoLocalSeg);
    if (amp < 0.14) return 'boca_cerrada';
    if (amp < 0.42) return 'boca_media';
    return 'boca_abierta';
  }
  if (textoFallback && String(textoFallback).trim()) {
    const fase = Math.floor(Math.max(0, tiempoLocalSeg) * 7) % 3;
    return fase === 0 ? 'boca_cerrada' : (fase === 1 ? 'boca_media' : 'boca_abierta');
  }
  return 'boca_cerrada';
}

const FALLBACK_BOCAS_VISEMA = {
  boca_mbp: ['boca_mbp', 'boca_cerrada'],
  boca_aa: ['boca_aa', 'boca_abierta', 'boca_media', 'boca_oh', 'boca_cerrada'],
  boca_ee: ['boca_ee', 'boca_media', 'boca_sonrisa', 'boca_aa', 'boca_abierta', 'boca_oh', 'boca_cerrada'],
  boca_oh: ['boca_oh', 'boca_oo', 'boca_o_u', 'boca_media', 'boca_aa', 'boca_abierta', 'boca_cerrada'],
  boca_oo: ['boca_oo', 'boca_oh', 'boca_o_u', 'boca_media', 'boca_aa', 'boca_cerrada'],
  boca_fv: ['boca_fv', 'boca_f_v', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_oh', 'boca_cerrada'],
  boca_lth: ['boca_lth', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_aa', 'boca_oh', 'boca_cerrada'],
  boca_s: ['boca_s', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_oh', 'boca_aa', 'boca_cerrada'],
  boca_dtn: ['boca_dtn', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_oh', 'boca_aa', 'boca_cerrada'],
  boca_sh: ['boca_sh', 'boca_oh', 'boca_oo', 'boca_o_u', 'boca_media', 'boca_aa', 'boca_cerrada'],
  boca_kg: ['boca_kg', 'boca_media', 'boca_aa', 'boca_abierta', 'boca_oh', 'boca_cerrada'],
  boca_r: ['boca_r', 'boca_oh', 'boca_oo', 'boca_o_u', 'boca_media', 'boca_aa', 'boca_cerrada'],
  boca_f_v: ['boca_fv', 'boca_f_v', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_oh', 'boca_cerrada'],
  boca_o_u: ['boca_oh', 'boca_oo', 'boca_o_u', 'boca_media', 'boca_aa', 'boca_abierta', 'boca_cerrada'],
  boca_dientes: ['boca_s', 'boca_dtn', 'boca_dientes', 'boca_media', 'boca_ee', 'boca_oh', 'boca_cerrada'],
  boca_abierta: ['boca_aa', 'boca_abierta', 'boca_media', 'boca_oh', 'boca_cerrada'],
  boca_media: ['boca_media', 'boca_ee', 'boca_oh', 'boca_aa', 'boca_abierta', 'boca_cerrada'],
  boca_sonrisa: ['boca_sonrisa', 'boca_ee', 'boca_cerrada'],
  boca_risa: ['boca_risa', 'boca_carcajada', 'boca_aa', 'boca_abierta'],
  boca_cerrada: ['boca_cerrada', 'boca_mbp']
};

export function palabraAVisemasPiro(palabra) {
  const w = String(palabra || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');
  if (!w) return [];
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const ch = w[i], nxt = w[i + 1] || '', dig = ch + nxt;
    let v = '';
    if (dig === 'ch' || dig === 'sh') { v = 'boca_sh'; i++; }
    else if (dig === 'ph') { v = 'boca_fv'; i++; }
    else if (dig === 'qu' || dig === 'oo' || dig === 'wh') { v = 'boca_oo'; i++; }
    else if (dig === 'aw' || dig === 'ay' || dig === 'ai') { v = 'boca_aa'; i++; }
    else if (dig === 'or') { v = 'boca_oh'; i++; }
    else if (ch === 'a') v = 'boca_aa';
    else if (ch === 'e' || ch === 'i' || ch === 'y') v = 'boca_ee';
    else if (ch === 'o') v = 'boca_oh';
    else if (ch === 'u' || ch === 'w') v = 'boca_oo';
    else if (ch === 'm' || ch === 'b' || ch === 'p') v = 'boca_mbp';
    else if (ch === 'f' || ch === 'v') v = 'boca_fv';
    if (v && (out.length === 0 || out[out.length - 1] !== v)) out.push(v);
  }
  if (!out.length) out.push('boca_ee');
  return out;
}

function compactarPistaVisemasMinHoldPiro(rawPista, minHoldSeg) {
  if (!Array.isArray(rawPista) || !rawPista.length) return [];
  const minH = Math.max(0.085, Number(minHoldSeg) || 0.105);
  const out = [];
  for (let i = 0; i < rawPista.length; i++) {
    const cur = rawPista[i];
    if (!cur) continue;
    const prev = out.length ? out[out.length - 1] : null;
    if (prev && Math.abs((prev.t + prev.d) - cur.t) <= 0.045) {
      if (prev.b === cur.b || prev.d < minH) {
        const esVocalCur = (cur.b === 'boca_aa' || cur.b === 'boca_oh' || cur.b === 'boca_oo' || cur.b === 'boca_ee');
        const esVocalPrev = (prev.b === 'boca_aa' || prev.b === 'boca_oh' || prev.b === 'boca_oo' || prev.b === 'boca_ee');
        if (esVocalCur && !esVocalPrev) prev.b = cur.b;
        prev.d = Number(((cur.t + cur.d) - prev.t).toFixed(3));
        continue;
      }
    }
    out.push({ t: Number(cur.t.toFixed(3)), d: Number(Math.max(0.05, cur.d).toFixed(3)), b: cur.b });
  }
  return out;
}

export function construirVisemasDesdeMarcasPiro(marcas, textoFallback, duracionSeg, env, opts) {
  const MIN_HOLD = (opts && Number(opts.hold_min_ms) >= 55) ? (Number(opts.hold_min_ms) / 1000) : 0.115;
  const pista = [];
  if (Array.isArray(marcas) && marcas.length > 0) {
    marcas.forEach(function(m) {
      const t0 = Math.max(0, Number(m.t) || 0);
      const d = Math.max(0.08, Number(m.d) || 0.18);
      const seq = (m.visema || m.tipo === 'risa') ? [String(m.visema || 'boca_risa')] : palabraAVisemasPiro(m.w);
      if (!seq.length) return;
      const maxSlots = Math.max(1, Math.floor(d / MIN_HOLD));
      const seqEf = seq.length > maxSlots ? seq.filter(function(_, idxS) { return idxS === 0 || idxS === seq.length - 1 || (idxS % Math.ceil(seq.length / maxSlots) === 0); }).slice(0, maxSlots) : seq;
      const paso = d / seqEf.length;
      for (let i = 0; i < seqEf.length; i++) {
        pista.push({ t: Number((t0 + i * paso).toFixed(3)), d: Number(paso.toFixed(3)), b: seqEf[i] });
      }
    });
    return compactarPistaVisemasMinHoldPiro(pista, MIN_HOLD);
  }
  if (env && Array.isArray(env.acustico) && env.acustico.length > 0) {
    const fpsA = env.fps || 24, dtA = 1 / fpsA;
    let i = 0;
    while (i < env.acustico.length) {
      const b = env.acustico[i];
      let j = i + 1;
      while (j < env.acustico.length && env.acustico[j] === b) j++;
      if (b && b !== 'boca_cerrada') {
        pista.push({ t: Number((i * dtA).toFixed(3)), d: Number(((j - i) * dtA).toFixed(3)), b: b });
      }
      i = j;
    }
    return pista;
  }
  const palabras = String(textoFallback || '').trim().split(/\s+/).filter(Boolean);
  if (!palabras.length) return pista;
  const total = Math.max(0.5, Number(duracionSeg) || (palabras.length * 0.36));
  const pesos = palabras.map(function(w) { return Math.max(2, w.replace(/[^a-zA-ZáéíóúñÁÉÍÓÚÑ]/g, '').length); });
  const sumP = pesos.reduce(function(a, b) { return a + b; }, 0) || 1;
  let cur = 0.06;
  const spanUtil = Math.max(0.3, total - 0.18);
  palabras.forEach(function(w, idx) {
    const dw = (pesos[idx] / sumP) * spanUtil;
    const seq = palabraAVisemasPiro(w);
    if (seq.length) {
      const maxS = Math.max(1, Math.floor(dw / MIN_HOLD));
      const seqEf = seq.length > maxS ? seq.slice(0, maxS) : seq;
      const paso = dw / seqEf.length;
      for (let i = 0; i < seqEf.length; i++) {
        pista.push({ t: Number((cur + i * paso).toFixed(3)), d: Number(paso.toFixed(3)), b: seqEf[i] });
      }
    }
    cur += dw;
  });
  return compactarPistaVisemasMinHoldPiro(pista, MIN_HOLD);
}

function elegirBocaDisponiblePiro(personaje, cabezaKey, bocaObjetivo) {
  if (!personaje) return bocaObjetivo;
  const esV3B = Boolean(personaje && personaje.rig_estandar === 'v3');
  const cands = FALLBACK_BOCAS_VISEMA[bocaObjetivo] || [bocaObjetivo, 'boca_media', 'boca_cerrada'];
  for (let i = 0; i < cands.length; i++) {
    const r = resolverPiezaPerspectiva(personaje, 'boca', cands[i], cabezaKey, { soloPerspectiva: esV3B, sinFallbackDefault: true, estrictoV3: esV3B });
    if (r && r.url) return cands[i];
  }
  return bocaObjetivo;
}

export function obtenerAmpSuavizadaEnvPiro(env, tSeg) {
  if (!env || !Array.isArray(env.frames) || !env.frames.length) return 0;
  const fPos = Math.max(0, Number(tSeg) || 0) * (env.fps || 24);
  const idx = Math.floor(fPos);
  if (idx >= env.frames.length) return 0;
  const last = env.frames.length - 1;
  const p2 = env.frames[Math.max(0, idx - 2)] || 0;
  const p1 = env.frames[Math.max(0, idx - 1)] || 0;
  const c = env.frames[idx] || 0;
  const n1 = env.frames[Math.min(last, idx + 1)] || 0;
  const n2 = env.frames[Math.min(last, idx + 2)] || 0;
  const avg = p2 * 0.12 + p1 * 0.22 + c * 0.32 + n1 * 0.22 + n2 * 0.12;
  return avg <= 0.01 ? 0 : Number(Math.min(1, Math.pow(avg, 0.78)).toFixed(3));
}

export function obtenerBocaLipSyncPiro(opts) {
  const o = opts || {};
  const t = Math.max(0, Number(o.tiempoLocal) || 0);
    const pvLS = normalizarPerfilVocalV3(o.personaje);
  const LEAD_PRE_VIS = (pvLS.lipsync.adelanto_ms || 45) / 1000;
  const tVis = Math.max(0, t + LEAD_PRE_VIS + (Number(o.visemaOffset) || 0));
  const modo = o.modo === 'volumen' ? 'volumen' : 'visemas';
  const env = o.envolvente || null;
  const texto = String(o.texto || '');
  const cabezaKey = o.cabezaKey || 'cabeza_base';
  const resolverBoca = objetivo => {
    if (typeof o.onMeta === 'function') o.onMeta(objetivo);
    return elegirBocaDisponiblePiro(o.personaje, cabezaKey, objetivo);
  };
  if (modo === 'volumen') {
    return resolverBoca(obtenerBocaDesdeEnvolvente(env, tVis, texto));
  }
    const tieneMarcasReales = Array.isArray(o.marcas) && o.marcas.length > 0;
  const tieneBandas = Boolean(env && env.lowR && env.frames && env.frames.length > 0);
  let acArr = null;
  if (tieneBandas) {
    const sigAc = pvLS.lipsync.umbral_abrir + '|' + pvLS.lipsync.umbral_cerrar + '|' + pvLS.lipsync.hold_min_ms;
    if (!env._acCache) env._acCache = {};
    if (!env._acCache[sigAc]) env._acCache[sigAc] = recalcularVisemasAcusticosPiro(env, pvLS.lipsync);
    acArr = env._acCache[sigAc];
  } else if (env && Array.isArray(env.acustico) && env.acustico.length > 0) {
    acArr = env.acustico;
  }
  const tieneAcustico = Boolean(acArr && acArr.length > 0);
  let amp = -1;
  let bocaAcustica = '';
  if (env && Array.isArray(env.frames) && env.frames.length > 0) {
    const fpsE = env.fps || 24;
    const idxVis = Math.floor(tVis * fpsE);
    if (idxVis >= env.frames.length) return resolverBoca('boca_cerrada');
    amp = obtenerAmpSuavizadaEnvPiro(env, tVis);
    if (tieneAcustico) {
      bocaAcustica = acArr[idxVis] || 'boca_cerrada';
      if (bocaAcustica === 'boca_cerrada') return resolverBoca('boca_cerrada');
      if (!tieneMarcasReales) return resolverBoca(bocaAcustica);
    } else if (amp < pvLS.lipsync.umbral_cerrar) {
      return resolverBoca('boca_cerrada');
    }
  }
  let pista = tieneMarcasReales ? construirVisemasDesdeMarcasPiro(o.marcas, texto, o.duracion, null, pvLS.lipsync) : ((Array.isArray(o.visemas) && o.visemas.length > 0) ? o.visemas : null);
  if (!pista && texto.trim()) pista = construirVisemasDesdeMarcasPiro(null, texto, (env && env.duracion) || o.duracion || 3, env, pvLS.lipsync);
  if (pista && pista.length > 0) {
    for (let i = 0; i < pista.length; i++) {
      const it = pista[i];
      if (tVis >= it.t && tVis <= it.t + it.d + 0.015) {
        let bSel = it.b || 'boca_media';
        if (amp > 0.72 && (bSel === 'boca_media' || bSel === 'boca_ee' || bSel === 'boca_s')) bSel = 'boca_abierta';
        else if (amp >= 0 && amp < 0.20 && (bSel === 'boca_aa' || bSel === 'boca_abierta')) bSel = 'boca_media';
        return resolverBoca(bSel);
      }
    }
    if (bocaAcustica) return resolverBoca(bocaAcustica);
    if (amp >= 0.18) return resolverBoca(amp >= 0.50 ? 'boca_abierta' : 'boca_media');
    return resolverBoca('boca_cerrada');
  }
  return resolverBoca(obtenerBocaDesdeEnvolvente(env, tVis, texto));
}

export const MIRADAS_PIRO = {
  frente: { id: 'frente', nombre: 'Frente', x: 0, y: 0, dil: 1 },
  interlocutor: { id: 'interlocutor', nombre: 'Al Otro Actor', x: 0.35, y: 0, dil: 1, autoOtro: true },
  camara: { id: 'camara', nombre: 'A Camara', x: -0.08, y: 0.02, dil: 1.08 },
  arriba_frustracion: { id: 'arriba_frustracion', nombre: 'Frustracion Arriba', x: 0.05, y: -0.78, dil: 0.92 },
  abajo_culpa: { id: 'abajo_culpa', nombre: 'Culpa Abajo', x: 0.14, y: 0.74, dil: 0.95 },
  evadir_izq: { id: 'evadir_izq', nombre: 'Evadir Izq', x: -0.78, y: 0.1, dil: 0.94 },
  evadir_der: { id: 'evadir_der', nombre: 'Evadir Der', x: 0.78, y: 0.1, dil: 0.94 },
  arriba_pensar: { id: 'arriba_pensar', nombre: 'Pensar Arriba', x: 0.56, y: -0.64, dil: 1.0 },
  shock: { id: 'shock', nombre: 'Shock (Pequena)', x: 0, y: 0, dil: 0.54 },
  ternura: { id: 'ternura', nombre: 'Ternura (Grande)', x: 0, y: -0.05, dil: 1.32 }
};

function resolverVectorMirada(miradaId, vecInterlocutor) {
  const m = MIRADAS_PIRO[miradaId] || MIRADAS_PIRO.frente;
  if (m.autoOtro && vecInterlocutor) {
    return { x: Math.max(-0.85, Math.min(0.85, Number(vecInterlocutor.x) || 0)), y: Math.max(-0.8, Math.min(0.8, Number(vecInterlocutor.y) || 0)), dil: m.dil || 1 };
  }
  return { x: m.x || 0, y: m.y || 0, dil: m.dil || 1 };
}

export function evaluarMiradaActorPiro(actorObj, sc, tLocalSeg, vecInterlocutor, seedStr, ctxOpt) {
  const a = actorObj || {}, t = Math.max(0, Number(tLocalSeg) || 0);
  let prevId = a.mirada || (sc && sc.mirada) || (vecInterlocutor ? 'interlocutor' : 'frente');
  const cOpt = ctxOpt || {};
  let curId = prevId, tCambio = -1;
  const evs = (sc && Array.isArray(sc.eventos_actuacion)) ? sc.eventos_actuacion : [];
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i];
    if (!ev || typeof ev.t !== 'number' || !ev.mirada || (ev.actorId && ev.actorId !== a.id)) continue;
    const tLead = Math.max(0, ev.t - 0.16);
    if (t >= tLead) { prevId = curId; curId = ev.mirada; tCambio = tLead; }
  }
  const vPrev = resolverVectorMirada(prevId, vecInterlocutor);
  let vCur = resolverVectorMirada(curId, vecInterlocutor);
  let parpadeoCambio = tCambio >= 0 && prevId !== curId && t - tCambio < 0.115;
  if (tCambio < 0 && vecInterlocutor && (!sc || sc.vida_auto !== false)) {
    const h = hashSemillaPiro((seedStr || a.id || 'g') + '_conv');
    const ciclo = 3.8 + (h % 11) * 0.14;
    const fase = (t + (h % 17) * 0.19) % ciclo;
    if (cOpt.estaHablando && curId === 'camara' && fase > ciclo - 0.95) {
      vCur = resolverVectorMirada('interlocutor', vecInterlocutor);
      parpadeoCambio = fase < ciclo - 0.83;
    } else if (!cOpt.estaHablando && curId === 'interlocutor' && fase > ciclo - 0.80) {
      vCur = {x:vCur.x*0.68,y:vCur.y-0.04,dil:1.02};
    }
  }
  let x = vCur.x, y = vCur.y, dil = vCur.dil;
  if (tCambio >= 0 && (t - tCambio) < 0.095) {
    const k = evaluarCurvaPiro('easeOut', Math.max(0, (t - tCambio) / 0.095));
    x = vPrev.x + (vCur.x - vPrev.x) * k;
    y = vPrev.y + (vCur.y - vPrev.y) * k;
    dil = vPrev.dil + (vCur.dil - vPrev.dil) * k;
  }
    if (!sc || sc.vida_auto !== false) {
    const h = hashSemillaPiro(seedStr || a.id || 'gaze');
    const pasoMicro = Math.floor((t + (h % 17) * 0.17) / 2.25);
    const hm = hashSemillaPiro((seedStr || 'g') + '_' + pasoMicro);
    x += (((hm % 100) / 100) - 0.5) * 0.075;
    y += ((((hm >> 7) % 100) / 100) - 0.5) * 0.030;
  }
  const ojId = String(cOpt.ojos || a.ojos || 'neutro').toLowerCase();
  const hayPreg = cOpt.estaHablando && /[¿?]/.test(String((sc && (sc.texto || sc.texto_en)) || ''));
  const calido = ojId.includes('feliz') || curId === 'ternura';
  const lidMod = ojId.includes('feliz') ? 0.08 : (/duda|enoj/.test(ojId) ? 0.14 : (hayPreg ? -0.07 : (cOpt.estaHablando ? -0.03 : 0.04)));
  return { id: curId, parpadeoCambio: parpadeoCambio, lidMod: lidMod, calido: calido, x: Math.max(-0.9, Math.min(0.9, x)), y: Math.max(-0.85, Math.min(0.85, y)), dil: Math.max(0.45, Math.min(1.45, dil)) };
}

export function resolverColorIrisPiro(personaje) {
  const enc = (personaje && personaje.encuesta_v2) || {};
  const hexRaw = String(enc.color_iris_hex || '').trim();
  if (/^#[0-9a-f]{3,6}$/i.test(hexRaw)) return hexRaw;
  const txt = String(enc.color_iris || '').trim();
  if (!txt) return '';
  const mHex = txt.match(/#[0-9a-f]{6}|#[0-9a-f]{3}/i);
  if (mHex) return mHex[0];
  const low = txt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (/(azul|celeste|blue|cyan)/.test(low)) return '#2563eb';
  if (/(verde|esmeralda|green)/.test(low)) return '#16a34a';
    if (/(miel|ambar|avellana|amber|hazel|dorad|gold|caramel|ocre|topacio)/.test(low)) return '#b45309';
  if (/(cafe|marron|castan|brown)/.test(low)) return '#5c3a21';
  if (/(oscuro|negro|azabache|carbon|dark|black)/.test(low)) return '#1e293b';
  if (/(gris|plata|gray|grey)/.test(low)) return '#64748b';
  if (/(violeta|morad|lila|purple)/.test(low)) return '#7c3aed';
  if (/(rojo|carmesi|red)/.test(low)) return '#dc2626';
  return '';
}

function dibujarPupilasDinamicasPiro(ctx, piezaObj, mirada, tf, personaje, ajOjos, ptOjos) {
  if (!piezaObj || piezaObj.es_cerrados || !piezaObj.pupila_dinamica || !Array.isArray(piezaObj.escleroticas) || !piezaObj.escleroticas.length) return;
  const m = mirada || { x: 0, y: 0, dil: 1 };
  const eo = normalizarEstiloOjosV3(personaje);
  const colorIris = eo.color_iris || resolverColorIrisPiro(personaje) || '#334155';
  ctx.save();
  if (ajOjos && ptOjos) aplicarTransformAjuste(ctx, ajOjos, ptOjos.x, ptOjos.y);
  if (tf) {
    ctx.translate(tf.cxDst, tf.cyDst);
    ctx.scale(tf.scale, tf.scale);
    ctx.translate(-tf.cxSrc, -tf.cySrc);
  }
  piezaObj.escleroticas.forEach(function(s) {
    const rx = Math.max(4, Number(s.rx) || 12), ry = Math.max(3, Number(s.ry) || 10);
    const cx = Number(s.cx) || 500, cy = Number(s.cy) || 340;
    const rBase = Math.max(2.6, Math.min(rx * 0.72, ry * 0.84, Math.min(rx, ry) * eo.iris_ratio * (m.dil || 1)));
    const rIris = Math.min(rx * 0.86, ry * 0.96, rBase * 1.34);
    const rPup = Math.max(1.9, rBase * eo.pupila_ratio);
    const maxDx = Math.max(0.5, rx * 0.84 - rIris * 0.82);
    const maxDy = Math.max(0.4, ry * 0.70 - rIris * 0.68);
    const dx = Math.max(-maxDx, Math.min(maxDx, (m.x || 0) * maxDx));
    const dy = Math.max(-maxDy, Math.min(maxDy, (m.y || 0) * maxDy));
    const px = cx + dx, py = cy + dy + (m.id === 'shock' ? 0 : (ry * eo.offset_y));
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.94, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.clip();
    if (colorIris) {
      ctx.fillStyle = colorIris;
      ctx.beginPath(); ctx.arc(px, py, rIris, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#090b10';
    ctx.beginPath(); ctx.arc(px, py, rPup, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.beginPath(); ctx.arc(px - rPup * 0.36, py - rPup * 0.36, Math.max(1.1, rPup * 0.28), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.beginPath(); ctx.arc(px + rPup * 0.34, py + rPup * 0.30, Math.max(0.8, rPup * 0.15), 0, Math.PI * 2); ctx.fill();
    const lidEf = Math.max(0, Math.min(0.60, eo.parpado_caida + (Number(m.lidMod) || 0)));
    if (m.id !== 'shock' && (lidEf > 0.01 || eo.parpado_sombra > 0.01)) {
      const hLid = ry * (0.18 + lidEf * 1.42);
      if (eo.parpado_sombra > 0.01) {
        ctx.fillStyle = 'rgba(14,18,28,' + eo.parpado_sombra.toFixed(2) + ')';
        ctx.fillRect(cx - rx * 1.1, cy - ry * 1.05, rx * 2.2, hLid + ry * 0.14);
      }
      if (lidEf > 0.02) {
        ctx.strokeStyle = 'rgba(10,12,18,0.72)';
        ctx.lineWidth = Math.max(1.4, ry * 0.14);
        ctx.beginPath();
        ctx.moveTo(cx - rx * 1.05, cy - ry + hLid);
        ctx.quadraticCurveTo(cx, cy - ry + hLid + ry * 0.12, cx + rx * 1.05, cy - ry + hLid);
        ctx.stroke();
      }
    }
    if (m.calido && m.id !== 'shock') {
      ctx.strokeStyle = 'rgba(15,20,30,0.45)';
      ctx.lineWidth = Math.max(1.1, ry * 0.11);
      ctx.beginPath();
      ctx.moveTo(cx-rx*0.85,cy+ry*0.72);
      ctx.quadraticCurveTo(cx,cy+ry*0.42,cx+rx*0.85,cy+ry*0.72);
      ctx.stroke();
    }
    ctx.restore();
  });
  ctx.restore();
}

export function obtenerDuracionClipIdiomaPiro(sc, idioma) {
  if (!sc) return 3;
  const dEn = Number(sc.duracion_en);
  if (idioma === 'en' && Number.isFinite(dEn) && dEn >= 0.5) return dEn;
  return Math.max(0.5, Number(sc.duracion) || 3);
}

export function calcularCamara25DPiro(sc, tLocalSeg, esH, durOverride) {
  const cam = (sc && sc.camara) || 'centro';
  const dur = Math.max(0.5, Number(durOverride) || Number(sc && sc.duracion) || 3);
  const u = evaluarCurvaPiro('easeInOut', Math.max(0, Math.min(1, (Number(tLocalSeg) || 0) / dur)));
  const spanPan = esH ? 95 : 150;
    const tC = Math.max(0, Number(tLocalSeg) || 0), uLin = Math.max(0, Math.min(1, tC / dur));
  let zoom = 1.0, panX = 0, panY = 0, rotCam = 0, vignette = 0;
  if (cam === 'zoom_actor') zoom = 1.18;
  else if (cam === 'plano_general') zoom = 0.92;
  else if (cam === 'izq') panX = spanPan;
  else if (cam === 'der') panX = -spanPan;
  else if (cam === 'paneo_der') panX = spanPan * (1 - 2 * u);
  else if (cam === 'paneo_izq') panX = spanPan * (-1 + 2 * u);
  else if (cam === 'zoom_in') { zoom = 0.96 + 0.24 * u; panX = (esH ? -18 : -28) * u; }
  else if (cam === 'zoom_out') { zoom = 1.20 - 0.24 * u; panX = (esH ? 18 : 28) * (1 - u); }
  else if (cam === 'dolly_lento') { zoom = 1.0 + 0.15 * uLin; panY = (esH ? 14 : 26) * uLin; vignette = 0.22; }
  else if (cam === 'tension_ojos') { zoom = 1.36 + 0.16 * uLin; panY = (esH ? 52 : 98) + (esH ? 14 : 24) * uLin; vignette = 0.36; }
  else if (cam === 'tilt_dramatico') { zoom = 1.08 + 0.12 * u; rotCam = -2.2 + 4.4 * u; panY = (esH ? 18 : 32) * u; vignette = 0.28; }
  else if (cam === 'pan_sigiloso') { zoom = 1.08; panX = spanPan * 0.65 * (1 - 2 * uLin); vignette = 0.18; }
  else if (cam === 'pulso_latido') { const lat = Math.pow(Math.max(0, Math.sin(tC * 3.8)), 4); zoom = 1.12 + 0.03 * lat + 0.06 * uLin; panY = (esH ? 24 : 44); vignette = 0.30 + 0.12 * lat; }
  else if (cam === 'handheld') { zoom = 1.07 + 0.03 * uLin; panX += _ruidoOrganicoPiro(tC, 1.3) * (esH ? 14 : 18); panY += _ruidoOrganicoPiro(tC * 0.9, 4.7) * (esH ? 9 : 13); rotCam += _ruidoOrganicoPiro(tC * 0.85, 8.2) * 0.95; vignette = 0.18; }
  else if (cam === 'impact_shake') { const dec = Math.exp(-tC * 8.5); zoom = 1.14 + 0.06 * dec; panX += Math.sin(tC * 58) * 18 * dec; panY += Math.cos(tC * 47) * 14 * dec; rotCam += Math.sin(tC * 52) * 2.4 * dec; vignette = 0.28 + 0.12 * dec; }
  else if (cam === 'ots_izq' || cam === 'ots_der') { zoom = 1.16 + 0.04 * uLin; panX = (cam === 'ots_izq' ? -1 : 1) * (esH ? 42 : 34); panY = esH ? 22 : 36; vignette = 0.24; }
  else if (cam === 'rack_focus') { zoom = 1.10 + 0.06 * uLin; panY = esH ? 14 : 24; vignette = 0.20; }
  if (sc && sc.handheld && cam !== 'handheld') { panX += _ruidoOrganicoPiro(tC, 2.1) * (esH ? 9 : 12); panY += _ruidoOrganicoPiro(tC * 0.9, 6.4) * (esH ? 6 : 9); rotCam += _ruidoOrganicoPiro(tC * 0.8, 9.1) * 0.55; }
  if (sc && typeof sc.impact_t === 'number' && tC >= sc.impact_t && (tC - sc.impact_t) < 0.32) { const dtI = tC - sc.impact_t, decI = Math.exp(-dtI * 11); panX += Math.sin(dtI * 62) * 16 * decI; panY += Math.cos(dtI * 51) * 12 * decI; rotCam += Math.sin(dtI * 55) * 2.1 * decI; }
  return { zoom: zoom, panX: panX, panY: panY, rotCam: rotCam, vignette: vignette };
}

export async function dibujarElementosVivosPiro(ctx, lista, capaObjetivo, W, H, panX, zoom, tSeg, corsOpt) {
  if (!Array.isArray(lista) || !lista.length) return;
  const t = Math.max(0, Number(tSeg) || 0);
  const multZ = capaObjetivo === 'z1' ? 0.2 : (capaObjetivo === 'z4' ? 1.32 : 0.55);
  for (let i = 0; i < lista.length; i++) {
    const el = lista[i];
    if (!el || !el.url || (el.capa || 'z2') !== capaObjetivo) continue;
    const im = await cargarImagenPiro(el.url, corsOpt);
    if (!im) continue;
    const wDraw = (Number(el.w) || 0.24) * W * zoom;
    const hDraw = (Number(el.h) ? (Number(el.h) * H * zoom) : (wDraw * (im.height / Math.max(1, im.width))));
    const bw = Math.max(16, wDraw), bh = Math.max(16, hDraw);
    const cx = (el.x !== undefined && !isNaN(Number(el.x)) ? Number(el.x) : 0.5) * W + panX * multZ;
    const cy = (el.y !== undefined && !isNaN(Number(el.y)) ? Number(el.y) : 0.25) * H;
    const modo = el.modo || 'flotar';
    const vel = Number(el.vel) || 1;
    const amp = Number(el.amp) || 8;
    ctx.save();
    if (modo === 'bucle_h') {
      const span = W + bw * 1.4;
      const desp = ((cx + t * vel * 38) % span + span) % span - bw * 0.7;
      ctx.drawImage(im, desp - bw / 2, cy - bh / 2, bw, bh);
    } else if (modo === 'rotar') {
      ctx.translate(cx, cy);
      ctx.rotate(t * vel * 2.4);
      ctx.drawImage(im, -bw / 2, -bh / 2, bw, bh);
    } else if (modo === 'frames') {
      const cols = Math.max(1, Number(el.cols) || 2), rows = Math.max(1, Number(el.rows) || 2);
      const totF = cols * rows, fpsEl = Math.max(1, Number(el.fps) || 4);
      const fIdx = Math.floor(t * fpsEl) % totF;
      const fc = fIdx % cols, fr = Math.floor(fIdx / cols);
      const sw = im.width / cols, sh = im.height / rows;
      ctx.drawImage(im, fc * sw, fr * sh, sw, sh, cx - bw / 2, cy - bh / 2, bw, bh);
    } else {
      const dy = Math.sin(t * vel * 2.0 + i) * amp;
      ctx.drawImage(im, cx - bw / 2, cy - bh / 2 + dy, bw, bh);
    }
    ctx.restore();
  }
}

export const CURVAS_PIRO = {
  linear: function(u) { return u; },
  easeInOut: function(u) { return u < 0.5 ? (2 * u * u) : (1 - Math.pow(-2 * u + 2, 2) / 2); },
  easeOut: function(u) { return 1 - Math.pow(1 - u, 3); },
  easeIn: function(u) { return u * u * u; },
  elastic: function(u) { return (u <= 0 || u >= 1) ? u : (Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1); },
  bounce: function(u) { const n1 = 7.5625, d1 = 2.75; if (u < 1 / d1) return n1 * u * u; if (u < 2 / d1) { const t = u - 1.5 / d1; return n1 * t * t + 0.75; } if (u < 2.5 / d1) { const t = u - 2.25 / d1; return n1 * t * t + 0.9375; } const t = u - 2.625 / d1; return n1 * t * t + 0.984375; },
  step: function(u) { return u >= 1 ? 1 : 0; },
  tvOvershoot: function(u) { const c1 = 1.45, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
  tvAnticipate: function(u) { const c1 = 1.35, c2 = c1 * 1.525; return u < 0.5 ? (Math.pow(2 * u, 2) * ((c2 + 1) * 2 * u - c2)) / 2 : (Math.pow(2 * u - 2, 2) * ((c2 + 1) * (u * 2 - 2) + c2) + 2) / 2; },
  tvSnap: function(u) { return 1 - Math.pow(1 - u, 4); }
};
export function evaluarCurvaPiro(nombre, u) { const c = Math.max(0, Math.min(1, Number(u) || 0)); return (CURVAS_PIRO[nombre] || CURVAS_PIRO.easeInOut)(c); }

export function cuantizarTiempoOn2sPiro(tSeg, pasosPorSeg) {
  const hz = Math.max(4, Number(pasosPorSeg) || 12);
  const t = Math.max(0, Number(tSeg) || 0);
  return Math.floor(t * hz + 0.000001) / hz;
}

export function calcularParalajeFacial25DPiro(rotCabDeg, miradaVec, cabezaKey, ampHabla, esHocico) {
  const m = miradaVec || { x: 0, y: 0 };
  const rC = Math.max(-25, Math.min(25, Number(rotCabDeg) || 0));
  const persp = obtenerPerspectivaCabeza(cabezaKey);
  if (persp === 'espalda') return null;
  const kPerspX = persp === 'perfil' ? 0.45 : (persp === 'frente' ? 1.1 : 0.85);
  const yaw = Math.max(-1, Math.min(1, (Number(m.x) || 0) * 0.72 + (rC / 28) * 0.42)) * kPerspX;
  const pitch = Math.max(-1, Math.min(1, (Number(m.y) || 0) * 0.65 + (Math.abs(rC) > 2 ? (rC / 40) * 0.25 : 0)));
    return {
    yaw: yaw, pitch: pitch,
    dxCab: Number((-yaw * 1.5).toFixed(2)),
    dyCab: Number((-pitch * 1.1).toFixed(2)),
    dxOjos: Number((yaw * 4.0).toFixed(2)),
    dyOjos: Number((pitch * 2.6).toFixed(2)),
    dxCejas: Number((yaw * 5.0).toFixed(2)),
    dyCejas: Number((pitch * 3.4).toFixed(2)),
    dxBoca: Number((yaw * (esHocico ? 2.0 : 4.8)).toFixed(2)),
    dyBoca: Number((pitch * (esHocico ? 1.6 : 3.0)).toFixed(2)),
    dxAcc: Number((yaw * 5.2).toFixed(2)),
    dyAcc: Number((pitch * 3.4).toFixed(2)),
    cabScX: Number((1 - Math.abs(yaw) * 0.006).toFixed(4)),
    cabScY: 1,
    cabSkewX: Number((yaw * 0.007).toFixed(4))
  };
}
function hashSemillaPiro(txt) { const s = String(txt || 'piro'); let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0); }
export const ACTUACIONES_PIRO = {
  ninguna: { id: 'ninguna', nombre: 'Normal (Base)', durCiclo: 1.0, loop: false, curva: 'easeInOut', frames: [] },
  saludar: { id: 'saludar', nombre: 'Saludar', durCiclo: 1.25, loop: true, curva: 'easeInOut', ojos: 'feliz', mano: 'mano_abierta', frames: [{ p: 0, rotCab: -3, rotBrazo: -48, rotAntebrazo: -84, rotMano: -14, rotBrazoTras: 4, rotAntebrazoTras: -6, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.25, rotCab: 4, rotBrazo: -58, rotAntebrazo: -106, rotMano: 18, rotBrazoTras: 8, rotAntebrazoTras: -8, scaleX: 0.99, scaleY: 1.01, offsetY: 0 }, { p: 0.5, rotCab: -2, rotBrazo: -50, rotAntebrazo: -82, rotMano: -16, rotBrazoTras: 4, rotAntebrazoTras: -6, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.75, rotCab: 4, rotBrazo: -58, rotAntebrazo: -106, rotMano: 18, rotBrazoTras: 8, rotAntebrazoTras: -8, scaleX: 0.99, scaleY: 1.01, offsetY: 0 }, { p: 1, rotCab: -3, rotBrazo: -48, rotAntebrazo: -84, rotMano: -14, rotBrazoTras: 4, rotAntebrazoTras: -6, scaleX: 1, scaleY: 1, offsetY: 0 }] },
  cantar_feliz: { id: 'cantar_feliz', nombre: 'Feliz Cantando', durCiclo: 1.2, loop: true, curva: 'easeInOut', ojos: 'feliz', mano: 'mano_abierta', frames: [{ p: 0, rotCab: -9, rotBrazo: -18, rotAntebrazo: -14, rotMano: 8, scaleX: 1.03, scaleY: 0.97, offsetY: 4 }, { p: 0.25, rotCab: 2, rotBrazo: -30, rotAntebrazo: -6, rotMano: -8, scaleX: 0.97, scaleY: 1.04, offsetY: -12 }, { p: 0.5, rotCab: 9, rotBrazo: -14, rotAntebrazo: -18, rotMano: 10, scaleX: 1.03, scaleY: 0.97, offsetY: 4 }, { p: 0.75, rotCab: -2, rotBrazo: -28, rotAntebrazo: -8, rotMano: -8, scaleX: 0.97, scaleY: 1.04, offsetY: -12 }, { p: 1, rotCab: -9, rotBrazo: -18, rotAntebrazo: -14, rotMano: 8, scaleX: 1.03, scaleY: 0.97, offsetY: 4 }] },
  llorar_triste: { id: 'llorar_triste', nombre: 'Triste Llorando', durCiclo: 1.5, loop: true, curva: 'easeInOut', ojos: 'triste', bocaDef: 'boca_triste', mano: 'mano_pecho', frames: [{ p: 0, rotCab: 11, rotBrazo: 14, rotAntebrazo: -18, rotMano: 0, scaleX: 1.02, scaleY: 0.97, offsetY: 6 }, { p: 0.22, rotCab: 15, rotBrazo: 18, rotAntebrazo: -22, rotMano: -4, scaleX: 1.04, scaleY: 0.95, offsetY: 10 }, { p: 0.45, rotCab: 9, rotBrazo: 12, rotAntebrazo: -15, rotMano: 3, scaleX: 1, scaleY: 0.99, offsetY: 3 }, { p: 0.7, rotCab: 15, rotBrazo: 17, rotAntebrazo: -22, rotMano: -4, scaleX: 1.04, scaleY: 0.95, offsetY: 10 }, { p: 1, rotCab: 11, rotBrazo: 14, rotAntebrazo: -18, rotMano: 0, scaleX: 1.02, scaleY: 0.97, offsetY: 6 }] },
  rabieta_enojado: { id: 'rabieta_enojado', nombre: 'Enojado Rabieta', durCiclo: 0.65, loop: true, curva: 'bounce', ojos: 'enojado', bocaDef: 'boca_grito', mano: 'mano_puno', frames: [{ p: 0, rotCab: -10, rotBrazo: -42, rotAntebrazo: -18, rotMano: -10, scaleX: 1.06, scaleY: 0.94, offsetY: 8 }, { p: 0.35, rotCab: 10, rotBrazo: -10, rotAntebrazo: 12, rotMano: 12, scaleX: 0.95, scaleY: 1.06, offsetY: -14 }, { p: 0.7, rotCab: -8, rotBrazo: -46, rotAntebrazo: -22, rotMano: -14, scaleX: 1.06, scaleY: 0.94, offsetY: 8 }, { p: 1, rotCab: -10, rotBrazo: -42, rotAntebrazo: -18, rotMano: -10, scaleX: 1.06, scaleY: 0.94, offsetY: 8 }] },
  reir: { id: 'reir', nombre: 'Reir', durCiclo: 0.55, loop: true, curva: 'easeOut', ojos: 'feliz', bocaDef: 'boca_risa', frames: [{ p: 0, rotCab: -8, rotBrazo: -10, rotAntebrazo: -6, rotMano: 0, scaleX: 1.03, scaleY: 0.97, offsetY: 0 }, { p: 0.5, rotCab: -15, rotBrazo: -18, rotAntebrazo: -12, rotMano: 6, scaleX: 0.97, scaleY: 1.04, offsetY: 0 }, { p: 1, rotCab: -8, rotBrazo: -10, rotAntebrazo: -6, rotMano: 0, scaleX: 1.03, scaleY: 0.97, offsetY: 0 }] },
  sorprenderse: { id: 'sorprenderse', nombre: 'Sorprenderse', durCiclo: 1.1, loop: false, curva: 'elastic', ojos: 'indignado', bocaDef: 'boca_o_u', mano: 'mano_abierta', frames: [{ p: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.25, rotCab: -12, rotBrazo: -36, rotAntebrazo: -20, rotMano: 14, scaleX: 0.92, scaleY: 1.09, offsetY: -18 }, { p: 1, rotCab: -6, rotBrazo: -24, rotAntebrazo: -12, rotMano: 6, scaleX: 0.98, scaleY: 1.02, offsetY: -4 }] },
  pensar: { id: 'pensar', nombre: 'Pensar', durCiclo: 2.2, loop: true, curva: 'easeInOut', ojos: 'duda', mano: 'mano_pecho', frames: [{ p: 0, rotCab: -8, rotBrazo: -24, rotAntebrazo: -28, rotMano: -8, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.5, rotCab: -13, rotBrazo: -28, rotAntebrazo: -32, rotMano: -12, scaleX: 0.99, scaleY: 1.01, offsetY: -2 }, { p: 1, rotCab: -8, rotBrazo: -24, rotAntebrazo: -28, rotMano: -8, scaleX: 1, scaleY: 1, offsetY: 0 }] },
  senalar: { id: 'senalar', nombre: 'Senalar', durCiclo: 1.2, loop: false, curva: 'easeOut', ojos: 'indignado', mano: 'mano_senalando', frames: [{ p: 0, rotCab: 2, rotBrazo: 6, rotAntebrazo: 0, rotMano: 0, scaleX: 1.02, scaleY: 0.98, offsetY: 3 }, { p: 0.35, rotCab: -5, rotBrazo: -44, rotAntebrazo: -10, rotMano: 8, scaleX: 0.97, scaleY: 1.03, offsetY: -8 }, { p: 1, rotCab: -3, rotBrazo: -36, rotAntebrazo: -6, rotMano: 4, scaleX: 1, scaleY: 1, offsetY: 0 }] },
  asentir: { id: 'asentir', nombre: 'Asentir', durCiclo: 0.9, loop: true, curva: 'easeInOut', frames: [{ p: 0, rotCab: -4, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.45, rotCab: 12, rotBrazo: 2, rotAntebrazo: 0, rotMano: 0, scaleX: 1.01, scaleY: 0.99, offsetY: 3 }, { p: 1, rotCab: -4, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }] },
    negar: { id: 'negar', nombre: 'Negar', durCiclo: 0.85, loop: true, curva: 'easeInOut', ojos: 'duda', frames: [{ p: 0, rotCab: -11, rotBrazo: -6, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 0.5, rotCab: 11, rotBrazo: 6, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }, { p: 1, rotCab: -11, rotBrazo: -6, rotAntebrazo: 0, rotMano: 0, scaleX: 1, scaleY: 1, offsetY: 0 }] },
  caminar: { id: 'caminar', nombre: 'Caminar', durCiclo: 1.16, loop: true, curva: 'easeInOut', anclarSuelo: true, rampInSeg: 0.22, rampOutSeg: 0.22, frames: [
    { p: 0, rotCuerpo: 2, rotCab: -1, rotBrazo: 14, rotAntebrazo: -12, rotBrazoTras: -14, rotAntebrazoTras: -14, rotMusloDel: 0, rotRodillaDel: 2, rotMusloTras: -3, rotRodillaTras: 26, scaleX: 0.996, scaleY: 1.004, offsetY: 0 },
    { p: 0.25, rotCuerpo: 3, rotCab: 0.5, rotBrazo: 0, rotAntebrazo: -10, rotBrazoTras: 0, rotAntebrazoTras: -10, rotMusloDel: 6.5, rotRodillaDel: 5.5, rotMusloTras: -6.5, rotRodillaTras: 3, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.5, rotCuerpo: 2, rotCab: -1, rotBrazo: -15, rotAntebrazo: -16, rotBrazoTras: 14, rotAntebrazoTras: -12, rotMusloDel: -3, rotRodillaDel: 26, rotMusloTras: 0, rotRodillaTras: 2, scaleX: 0.996, scaleY: 1.004, offsetY: 0 },
    { p: 0.75, rotCuerpo: 3, rotCab: 0.5, rotBrazo: 0, rotAntebrazo: -10, rotBrazoTras: 0, rotAntebrazoTras: -10, rotMusloDel: -6.5, rotRodillaDel: 3, rotMusloTras: 6.5, rotRodillaTras: 5.5, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 1, rotCuerpo: 2, rotCab: -1, rotBrazo: 14, rotAntebrazo: -12, rotBrazoTras: -14, rotAntebrazoTras: -14, rotMusloDel: 0, rotRodillaDel: 2, rotMusloTras: -3, rotRodillaTras: 26, scaleX: 0.996, scaleY: 1.004, offsetY: 0 }
  ] },
    correr: { id: 'correr', nombre: 'Correr', durCiclo: 0.62, loop: true, curva: 'easeInOut', frames: [
    { p: 0, rotCuerpo: 10, rotCab: -5, rotBrazo: 38, rotAntebrazo: -62, rotBrazoTras: -40, rotAntebrazoTras: -68, rotMusloDel: -44, rotRodillaDel: 24, rotMusloTras: 40, rotRodillaTras: 64, scaleX: 0.98, scaleY: 1.02, offsetY: -26 },
    { p: 0.25, rotCuerpo: 12, rotCab: -4, rotBrazo: 0, rotAntebrazo: -56, rotBrazoTras: 0, rotAntebrazoTras: -56, rotMusloDel: 4, rotRodillaDel: 24, rotMusloTras: -12, rotRodillaTras: 74, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 0.5, rotCuerpo: 10, rotCab: -5, rotBrazo: -40, rotAntebrazo: -68, rotBrazoTras: 38, rotAntebrazoTras: -62, rotMusloDel: 40, rotRodillaDel: 64, rotMusloTras: -44, rotRodillaTras: 24, scaleX: 0.98, scaleY: 1.02, offsetY: -26 },
    { p: 0.75, rotCuerpo: 12, rotCab: -4, rotBrazo: 0, rotAntebrazo: -56, rotBrazoTras: 0, rotAntebrazoTras: -56, rotMusloDel: -12, rotRodillaDel: 74, rotMusloTras: 4, rotRodillaTras: 24, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 1, rotCuerpo: 10, rotCab: -5, rotBrazo: 38, rotAntebrazo: -62, rotBrazoTras: -40, rotAntebrazoTras: -68, rotMusloDel: -44, rotRodillaDel: 24, rotMusloTras: 40, rotRodillaTras: 64, scaleX: 0.98, scaleY: 1.02, offsetY: -26 }
  ] },
  saltar: { id: 'saltar', nombre: 'Saltar', durCiclo: 1.45, loop: true, curva: 'easeInOut', ojos: 'feliz', mano: 'mano_abierta', frames: [
    { p: 0, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotBrazoTras: 0, rotAntebrazoTras: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.2, rotCuerpo: 10, rotCab: 5, rotBrazo: 26, rotAntebrazo: -24, rotBrazoTras: 22, rotAntebrazoTras: -22, rotMusloDel: -42, rotRodillaDel: 76, rotMusloTras: -36, rotRodillaTras: 70, scaleX: 1.06, scaleY: 0.94, offsetY: 0 },
    { p: 0.5, rotCuerpo: -4, rotCab: -7, rotBrazo: -112, rotAntebrazo: -24, rotBrazoTras: -102, rotAntebrazoTras: -24, rotMusloDel: -44, rotRodillaDel: 78, rotMusloTras: 20, rotRodillaTras: 46, scaleX: 0.95, scaleY: 1.05, offsetY: -185 },
    { p: 0.82, rotCuerpo: 8, rotCab: 4, rotBrazo: 18, rotAntebrazo: -18, rotBrazoTras: 16, rotAntebrazoTras: -16, rotMusloDel: -34, rotRodillaDel: 64, rotMusloTras: -30, rotRodillaTras: 60, scaleX: 1.05, scaleY: 0.95, offsetY: 0 },
    { p: 1, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotBrazoTras: 0, rotAntebrazoTras: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 }
  ] },
  patalear: { id: 'patalear', nombre: 'Patalear', durCiclo: 0.54, loop: true, curva: 'easeInOut', ojos: 'enojado', bocaDef: 'boca_grito', mano: 'mano_puno', frames: [
    { p: 0, rotCuerpo: -8, rotCab: -8, rotBrazo: -52, rotAntebrazo: -40, rotMusloDel: -64, rotRodillaDel: 28, rotMusloTras: 22, rotRodillaTras: 66, scaleX: 1.03, scaleY: 0.97, offsetY: -12 },
    { p: 0.5, rotCuerpo: 8, rotCab: 8, rotBrazo: 26, rotAntebrazo: -55, rotMusloDel: 20, rotRodillaDel: 68, rotMusloTras: -62, rotRodillaTras: 26, scaleX: 0.97, scaleY: 1.03, offsetY: -16 },
    { p: 1, rotCuerpo: -8, rotCab: -8, rotBrazo: -52, rotAntebrazo: -40, rotMusloDel: -64, rotRodillaDel: 28, rotMusloTras: 22, rotRodillaTras: 66, scaleX: 1.03, scaleY: 0.97, offsetY: -12 }
  ] },
  patear: { id: 'patear', nombre: 'Patear', durCiclo: 1.25, loop: false, curva: 'easeOut', ojos: 'enojado', mano: 'mano_puno', frames: [
    { p: 0, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.25, rotCuerpo: 8, rotCab: -4, rotBrazo: -28, rotAntebrazo: -30, rotMusloDel: 28, rotRodillaDel: 54, rotMusloTras: -8, rotRodillaTras: 14, scaleX: 1.02, scaleY: 0.98, offsetY: 8 },
    { p: 0.52, rotCuerpo: -14, rotCab: 8, rotBrazo: 34, rotAntebrazo: -26, rotMusloDel: -78, rotRodillaDel: 6, rotMusloTras: 10, rotRodillaTras: 10, scaleX: 0.96, scaleY: 1.04, offsetY: -10 },
    { p: 1, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 }
  ] },
    sentarse: { id: 'sentarse', nombre: 'Sentarse', durCiclo: 1.1, loop: false, curva: 'easeInOut', anclarSuelo: true, frames: [
    { p: 0, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotBrazoTras: 0, rotAntebrazoTras: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 1, rotCuerpo: -4, rotCab: 3, rotBrazo: -18, rotAntebrazo: -46, rotBrazoTras: -14, rotAntebrazoTras: -42, rotMusloDel: -82, rotRodillaDel: 84, rotMusloTras: -76, rotRodillaTras: 80, scaleX: 1.02, scaleY: 0.98, offsetY: 0 }
  ] },
  rom_cuclillas: { id: 'rom_cuclillas', nombre: 'ROM: Cuclillas', durCiclo: 2.2, loop: true, curva: 'easeInOut', anclarSuelo: true, frames: [
    { p: 0, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: -6, rotBrazoTras: 0, rotAntebrazoTras: -6, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.45, rotCuerpo: 10, rotCab: -6, rotBrazo: -52, rotAntebrazo: -22, rotBrazoTras: -46, rotAntebrazoTras: -18, rotMusloDel: -92, rotRodillaDel: 118, rotMusloTras: -86, rotRodillaTras: 114, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 0.65, rotCuerpo: 10, rotCab: -6, rotBrazo: -52, rotAntebrazo: -22, rotBrazoTras: -46, rotAntebrazoTras: -18, rotMusloDel: -92, rotRodillaDel: 118, rotMusloTras: -86, rotRodillaTras: 114, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 1, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: -6, rotBrazoTras: 0, rotAntebrazoTras: -6, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, offsetY: 0 }
  ] },
  rom_artes_marciales: { id: 'rom_artes_marciales', nombre: 'ROM: Dojo Brazos', durCiclo: 5.2, loop: true, curva: 'easeInOut', mano: 'mano_puno', frames: [
    { p: 0, rotCuerpo: 4, rotCab: -3, rotBrazo: -26, rotAntebrazo: -112, rotMano: 0, rotBrazoTras: -34, rotAntebrazoTras: -104, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.20, rotCuerpo: 8, rotCab: -5, rotBrazo: -88, rotAntebrazo: -2, rotMano: 4, rotBrazoTras: 18, rotAntebrazoTras: -118, scaleX: 0.99, scaleY: 1.01, offsetY: 0 },
    { p: 0.42, rotCuerpo: -4, rotCab: 3, rotBrazo: -42, rotAntebrazo: -132, rotMano: -12, rotBrazoTras: -86, rotAntebrazoTras: -4, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.64, rotCuerpo: -6, rotCab: 4, rotBrazo: -148, rotAntebrazo: -28, rotMano: 8, rotBrazoTras: -36, rotAntebrazoTras: -110, scaleX: 0.99, scaleY: 1.01, offsetY: 0 },
    { p: 0.84, rotCuerpo: 5, rotCab: -2, rotBrazo: -32, rotAntebrazo: -94, rotMano: -8, rotBrazoTras: -142, rotAntebrazoTras: -24, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 1, rotCuerpo: 4, rotCab: -3, rotBrazo: -26, rotAntebrazo: -112, rotMano: 0, rotBrazoTras: -34, rotAntebrazoTras: -104, scaleX: 1, scaleY: 1, offsetY: 0 }
  ] }
};
export const INTERACCIONES_PIRO = {
  ninguna: { id: 'ninguna', nombre: 'Sin Interaccion', intercalar: false },
  saludo_beso_abrazo: { id: 'saludo_beso_abrazo', nombre: 'Saludo Beso y Abrazo', intercalar: true, durDef: 3.6 },
  abrazo_fuerte: { id: 'abrazo_fuerte', nombre: 'Abrazo Fuerte', intercalar: true, durDef: 3.4 },
  empujon_comico: { id: 'empujon_comico', nombre: 'Empujon Comico', intercalar: false, durDef: 2.6 },
    esquina_romance: { id: 'esquina_romance', nombre: 'Esquina Romance (5s)', intercalar: true, durDef: 5.0 },
  cargar_telenovela: { id: 'cargar_telenovela', nombre: 'Cargada Telenovela', intercalar: true, durDef: 4.0 }
};

export function evaluarInteraccionParejaPiro(interId, rolIdx, tLocalSeg, durSeg, esH) {
  const id = String(interId || 'ninguna');
  if (!id || id === 'ninguna' || !INTERACCIONES_PIRO[id]) return null;
  const t = Math.max(0, Number(tLocalSeg) || 0);
  const dur = Math.max(1.2, Number(durSeg) || INTERACCIONES_PIRO[id].durDef || 3.5);
  const u = Math.max(0, Math.min(1, t / dur));
  const esA = rolIdx === 0;
  const dir = esA ? 1 : -1;
  const pasoX = esH ? 132 : 76;
  const r = { offsetX: 0, offsetY: 0, rotCuerpo: 0, rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, rotBrazoTras: 0, rotAntebrazoTras: 0, rotMusloDel: 0, rotRodillaDel: 0, rotMusloTras: 0, rotRodillaTras: 0, scaleX: 1, scaleY: 1, ojos: '', boca: '', mano: '', intercalarBrazos: Boolean(INTERACCIONES_PIRO[id].intercalar), zoomExtra: 1 };
  if (id === 'saludo_beso_abrazo') {
    const envAc = u < 0.28 ? evaluarCurvaPiro('easeOut', u / 0.28) : (u < 0.72 ? 1 : evaluarCurvaPiro('easeInOut', (1 - u) / 0.28));
    r.offsetX = dir * pasoX * envAc;
    r.rotBrazo = -58 * envAc;
    r.rotAntebrazo = -34 * envAc;
    r.rotBrazoTras = -32 * envAc;
    r.rotAntebrazoTras = -26 * envAc;
    if (u >= 0.24 && u <= 0.72) {
      const beso = Math.sin(((u - 0.24) / 0.48) * Math.PI);
      r.rotCab = (esA ? 11 : -11) * beso;
      r.ojos = 'feliz';
      r.boca = beso > 0.55 ? 'boca_o_u' : 'boca_sonrisa';
      r.mano = 'mano_abierta';
      r.scaleX = 1 + 0.03 * beso; r.scaleY = 1 - 0.02 * beso;
    }
  } else if (id === 'abrazo_fuerte') {
    const envAc = u < 0.22 ? evaluarCurvaPiro('easeOut', u / 0.22) : (u < 0.80 ? 1 : evaluarCurvaPiro('easeInOut', (1 - u) / 0.20));
    const palm = (u >= 0.22 && u <= 0.80) ? Math.sin(t * 10) : 0;
    r.offsetX = dir * (pasoX * 1.06) * envAc;
    r.rotBrazo = -64 * envAc + palm * 7;
    r.rotAntebrazo = -40 * envAc - palm * 6;
    r.rotBrazoTras = -38 * envAc;
    r.rotCab = (esA ? 9 : -9) * envAc;
    r.scaleX = 1 + 0.04 * envAc + 0.015 * Math.abs(palm);
    r.scaleY = 1 - 0.025 * envAc;
    if (u >= 0.22 && u <= 0.80) { r.ojos = 'feliz'; r.mano = 'mano_abierta'; }
  } else if (id === 'empujon_comico') {
    if (esA) {
      const imp = u < 0.30 ? evaluarCurvaPiro('easeOut', u / 0.30) : (u < 0.55 ? 1 : evaluarCurvaPiro('easeInOut', (1 - u) / 0.45));
      r.offsetX = pasoX * 0.72 * imp;
      r.rotBrazo = -68 * imp; r.rotAntebrazo = 8 * imp; r.rotMano = -18 * imp;
      r.rotCab = 6 * imp;
      if (u >= 0.20 && u <= 0.60) { r.ojos = 'enojado'; r.mano = 'mano_abierta'; }
    } else {
      const rec = u < 0.28 ? 0 : (u < 0.58 ? evaluarCurvaPiro('easeOut', (u - 0.28) / 0.30) : evaluarCurvaPiro('easeInOut', (1 - u) / 0.42));
      r.offsetX = pasoX * 0.52 * rec;
      r.rotCab = -16 * rec; r.rotBrazo = -34 * rec; r.rotAntebrazo = -20 * rec;
      r.offsetY = -10 * rec;
      if (u >= 0.28) { r.ojos = 'indignado'; r.boca = 'boca_o_u'; }
    }
  } else if (id === 'esquina_romance') {
    const esq = esH ? -145 : -68;
    const envAc = u < 0.16 ? evaluarCurvaPiro('easeOut', u / 0.16) : (u < 0.84 ? 1 : evaluarCurvaPiro('easeOut', (1 - u) / 0.16));
    const pulso = (u >= 0.16 && u <= 0.84) ? Math.sin(t * 7.2) : 0;
    const manoSube = (u >= 0.16 && u <= 0.84) ? Math.sin(t * 4.8 + (esA ? 0 : 1.5)) : 0;
    r.offsetX = (esq + dir * (pasoX * 1.12)) * envAc;
    r.rotCab = (esA ? 14 : -14) * envAc + pulso * 5;
    r.rotBrazo = (-54 + manoSube * 18) * envAc;
    r.rotAntebrazo = (-38 + manoSube * 14) * envAc;
    r.rotMano = manoSube * 16 * envAc;
    r.rotBrazoTras = (-36 - manoSube * 12) * envAc;
    r.offsetY = Math.abs(pulso) * -4 * envAc;
    r.scaleX = 1 + 0.03 * Math.abs(pulso) * envAc;
    r.zoomExtra = 1 + 0.10 * envAc;
        if (u >= 0.16 && u <= 0.84) { r.ojos = 'ojos_cerrados'; r.boca = pulso > 0 ? 'boca_o_u' : 'boca_mbp'; r.mano = 'mano_abierta'; }
    else if (u > 0.84) { r.ojos = 'indignado'; }
  } else if (id === 'cargar_telenovela') {
    const envC = u < 0.24 ? evaluarCurvaPiro('easeOut', u / 0.24) : (u < 0.78 ? 1 : evaluarCurvaPiro('easeInOut', (1 - u) / 0.22));
    const vaiven = (u >= 0.24 && u <= 0.78) ? Math.sin(t * 3.8) : 0;
    if (esA) {
      r.offsetX = pasoX * 0.55 * envC;
      r.rotCuerpo = -6 * envC + vaiven * 2.5;
      r.rotCab = 6 * envC;
      r.rotBrazo = -56 * envC; r.rotAntebrazo = -44 * envC; r.rotMano = 12 * envC;
      r.rotBrazoTras = -48 * envC; r.rotAntebrazoTras = -42 * envC;
      r.offsetY = 14 * envC + Math.abs(vaiven) * 6;
      if (u >= 0.20 && u <= 0.80) { r.ojos = 'feliz'; r.mano = 'mano_abierta'; }
    } else {
      r.offsetX = -pasoX * 1.38 * envC;
      r.offsetY = -235 * envC + vaiven * 12;
      r.rotCuerpo = 82 * envC + vaiven * 3;
      r.rotCab = -16 * envC;
      r.rotBrazo = -74 * envC; r.rotAntebrazo = -28 * envC;
      r.rotMusloDel = (-18 + vaiven * 16) * envC; r.rotRodillaDel = (38 + vaiven * 22) * envC;
      r.rotMusloTras = (-12 - vaiven * 16) * envC; r.rotRodillaTras = (42 - vaiven * 22) * envC;
      r.rotBrazoTras = -35 * envC;
      if (u >= 0.20 && u <= 0.80) { r.ojos = 'feliz'; r.boca = 'boca_sonrisa'; r.mano = 'mano_abierta'; }
    }
  }
  return r;
}

export function buscarPoseCustomPiro(bib, poseId) {
  if (!poseId || !bib || !Array.isArray(bib.poses_custom)) return null;
  return bib.poses_custom.find(function(x) { return x && x.id === poseId; }) || null;
}

export function evaluarPoseCustomPiro(poseDef, rolIdx, tLocalSeg, durSeg, esH) {
  if (!poseDef || !Array.isArray(poseDef.actores) || !poseDef.actores.length) return null;
  const slot = poseDef.actores[rolIdx];
  if (!slot || !Array.isArray(slot.frames) || !slot.frames.length) return null;
  const fs = slot.frames.slice().sort(function(x, y) { return (Number(x.p) || 0) - (Number(y.p) || 0); });
  const dur = Math.max(0.4, Number(poseDef.loop ? (poseDef.durDef || durSeg) : (durSeg || poseDef.durDef)) || 3.2);
  const t = Math.max(0, Number(tLocalSeg) || 0);
  const u = poseDef.loop ? ((t % dur) / dur) : Math.max(0, Math.min(1, t / dur));
  let a = fs[0], b = fs[fs.length - 1];
  if (u <= (Number(fs[0].p) || 0)) { a = fs[0]; b = fs[0]; }
  else if (u >= (Number(fs[fs.length - 1].p) || 1)) { a = fs[fs.length - 1]; b = fs[fs.length - 1]; }
  else {
    for (let i = 0; i < fs.length - 1; i++) {
      const p0 = Number(fs[i].p) || 0, p1 = Number(fs[i + 1].p) || 1;
      if (u >= p0 && u <= p1) { a = fs[i]; b = fs[i + 1]; break; }
    }
  }
  const span = Math.max(0.0001, (Number(b.p) || 0) - (Number(a.p) || 0));
  const frac = a === b ? 0 : Math.max(0, Math.min(1, (u - (Number(a.p) || 0)) / span));
  const k = evaluarCurvaPiro(poseDef.curva || 'easeInOut', frac);
  const lr = function(f) { const v0 = Number(a[f]) || 0, v1 = Number(b[f]) || 0; return v0 + (v1 - v0) * k; };
  const refF = frac < 0.5 ? a : b;
  let manoTrasHold = '';
  for (let hi = 0; hi < fs.length; hi++) {
    if ((Number(fs[hi].p) || 0) <= u + 0.0001) {
      if (fs[hi].manoTras !== undefined && fs[hi].manoTras !== '') manoTrasHold = String(fs[hi].manoTras);
    } else break;
  }
  const rotCadenasOut = {};
  const rcA = (a && a.rotCadenas && typeof a.rotCadenas === 'object') ? a.rotCadenas : {};
  const rcB = (b && b.rotCadenas && typeof b.rotCadenas === 'object') ? b.rotCadenas : {};
  Array.from(new Set(Object.keys(rcA).concat(Object.keys(rcB)))).forEach(function(ck) {
    const a0 = rcA[ck] || {}, b0 = rcB[ck] || {};
    rotCadenasOut[ck] = { base: (Number(a0.base) || 0) + ((Number(b0.base) || 0) - (Number(a0.base) || 0)) * k, punta: (Number(a0.punta) || 0) + ((Number(b0.punta) || 0) - (Number(a0.punta) || 0)) * k };
  });
  const kX = esH ? 1.65 : 1;
  return {
    offsetX: lr('dx') * kX,
    offsetY: lr('dy'),
    rotCuerpo: lr('rotCuerpo'),
    rotCab: lr('rotCab'),
    rotBrazo: lr('rotBrazo'),
    rotAntebrazo: lr('rotAntebrazo'),
    rotMano: lr('rotMano'),
    rotBrazoTras: lr('rotBrazoTras'),
    rotAntebrazoTras: lr('rotAntebrazoTras'),
    rotManoTras: lr('rotManoTras'),
    rotCadenas: rotCadenasOut,
    rotMusloDel: lr('rotMusloDel'),
    rotRodillaDel: lr('rotRodillaDel'),
    rotMusloTras: lr('rotMusloTras'),
    rotRodillaTras: lr('rotRodillaTras'),
    scaleX: 1, scaleY: 1, zoomExtra: 1,
    ojos: refF.ojos || '',
    boca: refF.boca || '',
    mano: refF.mano || '',
    manoTras: manoTrasHold,
    intercalarBrazos: Boolean(poseDef.intercalar)
  };
}

function interpolarActuacion(actDef, tLocal, durEvOpt, sinEnvOpt) {
  if (!actDef || !Array.isArray(actDef.frames) || !actDef.frames.length) return null;
  const dur = Math.max(0.2, Number(actDef.durCiclo) || 1), tPos = Math.max(0, Number(tLocal) || 0);
  const uCiclo = actDef.loop ? ((tPos % dur) / dur) : Math.min(1, tPos / dur), fs = actDef.frames;
  let a = fs[0], b = fs[fs.length - 1];
  for (let i = 0; i < fs.length - 1; i++) { if (uCiclo >= fs[i].p && uCiclo <= fs[i + 1].p) { a = fs[i]; b = fs[i + 1]; break; } }
  const curvaTv = (actDef.curva === 'easeOut') ? 'tvOvershoot' : ((actDef.id === 'saludar' || actDef.id === 'patear' || actDef.id === 'senalar') ? 'tvAnticipate' : (actDef.curva || 'easeInOut'));
  const k = evaluarCurvaPiro(curvaTv, (uCiclo - a.p) / Math.max(0.0001, b.p - a.p));
  const lr = function(v0, v1) { return v0 + (v1 - v0) * k; };
  const rIn = Number(actDef.rampInSeg) || 0, rOut = Number(actDef.rampOutSeg) || 0, dEv = Number(durEvOpt) || 0;
  const envIn = (!sinEnvOpt && rIn > 0) ? evaluarCurvaPiro('easeInOut', Math.min(1, tPos / rIn)) : 1;
  const envOut = (!sinEnvOpt && rOut > 0 && dEv > 0) ? evaluarCurvaPiro('easeInOut', Math.min(1, Math.max(0, dEv - tPos) / rOut)) : 1;
  const env = envIn * envOut;
  const tieneBT = (a.rotBrazoTras !== undefined || b.rotBrazoTras !== undefined || a.rotAntebrazoTras !== undefined || b.rotAntebrazoTras !== undefined);
  return { rotCuerpo: lr(a.rotCuerpo || 0, b.rotCuerpo || 0) * env, rotCab: lr(a.rotCab || 0, b.rotCab || 0) * env, rotBrazo: lr(a.rotBrazo || 0, b.rotBrazo || 0) * env, rotAntebrazo: lr(a.rotAntebrazo || 0, b.rotAntebrazo || 0) * env, rotMano: lr(a.rotMano || 0, b.rotMano || 0) * env, tieneBrazoTras: tieneBT, rotBrazoTras: lr(a.rotBrazoTras || 0, b.rotBrazoTras || 0) * env, rotAntebrazoTras: lr(a.rotAntebrazoTras || 0, b.rotAntebrazoTras || 0) * env, rotMusloDel: lr(a.rotMusloDel || 0, b.rotMusloDel || 0) * env, rotRodillaDel: lr(a.rotRodillaDel || 0, b.rotRodillaDel || 0) * env, rotMusloTras: lr(a.rotMusloTras || 0, b.rotMusloTras || 0) * env, rotRodillaTras: lr(a.rotRodillaTras || 0, b.rotRodillaTras || 0) * env, scaleX: 1 + (lr(a.scaleX || 1, b.scaleX || 1) - 1) * env, scaleY: 1 + (lr(a.scaleY || 1, b.scaleY || 1) - 1) * env, offsetY: lr(a.offsetY || 0, b.offsetY || 0) * env };
}
export function calcularVidaAutonomaPiro(tSeg, seedStr, estaHablando, personaje) {
  const pvV = normalizarPerfilVocalV3(personaje);
  const t = Math.max(0, Number(tSeg) || 0), h = hashSemillaPiro(seedStr), fase = (h % 628) / 100;
  const resp = Math.sin(t * 1.45 + fase), cicloParp = (pvV.ritmo_actuacion.parpadeo_seg || 3.5) + ((h % 13) * 0.11), posParp = (t + fase * 0.5) % cicloParp;
  let cabExtra = 0;
  if (!estaHablando) {
    const cEsc = (t + fase) % 5.6;
    if (cEsc > 4.75 && cEsc < 5.45) cabExtra = Math.sin(((cEsc - 4.75) / 0.70) * Math.PI) * 2.8;
  }
  return { rotCab: cabExtra, rotBrazo: Math.sin(t * 0.85 + fase) * 0.35, scaleX: 1 - (resp * 0.0014), scaleY: 1 + (resp * 0.0026), offsetY: 0, parpadeando: posParp > (cicloParp - 0.125) };
}
function evaluarGestoConversacionalPoseAPosePiro(tSeg, seedStr, tienePropDel, esRigManos, aObj, personaje) {
  const pvG = normalizarPerfilVocalV3(personaje);
  const rtG = pvG.ritmo_actuacion;
  const t = Math.max(0, Number(tSeg) || 0);
  const posesProp = [
    { rotCab: 0, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, rotBrazoTras: 0, rotAntebrazoTras: -6, rotManoTras: 0, manoTras: 'relajada', cejasY: 0 },
    { rotCab: -2.2, rotBrazo: -0.8, rotAntebrazo: -1.0, rotMano: 0.6, rotBrazoTras: -8, rotAntebrazoTras: -42, rotManoTras: -8, manoTras: 'abierta', cejasY: -1.6 },
    { rotCab: 1.4, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, rotBrazoTras: 1, rotAntebrazoTras: -8, rotManoTras: 0, manoTras: 'relajada', cejasY: 0 },
    { rotCab: -1.4, rotBrazo: -0.6, rotAntebrazo: -0.8, rotMano: 0.4, rotBrazoTras: -5, rotAntebrazoTras: -52, rotManoTras: -5, manoTras: 'pecho', cejasY: -1.3 },
    { rotCab: 0.6, rotBrazo: 0, rotAntebrazo: 0, rotMano: 0, rotBrazoTras: 0, rotAntebrazoTras: -6, rotManoTras: 0, manoTras: 'relajada', cejasY: 0 }
  ];
  const posesLibre = [
    { rotCab: 0, rotBrazo: 1, rotAntebrazo: -6, rotMano: 0, rotBrazoTras: 1, rotAntebrazoTras: -6, rotManoTras: 0, mano: 'relajada', manoTras: 'relajada', cejasY: 0 },
    { rotCab: -2.3, rotBrazo: -9, rotAntebrazo: -48, rotMano: -8, rotBrazoTras: 2, rotAntebrazoTras: -10, rotManoTras: 0, mano: 'abierta', manoTras: 'relajada', cejasY: -1.6 },
    { rotCab: 1.4, rotBrazo: 1, rotAntebrazo: -8, rotMano: 0, rotBrazoTras: 1, rotAntebrazoTras: -8, rotManoTras: 0, mano: 'relajada', manoTras: 'relajada', cejasY: 0 },
    { rotCab: 2.0, rotBrazo: -7, rotAntebrazo: -44, rotMano: -6, rotBrazoTras: -6, rotAntebrazoTras: -38, rotManoTras: 6, mano: 'abierta', manoTras: 'abierta', cejasY: -1.4 },
    { rotCab: -1.4, rotBrazo: 2, rotAntebrazo: -10, rotMano: 0, rotBrazoTras: -8, rotAntebrazoTras: -46, rotManoTras: 7, mano: 'relajada', manoTras: 'pecho', cejasY: -1.1 },
    { rotCab: 0.5, rotBrazo: 1, rotAntebrazo: -6, rotMano: 0, rotBrazoTras: 1, rotAntebrazoTras: -6, rotManoTras: 0, mano: 'relajada', manoTras: 'relajada', cejasY: 0 }
  ];
  const tabla = tienePropDel ? posesProp : posesLibre;
  let beatIdx = 0, tIni = 0, durAct = 1.35;
    const cadBase = Math.max(1.4, Number(rtG.cadencia_gesto_seg) || 3.2);
  while (beatIdx < 120) {
    const hB = hashSemillaPiro((seedStr || 'c') + '_b_' + beatIdx);
    durAct = beatIdx === 0 ? Math.min(1.5, cadBase * 0.45) : (cadBase * 0.85 + ((hB % 11) * 0.08));
    if (t < tIni + durAct) break;
    tIni += durAct;
    beatIdx++;
  }
  const pickPose = function(bi) {
    if (bi <= 0) return tabla[0];
    const hP = hashSemillaPiro((seedStr || 'c') + '_p_' + bi);
    return tabla[(bi % 2 === 1) ? (1 + (hP % (tabla.length - 1))) : (hP % 2 === 0 ? 0 : (hP % tabla.length))];
  };
  const pPrev = pickPose(beatIdx - 1);
  const pCur = pickPose(beatIdx);
  const tEnBeat = t - tIni;
    const tAntCfg = (rtG.anticipacion_ms || 100) / 1000;
  const tMovCfg = (rtG.duracion_transicion_ms || 340) / 1000;
  const interpCanal = function(v0, v1, lagSeg) {
    const dt = tEnBeat - lagSeg;
    if (dt <= 0) return v0;
    const tAnt = tAntCfg, tMov = tMovCfg, tTot = tAnt + tMov;
    const delta = v1 - v0;
    if (Math.abs(delta) < 0.05) return v1;
    if (dt < tAnt) {
      const uA = dt / tAnt;
      return v0 - delta * 0.10 * Math.sin(uA * Math.PI);
    }
    if (dt < tTot) {
      const uM = (dt - tAnt) / tMov;
      return v0 + delta * evaluarCurvaPiro('easeOut', uM);
    }
    const uH = Math.min(1, (dt - tTot) / Math.max(0.5, durAct - tTot));
    return v1 + Math.sin(uH * Math.PI) * (delta >= 0 ? 0.55 : -0.55);
  };
  const poseManoRef = tEnBeat >= 0.22 ? pCur : pPrev;
    const aCab = Number(rtG.amplitud_cabeza) || 1;
  const aBr = Number(rtG.amplitud_brazos) || 1;
  return {
    rotCab: interpCanal(pPrev.rotCab, pCur.rotCab, -0.07) * aCab,
    rotBrazo: interpCanal(pPrev.rotBrazo, pCur.rotBrazo, 0) * aBr,
    rotAntebrazo: interpCanal(pPrev.rotAntebrazo, pCur.rotAntebrazo, 0.06) * aBr,
    rotMano: interpCanal(pPrev.rotMano, pCur.rotMano, 0.11) * aBr,
    rotBrazoTras: interpCanal(pPrev.rotBrazoTras, pCur.rotBrazoTras, 0.02) * aBr,
    rotAntebrazoTras: interpCanal(pPrev.rotAntebrazoTras, pCur.rotAntebrazoTras, 0.08) * aBr,
    rotManoTras: interpCanal(pPrev.rotManoTras, pCur.rotManoTras, 0.13) * aBr,
    cejasOffsetY: interpCanal(pPrev.cejasY, pCur.cejasY, -0.05),
    mano: (esRigManos && !tienePropDel && !(aObj && aObj.mano) && poseManoRef.mano) ? poseManoRef.mano : '',
    manoTras: (esRigManos && !(aObj && aObj.manoTras) && poseManoRef.manoTras) ? poseManoRef.manoTras : ''
  };
}
export function evaluarAnimacionActorPiro(actorObj, sc, tLocalSeg, estaHablando, personaje, ampHablaOpt) {
  const a = actorObj || {}, tRaw = Math.max(0, Number(tLocalSeg) || 0), usarOn2s = !(sc && sc.on2s === false), t = usarOn2s ? cuantizarTiempoOn2sPiro(tRaw, 12) : tRaw, vidaOn = !sc || sc.vida_auto !== false;
  const esMultiAct = Boolean(sc && Array.isArray(sc.actores) && sc.actores.length > 1);
  const actScFallback = esMultiAct ? ((estaHablando || (sc.actores[0] && sc.actores[0].id === a.id && (!sc.hablante || sc.hablante === 'ninguno'))) ? sc.actuacion : 'ninguna') : (sc && sc.actuacion);
  const out = { cabeza: a.cabeza || 'cabeza_base', angulo: a.angulo || (sc && sc.angulo) || '', cejas: a.cejas || (sc && sc.cejas) || '', cejasOffsetY: 0, ojos: a.ojos || 'neutro', bocaDef: a.boca || 'boca_cerrada', mano: a.mano || '', manoTras: (a.manoTras ? String(a.manoTras) : ''), rotCab: Number(a.rotCab) || 0, rotBrazo: Number(a.rotBrazo) || 0, rotAntebrazo: Number(a.rotAntebrazo) || 0, rotMano: Number(a.rotMano) || 0, rotBrazoTras: Number(a.rotBrazoTras) || 0, rotAntebrazoTras: Number(a.rotAntebrazoTras) || 0, rotManoTras: Number(a.rotManoTras) || 0, rotCuerpo: 0, rotMusloDel: Number(a.rotMusloDel) || 0, rotRodillaDel: Number(a.rotRodillaDel) || 0, rotMusloTras: Number(a.rotMusloTras) || 0, rotRodillaTras: Number(a.rotRodillaTras) || 0, scaleX: 1, scaleY: 1, offsetY: 0, actuacionActiva: a.actuacion || actScFallback || 'ninguna' };
  let tActInicio = 0, durActEv = 0, tGiroCambio = -1;
  const evs = (sc && Array.isArray(sc.eventos_actuacion)) ? sc.eventos_actuacion : [];
  const durClipTotal = Math.max(t, Number(sc && sc.duracion) || 8);
  const caminataSpans = [];
  let cabSim = out.cabeza, angSim = out.angulo;
  const perfCamBaseA = resolverPerfilCaminataEventoV3(personaje, a);
  let perfCamAct = perfCamBaseA;
  let spanCamAct = out.actuacionActiva === 'caminar'
    ? { t0: 0, tFin: t, tFinEv: durClipTotal, tEv0: 0, durEv: 0, tPhase0: 0, cabeza: cabSim, angulo: angSim, perfilCaminata: perfCamBaseA }
    : null;
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i]; if (!ev || typeof ev.t !== 'number' || (ev.actorId && ev.actorId !== a.id)) continue;
    const prevCabSim = cabSim, prevAngSim = angSim;
    if (ev.cabeza) cabSim = ev.cabeza;
    if (ev.angulo) angSim = ev.angulo;
    const tieneOvCamEv = Boolean(ev.caminata || ev.perfilCaminata || ev.estiloCaminata || ev.ritmoCaminata !== undefined || ev.zancadaCaminata !== undefined || ev.reboteCaminata !== undefined || ev.torsoCaminata !== undefined || ev.braceoCaminata !== undefined);
    const perfCamEv = ev.actuacion === 'caminar' && tieneOvCamEv ? resolverPerfilCaminataEventoV3(perfCamBaseA, ev) : perfCamBaseA;
    const durEv = Number(ev.dur) || 0;
    if (spanCamAct && ev.t > spanCamAct.tFinEv + 1e-6) {
      spanCamAct.tFin = Math.min(t, spanCamAct.tFinEv);
      caminataSpans.push(spanCamAct);
      spanCamAct = null;
    }
    if (ev.actuacion) {
      if (spanCamAct) {
        const tCutA = Math.min(spanCamAct.tFinEv, ev.t);
        spanCamAct.tFinEv = tCutA;
        spanCamAct.tFin = Math.min(t, tCutA);
        if (spanCamAct.tFinEv > spanCamAct.t0 + 1e-6) caminataSpans.push(spanCamAct);
        spanCamAct = null;
      }
      if (ev.actuacion === 'caminar' && ev.t <= t + 1e-6) {
        const pfEvCam = perfCamEv;
        const tFinEvN = durEv > 0 ? (ev.t + durEv) : durClipTotal;
        spanCamAct = { t0: ev.t, tFin: Math.min(t, tFinEvN), tFinEv: tFinEvN, tEv0: ev.t, durEv: durEv, tPhase0: 0, cabeza: cabSim, angulo: angSim, perfilCaminata: pfEvCam };
      }
    } else if (spanCamAct && (cabSim !== prevCabSim || angSim !== prevAngSim) && ev.t > spanCamAct.t0 + 1e-6 && ev.t < spanCamAct.tFinEv - 1e-6) {
      const tFinEvOrig = spanCamAct.tFinEv;
      const tPhaseNext = spanCamAct.tPhase0 + (ev.t - spanCamAct.t0);
      spanCamAct.tFinEv = ev.t;
      spanCamAct.tFin = Math.min(t, ev.t);
      caminataSpans.push(spanCamAct);
      spanCamAct = { t0: ev.t, tFin: Math.max(ev.t, Math.min(t, tFinEvOrig)), tFinEv: tFinEvOrig, tEv0: spanCamAct.tEv0, durEv: spanCamAct.durEv, tPhase0: tPhaseNext, cabeza: cabSim, angulo: angSim, perfilCaminata: spanCamAct.perfilCaminata };
    }
    if (t >= ev.t) {
      if (ev.cabeza && ev.cabeza !== out.cabeza) { out.cabeza = ev.cabeza; tGiroCambio = ev.t; }
      if (ev.angulo && ev.angulo !== out.angulo) { out.angulo = ev.angulo; tGiroCambio = ev.t; }
      if (ev.cejas !== undefined) out.cejas = ev.cejas;
      if (ev.ojos) out.ojos = ev.ojos;
      if (ev.mano !== undefined) out.mano = ev.mano;
      if (ev.manoTras !== undefined) out.manoTras = ev.manoTras;
      if (typeof ev.rotManoTras === 'number') out.rotManoTras = ev.rotManoTras;
      if (ev.actuacion && (!durEv || t <= ev.t + durEv)) {
        out.actuacionActiva = ev.actuacion; tActInicio = ev.t; durActEv = durEv;
        perfCamAct = perfCamEv;
      }
    }
  }
  if (spanCamAct) {
    spanCamAct.tFin = Math.max(spanCamAct.t0, Math.min(t, spanCamAct.tFinEv));
    caminataSpans.push(spanCamAct);
  }
  out.caminataSpans = caminataSpans;
  out.perfilCaminata = perfCamAct;
  out.tEvalCaminata = t;
  out.stepDtCaminata = usarOn2s ? (1 / 12) : (1 / 24);
  const angAnimObj = resolverAngulo360Piro(out.angulo);
  const cabAnimEf = (angAnimObj && angAnimObj.cabeza) ? angAnimObj.cabeza : out.cabeza;
  const vistaAnim = vistaIdDesdeCabezaPiro(cabAnimEf, out.angulo);
  const esV3Anim = Boolean(personaje && personaje.rig_estandar === 'v3');
  const capsAnim = resolverCapacidadesRigPiro(personaje, vistaAnim, { estrictoV3: esV3Anim });
  if (vidaOn) {
    const seedAct = (sc && sc.id ? sc.id : 'sc') + '_' + (a.id || 'per');
    const v = calcularVidaAutonomaPiro(t, seedAct, estaHablando, personaje);
    out.rotCab += v.rotCab; out.rotBrazo += v.rotBrazo; out.scaleX *= v.scaleX; out.scaleY *= v.scaleY; out.offsetY += v.offsetY;
    const tieneAccManoDel = Boolean(a.acc && personaje && personaje.piezas && personaje.piezas[a.acc] && resolverZonaAccesorioPiro(a.acc, personaje.piezas[a.acc]) === 'frente' && personaje.piezas[a.acc].agarre_lado !== 'trasero');
    const tienePropDel = Boolean(a.prop || a.propPatronV3 || tieneAccManoDel || (a.brazo === 'brazo_delantero_prop') || (sc && Array.isArray(sc.eventos_objetos) && sc.eventos_objetos.some(function(eo) { return eo && eo.anclaje === 'mano_del' && (!eo.actorId || eo.actorId === a.id); })));
    const capsHab = capsAnim;
    if (out.actuacionActiva === 'ninguna') {
      if (capsHab.artDelCompleto && !tienePropDel && Math.abs(Number(a.rotBrazo)||0)<2 && Math.abs(Number(a.rotAntebrazo)||0)<2) {
        out.rotBrazo += 11; out.rotAntebrazo -= 18;
      }
      if (capsHab.artTrasCompleto && Math.abs(Number(a.rotBrazoTras)||0)<2 && Math.abs(Number(a.rotAntebrazoTras)||0)<2) {
        out.rotBrazoTras -= 10; out.rotAntebrazoTras -= 16;
      }
    }
    if (estaHablando && out.actuacionActiva === 'ninguna') {
      const esRigMHab = Boolean(a.modoManos === 'rig_dedos' || (personaje && personaje.modo_manos === 'rig_dedos'));
      const kDel = (capsHab.artDelCompleto ? 1 : 0.30) * ((Math.abs(Number(a.rotBrazo) || 0) > 4 || Math.abs(Number(a.rotAntebrazo) || 0) > 4) ? 0.25 : 1);
      const kTras = (capsHab.artTrasCompleto ? 1 : 0.30) * ((Math.abs(Number(a.rotBrazoTras) || 0) > 4 || Math.abs(Number(a.rotAntebrazoTras) || 0) > 4) ? 0.25 : 1);
      const gP = evaluarGestoConversacionalPoseAPosePiro(t, seedAct, tienePropDel, esRigMHab, a, personaje);
      const txtP = String((sc && (sc.texto || sc.texto_en)) || '');
      const uClipP = Math.min(1, t / Math.max(1.5,Number(sc && sc.duracion)||4));
      const enPreg = /[¿?]/.test(txtP) && uClipP > 0.58;
      const enExcl = /[!¡]/.test(txtP) && uClipP > 0.15 && uClipP < 0.72;
      out.rotCab += gP.rotCab + (enPreg ? -2.2 : 0);
      out.cejasOffsetY += gP.cejasOffsetY + (enPreg ? -3.6 : (enExcl ? -2.6 : 0));
      out.rotBrazo += gP.rotBrazo * kDel;
      out.rotAntebrazo += gP.rotAntebrazo * kDel;
      out.rotMano += gP.rotMano * kDel;
      out.rotBrazoTras += gP.rotBrazoTras * kTras;
      out.rotAntebrazoTras += gP.rotAntebrazoTras * kTras;
      out.rotManoTras += gP.rotManoTras * kTras;
      if (gP.mano && !out.mano && capsHab.artDelCompleto) out.mano = gP.mano;
      if (gP.manoTras && !out.manoTras && out.manoTras !== 'ninguno' && capsHab.artTrasCompleto) out.manoTras = gP.manoTras;
    }
    if (v.parpadeando && out.actuacionActiva !== 'reir' && out.ojos !== 'cerrados' && out.ojos !== 'ojos_cerrados') {
      const rCerr = resolverPiezaPerspectiva(personaje, 'ojos', 'ojos_cerrados', cabAnimEf, { soloPerspectiva: true, sinFallbackDefault: true });
      if (rCerr && rCerr.url) out.ojos = 'ojos_cerrados';
    }
  }
  if (tGiroCambio >= 0 && tRaw >= tGiroCambio && (tRaw - tGiroCambio) < 0.115) {
    out.smearAmt = Math.max(0, 1 - ((tRaw - tGiroCambio) / 0.092));
    if (out.ojos !== 'ojos_cerrados') {
      const rCerrG = resolverPiezaPerspectiva(personaje, 'ojos', 'ojos_cerrados', cabAnimEf, { soloPerspectiva: true, sinFallbackDefault: true });
      if (rCerrG && rCerrG.url) out.ojos = 'ojos_cerrados';
    }
  }
  const actDef = ACTUACIONES_PIRO[out.actuacionActiva];
  if (actDef && actDef.frames && actDef.frames.length > 0) {
    const tActRel = Math.max(0, t - tActInicio);
    const pfCamAct = (out.actuacionActiva === 'caminar' && out.perfilCaminata && out.perfilCaminata.esNeutro === false) ? out.perfilCaminata : null;
    const evalPoseCamParam = function(tLoc) {
      if (!pfCamAct) return interpolarActuacion(actDef, tLoc, durActEv);
      const durB = Math.max(0.2, Number(actDef.durCiclo) || 1.16);
      const pRaw = interpolarActuacion(actDef, (tLoc * pfCamAct.ritmo) % durB, 0, true);
      if (!pRaw) return null;
      const rIn = Number(actDef.rampInSeg) || 0, rOut = Number(actDef.rampOutSeg) || 0, dEv = Number(durActEv) || 0;
      const eIn = rIn > 0 ? evaluarCurvaPiro('easeInOut', Math.min(1, tLoc / rIn)) : 1;
      const eOut = (rOut > 0 && dEv > 0) ? evaluarCurvaPiro('easeInOut', Math.min(1, Math.max(0, dEv - tLoc) / rOut)) : 1;
      const envP = eIn * eOut;
      const kZ = pfCamAct.zancada, kReb = pfCamAct.rebote, kTor = pfCamAct.torso, kBrC = pfCamAct.braceo, kKn = kZ * (0.85 + 0.15 * kReb);
      return {
        rotCuerpo: Math.max(-12, Math.min(16, (pRaw.rotCuerpo || 0) * kTor * envP)),
        rotCab: (pRaw.rotCab || 0) * envP,
        rotBrazo: (pRaw.rotBrazo || 0) * kBrC * envP,
        rotAntebrazo: (pRaw.rotAntebrazo || 0) * kBrC * envP,
        rotMano: (pRaw.rotMano || 0) * kBrC * envP,
        tieneBrazoTras: pRaw.tieneBrazoTras,
        rotBrazoTras: (pRaw.rotBrazoTras || 0) * kBrC * envP,
        rotAntebrazoTras: (pRaw.rotAntebrazoTras || 0) * kBrC * envP,
        rotMusloDel: (pRaw.rotMusloDel || 0) * kZ * envP,
        rotRodillaDel: (pRaw.rotRodillaDel || 0) * kKn * envP,
        rotMusloTras: (pRaw.rotMusloTras || 0) * kZ * envP,
        rotRodillaTras: (pRaw.rotRodillaTras || 0) * kKn * envP,
        scaleX: 1 + ((pRaw.scaleX || 1) - 1) * kReb * envP,
        scaleY: 1 + ((pRaw.scaleY || 1) - 1) * kReb * envP,
        offsetY: (pRaw.offsetY || 0) * kReb * envP
      };
    };
    const pose = evalPoseCamParam(tActRel);
    const posePrev = evalPoseCamParam(Math.max(0, tActRel - 0.084));
    const esRigMA = Boolean(a.modoManos === 'rig_dedos' || (personaje && personaje.modo_manos === 'rig_dedos'));
    const modRigA = resolverModoBrazosPiro(personaje, a.brazo || '', a.brazoTras || '', Boolean(a.prop || a.propPatronV3), { vistaId: vistaAnim, estrictoV3: esV3Anim, segmentos: capsAnim.segmentos, requiereManoDel: Boolean(esRigMA || a.mano || out.mano), requiereManoTras: Boolean(esRigMA || (a.manoTras && a.manoTras !== 'ninguno') || (out.manoTras && out.manoTras !== 'ninguno')) });
    const usaArtDel = modRigA.brazoDel === 'articulado' && modRigA.caps.artDelCompleto;
    const tienePropAct = Boolean(a.prop || a.propPatronV3 || (a.acc && personaje && personaje.piezas && personaje.piezas[a.acc] && resolverZonaAccesorioPiro(a.acc, personaje.piezas[a.acc]) === 'frente' && personaje.piezas[a.acc].agarre_lado !== 'trasero') || (sc && Array.isArray(sc.eventos_objetos) && sc.eventos_objetos.some(function(eo) { return eo && eo.anclaje === 'mano_del' && (!eo.actorId || eo.actorId === a.id); })));
    const bloqBrDelProp = tienePropAct && (out.actuacionActiva === 'caminar' || out.actuacionActiva === 'correr');
    const esCamProf = out.actuacionActiva === 'caminar' && (vistaAnim === 'frente' || vistaAnim === 'espalda');
    const kAngCam = out.actuacionActiva === 'caminar' ? (esCamProf ? 0 : (vistaAnim === 'perfil' ? 1.15 : 1)) : 1;
    if (pose) { const kBr = usaArtDel ? 1 : ((personaje && personaje.malla_deformable !== false) ? 0.65 : 0.35); if (!esCamProf) out.rotCuerpo += (pose.rotCuerpo || 0); out.rotCab += pose.rotCab; if (bloqBrDelProp) { out.rotBrazo += (pose.rotBrazo || 0) * 0.14; out.rotAntebrazo += (pose.rotAntebrazo || 0) * 0.12; } else { out.rotBrazo += pose.rotBrazo * kBr; out.rotAntebrazo += pose.rotAntebrazo * kBr; out.rotMano += pose.rotMano * kBr; } const kBrT = (modRigA.brazoTras === 'articulado' && modRigA.caps.artTrasCompleto) ? 1 : kBr; out.rotBrazoTras += pose.tieneBrazoTras ? ((pose.rotBrazoTras || 0) * kBrT) : ((pose.rotBrazo || 0) * -0.18 * kBr); out.rotAntebrazoTras += pose.tieneBrazoTras ? ((pose.rotAntebrazoTras || 0) * kBrT) : ((pose.rotAntebrazo || 0) * 0.22 * kBr); out.rotMusloDel += (pose.rotMusloDel || 0) * kAngCam; out.rotRodillaDel += (pose.rotRodillaDel || 0) * kAngCam; out.rotMusloTras += (pose.rotMusloTras || 0) * kAngCam; out.rotRodillaTras += (pose.rotRodillaTras || 0) * kAngCam; if (!esCamProf) out.scaleX *= pose.scaleX; out.scaleY *= pose.scaleY; out.offsetY += pose.offsetY; }
    if (pose && posePrev && (!personaje || personaje.fisica_secundaria !== false)) {
      const kBrF = usaArtDel ? 1 : ((personaje && personaje.malla_deformable !== false) ? 0.65 : 0.35);
      const velBr = ((pose.rotBrazo || 0) - (posePrev.rotBrazo || 0)) / 0.084;
      const velCue = ((pose.rotCuerpo || 0) - (posePrev.rotCuerpo || 0)) / 0.084;
      const velCab = ((pose.rotCab || 0) - (posePrev.rotCab || 0)) / 0.084;
      out.rotAntebrazo += Math.max(-13, Math.min(13, -velBr * 0.055)) * kBrF;
      out.rotMano += Math.max(-16, Math.min(16, -velBr * 0.08)) * kBrF;
      out.rotCab += Math.max(-9, Math.min(9, -velCue * 0.14));
      out.lagAccCab = (Number(out.lagAccCab) || 0) + Math.max(-11, Math.min(11, -velCab * 0.095));
      if (Math.abs(velCue) > 85) out.smearAmt = Math.max(Number(out.smearAmt) || 0, Math.min(0.85, Math.abs(velCue) / 180));
    }
    if (actDef.ojos && out.ojos !== 'ojos_cerrados') out.ojos = actDef.ojos;
    if (actDef.bocaDef) out.bocaDef = actDef.bocaDef;
    if (actDef.mano && !out.mano && usaArtDel) out.mano = actDef.mano;
  }
  return out;
}

export function normalizarMascaraObjPiro(m) {
  if (!m) return null;
  if (Array.isArray(m) && m.length >= 4) return { x: Number(m[0]) || 0, y: Number(m[1]) || 0, w: Math.max(1, Number(m[2]) || 0), h: Math.max(1, Number(m[3]) || 0) };
  if (typeof m === 'object' && Number(m.w) > 0 && Number(m.h) > 0) return { x: Number(m.x) || 0, y: Number(m.y) || 0, w: Number(m.w), h: Number(m.h) };
  return null;
}

// El recorte solo afecta el muestreo del objeto; los datos del rig y del
// lienzo se conservan. El mismo elemento de imagen se analiza una sola vez.
const _rectAlfaObjetoPiro = new WeakMap();
function obtenerRectAlfaObjetoPiro(im) {
  if (_rectAlfaObjetoPiro.has(im)) return _rectAlfaObjetoPiro.get(im);
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  let rect = null;
  if (w === 1000 && h === 1600) {
    try {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(im, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!data[(y * w + x) * 4 + 3]) continue;
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 >= x0 && y1 >= y0) rect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    } catch (e) { /* sin lectura de alfa: idéntico comportamiento legado */ }
  }
  _rectAlfaObjetoPiro.set(im, rect);
  return rect;
}

export function evaluarEventosObjetosActorPiro(sc, actorId, tSeg) {
  const evs = (sc && Array.isArray(sc.eventos_objetos)) ? sc.eventos_objetos : [];
  if (!evs.length) return [];
  const t = Math.max(0, Number(tSeg) || 0);
  const porId = new Map();
  evs.forEach(function(ev, idx) {
    if (!ev || !ev.id) return;
    if (ev.actorId && actorId && ev.actorId !== actorId) return;
    const k = String(ev.id);
    if (!porId.has(k)) porId.set(k, []);
    porId.get(k).push({ ev: ev, idx: idx, t: Math.max(0, Number(ev.t) || 0) });
  });
  const out = [];
  porId.forEach(function(lista, id) {
    lista.sort(function(a, b) { return a.t !== b.t ? (a.t - b.t) : (a.idx - b.idx); });
    let cur = null, prev = null;
    for (let i = 0; i < lista.length; i++) {
      const it = lista[i];
      if (it.t <= t + 0.0001) {
        const e = it.ev;
        const base = cur ? Object.assign({}, cur) : { id: id, actorId: e.actorId || actorId || '', prop: '', url: '', slot: '', anclaje: 'bolsillo', x: 520, y: 860, dx: 0, dy: 0, rot: 0, size: 170, escala: 1, flipX: false, visible: true, mascara: null, mascara_url: '', mascara_slot: '', sobre_torso: undefined, conservar_pose: false, t_transicion: 0 };
        if (cur && e.anclaje && e.anclaje !== cur.anclaje) {
          prev = Object.assign({}, cur);
          if (e.dx === undefined) base.dx = 0;
          if (e.dy === undefined) base.dy = 0;
          if (e.rot === undefined) base.rot = 0;
        }
        if (cur && ((e.prop !== undefined && String(e.prop || '') !== base.prop) || (e.slot !== undefined && String(e.slot || '') !== base.slot) || (e.url !== undefined && String(e.url || '') !== base.url))) base.punto_agarre_px = null;
        if (e.prop !== undefined) base.prop = String(e.prop || '');
        if (e.url !== undefined) base.url = String(e.url || '');
        if (e.slot !== undefined) base.slot = String(e.slot || '');
        if (e.anclaje !== undefined) base.anclaje = String(e.anclaje || 'bolsillo');
        if (e.x !== undefined) base.x = Number(e.x) || 0;
        if (e.y !== undefined) base.y = Number(e.y) || 0;
        if (e.dx !== undefined) base.dx = Number(e.dx) || 0;
        if (e.dy !== undefined) base.dy = Number(e.dy) || 0;
        if (e.rot !== undefined) base.rot = Number(e.rot) || 0;
        if (e.size !== undefined) base.size = Number(e.size) || 170;
        if (e.escala_por_alfa !== undefined) base.escala_por_alfa = e.escala_por_alfa === true;
        if (e.punto_agarre_px !== undefined) {
          const p = e.punto_agarre_px;
          base.punto_agarre_px = Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) ? p.slice() : null;
        }
        if (e.escala !== undefined) base.escala = Number(e.escala) || 1;
        if (e.flipX !== undefined) base.flipX = Boolean(e.flipX);
        if (e.visible !== undefined) base.visible = Boolean(e.visible);
        if (e.mascara !== undefined) base.mascara = normalizarMascaraObjPiro(e.mascara);
        if (e.mascara_url !== undefined) base.mascara_url = String(e.mascara_url || '');
        if (e.mascara_slot !== undefined) base.mascara_slot = String(e.mascara_slot || '');
        if (e.sobre_torso !== undefined) base.sobre_torso = Boolean(e.sobre_torso);
        base.conservar_pose = Boolean(e.conservar_pose);
        base.t_transicion = Math.max(0, Number(e.t_transicion) || 0);
        base.t_evento = it.t;
        base.t_actual = t;
        base.tieneGripExplicito = (e.dx !== undefined || e.dy !== undefined || e.rot !== undefined);
        base.prevEstado = prev;
        cur = base;
      } else break;
    }
    if (cur && cur.visible !== false && cur.anclaje !== 'oculto') out.push(cur);
  });
  return out;
}

function calcularWristEnRigPiro(personaje, cabezaKey, esDel, rotCuerpo, rotBr, rotAnt, rotMano) {
  const pivBase = parsearPivotes(personaje, 'cabeza_base');
  const piv = parsearPivotes(personaje, cabezaKey);
  const usaMallaV2 = Boolean(personaje && personaje.malla_deformable !== false);
  const rotSpine = (usaMallaV2 && Math.abs(rotCuerpo) > 0.2 && Math.abs(rotCuerpo) <= 24) ? rotCuerpo : 0;
  const spP0 = { x: (pivBase.cadera_delantera.x + pivBase.cadera_trasera.x) / 2, y: (pivBase.cadera_delantera.y + pivBase.cadera_trasera.y) / 2 };
  const spP2 = { x: pivBase.cuello.x, y: pivBase.cuello.y };
  const spP1 = { x: (spP0.x + spP2.x) / 2, y: spP0.y * 0.62 + spP2.y * 0.38 };
  const mvS = function(pt) { return rotSpine ? deformarPuntoCurva2HuesosPiro(pt.x, pt.y, spP0, spP1, spP2, spP0, 0, rotSpine, 88) : pt; };
  const vIdW = vistaIdDesdeCabezaPiro(cabezaKey);
  const esV3W = Boolean(personaje && personaje.rig_estandar === 'v3');
  const segSupW = resolverSegmentoVistaV3(personaje, vIdW, esDel ? 'brazo_del_sup' : 'brazo_tras_sup', { estrictoV3: esV3W });
  const segAntW = resolverSegmentoVistaV3(personaje, vIdW, esDel ? 'brazo_del_ant' : 'brazo_tras_ant', { estrictoV3: esV3W });
  const uBaseS = segSupW.origen === 'reutilizado_autorizado', uBaseA = segAntW.origen === 'reutilizado_autorizado';
  const ptHB = esDel ? (uBaseS ? pivBase.hombro_delantero : piv.hombro_delantero) : (uBaseS ? pivBase.hombro_trasero : piv.hombro_trasero);
  const ptCB = esDel ? (uBaseS ? pivBase.codo_delantero : piv.codo_delantero) : (uBaseS ? pivBase.codo_trasero : piv.codo_trasero);
  const ptMB = esDel ? (uBaseA ? pivBase.mano_delantera : piv.mano_delantera) : (uBaseA ? pivBase.mano_trasera : piv.mano_trasera);
  const ptH = mvS(esDel ? piv.hombro_delantero : piv.hombro_trasero);
  const pzs = (personaje && personaje.piezas) || {};
  const supK = segSupW.slotUsado || (esDel ? 'brazo_del_sup' : 'brazo_tras_sup');
  const antK = segAntW.slotUsado || (esDel ? 'brazo_del_ant' : 'brazo_tras_ant');
  const codoW = (pzs[antK] && pzs[antK].codo_w_px) || (pzs[supK] && pzs[supK].codo_w_px) || 0;
  if (usaMallaV2) {
    const pW = deformarPuntoCurva2HuesosPiro(ptMB.x, ptMB.y, ptHB, ptCB, ptMB, ptH, rotBr + rotSpine, rotAnt, Math.max(24, (codoW || 52) * 0.68));
    return { x: pW.x, y: pW.y, rot: rotBr + rotSpine + rotAnt + rotMano, rotSpine: rotSpine, mvS: mvS };
  }
  const r0 = (rotBr * Math.PI) / 180, r1 = ((rotBr + rotAnt) * Math.PI) / 180;
  const cx = ptH.x + (ptCB.x - ptHB.x) * Math.cos(r0) - (ptCB.y - ptHB.y) * Math.sin(r0);
  const cy = ptH.y + (ptCB.x - ptHB.x) * Math.sin(r0) + (ptCB.y - ptHB.y) * Math.cos(r0);
  return { x: cx + (ptMB.x - ptCB.x) * Math.cos(r1) - (ptMB.y - ptCB.y) * Math.sin(r1), y: cy + (ptMB.x - ptCB.x) * Math.sin(r1) + (ptMB.y - ptCB.y) * Math.cos(r1), rot: rotBr + rotAnt + rotMano, rotSpine: rotSpine, mvS: mvS };
}

export function normalizarActoresEscena(sc) {
  if (!sc) return [];
  if (Array.isArray(sc.actores) && sc.actores.length > 0) {
    return sc.actores.map(function(a) {
      return {
        id: String(a.id || sc.actor || 'per_001'),
        posicion: String(a.posicion || 'centro'),
                cabeza: String(a.cabeza || 'cabeza_base'),
        cuerpo: String(a.cuerpo || 'cuerpo_base'),
        ojos: String(a.ojos || 'neutro'),
        boca: String(a.boca || 'boca_cerrada'),
        brazo: String(a.brazo || (a.prop ? 'brazo_delantero_prop' : 'brazo_delantero_reposo')),
                    brazoTras: String(a.brazoTras || ((a.brazo === 'articulado' || a.brazo === 'auto') ? 'auto' : 'brazo_trasero_reposo')),
      mano: String(a.mano || ''),
      manoTras: String(a.manoTras || ''),
      modoManos: String(a.modoManos || ''),
      manoOrient: String(a.manoOrient || ''),
      manoTrasOrient: String(a.manoTrasOrient || ''),
      dedosDel: (a.dedosDel && typeof a.dedosDel === 'object') ? a.dedosDel : null,
      dedosTras: (a.dedosTras && typeof a.dedosTras === 'object') ? a.dedosTras : null,
        lotePrueba: String(a.lotePrueba || ''),
        loteModo: String(a.loteModo || 'mezcla'),
        rotManoTras: Number(a.rotManoTras) || 0,
        rotCuerpo: Number(a.rotCuerpo) || 0,
        offsetX: Number(a.offsetX) || 0,
                offsetY: Number(a.offsetY) || 0,
        modoPiernas: String(a.modoPiernas || 'auto'),
        rotMusloDel: Number(a.rotMusloDel) || 0,
        rotRodillaDel: Number(a.rotRodillaDel) || 0,
        rotMusloTras: Number(a.rotMusloTras) || 0,
        rotRodillaTras: Number(a.rotRodillaTras) || 0,
        rotCab: Number(a.rotCab) || 0,
        rotBrazo: Number(a.rotBrazo) || 0,
        rotAntebrazo: Number(a.rotAntebrazo) || 0,
        rotMano: Number(a.rotMano) || 0,
        rotBrazoTras: Number(a.rotBrazoTras) || 0,
        prop: String(a.prop || ''),
        propPatronV3: String(a.propPatronV3 || ''),
        acc: String(a.acc || ''),
        rotAntebrazoTras: Number(a.rotAntebrazoTras) || 0,
        actuacion: String(a.actuacion || ''),
        estiloCaminata: String(a.estiloCaminata || ''),
        caminata: (a.caminata && typeof a.caminata === 'object') ? a.caminata : null,
        ...Object.fromEntries(['perfilCaminata', 'ritmoCaminata', 'zancadaCaminata', 'reboteCaminata', 'torsoCaminata', 'braceoCaminata']
          .filter(k => a[k] !== undefined).map(k => [k, a[k]])),
        mirada: String(a.mirada || ''),
        cejas: String(a.cejas || ''),
        angulo: String(a.angulo || ''),
        escala: Number(a.escala) || 1,
        remoto: Boolean(a.remoto),
        escenarioRemoto: String(a.escenarioRemoto || ''),
        zonaRemota: String(a.zonaRemota || ''),
        pipLabel: String(a.pipLabel || '')
      };
    });
  }
  if (!sc.actor) return [];
  const esPropMano = Boolean(sc.prop && String(sc.prop).indexOf('fx_') !== 0);
  return [{
    id: String(sc.actor),
    posicion: String(sc.posicion || 'centro'),
    ojos: String(sc.ojos || 'neutro'),
    boca: 'boca_cerrada',
    brazo: esPropMano ? 'brazo_delantero_prop' : 'brazo_delantero_reposo',
    mano: String(sc.mano || ''),
    manoTras: String(sc.manoTras || ''),
    rotManoTras: Number(sc.rotManoTras) || 0,
    rotCab: Number(sc.rotCab) || 0,
    rotBrazo: Number(sc.rotBrazo) || 0,
    prop: esPropMano ? String(sc.prop) : '',
    acc: String(sc.acc || ''),
    actuacion: String(sc.actuacion || ''),
    mirada: String(sc.mirada || ''),
    cejas: String(sc.cejas || ''),
    angulo: String(sc.angulo || ''),
    escala: 1
  }];
}

/**
 * Dibuja una marioneta Piro-Rig 2D en su espacio canónico 1000x1600.
 * - Si opts.modoLienzoCompleto === true: dibuja directamente en (0..1000, 0..1600) (Probador Sándwich).
 * - Si no: posiciona el centro (500,800) en (opts.x, opts.y) aplicando opts.scale y opts.flipX (Timeline).
 */
export async function dibujarMarionetaPiro(ctx, personaje, opts) {
  if (!ctx || !personaje) return 0;
  const cfg = opts || {};
  const piezas = personaje.piezas || {};
    const ajCapas = parsearAjustesCapas(personaje);
  const accKey = cfg.acc ? String(cfg.acc) : '';

  const ang360 = resolverAngulo360Piro(cfg.angulo360);
  const cabezaKey = (ang360 && ang360.cabeza) ? ang360.cabeza : (cfg.cabeza || 'cabeza_base');
  const pivBase = parsearPivotes(personaje, 'cabeza_base');
  const piv = parsearPivotes(personaje, cabezaKey);
  const cuerpoKey = resolverCuerpoPiro(personaje, cfg.cuerpo, ang360);
  const ocultarCara360 = Boolean((ang360 && ang360.ocultarCara) || cabezaKey === 'cabeza_espalda' || cabezaKey === 'cabeza_espalda_3_4');
  const flip360 = Boolean(ang360 && ang360.flipAuto);
  const moldes = parsearMoldes(personaje);
      const esEstrictoV3 = Boolean(cfg.estrictoV3 || (personaje && personaje.rig_estandar === 'v3'));
  const soloPerspEf = Boolean(cfg.soloPerspectiva || esEstrictoV3);
  const resOjos = resolverPiezaPerspectiva(personaje, 'ojos', cfg.ojos, cabezaKey, { soloPerspectiva: soloPerspEf, sinFallbackDefault: soloPerspEf, estrictoV3: esEstrictoV3 });
  const resBoca = resolverPiezaPerspectiva(personaje, 'boca', cfg.boca, cabezaKey, { soloPerspectiva: soloPerspEf, adaptarBocas: (!esEstrictoV3 && cfg.adaptarBocas === true), sinFallbackDefault: soloPerspEf, estrictoV3: esEstrictoV3 });
  const tieneCejasLib = Object.keys(piezas).some(function(k) { return k.indexOf('cejas_') === 0 && piezas[k] && piezas[k].url; });
  const cejasSol = (cfg.cejas && cfg.cejas !== 'ninguno') ? cfg.cejas : (tieneCejasLib ? ('cejas_' + String(cfg.ojos || 'neutro').replace(/^ojos_(frente_|perfil_)?/, '')) : '');
  const resCejas = (!ocultarCara360 && cejasSol && tieneCejasLib) ? resolverPiezaPerspectiva(personaje, 'cejas', cejasSol, cabezaKey, { soloPerspectiva: soloPerspEf, sinFallbackDefault: soloPerspEf, estrictoV3: esEstrictoV3 }) : { key: 'ninguno', url: null, transform: null };
  const ojosKey = (!ocultarCara360 && resOjos.url) ? resOjos.key : 'ninguno';
  const cejasKey = (!ocultarCara360 && resCejas.url) ? resCejas.key : 'ninguno';
  const bocaKey = resBoca.url ? resBoca.key : 'ninguno';
      const manoKey = cfg.mano ? (String(cfg.mano).indexOf('mano_') === 0 ? cfg.mano : ('mano_' + cfg.mano)) : '';
  const manoTrasKey = (cfg.manoTras && cfg.manoTras !== 'ninguno') ? (String(cfg.manoTras).indexOf('mano_') === 0 ? cfg.manoTras : ('mano_' + cfg.manoTras)) : (cfg.manoTras || '');
  const vistaIdSeg = vistaIdDesdeCabezaPiro(cabezaKey);
  const segRes = (cfg._segsResueltos && cfg._segsResueltos.vistaId === vistaIdSeg && cfg._segsResueltos.estrictoV3 === esEstrictoV3)
    ? cfg._segsResueltos
    : resolverSegmentosRigVistaPiro(personaje, vistaIdSeg, { estrictoV3: esEstrictoV3 });
  const modoManosEf = (cfg.modoManos === 'rig_dedos' || cfg.modoManos === 'sprites') ? cfg.modoManos : (personaje.modo_manos === 'rig_dedos' ? 'rig_dedos' : (personaje.modo_manos === 'sprites' ? 'sprites' : 'auto'));
  const modoBr = resolverModoBrazosPiro(personaje, cfg.brazoDel, cfg.brazoTras, Boolean(cfg.propImg || cfg.propPatronV3), { vistaId: vistaIdSeg, estrictoV3: esEstrictoV3, segmentos: segRes, requiereManoDel: Boolean(modoManosEf === 'rig_dedos' || (manoKey && manoKey !== 'ninguno')), requiereManoTras: Boolean(modoManosEf === 'rig_dedos' || (manoTrasKey && manoTrasKey !== 'ninguno')) });
  const brazoDelKey = modoBr.brazoDel;
  const brazoTrasKey = modoBr.brazoTras;
  const accObj = (accKey && piezas[accKey]) ? piezas[accKey] : null;
  const accZona = resolverZonaAccesorioPiro(accKey, accObj);
  const ajAccTot = combinarAjustesPiro(ajCapas.acc, parsearAjustePiezaPiro(personaje, accKey));
  const accAgarreLado = (accObj && accObj.agarre_lado === 'trasero') ? 'trasero' : 'delantero';
  const accOrdenSolape = (accObj && accObj.orden_solape) ? String(accObj.orden_solape) : 'sobre_mano';
  let accFrenteDibujado = false;
    const vistaRomId = vistaIdSeg;
  const romCfgV3 = normalizarCalibracionRomV3(personaje, vistaRomId);
  const propKeyAcople = cfg.propId || cfg.propPatronV3 || (accZona === 'frente' ? accKey : '') || '';
  const acoplePropAct = propKeyAcople ? normalizarAcoplePropV3(personaje, propKeyAcople) : null;
  const estiloManoBase = extraerEstiloManoPersonajePiro(personaje, moldes, pivBase);
  const estiloManoRig = acoplePropAct ? Object.assign({}, estiloManoBase, { propDx: acoplePropAct.dx, propDy: acoplePropAct.dy, propRot: acoplePropAct.rot, propEscala: acoplePropAct.escala }) : estiloManoBase;
  const tManoRig = Number(cfg.tCadena) || 0;
    const poseManoDelId = mapearSlotAPoseManoPiro(manoKey || ((cfg.propImg || cfg.propPatronV3) ? 'mano_prop' : (cfg.actuacionActiva || 'relajada')));
  const poseManoTrasId = mapearSlotAPoseManoPiro((manoTrasKey && manoTrasKey !== 'ninguno') ? manoTrasKey : 'relajada');
    const evalManoRigDel = evaluarPoseManoPiro(poseManoDelId, tManoRig, { lado: 'delantero', orientacion: cfg.manoOrient || '', hablando: false, ampHabla: 0, dedosOverride: cfg.dedosDel || null, actuacion: cfg.actuacionActiva || '' });
  const evalManoRigTras = evaluarPoseManoPiro(poseManoTrasId, tManoRig, { lado: 'trasero', orientacion: cfg.manoTrasOrient || '', hablando: false, ampHabla: 0, dedosOverride: cfg.dedosTras || null, actuacion: cfg.actuacionActiva || '' });
  const piernaDelKey = cfg.piernaDel || 'pierna_delantera';
  const piernaTrasKey = cfg.piernaTras || 'pierna_trasera';
  const rotCab = Number(cfg.rotCab) || 0;
  const rotBrazo = Number(cfg.rotBrazo) || 0;
  const rotAntebrazo = Number(cfg.rotAntebrazo) || 0;
  const rotMano = Number(cfg.rotMano) || 0;
  const rotBrazoTras = Number(cfg.rotBrazoTras) || 0;
  const rotAntebrazoTras = Number(cfg.rotAntebrazoTras) || 0;
  const rotManoTras = Number(cfg.rotManoTras) || 0;
  const objetosAnclados = Array.isArray(cfg.objetosAnclados) ? cfg.objetosAnclados : [];
  const objsManoDel = objetosAnclados.filter(function(o) { return o && o.anclaje === 'mano_del' && o.img; });
  const objsManoTrasFondo = objetosAnclados.filter(function(o) { return o && o.anclaje === 'mano_tras' && o.img && o.sobre_torso === false; });
  const objsManoTrasFrente = objetosAnclados.filter(function(o) { return o && o.anclaje === 'mano_tras' && o.img && o.sobre_torso !== false; });
  const objsBolsillo = objetosAnclados.filter(function(o) { return o && o.anclaje === 'bolsillo' && o.img; });
  const objsEscenaRig = objetosAnclados.filter(function(o) { return o && o.anclaje === 'escena' && o.img; });
  let wrTrasResuelto = null, wrDelResuelto = null, propAnclajeDiag = null;
  const dibujarObjetoEnLocalPiro = function(c2, ob) {
    if (!ob || !ob.img) return 0;
    const imO = ob.img, scO = Number(ob.escala) || 1;
    const dxO = (ob.contactoGrip ? ob.contactoGrip.dx : (Number(ob.dx) || 0)), dyO = (ob.contactoGrip ? ob.contactoGrip.dy : (Number(ob.dy) || 0));
    const rotO = (ob.contactoGrip ? ob.contactoGrip.rot : (Number(ob.rot) || 0));
    c2.save();
    c2.translate(dxO, dyO);
    if (rotO) c2.rotate((rotO * Math.PI) / 180);
    if (ob.flipX || scO !== 1) c2.scale((ob.flipX ? -1 : 1) * scO, scO);
    const pO = ob.punto_agarre_px;
    const rO = ob.escala_por_alfa === true && (ob.anclaje === 'mano_del' || ob.anclaje === 'mano_tras') && pO && pO[0] >= 0 && pO[0] < 1000 && pO[1] >= 0 && pO[1] < 1600 ? obtenerRectAlfaObjetoPiro(imO) : null;
    const wO = Number(ob.size);
    if (rO && wO > 0 && Number.isFinite(wO) && pO[0] >= rO.x && pO[0] < rO.x + rO.w && pO[1] >= rO.y && pO[1] < rO.y + rO.h) {
      const kO = wO / rO.w;
      c2.drawImage(imO, rO.x, rO.y, rO.w, rO.h, (rO.x - pO[0]) * kO, (rO.y - pO[1]) * kO, rO.w * kO, rO.h * kO);
    } else if (ob.esLienzoCompleto) { c2.drawImage(imO, -500, -800, 1000, 1600); } else {
      const szW = Number(ob.size) || 170;
      const szH = szW * (imO.height / Math.max(1, imO.width));
      c2.drawImage(imO, -szW / 2, -szH / 2, szW, szH);
    }
    c2.restore();
    return 1;
  };
  const rotMusloDel = Number(cfg.rotMusloDel) || 0;
  const rotRodillaDel = Number(cfg.rotRodillaDel) || 0;
  const rotMusloTras = Number(cfg.rotMusloTras) || 0;
  const rotRodillaTras = Number(cfg.rotRodillaTras) || 0;
  const piernas = cfg.piernas !== false;

  const skBDS = segRes.brazo_del_sup.slotUsado, skBDA = segRes.brazo_del_ant.slotUsado;
  const skBTS = segRes.brazo_tras_sup.slotUsado, skBTA = segRes.brazo_tras_ant.slotUsado;
  const skPDS = segRes.pierna_del_sup.slotUsado, skPDI = segRes.pierna_del_inf.slotUsado;
  const skPTS = segRes.pierna_tras_sup.slotUsado, skPTI = segRes.pierna_tras_inf.slotUsado;
  const claves = [
    'brazo_trasero_reposo', brazoTrasKey, skBTS, skBTA,
    'pierna_trasera', 'pierna_delantera', piernaTrasKey, piernaDelKey, skPDS, skPDI, skPTS, skPTI, 'torso_base', 'torso_frente', 'torso_perfil', 'torso_espalda_3_4', 'torso_espalda',
    'cuerpo_base', cuerpoKey, 'maestro_cuerpo', 'maestro_perfil',
    'cuello', 'cuello_frente', 'cuello_perfil', 'cuello_espalda_3_4', 'cuello_espalda', 'mascara_mandibula', 'mascara_mandibula_frente', 'mascara_mandibula_perfil', 'cabeza_base', cabezaKey, ojosKey, cejasKey, bocaKey, 'cuerpo_frente', 'cuerpo_perfil', 'cuerpo_espalda', 'cuerpo_espalda_3_4',
    'brazo_delantero_reposo', brazoDelKey, skBDS, skBDA, manoKey, 'mano_relajada', 'mano_trasera', 'mano_tras_relajada', 'mano_tras', manoTrasKey, personaje.mano_trasera_ref || '', accKey
  ];
  const cadenasExtra = Array.isArray(personaje.cadenas_extra) ? personaje.cadenas_extra.filter(function(c) { return c && c.id && c.slot_key; }) : [];
  cadenasExtra.forEach(function(c) { claves.push(c.slot_key); });
  const _descCaderaV12Pre = leerDescriptorCaderaV12CompositorPiro(personaje, cfg);
  if (_descCaderaV12Pre && _descCaderaV12Pre.piezaPelvisKey && (!_descCaderaV12Pre.shaPelvis || (cfg && typeof cfg.shaPelvisActual === 'string'))) claves.push(_descCaderaV12Pre.piezaPelvisKey);
  const _claveBigoteOptInPre = obtenerClaveBigoteSuperiorOptInPiro(personaje, cfg);
  if (_claveBigoteOptInPre) claves.push(_claveBigoteOptInPre);
  let _caderaV12Diag = null;
  const imgs = {};
  await Promise.all(claves.map(async function(k) {
    if (k && k !== 'ninguno' && k !== 'articulado' && !imgs[k]) {
            imgs[k] = await cargarImagenPiro(piezas[k] ? piezas[k].url : null, { strictCors: Boolean(cfg.modoExportacion) });
    }
  }));

      const cuerpoImg = imgs[cuerpoKey] || (esEstrictoV3 ? null : ((ang360 && ang360.cuerpo && imgs[ang360.cuerpo]) || imgs.cuerpo_base));
  const cuelloCandKey = cabezaKey === 'cabeza_frente' ? 'cuello_frente' : (cabezaKey === 'cabeza_perfil' ? 'cuello_perfil' : (cabezaKey === 'cabeza_espalda' ? 'cuello_espalda' : (cabezaKey === 'cabeza_espalda_3_4' ? 'cuello_espalda_3_4' : 'cuello')));
  const cuelloImg = imgs[cuelloCandKey] || (esEstrictoV3 && cuelloCandKey !== 'cuello' ? null : (imgs.cuello || null));
  const cabezaImg = imgs[cabezaKey] || (soloPerspEf ? null : imgs.cabeza_base);
  const ojosImg = (!ocultarCara360 && resOjos.url) ? imgs[resOjos.key] : null;
  const cejasImg = (!ocultarCara360 && resCejas.url) ? imgs[resCejas.key] : null;
  const bocaImg = (!ocultarCara360 && resBoca.url) ? imgs[resBoca.key] : null;
  const cabezaEfectivaDiag = imgs[cabezaKey] ? cabezaKey : (cabezaImg ? 'cabeza_base' : 'ninguna');
  const cuerpoEfectivoDiag = imgs[cuerpoKey] ? cuerpoKey : ((ang360 && ang360.cuerpo && imgs[ang360.cuerpo]) ? ang360.cuerpo : (cuerpoImg ? 'cuerpo_base' : 'ninguna'));
    const ordenCapasDiag = [];
  let manoTrasSlotEfDiag = '', manoTrasDibujadaDiag = false, manoTrasModoDiag = 'sprite', manoTrasSustDiag = false;
  let manoDelSlotEfDiag = '', manoDelModoDiag = 'sprite', manoDelSustDiag = false;
  const imBDS = skBDS ? imgs[skBDS] : null, imBDA = skBDA ? imgs[skBDA] : null;
  const imBTS = skBTS ? imgs[skBTS] : null, imBTA = skBTA ? imgs[skBTA] : null;
  const imPDS = skPDS ? imgs[skPDS] : null, imPDI = skPDI ? imgs[skPDI] : null;
  const imPTS = skPTS ? imgs[skPTS] : null, imPTI = skPTI ? imgs[skPTI] : null;
  const tieneArtDel = Boolean(imBDS && imBDA);
  const tieneArtTras = Boolean(segRes.brazo_tras_sup.visibilidad === 'visible' && imBTS && imBTA);
  const tienePiernasArtDel = Boolean(imPDS && imPDI);
  const tienePiernasArtTras = Boolean(segRes.pierna_tras_sup.visibilidad === 'visible' && imPTS && imPTI); const _capsDrawPre = Object.assign({}, modoBr.caps, { piernasArtDel: tienePiernasArtDel, piernasArtTras: tienePiernasArtTras }); const _contactoSueloPre = calcularContactoSueloActorPiro(personaje, Object.assign({}, cfg, { cabeza: cabezaKey, cuerpo: cuerpoKey, estrictoV3: esEstrictoV3, _imInfDelV16: (cfg && cfg._imInfDelV16) || imPDI || null, _imInfTrasV16: (cfg && cfg._imInfTrasV16) || imPTI || null, _ajInfDelV16: (cfg && cfg._ajInfDelV16) || (skPDI ? parsearAjustePiezaPiro(personaje, skPDI) : null), _ajInfTrasV16: (cfg && cfg._ajInfTrasV16) || (skPTI ? parsearAjustePiezaPiro(personaje, skPTI) : null) }), piv, _capsDrawPre); const _dxAutoPre = _contactoSueloPre.dxAutoSuelo || 0; const rotMusloDelDraw = Number.isFinite(_contactoSueloPre.rotMusloDelEf) ? _contactoSueloPre.rotMusloDelEf : rotMusloDel; const rotRodillaDelDraw = Number.isFinite(_contactoSueloPre.rotRodillaDelEf) ? _contactoSueloPre.rotRodillaDelEf : rotRodillaDel; const rotMusloTrasDraw = Number.isFinite(_contactoSueloPre.rotMusloTrasEf) ? _contactoSueloPre.rotMusloTrasEf : rotMusloTras; const rotRodillaTrasDraw = Number.isFinite(_contactoSueloPre.rotRodillaTrasEf) ? _contactoSueloPre.rotRodillaTrasEf : rotRodillaTras;
  const tieneModulares = Boolean(
    cuerpoImg || cuelloImg || cabezaImg || ojosImg || bocaImg || tieneArtDel || tieneArtTras ||
    imgs.brazo_trasero_reposo || (brazoDelKey !== 'ninguno' && imgs[brazoDelKey]) ||
    cadenasExtra.some(function(c) { return Boolean(imgs[c.slot_key]); })
  );

  ctx.save();
  if (!cfg.modoLienzoCompleto) {
    const sc = Number(cfg.scale) || 0.44;
    ctx.translate((Number(cfg.x) || 270) + _dxAutoPre * sc, Number(cfg.y) || 530);
    if (cfg.flipX) ctx.scale(-1, 1);
    ctx.scale(sc, sc);
    ctx.translate(-500, -800);
  } else if (flip360) {
    ctx.translate(1000, 0);
    ctx.scale(-1, 1);
  }
      const sxAnim = Number(cfg.scaleX) || 1, syAnim = Number(cfg.scaleY) || 1, oyAnim = Number(cfg.offsetY) || 0, rotCue = Number.isFinite(_contactoSueloPre.rotCuerpoEf) ? _contactoSueloPre.rotCuerpoEf : (Number(cfg.rotCuerpo) || 0);
  const capsDrawEf = Object.assign({}, modoBr.caps, { piernasArtDel: tienePiernasArtDel, piernasArtTras: tienePiernasArtTras });
  const contactoSueloDiag = _contactoSueloPre;
  const ySueloRig = contactoSueloDiag.ySueloBase;
  const dyAutoSuelo = contactoSueloDiag.dyAutoSuelo;
  const oyEf = oyAnim + dyAutoSuelo;
  const dxAutoSuelo = contactoSueloDiag.dxAutoSuelo || 0;
  if (sxAnim !== 1 || syAnim !== 1 || oyEf !== 0) {
    ctx.translate(500, ySueloRig + oyEf);
    ctx.scale(sxAnim, syAnim);
    ctx.translate(-500, -ySueloRig);
  }
  const usaMallaV2 = Boolean(personaje && personaje.malla_deformable !== false);
  const rotTorsoSpine = (usaMallaV2 && Math.abs(rotCue) > 0.2 && Math.abs(rotCue) <= 24) ? rotCue : 0;
  const rotCueRigido = rotTorsoSpine !== 0 ? 0 : rotCue;
  const spP0 = { x: (pivBase.cadera_delantera.x + pivBase.cadera_trasera.x) / 2, y: (pivBase.cadera_delantera.y + pivBase.cadera_trasera.y) / 2 };
  const spP2 = { x: pivBase.cuello.x, y: pivBase.cuello.y };
  const spP1 = { x: (spP0.x + spP2.x) / 2, y: spP0.y * 0.62 + spP2.y * 0.38 };
  const moverPorSpine = function(pt) {
    if (!rotTorsoSpine || !pt) return pt;
    return deformarPuntoCurva2HuesosPiro(pt.x, pt.y, spP0, spP1, spP2, spP0, 0, rotTorsoSpine, 88);
  };
  if (rotCueRigido !== 0) {
    ctx.translate(500, 880);
    ctx.rotate((rotCueRigido * Math.PI) / 180);
    ctx.translate(-500, -880);
  }

  if (typeof cfg._observeHyRootPiro === 'function') {
    const {a,b,c,d,e,f}=ctx.getTransform();
    cfg._observeHyRootPiro([a,b,c,d,e,f]);
  }
  let capasDibujadas = 0;
  const drawP = function(im) {
    if (im) { ctx.drawImage(im, 0, 0, 1000, 1600); capasDibujadas++; }
  };
  const drawR = function(im, pt, deg) {
    if (!im) return;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.drawImage(im, -pt.x, -pt.y, 1000, 1600);
    ctx.restore();
    capasDibujadas++;
  };

    const rotCadMap = (cfg.rotCadenas && typeof cfg.rotCadenas === 'object') ? cfg.rotCadenas : {};
  const tCad = Number(cfg.tCadena) || 0;
  const vidaCadOn = cfg.vidaCadenas !== false && tCad > 0;
  const dibujarCadenasExtraCapa = function(capaBuscada) {
    if (!cadenasExtra.length) return;
    cadenasExtra.forEach(function(cd, cIdx) {
      if ((cd.capa || 'tras') !== capaBuscada) return;
      const imC = imgs[cd.slot_key];
      if (!imC) return;
      const toPt = function(raw, dx, dy) {
        if (Array.isArray(raw) && raw.length >= 2) return { x: Number(raw[0]) || dx, y: Number(raw[1]) || dy };
        if (raw && typeof raw.x === 'number' && typeof raw.y === 'number') return { x: raw.x, y: raw.y };
        return { x: dx, y: dy };
      };
      const p0 = toPt(cd.p0, 500, 760), p1 = toPt(cd.p1, 500, 960), p2 = toPt(cd.p2, 500, 1180);
      const t0 = capaBuscada === 'cabeza' ? p0 : moverPorSpine(p0);
      const rc = rotCadMap[cd.id] || {};
      const ampV = vidaCadOn ? (Number(cd.vida_amp) || 8) : 0;
      const velV = Number(cd.vida_vel) || 1.7;
      const wave0 = ampV ? Math.sin(tCad * velV + cIdx * 1.15) * ampV : 0;
      const wave1 = ampV ? Math.sin(tCad * velV + cIdx * 1.15 - 0.9) * (ampV * 1.45) : 0;
      const ang0 = (Number(rc.base) || 0) + wave0 + (capaBuscada === 'cabeza' ? 0 : rotTorsoSpine);
      const ang1 = (Number(rc.punta) || 0) + wave1;
      const ajC = parsearAjustePiezaPiro(personaje, cd.slot_key);
      ctx.save();
      aplicarTransformAjuste(ctx, ajC, t0.x, t0.y);
      const L0 = Math.max(20, Math.hypot(p1.x - p0.x, p1.y - p0.y));
      const L1 = Math.max(20, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const halfWC = cd.caja ? Math.max(120, Math.round(Math.max(cd.caja.w, cd.caja.h) * 0.6)) : 220;
      if (usaMallaV2 && (Math.abs(ang0) >= 0.25 || Math.abs(ang1) >= 0.25)) {
        if (dibujarMalla2HuesosPiro(ctx, imC, (imC.src || cd.slot_key) + '|' + cd.id, p0, p1, p2, t0, ang0, ang1, { jointRad: Math.max(22, Math.min(68, Math.min(L0, L1) * 0.4)), halfW: halfWC, padTop: 110, padBot: 160 })) {
          capasDibujadas++;
        } else { drawR(imC, t0, ang0); }
      } else if (Math.abs(ang0) >= 0.25) {
        drawR(imC, t0, ang0);
      } else {
        drawP(imC);
      }
      ctx.restore();
      ordenCapasDiag.push('cadena_' + capaBuscada + ':' + cd.slot_key);
    });
  };
  const soloCapa = cfg.soloCapa || '';
  const dibBase = !soloCapa || soloCapa === 'base';
  const dibFrenteBr = !soloCapa || soloCapa === 'brazo_frente';
  const esVistaTrasera360 = (vistaIdSeg === 'espalda' || vistaIdSeg === 'espalda_3_4');
  if (tieneModulares) {
    const esOverlayDoble = (brazoDelKey === 'brazos_cruzados' || brazoDelKey === 'manos_cintura');
    if (dibBase) {
      if (!esVistaTrasera360) dibujarCadenasExtraCapa('tras');
    if (brazoTrasKey !== 'ninguno' && !esOverlayDoble && segRes.brazo_tras_sup.visibilidad !== 'oculto') {
          const ptHT = moverPorSpine(piv.hombro_trasero);
          const uBaseBTS = segRes.brazo_tras_sup.origen === 'reutilizado_autorizado';
          const uBaseBTA = segRes.brazo_tras_ant.origen === 'reutilizado_autorizado';
          const _mbPreTras = (brazoTrasKey === 'articulado' && tieneArtTras && usaMallaV2) ? leerDescriptoresManosBocaCompositorPiro(personaje, cfg) : { manos3x2: null };
          const _manoTrasSlotPre = (manoTrasKey === 'ninguno') ? '' : ((manoTrasKey && imgs[manoTrasKey]) ? manoTrasKey : ((personaje.mano_trasera_ref && imgs[personaje.mano_trasera_ref]) ? personaje.mano_trasera_ref : (imgs.mano_trasera ? 'mano_trasera' : (imgs.mano_tras_relajada ? 'mano_tras_relajada' : (imgs.mano_tras ? 'mano_tras' : 'mano_relajada')))));
          const _ptCTPre = uBaseBTS ? pivBase.codo_trasero : piv.codo_trasero;
          const _ptMTPre = uBaseBTA ? pivBase.mano_trasera : piv.mano_trasera;
          const _acTrasPreRes = (_mbPreTras.manos3x2 && modoManosEf !== 'rig_dedos' && _manoTrasSlotPre && imgs[_manoTrasSlotPre]) ? resolverAcopleManoMangaV142Piro({ descriptor: _mbPreTras.manos3x2, ptCodo: _ptCTPre, ptMuneca: _ptMTPre, slotMano: _manoTrasSlotPre, lado: 'trasero', slotAntebrazoActual: skBTA || '', shaManoActual: (piezas[_manoTrasSlotPre] && (piezas[_manoTrasSlotPre].sha256 || piezas[_manoTrasSlotPre].sha256_remoto)) || '', shaAntebrazoActual: (piezas[skBTA] && (piezas[skBTA].sha256 || piezas[skBTA].sha256_remoto)) || '', desvioCentroMunecaPx: (cfg && cfg.desvioCentroMunecaTrasPx !== undefined) ? cfg.desvioCentroMunecaTrasPx : ((cfg && cfg.desvioCentroMunecaPx !== undefined) ? cfg.desvioCentroMunecaPx : undefined) }) : null;
          const _acTrasPreOk = Boolean(_acTrasPreRes && _acTrasPreRes.ok === true);
          if (brazoTrasKey === 'articulado' && tieneArtTras && usaMallaV2 && !_acTrasPreOk) {
            const ajBTSupM = parsearAjustePiezaPiro(personaje, skBTS);
            const ajBTAntM = parsearAjustePiezaPiro(personaje, skBTA);
            const ptHTBM = uBaseBTS ? pivBase.hombro_trasero : piv.hombro_trasero;
            const ptCTBM = uBaseBTS ? pivBase.codo_trasero : piv.codo_trasero;
            const ptMTBM = uBaseBTA ? pivBase.mano_trasera : piv.mano_trasera;
            const codoWTM = (piezas[skBTA] && piezas[skBTA].codo_w_px) || (piezas[skBTS] && piezas[skBTS].codo_w_px) || 0;
            const bakeBT = _obtenerLimbUnificadoPiro(imBTS, imBTA, ptHTBM, ptCTBM, codoWTM, ajBTSupM, ajBTAntM, personaje.soldar_codos !== false);
          ctx.save();
          aplicarTransformAjuste(ctx, ajCapas.brazo, ptHT.x, ptHT.y);
                  const jRadBTM = Math.max(28, romCfgV3.joint_rad_codo || Math.max(30, (codoWTM || 52) * 0.72));
        if (bakeBT && dibujarMalla2HuesosPiro(ctx, bakeBT, bakeBT._bakeKey, ptHTBM, ptCTBM, ptMTBM, ptHT, rotBrazoTras + rotTorsoSpine, rotAntebrazoTras, { jointRad: jRadBTM, halfW: 185, padTop: 95, padBot: 130 })) {
            capasDibujadas += 2;
            const manoTrasSlotM = (manoTrasKey === 'ninguno') ? '' : ((manoTrasKey && imgs[manoTrasKey]) ? manoTrasKey : ((personaje.mano_trasera_ref && imgs[personaje.mano_trasera_ref]) ? personaje.mano_trasera_ref : (imgs.mano_trasera ? 'mano_trasera' : (imgs.mano_tras_relajada ? 'mano_tras_relajada' : (imgs.mano_tras ? 'mano_tras' : 'mano_relajada')))));
            const manoTrasImgM = imgs[manoTrasSlotM] || null;
        ordenCapasDiag.push('brazo_tras:malla');
        const ptWrTMBase = deformarPuntoCurva2HuesosPiro(ptMTBM.x, ptMTBM.y, ptHTBM, ptCTBM, ptMTBM, ptHT, rotBrazoTras + rotTorsoSpine, rotAntebrazoTras, Math.max(24, (codoWTM || 52) * 0.68));
        wrTrasResuelto = { x: ptWrTMBase.x, y: ptWrTMBase.y, rot: rotBrazoTras + rotTorsoSpine + rotAntebrazoTras + rotManoTras };
                        const usarRigTrasM = (manoTrasKey !== 'ninguno') && (modoManosEf === 'rig_dedos' || (modoManosEf === 'auto' && !manoTrasImgM));
                        if (usarRigTrasM) {
              manoTrasSlotEfDiag = 'rig:' + evalManoRigTras.poseId; manoTrasModoDiag = 'rig_dedos'; manoTrasDibujadaDiag = true;
              ordenCapasDiag.push('mano_tras:rig_' + evalManoRigTras.poseId + '(detras_torso)');
              ctx.save();
              ctx.translate(ptWrTMBase.x, ptWrTMBase.y);
              ctx.rotate(((rotBrazoTras + rotTorsoSpine + rotAntebrazoTras + rotManoTras) * Math.PI) / 180);
              if (estiloManoRig.dx || estiloManoRig.dy) ctx.translate(-estiloManoRig.dx, estiloManoRig.dy);
              if (estiloManoRig.rot) ctx.rotate((-estiloManoRig.rot * Math.PI) / 180);
              if (objsManoTrasFondo.length) {
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'trasera' });
                objsManoTrasFondo.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'frontal' });
              } else {
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'completa' });
              }
              ctx.restore();
              capasDibujadas++;
            } else if (manoTrasImgM) {
              manoTrasSlotEfDiag = manoTrasSlotM; manoTrasDibujadaDiag = true; manoTrasSustDiag = Boolean(manoTrasKey && manoTrasKey !== 'ninguno' && manoTrasSlotM !== manoTrasKey);
              ordenCapasDiag.push('mano_tras:' + manoTrasSlotM + '(detras_torso)');
              const esMTPropM = manoTrasSlotM === 'mano_trasera' || Boolean(piezas[manoTrasSlotM] && (piezas[manoTrasSlotM].lado === 'trasero' || piezas[manoTrasSlotM].es_mano_trasera));
              const pzMTM = piezas[manoTrasSlotM];
              const ajMTM = normalizarAjusteObjPiro((pzMTM && pzMTM.ajuste_tras) ? pzMTM.ajuste_tras : (esMTPropM ? (pzMTM && pzMTM.ajuste) : { flipX: true }));
              const ptWrTM = ptWrTMBase;
              ctx.save();
              ctx.translate(ptWrTM.x, ptWrTM.y);
              ctx.rotate(((rotBrazoTras + rotTorsoSpine + rotAntebrazoTras + rotManoTras) * Math.PI) / 180);
              aplicarTransformAjuste(ctx, ajMTM, 0, 0);
              if (esMTPropM) ctx.drawImage(manoTrasImgM, -ptMTBM.x, -ptMTBM.y, 1000, 1600);
              else ctx.drawImage(manoTrasImgM, -pivBase.mano_delantera.x, -pivBase.mano_delantera.y, 1000, 1600);
              ctx.restore();
              if (objsManoTrasFondo.length) { ctx.save(); ctx.translate(ptWrTM.x, ptWrTM.y); ctx.rotate(((rotBrazoTras + rotTorsoSpine + rotAntebrazoTras + rotManoTras) * Math.PI) / 180); objsManoTrasFondo.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); }); ctx.restore(); }
              capasDibujadas++;
            }
          }
          ctx.restore();
        } else if (brazoTrasKey === 'articulado' && tieneArtTras) {
            const ajBTSup = parsearAjustePiezaPiro(personaje, skBTS);
            const ajBTAnt = parsearAjustePiezaPiro(personaje, skBTA);
            ctx.save();
            aplicarTransformAjuste(ctx, ajCapas.brazo, ptHT.x, ptHT.y);
            ctx.translate(ptHT.x, ptHT.y);
            ctx.rotate((rotBrazoTras * Math.PI) / 180);
            const ptHTB = uBaseBTS ? pivBase.hombro_trasero : piv.hombro_trasero;
            const ptCTB = uBaseBTS ? pivBase.codo_trasero : piv.codo_trasero;
            const ptMTB = uBaseBTA ? pivBase.mano_trasera : piv.mano_trasera;
            if (imBTS) { ctx.save(); aplicarTransformAjuste(ctx, ajBTSup, 0, 0); ctx.drawImage(imBTS, -ptHTB.x, -ptHTB.y, 1000, 1600); ctx.restore(); capasDibujadas++; }
            if (imBTA) {
              const ptCT = piv.codo_trasero;
              const ptMT = piv.mano_trasera;
              const rHTR = (rotBrazoTras * Math.PI) / 180, rATR = ((rotBrazoTras + rotAntebrazoTras) * Math.PI) / 180;
              const cTxR = ptHT.x + (ptCTB.x - ptHTB.x) * Math.cos(rHTR) - (ptCTB.y - ptHTB.y) * Math.sin(rHTR), cTyR = ptHT.y + (ptCTB.x - ptHTB.x) * Math.sin(rHTR) + (ptCTB.y - ptHTB.y) * Math.cos(rHTR);
              wrTrasResuelto = { x: cTxR + (ptMTB.x - ptCTB.x) * Math.cos(rATR) - (ptMTB.y - ptCTB.y) * Math.sin(rATR), y: cTyR + (ptMTB.x - ptCTB.x) * Math.sin(rATR) + (ptMTB.y - ptCTB.y) * Math.cos(rATR), rot: rotBrazoTras + rotAntebrazoTras + rotManoTras };
              ctx.translate(ptCTB.x - ptHTB.x, ptCTB.y - ptHTB.y);
              ctx.rotate((rotAntebrazoTras * Math.PI) / 180);
              const imBTAnt = (personaje.soldar_codos !== false) ? obtenerPiezaSoldadaPiroV2(imBTA, ptCTB, (piezas[skBTA] && piezas[skBTA].codo_w_px) || (piezas[skBTS] && piezas[skBTS].codo_w_px) || 0) : imBTA;
            ctx.save(); aplicarTransformAjuste(ctx, ajBTAnt, 0, 0); ctx.drawImage(imBTAnt, -ptCTB.x, -ptCTB.y, 1000, 1600); ctx.restore();
          capasDibujadas++;
          const manoTrasSlot = (manoTrasKey === 'ninguno') ? '' : ((manoTrasKey && imgs[manoTrasKey]) ? manoTrasKey : ((personaje.mano_trasera_ref && imgs[personaje.mano_trasera_ref]) ? personaje.mano_trasera_ref : (imgs.mano_trasera ? 'mano_trasera' : (imgs.mano_tras_relajada ? 'mano_tras_relajada' : (imgs.mano_tras ? 'mano_tras' : 'mano_relajada')))));
          const manoTrasImg = imgs[manoTrasSlot] || null;
          ordenCapasDiag.push('brazo_tras:articulado');
                      const usarRigTrasH = (manoTrasKey !== 'ninguno') && (modoManosEf === 'rig_dedos' || (modoManosEf === 'auto' && !manoTrasImg));
                        if (usarRigTrasH) {
              manoTrasSlotEfDiag = 'rig:' + evalManoRigTras.poseId; manoTrasModoDiag = 'rig_dedos'; manoTrasDibujadaDiag = true;
              ordenCapasDiag.push('mano_tras:rig_' + evalManoRigTras.poseId + '(detras_torso)');
              ctx.translate(ptMTB.x - ptCTB.x, ptMTB.y - ptCTB.y);
              ctx.rotate((rotManoTras * Math.PI) / 180);
              if (estiloManoRig.dx || estiloManoRig.dy) ctx.translate(-estiloManoRig.dx, estiloManoRig.dy);
              if (estiloManoRig.rot) ctx.rotate((-estiloManoRig.rot * Math.PI) / 180);
              if (objsManoTrasFondo.length) {
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'trasera' });
                objsManoTrasFondo.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'frontal' });
              } else {
                dibujarManoRigPiro(ctx, { lado: 'trasero', estilo: estiloManoRig, pose: evalManoRigTras, pasada: 'completa' });
              }
              capasDibujadas++;
            } else if (manoTrasImg) {
              manoTrasSlotEfDiag = manoTrasSlot; manoTrasDibujadaDiag = true; manoTrasSustDiag = Boolean(manoTrasKey && manoTrasKey !== 'ninguno' && manoTrasSlot !== manoTrasKey);
              ordenCapasDiag.push('mano_tras:' + manoTrasSlot + '(detras_torso)');
              const esManoTrasPropia = manoTrasSlot === 'mano_trasera' || Boolean(piezas[manoTrasSlot] && (piezas[manoTrasSlot].lado === 'trasero' || piezas[manoTrasSlot].es_mano_trasera));
              const pzMT = piezas[manoTrasSlot];
              const rawAjMT = (pzMT && pzMT.ajuste_tras) ? pzMT.ajuste_tras : (esManoTrasPropia ? (pzMT && pzMT.ajuste) : { flipX: true });
              const ajMT = normalizarAjusteObjPiro(rawAjMT);
              const _mbDescTras = leerDescriptoresManosBocaCompositorPiro(personaje, cfg);
              const _acTrasV142 = _mbDescTras.manos3x2 ? resolverAcopleManoMangaV142Piro({ descriptor: _mbDescTras.manos3x2, ptCodo: ptCTB, ptMuneca: ptMTB, slotMano: manoTrasSlot, lado: 'trasero', slotAntebrazoActual: skBTA || '', shaManoActual: (piezas[manoTrasSlot] && (piezas[manoTrasSlot].sha256 || piezas[manoTrasSlot].sha256_remoto)) || '', shaAntebrazoActual: (piezas[skBTA] && (piezas[skBTA].sha256 || piezas[skBTA].sha256_remoto)) || '', desvioCentroMunecaPx: (cfg && cfg.desvioCentroMunecaTrasPx !== undefined) ? cfg.desvioCentroMunecaTrasPx : ((cfg && cfg.desvioCentroMunecaPx !== undefined) ? cfg.desvioCentroMunecaPx : undefined) }) : null;
              ctx.translate(ptMTB.x - ptCTB.x, ptMTB.y - ptCTB.y);
              ctx.rotate((rotManoTras * Math.PI) / 180);
              if (objsManoTrasFondo.length) objsManoTrasFondo.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
              ctx.save();
              if (_acTrasV142 && _acTrasV142.ok === true) {
                ctx.rotate((-rotManoTras * Math.PI) / 180);
                ctx.translate(_acTrasV142.offsetManoEnMangaPx.x, _acTrasV142.offsetManoEnMangaPx.y);
                ctx.rotate((rotManoTras * Math.PI) / 180);
              }
              aplicarTransformAjuste(ctx, ajMT, 0, 0);
              if (esManoTrasPropia) ctx.drawImage(manoTrasImg, -ptMTB.x, -ptMTB.y, 1000, 1600);
              else ctx.drawImage(manoTrasImg, -pivBase.mano_delantera.x, -pivBase.mano_delantera.y, 1000, 1600);
              ctx.restore();
              if (_acTrasV142 && _acTrasV142.ok === true && imBTAnt) {
                ctx.save();
                ctx.rotate((-rotManoTras * Math.PI) / 180);
                ctx.translate(-(ptMTB.x - ptCTB.x), -(ptMTB.y - ptCTB.y));
                sobreponerPunoMangaSobreMunecaV142Piro(ctx, imBTAnt, ptCTB, ptMTB, _acTrasV142, aplicarTransformAjuste, ajBTAnt);
                ctx.restore();
                ordenCapasDiag.push('puno_manga_tras:v142');
              }
              capasDibujadas++;
            }
        }
        ctx.restore();
      } else {
        const btKey = imgs[brazoTrasKey] ? brazoTrasKey : 'brazo_trasero_reposo', btImg = imgs[btKey] || null;
        const ajBTTot = combinarAjustesPiro(ajCapas.brazo, parsearAjustePiezaPiro(personaje, btKey));
        const mtKeyEnt = (manoTrasKey && manoTrasKey !== 'ninguno' && imgs[manoTrasKey]) ? manoTrasKey : '';
        const mtImgEnt = (mtKeyEnt && (!btImg || cfg.forzarManoTrasSuelta)) ? imgs[mtKeyEnt] : null;
                  if (btImg) {
            ordenCapasDiag.push('brazo_tras:' + btKey);
            if (!mtImgEnt && (modoManosEf === 'rig_dedos' || (manoTrasKey && manoTrasKey !== 'ninguno'))) {
              manoTrasSlotEfDiag = 'fija_en_' + btKey; manoTrasModoDiag = 'brazo_entero'; manoTrasSustDiag = true; manoTrasDibujadaDiag = true;
            }
          }
        if (btImg || mtImgEnt) {
          const ptHTB2 = pivBase.hombro_trasero, ptMTB2 = pivBase.mano_trasera;
        const rHT2 = (rotBrazoTras * Math.PI) / 180;
        wrTrasResuelto = (usaMallaV2 && (Math.abs(rotAntebrazoTras) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) ? (function() { const pW2 = deformarPuntoCurva2HuesosPiro(ptMTB2.x, ptMTB2.y, ptHTB2, pivBase.codo_trasero, ptMTB2, ptHT, rotBrazoTras + rotTorsoSpine, rotAntebrazoTras, 34); return { x: pW2.x, y: pW2.y, rot: rotBrazoTras + rotTorsoSpine + rotAntebrazoTras + rotManoTras }; })() : { x: ptHT.x + (ptMTB2.x - ptHTB2.x) * Math.cos(rHT2) - (ptMTB2.y - ptHTB2.y) * Math.sin(rHT2), y: ptHT.y + (ptMTB2.x - ptHTB2.x) * Math.sin(rHT2) + (ptMTB2.y - ptHTB2.y) * Math.cos(rHT2), rot: rotBrazoTras + rotManoTras };
          ctx.save(); aplicarTransformAjuste(ctx, ajBTTot, ptHT.x, ptHT.y); ctx.translate(ptHT.x, ptHT.y); ctx.rotate((rotBrazoTras * Math.PI) / 180);
          if (btImg) { if (usaMallaV2 && (Math.abs(rotAntebrazoTras) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) { ctx.save(); ctx.rotate((-rotBrazoTras * Math.PI) / 180); ctx.translate(-ptHT.x, -ptHT.y); dibujarMalla2HuesosPiro(ctx, btImg, btImg.src || btKey, ptHTB2, pivBase.codo_trasero, ptMTB2, ptHT, rotBrazoTras + rotTorsoSpine, rotAntebrazoTras, { jointRad: 34, halfW: 185, padTop: 95, padBot: 165 }); ctx.restore(); } else { ctx.drawImage(btImg, -ptHTB2.x, -ptHTB2.y, 1000, 1600); } capasDibujadas++; }
          if (mtImgEnt) {
            manoTrasSlotEfDiag = mtKeyEnt; manoTrasDibujadaDiag = true;
            ordenCapasDiag.push('mano_tras:' + mtKeyEnt + '(detras_torso)');
                        const pzMT2 = piezas[mtKeyEnt], esMT2P = mtKeyEnt === 'mano_trasera' || Boolean(pzMT2 && (pzMT2.lado === 'trasero' || pzMT2.es_mano_trasera));
            const ajMT2 = normalizarAjusteObjPiro((pzMT2 && pzMT2.ajuste_tras) ? pzMT2.ajuste_tras : (esMT2P ? (pzMT2 && pzMT2.ajuste) : { flipX: true }));
            if (usaMallaV2 && (Math.abs(rotAntebrazoTras) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) { ctx.rotate((-rotBrazoTras * Math.PI) / 180); ctx.translate(wrTrasResuelto.x - ptHT.x, wrTrasResuelto.y - ptHT.y); ctx.rotate(((rotBrazoTras + rotTorsoSpine + rotAntebrazoTras) * Math.PI) / 180); } else { ctx.translate(ptMTB2.x - ptHTB2.x, ptMTB2.y - ptHTB2.y); }
            ctx.rotate((rotManoTras * Math.PI) / 180); ctx.save(); aplicarTransformAjuste(ctx, ajMT2, 0, 0);
                        ctx.drawImage(mtImgEnt, esMT2P ? -ptMTB2.x : -pivBase.mano_delantera.x, esMT2P ? -ptMTB2.y : -pivBase.mano_delantera.y, 1000, 1600); ctx.restore(); capasDibujadas++;
          }
          ctx.restore();
        }
      }
    }

        const usarPiernasArt = Boolean(piernas && cuerpoKey !== 'cuerpo_sentado' && cfg.modoPiernas !== 'fijas' && (tienePiernasArtDel || tienePiernasArtTras));
      const dibujarCadenaPierna = function(esDel) {
        const supK = esDel ? skPDS : skPTS;
        const infK = esDel ? skPDI : skPTI;
        const imSup = esDel ? imPDS : imPTS, imInf = esDel ? imPDI : imPTI;
      if (!imSup && !imInf) return;
      const ptCad = esDel ? piv.cadera_delantera : piv.cadera_trasera;
      const ptRod = esDel ? piv.rodilla_delantera : piv.rodilla_trasera;
      const rMus = esDel ? rotMusloDelDraw : rotMusloTrasDraw;
      const rRod = esDel ? rotRodillaDelDraw : rotRodillaTrasDraw;
      const ajSup = parsearAjustePiezaPiro(personaje, supK);
      const ajInf = parsearAjustePiezaPiro(personaje, infK);
      ctx.save();
      aplicarTransformAjuste(ctx, ajCapas.pierna, ptCad.x, ptCad.y); const liftLeg = esDel ? (contactoSueloDiag.liftDel || 0) : (contactoSueloDiag.liftTras || 0); if (liftLeg > 0.5) { const syLift = Math.max(0.86, 1 - (liftLeg / 420)); ctx.translate(ptCad.x, ptCad.y - liftLeg * 0.25); ctx.scale(1, syLift); ctx.translate(-ptCad.x, -ptCad.y); }
      ctx.translate(ptCad.x, ptCad.y);
      ctx.rotate((rMus * Math.PI) / 180);
      const ptCadB = ptCad, ptRodB = ptRod;
      const ptTobB = esDel ? piv.tobillo_delantero : piv.tobillo_trasero;
      const codoWL = (piezas[infK] && piezas[infK].codo_w_px) || (piezas[supK] && piezas[supK].codo_w_px) || 0;
      const sv16Act = (contactoSueloDiag && contactoSueloDiag.sueloV16 && contactoSueloDiag.sueloV16.ok === true) ? contactoSueloDiag.sueloV16 : null;
      const rotTobV16 = sv16Act ? (esDel ? sv16Act.rotTobilloDelCompDeg : sv16Act.rotTobilloTrasCompDeg) : 0;
      const usarTobilloV16 = Boolean(sv16Act && Math.abs(rotTobV16) >= 0.25);
      if (usaMallaV2 && !usarTobilloV16 && imSup && imInf) {
        const bakeLeg = _obtenerLimbUnificadoPiro(imSup, imInf, ptCadB, ptRodB, codoWL, ajSup, ajInf, personaje.soldar_codos !== false);
        if (bakeLeg) {
          ctx.rotate((-rMus * Math.PI) / 180); ctx.translate(-ptCad.x, -ptCad.y);
                  const jRadLeg = Math.max(20, romCfgV3.joint_rad_rodilla || Math.max(28, (codoWL || 60) * 0.65));
        dibujarMalla2HuesosPiro(ctx, bakeLeg, bakeLeg._bakeKey, ptCadB, ptRodB, ptTobB, ptCad, rMus, rRod, { jointRad: jRadLeg, halfW: 165, padTop: 110, padBot: 165 });
          capasDibujadas += 2; ctx.restore(); return;
        }
      }
      if (imSup) { ctx.save(); aplicarTransformAjuste(ctx, ajSup, 0, 0); ctx.drawImage(imSup, -ptCadB.x, -ptCadB.y, 1000, 1600); ctx.restore(); capasDibujadas++; }
      if (imInf) {
        ctx.translate(ptRodB.x - ptCadB.x, ptRodB.y - ptCadB.y);
        ctx.rotate((rRod * Math.PI) / 180);
        const imInfW = (personaje.soldar_codos !== false) ? obtenerPiezaSoldadaPiroV2(imInf, ptRodB, (piezas[infK] && piezas[infK].codo_w_px) || (piezas[supK] && piezas[supK].codo_w_px) || 0) : imInf;
        if (usarTobilloV16) { dibujarPiernaInfConTobilloV16Piro(ctx, imInfW, ptRodB, ptTobB, rotTobV16, aplicarTransformAjuste, ajInf); capasDibujadas++; }
        else { ctx.save(); aplicarTransformAjuste(ctx, ajInf, 0, 0); ctx.drawImage(imInfW, -ptRodB.x, -ptRodB.y, 1000, 1600); ctx.restore(); capasDibujadas++; }
      }
      ctx.restore();
    };
        const torsoKey = resolverTorsoArtPiro(personaje, cuerpoKey, ang360, esEstrictoV3);
  let torsoImg = usarPiernasArt ? (imgs[torsoKey] || (esEstrictoV3 ? null : (imgs.torso_base || null))) : null;
  const ajCuerpoTot = combinarAjustesPiro(ajCapas.cuerpo, parsearAjustePiezaPiro(personaje, torsoImg ? torsoKey : cuerpoKey));
  if (usarPiernasArt) {
    const _enActCaminarCad = Boolean(cfg && (String(cfg.actuacionActiva || '').trim().toLowerCase() === 'caminar' || String(cfg.actuacion || '').trim().toLowerCase() === 'caminar'));
    const _enCamOGiroCad = Boolean(_enActCaminarCad || (contactoSueloDiag && (contactoSueloDiag.caminataDiag || contactoSueloDiag.enVentanaGiro)));
    let _solCadV12 = null, _imPelvisV12 = null, _puedeDibujarPelvisV12 = false;
    if (_descCaderaV12Pre && !_enCamOGiroCad) {
      const _trasOclCad = segRes.pierna_tras_sup.visibilidad === 'oculto';
      const _hasDesbCfg = Boolean(cfg && Object.prototype.hasOwnProperty.call(cfg, 'desbordeTorsoMedidoPx'));
      const _slotTorsoCadEf = (imgs[torsoKey] || (piezas && piezas[torsoKey] && (piezas[torsoKey].url || piezas[torsoKey].idbUrl)))
        ? torsoKey
        : (!esEstrictoV3 && (imgs.torso_base || (piezas && piezas.torso_base && (piezas.torso_base.url || piezas.torso_base.idbUrl))) ? 'torso_base' : '');
      const _pzPelvCadEf = (_descCaderaV12Pre.piezaPelvisKey && piezas) ? piezas[_descCaderaV12Pre.piezaPelvisKey] : null;
      const _pzTorsoCadEf = (_slotTorsoCadEf && piezas) ? piezas[_slotTorsoCadEf] : null;
      const _leerIdbCadFn = (GeokatuDB && GeokatuDB.PirobonianosService && typeof GeokatuDB.PirobonianosService.leerActivoLocalPiro === 'function') ? function(u) { return GeokatuDB.PirobonianosService.leerActivoLocalPiro(u); } : null;
      const _hashAbCadFn = (GeokatuDB && GeokatuDB.PirobonianosService && typeof GeokatuDB.PirobonianosService.obtenerHashSha256Blob === 'function') ? function(ab) { return GeokatuDB.PirobonianosService.obtenerHashSha256Blob(ab); } : null;
      const _usaShaPelvCfg = Boolean(cfg && typeof cfg.shaPelvisActual === 'string');
      const _usaShaTorsoCfg = Boolean(cfg && typeof cfg.shaTorsoActual === 'string');

      let _shaPelvActCad = '';
      if (_usaShaPelvCfg) {
        _shaPelvActCad = cfg.shaPelvisActual;
        _imPelvisV12 = (cfg && cfg.imPelvisV12) || imgs[_descCaderaV12Pre.piezaPelvisKey] || null;
      } else if (_descCaderaV12Pre.shaPelvis) {
        if (cfg && cfg.imPelvisV12) {
          _shaPelvActCad = '';
          _imPelvisV12 = null;
        } else {
          const _rPelvVerCad = await cargarSpriteVerificadoCaderaV12Piro(_pzPelvCadEf, {
            leerActivoLocalFn: _leerIdbCadFn,
            calcularShaAbFn: _hashAbCadFn,
            shaEsperado: _descCaderaV12Pre.shaPelvis
          });
          _shaPelvActCad = (_rPelvVerCad && _rPelvVerCad.ok) ? _rPelvVerCad.sha256 : '';
          _imPelvisV12 = (_rPelvVerCad && _rPelvVerCad.ok && _rPelvVerCad.coincideEsperado && _rPelvVerCad.img) ? _rPelvVerCad.img : null;
        }
      } else {
        _imPelvisV12 = (cfg && cfg.imPelvisV12) || imgs[_descCaderaV12Pre.piezaPelvisKey] || null;
      }

      let _shaTorsoActCad = '';
      let _imTorsoVerCad = null;
      if (_usaShaTorsoCfg) {
        _shaTorsoActCad = cfg.shaTorsoActual;
      } else if (_descCaderaV12Pre.shaTorso) {
        const _rTorVerCad = await cargarSpriteVerificadoCaderaV12Piro(_pzTorsoCadEf, {
          leerActivoLocalFn: _leerIdbCadFn,
          calcularShaAbFn: _hashAbCadFn,
          shaEsperado: _descCaderaV12Pre.shaTorso
        });
        _shaTorsoActCad = (_rTorVerCad && _rTorVerCad.ok) ? _rTorVerCad.sha256 : '';
        _imTorsoVerCad = (_rTorVerCad && _rTorVerCad.ok && _rTorVerCad.coincideEsperado && _rTorVerCad.img) ? _rTorVerCad.img : null;
      }

      const _slotTorsoActCad = (cfg && typeof cfg.slotTorsoActual === 'string') ? cfg.slotTorsoActual : _slotTorsoCadEf;
      _solCadV12 = resolverAcopleCaderaPelvisV12Piro({
        descriptor: _descCaderaV12Pre,
        ptCaderaDel: piv.cadera_delantera,
        ptCaderaTras: _trasOclCad ? null : piv.cadera_trasera,
        caderaTrasOcluida: _trasOclCad,
        ptPelvis: piv.pelvis || null,
        rMusloDel: rotMusloDelDraw,
        rMusloTras: _trasOclCad ? 0 : rotMusloTrasDraw,
        rotTorsoDeg: rotTorsoSpine,
        desbordeTorsoMedidoPx: _hasDesbCfg ? cfg.desbordeTorsoMedidoPx : undefined,
        shaPelvisActual: _shaPelvActCad,
        shaTorsoActual: _shaTorsoActCad,
        slotTorsoActual: _slotTorsoActCad
      });
      const _torsoVerOkCad = (!_descCaderaV12Pre.shaTorso || _usaShaTorsoCfg) ? true : Boolean(_imTorsoVerCad);
      if (_solCadV12 && _solCadV12.ok === true && _imPelvisV12 && _torsoVerOkCad) {
        _puedeDibujarPelvisV12 = true;
        if (_imTorsoVerCad) torsoImg = _imTorsoVerCad;
      } else if (_solCadV12 && _solCadV12.ok === true && !_imPelvisV12) {
        _caderaV12Diag = Object.assign({}, _solCadV12, { ok: false, dibujado: false, motivo: 'FALTA_SPRITE_PELVIS_PANTALON' });
      } else if (_solCadV12 && _solCadV12.ok === true && !_torsoVerOkCad) {
        _caderaV12Diag = Object.assign({}, _solCadV12, { ok: false, dibujado: false, motivo: 'FALTA_SPRITE_TORSO' });
      } else if (_solCadV12) {
        _caderaV12Diag = Object.assign({ dibujado: false }, _solCadV12);
      }
    }
            if (!_puedeDibujarPelvisV12 && torsoImg && cuerpoImg) {
      const cxPelv = (piv.cadera_delantera.x + piv.cadera_trasera.x) / 2;
      const cyPelv = (piv.cadera_delantera.y + piv.cadera_trasera.y) / 2;
      const hipSpan = Math.abs(piv.cadera_trasera.x - piv.cadera_delantera.x);
      const flex = Math.max(Math.abs(rotRodillaDel), Math.abs(rotRodillaTras));
      const deep = Math.max(0, Math.min(1, (flex - 45) / 30));
      const rxPelv = Math.max(26, Math.min(115, (romCfgV3.pelvis_rx || Math.min(68, hipSpan * 0.66)) * (1 + 0.12 * deep)));
      const ryPelv = Math.max(22, Math.min(52 - 16 * deep, romCfgV3.pelvis_ry || Math.min(42, hipSpan * 0.52)));
      ctx.save();
      aplicarTransformAjuste(ctx, ajCuerpoTot, 500, piv.cadera_delantera.y);
      ctx.beginPath();
      ctx.ellipse(cxPelv, cyPelv + (romCfgV3.pelvis_dy ?? -2) - 8 * deep, rxPelv, ryPelv, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(cuerpoImg, 0, 0, 1000, 1600);
      ctx.restore();
    }
    if (segRes.pierna_tras_sup.visibilidad !== 'oculto') {
          if (tienePiernasArtTras) dibujarCadenaPierna(false);
          else drawP(imgs[piernaTrasKey] || imgs.pierna_trasera);
        }
        if (_puedeDibujarPelvisV12) {
          const _ajPelvV12 = combinarAjustesPiro(ajCuerpoTot, parsearAjustePiezaPiro(personaje, _solCadV12.piezaPelvisKey));
          const _rPelvV12 = dibujarPelvisPantalonV12Piro(ctx, _imPelvisV12, _solCadV12, { aplicarAjFn: aplicarTransformAjuste, ajPelvis: _ajPelvV12 });
          _caderaV12Diag = Object.assign({}, _solCadV12, _rPelvV12);
          if (_rPelvV12 && _rPelvV12.dibujado) { capasDibujadas++; ordenCapasDiag.push('pelvis_v12:' + _solCadV12.piezaPelvisKey); }
        }
        if (tienePiernasArtDel) dibujarCadenaPierna(true);
        else drawP(imgs[piernaDelKey] || imgs.pierna_delantera);
      } else if (piernas && cuerpoKey !== 'cuerpo_sentado') {
        if (segRes.pierna_tras_sup.visibilidad !== 'oculto') drawP(imgs[piernaTrasKey] || imgs.pierna_trasera);
        drawP(imgs[piernaDelKey] || imgs.pierna_delantera);
      }
      if (torsoImg) ordenCapasDiag.push('torso:' + torsoKey); else if (cuerpoImg) ordenCapasDiag.push('cuerpo:' + cuerpoEfectivoDiag);
    /* ajAccTot promovido al ambito comun de dibujarMarionetaPiro */
    if (torsoImg) {
      ctx.save(); aplicarTransformAjuste(ctx, ajCuerpoTot, 500, piv.cadera_delantera.y); if (rotTorsoSpine !== 0 && dibujarMalla2HuesosPiro(ctx, torsoImg, torsoImg.src || torsoKey, spP0, spP1, spP2, spP0, 0, rotTorsoSpine, { jointRad: 88, halfW: 340, padTop: 220, padBot: 160, cols: 10 })) { capasDibujadas++; } else { drawP(torsoImg); } ctx.restore();
    } else if (cuerpoImg) {
      ctx.save();
      aplicarTransformAjuste(ctx, ajCuerpoTot, 500, 1480);
      if (usarPiernasArt) { ctx.beginPath(); ctx.rect(0, 0, 1000, Math.max(760, Math.min(1150, piv.cadera_delantera.y + 42))); ctx.clip(); }
        if (rotTorsoSpine !== 0 && dibujarMalla2HuesosPiro(ctx, cuerpoImg, cuerpoImg.src || cuerpoKey, spP0, spP1, spP2, spP0, 0, rotTorsoSpine, { jointRad: 88, halfW: 360, padTop: 640, padBot: 160, cols: 10 })) { capasDibujadas++; } else {
      drawP(cuerpoImg); }
      ctx.restore();
    } else if (imgs.maestro_cuerpo && cfg.modoLienzoCompleto) {
      ctx.save(); ctx.globalAlpha = 0.42; drawP(imgs.maestro_cuerpo); ctx.restore();
    }
    if (objsBolsillo.length) {
        objsBolsillo.forEach(function(ob) {
          const ptB = moverPorSpine({ x: (Number(ob.x) || 520) + (Number(ob.dx) || 0), y: (Number(ob.y) || 860) + (Number(ob.dy) || 0) });
          ctx.save();
          if (ob.mascara) { ctx.beginPath(); ctx.rect(ob.mascara.x, ob.mascara.y, ob.mascara.w, ob.mascara.h); ctx.clip(); }
          ctx.translate(ptB.x, ptB.y);
          ctx.rotate((((Number(ob.rot) || 0) + rotTorsoSpine) * Math.PI) / 180);
          capasDibujadas += dibujarObjetoEnLocalPiro(ctx, Object.assign({}, ob, { dx: 0, dy: 0, rot: 0, contactoGrip: null }));
          ctx.restore();
          if (ob.mascaraImg) { ctx.save(); ctx.drawImage(ob.mascaraImg, 0, 0, 1000, 1600); ctx.restore(); capasDibujadas++; }
        });
      }
      if (objsManoTrasFrente.length && wrTrasResuelto) {
        objsManoTrasFrente.forEach(function(ob) {
          ctx.save();
          if (ob.mascara) { ctx.beginPath(); ctx.rect(ob.mascara.x, ob.mascara.y, ob.mascara.w, ob.mascara.h); ctx.clip(); }
          ctx.translate(wrTrasResuelto.x, wrTrasResuelto.y);
          ctx.rotate((wrTrasResuelto.rot * Math.PI) / 180);
          capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob);
          ctx.restore();
          if (ob.mascaraImg) { ctx.save(); ctx.drawImage(ob.mascaraImg, 0, 0, 1000, 1600); ctx.restore(); capasDibujadas++; }
        });
      }
      if (accZona === 'torso' && imgs[accKey]) {
      ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, 500, 680); drawP(imgs[accKey]); ctx.restore();
    }

        if (esVistaTrasera360) dibujarCadenasExtraCapa('tras'); const moldeCab = moldes[cabezaKey] || null;
    const ptCuelloBase = (moldeCab && moldeCab.cuello && typeof moldeCab.cuello.x === 'number') ? moldeCab.cuello : piv.cuello;
      const ptCuello = moverPorSpine(ptCuelloBase);
      if (cuelloImg) {
        const ajCuelloPz = parsearAjustePiezaPiro(personaje, imgs[cuelloCandKey] ? cuelloCandKey : 'cuello');
        ctx.save();
        aplicarTransformAjuste(ctx, ajCuelloPz, ptCuello.x, ptCuello.y);
        ctx.translate(ptCuello.x, ptCuello.y);
        ctx.rotate((((rotCab * 0.35) + rotTorsoSpine) * Math.PI) / 180);
        ctx.translate(-ptCuelloBase.x, -ptCuelloBase.y);
        drawP(cuelloImg);
        ctx.restore();
      }
    const zOjosC = moldeCab && moldeCab.zonas && moldeCab.zonas.ojos && moldeCab.zonas.ojos.caja;
    const zBocaC = moldeCab && moldeCab.zonas && moldeCab.zonas.boca && moldeCab.zonas.boca.caja;
    const ptOjos = zOjosC ? { x: zOjosC.x + zOjosC.w / 2, y: zOjosC.y + zOjosC.h / 2 } : { x: 500, y: 350 };
    const ptCejas = zOjosC ? { x: zOjosC.x + zOjosC.w / 2, y: zOjosC.y - 12 } : { x: 500, y: 315 };
    const ptBoca = zBocaC ? { x: zBocaC.x + zBocaC.w / 2, y: zBocaC.y + zBocaC.h / 2 } : { x: 500, y: 430 };
    const drawFacialEnCab = function(im, tf, aj, ptRef) {
      if (!im) return;
      ctx.save();
      if (aj && ptRef) aplicarTransformAjuste(ctx, aj, ptRef.x, ptRef.y);
      if (tf) { ctx.translate(tf.cxDst, tf.cyDst); ctx.scale(tf.scale, tf.scale); ctx.drawImage(im, -tf.cxSrc, -tf.cySrc, 1000, 1600); }
      else { ctx.drawImage(im, 0, 0, 1000, 1600); }
      ctx.restore();
      capasDibujadas++;
    };
        const ajCabTot = combinarAjustesPiro(ajCapas.cabeza, parsearAjustePiezaPiro(personaje, cabezaKey));
    const ajOjosTot = combinarAjustesPiro(ajCapas.ojos, parsearAjustePiezaPiro(personaje, resOjos.key));
    const ajCejBase = combinarAjustesPiro(ajCapas.cejas, parsearAjustePiezaPiro(personaje, resCejas.key));
      const pvVistaBoca = normalizarPerfilVocalV3(personaje).calibracion_vistas[obtenerPerspectivaCabeza(cabezaKey)];
  const ajBocaTot = combinarAjustesPiro(combinarAjustesPiro(ajCapas.boca, parsearAjustePiezaPiro(personaje, resBoca.key)), pvVistaBoca ? { dx: pvVistaBoca.dx, dy: pvVistaBoca.dy, sc: pvVistaBoca.escala_boca } : null);
    ctx.save();
    aplicarTransformAjuste(ctx, ajCabTot, ptCuello.x, ptCuello.y);
    ctx.translate(ptCuello.x, ptCuello.y);
    ctx.rotate(((rotCab + rotTorsoSpine) * Math.PI) / 180);
    ctx.translate(-ptCuelloBase.x, -ptCuelloBase.y);
    const pzBocaObj = (resBoca && resBoca.key && piezas[resBoca.key]) ? piezas[resBoca.key] : null;
        const p25Fac = (!cfg.hocicoIdentidad && personaje && personaje.paralaje_25d !== false && !ocultarCara360) ? calcularParalajeFacial25DPiro(rotCab, cfg.miradaVec, cabezaKey, Number(cfg.ampHabla) || 0, esModoBocaHocicoPiro(personaje, pzBocaObj)) : null;
        if (p25Fac) {
          ctx.translate(ptOjos.x, ptOjos.y);
          ctx.transform(p25Fac.cabScX, 0, p25Fac.cabSkewX, p25Fac.cabScY, 0, 0);
          ctx.translate(-ptOjos.x, -ptOjos.y);
        }
        const usarHocicoCab = (!ocultarCara360 && Boolean(bocaImg) && esModoBocaHocicoPiro(personaje, pzBocaObj));
        const zhCab = usarHocicoCab ? obtenerZonasHocicoMoldePiro(moldeCab) : null;
  const esBocaAlineadaHoc = Boolean(usarHocicoCab && pzBocaObj && (pzBocaObj.es_hocico || pzBocaObj.alineado_1a1 || pzBocaObj.por_revisar || pzBocaObj.origen_agente || pzBocaObj.lote_id));
  const baseDropJ = (usarHocicoCab && !esBocaAlineadaHoc && zhCab && zhCab.mascara) ? calcularDropMandibulaVisema(resBoca.key) : 0;
  const diagHoc = usarHocicoCab ? { estado: 'pendiente', mensaje: '', cabezaKey: cabezaKey, bocaKey: resBoca.key, esAlineada: esBocaAlineadaHoc } : null;
        const ampJ = Math.max(0, Math.min(1, Number(cfg.ampHabla) || 0));
        const dropJawPx = baseDropJ > 0 ? Math.round(ampJ > 0.05 ? (baseDropJ * 0.65 + ampJ * 10) : baseDropJ) : 0;
        if (cabezaImg) {
    ctx.save();
    if (p25Fac) ctx.translate(p25Fac.dxCab, p25Fac.dyCab);
    if (cfg.soloCabezaDiag) { ctx.drawImage(cabezaImg, 0, 0, 1000, 1600); capasDibujadas++; }
    else { const mascMandK = cabezaKey === 'cabeza_frente' ? 'mascara_mandibula_frente' : (cabezaKey === 'cabeza_perfil' ? 'mascara_mandibula_perfil' : 'mascara_mandibula'); const mascMandImg = imgs[mascMandK] || imgs.mascara_mandibula || (zhCab && zhCab.mascaraUrl ? await cargarImagenPiro(zhCab.mascaraUrl, { strictCors: Boolean(cfg.modoExportacion) }) : null); capasDibujadas += dibujarCabezaConMandibulaPiro(ctx, cabezaImg, bocaImg, pzBocaObj, resBoca.key, zBocaC, cabezaKey, resBoca.transform, ajBocaTot, ptBoca, drawFacialEnCab, usarHocicoCab, moldeCab, diagHoc, mascMandImg); }
    ctx.restore();
  }
  _ultimoDiagHocicoPiro = diagHoc;
      if (cabezaImg) ordenCapasDiag.push('cabeza:' + cabezaEfectivaDiag);
      if (!cfg.soloCabezaDiag && ojosImg) ordenCapasDiag.push('ojos:' + resOjos.key);
      if (!cfg.soloCabezaDiag && bocaImg) ordenCapasDiag.push('boca:' + resBoca.key);
    const ajOjos25 = p25Fac ? Object.assign({}, ajOjosTot, { dx: ajOjosTot.dx + p25Fac.dxOjos, dy: ajOjosTot.dy + p25Fac.dyOjos }) : ajOjosTot;
        if (!cfg.soloCabezaDiag) drawFacialEnCab(ojosImg, resOjos.transform, ajOjos25, ptOjos);
    if (!cfg.soloCabezaDiag && !ocultarCara360 && resOjos.key && resOjos.key.indexOf('cerrad') < 0 && piezas[resOjos.key] && piezas[resOjos.key].pupila_dinamica) {
      dibujarPupilasDinamicasPiro(ctx, piezas[resOjos.key], cfg.miradaVec || null, resOjos.transform, personaje, ajOjos25, ptOjos);
    }
    if (cejasImg && !cfg.soloCabezaDiag) {
      const cOffY = Number(cfg.cejasOffsetY) || 0;
      const ajCej = Object.assign({}, ajCejBase, { dx: ajCejBase.dx + (p25Fac ? p25Fac.dxCejas : 0), dy: ajCejBase.dy + cOffY + (p25Fac ? p25Fac.dyCejas : 0) });
      drawFacialEnCab(cejasImg, resCejas.transform, ajCej, ptCejas);
    }
    const ajBocaBaseEf = (cfg.hocicoIdentidad && usarHocicoCab) ? normalizarAjusteObjPiro(null) : ajBocaTot;
  const ajBoca25 = p25Fac ? Object.assign({}, ajBocaBaseEf, { dx: ajBocaBaseEf.dx + (esBocaAlineadaHoc ? p25Fac.dxCab : p25Fac.dxBoca), dy: ajBocaBaseEf.dy + (esBocaAlineadaHoc ? p25Fac.dyCab : p25Fac.dyBoca) }) : ajBocaBaseEf;
        const ajBocaDin = dropJawPx > 0 ? Object.assign({}, ajBoca25, { dy: ajBoca25.dy + Math.round(dropJawPx * 0.36), sc: Number((ajBoca25.sc * (1 + dropJawPx * 0.008)).toFixed(4)) }) : ajBoca25;
        if (!cfg.soloCabezaDiag && bocaImg) {
    const tfBocaEf = esBocaAlineadaHoc ? null : resBoca.transform;
    if (usarHocicoCab && zhCab && zhCab.trufa) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 1000, 1600);
      ctx.rect(zhCab.trufa.x, zhCab.trufa.y, zhCab.trufa.w, zhCab.trufa.h);
      ctx.clip('evenodd');
      drawFacialEnCab(bocaImg, tfBocaEf, ajBocaDin, ptBoca);
      ctx.restore();
    } else {
      drawFacialEnCab(bocaImg, tfBocaEf, ajBocaDin, ptBoca);
    }
  }
    const _mbDescCab = !cfg.soloCabezaDiag ? leerDescriptoresManosBocaCompositorPiro(personaje, cfg) : { manos3x2: null, boca34: null };
    let _boca34V142Diag = null;
    if (_mbDescCab.boca34 && !ocultarCara360 && bocaImg) {
      const _claveBigSup = obtenerClaveBigoteSuperiorOptInPiro(personaje, cfg);
      const _tieneClaveBigExp = Boolean(_mbDescCab.boca34.capaSuperiorBigoteKey || (personaje && personaje.capa_superior_bigote_ref));
      const _imBigSup = (cfg && cfg.imBigoteSupV142) || (_claveBigSup && imgs[_claveBigSup]) || (!_tieneClaveBigExp ? (imgs.capa_superior_bigote || imgs.bigote_superior || null) : null) || null;
      const _rBig = _mbDescCab.boca34.requiereCapaSuperiorBigote ? dibujarCapaSuperiorBigoteV142Piro(ctx, _imBigSup, _mbDescCab.boca34, { x: p25Fac ? p25Fac.dxCab : 0, y: p25Fac ? p25Fac.dyCab : 0, w: 1000, h: 1600 }) : { ok: true, dibujado: false, motivo: 'BIGOTE_NO_REQUERIDO' };
      if (_rBig && _rBig.dibujado) { capasDibujadas++; ordenCapasDiag.push('capa_superior_bigote:v142'); }
      _boca34V142Diag = Object.assign({ descriptor: _mbDescCab.boca34 }, _rBig);
    }
    if (accZona === 'cabeza' && imgs[accKey]) {
        const ajAccCab25 = Object.assign({}, ajAccTot, { dx: ajAccTot.dx + (p25Fac ? p25Fac.dxAcc : 0), dy: ajAccTot.dy + (p25Fac ? p25Fac.dyAcc : 0), rot: ajAccTot.rot + (Number(cfg.lagAccCab) || 0) });
        ctx.save(); aplicarTransformAjuste(ctx, ajAccCab25, ptOjos.x, ptOjos.y); ctx.drawImage(imgs[accKey], 0, 0, 1000, 1600); ctx.restore(); capasDibujadas++;
      }
      dibujarCadenasExtraCapa('cabeza');
    ctx.restore();

    }
    const ptHombro = moverPorSpine(piv.hombro_delantero);
    if (dibFrenteBr) {
      if (brazoDelKey && brazoDelKey !== 'ninguno') ordenCapasDiag.push('brazo_del:' + brazoDelKey);
      if (accZona === 'frente' && imgs[accKey]) ordenCapasDiag.push('acc_frente:' + accKey);
    const ptCodo = piv.codo_delantero;
    const ptMano = piv.mano_delantera;
    const manoImg = manoKey ? imgs[manoKey] : null;
    const _mbPreDel = (brazoDelKey === 'articulado' && tieneArtDel && usaMallaV2) ? leerDescriptoresManosBocaCompositorPiro(personaje, cfg) : { manos3x2: null };
    const _manoDelSlotPre = manoImg ? manoKey : 'mano_relajada';
    const _manoDelImgPre = manoImg || imgs.mano_relajada;
    const _ptCDPre = (segRes.brazo_del_sup.origen === 'reutilizado_autorizado') ? pivBase.codo_delantero : piv.codo_delantero;
    const _ptMDPre = (segRes.brazo_del_ant.origen === 'reutilizado_autorizado') ? pivBase.mano_delantera : piv.mano_delantera;
    const _acDelPreRes = (_mbPreDel.manos3x2 && modoManosEf !== 'rig_dedos' && _manoDelImgPre) ? resolverAcopleManoMangaV142Piro({ descriptor: _mbPreDel.manos3x2, ptCodo: _ptCDPre, ptMuneca: _ptMDPre, slotMano: _manoDelSlotPre, lado: 'delantero', slotAntebrazoActual: skBDA || '', shaManoActual: (piezas[_manoDelSlotPre] && (piezas[_manoDelSlotPre].sha256 || piezas[_manoDelSlotPre].sha256_remoto)) || '', shaAntebrazoActual: (piezas[skBDA] && (piezas[skBDA].sha256 || piezas[skBDA].sha256_remoto)) || '', desvioCentroMunecaPx: (cfg && cfg.desvioCentroMunecaDelPx !== undefined) ? cfg.desvioCentroMunecaDelPx : ((cfg && cfg.desvioCentroMunecaPx !== undefined) ? cfg.desvioCentroMunecaPx : undefined) }) : null;
    const _acDelPreOk = Boolean(_acDelPreRes && _acDelPreRes.ok === true);
        if (esOverlayDoble && imgs[brazoDelKey]) {
      const ajBrDoble = combinarAjustesPiro(ajCapas.brazo, parsearAjustePiezaPiro(personaje, brazoDelKey));
      ctx.save(); aplicarTransformAjuste(ctx, ajBrDoble, 500, 640); drawP(imgs[brazoDelKey]); ctx.restore();
    } else if (brazoDelKey === 'articulado' && tieneArtDel && usaMallaV2 && !_acDelPreOk) {
        const manoArtKeyM = manoImg ? manoKey : 'mano_relajada';
        const manoArtImgM = manoImg || imgs.mano_relajada;
        const ajBDSupM = parsearAjustePiezaPiro(personaje, skBDS);
        const ajBDAntM = parsearAjustePiezaPiro(personaje, skBDA);
        const ajManoArtM = combinarAjustesPiro(ajCapas.mano, parsearAjustePiezaPiro(personaje, manoArtKeyM));
        const uBaseBDS = segRes.brazo_del_sup.origen === 'reutilizado_autorizado';
        const uBaseBDA = segRes.brazo_del_ant.origen === 'reutilizado_autorizado';
        const ptHDBM = uBaseBDS ? pivBase.hombro_delantero : piv.hombro_delantero;
        const ptCDBM = uBaseBDS ? pivBase.codo_delantero : piv.codo_delantero;
        const ptMDBM = uBaseBDA ? pivBase.mano_delantera : piv.mano_delantera;
        const codoWDM = (piezas[skBDA] && piezas[skBDA].codo_w_px) || (piezas[skBDS] && piezas[skBDS].codo_w_px) || 0;
        const bakeBD = _obtenerLimbUnificadoPiro(imBDS, imBDA, ptHDBM, ptCDBM, codoWDM, ajBDSupM, ajBDAntM, personaje.soldar_codos !== false);
        ctx.save();
        aplicarTransformAjuste(ctx, ajCapas.brazo, ptHombro.x, ptHombro.y);
                const jRadDM = Math.max(28, romCfgV3.joint_rad_codo || Math.max(30, (codoWDM || 52) * 0.72));
        const ptWrDMBase = deformarPuntoCurva2HuesosPiro(ptMDBM.x, ptMDBM.y, ptHDBM, ptCDBM, ptMDBM, ptHombro, rotBrazo + rotTorsoSpine, rotAntebrazo, jRadDM);
        wrDelResuelto = { x: ptWrDMBase.x, y: ptWrDMBase.y, rot: rotBrazo + rotTorsoSpine + rotAntebrazo + rotMano };
        if (bakeBD && dibujarMalla2HuesosPiro(ctx, bakeBD, bakeBD._bakeKey, ptHDBM, ptCDBM, ptMDBM, ptHombro, rotBrazo + rotTorsoSpine, rotAntebrazo, { jointRad: jRadDM, halfW: 185, padTop: 95, padBot: 130 })) {
          capasDibujadas += 2;
                      const usarRigDelM = (manoKey !== 'ninguno') && (modoManosEf === 'rig_dedos' || (modoManosEf === 'auto' && !manoArtImgM));
                        if (usarRigDelM || manoArtImgM || cfg.propImg || cfg.propPatronV3 || objsManoDel.length) {
              const ptWrDM = ptWrDMBase;
              ctx.save();
              ctx.translate(ptWrDM.x, ptWrDM.y);
              ctx.rotate(((rotBrazo + rotTorsoSpine + rotAntebrazo + rotMano) * Math.PI) / 180);
              if (usarRigDelM) {
                if (estiloManoRig.dx || estiloManoRig.dy) ctx.translate(estiloManoRig.dx, estiloManoRig.dy);
                if (estiloManoRig.rot) ctx.rotate((estiloManoRig.rot * Math.PI) / 180);
                manoDelSlotEfDiag = 'rig:' + evalManoRigDel.poseId; manoDelModoDiag = 'rig_dedos';
                ordenCapasDiag.push('mano_del:rig_' + evalManoRigDel.poseId);
                const hayAccSandM = Boolean(!accFrenteDibujado && accZona === 'frente' && accAgarreLado === 'delantero' && imgs[accKey]);
              const hayPropSandM = Boolean(cfg.propImg || cfg.propPatronV3 || objsManoDel.length || hayAccSandM);
              dibujarManoRigPiro(ctx, { lado: 'delantero', estilo: estiloManoRig, pose: evalManoRigDel, pasada: hayPropSandM ? 'trasera' : 'completa' });
              let pAppliedM = null;
              if (hayAccSandM) { ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, 0, 0); ctx.drawImage(imgs[accKey], -ptMDBM.x, -ptMDBM.y, 1000, 1600); ctx.restore(); accFrenteDibujado = true; capasDibujadas++; pAppliedM = { propId: accKey, dx: ajAccTot.dx, dy: ajAccTot.dy, rot: ajAccTot.rot, esc: ajAccTot.sc }; }
              if (cfg.propPatronV3) { dibujarPropPatronV3Piro(ctx, cfg.propPatronV3, estiloManoRig, 'delantero'); capasDibujadas++; pAppliedM = { propId: cfg.propPatronV3, dx: Number(estiloManoRig.propDx), dy: Number(estiloManoRig.propDy), rot: Number(estiloManoRig.propRot), esc: Number(estiloManoRig.propEscala) }; }
              if (cfg.propImg) {
                const pDxM = Number(estiloManoRig.propDx || 0), pDyM = Number(estiloManoRig.propDy || 0), pRotM = Number(estiloManoRig.propRot || 0), pEscM = Number(estiloManoRig.propEscala || 1);
                ctx.save();
                ctx.translate(pDxM, pDyM);
                if (pRotM) ctx.rotate((pRotM * Math.PI) / 180);
                const propSizeM = (Number(cfg.propSize) || 230) * pEscM;
                ctx.drawImage(cfg.propImg, -propSizeM / 2, -propSizeM / 2, propSizeM, propSizeM);
                ctx.restore();
                capasDibujadas++;
                pAppliedM = { propId: propKeyAcople || cfg.propId || 'prop_img', dx: pDxM, dy: pDyM, rot: pRotM, esc: pEscM };
              }
              if (pAppliedM) { propAnclajeDiag = { dibujado: true, propId: pAppliedM.propId, orden: acoplePropAct ? acoplePropAct.orden : 'sandwich', lado: 'delantero', relDx: pAppliedM.dx, relDy: pAppliedM.dy, relRot: pAppliedM.rot, relEscala: pAppliedM.esc, munecaX: Number(ptWrDM.x.toFixed(1)), munecaY: Number(ptWrDM.y.toFixed(1)), munecaRot: Number((rotBrazo + rotTorsoSpine + rotAntebrazo + rotMano).toFixed(1)) }; }
                if (objsManoDel.length) objsManoDel.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
                if (hayPropSandM) dibujarManoRigPiro(ctx, { lado: 'delantero', estilo: estiloManoRig, pose: evalManoRigDel, pasada: 'frontal' });
                capasDibujadas++;
              } else {
                aplicarTransformAjuste(ctx, ajManoArtM, 0, 0);
                if (!accFrenteDibujado && accZona === 'frente' && accAgarreLado === 'delantero' && (accOrdenSolape === 'detras_mano' || accOrdenSolape === 'entre_palma_y_dedos') && imgs[accKey]) { ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, 0, 0); ctx.drawImage(imgs[accKey], -ptMDBM.x, -ptMDBM.y, 1000, 1600); ctx.restore(); accFrenteDibujado = true; capasDibujadas++; }
                if (manoArtImgM) { manoDelSlotEfDiag = manoArtKeyM; manoDelSustDiag = Boolean(manoKey && manoArtKeyM !== manoKey); ordenCapasDiag.push('mano_del:' + manoArtKeyM); ctx.drawImage(manoArtImgM, -ptMDBM.x, -ptMDBM.y, 1000, 1600); capasDibujadas++; }
                if (cfg.propImg) { const propSizeM = Number(cfg.propSize) || 230; ctx.drawImage(cfg.propImg, -propSizeM / 2, -propSizeM / 2, propSizeM, propSizeM); capasDibujadas++; }
                if (objsManoDel.length) objsManoDel.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
              }
              ctx.restore();
            }
        }
        ctx.restore();
      } else if (brazoDelKey === 'articulado' && tieneArtDel) {
        const manoArtKey = manoImg ? manoKey : 'mano_relajada';
        const manoArtImg = manoImg || imgs.mano_relajada;
        const ajBDSup = parsearAjustePiezaPiro(personaje, skBDS);
        const ajBDAnt = parsearAjustePiezaPiro(personaje, skBDA);
        const ajManoArt = combinarAjustesPiro(ajCapas.mano, parsearAjustePiezaPiro(personaje, manoArtKey));
        const uBaseBDS2 = segRes.brazo_del_sup.origen === 'reutilizado_autorizado';
        const uBaseBDA2 = segRes.brazo_del_ant.origen === 'reutilizado_autorizado';
        ctx.save();
        aplicarTransformAjuste(ctx, ajCapas.brazo, ptHombro.x, ptHombro.y);
        ctx.translate(ptHombro.x, ptHombro.y);
        ctx.rotate((rotBrazo * Math.PI) / 180);
        const ptHDB = uBaseBDS2 ? pivBase.hombro_delantero : piv.hombro_delantero;
        const ptCDB = uBaseBDS2 ? pivBase.codo_delantero : piv.codo_delantero;
        const ptMDB = uBaseBDA2 ? pivBase.mano_delantera : piv.mano_delantera;
        const rHDR = (rotBrazo * Math.PI) / 180, rADR = ((rotBrazo + rotAntebrazo) * Math.PI) / 180;
        const cDxR = ptHombro.x + (ptCDB.x - ptHDB.x) * Math.cos(rHDR) - (ptCDB.y - ptHDB.y) * Math.sin(rHDR), cDyR = ptHombro.y + (ptCDB.x - ptHDB.x) * Math.sin(rHDR) + (ptCDB.y - ptHDB.y) * Math.cos(rHDR);
        wrDelResuelto = { x: cDxR + (ptMDB.x - ptCDB.x) * Math.cos(rADR) - (ptMDB.y - ptCDB.y) * Math.sin(rADR), y: cDyR + (ptMDB.x - ptCDB.x) * Math.sin(rADR) + (ptMDB.y - ptCDB.y) * Math.cos(rADR), rot: rotBrazo + rotAntebrazo + rotMano };
        ctx.save(); aplicarTransformAjuste(ctx, ajBDSup, 0, 0); ctx.drawImage(imBDS, -ptHDB.x, -ptHDB.y, 1000, 1600); ctx.restore(); capasDibujadas++;
        ctx.translate(ptCDB.x - ptHDB.x, ptCDB.y - ptHDB.y);
        ctx.rotate((rotAntebrazo * Math.PI) / 180);
        const imBDAnt = (personaje.soldar_codos !== false) ? obtenerPiezaSoldadaPiroV2(imBDA, ptCDB, (piezas[skBDA] && piezas[skBDA].codo_w_px) || (piezas[skBDS] && piezas[skBDS].codo_w_px) || 0) : imBDA;
        ctx.save(); aplicarTransformAjuste(ctx, ajBDAnt, 0, 0); ctx.drawImage(imBDAnt, -ptCDB.x, -ptCDB.y, 1000, 1600); ctx.restore(); capasDibujadas++;
                const usarRigDelH = (manoKey !== 'ninguno') && (modoManosEf === 'rig_dedos' || (modoManosEf === 'auto' && !manoArtImg));
                    if (usarRigDelH || manoArtImg || cfg.propImg || cfg.propPatronV3 || objsManoDel.length) {
            ctx.translate(ptMDB.x - ptCDB.x, ptMDB.y - ptCDB.y);
            ctx.rotate((rotMano * Math.PI) / 180);
            ctx.save();
            if (usarRigDelH) {
              if (estiloManoRig.dx || estiloManoRig.dy) ctx.translate(estiloManoRig.dx, estiloManoRig.dy);
              if (estiloManoRig.rot) ctx.rotate((estiloManoRig.rot * Math.PI) / 180);
              manoDelSlotEfDiag = 'rig:' + evalManoRigDel.poseId; manoDelModoDiag = 'rig_dedos';
              ordenCapasDiag.push('mano_del:rig_' + evalManoRigDel.poseId);
              const hayAccSandH = Boolean(!accFrenteDibujado && accZona === 'frente' && accAgarreLado === 'delantero' && imgs[accKey]);
            const hayPropSandH = Boolean(cfg.propImg || cfg.propPatronV3 || objsManoDel.length || hayAccSandH);
            dibujarManoRigPiro(ctx, { lado: 'delantero', estilo: estiloManoRig, pose: evalManoRigDel, pasada: hayPropSandH ? 'trasera' : 'completa' });
            let pAppliedH = null;
            if (hayAccSandH) { ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, 0, 0); ctx.drawImage(imgs[accKey], -ptMDB.x, -ptMDB.y, 1000, 1600); ctx.restore(); accFrenteDibujado = true; capasDibujadas++; pAppliedH = { propId: accKey, dx: ajAccTot.dx, dy: ajAccTot.dy, rot: ajAccTot.rot, esc: ajAccTot.sc }; }
            if (cfg.propPatronV3) { dibujarPropPatronV3Piro(ctx, cfg.propPatronV3, estiloManoRig, 'delantero'); capasDibujadas++; pAppliedH = { propId: cfg.propPatronV3, dx: Number(estiloManoRig.propDx), dy: Number(estiloManoRig.propDy), rot: Number(estiloManoRig.propRot), esc: Number(estiloManoRig.propEscala) }; }
            if (objsManoDel.length) objsManoDel.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
            if (cfg.propImg) {
              const pDxH = Number(estiloManoRig.propDx || 0), pDyH = Number(estiloManoRig.propDy || 0), pRotH = Number(estiloManoRig.propRot || 0), pEscH = Number(estiloManoRig.propEscala || 1);
              ctx.save();
              ctx.translate(pDxH, pDyH);
              if (pRotH) ctx.rotate((pRotH * Math.PI) / 180);
              const propSize = (Number(cfg.propSize) || 230) * pEscH;
              ctx.drawImage(cfg.propImg, -propSize / 2, -propSize / 2, propSize, propSize);
              ctx.restore();
              capasDibujadas++;
              pAppliedH = { propId: propKeyAcople || cfg.propId || 'prop_img', dx: pDxH, dy: pDyH, rot: pRotH, esc: pEscH };
            }
            if (pAppliedH && wrDelResuelto) { propAnclajeDiag = { dibujado: true, propId: pAppliedH.propId, orden: acoplePropAct ? acoplePropAct.orden : 'sandwich', lado: 'delantero', relDx: pAppliedH.dx, relDy: pAppliedH.dy, relRot: pAppliedH.rot, relEscala: pAppliedH.esc, munecaX: Number(wrDelResuelto.x.toFixed(1)), munecaY: Number(wrDelResuelto.y.toFixed(1)), munecaRot: Number(wrDelResuelto.rot.toFixed(1)) }; }
              if (hayPropSandH) dibujarManoRigPiro(ctx, { lado: 'delantero', estilo: estiloManoRig, pose: evalManoRigDel, pasada: 'frontal' });
              capasDibujadas++;
            } else {
              const _mbDescDel = leerDescriptoresManosBocaCompositorPiro(personaje, cfg);
              const _acDelV142 = (_mbDescDel.manos3x2 && manoArtImg) ? resolverAcopleManoMangaV142Piro({ descriptor: _mbDescDel.manos3x2, ptCodo: ptCDB, ptMuneca: ptMDB, slotMano: manoArtKey, lado: 'delantero', slotAntebrazoActual: skBDA || '', shaManoActual: (piezas[manoArtKey] && (piezas[manoArtKey].sha256 || piezas[manoArtKey].sha256_remoto)) || '', shaAntebrazoActual: (piezas[skBDA] && (piezas[skBDA].sha256 || piezas[skBDA].sha256_remoto)) || '', desvioCentroMunecaPx: (cfg && cfg.desvioCentroMunecaDelPx !== undefined) ? cfg.desvioCentroMunecaDelPx : ((cfg && cfg.desvioCentroMunecaPx !== undefined) ? cfg.desvioCentroMunecaPx : undefined) }) : null;
              if (!accFrenteDibujado && accZona === 'frente' && accAgarreLado === 'delantero' && (accOrdenSolape === 'detras_mano' || accOrdenSolape === 'entre_palma_y_dedos') && imgs[accKey]) { ctx.save(); aplicarTransformAjuste(ctx, ajManoArt, 0, 0); ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, 0, 0); ctx.drawImage(imgs[accKey], -ptMDB.x, -ptMDB.y, 1000, 1600); ctx.restore(); ctx.restore(); accFrenteDibujado = true; capasDibujadas++; }
              if (manoArtImg) {
                manoDelSlotEfDiag = manoArtKey; manoDelSustDiag = Boolean(manoKey && manoArtKey !== manoKey); ordenCapasDiag.push('mano_del:' + manoArtKey);
                ctx.save();
                if (_acDelV142 && _acDelV142.ok === true) {
                  ctx.rotate((-rotMano * Math.PI) / 180);
                  ctx.translate(_acDelV142.offsetManoEnMangaPx.x, _acDelV142.offsetManoEnMangaPx.y);
                  ctx.rotate((rotMano * Math.PI) / 180);
                }
                aplicarTransformAjuste(ctx, ajManoArt, 0, 0);
                ctx.drawImage(manoArtImg, -ptMDB.x, -ptMDB.y, 1000, 1600);
                ctx.restore();
                capasDibujadas++;
                if (_acDelV142 && _acDelV142.ok === true && imBDAnt) {
                  ctx.save();
                  ctx.rotate((-rotMano * Math.PI) / 180);
                  ctx.translate(-(ptMDB.x - ptCDB.x), -(ptMDB.y - ptCDB.y));
                  sobreponerPunoMangaSobreMunecaV142Piro(ctx, imBDAnt, ptCDB, ptMDB, _acDelV142, aplicarTransformAjuste, ajBDAnt);
                  ctx.restore();
                  ordenCapasDiag.push('puno_manga_del:v142');
                }
              }
              if (objsManoDel.length || cfg.propImg) {
                ctx.save();
                aplicarTransformAjuste(ctx, ajManoArt, 0, 0);
                if (objsManoDel.length) objsManoDel.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
                if (cfg.propImg) { const propSize = Number(cfg.propSize) || 230; ctx.drawImage(cfg.propImg, -propSize / 2, -propSize / 2, propSize, propSize); capasDibujadas++; }
                ctx.restore();
              }
            }
            ctx.restore();
          }
      ctx.restore();
    } else {
      const brazoUseKey = (brazoDelKey !== 'ninguno') ? (imgs[brazoDelKey] ? brazoDelKey : 'brazo_delantero_reposo') : '';
      const brazoImg = brazoUseKey ? imgs[brazoUseKey] : null;
      if (brazoImg || manoImg || cfg.propImg) {
        const ajBrTot = combinarAjustesPiro(ajCapas.brazo, parsearAjustePiezaPiro(personaje, brazoUseKey));
        const ajManoTot = combinarAjustesPiro(ajCapas.mano, parsearAjustePiezaPiro(personaje, manoKey));
        const rHD2 = (rotBrazo * Math.PI) / 180;
        wrDelResuelto = (usaMallaV2 && (Math.abs(rotAntebrazo) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) ? (function() { const pWD2 = deformarPuntoCurva2HuesosPiro(pivBase.mano_delantera.x, pivBase.mano_delantera.y, pivBase.hombro_delantero, pivBase.codo_delantero, pivBase.mano_delantera, ptHombro, rotBrazo + rotTorsoSpine, rotAntebrazo, 36); return { x: pWD2.x, y: pWD2.y, rot: rotBrazo + rotTorsoSpine + rotAntebrazo + rotMano }; })() : { x: ptHombro.x + (pivBase.mano_delantera.x - pivBase.hombro_delantero.x) * Math.cos(rHD2) - (pivBase.mano_delantera.y - pivBase.hombro_delantero.y) * Math.sin(rHD2), y: ptHombro.y + (pivBase.mano_delantera.x - pivBase.hombro_delantero.x) * Math.sin(rHD2) + (pivBase.mano_delantera.y - pivBase.hombro_delantero.y) * Math.cos(rHD2), rot: rotBrazo + rotMano };
        ctx.save();
        aplicarTransformAjuste(ctx, ajBrTot, ptHombro.x, ptHombro.y);
        ctx.translate(ptHombro.x, ptHombro.y);
        ctx.rotate((rotBrazo * Math.PI) / 180);
        if (brazoImg) {
          if (usaMallaV2 && (Math.abs(rotAntebrazo) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) { ctx.save(); ctx.rotate((-rotBrazo * Math.PI) / 180); ctx.translate(-ptHombro.x, -ptHombro.y); dibujarMalla2HuesosPiro(ctx, brazoImg, brazoImg.src || brazoUseKey, pivBase.hombro_delantero, pivBase.codo_delantero, pivBase.mano_delantera, ptHombro, rotBrazo + rotTorsoSpine, rotAntebrazo, { jointRad: 36, halfW: 185, padTop: 95, padBot: 170 }); ctx.restore(); } else { ctx.drawImage(brazoImg, -pivBase.hombro_delantero.x, -pivBase.hombro_delantero.y, 1000, 1600); }
          capasDibujadas++;
        }
                  const mostrarManoExtra = Boolean(manoImg && (!brazoImg || cfg.forzarManoSuelta));
          if (brazoImg && !mostrarManoExtra && (modoManosEf === 'rig_dedos' || (manoKey && manoKey !== 'ninguno'))) {
            manoDelSlotEfDiag = 'fija_en_' + brazoUseKey; manoDelModoDiag = 'brazo_entero'; manoDelSustDiag = true;
          }
        if (mostrarManoExtra || cfg.propImg || objsManoDel.length) {
          if (usaMallaV2 && (Math.abs(rotAntebrazo) >= 0.4 || Math.abs(rotTorsoSpine) >= 0.4)) { const ptWrS = deformarPuntoCurva2HuesosPiro(pivBase.mano_delantera.x, pivBase.mano_delantera.y, pivBase.hombro_delantero, pivBase.codo_delantero, pivBase.mano_delantera, ptHombro, rotBrazo + rotTorsoSpine, rotAntebrazo, 36); ctx.rotate((-rotBrazo * Math.PI) / 180); ctx.translate(ptWrS.x - ptHombro.x, ptWrS.y - ptHombro.y); ctx.rotate(((rotBrazo + rotTorsoSpine + rotAntebrazo) * Math.PI) / 180); } else { ctx.translate(pivBase.mano_delantera.x - pivBase.hombro_delantero.x, pivBase.mano_delantera.y - pivBase.hombro_delantero.y); }
          ctx.rotate((rotMano * Math.PI) / 180);
          ctx.save();
          aplicarTransformAjuste(ctx, ajManoTot, 0, 0);
          if (mostrarManoExtra) { ctx.drawImage(manoImg, -pivBase.mano_delantera.x, -pivBase.mano_delantera.y, 1000, 1600); capasDibujadas++; }
            if (objsManoDel.length) objsManoDel.forEach(function(ob) { capasDibujadas += dibujarObjetoEnLocalPiro(ctx, ob); });
          if (cfg.propImg) {
            const propSize = Number(cfg.propSize) || 230;
            ctx.drawImage(cfg.propImg, -propSize / 2, -propSize / 2, propSize, propSize);
            capasDibujadas++;
          }
          ctx.restore();
        }
        ctx.restore();
      }
    }
    if (objsEscenaRig.length) { objsEscenaRig.forEach(function(ob) { ctx.save(); if (ob.mascara) { ctx.beginPath(); ctx.rect(ob.mascara.x, ob.mascara.y, ob.mascara.w, ob.mascara.h); ctx.clip(); } ctx.translate((Number(ob.x) || 500) + (Number(ob.dx) || 0), (Number(ob.y) || 800) + (Number(ob.dy) || 0)); if (ob.rot) ctx.rotate((Number(ob.rot) * Math.PI) / 180); capasDibujadas += dibujarObjetoEnLocalPiro(ctx, Object.assign({}, ob, { dx: 0, dy: 0, rot: 0, contactoGrip: null })); ctx.restore(); if (ob.mascaraImg) { ctx.drawImage(ob.mascaraImg, 0, 0, 1000, 1600); capasDibujadas++; } }); }
          if (!accFrenteDibujado && accZona === 'frente' && imgs[accKey]) {
      const wrAcc = (accAgarreLado === 'trasero' && wrTrasResuelto) ? wrTrasResuelto : wrDelResuelto;
      const ptAccBase = (accAgarreLado === 'trasero') ? pivBase.mano_trasera : pivBase.mano_delantera;
      if (wrAcc) {
        ctx.save();
        ctx.translate(wrAcc.x, wrAcc.y);
        ctx.rotate((wrAcc.rot * Math.PI) / 180);
        aplicarTransformAjuste(ctx, ajAccTot, 0, 0);
        ctx.drawImage(imgs[accKey], -ptAccBase.x, -ptAccBase.y, 1000, 1600);
        ctx.restore(); capasDibujadas++;
      } else {
        ctx.save(); aplicarTransformAjuste(ctx, ajAccTot, ptMano.x, ptMano.y); ctx.drawImage(imgs[accKey], 0, 0, 1000, 1600); ctx.restore(); capasDibujadas++;
      }
    }
    dibujarCadenasExtraCapa('frente');
  }
  } else if (dibBase && imgs.maestro_cuerpo) {
    drawP(imgs.maestro_cuerpo);
  } else if (dibBase && imgs.maestro_perfil) {
    drawP(imgs.maestro_perfil);
  }

  if (cfg.modoLienzoCompleto && !cfg.modoExportacion && !cfg.soloCabezaDiag && _ultimoDiagHocicoPiro && _ultimoDiagHocicoPiro.estado && _ultimoDiagHocicoPiro.estado !== 'ok' && _ultimoDiagHocicoPiro.estado !== 'ok_conservada') {
    ctx.save();
    if (_ultimoDiagHocicoPiro.trufa) { ctx.strokeStyle = 'rgba(6,182,212,0.95)'; ctx.lineWidth = 4; ctx.strokeRect(_ultimoDiagHocicoPiro.trufa.x, _ultimoDiagHocicoPiro.trufa.y, _ultimoDiagHocicoPiro.trufa.w, _ultimoDiagHocicoPiro.trufa.h); }
    if (_ultimoDiagHocicoPiro.mascara) { ctx.strokeStyle = 'rgba(239,68,68,0.95)'; ctx.lineWidth = 4; ctx.setLineDash([10, 6]); ctx.strokeRect(_ultimoDiagHocicoPiro.mascara.x, _ultimoDiagHocicoPiro.mascara.y, _ultimoDiagHocicoPiro.mascara.w, _ultimoDiagHocicoPiro.mascara.h); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(127,29,29,0.92)';
    ctx.fillRect(24, 24, 952, 54);
    ctx.strokeStyle = '#fca5a5'; ctx.lineWidth = 2; ctx.strokeRect(24, 24, 952, 54);
    ctx.fillStyle = '#fef08a'; ctx.font = '800 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(_ultimoDiagHocicoPiro.mensaje || 'Alerta hocico').slice(0, 74), 500, 51);
    ctx.restore();
  }
  if (Array.isArray(cfg._diagBucket)) {
        const pzOjoD = (resOjos && resOjos.key && piezas[resOjos.key]) ? piezas[resOjos.key] : null;
    const dAct = { id: personaje.id || '', nombre: personaje.nombre || personaje.id || '', estrictoV3: esEstrictoV3, vistaEfectiva: vistaIdSeg, vistaRom: vistaRomId, flipX: Boolean(cfg.flipX), anguloSolicitado: cfg.angulo360 || '', cabezaSolicitada: cabezaKey, cabezaEfectiva: cabezaEfectivaDiag, cabezaFallback: Boolean(cabezaKey !== cabezaEfectivaDiag && cabezaEfectivaDiag !== 'ninguna'), cuerpoSolicitado: cuerpoKey, cuerpoEfectivo: cuerpoEfectivoDiag, cuerpoFallback: Boolean(cuerpoKey !== cuerpoEfectivoDiag && cuerpoEfectivoDiag !== 'ninguna'), ojosEfectivos: (!cfg.soloCabezaDiag && ojosImg) ? resOjos.key : 'ninguno', ojosPupilas: Boolean(!cfg.soloCabezaDiag && !ocultarCara360 && resOjos.key && resOjos.key.indexOf('cerrad') < 0 && pzOjoD && pzOjoD.pupila_dinamica && Array.isArray(pzOjoD.escleroticas) && pzOjoD.escleroticas.length), escleroticasCount: (pzOjoD && Array.isArray(pzOjoD.escleroticas)) ? pzOjoD.escleroticas.length : 0, miradaVec: cfg.miradaVec ? { id: cfg.miradaVec.id || '', x: Number((cfg.miradaVec.x || 0).toFixed(3)), y: Number((cfg.miradaVec.y || 0).toFixed(3)) } : null, bocaSolicitada: cfg.boca || '', bocaEfectiva: (!cfg.soloCabezaDiag && bocaImg) ? resBoca.key : (cfg.soloCabezaDiag ? 'oculta(solo_cabeza)' : 'ninguno'), bocaFallback: Boolean(resBoca && resBoca.url && resBoca.esExacta === false), soloCabezaDiag: Boolean(cfg.soloCabezaDiag), brazoDelModo: brazoDelKey, manoDelSolicitada: manoKey || '', manoDelEfectiva: manoDelSlotEfDiag || 'ninguna', manoDelModo: manoDelModoDiag, manoDelSustituida: manoDelSustDiag, manoDelFaltantes: modoBr.faltantesArtDel || [], brazoTrasModo: brazoTrasKey, manoTrasSolicitada: manoTrasKey || '', manoTrasEfectiva: manoTrasDibujadaDiag ? manoTrasSlotEfDiag : 'ninguna', manoTrasModo: manoTrasModoDiag, manoTrasSustituida: manoTrasSustDiag, manoTrasFaltantes: modoBr.faltantesArtTras || [], manoEstilo: { base: estiloManoRig.colorBase, palma: estiloManoRig.colorPalma, dorso: estiloManoRig.colorDorso, origen: estiloManoRig.origen || 'auto', escala: estiloManoRig.escala }, angulosBrazos: { rotBrazo: Number(rotBrazo.toFixed(1)), rotAntebrazo: Number(rotAntebrazo.toFixed(1)), rotBrazoTras: Number(rotBrazoTras.toFixed(1)), rotAntebrazoTras: Number(rotAntebrazoTras.toFixed(1)) }, propAnclaje: propAnclajeDiag || (propKeyAcople ? { dibujado: false, propId: propKeyAcople } : null), segmentosEfectivos: segRes, pivotesOrigen: { hombroDel: piv.hombro_delantero.origen || 'default', codoDel: piv.codo_delantero.origen || 'default', manoDel: piv.mano_delantera.origen || 'default', hombroTras: segRes.brazo_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.hombro_trasero.origen || 'default'), codoTras: segRes.brazo_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.codo_trasero.origen || 'default'), manoTras: segRes.brazo_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.mano_trasera.origen || 'default'), caderaDel: piv.cadera_delantera.origen || 'default', rodillaDel: piv.rodilla_delantera.origen || 'default', tobilloDel: piv.tobillo_delantero.origen || 'default', caderaTras: segRes.pierna_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.cadera_trasera.origen || 'default'), rodillaTras: segRes.pierna_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.rodilla_trasera.origen || 'default'), tobilloTras: segRes.pierna_tras_sup.visibilidad === 'oculto' ? 'oculto' : (piv.tobillo_trasero.origen || 'default') }, suelo: { z0: Math.round(contactoSueloDiag.z0Y), pieApoyo: contactoSueloDiag.pieApoyo, pieElevado: contactoSueloDiag.pieElevado, contactoDobleFisico: contactoSueloDiag.contactoDobleFisico, suela: { x: Math.round(contactoSueloDiag.suelaX), y: Math.round(contactoSueloDiag.suelaY) }, suelaMundo: { x: contactoSueloDiag.suelaMundoX, y: contactoSueloDiag.suelaMundoY }, suelaDelMundo: contactoSueloDiag.suelaDelMundo, suelaTrasMundo: contactoSueloDiag.suelaTrasMundo, sombra: { x: Math.round(contactoSueloDiag.sombraX), y: Math.round(contactoSueloDiag.sombraY) }, gapPx: contactoSueloDiag.gapPx, vueloPx: contactoSueloDiag.vueloPx, enVuelo: contactoSueloDiag.enVuelo, origenDel: contactoSueloDiag.origenSuelaDel, origenTras: contactoSueloDiag.origenSuelaTras, dyAuto: contactoSueloDiag.dyAutoSuelo, dxAuto: contactoSueloDiag.dxAutoSuelo, enVentanaGiro: contactoSueloDiag.enVentanaGiro, ikActivo: contactoSueloDiag.ikActivo, ikPie: contactoSueloDiag.ikPie, ikErrReachPx: contactoSueloDiag.ikErrReachPx, faseProfundidad: contactoSueloDiag.faseProfundidad, caminataDiag: contactoSueloDiag.caminataDiag, caminataSpansDiag: contactoSueloDiag.caminataSpansDiag, sueloV16: contactoSueloDiag.sueloV16 || null }, piernas: { tobilloDel: contactoSueloDiag.tobilloDel, tobilloTras: contactoSueloDiag.tobilloTras, caderaV12: _caderaV12Diag }, accEfectivo: (accKey && imgs[accKey]) ? accKey : 'ninguno', munecaTras: wrTrasResuelto ? { x: Math.round(wrTrasResuelto.x), y: Math.round(wrTrasResuelto.y), rot: Number(wrTrasResuelto.rot.toFixed(1)) } : null, munecaDel: wrDelResuelto ? { x: Math.round(wrDelResuelto.x), y: Math.round(wrDelResuelto.y), rot: Number(wrDelResuelto.rot.toFixed(1)) } : null, ordenCapas: ordenCapasDiag.slice(), hocico: _ultimoDiagHocicoPiro };
    const idxEx = cfg._diagBucket.findIndex(function(x) { return x && x.id === dAct.id; });
    if (idxEx >= 0) { const prevD = cfg._diagBucket[idxEx]; cfg._diagBucket[idxEx] = Object.assign({}, prevD, dAct, { ordenCapas: prevD.ordenCapas.concat(dAct.ordenCapas), piernas: Object.assign({}, dAct.piernas, { caderaV12: (dAct.piernas && dAct.piernas.caderaV12) || (prevD.piernas && prevD.piernas.caderaV12) || null }), munecaTras: dAct.munecaTras || prevD.munecaTras, munecaDel: dAct.munecaDel || prevD.munecaDel }); } else { cfg._diagBucket.push(dAct); }
  }
    if (cfg.mostrarDiagMuneca && !cfg.modoExportacion && (wrTrasResuelto || wrDelResuelto)) {
    const dibWrDiag = function(wr, lbl, colS, colT, offY) {
      if (!wr) return;
      ctx.save();
      ctx.strokeStyle = colS; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(wr.x - 22, wr.y); ctx.lineTo(wr.x + 22, wr.y); ctx.moveTo(wr.x, wr.y - 22); ctx.lineTo(wr.x, wr.y + 22); ctx.stroke();
      ctx.beginPath(); ctx.arc(wr.x, wr.y, 12, 0, Math.PI * 2); ctx.stroke();
      const bx = Math.min(770, Math.max(10, wr.x + 14)), by = Math.max(10, wr.y + offY);
      ctx.fillStyle = 'rgba(6,12,24,0.86)'; ctx.fillRect(bx, by, 216, 30);
      ctx.fillStyle = colT; ctx.font = '800 18px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(lbl + ' ' + Math.round(wr.x) + ',' + Math.round(wr.y) + ' ' + Math.round(wr.rot) + '°', bx + 6, by + 15);
      ctx.restore();
    };
    dibWrDiag(wrTrasResuelto, 'M.Izq', '#22d3ee', '#67e8f9', -34);
    dibWrDiag(wrDelResuelto, 'M.Der', '#fbbf24', '#fde68a', 10);
  }
  if (cfg.mostrarGuias) {
    if (cadenasExtra.length) {
      ctx.save(); ctx.strokeStyle = 'rgba(34,211,238,0.85)'; ctx.lineWidth = 4;
      cadenasExtra.forEach(function(cd) {
        if (!Array.isArray(cd.p0) || !Array.isArray(cd.p1) || !Array.isArray(cd.p2)) return;
        ctx.beginPath(); ctx.moveTo(cd.p0[0], cd.p0[1]); ctx.lineTo(cd.p1[0], cd.p1[1]); ctx.lineTo(cd.p2[0], cd.p2[1]); ctx.stroke();
        [cd.p0, cd.p1, cd.p2].forEach(function(pt) { ctx.fillStyle = '#22d3ee'; ctx.beginPath(); ctx.arc(pt[0], pt[1], 8, 0, Math.PI * 2); ctx.fill(); });
      });
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(34,197,94,0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.moveTo(0, 1480); ctx.lineTo(1000, 1480); ctx.stroke();
    ctx.setLineDash([]);
        Object.keys(piv).forEach(function(k) {
      if (!piv[k].marcado) return;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(piv[k].x, piv[k].y, 10, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    });
    const mCabG = moldes[cabezaKey];
    if (mCabG && mCabG.zonas) {
      Object.keys(mCabG.zonas).forEach(function(zk) {
        const z = mCabG.zonas[zk];
        if (!z) return;
        if (z.caja && z.caja.w > 4 && z.caja.h > 4) {
          ctx.strokeStyle = zk === 'ojos' ? 'rgba(56,189,248,0.85)' : (zk === 'boca' ? 'rgba(250,204,21,0.85)' : (zk === 'trufa_fija' ? 'rgba(6,182,212,0.95)' : (zk === 'mandibula_mascara' ? 'rgba(249,115,22,0.95)' : 'rgba(192,132,252,0.85)')));
          ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
          ctx.strokeRect(z.caja.x, z.caja.y, z.caja.w, z.caja.h);
          ctx.setLineDash([]);
        }
        if (Array.isArray(z.puntos)) {
          ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 3;
          z.puntos.forEach(function(pt) {
            ctx.beginPath();
            ctx.moveTo(pt.x - 8, pt.y - 8); ctx.lineTo(pt.x + 8, pt.y + 8);
            ctx.moveTo(pt.x + 8, pt.y - 8); ctx.lineTo(pt.x - 8, pt.y + 8);
            ctx.stroke();
          });
        }
      });
    }
    ctx.restore();
  }

  ctx.restore();
  return capasDibujadas;
}

export function normalizarSubCfgPiro(epCfg, scCfg, esH) {
  const a = (epCfg && typeof epCfg === 'object') ? epCfg : {};
  const b = (scCfg && typeof scCfg === 'object') ? scCfg : {};
  const m = Object.assign({}, a, b);
  const defY = esH ? 89 : 74;
  const defSz = esH ? 24 : 22;
  return {
    oculto: Boolean(m.oculto),
    yPct: Math.max(8, Math.min(96, Number.isFinite(Number(m.yPct)) ? Number(m.yPct) : defY)),
    xPct: Math.max(15, Math.min(85, Number.isFinite(Number(m.xPct)) ? Number(m.xPct) : 50)),
    size: Math.max(12, Math.min(44, Number.isFinite(Number(m.size)) ? Number(m.size) : defSz)),
    maxW: Math.max(40, Math.min(96, Number.isFinite(Number(m.maxW)) ? Number(m.maxW) : 84)),
    estilo: (m.estilo === 'contorno' || m.estilo === 'limpio') ? m.estilo : 'cine'
  };
}

function dibujarSubtituloPiro(ctx, texto, W, H, esH, subCfg, tiempoInfo) {
  if (!texto || !String(texto).trim()) return;
  const cfg = normalizarSubCfgPiro(subCfg, null, esH);
  if (cfg.oculto) return;
  ctx.save();
  const fSize = Math.round(cfg.size);
  ctx.font = '800 ' + fSize + 'px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const maxPx = Math.max(120, Math.round(W * (cfg.maxW / 100)));
  const palabras = String(texto).trim().split(/\s+/);
  const lineas = [];
  let act = '';
  palabras.forEach(function(w) {
    const cand = act ? (act + ' ' + w) : w;
    if (ctx.measureText(cand).width > maxPx && act) { lineas.push(act); act = w; }
    else act = cand;
  });
  if (act) lineas.push(act);
  const paginas = [];
  for (let i=0;i<lineas.length;i+=2) paginas.push(lineas.slice(i,i+2));
  let visibles = paginas[0] || [];
  const dur = Number(tiempoInfo && tiempoInfo.dur) || 0;
  if (paginas.length>1 && dur>0) {
    const pesos=paginas.map(pg=>Math.max(8,pg.join(' ').length));
    const total=pesos.reduce((a,b)=>a+b,0);
    let pos=Math.max(0,Math.min(0.999,(Number(tiempoInfo.t)||0)/dur))*total;
    for (let i=0;i<paginas.length;i++) {
      pos-=pesos[i];
      if (pos<0 || i===paginas.length-1) { visibles=paginas[i]; break; }
    }
  }
  const lh = Math.round(fSize * 1.28);
  const cx = Math.round(W * (cfg.xPct / 100));
  const totalH = visibles.length * lh;
  const cy = Math.max(totalH / 2 + 12, Math.min(H - totalH / 2 - 12, Math.round(H * (cfg.yPct / 100))));
  const yTop = cy - totalH / 2 + lh / 2;
  if (cfg.estilo === 'cine') {
    let wMaxL = 0;
    visibles.forEach(function(l) { const m = ctx.measureText(l).width; if (m > wMaxL) wMaxL = m; });
    const padX = Math.round(fSize * 0.65), padY = Math.round(fSize * 0.34);
    const bw = Math.min(W - 16, Math.round(wMaxL + padX * 2)), bh = Math.round(totalH + padY * 2);
    const bx = Math.max(8, Math.min(W - bw - 8, Math.round(cx - bw / 2))), by = Math.round(cy - bh / 2);
    ctx.fillStyle = 'rgba(6, 9, 15, 0.76)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 10); else ctx.rect(bx, by, bw, bh);
    ctx.fill();
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = cfg.estilo === 'limpio' ? Math.max(2, Math.round(fSize * 0.14)) : Math.max(4, Math.round(fSize * 0.22));
  ctx.strokeStyle = 'rgba(0,0,0,0.92)';
  ctx.fillStyle = '#f8fafc';
  visibles.forEach(function(l, i) {
    const ly = Math.round(yTop + i * lh);
    ctx.strokeText(l, cx, ly);
    ctx.fillText(l, cx, ly);
  });
  ctx.restore();
}

/**
 * Compone una escena completa (Fondo -> Múltiples Actores + Props en mano -> Frente -> FX -> Subtítulo -> Safe Zones).
 */
export function evaluarEpisodioEnTiempoPiro(episodio, biblioteca, tSeg, opts) {
  const g = episodio || {}, bib = biblioteca || {}, o = opts || {};
  const escenas = Array.isArray(g.escenas) ? g.escenas : [];
  if (!escenas.length) return null;
  const t = Math.max(0, Number(tSeg) || 0);
  let acum = 0, clipIdx = escenas.length - 1;
  const esEnEval = (o.idioma === 'en') || (!o.idioma && g.idioma_activo === 'en');
  const idmEval = esEnEval ? 'en' : 'es';
  const inicios = new Array(escenas.length);
  for (let i = 0; i < escenas.length; i++) {
    inicios[i] = acum;
    const d = obtenerDuracionClipIdiomaPiro(escenas[i], idmEval);
    if (t < acum + d) { clipIdx = i; break; }
    acum += d;
  }
  const scVis = escenas[clipIdx];
  const tLocVis = Math.max(0, t - inicios[clipIdx]);
    const esEn = esEnEval;
  const getAudU = function(x) { return esEn ? (x.audio_url_en || '') : (x.audio_url || ''); };
  const getTxtU = function(x) { return esEn ? ((x.texto_en && String(x.texto_en).trim()) ? x.texto_en : (x.texto || '')) : (x.texto || ''); };
  let audIdx = clipIdx;
  if (scVis.continuar_audio && !getAudU(scVis)) {
    let j = clipIdx - 1;
    while (j >= 0) {
      if (getAudU(escenas[j]) || !escenas[j].continuar_audio) { audIdx = j; break; }
      j--;
    }
  }
  for (let jOff = 0; jOff < escenas.length; jOff++) {
    const scO = escenas[jOff], offS = Number(scO && scO.audio_offset) || 0;
    if (!offS || !getAudU(scO)) continue;
    const iniO = Math.max(0, inicios[jOff] + offS);
    const envO = o.envolventesPorIdx && o.envolventesPorIdx[jOff];
    const durO = (envO && envO.duracion > 0.2) ? envO.duracion : obtenerDuracionClipIdiomaPiro(scO, idmEval);
    if (t >= iniO && t <= iniO + durO + 0.04) { audIdx = jOff; break; }
  }
  const scAud = escenas[audIdx] || scVis;
  const audOffAct = Number(scAud && scAud.audio_offset) || 0;
  const tLocAudRaw = t - Math.max(0, inicios[audIdx] + audOffAct);
  const tLocAud = Math.max(0, tLocAudRaw);
  let durSpanAud = obtenerDuracionClipIdiomaPiro(scAud, idmEval);
  for (let k = audIdx + 1; k < escenas.length; k++) {
    if (escenas[k].continuar_audio && !getAudU(escenas[k])) durSpanAud += obtenerDuracionClipIdiomaPiro(escenas[k], idmEval);
    else break;
  }
  const habId = scAud.hablante !== undefined ? scAud.hablante : scAud.actor;
  const perHab = (bib.personajes || []).find(function(x) { return x.id === habId; }) || null;
  const actsVis = normalizarActoresEscena(scVis);
  const aHab = actsVis.find(function(a) { return a.id === habId; }) || actsVis[0] || null;
  let cabHabAct = aHab ? aHab.cabeza : 'cabeza_base';
  if (aHab && Array.isArray(scVis.eventos_actuacion)) {
    scVis.eventos_actuacion.forEach(function(evH) {
      if (!evH || typeof evH.t !== 'number' || (evH.actorId && evH.actorId !== aHab.id)) return;
      if (tLocVis >= evH.t) {
        if (evH.cabeza) cabHabAct = evH.cabeza;
        else if (evH.angulo && ANGULOS_360_PIRO[evH.angulo]) cabHabAct = ANGULOS_360_PIRO[evH.angulo].cabeza;
      }
    });
  }
  const env = (o.envolventesPorIdx && o.envolventesPorIdx[audIdx]) || o.envolventeActiva || null;
  const modoLS = o.modoLipSync || (g.modo_lipsync === 'volumen' ? 'volumen' : 'visemas');
  const durAudRef = (env && env.duracion > 0.2) ? env.duracion : Math.min(durSpanAud, obtenerDuracionClipIdiomaPiro(scAud, idmEval));
  let boca = 'boca_cerrada';
  if (habId && habId !== 'ninguno' && tLocAudRaw >= 0 && tLocAud <= durSpanAud + 0.05) {
    boca = obtenerBocaLipSyncPiro({ modo: modoLS, tiempoLocal: tLocAud, visemaOffset: Number(esEn ? scAud.visemas_offset_en : scAud.visemas_offset) || 0, envolvente: env, marcas: esEn ? scAud.marcas_voz_en : scAud.marcas_voz, visemas: esEn ? scAud.visemas_en : scAud.visemas, texto: getTxtU(scAud), duracion: durAudRef, personaje: perHab, cabezaKey: cabHabAct });
  }
  const subTxt = getTxtU(scVis).trim() ? getTxtU(scVis) : getTxtU(scAud);
  const ampHablaEval = (habId && habId !== 'ninguno' && tLocAudRaw >= 0 && tLocAud <= durSpanAud + 0.05) ? obtenerAmpSuavizadaEnvPiro(env, tLocAud) : 0;
  return { clipIdx: clipIdx, clipVisual: scVis, tLocalVisual: tLocVis, clipAudioIdx: audIdx, clipAudio: scAud, audioInicioSeg: Math.max(0, inicios[audIdx] + audOffAct), audioActivo: tLocAudRaw >= 0, durSpanAudio: durSpanAud, tLocalAudio: tLocAud, hablanteId: habId, bocaHablante: boca, ampHabla: ampHablaEval, hablandoAhora: Boolean(habId && habId !== 'ninguno' && boca !== 'boca_cerrada'), subtitulo: subTxt };
}

export async function precargarRecursosEpisodioPiro(episodio, biblioteca, opts) {
    const reqMap = new Map();
    const optMap = new Map();
  const errEst = [], errEstDet = [];
  const g = episodio || {}, bib = biblioteca || {};
  const corsOpt = { strictCors: Boolean(opts && opts.strictCors) };
  const clipNumBase = Math.max(1, Number(opts && opts.clipNumBase) || 1);
  const addReq = function(u, lbl, clipNum) { if (u && typeof u === 'string' && u.length > 5 && !reqMap.has(u)) reqMap.set(u, { lbl: lbl || u, clipNum: clipNum || clipNumBase }); };
  const addOpt = function(u, lbl, clipNum) { if (u && typeof u === 'string' && u.length > 5 && !reqMap.has(u) && !optMap.has(u)) optMap.set(u, { lbl: lbl || u, clipNum: clipNum || clipNumBase }); };
  (g.escenas || []).forEach(function(sc, scIdx) {
    const cNum = clipNumBase + scIdx;
    if (sc.modo === 'plano') {
      if (sc.plano_url) { addReq(sc.plano_url, 'Plano clip #' + cNum, cNum); return; }
      const txtPl = 'Clip #' + cNum + ' · plano IA sin imagen';
      errEst.push(txtPl); errEstDet.push({ clipNum: cNum, tipo: 'plano_sin_img', texto: txtPl });
      return;
    }
    const escObj = (bib.escenarios || []).find(function(e) { return e.id === (sc.escenario || g.escenario_id); }) || (bib.escenarios || [])[0];
    const zObj = escObj ? ((escObj.zonas || []).find(function(z) { return z.id === (sc.zona || g.zona_id); }) || (escObj.zonas || [])[0]) : null;
        if (zObj) {
      if (zObj.z1_lejano && zObj.z1_lejano.url) addOpt(zObj.z1_lejano.url, 'Fondo Z1', cNum);
      if (zObj.z2_medio && zObj.z2_medio.url) addReq(zObj.z2_medio.url, 'Fondo Z2', cNum);
      else if (zObj.fondo && zObj.fondo.url) addReq(zObj.fondo.url, 'Fondo Escenario', cNum);
      if (zObj.z4_frente && zObj.z4_frente.url) addOpt(zObj.z4_frente.url, 'Frente Z4', cNum);
      else if (zObj.frente && zObj.frente.url) addOpt(zObj.frente.url, 'Frente', cNum);
      (zObj.elementos_vivos || []).forEach(function(ev) { if (ev && ev.url) addOpt(ev.url, 'Elem vivo', cNum); });
    }
    const tieneCapaEscPre = Boolean(zObj && ((zObj.z1_lejano && zObj.z1_lejano.url) || (zObj.z2_medio && zObj.z2_medio.url) || (zObj.fondo && zObj.fondo.url) || (zObj.z4_frente && zObj.z4_frente.url) || (zObj.frente && zObj.frente.url)));
    if (!tieneCapaEscPre) {
      const escNomPre = escObj ? (escObj.id + ' (' + (escObj.nombre || escObj.id) + ')') : (sc.escenario || g.escenario_id || 'sin_escenario');
      const tSinEsc = 'Clip #' + cNum + ' · escenario ' + escNomPre + ' sin capas cargadas';
      errEst.push(tSinEsc); errEstDet.push({ clipNum: cNum, escenarioId: escObj ? escObj.id : '', tipo: 'escenario_sin_capas', texto: tSinEsc });
    }
    if (sc.prop && String(sc.prop).indexOf('fx_') === 0) {
      const fx = (bib.props || []).find(function(x) { return x.id === sc.prop; });
      if (fx && fx.archivo && fx.archivo.url) addOpt(fx.archivo.url, 'FX ' + sc.prop);
    }
    if (sc.escenario_2) {
      const esc2P = (bib.escenarios || []).find(function(e) { return e.id === sc.escenario_2; });
      const z2P = esc2P ? ((esc2P.zonas || []).find(function(z) { return z.id === (sc.zona_2 || sc.zona || g.zona_id); }) || (esc2P.zonas || [])[0]) : null;
      if (z2P && z2P.z2_medio && z2P.z2_medio.url) addOpt(z2P.z2_medio.url, 'Fondo Split 2');
      else if (z2P && z2P.fondo && z2P.fondo.url) addOpt(z2P.fondo.url, 'Fondo Split 2');
    }
    if (sc.pip_url) addOpt(sc.pip_url, 'PIP clip');
    if (sc.broadcast && sc.broadcast.pip_url) addOpt(sc.broadcast.pip_url, 'PIP clip');
    if (g.broadcast && g.broadcast.pip_url) addOpt(g.broadcast.pip_url, 'PIP episodio');
    if (sc.crowd || g.crowd) { _resolverUrlsCrowdPiro(sc, g, zObj, bib).forEach(function(cu) { addOpt(cu, 'Crowd PNG'); }); }
    const evs = Array.isArray(sc.eventos_actuacion) ? sc.eventos_actuacion : [];
    (Array.isArray(sc.eventos_objetos) ? sc.eventos_objetos : []).forEach(function(eo) {
      if (!eo) return;
      if (eo.url) addReq(eo.url, 'Obj ' + (eo.id || 'url'));
      if (eo.prop) { const prEo = (bib.props || []).find(function(x) { return x.id === eo.prop; }); if (prEo && prEo.archivo && prEo.archivo.url) addReq(prEo.archivo.url, 'Obj ' + eo.prop); }
      if (eo.mascara_url) addReq(eo.mascara_url, 'Masc ' + (eo.id || 'obj'));
      const perEo = (bib.personajes || []).find(function(p) { return p.id === (eo.actorId || sc.actor); });
      if (perEo && perEo.piezas) {
        if (eo.slot && perEo.piezas[eo.slot] && perEo.piezas[eo.slot].url) addReq(perEo.piezas[eo.slot].url, 'ObjSlot ' + eo.slot);
        if (eo.prop && perEo.piezas[eo.prop] && perEo.piezas[eo.prop].url) addReq(perEo.piezas[eo.prop].url, 'ObjPz ' + eo.prop);
        if (eo.mascara_slot && perEo.piezas[eo.mascara_slot] && perEo.piezas[eo.mascara_slot].url) addReq(perEo.piezas[eo.mascara_slot].url, 'MascSlot ' + eo.mascara_slot);
      }
    });
        normalizarActoresEscena(sc).forEach(function(a) {
      const per = (bib.personajes || []).find(function(p) { return p.id === a.id; });
            if (!per) { const tAus = 'Clip #' + cNum + ' · actor ausente (' + a.id + ')'; errEst.push(tAus); errEstDet.push({ clipNum: cNum, actorId: a.id, tipo: 'actor_ausente', texto: tAus }); return; }
      const pzsCheck = per.piezas || {};
      const tieneAlgoVis = Object.keys(pzsCheck).some(function(k) { return pzsCheck[k] && typeof pzsCheck[k].url === 'string' && pzsCheck[k].url.trim().length > 4; });
      if (!tieneAlgoVis) { const tSin = 'Clip #' + cNum + ' · ' + (per.nombre || a.id) + ' sin piezas visibles (rig vacío)'; errEst.push(tSin); errEstDet.push({ clipNum: cNum, actorId: a.id, actorNombre: per.nombre || a.id, tipo: 'rig_sin_piezas', texto: tSin }); return; }
      if (per && per.piezas) {
        const pzs = per.piezas;
        const addPz = function(k, esReq) { const u = k && pzs[k] && pzs[k].url; if (!u) return; if (esReq) addReq(u, per.nombre + ':' + k); else addOpt(u, per.nombre + ':' + k); };
        const ang = resolverAngulo360Piro(a.angulo || sc.angulo);
        const cabK = (ang && ang.cabeza) ? ang.cabeza : (a.cabeza || 'cabeza_base');
        const cueK = resolverCuerpoPiro(per, a.cuerpo, ang);
        const vistaPre = vistaIdDesdeCabezaPiro(cabK, a.angulo || sc.angulo);
        const esV3Pre = Boolean(per.rig_estandar === 'v3');
        const segsPre = resolverSegmentosRigVistaPiro(per, vistaPre, { estrictoV3: esV3Pre });
        const precargarSegsVista = function(sObj, esReqBr) {
          ['pierna_del_sup', 'pierna_del_inf', 'pierna_tras_sup', 'pierna_tras_inf'].forEach(function(k) {
            if (sObj[k] && sObj[k].visibilidad === 'visible' && sObj[k].slotUsado) addPz(sObj[k].slotUsado, false);
          });
          if (esReqBr) {
            if (sObj.brazo_del_sup.slotUsado) addPz(sObj.brazo_del_sup.slotUsado, true);
            if (sObj.brazo_del_ant.slotUsado) addPz(sObj.brazo_del_ant.slotUsado, true);
          } else {
            ['brazo_del_sup', 'brazo_del_ant', 'brazo_tras_sup', 'brazo_tras_ant'].forEach(function(k) {
              if (sObj[k] && sObj[k].visibilidad === 'visible' && sObj[k].slotUsado) addPz(sObj[k].slotUsado, false);
            });
          }
        };
        addPz(cabK, true); addPz(cueK, true); addPz('cuello', false); addPz('cabeza_base', false); addPz('cuerpo_base', false); addPz(resolverTorsoArtPiro(per, cueK, ang, esV3Pre), false);
        const esRigMPre = Boolean(a.modoManos === 'rig_dedos' || per.modo_manos === 'rig_dedos');
        const modBr = resolverModoBrazosPiro(per, a.brazo, a.brazoTras, Boolean(a.prop || a.propPatronV3), { vistaId: vistaPre, estrictoV3: esV3Pre, segmentos: segsPre, requiereManoDel: Boolean(esRigMPre || a.mano), requiereManoTras: Boolean(esRigMPre || (a.manoTras && a.manoTras !== 'ninguno')) });
        precargarSegsVista(segsPre, modBr.brazoDel === 'articulado');
        if (modBr.brazoDel === 'articulado') { addPz('mano_relajada', false); }
        else if (modBr.brazoDel !== 'ninguno') { addPz(modBr.brazoDel, true); }
        if (modBr.brazoTras === 'articulado') { if (segsPre.brazo_tras_sup.slotUsado) addPz(segsPre.brazo_tras_sup.slotUsado, true); if (segsPre.brazo_tras_ant.slotUsado) addPz(segsPre.brazo_tras_ant.slotUsado, true); addPz('mano_trasera', false); if (per.mano_trasera_ref) addPz(per.mano_trasera_ref, false); }
        else if (modBr.brazoTras !== 'ninguno') { addPz(modBr.brazoTras, false); }
        if (a.mano) addPz(String(a.mano).indexOf('mano_') === 0 ? a.mano : ('mano_' + a.mano), false);
        if (a.manoTras && a.manoTras !== 'ninguno') addPz(String(a.manoTras).indexOf('mano_') === 0 ? a.manoTras : ('mano_' + a.manoTras), false);
        addPz('pierna_delantera', false); addPz('pierna_trasera', false);
        if (a.acc) addPz(a.acc, true);
        if (Array.isArray(per.cadenas_extra)) per.cadenas_extra.forEach(function(cd) { if (cd && cd.slot_key) addPz(cd.slot_key, false); });
        const rO = resolverPiezaPerspectiva(per, 'ojos', a.ojos, cabK, { soloPerspectiva: false }); if (rO && rO.url) addReq(rO.url, per.nombre + ':' + rO.key);
        const rOC = resolverPiezaPerspectiva(per, 'ojos', 'ojos_cerrados', cabK, { soloPerspectiva: true, sinFallbackDefault: true }); if (rOC && rOC.url) addOpt(rOC.url, per.nombre + ':' + rOC.key);
        if (a.cejas) { const rC = resolverPiezaPerspectiva(per, 'cejas', a.cejas, cabK, { soloPerspectiva: false }); if (rC && rC.url) addOpt(rC.url, per.nombre + ':' + rC.key); }
        Object.keys(pzs).forEach(function(k) { if (k.indexOf('boca_') === 0 || k.indexOf('cejas_') === 0) addPz(k, false); });
        const poseCusPre = buscarPoseCustomPiro(bib, sc.interaccion);
        if (poseCusPre && Array.isArray(poseCusPre.actores)) {
          poseCusPre.actores.forEach(function(slP) {
            ((slP && slP.frames) || []).forEach(function(frP) {
              if (frP && frP.mano) addPz(frP.mano, false);
            if (frP && frP.manoTras && frP.manoTras !== 'ninguno') addPz(frP.manoTras, false);
              if (frP && frP.ojos) { const rPO = resolverPiezaPerspectiva(per, 'ojos', frP.ojos, cabK, { soloPerspectiva: false }); if (rPO && rPO.url) addOpt(rPO.url, per.nombre + ':' + rPO.key); }
            });
          });
        }
        const actDef = ACTUACIONES_PIRO[a.actuacion || sc.actuacion];
        if (actDef && actDef.mano) addPz(actDef.mano, false);
        if (actDef && actDef.ojos) { const rAO = resolverPiezaPerspectiva(per, 'ojos', actDef.ojos, cabK, { soloPerspectiva: false }); if (rAO && rAO.url) addOpt(rAO.url, per.nombre + ':' + rAO.key); }
        evs.forEach(function(ev) {
          if (!ev || (ev.actorId && ev.actorId !== a.id)) return;
          if (ev.cabeza) addPz(ev.cabeza, false);
          if (ev.angulo && ANGULOS_360_PIRO[ev.angulo]) { addPz(ANGULOS_360_PIRO[ev.angulo].cabeza, false); addPz(ANGULOS_360_PIRO[ev.angulo].cuerpo, false); }
          if (ev.cabeza || ev.angulo) {
            const angEv = ev.angulo ? resolverAngulo360Piro(ev.angulo) : null;
            const vEv = vistaIdDesdeCabezaPiro(ev.cabeza || cabK, ev.angulo);
            precargarSegsVista(resolverSegmentosRigVistaPiro(per, vEv, { estrictoV3: esV3Pre }), false);
            addPz(resolverTorsoArtPiro(per, resolverCuerpoPiro(per, a.cuerpo, angEv), angEv, esV3Pre), false);
          }
          if (ev.mano) addPz(ev.mano, false);
          if (ev.manoTras && ev.manoTras !== 'ninguno') addPz(ev.manoTras, false);
          if (ev.ojos) { const rEO = resolverPiezaPerspectiva(per, 'ojos', ev.ojos, ev.cabeza || cabK, { soloPerspectiva: false }); if (rEO && rEO.url) addOpt(rEO.url, per.nombre + ':' + rEO.key); }
        });
      }
      if (a.prop) {
        const pr = (bib.props || []).find(function(x) { return x.id === a.prop; });
        if (pr && pr.archivo && pr.archivo.url) addReq(pr.archivo.url, 'Prop ' + a.prop);
      }
    });
  });
    const listaReq = Array.from(reqMap.entries());
  const listaOpt = Array.from(optMap.entries());
  const todas = listaReq.map(function(e) { return { u: e[0], lbl: (e[1] && e[1].lbl) || e[1], clipNum: (e[1] && e[1].clipNum) || clipNumBase, req: true }; }).concat(listaOpt.map(function(e) { return { u: e[0], lbl: (e[1] && e[1].lbl) || e[1], clipNum: (e[1] && e[1].clipNum) || clipNumBase, req: false }; }));
  let ok = 0, fail = 0, obligatoriosFail = 0; const faltantes = [], erroresRedCors = [];
  for (let i = 0; i < todas.length; i += 6) {
    const lote = todas.slice(i, i + 6);
    const res = await Promise.all(lote.map(function(it) { return cargarImagenPiro(it.u, corsOpt); }));
    res.forEach(function(im, j) {
      if (im) ok++;
      else {
        fail++;
        if (lote[j].req) { obligatoriosFail++; erroresRedCors.push({ clipNum: lote[j].clipNum, label: lote[j].lbl, url: lote[j].u, tipo: 'red_cors', texto: 'Clip #' + lote[j].clipNum + ' · URL/CORS fallida: ' + lote[j].lbl }); }
        faltantes.push('Clip #' + lote[j].clipNum + ' · ' + lote[j].lbl);
      }
    });
  }
  return { total: todas.length, ok: ok, fail: fail + errEst.length, obligatoriosFail: obligatoriosFail + errEst.length, faltantes: errEst.concat(faltantes), erroresEstructura: errEst, erroresEstructuraDet: errEstDet, erroresRedCors: erroresRedCors };
}

export async function componerEscenaPiro(ctx, params) {
  const sc = params.escena;
  const g = params.episodio || {};
  const bib = params.biblioteca || {};
  const esH = Boolean(params.esHorizontal);
  const W = esH ? 960 : 540;
  const H = esH ? 540 : 960;
  const WOut = Number(params.ancho) || W;
  const HOut = Number(params.alto) || H;
  const hyRegistro = params.hyRegistroPiro;
  let hyModulo=null, hyResultado;
  if (hyRegistro !== undefined) {
    hyModulo=await import('./piro-hibrido-registro-v1.js');
    hyModulo.comprobarRegistroHibridoPiro(hyRegistro);
    if (!sc || sc.modo === 'plano' || (g.cine_fx !== false && sc.cine_fx !== false) ||
      (sc.split_screen && sc.split_screen !== 'ninguno') ||
      normalizarActoresEscena(sc).length !== 1 || normalizarActoresEscena(sc)[0].remoto ||
      WOut !== ctx.canvas.width || HOut !== ctx.canvas.height) {
      throw Object.assign(new Error('hy_ruta_no_admitida'),{codigo:'hy_ruta_no_admitida'});
    }
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; if (typeof ctx.filter === 'string') ctx.filter = 'none'; ctx.clearRect(0, 0, WOut, HOut);
  if (WOut !== W || HOut !== H) ctx.scale(WOut / W, HOut / H);
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, W, H);

  if (!sc) {
    ctx.fillStyle = '#64748b'; ctx.font = '700 18px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('Sin escenas en el timeline', W / 2, H / 2);
    ctx.restore();
    return;
  }

    const idmComp = (params.idioma === 'en' || (!params.idioma && g.idioma_activo === 'en')) ? 'en' : 'es';
  const durEscAct = obtenerDuracionClipIdiomaPiro(sc, idmComp);
  const tEscTop = Number(params.tiempoLocal) || 0, cam25Top = calcularCamara25DPiro(sc, tEscTop, esH, durEscAct);
  if (sc.modo === 'plano' && sc.plano_url) {
    const imPlano = await cargarImagenPiro(sc.plano_url, { strictCors: Boolean(params.modoExportacion) });
    if (imPlano) {
      const r = Math.max(W / imPlano.width, H / imPlano.height) * cam25Top.zoom, dw = imPlano.width * r, dh = imPlano.height * r;
      ctx.save(); ctx.translate(W / 2 + cam25Top.panX * 0.45, H / 2 + cam25Top.panY * 0.65);
      if (cam25Top.rotCam) ctx.rotate((cam25Top.rotCam * Math.PI) / 180);
      ctx.drawImage(imPlano, -dw / 2, -dh / 2, dw, dh); ctx.restore();
    }
  } else {
    const escList = bib.escenarios || [];
    const escObj = escList.find(function(e) { return e.id === (sc.escenario || g.escenario_id); }) || escList[0];
    const zObj = escObj ? ((escObj.zonas || []).find(function(z) { return z.id === (sc.zona || g.zona_id); }) || (escObj.zonas || [])[0]) : null;
        const corsOpt = { strictCors: Boolean(params.modoExportacion) };
    const imZ1 = zObj && zObj.z1_lejano ? await cargarImagenPiro(zObj.z1_lejano.url, corsOpt) : null;
    const imFondo = zObj && ((zObj.z2_medio && zObj.z2_medio.url) ? zObj.z2_medio : zObj.fondo) ? await cargarImagenPiro((zObj.z2_medio && zObj.z2_medio.url) ? zObj.z2_medio.url : zObj.fondo.url, corsOpt) : null;
    const imFrente = zObj && ((zObj.z4_frente && zObj.z4_frente.url) ? zObj.z4_frente : zObj.frente) ? await cargarImagenPiro((zObj.z4_frente && zObj.z4_frente.url) ? zObj.z4_frente.url : zObj.frente.url, corsOpt) : null;
    const vivosZ = (zObj && Array.isArray(zObj.elementos_vivos)) ? zObj.elementos_vivos : [];
    const tEsc = Number(params.tiempoLocal) || 0;
    const cam25 = calcularCamara25DPiro(sc, tEsc, esH, durEscAct);

    const zoom = cam25.zoom, panX = cam25.panX, panY = cam25.panY || 0, rotCam = cam25.rotCam || 0, bgSize = 960 * zoom;
    ctx.save();
    if (rotCam) { ctx.translate(W / 2, H / 2); ctx.rotate((rotCam * Math.PI) / 180); ctx.translate(-W / 2, -H / 2); }
    const cineOn = (g.cine_fx !== false && sc.cine_fx !== false);
    const fullFx = Boolean(params.modoExportacion || params.calidadPreview === 'full' || g.preview_full_fx === true);
    _piroFullFxActivo = fullFx;
    const luzEsc = cineOn ? analizarLuzEscenarioPiro(imFondo || imZ1, escObj, sc) : null;
    const dofZ1 = (cineOn && fullFx) ? Math.min(3.4, 1.0 + Math.max(0, zoom - 1) * 5.2) : 0;
    if (imZ1) {
      const bgZ1 = bgSize * 1.06;
      ctx.save();
      /* dofZ1 aplicado via _dibujarBlurOffscreenPiro */
      if (dofZ1 >= 0.5) _dibujarBlurOffscreenPiro(ctx, imZ1, (W - bgZ1) / 2 + panX * 0.2, (H - bgZ1) / 2 + panY * 0.25, bgZ1, bgZ1, dofZ1); else ctx.drawImage(imZ1, (W - bgZ1) / 2 + panX * 0.2, (H - bgZ1) / 2 + panY * 0.25, bgZ1, bgZ1);
      ctx.restore();
    }
    await dibujarElementosVivosPiro(ctx, vivosZ, 'z1', W, H, panX, zoom, tEsc, corsOpt);
    if (cineOn && luzEsc && imZ1) { ctx.fillStyle = luzEsc.hazeCss; ctx.fillRect(0, 0, W, H); }
    if (imFondo) {
      const dofZ2 = (cineOn && fullFx && zoom >= 1.12) ? Math.min(2.6, (zoom - 1.08) * 6.5) : 0;
      ctx.save();
      /* dofZ2 aplicado via _dibujarBlurOffscreenPiro */
      if (dofZ2 >= 0.4) _dibujarBlurOffscreenPiro(ctx, imFondo, (W - bgSize) / 2 + panX * 0.55, (H - bgSize) / 2 + panY * 0.55, bgSize, bgSize, dofZ2); else ctx.drawImage(imFondo, (W - bgSize) / 2 + panX * 0.55, (H - bgSize) / 2 + panY * 0.55, bgSize, bgSize);
      ctx.restore();
    }
    await dibujarElementosVivosPiro(ctx, vivosZ, 'z2', W, H, panX, zoom, tEsc, corsOpt);
    const crowdPreset = sc.crowd || g.crowd || '';
    if (crowdPreset && crowdPreset !== 'ninguno' && !sc.split_screen) { const crowdUrls = _resolverUrlsCrowdPiro(sc, g, zObj, bib); const usoCrowdPng = crowdUrls.length ? await _dibujarMultitudPng25DPiro(ctx, crowdPreset, W, H, panX, zoom, tEsc, luzEsc, crowdUrls, corsOpt) : false; if (!usoCrowdPng) _dibujarMultitudViva25DPiro(ctx, crowdPreset, W, H, panX, zoom, tEsc, luzEsc); }

        const actores = normalizarActoresEscena(sc);
    const hablanteId = params.hablanteActivoId !== undefined
      ? params.hablanteActivoId
      : (sc.hablante !== undefined ? sc.hablante : sc.actor);
    const bocaActiva = params.bocaHablante || 'boca_cerrada';
    const propsBib = bib.props || [];
        const poseCustomObj = buscarPoseCustomPiro(bib, sc.interaccion);
    const interStdId = (actores.length >= 2 && sc.interaccion && INTERACCIONES_PIRO[sc.interaccion]) ? sc.interaccion : 'ninguna';
    const intercalarBrazos = Boolean((poseCustomObj && poseCustomObj.intercalar) || (interStdId !== 'ninguna' && INTERACCIONES_PIRO[interStdId].intercalar));
    const renderList = [];
    const diagBucketFrame = [];

    for (let i = 0; i < actores.length; i++) {
      const a = actores[i];
      const per = (bib.personajes || []).find(function(p) { return p.id === a.id; });
      if (!per) continue;

      const xBase = esH
        ? (a.posicion === 'izq' ? 275 : (a.posicion === 'der' ? 685 : 480))
        : (a.posicion === 'izq' ? 155 : (a.posicion === 'der' ? 385 : 270));
      const yBase = esH ? 315 : 530;
      const flip = a.posicion === 'der';
      const tPoseEsc = (sc.on2s === false || g.on2s === false) ? tEsc : cuantizarTiempoOn2sPiro(tEsc, 12);
      const inter = poseCustomObj ? evaluarPoseCustomPiro(poseCustomObj, i, tPoseEsc, durEscAct, esH) : (interStdId !== 'ninguna' ? evaluarInteraccionParejaPiro(interStdId, i, tPoseEsc, durEscAct, esH) : null);
      const camIdEsc = (sc && sc.camara) || 'centro';
      const esOtsIzq = camIdEsc === 'ots_izq' && actores.length >= 2;
      const esOtsDer = camIdEsc === 'ots_der' && actores.length >= 2;
      const esActorHombro = (esOtsIzq && i === 0) || (esOtsDer && i === actores.length - 1);
      const scOtsMult = esActorHombro ? 1.56 : ((esOtsIzq || esOtsDer) ? 1.12 : 1);
      const xOtsShift = esActorHombro ? (esOtsIzq ? (esH ? -175 : -118) : (esH ? 175 : 118)) : ((esOtsIzq || esOtsDer) ? (esOtsIzq ? (esH ? -55 : -35) : (esH ? 55 : 35)) : 0);
      const yOtsShift = esActorHombro ? (esH ? 96 : 152) : 0;
      const scPer = (esH ? 0.31 : 0.44) * zoom * scOtsMult * (inter ? (inter.zoomExtra || 1) : 1) * (a.escala || 1);

      let propImg = null;
      if (a.prop) {
        const prObj = propsBib.find(function(x) { return x.id === a.prop; });
        if (prObj && prObj.archivo && prObj.archivo.url) propImg = await cargarImagenPiro(prObj.archivo.url, corsOpt);
      }

      const estaHablando = Boolean(hablanteId && hablanteId !== 'ninguno' && a.id === hablanteId);
      const ampHablaAct = estaHablando ? Math.max(0, Math.min(1, Number(params.ampHabla) || (bocaActiva !== 'boca_cerrada' ? 0.45 : 0))) : 0;
      const esV3Comp = Boolean(params.estrictoV3 || per.rig_estandar === 'v3');
      const anim = evaluarAnimacionActorPiro(a, sc, tEsc, estaHablando, per, ampHablaAct);
      const angActComp = anim.angulo || a.angulo || sc.angulo || '';
      const angObjComp = resolverAngulo360Piro(angActComp);
      const cabActComp = (angObjComp && angObjComp.cabeza) ? angObjComp.cabeza : (anim.cabeza || 'cabeza_base');
      const vistaActComp = vistaIdDesdeCabezaPiro(cabActComp, angActComp);
      const segsComp = resolverSegmentosRigVistaPiro(per, vistaActComp, { estrictoV3: esV3Comp });
      const esRigMComp = Boolean(a.modoManos === 'rig_dedos' || per.modo_manos === 'rig_dedos');
      const modBr = resolverModoBrazosPiro(per, a.brazo, a.brazoTras, Boolean(propImg || a.propPatronV3), { vistaId: vistaActComp, estrictoV3: esV3Comp, segmentos: segsComp, requiereManoDel: Boolean(esRigMComp || a.mano || anim.mano), requiereManoTras: Boolean(esRigMComp || (a.manoTras && a.manoTras !== 'ninguno') || (anim.manoTras && anim.manoTras !== 'ninguno')) });
      const kIntBr = (modBr.brazoDel === 'articulado') ? 1 : 0.45;
      const kIntBrTras = (modBr.brazoTras === 'articulado') ? 1 : 0.45;
      let vecOtro = null;
      if (actores.length > 1) {
        const otroA = actores.find(function(x) { return x.id !== a.id && x.id === hablanteId; }) || actores.find(function(x) { return x.id !== a.id; }) || null;
        if (otroA) {
          const ox = esH ? (otroA.posicion === 'izq' ? 275 : (otroA.posicion === 'der' ? 685 : 480)) : (otroA.posicion === 'izq' ? 155 : (otroA.posicion === 'der' ? 385 : 270));
          const dxRaw = (ox - xBase) * (flip ? -1 : 1);
          vecOtro = { x: Math.max(-0.78, Math.min(0.78, dxRaw / (esH ? 340 : 210))), y: 0 };
        }
      }
      const miradaVec = evaluarMiradaActorPiro(a, sc, tEsc, vecOtro, (sc.id || 'sc') + '_' + a.id, { estaHablando: estaHablando, ojos: (inter && inter.ojos) ? inter.ojos : (anim.ojos || 'neutro') });
      const bocaFinal = (inter && inter.boca && !estaHablando) ? inter.boca : ((anim.actuacionActiva === 'reir' && anim.bocaDef === 'boca_risa') ? 'boca_risa' : (estaHablando ? bocaActiva : (anim.bocaDef || a.boca || 'boca_cerrada')));
      let ojosFinal = (inter && inter.ojos) ? inter.ojos : (anim.ojos || 'neutro');
      if (miradaVec.parpadeoCambio && ojosFinal !== 'ojos_cerrados') {
        const blink = resolverPiezaPerspectiva(per, 'ojos', 'ojos_cerrados', cabActComp, { soloPerspectiva: true, sinFallbackDefault: true });
        if (blink && blink.url) ojosFinal = 'ojos_cerrados';
      }
      const manoFinal = (inter && inter.mano && modBr.brazoDel === 'articulado') ? inter.mano : (anim.mano || '');
      const manoTrasFinal = (inter && inter.manoTras) ? inter.manoTras : (anim.manoTras || a.manoTras || '');
      const objsEvalRaw = evaluarEventosObjetosActorPiro(sc, a.id, tEsc);
      const objetosAncladosAct = [];
      for (let oi = 0; oi < objsEvalRaw.length; oi++) {
        const ob = objsEvalRaw[oi];
        let urlOb = ob.url || '', arteOb = null;
        const piezasOb = per.piezas || {};
        if (!urlOb && ob.slot && piezasOb[ob.slot] && piezasOb[ob.slot].url) { arteOb = piezasOb[ob.slot]; urlOb = arteOb.url; }
        if (!urlOb && ob.prop) {
          const prO = propsBib.find(function(x) { return x.id === ob.prop; });
          if (prO && prO.archivo && prO.archivo.url) { arteOb = prO.archivo; urlOb = arteOb.url; }
          else if (piezasOb[ob.prop] && piezasOb[ob.prop].url) { arteOb = piezasOb[ob.prop]; urlOb = arteOb.url; }
        }
        const puntoOb = ob.punto_agarre_px || (arteOb && (arteOb.punto_agarre_px || (arteOb.anclas_px && arteOb.anclas_px.punto_agarre_px)));
        const imOb = urlOb ? await cargarImagenPiro(urlOb, corsOpt) : null;
        if (!imOb) continue;
        let urlMasc = ob.mascara_url || '';
        if (!urlMasc && ob.mascara_slot && per.piezas && per.piezas[ob.mascara_slot] && per.piezas[ob.mascara_slot].url) urlMasc = per.piezas[ob.mascara_slot].url;
        const imMasc = urlMasc ? await cargarImagenPiro(urlMasc, corsOpt) : null;
        let contactoGrip = null;
        if (ob.conservar_pose && ob.prevEstado && (ob.anclaje === 'mano_tras' || ob.anclaje === 'mano_del') && (ob.prevEstado.anclaje === 'bolsillo' || ob.prevEstado.anclaje === 'escena')) {
          const tC = ob.t_evento;
          const tPC = (sc.on2s === false || g.on2s === false) ? tC : cuantizarTiempoOn2sPiro(tC, 12);
          const intC = poseCustomObj ? evaluarPoseCustomPiro(poseCustomObj, i, tPC, durEscAct, esH) : (interStdId !== 'ninguna' ? evaluarInteraccionParejaPiro(interStdId, i, tPC, durEscAct, esH) : null);
          const anC = evaluarAnimacionActorPiro(a, sc, tC, estaHablando, per, ampHablaAct);
          const esDelC = ob.anclaje === 'mano_del';
          const kBrC = esDelC ? kIntBr : kIntBrTras;
          const rCueC = (Number(a.rotCuerpo) || 0) + (anC.rotCuerpo || 0) + (intC ? (intC.rotCuerpo || 0) : 0);
          const rBrC = (esDelC ? (anC.rotBrazo || 0) : (anC.rotBrazoTras || 0)) + (intC ? ((esDelC ? (intC.rotBrazo || 0) : (intC.rotBrazoTras || 0)) * kBrC) : 0);
          const rAntC = (esDelC ? (anC.rotAntebrazo || 0) : (anC.rotAntebrazoTras || 0)) + (intC ? ((esDelC ? (intC.rotAntebrazo || 0) : (intC.rotAntebrazoTras || 0)) * kBrC) : 0);
          const rManC = (esDelC ? (anC.rotMano || 0) : (anC.rotManoTras || 0)) + (intC ? ((esDelC ? (intC.rotMano || 0) : (intC.rotManoTras || 0)) * kBrC) : 0);
          const wrC = calcularWristEnRigPiro(per, anC.cabeza || 'cabeza_base', esDelC, rCueC, rBrC, rAntC, rManC);
          const ptPrev = ob.prevEstado.anclaje === 'bolsillo' ? wrC.mvS({ x: (Number(ob.prevEstado.x) || 520) + (Number(ob.prevEstado.dx) || 0), y: (Number(ob.prevEstado.y) || 860) + (Number(ob.prevEstado.dy) || 0) }) : { x: (Number(ob.prevEstado.x) || 500) + (Number(ob.prevEstado.dx) || 0), y: (Number(ob.prevEstado.y) || 800) + (Number(ob.prevEstado.dy) || 0) };
          const rotPrev = (Number(ob.prevEstado.rot) || 0) + (ob.prevEstado.anclaje === 'bolsillo' ? wrC.rotSpine : 0);
          const radInv = (-wrC.rot * Math.PI) / 180;
          const ddxC = ptPrev.x - wrC.x, ddyC = ptPrev.y - wrC.y;
          let lDx = ddxC * Math.cos(radInv) - ddyC * Math.sin(radInv), lDy = ddxC * Math.sin(radInv) + ddyC * Math.cos(radInv), lRot = rotPrev - wrC.rot;
          if (ob.tieneGripExplicito && ob.t_transicion > 0) {
            const kTr = evaluarCurvaPiro('easeInOut', Math.min(1, Math.max(0, (tEsc - tC) / ob.t_transicion)));
            lDx = lDx + ((Number(ob.dx) || 0) - lDx) * kTr; lDy = lDy + ((Number(ob.dy) || 0) - lDy) * kTr; lRot = lRot + ((Number(ob.rot) || 0) - lRot) * kTr;
          }
          contactoGrip = { dx: lDx, dy: lDy, rot: lRot };
        }
        objetosAncladosAct.push(Object.assign({}, ob, { img: imOb, punto_agarre_px: Array.isArray(puntoOb) && puntoOb.length === 2 && puntoOb.every(Number.isFinite) ? puntoOb : null, mascaraImg: imMasc, contactoGrip: contactoGrip, esLienzoCompleto: Boolean(!ob.size && imOb.width === 1000 && imOb.height === 1600) }));
      }

      renderList.push({ per: per, cfg: {
        cabeza: anim.cabeza || 'cabeza_base',
        cuerpo: a.cuerpo || 'cuerpo_base',
        ojos: ojosFinal,
        miradaVec: miradaVec,
        angulo360: anim.angulo || a.angulo || sc.angulo || '',
        cejas: anim.cejas || a.cejas || '',
        cejasOffsetY: anim.cejasOffsetY || 0,
        lagAccCab: anim.lagAccCab || 0,
        smearAmt: anim.smearAmt || 0,
        goboActor: (sc.gobo || g.gobo || ''),
        tEscGobo: tEsc,
        blurActorPx: esActorHombro ? 3.2 : ((cineOn && actores.length >= 2 && (camIdEsc === 'rack_focus' || sc.rack_focus === true) && hablanteId && hablanteId !== 'ninguno' && !estaHablando) ? (2.4 * Math.min(1, tEsc / 0.35)) : 0),
        oscurecerActor: esActorHombro ? 0.32 : 0,
        fullFxBlur: fullFx,
        _otsOrden: esActorHombro ? 2 : 1,
        boca: bocaFinal,
        ampHabla: ampHablaAct,
        brazoDel: modBr.brazoDel,
        brazoTras: modBr.brazoTras,
              mano: manoFinal,
      manoTras: manoTrasFinal,
      modoManos: a.modoManos || '',
      manoOrient: a.manoOrient || '',
      manoTrasOrient: a.manoTrasOrient || '',
      dedosDel: a.dedosDel || null,
      dedosTras: a.dedosTras || null,
      actuacionActiva: anim.actuacionActiva || '',
      caminataSpans: anim.caminataSpans || [], perfilCaminata: anim.perfilCaminata || null, tEvalCaminata: Number.isFinite(anim.tEvalCaminata) ? anim.tEvalCaminata : tEsc,
      stepDtCaminata: anim.stepDtCaminata || (1 / 24),
      forzarManoSuelta: Boolean(a.mano),
        forzarManoTrasSuelta: Boolean(manoTrasFinal && manoTrasFinal !== 'ninguno'),
        acc: a.acc || '',
                modoPiernas: a.modoPiernas || 'auto',
        rotCuerpo: (Number(a.rotCuerpo) || 0) + (anim.rotCuerpo || 0) + (inter ? (inter.rotCuerpo || 0) : 0),
        rotMusloDel: (anim.rotMusloDel || 0) + (inter ? (inter.rotMusloDel || 0) : 0),
        rotRodillaDel: (anim.rotRodillaDel || 0) + (inter ? (inter.rotRodillaDel || 0) : 0),
        rotMusloTras: (anim.rotMusloTras || 0) + (inter ? (inter.rotMusloTras || 0) : 0),
        rotRodillaTras: (anim.rotRodillaTras || 0) + (inter ? (inter.rotRodillaTras || 0) : 0),
        rotCab: (anim.rotCab || 0) + (inter ? (inter.rotCab || 0) : 0),
        rotBrazo: (anim.rotBrazo || 0) + (inter ? (inter.rotBrazo || 0) * kIntBr : 0),
        rotAntebrazo: (anim.rotAntebrazo || 0) + (inter ? (inter.rotAntebrazo || 0) * kIntBr : 0),
        rotMano: (anim.rotMano || 0) + (inter ? (inter.rotMano || 0) * kIntBr : 0),
        rotBrazoTras: (anim.rotBrazoTras || 0) + (inter ? (inter.rotBrazoTras || 0) * kIntBrTras : 0),
        rotAntebrazoTras: (anim.rotAntebrazoTras || 0) + (inter ? (inter.rotAntebrazoTras || 0) * kIntBrTras : 0),
        rotManoTras: (anim.rotManoTras || 0) + (inter ? (inter.rotManoTras || 0) * kIntBrTras : 0),
        rotCadenas: (inter && inter.rotCadenas) ? inter.rotCadenas : {},
        tCadena: tEsc,
        vidaCadenas: sc.vida_auto !== false,
        objetosAnclados: objetosAncladosAct,
        scaleX: (anim.scaleX || 1) * (inter ? (inter.scaleX || 1) : 1),
        scaleY: (anim.scaleY || 1) * (inter ? (inter.scaleY || 1) : 1),
                offsetY: (anim.offsetY || 0) + (Number(a.offsetY) || 0) + (inter ? (inter.offsetY || 0) : 0),
              propId: a.prop || a.propPatronV3 || '',
        propPatronV3: a.propPatronV3 || '',
        propImg: propImg,
        estrictoV3: esV3Comp,
        soloPerspectiva: Boolean(params.soloPerspectiva || esV3Comp),
        _segsResueltos: segsComp,
        _capsResueltas: modBr.caps,
        panXActor: panX * (esActorHombro ? 0.92 : 0.45),
        panYActor: panY,
        x: xBase + xOtsShift + (Number(a.offsetX) || 0) + (inter ? (inter.offsetX || 0) : 0) + panX * (esActorHombro ? 0.92 : 0.45),
        y: yBase + yOtsShift + panY,
        scale: scPer,
        flipX: (function() { const ag = resolverAngulo360Piro(anim.angulo || a.angulo || sc.angulo); return ag ? Boolean(ag.flipAuto) : flip; })(),
        modoExportacion: Boolean(params.modoExportacion),
        soloCabezaDiag: Boolean(params.soloCabezaDiag),
        hocicoIdentidad: Boolean(params.hocicoIdentidad),
        mostrarDiagMuneca: Boolean(params.mostrarDiagMuneca),
        _remotoCfg: a.remoto ? { esc: a.escenarioRemoto || '', zona: a.zonaRemota || '', lbl: a.pipLabel || (per.nombre || 'EN VIVO') } : null,
        _diagBucket: diagBucketFrame
      }});
    }
    renderList.sort(function(ra, rb) { return (ra.cfg._otsOrden || 1) - (rb.cfg._otsOrden || 1); });
    const renderMain = renderList.filter(r=>!r.cfg._remotoCfg);
    const renderRem = renderList.filter(r=>r.cfg._remotoCfg);
    const usoSplit = (sc.split_screen && sc.split_screen !== 'ninguno' && renderMain.length >= 2) ? await _dibujarSplitScreenPiro(ctx, sc, g, bib, W, H, esH, tEsc, durEscAct, params, luzEsc, cineOn, renderMain) : false;
    // Una sola ruta para el plano principal; Split omite el PiP.
    const sombraPisoOn = (g.sombra_piso !== false && sc.sombra_piso !== false);
    if (usoSplit) { /* Split-Screen ya compuso ambos paneles */ }
    else if (intercalarBrazos && renderMain.length >= 2) {
      if (sombraPisoOn) { for (let i = 0; i < renderMain.length; i++) _dibujarSombraPisoActorPiro(ctx, renderMain[i].cfg, luzEsc, renderMain[i].per); }
      for (let i = 0; i < renderMain.length; i++) await _dibujarActorCinematograficoPiro(ctx, renderMain[i].per, Object.assign({}, renderMain[i].cfg, { soloCapa: 'base' }), W, H, luzEsc, cineOn, WOut, HOut);
      for (let i = 0; i < renderMain.length; i++) await _dibujarActorCinematograficoPiro(ctx, renderMain[i].per, Object.assign({}, renderMain[i].cfg, { soloCapa: 'brazo_frente' }), W, H, luzEsc, cineOn, WOut, HOut);
    } else {
      if (sombraPisoOn) { for (let i = 0; i < renderMain.length; i++) _dibujarSombraPisoActorPiro(ctx, renderMain[i].cfg, luzEsc, renderMain[i].per); }
      if (hyModulo) {
        try {
          const {per,cfg}=renderMain[0] || {};
          if (!per || !cfg) throw Object.assign(new Error('hy_actor_no_disponible'),{codigo:'hy_actor_no_disponible'});
          const datos={escenaId:String(sc.id||''),actorId:String(per.id),tiempoLocal:tEsc,
            camara:[zoom,panX,panY,rotCam],
            colocacion:[cfg.x,cfg.y,cfg.scale,Boolean(cfg.flipX)],
            boca:String(cfg.boca||''),pose:[cfg.cabeza,cfg.angulo360,cfg.actuacionActiva,cfg.mano,cfg.manoTras,
              cfg.rotCab,cfg.rotBrazo,cfg.rotAntebrazo,cfg.rotMano,cfg.rotBrazoTras,cfg.rotAntebrazoTras,
              cfg.rotCuerpo,cfg.rotMusloDel,cfg.rotRodillaDel,cfg.rotMusloTras,cfg.rotRodillaTras,
              cfg.scaleX,cfg.scaleY,cfg.offsetY,cfg.ojos,cfg.miradaVec].map(v=>v??null),
            modoExportacion:Boolean(params.modoExportacion)};
          if (hyRegistro.accion === 'capturar') {
            hyResultado=await hyModulo.captarPasadaHibridaPiro(ctx,hyRegistro,datos,
              (ca,observador,diag)=>_dibujarActorCinematograficoPiro(ca,per,
                Object.assign({},cfg,{_observeHyRootPiro:observador,_diagBucket:diag}),W,H,luzEsc,cineOn,WOut,HOut));
            await _dibujarActorCinematograficoPiro(ctx,per,cfg,W,H,luzEsc,cineOn,WOut,HOut);
          } else {
            hyResultado=await hyModulo.reinsertarPasadaHibridaPiro(ctx,hyRegistro,datos);
          }
        } catch(e) { ctx.restore(); ctx.restore(); throw e; }
      } else {
        for (let i = 0; i < renderMain.length; i++) await _dibujarActorCinematograficoPiro(ctx, renderMain[i].per, renderMain[i].cfg, W, H, luzEsc, cineOn, WOut, HOut);
      }
    }
    if (renderRem.length && !usoSplit) {
      const rr=renderRem[0], r=rr.cfg._remotoCfg;
      const pw=esH?246:186, ph=esH?168:228, px=W-pw-(esH?22:14), py=esH?52:66;
      const escR=escList.find(e=>e.id===(r.esc || sc.escenario_2 || ''));
      const zs=escR && Array.isArray(escR.zonas) ? escR.zonas : [];
      const z=zs.find(o=>o.id===(r.zona || sc.zona_2 || 'zona_01')) || zs[0];
      const recurso=z && ((z.z2_medio && z.z2_medio.url) ? z.z2_medio : z.fondo);
      const bg=recurso && recurso.url ? await cargarImagenPiro(recurso.url,corsOpt) : null;
      ctx.save();
      try {
        ctx.fillStyle='#0f172a';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px,py,pw,ph,7); else ctx.rect(px,py,pw,ph);
        ctx.clip(); ctx.fillRect(px,py,pw,ph);
        if (bg) {
          const k=Math.max(pw/bg.width,ph/bg.height);
          ctx.drawImage(bg,px+(pw-bg.width*k)/2,py+(ph-bg.height*k)/2,bg.width*k,bg.height*k);
        }
        await dibujarMarionetaPiro(ctx,rr.per,Object.assign({},rr.cfg,{x:px+pw*0.5,y:py+ph*0.94,scale:esH?0.25:0.30,flipX:false}));
        ctx.fillStyle='rgba(12,20,38,0.88)'; ctx.fillRect(px,py+ph-22,pw,22);
        ctx.fillStyle='#ef4444'; ctx.beginPath(); ctx.arc(px+10,py+ph-11,3.5,0,Math.PI*2); ctx.fill();
        ctx.fillStyle='#f8fafc'; ctx.font='800 10px system-ui'; ctx.textAlign='left'; ctx.textBaseline='middle';
        ctx.fillText(String(r.lbl||'ENLACE').toUpperCase().slice(0,22),px+18,py+ph-11);
      } finally { ctx.restore(); }
      ctx.save();
      try {
        ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(px - 2, py - 2, pw + 4, ph + 4, 8); else ctx.rect(px - 2, py - 2, pw + 4, ph + 4);
        ctx.stroke();
      } finally { ctx.restore(); }
    }

    _ultimoDiagFramePiro = { t: Number((tEsc || 0).toFixed(3)), panXCam: Number((panX * 0.45).toFixed(2)), clipId: sc.id || '', escenario: escObj ? escObj.id : '', escenarioNombre: escObj ? (escObj.nombre || escObj.id) : '', zona: zObj ? zObj.id : '', soloCabezaDiag: Boolean(params.soloCabezaDiag), actores: diagBucketFrame };
    if (imFrente) {
      const dofZ4 = (cineOn && fullFx) ? Math.min(3.8, 1.4 + Math.max(0, zoom - 1) * 5.8) : 0;
      ctx.save();
      /* dofZ4 aplicado via _dibujarBlurOffscreenPiro */
      if (dofZ4 >= 0.5) _dibujarBlurOffscreenPiro(ctx, imFrente, (W - bgSize) / 2 + panX * 1.32, (H - bgSize) / 2 + panY * 0.85, bgSize, bgSize, dofZ4); else ctx.drawImage(imFrente, (W - bgSize) / 2 + panX * 1.32, (H - bgSize) / 2 + panY * 0.85, bgSize, bgSize);
      ctx.restore();
    }
    await dibujarElementosVivosPiro(ctx, vivosZ, 'z4', W, H, panX, zoom, tEsc, corsOpt);

    // Ícono FX flotante (si el prop de escena es un fx_*)
    if (sc.prop && String(sc.prop).indexOf('fx_') === 0) {
      const fxObj = propsBib.find(function(x) { return x.id === sc.prop; });
      if (fxObj && fxObj.archivo && fxObj.archivo.url) {
                const imFx = await cargarImagenPiro(fxObj.archivo.url, corsOpt);
        if (imFx) ctx.drawImage(imFx, esH ? 710 : 330, esH ? 70 : 185, 130, 130);
      }
    }
  }

    if (sc.modo !== 'plano' || !sc.plano_url) ctx.restore();
  const cinePostOn = (g.cine_fx !== false && sc.cine_fx !== false);
  const goboPost = sc.gobo || g.gobo || '';
  if (goboPost && goboPost !== 'ninguno') _dibujarGoboAnimadoPiro(ctx, goboPost, W, H, tEscTop, false);
  const fullFxPost = Boolean(params.modoExportacion || params.calidadPreview === 'full' || g.preview_full_fx === true);
  if (cinePostOn && fullFxPost && g.bloom_fx !== false && sc.bloom_fx !== false) _aplicarBloomHalationPiro(ctx, W, H, 0.24);
  if (cinePostOn) _dibujarGranoFilmicoPiro(ctx, W, H, tEscTop, 0.042);
  const vigFinal = Math.max(cam25Top.vignette || 0, cinePostOn ? 0.14 : 0);
  if (vigFinal > 0.01) {
    const grdV = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.26, W / 2, H / 2, Math.max(W, H) * 0.72);
    grdV.addColorStop(0, 'rgba(0,0,0,0)'); grdV.addColorStop(1, 'rgba(0,0,0,' + vigFinal.toFixed(2) + ')');
    ctx.fillStyle = grdV; ctx.fillRect(0, 0, W, H);
  }
  const hudCfgAct = sc.broadcast || g.broadcast || null;
  if (hudCfgAct && hudCfgAct.modo && hudCfgAct.modo !== 'ninguno') await _dibujarBroadcastHudPiro(ctx, hudCfgAct, sc, W, H, esH, tEscTop, { strictCors: Boolean(params.modoExportacion) });
  const esEnSub = (params.idioma === 'en') || (!params.idioma && g.idioma_activo === 'en');
  const txtDefSub = esEnSub ? ((sc.texto_en && String(sc.texto_en).trim()) ? sc.texto_en : (sc.texto || '')) : (sc.texto || '');
  const txtSub = params.subtituloOverride !== undefined ? params.subtituloOverride : txtDefSub;
  dibujarSubtituloPiro(ctx, txtSub, W, H, esH, normalizarSubCfgPiro(g.sub_cfg, params.subCfg || sc.sub_cfg, esH), { t: tEscTop, dur: durEscAct });

  if (params.safeZones) {
    ctx.save();
    if (esH) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)'; ctx.setLineDash([10, 8]);
      ctx.strokeRect(48, 28, W - 96, H - 56);
    } else {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(0, 768, 540, 192);
      ctx.fillRect(455, 420, 85, 348);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.55)'; ctx.setLineDash([8, 6]);
      ctx.strokeRect(10, 80, 440, 680);
    }
    ctx.restore();
  }
  ctx.restore();
  return hyResultado;
}
