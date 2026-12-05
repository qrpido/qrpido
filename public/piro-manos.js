/**
 * PIRO-MANOS 2D · Motor Vectorial de Rig de Manos (5 dedos articulados)
 * Estetica 2D adulta de contorno #000000 limpio, 3 orientaciones (palma/dorso/canto),
 * 16 poses parametricas, micro-vida organica y doble pasada para oclusion de props.
 */

export const POSES_MANO_PIRO = {
  relajada: { nombre: 'Relajada', orient: 'canto', dedos: { pulgar: [0.22, 0.24], indice: [0.18, 0.04], medio: [0.30, 0.00], anular: [0.42, -0.04], menique: [0.54, -0.08] } },
  abierta: { nombre: 'Abierta', orient: 'palma', dedos: { pulgar: [0.10, 0.44], indice: [0.06, 0.13], medio: [0.08, 0.03], anular: [0.12, -0.05], menique: [0.18, -0.13] } },
  saludo: { nombre: 'Saludo', orient: 'palma', dedos: { pulgar: [0.12, 0.40], indice: [0.05, 0.09], medio: [0.05, 0.02], anular: [0.07, -0.04], menique: [0.11, -0.10] } },
  senalar: { nombre: 'Senalar', orient: 'canto', dedos: { pulgar: [0.68, 0.18], indice: [0.04, 0.04], medio: [0.94, -0.02], anular: [0.96, -0.05], menique: [0.98, -0.08] } },
  agarre_cilindro: { nombre: 'Agarre (Mic)', orient: 'palma', agarre: true, cilindro: true, dedos: { pulgar: [0.56, 0.34], indice: [0.84, 0.04], medio: [0.86, 0.00], anular: [0.88, -0.04], menique: [0.90, -0.07] } },
  pinza_celular: { nombre: 'Pinza / Movil', orient: 'canto', agarre: true, dedos: { pulgar: [0.42, 0.38], indice: [0.48, 0.06], medio: [0.62, 0.01], anular: [0.74, -0.04], menique: [0.82, -0.08] } },
  puno: { nombre: 'Puno', orient: 'palma', cilindro: true, dedos: { pulgar: [0.88, 0.12], indice: [0.98, 0.02], medio: [0.99, 0.00], anular: [0.99, -0.03], menique: [0.99, -0.06] } },
  ok: { nombre: 'OK', orient: 'palma', dedos: { pulgar: [0.62, 0.32], indice: [0.72, 0.10], medio: [0.10, 0.05], anular: [0.14, -0.04], menique: [0.20, -0.12] } },
  paz: { nombre: 'Paz / Dos', orient: 'palma', dedos: { pulgar: [0.74, 0.16], indice: [0.04, 0.18], medio: [0.05, -0.08], anular: [0.94, -0.05], menique: [0.96, -0.08] } },
  pulgar_arriba: { nombre: 'Pulgar Arriba', orient: 'canto', dedos: { pulgar: [0.03, 0.72], indice: [0.96, 0.03], medio: [0.98, 0.00], anular: [0.98, -0.03], menique: [0.98, -0.06] } },
  pecho: { nombre: 'Pecho / Pensar', orient: 'canto', dedos: { pulgar: [0.30, 0.22], indice: [0.26, 0.04], medio: [0.34, 0.00], anular: [0.44, -0.04], menique: [0.54, -0.08] } },
  contar_1: { nombre: 'Contar 1', orient: 'palma', dedos: { pulgar: [0.78, 0.16], indice: [0.03, 0.06], medio: [0.95, 0.00], anular: [0.97, -0.04], menique: [0.98, -0.08] } },
  contar_2: { nombre: 'Contar 2', orient: 'palma', dedos: { pulgar: [0.76, 0.16], indice: [0.03, 0.15], medio: [0.04, -0.05], anular: [0.96, -0.04], menique: [0.98, -0.08] } },
  contar_3: { nombre: 'Contar 3', orient: 'palma', dedos: { pulgar: [0.72, 0.18], indice: [0.03, 0.16], medio: [0.04, 0.03], anular: [0.06, -0.09], menique: [0.96, -0.08] } },
  empujar_plano: { nombre: 'Empujar', orient: 'palma', dedos: { pulgar: [0.12, 0.42], indice: [0.06, 0.08], medio: [0.06, 0.02], anular: [0.08, -0.04], menique: [0.11, -0.10] } },
  halar_gancho: { nombre: 'Halar / Gancho', orient: 'canto', agarre: true, cilindro: true, dedos: { pulgar: [0.52, 0.30], indice: [0.72, 0.04], medio: [0.76, 0.00], anular: [0.78, -0.04], menique: [0.80, -0.08] } }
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
    const clampM = function(v, mn, mx, def) { const n = Number(v); return Number.isFinite(n) ? Math.max(mn, Math.min(mx, n)) : def; };
  const escala = Number(est.escala) > 0.4 ? clampM(est.escala, 0.45, 1.45, escalaAuto) : Number(escalaAuto.toFixed(3));
  const grosorLinea = Number(est.grosorLinea) > 1 ? clampM(est.grosorLinea, 1.4, 5.5, 2.75 * escala) : Number(Math.max(2.1, Math.min(3.4, 2.65 * escala)).toFixed(2));
  return {
    colorBase: colorBase, colorPalma: colorPalma, colorDorso: colorDorso, colorSombra: colorSombra, colorLinea: colorLinea,
    grosorLinea: grosorLinea, escala: escala, origen: origen,
    dx: clampM(est.dx, -45, 45, 0),
    dy: clampM(est.dy, -45, 45, 0),
    rot: clampM(est.rot, -90, 90, 0),
    propDx: clampM(est.propDx, -60, 60, 0),
    propDy: clampM(est.propDy, -60, 60, 0),
    propRot: clampM(est.propRot, -90, 90, 0),
    propEscala: clampM(est.propEscala, 0.45, 1.85, 1.0)
  };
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
    return { poseId: id, orientacion: orient, agarre: Boolean(def.agarre), cilindro: Boolean(def.cilindro), dedos: dedos };
}

