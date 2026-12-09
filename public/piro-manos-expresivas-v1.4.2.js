/**
 * =============================================================================
 * PIRO STUDIO · MANOS 3x2, CENTRADO REAL EN PUNO Y BOCA 3/4 v1.4.2
 * =============================================================================
 * Modulo universal de laboratorio (NO modifica piro-compositor.js,
 * piro-fabrica.html, piro-editor.html ni la rama 23a80a99).
 *
 * Correcciones clave de v1.2 sobre v1.1 (revision visual + reporte Drive):
 *   1. Alineacion real antebrazo-muneca (elimina la muneca quebrada ~56°):
 *      - En gestos alzados (saludo, dedo_medio, rock_cuernos), el brazo y
 *        antebrazo suben para que el eje de la manga apunte arriba (~-72° en
 *        lienzo, no casi horizontal a -34°), manteniendo la flexion relativa
 *        de muneca estrictamente dentro de <= 24° respecto al antebrazo.
 *      - `componerManoExpresivaPiro()` y `auditarCoreografiaManosPiro()` ahora
 *        auditan `MUNECA_QUEBRADA_CONTRA_MANGA` si |rotMano - rotAntebrazo| > 24°.
 *   2. Actuacion bimanual coordinada (elimina el brazo izquierdo maniqui):
 *      - `evaluarCoreografiaManosExpresivasPiro()` entrega canales completos
 *        para AMBOS brazos (`brazoDer` + `brazoIzq`) y acompanamiento sutil de
 *        torso/cabeza (`cuerpo`):
 *          * f00-f29 (30f): saludo vivo derecha + contrapeso suave izquierda.
 *          * f30-f33 ( 4f): anticipacion recogida (`puno_transicion`).
 *          * f34-f53 (20f): `dedo_medio` erguido derecha (2f hit-stop f36-f37)
 *            + actitud de cadera/puno izquierda.
 *          * f54-f57 ( 4f): anticipacion recogida bimanual.
 *          * f58-f83 (26f): DOBLE `rock_cuernos` erguido (2f hit-stop f60-f61
 *            + 2 rebotes ritmicos con desfase organico de 2 cuadros entre
 *            mano derecha e izquierda).
 *      - `auditarCoreografiaManosPiro()` exige `BRAZO_IZQ_CONGELADO` === false
 *        (rango de movimiento del brazo izquierdo >= 30°).
 *   3. Lateralidad anatomica exacta en ambas manos:
 *      - Con palma hacia el visor y dedos arriba:
 *          * Mano DERECHA: pulgar a la DERECHA del visor (lado medial),
 *            menique a la IZQUIERDA del visor.
 *          * Mano IZQUIERDA: pulgar a la IZQUIERDA del visor (lado medial),
 *            menique a la DERECHA del visor.
 *      - `componerManoExpresivaPiro()` soporta `autoEspejarManoOpuesta: true`
 *        para espejar limpiamente un sprite simetrico de mano derecha en mano
 *        izquierda (o usar sprite dedicado izquierdo si existe).
 *   4. Cierre de los 2 candados de boca 3/4 (`componerBocaReemplazo34Piro`):
 *      - Verifica que `mascaraBorradoBoca` cubra pixeles reales de tinta de la
 *        boca base (`pixelesTintaBocaBorrados >= minPixelesTintaBocaBorrados`),
 *        rechazando mascaras colocadas fuera de la sonrisa.
 *      - Distingue explicitamente `estadoAplicacion`: `'cerrada_nativa'`,
 *        `'visema_aplicado'`, `'fallback_visema_ausente'` (marca `ok: false`
 *        en modo estricto) y `'bloqueado_por_candado'`.
 *
 * 100% HTML5 Canvas 2D nativo, Offline-First, cero dependencias externas.
 * =============================================================================
 */

export const PIRO_MANOS_EXPRESIVAS_VERSION = 'manos-expresivas-v1.4.2';

export const SLOTS_GESTOS_EXPRESIVOS_2X2_DEF = [
  'saludo_abierta',
  'puno_transicion',
  'dedo_medio',
  'rock_cuernos'
];

// Hoja estandar universal 3x2 de Fabrica (6 gestos desde el dia 1: reposo + expresivos)
export const SLOTS_GESTOS_UNIVERSAL_3X2_DEF = [
  { id: 'mano_relajada_der', ladoAncla: 'arriba', ladoBrazo: 'derecho',   categoriaGesto: 'mano_abierta' },
  { id: 'mano_relajada_izq', ladoAncla: 'arriba', ladoBrazo: 'izquierdo', categoriaGesto: 'mano_abierta' },
  { id: 'saludo_abierta',    ladoAncla: 'abajo',  ladoBrazo: 'derecho',   categoriaGesto: 'mano_abierta' },
  { id: 'puno_transicion',   ladoAncla: 'abajo',  ladoBrazo: 'derecho',   categoriaGesto: 'puno_cerrado' },
  { id: 'dedo_medio',        ladoAncla: 'abajo',  ladoBrazo: 'derecho',   categoriaGesto: 'mano_abierta' },
  { id: 'rock_cuernos',      ladoAncla: 'abajo',  ladoBrazo: 'derecho',   categoriaGesto: 'mano_abierta' }
];

export const LIMITES_MANO_EXPRESIVA_DEF = {
  margenMinimoCeldaPct: 12.0,
  toleranciaVarianzaMunecaPct: 12.0,
  toleranciaDesvioPunoPct: 10.0,
  ratioAltoManoCabezaMin: 0.28,        // Gestos abiertos (saludo, dedo medio, rock, relajada)
  ratioAltoManoCabezaMax: 0.48,
  ratioAltoPunoCabezaMin: 0.20,        // Punos cerrados/compactos (dedos doblados son mas bajos)
  ratioAltoPunoCabezaMax: 0.36,
  solapeMangaMinPx: 6.0,
  solapeMangaDefectoPx: 8.0,
  ratioSolapeMangaDefecto: 0.22,       // 22% del ancho de puno de manga (58px -> 13px, 46px -> 10px)
  solapeMangaMaxDefectoPx: 24.0,       // Tope superior del solape automatico proporcional
  minPixelesSolapeRealManga: 48,       // Minimo de pixeles opacos compartidos mano+manga
  maxPixelesHuecoMangaMuneca: 0,       // Cero luz/escalon visible entre el puno de manga y la muneca
  maxDesvioCentroMunecaVsPunoPx: 6.0,  // Desvio lateral maximo permitido (px rig) entre centro de muneca y abertura del puno
  maxDesvioCentroMunecaVsPunoRatio: 0.14, // O 14% del ancho real de abertura del puno (se aplica el mas estricto dentro de [4, 8]px)
  maxDeltaMunecaPorCuadroDeg: 18.0,
  maxDeltaPostHitStopDeg: 6.0,
  maxFlexionMunecaVsAntebrazoDeg: 24.0,
  minRangoMovimientoBrazoIzqDeg: 30.0,
  minDespejeRostroPx: 10.0,            // Margen horizontal minimo entre mano alzada y rostro/hocico
  minPixelesTintaBocaBorrados: 12,
  maxDistanciaNarizBocaRatio: 0.18,    // Maximo 18% del alto de cabeza entre base de nariz y centro de boca
  minDistanciaBocaMentonRatio: 0.08    // Minimo 8% del alto de cabeza entre borde inferior de boca y menton
};

export const GESTOS_PUNO_CERRADO_SET = {
  puno_transicion: true,
  puno: true,
  puno_suave: true,
  puno_cerrado: true,
  cerrada: true
};

function esGestoPunoCerrado_(sp, poseOpt) {
  const cat = String((poseOpt && poseOpt.categoriaGesto) || (sp && sp.categoriaGesto) || '').trim().toLowerCase();
  if (cat === 'puno_cerrado' || cat === 'puno') return true;
  if (cat === 'mano_abierta' || cat === 'abierta') return false;
  const id = String((sp && sp.id) || (poseOpt && poseOpt.gesto) || '').trim().toLowerCase();
  return Boolean(GESTOS_PUNO_CERRADO_SET[id] || id.indexOf('puno') === 0);
}

function clamp_(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function lerp_(a, b, t) {
  return a + (b - a) * t;
}

function normAng180_(deg) {
  let a = ((Number(deg) || 0) + 180) % 360;
  if (a < 0) a += 360;
  return a - 180;
}

function mediana_(arr, def) {
  if (!arr || !arr.length) return def;
  const s = arr.slice().sort(function(a, b) { return a - b; });
  return s[Math.floor(s.length / 2)];
}

function crearCanvas2D_(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('Se requiere entorno Canvas 2D (navegador u OffscreenCanvas).');
}

function easeOutCubic_(uRaw) {
  const u = clamp_(uRaw, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOut_(uRaw) {
  const u = clamp_(uRaw, 0, 1);
  return u < 0.5 ? (2 * u * u) : (1 - Math.pow(-2 * u + 2, 2) / 2);
}

function limpiarChromaVerde_(imgData, umbralVerde, fuerzaDespill) {
  const d = imgData.data;
  const thr = Number.isFinite(Number(umbralVerde)) ? Number(umbralVerde) : 52;
  const desp = Number.isFinite(Number(fuerzaDespill)) ? Number(fuerzaDespill) : 0.85;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const rbMax = r > b ? r : b;
    const gExcess = g - rbMax;
    if (gExcess > thr && g > 110) {
      d[i + 3] = 0; d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
    } else if (gExcess > thr * 0.45 && g > 80) {
      const frac = clamp_((gExcess - thr * 0.45) / (thr * 0.55), 0, 1);
      d[i + 3] = Math.round(a * (1 - frac));
      d[i + 1] = Math.round(g - gExcess * desp);
    } else if (gExcess > 12) {
      d[i + 1] = Math.round(g - gExcess * (desp * 0.5));
    }
  }
}

function medirMunecaContigua_(spD, outW, outH, padPx, bw, bh, ladoAncla) {
  const esVert = (ladoAncla === 'izquierda' || ladoAncla === 'derecha');
  const extraerTramos = function(esHor, coord) {
    const lim = esHor ? outW : outH;
    const tr = [];
    let en = false, ini = 0;
    for (let i = 0; i < lim; i++) {
      const x = esHor ? i : coord;
      const y = esHor ? coord : i;
      const op = spD[(y * outW + x) * 4 + 3] > 128;
      if (op && !en) { en = true; ini = i; }
      else if (!op && en) { tr.push({ ini: ini, fin: i - 1, ancho: i - ini, centro: (ini + i - 1) * 0.5 }); en = false; }
    }
    if (en) tr.push({ ini: ini, fin: lim - 1, ancho: lim - ini, centro: (ini + lim - 1) * 0.5 });
    return tr;
  };

  let sumC = 0, cntC = 0;
  if (ladoAncla === 'izquierda') {
    const xF = Math.min(outW - 1, Math.round(padPx + Math.max(2, bw * 0.06)));
    for (let x = padPx; x <= xF; x++) for (let y = 0; y < outH; y++) if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += y; cntC++; }
  } else if (ladoAncla === 'derecha') {
    const xI = Math.max(0, Math.round(padPx + bw - 1 - Math.max(2, bw * 0.06)));
    for (let x = xI; x < padPx + bw; x++) for (let y = 0; y < outH; y++) if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += y; cntC++; }
  } else if (ladoAncla === 'abajo') {
    const yI = Math.max(0, Math.round(padPx + bh - 1 - Math.max(2, bh * 0.06)));
    for (let y = yI; y < padPx + bh; y++) for (let x = 0; x < outW; x++) if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += x; cntC++; }
  } else {
    const yF = Math.min(outH - 1, Math.round(padPx + Math.max(2, bh * 0.06)));
    for (let y = padPx; y <= yF; y++) for (let x = 0; x < outW; x++) if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += x; cntC++; }
  }
  const cEnt = cntC > 0 ? (sumC / cntC) : (esVert ? outH * 0.5 : outW * 0.5);

  const fracs = [0.08, 0.11, 0.14];
  const anchos = [], centros = [];
  let coordRep = 0;
  for (let fi = 0; fi < fracs.length; fi++) {
    let coord = 0;
    if (ladoAncla === 'izquierda') coord = Math.min(outW - 1, Math.round(padPx + Math.max(2, bw * fracs[fi])));
    else if (ladoAncla === 'derecha') coord = Math.max(0, Math.round(padPx + bw - 1 - Math.max(2, bw * fracs[fi])));
    else if (ladoAncla === 'abajo') coord = Math.max(0, Math.round(padPx + bh - 1 - Math.max(2, bh * fracs[fi])));
    else coord = Math.min(outH - 1, Math.round(padPx + Math.max(2, bh * fracs[fi])));
    if (fi === 1) coordRep = coord;

    const tr = extraerTramos(!esVert, coord);
    if (!tr.length) continue;
    let mejor = tr[0], mDist = Infinity;
    for (let ti = 0; ti < tr.length; ti++) {
      const t = tr[ti];
      const d = (cEnt >= t.ini && cEnt <= t.fin) ? 0 : Math.min(Math.abs(cEnt - t.ini), Math.abs(cEnt - t.fin));
      if (d < mDist || (d === mDist && t.ancho > mejor.ancho)) { mDist = d; mejor = t; }
    }
    if (mejor.ancho > 0) { anchos.push(mejor.ancho); centros.push(mejor.centro); }
  }

  const ancho = anchos.length ? mediana_(anchos, 0) : 0;
  const centro = centros.length ? mediana_(centros, cEnt) : cEnt;
  return {
    anchoAnclaPx: Number(ancho.toFixed(1)),
    ancla: esVert ? { x: coordRep, y: Number(centro.toFixed(1)) } : { x: Number(centro.toFixed(1)), y: coordRep }
  };
}

