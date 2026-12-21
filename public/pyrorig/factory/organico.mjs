// PYRORIG · Motor de movimiento orgánico determinista a 24 FPS sobre 2D articulado (v41)
// Incluye interruptores independientes (biomecánica / apoyos IK / físico secundario), herencia de flexiones,
// restricciones de interacciones físicas y referencia de sombra articulada.
import { giroEn, poseEn } from './articulado.mjs';
import { cadena, resolverIKDesdePose } from './anatomia.mjs';
import { factoresADN, modularAnguloADN, esADNNeutro } from './adn.mjs';
import { exigir } from '../core/base.mjs';

const RAD = Math.PI / 180;
const acotar = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (x, n) => ((x % n) + n) % n;

export function crearOrganico(opts = {}) {
  return {
    activo: opts.activo !== undefined ? Boolean(opts.activo) : true,
    usarBiomecanica: opts.usarBiomecanica !== undefined ? Boolean(opts.usarBiomecanica) : true,
    usarApoyos: opts.usarApoyos !== undefined ? Boolean(opts.usarApoyos) : true,
    usarSecundario: opts.usarSecundario !== undefined ? Boolean(opts.usarSecundario) : true,
    gravedad: acotar(Number(opts.gravedad ?? 50), 0, 100),
    anticipacion: acotar(Number(opts.anticipacion ?? 45), 0, 100),
    inercia: acotar(Number(opts.inercia ?? 55), 0, 100),
    squash: acotar(Number(opts.squash ?? 40), 0, 100),
    micro: acotar(Number(opts.micro ?? 50), 0, 100),
    apoyos: Array.isArray(opts.apoyos) ? structuredClone(opts.apoyos) : []
  };
}

export function validarOrganico(org, m) {
  const rango = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
  exigir(org && typeof org === 'object' && !Array.isArray(org), 'Configuración orgánica inválida.');
  exigir(typeof org.activo === 'boolean', 'Indicador orgánico inválido.');
  for (const k of ['usarBiomecanica', 'usarApoyos', 'usarSecundario']) {
    if (org[k] !== undefined) exigir(typeof org[k] === 'boolean', 'Interruptor orgánico inválido: ' + k);
  }
  for (const k of ['gravedad', 'anticipacion', 'inercia', 'squash', 'micro']) {
    if (org[k] !== undefined) exigir(rango(org[k], 0, 100), 'Valor orgánico fuera de rango: ' + k);
  }
  if (org.apoyos !== undefined) {
    exigir(Array.isArray(org.apoyos) && org.apoyos.length <= 32, 'Máximo 32 apoyos por vista.');
    const ids = new Set((m?.huesos || []).map(b => b.id));
    for (const ap of org.apoyos) {
      exigir(ap && typeof ap.id === 'string' && ids.has(ap.id), 'Hueso de apoyo inexistente.');
      exigir(Number.isInteger(ap.inicio) && ap.inicio >= 0 && ap.inicio < m.frames, 'Cuadro inicial de apoyo inválido.');
      exigir(Number.isInteger(ap.fin) && ap.fin >= 0 && ap.fin < m.frames, 'Cuadro final de apoyo inválido.');
      if (ap.sentido !== undefined) exigir([-1, 0, 1].includes(ap.sentido), 'Sentido de apoyo inválido.');
      if (ap.x !== undefined) exigir(rango(ap.x, -0.5, 1.5), 'Coordenada X de apoyo fuera de rango.');
      if (ap.y !== undefined) exigir(rango(ap.y, -0.5, 1.5), 'Coordenada Y de apoyo fuera de rango.');
    }
  }
  return org;
}

export function giroOrganicoEn(claves, f, n, { anticipacion = 0, inercia = 0 } = {}) {
  const base = giroEn(claves, f, n);
  if (!claves || claves.length < 2 || (anticipacion <= 0 && inercia <= 0)) return base;
  const g = x => giroEn(claves, mod(x, n), n);
  const aAhead = g(f + 3) - 2 * g(f + 1.5) + base;
  const aPrev = base - 2 * g(f - 1.5) + g(f - 3);
  const dAnt = -0.18 * anticipacion * aAhead;
  const dIne = -0.22 * inercia * aPrev;
  return base + acotar(dAnt + dIne, -22, 22);
}

