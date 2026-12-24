// PYRORIG · Dirección cinematográfica 2.5D (encuadre automático, plano/contraplano, seguimiento, luz, sombras dinámicas y 12/24 FPS)

export const PRESETS_LUZ = Object.freeze({
  ninguna: Object.freeze({ id: 'ninguna', nombre: 'Sin filtro', color: null, alpha: 0 }),
  dia: Object.freeze({ id: 'dia', nombre: 'Día cálido', color: 'rgba(255,244,214,1)', alpha: 0.08 }),
  atardecer: Object.freeze({ id: 'atardecer', nombre: 'Atardecer', color: 'rgba(255,138,76,1)', alpha: 0.18 }),
  noche: Object.freeze({ id: 'noche', nombre: 'Noche fría', color: 'rgba(18,38,88,1)', alpha: 0.34 }),
  neon: Object.freeze({ id: 'neon', nombre: 'Neón urbano', color: 'rgba(64,196,255,1)', alpha: 0.16 }),
  dramatico: Object.freeze({ id: 'dramatico', nombre: 'Dramático', color: 'rgba(6,10,20,1)', alpha: 0.28 })
});

export const ESCALAS_PLANO = Object.freeze([
  { id: 'estandar', nombre: 'Estándar' },
  { id: 'amplio', nombre: 'Medio amplio (20 %)' },
  { id: 'cerrado', nombre: 'Medio cerrado (29 %)' },
  { id: 'manos', nombre: 'Encuadre manos y props' }
]);

export const PLANOS_CINE = Object.freeze([
  { id: 'libre', nombre: 'Libre (manual)', z: 1, x: 0, y: 0 },
  { id: 'general', nombre: 'Plano general', z: 0.9, x: 0, y: 0 },
  { id: 'medio', nombre: 'Plano medio', z: 1.35, x: 0, y: -0.06 },
  { id: 'primer_plano', nombre: 'Primer plano', z: 1.85, x: 0, y: -0.14 },
  { id: 'conversacion', nombre: 'Encuadre conversación', z: 1.25, x: 0, y: -0.04 },
  { id: 'contraplano', nombre: 'Plano / contraplano', z: 1.55, x: 0, y: -0.08 }
]);

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = u => { const t = acotar(u, 0, 1); return t * t * (3 - 2 * t); };

export function crearCine(opts = {}) {
  return {
    escalaPlano:ESCALAS_PLANO.some(p=>p.id===opts.escalaPlano)?opts.escalaPlano:'estandar',
    profundidad:['estudio','sol','luna'].includes(opts.profundidad)?opts.profundidad:'natural',
    tercios:[-1,1].includes(opts.tercios)?opts.tercios:0,
    anatomica:opts.anatomica===true,
    sujeto:typeof opts.sujeto==='string'?opts.sujeto:'',
    aire:[-1,1].includes(opts.aire)?opts.aire:0,
    foco:['izquierda','derecha','alarma'].includes(opts.foco)?opts.foco:'apagado',
    potencia:Number.isFinite(opts.potencia)?acotar(opts.potencia,0,100):55,
    plano: PLANOS_CINE.some(p => p.id === opts.plano) ? opts.plano : 'libre',
    luz: PRESETS_LUZ[opts.luz] ? opts.luz : 'ninguna',
    sombras: opts.sombras !== undefined ? Boolean(opts.sombras) : true,
    desenfoque: acotar(Number(opts.desenfoque) || 0, 0, 10),
    fpsActuacion: opts.fpsActuacion === 12 ? 12 : 24,
    seguirActor: typeof opts.seguirActor === 'string' ? opts.seguirActor : ''
  };
}

export function tiempoCuantizado(t, fpsActuacion = 24) {
  const fps = fpsActuacion === 12 ? 12 : 24;
  if (fps === 24) return t;
  return Math.floor(Math.max(0, t) * 12 + 1e-6) / 12;
}

export function resolverCamaraCine(e, t, baseCam) {
  const cine = e?.cine;
  if (!cine) return baseCam;
  const actores = (e.capas || []).filter(c => c.visible && c.actor);
  if (!actores.length) return baseCam;

  const u = acotar(t / Math.max(0.1, Number(e.duracion) || 6), 0, 1);
  if (cine.plano === 'conversacion' && actores.length >= 2) {
    const a = actores[0], b = actores[1];
    const cx = (a.x + b.x) * 0.5;
    const cy = (a.y + b.y) * 0.5 + 0.02;
    const sep = Math.abs(a.x - b.x);
    const z = acotar(1.55 - sep * 0.9, 1.0, 1.65);
    return { x: acotar(cx, -3, 3), y: acotar(cy, -3, 3), z };
  }
  if (cine.plano === 'contraplano' && actores.length >= 2) {
    const idx = Math.floor(u * 2) % 2;
    const objetivo = actores[idx];
    return { x: acotar(objetivo.x, -3, 3), y: acotar(objetivo.y - 0.1, -3, 3), z: 1.55 };
  }
  if (cine.seguirActor) {
    const target = actores.find(a => a.actor === cine.seguirActor);
    if (target) {
      const f = smooth(u);
      return {
        x: acotar(baseCam.x + (target.x - baseCam.x) * (0.65 + 0.25 * f), -3, 3),
        y: acotar(baseCam.y + (target.y - 0.06 - baseCam.y) * 0.65, -3, 3),
        z: acotar(Math.max(baseCam.z, 1.15), 0.5, 4)
      };
    }
  }
  const preset = PLANOS_CINE.find(p => p.id === cine.plano);
  if (preset && preset.id !== 'libre') {
    const objetivo = actores[0];
    return {
      x: acotar(objetivo.x * 0.6 + preset.x, -3, 3),
      y: acotar(objetivo.y * 0.4 + preset.y, -3, 3),
      z: acotar(preset.z, 0.5, 4)
    };
  }
  return baseCam;
}

// P1: Proyecta sombra desde pelvis/suelo articulados cuando existe refSombra y reduce/suaviza en vuelo
export function dibujarSombraContacto(ctx, pt, w, h, s, im, refSombra = null) {
  if (typeof ctx.ellipse !== 'function') return null;
  let sx = pt.x;
  let sy = pt.y + im.h * s * 0.42;
  let escalaVuelo = 1;
  if (refSombra && Number.isFinite(refSombra.pelvisX) && Number.isFinite(refSombra.sueloY)) {
    sx = pt.x + (refSombra.pelvisX - im.w * 0.5) * s;
    sy = pt.y + (refSombra.sueloY - im.h * 0.5) * s;
    const alturaMundo = Math.max(0, (refSombra.alturaLocal || 0) * s);
    escalaVuelo = acotar(1 - alturaMundo / Math.max(80, im.h * s * 0.55), 0.42, 1);
  }
  const rx = Math.max(14, Math.min(w * 0.28, im.w * s * 0.24 * escalaVuelo));
  const ry = Math.max(4, rx * 0.22);
  const alpha = Math.round(0.34 * escalaVuelo * 1000) / 1000;
  ctx.save();
  try {
    ctx.fillStyle = 'rgba(4,8,18,' + alpha + ')';
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
  return { sx, sy, rx, ry, escalaVuelo, alpha };
}

export function aplicarIluminacionEscena(ctx, e, w, h) {
  const luz = PRESETS_LUZ[e?.cine?.luz];
  if (!luz || !luz.color || luz.alpha <= 0) return;
  ctx.save();
  try {
    ctx.globalAlpha = luz.alpha;
    ctx.fillStyle = luz.color;
    ctx.fillRect(0, 0, w, h);
  } finally {
    ctx.restore();
  }
}