/**
 * Corta y audita la hoja 2x2 de gestos expresivos (`saludo_abierta`,
 * `puno_transicion`, `dedo_medio`, `rock_cuernos`) verificando margen >= 12%,
 * sin cortes en borde, lateralidad declarada y varianza de muneca <= 12%.
 */
export function cortarHojaGestosMano2x2Piro(imgHoja, cfg) {
  const c = cfg || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, c.limites || {});
  const slotIds = Array.isArray(c.slotIds) && c.slotIds.length >= 4
    ? c.slotIds.slice(0, 4).map(function(s) { return String(s || '').trim(); })
    : SLOTS_GESTOS_EXPRESIVOS_2X2_DEF.slice();
  const ladoAncla = String(c.ladoAncla || 'abajo');
  const ladoBrazo = String(c.ladoBrazo || 'derecho'); // 'derecho' | 'izquierdo'
  const palmaHaciaVisor = c.palmaHaciaVisor !== false;
  // Con palma hacia el visor y dedos arriba:
  //   - Mano DERECHA: pulgar en el lado DERECHO del visor (medial hacia el pecho).
  //   - Mano IZQUIERDA: pulgar en el lado IZQUIERDO del visor (medial hacia el pecho).
  const ladoPulgarEsperado = (ladoBrazo === 'derecho')
    ? (palmaHaciaVisor ? 'derecha_visor' : 'izquierda_visor')
    : (palmaHaciaVisor ? 'izquierda_visor' : 'derecha_visor');
  const quitarChroma = c.quitarChroma !== false;
  const padPx = Number.isFinite(Number(c.paddingPx)) ? Number(c.paddingPx) : 8;

  const W = Number(c.width) || imgHoja.naturalWidth || imgHoja.width;
  const H = Number(c.height) || imgHoja.naturalHeight || imgHoja.height;
  if (!W || !H) throw new Error('HOJA_GESTOS_INVALIDA: dimensiones nulas.');

  const errores = [];
  if (new Set(slotIds).size < 4) errores.push('SLOT_IDS_DUPLICADOS');

  const srcC = crearCanvas2D_(W, H);
  srcC.getContext('2d', { willReadFrequently: true }).drawImage(imgHoja, 0, 0, W, H);

  const sprites = {};
  const anchos = [];
  const celdas = [];

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 2; col++) {
      const idx = row * 2 + col;
      const id = slotIds[idx];
      const x0 = Math.floor((col * W) / 2);
      const y0 = Math.floor((row * H) / 2);
      const cw = Math.floor(((col + 1) * W) / 2) - x0;
      const ch = Math.floor(((row + 1) * H) / 2) - y0;

      const cellC = crearCanvas2D_(cw, ch);
      const cellCtx = cellC.getContext('2d', { willReadFrequently: true });
      cellCtx.drawImage(srcC, x0, y0, cw, ch, 0, 0, cw, ch);
      const imgD = cellCtx.getImageData(0, 0, cw, ch);
      if (quitarChroma) limpiarChromaVerde_(imgD, c.umbralVerde, c.fuerzaDespill);

      const d = imgD.data;
      let minX = cw, maxX = -1, minY = ch, maxY = -1, tocaBorde = false;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (d[(y * cw + x) * 4 + 3] > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (x <= 1 || x >= cw - 2 || y <= 1 || y >= ch - 2) tocaBorde = true;
          }
        }
      }
      if (maxX < minX || maxY < minY) {
        errores.push('CELDA_VACIA: ' + id);
        celdas.push({ idx: idx, id: id, estado: 'vacia', anchoAnclaPx: 0 });
        continue;
      }

      const mMin = Math.min((minX * 100) / cw, ((cw - 1 - maxX) * 100) / cw, (minY * 100) / ch, ((ch - 1 - maxY) * 100) / ch);
      const incMargen = mMin < lim.margenMinimoCeldaPct;
      if (tocaBorde) errores.push('BORDE_CORTADO: ' + id);
      else if (incMargen) errores.push('MARGEN_INSUFICIENTE (' + mMin.toFixed(2) + '%): ' + id);

      cellCtx.putImageData(imgD, 0, 0);
      const bw = (maxX - minX) + 1;
      const bh = (maxY - minY) + 1;
      const outW = bw + padPx * 2;
      const outH = bh + padPx * 2;
      const spC = crearCanvas2D_(outW, outH);
      const spCtx = spC.getContext('2d', { willReadFrequently: true });
      spCtx.drawImage(cellC, minX, minY, bw, bh, padPx, padPx, bw, bh);

      const med = medirMunecaContigua_(spCtx.getImageData(0, 0, outW, outH).data, outW, outH, padPx, bw, bh, ladoAncla);
      if (med.anchoAnclaPx <= 0) errores.push('ANCLA_CERO_PX: ' + id);
      else anchos.push(med.anchoAnclaPx);

      sprites[id] = {
        id: id,
        canvas: spC,
        width: outW,
        height: outH,
        altoUtilPx: bh,
        anchoUtilPx: bw,
        ladoAncla: ladoAncla,
        ladoBrazo: ladoBrazo,
        palmaHaciaVisor: palmaHaciaVisor,
        ladoPulgarEsperado: ladoPulgarEsperado,
        ancla: med.ancla,
        anchoAnclaPx: med.anchoAnclaPx,
        margenMinPct: Number(mMin.toFixed(2))
      };
      celdas.push({
        idx: idx, id: id, estado: (tocaBorde || incMargen || med.anchoAnclaPx <= 0) ? 'alerta' : 'ok',
        width: outW, height: outH, anchoAnclaPx: med.anchoAnclaPx, ancla: med.ancla,
        ladoBrazo: ladoBrazo, ladoPulgarEsperado: ladoPulgarEsperado,
        margenMinPct: Number(mMin.toFixed(2))
      });
    }
  }

  const medAncla = mediana_(anchos, 0);
  let varMaxPct = 0;
  for (let i = 0; i < anchos.length; i++) {
    const pct = medAncla > 0 ? (Math.abs(anchos[i] - medAncla) * 100) / medAncla : 0;
    if (pct > varMaxPct) varMaxPct = pct;
  }
  if (varMaxPct > lim.toleranciaVarianzaMunecaPct) {
    errores.push('VARIANZA_MUNECA_EXCEDIDA (' + varMaxPct.toFixed(2) + '% > ' + lim.toleranciaVarianzaMunecaPct + '%)');
  }

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    grilla: { cols: 2, rows: 2 },
    lateralidad: { ladoBrazo: ladoBrazo, palmaHaciaVisor: palmaHaciaVisor, ladoPulgarEsperado: ladoPulgarEsperado },
    sprites: sprites,
    auditoria: {
      ok: errores.length === 0 && Object.keys(sprites).length === 4,
      totalExtraidos: Object.keys(sprites).length,
      medianaAnchoMunecaPx: Number(medAncla.toFixed(1)),
      varianzaMunecaMaxPct: Number(varMaxPct.toFixed(2)),
      erroresBloqueantes: errores,
      celdas: celdas
    }
  };
}

/**
 * Corta y audita la hoja universal 3x2 de Fabrica (6 gestos completos desde el
 * dia 1: 2 manos relajadas colgantes con ancla arriba + 4 gestos alzados con
 * ancla abajo). Elimina tener que generar una hoja extra para manos en reposo.
 */
export function cortarHojaGestosMano3x2Piro(imgHoja, cfg) {
  const c = cfg || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, c.limites || {});
  const slotsCfg = Array.isArray(c.slots) && c.slots.length >= 6
    ? c.slots.slice(0, 6)
    : SLOTS_GESTOS_UNIVERSAL_3X2_DEF;
  const quitarChroma = c.quitarChroma !== false;
  const padPx = Number.isFinite(Number(c.paddingPx)) ? Number(c.paddingPx) : 8;

  const W = Number(c.width) || imgHoja.naturalWidth || imgHoja.width;
  const H = Number(c.height) || imgHoja.naturalHeight || imgHoja.height;
  if (!W || !H) throw new Error('HOJA_GESTOS_3X2_INVALIDA: dimensiones nulas.');

  const errores = [];
  const idsUnicos = new Set(slotsCfg.map(function(s) { return String((s && s.id) || '').trim(); }).filter(Boolean));
  if (idsUnicos.size < 6) errores.push('SLOT_IDS_DUPLICADOS_O_VACIOS_3X2');

  const srcC = crearCanvas2D_(W, H);
  srcC.getContext('2d', { willReadFrequently: true }).drawImage(imgHoja, 0, 0, W, H);

  const sprites = {};
  const anchos = [];
  const celdas = [];

  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 3; col++) {
      const idx = row * 3 + col;
      const sc = slotsCfg[idx] || {};
      const id = String(sc.id || ('gesto_' + idx)).trim();
      const ladoAncla = String(sc.ladoAncla || (row === 0 && col < 2 ? 'arriba' : 'abajo'));
      const ladoBrazo = String(sc.ladoBrazo || 'derecho');
      const categoriaGesto = String(sc.categoriaGesto || (esGestoPunoCerrado_({ id: id }) ? 'puno_cerrado' : 'mano_abierta'));

      const x0 = Math.floor((col * W) / 3);
      const y0 = Math.floor((row * H) / 2);
      const cw = Math.floor(((col + 1) * W) / 3) - x0;
      const ch = Math.floor(((row + 1) * H) / 2) - y0;

      const cellC = crearCanvas2D_(cw, ch);
      const cellCtx = cellC.getContext('2d', { willReadFrequently: true });
      cellCtx.drawImage(srcC, x0, y0, cw, ch, 0, 0, cw, ch);
      const imgD = cellCtx.getImageData(0, 0, cw, ch);
      if (quitarChroma) limpiarChromaVerde_(imgD, c.umbralVerde, c.fuerzaDespill);

      const d = imgD.data;
      let minX = cw, maxX = -1, minY = ch, maxY = -1, tocaBorde = false;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          if (d[(y * cw + x) * 4 + 3] > 24) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            if (x <= 1 || x >= cw - 2 || y <= 1 || y >= ch - 2) tocaBorde = true;
          }
        }
      }
      if (maxX < minX || maxY < minY) {
        errores.push('CELDA_VACIA: ' + id);
        celdas.push({ idx: idx, id: id, estado: 'vacia', anchoAnclaPx: 0 });
        continue;
      }

      const mMin = Math.min((minX * 100) / cw, ((cw - 1 - maxX) * 100) / cw, (minY * 100) / ch, ((ch - 1 - maxY) * 100) / ch);
      const incMargen = mMin < lim.margenMinimoCeldaPct;
      if (tocaBorde) errores.push('BORDE_CORTADO: ' + id);
      else if (incMargen) errores.push('MARGEN_INSUFICIENTE (' + mMin.toFixed(2) + '%): ' + id);

      cellCtx.putImageData(imgD, 0, 0);
      const bw = (maxX - minX) + 1;
      const bh = (maxY - minY) + 1;
      const outW = bw + padPx * 2;
      const outH = bh + padPx * 2;
      const spC = crearCanvas2D_(outW, outH);
      const spCtx = spC.getContext('2d', { willReadFrequently: true });
      spCtx.drawImage(cellC, minX, minY, bw, bh, padPx, padPx, bw, bh);

      const med = medirMunecaContigua_(spCtx.getImageData(0, 0, outW, outH).data, outW, outH, padPx, bw, bh, ladoAncla);
      if (med.anchoAnclaPx <= 0) errores.push('ANCLA_CERO_PX: ' + id);
      else anchos.push(med.anchoAnclaPx);

      sprites[id] = {
        id: id,
        canvas: spC,
        width: outW,
        height: outH,
        altoUtilPx: bh,
        anchoUtilPx: bw,
        ladoAncla: ladoAncla,
        ladoBrazo: ladoBrazo,
        categoriaGesto: categoriaGesto,
        ancla: med.ancla,
        anchoAnclaPx: med.anchoAnclaPx,
        margenMinPct: Number(mMin.toFixed(2))
      };
      celdas.push({
        idx: idx, id: id, ladoAncla: ladoAncla, ladoBrazo: ladoBrazo, categoriaGesto: categoriaGesto,
        estado: (tocaBorde || incMargen || med.anchoAnclaPx <= 0) ? 'alerta' : 'ok',
        width: outW, height: outH, anchoAnclaPx: med.anchoAnclaPx, ancla: med.ancla,
        margenMinPct: Number(mMin.toFixed(2))
      });
    }
  }

  const medAncla = mediana_(anchos, 0);
  let varMaxPct = 0;
  for (let i = 0; i < anchos.length; i++) {
    const pct = medAncla > 0 ? (Math.abs(anchos[i] - medAncla) * 100) / medAncla : 0;
    if (pct > varMaxPct) varMaxPct = pct;
  }
  if (varMaxPct > lim.toleranciaVarianzaMunecaPct) {
    errores.push('VARIANZA_MUNECA_EXCEDIDA (' + varMaxPct.toFixed(2) + '% > ' + lim.toleranciaVarianzaMunecaPct + '%)');
  }

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    grilla: { cols: 3, rows: 2 },
    sprites: sprites,
    auditoria: {
      ok: errores.length === 0 && Object.keys(sprites).length === 6,
      totalExtraidos: Object.keys(sprites).length,
      medianaAnchoMunecaPx: Number(medAncla.toFixed(1)),
      varianzaMunecaMaxPct: Number(varMaxPct.toFixed(2)),
      erroresBloqueantes: errores,
      celdas: celdas
    }
  };
}