export function parpadeoOrganico(t, semilla = 0, adn = null) {
  const fac = adn ? factoresADN(adn) : null;
  const periodo = fac ? acotar(3.8 / fac.ritmo, 1.8, 5.2) : 3.4;
  const fase = mod(t + (Number(semilla) || 0) * 0.73, periodo);
  return fase > periodo - 0.14;
}

function pesoMasaHueso(id) {
  if (/^(pelvis|raiz|torso)/i.test(id)) return 4.0;
  if (/^(columna|pecho)/i.test(id)) return 3.0;
  if (/^cabeza/i.test(id)) return 2.2;
  if (/pierna/i.test(id)) return 1.5;
  if (/brazo/i.test(id)) return 1.0;
  return 0.5;
}

function bioActiva(org) {
  return Boolean(org?.activo && org.usarBiomecanica !== false);
}

function resolverAnguloBase(b, f, n, org, fac, microFase) {
  const conBio = bioActiva(org);
  const ant = ((conBio ? (org.anticipacion ?? 45) : 0) / 100) * (fac ? fac.anticipacion : 1);
  const ine = ((conBio ? (org.inercia ?? 55) : 0) / 100) * (fac ? fac.inercia : 1);
  let deg = giroOrganicoEn(b.claves, f, n, { anticipacion: ant, inercia: ine });
  if (fac) deg = modularAnguloADN(b.id, deg, fac);
  if (conBio && (org.micro ?? 0) > 0) {
    const mAmp = (org.micro / 100) * (fac ? fac.microAmp : 1);
    const resp = Math.sin(microFase);
    if (/^(torso|columna|pecho)/i.test(b.id)) deg += resp * 1.45 * mAmp;
    else if (/^cabeza/i.test(b.id)) deg -= resp * 0.95 * mAmp;
    else if (/brazo_\d+_hombro/i.test(b.id)) deg += resp * 1.8 * mAmp * (/_[2468]_/.test(b.id) ? -1 : 1);
  }
  return acotar(deg, b.min ?? -360, b.max ?? 360);
}

function simularSecundarioCiclo(m, org, fac, microCiclos) {
  if (org?.usarSecundario === false) return null;
  const n = m.frames;
  const secos = m.huesos.filter(b => b.secundario && b.padre !== null);
  if (!secos.length) return null;
  const mapaRes = new Map();
  const rotAbs = new Map();
  for (const b of m.huesos) rotAbs.set(b.id, new Float64Array(n));
  for (let i = 0; i < n; i++) {
    const mf = (2 * Math.PI * microCiclos * i) / n;
    for (const b of m.huesos) {
      const pArr = b.padre ? rotAbs.get(b.padre) : null;
      const aPadre = pArr ? pArr[i] : 0;
      rotAbs.get(b.id)[i] = aPadre + resolverAnguloBase(b, i, n, org, fac, mf);
    }
  }
  const dt = 1 / 24;
  for (const b of secos) {
    const pArr = rotAbs.get(b.padre);
    const s = b.secundario;
    const rig = acotar(s.rigidez ?? 45, 0, 100);
    const amo = acotar(s.amortiguacion ?? 55, 0, 100);
    const arr = acotar(s.arrastre ?? 65, 0, 100);
    const omega = 4.5 + (rig / 100) * 9.5;
    const zeta = acotar((0.22 + (amo / 100) * 0.70) * (fac ? fac.secundarioDamp : 1), 0.18, 1.35);
    const k = omega * omega;
    const c = 2 * zeta * omega;
    const gain = (arr / 100) * (1.30 - (rig / 100) * 0.65) * (fac ? fac.secundarioAmp : 1);
    let theta = 0, vel = 0;
    const out = new Float64Array(n);
    for (let step = 0; step < n * 3; step++) {
      const i = step % n;
      const ip = (i - 1 + n) % n;
      const inext = (i + 1) % n;
      const pVel = (pArr[inext] - pArr[ip]) / (2 * dt);
      const pAcc = (pArr[inext] - 2 * pArr[i] + pArr[ip]) / (dt * dt);
      const target = acotar(-gain * (pVel * 0.16 + pAcc * 0.018), -55, 55);
      const acc = k * (target - theta) - c * vel;
      vel += acc * dt;
      theta = acotar(theta + vel * dt, -55, 55);
      if (step >= n * 2) out[i] = theta;
    }
    mapaRes.set(b.id, out);
  }
  return mapaRes;
}

