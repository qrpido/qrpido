// PYRORIG · Calibrador Universal de Movimientos (PYRORIG/calibre/1): retargeting 3D normalizado, mezcla por zonas y secuencias con crossfade
import { construirTriangulos3D } from './malla3d.mjs';

export const ZONAS_CALIBRE = Object.freeze({
  piernas: ['pelvis', 'caderaDel', 'rodillaDel', 'tobilloDel', 'pieDel', 'caderaTras', 'rodillaTras', 'tobilloTras', 'pieTras'],
  torso: ['pelvis', 'cintura', 'pecho', 'cuello'],
  brazoDel: ['hombroDel', 'codoDel', 'munecaDel'],
  brazoTras: ['hombroTras', 'codoTras', 'munecaTras'],
  dedos: ['dedosDel', 'dedosTras'],
  cabeza: ['cuello', 'cabeza', 'rostro_giro']
});

export const CLAVES_ZONA = Object.freeze(Object.keys(ZONAS_CALIBRE));
const CLAVE_STORAGE = 'pyrorig_calibres_v1';

export function curvaPaso(u, tipo = 'suave') {
  const t = Math.max(0, Math.min(1, Number(u) || 0));
  if (tipo === 'seco') return t * t * t;
  if (tipo === 'resorte') {
    const c1 = 1.70158, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }
  return t * t * (3 - 2 * t);
}

export function espejarPose3D(deltas = {}) {
  const out = {};
  for (const [k, v] of Object.entries(deltas || {})) {
    if (!v) continue;
    const nk = k.endsWith('Del') ? k.slice(0, -3) + 'Tras'
      : k.endsWith('Tras') ? k.slice(0, -4) + 'Del' : k;
    out[nk] = {
      dx: Math.round(-(Number(v.dx) || 0) * 10000) / 10000,
      dy: Math.round((Number(v.dy) || 0) * 10000) / 10000,
      dz: Math.round((Number(v.dz) || 0) * 10000) / 10000
    };
  }
  return out;
}

const pCam0 = {
  pelvis: { dx: 0, dy: 0.012, dz: 0 },
  pecho: { dx: 0, dy: 0.01, dz: 0.018 },
  cabeza: { dx: 0, dy: 0.008, dz: 0.012 },
  rodillaDel: { dx: 0, dy: -0.01, dz: 0.075 },
  tobilloDel: { dx: 0, dy: -0.012, dz: 0.125 },
  pieDel: { dx: 0, dy: -0.01, dz: 0.135 },
  rodillaTras: { dx: 0, dy: 0.005, dz: -0.055 },
  tobilloTras: { dx: 0, dy: -0.005, dz: -0.115 },
  pieTras: { dx: 0, dy: -0.005, dz: -0.12 },
  codoDel: { dx: 0, dy: 0.005, dz: -0.05 },
  munecaDel: { dx: 0, dy: -0.01, dz: -0.085 },
  dedosDel: { dx: 0, dy: -0.012, dz: -0.095 },
  codoTras: { dx: 0, dy: 0.005, dz: 0.055 },
  munecaTras: { dx: 0, dy: -0.015, dz: 0.105 },
  dedosTras: { dx: 0, dy: -0.018, dz: 0.115 }
};
const pCam25 = {
  pelvis: { dx: 0, dy: -0.014, dz: 0 },
  pecho: { dx: 0, dy: -0.014, dz: 0.015 },
  cabeza: { dx: 0, dy: -0.012, dz: 0.01 },
  rodillaDel: { dx: 0, dy: -0.004, dz: 0.01 },
  tobilloDel: { dx: 0, dy: 0, dz: 0.005 },
  pieDel: { dx: 0, dy: 0, dz: 0.01 },
  rodillaTras: { dx: 0, dy: -0.045, dz: 0.055 },
  tobilloTras: { dx: 0, dy: -0.068, dz: 0.02 },
  pieTras: { dx: 0, dy: -0.068, dz: 0.01 },
  codoDel: { dx: 0, dy: 0, dz: -0.01 },
  munecaDel: { dx: 0, dy: 0, dz: -0.015 },
  codoTras: { dx: 0, dy: 0, dz: 0.01 },
  munecaTras: { dx: 0, dy: 0, dz: 0.015 }
};

