// PYRORIG · Interacciones físicas 2.5D (IK suave, agarre persistente A→prop→B, cambio de mano y puntos de contacto)
import { evaluarPoseOrganica } from './organico.mjs';
import { cadena } from './anatomia.mjs';

export const TIPOS_INTERACCION = Object.freeze([
  'mirarse',
  'dar_mano',
  'abrazarse',
  'entregar_objeto',
  'empujar',
  'sentarse',
  'beber_vaso',
  'levantar_objeto'
]);

export const ETIQUETAS_INTERACCION = Object.freeze({
  mirarse: 'Mirarse al conversar',
  dar_mano: 'Dar la mano',
  abrazarse: 'Abrazarse',
  entregar_objeto: 'Entregar un objeto',
  empujar: 'Empujar',
  sentarse: 'Sentarse en silla',
  beber_vaso: 'Beber de un vaso',
  levantar_objeto: 'Levantar objeto'
});

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = u => { const t = acotar(u, 0, 1); return t * t * (3 - 2 * t); };

export function pesoInteraccion(it, t) {
  const ini = Number(it.inicio) || 0;
  const fin = Math.max(ini + 0.05, Number(it.fin) || ini + 2);
  // Rampa mínima de ~3.6 cuadros a 24 FPS para evitar latigazos IK al entrar/salir.
  const fade = Math.min(Math.max(0.15, (fin - ini) * 0.2), (fin - ini) * 0.45);
  if (t < ini || t > fin) return 0;
  let w = 1;
  if (fade > 0 && t < ini + fade) w = smooth((t - ini) / fade);
  else if (fade > 0 && t > fin - fade) w = smooth((fin - t) / fade);
  return acotar(w * (Number(it.intensidad ?? 1)), 0, 1);
}

export function mundoDesdeLocal(lx, ly, tr) {
  return {
    x: tr.pt.x + (lx - tr.im.w * 0.5) * tr.s,
    y: tr.pt.y + (ly - tr.im.h * 0.5) * tr.s
  };
}

export function localDesdeMundo(wx, wy, tr) {
  const s = Math.max(1e-5, tr.s);
  return {
    x: (wx - tr.pt.x) / s + tr.im.w * 0.5,
    y: (wy - tr.pt.y) / s + tr.im.h * 0.5
  };
}

function obtenerPoseBase(rec, t) {
  if (!rec?.montaje) return null;
  return evaluarPoseOrganica(rec.montaje, rec.w, rec.h, t, { adn: rec.adn }).pose;
}

function puntoCabezaMundo(tr, pose) {
  const cabId = tr.im.montaje?.cabezaFacial ?? 'cabeza_1';
  const p = pose?.get(cabId) || pose?.get('cabeza_1');
  if (p) return mundoDesdeLocal(p.x, p.y, tr);
  return mundoDesdeLocal(tr.im.w * 0.5, tr.im.h * 0.24, tr);
}

function puntoTorsoMundo(tr, pose) {
  const p = pose?.get('torso') || pose?.get('columna_media') || pose?.get('pelvis');
  if (p) return mundoDesdeLocal(p.x, p.y, tr);
  return mundoDesdeLocal(tr.im.w * 0.5, tr.im.h * 0.48, tr);
}

function puntoMunecaMundo(tr, pose, brazoId, fallback) {
  const p = brazoId && pose?.get(brazoId);
  if (p) return mundoDesdeLocal(p.x, p.y, tr);
  return fallback;
}

function offsetParaAgarre(itemProp, objetivoMundo, peso = 1) {
  const ag = itemProp.c.agarre || { x: 0.5, y: 0.5 };
  const shiftX = (ag.x - 0.5) * itemProp.tr.im.w * itemProp.tr.s;
  const shiftY = (ag.y - 0.5) * itemProp.tr.im.h * itemProp.tr.s;
  return {
    dx: (objetivoMundo.x - itemProp.tr.pt.x - shiftX) * peso,
    dy: (objetivoMundo.y - itemProp.tr.pt.y - shiftY) * peso
  };
}

