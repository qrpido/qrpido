/**
 * =============================================================================
 * PIRO STUDIO · PLANTILLA MAESTRA PARAMETRIZADA DE FABRICA v1.1.1
 * =============================================================================
 * Generador universal y determinista del paquete completo de laminas,
 * referencias de registro facial y esquema de articulacion 360° para CUALQUIER
 * personaje bipedo de PIRO Studio (humano o antropomorfo, cualquier estatura,
 * complexion o vello facial, CERO condicionales por nombre de personaje).
 *
 * Correcciones de v1.1 sobre v1.0 (cierre de los 3 bloqueos del informe Drive):
 *   1. Validacion estricta SIN recortes silenciosos (`validarFichaPersonajeFabricaPiro`):
 *      - Rechaza explicitamente valores fuera de rango o no numericos en
 *        `alturaCm` [95-240], `contextura` [0.70-1.50], `escalaCabeza` [0.78-1.40],
 *        `ratioTorsoPiernas` [0.38-0.58], `anchoPunoMangaPx` [20-120],
 *        `altoCabezaPx` [120-600], `grosorTintaPx` [2-12], y opcionales
 *        `largoTalonPx` [8-120] y `largoPunteraPx` [16-180].
 *      - CERO llamadas a `clamp_()` que oculten entradas invalidas.
 *   2. Medidas calibradas inyectadas en los prompts y metas de corte:
 *      - Modificar `anchoPunoMangaPx` o `altoCabezaPx` recalcula e inyecta
 *        directamente en los prompts de manos, despiece y bocas el ancho de
 *        muneca objetivo, el solape proporcional (`Math.max(8, round(ancho*0.22))`),
 *        los rangos de altura en px para mano abierta (`28%-48%`) y puno cerrado
 *        (`20%-36%`), y los topes exactos de boca (`<= 18%` desde nariz y
 *        `>= 8%` hasta menton).
 *   3. Referencias de registro facial y esquema completo de articulacion 360°:
 *      - Entrega `referenciasRegistroBoca` (base nasal, pivote boca, menton,
 *        mascara de borrado y capa superior de bigote cuando aplica).
 *      - Entrega `esquemaVistas360` con los 17 pivotes universales, orden de
 *        capas y prompts modulares para las 4 vistas restantes (`frente`,
 *        `perfil`, `espalda_tres_cuartos`, `espalda`), estableciendo que `flipX`
 *        nunca sustituye a `perfil` ni a `espalda`.
 *
 * 100% JavaScript puro sin dependencias externas (Offline-First).
 * =============================================================================
 */

export const PIRO_FABRICA_PLANTILLA_VERSION = 'fabrica-plantilla-maestra-v1.1.1';

export const RANGOS_FICHA_FABRICA_DEF = {
  alturaCm:          { min: 95,   max: 240,  obligatorio: true },
  contextura:        { min: 0.70, max: 1.50, obligatorio: false, defecto: 1.0 },
  escalaCabeza:      { min: 0.78, max: 1.40, obligatorio: false, defecto: 1.0 },
  ratioTorsoPiernas: { min: 0.38, max: 0.58, obligatorio: false, defecto: 0.48 },
  anchoPunoMangaPx:  { min: 20,   max: 120,  obligatorio: true },
  altoCabezaPx:      { min: 120,  max: 600,  obligatorio: true },
  grosorTintaPx:     { min: 2,    max: 12,   obligatorio: false, defecto: 5 },
  largoTalonPx:      { min: 8,    max: 120,  obligatorio: false, defecto: 26 },
  largoPunteraPx:    { min: 16,   max: 180,  obligatorio: false, defecto: 68 }
};

export const PIVOTES_UNIVERSALES_17 = [
  'pelvis', 'torso', 'cuello_base', 'cabeza_pivote', 'mandibula_bisagra',
  'hombroDel', 'codoDel', 'munecaDel',
  'hombroTras', 'codoTras', 'munecaTras',
  'caderaDel', 'rodillaDel', 'tobilloDel',
  'caderaTras', 'rodillaTras', 'tobilloTras'
];