const pCor0 = {
  pelvis: { dx: 0, dy: 0.028, dz: 0.015 },
  cintura: { dx: 0, dy: 0.024, dz: 0.032 },
  pecho: { dx: 0, dy: 0.02, dz: 0.062 },
  cuello: { dx: 0, dy: 0.016, dz: 0.072 },
  cabeza: { dx: 0, dy: 0.012, dz: 0.076 },
  rostro_giro: { dx: 0, dy: 0.006, dz: 0.095 },
  codoDel: { dx: -0.01, dy: -0.015, dz: -0.07 },
  munecaDel: { dx: 0.02, dy: -0.075, dz: 0.035 },
  dedosDel: { dx: 0.02, dy: -0.085, dz: 0.055 },
  codoTras: { dx: 0.01, dy: -0.01, dz: 0.075 },
  munecaTras: { dx: -0.02, dy: -0.095, dz: 0.14 },
  dedosTras: { dx: -0.02, dy: -0.105, dz: 0.155 },
  rodillaDel: { dx: 0, dy: -0.035, dz: 0.125 },
  tobilloDel: { dx: 0, dy: -0.02, dz: 0.165 },
  pieDel: { dx: 0, dy: -0.018, dz: 0.18 },
  rodillaTras: { dx: 0, dy: 0.005, dz: -0.085 },
  tobilloTras: { dx: 0, dy: -0.065, dz: -0.165 },
  pieTras: { dx: 0, dy: -0.07, dz: -0.175 }
};
const pCor25 = {
  pelvis: { dx: 0, dy: -0.032, dz: 0.01 },
  cintura: { dx: 0, dy: -0.03, dz: 0.028 },
  pecho: { dx: 0, dy: -0.028, dz: 0.055 },
  cabeza: { dx: 0, dy: -0.026, dz: 0.068 },
  rostro_giro: { dx: 0, dy: -0.026, dz: 0.088 },
  codoDel: { dx: 0, dy: -0.02, dz: 0.015 },
  munecaDel: { dx: 0.015, dy: -0.085, dz: 0.09 },
  codoTras: { dx: 0, dy: -0.02, dz: 0.015 },
  munecaTras: { dx: -0.015, dy: -0.085, dz: 0.09 },
  rodillaDel: { dx: 0, dy: -0.02, dz: 0.015 },
  tobilloDel: { dx: 0, dy: -0.025, dz: -0.01 },
  rodillaTras: { dx: 0, dy: -0.09, dz: 0.09 },
  tobilloTras: { dx: 0, dy: -0.125, dz: -0.025 }
};

