// Biblioteca Universal de Expresiones «Meme» — 6 canales paramétricos + micro-vida determinista
export const EXPRESIONES_MEME = {
  neutra: {
    etiqueta: 'Neutra',
    pupila: { x: 0, y: 0, escala: 1 },
    parpado: { supL: 0, supR: 0, infL: 0, infR: 0 },
    ceja: { yL: 0, yR: 0, rotL: 0, rotR: 0 },
    boca: { comisura: 0, tension: 0, emocion: 'neutra' },
    cabeza: { tilt: 0, nod: 0, orejasLag: 0 },
    acento: null
  },
  side_eye: {
    etiqueta: 'Side-Eye (reojo)',
    pupila: { x: 0.95, y: 0.05, escala: 0.96 },
    parpado: { supL: 0.18, supR: 0.18, infL: 0.35, infR: 0.35 },
    ceja: { yL: -0.15, yR: 0.1, rotL: -0.1, rotR: 0.15 },
    boca: { comisura: -0.15, tension: 0.25, emocion: 'neutra' },
    cabeza: { tilt: -0.05, nod: 0, orejasLag: -0.15 },
    acento: null
  },
  ceja_incredula: {
    etiqueta: 'Ceja incrédula',
    pupila: { x: 0, y: -0.05, escala: 0.95 },
    parpado: { supL: 0.05, supR: 0.35, infL: 0.1, infR: 0.2 },
    ceja: { yL: 0.95, yR: -0.45, rotL: 0.75, rotR: -0.25 },
    boca: { comisura: -0.2, tension: 0.2, emocion: 'neutra' },
    cabeza: { tilt: 0.22, nod: -0.05, orejasLag: 0.25 },
    acento: null
  },
  ojos_plato: {
    etiqueta: 'Ojos de plato / Shock',
    pupila: { x: 0, y: 0, escala: 0.42 },
    parpado: { supL: -0.25, supR: -0.25, infL: -0.15, infR: -0.15 },
    ceja: { yL: 1, yR: 1, rotL: 0.25, rotR: -0.25 },
    boca: { comisura: -0.1, tension: 0.8, emocion: 'sorpresa' },
    cabeza: { tilt: 0, nod: -0.2, orejasLag: 0.95 },
    acento: null
  },
  deadpan: {
    etiqueta: 'Deadpan «The Office»',
    pupila: { x: 0, y: 0.08, escala: 0.98 },
    parpado: { supL: 0.48, supR: 0.48, infL: 0.12, infR: 0.12 },
    ceja: { yL: -0.2, yR: -0.2, rotL: 0, rotR: 0 },
    boca: { comisura: 0, tension: 0.1, emocion: 'neutra' },
    cabeza: { tilt: 0, nod: 0.05, orejasLag: -0.1 },
    acento: 'parpadeo_doble'
  },
  dolor_interno: {
    etiqueta: 'Sonrisa dolor interno',
    pupila: { x: 0.08, y: 0.05, escala: 0.88 },
    parpado: { supL: 0.15, supR: 0.15, infL: 0.55, infR: 0.55 },
    ceja: { yL: 0.35, yR: 0.35, rotL: 0.65, rotR: -0.65 },
    boca: { comisura: 0.75, tension: 0.95, emocion: 'alegre' },
    cabeza: { tilt: 0.12, nod: 0.08, orejasLag: -0.35 },
    acento: 'gota_sudor'
  },
  calculo_mental: {
    etiqueta: 'Cálculo mental / Duda',
    pupila: { x: -0.65, y: -0.6, escala: 0.92 },
    parpado: { supL: 0.25, supR: 0.2, infL: 0.25, infR: 0.2 },
    ceja: { yL: -0.35, yR: 0.25, rotL: -0.4, rotR: 0.35 },
    boca: { comisura: -0.25, tension: 0.35, emocion: 'neutra' },
    cabeza: { tilt: -0.18, nod: -0.1, orejasLag: 0.1 },
    acento: null
  },
  sarcasmo: {
    etiqueta: 'Sarcasmo / Smirk',
    pupila: { x: 0.25, y: 0.1, escala: 0.95 },
    parpado: { supL: 0.42, supR: 0.38, infL: 0.28, infR: 0.22 },
    ceja: { yL: -0.1, yR: 0.35, rotL: -0.2, rotR: 0.3 },
    boca: { comisura: 0.65, tension: 0.3, emocion: 'alegre' },
    cabeza: { tilt: 0.28, nod: 0.05, orejasLag: 0.15 },
    acento: null
  },
  indignacion_seca: {
    etiqueta: 'Indignación seca',
    pupila: { x: 0, y: 0, escala: 0.85 },
    parpado: { supL: 0.3, supR: 0.3, infL: 0.25, infR: 0.25 },
    ceja: { yL: -0.65, yR: -0.65, rotL: -0.85, rotR: 0.85 },
    boca: { comisura: -0.6, tension: 0.7, emocion: 'enfado' },
    cabeza: { tilt: -0.05, nod: -0.25, orejasLag: -0.5 },
    acento: null
  },
  bochorno: {
    etiqueta: 'Bochorno / Trágame tierra',
    pupila: { x: -0.6, y: 0.65, escala: 0.82 },
    parpado: { supL: 0.35, supR: 0.35, infL: 0.4, infR: 0.4 },
    ceja: { yL: 0.45, yR: 0.45, rotL: 0.7, rotR: -0.7 },
    boca: { comisura: 0.2, tension: 0.65, emocion: 'triste' },
    cabeza: { tilt: -0.22, nod: 0.35, orejasLag: -0.85 },
    acento: 'gota_sudor'
  },
  extasis_chisme: {
    etiqueta: 'Éxtasis / Chisme bueno',
    pupila: { x: 0, y: -0.08, escala: 1.32 },
    parpado: { supL: -0.15, supR: -0.15, infL: 0.15, infR: 0.15 },
    ceja: { yL: 0.85, yR: 0.85, rotL: 0.2, rotR: -0.2 },
    boca: { comisura: 0.85, tension: 0.45, emocion: 'alegre' },
    cabeza: { tilt: 0.15, nod: 0.25, orejasLag: 0.75 },
    acento: 'brillo_pupila'
  }
};

