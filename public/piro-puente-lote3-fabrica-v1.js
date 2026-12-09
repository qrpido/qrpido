/**
 * =============================================================================
 * PIRO STUDIO · PUENTE HTML LOTE 3-A (MANOS 3x2, BOCA 3/4, SUELO v1.6) v1.3
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Alcance estricto (PIRO-L3-A · v3):
 *   1. Estacion 4 (Manos 3x2): mide en lienzo real 1000x1600 (tras ajustes)
 *      el desvio entre el centro del puno de la manga y el centro proximal de
 *      la mano, sin pre-redondear antes de comparar contra 6.0 px. Jamas
 *      convierte el limite (6 px) en medicion. Para encender `activo: true`
 *      exige evidencia real por slot y lado: SHA-256 valido de mano y antebrazo,
 *      ranura de antebrazo valida y pieza verificada coincidente en
 *      `piezas_guardadas` (nunca un numero suelto).
 *   2. Estacion 6 (Boca 3/4): guarda y activa `_boca_34_descriptor` de forma
 *      independiente a Estacion 4. Cuando `requiere_capa_superior_bigote === true`
 *      y `activo === true`, exige confirmacion explicita del sprite
 *      (`tieneSpriteBigote === true`) y SHA-256 valido de la pieza de bigote.
 *      Si no requiere bigote (`false`), no exige ninguna pieza de bigote.
 *   3. Estacion 3 (Suelo v1.6): construye, valida (sin clamp) y persiste
 *      `_suelo_v16` sin alterar `_moldes`, `_moldes_estrictos`, `_molde_activo_id`,
 *      `_guia_360` ni `calibracion_rom`.
 *   4. Precedencia segura de borrador: evita que un `pivotes` legado tape
 *      descriptores nuevos guardados en `pivotes_json`.
 * =============================================================================
 */

export const PIRO_PUENTE_LOTE3A_VERSION = 'puente-lote3a-v1.3';

export const RANGOS_SUELO_V16_L3A = {
  largoTalonPx:     { min: 8,  max: 120, defecto: 26 },
  largoPunteraPx:   { min: 16, max: 180, defecto: 68 },
  grosorSuelaPx:    { min: 0,  max: 40,  defecto: 0 },
  rotTobilloMaxDeg: { min: 5,  max: 45,  defecto: 35 }
};

