/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR OPT-IN DE MANOS 3x2 Y BOCA 3/4 PARA COMPOSITOR v1.3
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (CHG-402 · Lote 2 · Fase 2):
 *   1. Activacion estrictamente explicita (`activo === true` obligatorio en
 *      `_manos_3x2` y/o `_boca_34_descriptor`, o via `cfg.manos3x2V142` /
 *      `cfg.boca34V142`). Si el personaje es legado o no declara `activo === true`
 *      (incluidos descriptores guardados en CHG-400 sin `activo:true`), los
 *      lectores devuelven `null` y `piro-compositor.js` ejecuta su ruta historica
 *      `comp-385` sin cambiar un solo pixel.
 *   2. Validacion estricta SIN recortes silenciosos (`clamp`) y SIN coercion
 *      `Number(null) -> 0` (pivotes y `desvioCentroMunecaPx` deben ser numeros
 *      finitos reales).
 *   3. Manos 3x2 (`manga_sobre_muneca`): calcula el solape proporcional al
 *      puno de manga (`22%`, acotado en `[8..24] px`), exige medicion finita
 *      de centrado de muneca (`<= 6 px`) y compone la mano metida bajo el puno
 *      de la manga sin invertir el orden global ni alterar el sandwich de props.
 *   4. Boca 3/4 + capa superior de bigote (`capaSuperiorBoca`): valida
 *      distancia nariz->boca (`<= floor(altoCabezaPx * 0.18)`) y margen
 *      boca->menton (`>= ceil(altoCabezaPx * 0.08)`), y dibuja la capa de
 *      bigote estrictamente encima de la boca dentro del mismo espacio de
 *      cabeza cuando `requiere_capa_superior_bigote === true` (fail-closed si
 *      no existe sprite de bigote superior).
 * =============================================================================
 */

export const PIRO_MANOS_BOCA_COMPOSITOR_VERSION = 'manos-boca-compositor-v1.3';
export const PIRO_MANOS_BOCA_MOTOR_REF = 'manos-expresivas-v1.4.2';

export const LIMITES_MANOS_BOCA_COMP = {
  anchoPunoMinPx: 20,
  anchoPunoMaxPx: 120,
  ratioSolapeManga: 0.22,
  solapeMinPx: 8,
  solapeMaxPx: 24,
  maxDesvioCentroMunecaPx: 6.0,
  altoCabezaMinPx: 120,
  altoCabezaMaxPx: 600,
  maxRatioNarizBoca: 0.18,
  minRatioBocaMenton: 0.08
};

const NUM_ESTRICTO_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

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

/**
 * Valida estrictamente el descriptor `_manos_3x2` para consumo en compositor.
 * Exige `activo === true` explicito (si se omite o es false, devuelve ok:true con activo:false).
 */
