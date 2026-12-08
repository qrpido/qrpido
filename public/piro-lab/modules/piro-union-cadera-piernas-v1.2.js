/**
 * =============================================================================
 * PIRO STUDIO · GRUPO RIGIDO DE CADERA, PELVIS Y RODILLAS v1.2 (Laboratorio)
 * =============================================================================
 * Modulo independiente de laboratorio (NO modifica piro-compositor.js,
 * piro-fabrica.html, piro-editor.html ni la rama 23a80a99).
 *
 * Resuelve de raiz el defecto visual en patadas altas (90°+), carreras y
 * sentadas ("se abren las nalgas y aparecen costuras negras cruzando cadera,
 * entrepierna y rodillas") para CUALQUIER personaje y vestuario:
 *
 *   1. Arquitectura de 2 subgrupos unificados (estandar 2D profesional):
 *      - Subgrupo A (fondo): unifica `pelvis + muslo_tras + pantorrilla_tras`
 *        en una sola silueta continua con contorno exterior unico -> 0 grietas
 *        y 0 costuras internas en la nalga trasera y rodilla trasera.
 *      - Subgrupo B (frente): unifica `pelvis + muslo_del + pantorrilla_del`
 *        en una sola silueta continua con contorno exterior unico -> 0 grietas
 *        y 0 costuras internas en la cadera/nalga delantera y rodilla delantera
 *        aun a -96°/-110°, preservando al mismo tiempo la linea limpia de
 *        separacion cuando la pierna delantera cruza frente a la trasera.
 *   2. Distribucion biomecanica del giro (`distribuirGiroPatadaPiro`):
 *      - Cuando el muslo sube fuerte (ej. -96°), la pelvis acompana ~22%
 *        (tope +-24°) y el faldon del saco sigue ~65% del giro pelvico para
 *        evitar quiebres antinaturales o bordes rectos rigidos.
 *   3. Buferes locales acotados y reutilizables (sin lienzos completos por
 *      cuadro) + soporte para `lineasPermitidas` (botas, dobladillos, bolsillos).
 *   4. Identidad RGBA garantizada en ruta clasica cuando no hay descriptor.
 *
 * 100% HTML5 Canvas 2D nativo, Offline-First, cero dependencias externas.
 * =============================================================================
 */

export const PIRO_UNION_CADERA_PIERNAS_VERSION = 'union-cadera-piernas-v1.2';

function crearCanvas2D_(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('Se requiere entorno Canvas 2D (navegador u OffscreenCanvas).');
}

function medianaNum_(arr, def) {
  if (!arr || !arr.length) return def;
  const s = arr.slice().sort(function(a, b) { return a - b; });
  return s[Math.floor(s.length / 2)];
}

function rotarPunto_(pt, piv, degCw) {
  const rad = ((Number(degCw) || 0) * Math.PI) / 180;
  const ca = Math.cos(rad), sa = Math.sin(rad);
  const dx = pt.x - piv.x, dy = pt.y - piv.y;
  return { x: piv.x + dx * ca - dy * sa, y: piv.y + dx * sa + dy * ca };
}

// -----------------------------------------------------------------------------
// EDT 2D exacta (Felzenszwalb & Huttenlocher)
// -----------------------------------------------------------------------------
function edt1d_(f, n, dOut, vBuf, zBuf) {
  let k = 0;
  vBuf[0] = 0; zBuf[0] = -1e20; zBuf[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[vBuf[k]] + vBuf[k] * vBuf[k])) / (2 * q - 2 * vBuf[k]);
    while (s <= zBuf[k]) {
      k--;
      s = ((f[q] + q * q) - (f[vBuf[k]] + vBuf[k] * vBuf[k])) / (2 * q - 2 * vBuf[k]);
    }
    k++; vBuf[k] = q; zBuf[k] = s; zBuf[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (zBuf[k + 1] < q) k++;
    const diff = q - vBuf[k];
    dOut[q] = diff * diff + f[vBuf[k]];
  }
}

function edt2dExacta_(mask, w, h, scOpt) {
  const INF = 1e12;
  const n = w * h;
  const grid = (scOpt && scOpt.grid && scOpt.grid.length >= n) ? scOpt.grid : new Float64Array(n);
  for (let i = 0; i < n; i++) grid[i] = mask[i] ? INF : 0;
  const maxDim = Math.max(w, h);
  const f = (scOpt && scOpt.f && scOpt.f.length >= maxDim) ? scOpt.f : new Float64Array(maxDim);
  const d = (scOpt && scOpt.d && scOpt.d.length >= maxDim) ? scOpt.d : new Float64Array(maxDim);
  const v = (scOpt && scOpt.v && scOpt.v.length >= maxDim) ? scOpt.v : new Int32Array(maxDim);
  const z = (scOpt && scOpt.z && scOpt.z.length >= maxDim + 1) ? scOpt.z : new Float64Array(maxDim + 1);

  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d_(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) f[x] = grid[row + x];
    edt1d_(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[row + x] = Math.sqrt(Math.max(0, d[x]));
  }
  return grid;
}

function etiquetarFondoExterior_(alphaData, alphaUmbral, w, h, scOpt) {
  const n = w * h;
  const ext = (scOpt && scOpt.ext && scOpt.ext.length >= n) ? scOpt.ext : new Uint8Array(n);
  ext.fill(0, 0, n);
  const q = (scOpt && scOpt.q && scOpt.q.length >= n) ? scOpt.q : new Int32Array(n);
  let head = 0, tail = 0;
  const push = function(idx) {
    if (!ext[idx] && alphaData[idx * 4 + 3] <= alphaUmbral) {
      ext[idx] = 1; q[tail++] = idx;
    }
  };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + (w - 1)); }
  while (head < tail) {
    const cur = q[head++];
    const x = cur % w, y = (cur - x) / w;
    if (x > 0) push(cur - 1);
    if (x + 1 < w) push(cur + 1);
    if (y > 0) push(cur - w);
    if (y + 1 < h) push(cur + w);
  }
  return ext;
}