function calcularPuntosDedo(baseX, baseY, angBase, lens, flex, dirCurl, foreshorten) {
  const f = Math.max(0, Math.min(1, flex));
  const kShort = foreshorten ? (1 - f * (f > 0.65 ? 0.62 : 0.38)) : (1 - f * (f > 0.72 ? 0.30 : 0.14));
  const a0 = angBase + dirCurl * f * 0.24;
  const a1 = a0 + dirCurl * f * (foreshorten ? 0.20 : 0.64);
  const a2 = a1 + dirCurl * f * (foreshorten ? 0.16 : 0.54);
  const p0 = { x: baseX, y: baseY };
  const p1 = { x: p0.x + Math.sin(a0) * lens[0] * kShort, y: p0.y + Math.cos(a0) * lens[0] * kShort };
  const p2 = { x: p1.x + Math.sin(a1) * lens[1] * kShort, y: p1.y + Math.cos(a1) * lens[1] * kShort };
  if (lens.length < 3) return [p0, p1, p2];
  const p3 = { x: p2.x + Math.sin(a2) * lens[2] * kShort, y: p2.y + Math.cos(a2) * lens[2] * kShort };
  return [p0, p1, p2, p3];
}

function muestrearCurvaOrganica(pts, pasos) {
  const n = Math.max(4, pasos || 8);
  const out = [];
  if (pts.length === 3) {
    const a = pts[0], b = pts[1], c = pts[2];
    for (let i = 0; i <= n; i++) {
      const t = i / n, om = 1 - t;
      out.push({ x: om * om * a.x + 2 * om * t * b.x + t * t * c.x, y: om * om * a.y + 2 * om * t * b.y + t * t * c.y, t: t });
    }
    return out;
  }
  const a = pts[0], b = pts[1], c = pts[2], d = pts[3];
  for (let i = 0; i <= n; i++) {
    const t = i / n, om = 1 - t;
    out.push({
      x: om * om * om * a.x + 3 * om * om * t * b.x + 3 * om * t * t * c.x + t * t * t * d.x,
      y: om * om * om * a.y + 3 * om * om * t * b.y + 3 * om * t * t * c.y + t * t * t * d.y,
      t: t
    });
  }
  return out;
}