function leerSecundario(secMap, id, f, n) {
  const arr = secMap?.get(id);
  if (!arr) return 0;
  const ff = mod(f, n);
  const i0 = Math.floor(ff) % n;
  const i1 = (i0 + 1) % n;
  const u = ff - Math.floor(ff);
  return arr[i0] + (arr[i1] - arr[i0]) * u;
}

function construirFK(m, w, h, f, org, fac, microCiclos, secMap, offsetRaiz = { x: 0, y: 0 }, rest = null) {
  const n = m.frames;
  const mf = (2 * Math.PI * microCiclos * f) / n;
  const pose = new Map();
  const pelvis=m.huesos.find(b=>b.id==='pelvis');
  const factor=bioActiva(org)&&pelvis?(m.contrapeso||0)/100:0;
  const peso=d=>factor*acotar(giroEn(pelvis.claves,mod(f-d,n),n),-18,18);
  const actual=factor?peso(0):0,retardo=factor?peso(1.5):0,cola=factor?peso(3):0;
  for (const b of m.huesos) {
    const p = pose.get(b.padre);
    const a = p?.rot ?? 0;
    let deg = resolverAnguloBase(b, f, n, org, fac, mf);
    if(factor){
      if(b.id==='torso') deg-=.75*retardo;
      else if(/^cabeza_/.test(b.id)) deg-=.32*actual-.12*retardo;
      else if(/^brazo_\d+_hombro$/.test(b.id)) deg+=(Number(b.id.split('_')[1])%2?1:-1)*.34*retardo;
      else if(/^brazo_\d+_muneca$/.test(b.id)) deg+=.48*(cola-actual);
      deg=acotar(deg,b.min??-360,b.max??360);
    }
    if (secMap?.has(b.id)) deg = acotar(deg + leerSecundario(secMap, b.id, f, n), b.min ?? -360, b.max ?? 360);
    if (rest?.torsoRotDelta && /^(torso|pecho)/i.test(b.id)) deg = acotar(deg + rest.torsoRotDelta, b.min ?? -360, b.max ?? 360);
    if (rest?.cabezaRotDelta && b.id === (m.cabezaFacial ?? 'cabeza_1')) deg = acotar(deg + rest.cabezaRotDelta, b.min ?? -360, b.max ?? 360);
    const dx = (b.x - (p?.base.x ?? 0)) * w;
    const dy = (b.y - (p?.base.y ?? 0)) * h;
    const ox = !p ? offsetRaiz.x : 0;
    const oy = !p ? offsetRaiz.y : 0;
    pose.set(b.id, {
      base: b,
      x: (p?.x ?? 0) + ox + dx * Math.cos(a) - dy * Math.sin(a),
      y: (p?.y ?? 0) + oy + dx * Math.sin(a) + dy * Math.cos(a),
      rot: a + deg * RAD,
      sx: 1,
      sy: 1
    });
  }
  return pose;
}

function calcularCentroGravedad(pose) {
  let sx = 0, sy = 0, sw = 0;
  for (const [id, p] of pose) {
    const peso = pesoMasaHueso(id);
    sx += p.x * peso;
    sy += p.y * peso;
    sw += peso;
  }
  return sw > 0 ? { x: sx / sw, y: sy / sw } : { x: 0, y: 0 };
}

function pesoApoyoEn(ap, f, n) {
  const largo = mod(ap.fin - ap.inicio, n);
  const paso = mod(f - ap.inicio, n);
  if (paso <= largo) return 1;
  const cola = paso - largo;
  if (cola <= 2 && largo + 2 < n) return Math.max(0, 1 - cola / 2.5);
  return 0;
}

