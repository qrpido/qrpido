/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR DE DESCRIPTORES MANOS 3x2 Y BOCA 3/4 v1.1
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Conecta `public/piro-fabrica.html` (Estacion 4 y Estacion 6) con
 * `public/piro-manos-expresivas-v1.4.2.js`:
 *   1. Construye el descriptor ligero `_manos_3x2` leyendo el contrato exacto
 *      de `cortarHojaGestosMano3x2Piro()` (`sprites`, `auditoria.ok`,
 *      `auditoria.erroresBloqueantes` y `anchoAnclaPx` por sprite, SIN
 *      incrustar Canvas ni PNG base64 en `pivotes_json`).
 *   2. Valida y construye el descriptor `_boca_34_descriptor` (altura cabeza,
 *      base nasal, pivote boca, menton y `requiereCapaSuperiorBigote`) SIN
 *      recortes silenciosos (`clamp`).
 *   3. Persiste exclusivamente bajo claves con prefijo `_` (`_manos_3x2` y
 *      `_boca_34_descriptor`), preservando intactos `_moldes`, `_moldes_estrictos`,
 *      `molde_sha` y el comportamiento legado de `comp-385` hasta Lote 2.
 * =============================================================================
 */

import {
  PIRO_MANOS_EXPRESIVAS_VERSION,
  SLOTS_GESTOS_UNIVERSAL_3X2_DEF,
  LIMITES_MANO_EXPRESIVA_DEF
} from './piro-manos-expresivas-v1.4.2.js?v=400';

export const PIRO_MANOS_BOCA_FABRICA_VERSION = 'manos-boca-fabrica-v1.1';

const NUM_ESTRICTO_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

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

function calcularSolapeProporcionalPuno_(anchoPunoPx) {
  const raw = Math.round(anchoPunoPx * (LIMITES_MANO_EXPRESIVA_DEF.ratioSolapeMangaDefecto || 0.22));
  const minS = Math.round(LIMITES_MANO_EXPRESIVA_DEF.solapeMangaDefectoPx || 8);
  const maxS = Math.round(LIMITES_MANO_EXPRESIVA_DEF.solapeMangaMaxDefectoPx || 24);
  if (raw < minS) return minS;
  if (raw > maxS) return maxS;
  return raw;
}

function medianaNumerica_(vals) {
  const arr = (Array.isArray(vals) ? vals : []).filter(function(v) { return typeof v === 'number' && Number.isFinite(v); }).sort(function(a, b) { return a - b; });
  if (!arr.length) return null;
  const mid = Math.floor(arr.length / 2);
  const med = (arr.length % 2 === 1) ? arr[mid] : ((arr[mid - 1] + arr[mid]) * 0.5);
  return Number(med.toFixed(1));
}

/**
 * Construye un descriptor serializable y ligero `_manos_3x2` desde la salida
 * real de `cortarHojaGestosMano3x2Piro()` (`sprites`, `auditoria.ok`,
 * `auditoria.erroresBloqueantes`, `anchoAnclaPx`), SIN Canvas ni base64.
 */
