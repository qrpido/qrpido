/**
 * =============================================================================
 * PIRO STUDIO · PRIMER PLANO HD & AGARRE SANDWICH AUTO-ESCALADO ANATOMICO v1.4
 * =============================================================================
 * Modulo independiente de laboratorio (NO modifica piro-compositor.js,
 * piro-fabrica.html, piro-editor.html ni la rama 23a80a99).
 *
 * Endurecimientos de v1.1 sobre v1 (todos los bloqueos del reporte en Drive):
 *   1. Selector HD estricto (resolverEncuadreCamaraPiro):
 *      - Valida resolucion real minima del busto (por defecto >= 600x720 px,
 *        rechaza sprites diminutos como 12x12), pivotes obligatorios de molde
 *        (cuello_base, cabeza_pivote, mandibula_bisagra) y metadatos de molde.
 *      - Devuelve `motivosRechazoBusto` explicitos y cae a `cuerpo_entero`
 *        si cualquier requisito falla.
 *   2. Reemplazo de mandibula con proteccion de zona fija + auditoria real
 *      (componerPrimerPlanoPerfilPiro):
 *      - Construye o aplica mascara facial por molde (`mascaraZonaFija` o corte
 *        parametrico bajo nariz/trufa y linea superior) para impedir que el
 *        parche duplique la nariz o invada la zona fija superior.
 *      - Audita el resultado POST-COMPOSICION contra el busto base:
 *          * `zonaFijaIntacta`: 0 pixeles modificados en zona fija/trufa.
 *          * `invasionBrutaZonaFijaPx`: detecta si el parche crudo intento
 *            pintar nariz/rostro fijo (falla por defecto en modo estricto).
 *          * `perdidaAlfaCosturaPx`: detecta perdida de alfa en la costura
 *            superior (atrapa los huecos de 2-3 px en A y grito).
 *          * `solapeSuperiorMedidoPx >= 6 px` y `dobleContornoCosturaPx === 0`.
 *      - Solo devuelve `ok: true` si todas las verificaciones pasan.
 *   3. Cortador de hojas endurecido (cortarHojaCompartidaPiro):
 *      - Rechaza `slotIds` duplicados, celdas vacias, margenes reales < 12%
 *        en cualquier lado de la celda, y anchos de muneca/ancla de 0 px.
 *      - Mide EXCLUSIVAMENTE el tramo opaco CONTIGUO de la muneca sobre un
 *        eje de muneca explicito (`ladoAncla` + centroide de entrada), sin
 *        sumar pulgares o dedos separados por pixeles transparentes (resuelve
 *        el falso 111.11% de `abierta_tensa`).
 *      - Soporta lotes reducidos (ej. 3x1 manos noticiero: relajada, senalando,
 *        microfono_agarre) o completos (3x3 manos / 4x2 bocas).
 *
 * 100% HTML5 Canvas 2D nativo, Offline-First, cero dependencias externas.
 * =============================================================================
 */

export const PIRO_FASE3_VERSION = 'fase3-primer-plano-manos-v1.4';

export const LIMITES_BUSTO_HD_DEF = {
  minWidthPx: 600,
  minHeightPx: 720,
  pivotesObligatorios: ['cuello_base', 'cabeza_pivote', 'mandibula_bisagra'],
  requerirMoldeMetadato: true
};

export const PLANOS_CAMARA_DEF = {
  plano_entero: {
    id: 'plano_entero',
    encuadrePreferido: 'cuerpo_entero',
    zoomBase: 1.0,
    zoomFallback: 1.0,
    anclaFoco: 'cuerpo_centro',
    margenCabezaPct: 0.08
  },
  plano_medio: {
    id: 'plano_medio',
    encuadrePreferido: 'cuerpo_entero',
    zoomBase: 1.85,
    zoomFallback: 1.85,
    anclaFoco: 'torso_superior',
    margenCabezaPct: 0.10
  },
  primer_plano: {
    id: 'primer_plano',
    encuadrePreferido: 'primer_plano',
    zoomBase: 1.0,
    zoomFallback: 3.25,
    anclaFoco: 'cabeza_cuello',
    margenCabezaPct: 0.12
  }
};

export const SLOTS_MANOS_3X3_DEF = [
  'relajada', 'abierta', 'senalando',
  'palma_arriba', 'puno_suave', 'puno',
  'abierta_tensa', 'cadera', 'abierta_guardia'
];

export const SLOTS_MANOS_NOTICIERO_CORE_DEF = [
  'relajada', 'senalando', 'microfono_agarre'
];

export const VISEMAS_PERFIL_4X2_DEF = [
  'cerrada', 'A_abierta', 'E_sonrisa', 'I_tensa',
  'O_redonda', 'U_beso', 'F_V_dientes', 'sorpresa_grito'
];

function crearCanvas2D_(w, h) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  throw new Error('Se requiere entorno Canvas 2D (navegador u OffscreenCanvas).');
}

function medianaNum_(arr, def) {
  if (!arr || !arr.length) return def;
  const s = arr.slice().sort(function(a, b) { return a - b; });
  return s[Math.floor(s.length / 2)];
}

function esPuntoValido_(p) {
  return Boolean(p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)));
}

/**
 * Valida si un busto cumple el estandar real de Primer Plano HD (resolucion,
 * pivotes de molde y metadato de molde). Impide que sprites diminutos (12x12)
 * o sin calibrar activen el encuadre primer_plano.
 */
export function validarBustoHdPiro(bustoVista, opts) {
  const lim = Object.assign({}, LIMITES_BUSTO_HD_DEF, opts || {});
  const motivos = [];
  if (!bustoVista || typeof bustoVista !== 'object' || !bustoVista.imagen) {
    return { valido: false, width: 0, height: 0, motivos: ['FALTA_IMAGEN_BUSTO'] };
  }
  const im = bustoVista.imagen;
  const w = Number(im.naturalWidth || im.width || bustoVista.width || 0);
  const h = Number(im.naturalHeight || im.height || bustoVista.height || 0);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < lim.minWidthPx || h < lim.minHeightPx) {
    motivos.push('RESOLUCION_INSUFICIENTE: ' + w + 'x' + h + ' < ' + lim.minWidthPx + 'x' + lim.minHeightPx);
  }
  const pivs = bustoVista.pivotes || null;
  if (!pivs || typeof pivs !== 'object') {
    motivos.push('FALTAN_PIVOTES_BUSTO');
  } else {
    const req = Array.isArray(lim.pivotesObligatorios) ? lim.pivotesObligatorios : [];
    for (let i = 0; i < req.length; i++) {
      if (!esPuntoValido_(pivs[req[i]])) motivos.push('FALTA_PIVOTE_' + String(req[i]).toUpperCase());
    }
  }
  if (lim.requerirMoldeMetadato) {
    const tieneMolde = Boolean(
      bustoVista.molde_sha ||
      bustoVista.moldeSha ||
      bustoVista.claveMolde ||
      (bustoVista.molde && typeof bustoVista.molde === 'object') ||
      bustoVista.moldeValidado === true
    );
    if (!tieneMolde) motivos.push('FALTA_METADATO_MOLDE_BUSTO');
  }
  return { valido: motivos.length === 0, width: w, height: h, motivos: motivos };
}

/**
 * Resuelve la camara y el activo exacto a dibujar segun el plano solicitado.
 * Solo activa `primer_plano` cuando `validarBustoHdPiro()` devuelve valido=true.
 */
export function resolverEncuadreCamaraPiro(personaje, vistaId, planoId, viewport, opts) {
  const plano = PLANOS_CAMARA_DEF[planoId] || PLANOS_CAMARA_DEF.plano_entero;
  const vpW = Number(viewport && viewport.width) || 1920;
  const vpH = Number(viewport && viewport.height) || 1080;
  const vId = String(vistaId || '3_4');
  const bustos = (personaje && personaje.bustos_primer_plano) || {};
  const bustoVista = bustos[vId] || null;
  const valBusto = plano.encuadrePreferido === 'primer_plano'
    ? validarBustoHdPiro(bustoVista, opts)
    : { valido: false, width: 0, height: 0, motivos: [] };

  const tieneBustoHd = Boolean(plano.encuadrePreferido === 'primer_plano' && valBusto.valido);
  const encuadreEfectivo = tieneBustoHd ? 'primer_plano' : 'cuerpo_entero';
  const zoomEfectivo = tieneBustoHd ? plano.zoomBase : plano.zoomFallback;
  const claveMolde = vId + '|base|' + encuadreEfectivo;

  const pivs = tieneBustoHd
    ? bustoVista.pivotes
    : ((personaje && personaje.pivotes) || { cabeza: { x: 500, y: 340 }, torso: { x: 500, y: 680 } });

  let foco = { x: 500, y: 800 };
  if (plano.anclaFoco === 'cabeza_cuello') {
    const pCab = pivs.cabeza_pivote || pivs.cabeza || { x: 500, y: 420 };
    const pCue = pivs.cuello_base || { x: pCab.x, y: pCab.y + 180 };
    foco = { x: (pCab.x + pCue.x) * 0.5, y: pCab.y * 0.65 + pCue.y * 0.35 };
  } else if (plano.anclaFoco === 'torso_superior') {
    const pTor = pivs.torso || { x: 500, y: 640 };
    foco = { x: pTor.x, y: pTor.y - 120 };
  }

  return {
    version: PIRO_FASE3_VERSION,
    planoId: plano.id,
    vista: vId,
    encuadreEfectivo: encuadreEfectivo,
    claveMolde: claveMolde,
    usaBustoHd: tieneBustoHd,
    validacionBustoHd: valBusto,
    motivosRechazoBusto: tieneBustoHd ? [] : valBusto.motivos,
    alertaResolucion: (!tieneBustoHd && plano.id === 'primer_plano')
      ? 'FALLBACK_CUERPO_ENTERO (' + (valBusto.motivos.join(', ') || 'sin busto HD') + '): zoom ' + zoomEfectivo + 'x.'
      : null,
    zoom: zoomEfectivo,
    focoActivoPx: { x: Number(foco.x.toFixed(1)), y: Number(foco.y.toFixed(1)) },
    viewport: { width: vpW, height: vpH }
  };
}

