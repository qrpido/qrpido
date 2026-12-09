/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR Y SOLVER DE SUELO v1.6 (OPT-IN UNA VISTA) v1.4
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (CHG-401 Rev 5 · Lote 2):
 *   1. Activacion estrictamente explicita (`activo === true` obligatorio).
 *      Si el personaje no declara `_suelo_v16` con `activo === true`,
 *      `leerDescriptorSueloV16DePersonajePiro()` devuelve `null` y
 *      `piro-compositor.js` ejecuta su ruta historica `comp-385` sin cambiar
 *      un solo pixel.
 *   2. Actua UNICAMENTE en pisada/flexion en una vista (NO sustituye la
 *      caminata actual `caminar` ni los giros 360°).
 *   3. Validacion estricta SIN recortes silenciosos (`clamp`).
 *   4. Calcula la altura de apoyo desde puntos de contacto reales sobre el
 *      alfa (>= 128) del calzado (extraidos y cacheados desde el sprite con
 *      `extraerContactoAlfaCalzadoV16Piro` o calibrados en el descriptor),
 *      aplicando el mismo pivote, contra-rotacion y ajuste que usa Canvas,
 *      y elige el pie de apoyo con esas alturas reales (umbral <= 1 px).
 * =============================================================================
 */

export const PIRO_SUELO_COMPOSITOR_VERSION = 'suelo-compositor-v1.4';
export const PIRO_SUELO_MOTOR_REF = 'anclaje-suelo-tobillos-v1.6';

export const RANGOS_DESCRIPTOR_SUELO_V16 = {
  largoTalonPx:     { min: 8,   max: 120,  defecto: 26 },
  largoPunteraPx:   { min: 16,  max: 180,  defecto: 68 },
  grosorSuelaPx:    { min: 0,   max: 40,   defecto: 0 },
  rotTobilloMaxDeg: { min: 5,   max: 45,   defecto: 35 },
  ySuelaAlfaDelPx:  { min: 900, max: 1600, defecto: null },
  ySuelaAlfaTrasPx: { min: 900, max: 1600, defecto: null }
};

const NUM_ESTRICTO_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const _cacheContactoImg = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
const _cacheContactoUrl = new Map();

function aNumeroEstricto_(raw) {
  if (raw === undefined || raw === null || typeof raw === 'boolean') return NaN;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : NaN;
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s || !NUM_ESTRICTO_RE.test(s)) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

function validarPuntosContactoLista_(arr, nombreCampo, errores) {
  if (arr === undefined || arr === null) return null;
  if (!Array.isArray(arr) || arr.length === 0) {
    errores.push('PUNTOS_CONTACTO_INVALIDOS: ' + nombreCampo);
    return null;
  }
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const pt = arr[i];
    const x = Array.isArray(pt) ? aNumeroEstricto_(pt[0]) : (pt && typeof pt === 'object' ? aNumeroEstricto_(pt.x) : NaN);
    const y = Array.isArray(pt) ? aNumeroEstricto_(pt[1]) : (pt && typeof pt === 'object' ? aNumeroEstricto_(pt.y) : NaN);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1000 || y < 0 || y > 1600) {
      errores.push('PUNTO_CONTACTO_FUERA_DE_RANGO: ' + nombreCampo + '[' + i + ']');
      return null;
    }
    out.push({ x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) });
  }
  return out;
}

/**
 * Valida estrictamente un descriptor `_suelo_v16` sin recortes silenciosos.
 * Exige `activo === true` explicito para quedar activo.
 */