export function construirDescriptorManos3x2Piro(resCorte, metaOpt) {
  const r = (resCorte && typeof resCorte === 'object') ? resCorte : null;
  const m = (metaOpt && typeof metaOpt === 'object') ? metaOpt : {};
  const errores = [];

  const mapaSprites = (r && r.sprites && typeof r.sprites === 'object' && !Array.isArray(r.sprites)) ? r.sprites : null;
  if (!mapaSprites) {
    return {
      ok: false,
      errores: ['RESULTADO_CORTE_3X2_INVALIDO'],
      descriptor: null
    };
  }

  const anchoPuno = aNumeroEstricto_(m.anchoPunoMangaPx);
  if (m.anchoPunoMangaPx !== undefined && m.anchoPunoMangaPx !== '' && (!Number.isFinite(anchoPuno) || anchoPuno < 20 || anchoPuno > 120)) {
    errores.push('ANCHO_PUNO_MANGA_FUERA_DE_RANGO: [20, 120]');
  }

  const slots = [];
  const anchosAncla = [];
  for (let i = 0; i < SLOTS_GESTOS_UNIVERSAL_3X2_DEF.length; i++) {
    const def = SLOTS_GESTOS_UNIVERSAL_3X2_DEF[i];
    const g = mapaSprites[def.id];
    if (!g || typeof g !== 'object') {
      errores.push('FALTA_GESTO_3X2: ' + def.id);
      continue;
    }
    const wRaw = Number.isFinite(Number(g.width)) ? Number(g.width) : (g.canvas && Number.isFinite(Number(g.canvas.width)) ? Number(g.canvas.width) : NaN);
    const hRaw = Number.isFinite(Number(g.height)) ? Number(g.height) : (g.canvas && Number.isFinite(Number(g.canvas.height)) ? Number(g.canvas.height) : NaN);
    const anclaRaw = Number.isFinite(Number(g.anchoAnclaPx)) ? Number(g.anchoAnclaPx) : NaN;
    const margenRaw = Number.isFinite(Number(g.margenMinPct)) ? Number(g.margenMinPct) : (Number.isFinite(Number(g.margenPct)) ? Number(g.margenPct) : NaN);

    if (Number.isFinite(anclaRaw)) anchosAncla.push(anclaRaw);
    slots.push({
      id: def.id,
      ladoAncla: g.ladoAncla || def.ladoAncla,
      ladoBrazo: g.ladoBrazo || def.ladoBrazo,
      categoriaGesto: g.categoriaGesto || def.categoriaGesto,
      anchoPx: Number.isFinite(wRaw) ? Math.round(wRaw) : null,
      altoPx: Number.isFinite(hRaw) ? Math.round(hRaw) : null,
      anchoAnclaPx: Number.isFinite(anclaRaw) ? Number(anclaRaw.toFixed(1)) : null,
      margenMinPct: Number.isFinite(margenRaw) ? Number(margenRaw.toFixed(1)) : null,
      ok: Boolean(g.ok !== false)
    });
  }

  const aud = (r.auditoria && typeof r.auditoria === 'object') ? r.auditoria : null;
  const audOk = aud ? (aud.ok !== false) : true;
  if (aud && Array.isArray(aud.erroresBloqueantes) && aud.erroresBloqueantes.length) {
    for (let i = 0; i < aud.erroresBloqueantes.length; i++) errores.push(String(aud.erroresBloqueantes[i]));
  } else if (!audOk) {
    errores.push('AUDITORIA_CORTE_3X2_RECHAZADA');
  }

  const anchoPunoVal = Number.isFinite(anchoPuno) ? Math.round(anchoPuno) : null;
  const solapeObjPx = anchoPunoVal !== null ? calcularSolapeProporcionalPuno_(anchoPunoVal) : null;
  const anchoMediano = (aud && Number.isFinite(Number(aud.anchoAnclaMedianoPx)))
    ? Number(Number(aud.anchoAnclaMedianoPx).toFixed(1))
    : medianaNumerica_(anchosAncla);

  const descriptor = {
    version: PIRO_MANOS_BOCA_FABRICA_VERSION,
    motor_manos_version: PIRO_MANOS_EXPRESIVAS_VERSION,
    formato: '3x2_universal_6_gestos',
    modo_composicion_objetivo: 'manga_sobre_muneca',
    ancho_puno_manga_px: anchoPunoVal,
    solape_manga_objetivo_px: solapeObjPx,
    ancho_ancla_mediano_px: anchoMediano,
    max_desvio_centro_muneca_px: LIMITES_MANO_EXPRESIVA_DEF.maxDesvioCentroMunecaPx || 6.0,
    total_gestos: slots.length,
    aprobado: errores.length === 0 && audOk && slots.length === SLOTS_GESTOS_UNIVERSAL_3X2_DEF.length,
    motivos_fallo: errores.slice(),
    slots: slots,
    actualizado_en: new Date().toISOString()
  };

  return {
    ok: descriptor.aprobado,
    errores: errores,
    descriptor: descriptor
  };
}

/**
 * Valida y construye el descriptor `_boca_34_descriptor` (Estacion 6) SIN
 * recortes silenciosos (`clamp`).
 */
