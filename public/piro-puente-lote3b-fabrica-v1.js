/**
 * =============================================================================
 * PIRO STUDIO · PUENTE HTML LOTE 3-B (CADERA v1.2 + TICKET B) v1.1
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (PIRO-L3-B · Cierre Lote 3 · Estacion 3 Piernas ROM):
 *   1. Exige pieza dedicada de pelvis (`pelvis_pantalon` por defecto; rechaza
 *      `torso_base`, `torso_*` y `cuerpo_*`). Jamas sustituye el torso base.
 *   2. Medidor real Ticket B en lienzo 1000x1600 (`medirDesbordePelvisSobreTorsoEnLienzoPiro`):
 *      renderiza la silueta real del torso (tras ajustes) y la pelvis dedicada
 *      con el MISMO recorte superior en domo simetrico y rotacion de
 *      `dibujarPelvisPantalonV12Piro` en poses de control (neutra y extremos
 *      `±rotMaxPelvisDeg`). Mide el desborde exacto en punto flotante fuera de
 *      la silueta del torso en la franja de cintura (`y <= yLimiteCintura`).
 *      Falla cerrado si falta alfa de torso o de pelvis. Jamas inventa `0`.
 *   3. Activacion estricta (`activo: true`): distingue cero medido (`0`) de
 *      medicion ausente/`null` (`FALTA_MEDICION_DESBORDE_TORSO`), rechaza
 *      cualquier valor `> 0.0` sin pre-redondeo (`0.004`, `0.01`), y exige
 *      evidencia SHA-256 verificada tanto de la pelvis como del torso en
 *      `piezas_guardadas` y (cuando se suministra) en `piezasEfectivas` en vivo.
 *   4. Escritor/lector aislado para `_cadera_v12` sin alterar `_suelo_v16`,
 *      `_manos_3x2`, `_boca_34_descriptor`, `_moldes`, `_guia_360` ni
 *      `calibracion_rom`.
 * =============================================================================
 */

export const PIRO_PUENTE_LOTE3B_VERSION = 'puente-lote3b-v1.1';
export const PIRO_CADERA_L3B_MOTOR_REF = 'union-cadera-piernas-v1.2';

export const LIMITES_CADERA_L3B = {
  umbralPatadaMinDeg: 10,
  umbralPatadaMaxDeg: 60,
  umbralPatadaDefectoDeg: 28,
  factorSeguimientoMin: 0.0,
  factorSeguimientoMax: 1.0,
  factorSeguimientoDefecto: 0.45,
  rotMaxPelvisMinDeg: 5,
  rotMaxPelvisMaxDeg: 45,
  rotMaxPelvisDefectoDeg: 24,
  radioDomoMinPx: 12,
  radioDomoMaxPx: 140,
  radioDomoDefectoPx: 46,
  yCinturaMinPx: 200,
  yCinturaMaxPx: 1400,
  maxDesbordeTorsoPx: 0.0
};

const NUM_ESTRICTO_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const SLOT_KEY_SEGURA_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

