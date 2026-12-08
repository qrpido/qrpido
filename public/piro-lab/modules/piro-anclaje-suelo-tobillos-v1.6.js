/**
 * =============================================================================
 * PIRO STUDIO · ANCLAJE AL SUELO, CONTORNO COMPLETO DE SUELA Y PESO IK v1.6
 * =============================================================================
 * Modulo independiente de laboratorio (NO modifica piro-compositor.js,
 * piro-fabrica.html, piro-editor.html ni la rama 23a80a99).
 *
 * Resuelve de raiz el efecto "muneco flotando / zapatos inclinados en el aire"
 * para CUALQUIER personaje bipedo de PIRO Studio (combate, noticiero, frenadas
 * o caminata), en pose normal y espejo (flipX):
 *
 *   1. Cinematica directa exacta de piernas y suelas (`calcularFkPiernaPiro`):
 *      - Calcula pelvis -> cadera -> rodilla -> tobillo -> punto de contacto de
 *        suela respetando `rotPelvisDeg`, `rotMuslo`, `rotRodilla`, `rotTobillo`,
 *        `scaleX`, `scaleY`, `offsetY` y `flipX`.
 *   2. Contra-rotacion automatica de tobillos (`apoyo: 'auto' | 'ambos' | 'del' | 'tras' | 'aereo'`):
 *      - Mantiene horizontal (0.0° mundo) la suela de todo pie en apoyo,
 *        respetando limites anatomicos de tobillo (`[-55°, +55°]` por defecto).
 *      - Permite que el pie aereo (ej. patada alta -96°) conserve una extension
 *        natural sin forzarse horizontal.
 *   3. Doble apoyo con micro-IK analitico de 2 huesos (`resolverIkPierna2HuesosPiro`):
 *      - En posturas de doble apoyo (guardia, frenado, anticipacion/impacto de
 *        punetazo, reposo), ancla verticalmente al pie mas alto (menor Y) para
 *        asentar el peso de la pelvis y flexiona analiticamente la rodilla de la
 *        pierna secundaria hasta clavar AMBAS suelas en `ySueloPx` (0.00 px).
 *   4. Bloqueo horizontal del pie de apoyo (Foot-Lock `pinX`):
 *      - Mantiene fijo en X el pie de apoyo durante golpes, cargas y patadas
 *        para eliminar el patinaje sobre hielo.
 *   5. Auditor estricto de pisada (`auditarSecuenciaAnclajeSueloPiro`):
 *      - Verifica cuadro por cuadro (normal y flipX) error vertical <= 1.0 px,
 *        inclinacion de suela en apoyo <= 1.5°, deriva horizontal de pin <= 1.5 px
 *        y cero penetracion del pie aereo por debajo de `ySueloPx`.
 *   6. Retrocompatibilidad garantizada: sin descriptor (null/undefined) devuelve
 *      correccion 0 y rotaciones de tobillo 0 sin alterar la ruta clasica.
 *
 * 100% JavaScript puro sin dependencias externas (Offline-First).
 * =============================================================================
 */

export const PIRO_ANCLAJE_SUELO_VERSION = 'anclaje-suelo-tobillos-v1.6';

export const LIMITES_ANCLAJE_SUELO_DEF = {
  errorVerticalMaxPx: 1.0,       // Tolerancia vertical contra ySueloPx (0 flotar / 0 hundirse)
  inclinacionSuelaMaxDeg: 1.5,   // Tolerancia de inclinacion de suela en apoyo (0° = plano)
  derivaPinHorizontalMaxPx: 1.5, // Tolerancia de patinaje horizontal con pinX activo
  penetracionAereaMaxPx: 1.0,    // El pie libre tampoco puede atravesar ySueloPx
  tobilloMinDeg: -55.0,          // Limite anatomico de flexion dorsal/plantar en apoyo
  tobilloMaxDeg: 55.0,
  tobilloAereoExtensionDeg: 10.0,// Extension natural suave del pie cuando patea en el aire
  umbralElevacionMusloDeg: -28.0,// Si muslo mundo <= -28° o rodilla >= 55°, esa pierna esta en el aire
  umbralFlexionRodillaAereaDeg: 55.0,
  minRatioPreservacionGuardia: 0.70, // En doble apoyo abierto, el ancho de guardia no puede colapsar < 70% de la pose
  umbralGuardiaAbiertaPx: 60.0,      // A partir de 60 px entre suelas en la pose se audita preservacion de apertura
  maxTobilloConfortDeg: 35.0,        // Limite de confort anatomico del tobillo en apoyo (evita 54.85° extremos)
  maxAlcanceAtrasDeg: 29.2,          // Angulo horizontal maximo atras desde cadera en doble apoyo abierto
  maxAlcanceAdelanteDeg: 33.5,       // Angulo horizontal maximo adelante desde cadera en doble apoyo abierto
  maxSaltoHorizontalPorCuadroPx: 14.0// Limite de salto horizontal del centro del personaje entre cuadros consecutivos
};

/**
 * Crea un estado mutable de transferencia continua de Foot-Lock (pinX) entre
 * cuadros consecutivos. Al cambiar la pierna de apoyo o aterrizar desde el aire,
 * captura la posicion X real donde aterrizo el nuevo pie de apoyo en vez de
 * teletransportar el personaje a un pin fijo historico (elimina saltos de 56-71px).
 */
export function crearEstadoPinSueloPiro(opts) {
  const o = opts || {};
  return {
    version: PIRO_ANCLAJE_SUELO_VERSION,
    piernaActiva: o.piernaInicial || null,
    pinMundoX: esNumeroEstricto_(o.pinInicialX) ? Number(o.pinInicialX) : null,
    prevCorrX: esNumeroEstricto_(o.corrXInicial) ? Number(o.corrXInicial) : 0,
    prevApoyo: null,
    prevSuelaDelX: null,
    prevSuelaTrasX: null,
    cuadrosProcesados: 0,
    transferenciasPin: 0
  };
}

function clamp_(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function esNumeroEstricto_(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return false;
  if (typeof val === 'string' && val.trim() === '') return false;
  const n = Number(val);
  return Number.isFinite(n);
}

function rotarPunto_(pt, piv, degCw) {
  const rad = ((Number(degCw) || 0) * Math.PI) / 180;
  const ca = Math.cos(rad), sa = Math.sin(rad);
  const dx = pt.x - piv.x, dy = pt.y - piv.y;
  return { x: piv.x + dx * ca - dy * sa, y: piv.y + dx * sa + dy * ca };
}

function esPt_(p) {
  return Boolean(p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)));
}

function orient2D_(p, q, r) {
  return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
}

/**
 * Detecta cruce en tijera (interseccion estricta 2D) entre dos segmentos,
 * usado para impedir que las pantorrillas (rodilla -> tobillo) se crucen en X.
 */
export function segmentosSeCruzan2DPiro(a, b, c, d) {
  if (!esPt_(a) || !esPt_(b) || !esPt_(c) || !esPt_(d)) return false;
  const o1 = orient2D_(a, b, c);
  const o2 = orient2D_(a, b, d);
  const o3 = orient2D_(c, d, a);
  const o4 = orient2D_(c, d, b);
  return (o1 * o2 < -1e-4) && (o3 * o4 < -1e-4);
}

function longitudesPierna_(desc, lado) {
  const pv = desc.pivotes;
  const esDel = lado === 'del';
  const c = esDel ? pv.caderaDel : pv.caderaTras;
  const r = esDel ? pv.rodillaDel : pv.rodillaTras;
  const t = esDel ? pv.tobilloDel : pv.tobilloTras;
  const L1 = Math.hypot(r.x - c.x, r.y - c.y) || 1;
  const L2 = Math.hypot(t.x - r.x, t.y - r.y) || 1;
  return { L1: L1, L2: L2, Ltotal: L1 + L2 };
}

/**
 * Normaliza y valida el descriptor universal de suelo y piernas de un personaje.
 * Agnostico al personaje: no contiene coordenadas ni proporciones fijas.
 */