function trazarSiluetaDedoOrganico(ctx, pts, anchoBase, padExtra) {
  if (!pts || pts.length < 2) return false;
  const sm = muestrearCurvaOrganica(pts, 8);
  const izq = [], der = [];
  for (let i = 0; i < sm.length; i++) {
    const p = sm[i];
    const prev = sm[Math.max(0, i - 1)], next = sm[Math.min(sm.length - 1, i + 1)];
    const tx = next.x - prev.x, ty = next.y - prev.y, ln = Math.hypot(tx, ty) || 1;
    const nx = -ty / ln, ny = tx / ln;
    const rad = Math.max(1.8, (anchoBase * 0.5) * (1.02 - 0.30 * p.t) + (padExtra || 0));
    izq.push({ x: p.x + nx * rad, y: p.y + ny * rad, rad: rad });
    der.push({ x: p.x - nx * rad, y: p.y - ny * rad, rad: rad });
  }
  const tip = sm[sm.length - 1], tipPrev = sm[sm.length - 2];
  const tipAng = Math.atan2(tip.y - tipPrev.y, tip.x - tipPrev.x);
  const tipR = izq[izq.length - 1].rad;
  ctx.beginPath();
  ctx.moveTo(izq[0].x, izq[0].y);
  for (let i = 1; i < izq.length; i++) ctx.lineTo(izq[i].x, izq[i].y);
  ctx.arc(tip.x, tip.y, tipR, tipAng + Math.PI * 0.5, tipAng - Math.PI * 0.5, true);
  for (let i = der.length - 1; i >= 0; i--) ctx.lineTo(der[i].x, der[i].y);
  ctx.closePath();
  return true;
}