function recalcularDescendientes(m, pose, w, h, raizId) {
  const marcados = new Set([raizId]);
  for (const b of m.huesos) {
    if (!b.padre || !marcados.has(b.padre)) continue;
    marcados.add(b.id);
    const p = pose.get(b.padre);
    const cur = pose.get(b.id);
    if (!p || !cur) continue;
    const localRot = cur.rot - (pose.get(b.padre)?._rotAntes ?? p.rot);
    const dx = (b.x - p.base.x) * w;
    const dy = (b.y - p.base.y) * h;
    cur._rotAntes = cur.rot;
    cur.x = p.x + dx * Math.cos(p.rot) - dy * Math.sin(p.rot);
    cur.y = p.y + dx * Math.sin(p.rot) + dy * Math.cos(p.rot);
    cur.rot = p.rot + localRot;
  }
  for (const [, p] of pose) delete p._rotAntes;
}

function construirPoseConGravedad(m, w, h, f, org, fac, microCiclos, secMap, rest = null) {
  const n = m.frames;
  const conBio = bioActiva(org);
  let offX = Number(rest?.raizOffset?.x) || 0, offY = Number(rest?.raizOffset?.y) || 0;
  if (conBio && (org.micro ?? 0) > 0) {
    const mf = (2 * Math.PI * microCiclos * f) / n;
    const mAmp = (org.micro / 100) * (fac ? fac.microAmp : 1);
    offX += Math.sin(mf) * w * 0.0045 * mAmp;
    offY += Math.cos(mf * 2) * h * 0.003 * mAmp;
  }
  const base = construirFK(m, w, h, f, org, fac, microCiclos, secMap, { x: offX, y: offY }, rest);
  if (!conBio || !(org.gravedad > 0)) return { pose: base, cog: calcularCentroGravedad(base) };

  const fuerza = (org.gravedad / 100) * 0.42;
  const cog = calcularCentroGravedad(base);
  const soportes = [];
  if (org.usarApoyos !== false) {
    for (const ap of (org.apoyos || [])) {
      if (pesoApoyoEn(ap, f, n) > 0.2) {
        const sp = ap.x !== undefined && ap.y !== undefined
          ? { x: ap.x * w, y: ap.y * h }
          : base.get(ap.id);
        if (sp) soportes.push(sp);
      }
    }
  }
  if (!soportes.length) {
    for (const [id, p] of base) if (/pierna_\d+_(tobillo|pie)/i.test(id)) soportes.push(p);
  }
  if (!soportes.length) return { pose: base, cog };
  const supX = soportes.reduce((a, p) => a + p.x, 0) / soportes.length;
  const dxCog = acotar((supX - cog.x) * fuerza, -w * 0.08, w * 0.08);
  let apertura = 0;
  if (soportes.length >= 2) apertura = Math.abs(soportes[0].x - soportes[1].x) / Math.max(1, w);
  const dyCog = acotar(apertura * h * 0.06 * (org.gravedad / 100), 0, h * 0.05);
  const shifted = construirFK(m, w, h, f, org, fac, microCiclos, secMap, { x: offX + dxCog, y: offY + dyCog }, rest);
  return { pose: shifted, cog: calcularCentroGravedad(shifted) };
}

const cacheSecundario = new WeakMap();

function obtenerCacheCiclo(m, w, h, org, fac, microCiclos) {
  const firma = JSON.stringify([
    w, h, m.frames, microCiclos, m.contrapeso,
    org?.activo, org?.usarBiomecanica, org?.usarApoyos, org?.usarSecundario,
    org?.gravedad, org?.anticipacion, org?.inercia, org?.micro,
    fac?.ritmo, fac?.posturaTorso, fac?.ampGesto, fac?.ampPaso, fac?.secundarioDamp,
    m.huesos.map(b => [b.id, b.x, b.y, b.min, b.max, b.claves, b.secundario]),
    org?.apoyos || [],
    m.flexiones || null
  ]);
  const prev = cacheSecundario.get(m);
  if (prev && prev.firma === firma) return prev;
  const secMap = simularSecundarioCiclo(m, org, fac, microCiclos);
  const anclas = new Map();
  for (const ap of (org?.activo && org.usarApoyos !== false ? (org.apoyos || []) : [])) {
    if (ap.x !== undefined && ap.y !== undefined) {
      anclas.set(ap, { x: ap.x * w, y: ap.y * h, rot: 0 });
    } else {
      const { pose: pIni } = construirPoseConGravedad(m, w, h, ap.inicio, org, fac, microCiclos, secMap);
      const pFoot = pIni.get(ap.id);
      if (pFoot) anclas.set(ap, { x: pFoot.x, y: pFoot.y, rot: pFoot.rot });
    }
  }
  const entrada = { firma, secMap, anclas };
  cacheSecundario.set(m, entrada);
  return entrada;
}