export function validarDescriptorManos3x2CompositorPiro(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errores: ['DESCRIPTOR_MANOS_NO_ES_OBJETO'], descriptor: null };
  }
  const errores = [];
  if (raw.activo !== undefined && typeof raw.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }
  const anchoPuno = aNumeroEstricto_(raw.ancho_puno_manga_px !== undefined ? raw.ancho_puno_manga_px : raw.anchoPunoMangaPx);
  if (!Number.isFinite(anchoPuno)) {
    errores.push('ANCHO_PUNO_MANGA_NO_NUMERICO');
  } else if (anchoPuno < LIMITES_MANOS_BOCA_COMP.anchoPunoMinPx || anchoPuno > LIMITES_MANOS_BOCA_COMP.anchoPunoMaxPx) {
    errores.push('ANCHO_PUNO_MANGA_FUERA_DE_RANGO: ' + anchoPuno);
  }

  const solapeIn = raw.solape_manga_objetivo_px !== undefined ? raw.solape_manga_objetivo_px : raw.solapeMangaObjetivoPx;
  let solapePx = null;
  if (solapeIn !== undefined && solapeIn !== null && solapeIn !== '') {
    const sNum = aNumeroEstricto_(solapeIn);
    if (!Number.isFinite(sNum)) {
      errores.push('SOLAPE_MANGA_NO_NUMERICO');
    } else if (sNum < LIMITES_MANOS_BOCA_COMP.solapeMinPx || sNum > LIMITES_MANOS_BOCA_COMP.solapeMaxPx) {
      errores.push('SOLAPE_MANGA_FUERA_DE_RANGO: ' + sNum);
    } else {
      solapePx = Math.round(sNum);
    }
  } else if (Number.isFinite(anchoPuno)) {
    solapePx = Math.max(
      LIMITES_MANOS_BOCA_COMP.solapeMinPx,
      Math.min(LIMITES_MANOS_BOCA_COMP.solapeMaxPx, Math.round(anchoPuno * LIMITES_MANOS_BOCA_COMP.ratioSolapeManga))
    );
  }

  let desvioCalibradoPx = null;
  const desvIn = raw.desvio_centro_muneca_px !== undefined ? raw.desvio_centro_muneca_px : raw.desvioCentroMunecaPx;
  if (desvIn !== undefined && desvIn !== null && desvIn !== '') {
    const dNum = aNumeroEstricto_(desvIn);
    if (!Number.isFinite(dNum) || dNum < 0) {
      errores.push('DESVIO_CENTRO_MUNECA_NO_NUMERICO');
    } else {
      desvioCalibradoPx = dNum;
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  return {
    ok: true,
    errores: [],
    descriptor: {
      version: PIRO_MANOS_BOCA_COMPOSITOR_VERSION,
      motor: PIRO_MANOS_BOCA_MOTOR_REF,
      activo: raw.activo === true,
      modo: 'manga_sobre_muneca',
      anchoPunoMangaPx: Math.round(anchoPuno),
      solapeMangaPx: solapePx,
      desvioCalibradoPx: desvioCalibradoPx,
      maxDesvioCentroMunecaPx: LIMITES_MANOS_BOCA_COMP.maxDesvioCentroMunecaPx
    }
  };
}

/**
 * Valida estrictamente el descriptor `_boca_34_descriptor` para consumo en compositor.
 * Exige `activo === true` explicito.
 */
export function validarDescriptorBoca34CompositorPiro(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errores: ['DESCRIPTOR_BOCA_NO_ES_OBJETO'], descriptor: null };
  }
  const errores = [];
  if (raw.activo !== undefined && typeof raw.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }

  const altoCab = aNumeroEstricto_(raw.alto_cabeza_px !== undefined ? raw.alto_cabeza_px : raw.altoCabezaPx);
  if (!Number.isFinite(altoCab)) errores.push('ALTO_CABEZA_NO_NUMERICO');
  else if (altoCab < LIMITES_MANOS_BOCA_COMP.altoCabezaMinPx || altoCab > LIMITES_MANOS_BOCA_COMP.altoCabezaMaxPx) {
    errores.push('ALTO_CABEZA_FUERA_DE_RANGO: ' + altoCab);
  }

  const yNariz = aNumeroEstricto_(raw.y_base_nariz_px !== undefined ? raw.y_base_nariz_px : raw.yBaseNarizPx);
  const tienePivBocaObj = Boolean(raw.pivote_boca && typeof raw.pivote_boca === 'object' && !Array.isArray(raw.pivote_boca));
  const yBocaRaw = (tienePivBocaObj && raw.pivote_boca.y !== undefined)
    ? raw.pivote_boca.y
    : (raw.y_boca_px !== undefined ? raw.y_boca_px : raw.yBocaPx);
  const xBocaRaw = (tienePivBocaObj && raw.pivote_boca.x !== undefined)
    ? raw.pivote_boca.x
    : (raw.x_boca_px !== undefined ? raw.x_boca_px : raw.xBocaPx);
  const yBoca = aNumeroEstricto_(yBocaRaw);
  const yMenton = aNumeroEstricto_(raw.y_menton_px !== undefined ? raw.y_menton_px : raw.yMentonPx);
  const xBoca = (xBocaRaw === undefined || xBocaRaw === null || xBocaRaw === '') ? null : aNumeroEstricto_(xBocaRaw);

  if (!Number.isFinite(yNariz)) errores.push('Y_BASE_NARIZ_NO_NUMERICO');
  if (!Number.isFinite(yBoca)) errores.push('Y_BOCA_NO_NUMERICO');
  if (!Number.isFinite(yMenton)) errores.push('Y_MENTON_NO_NUMERICO');
  if (xBoca !== null && !Number.isFinite(xBoca)) errores.push('X_BOCA_NO_NUMERICO');

  const reqBigote = raw.requiere_capa_superior_bigote !== undefined ? raw.requiere_capa_superior_bigote : raw.requiereCapaSuperiorBigote;
  if (typeof reqBigote !== 'boolean') {
    errores.push('REQUIERE_CAPA_SUPERIOR_BIGOTE_DEBE_SER_BOOLEANO');
  }

  let maxDistNariz = null;
  let minDistMenton = null;
  if (Number.isFinite(altoCab) && altoCab >= LIMITES_MANOS_BOCA_COMP.altoCabezaMinPx && altoCab <= LIMITES_MANOS_BOCA_COMP.altoCabezaMaxPx) {
    maxDistNariz = Math.floor(altoCab * LIMITES_MANOS_BOCA_COMP.maxRatioNarizBoca);
    minDistMenton = Math.ceil(altoCab * LIMITES_MANOS_BOCA_COMP.minRatioBocaMenton);
  }

  if (Number.isFinite(yNariz) && Number.isFinite(yBoca) && Number.isFinite(yMenton)) {
    if (!(yNariz < yBoca && yBoca < yMenton)) {
      errores.push('ORDEN_VERTICAL_FACIAL_INVALIDO');
    } else {
      const distNB = yBoca - yNariz;
      const distBM = yMenton - yBoca;
      if (maxDistNariz !== null && distNB > maxDistNariz) errores.push('BOCA_DEMASIADO_BAJA_DESDE_NARIZ: ' + Number(distNB.toFixed(2)) + '>' + maxDistNariz);
      if (minDistMenton !== null && distBM < minDistMenton) errores.push('MARGEN_BOCA_MENTON_INSUFICIENTE: ' + Number(distBM.toFixed(2)) + '<' + minDistMenton);
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  return {
    ok: true,
    errores: [],
    descriptor: {
      version: PIRO_MANOS_BOCA_COMPOSITOR_VERSION,
      motor: PIRO_MANOS_BOCA_MOTOR_REF,
      activo: raw.activo === true,
      altoCabezaPx: Math.round(altoCab),
      yBaseNarizPx: Math.round(yNariz),
      pivoteBoca: { x: xBoca !== null ? Math.round(xBoca) : null, y: Math.round(yBoca) },
      yMentonPx: Math.round(yMenton),
      maxDistanciaNarizBocaPx: maxDistNariz,
      minDistanciaBocaMentonPx: minDistMenton,
      requiereCapaSuperiorBigote: reqBigote
    }
  };
}

/**
 * Lee los descriptores opt-in activos (`activo === true`) para el compositor.
 * Devuelve `{ manos3x2: null, boca34: null }` en personajes legados o en
 * descriptores de CHG-400 que no declaran `activo: true`.
 */
export function leerDescriptoresManosBocaCompositorPiro(personaje, cfgOpt) {
  const cfg = (cfgOpt && typeof cfgOpt === 'object') ? cfgOpt : null;
  let rawManos = (cfg && cfg.manos3x2V142 && typeof cfg.manos3x2V142 === 'object') ? cfg.manos3x2V142 : null;
  let rawBoca = (cfg && cfg.boca34V142 && typeof cfg.boca34V142 === 'object') ? cfg.boca34V142 : null;

  const fuentes = parsearPivotesRaw_(personaje);
  for (let i = 0; i < fuentes.length; i++) {
    const f = fuentes[i];
    if (!rawManos && f._manos_3x2 && typeof f._manos_3x2 === 'object') rawManos = f._manos_3x2;
    if (!rawBoca && f._boca_34_descriptor && typeof f._boca_34_descriptor === 'object') rawBoca = f._boca_34_descriptor;
  }

  let manosAct = null;
  if (rawManos && rawManos.activo === true) {
    const vm = validarDescriptorManos3x2CompositorPiro(rawManos);
    if (vm.ok && vm.descriptor && vm.descriptor.activo === true) manosAct = vm.descriptor;
  }

  let bocaAct = null;
  if (rawBoca && rawBoca.activo === true) {
    const vb = validarDescriptorBoca34CompositorPiro(rawBoca);
    if (vb.ok && vb.descriptor && vb.descriptor.activo === true) bocaAct = vb.descriptor;
  }

  return { manos3x2: manosAct, boca34: bocaAct };
}

/**
 * Calcula el vector de acople `manga_sobre_muneca` con solape proporcional
 * (22% del puno de manga) exigiendo pivotes finitos reales y medicion real
 * de `desvioCentroMunecaPx` (`null` / `undefined` / no-numero -> `ok: false`,
 * NUNCA `0`).
 */
export function resolverAcopleManoMangaV142Piro(params) {
  const p = (params && typeof params === 'object') ? params : {};
  const desc = p.descriptor;
  if (!desc || desc.activo !== true) return null;

  const ptCodo = p.ptCodo;
  const ptMuneca = p.ptMuneca;
  if (
    !ptCodo || !ptMuneca ||
    !esNumeroFinitoPuro_(ptCodo.x) || !esNumeroFinitoPuro_(ptCodo.y) ||
    !esNumeroFinitoPuro_(ptMuneca.x) || !esNumeroFinitoPuro_(ptMuneca.y)
  ) {
    return { ok: false, motivo: 'PIVOTES_BRAZO_INVALIDOS' };
  }

  const dx = ptMuneca.x - ptCodo.x;
  const dy = ptMuneca.y - ptCodo.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) return { ok: false, motivo: 'ANTEBRAZO_DEGENERADO' };

  const desvioRaw = p.desvioCentroMunecaPx !== undefined ? p.desvioCentroMunecaPx : desc.desvioCalibradoPx;
  if (!esNumeroFinitoPuro_(desvioRaw) || desvioRaw < 0) {
    return { ok: false, motivo: 'FALTA_MEDICION_CENTRO_MUNECA' };
  }

  const ux = dx / len;
  const uy = dy / len;
  const solapePx = Number(desc.solapeMangaPx) || 8;
  const offsetX = Number((-ux * solapePx).toFixed(2));
  const offsetY = Number((-uy * solapePx).toFixed(2));

  const desvioCentroPx = Math.abs(desvioRaw);
  const centradoOk = desvioCentroPx <= desc.maxDesvioCentroMunecaPx;

  return {
    version: PIRO_MANOS_BOCA_COMPOSITOR_VERSION,
    motor: PIRO_MANOS_BOCA_MOTOR_REF,
    ok: centradoOk,
    motivo: centradoOk ? '' : 'DESVIO_CENTRO_MUNECA_EXCEDIDO',
    ordenCapas: ['mano', 'antebrazo_manga'],
    solapeMangaPx: solapePx,
    offsetManoEnMangaPx: { x: offsetX, y: offsetY },
    desvioCentroMunecaPx: Number(desvioCentroPx.toFixed(2)),
    desvioCentroMunecaExactoPx: desvioCentroPx
  };
}