/**
 * Reparte biomecanicamente el angulo objetivo de una patada o zancada entre
 * pelvis, muslo y faldon del saco para que la cadera acompane el impulso y el
 * muslo no cargue 96° en solitario.
 */
export function distribuirGiroPatadaPiro(anguloObjetivoMusloDeg, opts) {
  const o = opts || {};
  const angObj = Number(anguloObjetivoMusloDeg) || 0;
  const rotCuerpo = Number(o.rotCuerpoDeg) || 0;
  const modoApoyo = String(o.modoApoyo || 'auto');
  const fraccionPelvis = Number.isFinite(Number(o.fraccionPelvis)) ? Number(o.fraccionPelvis) : 0.22;
  const maxPelvisDeg = Number.isFinite(Number(o.maxPelvisDeg)) ? Number(o.maxPelvisDeg) : 24;
  const fraccionTorsoDoble = Number.isFinite(Number(o.fraccionTorsoEnDobleApoyo)) ? Number(o.fraccionTorsoEnDobleApoyo) : 0.38;
  const maxPelvisTorsoDeg = Number.isFinite(Number(o.maxPelvisDobleApoyoDeg)) ? Number(o.maxPelvisDobleApoyoDeg) : 16;
  const umbralPatadaDeg = Number.isFinite(Number(o.umbralPatadaDeg)) ? Number(o.umbralPatadaDeg) : 28;
  const factorFaldon = Number.isFinite(Number(o.factorFaldon)) ? Number(o.factorFaldon) : 0.65;
  const angMusloTrasMundo = Number(o.anguloMusloTrasMundoDeg) || 0;

  // 1. Giro de pelvis impulsado por patada / elevacion de pierna
  let pelPatada = angObj * fraccionPelvis;
  if (pelPatada > maxPelvisDeg) pelPatada = maxPelvisDeg;
  if (pelPatada < -maxPelvisDeg) pelPatada = -maxPelvisDeg;

  // 2. Acoplamiento cintura-torso en doble apoyo (evita que el saco se despegue
  //    de la espalda baja al inclinarse adelante en guardia o punetazo)
  let pelTorso = rotCuerpo * fraccionTorsoDoble;
  if (pelTorso > maxPelvisTorsoDeg) pelTorso = maxPelvisTorsoDeg;
  if (pelTorso < -maxPelvisTorsoDeg) pelTorso = -maxPelvisTorsoDeg;

  // Mezcla suave entre regimen doble apoyo (torso) y regimen patada (muslo):
  // - Si rotCuerpoDeg === 0 y no se fuerza modoApoyo='ambos', conserva 100% el
  //   comportamiento v1.1 en patadas (-21.12° a -96°).
  let rotPelvis = pelPatada;
  let regimen = 'patada';
  const absMus = Math.abs(angObj);
  if (modoApoyo === 'ambos' || (modoApoyo === 'auto' && Math.abs(rotCuerpo) > 1e-4)) {
    if (absMus <= umbralPatadaDeg) {
      rotPelvis = pelTorso;
      regimen = 'doble_apoyo_acoplado_torso';
    } else {
      const u = Math.min(1, (absMus - umbralPatadaDeg) / 22);
      const s = u * u * (3 - 2 * u);
      rotPelvis = pelTorso * (1 - s) + pelPatada * s;
      regimen = s >= 0.99 ? 'patada' : 'transicion_torso_a_patada';
    }
  }

  const rotMusloDelLocal = angObj - rotPelvis;
  const rotMusloTrasLocal = angMusloTrasMundo - rotPelvis;
  const rotFaldon = rotPelvis * factorFaldon;

  return {
    regimenPelvis: regimen,
    anguloObjetivoMusloDelMundoDeg: Number(angObj.toFixed(2)),
    rotCuerpoDeg: Number(rotCuerpo.toFixed(2)),
    rotPelvisDeg: Number(rotPelvis.toFixed(2)),
    rotMusloDelLocalDeg: Number(rotMusloDelLocal.toFixed(2)),
    rotMusloTrasLocalDeg: Number(rotMusloTrasLocal.toFixed(2)),
    rotFaldonDeg: Number(rotFaldon.toFixed(2))
  };
}

/**
 * Normaliza el descriptor universal de cadera + piernas.
 * Agnostico al personaje: cualquier paleta, grosor de tinta o proporciones.
 */
