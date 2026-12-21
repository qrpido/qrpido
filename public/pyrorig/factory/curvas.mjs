// PYRORIG · Curvas Bézier deterministas, portapapeles de poses y espejado completo de actuación (zero-CDN)

export const PRESETS_CURVA = Object.freeze({
  suave: Object.freeze([0.42, 0, 0.58, 1]),
  lineal: Object.freeze([0, 0, 1, 1]),
  acelerar: Object.freeze([0.42, 0, 1, 1]),
  frenar: Object.freeze([0, 0, 0.58, 1]),
  golpe: Object.freeze([0.16, 1, 0.3, 1]),
  rebote: Object.freeze([0.34, 1.56, 0.64, 1])
});

export const ETIQUETAS_CURVA = Object.freeze({
  suave: 'Suave',
  lineal: 'Lineal',
  acelerar: 'Acelerar (Ease-In)',
  frenar: 'Frenar (Ease-Out)',
  golpe: 'Golpe rápido',
  rebote: 'Rebote (Overshoot)'
});

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

export function resolverPuntosCurva(curva) {
  if (!curva) return null;
  if (typeof curva === 'string') return PRESETS_CURVA[curva] || null;
  if (Array.isArray(curva) && curva.length === 4 && curva.every(Number.isFinite)) return curva;
  return null;
}

export function esCurvaValida(curva) {
  if (curva === undefined) return true;
  const p = resolverPuntosCurva(curva);
  if (!p) return false;
  return p[0] >= 0 && p[0] <= 1 && p[2] >= 0 && p[2] <= 1 && p[1] >= -1.5 && p[1] <= 2.5 && p[3] >= -1.5 && p[3] <= 2.5;
}

function muestraCubica(a, b, t) {
  return ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
}

function derivadaCubica(a, b, t) {
  return (3 * (1 - 3 * b + 3 * a) * t + 2 * (3 * b - 6 * a)) * t + 3 * a;
}

export function evaluarBezier(u, x1, y1, x2, y2) {
  const x = acotar(u, 0, 1);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x1 === y1 && x2 === y2) return x;
  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = muestraCubica(x1, x2, t) - x;
    if (Math.abs(err) < 1e-6) break;
    const d = derivadaCubica(x1, x2, t);
    if (Math.abs(d) < 1e-6) break;
    t = acotar(t - err / d, 0, 1);
  }
  let lo = 0, hi = 1;
  if (Math.abs(muestraCubica(x1, x2, t) - x) > 1e-5) {
    t = x;
    for (let i = 0; i < 16; i++) {
      const xm = muestraCubica(x1, x2, t);
      if (Math.abs(xm - x) < 1e-6) break;
      if (xm < x) lo = t; else hi = t;
      t = (lo + hi) * 0.5;
    }
  }
  return muestraCubica(y1, y2, t);
}

export function interpolarClaveBezier(a, b, u) {
  const pts = resolverPuntosCurva(a?.curva);
  const f = pts ? evaluarBezier(u, pts[0], pts[1], pts[2], pts[3]) : (u * u * (3 - 2 * u));
  return a.a + (b.a - a.a) * f;
}

// Captura los ángulos locales de todos los huesos en el cuadro f
export function capturarPoseCuadro(m, f, giroFn) {
  const pose = {};
  for (const b of (m?.huesos || [])) {
    pose[b.id] = Math.round(giroFn(b.claves, f, m.frames) * 1000) / 1000;
  }
  return pose;
}

// Aplica una pose capturada al cuadro f (compatible incluso entre actores distintos)
export function aplicarPoseCuadro(m, f, poseMap) {
  let aplicados = 0;
  for (const b of (m?.huesos || [])) {
    if (!Object.prototype.hasOwnProperty.call(poseMap, b.id)) continue;
    const ang = acotar(Number(poseMap[b.id]) || 0, b.min ?? -360, b.max ?? 360);
    const prev = b.claves.find(k => k.f === f);
    b.claves = b.claves.filter(k => k.f !== f);
    const nueva = { f, a: ang };
    if (prev?.curva) nueva.curva = prev.curva;
    b.claves.push(nueva);
    b.claves.sort((x, y) => x.f - y.f);
    aplicados++;
  }
  return aplicados;
}

// Espeja toda la actuación intercambiando extremidades pares (1<->2, 3<->4...) e invirtiendo ángulos
export function espejarActuacionCompleta(m,soloBrazos=false) {
  const mapaClaves = new Map(m.huesos.map(b => [b.id, structuredClone(b.claves)]));
  const ids = new Set(m.huesos.map(b => b.id));
  const invertidas = new Set();
  const parDe = id => {
    const mt = id.match(/^(brazo|pierna|ala|tentaculo)_(\d+)_(.+)$/i);
    if (!mt) return null;
    const n = Number(mt[2]);
    const otro = n % 2 === 1 ? n + 1 : n - 1;
    const cand = `${mt[1]}_${otro}_${mt[3]}`;
    return ids.has(cand) ? cand : null;
  };
  for (const b of m.huesos) {
    if(soloBrazos&&!b.id.startsWith('brazo_'))continue;
    const par = parDe(b.id);
    const origen = par ? mapaClaves.get(par) : mapaClaves.get(b.id);
    b.claves = (origen || []).map(k => {
      const ang = acotar(-k.a, b.min ?? -360, b.max ?? 360);
      const nk = { f: k.f, a: Math.round(ang * 1e5) / 1e5 };
      if (k.curva) nk.curva = k.curva;
      return nk;
    });
    invertidas.add(b.id);
  }
  if (m.flexiones) {
    const nuevasFlex = {};
    for (const [k, v] of Object.entries(m.flexiones)) {
      if(soloBrazos&&!k.startsWith('brazo_')){nuevasFlex[k]=v;continue}
      const par = parDe(k) || k;
      nuevasFlex[par] = v ? -v : 0;
    }
    m.flexiones = nuevasFlex;
  }
  for(const ap of m.organico?.apoyos||[]){
    if(soloBrazos&&!ap.id.startsWith('brazo_'))continue;
    ap.id=parDe(ap.id)||ap.id;
    if(ap.sentido)ap.sentido=-ap.sentido;
    if(Number.isFinite(ap.x))ap.x=1-ap.x;
  }
  return invertidas.size;
}
