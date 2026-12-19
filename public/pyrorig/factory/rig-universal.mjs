// Motor de Esqueleto Universal (Árbol Modular Macro -> Micro) en coordenadas normalizadas 0..1
export const PLANTILLAS_RIG = Object.freeze({
  humano: { cabezas: 1, brazos: 2, piernas: 2, colas: 0, tentaculos: 0, alas: 0, cuernos: 0 },
  antropomorfico: { cabezas: 1, brazos: 2, piernas: 2, colas: 1, tentaculos: 0, alas: 0, cuernos: 0 },
  cuadrupedo: { cabezas: 1, brazos: 0, piernas: 4, colas: 1, tentaculos: 0, alas: 0, cuernos: 0 },
  angel_demonio: { cabezas: 1, brazos: 2, piernas: 2, colas: 1, tentaculos: 0, alas: 2, cuernos: 2 }
});

const LIMITE_EXTREMIDAD = 12;
const clampInt = (n, min = 0, max = LIMITE_EXTREMIDAD) => Math.max(min, Math.min(max, Math.round(Number(n) || 0)));

export function normalizarRecetaRig(receta = {}) {
  const base = typeof receta === 'string' && PLANTILLAS_RIG[receta]
    ? PLANTILLAS_RIG[receta]
    : (PLANTILLAS_RIG[receta.plantilla] || PLANTILLAS_RIG.humano);
  const src = typeof receta === 'object' && receta ? receta : {};
  return {
    plantilla: typeof receta === 'string' ? receta : (src.plantilla || 'personalizado'),
    cabezas: clampInt(src.cabezas ?? base.cabezas, 1, 8),
    brazos: clampInt(src.brazos ?? base.brazos, 0, LIMITE_EXTREMIDAD),
    piernas: clampInt(src.piernas ?? base.piernas, 0, LIMITE_EXTREMIDAD),
    colas: clampInt(src.colas ?? base.colas, 0, 8),
    tentaculos: clampInt(src.tentaculos ?? base.tentaculos, 0, LIMITE_EXTREMIDAD),
    alas: clampInt(src.alas ?? base.alas, 0, 8),
    cuernos: clampInt(src.cuernos ?? base.cuernos, 0, 8)
  };
}

function posDistribuida(i, total, ancho = 0.16) {
  if (total <= 1) return 0;
  return ((i / (total - 1)) - 0.5) * ancho;
}

