// PIRO · anclaje suelo y tobillos v1.6. Márgenes relativos para imágenes de tamaño libre.
const clamp_=(n,a,b)=>Math.min(b,Math.max(a,n));
function rotarPunto_(pt, piv, degCw) {
  const rad = ((Number(degCw) || 0) * Math.PI) / 180;
  const ca = Math.cos(rad), sa = Math.sin(rad);
  const dx = pt.x - piv.x, dy = pt.y - piv.y;
  return { x: piv.x + dx * ca - dy * sa, y: piv.y + dx * sa + dy * ca };
}
export function resolverIkPierna2HuesosPiro(desc, lado, rotPelvisDeg, targetTobilloLocal) {
  const pv = desc.pivotes;
  const esDel = lado === 'del';
  const pPel = pv.pelvis;
  const pCad = esDel ? pv.caderaDel : pv.caderaTras;
  const pRod = esDel ? pv.rodillaDel : pv.rodillaTras;
  const pTob = esDel ? pv.tobilloDel : pv.tobilloTras;
  const rotPel = Number(rotPelvisDeg) || 0;
  const bendSign = desc.rodillaBendSign;

  const v1x = pRod.x - pCad.x, v1y = pRod.y - pCad.y;
  const v2x = pTob.x - pRod.x, v2y = pTob.y - pRod.y;
  const L1 = Math.hypot(v1x, v1y) || 1;
  const L2 = Math.hypot(v2x, v2y) || 1;
  const baseAng1 = Math.atan2(v1y, v1x);
  const baseAng2 = Math.atan2(v2y, v2x);
  const restKneeDelta = baseAng2 - baseAng1;

  const H = rotarPunto_(pCad, pPel, rotPel);
  const dx = targetTobilloLocal.x - H.x;
  const dy = targetTobilloLocal.y - H.y;
  const d = Math.hypot(dx, dy);
  const dMin = Math.abs(L1 - L2) + Math.min(L1,L2)*1e-6;
  const dMax = (L1 + L2) - Math.min(L1,L2)*1e-6;
  const dClamped = clamp_(d, dMin, dMax);
  const alcanzable = d >= dMin-1e-7 && d <= dMax+1e-7;

  const angHT = Math.atan2(dy, dx);
  const cosAlpha = clamp_((L1 * L1 + dClamped * dClamped - L2 * L2) / (2 * L1 * dClamped), -1, 1);
  const alpha = Math.acos(cosAlpha);
  const cosBeta = clamp_((L1 * L1 + L2 * L2 - dClamped * dClamped) / (2 * L1 * L2), -1, 1);
  const beta = Math.acos(cosBeta);

  const theta1World = angHT - bendSign * alpha;
  const kneeBendRad = bendSign * (Math.PI - beta);

  const rotMusloLocalDeg = ((theta1World - baseAng1) * 180) / Math.PI - rotPel;
  const rotRodillaDeg = ((kneeBendRad - restKneeDelta) * 180) / Math.PI;

  return {
    rotMusloLocalDeg: rotMusloLocalDeg,
    rotRodillaDeg: rotRodillaDeg,
    alcanzable: alcanzable,
    distanciaObjetivoPx: Number(d.toFixed(2)),
    alcanceMaxPx: Number(dMax.toFixed(2))
  };
}

export {rotarPunto_ as rotar};