export const CALIBRES_BASE = Object.freeze([
  {
    formato: 'PYRORIG/calibre/1',
    id: 'caminar_seguro',
    nombre: 'Caminar seguro',
    tipo: 'ciclo',
    curva: 'suave',
    duracion: 1.05,
    zonas: ['piernas', 'torso', 'brazoDel', 'brazoTras', 'dedos', 'cabeza'],
    poses: [
      { p: 0, deltas: pCam0 },
      { p: 0.25, deltas: pCam25 },
      { p: 0.5, deltas: espejarPose3D(pCam0) },
      { p: 0.75, deltas: espejarPose3D(pCam25) }
    ]
  },
  {
    formato: 'PYRORIG/calibre/1',
    id: 'correr_agil',
    nombre: 'Correr ágil',
    tipo: 'ciclo',
    curva: 'suave',
    duracion: 0.62,
    zonas: ['piernas', 'torso', 'brazoDel', 'brazoTras', 'dedos', 'cabeza'],
    poses: [
      { p: 0, deltas: pCor0 },
      { p: 0.25, deltas: pCor25 },
      { p: 0.5, deltas: espejarPose3D(pCor0) },
      { p: 0.75, deltas: espejarPose3D(pCor25) }
    ]
  },
  {
    formato: 'PYRORIG/calibre/1',
    id: 'frenar_resorte',
    nombre: 'Frenar con resorte',
    tipo: 'accion',
    curva: 'resorte',
    duracion: 0.55,
    zonas: ['piernas', 'torso', 'brazoDel', 'brazoTras', 'cabeza'],
    poses: [
      { p: 0, deltas: { pelvis: { dx: 0, dy: 0.015, dz: 0.04 }, pecho: { dx: 0, dy: 0.015, dz: 0.07 }, cabeza: { dx: 0, dy: 0.01, dz: 0.08 }, tobilloDel: { dx: 0, dy: 0, dz: 0.14 }, pieDel: { dx: 0, dy: -0.02, dz: 0.16 } } },
      { p: 0.35, deltas: { pelvis: { dx: 0, dy: 0.045, dz: -0.03 }, pecho: { dx: 0, dy: 0.04, dz: -0.075 }, cabeza: { dx: 0, dy: 0.03, dz: -0.065 }, codoDel: { dx: -0.04, dy: -0.03, dz: 0.05 }, munecaDel: { dx: -0.06, dy: -0.06, dz: 0.09 }, tobilloDel: { dx: 0, dy: 0, dz: 0.14 } } },
      { p: 0.7, deltas: { pelvis: { dx: 0, dy: -0.01, dz: 0.015 }, pecho: { dx: 0, dy: -0.01, dz: 0.02 }, cabeza: { dx: 0, dy: -0.008, dz: 0.025 } } },
      { p: 1, deltas: {} }
    ]
  },
  {
    formato: 'PYRORIG/calibre/1',
    id: 'saludar_mano',
    nombre: 'Saludar con la mano',
    tipo: 'ciclo',
    curva: 'suave',
    duracion: 0.85,
    zonas: ['brazoDel', 'dedos'],
    poses: [
      { p: 0, deltas: { codoDel: { dx: -0.08, dy: -0.14, dz: 0.04 }, munecaDel: { dx: -0.13, dy: -0.34, dz: 0.06 }, dedosDel: { dx: -0.16, dy: -0.41, dz: 0.07 } } },
      { p: 0.25, deltas: { codoDel: { dx: -0.09, dy: -0.15, dz: 0.05 }, munecaDel: { dx: -0.06, dy: -0.35, dz: 0.07 }, dedosDel: { dx: -0.04, dy: -0.42, dz: 0.08 } } },
      { p: 0.5, deltas: { codoDel: { dx: -0.08, dy: -0.14, dz: 0.04 }, munecaDel: { dx: -0.14, dy: -0.34, dz: 0.06 }, dedosDel: { dx: -0.18, dy: -0.41, dz: 0.07 } } },
      { p: 0.75, deltas: { codoDel: { dx: -0.09, dy: -0.15, dz: 0.05 }, munecaDel: { dx: -0.07, dy: -0.35, dz: 0.07 }, dedosDel: { dx: -0.05, dy: -0.42, dz: 0.08 } } }
    ]
  },
  {
    formato: 'PYRORIG/calibre/1',
    id: 'senalar_firme',
    nombre: 'Señalar al frente',
    tipo: 'accion',
    curva: 'resorte',
    duracion: 0.7,
    zonas: ['brazoDel', 'dedos', 'cabeza'],
    poses: [
      { p: 0, deltas: {} },
      { p: 0.4, deltas: { codoDel: { dx: -0.02, dy: -0.11, dz: 0.14 }, munecaDel: { dx: 0.01, dy: -0.17, dz: 0.28 }, dedosDel: { dx: 0.02, dy: -0.18, dz: 0.35 }, rostro_giro: { dx: 0, dy: -0.01, dz: 0.04 } } },
      { p: 0.8, deltas: { codoDel: { dx: -0.02, dy: -0.10, dz: 0.13 }, munecaDel: { dx: 0.01, dy: -0.16, dz: 0.26 }, dedosDel: { dx: 0.02, dy: -0.17, dz: 0.33 }, rostro_giro: { dx: 0, dy: -0.01, dz: 0.03 } } },
      { p: 1, deltas: { codoDel: { dx: -0.02, dy: -0.10, dz: 0.13 }, munecaDel: { dx: 0.01, dy: -0.16, dz: 0.26 }, dedosDel: { dx: 0.02, dy: -0.17, dz: 0.33 } } }
    ]
  },
  {
    formato: 'PYRORIG/calibre/1',
    id: 'asentir_hablar',
    nombre: 'Asentir al hablar',
    tipo: 'ciclo',
    curva: 'suave',
    duracion: 0.9,
    zonas: ['cabeza'],
    poses: [
      { p: 0, deltas: { cabeza: { dx: 0, dy: 0, dz: 0 }, rostro_giro: { dx: 0, dy: 0, dz: 0 } } },
      { p: 0.25, deltas: { cabeza: { dx: 0, dy: 0.018, dz: 0.018 }, rostro_giro: { dx: 0, dy: 0.045, dz: 0.015 } } },
      { p: 0.5, deltas: { cabeza: { dx: 0, dy: -0.008, dz: -0.005 }, rostro_giro: { dx: 0, dy: -0.02, dz: -0.005 } } },
      { p: 0.75, deltas: { cabeza: { dx: 0, dy: 0.012, dz: 0.012 }, rostro_giro: { dx: 0, dy: 0.03, dz: 0.01 } } }
    ]
  }
]);

