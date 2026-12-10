/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR OPT-IN CADERA v1.2 + TICKET B PARA COMPOSITOR v1.4
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (CHG-403 + PIRO-L3-B):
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

export const PIRO_CADERA_COMPOSITOR_VERSION = 'cadera-compositor-v1.4';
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
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
function normShaOpt_(v) { if (typeof v !== 'string') return ''; const s = v.trim().toLowerCase(); return SHA256_HEX_RE.test(s) ? s : ''; }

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

  let shaPelvis = '';
  const shaPelRaw = raw.sha_pelvis !== undefined ? raw.sha_pelvis : raw.shaPelvis;
  if (shaPelRaw !== undefined && shaPelRaw !== null && String(shaPelRaw).trim() !== '') {
    shaPelvis = normShaOpt_(shaPelRaw);
    if (!shaPelvis) errores.push('SHA_PELVIS_INVALIDO');
  }

  let shaTorso = '';
  const shaTorRaw = raw.sha_torso !== undefined ? raw.sha_torso : raw.shaTorso;
  if (shaTorRaw !== undefined && shaTorRaw !== null && String(shaTorRaw).trim() !== '') {
    shaTorso = normShaOpt_(shaTorRaw);
    if (!shaTorso) errores.push('SHA_TORSO_INVALIDO');
  }

  let slotTorso = '';
  const slotTorRaw = raw.slot_torso !== undefined ? raw.slot_torso : raw.slotTorso;
  if (slotTorRaw !== undefined && slotTorRaw !== null && String(slotTorRaw).trim() !== '') {
    if (typeof slotTorRaw !== 'string' || !PIEZA_KEY_SEGURA_RE.test(slotTorRaw.trim())) {
      errores.push('SLOT_TORSO_INVALIDO');
    } else {
      slotTorso = slotTorRaw.trim();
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
      desbordeTorsoMedidoPx: desbordeTorsoMedidoPx,
      shaPelvis: shaPelvis || null,
      shaTorso: shaTorso || null,
      slotTorso: slotTorso || null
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

  // Compuerta de evidencia SHA/slot (L3-B): si el descriptor declara evidencia, exige presencia y coincidencia actual
  if (desc.shaPelvis) {
    const shaPelAct = normShaOpt_(p.shaPelvisActual);
    if (!shaPelAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'FALTA_SHA_PELVIS_ACTUAL' };
    }
    if (desc.shaPelvis !== shaPelAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'SHA_PELVIS_DESACTUALIZADO' };
    }
  }
  if (desc.shaTorso) {
    const shaTorAct = normShaOpt_(p.shaTorsoActual);
    if (!shaTorAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'FALTA_SHA_TORSO_ACTUAL' };
    }
    if (desc.shaTorso !== shaTorAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'SHA_TORSO_DESACTUALIZADO' };
    }
  }
  if (desc.slotTorso) {
    const slotTorAct = typeof p.slotTorsoActual === 'string' ? p.slotTorsoActual.trim() : '';
    if (!slotTorAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'FALTA_SLOT_TORSO_ACTUAL' };
    }
    if (desc.slotTorso !== slotTorAct) {
      return { version: PIRO_CADERA_COMPOSITOR_VERSION, motor: PIRO_CADERA_MOTOR_REF, ok: false, motivo: 'SLOT_TORSO_DESACTUALIZADO' };
    }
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

async function calcularSha256AbCad_(ab, calcularShaAbFn) {
  if (typeof calcularShaAbFn === 'function') {
    try {
      const h = await calcularShaAbFn(ab);
      const norm = normShaOpt_(h);
      if (norm) return norm;
    } catch (e) {}
  }
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
    try {
      const dig = await crypto.subtle.digest('SHA-256', ab);
      return Array.from(new Uint8Array(dig)).map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
    } catch (e) {}
  }
  return '';
}