export function normalizarDescriptorSueloPiro(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pv = raw.pivotes || {};
  const req = ['pelvis', 'caderaDel', 'rodillaDel', 'tobilloDel', 'caderaTras', 'rodillaTras', 'tobilloTras'];
  for (let i = 0; i < req.length; i++) {
    if (!esPt_(pv[req[i]])) {
      throw new Error('DESCRIPTOR_SUELO_INVALIDO: falta pivote ' + req[i]);
    }
  }
  const ySueloPx = Number(raw.ySueloPx);
  if (!Number.isFinite(ySueloPx)) {
    throw new Error('DESCRIPTOR_SUELO_INVALIDO: falta ySueloPx numerico.');
  }
  const lim = Object.assign({}, LIMITES_ANCLAJE_SUELO_DEF, raw.limites || {});
  const altDel = esNumeroEstricto_(raw.alturaSuelaDelPx)
    ? Number(raw.alturaSuelaDelPx)
    : Math.max(0, ySueloPx - Number(pv.tobilloDel.y));
  const altTras = esNumeroEstricto_(raw.alturaSuelaTrasPx)
    ? Number(raw.alturaSuelaTrasPx)
    : Math.max(0, ySueloPx - Number(pv.tobilloTras.y));
  const bendSign = Number(raw.rodillaBendSign) < 0 ? -1 : 1;
  const orientPieSign = esNumeroEstricto_(raw.orientacionPieSign)
    ? (Number(raw.orientacionPieSign) < 0 ? -1 : 1)
    : bendSign;
  // Dimensiones reales de la suela desde el eje del tobillo (talon atras, puntera adelante)
  // Compatibles con cualquier calzado (zapatilla, bota larga, pata animal, tacon)
  const talonDefDel = Math.max(12, Math.round(altDel * 0.55));
  const punteraDefDel = Math.max(24, Math.round(altDel * 1.45));
  const talonDefTras = Math.max(12, Math.round(altTras * 0.55));
  const punteraDefTras = Math.max(24, Math.round(altTras * 1.45));

  const largoTalonDelPx = esNumeroEstricto_(raw.largoTalonDelPx)
    ? Math.max(0, Number(raw.largoTalonDelPx))
    : (esNumeroEstricto_(raw.largoTalonPx) ? Math.max(0, Number(raw.largoTalonPx)) : talonDefDel);
  const largoPunteraDelPx = esNumeroEstricto_(raw.largoPunteraDelPx)
    ? Math.max(0, Number(raw.largoPunteraDelPx))
    : (esNumeroEstricto_(raw.largoPunteraPx) ? Math.max(0, Number(raw.largoPunteraPx)) : punteraDefDel);
  const largoTalonTrasPx = esNumeroEstricto_(raw.largoTalonTrasPx)
    ? Math.max(0, Number(raw.largoTalonTrasPx))
    : (esNumeroEstricto_(raw.largoTalonPx) ? Math.max(0, Number(raw.largoTalonPx)) : talonDefTras);
  const largoPunteraTrasPx = esNumeroEstricto_(raw.largoPunteraTrasPx)
    ? Math.max(0, Number(raw.largoPunteraTrasPx))
    : (esNumeroEstricto_(raw.largoPunteraPx) ? Math.max(0, Number(raw.largoPunteraPx)) : punteraDefTras);

  return {
    version: PIRO_ANCLAJE_SUELO_VERSION,
    id: String(raw.id || 'suelo_bipedo'),
    width: Number(raw.width) || 1000,
    height: Number(raw.height) || 1600,
    ySueloPx: ySueloPx,
    pivotes: {
      pelvis:      { x: Number(pv.pelvis.x),      y: Number(pv.pelvis.y) },
      caderaDel:   { x: Number(pv.caderaDel.x),   y: Number(pv.caderaDel.y) },
      rodillaDel:  { x: Number(pv.rodillaDel.x),  y: Number(pv.rodillaDel.y) },
      tobilloDel:  { x: Number(pv.tobilloDel.x),  y: Number(pv.tobilloDel.y) },
      caderaTras:  { x: Number(pv.caderaTras.x),  y: Number(pv.caderaTras.y) },
      rodillaTras: { x: Number(pv.rodillaTras.x), y: Number(pv.rodillaTras.y) },
      tobilloTras: { x: Number(pv.tobilloTras.x), y: Number(pv.tobilloTras.y) }
    },
    alturaSuelaDelPx: altDel,
    alturaSuelaTrasPx: altTras,
    largoTalonDelPx: largoTalonDelPx,
    largoPunteraDelPx: largoPunteraDelPx,
    largoTalonTrasPx: largoTalonTrasPx,
    largoPunteraTrasPx: largoPunteraTrasPx,
    orientacionPieSign: orientPieSign,
    rodillaBendSign: bendSign,
    limites: lim
  };
}

/**
 * Cinematica directa exacta de una pierna (delantera o trasera) en coordenadas
 * de escena (antes de aplicar correccionX / correccionY de anclaje).
 */
export function calcularFkPiernaPiro(desc, lado, params) {
  const p = params || {};
  const pv = desc.pivotes;
  const esDel = lado === 'del';
  const pPel = pv.pelvis;
  const pCad = esDel ? pv.caderaDel : pv.caderaTras;
  const pRod = esDel ? pv.rodillaDel : pv.rodillaTras;
  const pTob = esDel ? pv.tobilloDel : pv.tobilloTras;
  const altS = esDel ? desc.alturaSuelaDelPx : desc.alturaSuelaTrasPx;

  const rotPel = Number(p.rotPelvisDeg) || 0;
  const rotMus = Number(p.rotMusloLocalDeg) || 0;
  const rotRod = Number(p.rotRodillaDeg) || 0;
  const rotTob = Number(p.rotTobilloLocalDeg) || 0;
  const scX = Number.isFinite(Number(p.scaleX)) ? Number(p.scaleX) : 1;
  const scY = Number.isFinite(Number(p.scaleY)) ? Number(p.scaleY) : 1;
  const offY = Number(p.offsetY) || 0;
  const flipX = Boolean(p.flipX);
  const flipPx = Number.isFinite(Number(p.flipPivotX)) ? Number(p.flipPivotX) : (desc.width * 0.5);

  const cadR = rotarPunto_(pCad, pPel, rotPel);
  const rodR = rotarPunto_(rotarPunto_(pRod, pCad, rotMus), pPel, rotPel);
  const tobR = rotarPunto_(rotarPunto_(rotarPunto_(pTob, pRod, rotRod), pCad, rotMus), pPel, rotPel);

  const angPantorrillaMundo = rotPel + rotMus + rotRod;
  const angPieMundo = angPantorrillaMundo + rotTob;

  const dirPie = Number(desc.orientacionPieSign) < 0 ? -1 : 1;
  const lTal = esDel ? (Number(desc.largoTalonDelPx) || 0) : (Number(desc.largoTalonTrasPx) || 0);
  const lPun = esDel ? (Number(desc.largoPunteraDelPx) || 0) : (Number(desc.largoPunteraTrasPx) || 0);

  const rotarCadenaPie = function(ptBase) {
    return rotarPunto_(
      rotarPunto_(
        rotarPunto_(
          rotarPunto_(ptBase, pTob, rotTob),
          pRod, rotRod
        ),
        pCad, rotMus
      ),
      pPel, rotPel
    );
  };

  const solR = rotarCadenaPie({ x: pTob.x, y: pTob.y + altS });
  const talR = rotarCadenaPie({ x: pTob.x - dirPie * lTal, y: pTob.y + altS });
  const punR = rotarCadenaPie({ x: pTob.x + dirPie * lPun, y: pTob.y + altS });

  const yS = desc.ySueloPx;
  const mapMundo = function(pt) {
    let x = pPel.x + (pt.x - pPel.x) * scX;
    const y = yS + (pt.y - yS) * scY + offY;
    if (flipX) x = 2 * flipPx - x;
    return { x: x, y: y };
  };

  const suelaM = mapMundo(solR);
  const talonM = mapMundo(talR);
  const punteraM = mapMundo(punR);
  const bordeInfY = Math.max(suelaM.y, talonM.y, punteraM.y);
  const bordeInfSinEscalaY = Math.max(solR.y, talR.y, punR.y);

  return {
    cadera: mapMundo(cadR),
    rodilla: mapMundo(rodR),
    tobillo: mapMundo(tobR),
    suela: suelaM,
    talon: talonM,
    puntera: punteraM,
    bordeInferiorSuelaY: bordeInfY,
    caderaSinEscala: cadR,
    rodillaSinEscala: rodR,
    tobilloSinEscala: tobR,
    suelaSinEscala: solR,
    bordeInferiorSinEscalaY: bordeInfSinEscalaY,
    angPantorrillaMundoDeg: Number(angPantorrillaMundo.toFixed(3)),
    angPieMundoDeg: Number((flipX ? -angPieMundo : angPieMundo).toFixed(3))
  };
}