export const LIMITES_L3A = {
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
const SLOT_KEY_SEGURA_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const COMP_KEY_SEGURA_RE = /^(delantero|trasero):([a-z0-9][a-z0-9_-]{0,63})$/i;
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;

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

function normalizarSha256_(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim().toLowerCase();
  return SHA256_HEX_RE.test(s) ? s : '';
}

function normalizarLadoEstricto_(raw) {
  if (raw === 'delantero' || raw === 'trasero') return raw;
  return '';
}

function parsearClaveMedicion_(rawKey) {
  if (typeof rawKey !== 'string') return null;
  const k = rawKey.trim();
  const mComp = COMP_KEY_SEGURA_RE.exec(k);
  if (mComp) {
    return { key: mComp[1].toLowerCase() + ':' + mComp[2], ladoDeKey: mComp[1].toLowerCase(), slotKey: mComp[2] };
  }
  if (SLOT_KEY_SEGURA_RE.test(k)) {
    return { key: k, ladoDeKey: '', slotKey: k };
  }
  return null;
}

function calcularSolapeProporcionalPuno_(anchoPunoPx) {
  return Math.max(
    LIMITES_L3A.solapeMinPx,
    Math.min(LIMITES_L3A.solapeMaxPx, Math.round(anchoPunoPx * LIMITES_L3A.ratioSolapeManga))
  );
}

function esObjetoPlano_(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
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
 * Mide en un lienzo comun 1000x1600 (aplicando los ajustes reales de ambas
 * piezas) el desvio perpendicular real entre el centro del puno de la manga
 * (`imAnt`) y el centro proximal de la mano (`imMano`) alrededor de `ptMuneca`.
 *
 * - NO pre-redondea antes de comparar `desvioExacto <= 6.0`.
 * - NO sustituye ausencia de imagen/alfa por `0` ni devuelve `6` como dato.
 */
export function medirDesvioMunecaMangaEnLienzoPiro(params) {
  const p = esObjetoPlano_(params) ? params : {};
  const imAnt = p.imAnt || null;
  const imMano = p.imMano || null;
  const ptCodo = p.ptCodo || null;
  const ptMuneca = p.ptMuneca || null;
  const ptManoBase = p.ptManoBase || ptMuneca;
  const aplicarAjFn = typeof p.aplicarAjFn === 'function' ? p.aplicarAjFn : null;
  const ajAnt = p.ajAnt || null;
  const ajMano = p.ajMano || null;
  const alphaMin = esNumeroFinitoPuro_(p.alphaMin) ? p.alphaMin : 128;

  if (!imAnt || !imMano) {
    return { ok: false, motivo: !imAnt ? 'FALTA_SPRITE_ANTEBRAZO' : 'FALTA_SPRITE_MANO', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }
  if (
    !ptCodo || !ptMuneca || !ptManoBase ||
    !esNumeroFinitoPuro_(ptCodo.x) || !esNumeroFinitoPuro_(ptCodo.y) ||
    !esNumeroFinitoPuro_(ptMuneca.x) || !esNumeroFinitoPuro_(ptMuneca.y) ||
    !esNumeroFinitoPuro_(ptManoBase.x) || !esNumeroFinitoPuro_(ptManoBase.y)
  ) {
    return { ok: false, motivo: 'PIVOTES_BRAZO_INVALIDOS', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }
  if (typeof document === 'undefined') {
    return { ok: false, motivo: 'CANVAS_NO_DISPONIBLE', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }

  const dx = ptMuneca.x - ptCodo.x;
  const dy = ptMuneca.y - ptCodo.y;
  const len = Math.hypot(dx, dy);
  if (len < 4) {
    return { ok: false, motivo: 'ANTEBRAZO_DEGENERADO', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const radioBandaPx = esNumeroFinitoPuro_(p.radioBandaPx) && p.radioBandaPx >= 8 && p.radioBandaPx <= 60 ? p.radioBandaPx : 20;
  const semiAnchoBusqPx = esNumeroFinitoPuro_(p.semiAnchoBusqPx) && p.semiAnchoBusqPx >= 30 && p.semiAnchoBusqPx <= 180 ? p.semiAnchoBusqPx : 90;

  const boxR = Math.ceil(Math.max(radioBandaPx, semiAnchoBusqPx)) + 6;
  const x0 = Math.max(0, Math.floor(ptMuneca.x - boxR));
  const y0 = Math.max(0, Math.floor(ptMuneca.y - boxR));
  const x1 = Math.min(1000, Math.ceil(ptMuneca.x + boxR));
  const y1 = Math.min(1600, Math.ceil(ptMuneca.y + boxR));
  const wBox = x1 - x0;
  const hBox = y1 - y0;
  if (wBox <= 0 || hBox <= 0) {
    return { ok: false, motivo: 'VENTANA_MEDICION_VACIA', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }

  const medirBanda = function(img, pivOrigen, ajObj, tMin, tMax) {
    const cv = document.createElement('canvas');
    cv.width = wBox;
    cv.height = hBox;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.save();
    ctx.translate(ptMuneca.x - x0, ptMuneca.y - y0);
    if (aplicarAjFn && ajObj) aplicarAjFn(ctx, ajObj, 0, 0);
    ctx.drawImage(img, -pivOrigen.x, -pivOrigen.y, 1000, 1600);
    ctx.restore();

    const data = ctx.getImageData(0, 0, wBox, hBox).data;
    let sumPerp = 0;
    let minPerp = Infinity;
    let maxPerp = -Infinity;
    let count = 0;

    for (let y = 0; y < hBox; y++) {
      const wy = y0 + y + 0.5;
      const ry = wy - ptMuneca.y;
      const rowOff = y * wBox * 4;
      for (let x = 0; x < wBox; x++) {
        if (data[rowOff + x * 4 + 3] < alphaMin) continue;
        const wx = x0 + x + 0.5;
        const rx = wx - ptMuneca.x;
        const tPar = rx * ux + ry * uy;
        if (tPar < tMin || tPar > tMax) continue;
        const tPerp = rx * nx + ry * ny;
        if (Math.abs(tPerp) > semiAnchoBusqPx) continue;
        sumPerp += tPerp;
        if (tPerp < minPerp) minPerp = tPerp;
        if (tPerp > maxPerp) maxPerp = tPerp;
        count++;
      }
    }
    if (count < 4) return null;
    return {
      centroidePerpPx: sumPerp / count,
      centroBboxPerpPx: (minPerp + maxPerp) * 0.5,
      anchoMedidoPx: maxPerp - minPerp,
      pixeles: count
    };
  };

  let resAnt = null;
  let resMano = null;
  try {
    resAnt = medirBanda(imAnt, ptMuneca, ajAnt, -radioBandaPx, 4);
    resMano = medirBanda(imMano, ptManoBase, ajMano, -6, radioBandaPx);
  } catch (e) {
    return { ok: false, motivo: 'ERROR_LECTURA_CANVAS_MUNECA', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }

  if (!resAnt) {
    return { ok: false, motivo: 'FALTA_ALFA_ANTEBRAZO_EN_PUNO', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }
  if (!resMano) {
    return { ok: false, motivo: 'FALTA_ALFA_MANO_EN_MUNECA', desvioCentroMunecaExactoPx: null, desvioCentroMunecaPx: null };
  }

  const desvioExacto = Math.abs(resMano.centroidePerpPx - resAnt.centroidePerpPx);
  const limite = LIMITES_L3A.maxDesvioCentroMunecaPx;
  const ok = desvioExacto <= limite;
  const ladoRes = normalizarLadoEstricto_(p.lado) || 'delantero';

  return {
    version: PIRO_PUENTE_LOTE3A_VERSION,
    ok: ok,
    motivo: ok ? '' : 'DESVIO_CENTRO_MUNECA_EXCEDIDO',
    desvioCentroMunecaExactoPx: desvioExacto,
    desvioCentroMunecaPx: Number(desvioExacto.toFixed(2)),
    limitePx: limite,
    anchoPunoMedidoPx: Number(resAnt.anchoMedidoPx.toFixed(2)),
    anchoMunecaMedidoPx: Number(resMano.anchoMedidoPx.toFixed(2)),
    pixelesAntebrazo: resAnt.pixeles,
    pixelesMano: resMano.pixeles,
    slotMano: typeof p.slotMano === 'string' ? p.slotMano.trim() : '',
    slotAntebrazo: typeof p.slotAntebrazo === 'string' ? p.slotAntebrazo.trim() : '',
    lado: ladoRes,
    vista: typeof p.vista === 'string' ? p.vista : '3_4',
    shaMano: normalizarSha256_(p.shaMano),
    shaAntebrazo: normalizarSha256_(p.shaAntebrazo),
    medidoEn: new Date().toISOString()
  };
}

/**
 * Construye el descriptor `_manos_3x2` para Estacion 4 (independiente de Boca).
 * - Exige evidencia completa de la pieza efectiva para permitir `activo: true`:
 *   medicion finita <= 6.0 (sin pre-redondear), lado explicito, SHA-256 valido
 *   de mano y antebrazo, ranura de antebrazo y pieza verificada coincidente en
 *   `piezasGuardadas` (nunca acepta un numero suelto ni `6` como medicion).
 */
export function construirDescriptorManos3x2Lote3Piro(baseDesc, opcionesOpt) {
  const base = esObjetoPlano_(baseDesc) ? baseDesc : {};
  const opt = esObjetoPlano_(opcionesOpt) ? opcionesOpt : {};
  const errores = [];

  const anchoRaw = opt.anchoPunoMangaPx !== undefined ? opt.anchoPunoMangaPx : (base.ancho_puno_manga_px !== undefined ? base.ancho_puno_manga_px : base.anchoPunoMangaPx);
  const anchoPuno = aNumeroEstricto_(anchoRaw);
  if (!Number.isFinite(anchoPuno)) {
    errores.push('ANCHO_PUNO_MANGA_NO_NUMERICO');
  } else if (anchoPuno < LIMITES_L3A.anchoPunoMinPx || anchoPuno > LIMITES_L3A.anchoPunoMaxPx) {
    errores.push('ANCHO_PUNO_MANGA_FUERA_DE_RANGO: ' + anchoPuno);
  }

  const activoSol = opt.activo === true;
  if (opt.activo !== undefined && typeof opt.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }

  // Piezas verificadas (referencias ligeras con slot_key, lado explicito y sha256; prohibido data: URL)
  const piezasRaw = opt.piezasGuardadas !== undefined ? opt.piezasGuardadas : base.piezas_guardadas;
  const piezasLimpias = [];
  const piezasIndice = {};
  if (piezasRaw !== undefined && piezasRaw !== null) {
    if (!Array.isArray(piezasRaw)) {
      errores.push('PIEZAS_GUARDADAS_DEBE_SER_ARREGLO');
    } else {
      for (let i = 0; i < piezasRaw.length; i++) {
        const pz = piezasRaw[i];
        if (!esObjetoPlano_(pz)) {
          errores.push('PIEZA_GUARDADA_INVALIDA: #' + i);
          continue;
        }
        const sk = typeof pz.slot_key === 'string' ? pz.slot_key.trim() : '';
        if (!sk || !SLOT_KEY_SEGURA_RE.test(sk)) {
          errores.push('PIEZA_SLOT_KEY_INVALIDA: #' + i);
          continue;
        }
        const ladoPz = normalizarLadoEstricto_(pz.lado);
        if (!ladoPz) {
          errores.push('PIEZA_LADO_INVALIDO: ' + sk);
          continue;
        }
        const shaPz = normalizarSha256_(pz.sha256);
        if (!shaPz) {
          errores.push('PIEZA_SHA256_INVALIDO: ' + sk);
          continue;
        }
        const urlPz = typeof pz.url === 'string' ? pz.url.trim() : '';
        if (urlPz && /^data:/i.test(urlPz)) {
          errores.push('PIEZA_DATA_URL_PROHIBIDA_EN_PIVOTES: ' + sk);
          continue;
        }
        const regPz = {
          slot_key: sk,
          gesto_id: typeof pz.gesto_id === 'string' && pz.gesto_id.trim() ? pz.gesto_id.trim() : sk,
          lado: ladoPz,
          sha256: shaPz
        };
        piezasLimpias.push(regPz);
        piezasIndice[ladoPz + ':' + sk] = regPz;
      }
    }
  }

  // Piezas efectivas vigentes en tiempo real (si se suministra, exige presencia y coincidencia de SHA de mano y antebrazo)
  const efectivasIndice = {};
  const tieneEfectivasParam = (opt.piezasEfectivas !== undefined || opt.piezas_efectivas !== undefined);
  const efRaw = opt.piezasEfectivas !== undefined ? opt.piezasEfectivas : opt.piezas_efectivas;
  if (tieneEfectivasParam && efRaw === null) {
    errores.push('PIEZAS_EFECTIVAS_INVALIDO');
  } else if (efRaw !== undefined && efRaw !== null) {
    if (Array.isArray(efRaw)) {
      for (let i = 0; i < efRaw.length; i++) {
        const ep = efRaw[i];
        if (!esObjetoPlano_(ep)) { errores.push('PIEZA_EFECTIVA_INVALIDA: #' + i); continue; }
        const skE = typeof ep.slot_key === 'string' ? ep.slot_key.trim() : '';
        const ldE = normalizarLadoEstricto_(ep.lado);
        const shE = normalizarSha256_(ep.sha256);
        if (!skE || !SLOT_KEY_SEGURA_RE.test(skE) || !ldE || !shE) {
          errores.push('PIEZA_EFECTIVA_INCOMPLETA: ' + (skE || ('#' + i)));
          continue;
        }
        efectivasIndice[ldE + ':' + skE] = shE;
      }
    } else if (esObjetoPlano_(efRaw)) {
      const ekList = Object.keys(efRaw);
      for (let i = 0; i < ekList.length; i++) {
        const ek = ekList[i];
        const parsedE = parsearClaveMedicion_(ek);
        const ev = efRaw[ek];
        if (!parsedE) { errores.push('PIEZA_EFECTIVA_CLAVE_INVALIDA: ' + ek); continue; }
        const ldE = parsedE.ladoDeKey || (esObjetoPlano_(ev) ? normalizarLadoEstricto_(ev.lado) : '');
        const shE = normalizarSha256_(esObjetoPlano_(ev) ? ev.sha256 : ev);
        if (!ldE || !shE) { errores.push('PIEZA_EFECTIVA_INCOMPLETA: ' + ek); continue; }
        efectivasIndice[ldE + ':' + parsedE.slotKey] = shE;
      }
    } else {
      errores.push('PIEZAS_EFECTIVAS_INVALIDO');
    }
  }

  // Mediciones reales por slot y lado
  const medInRaw = opt.medicionesPorSlot !== undefined ? opt.medicionesPorSlot : base.mediciones_por_slot;
  const medicionesLimpias = {};
  const desvioPorLado = {};
  let maxDesvioExacto = null;
  let evidenciaCompletaTodas = true;

  if (medInRaw !== undefined && medInRaw !== null) {
    if (!esObjetoPlano_(medInRaw)) {
      errores.push('MEDICIONES_POR_SLOT_NO_ES_OBJETO');
    } else {
      const ks = Object.keys(medInRaw);
      for (let i = 0; i < ks.length; i++) {
        const kOrig = ks[i];
        const parsedK = parsearClaveMedicion_(kOrig);
        if (!parsedK) {
          errores.push('SLOT_MEDICION_INVALIDO: ' + kOrig);
          continue;
        }
        const item = medInRaw[kOrig];
        if (!esObjetoPlano_(item)) {
          errores.push('MEDICION_SLOT_NO_ES_OBJETO: ' + kOrig);
          continue;
        }
        const dVal = item.desvioCentroMunecaExactoPx !== undefined ? item.desvioCentroMunecaExactoPx : item.desvio_px;
        if (!esNumeroFinitoPuro_(dVal) || dVal < 0) {
          errores.push('MEDICION_DESVIO_INVALIDA: ' + kOrig);
          continue;
        }
        const ladoItem = normalizarLadoEstricto_(item.lado);
        const ladoEf = ladoItem || parsedK.ladoDeKey;
        if (!ladoEf) {
          errores.push('MEDICION_LADO_OBLIGATORIO: ' + kOrig);
          continue;
        }
        if (ladoItem && parsedK.ladoDeKey && ladoItem !== parsedK.ladoDeKey) {
          errores.push('MEDICION_LADO_CONFLICTIVO: ' + kOrig);
          continue;
        }
        const slotAntRaw = item.slotAntebrazo !== undefined ? item.slotAntebrazo : item.slot_antebrazo;
        const slotAnt = (typeof slotAntRaw === 'string' && SLOT_KEY_SEGURA_RE.test(slotAntRaw.trim())) ? slotAntRaw.trim() : '';
        const shaMano = normalizarSha256_(item.shaMano !== undefined ? item.shaMano : item.sha_mano);
        const shaAnt = normalizarSha256_(item.shaAntebrazo !== undefined ? item.shaAntebrazo : item.sha_antebrazo);

        const claveMano = ladoEf + ':' + parsedK.slotKey;
        const piezaManoMatch = piezasIndice[claveMano] || null;
        const manoEfSha = efectivasIndice[claveMano] || '';
        const manoGuardadaOk = Boolean(piezaManoMatch && shaMano && piezaManoMatch.sha256 === shaMano);
        const manoEfectivaPresente = Boolean(manoEfSha);
        const manoEfectivaOk = tieneEfectivasParam ? (manoEfectivaPresente && Boolean(shaMano) && manoEfSha === shaMano) : true;
        const piezaManoVerificadaOk = manoGuardadaOk && manoEfectivaOk;

        const claveAnt = slotAnt ? (ladoEf + ':' + slotAnt) : '';
        const piezaAntMatch = claveAnt ? (piezasIndice[claveAnt] || null) : null;
        const antEfSha = claveAnt ? (efectivasIndice[claveAnt] || '') : '';
        const antGuardadaOk = Boolean(piezaAntMatch && shaAnt && piezaAntMatch.sha256 === shaAnt);
        const antEfectivaPresente = Boolean(antEfSha);
        const antEfectivaOk = tieneEfectivasParam ? (antEfectivaPresente && Boolean(shaAnt) && antEfSha === shaAnt) : true;
        const piezaAntVerificadaOk = antGuardadaOk && antEfectivaOk;

        const evidenciaSlotOk = Boolean(shaMano && shaAnt && slotAnt && piezaManoVerificadaOk && piezaAntVerificadaOk);

        if (activoSol) {
          if (!shaMano) errores.push('FALTA_SHA_MANO_EN_MEDICION: ' + kOrig);
          if (!shaAnt) errores.push('FALTA_SHA_ANTEBRAZO_EN_MEDICION: ' + kOrig);
          if (!slotAnt) errores.push('FALTA_SLOT_ANTEBRAZO_EN_MEDICION: ' + kOrig);
          if (!piezaManoMatch) {
            errores.push('FALTA_PIEZA_VERIFICADA_PARA_MEDICION: ' + claveMano);
          } else if (!manoGuardadaOk) {
            errores.push('SHA_MANO_NO_COINCIDE: ' + claveMano);
          } else if (tieneEfectivasParam && !manoEfectivaPresente) {
            errores.push('FALTA_SHA_MANO_EFECTIVA: ' + claveMano);
          } else if (tieneEfectivasParam && !manoEfectivaOk) {
            errores.push('SHA_MANO_NO_COINCIDE: ' + claveMano);
          }
          if (slotAnt) {
            if (!piezaAntMatch) {
              errores.push('FALTA_PIEZA_ANTEBRAZO_VERIFICADA: ' + claveAnt);
            } else if (!antGuardadaOk) {
              errores.push('SHA_ANTEBRAZO_NO_COINCIDE: ' + claveAnt);
            } else if (tieneEfectivasParam && !antEfectivaPresente) {
              errores.push('FALTA_SHA_ANTEBRAZO_EFECTIVA: ' + claveAnt);
            } else if (tieneEfectivasParam && !antEfectivaOk) {
              errores.push('SHA_ANTEBRAZO_NO_COINCIDE: ' + claveAnt);
            }
          }
        }
        if (!evidenciaSlotOk) evidenciaCompletaTodas = false;

        medicionesLimpias[parsedK.key] = {
          slot_key: parsedK.slotKey,
          desvio_px: dVal,
          lado: ladoEf,
          vista: typeof item.vista === 'string' && item.vista.trim() ? item.vista.trim() : '3_4',
          slot_antebrazo: slotAnt,
          sha_mano: shaMano,
          sha_antebrazo: shaAnt,
          evidencia_mano_verificada: piezaManoVerificadaOk,
          evidencia_antebrazo_verificada: piezaAntVerificadaOk,
          evidencia_verificada: evidenciaSlotOk,
          ok: evidenciaSlotOk && dVal <= LIMITES_L3A.maxDesvioCentroMunecaPx,
          medido_en: typeof item.medidoEn === 'string' ? item.medidoEn : (typeof item.medido_en === 'string' ? item.medido_en : new Date().toISOString())
        };
        if (desvioPorLado[ladoEf] === undefined || dVal > desvioPorLado[ladoEf]) {
          desvioPorLado[ladoEf] = dVal;
        }
        if (maxDesvioExacto === null || dVal > maxDesvioExacto) {
          maxDesvioExacto = dVal;
        }
      }
    }
  }

  const hayMediciones = Object.keys(medicionesLimpias).length > 0;
  if (activoSol) {
    if (!hayMediciones) {
      errores.push('FALTA_MEDICION_REAL_CENTRO_MUNECA');
    } else if (maxDesvioExacto > LIMITES_L3A.maxDesvioCentroMunecaPx) {
      errores.push('DESVIO_CENTRO_MUNECA_EXCEDIDO: ' + maxDesvioExacto + '>' + LIMITES_L3A.maxDesvioCentroMunecaPx);
    }
    if (piezasLimpias.length === 0) {
      errores.push('FALTAN_PIEZAS_VERIFICADAS_MANOS');
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  const anchoRound = Math.round(anchoPuno);
  const descriptor = Object.assign({}, base, {
    version: PIRO_PUENTE_LOTE3A_VERSION,
    activo: activoSol,
    modo_composicion_objetivo: 'manga_sobre_muneca',
    ancho_puno_manga_px: anchoRound,
    solape_manga_objetivo_px: calcularSolapeProporcionalPuno_(anchoRound),
    max_desvio_centro_muneca_px: LIMITES_L3A.maxDesvioCentroMunecaPx,
    mediciones_por_slot: medicionesLimpias,
    desvio_por_lado: desvioPorLado,
    desvio_centro_muneca_px: hayMediciones ? maxDesvioExacto : null,
    piezas_guardadas: piezasLimpias,
    aprobado: hayMediciones && piezasLimpias.length > 0 && evidenciaCompletaTodas && maxDesvioExacto <= LIMITES_L3A.maxDesvioCentroMunecaPx,
    actualizado_en: new Date().toISOString()
  });

  return { ok: true, errores: [], descriptor: descriptor };
}

/**
 * Construye el descriptor `_boca_34_descriptor` para Estacion 6 (independiente de E4).
 * - Exige `activo` booleano explicito.
 * - Cuando `requiereCapaSuperiorBigote === true` y `activo === true`, exige
 *   clave valida, confirmacion explicita de existencia del sprite
 *   (`tieneSpriteBigote === true`) y SHA-256 valido del sprite de bigote.
 * - Cuando `requiereCapaSuperiorBigote === false`, no exige pieza de bigote.
 */
export function construirDescriptorBoca34Lote3Piro(rawIn) {
  const f = esObjetoPlano_(rawIn) ? rawIn : {};
  const errores = [];

  if (f.activo !== undefined && typeof f.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }
  const activoSol = f.activo === true;

  const altoCab = aNumeroEstricto_(f.altoCabezaPx !== undefined ? f.altoCabezaPx : f.alto_cabeza_px);
  const yNariz = aNumeroEstricto_(f.yBaseNarizPx !== undefined ? f.yBaseNarizPx : f.y_base_nariz_px);
  const yBoca = aNumeroEstricto_(f.yBocaPx !== undefined ? f.yBocaPx : (esObjetoPlano_(f.pivote_boca) ? f.pivote_boca.y : f.y_boca_px));
  const yMenton = aNumeroEstricto_(f.yMentonPx !== undefined ? f.yMentonPx : f.y_menton_px);
  const xBocaRaw = f.xBocaPx !== undefined ? f.xBocaPx : (esObjetoPlano_(f.pivote_boca) ? f.pivote_boca.x : f.x_boca_px);
  const xBoca = (xBocaRaw === undefined || xBocaRaw === null || String(xBocaRaw).trim() === '') ? null : aNumeroEstricto_(xBocaRaw);

  if (!Number.isFinite(altoCab)) errores.push('ALTO_CABEZA_NO_NUMERICO');
  else if (altoCab < LIMITES_L3A.altoCabezaMinPx || altoCab > LIMITES_L3A.altoCabezaMaxPx) {
    errores.push('ALTO_CABEZA_FUERA_DE_RANGO: ' + altoCab);
  }
  if (!Number.isFinite(yNariz)) errores.push('Y_BASE_NARIZ_NO_NUMERICO');
  if (!Number.isFinite(yBoca)) errores.push('Y_BOCA_NO_NUMERICO');
  if (!Number.isFinite(yMenton)) errores.push('Y_MENTON_NO_NUMERICO');
  if (xBoca !== null && !Number.isFinite(xBoca)) errores.push('X_BOCA_NO_NUMERICO');

  const reqBigote = f.requiereCapaSuperiorBigote !== undefined ? f.requiereCapaSuperiorBigote : f.requiere_capa_superior_bigote;
  if (typeof reqBigote !== 'boolean') {
    errores.push('REQUIERE_CAPA_SUPERIOR_BIGOTE_DEBE_SER_BOOLEANO');
  }

  let bigoteKey = null;
  const bigKeyRaw = f.capaSuperiorBigoteKey !== undefined ? f.capaSuperiorBigoteKey : f.capa_superior_bigote_key;
  if (bigKeyRaw !== undefined && bigKeyRaw !== null && String(bigKeyRaw).trim() !== '') {
    const bk = String(bigKeyRaw).trim();
    if (!SLOT_KEY_SEGURA_RE.test(bk)) {
      errores.push('CAPA_SUPERIOR_BIGOTE_KEY_INVALIDA');
    } else {
      bigoteKey = bk;
    }
  }

  const shaBigRaw = f.shaBigote !== undefined ? f.shaBigote : (f.capaSuperiorBigoteSha256 !== undefined ? f.capaSuperiorBigoteSha256 : f.capa_superior_bigote_sha256);
  const shaBigote = normalizarSha256_(shaBigRaw);
  if (shaBigRaw !== undefined && shaBigRaw !== null && String(shaBigRaw).trim() !== '' && !shaBigote) {
    errores.push('CAPA_SUPERIOR_BIGOTE_SHA256_INVALIDO');
  }

  if (reqBigote === true && activoSol) {
    if (!bigoteKey) {
      errores.push('FALTA_PIEZA_CAPA_SUPERIOR_BIGOTE');
    }
    if (f.tieneSpriteBigote !== true) {
      errores.push('FALTA_CONFIRMACION_SPRITE_BIGOTE');
    }
    if (!shaBigote) {
      errores.push('FALTA_SHA_SPRITE_BIGOTE');
    }
  }

  let maxDistNariz = null;
  let minDistMenton = null;
  if (Number.isFinite(altoCab) && altoCab >= LIMITES_L3A.altoCabezaMinPx && altoCab <= LIMITES_L3A.altoCabezaMaxPx) {
    maxDistNariz = Math.floor(altoCab * LIMITES_L3A.maxRatioNarizBoca);
    minDistMenton = Math.ceil(altoCab * LIMITES_L3A.minRatioBocaMenton);
  }

  let distNB = null;
  let distBM = null;
  if (Number.isFinite(yNariz) && Number.isFinite(yBoca) && Number.isFinite(yMenton)) {
    if (!(yNariz < yBoca && yBoca < yMenton)) {
      errores.push('ORDEN_VERTICAL_FACIAL_INVALIDO');
    } else {
      distNB = yBoca - yNariz;
      distBM = yMenton - yBoca;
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
      version: PIRO_PUENTE_LOTE3A_VERSION,
      activo: activoSol,
      vista: '3_4',
      alto_cabeza_px: Math.round(altoCab),
      y_base_nariz_px: Math.round(yNariz),
      pivote_boca: { x: xBoca !== null ? Math.round(xBoca) : null, y: Math.round(yBoca) },
      y_menton_px: Math.round(yMenton),
      distancia_nariz_boca_px: Math.round(distNB),
      margen_boca_menton_px: Math.round(distBM),
      max_distancia_nariz_boca_px: maxDistNariz,
      min_distancia_boca_menton_px: minDistMenton,
      requiere_capa_superior_bigote: reqBigote,
      capa_superior_bigote_key: reqBigote ? bigoteKey : null,
      capa_superior_bigote_sha256: reqBigote ? (shaBigote || null) : null,
      actualizado_en: new Date().toISOString()
    }
  };
}

/**
 * Construye y valida `_suelo_v16` para Estacion 3 (Piernas ROM) sin clamp.
 */
export function construirDescriptorSueloV16FabricaPiro(rawIn) {
  const f = esObjetoPlano_(rawIn) ? rawIn : {};
  const errores = [];

  if (f.activo !== undefined && typeof f.activo !== 'boolean') {
    errores.push('ACTIVO_DEBE_SER_BOOLEANO');
  }

  const out = {
    version: PIRO_PUENTE_LOTE3A_VERSION,
    activo: f.activo === true
  };

  const campos = Object.keys(RANGOS_SUELO_V16_L3A);
  for (let i = 0; i < campos.length; i++) {
    const k = campos[i];
    const spec = RANGOS_SUELO_V16_L3A[k];
    const val = f[k];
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

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }
  out.actualizado_en = new Date().toISOString();
  return { ok: true, errores: [], descriptor: out };
}

/**
 * Lee `_suelo_v16` desde `personaje.pivotes_json` (prioridad) o `personaje.pivotes`.
 */
export function leerSueloV16DePersonajeFabricaPiro(personaje) {
  const fuentes = leerRawPivotesDePersonaje_(personaje);
  for (let i = 0; i < fuentes.length; i++) {
    if (esObjetoPlano_(fuentes[i]._suelo_v16)) {
      return fuentes[i]._suelo_v16;
    }
  }
  return null;
}

/**
 * Escritores aislados por dominio en `rawPivotes`: cada uno modifica solo su
 * propia clave opt-in sin tocar `_moldes`, `_moldes_estrictos`, `_molde_activo_id`,
 * `_guia_360` ni el resto de descriptores.
 */
export function aplicarManos3x2EnPivotesRawPiro(rawPivotes, manosDesc) {
  const out = esObjetoPlano_(rawPivotes) ? rawPivotes : {};
  if (esObjetoPlano_(manosDesc)) out._manos_3x2 = manosDesc;
  return out;
}

export function aplicarBoca34EnPivotesRawPiro(rawPivotes, bocaDesc) {
  const out = esObjetoPlano_(rawPivotes) ? rawPivotes : {};
  if (esObjetoPlano_(bocaDesc)) out._boca_34_descriptor = bocaDesc;
  return out;
}

export function aplicarSueloV16EnPivotesRawPiro(rawPivotes, sueloDesc) {
  const out = esObjetoPlano_(rawPivotes) ? rawPivotes : {};
  if (esObjetoPlano_(sueloDesc)) out._suelo_v16 = sueloDesc;
  return out;
}

/**
 * Asegura que cuando un personaje efectivo de borrador sobrescribe `pivotes_json`,
 * un objeto `pivotes` legado heredado de `base` no tape los descriptores nuevos.
 */
export function sincronizarPrecedenciaPivotesBorradorPiro(efObj, pivotesJsonBorrador) {
  if (!esObjetoPlano_(efObj)) return efObj;
  if (typeof pivotesJsonBorrador === 'string' && pivotesJsonBorrador.trim()) {
    efObj.pivotes_json = pivotesJsonBorrador;
    delete efObj.pivotes;
  }
  return efObj;
}