export function ritmoMontaje(m,adn){
  const perfil=adn||m.adn;
  return !m.relojFijo&&perfil&&!esADNNeutro(perfil)?factoresADN(perfil).ritmo:1;
}

export function evaluarPoseOrganica(m, w, h, t, opts = {}) {
  const adn = opts?.adn || m.adn || null;
  const fac = adn && !esADNNeutro(adn) ? factoresADN(adn) : null;
  const org = m.organico?.activo ? m.organico : null;
  const tieneSec = org?.usarSecundario !== false && m.huesos.some(b => b.secundario && b.padre !== null);
  const ritmo = ritmoMontaje(m,adn);
  const n = m.frames;
  const f = mod(t * 24 * ritmo, n);
  const durSeg = n / 24;
  const microCiclos = Math.max(1, Math.round(durSeg * (fac ? fac.microFreq : 0.35)));

  const { secMap, anclas } = obtenerCacheCiclo(m, w, h, org, fac, microCiclos);
  const rest = opts?.restricciones || null;
  const { pose, cog } = construirPoseConGravedad(m, w, h, f, org, fac, microCiclos, secMap, rest);

  // Resolver Foot Locking (apoyos) mediante IK de 2 segmentos sobre la pose viva
  const infoApoyos = [];
  let maxDeslizamientoPx = 0;
  if (org?.usarApoyos !== false && org?.apoyos?.length) {
    for (const ap of org.apoyos) {
      const peso = pesoApoyoEn(ap, f, n);
      if (peso <= 0) continue;
      const ancla = anclas.get(ap);
      const trio = cadena(m, ap.id);
      if (!ancla || !trio) continue;
      const [a, b, c] = trio;
      const pA0 = pose.get(a.id);
      const lSeg = Math.hypot((b.x - a.x) * w, (b.y - a.y) * h);
      const rSeg = Math.hypot((c.x - b.x) * w, (c.y - b.y) * h);
      const maxAlc = (lSeg + rSeg) * 0.996;
      const distA = Math.hypot(ancla.x - pA0.x, ancla.y - pA0.y);
      if (distA > maxAlc && distA > 1e-5) {
        const pull = (distA - maxAlc) * peso;
        const px = ((ancla.x - pA0.x) / distA) * pull;
        const py = ((ancla.y - pA0.y) / distA) * pull;
        for (const [, q] of pose) { q.x += px; q.y += py; }
        cog.x += px; cog.y += py;
      }
      const sentidoEf = ap.sentido || m.flexiones?.[ap.id] || 0;
      const sol = resolverIKDesdePose(m, pose, w, h, ap.id, ancla, sentidoEf);
      if (!sol) continue;
      const pA = pose.get(a.id), pB = pose.get(b.id), pC = pose.get(c.id);
      const hereda = pose.get(a.padre)?.rot ?? 0;
      const rotAFK = pA.rot, rotBFK = pB.rot, rotCFK = pC.rot;
      const rotAIK = hereda + sol.giros[0][1] * RAD;
      const rotBIK = rotAIK + sol.giros[1][1] * RAD;
      pA._rotAntes = rotAFK; pB._rotAntes = rotBFK; pC._rotAntes = rotCFK;
      pA.rot = rotAFK + (rotAIK - rotAFK) * peso;
      const dxAB = (b.x - a.x) * w, dyAB = (b.y - a.y) * h;
      pB.x = pA.x + dxAB * Math.cos(pA.rot) - dyAB * Math.sin(pA.rot);
      pB.y = pA.y + dxAB * Math.sin(pA.rot) + dyAB * Math.cos(pA.rot);
      pB.rot = rotBFK + (rotBIK - rotBFK) * peso;
      const dxBC = (c.x - b.x) * w, dyBC = (c.y - b.y) * h;
      pC.x = pB.x + dxBC * Math.cos(pB.rot) - dyBC * Math.sin(pB.rot);
      pC.y = pB.y + dxBC * Math.sin(pB.rot) + dyBC * Math.cos(pB.rot);
      pC.rot = rotCFK + (ancla.rot - rotCFK) * peso;
      recalcularDescendientes(m, pose, w, h, c.id);
      const desliz = Math.hypot(pC.x - ancla.x, pC.y - ancla.y);
      if (peso >= 0.999) maxDeslizamientoPx = Math.max(maxDeslizamientoPx, desliz);
      infoApoyos.push({ id: ap.id, peso, ancla, actual: { x: pC.x, y: pC.y }, deslizamientoPx: desliz });
    }
  }

  // Resolver objetivos IK de interacciones físicas entre personajes / objetos
  if (rest?.objetivosIK?.length) {
    for (const obj of rest.objetivosIK) {
      const peso = acotar(Number(obj?.peso ?? 1), 0, 1);
      if (peso <= 0.001) continue;
      const trio = cadena(m, obj.id);
      if (!trio) continue;
      const sentidoEf = obj.sentido || m.flexiones?.[obj.id] || 0;
      const sol = resolverIKDesdePose(m, pose, w, h, obj.id, { x: obj.x, y: obj.y }, sentidoEf);
      if (!sol) continue;
      const [a, b, c] = trio;
      const pA = pose.get(a.id), pB = pose.get(b.id), pC = pose.get(c.id);
      const hereda = pose.get(a.padre)?.rot ?? 0;
      const rotAFK = pA.rot, rotBFK = pB.rot, rotCFK = pC.rot;
      const rotAIK = hereda + sol.giros[0][1] * RAD;
      const rotBIK = rotAIK + sol.giros[1][1] * RAD;
      pA._rotAntes = rotAFK; pB._rotAntes = rotBFK; pC._rotAntes = rotCFK;
      pA.rot = rotAFK + (rotAIK - rotAFK) * peso;
      const dxAB = (b.x - a.x) * w, dyAB = (b.y - a.y) * h;
      pB.x = pA.x + dxAB * Math.cos(pA.rot) - dyAB * Math.sin(pA.rot);
      pB.y = pA.y + dxAB * Math.sin(pA.rot) + dyAB * Math.cos(pA.rot);
      pB.rot = rotBFK + (rotBIK - rotBFK) * peso;
      const dxBC = (c.x - b.x) * w, dyBC = (c.y - b.y) * h;
      pC.x = pB.x + dxBC * Math.cos(pB.rot) - dyBC * Math.sin(pB.rot);
      pC.y = pB.y + dxBC * Math.sin(pB.rot) + dyBC * Math.cos(pB.rot);
      recalcularDescendientes(m, pose, w, h, c.id);
    }
  }

  // Squash & Stretch con conservación exacta de área (sx * sy === 1)
  let squashRoot = { sx: 1, sy: 1 };
  if (bioActiva(org) && (org.squash ?? 0) > 0) {
    const sFac = (org.squash / 100) * (fac ? fac.squash : 1);
    const fPrev = mod(f - 1, n), fNext = mod(f + 1, n);
    let energiaMov = 0, velVert = 0;
    if (m.huesos[0]) {
      const yPrev = construirPoseConGravedad(m, w, h, fPrev, org, fac, microCiclos, secMap).cog.y;
      const yNext = construirPoseConGravedad(m, w, h, fNext, org, fac, microCiclos, secMap).cog.y;
      velVert = (yNext - yPrev) / Math.max(1, h);
    }
    for (const b of m.huesos) {
      if (b.claves.length < 2) continue;
      const dAng = Math.abs(giroEn(b.claves, fNext, n) - giroEn(b.claves, fPrev, n));
      energiaMov = Math.max(energiaMov, dAng / 35);
    }
    const impulso = acotar(velVert * 2.2 + energiaMov * 0.08, -0.12, 0.14) * sFac;
    const sy = acotar(1 + impulso, 0.88, 1.14);
    const sx = 1 / sy;
    squashRoot = { sx, sy };
    for (const [id, p] of pose) {
      if (/^(pelvis|raiz|torso|columna|pecho|cabeza)/i.test(id)) {
        p.sx = sx;
        p.sy = sy;
      }
    }
  }

  return {
    pose,
    metricas: {
      frame: f,
      centroGravedad: cog,
      apoyos: infoApoyos,
      maxDeslizamientoPx,
      squashRoot,
      secundariosActivos: tieneSec
    }
  };
}