export const VISTAS_GIRO_360_DEF = [
  { id: 'frente',               anguloDeg: 0,   requiereBoca34: false, permiteEspejoParaOpuesto: false, descripcionIngles: 'FRONT view facing camera directly' },
  { id: 'tres_cuartos',         anguloDeg: 45,  requiereBoca34: true,  permiteEspejoParaOpuesto: true,  descripcionIngles: '3/4 FRONT-RIGHT view facing right' },
  { id: 'perfil',               anguloDeg: 90,  requiereBoca34: false, permiteEspejoParaOpuesto: true,  descripcionIngles: 'STRICT SIDE PROFILE view facing right (90 degrees)' },
  { id: 'espalda_tres_cuartos', anguloDeg: 135, requiereBoca34: false, permiteEspejoParaOpuesto: true,  descripcionIngles: '3/4 BACK-RIGHT view facing away-right (back of head and jacket visible)' },
  { id: 'espalda',              anguloDeg: 180, requiereBoca34: false, permiteEspejoParaOpuesto: false, descripcionIngles: 'FULL BACK view facing directly away from camera (180 degrees)' }
];

const HEX_RE = /^#[a-f0-9]{6}$/i;
const ID_SEGURO_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;

const CHROMA_VERDE_ESTANDAR_HEX = '#00FF00';
const MIN_DISTANCIA_RGB_CHROMA = 85;

function esObjetoPlano_(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

function esNumeroPuro_(val) {
  return typeof val === 'number' && Number.isFinite(val);
}

function hexARgb_(hex) {
  const s = String(hex || '').trim().replace(/^#/, '');
  if (!/^[a-f0-9]{6}$/i.test(s)) return null;
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16)
  ];
}

function calcularSolapeProporcional_(anchoPuno) {
  const raw = Math.round(anchoPuno * 0.22);
  if (raw < 8) return 8;
  if (raw > 24) return 24;
  return raw;
}

/**
 * Valida estrictamente la ficha de entrada de cualquier personaje sin recortar
 * ni coercionar silenciosamente tipos (rechaza cadenas numericas, arreglos,
 * booleanos en campos numericos, objetos malformados y colisiones con croma #00FF00).
 */