export const CLAVES_EXPRESIONES_MEME = Object.keys(EXPRESIONES_MEME);

// Extrae etiquetas [expr:clave] o [expr:clave:intensidad] sin ensuciar el texto de lip-sync
const RE_EXPR = /\[expr:([a-z0-9_]+)(?::([0-9.]+))?\]/gi;
export function extraerEtiquetasExpr(texto = '') {
  const s = String(texto || '');
  const eventos = [];
  let m;
  while ((m = RE_EXPR.exec(s)) !== null) {
    const clave = m[1].toLowerCase();
    if (!EXPRESIONES_MEME[clave]) continue;
    const intensidad = m[2] !== undefined ? Math.max(0.1, Math.min(1.5, Number(m[2]) || 1)) : 1;
    eventos.push({ clave, intensidad, pos: m.index / Math.max(1, s.length) });
  }
  const textoLimpio = s.replace(RE_EXPR, ' ').replace(/\s+/g, ' ').trim();
  return { textoLimpio, eventos };
}

// Micro-vida determinista (sacadas cada 1.5-3s + parpadeo irregular) idéntica en preview y WebM/TAR
function hashDet(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function evaluarMicroVida(t = 0, semilla = 1, parpadeo = true) {
  const slot = Math.floor(t / 2.1);
  const sX = (hashDet(slot * 3 + semilla) - 0.5) * 0.24;
  const sY = (hashDet(slot * 5 + semilla + 11) - 0.5) * 0.14;
  const ciclo = t % 6.7;
  const cerrar = parpadeo && ((ciclo >= 2.15 && ciclo < 2.29) || (ciclo >= 5.6 && ciclo < 5.74));
  const doble = parpadeo && (ciclo >= 5.84 && ciclo < 5.96);
  const respiracion = Math.sin(t * 2.2 + semilla) * 0.035;
  return { sacadaX: sX, sacadaY: sY, parpadeo: cerrar || doble ? 1 : 0, respiracion };
}

// Curva de overshoot (rebote de 3-4 cuadros a 24fps ≈ 0.15s)
function curvaOvershoot(dt) {
  if (dt <= 0) return 0;
  if (dt >= 0.16) return 1;
  const u = dt / 0.16;
  return 1 + Math.sin(u * Math.PI) * 0.18 * (1 - u * 0.35);
}

export function evaluarExpresionMeme(clave = 'neutra', t = 0, opciones = {}) {
  const base = EXPRESIONES_MEME[clave] || EXPRESIONES_MEME.neutra;
  const k = Math.max(0.1, Math.min(1.5, Number(opciones.intensidad ?? 1)));
  const dtEntrada = opciones.dtEntrada ?? 0.2;
  const gain = k * curvaOvershoot(dtEntrada);
  const micro = evaluarMicroVida(t, opciones.semilla || 1, opciones.parpadeo !== false);
  const calcOsc = clave === 'calculo_mental' ? Math.sin(t * 7.5) * 0.65 : 0;
  const parpDoble = base.acento === 'parpadeo_doble' && ((t % 4.5 >= 2.0 && t % 4.5 < 2.14) || (t % 4.5 >= 2.24 && t % 4.5 < 2.38)) ? 1 : 0;
  const cierre = Math.max(micro.parpadeo, parpDoble);
  return {
    clave: EXPRESIONES_MEME[clave] ? clave : 'neutra',
    pupila: {
      x: Math.max(-1, Math.min(1, base.pupila.x * gain + micro.sacadaX + calcOsc)),
      y: Math.max(-1, Math.min(1, base.pupila.y * gain + micro.sacadaY)),
      escala: Math.max(0.35, Math.min(1.45, 1 + (base.pupila.escala - 1) * gain))
    },
    parpado: {
      supL: Math.max(base.parpado.supL * gain, cierre),
      supR: Math.max(base.parpado.supR * gain, cierre),
      infL: base.parpado.infL * gain,
      infR: base.parpado.infR * gain
    },
    ceja: {
      yL: base.ceja.yL * gain,
      yR: base.ceja.yR * gain,
      rotL: base.ceja.rotL * gain,
      rotR: base.ceja.rotR * gain
    },
    boca: {
      comisura: base.boca.comisura * gain,
      tension: base.boca.tension * gain,
      emocion: base.boca.emocion
    },
    cabeza: {
      tilt: base.cabeza.tilt * gain,
      nod: base.cabeza.nod * gain + micro.respiracion,
      orejasLag: base.cabeza.orejasLag * gain
    },
    acento: base.acento
  };
}