export function normalizarDescriptorCaderaPiernasPiro(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pz = raw.piezas || {};
  if (!pz.pelvis || !pz.musloDel || !pz.pantorrillaDel) {
    throw new Error('DESCRIPTOR_CADERA_INVALIDO: faltan pelvis, musloDel o pantorrillaDel.');
  }
  const pv = raw.pivotes || {};
  if (!pv.pelvis || !pv.caderaDel || !pv.rodillaDel) {
    throw new Error('DESCRIPTOR_CADERA_INVALIDO: faltan pivotes pelvis, caderaDel o rodillaDel.');
  }
  const wCad = Number(raw.anchoCaderaPx) || 72;
  const wRod = Number(raw.anchoRodillaPx) || Math.round(wCad * 0.78);
  const tCfg = raw.estiloTinta || {};
  const colorRgb = Array.isArray(tCfg.colorRgb) && tCfg.colorRgb.length >= 3
    ? [Number(tCfg.colorRgb[0]) || 0, Number(tCfg.colorRgb[1]) || 0, Number(tCfg.colorRgb[2]) || 0]
    : [15, 22, 32];
  const grosorPx = Math.max(1, Math.min(14, Number(tCfg.grosorPx) || 5));
  const toleranciaColor = Math.max(20, Math.min(120, Number(tCfg.toleranciaColor) || 68));
  const lp = raw.lineasPermitidas || {};

  return {
    id: String(raw.id || 'cadera_piernas'),
    familia: 'cadena_rigida_cadera_piernas',
    width: Number(raw.width) || pz.pelvis.naturalWidth || pz.pelvis.width || 1000,
    height: Number(raw.height) || pz.pelvis.naturalHeight || pz.pelvis.height || 1600,
    piezas: {
      pelvis: pz.pelvis,
      musloDel: pz.musloDel,
      pantorrillaDel: pz.pantorrillaDel,
      musloTras: pz.musloTras || null,
      pantorrillaTras: pz.pantorrillaTras || null,
      faldon: pz.faldon || null
    },
    pivotes: {
      pelvis: { x: Number(pv.pelvis.x), y: Number(pv.pelvis.y) },
      caderaDel: { x: Number(pv.caderaDel.x), y: Number(pv.caderaDel.y) },
      rodillaDel: { x: Number(pv.rodillaDel.x), y: Number(pv.rodillaDel.y) },
      caderaTras: pv.caderaTras ? { x: Number(pv.caderaTras.x), y: Number(pv.caderaTras.y) } : { x: Number(pv.caderaDel.x), y: Number(pv.caderaDel.y) },
      rodillaTras: pv.rodillaTras ? { x: Number(pv.rodillaTras.x), y: Number(pv.rodillaTras.y) } : { x: Number(pv.rodillaDel.x), y: Number(pv.rodillaDel.y) },
      faldon: pv.faldon ? { x: Number(pv.faldon.x), y: Number(pv.faldon.y) } : { x: Number(pv.pelvis.x), y: Number(pv.pelvis.y) }
    },
    anchoCaderaPx: wCad,
    anchoRodillaPx: wRod,
    estiloTinta: { colorRgb: colorRgb, grosorPx: grosorPx, toleranciaColor: toleranciaColor },
    lineasPermitidas: {
      pelvis: lp.pelvis || null,
      musloDel: lp.musloDel || null,
      pantorrillaDel: lp.pantorrillaDel || null,
      musloTras: lp.musloTras || null,
      pantorrillaTras: lp.pantorrillaTras || null
    }
  };
}

/**
 * Separa localmente el relleno de la tinta de borde en una pieza de la cadena
 * (recortada a su bounding-box opaco para ahorrar memoria en movil).
 * Preserva el alfa 100% intacto y propaga el color interior mas cercano via BFS.
 */
