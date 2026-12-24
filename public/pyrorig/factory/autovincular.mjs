// PYRORIG v70 · Auto-vinculación determinista por convención de nombres (vistas, despiece 2D, manos 4/4 y 31 canales faciales)
import { vistas as CATALOGO_VISTAS } from './catalogo.mjs';
import { crearMontaje, GESTOS_MANO } from './articulado.mjs';
import { canales, canalesAvanzados, nuevaCara, situar, clave } from './rostro.mjs';

const TODOS_CANALES = new Set([...canales, ...canalesAvanzados]);
const ALIAS_VISTAS = {
  frente: 'frente',
  frontal: 'frente',
  front: 'frente',
  tres_cuartos: 'tres_cuartos',
  '3_4': 'tres_cuartos',
  trescuartos: 'tres_cuartos',
  perfil: 'perfil',
  lateral: 'perfil',
  espalda_tres_cuartos: 'espalda_tres_cuartos',
  espalda_3_4: 'espalda_tres_cuartos',
  espalda: 'espalda',
  trasera: 'espalda'
};

function normalizarNombre(raw) {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\.(png|jpe?g|webp)$/i, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function quitarPrefijoActor(stem, prefijosActor) {
  let s = stem.replace(/^\d{1,3}_/, '');
  for (const pre of prefijosActor) {
    if (pre && s.startsWith(pre + '_')) {
      s = s.slice(pre.length + 1);
      break;
    }
  }
  return s;
}

export function clasificarNombrePieza(nombre, actorNombre = '') {
  const stemRaw = normalizarNombre(nombre);
  if (!stemRaw) return null;
  const actorSlug = normalizarNombre(actorNombre);
  const prefijos = [];
  if (actorSlug) {
    prefijos.push(actorSlug);
    const partes = actorSlug.split('_').filter(Boolean);
    if (partes.length > 1) prefijos.push(partes[0]);
  }
  const stem = quitarPrefijoActor(stemRaw, prefijos);

  // Prefijo opcional por vista: ej. tres_cuartos__rig_torso o perfil__boca_aa
  let vistaPrefijo = null;
  let resto = stem;
  const sepIdx = stem.indexOf('__');
  if (sepIdx > 0) {
    const vCand = ALIAS_VISTAS[stem.slice(0, sepIdx)];
    if (vCand) {
      vistaPrefijo = vCand;
      resto = stem.slice(sepIdx + 2);
    }
  }

  // 1. Vistas base: vista_frente, vista_tres_cuartos, vista_perfil, vista_espalda_tres_cuartos, vista_espalda (o nombre directo)
  if (!vistaPrefijo) {
    const sinVista = resto.startsWith('vista_') ? resto.slice(6) : resto;
    const vMatch = ALIAS_VISTAS[sinVista];
    if (vMatch && CATALOGO_VISTAS.includes(vMatch) && (resto.startsWith('vista_') || resto === sinVista)) {
      return { tipo: 'vista', vista: vMatch };
    }
  }

  // 2. Manos 4/4: mano_1_abierta, mano_2_agarre, mano_puno, mano_del_senalar, mano_tras_agarre
  const mMano = /^mano_(?:(1|2|del|tras|izq|der)_)?(abierta|agarre|puno|senalar)$/.exec(resto);
  if (mMano && GESTOS_MANO.includes(mMano[2])) {
    const lado = mMano[1];
    const huesos = !lado ? ['brazo_1_muneca', 'brazo_2_muneca']
      : (lado === '2' || lado === 'tras' || lado === 'izq') ? ['brazo_2_muneca']
      : ['brazo_1_muneca'];
    return { tipo: 'mano', vista: vistaPrefijo, gesto: mMano[2], huesos };
  }

  // 3. Canales faciales (31 canales): boca_mbp, pupila_izq, ceja_der, ojos_abiertos, etc. (opcional prefijo rostro_)
  const sinRostro = resto.startsWith('rostro_') ? resto.slice(7) : resto;
  if (TODOS_CANALES.has(sinRostro)) {
    return { tipo: 'rostro', vista: vistaPrefijo, canal: sinRostro };
  }

  // 4. Despiece 2D: rig_<huesoId> (ej. rig_torso, rig_cabeza_1, rig_brazo_1_hombro, rig_cola_1)
  if (resto.startsWith('rig_') || resto.startsWith('hueso_')) {
    let huesoId = resto.startsWith('rig_') ? resto.slice(4) : resto.slice(6);
    if (huesoId === 'cabeza') huesoId = 'cabeza_1';
    if (huesoId === 'cola') huesoId = 'cola_1';
    return { tipo: 'hueso', vista: vistaPrefijo, huesoId };
  }

  return null;
}

export function autoVincularPersonaje(f, fotos = [], { vistaObjetivo = 'frente', soloFaltantes = false } = {}) {
  if (!f || !Array.isArray(fotos)) {
    return { vistasVinculadas: 0, huesosVinculados: 0, manosVinculadas: 0, canalesFaciales: 0, faltanRigFacial: [], resumen: 'Sin piezas para vincular.' };
  }
  f.vistas = Array.isArray(f.vistas) ? f.vistas : [];

  let vistasVinculadas = 0;
  let huesosVinculados = 0;
  let manosVinculadas = 0;
  let canalesFaciales = 0;
  const faltanRigFacial = [];

  const clasificadas = fotos.map(p => ({ p, cls: clasificarNombrePieza(p?.nombre, f.nombre) })).filter(x => x.cls);

  // 1. Vincular vistas base primero
  for (const { p, cls } of clasificadas) {
    if (cls.tipo !== 'vista') continue;
    const pid = clave(p);
    const existente = f.vistas.find(v => v.k === cls.vista);
    if (existente) {
      if (!soloFaltantes && existente.pieza !== pid) {
        existente.pieza = pid;
        existente.w = p.w;
        existente.h = p.h;
        vistasVinculadas++;
      }
    } else {
      f.vistas.push({ k: cls.vista, pieza: pid, w: p.w, h: p.h, puntos: [] });
      vistasVinculadas++;
    }
  }

  const resolverVista = pref => {
    if (pref) return f.vistas.find(v => v.k === pref) || null;
    return f.vistas.find(v => v.k === vistaObjetivo) || f.vistas.find(v => v.k === 'frente') || f.vistas[0] || null;
  };

  // 2. Vincular huesos 2D y manos 4/4
  for (const { p, cls } of clasificadas) {
    if (cls.tipo !== 'hueso' && cls.tipo !== 'mano') continue;
    const v = resolverVista(cls.vista);
    if (!v) continue;
    if (!v.montaje) v.montaje = crearMontaje(f.rigUniversal?.receta ?? f.rigUniversal ?? 'humano');
    const pid = clave(p);
    if (cls.tipo === 'hueso') {
      const hueso = v.montaje.huesos.find(b => b.id === cls.huesoId);
      if (hueso && (!soloFaltantes || !hueso.pieza)) {
        hueso.pieza = pid;
        v.montaje.activo = true;
        delete v.montaje.borrador;
        huesosVinculados++;
      }
    } else if (cls.tipo === 'mano') {
      for (const hId of cls.huesos) {
        const muneca = v.montaje.huesos.find(b => b.id === hId);
        if (!muneca) continue;
        muneca.manos = muneca.manos || {};
        if (!soloFaltantes || !muneca.manos[cls.gesto]) {
          muneca.manos[cls.gesto] = pid;
          manosVinculadas++;
        }
      }
    }
  }

  // 3. Vincular los 31 canales faciales
  for (const { p, cls } of clasificadas) {
    if (cls.tipo !== 'rostro') continue;
    const v = resolverVista(cls.vista);
    if (!v || clave(p) === v.pieza) continue;
    if (!p.rig?.pivote) {
      faltanRigFacial.push(p);
      continue;
    }
    v.rostro = v.rostro || nuevaCara();
    if (soloFaltantes && v.rostro.capas?.[cls.canal]) continue;
    if (f.boca === 'hocico') {
      v.rostro.zonas = v.rostro.zonas || {};
      if (!v.rostro.zonas.trufa_fija) {
        v.rostro.zonas.trufa_fija = {
          x: Math.max(0, Math.floor(v.w * 0.42)),
          y: Math.max(0, Math.floor(v.h * 0.16)),
          w: Math.max(8, Math.floor(v.w * 0.16)),
          h: Math.max(6, Math.floor(v.h * 0.04))
        };
      }
      if (!v.rostro.zonas.mandibula_mascara) {
        const yMin = v.rostro.zonas.trufa_fija.y + v.rostro.zonas.trufa_fija.h + 2;
        v.rostro.zonas.mandibula_mascara = {
          x: Math.max(0, Math.floor(v.w * 0.34)),
          y: Math.min(Math.max(0, v.h - 12), yMin),
          w: Math.max(12, Math.floor(v.w * 0.32)),
          h: Math.max(10, Math.min(v.h - Math.min(Math.max(0, v.h - 12), yMin), Math.floor(v.h * 0.14)))
        };
      }
      const mBox = v.rostro.zonas.mandibula_mascara;
      if (!v.rostro.anclas.boca) {
        v.rostro.anclas.boca = { x: Math.floor(mBox.x + mBox.w / 2), y: Math.floor(mBox.y + mBox.h / 2), s: 1 };
      }
    }
    situar(v, v.rostro, cls.canal, p);
    canalesFaciales++;
  }

  const resumen = [
    vistasVinculadas + ' vista(s)',
    huesosVinculados + ' hueso(s)',
    manosVinculadas + ' mano(s)',
    canalesFaciales + ' canal(es) facial(es)'
  ].join(' · ');

  return { vistasVinculadas, huesosVinculados, manosVinculadas, canalesFaciales, faltanRigFacial, resumen };
}
