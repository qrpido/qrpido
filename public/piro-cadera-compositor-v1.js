/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR OPT-IN CADERA v1.2 + TICKET B PARA COMPOSITOR v1.1
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (CHG-403 · Lote 2 · Fase 3 · Cierre Lote 2):
 *   1. Activacion estrictamente explicita (`activo === true` obligatorio en
 *      `_cadera_v12` o via `cfg.caderaV12`). Si el personaje es legado o no
 *      declara `activo === true`, el lector devuelve `null` y
 *      `piro-compositor.js` ejecuta su ruta historica sin cambiar un solo pixel.
 *   2. Validacion estricta SIN recortes silenciosos (`clamp`), SIN coercion
 *      `Number(null) -> 0` y SIN pre-redondeo antes de evaluar umbrales.
 *   3. Exige pieza dedicada de pelvis (`pelvis_pantalon` por defecto; rechaza
 *      `torso_base`, `torso_*` o `cuerpo_*` para no sustituir el torso base).
 *      Si falta el sprite en tiempo de dibujo, falla cerrado (`fail-closed`)
 *      conservando el puente pelvico historico.
 *   4. Ticket B estricto: distingue cero medido (`0`) de medicion ausente o
 *      `null` (`FALTA_MEDICION_DESBORDE_TORSO` -> ok:false y respaldo historico).
 *      Evalua umbral de patada (28°) y desborde sobre torso (`<= 0 px`) con
 *      precision completa en punto flotante.
 *   5. Pivote trasero explicito: `ptCaderaTras` nulo/ausente solo se permite
 *      cuando `caderaTrasOcluida === true`; en vistas con ambas caderas visibles
 *      exige ambos pivotes finitos reales (`PIVOTES_CADERA_INVALIDOS`).
 *   6. CERO condicionales por nombre de personaje, CERO impacto en caminata
 *      legada ni en giros 360° dinamicos.
 * =============================================================================
 */

export const PIRO_CADERA_COMPOSITOR_VERSION = 'cadera-compositor-v1.1';
export const PIRO_CADERA_MOTOR_REF = 'union-cadera-piernas-v1.2';