export function validarDescriptorSueloV16Piro(rawDesc) {
  if (!rawDesc || typeof rawDesc !== 'object' || Array.isArray(rawDesc)) {
    return { ok: false, errores: ['DESCRIPTOR_SUELO_NO_ES_OBJETO'], descriptor: null };
  }
  const errores = [];
  if (rawDesc.activo !== undefined && typeof rawDesc.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }

  const out = {
    version: PIRO_SUELO_COMPOSITOR_VERSION,
    motor: PIRO_SUELO_MOTOR_REF,
    activo: rawDesc.activo === true
  };

  const campos = Object.keys(RANGOS_DESCRIPTOR_SUELO_V16);
  for (let i = 0; i < campos.length; i++) {
    const k = campos[i];
    const spec = RANGOS_DESCRIPTOR_SUELO_V16[k];
    const val = rawDesc[k];
    if (val === undefined || val === null || val === '') {
      out[k] = spec.defecto;
      continue;
    }
    const n = aNumeroEstricto_(val);
    if (!Number.isFinite(n)) {
      errores.push('CAMPO_NO_NUMERICO: ' + k);
      continue;
    }
    if (n < spec.min || n > spec.max) {
      errores.push('CAMPO_FUERA_DE_RANGO: ' + k + '=' + n + ' fuera de [' + spec.min + ', ' + spec.max + ']');
      continue;
    }
    out[k] = Number(n.toFixed(2));
  }

  const ptsDel = validarPuntosContactoLista_(rawDesc.puntosContactoDel, 'puntosContactoDel', errores);
  const ptsTras = validarPuntosContactoLista_(rawDesc.puntosContactoTras, 'puntosContactoTras', errores);
  if (ptsDel) out.puntosContactoDel = ptsDel;
  if (ptsTras) out.puntosContactoTras = ptsTras;

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }
  return { ok: true, errores: [], descriptor: out };
}

/**
 * Lee `_suelo_v16` desde `cfg.sueloV16`, `personaje.pivotes` o `personaje.pivotes_json`.
 * Devuelve `null` salvo si el descriptor original declara explicitamente `activo === true`
 * y pasa toda la validacion estricta.
 */
export function leerDescriptorSueloV16DePersonajePiro(personaje, cfgOpt) {
  const cfg = (cfgOpt && typeof cfgOpt === 'object') ? cfgOpt : null;
  let raw = null;

  if (cfg && cfg.sueloV16 && typeof cfg.sueloV16 === 'object' && !Array.isArray(cfg.sueloV16)) {
    raw = cfg.sueloV16;
  }
  if (!raw && personaje && typeof personaje === 'object') {
    if (personaje.pivotes && typeof personaje.pivotes === 'object' && personaje.pivotes._suelo_v16 && typeof personaje.pivotes._suelo_v16 === 'object') {
      raw = personaje.pivotes._suelo_v16;
    } else if (typeof personaje.pivotes_json === 'string' && personaje.pivotes_json.trim()) {
      try {
        const parsed = JSON.parse(personaje.pivotes_json);
        if (parsed && typeof parsed === 'object' && parsed._suelo_v16 && typeof parsed._suelo_v16 === 'object') {
          raw = parsed._suelo_v16;
        }
      } catch (e) {}
    }
  }

  if (!raw || raw.activo !== true) return null;
  const val = validarDescriptorSueloV16Piro(raw);
  if (!val.ok || !val.descriptor || val.descriptor.activo !== true) return null;
  return val.descriptor;
}

/**
 * Extrae y cachea los puntos de contacto inferiores (alfa >= 128) de un sprite
 * de calzado (`pierna_inf`) en el espacio canonico 1000x1600, aplicando el
 * mismo recorte de tobillo (`y >= ptTobB.y - 4`) y ajuste (`ajInf`) que usa Canvas.
 */
export function extraerContactoAlfaCalzadoV16Piro(imInf, ptTobB, ajInf, aplicarAjFn) {
  if (!imInf || typeof document === 'undefined') return null;
  const yCut = Math.max(20, Math.min(1580, Math.round(Number(ptTobB && ptTobB.y) || 1410)));
  const solape = 4;
  const yStart = Math.max(0, yCut - solape);
  const hStrip = 1600 - yStart;
  if (hStrip <= 0) return null;

  const ajKey = ajInf ? JSON.stringify(ajInf) : '';
  const cacheKey = yStart + '|' + ajKey;

  if (_cacheContactoImg && typeof imInf === 'object') {
    const porImg = _cacheContactoImg.get(imInf);
    if (porImg && porImg[cacheKey]) return porImg[cacheKey];
  }
  const srcKey = (typeof imInf.src === 'string' && imInf.src) ? (imInf.src + '|' + cacheKey) : '';
  if (srcKey && _cacheContactoUrl.has(srcKey)) return _cacheContactoUrl.get(srcKey);

  try {
    const cv = document.createElement('canvas');
    cv.width = 1000;
    cv.height = hStrip;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.save();
    ctx.translate(0, -yStart);
    if (typeof aplicarAjFn === 'function' && ajInf) aplicarAjFn(ctx, ajInf, 0, 0);
    ctx.drawImage(imInf, 0, 0, 1000, 1600);
    ctx.restore();

    const data = ctx.getImageData(0, 0, 1000, hStrip).data;
    let yMaxRel = -1;
    let xMinEnYMax = 1000;
    let xMaxEnYMax = -1;
    for (let y = hStrip - 1; y >= 0; y--) {
      const rowOff = y * 1000 * 4;
      for (let x = 0; x < 1000; x++) {
        if (data[rowOff + x * 4 + 3] >= 128) {
          if (yMaxRel < 0) yMaxRel = y;
          if (x < xMinEnYMax) xMinEnYMax = x;
          if (x > xMaxEnYMax) xMaxEnYMax = x;
        }
      }
      if (yMaxRel >= 0) break;
    }
    if (yMaxRel < 0) return null;

    const yMaxAbs = yStart + yMaxRel;
    const pts = xMinEnYMax === xMaxEnYMax
      ? [{ x: xMinEnYMax, y: yMaxAbs }]
      : [{ x: xMinEnYMax, y: yMaxAbs }, { x: xMaxEnYMax, y: yMaxAbs }];

    const res = {
      yMaxAlfaPx: yMaxAbs,
      puntosContacto: pts
    };

    if (_cacheContactoImg && typeof imInf === 'object') {
      let porImg = _cacheContactoImg.get(imInf);
      if (!porImg) { porImg = {}; _cacheContactoImg.set(imInf, porImg); }
      porImg[cacheKey] = res;
    }
    if (srcKey) _cacheContactoUrl.set(srcKey, res);
    return res;
  } catch (e) {
    return null;
  }
}