async function leerBlobYShaCadera_(pzObj, opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const urlRaw = (pzObj && typeof pzObj === 'object') ? (pzObj.url || pzObj.idbUrl || '') : '';
  const url = typeof urlRaw === 'string' ? urlRaw.trim() : '';
  const shaDecl = (pzObj && typeof pzObj === 'object')
    ? (normShaOpt_(pzObj.sha256) || normShaOpt_(pzObj.sha256_remoto))
    : '';
  if (!url) {
    return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: '', motivo: 'FALTA_URL_SPRITE' };
  }

  const esIdbUrl = url.indexOf('piro-idb://') === 0 || url.indexOf('idb://') === 0;
  let blob = null;
  let origen = '';

  if (esIdbUrl) {
    if (typeof o.leerActivoLocalFn !== 'function') {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'idb', motivo: 'LECTOR_IDB_NO_DISPONIBLE' };
    }
    try {
      const reg = await o.leerActivoLocalFn(url);
      if (!reg || !reg.blob) {
        return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'idb', motivo: 'FALTA_BLOB_IDB' };
      }
      blob = reg.blob;
      origen = 'idb';
    } catch (eIdb) {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'idb', motivo: 'ERROR_LECTURA_IDB' };
    }
  } else {
    let parsedUrl = null;
    try {
      const baseHref = (typeof o.baseHref === 'string' && o.baseHref.trim())
        ? o.baseHref.trim()
        : ((typeof document !== 'undefined' && document.baseURI)
          ? document.baseURI
          : ((typeof window !== 'undefined' && window.location && window.location.href) ? window.location.href : 'http://localhost/'));
      parsedUrl = new URL(url, baseHref);
    } catch (eUrl) {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'URL_SPRITE_INVALIDA' };
    }
    const proto = parsedUrl ? String(parsedUrl.protocol || '').toLowerCase() : '';
    if (proto !== 'http:' && proto !== 'https:' && proto !== 'blob:' && proto !== 'data:') {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'PROTOCOLO_NO_ADMITIDO' };
    }
    const fetchFn = typeof o.fetchFn === 'function' ? o.fetchFn : (typeof fetch === 'function' ? fetch : null);
    if (!fetchFn) {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'FETCH_NO_DISPONIBLE' };
    }
    try {
      const r = await fetchFn(parsedUrl.href, { cache: 'no-store' });
      if (!r || !r.ok) {
        return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'ERROR_HTTP_SPRITE' };
      }
      blob = await r.blob();
      if (!blob) {
        return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'FALTA_BLOB_HTTP' };
      }
      origen = 'http';
    } catch (eF) {
      return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: 'http', motivo: 'ERROR_FETCH_SPRITE' };
    }
  }

  let shaBlob = '';
  try {
    const ab = await blob.arrayBuffer();
    shaBlob = await calcularSha256AbCad_(ab, o.calcularShaAbFn);
  } catch (eH) {
    shaBlob = '';
  }

  if (!shaBlob) {
    return { ok: false, blob: null, sha256: '', shaDeclarado: shaDecl, coincideDeclarado: false, origen: origen, motivo: 'SHA_NO_DISPONIBLE' };
  }

  return {
    ok: true,
    blob: blob,
    sha256: shaBlob,
    shaDeclarado: shaDecl,
    coincideDeclarado: !shaDecl || shaDecl === shaBlob,
    origen: origen,
    motivo: ''
  };
}

async function decodificarBlobComoImagenCad_(blob, decodificarBlobFn) {
  if (!blob) return null;
  if (typeof decodificarBlobFn === 'function') {
    return await decodificarBlobFn(blob);
  }
  if (typeof Image === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return null;
  }
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise(function(res, rej) {
      const im = new Image();
      im.onload = function() { res(im); };
      im.onerror = function() { rej(new Error('IMAGEN_SPRITE_ILEGIBLE')); };
      im.src = objUrl;
    });
    if (img && typeof img.decode === 'function') {
      try { await img.decode(); } catch (eDec) {}
    }
    return img;
  } catch (eIm) {
    return null;
  } finally {
    if (typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(objUrl); } catch (eRev) {}
    }
  }
}

/**
 * Calcula el SHA-256 real sobre los bytes efectivos de una pieza de pelvis o
 * torso (`piro-idb://`, `idb://`, HTTP relativo/absoluto, `blob:` o `data:`).
 * Nunca usa la huella declarada en metadatos como respaldo.
 */
export async function calcularSha256RealSpriteCaderaV12Piro(pzObj, opts) {
  const r = await leerBlobYShaCadera_(pzObj, opts);
  return {
    ok: r.ok,
    sha256: r.sha256,
    shaDeclarado: r.shaDeclarado,
    coincideDeclarado: r.coincideDeclarado,
    origen: r.origen,
    motivo: r.motivo
  };
}

/**
 * Carga atomica de sprite verificado para Cadera v1.2 (pelvis o torso):
 *   1. Lee o descarga el Blob UNA SOLA VEZ (sin usar cache de imagenes vieja).
 *   2. Calcula el SHA-256 sobre los bytes exactos de ese mismo Blob.
 *   3. Si se indica `shaEsperado` y no coincide, falla cerrado sin devolver
 *      imagen (`img: null`, `coincideEsperado: false`).
 *   4. Si coincide (o no se fijo `shaEsperado`), decodifica ESE MISMO Blob y
 *      devuelve esa imagen lista para dibujar en Canvas.
 */
export async function cargarSpriteVerificadoCaderaV12Piro(pzObj, opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const shaEsp = normShaOpt_(o.shaEsperado);
  const r = await leerBlobYShaCadera_(pzObj, o);
  if (!r.ok || !r.blob || !r.sha256) {
    return {
      ok: false,
      img: null,
      sha256: '',
      shaDeclarado: r.shaDeclarado,
      coincideDeclarado: false,
      coincideEsperado: false,
      origen: r.origen,
      motivo: r.motivo || 'FALTA_BLOB_SPRITE'
    };
  }
  const coincideEsp = !shaEsp || r.sha256 === shaEsp;
  if (!coincideEsp) {
    return {
      ok: true,
      img: null,
      sha256: r.sha256,
      shaDeclarado: r.shaDeclarado,
      coincideDeclarado: r.coincideDeclarado,
      coincideEsperado: false,
      origen: r.origen,
      motivo: 'SHA_NO_COINCIDE_ESPERADO'
    };
  }
  const img = await decodificarBlobComoImagenCad_(r.blob, o.decodificarBlobFn);
  if (!img) {
    return {
      ok: false,
      img: null,
      sha256: '',
      shaDeclarado: r.shaDeclarado,
      coincideDeclarado: r.coincideDeclarado,
      coincideEsperado: false,
      origen: r.origen,
      motivo: 'IMAGEN_SPRITE_ILEGIBLE'
    };
  }
  return {
    ok: true,
    img: img,
    sha256: r.sha256,
    shaDeclarado: r.shaDeclarado,
    coincideDeclarado: r.coincideDeclarado,
    coincideEsperado: true,
    origen: r.origen,
    motivo: ''
  };
}