function prepararPiezaSinTinta_(imgPieza, permMaskImg, desc) {
  if (!imgPieza) return null;
  const W = desc.width, H = desc.height;
  const tInk = desc.estiloTinta.grosorPx;
  const inkRgb = desc.estiloTinta.colorRgb;
  const tolColor = desc.estiloTinta.toleranciaColor;

  const fullC = crearCanvas2D_(W, H);
  const fCtx = fullC.getContext('2d', { willReadFrequently: true });
  fCtx.drawImage(imgPieza, 0, 0, W, H);
  const fullD = fCtx.getImageData(0, 0, W, H).data;

  // Bounding-box opaco con margen de seguridad
  let minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (fullD[(y * W + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const pad = Math.ceil(tInk + 6);
  const ox = Math.max(0, minX - pad);
  const oy = Math.max(0, minY - pad);
  const sw = Math.min(W - ox, (maxX - minX + 1) + pad * 2);
  const sh = Math.min(H - oy, (maxY - minY + 1) + pad * 2);

  const tileC = crearCanvas2D_(sw, sh);
  const tCtx = tileC.getContext('2d', { willReadFrequently: true });
  tCtx.drawImage(fullC, ox, oy, sw, sh, 0, 0, sw, sh);
  const imgData = tCtx.getImageData(0, 0, sw, sh);
  const d = imgData.data;

  let permData = null, permTileC = null, pOutData = null;
  if (permMaskImg) {
    const pC = crearCanvas2D_(sw, sh);
    const pCtx = pC.getContext('2d', { willReadFrequently: true });
    pCtx.drawImage(permMaskImg, ox, oy, sw, sh, 0, 0, sw, sh);
    permData = pCtx.getImageData(0, 0, sw, sh).data;
    permTileC = crearCanvas2D_(sw, sh);
    pOutData = permTileC.getContext('2d').createImageData(sw, sh);
  }

  const n = sw * sh;
  const opMask = new Uint8Array(n);
  for (let i = 0; i < n; i++) opMask[i] = d[i * 4 + 3] > 20 ? 1 : 0;
  const distExt = edt2dExacta_(opMask, sw, sh);

  const lumaInk = 0.299 * inkRgb[0] + 0.587 * inkRgb[1] + 0.114 * inkRgb[2];
  const lumasInt = [];
  for (let i = 0; i < n; i++) {
    if (!opMask[i] || distExt[i] <= tInk + 3.5) continue;
    const k = i * 4;
    const dInk = Math.hypot(d[k] - inkRgb[0], d[k + 1] - inkRgb[1], d[k + 2] - inkRgb[2]);
    if (dInk > 35) lumasInt.push(0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]);
  }
  const lumaFill = medianaNum_(lumasInt, 110);
  const lumaThr = lumaInk + 0.48 * Math.max(20, lumaFill - lumaInk);

  const isInk = new Uint8Array(n);
  const hasFill = new Uint8Array(n);
  const q = new Int32Array(n);
  let head = 0, tail = 0, stripped = 0;

  for (let i = 0; i < n; i++) {
    if (!opMask[i]) continue;
    const k = i * 4;
    const enPerm = Boolean(permData && permData[k + 3] > 128);
    if (enPerm && pOutData) {
      pOutData.data[k] = d[k]; pOutData.data[k + 1] = d[k + 1]; pOutData.data[k + 2] = d[k + 2]; pOutData.data[k + 3] = d[k + 3];
    }
    if (!enPerm && distExt[i] <= tInk + 3.0) {
      const dInk = Math.hypot(d[k] - inkRgb[0], d[k + 1] - inkRgb[1], d[k + 2] - inkRgb[2]);
      const lumaPx = 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2];
      if (dInk < tolColor || lumaPx < lumaThr) {
        isInk[i] = 1; stripped++; continue;
      }
    }
    if (distExt[i] > tInk + 1.5 && !enPerm) {
      hasFill[i] = 1; q[tail++] = i;
    }
  }
  if (permTileC && pOutData) permTileC.getContext('2d').putImageData(pOutData, 0, 0);

  if (stripped > 0 && tail > 0) {
    const fillBuf = new Uint8Array(n * 3);
    for (let i = 0; i < tail; i++) {
      const idx = q[i];
      fillBuf[idx * 3] = d[idx * 4]; fillBuf[idx * 3 + 1] = d[idx * 4 + 1]; fillBuf[idx * 3 + 2] = d[idx * 4 + 2];
    }
    const vis = new Uint8Array(hasFill);
    while (head < tail) {
      const cur = q[head++];
      const x = cur % sw, y = (cur - x) / sw;
      const r0 = fillBuf[cur * 3], g0 = fillBuf[cur * 3 + 1], b0 = fillBuf[cur * 3 + 2];
      const vec = [
        x > 0 ? cur - 1 : -1,
        x + 1 < sw ? cur + 1 : -1,
        y > 0 ? cur - sw : -1,
        y + 1 < sh ? cur + sw : -1
      ];
      for (let vi = 0; vi < 4; vi++) {
        const nb = vec[vi];
        if (nb >= 0 && !vis[nb] && opMask[nb]) {
          vis[nb] = 1;
          fillBuf[nb * 3] = r0; fillBuf[nb * 3 + 1] = g0; fillBuf[nb * 3 + 2] = b0;
          if (isInk[nb]) { d[nb * 4] = r0; d[nb * 4 + 1] = g0; d[nb * 4 + 2] = b0; }
          q[tail++] = nb;
        }
      }
    }
  }

  tCtx.putImageData(imgData, 0, 0);
  return { fillTile: tileC, permTile: permTileC, ox: ox, oy: oy, w: sw, h: sh, pixelesTintaSeparados: stripped };
}

/**
 * Prepara y cachea el grupo completo de cadera + piernas (se llama UNA VEZ por personaje/vista).
 */
export function prepararGrupoCaderaPiernasPiro(descriptorRaw) {
  const desc = normalizarDescriptorCaderaPiernasPiro(descriptorRaw);
  if (!desc) return null;

  const prep = {
    pelvis: prepararPiezaSinTinta_(desc.piezas.pelvis, desc.lineasPermitidas.pelvis, desc),
    musloDel: prepararPiezaSinTinta_(desc.piezas.musloDel, desc.lineasPermitidas.musloDel, desc),
    pantorrillaDel: prepararPiezaSinTinta_(desc.piezas.pantorrillaDel, desc.lineasPermitidas.pantorrillaDel, desc),
    musloTras: prepararPiezaSinTinta_(desc.piezas.musloTras, desc.lineasPermitidas.musloTras, desc),
    pantorrillaTras: prepararPiezaSinTinta_(desc.piezas.pantorrillaTras, desc.lineasPermitidas.pantorrillaTras, desc)
  };

  return {
    version: PIRO_UNION_CADERA_PIERNAS_VERSION,
    descriptor: desc,
    prep: prep,
    _scratch: {
      subCanvas: crearCanvas2D_(desc.width, desc.height),
      permCanvas: crearCanvas2D_(desc.width, desc.height),
      outCanvas: crearCanvas2D_(desc.width, desc.height)
    }
  };
}

/**
 * Ruta clasica exacta (sin descriptor): dibuja las piezas de tren inferior sin
 * unificacion de contornos (identidad RGBA 100% garantizada).
 */
export function renderizarCaderaPiernasClasicoPiro(ctx, piezas, pivotes, pose, opts) {
  const o = opts || {};
  const p = pose || {};
  const W = Number(o.width) || (piezas.pelvis && (piezas.pelvis.naturalWidth || piezas.pelvis.width)) || 1000;
  const H = Number(o.height) || (piezas.pelvis && (piezas.pelvis.naturalHeight || piezas.pelvis.height)) || 1600;
  const flipX = Boolean(p.flipX);
  const flipPx = Number.isFinite(Number(p.flipPivotX)) ? Number(p.flipPivotX) : W * 0.5;
  const rad = function(d) { return ((Number(d) || 0) * Math.PI) / 180; };

  const drawChain = function(musImg, panImg, pCad, pRod, rotM, rotR) {
    if (!musImg) return;
    ctx.save();
    ctx.translate(pCad.x, pCad.y);
    ctx.rotate(rad(rotM));
    ctx.translate(-pCad.x, -pCad.y);
    ctx.drawImage(musImg, 0, 0, W, H);
    if (panImg) {
      ctx.translate(pRod.x, pRod.y);
      ctx.rotate(rad(rotR));
      ctx.translate(-pRod.x, -pRod.y);
      ctx.drawImage(panImg, 0, 0, W, H);
    }
    ctx.restore();
  };

  ctx.save();
  if (flipX) { ctx.translate(flipPx, 0); ctx.scale(-1, 1); ctx.translate(-flipPx, 0); }
  ctx.translate(pivotes.pelvis.x, pivotes.pelvis.y);
  ctx.rotate(rad(p.rotPelvisDeg || 0));
  ctx.translate(-pivotes.pelvis.x, -pivotes.pelvis.y);

  if (piezas.musloTras) {
    drawChain(piezas.musloTras, piezas.pantorrillaTras, pivotes.caderaTras, pivotes.rodillaTras, p.rotMusloTrasDeg || 0, p.rotRodillaTrasDeg || 0);
  }
  ctx.drawImage(piezas.pelvis, 0, 0, W, H);
  drawChain(piezas.musloDel, piezas.pantorrillaDel, pivotes.caderaDel, pivotes.rodillaDel, p.rotMusloDelDeg || 0, p.rotRodillaDelDeg || 0);
  ctx.restore();
}

/**
 * Compone y entinta un subgrupo (pelvis + 1 pierna completa) sobre su ROI
 * acotado exacto (bounding-box de los pixeles activos de ese subgrupo).
 */
function renderizarSubgrupoPierna_(grupo, lado, pose, rotPelDeg, rotMusDeg, rotRodDeg) {
  const desc = grupo.descriptor;
  const W = desc.width, H = desc.height;
  const pv = desc.pivotes;
  const pelP = grupo.prep.pelvis;
  const musP = lado === 'tras' ? grupo.prep.musloTras : grupo.prep.musloDel;
  const panP = lado === 'tras' ? grupo.prep.pantorrillaTras : grupo.prep.pantorrillaDel;
  const pCad = lado === 'tras' ? pv.caderaTras : pv.caderaDel;
  const pRod = lado === 'tras' ? pv.rodillaTras : pv.rodillaDel;
  if (!pelP || !musP) return null;

  const flipX = Boolean(pose.flipX);
  const flipPx = Number.isFinite(Number(pose.flipPivotX)) ? Number(pose.flipPivotX) : W * 0.5;
  const rad = function(d) { return ((Number(d) || 0) * Math.PI) / 180; };

  const sc = grupo._scratch;
  const subC = sc.subCanvas;
  const sCtx = subC.getContext('2d', { willReadFrequently: true });
  sCtx.setTransform(1, 0, 0, 1, 0, 0);
  sCtx.clearRect(0, 0, W, H);

  const aplicarCadena = function(ctx, drawPel, drawMus, drawPan) {
    ctx.save();
    if (flipX) { ctx.translate(flipPx, 0); ctx.scale(-1, 1); ctx.translate(-flipPx, 0); }
    ctx.translate(pv.pelvis.x, pv.pelvis.y);
    ctx.rotate(rad(rotPelDeg));
    ctx.translate(-pv.pelvis.x, -pv.pelvis.y);
    drawPel();
    ctx.translate(pCad.x, pCad.y);
    ctx.rotate(rad(rotMusDeg));
    ctx.translate(-pCad.x, -pCad.y);
    drawMus();
    if (drawPan) {
      ctx.translate(pRod.x, pRod.y);
      ctx.rotate(rad(rotRodDeg));
      ctx.translate(-pRod.x, -pRod.y);
      drawPan();
    }
    ctx.restore();
  };

  // 1. Pintar rellenos separados de pelvis + muslo + pantorrilla
  aplicarCadena(
    sCtx,
    function() { sCtx.drawImage(pelP.fillTile, pelP.ox, pelP.oy, pelP.w, pelP.h); },
    function() { sCtx.drawImage(musP.fillTile, musP.ox, musP.oy, musP.w, musP.h); },
    panP ? function() { sCtx.drawImage(panP.fillTile, panP.ox, panP.oy, panP.w, panP.h); } : null
  );

  // 2. Calcular ROI acotado real de pixeles opacos de este subgrupo
  const fullImg = sCtx.getImageData(0, 0, W, H);
  const fd = fullImg.data;
  let minX = W, maxX = -1, minY = H, maxY = -1;
  for (let y = 0; y < H; y++) {
    const rowOff = y * W;
    for (let x = 0; x < W; x++) {
      if (fd[(rowOff + x) * 4 + 3] > 16) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return null;

  const tInk = desc.estiloTinta.grosorPx;
  const pad = Math.ceil(tInk + 4);
  const rx0 = Math.max(0, minX - pad);
  const ry0 = Math.max(0, minY - pad);
  const rw = Math.min(W - rx0, (maxX - minX + 1) + pad * 2);
  const rh = Math.min(H - ry0, (maxY - minY + 1) + pad * 2);

  const roiData = sCtx.getImageData(rx0, ry0, rw, rh).data;

  // 3. Opcional: lineas internas permitidas (ej. borde de bota, bolsillo)
  let permRoi = null;
  if (pelP.permTile || musP.permTile || (panP && panP.permTile)) {
    const pCtx = sc.permCanvas.getContext('2d', { willReadFrequently: true });
    pCtx.setTransform(1, 0, 0, 1, 0, 0);
    pCtx.clearRect(rx0, ry0, rw, rh);
    aplicarCadena(
      pCtx,
      function() { if (pelP.permTile) pCtx.drawImage(pelP.permTile, pelP.ox, pelP.oy, pelP.w, pelP.h); },
      function() { if (musP.permTile) pCtx.drawImage(musP.permTile, musP.ox, musP.oy, musP.w, musP.h); },
      panP ? function() { if (panP.permTile) pCtx.drawImage(panP.permTile, panP.ox, panP.oy, panP.w, panP.h); } : null
    );
    permRoi = pCtx.getImageData(rx0, ry0, rw, rh).data;
  }

  // 4. EDT exacta solo sobre el ROI acotado para trazar el contorno exterior unico
  const n = rw * rh;
  const extBg = etiquetarFondoExterior_(roiData, 128, rw, rh);
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) solid[i] = extBg[i] ? 0 : 1;
  const distIn = edt2dExacta_(solid, rw, rh);

  const inkR = desc.estiloTinta.colorRgb[0];
  const inkG = desc.estiloTinta.colorRgb[1];
  const inkB = desc.estiloTinta.colorRgb[2];

  const outC = crearCanvas2D_(rw, rh);
  const outCtx = outC.getContext('2d');
  const outImg = outCtx.createImageData(rw, rh);
  const od = outImg.data;

  for (let i = 0; i < n; i++) {
    const k = i * 4;
    const a = roiData[k + 3];
    if (a === 0) continue;
    let r = roiData[k], g = roiData[k + 1], b = roiData[k + 2];
    if (permRoi && permRoi[k + 3] > 0) {
      const pa = permRoi[k + 3] / 255;
      r = r * (1 - pa) + permRoi[k] * pa;
      g = g * (1 - pa) + permRoi[k + 1] * pa;
      b = b * (1 - pa) + permRoi[k + 2] * pa;
    }
    let sw = (tInk + 0.5) - distIn[i];
    if (sw > 0) {
      if (sw > 1) sw = 1;
      r = r * (1 - sw) + inkR * sw;
      g = g * (1 - sw) + inkG * sw;
      b = b * (1 - sw) + inkB * sw;
    }
    od[k] = Math.round(r); od[k + 1] = Math.round(g); od[k + 2] = Math.round(b); od[k + 3] = a;
  }
  outCtx.putImageData(outImg, 0, 0);

  // Conservar mascara binaria de lineasPermitidas sobre el ROI (dilatada 1px por AA)
  // para que auditarSubgrupoCaderaRodillaPiro() descuente costuras/botas licitas.
  let permMask = null;
  if (permRoi) {
    permMask = new Uint8Array(n);
    for (let ly = 0; ly < rh; ly++) {
      for (let lx = 0; lx < rw; lx++) {
        if (permRoi[(ly * rw + lx) * 4 + 3] > 48) {
          for (let dy = -1; dy <= 1; dy++) {
            const ny = ly + dy;
            if (ny < 0 || ny >= rh) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = lx + dx;
              if (nx < 0 || nx >= rw) continue;
              permMask[ny * rw + nx] = 1;
            }
          }
        }
      }
    }
  }

  return {
    canvas: outC,
    roi: { x: rx0, y: ry0, w: rw, h: rh },
    permMask: permMask,
    tieneLineasPermitidas: Boolean(permMask)
  };
}

/**
 * Renderiza el grupo completo de cadera + piernas (Subgrupo A trasero+pelvis
 * debajo, Subgrupo B delantero+pelvis encima, mas faldon opcional acompañando
 * el giro pelvico). Si `grupoPreparado` es null -> ruta clasica identica.
 */
export function renderizarGrupoCaderaPiernasPiro(targetCtx, grupoPreparado, pose, fallbackOpt) {
  const p = pose || {};
  if (!grupoPreparado || !grupoPreparado.descriptor) {
    if (fallbackOpt && fallbackOpt.piezas && fallbackOpt.pivotes) {
      renderizarCaderaPiernasClasicoPiro(targetCtx, fallbackOpt.piezas, fallbackOpt.pivotes, p, fallbackOpt);
    }
    return { modo: 'clasico_sin_descriptor', tiempoMs: 0, biomecanica: null };
  }

  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const desc = grupoPreparado.descriptor;

  // Distribucion biomecanica automatica si `autoRepartoPelvis !== false` y no vino rotPelvisDeg explicita
  let bio = null;
  let rotPelDeg = Number(p.rotPelvisDeg) || 0;
  let rotMusDelDeg = Number(p.rotMusloDelDeg) || 0;
  let rotMusTrasDeg = Number(p.rotMusloTrasDeg) || 0;
  let rotFaldonDeg = Number(p.rotFaldonDeg) || 0;

  if (p.autoRepartoPelvis !== false && p.rotPelvisDeg === undefined) {
    bio = distribuirGiroPatadaPiro(rotMusDelDeg, {
      rotCuerpoDeg: p.rotCuerpoDeg,
      modoApoyo: p.modoApoyo,
      anguloMusloTrasMundoDeg: rotMusTrasDeg,
      fraccionPelvis: p.fraccionPelvis,
      maxPelvisDeg: p.maxPelvisDeg,
      fraccionTorsoEnDobleApoyo: p.fraccionTorsoEnDobleApoyo,
      maxPelvisDobleApoyoDeg: p.maxPelvisDobleApoyoDeg,
      factorFaldon: p.factorFaldon
    });
    rotPelDeg = bio.rotPelvisDeg;
    rotMusDelDeg = bio.rotMusloDelLocalDeg;
    rotMusTrasDeg = bio.rotMusloTrasLocalDeg;
    rotFaldonDeg = bio.rotFaldonDeg;
  }

  const rotRodDelDeg = Number(p.rotRodillaDelDeg) || 0;
  const rotRodTrasDeg = Number(p.rotRodillaTrasDeg) || 0;

  const subTras = desc.piezas.musloTras
    ? renderizarSubgrupoPierna_(grupoPreparado, 'tras', p, rotPelDeg, rotMusTrasDeg, rotRodTrasDeg)
    : null;
  const subDel = renderizarSubgrupoPierna_(grupoPreparado, 'del', p, rotPelDeg, rotMusDelDeg, rotRodDelDeg);

  if (targetCtx) {
    if (subTras) targetCtx.drawImage(subTras.canvas, subTras.roi.x, subTras.roi.y);
    if (subDel) targetCtx.drawImage(subDel.canvas, subDel.roi.x, subDel.roi.y);

    // Faldon opcional del saco acompañando el giro pelvico sin rigidez
    if (desc.piezas.faldon) {
      const W = desc.width, H = desc.height;
      const flipX = Boolean(p.flipX);
      const flipPx = Number.isFinite(Number(p.flipPivotX)) ? Number(p.flipPivotX) : W * 0.5;
      const pFal = desc.pivotes.faldon;
      targetCtx.save();
      if (flipX) { targetCtx.translate(flipPx, 0); targetCtx.scale(-1, 1); targetCtx.translate(-flipPx, 0); }
      targetCtx.translate(pFal.x, pFal.y);
      targetCtx.rotate((rotFaldonDeg * Math.PI) / 180);
      targetCtx.translate(-pFal.x, -pFal.y);
      targetCtx.drawImage(desc.piezas.faldon, 0, 0, W, H);
      targetCtx.restore();
    }
  }

  // Calcular TODOS los pivotes efectivos en pose (respetando exactamente flipX!)
  const Wp = desc.width;
  const flipX = Boolean(p.flipX);
  const flipPx = Number.isFinite(Number(p.flipPivotX)) ? Number(p.flipPivotX) : Wp * 0.5;
  const aplicarFlip = function(pt) {
    if (!pt) return null;
    const xOut = flipX ? (2 * flipPx - pt.x) : pt.x;
    return { x: Number(xOut.toFixed(2)), y: Number(pt.y.toFixed(2)) };
  };
  const calcularCadenaPiv = function(pCad, pRod, rotMusLocal) {
    const cadRot = rotarPunto_(pCad, desc.pivotes.pelvis, rotPelDeg);
    const rodEnMus = rotarPunto_(pRod, pCad, rotMusLocal);
    const rodRot = rotarPunto_(rodEnMus, desc.pivotes.pelvis, rotPelDeg);
    return { cadera: aplicarFlip(cadRot), rodilla: aplicarFlip(rodRot) };
  };

  const pPelPose = aplicarFlip(desc.pivotes.pelvis);
  const cadDelPose = calcularCadenaPiv(desc.pivotes.caderaDel, desc.pivotes.rodillaDel, rotMusDelDeg);
  const cadTrasPose = calcularCadenaPiv(desc.pivotes.caderaTras, desc.pivotes.rodillaTras, rotMusTrasDeg);

  const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  return {
    modo: 'union_cadera_piernas_2subgrupos',
    version: PIRO_UNION_CADERA_PIERNAS_VERSION,
    flipX: flipX,
    tiempoMs: Number((t1 - t0).toFixed(2)),
    biomecanica: bio || {
      rotPelvisDeg: rotPelDeg,
      rotMusloDelLocalDeg: rotMusDelDeg,
      rotMusloTrasLocalDeg: rotMusTrasDeg,
      rotFaldonDeg: rotFaldonDeg
    },
    subgrupoTras: subTras,
    subgrupoDel: subDel,
    pivotesPose: {
      pelvis: pPelPose,
      caderaDel: cadDelPose.cadera,
      rodillaDel: cadDelPose.rodilla,
      caderaTras: cadTrasPose.cadera,
      rodillaTras: cadTrasPose.rodilla
    }
  };
}

/**
 * Audita un subgrupo (ej. `subgrupoDel` o `subgrupoTras`) verificando que a
 * cualquier angulo de patada (0° a 110°):
 *   - 0 grietas/huecos encerrados en la zona de cadera/nalga y rodilla.
 *   - 0 pixeles de costura/tinta negra interna atravesando cadera o rodilla.
 */
export function auditarSubgrupoCaderaRodillaPiro(subgrupo, pivotesZona, cfg) {
  if (!subgrupo || !subgrupo.canvas) {
    return { ok: false, motivosFallo: ['SUBGRUPO_VACIO'] };
  }
  const c = cfg || {};
  const tInk = Number(c.grosorTintaPx) || 5;
  const inkRgb = Array.isArray(c.colorTintaRgb) ? c.colorTintaRgb : [9, 33, 53];
  const fillRgb = Array.isArray(c.colorRellenoRgb) ? c.colorRellenoRgb : [71, 85, 105];
  const radioCadera = Number(c.radioCaderaPx || c.radioZonaPx) || 64;
  const radioRodilla = Number(c.radioRodillaPx || c.radioZonaPx) || 64;

  const rw = subgrupo.roi.w, rh = subgrupo.roi.h;
  const ox = subgrupo.roi.x, oy = subgrupo.roi.y;
  const d = subgrupo.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, rw, rh).data;
  const n = rw * rh;

  // Combinar mascara de lineasPermitidas del subgrupo + mascara externa opcional (en lienzo completo o ROI)
  let permMask = subgrupo.permMask && subgrupo.permMask.length === n ? subgrupo.permMask : null;
  if (c.mascaraPermitida) {
    const extM = new Uint8Array(n);
    if (permMask) extM.set(permMask);
    const mImg = c.mascaraPermitida;
    const mW = mImg.naturalWidth || mImg.width || 0;
    const mH = mImg.naturalHeight || mImg.height || 0;
    if (mW > 0 && mH > 0) {
      const mC = crearCanvas2D_(rw, rh);
      const mCtx = mC.getContext('2d', { willReadFrequently: true });
      if (mW === rw && mH === rh) mCtx.drawImage(mImg, 0, 0, rw, rh);
      else mCtx.drawImage(mImg, ox, oy, rw, rh, 0, 0, rw, rh);
      const mD = mCtx.getImageData(0, 0, rw, rh).data;
      for (let i = 0; i < n; i++) {
        if (mD[i * 4 + 3] > 64) extM[i] = 1;
      }
      permMask = extM;
    }
  }

  const extBg = etiquetarFondoExterior_(d, 128, rw, rh);
  const notExt = new Uint8Array(n);
  for (let i = 0; i < n; i++) notExt[i] = extBg[i] ? 0 : 1;
  const distExt = edt2dExacta_(notExt, rw, rh);

  const evaluarZona = function(pt, radio) {
    if (!pt) return { grietasPx: 0, tintaInternaPx: 0, tintaPermitidaDescontadaPx: 0 };
    let grietas = 0, tintaInt = 0, tintaPermDesc = 0;
    const lx0 = Math.max(0, Math.floor(pt.x - ox - radio));
    const ly0 = Math.max(0, Math.floor(pt.y - oy - radio));
    const lx1 = Math.min(rw - 1, Math.ceil(pt.x - ox + radio));
    const ly1 = Math.min(rh - 1, Math.ceil(pt.y - oy + radio));
    for (let ly = ly0; ly <= ly1; ly++) {
      const dy = (oy + ly) - pt.y;
      for (let lx = lx0; lx <= lx1; lx++) {
        const dx = (ox + lx) - pt.x;
        if (dx * dx + dy * dy > radio * radio) continue;
        const i = ly * rw + lx;
        const k = i * 4;
        if (d[k + 3] <= 128 && !extBg[i]) { grietas++; continue; }
        if (d[k + 3] > 200 && distExt[i] > tInk + 2.5) {
          const dInk = Math.hypot(d[k] - inkRgb[0], d[k + 1] - inkRgb[1], d[k + 2] - inkRgb[2]);
          const dFill = Math.hypot(d[k] - fillRgb[0], d[k + 1] - fillRgb[1], d[k + 2] - fillRgb[2]);
          if (dInk < 55 && dFill > 35) {
            if (permMask && permMask[i] === 1) tintaPermDesc++;
            else tintaInt++;
          }
        }
      }
    }
    return { grietasPx: grietas, tintaInternaPx: tintaInt, tintaPermitidaDescontadaPx: tintaPermDesc };
  };

  const zCad = evaluarZona(pivotesZona && pivotesZona.cadera, radioCadera);
  const zRod = evaluarZona(pivotesZona && pivotesZona.rodilla, radioRodilla);
  const motivos = [];
  if (zCad.grietasPx > 0) motivos.push('GRIETAS_CADERA (' + zCad.grietasPx + ' px)');
  if (zCad.tintaInternaPx > 0) motivos.push('COSTURA_INTERNA_CADERA (' + zCad.tintaInternaPx + ' px)');
  if (zRod.grietasPx > 0) motivos.push('GRIETAS_RODILLA (' + zRod.grietasPx + ' px)');
  if (zRod.tintaInternaPx > 0) motivos.push('COSTURA_INTERNA_RODILLA (' + zRod.tintaInternaPx + ' px)');

  // Control opcional de desborde superior de pelvis fuera del torso (detecta aleta trasera)
  let desbordeTorso = null;
  if (c.torsoCanvas && Number.isFinite(Number(c.yDobladilloSacoPx))) {
    desbordeTorso = auditarDesbordePelvisVsTorsoPiro(subgrupo, c.torsoCanvas, {
      yDobladilloSacoPx: Number(c.yDobladilloSacoPx),
      alturaBandaPx: c.alturaBandaDesbordePx,
      toleranciaPx: c.toleranciaDesbordePelvisPx
    });
    if (!desbordeTorso.ok) {
      motivos.push('DESBORDE_PELVIS_FUERA_TORSO (' + desbordeTorso.bordePelvisSobresalientePx + ' px)');
    }
  }

  return {
    version: PIRO_UNION_CADERA_PIERNAS_VERSION,
    ok: motivos.length === 0,
    descontoLineasPermitidas: Boolean(permMask),
    cadera: zCad,
    rodilla: zRod,
    desbordeTorso: desbordeTorso,
    motivosFallo: motivos
  };
}