export function crearRigUniversal(recetaInput = {}) {
  const r = normalizarRecetaRig(recetaInput);
  const huesos = [
    { id: 'pelvis', padre: null, tipo: 'rigido', grupo: 'tronco', x: 0.5, y: 0.58, longitud: 0, fase: 0, z: 10 },
    { id: 'columna_media', padre: 'pelvis', tipo: 'articulado', grupo: 'tronco', x: 0.5, y: 0.48, longitud: 0.1, fase: 0, z: 11 },
    { id: 'torso', padre: 'columna_media', tipo: 'articulado', grupo: 'tronco', x: 0.5, y: 0.36, longitud: 0.12, fase: 0, z: 12 }
  ];
  const cabezasFaciales = {};

  // Cabezas (cada una con cuello y su propio slot de Rig Facial independiente)
  for (let i = 0; i < r.cabezas; i++) {
    const idx = i + 1;
    const dx = posDistribuida(i, r.cabezas, 0.22);
    const fase = i / Math.max(1, r.cabezas);
    const cuelloId = `cuello_${idx}`;
    const cabezaId = `cabeza_${idx}`;
    huesos.push(
      { id: cuelloId, padre: 'torso', tipo: 'articulado', grupo: 'cabeza', x: 0.5 + dx * 0.7, y: 0.30, longitud: 0.06, fase, z: 14 },
      { id: cabezaId, padre: cuelloId, tipo: 'cabeza', grupo: 'cabeza', x: 0.5 + dx, y: 0.21, longitud: 0.09, fase, z: 15 }
    );
    cabezasFaciales[cabezaId] = { expresion: 'neutra', mirada: 'auto', intensidad: 1 };
    // Cuernos repartidos en las cabezas
    const cuernosAqui = i === 0 ? r.cuernos : 0;
    for (let c = 0; c < cuernosAqui; c++) {
      const cdx = posDistribuida(c, cuernosAqui, 0.12);
      huesos.push({ id: `cuerno_${c + 1}`, padre: cabezaId, tipo: 'rigido', grupo: 'cuerno', x: 0.5 + dx + cdx, y: 0.13, longitud: 0.08, fase: c / Math.max(1, cuernosAqui), z: 16 });
    }
  }

  // Brazos (hombro -> codo -> muñeca) con desfase automático
  for (let i = 0; i < r.brazos; i++) {
    const idx = i + 1;
    const lado = i % 2 === 0 ? -1 : 1;
    const fila = Math.floor(i / 2);
    const fase = i / Math.max(1, r.brazos);
    const z = lado < 0 ? 18 : 6;
    const yBase = 0.37 + fila * 0.06;
    const xBase = 0.5 + lado * 0.11;
    huesos.push(
      { id: `brazo_${idx}_hombro`, padre: 'torso', tipo: 'articulado', grupo: 'brazo', lado, x: xBase, y: yBase, longitud: 0.05, fase, z },
      { id: `brazo_${idx}_codo`, padre: `brazo_${idx}_hombro`, tipo: 'articulado', grupo: 'brazo', lado, x: xBase + lado * 0.06, y: yBase + 0.11, longitud: 0.12, fase, z },
      { id: `brazo_${idx}_muneca`, padre: `brazo_${idx}_codo`, tipo: 'articulado', grupo: 'brazo', lado, x: xBase + lado * 0.08, y: yBase + 0.21, longitud: 0.10, fase, z }
    );
  }

  // Piernas (cadera -> rodilla -> tobillo) con desfase automático
  for (let i = 0; i < r.piernas; i++) {
    const idx = i + 1;
    const dx = posDistribuida(i, r.piernas, 0.24);
    const fase = i / Math.max(1, r.piernas);
    const z = i % 2 === 0 ? 13 : 7;
    huesos.push(
      { id: `pierna_${idx}_cadera`, padre: 'pelvis', tipo: 'articulado', grupo: 'pierna', x: 0.5 + dx, y: 0.60, longitud: 0.04, fase, z },
      { id: `pierna_${idx}_rodilla`, padre: `pierna_${idx}_cadera`, tipo: 'articulado', grupo: 'pierna', x: 0.5 + dx, y: 0.74, longitud: 0.14, fase, z },
      { id: `pierna_${idx}_tobillo`, padre: `pierna_${idx}_rodilla`, tipo: 'articulado', grupo: 'pierna', x: 0.5 + dx, y: 0.88, longitud: 0.14, fase, z }
    );
  }

  // Colas (3 segmentos flexibles en cadena)
  for (let i = 0; i < r.colas; i++) {
    const idx = i + 1;
    const fase = i / Math.max(1, r.colas);
    const dy = posDistribuida(i, r.colas, 0.06);
    let padre = 'pelvis';
    for (let s = 1; s <= 3; s++) {
      const id = `cola_${idx}_${s}`;
      huesos.push({ id, padre, tipo: 'flexible', grupo: 'cola', seg: s, x: 0.5 - s * 0.09, y: 0.58 + dy + s * 0.03, longitud: 0.09, fase, z: 4 });
      padre = id;
    }
  }

  // Tentáculos (4 segmentos flexibles en cadena)
  for (let i = 0; i < r.tentaculos; i++) {
    const idx = i + 1;
    const lado = i % 2 === 0 ? -1 : 1;
    const fase = i / Math.max(1, r.tentaculos);
    let padre = 'columna_media';
    for (let s = 1; s <= 4; s++) {
      const id = `tentaculo_${idx}_${s}`;
      huesos.push({ id, padre, tipo: 'flexible', grupo: 'tentaculo', seg: s, lado, x: 0.5 + lado * (0.08 + s * 0.07), y: 0.50 + s * 0.05, longitud: 0.08, fase, z: lado < 0 ? 17 : 5 });
      padre = id;
    }
  }

  // Alas (raíz -> medio -> punta) flexibles
  for (let i = 0; i < r.alas; i++) {
    const idx = i + 1;
    const lado = i % 2 === 0 ? -1 : 1;
    const fila = Math.floor(i / 2);
    const fase = (fila * 0.35);
    const yBase = 0.35 + fila * 0.07;
    huesos.push(
      { id: `ala_${idx}_raiz`, padre: 'torso', tipo: 'flexible', grupo: 'ala', seg: 1, lado, x: 0.5 + lado * 0.08, y: yBase, longitud: 0.08, fase, z: 3 },
      { id: `ala_${idx}_medio`, padre: `ala_${idx}_raiz`, tipo: 'flexible', grupo: 'ala', seg: 2, lado, x: 0.5 + lado * 0.22, y: yBase - 0.07, longitud: 0.14, fase, z: 3 },
      { id: `ala_${idx}_punta`, padre: `ala_${idx}_medio`, tipo: 'flexible', grupo: 'ala', seg: 3, lado, x: 0.5 + lado * 0.36, y: yBase - 0.02, longitud: 0.14, fase, z: 3 }
    );
  }

  return { version: 1, receta: r, huesos, cabezasFaciales };
}

