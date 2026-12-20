// PYRORIG · Esqueleto 3D (x,y,z) con cintura, dedos y giro facial + malla low-poly de triángulos (zero-CDN)

export const NODOS_3D = Object.freeze([
  { id: 'pelvis', nombre: 'Pelvis', padre: null, x: 0, y: 0.04, z: 0, r: 0.13 },
  { id: 'cintura', nombre: 'Cintura', padre: 'pelvis', x: 0, y: -0.06, z: 0, r: 0.11 },
  { id: 'pecho', nombre: 'Pecho', padre: 'cintura', x: 0, y: -0.20, z: 0.01, r: 0.14 },
  { id: 'cuello', nombre: 'Cuello', padre: 'pecho', x: 0, y: -0.30, z: 0, r: 0.06 },
  { id: 'cabeza', nombre: 'Cabeza', padre: 'cuello', x: 0, y: -0.43, z: 0.01, r: 0.14 },
  { id: 'rostro_giro', nombre: 'Giro facial', padre: 'cabeza', x: 0, y: -0.43, z: 0.16, r: 0.05 },
  { id: 'hombroDel', nombre: 'Hombro izq.', padre: 'pecho', x: -0.17, y: -0.24, z: 0, r: 0.06 },
  { id: 'codoDel', nombre: 'Codo izq.', padre: 'hombroDel', x: -0.23, y: -0.08, z: 0.02, r: 0.05 },
  { id: 'munecaDel', nombre: 'Muñeca izq.', padre: 'codoDel', x: -0.26, y: 0.07, z: 0.04, r: 0.04 },
  { id: 'dedosDel', nombre: 'Dedos izq.', padre: 'munecaDel', x: -0.28, y: 0.14, z: 0.05, r: 0.035 },
  { id: 'hombroTras', nombre: 'Hombro der.', padre: 'pecho', x: 0.17, y: -0.24, z: 0, r: 0.06 },
  { id: 'codoTras', nombre: 'Codo der.', padre: 'hombroTras', x: 0.23, y: -0.08, z: 0.02, r: 0.05 },
  { id: 'munecaTras', nombre: 'Muñeca der.', padre: 'codoTras', x: 0.26, y: 0.07, z: 0.04, r: 0.04 },
  { id: 'dedosTras', nombre: 'Dedos der.', padre: 'munecaTras', x: 0.28, y: 0.14, z: 0.05, r: 0.035 },
  { id: 'caderaDel', nombre: 'Cadera izq.', padre: 'pelvis', x: -0.09, y: 0.08, z: 0, r: 0.07 },
  { id: 'rodillaDel', nombre: 'Rodilla izq.', padre: 'caderaDel', x: -0.10, y: 0.27, z: 0.02, r: 0.06 },
  { id: 'tobilloDel', nombre: 'Tobillo izq.', padre: 'rodillaDel', x: -0.10, y: 0.44, z: 0, r: 0.045 },
  { id: 'pieDel', nombre: 'Pie izq.', padre: 'tobilloDel', x: -0.11, y: 0.48, z: 0.09, r: 0.045 },
  { id: 'caderaTras', nombre: 'Cadera der.', padre: 'pelvis', x: 0.09, y: 0.08, z: 0, r: 0.07 },
  { id: 'rodillaTras', nombre: 'Rodilla der.', padre: 'caderaTras', x: 0.10, y: 0.27, z: 0.02, r: 0.06 },
  { id: 'tobilloTras', nombre: 'Tobillo der.', padre: 'rodillaTras', x: 0.10, y: 0.44, z: 0, r: 0.045 },
  { id: 'pieTras', nombre: 'Pie der.', padre: 'tobilloTras', x: 0.11, y: 0.48, z: 0.09, r: 0.045 }
]);

const SEGMENTOS_VOLUMEN = [
  ['pelvis', 'cintura', '#3b82f6'],
  ['cintura', 'pecho', '#60a5fa'],
  ['pecho', 'cuello', '#93c5fd'],
  ['cuello', 'cabeza', '#fde68a'],
  ['cabeza', 'rostro_giro', '#fcd34d'],
  ['hombroDel', 'codoDel', '#38bdf8'],
  ['codoDel', 'munecaDel', '#7dd3fc'],
  ['munecaDel', 'dedosDel', '#bae6fd'],
  ['hombroTras', 'codoTras', '#0ea5e9'],
  ['codoTras', 'munecaTras', '#38bdf8'],
  ['munecaTras', 'dedosTras', '#7dd3fc'],
  ['caderaDel', 'rodillaDel', '#2563eb'],
  ['rodillaDel', 'tobilloDel', '#3b82f6'],
  ['tobilloDel', 'pieDel', '#93c5fd'],
  ['caderaTras', 'rodillaTras', '#1d4ed8'],
  ['rodillaTras', 'tobilloTras', '#2563eb'],
  ['tobilloTras', 'pieTras', '#60a5fa']
];