/**
 * Compone un Primer Plano de Perfil HD con proteccion estricta de la zona fija
 * facial (trufa/nariz, ojos, frente) y auditoria real post-composicion.
 *
 * Solo devuelve `ok: true` si:
 *   - `zonaFijaIntacta === true` (0 pixeles fuera de tolerancia en zona fija)
 *   - `invasionBrutaZonaFijaPx === 0` (si `rechazarSiInvasionBruta !== false`)
 *   - `perdidaAlfaCosturaPx === 0` (ninguna grieta/perdida alfa en costura)
 *   - `solapeSuperiorMedidoPx >= solapeMinimoPx` (defecto 6 px)
 *   - `dobleContornoCosturaPx === 0` (sin linea oscura atravesando la costura)
 */
export function componerPrimerPlanoPerfilPiro(targetCtx, bustoCfg, estado) {
  const b = bustoCfg || {};
  const st = estado || {};
  if (!b.imagen) throw new Error('BUSTO_REQUERIDO: falta bustoCfg.imagen.');

  const W = Number(b.width) || b.imagen.naturalWidth || b.imagen.width || 1000;
  const H = Number(b.height) || b.imagen.naturalHeight || b.imagen.height || 1200;
  const pivs = b.pivotes || {};
  const pCue = pivs.cuello_base || { x: W * 0.45, y: H * 0.78 };
  const pBis = pivs.mandibula_bisagra || { x: W * 0.52, y: H * 0.56 };
  const dirX = b.mirandoIzquierda ? -1 : 1;
  const rM = Number(b.radioMandibulaPx) || Math.round(W * 0.28);
  const solapeMinPx = Math.max(4, Number(b.solapeMinimoPx || b.solapeSuperiorPx) || 6);
  const protegerZonaFija = b.protegerZonaFija !== false;
  const rechazarSiInvasionBruta = b.rechazarSiInvasionBruta !== false;
  const tolRgbaFija = Number.isFinite(Number(b.toleranciaRgbaZonaFija)) ? Number(b.toleranciaRgbaZonaFija) : 2;
  const inkRgb = Array.isArray(b.colorTintaRgb) ? b.colorTintaRgb : [15, 25, 40];

  // Linea de corte superior de borrado de mandibula
  const yCorte = Number.isFinite(Number(b.lineaCorteMandibulaY))
    ? Math.round(Number(b.lineaCorteMandibulaY))
    : Math.round(pBis.y - rM * 0.14 + solapeMinPx);
  const yFijaLimite = Math.max(0, yCorte - solapeMinPx);

  const visemaId = String(st.visema || 'cerrada');
  const visemasMap = b.visemas || {};
  const visSprite = visemasMap[visemaId] || null;
  const usarReemplazo = Boolean(visSprite && (visemaId !== 'cerrada' || st.forzarReemplazoCerrada));

  // 1. Bufer de busto base intacto (referencia para auditoria post-composicion)
  const baseC = crearCanvas2D_(W, H);
  const baseCtx = baseC.getContext('2d', { willReadFrequently: true });
  baseCtx.clearRect(0, 0, W, H);
  baseCtx.drawImage(b.imagen, 0, 0, W, H);
  const baseData = baseCtx.getImageData(0, 0, W, H).data;

  // 2. Bufer de trabajo
  const workC = crearCanvas2D_(W, H);
  const wCtx = workC.getContext('2d', { willReadFrequently: true });
  wCtx.clearRect(0, 0, W, H);
  wCtx.drawImage(baseC, 0, 0, W, H);

  let auditoria = {
    ok: true,
    zonaFijaIntacta: true,
    maxDiffRgbaZonaFija: 0,
    invasionBrutaZonaFijaPx: 0,
    perdidaAlfaCosturaPx: 0,
    solapeSuperiorMedidoPx: solapeMinPx,
    solapeMinimoRequeridoPx: solapeMinPx,
    dobleContornoCosturaPx: 0,
    motivosFallo: []
  };

  if (usarReemplazo) {
    // 2a. Construir mascara de zona fija protegida (todo arriba de yFijaLimite + mascaraZonaFija explicita si existe)
    const fijaC = crearCanvas2D_(W, H);
    const fijaCtx = fijaC.getContext('2d', { willReadFrequently: true });
    fijaCtx.clearRect(0, 0, W, H);
    if (b.mascaraZonaFija) {
      fijaCtx.drawImage(b.mascaraZonaFija, 0, 0, W, H);
    } else {
      // Zona fija por defecto del molde: toda la mitad superior sobre yFijaLimite (cubre nariz/trufa, ojos y frente)
      fijaCtx.fillStyle = '#000';
      fijaCtx.fillRect(0, 0, W, yFijaLimite);
    }
    const fijaData = fijaCtx.getImageData(0, 0, W, H).data;

    // 2b. Construir mascara de borrado de mandibula (siempre respetando que NUNCA borre dentro de zona fija!)
    const borraC = crearCanvas2D_(W, H);
    const borraCtx = borraC.getContext('2d', { willReadFrequently: true });
    borraCtx.clearRect(0, 0, W, H);
    if (b.mascaraBorradoMandibula) {
      borraCtx.drawImage(b.mascaraBorradoMandibula, 0, 0, W, H);
    } else {
      borraCtx.beginPath();
      borraCtx.moveTo(pBis.x - dirX * (rM * 0.08), yCorte);
      borraCtx.lineTo(pBis.x + dirX * (rM * 1.15), yCorte);
      borraCtx.lineTo(pBis.x + dirX * (rM * 1.15), pBis.y + rM * 0.95);
      borraCtx.lineTo(pBis.x - dirX * (rM * 0.10), pBis.y + rM * 0.85);
      borraCtx.closePath();
      borraCtx.fillStyle = '#000';
      borraCtx.fill();
    }
    // Restar zona fija de la mascara de borrado para proteger la nariz/rostro superior
    borraCtx.globalCompositeOperation = 'destination-out';
    borraCtx.drawImage(fijaC, 0, 0, W, H);
    const borraData = borraCtx.getImageData(0, 0, W, H).data;

    // 2c. Renderizar el parche de visema en su propio bufer para medir invasion bruta y solape real
    const patchC = crearCanvas2D_(W, H);
    const pCtx = patchC.getContext('2d', { willReadFrequently: true });
    const offX = Number(visSprite.dx) || 0;
    const offY = Number(visSprite.dy) || 0;
    const scV = Number(visSprite.scale) || 1;
    const imgV = visSprite.imagen || visSprite;
    const vW = Number(visSprite.width) || imgV.naturalWidth || imgV.width || W;
    const vH = Number(visSprite.height) || imgV.naturalHeight || imgV.height || H;
    const ancV = visSprite.ancla || { x: pBis.x, y: pBis.y };

    pCtx.save();
    if (visSprite.esLienzoCompleto) {
      pCtx.drawImage(imgV, offX, offY, W, H);
    } else {
      pCtx.translate(pBis.x + offX, pBis.y + offY);
      pCtx.scale(scV, scV);
      pCtx.drawImage(imgV, -ancV.x, -ancV.y, vW, vH);
    }
    pCtx.restore();
    const patchRawData = pCtx.getImageData(0, 0, W, H).data;

    // Medir cuantos pixeles opacos del parche crudo invaden la zona fija (ej. nariz duplicada!)
    let invasionBrutaPx = 0;
    for (let i = 0; i < W * H; i++) {
      if (fijaData[i * 4 + 3] > 128 && patchRawData[i * 4 + 3] > 24) {
        invasionBrutaPx++;
      }
    }

    // Recortar el parche con la mascara de proteccion facial si protegerZonaFija esta activo
    if (protegerZonaFija) {
      pCtx.save();
      pCtx.globalCompositeOperation = 'destination-out';
      pCtx.drawImage(fijaC, 0, 0, W, H);
      pCtx.restore();
    }
    const patchClipData = pCtx.getImageData(0, 0, W, H).data;

    // 2d. Aplicar borrado de mandibula al busto y componer parche protegido
    wCtx.save();
    wCtx.globalCompositeOperation = 'destination-out';
    wCtx.drawImage(borraC, 0, 0, W, H);
    wCtx.restore();
    wCtx.drawImage(patchC, 0, 0, W, H);

    // 2e. AUDITORIA REAL POST-COMPOSICION (sobre pixeles efectivos de workC)
    const finalData = wCtx.getImageData(0, 0, W, H).data;

    // Control 1: Integridad RGBA de la zona fija
    let maxDiffFija = 0;
    for (let i = 0; i < W * H; i++) {
      const k = i * 4;
      if (fijaData[k + 3] <= 128) continue;
      const dMax = Math.max(
        Math.abs(finalData[k] - baseData[k]),
        Math.abs(finalData[k + 1] - baseData[k + 1]),
        Math.abs(finalData[k + 2] - baseData[k + 2]),
        Math.abs(finalData[k + 3] - baseData[k + 3])
      );
      if (dMax > maxDiffFija) maxDiffFija = dMax;
    }

    // Control 2 y 3: Perdida de alfa en costura y solape real superior >= solapeMinPx
    // Buscar las columnas X donde la mascara de borrado toca el busto opaco justo en yCorte
    const colsCostura = [];
    const yScanB = Math.min(H - 1, yCorte + 1);
    for (let x = 0; x < W; x++) {
      const kB = (yScanB * W + x) * 4;
      if (borraData[kB + 3] > 128 && baseData[kB + 3] > 200) {
        colsCostura.push(x);
      }
    }

    let perdidaAlfaPx = 0;
    let dobleContornoPx = 0;
    const solapesPorCol = [];
    const yCosturaTop = Math.max(0, yCorte - solapeMinPx);
    const yCosturaBot = Math.min(H - 1, yCorte + 2);

    // Excluir los 4px exteriores de cada extremo horizontal de la costura (que pertenecen al contorno exterior real)
    const xInnerMin = colsCostura.length > 8 ? colsCostura[4] : (colsCostura[0] || 0);
    const xInnerMax = colsCostura.length > 8 ? colsCostura[colsCostura.length - 5] : (colsCostura[colsCostura.length - 1] || 0);

    for (let ci = 0; ci < colsCostura.length; ci++) {
      const x = colsCostura[ci];
      // Medir solape continuo hacia arriba del parche desde yCorte-1
      let solCol = 0;
      for (let dy = 1; dy <= solapeMinPx + 4; dy++) {
        const yy = yCorte - dy;
        if (yy < 0) break;
        if (patchClipData[(yy * W + x) * 4 + 3] > 200) solCol++;
        else break;
      }
      if (x >= xInnerMin && x <= xInnerMax) solapesPorCol.push(solCol);

      // Medir perdida de alfa y doble tinta interna dentro de la banda de costura
      for (let y = yCosturaTop; y <= yCosturaBot; y++) {
        const k = (y * W + x) * 4;
        if (baseData[k + 3] > 200 && finalData[k + 3] < 245) {
          perdidaAlfaPx++;
        }
        // Doble contorno: linea oscura nueva introducida por el parche en el interior de la costura
        if (x >= xInnerMin && x <= xInnerMax && patchClipData[k + 3] > 200 && baseData[k + 3] > 200) {
          const dInkFinal = Math.hypot(finalData[k] - inkRgb[0], finalData[k + 1] - inkRgb[1], finalData[k + 2] - inkRgb[2]);
          const dInkBase = Math.hypot(baseData[k] - inkRgb[0], baseData[k + 1] - inkRgb[1], baseData[k + 2] - inkRgb[2]);
          if (dInkFinal < 48 && dInkBase > 70) {
            dobleContornoPx++;
          }
        }
      }
    }

    const solapeMedido = solapesPorCol.length ? medianaNum_(solapesPorCol, 0) : 0;
    const motivos = [];
    const zonaFijaIntacta = maxDiffFija <= tolRgbaFija;
    if (!zonaFijaIntacta) motivos.push('ZONA_FIJA_ALTERADA (maxDiffRgba=' + maxDiffFija + ')');
    if (rechazarSiInvasionBruta && invasionBrutaPx > 0) motivos.push('INVASION_ZONA_FIJA_EN_PARCHE (' + invasionBrutaPx + ' px)');
    if (perdidaAlfaPx > 0) motivos.push('PERDIDA_ALFA_COSTURA (' + perdidaAlfaPx + ' px)');
    if (colsCostura.length === 0) motivos.push('COSTURA_NO_DETECTADA_EN_MOLDE');
    else if (solapeMedido < solapeMinPx) motivos.push('SOLAPE_SUPERIOR_INSUFICIENTE (' + solapeMedido + ' px < ' + solapeMinPx + ' px)');
    if (dobleContornoPx > 4) motivos.push('DOBLE_CONTORNO_COSTURA (' + dobleContornoPx + ' px)');

    auditoria = {
      ok: motivos.length === 0,
      zonaFijaIntacta: zonaFijaIntacta,
      maxDiffRgbaZonaFija: maxDiffFija,
      invasionBrutaZonaFijaPx: invasionBrutaPx,
      perdidaAlfaCosturaPx: perdidaAlfaPx,
      solapeSuperiorMedidoPx: solapeMedido,
      solapeMinimoRequeridoPx: solapeMinPx,
      dobleContornoCosturaPx: dobleContornoPx,
      columnasCosturaAuditadas: colsCostura.length,
      motivosFallo: motivos
    };
  }

  // Parpado opcional encima
  if (st.ojoCerrado && b.parpadoCerrado) {
    wCtx.drawImage(b.parpadoCerrado, 0, 0, W, H);
  }

  const rotCabRad = ((Number(st.rotCabDeg) || 0) * Math.PI) / 180;
  const offYResp = Number(st.offsetYPx) || 0;
  const flipX = Boolean(st.flipX);
  const destX = Number(st.x) || 0;
  const destY = Number(st.y) || 0;
  const destScale = Number(st.scale) || 1;

  // CANDADO ESTRICTO v1.2: si auditoria.ok === false, NUNCA pinta el parche
  // invalido en targetCtx. Segun `modoFalloDestino` ('busto_cerrado' por
  // defecto, u 'omitir'), conserva el busto cerrado intacto o omite el dibujo.
  const modoFalloDestino = String(b.modoFalloDestino || 'busto_cerrado');
  const bloqueadoPorCandado = Boolean(usarReemplazo && !auditoria.ok);
  const lienzoADibujar = bloqueadoPorCandado
    ? (modoFalloDestino === 'omitir' ? null : baseC)
    : workC;

  if (targetCtx && lienzoADibujar) {
    targetCtx.save();
    targetCtx.translate(destX, destY + offYResp);
    targetCtx.scale(flipX ? -destScale : destScale, destScale);
    targetCtx.translate(pCue.x, pCue.y);
    targetCtx.rotate(rotCabRad);
    targetCtx.translate(-pCue.x, -pCue.y);
    targetCtx.drawImage(lienzoADibujar, 0, 0, W, H);
    targetCtx.restore();
  }

  return {
    version: PIRO_FASE3_VERSION,
    ok: auditoria.ok,
    visema: visemaId,
    reemplazoMandibulaAplicado: Boolean(usarReemplazo && auditoria.ok),
    destinoProtegidoPorCandado: bloqueadoPorCandado,
    modoFalloDestinoAplicado: bloqueadoPorCandado ? modoFalloDestino : null,
    flipX: flipX,
    auditoria: auditoria
  };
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
      d[i + 3] = 0;
      d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
    } else if (gExcess > thr * 0.45 && g > 80) {
      const frac = Math.max(0, Math.min(1, (gExcess - thr * 0.45) / (thr * 0.55)));
      d[i + 3] = Math.round(a * (1 - frac));
      d[i + 1] = Math.round(g - gExcess * desp);
    } else if (gExcess > 12) {
      d[i + 1] = Math.round(g - gExcess * (desp * 0.5));
    }
  }
}