export function validarFichaPersonajeFabricaPiro(fichaRaw) {
  if (!esObjetoPlano_(fichaRaw)) {
    return { ok: false, errores: ['FICHA_NO_ES_OBJETO_PLANO'] };
  }
  const f = fichaRaw;
  const errores = [];

  if (typeof f.id !== 'string' || !f.id.trim() || CONTROL_CHARS_RE.test(f.id) || !ID_SEGURO_RE.test(f.id.trim())) {
    errores.push('ID_PERSONAJE_INVALIDO_O_INSEGURO');
  }
  if (typeof f.descripcionVisual !== 'string' || !f.descripcionVisual.trim() || CONTROL_CHARS_RE.test(f.descripcionVisual)) {
    errores.push('FALTA_DESCRIPCION_VISUAL_VALIDA');
  }

  // Validar croma de fondo (obligatoriamente #00FF00 si se declara)
  const chromaHex = f.chromaFondoHex !== undefined ? f.chromaFondoHex : CHROMA_VERDE_ESTANDAR_HEX;
  if (typeof chromaHex !== 'string' || !HEX_RE.test(chromaHex.trim()) || chromaHex.trim().toUpperCase() !== CHROMA_VERDE_ESTANDAR_HEX) {
    errores.push('CHROMA_FONDO_INVALIDO: se exige estrictamente #00FF00');
  }
  const chromaRgb = [0, 255, 0];

  if (!esObjetoPlano_(f.paletaPlanaHex)) {
    errores.push('PALETA_PLANA_HEX_REQUERIDA_OBJETO');
  } else {
    const pal = f.paletaPlanaHex;
    const reqHex = ['tinta', 'pielOPelaje', 'prendaSuperior', 'prendaInferior', 'calzado'];
    for (let i = 0; i < reqHex.length; i++) {
      const k = reqHex[i];
      const rawH = pal[k];
      if (typeof rawH !== 'string' || !HEX_RE.test(rawH.trim())) {
        errores.push('HEX_PLANO_INVALIDO_O_FALTANTE: paletaPlanaHex.' + k);
        continue;
      }
      const rgb = hexARgb_(rawH);
      if (rgb) {
        const dChroma = Math.hypot(rgb[0] - chromaRgb[0], rgb[1] - chromaRgb[1], rgb[2] - chromaRgb[2]);
        if (dChroma < MIN_DISTANCIA_RGB_CHROMA) {
          errores.push('COLISION_PALETA_CON_CHROMA_VERDE: paletaPlanaHex.' + k + '=' + rawH.trim() + ' (distRgb=' + dChroma.toFixed(1) + ' < ' + MIN_DISTANCIA_RGB_CHROMA + ')');
        }
      }
    }
  }

  // Validar sub-objetos opcionales (sin coerciones silenciosas)
  if (f.vestuario !== undefined) {
    if (!esObjetoPlano_(f.vestuario)) {
      errores.push('VESTUARIO_DEBE_SER_OBJETO_PLANO');
    } else {
      const vk = ['superior', 'inferior', 'calzado'];
      for (let i = 0; i < vk.length; i++) {
        const valV = f.vestuario[vk[i]];
        if (valV !== undefined && (typeof valV !== 'string' || !valV.trim() || CONTROL_CHARS_RE.test(valV))) {
          errores.push('VESTUARIO_CAMPO_INVALIDO: vestuario.' + vk[i]);
        }
      }
    }
  }
  if (f.velloFacial !== undefined) {
    if (!esObjetoPlano_(f.velloFacial)) {
      errores.push('VELLO_FACIAL_DEBE_SER_OBJETO_PLANO');
    } else {
      if (f.velloFacial.tieneBigote !== undefined && typeof f.velloFacial.tieneBigote !== 'boolean') {
        errores.push('VELLO_FACIAL_TIENE_BIGOTE_DEBE_SER_BOOLEANO');
      }
      if (f.velloFacial.descripcion !== undefined && (typeof f.velloFacial.descripcion !== 'string' || !f.velloFacial.descripcion.trim() || CONTROL_CHARS_RE.test(f.velloFacial.descripcion))) {
        errores.push('VELLO_FACIAL_DESCRIPCION_INVALIDA');
      }
    }
  }
  if (f.estiloGrafico !== undefined && (typeof f.estiloGrafico !== 'string' || !f.estiloGrafico.trim() || CONTROL_CHARS_RE.test(f.estiloGrafico))) {
    errores.push('ESTILO_GRAFICO_INVALIDO');
  }
  if (f.descripcionManos !== undefined && (typeof f.descripcionManos !== 'string' || !f.descripcionManos.trim() || CONTROL_CHARS_RE.test(f.descripcionManos))) {
    errores.push('DESCRIPCION_MANOS_INVALIDA');
  }

  const camposNum = Object.keys(RANGOS_FICHA_FABRICA_DEF);
  for (let i = 0; i < camposNum.length; i++) {
    const k = camposNum[i];
    const spec = RANGOS_FICHA_FABRICA_DEF[k];
    const val = f[k];
    if (val === undefined) {
      if (spec.obligatorio) {
        errores.push('FALTA_CAMPO_OBLIGATORIO: ' + k + ' (' + spec.min + '-' + spec.max + ')');
      }
      continue;
    }
    if (!esNumeroPuro_(val)) {
      errores.push('CAMPO_NO_NUMERICO: ' + k + ' (tipo=' + (Array.isArray(val) ? 'array' : typeof val) + ')');
      continue;
    }
    if (val < spec.min || val > spec.max) {
      errores.push('CAMPO_FUERA_DE_RANGO: ' + k + '=' + val + ' fuera de [' + spec.min + ', ' + spec.max + ']');
    }
  }

  return {
    ok: errores.length === 0,
    errores: errores
  };
}