export function slugCalibre(nombre = '') {
  const s = String(nombre || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48);
  return s || 'calibre_' + Date.now().toString(36);
}

export function crearCalibre({ id, nombre = 'Nuevo movimiento', tipo = 'ciclo', curva = 'suave', duracion = 1, zonas = CLAVES_ZONA, poses = null } = {}) {
  const nom = String(nombre || 'Nuevo movimiento').trim().slice(0, 64) || 'Nuevo movimiento';
  const zValidas = Array.isArray(zonas) && zonas.length ? zonas.filter(z => CLAVES_ZONA.includes(z)) : [...CLAVES_ZONA];
  const basePoses = Array.isArray(poses) && poses.length >= 2
    ? poses.map(x => ({ p: Math.max(0, Math.min(1, Number(x.p) || 0)), deltas: structuredClone(x.deltas || {}) }))
    : [{ p: 0, deltas: {} }, { p: 0.25, deltas: {} }, { p: 0.5, deltas: {} }, { p: 0.75, deltas: {} }];
  basePoses.sort((a, b) => a.p - b.p);
  return {
    formato: 'PYRORIG/calibre/1',
    id: id || slugCalibre(nom),
    nombre: nom,
    tipo: tipo === 'accion' ? 'accion' : 'ciclo',
    curva: ['suave', 'seco', 'resorte'].includes(curva) ? curva : 'suave',
    duracion: Math.max(0.2, Math.min(10, Number(duracion) || 1)),
    zonas: zValidas.length ? zValidas : [...CLAVES_ZONA],
    poses: basePoses
  };
}

export function listarBibliotecaCalibres() {
  const mapa = new Map(CALIBRES_BASE.map(c => [c.id, structuredClone(c)]));
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      const arr = raw ? JSON.parse(raw) : [];
      if (Array.isArray(arr)) {
        for (const item of arr) {
          if (item?.formato === 'PYRORIG/calibre/1' && item.id) mapa.set(item.id, crearCalibre(item));
        }
      }
    }
  } catch {}
  return [...mapa.values()];
}

export function obtenerCalibrePorId(id, biblioteca = null) {
  const lista = biblioteca || listarBibliotecaCalibres();
  return lista.find(c => c.id === id) || null;
}

export function guardarCalibrePersonalizado(calibre) {
  const limpio = crearCalibre(calibre);
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      const prev = raw ? JSON.parse(raw) : [];
      const arr = Array.isArray(prev) ? prev.filter(x => x?.id !== limpio.id) : [];
      arr.push(limpio);
      localStorage.setItem(CLAVE_STORAGE, JSON.stringify(arr));
    }
  } catch {}
  return limpio;
}

export function listarCalibresPersonalizados() {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      const prev = raw ? JSON.parse(raw) : [];
      if (Array.isArray(prev)) return prev.filter(x => x?.formato === 'PYRORIG/calibre/1' && x.id).map(crearCalibre);
    }
  } catch {}
  return [];
}

export function importarCalibresPersonalizados(lista = []) {
  if (!Array.isArray(lista) || !lista.length) return 0;
  let importados = 0;
  for (const item of lista) {
    if (item?.formato === 'PYRORIG/calibre/1' && item.nombre) {
      guardarCalibrePersonalizado(item);
      importados++;
    }
  }
  return importados;
}

export function eliminarCalibrePersonalizado(id) {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(CLAVE_STORAGE);
      const prev = raw ? JSON.parse(raw) : [];
      if (Array.isArray(prev)) {
        localStorage.setItem(CLAVE_STORAGE, JSON.stringify(prev.filter(x => x?.id !== id)));
      }
    }
  } catch {}
}