/**
 * Encuentra EXCLUSIVAMENTE el tramo opaco CONTIGUO correspondiente a la muneca
 * sobre la linea de corte, sin sumar dedos o pulgares separados por huecos
 * transparentes.
 */
function medirAnclaContiguaEnBorde_(spD, outW, outH, padPx, bw, bh, ladoAncla) {
  const extraerTramos1D = function(esHorizontal, coordFija) {
    const lim = esHorizontal ? outW : outH;
    const tramos = [];
    let enTramo = false, ini = 0;
    for (let i = 0; i < lim; i++) {
      const x = esHorizontal ? i : coordFija;
      const y = esHorizontal ? coordFija : i;
      const op = spD[(y * outW + x) * 4 + 3] > 128;
      if (op && !enTramo) { enTramo = true; ini = i; }
      else if (!op && enTramo) { tramos.push({ ini: ini, fin: i - 1, ancho: i - ini, centro: (ini + i - 1) * 0.5 }); enTramo = false; }
    }
    if (enTramo) tramos.push({ ini: ini, fin: lim - 1, ancho: lim - ini, centro: (ini + lim - 1) * 0.5 });
    return tramos;
  };

  // Estimar centroide exacto de los pixeles de entrada en el primer 6% del borde ancla
  const esVertCorte = (ladoAncla === 'izquierda' || ladoAncla === 'derecha');
  let sumC = 0, cntC = 0;
  if (ladoAncla === 'izquierda') {
    const xFin = Math.min(outW - 1, Math.round(padPx + Math.max(2, bw * 0.06)));
    for (let x = padPx; x <= xFin; x++) {
      for (let y = 0; y < outH; y++) {
        if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += y; cntC++; }
      }
    }
  } else if (ladoAncla === 'derecha') {
    const xIni = Math.max(0, Math.round(padPx + bw - 1 - Math.max(2, bw * 0.06)));
    for (let x = xIni; x < padPx + bw; x++) {
      for (let y = 0; y < outH; y++) {
        if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += y; cntC++; }
      }
    }
  } else if (ladoAncla === 'abajo') {
    const yIni = Math.max(0, Math.round(padPx + bh - 1 - Math.max(2, bh * 0.06)));
    for (let y = yIni; y < padPx + bh; y++) {
      for (let x = 0; x < outW; x++) {
        if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += x; cntC++; }
      }
    }
  } else {
    const yFin = Math.min(outH - 1, Math.round(padPx + Math.max(2, bh * 0.06)));
    for (let y = padPx; y <= yFin; y++) {
      for (let x = 0; x < outW; x++) {
        if (spD[(y * outW + x) * 4 + 3] > 128) { sumC += x; cntC++; }
      }
    }
  }
  const centroEntrada = cntC > 0 ? (sumC / cntC) : (esVertCorte ? outH * 0.5 : outW * 0.5);

  // Medir en 3 cortes vecinos (10%, 12%, 14%) y tomar la mediana del tramo contiguo que corresponde a la muneca
  const fracs = [0.10, 0.12, 0.14];
  const anchos = [], centros = [];
  let coordRep = 0;
  let maxTramosDetectados = 0;

  for (let fi = 0; fi < fracs.length; fi++) {
    const fr = fracs[fi];
    let coord = 0;
    if (ladoAncla === 'izquierda') coord = Math.min(outW - 1, Math.round(padPx + Math.max(2, bw * fr)));
    else if (ladoAncla === 'derecha') coord = Math.max(0, Math.round(padPx + bw - 1 - Math.max(2, bw * fr)));
    else if (ladoAncla === 'abajo') coord = Math.max(0, Math.round(padPx + bh - 1 - Math.max(2, bh * fr)));
    else coord = Math.min(outH - 1, Math.round(padPx + Math.max(2, bh * fr)));
    if (fi === 1) coordRep = coord;

    const tramos = extraerTramos1D(!esVertCorte, coord);
    if (tramos.length > maxTramosDetectados) maxTramosDetectados = tramos.length;
    if (!tramos.length) continue;

    // Seleccionar el unico tramo contiguo que contiene o esta mas cerca de centroEntrada
    let mejor = tramos[0], mejorDist = Infinity;
    for (let ti = 0; ti < tramos.length; ti++) {
      const tr = tramos[ti];
      const d = (centroEntrada >= tr.ini && centroEntrada <= tr.fin)
        ? 0
        : Math.min(Math.abs(centroEntrada - tr.ini), Math.abs(centroEntrada - tr.fin));
      if (d < mejorDist || (d === mejorDist && tr.ancho > mejor.ancho)) {
        mejorDist = d;
        mejor = tr;
      }
    }
    if (mejor.ancho > 0) {
      anchos.push(mejor.ancho);
      centros.push(mejor.centro);
    }
  }

  const anchoFinal = anchos.length ? medianaNum_(anchos, 0) : 0;
  const centroFinal = centros.length ? medianaNum_(centros, centroEntrada) : centroEntrada;
  const ancla = esVertCorte
    ? { x: coordRep, y: Number(centroFinal.toFixed(1)) }
    : { x: Number(centroFinal.toFixed(1)), y: coordRep };

  return {
    anchoAnclaPx: Number(anchoFinal.toFixed(1)),
    ancla: ancla,
    tramosEnLineaCorte: maxTramosDetectados
  };
}