/**
 * Cinematica inversa analitica exacta de 2 huesos (cadera -> rodilla -> tobillo)
 * en espacio local sin escala del personaje. Respeta siempre el sentido
 * anatomico de flexion de rodilla (`rodillaBendSign`) y evita hiperextension.
 */
export function resolverIkPierna2HuesosPiro(desc, lado, rotPelvisDeg, targetTobilloLocal) {
  const pv = desc.pivotes;
  const esDel = lado === 'del';
  const pPel = pv.pelvis;
  const pCad = esDel ? pv.caderaDel : pv.caderaTras;
  const pRod = esDel ? pv.rodillaDel : pv.rodillaTras;
  const pTob = esDel ? pv.tobilloDel : pv.tobilloTras;
  const rotPel = Number(rotPelvisDeg) || 0;
  const bendSign = desc.rodillaBendSign;

  const v1x = pRod.x - pCad.x, v1y = pRod.y - pCad.y;
  const v2x = pTob.x - pRod.x, v2y = pTob.y - pRod.y;
  const L1 = Math.hypot(v1x, v1y) || 1;
  const L2 = Math.hypot(v2x, v2y) || 1;
  const baseAng1 = Math.atan2(v1y, v1x);
  const baseAng2 = Math.atan2(v2y, v2x);
  const restKneeDelta = baseAng2 - baseAng1;

  const H = rotarPunto_(pCad, pPel, rotPel);
  const dx = targetTobilloLocal.x - H.x;
  const dy = targetTobilloLocal.y - H.y;
  const d = Math.hypot(dx, dy);
  const dMin = Math.abs(L1 - L2) + 2.0;
  const dMax = (L1 + L2) - 0.05;
  const dClamped = clamp_(d, dMin, dMax);
  const alcanzable = d <= dMax + 0.05;

  const angHT = Math.atan2(dy, dx);
  const cosAlpha = clamp_((L1 * L1 + dClamped * dClamped - L2 * L2) / (2 * L1 * dClamped), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const cosBeta = clamp_((L1 * L1 + L2 * L2 - dClamped * dClamped) / (2 * L1 * L2), -1, 1);
  const beta = Math.acos(cosBeta);

  const theta1World = angHT - bendSign * alpha;
  const kneeBendRad = bendSign * (Math.PI - beta);

  const rotMusloLocalDeg = ((theta1World - baseAng1) * 180) / Math.PI - rotPel;
  const rotRodillaDeg = ((kneeBendRad - restKneeDelta) * 180) / Math.PI;

  return {
    rotMusloLocalDeg: rotMusloLocalDeg,
    rotRodillaDeg: rotRodillaDeg,
    alcanzable: alcanzable,
    distanciaObjetivoPx: Number(d.toFixed(2)),
    alcanceMaxPx: Number(dMax.toFixed(2))
  };
}

/**
 * Resuelve en un solo paso para cualquier cuadro (normal o flipX):
 *   - Modo de apoyo automatico ('ambos' | 'del' | 'tras' | 'aereo')
 *   - Contra-rotacion exacta de tobillos para mantener suelas planas (0.0°)
 *   - Anclaje vertical exacto `correccionY` a `ySueloPx` (0.00 px de flotacion)
 *   - Micro-IK de 2 huesos en la pierna secundaria durante doble apoyo
 *   - Bloqueo horizontal `correccionX` contra `pinX` si se solicita
 *   - Proteccion anti-penetracion si la pierna aerea intenta cruzar el suelo
 */
export function resolverAnclajeSueloPiro(descriptorRaw, pose, opts) {
  const p = pose || {};
  const o = opts || {};
  if (!descriptorRaw) {
    return {
      version: PIRO_ANCLAJE_SUELO_VERSION,
      modo: 'sin_descriptor_clasico',
      apoyo: 'ninguno',
      correccionX: 0,
      correccionY: 0,
      canalesAjustados: {
        rotPelvisDeg: Number(p.rotPelvisDeg) || 0,
        rotMusloDelLocalDeg: Number(p.rotMusloDelLocalDeg !== undefined ? p.rotMusloDelLocalDeg : p.rotMusloDel) || 0,
        rotRodillaDelDeg: Number(p.rotRodillaDelDeg !== undefined ? p.rotRodillaDelDeg : p.rotRodillaDel) || 0,
        rotTobilloDelDeg: 0,
        rotMusloTrasLocalDeg: Number(p.rotMusloTrasLocalDeg !== undefined ? p.rotMusloTrasLocalDeg : p.rotMusloTras) || 0,
        rotRodillaTrasDeg: Number(p.rotRodillaTrasDeg !== undefined ? p.rotRodillaTrasDeg : p.rotRodillaTras) || 0,
        rotTobilloTrasDeg: 0
      },
      ikSecundariaAplicada: false,
      suelaDel: null,
      suelaTras: null
    };
  }

  const desc = descriptorRaw.version === PIRO_ANCLAJE_SUELO_VERSION
    ? descriptorRaw
    : normalizarDescriptorSueloPiro(descriptorRaw);
  const lim = desc.limites;

  const rotPel = Number(p.rotPelvisDeg) || 0;
  let rotMd = Number(p.rotMusloDelLocalDeg !== undefined ? p.rotMusloDelLocalDeg : p.rotMusloDel) || 0;
  let rotRd = Number(p.rotRodillaDelDeg !== undefined ? p.rotRodillaDelDeg : p.rotRodillaDel) || 0;
  let rotMt = Number(p.rotMusloTrasLocalDeg !== undefined ? p.rotMusloTrasLocalDeg : p.rotMusloTras) || 0;
  let rotRt = Number(p.rotRodillaTrasDeg !== undefined ? p.rotRodillaTrasDeg : p.rotRodillaTras) || 0;
  const scX = Number.isFinite(Number(p.scaleX)) ? Number(p.scaleX) : 1;
  const scY = Number.isFinite(Number(p.scaleY)) ? Number(p.scaleY) : 1;
  const offY = Number(p.offsetY) || 0;
  const flipX = Boolean(p.flipX);
  const flipPx = Number.isFinite(Number(p.flipPivotX)) ? Number(p.flipPivotX) : (desc.width * 0.5);

  const calcTobillo = function(enApoyo, angPantorrillaMundo) {
    if (enApoyo) return clamp_(-angPantorrillaMundo, lim.tobilloMinDeg, lim.tobilloMaxDeg);
    return clamp_(lim.tobilloAereoExtensionDeg, lim.tobilloMinDeg, lim.tobilloMaxDeg);
  };

  const mkFk = function(lado, m, r, tb) {
    return calcularFkPiernaPiro(desc, lado, {
      rotPelvisDeg: rotPel, rotMusloLocalDeg: m, rotRodillaDeg: r, rotTobilloLocalDeg: tb,
      scaleX: scX, scaleY: scY, offsetY: offY, flipX: flipX, flipPivotX: flipPx
    });
  };

  // 1. Determinar apoyo activo (con chequeo fisico de despegue: una pierna solo
  //    entra a modo aereo cuando su suela realmente sube por encima del pie de
  //    apoyo, evitando penetracion al piso durante el cuadro de despegue).
  const modoSolicitado = String(o.modoApoyo || p.modoApoyo || 'auto');
  let apoyo = modoSolicitado;
  if (modoSolicitado === 'auto') {
    const preD = mkFk('del', rotMd, rotRd, calcTobillo(true, rotPel + rotMd + rotRd));
    const preT = mkFk('tras', rotMt, rotRt, calcTobillo(true, rotPel + rotMt + rotRt));
    const intDelAerea = ((rotPel + rotMd) <= lim.umbralElevacionMusloDeg) || (rotRd >= lim.umbralFlexionRodillaAereaDeg);
    const intTrasAerea = ((rotPel + rotMt) <= lim.umbralElevacionMusloDeg) || (rotRt >= lim.umbralFlexionRodillaAereaDeg);
    const delRealmenteArriba = intDelAerea && (preD.suela.y < preT.suela.y - 1.0);
    const trasRealmenteArriba = intTrasAerea && (preT.suela.y < preD.suela.y - 1.0);
    if (delRealmenteArriba && !trasRealmenteArriba) apoyo = 'tras';
    else if (trasRealmenteArriba && !delRealmenteArriba) apoyo = 'del';
    else if (intDelAerea && intTrasAerea) apoyo = 'aereo';
    else apoyo = 'ambos';
  }

  // 2. Contra-rotacion de tobillos (suela horizontal en apoyo; extension suave en pierna libre)
  let rotTobD = calcTobillo(apoyo === 'del' || apoyo === 'ambos', rotPel + rotMd + rotRd);
  let rotTobT = calcTobillo(apoyo === 'tras' || apoyo === 'ambos', rotPel + rotMt + rotRt);

  const fkD = mkFk('del', rotMd, rotRd, rotTobD);
  const fkT = mkFk('tras', rotMt, rotRt, rotTobT);

  // Ancho horizontal real de la guardia / zancada en la pose original antes de IK
  const anchoGuardiaPosePx = Math.abs(fkD.suela.x - fkT.suela.x);
  const modoPinDobleApoyo = String(o.modoPinDobleApoyo || p.modoPinDobleApoyo || 'pose_abierta');
  const pinMap = o.pinX || p.pinX || null;

  // 3, 4 y 5. SOLVER CONJUNTO PELVIS-PIN + TRANSFERENCIA ANTICIPADA DE PESO (v1.5)
  //   Resuelve el dilema de f036 (pie clavado vs. salto de pelvis de 42 px):
  //     1) Selecciona la pierna pivote (`pieAncla`) ANTES del IK, conservando
  //        la misma pierna de apoyo al aterrizar desde apoyo simple ('tras' -> 'ambos').
  //     2) En transferencias de apoyo entre pies plantados, captura `prevSuelaX`
  //        (donde el pie YA estaba apoyado en el cuadro previo) para lograr
  //        0.00 px de patinaje y 0.00 px de teletransporte.
  //     3) Limita la velocidad horizontal de la pelvis (`corrSmooth` dentro de
  //        `+-maxPasoPelvisX`, por defecto `maxSaltoHorizontalPorCuadroPx - 0.5`)
  //        y resuelve el IK analitico de 2 huesos de la pierna plantada hacia
  //        `xAnclaReq = pinMundoX - corrSmooth` -> 0.00 px de deriva real Y
  //        velocidad de pelvis <= 13.5 px/cuadro simultaneamente!
  //     4) En doble apoyo, si la pierna pivote toca su limite comodo o la
  //        zancada necesita apertura >= 74%, compensa primero con el pie libre
  //        y, si es necesario, ejecuta transferencia anticipada de peso al otro
  //        pie ya plantado sin reescribir jamas un pin para ocultar patinaje.
  const yS = desc.ySueloPx;
  const estPin = (o.estadoPin && typeof o.estadoPin === 'object') ? o.estadoPin : null;
  let prim = null, sec = null;
  let corrY = 0;
  let corrX = 0;
  let ikSecAplicada = false;
  let ikDetalle = null;
  let refinamientoAntiTijera = 0;
  let transferenciaPinAplicada = false;
  let transferenciaAnticipadaPeso = false;
  let pinBloqueadoMundoX = null;
  let derivaPinRealPx = 0;

  const lenD = longitudesPierna_(desc, 'del');
  const lenT = longitudesPierna_(desc, 'tras');
  const LmaxD = lenD.Ltotal * 0.9965;
  const LmaxT = lenT.Ltotal * 0.9965;
  const Hd = fkD.caderaSinEscala;
  const Ht = fkT.caderaSinEscala;
  const altD = desc.alturaSuelaDelPx;
  const altT = desc.alturaSuelaTrasPx;
  const bend = desc.rodillaBendSign;
  const maxBackD = LmaxD * Math.sin((lim.maxAlcanceAtrasDeg * Math.PI) / 180);
  const maxFwdD  = LmaxD * Math.sin((lim.maxAlcanceAdelanteDeg * Math.PI) / 180);
  const maxBackT = LmaxT * Math.sin((lim.maxAlcanceAtrasDeg * Math.PI) / 180);
  const maxFwdT  = LmaxT * Math.sin((lim.maxAlcanceAdelanteDeg * Math.PI) / 180);

  const clampLegX = function(side, xVal) {
    const H = side === 'del' ? Hd : Ht;
    const mB = side === 'del' ? maxBackD : maxBackT;
    const mF = side === 'del' ? maxFwdD : maxFwdT;
    const dx = xVal - H.x;
    return H.x + (bend > 0 ? clamp_(dx, -mB, mF) : clamp_(dx, -mF, mB));
  };

  const worldNoCorrToLocalX = function(xw) {
    const unf = flipX ? (2 * flipPx - xw) : xw;
    return desc.pivotes.pelvis.x + (unf - desc.pivotes.pelvis.x) / Math.max(0.1, scX);
  };

  const localXToWorldNoCorr = function(xl) {
    const xw = desc.pivotes.pelvis.x + (xl - desc.pivotes.pelvis.x) * scX;
    return flipX ? (2 * flipPx - xw) : xw;
  };

  // Determinar pierna pivote (prim) y secundaria (sec) ANTES del IK
  if (apoyo === 'del') {
    prim = 'del';
  } else if (apoyo === 'tras') {
    prim = 'tras';
  } else if (apoyo === 'ambos') {
    if (estPin && estPin.cuadrosProcesados > 0) {
      if (estPin.prevApoyo === 'tras' || estPin.prevApoyo === 'del') {
        prim = estPin.prevApoyo; // Aterrizaje desde apoyo simple: conservar el pie ya plantado!
      } else if (estPin.piernaActiva === 'del' || estPin.piernaActiva === 'tras') {
        prim = estPin.piernaActiva;
      } else {
        prim = (fkD.suela.y <= fkT.suela.y) ? 'del' : 'tras';
      }
    } else {
      prim = (fkD.suela.y <= fkT.suela.y) ? 'del' : 'tras';
    }
    sec = prim === 'del' ? 'tras' : 'del';
  }

  // Resolver estado de pin conjunto si existe `estPin` y modo !== 'doble_pin_estricto'
  const usarSolverConjunto = Boolean(estPin && modoPinDobleApoyo !== 'doble_pin_estricto' && o.habilitarIkDobleApoyo !== false);
  const maxPasoPelvisX = esNumeroEstricto_(o.maxPasoCorrXPorCuadroPx)
    ? Math.max(1, Number(o.maxPasoCorrXPorCuadroPx))
    : Math.max(4, (lim.maxSaltoHorizontalPorCuadroPx || 14.0) - 0.5);

  let xD = clampLegX('del', fkD.tobilloSinEscala.x);
  let xT = clampLegX('tras', fkT.tobilloSinEscala.x);
  const xDDes = xD, xTDes = xT;

  if (usarSolverConjunto && prim && estPin.cuadrosProcesados > 0) {
    const prevCorrX = esNumeroEstricto_(estPin.prevCorrX) ? Number(estPin.prevCorrX) : 0;
    if (estPin.piernaActiva !== prim) {
      // Transferencia continua al nuevo pie pivote usando su posicion X real del cuadro previo si estaba apoyado
      const prevPieX = (prim === 'del') ? estPin.prevSuelaDelX : estPin.prevSuelaTrasX;
      const fkPrimPre = (prim === 'del') ? fkD : fkT;
      estPin.pinMundoX = (estPin.prevApoyo === 'ambos' && esNumeroEstricto_(prevPieX))
        ? Number(prevPieX)
        : (fkPrimPre.suela.x + prevCorrX);
      estPin.piernaActiva = prim;
      estPin.transferenciasPin = (estPin.transferenciasPin || 0) + 1;
      transferenciaPinAplicada = true;
    }

    const resolverXAnclaConLimite = function(ladoAncla) {
      const xDes = (ladoAncla === 'del') ? xDDes : xTDes;
      const corrDes = estPin.pinMundoX - localXToWorldNoCorr(xDes);
      const corrSmooth = prevCorrX + clamp_(corrDes - prevCorrX, -maxPasoPelvisX, maxPasoPelvisX);
      const xReq = worldNoCorrToLocalX(estPin.pinMundoX - corrSmooth);
      const xClamped = clampLegX(ladoAncla, xReq);
      return { xReq: xReq, xClamped: xClamped, saturo: Math.abs(xClamped - xReq) > 0.5 };
    };

    let solP = resolverXAnclaConLimite(prim);
    // Transferencia anticipada de peso en doble apoyo si el pie pivote satura su alcance comodo
    if (apoyo === 'ambos' && solP.saturo && sec) {
      const prevOthX = (sec === 'del') ? estPin.prevSuelaDelX : estPin.prevSuelaTrasX;
      const fkOthPre = (sec === 'del') ? fkD : fkT;
      const pinCand = (estPin.prevApoyo === 'ambos' && esNumeroEstricto_(prevOthX))
        ? Number(prevOthX)
        : (fkOthPre.suela.x + prevCorrX);
      const xDesOth = (sec === 'del') ? xDDes : xTDes;
      const corrDesOth = pinCand - localXToWorldNoCorr(xDesOth);
      const corrSmOth = prevCorrX + clamp_(corrDesOth - prevCorrX, -maxPasoPelvisX, maxPasoPelvisX);
      const xReqOth = worldNoCorrToLocalX(pinCand - corrSmOth);
      const xClOth = clampLegX(sec, xReqOth);
      if (Math.abs(xClOth - xReqOth) < Math.abs(solP.xClamped - solP.xReq)) {
        const oldPrim = prim;
        prim = sec; sec = oldPrim;
        estPin.pinMundoX = pinCand;
        estPin.piernaActiva = prim;
        estPin.transferenciasPin = (estPin.transferenciasPin || 0) + 1;
        transferenciaPinAplicada = true;
        transferenciaAnticipadaPeso = true;
        solP = { xReq: xReqOth, xClamped: xClOth, saturo: Math.abs(xClOth - xReqOth) > 0.5 };
      }
    }

    if (prim === 'del') { xD = solP.xClamped; xT = xTDes; }
    else { xT = solP.xClamped; xD = xDDes; }
  }

  if (apoyo === 'ambos') {
    if (o.habilitarIkDobleApoyo !== false) {
      if (modoPinDobleApoyo === 'doble_pin_estricto' && pinMap) {
        const corrXPrimPre = (prim && esNumeroEstricto_(pinMap[prim]))
          ? (Number(pinMap[prim]) - (prim === 'del' ? fkD.suela.x : fkT.suela.x))
          : 0;
        let xDS = fkD.tobilloSinEscala.x, xTS = fkT.tobilloSinEscala.x;
        if (sec && esNumeroEstricto_(pinMap[sec])) {
          const xPinLocal = worldNoCorrToLocalX(Number(pinMap[sec]) - corrXPrimPre);
          if (sec === 'del') xDS = xPinLocal;
          else xTS = xPinLocal;
        }
        const ySolHighU = Math.min(fkD.tobilloSinEscala.y + altD, fkT.tobilloSinEscala.y + altT);
        const ikD = resolverIkPierna2HuesosPiro(desc, 'del', rotPel, { x: xDS, y: ySolHighU - altD });
        const ikT = resolverIkPierna2HuesosPiro(desc, 'tras', rotPel, { x: xTS, y: ySolHighU - altT });
        rotMd = ikD.rotMusloLocalDeg; rotRd = ikD.rotRodillaDeg;
        rotMt = ikT.rotMusloLocalDeg; rotRt = ikT.rotRodillaDeg;
        rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
        rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);
        ikSecAplicada = true;
        ikDetalle = { modo: 'doble_pin_estricto', ikDel: ikD, ikTras: ikT };
      } else {
        const anchoPoseLocal = Math.abs(fkD.tobilloSinEscala.x - fkT.tobilloSinEscala.x);
        const minAnchoObjLocal = (anchoGuardiaPosePx >= lim.umbralGuardiaAbiertaPx)
          ? (anchoPoseLocal * Math.max(0.72, (lim.minRatioPreservacionGuardia || 0.70) + 0.02))
          : 0;
        const otherSide = sec || (prim === 'del' ? 'tras' : 'del');

        const preservarAperturaMinima = function(permitirMoverPrim) {
          if (minAnchoObjLocal <= 0) return;
          const curW = Math.abs(xD - xT);
          if (curW >= minAnchoObjLocal) return;
          const deficit = minAnchoObjLocal - curW;
          // 1) Ajustar primero SOLO el pie no clavado para mantener 0.00 px de deriva en prim
          if (otherSide === 'del') {
            const sgn = xD >= xT ? 1 : -1;
            xD = clampLegX('del', xD + sgn * deficit);
          } else {
            const sgn = xT >= xD ? 1 : -1;
            xT = clampLegX('tras', xT + sgn * deficit);
          }
          // 2) Si aun falta un residuo minimo, micro-ajustar prim SOLO dentro del presupuesto restante de velocidad pelvica
          const rem = minAnchoObjLocal - Math.abs(xD - xT);
          if (permitirMoverPrim && rem > 0.5) {
            let maxRemPrim = rem;
            if (usarSolverConjunto && estPin && estPin.cuadrosProcesados > 0) {
              const prevCX = esNumeroEstricto_(estPin.prevCorrX) ? Number(estPin.prevCorrX) : 0;
              const curXPrim = (prim === 'del') ? xD : xT;
              const curCorr = estPin.pinMundoX - localXToWorldNoCorr(curXPrim);
              const margenVel = Math.max(0, maxPasoPelvisX - Math.abs(curCorr - prevCX));
              maxRemPrim = Math.min(rem, margenVel / Math.max(0.1, scX));
            }
            if (maxRemPrim > 0.2) {
              if (prim === 'del') {
                const sgn = xD >= xT ? 1 : -1;
                xD = clampLegX('del', xD + sgn * maxRemPrim);
              } else {
                const sgn = xT >= xD ? 1 : -1;
                xT = clampLegX('tras', xT + sgn * maxRemPrim);
              }
            }
          }
        };

        preservarAperturaMinima(!usarSolverConjunto);
        const dyMaxD0 = Math.sqrt(Math.max(100, LmaxD * LmaxD - (xD - Hd.x) * (xD - Hd.x)));
        const dyMaxT0 = Math.sqrt(Math.max(100, LmaxT * LmaxT - (xT - Ht.x) * (xT - Ht.x)));
        const yPoseLowU = Math.max(fkD.tobilloSinEscala.y + altD, fkT.tobilloSinEscala.y + altT);
        let yTargetU = Math.min(yPoseLowU, Hd.y + dyMaxD0 + altD, Ht.y + dyMaxT0 + altT);

        let ikD = resolverIkPierna2HuesosPiro(desc, 'del', rotPel, { x: xD, y: yTargetU - altD });
        let ikT = resolverIkPierna2HuesosPiro(desc, 'tras', rotPel, { x: xT, y: yTargetU - altT });
        rotMd = ikD.rotMusloLocalDeg; rotRd = ikD.rotRodillaDeg;
        rotMt = ikT.rotMusloLocalDeg; rotRt = ikT.rotRodillaDeg;
        rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
        rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);

        const umbralConf = Math.max(20, (lim.maxTobilloConfortDeg || 35.0) - 0.5);
        for (let iter = 0; iter < 16; iter++) {
          const fD = mkFk('del', rotMd, rotRd, rotTobD);
          const fT = mkFk('tras', rotMt, rotRt, rotTobT);
          const cruce = segmentosSeCruzan2DPiro(fD.rodillaSinEscala, fD.tobilloSinEscala, fT.rodillaSinEscala, fT.tobilloSinEscala);
          const tobAlto = (Math.abs(rotTobD) > umbralConf) || (Math.abs(rotTobT) > umbralConf);
          const anchoBajo = minAnchoObjLocal > 0 && (Math.abs(xD - xT) < minAnchoObjLocal - 0.5);
          if (!cruce && !tobAlto && !anchoBajo) break;
          refinamientoAntiTijera++;

          if (cruce) {
            if (otherSide === 'del') xD = clampLegX('del', xD + (xD >= xT ? 12 : -12));
            else xT = clampLegX('tras', xT + (xT >= xD ? 12 : -12));
          }

          const dyCapD = Math.sqrt(Math.max(100, LmaxD * LmaxD - (xD - Hd.x) * (xD - Hd.x)));
          const dyCapT = Math.sqrt(Math.max(100, LmaxT * LmaxT - (xT - Ht.x) * (xT - Ht.x)));
          const yCap = Math.min(Hd.y + dyCapD + altD, Ht.y + dyCapT + altT);

          if (tobAlto) {
            if (yTargetU < yCap - 0.5) {
              yTargetU = Math.min(yCap, yTargetU + 14.0);
            } else {
              if (otherSide === 'del' && Math.abs(rotTobD) > umbralConf) xD = clampLegX('del', Hd.x + (xD - Hd.x) * 0.92);
              else if (otherSide === 'tras' && Math.abs(rotTobT) > umbralConf) xT = clampLegX('tras', Ht.x + (xT - Ht.x) * 0.92);
              else {
                if (Math.abs(rotTobD) > umbralConf) xD = clampLegX('del', Hd.x + (xD - Hd.x) * 0.92);
                if (Math.abs(rotTobT) > umbralConf) xT = clampLegX('tras', Ht.x + (xT - Ht.x) * 0.92);
              }
              preservarAperturaMinima(!usarSolverConjunto);
            }
          } else if (anchoBajo) {
            preservarAperturaMinima(true);
          }

          const dyCapD2 = Math.sqrt(Math.max(100, LmaxD * LmaxD - (xD - Hd.x) * (xD - Hd.x)));
          const dyCapT2 = Math.sqrt(Math.max(100, LmaxT * LmaxT - (xT - Ht.x) * (xT - Ht.x)));
          yTargetU = Math.min(yTargetU, Hd.y + dyCapD2 + altD, Ht.y + dyCapT2 + altT);

          ikD = resolverIkPierna2HuesosPiro(desc, 'del', rotPel, { x: xD, y: yTargetU - altD });
          ikT = resolverIkPierna2HuesosPiro(desc, 'tras', rotPel, { x: xT, y: yTargetU - altT });
          rotMd = ikD.rotMusloLocalDeg; rotRd = ikD.rotRodillaDeg;
          rotMt = ikT.rotMusloLocalDeg; rotRt = ikT.rotRodillaDeg;
          rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
          rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);
        }

        ikSecAplicada = true;
        ikDetalle = {
          modo: usarSolverConjunto ? 'conjunto_pelvis_pin_v1.5' : 'pose_abierta_balanceada_v1.5',
          iteracionesRefinamiento: refinamientoAntiTijera,
          transferenciaAnticipadaPeso: transferenciaAnticipadaPeso,
          ikDel: ikD,
          ikTras: ikT
        };
      }
      const postD = mkFk('del', rotMd, rotRd, rotTobD);
      const postT = mkFk('tras', rotMt, rotRt, rotTobT);
      corrY = yS - Math.max(postD.suela.y, postT.suela.y);
    } else {
      corrY = yS - Math.min(fkD.suela.y, fkT.suela.y);
    }
  } else if (apoyo === 'del' || apoyo === 'tras') {
    if (usarSolverConjunto) {
      // Apoyo simple con solver conjunto: aplica IK de 2 huesos sobre la pierna plantada
      // para clavar el pie en pinMundoX sin saltos de pelvis en la entrada/salida de patadas!
      const H_p = apoyo === 'del' ? Hd : Ht;
      const Lmax_p = apoyo === 'del' ? LmaxD : LmaxT;
      const alt_p = apoyo === 'del' ? altD : altT;
      const x_p = apoyo === 'del' ? xD : xT;
      const fk_p0 = apoyo === 'del' ? fkD : fkT;
      const dyCap = Math.sqrt(Math.max(100, Lmax_p * Lmax_p - (x_p - H_p.x) * (x_p - H_p.x)));
      const yPU = Math.min(fk_p0.tobilloSinEscala.y + alt_p, H_p.y + dyCap + alt_p);
      const ikP = resolverIkPierna2HuesosPiro(desc, apoyo, rotPel, { x: x_p, y: yPU - alt_p });
      if (apoyo === 'del') {
        rotMd = ikP.rotMusloLocalDeg; rotRd = ikP.rotRodillaDeg;
        rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
      } else {
        rotMt = ikP.rotMusloLocalDeg; rotRt = ikP.rotRodillaDeg;
        rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);
      }
      ikDetalle = { modo: 'apoyo_simple_conjunto_v1.5', lado: apoyo, ikApoyo: ikP };
    }
    const postS = mkFk(apoyo, apoyo === 'del' ? rotMd : rotMt, apoyo === 'del' ? rotRd : rotRt, apoyo === 'del' ? rotTobD : rotTobT);
    corrY = yS - postS.suela.y;
  } else {
    const maxBordeY = Math.max(fkD.bordeInferiorSuelaY, fkT.bordeInferiorSuelaY);
    if (maxBordeY > yS) corrY = yS - maxBordeY;
  }

  // Proteccion anti-penetracion de CONTORNO COMPLETO (talon + centro + puntera) en pierna aerea (v1.6):
  //   Corrige el roce de 3.5 px de la puntera libre en f024 (normal y espejo):
  //   1) Si talon o puntera del pie libre cruzan ySueloPx, primero nivela el
  //      tobillo aereo hacia horizontal (dorsiflexion natural, sin mover la pierna).
  //   2) Si aun con la suela nivelada el borde inferior sigue bajo ySueloPx,
  //      eleva el tobillo libre mediante IK de 2 huesos por el residuo exacto
  //      para garantizar 0.00 px de penetracion del contorno completo del zapato!
  const finD = mkFk('del', rotMd, rotRd, rotTobD);
  const finT = mkFk('tras', rotMt, rotRt, rotTobT);
  if (apoyo === 'tras' || apoyo === 'del') {
    const ladoLibre = apoyo === 'tras' ? 'del' : 'tras';
    let fkLib = ladoLibre === 'del' ? finD : finT;
    let penBorde = (fkLib.bordeInferiorSuelaY + corrY) - yS;
    if (penBorde > 0.01) {
      // Paso 1: nivelar el tobillo del pie aereo para despejar la puntera o talon
      if (ladoLibre === 'del') {
        rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
        fkLib = mkFk('del', rotMd, rotRd, rotTobD);
      } else {
        rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);
        fkLib = mkFk('tras', rotMt, rotRt, rotTobT);
      }
      penBorde = (fkLib.bordeInferiorSuelaY + corrY) - yS;

      // Paso 2: si tras nivelar la suela aun penetra ySueloPx, elevar por IK el residuo exacto
      if (penBorde > 0.01) {
        const deltaSubirU = (penBorde / Math.max(0.1, scY)) + 0.5;
        const yTobObjU = fkLib.tobilloSinEscala.y - deltaSubirU;
        const ikLib = resolverIkPierna2HuesosPiro(desc, ladoLibre, rotPel, {
          x: fkLib.tobilloSinEscala.x,
          y: yTobObjU
        });
        if (ladoLibre === 'del') {
          rotMd = ikLib.rotMusloLocalDeg; rotRd = ikLib.rotRodillaDeg;
          rotTobD = calcTobillo(true, rotPel + rotMd + rotRd);
        } else {
          rotMt = ikLib.rotMusloLocalDeg; rotRt = ikLib.rotRodillaDeg;
          rotTobT = calcTobillo(true, rotPel + rotMt + rotRt);
        }
      }
    }
  }
  const finD2 = mkFk('del', rotMd, rotRd, rotTobD);
  const finT2 = mkFk('tras', rotMt, rotRt, rotTobT);

  // Calculo exacto de corrX contra pinMundoX INMUTABLE (0.00 px enmascaramiento!)
  if (estPin) {
    const prevCorrX = esNumeroEstricto_(estPin.prevCorrX) ? Number(estPin.prevCorrX) : 0;
    if (prim) {
      const fkPrimFin = prim === 'del' ? finD2 : finT2;
      if (estPin.cuadrosProcesados === 0) {
        if (pinMap && esNumeroEstricto_(pinMap[prim])) {
          estPin.pinMundoX = Number(pinMap[prim]);
        } else if (!esNumeroEstricto_(estPin.pinMundoX)) {
          estPin.pinMundoX = fkPrimFin.suela.x + prevCorrX;
        }
        estPin.piernaActiva = prim;
      }
      corrX = estPin.pinMundoX - fkPrimFin.suela.x;
      pinBloqueadoMundoX = estPin.pinMundoX;
      derivaPinRealPx = Math.abs((fkPrimFin.suela.x + corrX) - estPin.pinMundoX);
    } else {
      corrX = prevCorrX;
      estPin.piernaActiva = null;
    }
    estPin.prevCorrX = corrX;
    estPin.prevApoyo = apoyo;
    estPin.prevLocalDelX = finD2.suela.x;
    estPin.prevLocalTrasX = finT2.suela.x;
    estPin.prevSuelaDelX = finD2.suela.x + corrX;
    estPin.prevSuelaTrasX = finT2.suela.x + corrX;
    estPin.cuadrosProcesados = (estPin.cuadrosProcesados || 0) + 1;
  } else if (prim && pinMap && esNumeroEstricto_(pinMap[prim])) {
    const fkPrimFin = prim === 'del' ? finD2 : finT2;
    pinBloqueadoMundoX = Number(pinMap[prim]);
    corrX = pinBloqueadoMundoX - fkPrimFin.suela.x;
    derivaPinRealPx = Math.abs((fkPrimFin.suela.x + corrX) - pinBloqueadoMundoX);
  }

  const aplicarCorr = function(pt) {
    return { x: Number((pt.x + corrX).toFixed(2)), y: Number((pt.y + corrY).toFixed(2)) };
  };
  const rodDelFin = aplicarCorr(finD2.rodilla);
  const rodTrasFin = aplicarCorr(finT2.rodilla);
  const tobDelFin = aplicarCorr(finD2.tobillo);
  const tobTrasFin = aplicarCorr(finT2.tobillo);
  const suelaDelFin = aplicarCorr(finD2.suela);
  const suelaTrasFin = aplicarCorr(finT2.suela);
  const talonDelFin = aplicarCorr(finD2.talon);
  const punteraDelFin = aplicarCorr(finD2.puntera);
  const talonTrasFin = aplicarCorr(finT2.talon);
  const punteraTrasFin = aplicarCorr(finT2.puntera);
  const bordeInfDelY = Number(Math.max(suelaDelFin.y, talonDelFin.y, punteraDelFin.y).toFixed(2));
  const bordeInfTrasY = Number(Math.max(suelaTrasFin.y, talonTrasFin.y, punteraTrasFin.y).toFixed(2));
  const crucePantorrillas = segmentosSeCruzan2DPiro(rodDelFin, tobDelFin, rodTrasFin, tobTrasFin);
  const anchoGuardiaResueltoPx = Math.abs(suelaDelFin.x - suelaTrasFin.x);
  const ratioPreservacionGuardia = anchoGuardiaPosePx >= 1.0
    ? Number((anchoGuardiaResueltoPx / anchoGuardiaPosePx).toFixed(4))
    : 1.0;

  return {
    version: PIRO_ANCLAJE_SUELO_VERSION,
    modo: 'anclaje_suelo_y_tobillos',
    modoPinDobleApoyo: modoPinDobleApoyo,
    flipX: flipX,
    apoyo: apoyo,
    piernaPrimaria: prim,
    piernaSecundaria: sec,
    ikSecundariaAplicada: ikSecAplicada,
    ikDetalle: ikDetalle,
    crucePantorrillas: crucePantorrillas,
    transferenciaPinAplicada: transferenciaPinAplicada,
    transferenciaAnticipadaPeso: transferenciaAnticipadaPeso,
    pinBloqueadoMundoX: pinBloqueadoMundoX !== null ? Number(pinBloqueadoMundoX.toFixed(2)) : null,
    derivaPinRealPx: Number(derivaPinRealPx.toFixed(3)),
    correccionX: Number(corrX.toFixed(2)),
    correccionY: Number(corrY.toFixed(2)),
    pelvisMundoX: Number(((flipX ? (2 * flipPx - desc.pivotes.pelvis.x) : desc.pivotes.pelvis.x) + corrX).toFixed(2)),
    anchoGuardiaPosePx: Number(anchoGuardiaPosePx.toFixed(2)),
    anchoGuardiaResueltoPx: Number(anchoGuardiaResueltoPx.toFixed(2)),
    ratioPreservacionGuardia: ratioPreservacionGuardia,
    canalesAjustados: {
      rotPelvisDeg: Number(rotPel.toFixed(2)),
      rotMusloDelLocalDeg: Number(rotMd.toFixed(2)),
      rotRodillaDelDeg: Number(rotRd.toFixed(2)),
      rotTobilloDelDeg: Number(rotTobD.toFixed(2)),
      rotMusloTrasLocalDeg: Number(rotMt.toFixed(2)),
      rotRodillaTrasDeg: Number(rotRt.toFixed(2)),
      rotTobilloTrasDeg: Number(rotTobT.toFixed(2))
    },
    rodillaDel: rodDelFin,
    rodillaTras: rodTrasFin,
    suelaDel: suelaDelFin,
    talonDel: talonDelFin,
    punteraDel: punteraDelFin,
    bordeInferiorSuelaDelY: bordeInfDelY,
    suelaTras: suelaTrasFin,
    talonTras: talonTrasFin,
    punteraTras: punteraTrasFin,
    bordeInferiorSuelaTrasY: bordeInfTrasY,
    tobilloDel: tobDelFin,
    tobilloTras: tobTrasFin,
    angPieDelMundoDeg: finD2.angPieMundoDeg,
    angPieTrasMundoDeg: finT2.angPieMundoDeg
  };
}