// Evaluador cinemático determinista (FK + desfase de marcha + física de cadenas)
export function evaluarRigUniversal(rig, t = 0, { accion = 'caminar', ritmo = 1, amplitud = 1 } = {}) {
  const w = Math.PI * 2 * (accion === 'correr' ? 1.8 : accion === 'quieto' ? 0.35 : 1.1) * ritmo;
  const amp = accion === 'quieto' ? 0.25 * amplitud : amplitud;
  const mapaBase = new Map(rig.huesos.map(h => [h.id, h]));
  const pose = {};

  for (const h of rig.huesos) {
    const f = w * t + h.fase * Math.PI * 2;
    let dx = 0, dy = 0, rot = 0;
    if (h.id === 'pelvis') {
      dy = Math.sin(w * t * 2) * 0.015 * amp;
    } else if (h.grupo === 'pierna') {
      const paso = h.id.endsWith('_tobillo') ? 0.055 : h.id.endsWith('_rodilla') ? 0.032 : 0.008;
      dx = Math.sin(f) * paso * amp;
      dy = Math.min(0, Math.cos(f)) * paso * 0.45 * amp;
      rot = Math.sin(f) * 0.35 * amp;
    } else if (h.grupo === 'brazo') {
      const osc = h.id.endsWith('_muneca') ? 0.05 : h.id.endsWith('_codo') ? 0.028 : 0.006;
      dx = Math.sin(f + Math.PI) * osc * amp;
      rot = Math.sin(f + Math.PI) * 0.3 * amp;
    } else if (h.tipo === 'flexible') {
      const seg = h.seg || 1;
      const retardo = seg * 0.55;
      const onda = Math.sin(f - retardo) * (0.022 * seg) * amp;
      dy = h.grupo === 'ala' ? onda * 1.6 : onda;
      dx = h.grupo === 'tentaculo' ? Math.cos(f - retardo) * (0.018 * seg) * amp : 0;
      rot = onda * 3.2;
    } else if (h.grupo === 'cabeza') {
      dy = Math.sin(f * 0.5) * 0.008 * amp;
      rot = Math.sin(f * 0.5) * 0.08 * amp;
    }

    const pPadre = h.padre ? pose[h.padre] : null;
    const basePadre = h.padre ? mapaBase.get(h.padre) : null;
    const heredaX = pPadre && basePadre ? (pPadre.x - basePadre.x) : 0;
    const heredaY = pPadre && basePadre ? (pPadre.y - basePadre.y) : 0;

    pose[h.id] = {
      x: h.x + heredaX + dx,
      y: h.y + heredaY + dy,
      rot,
      z: h.z
    };
  }
  return pose;
}

export function segmentosRigUniversal(rig, w = 1, h = 1) {
  const mapa = new Map(rig.huesos.map(x => [x.id, x]));
  const out = [];
  for (const b of rig.huesos) {
    if (!b.padre) continue;
    const a = mapa.get(b.padre);
    if (!a) continue;
    const ax = a.x * w, ay = a.y * h, bx = b.x * w, by = b.y * h;
    out.push({
      a: { k: a.id, x: ax, y: ay },
      b: { k: b.id, x: bx, y: by },
      longitud: Math.hypot(bx - ax, by - ay)
    });
  }
  return out;
}