export function puntoAgarrePropMundo(c, tr, propOffset = null) {
  const ag = c?.agarre || { x: 0.5, y: 0.5 };
  const dx = propOffset?.dx || 0, dy = propOffset?.dy || 0;
  return {
    x: tr.pt.x + dx + (ag.x - 0.5) * tr.im.w * tr.s,
    y: tr.pt.y + dy + (ag.y - 0.5) * tr.im.h * tr.s
  };
}

function elegirBrazoCercano(tr, pose, objetivoMundo, preferido) {
  const m = tr.im.montaje;
  if (!m) return null;
  if (preferido && cadena(m, preferido)) return preferido;
  const cands = m.huesos.filter(b => /^brazo_\d+_muneca$/i.test(b.id) && cadena(m, b.id));
  if (!cands.length) return null;
  let mejor = cands[0].id, bestD = Infinity;
  for (const b of cands) {
    const p = pose?.get(b.id);
    if (!p) continue;
    const wm = mundoDesdeLocal(p.x, p.y, tr);
    const d = Math.hypot(wm.x - objetivoMundo.x, wm.y - objetivoMundo.y);
    if (d < bestD) { bestD = d; mejor = b.id; }
  }
  return mejor;
}

function elegirTobillos(m) {
  if (!m) return [];
  return m.huesos.filter(b => /^pierna_\d+_tobillo$/i.test(b.id) && cadena(m, b.id)).map(b => b.id);
}

function asegurarSalida(porCapa, capa) {
  let out = porCapa.get(capa);
  if (!out) {
    out = {
      restricciones: { raizOffset: { x: 0, y: 0 }, torsoRotDelta: 0, cabezaRotDelta: 0, objetivosIK: [], manos: {} },
      miradaObjetivo: null,
      propOffset: null,
      agarreMeta: null
    };
    porCapa.set(capa, out);
  }
  return out;
}

function aplicarMirada(out, desdeMundo, haciaMundo, peso) {
  const dx = haciaMundo.x - desdeMundo.x;
  const dy = haciaMundo.y - desdeMundo.y;
  const dist = Math.max(40, Math.hypot(dx, dy));
  const gx = acotar((dx / dist) * 1.15, -1, 1) * peso;
  const gy = acotar((dy / dist) * 1.15, -1, 1) * peso;
  out.miradaObjetivo = { x: gx, y: gy };
  out.restricciones.cabezaRotDelta += acotar(Math.atan2(dy, Math.abs(dx) + 80) * (180 / Math.PI) * 0.45, -14, 14) * peso;
}