function dibujarDedoOrganicoAislado(ctx, pts, ancho, colFill, colLine, lineW) {
  ctx.save();
  if (trazarSiluetaDedoOrganico(ctx, pts, ancho, 0)) {
    ctx.fillStyle = colFill;
    ctx.fill();
    ctx.strokeStyle = colLine;
    ctx.lineWidth = lineW;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function trazarPathPalma(ctx, sc, thSign, orient, hPalm) {
  const wTop = 15.5 * sc;
  const wBot = (orient === 'canto' ? 18.5 : 23.5) * sc;
  const yTop = -12 * sc;
  ctx.beginPath();
  ctx.moveTo(-wTop * thSign, yTop);
  ctx.quadraticCurveTo(wTop * 0.1 * thSign, yTop - 3 * sc, wTop * 0.90 * thSign, yTop + 2 * sc);
  ctx.bezierCurveTo(wBot * 1.10 * thSign, hPalm * 0.34, wBot * 1.02 * thSign, hPalm * 0.80, wBot * 0.76 * thSign, hPalm);
  ctx.quadraticCurveTo(0, hPalm + 4.5 * sc, -wBot * 0.82 * thSign, hPalm - 2.5 * sc);
  ctx.bezierCurveTo(-wBot * 1.00 * thSign, hPalm * 0.62, -wTop * 1.04 * thSign, hPalm * 0.22, -wTop * thSign, yTop);
  ctx.closePath();
}

function dibujarGrupoUnificadoPalma(ctx, sc, thSign, orient, hPalm, est, colOrient, dedosGrupo, inclPulgar, ptsPulgar) {
  const lw = est.grosorLinea;
  ctx.save();
  // 1. Silueta negra continua (palma + dedos extendidos sin linea divisoria de juguete)
  trazarPathPalma(ctx, sc, thSign, orient, hPalm);
  ctx.fillStyle = est.colorLinea;
  ctx.strokeStyle = est.colorLinea;
  ctx.lineWidth = lw * 1.9;
  ctx.lineJoin = 'round';
  ctx.stroke();
  dedosGrupo.forEach(function(dg) {
    if (trazarSiluetaDedoOrganico(ctx, dg.pts, dg.sp.w, lw * 0.95)) ctx.fill();
  });
  if (inclPulgar && ptsPulgar && trazarSiluetaDedoOrganico(ctx, ptsPulgar, 10.6 * sc, lw * 0.95)) ctx.fill();

  // 2. Relleno organico continuo encima
  dedosGrupo.forEach(function(dg) {
    const cD = (dg.sp.bg && orient === 'canto') ? est.colorSombra : colOrient;
    if (trazarSiluetaDedoOrganico(ctx, dg.pts, dg.sp.w, 0)) {
      ctx.fillStyle = cD;
      ctx.fill();
    }
  });
  trazarPathPalma(ctx, sc, thSign, orient, hPalm);
  ctx.fillStyle = colOrient;
  ctx.fill();
  if (orient === 'palma') {
    ctx.save();
    trazarPathPalma(ctx, sc, thSign, orient, hPalm);
    ctx.clip();
    ctx.fillStyle = oscurecerHexMano(colOrient, 0.91);
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.ellipse(2 * sc * thSign, hPalm * 0.56, 14 * sc, hPalm * 0.28, 0.1 * thSign, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (inclPulgar && ptsPulgar && trazarSiluetaDedoOrganico(ctx, ptsPulgar, 10.6 * sc, 0)) {
    ctx.fillStyle = colOrient;
    ctx.fill();
  }
  // 3. Micro-separadores suaves solo en valles entre dedos adyacentes extendidos
  if (dedosGrupo.length >= 2) {
    ctx.strokeStyle = est.colorLinea;
    ctx.lineWidth = Math.max(1.3, lw * 0.65);
    ctx.lineCap = 'round';
    for (let i = 0; i < dedosGrupo.length - 1; i++) {
      const a = dedosGrupo[i].sp, b = dedosGrupo[i + 1].sp;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      ctx.beginPath();
      ctx.moveTo(mx, my - 2 * sc);
      ctx.lineTo(mx, my + 7 * sc);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function dibujarAgarreCilindroPiro(ctx, sc, thSign, est, colOrient, pasada, esPuno) {
  const lw = est.grosorLinea;
  const hPalm = 44 * sc;
  const yWrap = 28 * sc;
  ctx.save();
  if (pasada === 'trasera' || pasada === 'completa') {
    // Palma ahuecada detras del cilindro / mango
    trazarPathPalma(ctx, sc, thSign, 'palma', hPalm);
    ctx.fillStyle = colOrient;
    ctx.fill();
    ctx.strokeStyle = est.colorLinea;
    ctx.lineWidth = lw;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  if (pasada === 'frontal' || pasada === 'completa') {
    // 4 dedos apilados a lo largo del eje del cilindro (X) abrazando el frente (eje Y)
    const dedosC = [
      { cx: -15.5 * sc * thSign, w: 9.2 * sc, len: 25 * sc },
      { cx: -5.2 * sc * thSign, w: 9.8 * sc, len: 28 * sc },
      { cx: 5.5 * sc * thSign, w: 10.2 * sc, len: 29 * sc },
      { cx: 16.0 * sc * thSign, w: 9.8 * sc, len: 27 * sc }
    ];
    for (let i = 0; i < dedosC.length; i++) {
      const df = dedosC[i];
      const y0 = yWrap + (esPuno ? 10 : 14) * sc;
      const y1 = y0 - df.len;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(df.cx - df.w * 0.52, y1, df.w * 1.04, df.len, df.w * 0.48);
      else ctx.rect(df.cx - df.w * 0.52, y1, df.w * 1.04, df.len);
      ctx.fillStyle = (i === 0) ? oscurecerHexMano(colOrient, 0.94) : colOrient;
      ctx.fill();
      ctx.strokeStyle = est.colorLinea;
      ctx.lineWidth = lw * 0.92;
      ctx.stroke();
    }
    // Pulgar cerrando en diagonal sobre el indice/medio
    const ptsTh = [
      { x: 18 * sc * thSign, y: 12 * sc },
      { x: 14 * sc * thSign, y: 24 * sc },
      { x: 2 * sc * thSign, y: (esPuno ? 26 : 22) * sc }
    ];
    dibujarDedoOrganicoAislado(ctx, ptsTh, 10.6 * sc, colOrient, est.colorLinea, lw * 0.92);
  }
  ctx.restore();
}

export function dibujarPropPatronV3Piro(ctx, tipoProp, est, lado) {
  if (!ctx || tipoProp !== 'microfono') return 0;
  const sc = (est && est.escala) || 0.9;
  const pSc = sc * ((est && est.propEscala) || 1.0);
  const esTras = lado === 'trasero';
  const thSign = esTras ? -1 : 1;
  ctx.save();
  // En espacio local de muneca, con el codo doblado (-80deg), +X apunta ARRIBA hacia la boca
  ctx.translate((est && est.propDx ? est.propDx : 0) * thSign, 28 * sc + (est && est.propDy ? est.propDy : 0));
  if (est && est.propRot) ctx.rotate(((est.propRot * thSign) * Math.PI) / 180);
  ctx.rotate((-10 * thSign * Math.PI) / 180);
  const lw = Math.max(2.2, ((est && est.grosorLinea) || 2.6) * 0.95);
  // Mango cilindrico (pasa exacto por el centro de la palma en y=0, de -46 a +74 en eje X)
  ctx.fillStyle = '#1f2937';
  ctx.strokeStyle = '#090b10';
  ctx.lineWidth = lw;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-48 * pSc * thSign - (esTras ? 122 * pSc : 0), -8.5 * pSc, 122 * pSc, 17 * pSc, 7 * pSc);
  else ctx.rect(-48 * pSc, -8.5 * pSc, 122 * pSc, 17 * pSc);
  ctx.fill(); ctx.stroke();
  // Cubo / bandera de noticiero (lado superior +X)
  const fx = esTras ? (-64 * pSc) : (32 * pSc);
  ctx.fillStyle = '#e4a53c';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(fx, -18 * pSc, 32 * pSc, 36 * pSc, 5 * pSc);
  else ctx.rect(fx, -18 * pSc, 32 * pSc, 36 * pSc);
  ctx.fill(); ctx.stroke();
  // Capsula rejilla
  const cxMic = 82 * pSc * thSign;
  ctx.fillStyle = '#334155';
  ctx.beginPath(); ctx.arc(cxMic, 0, 17.5 * pSc, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(226,232,240,0.45)';
  ctx.lineWidth = Math.max(1.2, lw * 0.5);
  ctx.beginPath(); ctx.moveTo(cxMic, -16 * pSc); ctx.lineTo(cxMic, 16 * pSc); ctx.stroke();
  ctx.restore();
  return 1;
}

export function dibujarManoRigPiro(ctx, opts) {
  if (!ctx) return 0;
  const o = opts || {};
  const est = o.estilo || { colorBase: '#c88d64', colorSombra: '#9a6845', colorLinea: '#0a0a0c', grosorLinea: 2.6, escala: 0.9 };
  const pose = o.pose || evaluarPoseManoPiro('relajada', 0, o);
  const sc = est.escala || 0.9;
  const orient = pose.orientacion || 'canto';
  const esTras = o.lado === 'trasero';
  const thSign = (esTras ? -1 : 1) * (orient === 'dorso' ? -1 : 1);
  const pasada = o.pasada || 'completa';
  const colOrient = orient === 'dorso' ? (est.colorDorso || est.colorBase) : (orient === 'palma' ? (est.colorPalma || est.colorBase) : est.colorBase);

  // Modo agarre cilindrico real (microfono / puno / gancho)
  if (pose.cilindro) {
    dibujarAgarreCilindroPiro(ctx, sc, thSign, est, colOrient, pasada, pose.poseId === 'puno');
    return 1;
  }

  const esPalma = orient === 'palma';
  const esCanto = orient === 'canto';
  const hPalm = 47 * sc;
  const spanX = (esCanto ? 14.5 : 19.5) * sc;
  const dirCurl = esCanto ? (-thSign * 0.88) : (esPalma ? (-thSign * 0.28) : (thSign * 0.26));

  const specs = [
    { id: 'menique', x: -spanX * 0.78 * thSign, y: hPalm - 4.5 * sc, w: 8.2 * sc, lens: [16 * sc, 11.5 * sc, 9 * sc], ang0: -0.14 * thSign, bg: true },
    { id: 'anular', x: -spanX * 0.26 * thSign, y: hPalm - 1 * sc, w: 9.0 * sc, lens: [20 * sc, 14 * sc, 10.5 * sc], ang0: -0.04 * thSign, bg: true },
    { id: 'medio', x: spanX * 0.25 * thSign, y: hPalm + 0.5 * sc, w: 9.6 * sc, lens: [22.5 * sc, 15.5 * sc, 11.5 * sc], ang0: 0.03 * thSign, bg: false },
    { id: 'indice', x: spanX * 0.74 * thSign, y: hPalm - 2 * sc, w: 9.2 * sc, lens: [20 * sc, 14 * sc, 10.5 * sc], ang0: 0.11 * thSign, bg: false }
  ];

  const dMap = pose.dedos || {};
  const dedoGeom = specs.map(function(sp) {
    const st = dMap[sp.id] || { flex: 0.25, spread: 0 };
    const ang = sp.ang0 + st.spread * thSign;
    const pts = calcularPuntosDedo(sp.x, sp.y, ang, sp.lens, st.flex, dirCurl, esPalma);
    return { sp: sp, flex: st.flex, pts: pts };
  });

  const stPul = dMap.pulgar || { flex: 0.22, spread: 0.28 };
  const angPul = (0.38 + stPul.spread * 0.56) * thSign;
  const ptsPulgar = calcularPuntosDedo(spanX * 0.78 * thSign, hPalm * 0.36, angPul, [18.5 * sc, 14.5 * sc], stPul.flex, -thSign * 0.78, false);

  const dibDedoFrente = function(dg) {
    const col = (dg.sp.bg && esCanto) ? est.colorSombra : colOrient;
    dibujarDedoOrganicoAislado(ctx, dg.pts, dg.sp.w, col, est.colorLinea, est.grosorLinea * 0.90);
  };
  const dibPulgarFrente = function() {
    dibujarDedoOrganicoAislado(ctx, ptsPulgar, 10.4 * sc, colOrient, est.colorLinea, est.grosorLinea * 0.90);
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