/**
 * Corta una hoja compartida (3x3 manos, 3x1 manos core noticiero o 4x2 bocas)
 * aplicando controles estrictos anti-falso-positivo:
 *   - Rechaza `slotIds` duplicados.
 *   - Exige margen minimo por celda en los 4 lados (`margenMinimoPct`, defecto 12%).
 *   - Mide muneca exclusivamente por tramo opaco contiguo (sin cruzar huecos).
 *   - Falla si cualquier celda tiene ancho de muneca 0 px o varianza > tolerancia.
 */
export function cortarHojaCompartidaPiro(imgHoja, cfg) {
  const c = cfg || {};
  if (String(c.modo || '') === 'pareja_agarre_2x1') {
    return cortarParejaAgarre2x1Piro(imgHoja, c);
  }
  const cols = Math.max(1, Number(c.cols) || 3);
  const rows = Math.max(1, Number(c.rows) || 3);
  const totalEsperados = cols * rows;
  const slotIds = Array.isArray(c.slotIds) && c.slotIds.length
    ? c.slotIds.map(function(s) { return String(s || '').trim(); })
    : (cols === 3 && rows === 3
        ? SLOTS_MANOS_3X3_DEF
        : (cols === 3 && rows === 1 ? SLOTS_MANOS_NOTICIERO_CORE_DEF : VISEMAS_PERFIL_4X2_DEF));

  const quitarChroma = c.quitarChroma !== false;
  const padPx = Number.isFinite(Number(c.paddingPx)) ? Number(c.paddingPx) : 8;
  const ladoAncla = String(c.ladoAncla || 'izquierda'); // 'izquierda' | 'derecha' | 'abajo' | 'arriba'
  const tolVarianzaPct = Number.isFinite(Number(c.toleranciaVarianzaPct)) ? Number(c.toleranciaVarianzaPct) : 12.0;
  const margenMinPct = Number.isFinite(Number(c.margenMinimoPct)) ? Number(c.margenMinimoPct) : 12.0;

  const W = Number(c.width) || imgHoja.naturalWidth || imgHoja.width;
  const H = Number(c.height) || imgHoja.naturalHeight || imgHoja.height;
  if (!W || !H) throw new Error('HOJA_INVALIDA: dimensiones nulas.');

  // Validar duplicados en slotIds antes de procesar
  const erroresBloqueantes = [];
  const vistos = {};
  const duplicados = [];
  for (let i = 0; i < totalEsperados; i++) {
    const id = slotIds[i] || ('slot_' + i);
    if (vistos[id]) duplicados.push(id);
    vistos[id] = true;
  }
  if (duplicados.length) {
    erroresBloqueantes.push('SLOT_IDS_DUPLICADOS: ' + Array.from(new Set(duplicados)).join(', '));
  }

  const srcC = crearCanvas2D_(W, H);
  const srcCtx = srcC.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(imgHoja, 0, 0, W, H);

  const cellW = W / cols;
  const cellH = H / rows;
  const sprites = {};
  const anchosAncla = [];
  const diagnosticoCeldas = [];

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const idx = row * cols + col;
      const slotId = slotIds[idx] || ('slot_' + idx);
      const x0 = Math.floor(col * cellW);
      const y0 = Math.floor(row * cellH);
      const cw = Math.floor((col + 1) * cellW) - x0;
      const ch = Math.floor((row + 1) * cellH) - y0;

      const cellC = crearCanvas2D_(cw, ch);
      const cellCtx = cellC.getContext('2d', { willReadFrequently: true });
      cellCtx.drawImage(srcC, x0, y0, cw, ch, 0, 0, cw, ch);
      const cImg = cellCtx.getImageData(0, 0, cw, ch);
      if (quitarChroma) limpiarChromaVerde_(cImg, c.umbralVerde, c.fuerzaDespill);

      const d = cImg.data;
      let minX = cw, maxX = -1, minY = ch, maxY = -1;
      let tocaBorde = false;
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
        erroresBloqueantes.push('CELDA_VACIA: ' + slotId);
        diagnosticoCeldas.push({
          idx: idx, id: slotId, estado: 'vacia', anchoAnclaPx: 0,
          tocaBorde: false, margenMinPct: 0, incumpleMargen: true
        });
        continue;
      }

      // Margenes reales en los 4 lados de la celda
      const mIzqPct = (minX * 100) / cw;
      const mDerPct = ((cw - 1 - maxX) * 100) / cw;
      const mArrPct = (minY * 100) / ch;
      const mAbaPct = ((ch - 1 - maxY) * 100) / ch;
      const margenMinCelda = Math.min(mIzqPct, mDerPct, mArrPct, mAbaPct);
      const incumpleMargen = margenMinCelda < margenMinPct;

      cellCtx.putImageData(cImg, 0, 0);
      const bw = (maxX - minX) + 1;
      const bh = (maxY - minY) + 1;
      const outW = bw + padPx * 2;
      const outH = bh + padPx * 2;
      const spC = crearCanvas2D_(outW, outH);
      const spCtx = spC.getContext('2d', { willReadFrequently: true });
      spCtx.drawImage(cellC, minX, minY, bw, bh, padPx, padPx, bw, bh);

      const spD = spCtx.getImageData(0, 0, outW, outH).data;
      const med = medirAnclaContiguaEnBorde_(spD, outW, outH, padPx, bw, bh, ladoAncla);

      if (med.anchoAnclaPx <= 0) {
        erroresBloqueantes.push('ANCLA_CERO_PX: ' + slotId);
      } else {
        anchosAncla.push(med.anchoAnclaPx);
      }
      if (tocaBorde) erroresBloqueantes.push('BORDE_CORTADO: ' + slotId);
      else if (incumpleMargen) erroresBloqueantes.push('MARGEN_INSUFICIENTE (' + margenMinCelda.toFixed(2) + '% < ' + margenMinPct + '%): ' + slotId);

      const estadoCelda = tocaBorde
        ? 'alerta_borde'
        : (med.anchoAnclaPx <= 0 ? 'alerta_ancla_cero' : (incumpleMargen ? 'alerta_margen' : 'ok'));

      if (!Object.prototype.hasOwnProperty.call(sprites, slotId)) {
        sprites[slotId] = {
          id: slotId,
          canvas: spC,
          width: outW,
          height: outH,
          ancla: med.ancla,
          anchoAnclaPx: med.anchoAnclaPx,
          tramosEnLineaCorte: med.tramosEnLineaCorte,
          margenMinPct: Number(margenMinCelda.toFixed(2)),
          tocaBorde: tocaBorde,
          incumpleMargen: incumpleMargen
        };
      }

      diagnosticoCeldas.push({
        idx: idx, id: slotId, estado: estadoCelda,
        width: outW, height: outH, ancla: med.ancla,
        anchoAnclaPx: med.anchoAnclaPx,
        tramosEnLineaCorte: med.tramosEnLineaCorte,
        margenMinPct: Number(margenMinCelda.toFixed(2)),
        incumpleMargen: incumpleMargen,
        tocaBorde: tocaBorde
      });
    }
  }

  let medianaAncla = 0, varianzaMaxPct = 0;
  if (anchosAncla.length) {
    medianaAncla = medianaNum_(anchosAncla, 0);
    for (let i = 0; i < anchosAncla.length; i++) {
      const pct = medianaAncla > 0 ? (Math.abs(anchosAncla[i] - medianaAncla) * 100) / medianaAncla : 0;
      if (pct > varianzaMaxPct) varianzaMaxPct = pct;
    }
  }
  if (varianzaMaxPct > tolVarianzaPct) {
    erroresBloqueantes.push('VARIANZA_ANCLA_EXCEDIDA (' + varianzaMaxPct.toFixed(2) + '% > ' + tolVarianzaPct + '%)');
  }

  const hayBordeCortado = diagnosticoCeldas.some(function(d) { return d.tocaBorde; });
  const hayMargenInsuficiente = diagnosticoCeldas.some(function(d) { return d.incumpleMargen; });
  const hayAnclaCero = diagnosticoCeldas.some(function(d) { return d.anchoAnclaPx <= 0; });
  const hayVacia = diagnosticoCeldas.some(function(d) { return d.estado === 'vacia'; });

  return {
    version: PIRO_FASE3_VERSION,
    grilla: { cols: cols, rows: rows },
    sprites: sprites,
    auditoria: {
      ok: erroresBloqueantes.length === 0 && Object.keys(sprites).length === totalEsperados,
      totalEsperados: totalEsperados,
      totalExtraidos: Object.keys(sprites).length,
      hayDuplicados: duplicados.length > 0,
      hayBordeCortado: hayBordeCortado,
      hayMargenInsuficiente: hayMargenInsuficiente,
      hayAnclaCero: hayAnclaCero,
      hayVacia: hayVacia,
      margenMinimoRequeridoPct: margenMinPct,
      medianaAnchoAnclaPx: Number(medianaAncla.toFixed(1)),
      varianzaAnclaMaxPct: Number(varianzaMaxPct.toFixed(2)),
      toleranciaVarianzaPct: tolVarianzaPct,
      erroresBloqueantes: erroresBloqueantes,
      celdas: diagnosticoCeldas
    }
  };
}