export const LIMITES_CADERA_V12_COMP = {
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
const PIEZA_KEY_SEGURA_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

function esNumeroFinitoPuro_(v) {
  return typeof v === 'number' && Number.isFinite(v);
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

function parsearPivotesRaw_(personaje) {
  if (!personaje || typeof personaje !== 'object') return [];
  const fuentes = [];
  if (personaje.pivotes && typeof personaje.pivotes === 'object' && !Array.isArray(personaje.pivotes)) {
    fuentes.push(personaje.pivotes);
  }
  if (typeof personaje.pivotes_json === 'string' && personaje.pivotes_json.trim()) {
    try {
      const parsed = JSON.parse(personaje.pivotes_json);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fuentes.push(parsed);
    } catch (e) {}
  }
  return fuentes;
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

/**
 * Valida estrictamente el descriptor `_cadera_v12` sin recortes silenciosos ni
 * pre-redondeo. Exige `activo === true` explicito para activarse y pieza
 * dedicada (nunca `torso_*` ni `cuerpo_*`).
 */
export function validarDescriptorCaderaV12CompositorPiro(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errores: ['DESCRIPTOR_CADERA_NO_ES_OBJETO'], descriptor: null };
  }
  const errores = [];

  if (raw.activo !== undefined && typeof raw.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }

  const keyRaw = raw.pieza_pelvis_key !== undefined ? raw.pieza_pelvis_key : raw.piezaPelvisKey;
  let piezaPelvisKey = 'pelvis_pantalon';
  if (keyRaw !== undefined && keyRaw !== null && keyRaw !== '') {
    if (typeof keyRaw !== 'string' || !PIEZA_KEY_SEGURA_RE.test(keyRaw.trim())) {
      errores.push('PIEZA_PELVIS_KEY_INVALIDA');
    } else {
      const kClean = keyRaw.trim();
      const kLow = kClean.toLowerCase();
      if (kLow === 'torso_base' || kLow.indexOf('torso_') === 0 || kLow.indexOf('cuerpo_') === 0) {
        errores.push('PIEZA_PELVIS_NO_DEDICADA: ' + kClean);
      } else {
        piezaPelvisKey = kClean;
      }
    }
  }

  const umbralPatadaDeg = leerCampoNumOpcional_(
    raw.umbral_patada_deg !== undefined ? raw.umbral_patada_deg : raw.umbralPatadaDeg,
    LIMITES_CADERA_V12_COMP.umbralPatadaMinDeg,
    LIMITES_CADERA_V12_COMP.umbralPatadaMaxDeg,
    LIMITES_CADERA_V12_COMP.umbralPatadaDefectoDeg,
    'UMBRAL_PATADA_DEG',
    errores
  );

  const factorSeguimientoCadera = leerCampoNumOpcional_(
    raw.factor_seguimiento_cadera !== undefined ? raw.factor_seguimiento_cadera : raw.factorSeguimientoCadera,
    LIMITES_CADERA_V12_COMP.factorSeguimientoMin,
    LIMITES_CADERA_V12_COMP.factorSeguimientoMax,
    LIMITES_CADERA_V12_COMP.factorSeguimientoDefecto,
    'FACTOR_SEGUIMIENTO_CADERA',
    errores
  );

  const rotMaxPelvisDeg = leerCampoNumOpcional_(
    raw.rot_max_pelvis_deg !== undefined ? raw.rot_max_pelvis_deg : raw.rotMaxPelvisDeg,
    LIMITES_CADERA_V12_COMP.rotMaxPelvisMinDeg,
    LIMITES_CADERA_V12_COMP.rotMaxPelvisMaxDeg,
    LIMITES_CADERA_V12_COMP.rotMaxPelvisDefectoDeg,
    'ROT_MAX_PELVIS_DEG',
    errores
  );

  const radioDomoPx = leerCampoNumOpcional_(
    raw.radio_domo_px !== undefined ? raw.radio_domo_px : raw.radioDomoPx,
    LIMITES_CADERA_V12_COMP.radioDomoMinPx,
    LIMITES_CADERA_V12_COMP.radioDomoMaxPx,
    LIMITES_CADERA_V12_COMP.radioDomoDefectoPx,
    'RADIO_DOMO_PX',
    errores
  );

  const yCinturaCortePx = leerCampoNumOpcional_(
    raw.y_cintura_corte_px !== undefined ? raw.y_cintura_corte_px : raw.yCinturaCortePx,
    LIMITES_CADERA_V12_COMP.yCinturaMinPx,
    LIMITES_CADERA_V12_COMP.yCinturaMaxPx,
    null,
    'Y_CINTURA_CORTE_PX',
    errores
  );

  let desbordeTorsoMedidoPx = null;
  const desbIn = raw.desborde_torso_medido_px !== undefined ? raw.desborde_torso_medido_px : raw.desbordeTorsoMedidoPx;
  if (desbIn !== undefined && desbIn !== null && desbIn !== '') {
    const dNum = aNumeroEstricto_(desbIn);
    if (!Number.isFinite(dNum) || dNum < 0) {
      errores.push('DESBORDE_TORSO_MEDIDO_INVALIDO');
    } else {
      desbordeTorsoMedidoPx = dNum;
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  return {
    ok: true,
    errores: [],
    descriptor: {
      version: PIRO_CADERA_COMPOSITOR_VERSION,
      motor: PIRO_CADERA_MOTOR_REF,
      activo: raw.activo === true,
      piezaPelvisKey: piezaPelvisKey,
      umbralPatadaDeg: umbralPatadaDeg,
      factorSeguimientoCadera: factorSeguimientoCadera,
      rotMaxPelvisDeg: rotMaxPelvisDeg,
      radioDomoPx: radioDomoPx,
      yCinturaCortePx: yCinturaCortePx,
      desbordeTorsoMedidoPx: desbordeTorsoMedidoPx
    }
  };
}

/**
 * Lee `_cadera_v12` desde `cfg.caderaV12`, `personaje.pivotes` o
 * `personaje.pivotes_json`. Devuelve `null` salvo si el descriptor original
 * declara explicitamente `activo === true` y pasa toda la validacion estricta.
 */
export function leerDescriptorCaderaV12CompositorPiro(personaje, cfgOpt) {
  const cfg = (cfgOpt && typeof cfgOpt === 'object') ? cfgOpt : null;
  let raw = (cfg && cfg.caderaV12 && typeof cfg.caderaV12 === 'object' && !Array.isArray(cfg.caderaV12)) ? cfg.caderaV12 : null;

  if (!raw) {
    const fuentes = parsearPivotesRaw_(personaje);
    for (let i = 0; i < fuentes.length; i++) {
      if (fuentes[i]._cadera_v12 && typeof fuentes[i]._cadera_v12 === 'object' && !Array.isArray(fuentes[i]._cadera_v12)) {
        raw = fuentes[i]._cadera_v12;
        break;
      }
    }
  }

  if (!raw || raw.activo !== true) return null;
  const val = validarDescriptorCaderaV12CompositorPiro(raw);
  if (!val.ok || !val.descriptor || val.descriptor.activo !== true) return null;
  return val.descriptor;
}

/**
 * Resuelve el acoplamiento cintura-pelvis (Cadera v1.2 + Ticket B) en espacio
 * del rig (1000x1600):
 *   - Exige pivotes finitos reales (`esNumeroFinitoPuro_`).
 *   - En vistas con ambas caderas visibles (`caderaTrasOcluida !== true`),
 *     exige tambien `ptCaderaTras` finito real; solo sustituye por el delantero
 *     cuando `caderaTrasOcluida === true`.
 *   - Ticket B: exige medicion explicita de `desbordeTorsoMedidoPx` (`0` pasa;
 *     `undefined` o `null` devuelven `ok:false` con `FALTA_MEDICION_DESBORDE_TORSO`;
 *     `> 0` devuelve `DESBORDE_PELVIS_SOBRE_TORSO` sin pre-redondeo).
 */
export function resolverAcopleCaderaPelvisV12Piro(params) {
  const p = (params && typeof params === 'object') ? params : {};
  const desc = p.descriptor;
  if (!desc || desc.activo !== true) return null;

  const ptCD = p.ptCaderaDel;
  if (!ptCD || !esNumeroFinitoPuro_(ptCD.x) || !esNumeroFinitoPuro_(ptCD.y)) {
    return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS' };
  }

  const caderaTrasOcluida = p.caderaTrasOcluida === true;
  let ptCT = null;
  if (caderaTrasOcluida) {
    if (p.ptCaderaTras !== undefined && p.ptCaderaTras !== null) {
      if (!esNumeroFinitoPuro_(p.ptCaderaTras.x) || !esNumeroFinitoPuro_(p.ptCaderaTras.y)) {
        return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS' };
      }
      ptCT = p.ptCaderaTras;
    } else {
      ptCT = ptCD;
    }
  } else {
    if (!p.ptCaderaTras || !esNumeroFinitoPuro_(p.ptCaderaTras.x) || !esNumeroFinitoPuro_(p.ptCaderaTras.y)) {
      return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS' };
    }
    ptCT = p.ptCaderaTras;
  }

  if (p.ptPelvis !== undefined && p.ptPelvis !== null) {
    if (!esNumeroFinitoPuro_(p.ptPelvis.x) || !esNumeroFinitoPuro_(p.ptPelvis.y)) {
      return { ok: false, motivo: 'PIVOTES_CADERA_INVALIDOS' };
    }
  }

  const rMD = p.rMusloDel;
  const rMT = p.rMusloTras !== undefined ? p.rMusloTras : (caderaTrasOcluida ? 0 : undefined);
  const rTorso = p.rotTorsoDeg !== undefined ? p.rotTorsoDeg : 0;
  if (!esNumeroFinitoPuro_(rMD) || !esNumeroFinitoPuro_(rMT) || !esNumeroFinitoPuro_(rTorso)) {
    return { ok: false, motivo: 'ANGULOS_CADERA_INVALIDOS' };
  }

  // Compuerta Ticket B: distinguir 0 medido de medicion ausente o null
  const desbRaw = (p.desbordeTorsoMedidoPx !== undefined) ? p.desbordeTorsoMedidoPx : desc.desbordeTorsoMedidoPx;
  if (desbRaw === undefined || desbRaw === null) {
    return {
      version: PIRO_CADERA_COMPOSITOR_VERSION,
      motor: PIRO_CADERA_MOTOR_REF,
      ok: false,
      motivo: 'FALTA_MEDICION_DESBORDE_TORSO',
      desbordeTorsoPx: null,
      desbordeTorsoExactoPx: null
    };
  }
  if (!esNumeroFinitoPuro_(desbRaw) || desbRaw < 0) {
    return {
      version: PIRO_CADERA_COMPOSITOR_VERSION,
      motor: PIRO_CADERA_MOTOR_REF,
      ok: false,
      motivo: 'DESBORDE_TORSO_MEDIDO_INVALIDO',
      desbordeTorsoPx: null,
      desbordeTorsoExactoPx: null
    };
  }

  const desbordeExacto = desbRaw;
  if (desbordeExacto > LIMITES_CADERA_V12_COMP.maxDesbordeTorsoPx) {
    return {
      version: PIRO_CADERA_COMPOSITOR_VERSION,
      motor: PIRO_CADERA_MOTOR_REF,
      ok: false,
      motivo: 'DESBORDE_PELVIS_SOBRE_TORSO',
      desbordeTorsoPx: Number(desbordeExacto.toFixed(2)),
      desbordeTorsoExactoPx: desbordeExacto
    };
  }

  const absDel = Math.abs(rMD);
  const absTras = caderaTrasOcluida ? 0 : Math.abs(rMT);
  const maxAngExacto = Math.max(absDel, absTras);
  const enRegimenPatada = maxAngExacto >= desc.umbralPatadaDeg;

  const angDominante = absDel >= absTras ? rMD : rMT;
  const rotObjetivo = enRegimenPatada
    ? (rTorso * 0.35 + angDominante * desc.factorSeguimientoCadera)
    : (rTorso * 0.50 + ((rMD + (caderaTrasOcluida ? rMD : rMT)) * 0.5) * (desc.factorSeguimientoCadera * 0.35));
  const rotAcotada = Math.max(-desc.rotMaxPelvisDeg, Math.min(desc.rotMaxPelvisDeg, rotObjetivo));

  const cx = (ptCD.x + ptCT.x) * 0.5;
  const cy = (ptCD.y + ptCT.y) * 0.5;
  const pivPelvis = (p.ptPelvis && esNumeroFinitoPuro_(p.ptPelvis.x) && esNumeroFinitoPuro_(p.ptPelvis.y))
    ? { x: p.ptPelvis.x, y: p.ptPelvis.y }
    : { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)) };

  const yCorte = esNumeroFinitoPuro_(desc.yCinturaCortePx)
    ? desc.yCinturaCortePx
    : Math.max(200, Math.round(pivPelvis.y - desc.radioDomoPx));

  return {
    version: PIRO_CADERA_COMPOSITOR_VERSION,
    motor: PIRO_CADERA_MOTOR_REF,
    ok: true,
    motivo: '',
    piezaPelvisKey: desc.piezaPelvisKey,
    caderaTrasOcluida: caderaTrasOcluida,
    enRegimenPatada: enRegimenPatada,
    umbralPatadaDeg: desc.umbralPatadaDeg,
    maxAngMusloDeg: Number(maxAngExacto.toFixed(2)),
    maxAngMusloExactoDeg: maxAngExacto,
    rotPelvisDeg: Number(rotAcotada.toFixed(2)),
    rotPelvisExactaDeg: rotAcotada,
    pivotePelvis: pivPelvis,
    radioDomoPx: desc.radioDomoPx,
    yCinturaCortePx: yCorte,
    desbordeTorsoPx: Number(desbordeExacto.toFixed(2)),
    desbordeTorsoExactoPx: desbordeExacto,
    ordenCapas: caderaTrasOcluida
      ? [desc.piezaPelvisKey, 'pierna_delantera', 'torso']
      : ['pierna_trasera', desc.piezaPelvisKey, 'pierna_delantera', 'torso']
  };
}

/**
 * Dibuja la pieza dedicada `pelvis_pantalon` con corte superior en domo
 * redondeado simetrico (apice exacto en `yCinturaCortePx`, cero aletas
 * traseras sobre la cintura). Fail-closed si falta `imPelvis` o si
 * `solCadera.ok !== true`.
 */
export function dibujarPelvisPantalonV12Piro(ctx, imPelvis, solCadera, opts) {
  if (!ctx || !solCadera || solCadera.ok !== true) {
    return { ok: false, dibujado: false, motivo: 'SOLUCION_CADERA_INVALIDA' };
  }
  if (!imPelvis) {
    return { ok: false, dibujado: false, motivo: 'FALTA_SPRITE_PELVIS_PANTALON' };
  }
  const o = (opts && typeof opts === 'object') ? opts : {};
  const piv = solCadera.pivotePelvis;
  const rDomo = Math.max(12, Number(solCadera.radioDomoPx) || 46);
  const yCut = Math.max(200, Math.min(1560, Number(solCadera.yCinturaCortePx) || (piv.y - rDomo)));
  const yHombrosDomo = Math.min(1580, yCut + rDomo);
  const halfW = Math.max(80, Math.min(260, rDomo * 3.2));
  const xL = Math.max(0, piv.x - halfW);
  const xR = Math.min(1000, piv.x + halfW);

  ctx.save();
  // Mascara superior en domo simetrico centrado en piv.x con apice exacto en yCut
  ctx.beginPath();
  ctx.moveTo(0, 1600);
  ctx.lineTo(0, yHombrosDomo);
  ctx.lineTo(xL, yHombrosDomo);
  ctx.quadraticCurveTo(piv.x, yCut - rDomo, xR, yHombrosDomo);
  ctx.lineTo(1000, yHombrosDomo);
  ctx.lineTo(1000, 1600);
  ctx.closePath();
  ctx.clip();

  ctx.translate(piv.x, piv.y);
  if (Math.abs(solCadera.rotPelvisExactaDeg) > 0.01) {
    ctx.rotate((solCadera.rotPelvisExactaDeg * Math.PI) / 180);
  }
  if (typeof o.aplicarAjFn === 'function' && o.ajPelvis) {
    o.aplicarAjFn(ctx, o.ajPelvis, 0, 0);
  }
  ctx.drawImage(imPelvis, -piv.x, -piv.y, 1000, 1600);
  ctx.restore();

  return {
    version: PIRO_CADERA_COMPOSITOR_VERSION,
    motor: PIRO_CADERA_MOTOR_REF,
    ok: true,
    dibujado: true,
    pieza: solCadera.piezaPelvisKey,
    rotPelvisDeg: solCadera.rotPelvisDeg,
    enRegimenPatada: solCadera.enRegimenPatada
  };
}