function esNumeroFinitoPuro_(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function esObjetoPlano_(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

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

function normalizarSha256_(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim().toLowerCase();
  return SHA256_HEX_RE.test(s) ? s : '';
}

function esClavePelvisProhibida_(kClean) {
  const kLow = kClean.toLowerCase();
  return kLow === 'torso_base' || kLow.indexOf('torso_') === 0 || kLow.indexOf('cuerpo_') === 0;
}

function leerCampoNumOpcional_(rawVal, minV, maxV, defectoV, nomCampo, errores) {
  if (rawVal === undefined || rawVal === null || rawVal === '') return defectoV;
  const n = aNumeroEstricto_(rawVal);
  if (!Number.isFinite(n)) {
    errores.push(nomCampo + '_NO_NUMERICO');
    return null;
  }
  if (n < minV || n > maxV) {
    errores.push(nomCampo + '_FUERA_DE_RANGO: ' + n + ' fuera de [' + minV + ', ' + maxV + ']');
    return null;
  }
  return n;
}

function leerRawPivotesDePersonaje_(personaje) {
  const fuentes = [];
  if (esObjetoPlano_(personaje)) {
    if (typeof personaje.pivotes_json === 'string' && personaje.pivotes_json.trim()) {
      try {
        const parsed = JSON.parse(personaje.pivotes_json);
        if (esObjetoPlano_(parsed)) fuentes.push(parsed);
      } catch (e) {}
    }
    if (esObjetoPlano_(personaje.pivotes)) {
      fuentes.push(personaje.pivotes);
    }
  }
  return fuentes;
}

/**
 * Valida que una clave candidata de pelvis sea segura y dedicada
 * (nunca `torso_base`, `torso_*` ni `cuerpo_*`).
 */
export function validarClavePiezaPelvisLote3BPiro(rawKey) {
  if (rawKey === undefined || rawKey === null || String(rawKey).trim() === '') {
    return { ok: true, key: 'pelvis_pantalon', error: '' };
  }
  if (typeof rawKey !== 'string' || !SLOT_KEY_SEGURA_RE.test(rawKey.trim())) {
    return { ok: false, key: '', error: 'PIEZA_PELVIS_KEY_INVALIDA' };
  }
  const kClean = rawKey.trim();
  if (esClavePelvisProhibida_(kClean)) {
    return { ok: false, key: '', error: 'PIEZA_PELVIS_NO_DEDICADA: ' + kClean };
  }
  return { ok: true, key: kClean, error: '' };
}

/**
 * Mide en lienzo real 1000x1600 el desborde de la pieza dedicada de pelvis
 * (`imPelvis`) fuera de la silueta opaca del torso (`imTorso`) en la zona
 * superior de cintura (`y <= yLimiteCintura`), replicando exactamente el
 * recorte en domo simetrico y la rotacion de `dibujarPelvisPantalonV12Piro`.
 *
 * - Evalua por defecto tres poses (`[0, -rotMaxPelvisDeg, +rotMaxPelvisDeg]`)
 *   y devuelve el peor desborde exacto en punto flotante (sin pre-redondeo).
 * - Falla cerrado si falta imagen, pivotes validos, Canvas o alfa en torso/pelvis.
 * - Jamas devuelve `0` cuando no pudo medir.
 */
export function medirDesbordePelvisSobreTorsoEnLienzoPiro(params) {
  const p = esObjetoPlano_(params) ? params : {};
  const imPelvis = p.imPelvis || null;
  const imTorso = p.imTorso || null;
  const ptCD = p.ptCaderaDel || null;
  const caderaTrasOcluida = p.caderaTrasOcluida === true;
  const ptCTRaw = p.ptCaderaTras;
  const ptPelvisIn = p.ptPelvis || null;
  const aplicarAjFn = typeof p.aplicarAjFn === 'function' ? p.aplicarAjFn : null;
  const ajPelvis = p.ajPelvis || null;
  const ajTorso = p.ajTorso || null;
  const alphaMin = esNumeroFinitoPuro_(p.alphaMin) ? p.alphaMin : 128;

  if (!imPelvis) {
    return { ok: false, motivo: 'FALTA_SPRITE_PELVIS_PANTALON', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }
  if (!imTorso) {
    return { ok: false, motivo: 'FALTA_SPRITE_TORSO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }
  if (!ptCD || !esNumeroFinitoPuro_(ptCD.x) || !esNumeroFinitoPuro_(ptCD.y)) {
    return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  let ptCT = null;
  if (caderaTrasOcluida) {
    if (ptCTRaw !== undefined && ptCTRaw !== null) {
      if (!esNumeroFinitoPuro_(ptCTRaw.x) || !esNumeroFinitoPuro_(ptCTRaw.y)) {
        return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
      }
      ptCT = ptCTRaw;
    } else {
      ptCT = ptCD;
    }
  } else {
    if (!ptCTRaw || !esNumeroFinitoPuro_(ptCTRaw.x) || !esNumeroFinitoPuro_(ptCTRaw.y)) {
      return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    }
    ptCT = ptCTRaw;
  }

  if (ptPelvisIn !== null && (!esNumeroFinitoPuro_(ptPelvisIn.x) || !esNumeroFinitoPuro_(ptPelvisIn.y))) {
    return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  if (typeof document === 'undefined') {
    return { ok: false, motivo: 'CANVAS_NO_DISPONIBLE', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  const radioDomo = (p.radioDomoPx !== undefined && p.radioDomoPx !== null && p.radioDomoPx !== '')
    ? aNumeroEstricto_(p.radioDomoPx)
    : LIMITES_CADERA_L3B.radioDomoDefectoPx;
  if (!Number.isFinite(radioDomo) || radioDomo < LIMITES_CADERA_L3B.radioDomoMinPx || radioDomo > LIMITES_CADERA_L3B.radioDomoMaxPx) {
    return { ok: false, motivo: 'RADIO_DOMO_PX_FUERA_DE_RANGO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  const rotMax = (p.rotMaxPelvisDeg !== undefined && p.rotMaxPelvisDeg !== null && p.rotMaxPelvisDeg !== '')
    ? aNumeroEstricto_(p.rotMaxPelvisDeg)
    : LIMITES_CADERA_L3B.rotMaxPelvisDefectoDeg;
  if (!Number.isFinite(rotMax) || rotMax < LIMITES_CADERA_L3B.rotMaxPelvisMinDeg || rotMax > LIMITES_CADERA_L3B.rotMaxPelvisMaxDeg) {
    return { ok: false, motivo: 'ROT_MAX_PELVIS_DEG_FUERA_DE_RANGO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  const piv = ptPelvisIn
    ? { x: ptPelvisIn.x, y: ptPelvisIn.y }
    : { x: Number(((ptCD.x + ptCT.x) * 0.5).toFixed(2)), y: Number(((ptCD.y + ptCT.y) * 0.5).toFixed(2)) };

  let yCut = Math.max(200, Math.round(piv.y - radioDomo));
  let yCutExplicito = null;
  if (p.yCinturaCortePx !== undefined && p.yCinturaCortePx !== null && p.yCinturaCortePx !== '') {
    const ycNum = aNumeroEstricto_(p.yCinturaCortePx);
    if (!Number.isFinite(ycNum) || ycNum < LIMITES_CADERA_L3B.yCinturaMinPx || ycNum > LIMITES_CADERA_L3B.yCinturaMaxPx) {
      return { ok: false, motivo: 'Y_CINTURA_CORTE_PX_FUERA_DE_RANGO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    }
    yCut = ycNum;
    yCutExplicito = ycNum;
  }

  const posesIn = Array.isArray(p.posesRotDeg) && p.posesRotDeg.length
    ? p.posesRotDeg
    : [0, -rotMax, rotMax];
  const posesRot = [];
  for (let i = 0; i < posesIn.length; i++) {
    const ang = aNumeroEstricto_(posesIn[i]);
    if (!Number.isFinite(ang)) {
      return { ok: false, motivo: 'POSES_ROTACION_INVALIDAS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    }
    posesRot.push(ang);
  }

  // 1. Renderizar torso en 1000x1600 y extraer mascara alfa + envolvente por fila
  let torsoData = null;
  try {
    const cvT = document.createElement('canvas');
    cvT.width = 1000;
    cvT.height = 1600;
    const ctxT = cvT.getContext('2d', { willReadFrequently: true });
    if (!ctxT) return { ok: false, motivo: 'CANVAS_NO_DISPONIBLE', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    ctxT.save();
    if (aplicarAjFn && ajTorso) aplicarAjFn(ctxT, ajTorso, 500, ptCD.y);
    ctxT.drawImage(imTorso, 0, 0, 1000, 1600);
    ctxT.restore();
    torsoData = ctxT.getImageData(0, 0, 1000, 1600).data;
  } catch (eT) {
    return { ok: false, motivo: 'ERROR_LECTURA_CANVAS_TORSO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  const minXPorFila = new Int16Array(1600);
  const maxXPorFila = new Int16Array(1600);
  minXPorFila.fill(-1);
  maxXPorFila.fill(-1);
  let yTorsoMin = 1600;
  let yTorsoMax = -1;
  let pixelesTorso = 0;

  for (let y = 0; y < 1600; y++) {
    const rowOff = y * 1000 * 4;
    let rMin = -1;
    let rMax = -1;
    for (let x = 0; x < 1000; x++) {
      if (torsoData[rowOff + x * 4 + 3] >= alphaMin) {
        if (rMin < 0) rMin = x;
        rMax = x;
        pixelesTorso++;
      }
    }
    if (rMin >= 0) {
      minXPorFila[y] = rMin;
      maxXPorFila[y] = rMax;
      if (y < yTorsoMin) yTorsoMin = y;
      if (y > yTorsoMax) yTorsoMax = y;
    }
  }

  if (pixelesTorso < 16 || yTorsoMax < 0) {
    return { ok: false, motivo: 'FALTA_ALFA_TORSO', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
  }

  // Franja de cintura cubierta por el torso: desde el techo del lienzo hasta el
  // borde inferior efectivo del torso en cintura (`min(yTorsoMax, round(piv.y))`).
  const yLimiteCintura = Math.min(yTorsoMax, Math.round(piv.y));
  const yHombrosDomo = Math.min(1580, yCut + radioDomo);
  const halfW = Math.max(80, Math.min(260, radioDomo * 3.2));
  const xL = Math.max(0, piv.x - halfW);
  const xR = Math.min(1000, piv.x + halfW);

  const cvP = document.createElement('canvas');
  cvP.width = 1000;
  cvP.height = 1600;
  const ctxP = cvP.getContext('2d', { willReadFrequently: true });
  if (!ctxP) return { ok: false, motivo: 'CANVAS_NO_DISPONIBLE', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };

  let maxDesbordeGlobal = 0;
  let totalPixelesFueraMax = 0;
  let minPixelesPelvis = Infinity;
  let posePeorDeg = posesRot[0];
  const detallePoses = [];

  for (let pi = 0; pi < posesRot.length; pi++) {
    const rotDeg = posesRot[pi];
    let pelData = null;
    try {
      ctxP.clearRect(0, 0, 1000, 1600);
      ctxP.save();
      // Mismo recorte en domo simetrico exacto que `dibujarPelvisPantalonV12Piro`
      ctxP.beginPath();
      ctxP.moveTo(0, 1600);
      ctxP.lineTo(0, yHombrosDomo);
      ctxP.lineTo(xL, yHombrosDomo);
      ctxP.quadraticCurveTo(piv.x, yCut - radioDomo, xR, yHombrosDomo);
      ctxP.lineTo(1000, yHombrosDomo);
      ctxP.lineTo(1000, 1600);
      ctxP.closePath();
      ctxP.clip();

      ctxP.translate(piv.x, piv.y);
      if (Math.abs(rotDeg) > 0.01) {
        ctxP.rotate((rotDeg * Math.PI) / 180);
      }
      if (aplicarAjFn && ajPelvis) {
        aplicarAjFn(ctxP, ajPelvis, 0, 0);
      }
      ctxP.drawImage(imPelvis, -piv.x, -piv.y, 1000, 1600);
      ctxP.restore();
      pelData = ctxP.getImageData(0, 0, 1000, 1600).data;
    } catch (eP) {
      return { ok: false, motivo: 'ERROR_LECTURA_CANVAS_PELVIS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    }

    let pixPelvisPose = 0;
    let pixFueraPose = 0;
    let maxDesbPose = 0;

    for (let y = 0; y < 1600; y++) {
      const rowOff = y * 1000 * 4;
      const enZonaCintura = y <= yLimiteCintura;
      const tMinX = minXPorFila[y];
      const tMaxX = maxXPorFila[y];
      for (let x = 0; x < 1000; x++) {
        if (pelData[rowOff + x * 4 + 3] < alphaMin) continue;
        pixPelvisPose++;
        if (!enZonaCintura) continue;
        if (torsoData[rowOff + x * 4 + 3] >= alphaMin) continue;
        pixFueraPose++;
        let dist = 1;
        if (y < yTorsoMin) {
          dist = yTorsoMin - y;
        } else if (tMinX >= 0) {
          if (x < tMinX) dist = tMinX - x;
          else if (x > tMaxX) dist = x - tMaxX;
          else dist = 1;
        } else {
          dist = 1;
        }
        if (dist > maxDesbPose) maxDesbPose = dist;
      }
    }

    if (pixPelvisPose < 4) {
      return { ok: false, motivo: 'FALTA_ALFA_PELVIS', desbordeTorsoExactoPx: null, desbordeTorsoPx: null };
    }
    if (pixPelvisPose < minPixelesPelvis) minPixelesPelvis = pixPelvisPose;
    detallePoses.push({
      rotDeg: rotDeg,
      pixelesPelvis: pixPelvisPose,
      pixelesDesborde: pixFueraPose,
      desbordeMaxPx: maxDesbPose
    });
    if (maxDesbPose > maxDesbordeGlobal || (maxDesbPose === maxDesbordeGlobal && pixFueraPose > totalPixelesFueraMax)) {
      maxDesbordeGlobal = maxDesbPose;
      totalPixelesFueraMax = pixFueraPose;
      posePeorDeg = rotDeg;
    }
  }

  const ok = maxDesbordeGlobal <= LIMITES_CADERA_L3B.maxDesbordeTorsoPx;
  return {
    version: PIRO_PUENTE_LOTE3B_VERSION,
    motor: PIRO_CADERA_L3B_MOTOR_REF,
    ok: ok,
    motivo: ok ? '' : 'DESBORDE_PELVIS_SOBRE_TORSO',
    desbordeTorsoExactoPx: maxDesbordeGlobal,
    desbordeTorsoPx: Number(maxDesbordeGlobal.toFixed(2)),
    pixelesDesbordeMax: totalPixelesFueraMax,
    posePeorDeg: posePeorDeg,
    posesEvaluadas: detallePoses,
    pixelesTorso: pixelesTorso,
    pixelesPelvisMin: minPixelesPelvis,
    yTorsoMinPx: yTorsoMin,
    yTorsoMaxPx: yTorsoMax,
    yLimiteCinturaPx: yLimiteCintura,
    yCinturaCortePx: yCut,
    yCinturaCorteExplicitoPx: yCutExplicito,
    radioDomoPx: radioDomo,
    rotMaxPelvisDeg: rotMax,
    pivotePelvis: piv,
    piezaPelvisKey: typeof p.piezaPelvisKey === 'string' && p.piezaPelvisKey.trim() ? p.piezaPelvisKey.trim() : 'pelvis_pantalon',
    slotTorso: typeof p.slotTorso === 'string' ? p.slotTorso.trim() : '',
    vista: typeof p.vista === 'string' && p.vista.trim() ? p.vista.trim() : '3_4',
    shaPelvis: normalizarSha256_(p.shaPelvis),
    shaTorso: normalizarSha256_(p.shaTorso),
    medidoEn: new Date().toISOString()
  };
}

/**
 * Construye y valida `_cadera_v12` para Estacion 3 (Piernas ROM) sin clamp,
 * sin pre-redondeo y con evidencia SHA obligatoria para activar (`activo: true`).
 *
 * - Distingue cero medido (`0`) de medicion ausente o `null` (`FALTA_MEDICION_DESBORDE_TORSO`).
 * - Rechaza cualquier desborde `> 0.0` (`0.004`, `0.01`, etc.).
 * - Rechaza `torso_base`, `torso_*` y `cuerpo_*` como `pieza_pelvis_key`.
 * - Para `activo: true`, exige SHA-256 valido de pelvis y torso, ranura de torso,
 *   coincidencia en `piezas_guardadas` (sin `data:` URLs) y —cuando se suministra
 *   `piezasEfectivas`— presencia y coincidencia exacta de ambos SHAs vigentes.
 */
export function construirDescriptorCaderaV12Lote3BPiro(rawIn, opcionesOpt) {
  const f = esObjetoPlano_(rawIn) ? rawIn : {};
  const opt = esObjetoPlano_(opcionesOpt) ? opcionesOpt : {};
  const errores = [];

  const activoIn = opt.activo !== undefined ? opt.activo : f.activo;
  if (activoIn !== undefined && typeof activoIn !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }
  const activoSol = activoIn === true;

  const keyRaw = opt.piezaPelvisKey !== undefined
    ? opt.piezaPelvisKey
    : (f.pieza_pelvis_key !== undefined ? f.pieza_pelvis_key : f.piezaPelvisKey);
  const vKey = validarClavePiezaPelvisLote3BPiro(keyRaw);
  if (!vKey.ok) errores.push(vKey.error);
  const piezaPelvisKey = vKey.ok ? vKey.key : 'pelvis_pantalon';

  const umbralPatadaDeg = leerCampoNumOpcional_(
    f.umbral_patada_deg !== undefined ? f.umbral_patada_deg : f.umbralPatadaDeg,
    LIMITES_CADERA_L3B.umbralPatadaMinDeg,
    LIMITES_CADERA_L3B.umbralPatadaMaxDeg,
    LIMITES_CADERA_L3B.umbralPatadaDefectoDeg,
    'UMBRAL_PATADA_DEG',
    errores
  );

  const factorSeguimientoCadera = leerCampoNumOpcional_(
    f.factor_seguimiento_cadera !== undefined ? f.factor_seguimiento_cadera : f.factorSeguimientoCadera,
    LIMITES_CADERA_L3B.factorSeguimientoMin,
    LIMITES_CADERA_L3B.factorSeguimientoMax,
    LIMITES_CADERA_L3B.factorSeguimientoDefecto,
    'FACTOR_SEGUIMIENTO_CADERA',
    errores
  );

  const rotMaxPelvisDeg = leerCampoNumOpcional_(
    f.rot_max_pelvis_deg !== undefined ? f.rot_max_pelvis_deg : f.rotMaxPelvisDeg,
    LIMITES_CADERA_L3B.rotMaxPelvisMinDeg,
    LIMITES_CADERA_L3B.rotMaxPelvisMaxDeg,
    LIMITES_CADERA_L3B.rotMaxPelvisDefectoDeg,
    'ROT_MAX_PELVIS_DEG',
    errores
  );

  const radioDomoPx = leerCampoNumOpcional_(
    f.radio_domo_px !== undefined ? f.radio_domo_px : f.radioDomoPx,
    LIMITES_CADERA_L3B.radioDomoMinPx,
    LIMITES_CADERA_L3B.radioDomoMaxPx,
    LIMITES_CADERA_L3B.radioDomoDefectoPx,
    'RADIO_DOMO_PX',
    errores
  );

  const yCinturaCortePx = leerCampoNumOpcional_(
    f.y_cintura_corte_px !== undefined ? f.y_cintura_corte_px : f.yCinturaCortePx,
    LIMITES_CADERA_L3B.yCinturaMinPx,
    LIMITES_CADERA_L3B.yCinturaMaxPx,
    null,
    'Y_CINTURA_CORTE_PX',
    errores
  );

  // Medicion Ticket B (exacta en punto flotante; distinguir 0 medido de ausente/null)
  const medObj = esObjetoPlano_(opt.medicionTicketB) ? opt.medicionTicketB : (esObjetoPlano_(f.medicion_ticket_b) ? f.medicion_ticket_b : null);
  let desbordeExacto = null;
  const desbRaw = opt.desbordeTorsoMedidoPx !== undefined
    ? opt.desbordeTorsoMedidoPx
    : (medObj && medObj.desbordeTorsoExactoPx !== undefined
      ? medObj.desbordeTorsoExactoPx
      : (medObj && medObj.desborde_px !== undefined
        ? medObj.desborde_px
        : (f.desborde_torso_medido_px !== undefined ? f.desborde_torso_medido_px : f.desbordeTorsoMedidoPx)));

  if (desbRaw !== undefined && desbRaw !== null && desbRaw !== '') {
    const dNum = aNumeroEstricto_(desbRaw);
    if (!Number.isFinite(dNum) || dNum < 0) {
      errores.push('DESBORDE_TORSO_MEDIDO_INVALIDO');
    } else {
      desbordeExacto = dNum;
    }
  }

  const slotTorsoRaw = opt.slotTorso !== undefined
    ? opt.slotTorso
    : (medObj && (medObj.slotTorso || medObj.slot_torso)) || f.slot_torso || f.slotTorso || '';
  const slotTorso = (typeof slotTorsoRaw === 'string' && SLOT_KEY_SEGURA_RE.test(slotTorsoRaw.trim())) ? slotTorsoRaw.trim() : '';

  const shaPelvis = normalizarSha256_(
    opt.shaPelvis !== undefined ? opt.shaPelvis : ((medObj && (medObj.shaPelvis || medObj.sha_pelvis)) || f.sha_pelvis || f.shaPelvis)
  );
  const shaTorso = normalizarSha256_(
    opt.shaTorso !== undefined ? opt.shaTorso : ((medObj && (medObj.shaTorso || medObj.sha_torso)) || f.sha_torso || f.shaTorso)
  );

  // Piezas verificadas guardadas (prohibido data: URL)
  const piezasRaw = opt.piezasGuardadas !== undefined ? opt.piezasGuardadas : f.piezas_guardadas;
  const piezasLimpias = [];
  const piezasIndice = {};
  if (piezasRaw !== undefined && piezasRaw !== null) {
    if (!Array.isArray(piezasRaw)) {
      errores.push('PIEZAS_GUARDADAS_DEBE_SER_ARREGLO');
    } else {
      for (let i = 0; i < piezasRaw.length; i++) {
        const pz = piezasRaw[i];
        if (!esObjetoPlano_(pz)) { errores.push('PIEZA_GUARDADA_INVALIDA: #' + i); continue; }
        const sk = typeof pz.slot_key === 'string' ? pz.slot_key.trim() : '';
        if (!sk || !SLOT_KEY_SEGURA_RE.test(sk)) { errores.push('PIEZA_SLOT_KEY_INVALIDA: #' + i); continue; }
        const rol = (pz.rol === 'pelvis' || pz.rol === 'torso') ? pz.rol : '';
        if (!rol) { errores.push('PIEZA_ROL_INVALIDO: ' + sk); continue; }
        const sh = normalizarSha256_(pz.sha256);
        if (!sh) { errores.push('PIEZA_SHA256_INVALIDO: ' + sk); continue; }
        const urlPz = typeof pz.url === 'string' ? pz.url.trim() : '';
        if (urlPz && /^data:/i.test(urlPz)) { errores.push('PIEZA_DATA_URL_PROHIBIDA_EN_PIVOTES: ' + sk); continue; }
        const reg = { slot_key: sk, rol: rol, sha256: sh };
        piezasLimpias.push(reg);
        piezasIndice[rol + ':' + sk] = reg;
      }
    }
  }

  // Piezas efectivas vigentes en tiempo real (obligatorio para activar y para evidencia_verificada:true)
  const efectivasIndice = {};
  const tieneEfectivasParam = (opt.piezasEfectivas !== undefined || opt.piezas_efectivas !== undefined);
  const efRaw = opt.piezasEfectivas !== undefined ? opt.piezasEfectivas : opt.piezas_efectivas;
  const efectivasValidas = Boolean(tieneEfectivasParam && efRaw !== null && (Array.isArray(efRaw) || esObjetoPlano_(efRaw)));
  if (tieneEfectivasParam && efRaw === null) {
    errores.push('PIEZAS_EFECTIVAS_INVALIDO');
  } else if (efRaw !== undefined && efRaw !== null) {
    if (Array.isArray(efRaw)) {
      for (let i = 0; i < efRaw.length; i++) {
        const ep = efRaw[i];
        if (!esObjetoPlano_(ep)) { errores.push('PIEZA_EFECTIVA_INVALIDA: #' + i); continue; }
        const skE = typeof ep.slot_key === 'string' ? ep.slot_key.trim() : '';
        const rolE = (ep.rol === 'pelvis' || ep.rol === 'torso') ? ep.rol : '';
        const shE = normalizarSha256_(ep.sha256);
        if (!skE || !SLOT_KEY_SEGURA_RE.test(skE) || !rolE || !shE) {
          errores.push('PIEZA_EFECTIVA_INCOMPLETA: ' + (skE || ('#' + i)));
          continue;
        }
        efectivasIndice[rolE + ':' + skE] = shE;
      }
    } else if (esObjetoPlano_(efRaw)) {
      const eks = Object.keys(efRaw);
      for (let i = 0; i < eks.length; i++) {
        const ek = eks[i];
        const parts = ek.split(':');
        if (parts.length !== 2 || (parts[0] !== 'pelvis' && parts[0] !== 'torso') || !SLOT_KEY_SEGURA_RE.test(parts[1])) {
          errores.push('PIEZA_EFECTIVA_CLAVE_INVALIDA: ' + ek);
          continue;
        }
        const ev = efRaw[ek];
        const shE = normalizarSha256_(esObjetoPlano_(ev) ? ev.sha256 : ev);
        if (!shE) { errores.push('PIEZA_EFECTIVA_INCOMPLETA: ' + ek); continue; }
        efectivasIndice[parts[0] + ':' + parts[1]] = shE;
      }
    } else {
      errores.push('PIEZAS_EFECTIVAS_INVALIDO');
    }
  }

  const clavePelvis = 'pelvis:' + piezaPelvisKey;
  const pzPelvisMatch = piezasIndice[clavePelvis] || null;
  const pelvisEfSha = efectivasIndice[clavePelvis] || '';
  const pelvisGuardadaOk = Boolean(pzPelvisMatch && shaPelvis && pzPelvisMatch.sha256 === shaPelvis);
  const pelvisEfectivaPresente = Boolean(pelvisEfSha);
  const pelvisEfectivaOk = Boolean(efectivasValidas && pelvisEfectivaPresente && shaPelvis && pelvisEfSha === shaPelvis);
  const evidenciaPelvisOk = pelvisGuardadaOk && pelvisEfectivaOk;

  const claveTorso = slotTorso ? ('torso:' + slotTorso) : '';
  const pzTorsoMatch = claveTorso ? (piezasIndice[claveTorso] || null) : null;
  const torsoEfSha = claveTorso ? (efectivasIndice[claveTorso] || '') : '';
  const torsoGuardadoOk = Boolean(pzTorsoMatch && shaTorso && pzTorsoMatch.sha256 === shaTorso);
  const torsoEfectivoPresente = Boolean(torsoEfSha);
  const torsoEfectivoOk = Boolean(efectivasValidas && torsoEfectivoPresente && shaTorso && torsoEfSha === shaTorso);
  const evidenciaTorsoOk = torsoGuardadoOk && torsoEfectivoOk;

  // Si la medicion registro parametros geometricos, verificar que no cambiaron desde la medicion
  let geometriaMedicionVigente = true;
  if (medObj) {
    const medDomo = medObj.radio_domo_px !== undefined ? medObj.radio_domo_px : medObj.radioDomoPx;
    if (medDomo !== undefined && medDomo !== null && Number.isFinite(radioDomoPx) && Number(medDomo) !== Number(radioDomoPx)) {
      geometriaMedicionVigente = false;
    }
    const medRot = medObj.rot_max_pelvis_deg !== undefined ? medObj.rot_max_pelvis_deg : medObj.rotMaxPelvisDeg;
    if (medRot !== undefined && medRot !== null && Number.isFinite(rotMaxPelvisDeg) && Number(medRot) !== Number(rotMaxPelvisDeg)) {
      geometriaMedicionVigente = false;
    }
    const medKey = medObj.pieza_pelvis_key !== undefined ? medObj.pieza_pelvis_key : medObj.piezaPelvisKey;
    if (typeof medKey === 'string' && medKey.trim() && medKey.trim() !== piezaPelvisKey) {
      geometriaMedicionVigente = false;
    }
    if (Object.prototype.hasOwnProperty.call(medObj, 'y_cintura_corte_explicito_px') || Object.prototype.hasOwnProperty.call(medObj, 'yCinturaCorteExplicitoPx')) {
      const medYcExp = medObj.y_cintura_corte_explicito_px !== undefined ? medObj.y_cintura_corte_explicito_px : medObj.yCinturaCorteExplicitoPx;
      const curYcExp = (yCinturaCortePx === undefined) ? null : yCinturaCortePx;
      if (medYcExp !== curYcExp) geometriaMedicionVigente = false;
    }
  }

  const medicionOk = desbordeExacto !== null && desbordeExacto <= LIMITES_CADERA_L3B.maxDesbordeTorsoPx && geometriaMedicionVigente;
  const evidenciaCompleta = Boolean(medicionOk && shaPelvis && shaTorso && slotTorso && evidenciaPelvisOk && evidenciaTorsoOk);

  if (activoSol) {
    if (desbordeExacto === null) {
      errores.push('FALTA_MEDICION_DESBORDE_TORSO');
    } else if (desbordeExacto > LIMITES_CADERA_L3B.maxDesbordeTorsoPx) {
      errores.push('DESBORDE_PELVIS_SOBRE_TORSO: ' + desbordeExacto + '>' + LIMITES_CADERA_L3B.maxDesbordeTorsoPx);
    }
    if (!geometriaMedicionVigente) errores.push('MEDICION_GEOMETRIA_DESACTUALIZADA');
    if (!shaPelvis) errores.push('FALTA_SHA_PELVIS_EN_MEDICION');
    if (!shaTorso) errores.push('FALTA_SHA_TORSO_EN_MEDICION');
    if (!slotTorso) errores.push('FALTA_SLOT_TORSO_EN_MEDICION');
    if (!tieneEfectivasParam) errores.push('FALTA_INVENTARIO_PIEZAS_EFECTIVAS');

    if (!pzPelvisMatch) {
      errores.push('FALTA_PIEZA_PELVIS_VERIFICADA: ' + clavePelvis);
    } else if (!pelvisGuardadaOk) {
      errores.push('SHA_PELVIS_NO_COINCIDE: ' + clavePelvis);
    } else if (efectivasValidas && !pelvisEfectivaPresente) {
      errores.push('FALTA_SHA_PELVIS_EFECTIVA: ' + clavePelvis);
    } else if (efectivasValidas && !pelvisEfectivaOk) {
      errores.push('SHA_PELVIS_NO_COINCIDE: ' + clavePelvis);
    }

    if (slotTorso) {
      if (!pzTorsoMatch) {
        errores.push('FALTA_PIEZA_TORSO_VERIFICADA: ' + claveTorso);
      } else if (!torsoGuardadoOk) {
        errores.push('SHA_TORSO_NO_COINCIDE: ' + claveTorso);
      } else if (efectivasValidas && !torsoEfectivoPresente) {
        errores.push('FALTA_SHA_TORSO_EFECTIVO: ' + claveTorso);
      } else if (efectivasValidas && !torsoEfectivoOk) {
        errores.push('SHA_TORSO_NO_COINCIDE: ' + claveTorso);
      }
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  const descriptor = {
    version: PIRO_PUENTE_LOTE3B_VERSION,
    motor: PIRO_CADERA_L3B_MOTOR_REF,
    activo: activoSol,
    pieza_pelvis_key: piezaPelvisKey,
    umbral_patada_deg: umbralPatadaDeg,
    factor_seguimiento_cadera: factorSeguimientoCadera,
    rot_max_pelvis_deg: rotMaxPelvisDeg,
    radio_domo_px: radioDomoPx,
    y_cintura_corte_px: yCinturaCortePx,
    desborde_torso_medido_px: desbordeExacto,
    slot_torso: slotTorso || null,
    sha_pelvis: shaPelvis || null,
    sha_torso: shaTorso || null,
    evidencia_pelvis_verificada: evidenciaPelvisOk,
    evidencia_torso_verificada: evidenciaTorsoOk,
    evidencia_verificada: evidenciaCompleta,
    piezas_guardadas: piezasLimpias,
    medicion_ticket_b: desbordeExacto !== null ? {
      desborde_px: desbordeExacto,
      slot_torso: slotTorso,
      sha_pelvis: shaPelvis,
      sha_torso: shaTorso,
      pieza_pelvis_key: piezaPelvisKey,
      radio_domo_px: radioDomoPx,
      rot_max_pelvis_deg: rotMaxPelvisDeg,
      y_cintura_corte_explicito_px: yCinturaCortePx,
      vista: (medObj && typeof medObj.vista === 'string' && medObj.vista.trim()) ? medObj.vista.trim() : '3_4',
      medido_en: (medObj && typeof (medObj.medidoEn || medObj.medido_en) === 'string') ? (medObj.medidoEn || medObj.medido_en) : new Date().toISOString()
    } : null,
    aprobado: evidenciaCompleta,
    actualizado_en: new Date().toISOString()
  };

  return { ok: true, errores: [], descriptor: descriptor };
}

/**
 * Lee `_cadera_v12` desde `personaje.pivotes_json` (prioridad) o `personaje.pivotes`.
 */
export function leerCaderaV12DePersonajeFabricaPiro(personaje) {
  const fuentes = leerRawPivotesDePersonaje_(personaje);
  for (let i = 0; i < fuentes.length; i++) {
    if (esObjetoPlano_(fuentes[i]._cadera_v12)) {
      return fuentes[i]._cadera_v12;
    }
  }
  return null;
}

/**
 * Escritor aislado de `_cadera_v12` en `rawPivotes`: no toca `_suelo_v16`,
 * `_manos_3x2`, `_boca_34_descriptor`, `_moldes`, `_guia_360` ni `calibracion_rom`.
 */
export function aplicarCaderaV12EnPivotesRawPiro(rawPivotes, caderaDesc) {
  const out = esObjetoPlano_(rawPivotes) ? rawPivotes : {};
  if (esObjetoPlano_(caderaDesc)) out._cadera_v12 = caderaDesc;
  return out;
}