export function resolverInteraccionesEscena(e, recursos, transforms, t) {
  const porCapa = new Map();
  const lista = Array.isArray(e?.interacciones) ? e.interacciones : [];

  // Mapear actorId y piezaId -> capa + transform
  const capaPorActor = new Map();
  const capaPorPieza = new Map();
  const propsPoseidos = [];
  for (const [c, tr] of transforms) {
    if (c.actor && !capaPorActor.has(c.actor)) capaPorActor.set(c.actor, { c, tr });
    if (c.pieza && !capaPorPieza.has(c.pieza)) capaPorPieza.set(c.pieza, { c, tr });
    if (!c.actor && c.pieza && c.poseedor?.actor) propsPoseidos.push({ c, tr });
  }
  if (!lista.length && !propsPoseidos.length) return porCapa;

  const poses = new Map();
  const poseDe = item => {
    if (!poses.has(item.c)) poses.set(item.c, obtenerPoseBase(item.tr.im, t));
    return poses.get(item.c);
  };

  // 1. Posesión inicial persistente en props (ej. al crear continuación desde Producción).
  for (const itemProp of propsPoseidos) {
    const itemDue = capaPorActor.get(itemProp.c.poseedor.actor);
    if (!itemDue) continue;
    const poseDue = poseDe(itemDue);
    const torDue = puntoTorsoMundo(itemDue.tr, poseDue);
    const br = elegirBrazoCercano(itemDue.tr, poseDue, itemProp.tr.pt, itemProp.c.poseedor.brazo);
    const manoMundo = puntoMunecaMundo(itemDue.tr, poseDue, br, { x: torDue.x + 22, y: torDue.y + 14 });
    const outDue = asegurarSalida(porCapa, itemDue.c);
    const outProp = asegurarSalida(porCapa, itemProp.c);
    if (br) outDue.restricciones.manos[br] = 'agarre';
    outProp.propOffset = offsetParaAgarre(itemProp, manoMundo, 1);
    outProp.agarreMeta = { actorId: itemDue.c.actor, capaActor: itemDue.c, brazoId: br, objetivoMundo: manoMundo, fase: 'poseedor' };
  }

  // 2. Interacciones activas o con retención persistente.
  for (const it of lista) {
    const ini = Number(it.inicio) || 0;
    const fin = Math.max(ini + 0.05, Number(it.fin) || ini + 2);
    const esEntrega3 = it.tipo === 'entregar_objeto' && Boolean(it.prop) && capaPorPieza.has(it.prop);
    const retenido = esEntrega3 && it.retener !== false && t > fin;
    const peso = retenido ? 1 : pesoInteraccion(it, t);
    if (peso <= 0.001) continue;
    const itemA = capaPorActor.get(it.a);
    const itemB = capaPorActor.get(it.b) || capaPorPieza.get(it.b);
    if (!itemA || !itemB || itemA.c === itemB.c) continue;

    const poseA = poseDe(itemA);
    const poseB = poseDe(itemB);
    const esActorB = Boolean(itemB.c.actor);
    const outA = asegurarSalida(porCapa, itemA.c);
    const outB = asegurarSalida(porCapa, itemB.c);

    const cabA = puntoCabezaMundo(itemA.tr, poseA);
    const cabB = esActorB ? puntoCabezaMundo(itemB.tr, poseB) : { x: itemB.tr.pt.x, y: itemB.tr.pt.y };
    const torA = puntoTorsoMundo(itemA.tr, poseA);
    const torB = esActorB ? puntoTorsoMundo(itemB.tr, poseB) : { x: itemB.tr.pt.x, y: itemB.tr.pt.y };
    const dirAB = torB.x >= torA.x ? 1 : -1;
    const dur = Math.max(0.1, fin - ini);
    const u = acotar((t - ini) / dur, 0, 1);

    if (it.tipo === 'mirarse') {
      aplicarMirada(outA, cabA, cabB, peso);
      if (esActorB) aplicarMirada(outB, cabB, cabA, peso);
    } else if (it.tipo === 'dar_mano' && esActorB) {
      const mid = {
        x: (torA.x + torB.x) * 0.5,
        y: (torA.y + torB.y) * 0.5 + Math.sin(t * 9) * 5 * peso + 14
      };
      const brA = elegirBrazoCercano(itemA.tr, poseA, mid, it.brazoA);
      const brB = elegirBrazoCercano(itemB.tr, poseB, mid, it.brazoB);
      if (brA) {
        const loc = localDesdeMundo(mid.x, mid.y, itemA.tr);
        outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
      }
      if (brB) {
        const loc = localDesdeMundo(mid.x, mid.y, itemB.tr);
        outB.restricciones.objetivosIK.push({ id: brB, x: loc.x, y: loc.y, peso, sentido: 0 });
      }
      aplicarMirada(outA, cabA, cabB, peso);
      aplicarMirada(outB, cabB, cabA, peso);
    } else if (it.tipo === 'abrazarse' && esActorB) {
      const brA = elegirBrazoCercano(itemA.tr, poseA, torB, it.brazoA);
      const brB = elegirBrazoCercano(itemB.tr, poseB, torA, it.brazoB);
      const objetivoA = { x: torB.x + dirAB * 12, y: torB.y - 6 };
      const objetivoB = { x: torA.x - dirAB * 12, y: torA.y - 6 };
      if (brA) {
        const loc = localDesdeMundo(objetivoA.x, objetivoA.y, itemA.tr);
        outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
      }
      if (brB) {
        const loc = localDesdeMundo(objetivoB.x, objetivoB.y, itemB.tr);
        outB.restricciones.objetivosIK.push({ id: brB, x: loc.x, y: loc.y, peso, sentido: 0 });
      }
      outA.restricciones.torsoRotDelta += dirAB * 8 * peso;
      outB.restricciones.torsoRotDelta -= dirAB * 8 * peso;
    } else if (it.tipo === 'entregar_objeto' && esEntrega3 && esActorB) {
      // Entrega de 3 nodos: Actor A -> Prop (con pivoteAgarre) -> Actor B en 3 fases persistentes.
      const itemProp = capaPorPieza.get(it.prop);
      const outProp = asegurarSalida(porCapa, itemProp.c);
      const brA = elegirBrazoCercano(itemA.tr, poseA, torB, it.brazoA);
      const brB = elegirBrazoCercano(itemB.tr, poseB, torA, it.brazoB);
      const pManoA = puntoMunecaMundo(itemA.tr, poseA, brA, { x: torA.x + dirAB * 24, y: torA.y + 10 });
      const pManoB = puntoMunecaMundo(itemB.tr, poseB, brB, { x: torB.x - dirAB * 24, y: torB.y + 10 });
      const puntoCambio = { x: (torA.x + torB.x) * 0.5, y: (torA.y + torB.y) * 0.5 + 4 };

      if (retenido) {
        if (brB) outB.restricciones.manos[brB] = 'agarre';
        outProp.propOffset = offsetParaAgarre(itemProp, pManoB, 1);
        outProp.agarreMeta = { actorId: it.b, capaActor: itemB.c, brazoId: brB, objetivoMundo: pManoB, fase: 'posesion_b' };
      } else if (u < 0.35) {
        // Fase 1: Posesión A avanzando al punto de contacto.
        const k1 = smooth(u / 0.35);
        const punto = {
          x: pManoA.x + (puntoCambio.x - pManoA.x) * k1,
          y: pManoA.y + (puntoCambio.y - pManoA.y) * k1 - Math.sin(k1 * Math.PI) * 10
        };
        if (brA) {
          const locA = localDesdeMundo(punto.x, punto.y, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: brA, x: locA.x, y: locA.y, peso, sentido: 0 });
          outA.restricciones.manos[brA] = 'agarre';
        }
        if (brB && u > 0.2) {
          const locB = localDesdeMundo(puntoCambio.x, puntoCambio.y, itemB.tr);
          outB.restricciones.objetivosIK.push({ id: brB, x: locB.x, y: locB.y, peso: peso * smooth((u - 0.2) / 0.15) * 0.5, sentido: 0 });
        }
        outProp.propOffset = offsetParaAgarre(itemProp, punto, 1);
        outProp.agarreMeta = { actorId: it.a, capaActor: itemA.c, brazoId: brA, objetivoMundo: punto, fase: 'posesion_a' };
        aplicarMirada(outA, cabA, punto, peso);
        aplicarMirada(outB, cabB, punto, peso * k1);
      } else if (u <= 0.65) {
        // Fase 2: Doble contacto / Transferencia exacta en puntoCambio.
        const k2 = smooth((u - 0.35) / 0.30);
        if (brA) {
          const locA = localDesdeMundo(puntoCambio.x, puntoCambio.y, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: brA, x: locA.x, y: locA.y, peso, sentido: 0 });
          outA.restricciones.manos[brA] = 'agarre';
        }
        if (brB) {
          const locB = localDesdeMundo(puntoCambio.x, puntoCambio.y, itemB.tr);
          outB.restricciones.objetivosIK.push({ id: brB, x: locB.x, y: locB.y, peso: peso * (0.5 + 0.5 * smooth((u - 0.35) / 0.12)), sentido: 0 });
          outB.restricciones.manos[brB] = 'agarre';
        }
        outProp.propOffset = offsetParaAgarre(itemProp, puntoCambio, 1);
        outProp.agarreMeta = {
          actorId: k2 < 0.5 ? it.a : it.b,
          capaActor: k2 < 0.5 ? itemA.c : itemB.c,
          brazoId: k2 < 0.5 ? brA : brB,
          objetivoMundo: puntoCambio,
          fase: 'transferencia'
        };
        aplicarMirada(outA, cabA, puntoCambio, peso);
        aplicarMirada(outB, cabB, puntoCambio, peso);
      } else {
        // Fase 3: Posesión B y retirada suave de A.
        const k3 = smooth((u - 0.65) / 0.35);
        const wA = peso * (1 - k3);
        if (brA && wA > 0.01) {
          const locA = localDesdeMundo(puntoCambio.x, puntoCambio.y, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: brA, x: locA.x, y: locA.y, peso: wA, sentido: 0 });
        }
        const punto = {
          x: puntoCambio.x + (pManoB.x - puntoCambio.x) * k3,
          y: puntoCambio.y + (pManoB.y - puntoCambio.y) * k3
        };
        if (brB) {
          const locB = localDesdeMundo(punto.x, punto.y, itemB.tr);
          outB.restricciones.objetivosIK.push({ id: brB, x: locB.x, y: locB.y, peso: peso * (1 - 0.25 * k3), sentido: 0 });
          outB.restricciones.manos[brB] = 'agarre';
        }
        outProp.propOffset = offsetParaAgarre(itemProp, punto, 1);
        outProp.agarreMeta = { actorId: it.b, capaActor: itemB.c, brazoId: brB, objetivoMundo: punto, fase: 'posesion_b' };
        aplicarMirada(outA, cabA, punto, peso * (1 - 0.5 * k3));
        aplicarMirada(outB, cabB, punto, peso);
      }
    } else if (it.tipo === 'entregar_objeto') {
      const pPaso = smooth(u);
      const punto = {
        x: torA.x + (torB.x - torA.x) * (0.28 + 0.44 * pPaso),
        y: torA.y + (torB.y - torA.y) * 0.5 - Math.sin(pPaso * Math.PI) * 18
      };
      const brA = elegirBrazoCercano(itemA.tr, poseA, punto, it.brazoA);
      if (brA) {
        const loc = localDesdeMundo(punto.x, punto.y, itemA.tr);
        outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
        outA.restricciones.manos[brA] = 'agarre';
      }
      if (esActorB) {
        const brB = elegirBrazoCercano(itemB.tr, poseB, punto, it.brazoB);
        if (brB) {
          const loc = localDesdeMundo(punto.x, punto.y, itemB.tr);
          const wB = peso * smooth((u - 0.25) / 0.5);
          outB.restricciones.objetivosIK.push({ id: brB, x: loc.x, y: loc.y, peso: wB, sentido: 0 });
          if (wB > 0.35) outB.restricciones.manos[brB] = 'agarre';
        }
        aplicarMirada(outB, cabB, punto, peso);
      } else {
        outB.propOffset = offsetParaAgarre(itemB, punto, peso);
        outB.agarreMeta = { actorId: it.a, capaActor: itemA.c, brazoId: brA, objetivoMundo: punto, fase: 'posesion_a' };
      }
      aplicarMirada(outA, cabA, punto, peso);
    } else if (it.tipo === 'empujar' && esActorB) {
      const impulso = Math.sin(u * Math.PI);
      const contacto = { x: torB.x - dirAB * 16, y: torB.y - 4 };
      const brA = elegirBrazoCercano(itemA.tr, poseA, contacto, it.brazoA);
      if (brA) {
        const loc = localDesdeMundo(contacto.x, contacto.y, itemA.tr);
        outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
      }
      outA.restricciones.torsoRotDelta += dirAB * 14 * impulso * peso;
      const retrocesoPx = dirAB * 26 * impulso * peso;
      outB.restricciones.raizOffset.x += retrocesoPx / Math.max(0.1, itemB.tr.s);
      outB.restricciones.torsoRotDelta += dirAB * 16 * impulso * peso;
      aplicarMirada(outA, cabA, cabB, peso);
      aplicarMirada(outB, cabB, cabA, peso);
    } else if (it.tipo === 'sentarse') {
      const altoB = itemB.tr.im.h * itemB.tr.s;
      const asientoMundo = { x: itemB.tr.pt.x, y: itemB.tr.pt.y - altoB * 0.12 };
      const pisoY = itemB.tr.pt.y + altoB * 0.46;
      const pelvA = poseA?.get('pelvis');
      if (pelvA) {
        const pelvMundo = mundoDesdeLocal(pelvA.x, pelvA.y, itemA.tr);
        const dxM = (asientoMundo.x - pelvMundo.x) * peso;
        const dyM = (asientoMundo.y - pelvMundo.y) * peso;
        outA.restricciones.raizOffset.x += dxM / Math.max(0.1, itemA.tr.s);
        outA.restricciones.raizOffset.y += dyM / Math.max(0.1, itemA.tr.s);
        const tobillos = elegirTobillos(itemA.tr.im.montaje);
        for (const tobId of tobillos) {
          const pT = poseA.get(tobId);
          if (!pT) continue;
          const tMundo = mundoDesdeLocal(pT.x, pT.y, itemA.tr);
          const locPie = localDesdeMundo(tMundo.x + dxM * 0.35, pisoY, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: tobId, x: locPie.x, y: locPie.y, peso, sentido: 1 });
        }
      }
    } else if (it.tipo === 'beber_vaso') {
      const arco = Math.sin(u * Math.PI);
      const bocaMundo = { x: cabA.x + dirAB * 12, y: cabA.y + 14 };
      const vasoIni = { x: itemB.tr.pt.x, y: itemB.tr.pt.y };
      const objetivo = {
        x: vasoIni.x + (bocaMundo.x - vasoIni.x) * arco,
        y: vasoIni.y + (bocaMundo.y - vasoIni.y) * arco
      };
      const brA = elegirBrazoCercano(itemA.tr, poseA, vasoIni, it.brazoA);
      if (brA) {
        const loc = localDesdeMundo(objetivo.x, objetivo.y, itemA.tr);
        outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
        outA.restricciones.manos[brA] = 'agarre';
      }
      outA.restricciones.cabezaRotDelta -= dirAB * 11 * arco * peso;
      if (!esActorB) {
        outB.propOffset = offsetParaAgarre(itemB, objetivo, peso);
        outB.agarreMeta = { actorId: it.a, capaActor: itemA.c, brazoId: brA, objetivoMundo: objetivo, fase: 'posesion_a' };
      }
    } else if (it.tipo === 'levantar_objeto') {
      const elev = u < 0.2 ? -0.15 * smooth(u / 0.2) : smooth((u - 0.2) / 0.55);
      const dyElev = -elev * 72 * peso;
      if (!esActorB) {
        const objBase = { x: itemB.tr.pt.x, y: itemB.tr.pt.y };
        const objPos = { x: objBase.x, y: objBase.y + dyElev };
        const brA = elegirBrazoCercano(itemA.tr, poseA, objBase, it.brazoA);
        if (brA) {
          const loc = localDesdeMundo(objPos.x, objPos.y, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
          outA.restricciones.manos[brA] = 'agarre';
        }
        outB.propOffset = { dx: 0, dy: dyElev };
        outB.agarreMeta = { actorId: it.a, capaActor: itemA.c, brazoId: brA, objetivoMundo: objPos, fase: 'posesion_a' };
      } else {
        const centro = { x: (torA.x + torB.x) * 0.5, y: (torA.y + torB.y) * 0.5 + 36 + dyElev };
        const brA = elegirBrazoCercano(itemA.tr, poseA, centro, it.brazoA);
        const brB = elegirBrazoCercano(itemB.tr, poseB, centro, it.brazoB);
        if (brA) {
          const loc = localDesdeMundo(centro.x - 10, centro.y, itemA.tr);
          outA.restricciones.objetivosIK.push({ id: brA, x: loc.x, y: loc.y, peso, sentido: 0 });
          outA.restricciones.manos[brA] = 'agarre';
        }
        if (brB) {
          const loc = localDesdeMundo(centro.x + 10, centro.y, itemB.tr);
          outB.restricciones.objetivosIK.push({ id: brB, x: loc.x, y: loc.y, peso, sentido: 0 });
          outB.restricciones.manos[brB] = 'agarre';
        }
        aplicarMirada(outA, cabA, centro, peso);
        aplicarMirada(outB, cabB, centro, peso);
      }
    }
  }
  return porCapa;
}