/**
 * Coreografia bimanual determinista por CUADROS ENTEROS exactos (84 cuadros @ 24 fps = 3.50 s).
 *
 * Convencion de ejes (Canvas Y-abajo, brazo en reposo apuntando abajo = +90°):
 *   - Un brazo con `rotBrazo + rotAntebrazo = -180°` apunta exactamente ARRIBA (-90° canvas = 0° vertical de mano).
 *   - `rotEjeAntebrazoVerticalDeg = normAng180_(180 + rotBrazo + rotAntebrazo)`:
 *       * 0° = antebrazo apuntando exactamente vertical hacia arriba
 *       * +12° = antebrazo inclinado 12° a la derecha (hacia adelante en 3/4)
 *       * -10° = antebrazo inclinado 10° a la izquierda
 *   - En todos los gestos alzados (saludo, dedo medio y doble rock), el antebrazo
 *     se eleva a ~-162°..-174° (+6°..+18° desde vertical) para que el puno de la
 *     manga y la muneca formen una linea continua (flexion muneca-antebrazo <= 20°,
 *     cero efecto "mano recortada pegada de lado").
 */
export function evaluarCoreografiaManosExpresivasPiro(tSecRaw, opts) {
  const o = opts || {};
  const fps = Math.max(1, Number(o.fps) || 24);
  const totalFrames = 84;
  const f = Number.isInteger(o.frameIdx)
    ? clamp_(o.frameIdx, 0, totalFrames - 1)
    : clamp_(Math.round((Number(tSecRaw) || 0) * fps), 0, totalFrames - 1);
  const t = f / fps;
  const angBaseAntDer = Number(o.anguloBaseAntebrazoDerDeg || o.anguloBaseAntebrazoDeg) || 0;
  const angBaseAntIzq = Number(o.anguloBaseAntebrazoIzqDeg) || 0;

  let gestoDer = 'saludo_abierta';
  let gestoIzq = 'saludo_abierta';
  let fase = 'saludo';
  let hitStop = false;

  // Brazo derecho (delantero, hombro lado izquierdo del visor):
  //   Se abre HACIA AFUERA (izquierda del visor: rotBrazo +50°..+70°, codo +92°..+110°)
  //   para despejar 100% el rostro, hocico, sonrisa picara y boca abierta,
  //   enmarcando la silueta en V abierta junto al brazo izquierdo!
  let rBD = 64, rAD = 102, rMD = -8;
  let scXD = 1.0, scYD = 1.0;

  // Brazo izquierdo (trasero, hombro lado derecho del visor):
  //   UNA SOLA convencion angular continua en los 84 cuadros (`ejeAntIzqVert =
  //   normAng180_(180 + angBaseAntIzq + rBI + rAI)`), sin salto de 168° ni
  //   compensaciones +180°, y elevacion anticipada suave en f50-f59 (10 cuadros)!
  let rBI = -14, rAI = -24, rMI = 142;
  let scXI = 1.0, scYI = 1.0;
  let manoIzqAlzada = false;

  let rotCuerpo = 0, rotCab = 0, offsetY = 0;
  let expresion = { ojos: 'abiertos', cejas: 'cejas_arriba', boca: 'cerrada' };

  // Empalmes C0 exactos entre fronteras (0 latigazos, 0 saltos post hit-stop)
  // Derecha (abierta hacia la izquierda del visor, 100% libre del hocico!)
  const D29 = { b: 64, a: 102, m: -8 };   // fin saludo: eje=-14°, mano=-8° (flex +6°)
  const D33 = { b: 52, a: 110, m: -6 };   // anticipa dedo: eje=-18°, mano=-6° (flex +12°)
  const D35 = { b: 68, a: 104, m: -4 };   // DEDO MEDIO ERGUIDO: eje=-8°, mano=-4° (flex +4°)
  const D53 = { b: 66, a: 104, m: -4 };   // fin hold dedo: eje=-10°, mano=-4° (flex +6°)
  const D57 = { b: 54, a: 110, m: -6 };   // anticipa rock: eje=-16°, mano=-6° (flex +10°)
  const D59 = { b: 70, a: 104, m: -6 };   // ROCK DER ERGUIDO: eje=-6°, mano=-6° (flex 0°)

  // Izquierda (subida anticipada suave de f49 a f59 = 10 cuadros, max <= 15.5°/f!)
  const I29 = { b: -14, a: -24 };         // fin saludo: eje=+142°
  const I33 = { b: -2,  a: -42 };         // transicion actitud: eje=+136°
  const I35 = { b: 10,  a: -60 };         // actitud firme: eje=+130°
  const I48 = { b: 8,   a: -58 };         // arranque elevacion suave en f49..f58 (10 cuadros, eje=+130°)
  const I59 = { b: -62, a: -106 };        // ROCK IZQ ERGUIDO: eje=+12°, mano=+8° (flex -4°)

  if (f <= 29) {
    // f00 - f29 (30f): SALUDO VIVO (derecha saluda despejada a la izquierda, izquierda contrapeso)
    gestoDer = 'saludo_abierta';
    gestoIzq = 'saludo_abierta';
    fase = 'saludo';
    const envIn = easeInOut_(clamp_(f / 8, 0, 1));
    const envOut = 1 - easeInOut_(clamp_((f - 24) / 5, 0, 1));
    const amp = envIn * envOut;
    const phi = ((f - 4) / 24) * Math.PI * 2 * 2.5;

    rBD = lerp_(50, D29.b, envIn) + Math.sin(phi - 0.35) * 4.0 * amp;
    rAD = lerp_(92, D29.a, envIn) + Math.sin(phi) * 7.0 * amp;
    const ejeAntDer = normAng180_(180 + angBaseAntDer + rBD + rAD);
    rMD = clamp_(ejeAntDer + 6 * envIn + Math.sin(phi - 0.55) * 9.0 * amp, ejeAntDer - 18, ejeAntDer + 18);

    rBI = lerp_(-6, I29.b, envIn) - Math.sin(phi - 0.5) * 5.0 * amp;
    rAI = lerp_(-12, I29.a, envIn) - Math.sin(phi - 0.2) * 7.5 * amp;
    rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - Math.sin(phi - 0.8) * 6.0 * amp);

    rotCuerpo = -1.5 * envIn + Math.sin(phi) * 1.2 * amp;
    rotCab = 2.0 * envIn - Math.sin(phi - 0.3) * 2.0 * amp;
    offsetY = Math.sin(phi * 2) * 1.2 * amp;
    expresion = { ojos: 'abiertos', cejas: 'cejas_arriba', boca: 'cerrada' };
  } else if (f <= 33) {
    // f30 - f33 (4f EXACTOS): Anticipacion recogida antes del dedo medio
    gestoDer = 'puno_transicion';
    gestoIzq = 'puno_transicion';
    fase = 'anticipa_dedo_medio';
    const u = (f - 29) / 4;
    const k = easeInOut_(u);
    rBD = lerp_(D29.b, D33.b, k);
    rAD = lerp_(D29.a, D33.a, k);
    rMD = lerp_(D29.m, D33.m, k);
    const sq = Math.sin(u * Math.PI);
    scXD = 1 + 0.05 * sq; scYD = 1 - 0.05 * sq;

    rBI = lerp_(I29.b, I33.b, k);
    rAI = lerp_(I29.a, I33.a, k);
    rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - 4.0 * sq);

    rotCuerpo = lerp_(-1.5, -3.5, k);
    rotCab = lerp_(2.0, -3.0, k);
    offsetY = 2.5 * sq;
    expresion = { ojos: 'entrecerrados', cejas: 'cejas_una_arriba', boca: 'cerrada' };
  } else if (f <= 35) {
    // f34 - f35 (2f): Snap hacia DEDO MEDIO ERGUIDO (cara 100% despejada!)
    gestoDer = 'dedo_medio';
    gestoIzq = 'puno_transicion';
    fase = 'snap_dedo_medio';
    const u = (f - 33) / 2;
    const k = easeOutCubic_(u);
    rBD = lerp_(D33.b, D35.b, k);
    rAD = lerp_(D33.a, D35.a, k);
    rMD = lerp_(D33.m, D35.m, k);
    scXD = lerp_(0.95, 1.0, u); scYD = lerp_(1.06, 1.0, u);

    rBI = lerp_(I33.b, I35.b, k);
    rAI = lerp_(I33.a, I35.a, k);
    rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI);

    rotCuerpo = lerp_(-3.5, 2.5, k);
    rotCab = lerp_(-3.0, 3.0, k);
    offsetY = lerp_(2.0, -1.0, k);
    expresion = { ojos: 'picaro', cejas: 'cejas_una_arriba', boca: 'sonrisa_picara' };
  } else if (f <= 37) {
    // f36 - f37 (2f): Hit-stop exacto del dedo medio
    gestoDer = 'dedo_medio';
    gestoIzq = 'puno_transicion';
    fase = 'hit_stop_dedo_medio';
    hitStop = true;
    rBD = D35.b; rAD = D35.a; rMD = D35.m;
    rBI = I35.b; rAI = I35.a; rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI);
    rotCuerpo = 2.5; rotCab = 3.0; offsetY = -1.0;
    expresion = { ojos: 'picaro', cejas: 'cejas_una_arriba', boca: 'sonrisa_picara' };
  } else if (f <= 53) {
    // f38 - f53 (16f): Hold dedo medio + inicio suave de elevacion del brazo izq desde f50!
    gestoDer = 'dedo_medio';
    gestoIzq = 'puno_transicion';
    fase = 'hold_dedo_medio';
    const u = (f - 37) / 16;
    const k = easeInOut_(u);
    const micro = Math.sin(u * Math.PI * 2) * 2.2 * (1 - u * 0.45);
    rBD = lerp_(D35.b, D53.b, k);
    rAD = lerp_(D35.a, D53.a, k) + Math.sin(u * Math.PI) * 2.0;
    rMD = lerp_(D35.m, D53.m, k) + micro;

    if (f <= 48) {
      const uI = (f - 37) / 11;
      const kI = easeInOut_(uI);
      rBI = lerp_(I35.b, I48.b, kI) + Math.sin(uI * Math.PI) * 1.5;
      rAI = lerp_(I35.a, I48.a, kI) - Math.sin(uI * Math.PI) * 2.0;
      rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI);
    } else {
      // Subida anticipada suave (f49..f58 = 10 cuadros, llega erguida en f58 con max <= 15.5°/cuadro!)
      const uR = clamp_((f - 48) / 10, 0, 1);
      const kR = uR * 0.70 + easeInOut_(uR) * 0.30;
      rBI = lerp_(I48.b, I59.b, kR);
      rAI = lerp_(I48.a, I59.a, kR);
      rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - 4.0 * uR);
    }

    rotCuerpo = lerp_(2.5, 1.5, k);
    rotCab = lerp_(3.0, 2.0, k) + Math.sin(u * Math.PI * 2) * 1.2;
    offsetY = lerp_(-1.0, 0.5, k);
    expresion = { ojos: 'picaro', cejas: 'cejas_una_arriba', boca: 'sonrisa_picara' };
  } else if (f <= 57) {
    // f54 - f57 (4f EXACTOS): Anticipacion recogida bimanual (brazo izq continua su subida suave)
    gestoDer = 'puno_transicion';
    gestoIzq = 'puno_transicion';
    fase = 'anticipa_rock';
    const u = (f - 53) / 4;
    const k = easeInOut_(u);
    rBD = lerp_(D53.b, D57.b, k);
    rAD = lerp_(D53.a, D57.a, k);
    rMD = lerp_(D53.m, D57.m, k);
    const sq = Math.sin(u * Math.PI);
    scXD = 1 + 0.05 * sq; scYD = 1 - 0.05 * sq;

    const uR = clamp_((f - 48) / 10, 0, 1);
    const kR = uR * 0.70 + easeInOut_(uR) * 0.30;
    rBI = lerp_(I48.b, I59.b, kR);
    rAI = lerp_(I48.a, I59.a, kR);
    rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - 4.0 * uR);
    scXI = 1 + 0.04 * sq; scYI = 1 - 0.04 * sq;
    manoIzqAlzada = f >= 56;

    rotCuerpo = lerp_(1.5, -3.5, k);
    rotCab = lerp_(2.0, -3.5, k);
    offsetY = 3.5 * sq;
    expresion = { ojos: 'entrecerrados', cejas: 'cejas_arriba', boca: 'cerrada' };
  } else if (f <= 59) {
    // f58 - f59 (2f): Snap explosivo a DOBLE ROCK EN V ABIERTA (rostro y A_abierta en el centro!)
    gestoDer = 'rock_cuernos';
    gestoIzq = 'rock_cuernos';
    fase = 'snap_rock';
    manoIzqAlzada = true;
    const u = (f - 57) / 2;
    const k = easeOutCubic_(u);
    rBD = lerp_(D57.b, D59.b, k);
    rAD = lerp_(D57.a, D59.a, k);
    rMD = lerp_(D57.m, D59.m, k);
    scXD = lerp_(0.95, 1.0, u); scYD = lerp_(1.06, 1.0, u);

    const uR = clamp_((f - 48) / 10, 0, 1);
    const kR = uR * 0.70 + easeInOut_(uR) * 0.30;
    rBI = lerp_(I48.b, I59.b, kR);
    rAI = lerp_(I48.a, I59.a, kR);
    rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - 4.0 * uR);
    scXI = lerp_(0.95, 1.0, u); scYI = lerp_(1.06, 1.0, u);

    rotCuerpo = lerp_(-3.5, 3.0, k);
    rotCab = lerp_(-3.5, 4.0, k);
    offsetY = lerp_(3.0, -2.0, k);
    expresion = { ojos: 'abiertos', cejas: 'cejas_arriba', boca: 'A_abierta' };
  } else if (f <= 61) {
    // f60 - f61 (2f): Hit-stop exacto del doble rock
    gestoDer = 'rock_cuernos';
    gestoIzq = 'rock_cuernos';
    fase = 'hit_stop_rock';
    hitStop = true;
    manoIzqAlzada = true;
    rBD = D59.b; rAD = D59.a; rMD = D59.m;
    rBI = I59.b; rAI = I59.a; rMI = normAng180_(180 + angBaseAntIzq + rBI + rAI - 4.0);
    rotCuerpo = 3.0; rotCab = 4.0; offsetY = -2.0;
    expresion = { ojos: 'abiertos', cejas: 'cejas_arriba', boca: 'A_abierta' };
  } else {
    // f62 - f83 (22f): 2 rebotes ritmicos bimanuales (desfase organico de 2f en mano izq!)
    gestoDer = 'rock_cuernos';
    gestoIzq = 'rock_cuernos';
    fase = 'ritmo_rock';
    manoIzqAlzada = true;
    const u = (f - 61) / 22;
    const rampD = easeInOut_(clamp_((f - 61) / 4, 0, 1));
    const rampI = easeInOut_(clamp_((f - 63) / 4, 0, 1));
    const decay = Math.max(0.38, 1 - u * 0.50);
    const phiD = u * Math.PI * 4;
    const phiI = Math.max(0, (f - 63) / 22) * Math.PI * 4;

    rBD = D59.b - Math.sin(phiD) * 4.5 * rampD * decay;
    rAD = D59.a - Math.sin(phiD - 0.25) * 6.0 * rampD * decay;
    rMD = D59.m - Math.sin(phiD - 0.45) * 7.5 * rampD * decay;

    rBI = I59.b + Math.sin(phiI) * 4.5 * rampI * decay;
    rAI = I59.a + Math.sin(phiI - 0.25) * 6.0 * rampI * decay;
    rMI = normAng180_(180 + angBaseAntIzq + I59.b + I59.a - 4.0) + Math.sin(phiI - 0.45) * 7.5 * rampI * decay;

    rotCuerpo = 3.0 - Math.sin(phiD) * 2.0 * rampD * decay;
    rotCab = 4.0 + Math.sin(phiD - 0.2) * 3.8 * rampD * decay;
    offsetY = -2.0 + Math.abs(Math.sin(phiD)) * 3.0 * rampD * decay;
    expresion = { ojos: 'abiertos', cejas: 'cejas_arriba', boca: 'A_abierta' };
  }

  // Convencion angular UNICA en ambos brazos y en todos los 84 cuadros (0° = arriba, +-180° = abajo)
  const ejeAntDerVert = normAng180_(180 + angBaseAntDer + rBD + rAD);
  const ejeAntIzqVert = normAng180_(180 + angBaseAntIzq + rBI + rAI);
  const flexMunDerDeg = normAng180_(rMD - ejeAntDerVert);
  const flexMunIzqDeg = normAng180_(rMI - ejeAntIzqVert);

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    convencionAngularUnica: 'vertical_arriba_0_grados_en_ambos_brazos',
    frameIdx: f,
    fps: fps,
    totalFrames: totalFrames,
    t: Number(t.toFixed(4)),
    duracionTotalSeg: Number((totalFrames / fps).toFixed(4)),
    gesto: gestoDer,
    gestoDer: gestoDer,
    gestoIzq: gestoIzq,
    manoIzqAlzada: manoIzqAlzada,
    fase: fase,
    hitStopActivo: hitStop,
    canales: {
      rotBrazo: Number(rBD.toFixed(2)),
      rotAntebrazo: Number(rAD.toFixed(2)),
      rotManoMundo: Number(rMD.toFixed(2)),
      rotMano: Number(rMD.toFixed(2)),
      ejeAntebrazoVerticalDeg: Number(ejeAntDerVert.toFixed(2)),
      flexionMunecaRelativaDeg: Number(flexMunDerDeg.toFixed(2)),
      scaleManoX: Number(scXD.toFixed(3)),
      scaleManoY: Number(scYD.toFixed(3)),
      rotBrazoTras: Number(rBI.toFixed(2)),
      rotAntebrazoTras: Number(rAI.toFixed(2)),
      rotManoTrasMundo: Number(rMI.toFixed(2)),
      ejeAntebrazoTrasVerticalDeg: Number(ejeAntIzqVert.toFixed(2)),
      flexionMunecaTrasRelativaDeg: Number(flexMunIzqDeg.toFixed(2)),
      rotCuerpo: Number(rotCuerpo.toFixed(2)),
      rotCab: Number(rotCab.toFixed(2)),
      offsetY: Number(offsetY.toFixed(2))
    },
    brazoDer: {
      ladoBrazo: 'derecho',
      gesto: gestoDer,
      categoriaGesto: esGestoPunoCerrado_({ id: gestoDer }) ? 'puno_cerrado' : 'mano_abierta',
      rotBrazo: Number(rBD.toFixed(2)),
      rotAntebrazo: Number(rAD.toFixed(2)),
      rotManoMundo: Number(rMD.toFixed(2)),
      ejeAntebrazoVerticalDeg: Number(ejeAntDerVert.toFixed(2)),
      flexionMunecaRelativaDeg: Number(flexMunDerDeg.toFixed(2)),
      scaleManoX: Number(scXD.toFixed(3)),
      scaleManoY: Number(scYD.toFixed(3))
    },
    brazoIzq: {
      ladoBrazo: 'izquierdo',
      gesto: gestoIzq,
      categoriaGesto: esGestoPunoCerrado_({ id: gestoIzq }) ? 'puno_cerrado' : 'mano_abierta',
      alzada: manoIzqAlzada,
      rotBrazo: Number(rBI.toFixed(2)),
      rotAntebrazo: Number(rAI.toFixed(2)),
      rotManoMundo: Number(rMI.toFixed(2)),
      ejeAntebrazoVerticalDeg: Number(ejeAntIzqVert.toFixed(2)),
      flexionMunecaRelativaDeg: Number(flexMunIzqDeg.toFixed(2)),
      scaleManoX: Number(scXI.toFixed(3)),
      scaleManoY: Number(scYI.toFixed(3))
    },
    cuerpo: {
      rotCuerpo: Number(rotCuerpo.toFixed(2)),
      rotCab: Number(rotCab.toFixed(2)),
      offsetY: Number(offsetY.toFixed(2))
    },
    expresion: expresion
  };
}