export function evaluarCalibre3D(calibre, seg = 0) {
  if (!calibre?.poses?.length) return {};
  const dur = Math.max(0.1, Number(calibre.duracion) || 1);
  const ciclico = calibre.tipo !== 'accion';
  const rawT = seg / dur;
  const phase = ciclico ? (rawT - Math.floor(rawT)) : Math.max(0, Math.min(1, rawT));
  const poses = [...calibre.poses].sort((a, b) => a.p - b.p);
  if (ciclico && poses[poses.length - 1].p < 1) {
    poses.push({ p: 1, deltas: poses[0].deltas });
  }
  let a = poses[0], b = poses[poses.length - 1];
  for (let i = 0; i < poses.length - 1; i++) {
    if (phase >= poses[i].p && phase <= poses[i + 1].p) {
      a = poses[i]; b = poses[i + 1]; break;
    }
  }
  const span = Math.max(1e-5, b.p - a.p);
  const s = curvaPaso((phase - a.p) / span, calibre.curva || 'suave');
  const keys = new Set([...Object.keys(a.deltas || {}), ...Object.keys(b.deltas || {})]);
  const out = {};
  for (const k of keys) {
    const va = a.deltas?.[k] || { dx: 0, dy: 0, dz: 0 };
    const vb = b.deltas?.[k] || { dx: 0, dy: 0, dz: 0 };
    out[k] = {
      dx: (va.dx || 0) + ((vb.dx || 0) - (va.dx || 0)) * s,
      dy: (va.dy || 0) + ((vb.dy || 0) - (va.dy || 0)) * s,
      dz: (va.dz || 0) + ((vb.dz || 0) - (va.dz || 0)) * s
    };
  }
  return out;
}

export function aplicarDeltasMalla3D(mallaBase, deltas = {}, { reconstruir = true } = {}) {
  if (!mallaBase?.nodos?.length) return mallaBase;
  // Escala proporcional a la altura del personaje (retargeting universal)
  const ys = mallaBase.nodos.map(n => n.y);
  const altura = Math.max(0.4, Math.max(...ys) - Math.min(...ys));
  const factor = altura / 0.91;
  const nodos = mallaBase.nodos.map(n => {
    const d = deltas[n.id];
    if (!d) return { ...n };
    return {
      ...n,
      x: n.x + (d.dx || 0) * factor,
      y: n.y + (d.dy || 0) * factor,
      z: n.z + (d.dz || 0) * factor
    };
  });
  const res = { ...mallaBase, nodos };
  return reconstruir ? construirTriangulos3D(res) : res;
}

export function mezclarCalibres3D(mallaBase, capas = [], seg = 0, { reconstruir = true } = {}) {
  const acum = {};
  for (const capa of (capas || [])) {
    const cal = capa?.calibre || capa;
    if (!cal?.poses?.length) continue;
    const peso = Math.max(0, Math.min(1, Number(capa?.peso ?? 1)));
    const zonas = Array.isArray(capa?.zonas) && capa.zonas.length ? capa.zonas : (cal.zonas || CLAVES_ZONA);
    const permitidos = new Set();
    for (const z of zonas) for (const id of (ZONAS_CALIBRE[z] || [])) permitidos.add(id);
    const ev = evaluarCalibre3D(cal, Math.max(0, seg - (Number(capa?.inicio) || 0)));
    for (const [id, d] of Object.entries(ev)) {
      if (!permitidos.has(id)) continue;
      if (!acum[id]) {
        acum[id] = { dx: d.dx * peso, dy: d.dy * peso, dz: d.dz * peso };
      } else {
        // Mezcla por prioridad de capa superior (sobreescribe ponderado por peso)
        acum[id] = {
          dx: acum[id].dx * (1 - peso) + d.dx * peso,
          dy: acum[id].dy * (1 - peso) + d.dy * peso,
          dz: acum[id].dz * (1 - peso) + d.dz * peso
        };
      }
    }
  }
  return aplicarDeltasMalla3D(mallaBase, acum, { reconstruir });
}

export function evaluarSecuenciaCalibres3D(mallaBase, secuencia = [], seg = 0, { crossfade = 0.2, biblioteca = null } = {}) {
  if (!Array.isArray(secuencia) || !secuencia.length) return mallaBase;
  const bib = biblioteca || listarBibliotecaCalibres();
  const activos = [];
  for (let i = 0; i < secuencia.length; i++) {
    const item = secuencia[i];
    const cal = item.calibre || obtenerCalibrePorId(item.calibreId, bib);
    if (!cal) continue;
    const ini = Number(item.inicio) || 0;
    const fin = item.fin !== undefined ? Number(item.fin) : ini + cal.duracion;
    if (seg >= ini - crossfade && seg <= fin + crossfade) {
      let peso = 1;
      if (crossfade > 0 && seg < ini) peso = Math.max(0, 1 - (ini - seg) / crossfade);
      else if (crossfade > 0 && seg > fin) peso = Math.max(0, 1 - (seg - fin) / crossfade);
      if (peso > 0.001) activos.push({ calibre: cal, inicio: ini, peso, zonas: item.zonas });
    }
  }
  if (!activos.length) return mallaBase;
  return mezclarCalibres3D(mallaBase, activos, seg);
}