export function construirDescriptorBoca34Piro(rawIn) {
  const f = (rawIn && typeof rawIn === 'object' && !Array.isArray(rawIn)) ? rawIn : {};
  const errores = [];

  const altoCab = aNumeroEstricto_(f.altoCabezaPx);
  if (!Number.isFinite(altoCab)) errores.push('ALTO_CABEZA_NO_NUMERICO');
  else if (altoCab < 120 || altoCab > 600) errores.push('ALTO_CABEZA_FUERA_DE_RANGO: ' + altoCab + ' fuera de [120, 600]');

  const yNariz = aNumeroEstricto_(f.yBaseNarizPx);
  const yBoca = aNumeroEstricto_(f.yBocaPx);
  const yMenton = aNumeroEstricto_(f.yMentonPx);
  const xBoca = (f.xBocaPx === undefined || f.xBocaPx === null || String(f.xBocaPx).trim() === '') ? null : aNumeroEstricto_(f.xBocaPx);

  if (!Number.isFinite(yNariz)) errores.push('Y_BASE_NARIZ_NO_NUMERICO');
  if (!Number.isFinite(yBoca)) errores.push('Y_BOCA_NO_NUMERICO');
  if (!Number.isFinite(yMenton)) errores.push('Y_MENTON_NO_NUMERICO');
  if (xBoca !== null && !Number.isFinite(xBoca)) errores.push('X_BOCA_NO_NUMERICO');

  if (typeof f.requiereCapaSuperiorBigote !== 'boolean') {
    errores.push('REQUIERE_CAPA_SUPERIOR_BIGOTE_DEBE_SER_BOOLEANO');
  }

  let distNarizBoca = null;
  let distBocaMenton = null;
  let maxDistNariz = null;
  let minDistMenton = null;

  if (Number.isFinite(altoCab) && altoCab >= 120 && altoCab <= 600) {
    maxDistNariz = Math.floor(altoCab * 0.18);
    minDistMenton = Math.ceil(altoCab * 0.08);
  }

  if (Number.isFinite(yNariz) && Number.isFinite(yBoca) && Number.isFinite(yMenton)) {
    if (!(yNariz < yBoca && yBoca < yMenton)) {
      errores.push('ORDEN_VERTICAL_FACIAL_INVALIDO: se exige yBaseNarizPx < yBocaPx < yMentonPx');
    } else {
      distNarizBoca = Math.round(yBoca - yNariz);
      distBocaMenton = Math.round(yMenton - yBoca);
      if (maxDistNariz !== null && distNarizBoca > maxDistNariz) {
        errores.push('BOCA_DEMASIADO_BAJA_DESDE_NARIZ: ' + distNarizBoca + 'px > ' + maxDistNariz + 'px (18% de ' + altoCab + 'px)');
      }
      if (minDistMenton !== null && distBocaMenton < minDistMenton) {
        errores.push('MARGEN_BOCA_MENTON_INSUFICIENTE: ' + distBocaMenton + 'px < ' + minDistMenton + 'px (8% de ' + altoCab + 'px)');
      }
    }
  }

  if (errores.length > 0) {
    return { ok: false, errores: errores, descriptor: null };
  }

  const descriptor = {
    version: PIRO_MANOS_BOCA_FABRICA_VERSION,
    motor_boca_version: PIRO_MANOS_EXPRESIVAS_VERSION,
    vista: '3_4',
    alto_cabeza_px: Math.round(altoCab),
    y_base_nariz_px: Math.round(yNariz),
    pivote_boca: { x: xBoca !== null ? Math.round(xBoca) : null, y: Math.round(yBoca) },
    y_menton_px: Math.round(yMenton),
    distancia_nariz_boca_px: distNarizBoca,
    margen_boca_menton_px: distBocaMenton,
    max_distancia_nariz_boca_px: maxDistNariz,
    min_distancia_boca_menton_px: minDistMenton,
    requiere_capa_superior_bigote: f.requiereCapaSuperiorBigote,
    actualizado_en: new Date().toISOString()
  };

  return { ok: true, errores: [], descriptor: descriptor };
}

/**
 * Escribe `_manos_3x2` y/o `_boca_34_descriptor` en `rawPivotes` SIN tocar
 * `_moldes`, `_moldes_estrictos`, `_molde_activo_id`, `_guia_360` ni pivotes.
 */
export function aplicarDescriptoresEstacion46EnPivotesRawPiro(rawPivotes, payload) {
  const out = (rawPivotes && typeof rawPivotes === 'object' && !Array.isArray(rawPivotes)) ? rawPivotes : {};
  const p = (payload && typeof payload === 'object') ? payload : {};
  if (p.manos3x2 && typeof p.manos3x2 === 'object' && !Array.isArray(p.manos3x2)) {
    out._manos_3x2 = p.manos3x2;
  }
  if (p.boca34 && typeof p.boca34 === 'object' && !Array.isArray(p.boca34)) {
    out._boca_34_descriptor = p.boca34;
  }
  return out;
}

/**
 * Lector resiliente: revisa `personaje.pivotes` y cae a `personaje.pivotes_json`
 * si `pivotes` es legado sin descriptores. Devuelve `{ manos3x2: null, boca34: null }`
 * en personajes legados para mantener intacta la ruta vieja de `comp-385`.
 */
export function leerDescriptoresEstacion46DePersonajePiro(personaje) {
  const res = { manos3x2: null, boca34: null };
  if (!personaje || typeof personaje !== 'object') return res;

  const leerDe = function(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return;
    if (!res.manos3x2 && obj._manos_3x2 && typeof obj._manos_3x2 === 'object' && !Array.isArray(obj._manos_3x2)) {
      res.manos3x2 = obj._manos_3x2;
    }
    if (!res.boca34 && obj._boca_34_descriptor && typeof obj._boca_34_descriptor === 'object' && !Array.isArray(obj._boca_34_descriptor)) {
      res.boca34 = obj._boca_34_descriptor;
    }
  };

  if (personaje.pivotes && typeof personaje.pivotes === 'object') leerDe(personaje.pivotes);
  if ((!res.manos3x2 || !res.boca34) && typeof personaje.pivotes_json === 'string' && personaje.pivotes_json.trim()) {
    try { leerDe(JSON.parse(personaje.pivotes_json)); } catch (e) {}
  }
  return res;
}