/**
 * Audita despeje geometrico de rostro/hocico para cualquier personaje bipedo
 * (evita que la mano derecha o izquierda tape la boca, nariz u ojos).
 */
export function auditarDespejeCaraBimanualPiro(rigGeomOpt, opts) {
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, opts || {});
  const g = rigGeomOpt || {};
  const shDer = g.hombroDer || { x: 440, y: 560 };
  const shIzq = g.hombroIzq || { x: 545, y: 555 };
  const L1D = Number(g.L1Der) || 155;
  const L2D = Number(g.L2Der) || 145;
  const L1I = Number(g.L1Izq) || 150;
  const L2I = Number(g.L2Izq) || 140;
  const radioMano = Number(g.radioManoPx) || 38;
  const offsetCentroMano = Number(g.offsetCentroManoPx) || 52;
  const cajaRostro = g.cajaRostro || { xMin: 430, xMax: 630, yMin: 210, yMax: 445 };

  let cuadrosInvasionDer = 0;
  let cuadrosInvasionIzq = 0;
  let minDespejeDerPx = Infinity;
  let minDespejeIzqPx = Infinity;

  for (let f = 0; f < 84; f++) {
    const cur = evaluarCoreografiaManosExpresivasPiro(f / 24, { frameIdx: f });

    // Brazo derecho (alzado toda la coreografia)
    const a1 = ((90 + cur.brazoDer.rotBrazo) * Math.PI) / 180;
    const a2 = ((90 + cur.brazoDer.rotBrazo + cur.brazoDer.rotAntebrazo) * Math.PI) / 180;
    const wxD = shDer.x + L1D * Math.cos(a1) + L2D * Math.cos(a2);
    const wyD = shDer.y + L1D * Math.sin(a1) + L2D * Math.sin(a2);
    const rmD = (cur.brazoDer.rotManoMundo * Math.PI) / 180;
    const hxD = wxD + offsetCentroMano * Math.sin(rmD);
    const hyD = wyD - offsetCentroMano * Math.cos(rmD);
    // Distancia libre al borde mas cercano de la caja del rostro
    const gapDerX = Math.max(cajaRostro.xMin - (hxD + radioMano), (hxD - radioMano) - cajaRostro.xMax);
    const enBandaYDer = (hyD + radioMano >= cajaRostro.yMin) && (hyD - radioMano <= cajaRostro.yMax);
    if (enBandaYDer) {
      if (gapDerX < minDespejeDerPx) minDespejeDerPx = gapDerX;
      if (gapDerX < lim.minDespejeRostroPx) cuadrosInvasionDer++;
    }

    // Brazo izquierdo cuando esta alzado
    if (cur.brazoIzq.alzada) {
      const b1 = ((90 + cur.brazoIzq.rotBrazo) * Math.PI) / 180;
      const b2 = ((90 + cur.brazoIzq.rotBrazo + cur.brazoIzq.rotAntebrazo) * Math.PI) / 180;
      const wxI = shIzq.x + L1I * Math.cos(b1) + L2I * Math.cos(b2);
      const wyI = shIzq.y + L1I * Math.sin(b1) + L2I * Math.sin(b2);
      const rmI = (cur.brazoIzq.rotManoMundo * Math.PI) / 180;
      const hxI = wxI + offsetCentroMano * Math.sin(rmI);
      const hyI = wyI - offsetCentroMano * Math.cos(rmI);
      const gapIzqX = Math.max(cajaRostro.xMin - (hxI + radioMano), (hxI - radioMano) - cajaRostro.xMax);
      const enBandaYIzq = (hyI + radioMano >= cajaRostro.yMin) && (hyI - radioMano <= cajaRostro.yMax);
      if (enBandaYIzq) {
        if (gapIzqX < minDespejeIzqPx) minDespejeIzqPx = gapIzqX;
        if (gapIzqX < lim.minDespejeRostroPx) cuadrosInvasionIzq++;
      }
    }
  }

  const ok = cuadrosInvasionDer === 0 && cuadrosInvasionIzq === 0;
  return {
    ok: ok,
    cuadrosInvasionDer: cuadrosInvasionDer,
    cuadrosInvasionIzq: cuadrosInvasionIzq,
    minDespejeDerPx: Number.isFinite(minDespejeDerPx) ? Number(minDespejeDerPx.toFixed(1)) : null,
    minDespejeIzqPx: Number.isFinite(minDespejeIzqPx) ? Number(minDespejeIzqPx.toFixed(1)) : null,
    motivosFallo: ok ? [] : ['MANO_TAPA_ROSTRO_O_BOCA (der=' + cuadrosInvasionDer + 'f, izq=' + cuadrosInvasionIzq + 'f)']
  };
}