// P1: Calcula suelo de referencia y proyección articulada de pelvis/pies para la sombra de contacto
export function estimarSueloMontaje(m, w, h, adn=null) {
  const alturas=[];
  if(m?.organico?.activo&&m.organico.usarApoyos!==false){
    for(const ap of m.organico.apoyos||[]){
      if(!/^pierna_\d+_(tobillo|pie)$/.test(ap.id))continue;
      const t=(ap.inicio+.000001)/(24*ritmoMontaje(m,adn));
      const y=ap.y!==undefined&&ap.x!==undefined?ap.y*h:
        evaluarPoseOrganica(m,w,h,t,{adn}).pose.get(ap.id)?.y;
      if(Number.isFinite(y))alturas.push(y);
    }
    if(alturas.length)return alturas.sort((a,b)=>a-b)[Math.floor(alturas.length/2)]+h*.035;
  }
  if (!m?.huesos?.length) return h * 0.92;
  const pose = poseEn(m, w, h, 0);
  let maxY = -Infinity;
  for (const [id, p] of pose) if (/pierna_\d+_(tobillo|pie)/i.test(id)) maxY = Math.max(maxY, p.y);
  if (!Number.isFinite(maxY)) for (const b of m.huesos) { const p = pose.get(b.id); if (p && b.pieza) maxY = Math.max(maxY, p.y); }
  return Number.isFinite(maxY) ? Math.min(h * 0.98, maxY + h * 0.035) : h * 0.92;
}