/**
 * Resuelve pisada y flexion en UNA vista (sin caminata ni giro 360°) calculando
 * la altura real de la suela a partir de los puntos de contacto del alfa del
 * calzado transformados alrededor del tobillo (`tobilloDel` / `tobilloTras`),
 * en el mismo espacio que el renderer.
 */
export function resolverAnclajeSueloUnaVistaV16Piro(params) {
  const p = (params && typeof params === 'object') ? params : {};
  const desc = p.descriptor;
  if (!desc || desc.activo !== true) return null;

  const rMD = Number(p.rMD) || 0;
  const rRD = Number(p.rRD) || 0;
  const rMT = Number(p.rMT) || 0;
  const rRT = Number(p.rRT) || 0;
  const rotCue = Number(p.rotCueRigido) || 0;
  const ySueloBase = Number(p.ySueloBase) || 1480;
  const syAnim = Number(p.syAnim) || 1;
  const oyAnim = Number(p.oyAnim) || 0;
  const trasOculto = Boolean(p.trasOculto);
  const usaDel = Boolean(p.usaPiernasArtDel);
  const usaTras = Boolean(p.usaPiernasArtTras && !trasOculto);
  const pD = p.pD || { x: 465, y: ySueloBase };
  const pT = p.pT || { x: 535, y: ySueloBase };
  const tobD = p.tobilloDel || null;
  const tobT = p.tobilloTras || null;
  const tobDBase = p.tobilloDelBase || null;
  const tobTBase = p.tobilloTrasBase || null;
  const yDelBase = Number.isFinite(Number(p.yDelBase)) ? Number(p.yDelBase) : ySueloBase;
  const yTrasBase = Number.isFinite(Number(p.yTrasBase)) ? Number(p.yTrasBase) : ySueloBase;

  const maxTob = Number(desc.rotTobilloMaxDeg) || 35;
  const compCadena = function(activo, rM, rR) {
    if (!activo) return { rotCompDeg: 0, saturado: false, inclinacionResidualDeg: 0 };
    const suma = rotCue + rM + rR;
    const rawComp = -suma;
    const limComp = Math.max(-maxTob, Math.min(maxTob, rawComp));
    return {
      rotCompDeg: Number(limComp.toFixed(2)),
      saturado: Math.abs(rawComp) > maxTob + 1e-6,
      inclinacionResidualDeg: Number((suma + limComp).toFixed(2))
    };
  };

  const tobDel = compCadena(usaDel, rMD, rRD);
  const tobTras = compCadena(usaTras, rMT, rRT);

  // Resolver puntos de contacto reales sobre el alfa del calzado (sprite o calibrados)
  const contactoDel = p.contactoDel || (p.imInfDel ? extraerContactoAlfaCalzadoV16Piro(p.imInfDel, tobDBase, p.ajInfDel, p.aplicarAjFn) : null);
  const contactoTras = p.contactoTras || (p.imInfTras ? extraerContactoAlfaCalzadoV16Piro(p.imInfTras, tobTBase, p.ajInfTras, p.aplicarAjFn) : null);

  const calcularYSuelaPostTobillo = function(activo, tobTrans, tobBase, ySuelaNeutral, pFallback, tobComp, contactoAlfa, ptsDesc, yAlfaDesc) {
    if (!activo) return -Infinity;
    const incRad = ((Number(tobComp.inclinacionResidualDeg) || 0) * Math.PI) / 180;
    const cosI = Math.cos(incRad);
    const sinI = Math.sin(incRad);
    const grosor = Number(desc.grosorSuelaPx) || 0;

    if (tobTrans && tobBase && Number.isFinite(Number(tobTrans.y)) && Number.isFinite(Number(tobBase.y))) {
      const pts = (contactoAlfa && Array.isArray(contactoAlfa.puntosContacto) && contactoAlfa.puntosContacto.length)
        ? contactoAlfa.puntosContacto
        : (Array.isArray(ptsDesc) && ptsDesc.length ? ptsDesc : null);

      if (pts) {
        const bx = Number.isFinite(Number(tobBase.x)) ? Number(tobBase.x) : 0;
        const by = Number(tobBase.y);
        let yMax = -Infinity;
        for (let i = 0; i < pts.length; i++) {
          const dx = Number(pts[i].x) - bx;
          const dy = Number(pts[i].y) - by;
          const yRot = Number(tobTrans.y) + (dx * sinI + dy * cosI) + grosor;
          if (yRot > yMax) yMax = yRot;
        }
        return yMax;
      }

      const yBaseReal = (contactoAlfa && typeof contactoAlfa.yMaxAlfaPx === 'number' && Number.isFinite(contactoAlfa.yMaxAlfaPx))
        ? contactoAlfa.yMaxAlfaPx
        : ((typeof yAlfaDesc === 'number' && Number.isFinite(yAlfaDesc)) ? yAlfaDesc : ySuelaNeutral);
      const hPie = Math.max(0, yBaseReal - Number(tobBase.y));
      const brazo = Math.max(Number(desc.largoTalonPx) || 26, Number(desc.largoPunteraPx) || 68);
      const extraInc = Math.abs(incRad) > 1e-4 ? (Math.sin(Math.abs(incRad)) * brazo) : 0;
      return Number(tobTrans.y) + hPie * cosI + extraInc + grosor;
    }

    const brazoFb = Math.max(Number(desc.largoTalonPx) || 26, Number(desc.largoPunteraPx) || 68);
    const extraFb = Math.abs(incRad) > 1e-4 ? (Math.sin(Math.abs(incRad)) * brazoFb) : 0;
    return Number(pFallback.y) + extraFb + grosor;
  };

  const yEfectivoDel = calcularYSuelaPostTobillo(usaDel, tobD, tobDBase, yDelBase, pD, tobDel, contactoDel, desc.puntosContactoDel, desc.ySuelaAlfaDelPx);
  const yEfectivoTras = calcularYSuelaPostTobillo(usaTras, tobT, tobTBase, yTrasBase, pT, tobTras, contactoTras, desc.puntosContactoTras, desc.ySuelaAlfaTrasPx);

  let pieApoyo = 'ambos';
  let yApoyo = yEfectivoDel;
  if (!usaTras) {
    pieApoyo = 'delantero';
    yApoyo = yEfectivoDel;
  } else if (Math.abs(yEfectivoDel - yEfectivoTras) > 0.5) {
    if (yEfectivoDel >= yEfectivoTras) { pieApoyo = 'delantero'; yApoyo = yEfectivoDel; }
    else { pieApoyo = 'trasero'; yApoyo = yEfectivoTras; }
  } else {
    pieApoyo = 'ambos';
    yApoyo = Math.max(yEfectivoDel, yEfectivoTras);
  }

  const kAereo = oyAnim >= -6 ? 1 : (oyAnim <= -24 ? 0 : ((oyAnim + 24) / 18));
  let dyAutoSuelo = 0;
  if ((usaDel || usaTras) && kAereo > 0 && oyAnim < 65 && Math.abs(rotCue) <= 24) {
    const dyObj = (ySueloBase - yApoyo) * syAnim - oyAnim;
    dyAutoSuelo = Math.max(-120, Math.min(340, dyObj)) * kAereo;
  }

  const yPostCorr = ySueloBase + (oyAnim + dyAutoSuelo) + (yApoyo - ySueloBase) * syAnim;
  const errorPinPx = kAereo >= 1 ? Number(Math.abs(yPostCorr - ySueloBase).toFixed(3)) : 0;
  const penetracionSueloPx = Number(Math.max(0, yPostCorr - ySueloBase).toFixed(3));

  const fuenteDel = contactoDel ? 'sprite_alfa' : ((desc.puntosContactoDel || (typeof desc.ySuelaAlfaDelPx === 'number' && Number.isFinite(desc.ySuelaAlfaDelPx))) ? 'descriptor_calibrado' : 'suela_base');
  const fuenteTras = contactoTras ? 'sprite_alfa' : ((desc.puntosContactoTras || (typeof desc.ySuelaAlfaTrasPx === 'number' && Number.isFinite(desc.ySuelaAlfaTrasPx))) ? 'descriptor_calibrado' : 'suela_base');
  const evidenciaValida = (!usaDel || fuenteDel !== 'suela_base') && (!usaTras || fuenteTras !== 'suela_base');

  return {
    version: PIRO_SUELO_COMPOSITOR_VERSION,
    motor: PIRO_SUELO_MOTOR_REF,
    ok: evidenciaValida && penetracionSueloPx <= 0.5 && errorPinPx <= 1.0 && !tobDel.saturado && !tobTras.saturado,
    motivo: evidenciaValida ? '' : 'SIN_EVIDENCIA_ALFA_CALZADO',
    pieApoyo: pieApoyo,
    ySuelaDelPostTobillo: Number.isFinite(yEfectivoDel) ? Number(yEfectivoDel.toFixed(2)) : null,
    ySuelaTrasPostTobillo: Number.isFinite(yEfectivoTras) ? Number(yEfectivoTras.toFixed(2)) : null,
    fuenteContactoDel: fuenteDel,
    fuenteContactoTras: fuenteTras,
    dyAutoSuelo: Number(dyAutoSuelo.toFixed(2)),
    rotTobilloDelCompDeg: tobDel.rotCompDeg,
    rotTobilloTrasCompDeg: tobTras.rotCompDeg,
    tobilloDelSaturado: tobDel.saturado,
    tobilloTrasSaturado: tobTras.saturado,
    errorPinPx: errorPinPx,
    penetracionSueloPx: penetracionSueloPx
  };
}

