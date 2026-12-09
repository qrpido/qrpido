/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR OPT-IN DE MANOS 3x2 Y BOCA 3/4 PARA COMPOSITOR v1.7
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (CHG-402 + PIRO-L3-A v3):
 *   1. Activacion estrictamente explicita (`activo === true` obligatorio en
 *      `_manos_3x2` y/o `_boca_34_descriptor`, o via `cfg.manos3x2V142` /
 *      `cfg.boca34V142`). Si el personaje es legado o no declara `activo === true`,
 *      los lectores devuelven `null` y `piro-compositor.js` ejecuta su ruta
 *      historica `comp-385` sin cambiar un solo pixel.
 *   2. Validacion estricta SIN recortes silenciosos (`clamp`), SIN pre-redondeo
 *      antes de evaluar `<= 6.0` y SIN coercion `Number(null) -> 0`.
 *   3. Esquema nuevo vs. esquema legado en Manos 3x2:
 *      - Si el descriptor declara `mediciones_por_slot` (incluso vacio `{}`),
 *        resuelve UNICAMENTE por coincidencia exacta de `slot` y `lado`
 *        (`delantero` / `trasero`). Un slot sin muestra NO hereda `desvio_por_lado`,
 *        un slot medido delante NO pasa detras y un mapa vacio NO cae al valor
 *        global `desvio_centro_muneca_px`.
 *      - Si solo declara `desvio_por_lado` (sin `mediciones_por_slot`), resuelve
 *        UNICAMENTE por `lado` exacto (mapa vacio NO cae al valor global).
 *      - El fallback global `desvioCalibradoPx` se conserva exclusivamente para
 *        el esquema legado (sin `mediciones_por_slot` ni `desvio_por_lado`).
 *   4. Compatibilidad de bigote superior (`obtenerClaveBigoteSuperiorOptInPiro`):
 *      el validador conserva `capaSuperiorBigoteKey: null` si el descriptor no
 *      declaro clave explicita, y el helper aplica el orden estricto:
 *      clave explicita -> `personaje.capa_superior_bigote_ref` -> `'capa_superior_bigote'`.
 * =============================================================================
 */

export const PIRO_MANOS_BOCA_COMPOSITOR_VERSION = 'manos-boca-compositor-v1.7';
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
const PIEZA_KEY_SEGURA_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const COMP_KEY_SEGURA_RE = /^(delantero|trasero):([a-z0-9][a-z0-9_-]{0,63})$/i;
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