/**
 * Audita los 84 cuadros de la coreografia bimanual exigiendo:
 *   - 4f exactos por anticipacion, 2f exactos por hit-stop
 *   - 0 latigazos de muneca EN AMBOS BRAZOS (<= 18°/cuadro, sin saltos de 36° ni 168°)
 *   - 0 salto post hit-stop EN AMBOS BRAZOS (<= 6°)
 *   - Alineacion manga-muneca real EN AMBOS BRAZOS (|flexion| <= 24° en los 84 cuadros)
 *   - Brazo izquierdo realmente vivo (rango >= 30°)
 *   - Despeje completo de cara/hocico (`auditarDespejeCaraBimanualPiro() === ok`)
 *   - Dedo medio y doble rock erguidos en pantalla (<= 16° desde vertical)
 */
export function auditarCoreografiaManosPiro(opts) {
  const o = opts || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, o);
  const frames = [];
  let maxDeltaDer = 0, maxDeltaIzq = 0;
  let maxDeltaPostHsDer = 0, maxDeltaPostHsIzq = 0;
  let maxFlexDer = 0, maxFlexIzq = 0;
  let maxTiltDedo = 0, maxTiltRockDer = 0, maxTiltRockIzq = 0;
  let minBI = Infinity, maxBI = -Infinity, minAI = Infinity, maxAI = -Infinity;
  let countAnt1 = 0, countAnt2 = 0, countHs1 = 0, countHs2 = 0;

  for (let f = 0; f < 84; f++) {
    const cur = evaluarCoreografiaManosExpresivasPiro(f / 24, { frameIdx: f });
    frames.push(cur);
    if (cur.fase === 'anticipa_dedo_medio') countAnt1++;
    if (cur.fase === 'anticipa_rock') countAnt2++;
    if (cur.fase === 'hit_stop_dedo_medio') countHs1++;
    if (cur.fase === 'hit_stop_rock') countHs2++;

    maxFlexDer = Math.max(maxFlexDer, Math.abs(cur.brazoDer.flexionMunecaRelativaDeg));
    maxFlexIzq = Math.max(maxFlexIzq, Math.abs(cur.brazoIzq.flexionMunecaRelativaDeg));
    if (cur.brazoDer.gesto === 'dedo_medio') maxTiltDedo = Math.max(maxTiltDedo, Math.abs(cur.brazoDer.rotManoMundo));
    if (cur.brazoDer.gesto === 'rock_cuernos') maxTiltRockDer = Math.max(maxTiltRockDer, Math.abs(cur.brazoDer.rotManoMundo));
    if (cur.brazoIzq.alzada && cur.brazoIzq.gesto === 'rock_cuernos') {
      maxTiltRockIzq = Math.max(maxTiltRockIzq, Math.abs(cur.brazoIzq.rotManoMundo));
    }

    minBI = Math.min(minBI, cur.brazoIzq.rotBrazo);
    maxBI = Math.max(maxBI, cur.brazoIzq.rotBrazo);
    minAI = Math.min(minAI, cur.brazoIzq.rotAntebrazo);
    maxAI = Math.max(maxAI, cur.brazoIzq.rotAntebrazo);

    if (f > 0) {
      const prev = frames[f - 1];
      const dmD = Math.abs(normAng180_(cur.brazoDer.rotManoMundo - prev.brazoDer.rotManoMundo));
      const dmI = Math.abs(normAng180_(cur.brazoIzq.rotManoMundo - prev.brazoIzq.rotManoMundo));
      if (dmD > maxDeltaDer) maxDeltaDer = dmD;
      if (dmI > maxDeltaIzq) maxDeltaIzq = dmI;
      if (prev.hitStopActivo && !cur.hitStopActivo) {
        if (dmD > maxDeltaPostHsDer) maxDeltaPostHsDer = dmD;
        if (dmI > maxDeltaPostHsIzq) maxDeltaPostHsIzq = dmI;
      }
    }
  }

  const despejeCara = auditarDespejeCaraBimanualPiro(o.rigGeometria, lim);
  const rangoBrazoIzq = (maxBI - minBI) + (maxAI - minAI);
  const motivos = [];
  if (countAnt1 !== 4) motivos.push('ANTICIPA_DEDO_NO_4F (' + countAnt1 + ')');
  if (countAnt2 !== 4) motivos.push('ANTICIPA_ROCK_NO_4F (' + countAnt2 + ')');
  if (countHs1 !== 2) motivos.push('HITSTOP_DEDO_NO_2F (' + countHs1 + ')');
  if (countHs2 !== 2) motivos.push('HITSTOP_ROCK_NO_2F (' + countHs2 + ')');
  if (maxDeltaDer > lim.maxDeltaMunecaPorCuadroDeg) motivos.push('LATIGAZO_MUNECA_DER (' + maxDeltaDer.toFixed(2) + '°)');
  if (maxDeltaIzq > lim.maxDeltaMunecaPorCuadroDeg) motivos.push('LATIGAZO_MUNECA_IZQ (' + maxDeltaIzq.toFixed(2) + '°)');
  if (maxDeltaPostHsDer > lim.maxDeltaPostHitStopDeg) motivos.push('SALTO_POST_HITSTOP_DER (' + maxDeltaPostHsDer.toFixed(2) + '°)');
  if (maxDeltaPostHsIzq > lim.maxDeltaPostHitStopDeg) motivos.push('SALTO_POST_HITSTOP_IZQ (' + maxDeltaPostHsIzq.toFixed(2) + '°)');
  if (maxFlexDer > lim.maxFlexionMunecaVsAntebrazoDeg) motivos.push('MUNECA_DER_QUEBRADA_CONTRA_MANGA (' + maxFlexDer.toFixed(2) + '° > ' + lim.maxFlexionMunecaVsAntebrazoDeg + '°)');
  if (maxFlexIzq > lim.maxFlexionMunecaVsAntebrazoDeg) motivos.push('MUNECA_IZQ_QUEBRADA_CONTRA_MANGA (' + maxFlexIzq.toFixed(2) + '° > ' + lim.maxFlexionMunecaVsAntebrazoDeg + '°)');
  if (rangoBrazoIzq < lim.minRangoMovimientoBrazoIzqDeg) motivos.push('BRAZO_IZQ_CONGELADO (' + rangoBrazoIzq.toFixed(1) + '° < ' + lim.minRangoMovimientoBrazoIzqDeg + '°)');
  if (maxTiltDedo > 16) motivos.push('DEDO_MEDIO_TUMBADO (' + maxTiltDedo.toFixed(2) + '°)');
  if (maxTiltRockDer > 16 || maxTiltRockIzq > 16) motivos.push('ROCK_TUMBADO (' + Math.max(maxTiltRockDer, maxTiltRockIzq).toFixed(2) + '°)');
  if (!despejeCara.ok) motivos.push.apply(motivos, despejeCara.motivosFallo);

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    ok: motivos.length === 0,
    totalCuadros: 84,
    cuadrosAnticipaDedo: countAnt1,
    cuadrosAnticipaRock: countAnt2,
    cuadrosHitStopDedo: countHs1,
    cuadrosHitStopRock: countHs2,
    maxDeltaMunecaPorCuadroDerDeg: Number(maxDeltaDer.toFixed(2)),
    maxDeltaMunecaPorCuadroIzqDeg: Number(maxDeltaIzq.toFixed(2)),
    maxDeltaMunecaPorCuadroDeg: Number(Math.max(maxDeltaDer, maxDeltaIzq).toFixed(2)),
    maxDeltaPostHitStopDerDeg: Number(maxDeltaPostHsDer.toFixed(2)),
    maxDeltaPostHitStopIzqDeg: Number(maxDeltaPostHsIzq.toFixed(2)),
    maxDeltaPostHitStopDeg: Number(Math.max(maxDeltaPostHsDer, maxDeltaPostHsIzq).toFixed(2)),
    maxFlexionMunecaVsAntebrazoDerDeg: Number(maxFlexDer.toFixed(2)),
    maxFlexionMunecaVsAntebrazoIzqDeg: Number(maxFlexIzq.toFixed(2)),
    rangoMovimientoBrazoIzqDeg: Number(rangoBrazoIzq.toFixed(2)),
    brazoIzqActivo: rangoBrazoIzq >= lim.minRangoMovimientoBrazoIzqDeg,
    despejeCara: despejeCara,
    maxInclinacionMundoDedoDeg: Number(maxTiltDedo.toFixed(2)),
    maxInclinacionMundoRockDerDeg: Number(maxTiltRockDer.toFixed(2)),
    maxInclinacionMundoRockIzqDeg: Number(maxTiltRockIzq.toFixed(2)),
    motivosFallo: motivos
  };
}

/**
 * Compone una mano expresiva (derecha o izquierda) anclada 1:1 al puno de la
 * manga con solape interno (`solapeMangaPx`, defecto 8 px), auto-espejo opcional
 * para mano izquierda (`autoEspejarManoOpuesta: true`) y auditoria de muneca
 * quebrada contra el eje del antebrazo.
 */
/**
 * Calcula el solape objetivo muneca-dentro-de-manga de forma proporcional al
 * ancho real del puno de manga del personaje (sin parches por nombre):
 *   - 36 px -> 8 px (minimo base)
 *   - 46 px -> 10 px
 *   - 58 px -> 13 px
 */
export function calcularSolapeMangaObjetivoPiro(anchoPunoMangaPx, opts) {
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, opts || {});
  const ancho = Number(anchoPunoMangaPx);
  const baseDef = Number.isFinite(Number(lim.solapeMangaDefectoPx)) ? Number(lim.solapeMangaDefectoPx) : 8.0;
  if (!Number.isFinite(ancho) || ancho <= 0) return baseDef;
  const ratio = Number.isFinite(Number(lim.ratioSolapeMangaDefecto)) ? Number(lim.ratioSolapeMangaDefecto) : 0.22;
  const topeMax = Number.isFinite(Number(lim.solapeMangaMaxDefectoPx)) ? Number(lim.solapeMangaMaxDefectoPx) : 24.0;
  return clamp_(Math.round(ancho * ratio), baseDef, topeMax);
}

