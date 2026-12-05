/**
 * PIRO-MANOS 2D · Motor Vectorial de Rig de Manos (5 dedos articulados)
 * Estetica 2D adulta de contorno #000000 limpio, 3 orientaciones (palma/dorso/canto),
 * 16 poses parametricas, micro-vida organica y doble pasada para oclusion de props.
 */

export const POSES_MANO_PIRO = {
  relajada: { nombre: 'Relajada', orient: 'canto', dedos: { pulgar: [0.24, 0.35], indice: [0.22, 0.08], medio: [0.30, 0.03], anular: [0.38, -0.03], menique: [0.46, -0.09] } },
  abierta: { nombre: 'Abierta', orient: 'palma', dedos: { pulgar: [0.06, 0.68], indice: [0.04, 0.24], medio: [0.05, 0.06], anular: [0.07, -0.10], menique: [0.10, -0.26] } },
  saludo: { nombre: 'Saludo', orient: 'palma', dedos: { pulgar: [0.10, 0.62], indice: [0.04, 0.16], medio: [0.04, 0.04], anular: [0.06, -0.08], menique: [0.09, -0.20] } },
  senalar: { nombre: 'Senalar', orient: 'canto', dedos: { pulgar: [0.72, 0.22], indice: [0.02, 0.08], medio: [0.92, -0.02], anular: [0.96, -0.06], menique: [0.98, -0.10] } },
  agarre_cilindro: { nombre: 'Agarre (Mic)', orient: 'palma', agarre: true, dedos: { pulgar: [0.58, 0.42], indice: [0.80, 0.06], medio: [0.84, 0.01], anular: [0.86, -0.04], menique: [0.88, -0.09] } },
  pinza_celular: { nombre: 'Pinza / Movil', orient: 'canto', agarre: true, dedos: { pulgar: [0.46, 0.50], indice: [0.54, 0.10], medio: [0.64, 0.02], anular: [0.72, -0.04], menique: [0.78, -0.10] } },
  puno: { nombre: 'Puno', orient: 'palma', dedos: { pulgar: [0.86, 0.12], indice: [0.98, 0.04], medio: [0.99, 0.00], anular: [0.99, -0.04], menique: [0.99, -0.08] } },
  ok: { nombre: 'OK', orient: 'palma', dedos: { pulgar: [0.64, 0.36], indice: [0.74, 0.14], medio: [0.08, 0.06], anular: [0.10, -0.06], menique: [0.14, -0.18] } },
  paz: { nombre: 'Paz / Dos', orient: 'palma', dedos: { pulgar: [0.76, 0.18], indice: [0.03, 0.22], medio: [0.04, -0.10], anular: [0.94, -0.06], menique: [0.96, -0.10] } },
  pulgar_arriba: { nombre: 'Pulgar Arriba', orient: 'canto', dedos: { pulgar: [0.02, 0.85], indice: [0.96, 0.04], medio: [0.98, 0.00], anular: [0.98, -0.04], menique: [0.98, -0.08] } },
  pecho: { nombre: 'Pecho / Pensar', orient: 'canto', dedos: { pulgar: [0.35, 0.28], indice: [0.36, 0.06], medio: [0.44, 0.01], anular: [0.54, -0.04], menique: [0.64, -0.09] } },
  contar_1: { nombre: 'Contar 1', orient: 'palma', dedos: { pulgar: [0.80, 0.18], indice: [0.02, 0.08], medio: [0.95, 0.00], anular: [0.97, -0.05], menique: [0.98, -0.10] } },
  contar_2: { nombre: 'Contar 2', orient: 'palma', dedos: { pulgar: [0.78, 0.18], indice: [0.02, 0.18], medio: [0.03, -0.06], anular: [0.96, -0.05], menique: [0.98, -0.10] } },
  contar_3: { nombre: 'Contar 3', orient: 'palma', dedos: { pulgar: [0.74, 0.20], indice: [0.02, 0.20], medio: [0.03, 0.04], anular: [0.05, -0.12], menique: [0.96, -0.10] } },
  empujar_plano: { nombre: 'Empujar', orient: 'palma', dedos: { pulgar: [0.12, 0.56], indice: [0.06, 0.12], medio: [0.06, 0.03], anular: [0.08, -0.05], menique: [0.10, -0.14] } },
  halar_gancho: { nombre: 'Halar / Gancho', orient: 'canto', agarre: true, dedos: { pulgar: [0.52, 0.34], indice: [0.68, 0.06], medio: [0.72, 0.01], anular: [0.74, -0.04], menique: [0.76, -0.09] } }
};