/**
 * Superpone el remate distal del puno de la manga (`imAnt`) sobre la muneca
 * metida (`solapeMangaPx`), logrando `manga_sobre_muneca` real en Canvas
 * sin invertir el orden global ni alterar el sandwich de props legado.
 */
export function sobreponerPunoMangaSobreMunecaV142Piro(ctx, imAnt, ptCodoB, ptMunecaB, acople, aplicarAjFn, ajAnt) {
  if (!ctx || !imAnt || !ptCodoB || !ptMunecaB || !acople || acople.ok !== true) return false;
  const dx = ptMunecaB.x - ptCodoB.x;
  const dy = ptMunecaB.y - ptCodoB.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) return false;
  const ux = dx / len;
  const uy = dy / len;
  const ang = Math.atan2(uy, ux);
  const solape = Math.max(8, Math.min(24, Number(acople.solapeMangaPx) || 8));
  const mitadPuno = 90;

  ctx.save();
  if (typeof aplicarAjFn === 'function' && ajAnt) aplicarAjFn(ctx, ajAnt, 0, 0);
  ctx.translate(ptMunecaB.x - ptCodoB.x, ptMunecaB.y - ptCodoB.y);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.rect(-solape, -mitadPuno, solape + 6, mitadPuno * 2);
  ctx.clip();
  ctx.rotate(-ang);
  ctx.drawImage(imAnt, -ptMunecaB.x, -ptMunecaB.y, 1000, 1600);
  ctx.restore();
  return true;
}