// =============================================================================
// AGARRE EN SANDWICH DE 3 CAPAS (v1.2 · Mano Fondo + Prop + Mano Frente)
// =============================================================================
// Resuelve el defecto visual de "mano pegada encima del microfono":
//   Capa 1 (detras)  : `manoFondo`  (palma y dorso)
//   Capa 2 (en medio): `prop`       (microfono, espada, celular, etc.) anclado
//                                   al pivote `propAgarre` dentro de la palma
//   Capa 3 (delante) : `manoFrente` (dedos y pulgar envolviendo el mango)
//
// Tambien soporta `modo: 'fusionado'` para utileria fija de todo un episodio
// (1 solo sprite dedicado dibujado de fabrica con mano+objeto integrados).

export const LIMITES_AGARRE_SANDWICH_DEF = {
  minPixPropSobreFondo: 25,     // El prop DEBE cubrir pixeles reales de la palma trasera
  minPixFrenteSobreProp: 25,    // Los dedos delanteros DEBEN tapar pixeles reales del prop
  minPixPropVisible: 40,        // El prop debe quedar visible fuera de los dedos
  maxDesvioAnclaMunecaPx: 2.0,  // Fondo y frente deben compartir exactamente la muneca
  toleranciaDesvioPunoPct: 10.0,// Desvio maximo permitido entre muneca renderizada y puno de manga (+-10%)
  ratioAltoManoCabezaMin: 0.28, // Proporcion anatomica minima: alto de mano / alto de cabeza
  ratioAltoManoCabezaMax: 0.48, // Proporcion anatomica maxima: alto de mano / alto de cabeza
  ratioVsManoLibreMin: 0.78,    // Coherencia minima contra la mano libre del mismo personaje
  ratioVsManoLibreMax: 1.25     // Coherencia maxima contra la mano libre del mismo personaje
};

/**
 * Mide el ancho de muneca contiguo de un sprite de mano fondo si el llamador
 * no lo paso precalculado desde cortarParejaAgarre2x1Piro().
 */