export function mapearSlotAPoseManoPiro(clave) {
  const s = String(clave || '').toLowerCase().trim().replace(/^mano_/, '');
  if (!s || s === 'relajada' || s === 'trasera' || s === 'ninguna' || s === 'auto') return 'relajada';
  if (POSES_MANO_PIRO[s]) return s;
  if (s.indexOf('salud') >= 0) return 'saludo';
  if (s.indexOf('abiert') >= 0 || s.indexOf('cantar') >= 0 || s.indexOf('sorpren') >= 0) return 'abierta';
  if (s.indexOf('senal') >= 0 || s.indexOf('indic') >= 0) return 'senalar';
  if (s.indexOf('prop') >= 0 || s.indexOf('micro') >= 0 || s.indexOf('agarre') >= 0) return 'agarre_cilindro';
  if (s.indexOf('telef') >= 0 || s.indexOf('movil') >= 0 || s.indexOf('celul') >= 0) return 'pinza_celular';
  if (s.indexOf('puno') >= 0 || s.indexOf('rabiet') >= 0 || s.indexOf('pate') >= 0) return 'puno';
  if (s.indexOf('pulgar') >= 0) return 'pulgar_arriba';
  if (s.indexOf('pecho') >= 0 || s.indexOf('pensar') >= 0 || s.indexOf('llorar') >= 0) return 'pecho';
  if (s.indexOf('empuj') >= 0) return 'empujar_plano';
  if (s.indexOf('halar') >= 0 || s.indexOf('gancho') >= 0) return 'halar_gancho';
  if (s === 'paz') return 'paz';
  if (s === 'ok') return 'ok';
  return 'relajada';
}

