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
  const r = Math.round(rgb[0] * k), g = Math.round(rgb[1] * k), b = Math.round(rgb[2] * k);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function inferirColorDesdeTextoMano(txt) {
  const raw = String(txt || '');
  const idxH = raw.indexOf('#');
  if (idxH >= 0 && raw.length >= idxH + 7) {
    const cand = raw.slice(idxH, idxH + 7);
    if (/^#[0-9a-fA-F]{6}$/.test(cand)) return cand;
  }
  const s = raw.toLowerCase();
  if (s.indexOf('doberman') >= 0 || s.indexOf('canela') >= 0 || s.indexOf('fuego') >= 0 || s.indexOf('tan') >= 0) return '#b9723c';
  if (s.indexOf('cobriz') >= 0 || s.indexOf('cobre') >= 0 || s.indexOf('naranja') >= 0) return '#c87743';
  if (s.indexOf('pizarra') >= 0 || s.indexOf('border') >= 0 || s.indexOf('gris') >= 0 || s.indexOf('gray') >= 0) return '#d8dde3';
  if (s.indexOf('marfil') >= 0 || s.indexOf('crema') >= 0 || s.indexOf('blanco') >= 0 || s.indexOf('white') >= 0) return '#ebe4d6';
  if (s.indexOf('negro') >= 0 || s.indexOf('azabache') >= 0 || s.indexOf('carbon') >= 0) return '#3b3736';
  if (s.indexOf('cafe') >= 0 || s.indexOf('marron') >= 0 || s.indexOf('castan') >= 0 || s.indexOf('brown') >= 0) return '#8d5b3e';
  if (s.indexOf('moren') >= 0 || s.indexOf('triguen') >= 0) return '#c48d69';
  if (s.indexOf('oscuro') >= 0) return '#754c36';
  return '#d6a580';
}

export function extraerEstiloManoPersonajePiro(personaje, moldes, pivBase) {
  const p = personaje || {};
  const est = (p.estilo_mano && typeof p.estilo_mano === 'object') ? p.estilo_mano : {};
  const enc = (p.encuesta_v2 && typeof p.encuesta_v2 === 'object') ? p.encuesta_v2 : {};
  const txtCol = [est.colorBase, enc.guantes_manos, enc.tono_piel_pelaje, enc.patron_manchas, p.pelaje, p.raza].filter(Boolean).join(' ');
  const colorBase = (est.colorBase && /^#[0-9a-fA-F]{3,6}$/.test(est.colorBase)) ? est.colorBase : inferirColorDesdeTextoMano(txtCol);
  const colorSombra = est.colorSombra || oscurecerHexMano(colorBase, 0.78);
  const colorLinea = est.colorLinea || '#0a0a0c';
  let escalaAuto = 1.0;
  const zs = moldes && moldes.cabeza_base && moldes.cabeza_base.zonas ? moldes.cabeza_base.zonas : null;
  const cajaM = zs && ((zs.mano && zs.mano.caja) || (zs.mano_tras && zs.mano_tras.caja));
  if (cajaM && cajaM.h > 30) {
    escalaAuto = Math.max(0.68, Math.min(1.42, cajaM.h / 128));
  } else if (pivBase && pivBase.codo_delantero && pivBase.mano_delantera) {
    const lAnt = Math.hypot(pivBase.mano_delantera.x - pivBase.codo_delantero.x, pivBase.mano_delantera.y - pivBase.codo_delantero.y);
    if (lAnt > 60) escalaAuto = Math.max(0.72, Math.min(1.35, (lAnt * 0.58) / 122));
  }
  const escala = Number(est.escala) > 0.4 ? Number(est.escala) : Number(escalaAuto.toFixed(3));
  const grosorLinea = Number(est.grosorLinea) > 1 ? Number(est.grosorLinea) : Math.max(2.6, Math.min(4.2, 3.2 * escala));
  return { colorBase: colorBase, colorSombra: colorSombra, colorLinea: colorLinea, grosorLinea: grosorLinea, escala: escala };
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
    const microResp = Math.sin(t * 2.1 - lag + faseBase) * 0.032;
    let hablaExtra = 0;
    if (ampH > 0 && !def.agarre && id !== 'puno') {
      const ondaH = Math.sin(t * 5.2 - lag * 1.4 + faseBase);
      hablaExtra = -ampH * (0.14 + ondaH * 0.08) * (nm === 'pulgar' ? 0.6 : 1.0);
      spread += ampH * (nm === 'indice' ? 0.08 : (nm === 'menique' ? -0.08 : 0.02)) * (0.5 + 0.5 * ondaH);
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
  const kShort = foreshorten ? (1 - f * 0.42) : (1 - f * 0.14);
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

function trazarDedoContinuo(ctx, pts, ancho, colFill, colLine, lineW, esSombra) {
  if (!pts || pts.length < 2) return;
  const dibujarCurva = function() {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  };
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  dibujarCurva();
  ctx.strokeStyle = colLine;
  ctx.lineWidth = ancho + lineW * 2;
  ctx.stroke();
  dibujarCurva();
  ctx.strokeStyle = esSombra ? colFill : colFill;
  ctx.lineWidth = ancho;
  ctx.stroke();
  if (pts.length >= 3) {
    ctx.strokeStyle = 'rgba(0,0,0,0.22)';
    ctx.lineWidth = Math.max(1.2, lineW * 0.48);
    ctx.beginPath();
    ctx.arc(pts[1].x, pts[1].y, ancho * 0.22, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  ctx.restore();
}

function dibujarPalmaBase(ctx, sc, thSign, orient, est) {
  const wTop = 18 * sc;
  const wBot = (orient === 'canto' ? 21 : 27) * sc;
  const hPalm = 56 * sc;
  const yTop = -8 * sc;
  const buildPath = function() {
    ctx.beginPath();
    ctx.moveTo(-wTop * thSign, yTop);
    ctx.quadraticCurveTo(wTop * 0.1 * thSign, yTop - 4 * sc, wTop * 0.92 * thSign, yTop + 3 * sc);
    ctx.bezierCurveTo(wBot * 1.16 * thSign, hPalm * 0.34, wBot * 1.06 * thSign, hPalm * 0.80, wBot * 0.78 * thSign, hPalm);
    ctx.quadraticCurveTo(0, hPalm + 7 * sc, -wBot * 0.86 * thSign, hPalm - 3 * sc);
    ctx.bezierCurveTo(-wBot * 1.04 * thSign, hPalm * 0.64, -wTop * 1.08 * thSign, hPalm * 0.22, -wTop * thSign, yTop);
    ctx.closePath();
  };
  ctx.save();
  buildPath();
  ctx.fillStyle = est.colorBase;
  ctx.fill();
  if (orient === 'palma') {
    ctx.save();
    buildPath();
    ctx.clip();
    ctx.fillStyle = est.colorSombra;
    ctx.globalAlpha = 0.46;
    ctx.beginPath();
    ctx.ellipse(3 * sc * thSign, hPalm * 0.56, wBot * 0.66, hPalm * 0.34, 0.12 * thSign, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = Math.max(1.4, est.grosorLinea * 0.55);
    ctx.beginPath();
    ctx.moveTo(wBot * 0.45 * thSign, hPalm * 0.36);
    ctx.quadraticCurveTo(0, hPalm * 0.56, -wBot * 0.48 * thSign, hPalm * 0.72);
    ctx.stroke();
    ctx.restore();
  }
  buildPath();
  ctx.strokeStyle = est.colorLinea;
  ctx.lineWidth = est.grosorLinea;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.restore();
}

export function dibujarManoRigPiro(ctx, opts) {
  if (!ctx) return 0;
  const o = opts || {};
  const est = o.estilo || { colorBase: '#c88d64', colorSombra: '#9a6845', colorLinea: '#0a0a0c', grosorLinea: 3.2, escala: 1 };
  const pose = o.pose || evaluarPoseManoPiro('relajada', 0, o);
  const sc = est.escala || 1;
  const orient = pose.orientacion || 'canto';
  const esTras = o.lado === 'trasero';
  const thSign = (esTras ? -1 : 1) * (orient === 'dorso' ? -1 : 1);
  const pasada = o.pasada || 'completa';
  const esPalma = orient === 'palma';
  const esCanto = orient === 'canto';
  const hPalm = 55 * sc;
  const spanX = (esCanto ? 17 : 23) * sc;
  const dirCurl = esCanto ? (-thSign * 0.92) : (esPalma ? (-thSign * 0.32) : (thSign * 0.30));

  const specs = [
    { id: 'menique', x: -spanX * 0.82 * thSign, y: hPalm - 5 * sc, w: 9.8 * sc, lens: [19 * sc, 14 * sc, 11 * sc], ang0: -0.22 * thSign, bg: true },
    { id: 'anular', x: -spanX * 0.28 * thSign, y: hPalm - 1 * sc, w: 10.6 * sc, lens: [24 * sc, 17 * sc, 13 * sc], ang0: -0.07 * thSign, bg: true },
    { id: 'medio', x: spanX * 0.26 * thSign, y: hPalm + 1 * sc, w: 11.2 * sc, lens: [27 * sc, 19 * sc, 14 * sc], ang0: 0.05 * thSign, bg: false },
    { id: 'indice', x: spanX * 0.78 * thSign, y: hPalm - 2 * sc, w: 10.8 * sc, lens: [24 * sc, 17 * sc, 13 * sc], ang0: 0.16 * thSign, bg: false }
  ];

  const dMap = pose.dedos || {};
  const dedoGeom = specs.map(function(sp) {
    const st = dMap[sp.id] || { flex: 0.25, spread: 0 };
    const ang = sp.ang0 + st.spread * thSign;
    const pts = calcularPuntosDedo(sp.x, sp.y, ang, sp.lens, st.flex, dirCurl, esPalma);
    return { sp: sp, flex: st.flex, pts: pts };
  });

  const stPul = dMap.pulgar || { flex: 0.25, spread: 0.35 };
  const angPul = (0.48 + stPul.spread * 0.65) * thSign;
  const ptsPulgar = calcularPuntosDedo(spanX * 0.88 * thSign, hPalm * 0.40, angPul, [22 * sc, 18 * sc], stPul.flex, -thSign * 0.85, false);

  const dibDedo = function(dg) {
    const col = (dg.sp.bg && esCanto) ? est.colorSombra : est.colorBase;
    trazarDedoContinuo(ctx, dg.pts, dg.sp.w, col, est.colorLinea, est.grosorLinea, dg.sp.bg);
  };
  const dibPulgar = function() {
    trazarDedoContinuo(ctx, ptsPulgar, 12.2 * sc, est.colorBase, est.colorLinea, est.grosorLinea, false);
  };

  if (pasada === 'trasera') {
    dedoGeom.forEach(function(dg) { if (dg.flex < 0.48) dibDedo(dg); });
    dibujarPalmaBase(ctx, sc, thSign, orient, est);
    if (orient === 'dorso') dibPulgar();
    return 1;
  }

  if (pasada === 'frontal') {
    dedoGeom.forEach(function(dg) { if (dg.flex >= 0.48) dibDedo(dg); });
    if (orient !== 'dorso') dibPulgar();
    return 1;
  }

  // Pasada completa con orden Z anatomico segun orientacion y flexion
  if (orient === 'dorso') {
    dibPulgar();
    dedoGeom.forEach(dibDedo);
    dibujarPalmaBase(ctx, sc, thSign, orient, est);
  } else if (esPalma) {
    dedoGeom.forEach(function(dg) { if (dg.flex < 0.52) dibDedo(dg); });
    dibujarPalmaBase(ctx, sc, thSign, orient, est);
    dedoGeom.forEach(function(dg) { if (dg.flex >= 0.52) dibDedo(dg); });
    dibPulgar();
  } else {
    dedoGeom.slice(0, 3).forEach(function(dg) { if (dg.flex < 0.62) dibDedo(dg); });
    dibujarPalmaBase(ctx, sc, thSign, orient, est);
    dedoGeom.slice(0, 3).forEach(function(dg) { if (dg.flex >= 0.62) dibDedo(dg); });
    dibDedo(dedoGeom[3]);
    dibPulgar();
  }
  return 1;
}