export function referenciaSombraMontaje(m, w, h, t, opts = {}) {
  if (!m?.huesos?.length) return null;
  const usarOrg = Boolean(opts?.restricciones) || Boolean(m.organico?.activo) ||
    Boolean(opts?.adn && !esADNNeutro(opts.adn)) || Boolean(m.adn && !esADNNeutro(m.adn)) ||
    (m.organico?.usarSecundario !== false && m.huesos.some(b => b.secundario && b.padre !== null));
  const evaluacion=usarOrg?evaluarPoseOrganica(m,w,h,t,opts):null;
  const pose=evaluacion?.pose??poseEn(m,w,h,t);
  const contacto=evaluacion?.metricas.apoyos.some(a=>/^pierna_\d+_(pie|tobillo)$/.test(a.id)&&a.peso>=.999&&a.deslizamientoPx<=1.5);
  const pPelv = pose.get('pelvis') || pose.get(m.huesos[0].id);
  const pTorso = pose.get('torso') || pose.get('columna_media') || pPelv;
  if (!pPelv) return null;
  const pelvisX = pPelv.x * 0.72 + (pTorso?.x ?? pPelv.x) * 0.28;
  let pieBajoY = -Infinity;
  for (const [id, p] of pose) if (/pierna_\d+_(tobillo|pie)/i.test(id)) pieBajoY = Math.max(pieBajoY, p.y);
  if (!Number.isFinite(pieBajoY)) for (const b of m.huesos) { const p = pose.get(b.id); if (p && b.pieza) pieBajoY = Math.max(pieBajoY, p.y); }
  const sueloBase = Number.isFinite(opts.sueloLocalY) ? opts.sueloLocalY : estimarSueloMontaje(m, w, h, opts.adn);
  const pieEf = Number.isFinite(pieBajoY) ? pieBajoY + h * 0.035 : sueloBase;
  const sueloY = Math.max(sueloBase, pieEf);
  return { pelvisX, pieBajoY: pieEf, sueloY, contacto:Boolean(contacto), alturaLocal: contacto?0:Math.max(0, sueloY - pieEf) };
}