function normalizarLado_(raw) {
  if (raw === 'delantero' || raw === 'trasero') return raw;
  return '';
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

  const tieneMedicionesPorSlot = (raw.mediciones_por_slot !== undefined && raw.mediciones_por_slot !== null) ||
    (raw.medicionesPorSlot !== undefined && raw.medicionesPorSlot !== null);
  let medicionesPorSlot = null;
  if (tieneMedicionesPorSlot) {
    const medSlotRaw = raw.mediciones_por_slot !== undefined ? raw.mediciones_por_slot : raw.medicionesPorSlot;
    if (typeof medSlotRaw !== 'object' || Array.isArray(medSlotRaw)) {
      errores.push('MEDICIONES_POR_SLOT_INVALIDO');
    } else {
      const mOut = {};
      const ks = Object.keys(medSlotRaw);
      for (let i = 0; i < ks.length; i++) {
        const kRaw = ks[i];
        const mComp = COMP_KEY_SEGURA_RE.exec(kRaw);
        const ladoDeKey = mComp ? mComp[1].toLowerCase() : '';
        const slotClean = mComp ? mComp[2] : (PIEZA_KEY_SEGURA_RE.test(kRaw) ? kRaw : '');
        if (!slotClean) {
          errores.push('MEDICION_SLOT_INVALIDA: ' + kRaw);
          continue;
        }
        const entry = medSlotRaw[kRaw];
        if (entry && typeof entry === 'object' && !Array.isArray(entry) && (entry.delantero !== undefined || entry.trasero !== undefined)) {
          const porLadoObj = {};
          const ladosNest = ['delantero', 'trasero'];
          for (let li = 0; li < ladosNest.length; li++) {
            const ld = ladosNest[li];
            if (entry[ld] === undefined || entry[ld] === null || entry[ld] === '') continue;
            const sub = entry[ld];
            const subRaw = (sub && typeof sub === 'object' && !Array.isArray(sub))
              ? (sub.desvio_px !== undefined ? sub.desvio_px : sub.desvioCentroMunecaExactoPx)
              : sub;
            const subNum = aNumeroEstricto_(subRaw);
            if (!Number.isFinite(subNum) || subNum < 0) {
              errores.push('MEDICION_SLOT_INVALIDA: ' + kRaw + '.' + ld);
            } else {
              const esSubObj = Boolean(sub && typeof sub === 'object' && !Array.isArray(sub));
              porLadoObj[ld] = {
                desvioPx: subNum,
                lado: ld,
                shaMano: esSubObj ? normShaOpt_(sub.sha_mano !== undefined ? sub.sha_mano : sub.shaMano) : '',
                shaAntebrazo: esSubObj ? normShaOpt_(sub.sha_antebrazo !== undefined ? sub.sha_antebrazo : sub.shaAntebrazo) : '',
                slotAntebrazo: (esSubObj && typeof (sub.slot_antebrazo || sub.slotAntebrazo) === 'string') ? String(sub.slot_antebrazo || sub.slotAntebrazo).trim() : ''
              };
            }
          }
          mOut[slotClean] = { porLado: porLadoObj };
          continue;
        }

        const esObjEntry = Boolean(entry && typeof entry === 'object' && !Array.isArray(entry));
        const vRaw = esObjEntry
          ? (entry.desvio_px !== undefined ? entry.desvio_px : entry.desvioCentroMunecaExactoPx)
          : entry;
        const vNum = aNumeroEstricto_(vRaw);
        if (!Number.isFinite(vNum) || vNum < 0) {
          errores.push('MEDICION_SLOT_INVALIDA: ' + kRaw);
          continue;
        }
        let ladoEntry = '';
        if (esObjEntry && entry.lado !== undefined && entry.lado !== null && entry.lado !== '') {
          ladoEntry = normalizarLado_(entry.lado);
          if (!ladoEntry) {
            errores.push('MEDICION_SLOT_LADO_INVALIDO: ' + kRaw);
            continue;
          }
        }
        if (ladoEntry && ladoDeKey && ladoEntry !== ladoDeKey) {
          errores.push('MEDICION_SLOT_LADO_CONFLICTIVO: ' + kRaw);
          continue;
        }
        const ladoFinal = ladoEntry || ladoDeKey || null;
        const normKey = ladoDeKey ? (ladoDeKey + ':' + slotClean) : slotClean;
        const shaManoEnt = esObjEntry ? normShaOpt_(entry.sha_mano !== undefined ? entry.sha_mano : entry.shaMano) : '';
        const shaAntEnt = esObjEntry ? normShaOpt_(entry.sha_antebrazo !== undefined ? entry.sha_antebrazo : entry.shaAntebrazo) : '';
        const slotAntEnt = (esObjEntry && typeof (entry.slot_antebrazo || entry.slotAntebrazo) === 'string') ? String(entry.slot_antebrazo || entry.slotAntebrazo).trim() : '';
        mOut[normKey] = { desvioPx: vNum, lado: ladoFinal, shaMano: shaManoEnt, shaAntebrazo: shaAntEnt, slotAntebrazo: slotAntEnt };
      }
      medicionesPorSlot = mOut;
    }
  }

  const tieneDesvioPorLado = (raw.desvio_por_lado !== undefined && raw.desvio_por_lado !== null) ||
    (raw.desvioPorLado !== undefined && raw.desvioPorLado !== null);
  let desvioPorLado = null;
  if (tieneDesvioPorLado) {
    const desLadoRaw = raw.desvio_por_lado !== undefined ? raw.desvio_por_lado : raw.desvioPorLado;
    if (typeof desLadoRaw !== 'object' || Array.isArray(desLadoRaw)) {
      errores.push('DESVIO_POR_LADO_INVALIDO');
    } else {
      const lOut = {};
      const lados = ['delantero', 'trasero'];
      for (let i = 0; i < lados.length; i++) {
        const ld = lados[i];
        if (desLadoRaw[ld] === undefined || desLadoRaw[ld] === null || desLadoRaw[ld] === '') continue;
        const lNum = aNumeroEstricto_(desLadoRaw[ld]);
        if (!Number.isFinite(lNum) || lNum < 0) {
          errores.push('DESVIO_LADO_INVALIDO: ' + ld);
        } else {
          lOut[ld] = lNum;
        }
      }
      desvioPorLado = lOut;
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  const usaEsquemaPorSlot = Boolean(tieneMedicionesPorSlot);
  const usaEsquemaPorLado = Boolean(!tieneMedicionesPorSlot && tieneDesvioPorLado);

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
      medicionesPorSlot: medicionesPorSlot,
      desvioPorLado: desvioPorLado,
      usaEsquemaPorSlot: usaEsquemaPorSlot,
      usaEsquemaPorLado: usaEsquemaPorLado,
      maxDesvioCentroMunecaPx: LIMITES_MANOS_BOCA_COMP.maxDesvioCentroMunecaPx
    }
  };
}