/**
 * Audita que ningun pixel opaco de la parte superior de `pelvis_pantalon`
 * sobresalga por fuera de la silueta del torso/saco por encima de la linea
 * del dobladillo (`yDobladilloSacoPx`). Elimina el defecto de "aleta trasera"
 * cuando el personaje se inclina hacia adelante (+10° / +16°) en combate.
 */
export function auditarDesbordePelvisVsTorsoPiro(subgrupo, torsoCanvas, cfg) {
  if (!subgrupo || !subgrupo.canvas || !torsoCanvas) {
    return {
      version: PIRO_UNION_CADERA_PIERNAS_VERSION,
      ok: false,
      bordePelvisSobresalientePx: -1,
      motivosFallo: ['FALTAN_LIENZOS_SUBGRUPO_O_TORSO']
    };
  }
  const c = cfg || {};
  const yDob = Math.round(Number(c.yDobladilloSacoPx));
  if (!Number.isFinite(yDob)) {
    return {
      version: PIRO_UNION_CADERA_PIERNAS_VERSION,
      ok: false,
      bordePelvisSobresalientePx: -1,
      motivosFallo: ['FALTA_Y_DOBLADILLO_SACO_PX']
    };
  }
  const altBanda = Math.max(12, Math.round(Number(c.alturaBandaPx) || 90));
  const tolPx = Math.max(0, Number(c.toleranciaPx) || 0);
  const yTop = Math.max(0, yDob - altBanda);

  const rw = subgrupo.roi.w, rh = subgrupo.roi.h;
  const ox = subgrupo.roi.x, oy = subgrupo.roi.y;
  const pData = subgrupo.canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, rw, rh).data;

  // Leer la region exacta del ROI sobre torsoCanvas
  const tW = torsoCanvas.naturalWidth || torsoCanvas.width;
  const tH = torsoCanvas.naturalHeight || torsoCanvas.height;
  const tCropC = crearCanvas2D_(rw, rh);
  const tCtx = tCropC.getContext('2d', { willReadFrequently: true });
  tCtx.clearRect(0, 0, rw, rh);
  tCtx.drawImage(torsoCanvas, ox, oy, rw, rh, 0, 0, rw, rh);
  const tData = tCtx.getImageData(0, 0, rw, rh).data;

  let sobresalientePx = 0;
  let maxSobresalienteIzqPx = 0;
  let maxSobresalienteDerPx = 0;
  let filasConDesborde = 0;

  const lyIni = Math.max(0, yTop - oy);
  const lyFin = Math.min(rh - 1, yDob - 1 - oy);

  for (let ly = lyIni; ly <= lyFin; ly++) {
    // Rango horizontal del torso en esta fila
    let tMinX = rw, tMaxX = -1;
    for (let lx = 0; lx < rw; lx++) {
      if (tData[(ly * rw + lx) * 4 + 3] > 64) {
        if (lx < tMinX) tMinX = lx;
        if (lx > tMaxX) tMaxX = lx;
      }
    }
    let filaDesb = false;
    for (let lx = 0; lx < rw; lx++) {
      const idx = (ly * rw + lx) * 4;
      if (pData[idx + 3] > 128 && tData[idx + 3] <= 64) {
        sobresalientePx++;
        filaDesb = true;
        if (tMaxX >= tMinX) {
          if (lx < tMinX) maxSobresalienteIzqPx = Math.max(maxSobresalienteIzqPx, tMinX - lx);
          else if (lx > tMaxX) maxSobresalienteDerPx = Math.max(maxSobresalienteDerPx, lx - tMaxX);
        }
      }
    }
    if (filaDesb) filasConDesborde++;
  }

  const ok = sobresalientePx <= tolPx;
  return {
    version: PIRO_UNION_CADERA_PIERNAS_VERSION,
    ok: ok,
    bandaEvaluadaY: { desde: yTop, hasta: yDob },
    bordePelvisSobresalientePx: sobresalientePx,
    maxSobresalienteIzqPx: maxSobresalienteIzqPx,
    maxSobresalienteDerPx: maxSobresalienteDerPx,
    filasConDesborde: filasConDesborde,
    toleranciaPx: tolPx,
    motivosFallo: ok ? [] : ['BORDE_PELVIS_SOBRESALE_TORSO (' + sobresalientePx + ' px)']
  };
}