function construirPromptDespieceVista_(vistaCfg, ctx) {
  const esEspalda = vistaCfg.id === 'espalda' || vistaCfg.id === 'espalda_tres_cuartos';
  const esFrente = vistaCfg.id === 'frente';
  const esPerfil = vistaCfg.id === 'perfil';

  const cabezaDesc = esEspalda
    ? ('(1) Complete ' + vistaCfg.descripcionIngles + ' Head showing back/side hair, ears and neck stump (NO mouth visible)')
    : (esFrente
        ? ('(1) Complete FRONT Head facing camera symmetrically with calm closed smile at natural height <= ' + ctx.maxDistNarizBocaPx + 'px below nose base (head height ' + ctx.altoCabezaPx + 'px) + neck stump')
        : ('(1) Complete ' + vistaCfg.descripcionIngles + ' Head with calm closed smile at natural height <= ' + ctx.maxDistNarizBocaPx + 'px below nose base (head height ' + ctx.altoCabezaPx + 'px) + neck stump'));

  const bigoteExtra = (ctx.tieneBigote && !esEspalda)
    ? ', (4) Isolated mustache/upper-lip overhang layer matching exact ' + vistaCfg.id + ' head angle'
    : '';

  const brazosDesc = esFrente || vistaCfg.id === 'espalda'
    ? 'Left Upper Arm, Left Forearm (open ' + ctx.anchoPuno + 'px cuff), Right Upper Arm, Right Forearm (open ' + ctx.anchoPuno + 'px cuff)'
    : 'Front Upper Arm, Front Forearm (open ' + ctx.anchoPuno + 'px cuff), Rear Upper Arm, Rear Forearm (open ' + ctx.anchoPuno + 'px cuff)';

  const calzadoDesc = esFrente
    ? 'Left Shoe and Right Shoe in symmetric front view (flat horizontal soles)'
    : (vistaCfg.id === 'espalda'
        ? 'Left Heel/Shoe and Right Heel/Shoe in symmetric back view (flat horizontal soles)'
        : ('Front Shoe and Rear Shoe in ' + vistaCfg.descripcionIngles + ' (flat horizontal sole, heel ' + ctx.largoTalonPx + 'px behind ankle, toe ' + ctx.largoPunteraPx + 'px forward)'));

  const notaPerfil = esPerfil
    ? 'STRICT 90-DEGREE SIDE PROFILE RULE: keep torso, pelvis, nose silhouette and shoes in true side profile (NEVER blend 3/4 face features into profile).'
    : '';

  return [
    '2D adult animation modular puppet rig sprite sheet for ' + vistaCfg.descripcionIngles + ' (16:9, 2048x1152) on pure solid chroma green #00FF00 background, STRICTLY matching Sheet 1 turnaround (' + ctx.alturaCm + ' cm, head height ' + ctx.altoCabezaPx + 'px, cuff width ' + ctx.anchoPuno + 'px).',
    ctx.reglaColorPlano,
    notaPerfil,
    'CRITICAL JOINT & COLOR RULES FOR AUTOMATIC RIGGING:',
    '1. Upper arm and forearm MUST share IDENTICAL flat hex (' + ctx.pal.prendaSuperior + '); pelvis, thigh and shin MUST share IDENTICAL flat hex (' + ctx.pal.prendaInferior + ') with ZERO shading drift near joints.',
    '2. EVERY shoulder, elbow, hip and knee joint end MUST terminate in a SMOOTH SEMICIRCULAR ROUNDED CAP centered on the pivot (ZERO rectangular cuts, ZERO angular knee peaks).',
    '3. Wide structured open sleeve cuffs calibrated to ' + ctx.anchoPuno + 'px width with ZERO hands attached.',
    '4. ARMLESS TORSO ONLY: the Torso piece MUST have clean shoulder openings with ZERO sleeves or arms drawn onto the torso (prevent duplicate sleeves on torso).',
    ctx.tieneBigote && !esEspalda ? '5. NO DOUBLE MUSTACHE: if the head already has the mustache painted on it, do NOT overlay a duplicate second mustache layer on top; isolate the mustache strictly from the head mask.' : '',
    'Draw separated modular parts for ' + vistaCfg.id + ' with generous #00FF00 margin around every piece (NO overlaps, NO text, NO grid lines):',
    '- Top row: ' + cabezaDesc + ', (2) ARMLESS Torso/upper garment ending cleanly at waist belt (ZERO sleeves attached), (3) Pelvis/hip dome block in flat ' + ctx.pal.prendaInferior + bigoteExtra + '.',
    '- Middle row (arms WITHOUT hands): ' + brazosDesc + ' — all flat ' + ctx.pal.prendaSuperior + ' with semicircular shoulder/elbow caps.',
    '- Bottom row (legs & footwear): 2 Thighs and 2 Shins (all IDENTICAL flat ' + ctx.pal.prendaInferior + ' with semicircular hip/knee caps), ' + calzadoDesc + '.'
  ].filter(Boolean).join('\n');
}

/**
 * Genera el paquete completo y determinista de 4 laminas base + despiece de las
 * 4 vistas restantes del giro 360° + referencias de registro facial y pivotes.
 */