export function componerManoExpresivaPiro(targetCtx, gestoSprite, poseMuneca, opts) {
  const sp = gestoSprite || {};
  const p = poseMuneca || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, opts || {});

  const img = sp.canvas || sp.imagen || null;
  if (!img) throw new Error('MANO_EXPRESIVA_INVALIDA: falta gestoSprite.canvas o imagen.');
  const w = Number(sp.width) || img.naturalWidth || img.width;
  const h = Number(sp.height) || img.naturalHeight || img.height;
  const anc = sp.ancla || { x: w * 0.5, y: h * 0.88 };
  const anchoAnclaPx = Number(sp.anchoAnclaPx) || 0;
  const altoUtilPx = Number(sp.altoUtilPx) || h;
  const ladoAncla = String(sp.ladoAncla || 'abajo');

  const anchoPunoMangaPx = Number(p.anchoPunoMangaPx) || 0;
  const altoCabezaPx = Number(p.altoCabezaPx) || 0;
  const solapeObjetivoProp = calcularSolapeMangaObjetivoPiro(anchoPunoMangaPx, lim);
  const tieneSolapeExplicito = (p.solapeMangaPx !== undefined && p.solapeMangaPx !== null && p.solapeMangaPx !== '' && Number.isFinite(Number(p.solapeMangaPx)));
  const solapeMangaPx = tieneSolapeExplicito ? Number(p.solapeMangaPx) : solapeObjetivoProp;
  const solapeProporcionalAplicado = !tieneSolapeExplicito && anchoPunoMangaPx > 0;
  const scAuto = (anchoPunoMangaPx > 0 && anchoAnclaPx > 0 && p.autoEscalarPorPuno !== false)
    ? (anchoPunoMangaPx / anchoAnclaPx)
    : (Number(p.scale) || 1);

  const scX = scAuto * (Number(p.scaleManoX) || 1);
  const scY = scAuto * (Number(p.scaleManoY) || 1);
  const posX = Number(p.x) || 0;
  const posY = Number(p.y) || 0;
  const rotDeg = Number.isFinite(Number(p.rotMundoDeg)) ? Number(p.rotMundoDeg) : (Number(p.rotMunecaDeg) || 0);
  const rotRad = (rotDeg * Math.PI) / 180;

  // Resolucion limpia de lateralidad: si el sprite es de la mano opuesta y
  // `autoEspejarManoOpuesta === true`, espeja localmente en X para obtener
  // anatomia exacta de mano opuesta (pulgar medial correcto).
  let espejarLocalX = Boolean(p.flipX);
  let autoEspejadoAplicado = false;
  const motivos = [];
  if (p.ladoBrazoEsperado && sp.ladoBrazo && String(p.ladoBrazoEsperado) !== String(sp.ladoBrazo)) {
    if (p.autoEspejarManoOpuesta === true) {
      espejarLocalX = !espejarLocalX;
      autoEspejadoAplicado = true;
    } else {
      motivos.push('LATERALIDAD_INVERTIDA: brazo=' + p.ladoBrazoEsperado + ' vs sprite=' + sp.ladoBrazo);
    }
  }

  let flexionContraAntebrazoDeg = null;
  if (Number.isFinite(Number(p.ejeAntebrazoVerticalDeg))) {
    flexionContraAntebrazoDeg = Math.abs(normAng180_(rotDeg - Number(p.ejeAntebrazoVerticalDeg)));
    if (flexionContraAntebrazoDeg > lim.maxFlexionMunecaVsAntebrazoDeg) {
      motivos.push('MUNECA_QUEBRADA_CONTRA_MANGA (' + flexionContraAntebrazoDeg.toFixed(1) + '° > ' + lim.maxFlexionMunecaVsAntebrazoDeg + '°)');
    }
  }

  let tuckX = 0, tuckY = 0;
  if (ladoAncla === 'izquierda') tuckX = -solapeMangaPx;
  else if (ladoAncla === 'derecha') tuckX = solapeMangaPx;
  else if (ladoAncla === 'abajo') tuckY = solapeMangaPx;
  else tuckY = -solapeMangaPx;

  const anchoMunRender = anchoAnclaPx * scAuto;
  const altoManoRender = altoUtilPx * scAuto;
  let desvioPunoPct = null, ratioManoCabeza = null;

  if (anchoPunoMangaPx > 0 && anchoAnclaPx > 0) {
    desvioPunoPct = (Math.abs(anchoMunRender - anchoPunoMangaPx) * 100) / anchoPunoMangaPx;
    if (desvioPunoPct > lim.toleranciaDesvioPunoPct) {
      motivos.push('DESVIO_PUNO_MANGA (' + desvioPunoPct.toFixed(2) + '% > ' + lim.toleranciaDesvioPunoPct + '%)');
    }
  }
  const esPunoCerrado = esGestoPunoCerrado_(sp, p);
  const ratioMinAplicado = esPunoCerrado ? lim.ratioAltoPunoCabezaMin : lim.ratioAltoManoCabezaMin;
  const ratioMaxAplicado = esPunoCerrado ? lim.ratioAltoPunoCabezaMax : lim.ratioAltoManoCabezaMax;
  if (altoCabezaPx > 0) {
    ratioManoCabeza = altoManoRender / altoCabezaPx;
    if (ratioManoCabeza < ratioMinAplicado || ratioManoCabeza > ratioMaxAplicado) {
      motivos.push(
        'RATIO_MANO_CABEZA_FUERA_RANGO (' + ratioManoCabeza.toFixed(3) + 'x; rango ' +
        (esPunoCerrado ? 'puno_cerrado ' : 'mano_abierta ') + ratioMinAplicado + 'x-' + ratioMaxAplicado + 'x)'
      );
    }
  }
  if (solapeMangaPx < lim.solapeMangaMinPx) {
    motivos.push('SOLAPE_MUNECA_MANGA_INSUFICIENTE (' + solapeMangaPx + ' px < ' + lim.solapeMangaMinPx + ' px)');
  }

  const ok = motivos.length === 0;
  if (targetCtx && (ok || p.bloquearSiFalla !== true)) {
    targetCtx.save();
    targetCtx.translate(posX, posY);
    targetCtx.rotate(rotRad);
    targetCtx.translate(tuckX, tuckY);
    targetCtx.scale(espejarLocalX ? -scX : scX, scY);
    targetCtx.drawImage(img, -anc.x, -anc.y, w, h);
    targetCtx.restore();
  }

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    ok: ok,
    gesto: sp.id || 'gesto',
    autoEspejadoAplicado: autoEspejadoAplicado,
    escalaAplicada: Number(scAuto.toFixed(4)),
    solapeMangaPx: solapeMangaPx,
    solapeMangaObjetivoPx: solapeObjetivoProp,
    solapeProporcionalAplicado: solapeProporcionalAplicado,
    rotAplicadaDeg: Number(rotDeg.toFixed(2)),
    auditoria: {
      ok: ok,
      anchoMunecaRenderPx: Number(anchoMunRender.toFixed(1)),
      desvioPunoPct: desvioPunoPct !== null ? Number(desvioPunoPct.toFixed(2)) : null,
      altoManoRenderPx: Number(altoManoRender.toFixed(1)),
      categoriaGesto: esPunoCerrado ? 'puno_cerrado' : 'mano_abierta',
      rangoRatioAplicado: [ratioMinAplicado, ratioMaxAplicado],
      ratioManoCabeza: ratioManoCabeza !== null ? Number(ratioManoCabeza.toFixed(3)) : null,
      flexionContraAntebrazoDeg: flexionContraAntebrazoDeg !== null ? Number(flexionContraAntebrazoDeg.toFixed(2)) : null,
      motivosFallo: motivos
    }
  };
}

/**
 * Compone la pareja MANO + MANGA garantizando en PIXELES REALES:
 *   1. Orden de capas inmutable: la mano se dibuja PRIMERO y la manga/antebrazo
 *      se dibuja ENCIMA de la base de la muneca (`ordenCapas: 'manga_sobre_muneca'`),
 *      evitando el efecto de mano recortada pegada por encima o fuera del puno.
 *   2. Auditoria real sobre pixeles en la vecindad de la muneca (`box = +-radio`):
 *      - Cuenta `pixelesSolapeReal` donde ambos sprites (mano y manga) tienen alfa > 128.
 *      - Mide si existe un corte transparente (`huecoTransparenteEntreMangaYMuneca`)
 *        en el eje de entrada entre el centro de la muneca y el borde del puno.
 *      - Bloquea con `MANO_DESPEGADA_DE_MANGA` o `SOLAPE_PIXEL_MANGA_INSUFICIENTE`
 *        cuando la mano queda visualmente fuera de la manga aunque el parametro
 *        nominal `solapeMangaPx` diga 8 px.
 */