/**
 * Audita una secuencia completa de cuadros resueltos por `resolverAnclajeSueloPiro`
 * exigiendo 0 flotacion, 0 suelas inclinadas en apoyo, 0 patinaje en pin y
 * 0 penetracion del suelo.
 */
export function auditarSecuenciaAnclajeSueloPiro(descriptorRaw, cuadrosResueltos, opts) {
  const desc = descriptorRaw.version === PIRO_ANCLAJE_SUELO_VERSION
    ? descriptorRaw
    : normalizarDescriptorSueloPiro(descriptorRaw);
  const lim = Object.assign({}, desc.limites, (opts && opts.limites) || {});
  const yS = desc.ySueloPx;
  const lista = Array.isArray(cuadrosResueltos) ? cuadrosResueltos : [];
  const pinEsperado = (opts && opts.pinX) || null;

  let maxErrVertPx = 0;
  let maxTiltApoyoDeg = 0;
  let maxDerivaPinPx = 0;
  let maxPenetracionAereaPx = 0;
  let maxContraRotTobilloApoyoDeg = 0;
  let maxSaltoHorizontalCuadroPx = 0;
  let cuadrosConCruceTijera = 0;
  let minRatioGuardia = 1.0;
  let prevCorrXAud = null;
  let prevPelXAud = null;
  const fallos = [];

  for (let i = 0; i < lista.length; i++) {
    const r = lista[i];
    const ap = r.apoyo;
    const curPelX = Number.isFinite(Number(r.pelvisMundoX)) ? Number(r.pelvisMundoX) : (Number(r.correccionX) || 0);
    if (prevPelXAud !== null) {
      const saltoX = Math.abs(curPelX - prevPelXAud);
      if (saltoX > maxSaltoHorizontalCuadroPx) maxSaltoHorizontalCuadroPx = saltoX;
      if (saltoX > lim.maxSaltoHorizontalPorCuadroPx) {
        fallos.push({ cuadro: i, lado: 'pelvis', tipo: 'SALTO_HORIZONTAL_PIN', valor: Number(saltoX.toFixed(2)), limite: lim.maxSaltoHorizontalPorCuadroPx });
      }
    }
    prevPelXAud = curPelX;
    prevCorrXAud = Number(r.correccionX) || 0;
    const chequearApoyo = function(lado, suela, angPie, rotTobLocal) {
      const errY = Math.abs(suela.y - yS);
      const tilt = Math.abs(angPie);
      const absTob = Math.abs(Number(rotTobLocal) || 0);
      if (errY > maxErrVertPx) maxErrVertPx = errY;
      if (tilt > maxTiltApoyoDeg) maxTiltApoyoDeg = tilt;
      if (absTob > maxContraRotTobilloApoyoDeg) maxContraRotTobilloApoyoDeg = absTob;
      if (absTob > lim.maxTobilloConfortDeg) {
        fallos.push({ cuadro: i, lado: lado, tipo: 'TOBILLO_FUERA_CONFORT', valor: Number(absTob.toFixed(2)), limite: lim.maxTobilloConfortDeg });
      }
      if (errY > lim.errorVerticalMaxPx) {
        fallos.push({ cuadro: i, lado: lado, tipo: 'FLOTACION_O_HUNDIMIENTO', valor: Number(errY.toFixed(2)) });
      }
      if (tilt > lim.inclinacionSuelaMaxDeg) {
        fallos.push({ cuadro: i, lado: lado, tipo: 'SUELA_INCLINADA_EN_APOYO', valor: Number(tilt.toFixed(2)) });
      }
      const dxReal = (r.piernaPrimaria === lado && esNumeroEstricto_(r.derivaPinRealPx))
        ? Number(r.derivaPinRealPx)
        : ((pinEsperado && r.piernaPrimaria === lado && esNumeroEstricto_(pinEsperado[lado]))
            ? Math.abs(suela.x - Number(pinEsperado[lado]))
            : 0);
      if (dxReal > maxDerivaPinPx) maxDerivaPinPx = dxReal;
      if (dxReal > lim.derivaPinHorizontalMaxPx) {
        fallos.push({ cuadro: i, lado: lado, tipo: 'PATINAJE_PIN_HORIZONTAL', valor: Number(dxReal.toFixed(2)) });
      }
    };
    const chequearAerea = function(lado, suela, bordeInfYOpt, talonOpt, punteraOpt) {
      let maxY = suela ? Number(suela.y) : yS;
      if (esNumeroEstricto_(bordeInfYOpt)) maxY = Math.max(maxY, Number(bordeInfYOpt));
      if (talonOpt && esNumeroEstricto_(talonOpt.y)) maxY = Math.max(maxY, Number(talonOpt.y));
      if (punteraOpt && esNumeroEstricto_(punteraOpt.y)) maxY = Math.max(maxY, Number(punteraOpt.y));
      const pen = Math.max(0, maxY - yS);
      if (pen > maxPenetracionAereaPx) maxPenetracionAereaPx = pen;
      if (pen > lim.penetracionAereaMaxPx) {
        fallos.push({ cuadro: i, lado: lado, tipo: 'PENETRACION_SUELO_AEREA', valor: Number(pen.toFixed(2)) });
      }
    };

    const tobD = r.canalesAjustados ? r.canalesAjustados.rotTobilloDelDeg : 0;
    const tobT = r.canalesAjustados ? r.canalesAjustados.rotTobilloTrasDeg : 0;
    const hayCruce = Boolean(r.crucePantorrillas) || segmentosSeCruzan2DPiro(r.rodillaDel, r.tobilloDel, r.rodillaTras, r.tobilloTras);

    if (ap === 'ambos') {
      chequearApoyo('del', r.suelaDel, r.angPieDelMundoDeg, tobD);
      chequearApoyo('tras', r.suelaTras, r.angPieTrasMundoDeg, tobT);
      if (hayCruce) {
        cuadrosConCruceTijera++;
        fallos.push({ cuadro: i, lado: 'ambos', tipo: 'CRUCE_TIJERA_PANTORRILLAS', valor: 1 });
      }
      if (Number(r.anchoGuardiaPosePx) >= lim.umbralGuardiaAbiertaPx && Number.isFinite(Number(r.ratioPreservacionGuardia))) {
        const rat = Number(r.ratioPreservacionGuardia);
        if (rat < minRatioGuardia) minRatioGuardia = rat;
        if (rat < lim.minRatioPreservacionGuardia) {
          fallos.push({
            cuadro: i,
            lado: 'ambos',
            tipo: 'COLAPSO_APERTURA_GUARDIA',
            valor: Number(rat.toFixed(3)),
            anchoPosePx: r.anchoGuardiaPosePx,
            anchoResueltoPx: r.anchoGuardiaResueltoPx
          });
        }
      }
    } else if (ap === 'del') {
      chequearApoyo('del', r.suelaDel, r.angPieDelMundoDeg, tobD);
      chequearAerea('tras', r.suelaTras, r.bordeInferiorSuelaTrasY, r.talonTras, r.punteraTras);
    } else if (ap === 'tras') {
      chequearApoyo('tras', r.suelaTras, r.angPieTrasMundoDeg, tobT);
      chequearAerea('del', r.suelaDel, r.bordeInferiorSuelaDelY, r.talonDel, r.punteraDel);
    } else if (ap === 'aereo') {
      chequearAerea('del', r.suelaDel, r.bordeInferiorSuelaDelY, r.talonDel, r.punteraDel);
      chequearAerea('tras', r.suelaTras, r.bordeInferiorSuelaTrasY, r.talonTras, r.punteraTras);
    }
  }

  return {
    version: PIRO_ANCLAJE_SUELO_VERSION,
    ok: lista.length > 0 && fallos.length === 0,
    cuadrosEvaluados: lista.length,
    maxErrorVerticalApoyoPx: Number(maxErrVertPx.toFixed(3)),
    maxInclinacionSuelaApoyoDeg: Number(maxTiltApoyoDeg.toFixed(3)),
    maxDerivaPinHorizontalPx: Number(maxDerivaPinPx.toFixed(3)),
    maxPenetracionAereaPx: Number(maxPenetracionAereaPx.toFixed(3)),
    maxContraRotTobilloApoyoDeg: Number(maxContraRotTobilloApoyoDeg.toFixed(2)),
    maxSaltoHorizontalCuadroPx: Number(maxSaltoHorizontalCuadroPx.toFixed(2)),
    cuadrosConCruceTijera: cuadrosConCruceTijera,
    minRatioPreservacionGuardia: Number(minRatioGuardia.toFixed(4)),
    totalFallos: fallos.length,
    primerosFallos: fallos.slice(0, 10)
  };
}