export function crearMalla3D(opts = {}) {
  const nodos = NODOS_3D.map(n => ({
    id: n.id, nombre: n.nombre, padre: n.padre,
    x: n.x, y: n.y, z: n.z, r: n.r
  }));
  const malla = {
    formato: 'PYRORIG/malla3d/1',
    activo: Boolean(opts.activo),
    modoRender: opts.modoRender === 'ps1_3d' ? 'ps1_3d' : '2d_vistas',
    anguloY: Number(opts.anguloY) || 0,
    profundidad: Number(opts.profundidad) || 1,
    nodos,
    vertices: [],
    triangulos: []
  };
  return construirTriangulos3D(malla);
}

export function construirTriangulos3D(malla, { siluetaFrente = null, siluetaLateral = null } = {}) {
  const map = new Map((malla?.nodos || []).map(n => [n.id, n]));
  const vertices = [];
  const triangulos = [];
  const prof = Math.max(0.35, Math.min(2.2, Number(malla?.profundidad) || 1));

  // Estimar factor de anchura/profundidad si llegan siluetas normalizadas
  let escX = malla.escX ?? 1, escZ = prof*(malla.factorZ ?? 1);
  if (Array.isArray(siluetaFrente) && siluetaFrente.length >= 6) {
    const xs = siluetaFrente.map(p => p.x);
    const ancho = Math.max(...xs) - Math.min(...xs);
    if (ancho > 0.15) escX = Math.max(0.7, Math.min(1.5, ancho / 0.52));
  }
  if (Array.isArray(siluetaLateral) && siluetaLateral.length >= 6) {
    const xs = siluetaLateral.map(p => p.x);
    const fondo = Math.max(...xs) - Math.min(...xs);
    if (fondo > 0.1) escZ = Math.max(0.5, Math.min(1.8, (fondo / 0.34) * prof));
  }

  // Generar prisma low-poly de 4 caras (8 triángulos por segmento) estilo PS1 con UV frontal
  for (const [idA, idB, color] of SEGMENTOS_VOLUMEN) {
    const a = map.get(idA), b = map.get(idB);
    if (!a || !b) continue;
    const rxA = (a.r || 0.06) * escX, rzA = (a.r || 0.06) * 0.78 * escZ;
    const rxB = (b.r || 0.05) * escX, rzB = (b.r || 0.05) * 0.78 * escZ;
    const base = vertices.length;
    const anillo = (n, rx, rz) => [
      { x: n.x, y: n.y, z: n.z + rz, u: 0.5 + n.x, v: 0.5 + n.y },
      { x: n.x + rx, y: n.y, z: n.z, u: 0.5 + n.x + rx, v: 0.5 + n.y },
      { x: n.x, y: n.y, z: n.z - rz, u: 0.5 + n.x, v: 0.5 + n.y },
      { x: n.x - rx, y: n.y, z: n.z, u: 0.5 + n.x - rx, v: 0.5 + n.y }
    ];
    for (const pt of [...anillo(a, rxA, rzA), ...anillo(b, rxB, rzB)]) {
      vertices.push({
        x: Math.round(pt.x * 10000) / 10000,
        y: Math.round(pt.y * 10000) / 10000,
        z: Math.round(pt.z * 10000) / 10000,
        u: Math.max(0, Math.min(1, Math.round(pt.u * 10000) / 10000)),
        v: Math.max(0, Math.min(1, Math.round(pt.v * 10000) / 10000))
      });
    }
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      const a0 = base + k, a1 = base + k2, b0 = base + 4 + k, b1 = base + 4 + k2;
      triangulos.push({ i: [a0, a1, b1], color, seg: idA + '_' + idB });
      triangulos.push({ i: [a0, b1, b0], color, seg: idA + '_' + idB });
    }
  }
  return { ...malla, escX, factorZ:escZ/prof, vertices, triangulos };
}

export function elegirVistaPorAngulo(anguloDeg = 0) {
  const a = ((Number(anguloDeg) || 0) % 360 + 360) % 360;
  if (a < 25 || a >= 335) return { k: 'frente', espejar: false };
  if (a < 70) return { k: 'tres_cuartos', espejar: false };
  if (a < 115) return { k: 'perfil', espejar: false };
  if (a < 155) return { k: 'espalda_tres_cuartos', espejar: false };
  if (a < 205) return { k: 'espalda', espejar: false };
  if (a < 245) return { k: 'espalda_tres_cuartos', espejar: true };
  if (a < 290) return { k: 'perfil', espejar: true };
  return { k: 'tres_cuartos', espejar: true };
}