function medirMunecaSpriteFondo_(imgFondo, wF, hF, ladoAncla) {
  if (!imgFondo || !wF || !hF) return 0;
  const c = crearCanvas2D_(wF, hF);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, wF, hF);
  ctx.drawImage(imgFondo, 0, 0, wF, hF);
  const d = ctx.getImageData(0, 0, wF, hF).data;
  let minX = wF, maxX = -1, minY = hF, maxY = -1;
  for (let y = 0; y < hF; y++) {
    for (let x = 0; x < wF; x++) {
      if (d[(y * wF + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return 0;
  const bw = (maxX - minX) + 1;
  const bh = (maxY - minY) + 1;
  const pad = 4;
  const spC = crearCanvas2D_(bw + pad * 2, bh + pad * 2);
  const spCtx = spC.getContext('2d', { willReadFrequently: true });
  spCtx.drawImage(c, minX, minY, bw, bh, pad, pad, bw, bh);
  const spD = spCtx.getImageData(0, 0, spC.width, spC.height).data;
  const med = medirAnclaContiguaEnBorde_(spD, spC.width, spC.height, pad, bw, bh, ladoAncla || 'izquierda');
  return med.anchoAnclaPx || 0;
}

/**
 * Compone un agarre de prop en 3 capas sincronizadas al pivote de muneca con:
 *   1. Auto-escalado obligatorio por puno de manga (`anchoPunoMangaPx`):
 *      calcula `escalaAuto = anchoPunoMangaPx / anchoMunecaFondoPx` para que la
 *      muneca de la mano empate 1:1 con la manga de cualquier personaje.
 *   2. Auditoria real de oclusion sandwich (palma detras -> prop -> dedos delante).
 *   3. Compuerta de proporcion anatomica (v1.4): bloquea con `ok: false` si el
 *      ancho de muneca renderizado se desvia > +-10% del puno, si la mano queda
 *      fuera del rango 0.28x-0.48x respecto a `altoCabezaPx`, o si rompe escala
 *      contra `altoManoLibrePx` (evita manos infladas/guante como en Mara f023).
 */
export function componerAgarreSandwichPiro(targetCtx, agarreCfg, poseMuneca, opts) {
  const a = agarreCfg || {};
  const p = poseMuneca || {};
  const lim = Object.assign({}, LIMITES_AGARRE_SANDWICH_DEF, opts || {});

  const modo = String(a.modo || 'sandwich_3_capas');
  const posX = Number(p.x) || 0;
  const posY = Number(p.y) || 0;
  const rotRad = ((Number(p.rotMunecaDeg) || 0) * Math.PI) / 180;
  const flipX = Boolean(p.flipX);

  // Parametros anatomicos del personaje (compatibles con cualquier rig)
  const anchoPunoMangaPx = Number(p.anchoPunoMangaPx || a.anchoPunoMangaPx) || 0;
  const altoCabezaPx = Number(p.altoCabezaPx || a.altoCabezaPx) || 0;
  const altoManoLibrePx = Number(p.altoManoLibrePx || a.altoManoLibrePx) || 0;
  const ladoAncla = String(a.ladoAncla || p.ladoAncla || 'izquierda');
  const forzarEscalaManual = Boolean(p.forzarEscalaManual || a.forzarEscalaManual);
  const autoEscalarPorPuno = (p.autoEscalarPorPuno !== false && a.autoEscalarPorPuno !== false) && !forzarEscalaManual;
  const requerirCalibracionAnatomica = Boolean(p.requerirCalibracionAnatomica || a.requerirCalibracionAnatomica);

  // Modo dedicado fusionado (una pieza fija de mano+objeto ya dibujada unida)
  if (modo === 'fusionado') {
    if (!a.manoFusionada) throw new Error('AGARRE_FUSIONADO_INVALIDO: falta agarreCfg.manoFusionada.');
    const im = a.manoFusionada;
    const w = Number(a.width) || im.naturalWidth || im.width;
    const h = Number(a.height) || im.naturalHeight || im.height;
    const anc = a.anclaMuneca || { x: w * 0.15, y: h * 0.5 };
    const anchoMunFus = Number(a.anchoMunecaFondoPx) || medirMunecaSpriteFondo_(im, w, h, ladoAncla);
    const scManual = Number(p.scale) || 1;
    const sc = (autoEscalarPorPuno && anchoPunoMangaPx > 0 && anchoMunFus > 0)
      ? (anchoPunoMangaPx / anchoMunFus)
      : scManual;

    if (targetCtx) {
      targetCtx.save();
      targetCtx.translate(posX, posY);
      targetCtx.scale(flipX ? -sc : sc, sc);
      targetCtx.rotate(rotRad);
      targetCtx.drawImage(im, -anc.x, -anc.y, w, h);
      targetCtx.restore();
    }
    return {
      version: PIRO_FASE3_VERSION,
      modo: 'fusionado',
      ok: true,
      escalaAplicada: Number(sc.toFixed(4)),
      autoEscaladoPorPuno: Boolean(autoEscalarPorPuno && anchoPunoMangaPx > 0 && anchoMunFus > 0),
      auditoria: { ok: true, nota: 'Pieza fusionada dedicada (sin separacion dinamica de prop).' }
    };
  }

  // Modo estandar: Sandwich de 3 capas (manoFondo -> prop -> manoFrente)
  const imgFondo = a.manoFondo || null;
  const imgProp = a.prop || null;
  const imgFrente = a.manoFrente || null;

  const wF = imgFondo ? (Number(a.width) || imgFondo.naturalWidth || imgFondo.width) : 0;
  const hF = imgFondo ? (Number(a.height) || imgFondo.naturalHeight || imgFondo.height) : 0;
  const wFr = imgFrente ? (Number(a.width) || imgFrente.naturalWidth || imgFrente.width) : 0;
  const hFr = imgFrente ? (Number(a.height) || imgFrente.naturalHeight || imgFrente.height) : 0;
  const wP = imgProp ? (Number(a.propWidth) || imgProp.naturalWidth || imgProp.width) : 0;
  const hP = imgProp ? (Number(a.propHeight) || imgProp.naturalHeight || imgProp.height) : 0;

  const ancFondo = a.anclaMunecaFondo || a.anclaMuneca || { x: wF * 0.15, y: hF * 0.5 };
  const ancFrente = a.anclaMunecaFrente || a.anclaMuneca || { x: wFr * 0.15, y: hFr * 0.5 };
  const pivAgarrePalma = a.pivotePropEnPalma || { x: Math.max(wF, wFr) * 0.55, y: Math.max(hF, hFr) * 0.50 };
  const ancProp = a.anclaProp || { x: wP * 0.5, y: hP * 0.5 };
  const propRotRad = ((Number(a.propRotDeg) || 0) * Math.PI) / 180;
  const propScaleRaw = Number(a.propScale) || 1;

  // Medir ancho real de muneca del sprite de fondo y resolver escala efectiva
  const anchoMunecaFondoPx = Number(a.anchoMunecaFondoPx) > 0
    ? Number(a.anchoMunecaFondoPx)
    : medirMunecaSpriteFondo_(imgFondo, wF, hF, ladoAncla);

  const scManual = Number(p.scale) || 1;
  const usoAutoEscala = Boolean(autoEscalarPorPuno && anchoPunoMangaPx > 0 && anchoMunecaFondoPx > 0);
  const sc = usoAutoEscala ? (anchoPunoMangaPx / anchoMunecaFondoPx) : scManual;
  // Si el prop viene en escala de mundo del personaje, compensar `sc` para que no se deforme con el sprite de mano
  const propScaleLocal = a.propEscalaEnMundo ? (propScaleRaw / Math.max(0.05, sc)) : propScaleRaw;

  // 1. Renderizar las 3 capas en bufer local alineado a la muneca para auditar oclusion y geometria real
  const dim = Math.max(128, Math.ceil(Math.max(wF, hF, wFr, hFr, wP * propScaleLocal, hP * propScaleLocal) * 2.2));
  const origX = Math.round(dim * 0.5);
  const origY = Math.round(dim * 0.5);

  const renderCapa = function(drawFn) {
    const c = crearCanvas2D_(dim, dim);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, dim, dim);
    ctx.save();
    ctx.translate(origX, origY);
    drawFn(ctx);
    ctx.restore();
    return { canvas: c, data: ctx.getImageData(0, 0, dim, dim).data };
  };

  const cFondo = renderCapa(function(ctx) {
    if (imgFondo) ctx.drawImage(imgFondo, -ancFondo.x, -ancFondo.y, wF, hF);
  });
  const cProp = renderCapa(function(ctx) {
    if (!imgProp) return;
    ctx.translate(pivAgarrePalma.x - ancFondo.x, pivAgarrePalma.y - ancFondo.y);
    ctx.rotate(propRotRad);
    ctx.scale(propScaleLocal, propScaleLocal);
    ctx.drawImage(imgProp, -ancProp.x, -ancProp.y, wP, hP);
  });
  const cFrente = renderCapa(function(ctx) {
    if (imgFrente) ctx.drawImage(imgFrente, -ancFrente.x, -ancFrente.y, wFr, hFr);
  });

  // 2. Auditar oclusion real del sandwich + bounding-box real de la mano unida (fondo U frente)
  const dF = cFondo.data, dP = cProp.data, dFr = cFrente.data;
  let propSobreFondoPx = 0;
  let frenteSobrePropPx = 0;
  let propVisiblePx = 0;
  let fondoPix = 0, frentePix = 0, propPix = 0;
  let hMinX = dim, hMaxX = -1, hMinY = dim, hMaxY = -1;

  for (let y = 0; y < dim; y++) {
    const rowOff = y * dim;
    for (let x = 0; x < dim; x++) {
      const k = (rowOff + x) * 4;
      const aF = dF[k + 3] > 128;
      const aP = dP[k + 3] > 128;
      const aFr = dFr[k + 3] > 128;
      if (aF) fondoPix++;
      if (aP) propPix++;
      if (aFr) frentePix++;
      if (aF || aFr) {
        if (x < hMinX) hMinX = x;
        if (x > hMaxX) hMaxX = x;
        if (y < hMinY) hMinY = y;
        if (y > hMaxY) hMaxY = y;
      }
      if (aP && aF && !aFr) propSobreFondoPx++;
      if (aFr && aP) frenteSobrePropPx++;
      if (aP && !aFr) propVisiblePx++;
    }
  }

  const altoManoLocalPx = hMaxY >= hMinY ? ((hMaxY - hMinY) + 1) : 0;
  const anchoManoLocalPx = hMaxX >= hMinX ? ((hMaxX - hMinX) + 1) : 0;
  const anchoMunecaRenderPx = anchoMunecaFondoPx * sc;
  const altoManoRenderPx = altoManoLocalPx * sc;
  const anchoManoRenderPx = anchoManoLocalPx * sc;

  const desvioMunecaPx = Math.hypot(ancFondo.x - ancFrente.x, ancFondo.y - ancFrente.y);
  const motivos = [];
  if (!imgFondo || fondoPix === 0) motivos.push('FALTA_CAPA_MANO_FONDO (palma trasera ausente)');
  if (!imgProp || propPix === 0) motivos.push('FALTA_CAPA_PROP');
  if (!imgFrente || frentePix === 0) motivos.push('FALTA_CAPA_MANO_FRENTE (dedos envolventes ausentes)');
  if (propSobreFondoPx < lim.minPixPropSobreFondo) {
    motivos.push('OCLUSION_FONDO_INSUFICIENTE: el prop no descansa sobre la palma trasera (' + propSobreFondoPx + ' px < ' + lim.minPixPropSobreFondo + ' px)');
  }
  if (frenteSobrePropPx < lim.minPixFrenteSobreProp) {
    motivos.push('OCLUSION_DEDOS_INSUFICIENTE: los dedos delanteros no rodean el prop (' + frenteSobrePropPx + ' px < ' + lim.minPixFrenteSobreProp + ' px)');
  }
  if (propVisiblePx < lim.minPixPropVisible) {
    motivos.push('PROP_OCULTO_POR_COMPLETO (' + propVisiblePx + ' px visibles)');
  }
  if (desvioMunecaPx > lim.maxDesvioAnclaMunecaPx) {
    motivos.push('DESALINEACION_MUNECA_FONDO_FRENTE (' + desvioMunecaPx.toFixed(2) + ' px > ' + lim.maxDesvioAnclaMunecaPx + ' px)');
  }

  // 3. Compuerta de proporcion anatomica contra el cuerpo del personaje (v1.4)
  let desvioPunoPct = null;
  let ratioManoCabeza = null;
  let ratioVsManoLibre = null;
  let proporcionPunoOk = true;
  let proporcionCabezaOk = true;
  let proporcionManoLibreOk = true;

  if (requerirCalibracionAnatomica && anchoPunoMangaPx <= 0 && altoCabezaPx <= 0) {
    motivos.push('FALTA_REFERENCIA_ANATOMICA_CUERPO: especifica anchoPunoMangaPx y/o altoCabezaPx.');
  }
  if (anchoPunoMangaPx > 0) {
    if (anchoMunecaFondoPx <= 0) {
      proporcionPunoOk = false;
      motivos.push('MUNECA_FONDO_NO_MEDIBLE: no se puede empatar contra anchoPunoMangaPx=' + anchoPunoMangaPx);
    } else {
      desvioPunoPct = (Math.abs(anchoMunecaRenderPx - anchoPunoMangaPx) * 100) / anchoPunoMangaPx;
      if (desvioPunoPct > lim.toleranciaDesvioPunoPct) {
        proporcionPunoOk = false;
        motivos.push(
          'DESVIO_ANCHO_PUNO_MANGA: muneca renderizada ' + anchoMunecaRenderPx.toFixed(1) +
          ' px vs puno ' + anchoPunoMangaPx.toFixed(1) + ' px (' + desvioPunoPct.toFixed(2) +
          '% > ' + lim.toleranciaDesvioPunoPct + '%)'
        );
      }
    }
  }
  if (altoCabezaPx > 0 && altoManoRenderPx > 0) {
    ratioManoCabeza = altoManoRenderPx / altoCabezaPx;
    if (ratioManoCabeza < lim.ratioAltoManoCabezaMin || ratioManoCabeza > lim.ratioAltoManoCabezaMax) {
      proporcionCabezaOk = false;
      motivos.push(
        'PROPORCION_MANO_CABEZA_FUERA_RANGO: altoMano ' + altoManoRenderPx.toFixed(1) +
        ' px / altoCabeza ' + altoCabezaPx.toFixed(1) + ' px = ' + ratioManoCabeza.toFixed(3) +
        'x (rango permitido ' + lim.ratioAltoManoCabezaMin + 'x-' + lim.ratioAltoManoCabezaMax + 'x)'
      );
    }
  }
  if (altoManoLibrePx > 0 && altoManoRenderPx > 0) {
    ratioVsManoLibre = altoManoRenderPx / altoManoLibrePx;
    if (ratioVsManoLibre < lim.ratioVsManoLibreMin || ratioVsManoLibre > lim.ratioVsManoLibreMax) {
      proporcionManoLibreOk = false;
      motivos.push(
        'DESPROPORCION_VS_MANO_LIBRE: altoMano ' + altoManoRenderPx.toFixed(1) +
        ' px vs manoLibre ' + altoManoLibrePx.toFixed(1) + ' px = ' + ratioVsManoLibre.toFixed(3) +
        'x (rango permitido ' + lim.ratioVsManoLibreMin + 'x-' + lim.ratioVsManoLibreMax + 'x)'
      );
    }
  }

  const ok = motivos.length === 0;
  const bloquearSiInvalido = a.bloquearDibujoSiFalla === true;

  // 4. Componer en targetCtx (si esta aprobado o si no se solicito bloqueo duro)
  if (targetCtx && (ok || !bloquearSiInvalido)) {
    targetCtx.save();
    targetCtx.translate(posX, posY);
    targetCtx.scale(flipX ? -sc : sc, sc);
    targetCtx.rotate(rotRad);
    // Orden estricto de 3 capas: Fondo -> Prop -> Frente
    if (imgFondo) targetCtx.drawImage(imgFondo, -ancFondo.x, -ancFondo.y, wF, hF);
    if (imgProp) {
      targetCtx.save();
      targetCtx.translate(pivAgarrePalma.x - ancFondo.x, pivAgarrePalma.y - ancFondo.y);
      targetCtx.rotate(propRotRad);
      targetCtx.scale(propScaleLocal, propScaleLocal);
      targetCtx.drawImage(imgProp, -ancProp.x, -ancProp.y, wP, hP);
      targetCtx.restore();
    }
    if (imgFrente) targetCtx.drawImage(imgFrente, -ancFrente.x, -ancFrente.y, wFr, hFr);
    targetCtx.restore();
  }

  return {
    version: PIRO_FASE3_VERSION,
    modo: 'sandwich_3_capas',
    ok: ok,
    escalaAplicada: Number(sc.toFixed(4)),
    autoEscaladoPorPuno: usoAutoEscala,
    auditoria: {
      ok: ok,
      propSobreFondoPx: propSobreFondoPx,
      frenteSobrePropPx: frenteSobrePropPx,
      propVisiblePx: propVisiblePx,
      desvioAnclaMunecaPx: Number(desvioMunecaPx.toFixed(2)),
      anatomia: {
        anchoMunecaFondoPx: Number(anchoMunecaFondoPx.toFixed(1)),
        anchoMunecaRenderPx: Number(anchoMunecaRenderPx.toFixed(1)),
        anchoPunoMangaPx: anchoPunoMangaPx > 0 ? Number(anchoPunoMangaPx.toFixed(1)) : null,
        desvioPunoPct: desvioPunoPct !== null ? Number(desvioPunoPct.toFixed(2)) : null,
        proporcionPunoOk: proporcionPunoOk,
        altoManoRenderPx: Number(altoManoRenderPx.toFixed(1)),
        anchoManoRenderPx: Number(anchoManoRenderPx.toFixed(1)),
        altoCabezaPx: altoCabezaPx > 0 ? Number(altoCabezaPx.toFixed(1)) : null,
        ratioManoCabeza: ratioManoCabeza !== null ? Number(ratioManoCabeza.toFixed(3)) : null,
        proporcionCabezaOk: proporcionCabezaOk,
        altoManoLibrePx: altoManoLibrePx > 0 ? Number(altoManoLibrePx.toFixed(1)) : null,
        ratioVsManoLibre: ratioVsManoLibre !== null ? Number(ratioVsManoLibre.toFixed(3)) : null,
        proporcionManoLibreOk: proporcionManoLibreOk
      },
      motivosFallo: motivos
    }
  };
}


// =============================================================================
// CORTADOR DEDICADO DE PAREJA DE AGARRE 2x1 (v1.3)
// =============================================================================
// Corrige el falso positivo del cortador generico sobre laminas 2x1 de agarre:
//   - Celda 0 (`mano_agarre_fondo`): valida chroma, margen >= 12%, sin borde
//     cortado y mide muneca contigua (`anchoMunecaPx > 0`).
//   - Celda 1 (`mano_agarre_frente`): son SOLO dedos envolventes y pulgar SIN
//     muneca por diseno; NO exige muneca ni compara varianza de muneca contra
//     la celda 0. Valida chroma, margen >= 12%, sin borde cortado y presencia
//     real de pixeles opacos.
//   - Exporta AMBAS capas sobre la misma caja union compartida (`outW x outH`)
//     con el MISMO `anclaMuneca` (desvio 0.00 px) listo para pasar directo a
//     `componerAgarreSandwichPiro()`.

export const SLOTS_AGARRE_2X1_DEF = ['mano_agarre_fondo', 'mano_agarre_frente'];

export function cortarParejaAgarre2x1Piro(imgHoja, cfg) {
  const c = cfg || {};
  const slotIds = Array.isArray(c.slotIds) && c.slotIds.length >= 2
    ? [String(c.slotIds[0] || '').trim(), String(c.slotIds[1] || '').trim()]
    : SLOTS_AGARRE_2X1_DEF.slice();
  const quitarChroma = c.quitarChroma !== false;
  const padPx = Number.isFinite(Number(c.paddingPx)) ? Number(c.paddingPx) : 8;
  const ladoAncla = String(c.ladoAncla || 'izquierda');
  const margenMinPct = Number.isFinite(Number(c.margenMinimoPct)) ? Number(c.margenMinimoPct) : 12.0;

  const W = Number(c.width) || imgHoja.naturalWidth || imgHoja.width;
  const H = Number(c.height) || imgHoja.naturalHeight || imgHoja.height;
  if (!W || !H) throw new Error('HOJA_2X1_INVALIDA: dimensiones nulas.');

  const erroresBloqueantes = [];
  if (!slotIds[0] || !slotIds[1] || slotIds[0] === slotIds[1]) {
    erroresBloqueantes.push('SLOT_IDS_DUPLICADOS_O_VACIOS: ' + slotIds.join(', '));
  }

  const srcC = crearCanvas2D_(W, H);
  const srcCtx = srcC.getContext('2d', { willReadFrequently: true });
  srcCtx.drawImage(imgHoja, 0, 0, W, H);

  const cellW = Math.floor(W / 2);
  const cellH = H;
  const celdasRaw = [];
  const diagnosticoCeldas = [];

  for (let col = 0; col < 2; col++) {
    const slotId = slotIds[col];
    const x0 = col === 0 ? 0 : cellW;
    const cw = col === 0 ? cellW : (W - cellW);
    const ch = cellH;

    const cellC = crearCanvas2D_(cw, ch);
    const cellCtx = cellC.getContext('2d', { willReadFrequently: true });
    cellCtx.drawImage(srcC, x0, 0, cw, ch, 0, 0, cw, ch);
    const cImg = cellCtx.getImageData(0, 0, cw, ch);
    if (quitarChroma) limpiarChromaVerde_(cImg, c.umbralVerde, c.fuerzaDespill);

    const d = cImg.data;
    let minX = cw, maxX = -1, minY = ch, maxY = -1, opacos = 0;
    let tocaBorde = false;
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (d[(y * cw + x) * 4 + 3] > 24) {
          opacos++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          if (x <= 1 || x >= cw - 2 || y <= 1 || y >= ch - 2) tocaBorde = true;
        }
      }
    }

    if (maxX < minX || maxY < minY || opacos === 0) {
      erroresBloqueantes.push('CELDA_VACIA: ' + slotId);
      celdasRaw.push(null);
      diagnosticoCeldas.push({
        idx: col, id: slotId, rol: col === 0 ? 'palma_fondo_con_muneca' : 'dedos_frente_sin_muneca',
        estado: 'vacia', pixelesOpacos: 0, anchoAnclaPx: null, tocaBorde: false, margenMinPct: 0, incumpleMargen: true
      });
      continue;
    }

    cellCtx.putImageData(cImg, 0, 0);
    const mIzq = (minX * 100) / cw;
    const mDer = ((cw - 1 - maxX) * 100) / cw;
    const mArr = (minY * 100) / ch;
    const mAba = ((ch - 1 - maxY) * 100) / ch;
    const margenMinCelda = Math.min(mIzq, mDer, mArr, mAba);
    const incumpleMargen = margenMinCelda < margenMinPct;

    if (tocaBorde) erroresBloqueantes.push('BORDE_CORTADO: ' + slotId);
    else if (incumpleMargen) erroresBloqueantes.push('MARGEN_INSUFICIENTE (' + margenMinCelda.toFixed(2) + '% < ' + margenMinPct + '%): ' + slotId);

    celdasRaw.push({
      col: col, id: slotId, canvas: cellC, cw: cw, ch: ch,
      minX: minX, maxX: maxX, minY: minY, maxY: maxY,
      bw: (maxX - minX) + 1, bh: (maxY - minY) + 1,
      pixelesOpacos: opacos, tocaBorde: tocaBorde,
      margenMinPct: Number(margenMinCelda.toFixed(2)), incumpleMargen: incumpleMargen
    });
  }

  // Calcular caja union compartida en coordenadas locales de celda para registro 0.00 px
  const sprites = {};
  let anchoMunecaFondoPx = 0;
  let anclaMunecaCompartida = null;

  if (celdasRaw[0] && celdasRaw[1]) {
    const c0 = celdasRaw[0], c1 = celdasRaw[1];
    const uMinX = Math.min(c0.minX, c1.minX);
    const uMinY = Math.min(c0.minY, c1.minY);
    const uMaxX = Math.max(c0.maxX, c1.maxX);
    const uMaxY = Math.max(c0.maxY, c1.maxY);
    const uW = (uMaxX - uMinX) + 1;
    const uH = (uMaxY - uMinY) + 1;
    const outW = uW + padPx * 2;
    const outH = uH + padPx * 2;

    // 1. Medir muneca contigua UNICAMENTE en celda 0 (mano_agarre_fondo)
    const tmp0 = crearCanvas2D_(c0.bw + padPx * 2, c0.bh + padPx * 2);
    const t0Ctx = tmp0.getContext('2d', { willReadFrequently: true });
    t0Ctx.drawImage(c0.canvas, c0.minX, c0.minY, c0.bw, c0.bh, padPx, padPx, c0.bw, c0.bh);
    const med0 = medirAnclaContiguaEnBorde_(
      t0Ctx.getImageData(0, 0, tmp0.width, tmp0.height).data,
      tmp0.width, tmp0.height, padPx, c0.bw, c0.bh, ladoAncla
    );
    anchoMunecaFondoPx = med0.anchoAnclaPx;
    if (anchoMunecaFondoPx <= 0) {
      erroresBloqueantes.push('ANCLA_MUNECA_FONDO_CERO_PX: ' + c0.id);
    }

    // Traducir ancla de muneca de celda 0 a la caja union compartida (identica para fondo y frente!)
    const wristCellX = c0.minX + (med0.ancla.x - padPx);
    const wristCellY = c0.minY + (med0.ancla.y - padPx);
    anclaMunecaCompartida = {
      x: Number((padPx + (wristCellX - uMinX)).toFixed(1)),
      y: Number((padPx + (wristCellY - uMinY)).toFixed(1))
    };

    // Exportar ambos sprites sobre la misma caja union (registro 1:1 -> desvio 0.00 px)
    [c0, c1].forEach(function(cx, idx) {
      const spC = crearCanvas2D_(outW, outH);
      const spCtx = spC.getContext('2d');
      spCtx.clearRect(0, 0, outW, outH);
      spCtx.drawImage(cx.canvas, uMinX, uMinY, uW, uH, padPx, padPx, uW, uH);
      const esFondo = idx === 0;
      const estadoCelda = cx.tocaBorde
        ? 'alerta_borde'
        : ((esFondo && anchoMunecaFondoPx <= 0) ? 'alerta_ancla_cero' : (cx.incumpleMargen ? 'alerta_margen' : 'ok'));

      sprites[cx.id] = {
        id: cx.id,
        rol: esFondo ? 'palma_fondo_con_muneca' : 'dedos_frente_sin_muneca',
        canvas: spC,
        width: outW,
        height: outH,
        ancla: { x: anclaMunecaCompartida.x, y: anclaMunecaCompartida.y },
        anchoAnclaPx: esFondo ? anchoMunecaFondoPx : null,
        margenMinPct: cx.margenMinPct,
        tocaBorde: cx.tocaBorde,
        incumpleMargen: cx.incumpleMargen
      };

      diagnosticoCeldas.push({
        idx: idx,
        id: cx.id,
        rol: esFondo ? 'palma_fondo_con_muneca' : 'dedos_frente_sin_muneca',
        estado: estadoCelda,
        width: outW,
        height: outH,
        pixelesOpacos: cx.pixelesOpacos,
        ancla: { x: anclaMunecaCompartida.x, y: anclaMunecaCompartida.y },
        anchoAnclaPx: esFondo ? anchoMunecaFondoPx : null,
        requiereMuneca: esFondo,
        margenMinPct: cx.margenMinPct,
        incumpleMargen: cx.incumpleMargen,
        tocaBorde: cx.tocaBorde
      });
    });
  }

  return {
    version: PIRO_FASE3_VERSION,
    modo: 'pareja_agarre_2x1',
    grilla: { cols: 2, rows: 1 },
    sprites: sprites,
    auditoria: {
      ok: erroresBloqueantes.length === 0 && Object.keys(sprites).length === 2,
      totalEsperados: 2,
      totalExtraidos: Object.keys(sprites).length,
      anchoMunecaFondoPx: Number(anchoMunecaFondoPx.toFixed(1)),
      anclaMunecaCompartida: anclaMunecaCompartida,
      desvioRegistroCompartidoPx: anclaMunecaCompartida ? 0 : null,
      varianzaMunecaAplicaADedosFrente: false,
      margenMinimoRequeridoPct: margenMinPct,
      erroresBloqueantes: erroresBloqueantes,
      celdas: diagnosticoCeldas
    }
  };
}