/**
 * Dibuja la pieza `pierna_inf` separando con mascara en `ptTobB.y`:
 *   - Pantorrilla (`y <= ptTobB.y + solape`): conserva la matriz de rodilla sin
 *     alterar su angulo.
 *   - Calzado/pie (`y >= ptTobB.y - solape`): aplica contra-rotacion real
 *     `rotTobCompDeg` alrededor del pivote de tobillo `ptTobB`.
 */
export function dibujarPiernaInfConTobilloV16Piro(ctx, imInfW, ptRodB, ptTobB, rotTobCompDeg, aplicarAjFn, ajInf) {
  if (!ctx || !imInfW || !ptRodB || !ptTobB) return false;
  // Cachea automaticamente los puntos de contacto alfa de este sprite
  extraerContactoAlfaCalzadoV16Piro(imInfW, ptTobB, ajInf, aplicarAjFn);

  const deg = Number(rotTobCompDeg) || 0;
  const yCut = Math.max(20, Math.min(1580, Math.round(Number(ptTobB.y) || 1410)));
  const solape = 4;

  // 1. Pantorrilla (sin contra-rotar)
  ctx.save();
  if (typeof aplicarAjFn === 'function') aplicarAjFn(ctx, ajInf, 0, 0);
  ctx.beginPath();
  ctx.rect(-ptRodB.x, -ptRodB.y, 1000, yCut + solape);
  ctx.clip();
  ctx.drawImage(imInfW, -ptRodB.x, -ptRodB.y, 1000, 1600);
  ctx.restore();

  // 2. Pie / calzado (contra-rotado en el pivote de tobillo)
  ctx.save();
  if (typeof aplicarAjFn === 'function') aplicarAjFn(ctx, ajInf, 0, 0);
  ctx.translate(ptTobB.x - ptRodB.x, ptTobB.y - ptRodB.y);
  if (Math.abs(deg) > 0.01) ctx.rotate((deg * Math.PI) / 180);
  ctx.beginPath();
  ctx.rect(-ptTobB.x, -solape, 1000, (1600 - yCut) + solape);
  ctx.clip();
  ctx.drawImage(imInfW, -ptTobB.x, -ptTobB.y, 1000, 1600);
  ctx.restore();
  return true;
}