export function componerManoConMangaPiro(targetCtx, gestoSprite, poseMuneca, mangaCfg, opts) {
  const m = mangaCfg || {};
  const p = poseMuneca || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, opts || {});
  const dibujarMangaFn = typeof m.dibujarManga === 'function' ? m.dibujarManga : null;
  const imgManga = m.canvas || m.imagen || null;

  if (!dibujarMangaFn && !imgManga) {
    throw new Error('MANGA_REQUERIDA: pasa mangaCfg.dibujarManga(ctx) o mangaCfg.canvas.');
  }

  // 1. Evaluar geometria nominal de la mano sin pintar aun sobre targetCtx
  const resManoNom = componerManoExpresivaPiro(null, gestoSprite, p, lim);
  const motivos = resManoNom.auditoria.motivosFallo.slice();

  // 2. Auditar solape REAL en pixeles en una ventana local centrada en (posX, posY)
  const posX = Number(p.x) || 0;
  const posY = Number(p.y) || 0;
  const anchoPuno = Math.max(24, Number(p.anchoPunoMangaPx) || Number(resManoNom.auditoria.anchoMunecaRenderPx) || 48);
  const radioWin = Math.max(48, Math.round(anchoPuno * 1.4));
  const winW = radioWin * 2;
  const winH = radioWin * 2;
  const offX = Math.round(posX - radioWin);
  const offY = Math.round(posY - radioWin);

  const cMano = crearCanvas2D_(winW, winH);
  const ctxMano = cMano.getContext('2d', { willReadFrequently: true });
  ctxMano.save();
  ctxMano.translate(-offX, -offY);
  componerManoExpresivaPiro(ctxMano, gestoSprite, Object.assign({}, p, { bloquearSiFalla: false }), lim);
  ctxMano.restore();

  const cManga = crearCanvas2D_(winW, winH);
  const ctxManga = cManga.getContext('2d', { willReadFrequently: true });
  ctxManga.save();
  ctxManga.translate(-offX, -offY);
  if (dibujarMangaFn) {
    dibujarMangaFn(ctxManga);
  } else {
    ctxManga.drawImage(imgManga, Number(m.dx) || 0, Number(m.dy) || 0);
  }
  ctxManga.restore();

  const dMano = ctxMano.getImageData(0, 0, winW, winH).data;
  const dManga = ctxManga.getImageData(0, 0, winW, winH).data;

  let pixelesMano = 0, pixelesManga = 0, pixelesSolapeReal = 0;
  let minSolX = winW, maxSolX = -1, minSolY = winH, maxSolY = -1;
  for (let y = 0; y < winH; y++) {
    for (let x = 0; x < winW; x++) {
      const aM = dMano[(y * winW + x) * 4 + 3] > 128;
      const aS = dManga[(y * winW + x) * 4 + 3] > 128;
      if (aM) pixelesMano++;
      if (aS) pixelesManga++;
      if (aM && aS) {
        pixelesSolapeReal++;
        if (x < minSolX) minSolX = x;
        if (x > maxSolX) maxSolX = x;
        if (y < minSolY) minSolY = y;
        if (y > maxSolY) maxSolY = y;
      }
    }
  }

  // Verificar continuidad en el centro de la muneca (cx, cy = radioWin, radioWin)
  const cx = Math.round(posX - offX);
  const cy = Math.round(posY - offY);
  let centroCubiertoPorManga = false;
  let centroCubiertoPorMano = false;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const px = clamp_(cx + dx, 0, winW - 1);
      const py = clamp_(cy + dy, 0, winH - 1);
      if (dManga[(py * winW + px) * 4 + 3] > 128) centroCubiertoPorManga = true;
      if (dMano[(py * winW + px) * 4 + 3] > 128) centroCubiertoPorMano = true;
    }
  }

  const anchoSolapePx = maxSolX >= minSolX ? (maxSolX - minSolX + 1) : 0;
  const altoSolapePx = maxSolY >= minSolY ? (maxSolY - minSolY + 1) : 0;
  const profundidadSolapeRealPx = Math.min(anchoSolapePx, altoSolapePx);
  const minPixSolape = Math.max(lim.minPixelesSolapeRealManga || 48, Math.round(anchoPuno * 2.0));

  // 2B. Auditoria de CENTRADO LATERAL REAL muneca vs. abertura del puno (v1.4.2):
  //     Invariante a rotacion del antebrazo, flipX y ladoAncla ('arriba'/'abajo'/'izquierda'/'derecha').
  //     Mide la diferencia lateral entre el centro real de la abertura del puno
  //     y el centro real de la muneca dentro de la banda de empalme.
  const spObj = gestoSprite || {};
  const ladoAnclaEsp = String(spObj.ladoAncla || 'abajo');
  const angEjeRad = ((Number.isFinite(Number(p.ejeAntebrazoVerticalDeg)) ? Number(p.ejeAntebrazoVerticalDeg) : resManoNom.rotAplicadaDeg) * Math.PI) / 180;
  const cosA = Math.cos(angEjeRad);
  const sinA = Math.sin(angEjeRad);
  const esAnclaHor = (ladoAnclaEsp === 'izquierda' || ladoAnclaEsp === 'derecha');
  // Vector unitario lateral (a traves de la boca del puno) y longitudinal (a lo largo del antebrazo)
  const uLatX = esAnclaHor ? -sinA : cosA;
  const uLatY = esAnclaHor ? cosA : sinA;
  const uLongX = esAnclaHor ? cosA : -sinA;
  const uLongY = esAnclaHor ? sinA : cosA;

  // Determinar banda longitudinal exacta donde ocurre el solape (o +-solape alrededor del pivote)
  let minSLong = Infinity, maxSLong = -Infinity;
  if (pixelesSolapeReal > 0) {
    for (let y = minSolY; y <= maxSolY; y++) {
      for (let x = minSolX; x <= maxSolX; x++) {
        const idx4 = (y * winW + x) * 4 + 3;
        if (dMano[idx4] > 128 && dManga[idx4] > 128) {
          const sL = (x - cx) * uLongX + (y - cy) * uLongY;
          if (sL < minSLong) minSLong = sL;
          if (sL > maxSLong) maxSLong = sL;
        }
      }
    }
  }
  const limBandMin = Number.isFinite(minSLong) ? (minSLong - 1.5) : -(resManoNom.solapeMangaPx + 2);
  const limBandMax = Number.isFinite(maxSLong) ? (maxSLong + 1.5) : (resManoNom.solapeMangaPx + 2);
  const limLatMax = anchoPuno * 1.5;

  let minLatManga = Infinity, maxLatManga = -Infinity;
  let minLatMano = Infinity, maxLatMano = -Infinity;
  let cntLatManga = 0, cntLatMano = 0;

  for (let y = 0; y < winH; y++) {
    for (let x = 0; x < winW; x++) {
      const dx = x - cx, dy = y - cy;
      const sL = dx * uLongX + dy * uLongY;
      if (sL < limBandMin || sL > limBandMax) continue;
      const sLat = dx * uLatX + dy * uLatY;
      if (Math.abs(sLat) > limLatMax) continue;
      const idx4 = (y * winW + x) * 4 + 3;
      if (dManga[idx4] > 128) {
        if (sLat < minLatManga) minLatManga = sLat;
        if (sLat > maxLatManga) maxLatManga = sLat;
        cntLatManga++;
      }
      if (dMano[idx4] > 128) {
        if (sLat < minLatMano) minLatMano = sLat;
        if (sLat > maxLatMano) maxLatMano = sLat;
        cntLatMano++;
      }
    }
  }

  let desvioCentroMunecaVsPunoPx = null;
  let desvioCentroConSignoPx = null;
  let anchoAberturaPunoRealPx = null;
  let anchoMunecaBandaRealPx = null;
  let limiteDesvioCentroAplicadoPx = null;
  let correccionCentradoMundoPx = null;

  if (cntLatManga > 0 && cntLatMano > 0 && maxLatManga >= minLatManga && maxLatMano >= minLatMano) {
    const cManga = (minLatManga + maxLatManga) * 0.5;
    const cMano = (minLatMano + maxLatMano) * 0.5;
    anchoAberturaPunoRealPx = (maxLatManga - minLatManga) + 1;
    anchoMunecaBandaRealPx = (maxLatMano - minLatMano) + 1;
    desvioCentroConSignoPx = cMano - cManga;
    desvioCentroMunecaVsPunoPx = Math.abs(desvioCentroConSignoPx);

    const limPxBase = Number.isFinite(Number(lim.maxDesvioCentroMunecaVsPunoPx)) ? Number(lim.maxDesvioCentroMunecaVsPunoPx) : 6.0;
    const limRatio = Number.isFinite(Number(lim.maxDesvioCentroMunecaVsPunoRatio)) ? Number(lim.maxDesvioCentroMunecaVsPunoRatio) : 0.14;
    limiteDesvioCentroAplicadoPx = clamp_(Math.min(limPxBase, anchoAberturaPunoRealPx * limRatio), 4.0, Math.max(4.0, limPxBase));
    // Vector sugerido en coordenadas de rig para llevar la muneca al centro exacto de la abertura
    const corrLat = cManga - cMano;
    correccionCentradoMundoPx = {
      dx: Number((corrLat * uLatX).toFixed(2)),
      dy: Number((corrLat * uLatY).toFixed(2))
    };
  }

  if (pixelesSolapeReal === 0 || !centroCubiertoPorManga || !centroCubiertoPorMano) {
    motivos.push(
      'MANO_DESPEGADA_DE_MANGA (solapePx=' + pixelesSolapeReal +
      ', centroEnManga=' + centroCubiertoPorManga + ', centroEnMano=' + centroCubiertoPorMano + ')'
    );
  } else if (pixelesSolapeReal < minPixSolape || profundidadSolapeRealPx < Math.min(4, lim.solapeMangaMinPx * 0.6)) {
    motivos.push(
      'SOLAPE_PIXEL_MANGA_INSUFICIENTE (' + pixelesSolapeReal + ' px < ' + minPixSolape +
      ' px; profundidad=' + profundidadSolapeRealPx + ' px)'
    );
  }

  if (desvioCentroMunecaVsPunoPx !== null && limiteDesvioCentroAplicadoPx !== null && desvioCentroMunecaVsPunoPx > limiteDesvioCentroAplicadoPx) {
    motivos.push(
      'MUNECA_DESCENTRADA_RESPECTO_PUNO (' + desvioCentroMunecaVsPunoPx.toFixed(2) + ' px > ' +
      limiteDesvioCentroAplicadoPx.toFixed(2) + ' px; abertura=' + anchoAberturaPunoRealPx.toFixed(1) + ' px)'
    );
  }

  const ok = motivos.length === 0;

  // 3. Pintar en el orden correcto inmutable: MANO debajo -> MANGA encima
  if (targetCtx && (ok || p.bloquearSiFalla !== true)) {
    componerManoExpresivaPiro(targetCtx, gestoSprite, Object.assign({}, p, { bloquearSiFalla: false }), lim);
    targetCtx.save();
    if (dibujarMangaFn) {
      dibujarMangaFn(targetCtx);
    } else {
      targetCtx.drawImage(imgManga, Number(m.dx) || 0, Number(m.dy) || 0);
    }
    targetCtx.restore();
  }

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    ok: ok,
    ordenCapas: 'manga_sobre_muneca',
    gesto: resManoNom.gesto,
    escalaAplicada: resManoNom.escalaAplicada,
    solapeMangaPx: resManoNom.solapeMangaPx,
    solapeMangaObjetivoPx: resManoNom.solapeMangaObjetivoPx,
    solapeProporcionalAplicado: resManoNom.solapeProporcionalAplicado,
    auditoria: Object.assign({}, resManoNom.auditoria, {
      ok: ok,
      pixelesSolapeReal: pixelesSolapeReal,
      profundidadSolapeRealPx: profundidadSolapeRealPx,
      centroCubiertoPorManga: centroCubiertoPorManga,
      centroCubiertoPorMano: centroCubiertoPorMano,
      desvioCentroMunecaVsPunoPx: desvioCentroMunecaVsPunoPx !== null ? Number(desvioCentroMunecaVsPunoPx.toFixed(2)) : null,
      desvioCentroConSignoPx: desvioCentroConSignoPx !== null ? Number(desvioCentroConSignoPx.toFixed(2)) : null,
      limiteDesvioCentroAplicadoPx: limiteDesvioCentroAplicadoPx !== null ? Number(limiteDesvioCentroAplicadoPx.toFixed(2)) : null,
      anchoAberturaPunoRealPx: anchoAberturaPunoRealPx !== null ? Number(anchoAberturaPunoRealPx.toFixed(1)) : null,
      anchoMunecaBandaRealPx: anchoMunecaBandaRealPx !== null ? Number(anchoMunecaBandaRealPx.toFixed(1)) : null,
      correccionCentradoMundoPx: correccionCentradoMundoPx,
      motivosFallo: motivos
    })
  };
}

/**
 * Reemplazo limpio de boca en vista 3/4 con los 2 candados extra de v1.2:
 *   1. Valida que `mascaraBorradoBoca` cubra tinta real de la sonrisa/boca base
 *      (`pixelesTintaBocaBorrados >= minPixelesTintaBocaBorrados`), rechazando
 *      mascaras colocadas en zonas vacias del hocico.
 *   2. Distingue explicitamente `estadoAplicacion`:
 *      `'cerrada_nativa' | 'visema_aplicado' | 'fallback_visema_ausente' | 'bloqueado_por_candado'`.
 */