function hexARgbMano(hex) {
  const h = String(hex || '').replace('#', '').trim();
  if (h.length === 3) {
    return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  }
  if (h.length === 6) {
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return [198, 148, 114];
}

function oscurecerHexMano(hex, factor) {
  const rgb = hexARgbMano(hex);
  const k = Math.max(0.2, Math.min(1, Number(factor) || 0.78));
  const toH = function(n) { return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'); };
  return '#' + toH(rgb[0] * k) + toH(rgb[1] * k) + toH(rgb[2] * k);
}

function normalizarTxtMano(txt) {
  return String(txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function inferirPaletaManoDesdeTexto(txt, permitirHex) {
  const raw = String(txt || '');
  if (permitirHex) {
    const mHex = raw.match(/#[0-9a-fA-F]{6}\b/);
    if (mHex) {
      const h = mHex[0].toLowerCase();
      return { base: h, palma: h, dorso: oscurecerHexMano(h, 0.92), explicit: true, regla: 'hex' };
    }
  }
  const s = normalizarTxtMano(raw);
  if (/(doberman|canela|fuego|cobriz|cobre|oxido|caramel|naranja|\btan\b)/.test(s)) {
    return { base: '#c97b42', palma: '#d4894f', dorso: '#ba6c35', explicit: true, regla: 'cobrizo_doberman' };
  }
  if (/(pizarra|border|collie|gris|gray|plata)/.test(s)) {
    return { base: '#d8dde3', palma: '#e4e8ed', dorso: '#6f7b88', explicit: true, regla: 'pizarra' };
  }
  if (/(marfil|crema|blanco|white|beige)/.test(s)) {
    return { base: '#ebe4d6', palma: '#f2ece0', dorso: '#dfd5c3', explicit: true, regla: 'marfil' };
  }
  if (/(cafe|marron|castan|brown|chocolate)/.test(s)) {
    return { base: '#a16b47', palma: '#b57e59', dorso: '#8c5939', explicit: true, regla: 'cafe' };
  }
  if (/(moren|triguen|bronce)/.test(s)) {
    return { base: '#c68f6a', palma: '#d4a07d', dorso: '#b8805d', explicit: true, regla: 'moreno' };
  }
  if (/(negro|azabache|carbon|oscuro)/.test(s)) {
    return { base: '#3b3736', palma: '#5c4b42', dorso: '#333030', explicit: true, regla: 'oscuro' };
  }
  return { base: '#d6a580', palma: '#dfaf8c', dorso: '#c89772', explicit: false, regla: 'fallback' };
}

export function extraerEstiloManoPersonajePiro(personaje, moldes, pivBase) {
  const p = personaje || {};
  const est = (p.estilo_mano && typeof p.estilo_mano === 'object') ? p.estilo_mano : {};
  const enc = (p.encuesta_v2 && typeof p.encuesta_v2 === 'object') ? p.encuesta_v2 : {};
  const gRaw = String(enc.guantes_manos || '').trim();
  const gNorm = normalizarTxtMano(gRaw);
  const niegaGuante = /\b(sin\s+guantes|ningun[oa]?|no\s+usa|no\s+lleva|descubiert[ao]s?|desnud[ao]s?|none|no\s+gloves|bare)\b/.test(gNorm);
  const mencionaPrendaGuante = /\b(guantes?|miton(?:es)?|manoplas?|gloves?|mittens?|vendajes?|vendas?|wraps?|munequeras?|protesis)\b/.test(gNorm);
  const palGuante = (gRaw && !niegaGuante && mencionaPrendaGuante) ? inferirPaletaManoDesdeTexto(gRaw, true) : { explicit: false, regla: '' };
  const txtFicha = [p.raza, enc.subespecie_raza, enc.patron_manchas, enc.tono_piel_pelaje, p.pelaje, gRaw].filter(Boolean).join(' ');
  const palFicha = inferirPaletaManoDesdeTexto(txtFicha, false);
  const pal = palGuante.explicit ? palGuante : palFicha;
  const esHex = function(v) { return Boolean(v && /^#[0-9a-fA-F]{3,6}$/.test(String(v).trim())); };
  const hayEstManual = esHex(est.colorBase) || esHex(est.colorPalma) || esHex(est.colorDorso);
  const colorBase = esHex(est.colorBase) ? est.colorBase.toLowerCase() : pal.base;
  const colorPalma = esHex(est.colorPalma) ? est.colorPalma.toLowerCase() : (esHex(est.colorBase) ? est.colorBase.toLowerCase() : pal.palma);
  const colorDorso = esHex(est.colorDorso) ? est.colorDorso.toLowerCase() : (esHex(est.colorBase) ? oscurecerHexMano(est.colorBase, 0.92) : pal.dorso);
  const colorSombra = est.colorSombra || oscurecerHexMano(colorBase, 0.84);
  const colorLinea = est.colorLinea || '#0a0a0c';
  const origen = hayEstManual ? 'estilo_mano' : (palGuante.explicit ? ('guantes:' + palGuante.regla) : (palFicha.explicit ? ('inferencia:' + palFicha.regla) : 'fallback'));
  let escalaAuto = 0.88;
  const zs = moldes && moldes.cabeza_base && moldes.cabeza_base.zonas ? moldes.cabeza_base.zonas : null;
  const cajaM = zs && ((zs.mano && zs.mano.caja) || (zs.mano_tras && zs.mano_tras.caja));
  if (cajaM && cajaM.h > 30) {
    escalaAuto = Math.max(0.56, Math.min(1.06, cajaM.h / 156));
  } else if (pivBase && pivBase.codo_delantero && pivBase.mano_delantera) {
    const lAnt = Math.hypot(pivBase.mano_delantera.x - pivBase.codo_delantero.x, pivBase.mano_delantera.y - pivBase.codo_delantero.y);
    if (lAnt > 60) escalaAuto = Math.max(0.60, Math.min(1.04, (lAnt * 0.48) / 122));
  }
  const escala = Number(est.escala) > 0.4 ? Number(est.escala) : Number(escalaAuto.toFixed(3));
  const grosorLinea = Number(est.grosorLinea) > 1 ? Number(est.grosorLinea) : Math.max(2.2, Math.min(3.5, 2.75 * escala));
  return { colorBase: colorBase, colorPalma: colorPalma, colorDorso: colorDorso, colorSombra: colorSombra, colorLinea: colorLinea, grosorLinea: grosorLinea, escala: escala, origen: origen };
}

export function evaluarPoseManoPiro(poseId, tSeg, opts) {
  const o = opts || {};
  const id = mapearSlotAPoseManoPiro(poseId);
  const def = POSES_MANO_PIRO[id] || POSES_MANO_PIRO.relajada;
  const t = Math.max(0, Number(tSeg) || 0);
  const orient = (o.orientacion === 'palma' || o.orientacion === 'dorso' || o.orientacion === 'canto') ? o.orientacion : (def.orient || 'canto');
  const ampH = o.hablando ? Math.max(0.12, Math.min(1, Number(o.ampHabla) || 0.35)) : 0;
  const esLadoTras = o.lado === 'trasero';
  const faseBase = esLadoTras ? 1.4 : 0.0;
  const ov = (o.dedosOverride && typeof o.dedosOverride === 'object') ? o.dedosOverride : null;
  const nombres = ['pulgar', 'indice', 'medio', 'anular', 'menique'];
  const dedos = {};
  for (let i = 0; i < nombres.length; i++) {
    const nm = nombres[i];
    const basePar = (def.dedos && def.dedos[nm]) ? def.dedos[nm] : [0.25, 0];
    let flex = Number(basePar[0]) || 0;
    let spread = Number(basePar[1]) || 0;
    if (ov && typeof ov[nm] === 'number') flex = Math.max(0, Math.min(1, ov[nm]));
    const lag = i * 0.28;
        const microResp = Math.sin(t * 1.35 - lag + faseBase) * 0.015;
    let hablaExtra = 0;
    if (ampH > 0 && !def.agarre && id !== 'puno') {
      const ondaH = Math.sin(t * 2.8 - lag * 1.1 + faseBase);
      hablaExtra = -ampH * (0.12 + ondaH * 0.06) * (nm === 'pulgar' ? 0.55 : 1.0);
      spread += ampH * (nm === 'indice' ? 0.09 : (nm === 'menique' ? -0.09 : 0.02)) * (0.5 + 0.5 * ondaH);
    }
    if (o.actuacion === 'saludar' && !esLadoTras) {
      spread += Math.sin(t * 6.5 - lag) * 0.04;
    } else if (o.actuacion === 'caminar' || o.actuacion === 'correr') {
      flex += 0.14 + Math.sin(t * 5.5 - lag + faseBase) * 0.05;
    }
    dedos[nm] = {
      flex: Math.max(0, Math.min(1, flex + microResp + hablaExtra)),
      spread: Math.max(-0.55, Math.min(0.95, spread))
    };
  }
  return { poseId: id, orientacion: orient, agarre: Boolean(def.agarre), dedos: dedos };
}

function calcularPuntosDedo(baseX, baseY, angBase, lens, flex, dirCurl, foreshorten) {
  const f = Math.max(0, Math.min(1, flex));
    const kShort = foreshorten ? (1 - f * (f > 0.65 ? 0.64 : 0.42)) : (1 - f * (f > 0.72 ? 0.34 : 0.16));
  const a0 = angBase + dirCurl * f * 0.28;
  const a1 = a0 + dirCurl * f * (foreshorten ? 0.22 : 0.72);
  const a2 = a1 + dirCurl * f * (foreshorten ? 0.18 : 0.62);
  const p0 = { x: baseX, y: baseY };
  const p1 = { x: p0.x + Math.sin(a0) * lens[0] * kShort, y: p0.y + Math.cos(a0) * lens[0] * kShort };
  const p2 = { x: p1.x + Math.sin(a1) * lens[1] * kShort, y: p1.y + Math.cos(a1) * lens[1] * kShort };
  if (lens.length < 3) return [p0, p1, p2];
  const p3 = { x: p2.x + Math.sin(a2) * lens[2] * kShort, y: p2.y + Math.cos(a2) * lens[2] * kShort };
  return [p0, p1, p2, p3];
}

function trazarDedoTaper(ctx, pts, ancho, col, extraW) {
  if (!pts || pts.length < 2) return;
  const factors = pts.length >= 4 ? [1.0, 0.87, 0.74] : [1.0, 0.80];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = col;
  for (let i = 0; i < pts.length - 1; i++) {
    ctx.lineWidth = Math.max(2, ancho * (factors[i] || 0.76) + extraW);
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

function trazarDedoAislado(ctx, pts, ancho, colFill, colLine, lineW) {
  trazarDedoTaper(ctx, pts, ancho, colLine, lineW * 1.9);
  trazarDedoTaper(ctx, pts, ancho, colFill, 0);
}

function trazarPathPalma(ctx, sc, thSign, orient, hPalm) {
  const wTop = 16.5 * sc;
  const wBot = (orient === 'canto' ? 19.5 : 24.5) * sc;
  const yTop = -12 * sc;
  ctx.beginPath();
  ctx.moveTo(-wTop * thSign, yTop);
  ctx.quadraticCurveTo(wTop * 0.1 * thSign, yTop - 3.5 * sc, wTop * 0.92 * thSign, yTop + 2.5 * sc);
  ctx.bezierCurveTo(wBot * 1.12 * thSign, hPalm * 0.34, wBot * 1.04 * thSign, hPalm * 0.82, wBot * 0.78 * thSign, hPalm);
  ctx.quadraticCurveTo(0, hPalm + 5 * sc, -wBot * 0.84 * thSign, hPalm - 2.5 * sc);
  ctx.bezierCurveTo(-wBot * 1.02 * thSign, hPalm * 0.64, -wTop * 1.06 * thSign, hPalm * 0.22, -wTop * thSign, yTop);
  ctx.closePath();
}

function dibujarGrupoUnificadoPalma(ctx, sc, thSign, orient, hPalm, est, colOrient, dedosGrupo, inclPulgar, ptsPulgar) {
  const lw = est.grosorLinea;
  // 1. Pasada de silueta negra unificada (sin linea divisoria en nudillos)
  ctx.save();
  trazarPathPalma(ctx, sc, thSign, orient, hPalm);
  ctx.strokeStyle = est.colorLinea;
  ctx.lineWidth = lw * 1.95;
  ctx.lineJoin = 'round';
  ctx.stroke();
  dedosGrupo.forEach(function(dg) { trazarDedoTaper(ctx, dg.pts, dg.sp.w, est.colorLinea, lw * 1.9); });
  if (inclPulgar && ptsPulgar) trazarDedoTaper(ctx, ptsPulgar, 11.4 * sc, est.colorLinea, lw * 1.9);
  // 2. Pasada de relleno plano continuo
  dedosGrupo.forEach(function(dg) {
    const cD = (dg.sp.bg && orient === 'canto') ? est.colorSombra : colOrient;
    trazarDedoTaper(ctx, dg.pts, dg.sp.w, cD, 0);
  });
  trazarPathPalma(ctx, sc, thSign, orient, hPalm);
  ctx.fillStyle = colOrient;
  ctx.fill();
  if (orient === 'palma') {
    ctx.save();
    trazarPathPalma(ctx, sc, thSign, orient, hPalm);
    ctx.clip();
    ctx.fillStyle = oscurecerHexMano(colOrient, 0.90);
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.ellipse(2 * sc * thSign, hPalm * 0.54, 15 * sc, hPalm * 0.30, 0.1 * thSign, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (inclPulgar && ptsPulgar) trazarDedoTaper(ctx, ptsPulgar, 11.4 * sc, colOrient, 0);
  ctx.restore();
}

export function dibujarManoRigPiro(ctx, opts) {
  if (!ctx) return 0;
  const o = opts || {};
  const est = o.estilo || { colorBase: '#c88d64', colorSombra: '#9a6845', colorLinea: '#0a0a0c', grosorLinea: 2.7, escala: 0.9 };
  const pose = o.pose || evaluarPoseManoPiro('relajada', 0, o);
  const sc = est.escala || 0.9;
  const orient = pose.orientacion || 'canto';
  const esTras = o.lado === 'trasero';
  const thSign = (esTras ? -1 : 1) * (orient === 'dorso' ? -1 : 1);
  const pasada = o.pasada || 'completa';
  const esPalma = orient === 'palma';
  const esCanto = orient === 'canto';
  const hPalm = 49 * sc;
  const spanX = (esCanto ? 15.5 : 21) * sc;
  const dirCurl = esCanto ? (-thSign * 0.92) : (esPalma ? (-thSign * 0.32) : (thSign * 0.30));

  const specs = [
    { id: 'menique', x: -spanX * 0.80 * thSign, y: hPalm - 4.5 * sc, w: 8.6 * sc, lens: [17 * sc, 12.5 * sc, 10 * sc], ang0: -0.20 * thSign, bg: true },
    { id: 'anular', x: -spanX * 0.27 * thSign, y: hPalm - 1 * sc, w: 9.4 * sc, lens: [21 * sc, 15 * sc, 11.5 * sc], ang0: -0.06 * thSign, bg: true },
    { id: 'medio', x: spanX * 0.25 * thSign, y: hPalm + 0.5 * sc, w: 10.0 * sc, lens: [24 * sc, 16.5 * sc, 12.5 * sc], ang0: 0.05 * thSign, bg: false },
    { id: 'indice', x: spanX * 0.76 * thSign, y: hPalm - 2 * sc, w: 9.6 * sc, lens: [21 * sc, 15 * sc, 11.5 * sc], ang0: 0.15 * thSign, bg: false }
  ];

  const dMap = pose.dedos || {};
  const dedoGeom = specs.map(function(sp) {
    const st = dMap[sp.id] || { flex: 0.25, spread: 0 };
    const ang = sp.ang0 + st.spread * thSign;
    const pts = calcularPuntosDedo(sp.x, sp.y, ang, sp.lens, st.flex, dirCurl, esPalma);
    return { sp: sp, flex: st.flex, pts: pts };
  });

  const esPuno = pose.poseId === 'puno';
  const stPul = dMap.pulgar || { flex: 0.25, spread: 0.35 };
  const angPul = esPuno ? (0.24 * thSign) : ((0.44 + stPul.spread * 0.62) * thSign);
  const ptsPulgar = calcularPuntosDedo(spanX * 0.82 * thSign, hPalm * (esPuno ? 0.54 : 0.38), angPul, [19.5 * sc, 16 * sc], stPul.flex, -thSign * (esPuno ? 1.15 : 0.82), false);
  const colOrient = orient === 'dorso' ? (est.colorDorso || est.colorBase) : (orient === 'palma' ? (est.colorPalma || est.colorBase) : est.colorBase);

  const dibDedoFrente = function(dg) {
    const col = (dg.sp.bg && esCanto) ? est.colorSombra : colOrient;
    trazarDedoAislado(ctx, dg.pts, dg.sp.w, col, est.colorLinea, est.grosorLinea * 0.92);
  };
  const dibPulgarFrente = function() {
    trazarDedoAislado(ctx, ptsPulgar, 11.2 * sc, colOrient, est.colorLinea, est.grosorLinea * 0.92);
  };

  if (pasada === 'trasera') {
    const extT = dedoGeom.filter(function(dg) { return dg.flex < 0.48; });
    dibujarGrupoUnificadoPalma(ctx, sc, thSign, orient, hPalm, est, colOrient, extT, orient === 'dorso', ptsPulgar);
    return 1;
  }

  if (pasada === 'frontal') {
    dedoGeom.forEach(function(dg) { if (dg.flex >= 0.48) dibDedoFrente(dg); });
    if (orient !== 'dorso') dibPulgarFrente();
    return 1;
  }

  if (orient === 'dorso') {
    dibujarGrupoUnificadoPalma(ctx, sc, thSign, orient, hPalm, est, colOrient, dedoGeom, true, ptsPulgar);
  } else {
    const limFlex = esPalma ? 0.52 : 0.62;
    const extG = dedoGeom.filter(function(dg) { return dg.flex < limFlex; });
    const doblG = dedoGeom.filter(function(dg) { return dg.flex >= limFlex; });
    dibujarGrupoUnificadoPalma(ctx, sc, thSign, orient, hPalm, est, colOrient, extG, stPul.flex < 0.42, ptsPulgar);
    doblG.forEach(dibDedoFrente);
    if (stPul.flex >= 0.42) dibPulgarFrente();
  }
  return 1;
}