/**
 * Valida estrictamente el descriptor `_boca_34_descriptor` para consumo en compositor.
 * Exige `activo === true` explicito.
 * Conserva `capaSuperiorBigoteKey: null` si el descriptor no la declaro
 * explicitamente (para que el helper alcance `personaje.capa_superior_bigote_ref`).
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

  let capaSuperiorBigoteKey = null;
  const bigKeyRaw = raw.capa_superior_bigote_key !== undefined ? raw.capa_superior_bigote_key : raw.capaSuperiorBigoteKey;
  if (bigKeyRaw !== undefined && bigKeyRaw !== null && String(bigKeyRaw).trim() !== '') {
    const bk = String(bigKeyRaw).trim();
    if (!PIEZA_KEY_SEGURA_RE.test(bk)) {
      errores.push('CAPA_SUPERIOR_BIGOTE_KEY_INVALIDA');
    } else {
      capaSuperiorBigoteKey = bk;
    }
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
      requiereCapaSuperiorBigote: reqBigote,
      capaSuperiorBigoteKey: reqBigote ? capaSuperiorBigoteKey : null
    }
  };
}

/**
 * Lee los descriptores opt-in activos (`activo === true`) para el compositor.
 * Devuelve `{ manos3x2: null, boca34: null }` en personajes legados o sin `activo: true`.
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
 * exacta por slot y lado en esquema nuevo (y fallback global solo en legado).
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

  let desvioRaw = p.desvioCentroMunecaPx;
  let metaMedicion = null;
  if (desvioRaw === undefined) {
    const slotReq = (typeof p.slotMano === 'string' && p.slotMano.trim()) ? p.slotMano.trim() : '';
    const ladoReq = normalizarLado_(p.lado);

    if (desc.usaEsquemaPorSlot) {
      // Esquema nuevo por slot: jamas hereda `desvioPorLado` ni `desvioCalibradoPx`
      const mapS = desc.medicionesPorSlot || {};
      if (slotReq && ladoReq) {
        const compK = ladoReq + ':' + slotReq;
        if (Object.prototype.hasOwnProperty.call(mapS, compK)) {
          metaMedicion = mapS[compK];
          desvioRaw = metaMedicion.desvioPx;
        } else if (Object.prototype.hasOwnProperty.call(mapS, slotReq)) {
          const ent = mapS[slotReq];
          if (ent && ent.porLado) {
            if (Object.prototype.hasOwnProperty.call(ent.porLado, ladoReq)) {
              metaMedicion = ent.porLado[ladoReq];
              desvioRaw = metaMedicion ? metaMedicion.desvioPx : undefined;
            }
          } else if (ent && ent.lado !== null) {
            if (ent.lado === ladoReq) { metaMedicion = ent; desvioRaw = ent.desvioPx; }
          } else if (ent) {
            // Entrada numerica sin lado explicito: no certifica un lado especifico si se consulta por lado
            desvioRaw = undefined;
          }
        }
      } else if (slotReq && !ladoReq && Object.prototype.hasOwnProperty.call(mapS, slotReq)) {
        const entNoL = mapS[slotReq];
        // Solo si la entrada no tenia lado (forma compacta); si tiene lado, exige `lado` exacto
        if (entNoL && !entNoL.porLado && entNoL.lado === null) {
          metaMedicion = entNoL;
          desvioRaw = entNoL.desvioPx;
        }
      }
    } else if (desc.usaEsquemaPorLado) {
      // Esquema nuevo por lado (sin mediciones_por_slot): jamas cae al escalar global
      const mapL = desc.desvioPorLado || {};
      if (ladoReq && Object.prototype.hasOwnProperty.call(mapL, ladoReq)) {
        desvioRaw = mapL[ladoReq];
      }
    } else {
      // Esquema legado (CHG-402): sin mapas nuevos, conserva fallback al escalar global
      desvioRaw = desc.desvioCalibradoPx;
    }
  }

  if (metaMedicion) {
    const shaManoAct = normShaOpt_(p.shaManoActual);
    const shaAntAct = normShaOpt_(p.shaAntebrazoActual);
    const slotAntAct = typeof p.slotAntebrazoActual === 'string' ? p.slotAntebrazoActual.trim() : '';
    if (metaMedicion.shaMano) {
      if (!shaManoAct) return { ok: false, motivo: 'FALTA_SHA_MANO_ACTUAL' };
      if (metaMedicion.shaMano !== shaManoAct) return { ok: false, motivo: 'SHA_MANO_DESACTUALIZADO' };
    }
    if (metaMedicion.shaAntebrazo) {
      if (!shaAntAct) return { ok: false, motivo: 'FALTA_SHA_ANTEBRAZO_ACTUAL' };
      if (metaMedicion.shaAntebrazo !== shaAntAct) return { ok: false, motivo: 'SHA_ANTEBRAZO_DESACTUALIZADO' };
    }
    if (metaMedicion.slotAntebrazo) {
      if (!slotAntAct) return { ok: false, motivo: 'FALTA_SLOT_ANTEBRAZO_ACTUAL' };
      if (metaMedicion.slotAntebrazo !== slotAntAct) return { ok: false, motivo: 'SLOT_ANTEBRAZO_DESACTUALIZADO' };
    }
  }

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

/**
 * Devuelve la clave de pieza de bigote superior a precargar/dibujar UNICAMENTE
 * cuando `_boca_34_descriptor` esta activo (`activo === true`) y
 * `requiereCapaSuperiorBigote === true`.
 * Orden estricto de precedencia:
 *   1. Clave explicita en `_boca_34_descriptor.capa_superior_bigote_key`
 *   2. Referencia legada en `personaje.capa_superior_bigote_ref`
 *   3. Ranura por defecto `'capa_superior_bigote'`
 */
export function obtenerClaveBigoteSuperiorOptInPiro(personaje, cfgOpt) {
  const descs = leerDescriptoresManosBocaCompositorPiro(personaje, cfgOpt);
  if (!descs || !descs.boca34 || descs.boca34.activo !== true || descs.boca34.requiereCapaSuperiorBigote !== true) {
    return null;
  }
  if (descs.boca34.capaSuperiorBigoteKey) return descs.boca34.capaSuperiorBigoteKey;
  if (personaje && typeof personaje.capa_superior_bigote_ref === 'string' && PIEZA_KEY_SEGURA_RE.test(personaje.capa_superior_bigote_ref.trim())) {
    return personaje.capa_superior_bigote_ref.trim();
  }
  return 'capa_superior_bigote';
}