/**
 * Dibuja la capa superior de bigote (`capaSuperiorBoca`) estrictamente encima
 * de la boca 3/4 dentro del espacio de cabeza cuando `_boca_34_descriptor`
 * esta activo (`activo === true`) y `requiereCapaSuperiorBigote === true`.
 * Fail-closed si no existe `imBigoteSup`.
 */
export function dibujarCapaSuperiorBigoteV142Piro(ctx, imBigoteSup, descriptorBoca, drawArgsOpt) {
  if (!ctx || !imBigoteSup || !descriptorBoca || descriptorBoca.activo !== true || descriptorBoca.requiereCapaSuperiorBigote !== true) {
    return { ok: false, dibujado: false, motivo: 'CAPA_BIGOTE_NO_ACTIVA_O_SIN_SPRITE' };
  }
  const a = (drawArgsOpt && typeof drawArgsOpt === 'object') ? drawArgsOpt : {};
  const dx = Number.isFinite(Number(a.x)) ? Number(a.x) : 0;
  const dy = Number.isFinite(Number(a.y)) ? Number(a.y) : 0;
  const dw = Number.isFinite(Number(a.w)) ? Number(a.w) : 1000;
  const dh = Number.isFinite(Number(a.h)) ? Number(a.h) : 1600;
  ctx.save();
  ctx.drawImage(imBigoteSup, dx, dy, dw, dh);
  ctx.restore();
  return {
    version: PIRO_MANOS_BOCA_COMPOSITOR_VERSION,
    motor: PIRO_MANOS_BOCA_MOTOR_REF,
    ok: true,
    dibujado: true,
    ordenCapas: ['cabeza', 'boca_3_4', 'capa_superior_bigote']
  };
}