export function componerBocaReemplazo34Piro(targetCtx, cabezaCfg, estado, opts) {
  const c = cabezaCfg || {};
  const st = estado || {};
  const lim = Object.assign({}, LIMITES_MANO_EXPRESIVA_DEF, opts || {});
  if (!c.imagenCabezaBase) throw new Error('CABEZA_34_REQUERIDA: falta cabezaCfg.imagenCabezaBase.');

  const W = Number(c.width) || c.imagenCabezaBase.naturalWidth || c.imagenCabezaBase.width;
  const H = Number(c.height) || c.imagenCabezaBase.naturalHeight || c.imagenCabezaBase.height;
  const bocaId = String(st.boca || 'cerrada');
  const bocas = c.bocas || {};
  const spBoca = bocas[bocaId] || null;
  const esCerradaNativa = (bocaId === 'cerrada' && !st.forzarReemplazoCerrada);
  const visemaAusente = Boolean(!esCerradaNativa && !spBoca);
  const usarReemplazo = Boolean(spBoca && !esCerradaNativa);
  const permitirFallbackAusente = Boolean(c.permitirFallbackAusente || st.permitirFallbackAusente);
  const inkRgb = Array.isArray(c.colorTintaRgb) ? c.colorTintaRgb : [30, 22, 18];
  const minTintaBoca = Number.isFinite(Number(c.minPixelesTintaBocaBorrados))
    ? Number(c.minPixelesTintaBocaBorrados)
    : lim.minPixelesTintaBocaBorrados;

  const baseC = crearCanvas2D_(W, H);
  const baseCtx = baseC.getContext('2d', { willReadFrequently: true });
  baseCtx.drawImage(c.imagenCabezaBase, 0, 0, W, H);
  const baseData = baseCtx.getImageData(0, 0, W, H).data;

  const workC = crearCanvas2D_(W, H);
  const wCtx = workC.getContext('2d', { willReadFrequently: true });
  wCtx.drawImage(baseC, 0, 0, W, H);

  let estadoAplicacion = esCerradaNativa ? 'cerrada_nativa' : 'visema_aplicado';
  let auditoria = {
    ok: true,
    borroBocaBaseAntesDePintar: false,
    pixelesTintaBocaBorrados: 0,
    capaSuperiorAplicada: false,
    pixelesCapaSuperiorCubiertos: 0,
    distanciaNarizBocaRatio: null,
    distanciaBocaMentonRatio: null,
    zonaFijaIntacta: true,
    invasionZonaFijaPx: 0,
    perdidaAlfaHocicoPx: 0,
    visemaSolicitadoAusente: false,
    motivosFallo: []
  };

  if (visemaAusente) {
    estadoAplicacion = 'fallback_visema_ausente';
    auditoria.visemaSolicitadoAusente = true;
    if (!permitirFallbackAusente) {
      auditoria.ok = false;
      auditoria.motivosFallo.push('VISEMA_SOLICITADO_AUSENTE: "' + bocaId + '" no existe en cabezaCfg.bocas');
    }
  } else if (usarReemplazo) {
    const zBoca = c.zonaBorradoBoca || null;
    const yLimiteFija = Number.isFinite(Number(c.yLimiteZonaFijaPx))
      ? Math.round(Number(c.yLimiteZonaFijaPx))
      : (zBoca ? Math.max(0, Math.round(zBoca.y - zBoca.ry - 6)) : Math.round(H * 0.62));

    // 1. Capa superior opcional (bigote / barba superior / alero nasal) que se
    //    repinta ENCIMA del parche de boca para permitir altura anatomica real
    //    bajo la nariz sin empujar la boca hacia la barbilla!
    let supData = null;
    let supC = null;
    if (c.mascaraCapaSuperior || c.capaSuperiorBoca) {
      supC = crearCanvas2D_(W, H);
      const sCtx = supC.getContext('2d', { willReadFrequently: true });
      if (c.capaSuperiorBoca) {
        sCtx.drawImage(c.capaSuperiorBoca, 0, 0, W, H);
      } else {
        sCtx.drawImage(baseC, 0, 0, W, H);
        sCtx.globalCompositeOperation = 'destination-in';
        sCtx.drawImage(c.mascaraCapaSuperior, 0, 0, W, H);
      }
      supData = sCtx.getImageData(0, 0, W, H).data;
    }

    // 2. Mascara de zona fija (ojos y puente nasal; excluye el alero de bigote
    //    si hay capaSuperior porque el bigote cubre limpiamente desde arriba)
    const fijaC = crearCanvas2D_(W, H);
    const fCtx = fijaC.getContext('2d', { willReadFrequently: true });
    if (c.mascaraZonaFija) fCtx.drawImage(c.mascaraZonaFija, 0, 0, W, H);
    else { fCtx.fillStyle = '#000'; fCtx.fillRect(0, 0, W, yLimiteFija); }
    if (supC) {
      fCtx.globalCompositeOperation = 'destination-out';
      fCtx.drawImage(supC, 0, 0, W, H);
    }
    const fijaData = fCtx.getImageData(0, 0, W, H).data;

    // 3. Mascara de borrado de la boca cerrada base
    const borraC = crearCanvas2D_(W, H);
    const bCtx = borraC.getContext('2d', { willReadFrequently: true });
    if (c.mascaraBorradoBoca) {
      bCtx.drawImage(c.mascaraBorradoBoca, 0, 0, W, H);
    } else if (zBoca && Number.isFinite(Number(zBoca.x))) {
      bCtx.beginPath();
      bCtx.ellipse(Number(zBoca.x), Number(zBoca.y), Number(zBoca.rx) || 34, Number(zBoca.ry) || 22, 0, 0, Math.PI * 2);
      bCtx.fillStyle = '#000';
      bCtx.fill();
    }
    bCtx.globalCompositeOperation = 'destination-out';
    bCtx.drawImage(fijaC, 0, 0, W, H);
    if (supC) bCtx.drawImage(supC, 0, 0, W, H);
    const borraData = bCtx.getImageData(0, 0, W, H).data;

    let pixBorrado = 0;
    let pixTintaBocaBorrados = 0;
    for (let i = 0; i < W * H; i++) {
      const k = i * 4;
      if (borraData[k + 3] > 128) {
        pixBorrado++;
        if (baseData[k + 3] > 200) {
          const luma = 0.299 * baseData[k] + 0.587 * baseData[k + 1] + 0.114 * baseData[k + 2];
          const dInk = Math.hypot(baseData[k] - inkRgb[0], baseData[k + 1] - inkRgb[1], baseData[k + 2] - inkRgb[2]);
          if (luma < 95 || dInk < 75) pixTintaBocaBorrados++;
        }
      }
    }

    // 4. Pintar parche de boca a su pivote anatomico real
    const patchC = crearCanvas2D_(W, H);
    const pCtx = patchC.getContext('2d', { willReadFrequently: true });
    const imgB = spBoca.canvas || spBoca.imagen || spBoca;
    const bW = Number(spBoca.width) || imgB.naturalWidth || imgB.width || W;
    const bH = Number(spBoca.height) || imgB.naturalHeight || imgB.height || H;
    const piv = c.pivoteBoca || (zBoca ? { x: Number(zBoca.x), y: Number(zBoca.y) } : { x: W * 0.62, y: H * 0.72 });
    const yCentroBocaRender = piv.y + (Number(spBoca.dy) || 0);

    if (spBoca.esLienzoCompleto) {
      pCtx.drawImage(imgB, Number(spBoca.dx) || 0, Number(spBoca.dy) || 0, W, H);
    } else {
      const anc = spBoca.ancla || { x: bW * 0.5, y: bH * 0.5 };
      const scB = Number(spBoca.scale) || 1;
      pCtx.save();
      pCtx.translate(piv.x + (Number(spBoca.dx) || 0), yCentroBocaRender);
      pCtx.scale(scB, scB);
      pCtx.drawImage(imgB, -anc.x, -anc.y, bW, bH);
      pCtx.restore();
    }
    const patchRaw = pCtx.getImageData(0, 0, W, H).data;

    let invasionPx = 0;
    let pixCapaSupCubiertos = 0;
    let minBocaY = H, maxBocaY = -1;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const idx4 = (y * W + x) * 4;
        const pOp = patchRaw[idx4 + 3] > 24;
        if (pOp) {
          if (y < minBocaY) minBocaY = y;
          if (y > maxBocaY) maxBocaY = y;
        }
        if (fijaData[idx4 + 3] > 128 && pOp) invasionPx++;
        if (supData && supData[idx4 + 3] > 128 && pOp) pixCapaSupCubiertos++;
      }
    }

    // 5. Composicion final en 3 pasos: borrar boca base -> parche boca -> capa superior (bigote/nariz) encima!
    if (pixBorrado > 0) {
      wCtx.save();
      wCtx.globalCompositeOperation = 'destination-out';
      wCtx.drawImage(borraC, 0, 0, W, H);
      wCtx.restore();
    }
    wCtx.drawImage(patchC, 0, 0, W, H);
    if (supC) {
      wCtx.drawImage(supC, 0, 0, W, H);
    }

    const finalData = wCtx.getImageData(0, 0, W, H).data;
    let maxDiffFija = 0, perdidaAlfa = 0;
    for (let i = 0; i < W * H; i++) {
      const k = i * 4;
      if (fijaData[k + 3] > 128) {
        const dM = Math.max(Math.abs(finalData[k] - baseData[k]), Math.abs(finalData[k + 1] - baseData[k + 1]),
                            Math.abs(finalData[k + 2] - baseData[k + 2]), Math.abs(finalData[k + 3] - baseData[k + 3]));
        if (dM > maxDiffFija) maxDiffFija = dM;
      }
      if (borraData[k + 3] > 128 && baseData[k + 3] > 200 && finalData[k + 3] < 240) {
        perdidaAlfa++;
      }
    }

    // 6. Candado anatomico de altura de boca respecto a base de nariz y menton
    const altoCabezaRef = Number(c.altoCabezaPx) || H;
    let distNarizRatio = null;
    let distMentonRatio = null;
    const yBocaEfectiva = (maxBocaY >= minBocaY) ? ((minBocaY + maxBocaY) * 0.5) : yCentroBocaRender;

    const motivos = [];
    if (Number.isFinite(Number(c.yBaseNarizPx)) && altoCabezaRef > 0) {
      const distNarizPx = yBocaEfectiva - Number(c.yBaseNarizPx);
      distNarizRatio = distNarizPx / altoCabezaRef;
      const maxRatioNariz = Number.isFinite(Number(c.maxDistanciaNarizBocaRatio))
        ? Number(c.maxDistanciaNarizBocaRatio)
        : lim.maxDistanciaNarizBocaRatio;
      if (distNarizRatio > maxRatioNariz) {
        motivos.push(
          'BOCA_DEMASIADO_BAJA_RESPECTO_NARIZ (' + (distNarizRatio * 100).toFixed(1) + '% > ' +
          (maxRatioNariz * 100).toFixed(1) + '% alto cabeza; usar capaSuperiorBoca para bigote en vez de bajar la boca)'
        );
      }
    }
    if (Number.isFinite(Number(c.yMentonPx)) && maxBocaY >= minBocaY && altoCabezaRef > 0) {
      const distMentonPx = Number(c.yMentonPx) - maxBocaY;
      distMentonRatio = distMentonPx / altoCabezaRef;
      const minRatioMenton = Number.isFinite(Number(c.minDistanciaBocaMentonRatio))
        ? Number(c.minDistanciaBocaMentonRatio)
        : lim.minDistanciaBocaMentonRatio;
      if (distMentonRatio < minRatioMenton) {
        motivos.push(
          'BOCA_PEGADA_AL_MENTON (' + (distMentonRatio * 100).toFixed(1) + '% < ' +
          (minRatioMenton * 100).toFixed(1) + '% alto cabeza)'
        );
      }
    }

    if (pixBorrado === 0) motivos.push('FALTA_MASCARA_BORRADO_BOCA_BASE (riesgo de doble boca)');
    else if (pixTintaBocaBorrados < minTintaBoca) {
      motivos.push('MASCARA_NO_CUBRE_BOCA_BASE (' + pixTintaBocaBorrados + ' px tinta < ' + minTintaBoca + ' px)');
    }
    if (invasionPx > 0) motivos.push('INVASION_ZONA_FIJA_OJOS_NARIZ (' + invasionPx + ' px)');
    if (maxDiffFija > 2) motivos.push('ZONA_FIJA_ALTERADA (maxDiff=' + maxDiffFija + ')');
    if (perdidaAlfa > 0) motivos.push('PERDIDA_ALFA_EN_HOCICO (' + perdidaAlfa + ' px)');

    auditoria = {
      ok: motivos.length === 0,
      borroBocaBaseAntesDePintar: pixBorrado > 0 && pixTintaBocaBorrados >= minTintaBoca,
      pixelesTintaBocaBorrados: pixTintaBocaBorrados,
      capaSuperiorAplicada: Boolean(supC),
      pixelesCapaSuperiorCubiertos: pixCapaSupCubiertos,
      distanciaNarizBocaRatio: distNarizRatio !== null ? Number(distNarizRatio.toFixed(4)) : null,
      distanciaBocaMentonRatio: distMentonRatio !== null ? Number(distMentonRatio.toFixed(4)) : null,
      zonaFijaIntacta: maxDiffFija <= 2,
      invasionZonaFijaPx: invasionPx,
      perdidaAlfaHocicoPx: perdidaAlfa,
      visemaSolicitadoAusente: false,
      motivosFallo: motivos
    };
    if (!auditoria.ok) estadoAplicacion = 'bloqueado_por_candado';
  }

  const bloqueado = Boolean(usarReemplazo && !auditoria.ok);
  const lienzoOut = (bloqueado || visemaAusente) ? baseC : workC;
  if (targetCtx) {
    targetCtx.save();
    targetCtx.translate(Number(st.x) || 0, Number(st.y) || 0);
    targetCtx.drawImage(lienzoOut, 0, 0, W, H);
    targetCtx.restore();
  }

  return {
    version: PIRO_MANOS_EXPRESIVAS_VERSION,
    ok: auditoria.ok,
    boca: bocaId,
    estadoAplicacion: estadoAplicacion,
    reemplazoAplicado: Boolean(usarReemplazo && auditoria.ok),
    destinoProtegidoPorCandado: bloqueado,
    auditoria: auditoria
  };
}