export function generarPaquetePromptsFabricaPiro(fichaRaw) {
  const val = validarFichaPersonajeFabricaPiro(fichaRaw);
  if (!val.ok) {
    throw new Error('FICHA_FABRICA_INVALIDA: ' + val.errores.join('; '));
  }
  const f = fichaRaw;
  const pal = f.paletaPlanaHex;
  const vf = f.velloFacial || {};
  const vest = f.vestuario || {};

  const alturaCm = Number(f.alturaCm);
  const contextura = f.contextura !== undefined ? Number(f.contextura) : RANGOS_FICHA_FABRICA_DEF.contextura.defecto;
  const escalaCabeza = f.escalaCabeza !== undefined ? Number(f.escalaCabeza) : RANGOS_FICHA_FABRICA_DEF.escalaCabeza.defecto;
  const ratioTorso = f.ratioTorsoPiernas !== undefined ? Number(f.ratioTorsoPiernas) : RANGOS_FICHA_FABRICA_DEF.ratioTorsoPiernas.defecto;
  const anchoPuno = Number(f.anchoPunoMangaPx);
  const altoCabezaPx = Number(f.altoCabezaPx);
  const grosorTinta = f.grosorTintaPx !== undefined ? Number(f.grosorTintaPx) : RANGOS_FICHA_FABRICA_DEF.grosorTintaPx.defecto;
  const largoTalonPx = f.largoTalonPx !== undefined ? Number(f.largoTalonPx) : RANGOS_FICHA_FABRICA_DEF.largoTalonPx.defecto;
  const largoPunteraPx = f.largoPunteraPx !== undefined ? Number(f.largoPunteraPx) : RANGOS_FICHA_FABRICA_DEF.largoPunteraPx.defecto;

  const torsoPct = Math.round(ratioTorso * 100);
  const piernasPct = 100 - torsoPct;
  const solapeMangaObjPx = calcularSolapeProporcional_(anchoPuno);
  // Redondeo conservador hacia adentro del rango (nunca viola el porcentaje limite al pasar a enteros!)
  // Ej. cabeza 355 px -> maxDistNarizBocaPx = floor(63.9) = 63 px (17.75% <= 18%),
  //                      minDistBocaMentonPx = ceil(28.4) = 29 px (8.17% >= 8%).
  const altoManoAbiertaMinPx = Math.ceil(altoCabezaPx * 0.28);
  const altoManoAbiertaMaxPx = Math.floor(altoCabezaPx * 0.48);
  const altoPunoMinPx = Math.ceil(altoCabezaPx * 0.20);
  const altoPunoMaxPx = Math.floor(altoCabezaPx * 0.36);
  const maxDistNarizBocaPx = Math.floor(altoCabezaPx * 0.18);
  const minDistBocaMentonPx = Math.ceil(altoCabezaPx * 0.08);

  const estilo = String(f.estiloGrafico || 'clean 2D adult animation flat cel-shading');
  const manosDesc = String(f.descripcionManos || 'sturdy proportional hands matching the character build');
  const tieneBigote = Boolean(vf.tieneBigote);

  const descBigote = tieneBigote
    ? ('Facial hair rule: ' + String(vf.descripcion || 'neat mustache') + ' sits strictly ABOVE the upper lip line as an upper overhang layer; mouth center sits at natural height <= ' + maxDistNarizBocaPx + 'px below nose base (<= 18% of ' + altoCabezaPx + 'px head), leaving >= ' + minDistBocaMentonPx + 'px chin margin.')
    : ('Mouth center sits cleanly at natural anatomical height <= ' + maxDistNarizBocaPx + 'px below nose base (<= 18% of ' + altoCabezaPx + 'px head), leaving >= ' + minDistBocaMentonPx + 'px clear chin margin below.');

  const reglaColorPlano = [
    'STRICT FLAT SINGLE-HEX PALETTE (ZERO gradients, ZERO soft airbrush shading, ZERO tonal drift between limb segments):',
    'ink outline ' + pal.tinta + ' (uniform ' + grosorTinta + 'px stroke weight),',
    'skin/fur ' + pal.pielOPelaje + ',',
    'upper garment & ALL sleeves ' + pal.prendaSuperior + ',',
    'pelvis, thighs & shins IDENTICAL flat ' + pal.prendaInferior + ',',
    'footwear ' + pal.calzado + '.'
  ].join(' ');

  const promptLamina1 = [
    '2D adult animation character turnaround reference sheet showing 5 FULL-BODY standing views of the EXACT same character side-by-side on a single horizontal ground baseline over pure solid chroma green #00FF00 background (16:9, 2048x1152).',
    'CHARACTER: ' + f.descripcionVisual.trim() + '. Calibrated proportions: height ' + alturaCm + ' cm, build factor ' + contextura.toFixed(2) + 'x, head scale ' + escalaCabeza.toFixed(2) + 'x (target head height ' + altoCabezaPx + 'px in 1000x1600 rig), torso-to-legs ratio ' + torsoPct + '/' + piernasPct + ', sleeve cuff width ' + anchoPuno + 'px, footwear sole ' + largoTalonPx + 'px heel / ' + largoPunteraPx + 'px toe. ' + descBigote,
    'WARDROBE (rig-friendly): upper garment (' + String(vest.superior || 'fitted short jacket ending cleanly at waist belt with ' + anchoPuno + 'px structured cuffs') + '), lower garment (' + String(vest.inferior || 'fitted trousers with dark belt at hips, NO apron or long coat covering pelvis/hips') + '), footwear (' + String(vest.calzado || 'sturdy flat-soled shoes with clear heel and rounded toe') + ').',
    reglaColorPlano,
    'STYLE: ' + estilo + ', ZERO floor shadows, ZERO text, ZERO labels.',
    'EXACT 5 VIEWS LEFT TO RIGHT (identical height, identical proportions, slight relaxed A-pose, feet flat on the same invisible horizontal line): 1. Front (0 deg), 2. 3/4 Front-Right (45 deg), 3. Strict Side Profile right (90 deg), 4. 3/4 Back-Right (135 deg), 5. Full Back (180 deg).',
    'Generous solid #00FF00 green space between all 5 figures and around all 4 edges.'
  ].join('\n');

  const ctxVistas = {
    alturaCm: alturaCm,
    altoCabezaPx: altoCabezaPx,
    anchoPuno: anchoPuno,
    largoTalonPx: largoTalonPx,
    largoPunteraPx: largoPunteraPx,
    maxDistNarizBocaPx: maxDistNarizBocaPx,
    tieneBigote: tieneBigote,
    pal: pal,
    reglaColorPlano: reglaColorPlano
  };

  const despiecesPorVista = {};
  for (let vi = 0; vi < VISTAS_GIRO_360_DEF.length; vi++) {
    const vc = VISTAS_GIRO_360_DEF[vi];
    despiecesPorVista[vc.id] = {
      vista: vc.id,
      anguloDeg: vc.anguloDeg,
      resolucion: '2048x1152',
      referenciaObligatoria: 'lamina1_turnaround_5_vistas',
      incluyeCapaBigoteSeparada: tieneBigote && vc.id !== 'espalda' && vc.id !== 'espalda_tres_cuartos',
      pivotesRequeridos: PIVOTES_UNIVERSALES_17.slice(),
      prompt: construirPromptDespieceVista_(vc, ctxVistas)
    };
  }

  const promptLamina3 = [
    '2D adult animation UNIVERSAL 6-GESTURE HAND SHEET on a clean invisible 3 columns x 2 rows grid (1536x1024) over pure solid chroma green #00FF00 background, STRICTLY matching Sheet 1 character (' + manosDesc + ', flat skin/fur ' + pal.pielOPelaje + ', uniform ' + pal.tinta + ' ' + grosorTinta + 'px ink outline).',
    'CALIBRATED ANATOMICAL DIMENSIONS (for ' + anchoPuno + 'px sleeve cuff and ' + altoCabezaPx + 'px head): ALL 6 hands MUST have the EXACT SAME sturdy wrist width calibrated for a ' + anchoPuno + 'px cuff (with ' + solapeMangaObjPx + 'px proportional tuck INSIDE the sleeve cuff and ZERO gap). Open gestures target rendered height ' + altoManoAbiertaMinPx + '-' + altoManoAbiertaMaxPx + 'px (28%-48% of head); closed fist targets ' + altoPunoMinPx + '-' + altoPunoMaxPx + 'px (20%-36% of head).',
    '- ROW 1 (LEFT & CENTER = RELAXED HANGING HANDS with wrist entering from TOP CENTER pointing straight DOWN; RIGHT = RAISED WAVE with wrist at BOTTOM CENTER):',
    '  1. Top-Left (mano_relajada_der): FRONT/RIGHT hand hanging naturally DOWNWARD from TOP CENTER in 3/4 view, relaxed softly curved fingers, THUMB on the RIGHT/FRONT side.',
    '  2. Top-Center (mano_relajada_izq): REAR/LEFT hand hanging naturally DOWNWARD from TOP CENTER in 3/4 inner-side view, relaxed softly curved fingers, THUMB on the RIGHT/FRONT side.',
    '  3. Top-Right (saludo_abierta): RIGHT hand palm facing viewer, fingers pointing UP, wrist at BOTTOM CENTER, 5 open waving fingers, THUMB on RIGHT side, pinky on LEFT side.',
    '- ROW 2 (ALL 3 CELLS = RIGHT HAND palm facing viewer, fingers/gesture pointing UP, wrist entering from BOTTOM CENTER, THUMB ALWAYS on RIGHT side):',
    '  4. Bottom-Left (puno_transicion): compact closed fist from palm side, 4 fingers curled inward, THUMB on RIGHT side across fingers.',
    '  5. Bottom-Center (dedo_medio): ONLY middle finger straight UP (0 deg), other fingers curled, THUMB tucked on RIGHT side (5 fingers total).',
    '  6. Bottom-Right (rock_cuernos): index and pinky straight UP, middle and ring curled, THUMB on RIGHT side (5 fingers total).',
    'Generous >= 14% solid #00FF00 margin around every hand on all 4 sides. NO sleeves, NO cuffs, NO grid lines, NO borders, NO text.'
  ].join('\n');

  const promptLamina4 = [
    '2D adult animation modular 3/4 mouth replacement strip on a clean invisible 3 columns x 1 row grid (1536x512) over pure solid chroma green #00FF00 background, STRICTLY matching Sheet 1 3/4 head (head height ' + altoCabezaPx + 'px, flat skin/fur ' + pal.pielOPelaje + ', uniform ' + pal.tinta + ' ' + grosorTinta + 'px ink outline, exact 3/4 right-facing angle).',
    'CRITICAL ANATOMICAL REGISTRATION RULE (for ' + altoCabezaPx + 'px head): Draw ONLY the mouth patch with minimal matching ' + pal.pielOPelaje + ' skin backing positioned at TRUE NATURAL HEIGHT directly below the nose base (maximum nose-to-mouth center distance <= ' + maxDistNarizBocaPx + 'px / 18% of head, minimum mouth-bottom-to-chin margin >= ' + minDistBocaMentonPx + 'px / 8% of head).',
    tieneBigote
      ? 'MUSTACHE OVERLAY COMPATIBILITY: Leave clean flat skin at the top edge of each mouth patch so the isolated mustache layer (`capaSuperiorBoca`) sits cleanly OVER the upper lip line; NEVER drop the mouth down onto the chin to dodge the mustache.'
      : 'NO eyes and NO nose bridge included in the mouth patches.',
    '- Left cell (cerrada): calm closed smile matching Sheet 1.',
    '- Middle cell (sonrisa_picara): cheeky asymmetric smirk for adult comedy.',
    '- Right cell (A_abierta): wide enthusiastic laughing/talking mouth with clean upper teeth, tongue and dark inner cavity.',
    'Generous >= 14% #00FF00 margin on all 4 sides. NO eyes, NO ears, NO grid lines, NO text.'
  ].join('\n');

  const camposRegistroBoca = ['yBaseNarizPx', 'pivoteBoca', 'yMentonPx', 'zonaBorradoBoca', 'mascaraZonaFija'];
  if (tieneBigote) camposRegistroBoca.push('mascaraCapaSuperior');

  return {
    version: PIRO_FABRICA_PLANTILLA_VERSION,
    personajeId: f.id.trim(),
    requiereCapaSuperiorBoca: tieneBigote,
    hojaManosFormato: '3x2_universal_6_gestos',
    calibracionDerivada: {
      alturaCm: alturaCm,
      contextura: contextura,
      escalaCabeza: escalaCabeza,
      ratioTorsoPiernas: ratioTorso,
      grosorTintaPx: grosorTinta,
      anchoPunoMangaPx: anchoPuno,
      solapeMangaObjetivoPx: solapeMangaObjPx,
      altoCabezaPx: altoCabezaPx,
      altoManoAbiertaObjetivoPx: [altoManoAbiertaMinPx, altoManoAbiertaMaxPx],
      altoPunoCerradoObjetivoPx: [altoPunoMinPx, altoPunoMaxPx],
      largoTalonPx: largoTalonPx,
      largoPunteraPx: largoPunteraPx
    },
    referenciasRegistroBoca: {
      altoCabezaPx: altoCabezaPx,
      requiereCapaSuperiorBigote: tieneBigote,
      maxDistanciaNarizBocaRatio: 0.18,
      maxDistanciaNarizBocaPx: maxDistNarizBocaPx,
      minDistanciaBocaMentonRatio: 0.08,
      minDistanciaBocaMentonPx: minDistBocaMentonPx,
      camposObligatoriosAlCortar: camposRegistroBoca
    },
    esquemaVistas360: {
      reglaGiroReal: 'Las 5 vistas base (0°, 45°, 90°, 135°, 180°) requieren arte y pivotes propios; flipX solo completa los ángulos espejados (225°, 270°, 315°) y NUNCA sustituye a perfil ni a espalda.',
      pivotesUniversales17: PIVOTES_UNIVERSALES_17.slice(),
      secuenciaGiroHorario: ['frente', 'tres_cuartos', 'perfil', 'espalda_tres_cuartos', 'espalda', 'espalda_tres_cuartos_flipX', 'perfil_flipX', 'tres_cuartos_flipX', 'frente'],
      secuenciaGiroAntihorario: ['frente', 'tres_cuartos_flipX', 'perfil_flipX', 'espalda_tres_cuartos_flipX', 'espalda', 'espalda_tres_cuartos', 'perfil', 'tres_cuartos', 'frente'],
      vistasBase: VISTAS_GIRO_360_DEF.map(function(v) {
        return {
          id: v.id,
          anguloDeg: v.anguloDeg,
          requiereBoca34: v.requiereBoca34,
          permiteEspejoParaOpuesto: v.permiteEspejoParaOpuesto,
          pivotesRequeridos: PIVOTES_UNIVERSALES_17.slice()
        };
      })
    },
    laminas: {
      lamina1_turnaround_5_vistas: {
        resolucion: '2048x1152',
        referenciaObligatoria: null,
        prompt: promptLamina1
      },
      lamina2_despiece_modular_3_4: despiecesPorVista.tres_cuartos,
      lamina3_manos_universal_3x2: {
        resolucion: '1536x1024',
        grilla: { cols: 3, rows: 2 },
        referenciaObligatoria: 'lamina1_turnaround_5_vistas',
        anchoPunoMangaPx: anchoPuno,
        solapeMangaObjetivoPx: solapeMangaObjPx,
        prompt: promptLamina3
      },
      lamina4_bocas_3_4_strip_3x1: {
        resolucion: '1536x512',
        grilla: { cols: 3, rows: 1 },
        referenciaObligatoria: 'lamina1_turnaround_5_vistas',
        altoCabezaPx: altoCabezaPx,
        maxDistanciaNarizBocaPx: maxDistNarizBocaPx,
        minDistanciaBocaMentonPx: minDistBocaMentonPx,
        prompt: promptLamina4
      }
    },
    laminasDespieceRestantes360: {
      frente: despiecesPorVista.frente,
      perfil: despiecesPorVista.perfil,
      espalda_tres_cuartos: despiecesPorVista.espalda_tres_cuartos,
      espalda: despiecesPorVista.espalda
    },
    reglasLimpiezaDespiece360: {
      torsoSinMangasDuplicadas: true,
      sinDobleBigoteEnCabeza: true,
      armonizarTonosYTapasArticulares: true,
      pivotesGlobalesMedidosPorVista: true,
      maxDesvioCentroMunecaVsPunoPx: 6.0,
      maxQuiebreTangenteRodillaCodoDeg: 45.0
    },
    contratoCompuertasEsperadas: {
      manos: 'piro-manos-expresivas-v1.4.2.js (cortarHojaGestosMano3x2Piro + componerManoConMangaPiro + solape proporcional ' + solapeMangaObjPx + 'px + centrado <= 6px)',
      boca34: 'piro-manos-expresivas-v1.4.2.js (componerBocaReemplazo34Piro con capaSuperiorBoca, <= ' + maxDistNarizBocaPx + 'px desde nariz y >= ' + minDistBocaMentonPx + 'px al menton)',
      juntasRodillaCodo: 'piro-normalizador-junta-rig-v1.1.js (componerArticulacionCapsulaSuavePiro + tangente contorno <= 45 deg en 10px + 0 px alterados fuera de junta)',
      suelo: 'piro-anclaje-suelo-tobillos-v1.6.js (suela ' + largoTalonPx + 'px talon / ' + largoPunteraPx + 'px puntera)'
    }
  };
}

export const FICHA_EJEMPLO_DON_BRUNO = {
  id: 'don_bruno',
  descripcionVisual: 'short, stocky 55-year-old Latin American neighborhood shopkeeper man, balding crown with thick dark-gray hair on the sides, expressive bushy dark-gray eyebrows, warm expressive eyes',
  alturaCm: 134,
  contextura: 1.32,
  escalaCabeza: 1.24,
  ratioTorsoPiernas: 0.56,
  anchoPunoMangaPx: 58,
  altoCabezaPx: 355,
  grosorTintaPx: 6,
  largoTalonPx: 26,
  largoPunteraPx: 68,
  paletaPlanaHex: {
    tinta: '#09111f',
    pielOPelaje: '#e7a977',
    prendaSuperior: '#d6971c',
    prendaInferior: '#3f4247',
    calzado: '#5c3320'
  },
  vestuario: {
    superior: 'fitted mustard-ochre short work jacket with chest pockets ending cleanly at waist belt and wide cuffs',
    inferior: 'dark charcoal work trousers with dark belt at hips',
    calzado: 'sturdy dark-brown rounded work boots with thick flat horizontal soles'
  },
  velloFacial: {
    tieneBigote: true,
    descripcion: 'neat thick dark-gray mustache'
  }
};
