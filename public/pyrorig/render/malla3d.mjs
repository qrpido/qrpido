// PYRORIG · Motor dual 2.5D/3D sobre Canvas 2D: Modo A (2D limpio por vista) y Modo B (Low-Poly PS1 con triángulos texturizados)
import { elegirVistaPorAngulo } from '../factory/malla3d.mjs';

export function proyectar3D(pt, { cx, cy, escala, yawDeg = 0, pitchDeg = 0 }) {
  const ry = (yawDeg * Math.PI) / 180;
  const rx = (pitchDeg * Math.PI) / 180;
  const cyaw = Math.cos(ry), syaw = Math.sin(ry);
  const x1 = pt.x * cyaw + pt.z * syaw;
  const z1 = -pt.x * syaw + pt.z * cyaw;
  const cp = Math.cos(rx), sp = Math.sin(rx);
  const y2 = pt.y * cp - z1 * sp;
  const z2 = pt.y * sp + z1 * cp;
  const persp = 1 / Math.max(0.45, 1 - z2 * 0.35);
  return { x: cx + x1 * escala * persp, y: cy + y2 * escala * persp, z: z2, s: persp };
}

function dibujarTrianguloTexturizado(ctx, img, p0, p1, p2, u0, v0, u1, v1, u2, v2, brillo = 1) {
  const iw = img.naturalWidth || img.width || 1, ih = img.naturalHeight || img.height || 1;
  const sx0 = u0 * iw, sy0 = v0 * ih, sx1 = u1 * iw, sy1 = v1 * ih, sx2 = u2 * iw, sy2 = v2 * ih;
  const det = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
  if (Math.abs(det) < 1e-4) return false;
  const a = ((p1.x - p0.x) * (sy2 - sy0) - (p2.x - p0.x) * (sy1 - sy0)) / det;
  const b = ((p1.y - p0.y) * (sy2 - sy0) - (p2.y - p0.y) * (sy1 - sy0)) / det;
  const c = ((p2.x - p0.x) * (sx1 - sx0) - (p1.x - p0.x) * (sx2 - sx0)) / det;
  const d = ((p2.y - p0.y) * (sx1 - sx0) - (p1.y - p0.y) * (sx2 - sx0)) / det;
  const e = p0.x - a * sx0 - c * sy0;
  const f = p0.y - b * sx0 - d * sy0;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.closePath();
  ctx.clip();
  if (typeof ctx.transform === 'function') {
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(img, 0, 0);
  }
  ctx.restore();
  if (brillo < 0.96) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(4,12,26,' + Math.min(0.42, (1 - brillo) * 0.55).toFixed(3) + ')';
    ctx.fill();
    ctx.restore();
  }
  return true;
}

export function renderizarMalla3D(ctx, malla, w, h, {
  yawDeg = 0,
  pitchDeg = 0,
  zoom = 1,
  vistasImg = null,
  textura = null,
  modo = null,
  mostrarMalla = false,
  mostrarNodos = false,
  nodoActivo = null,
  pielCebollaMalla = null,
  onCabeza = null,
  salida = false
} = {}) {
  if (!malla?.nodos?.length) return { modoUsado: 'none', triangulos: 0, vistaElegida: null };
  const modoReal = modo || malla.modoRender || '2d_vistas';
  const cx = w * 0.5, cy = h * 0.52;
  const escala = Math.min(w, h) * 0.84 * zoom;
  const cam = { cx, cy, escala, yawDeg, pitchDeg };
  const vistaSel = elegirVistaPorAngulo(yawDeg);
  const posterior = vistaSel.k==='espalda_tres_cuartos';
  const alternativa = posterior ? vistasImg?.get?.('espalda') || vistasImg?.get?.('perfil') : null;

  // Modo A: 2D limpio movido por esqueleto 3D (View-Swap según ángulo de cámara)
  if (modoReal === '2d_vistas') {
    const img = vistasImg?.get?.(vistaSel.k) || alternativa || vistasImg?.get?.('frente') || vistasImg?.get?.('tres_cuartos') || textura;
    if (img) {
      const iw = img.naturalWidth || img.width || w;
      const ih = img.naturalHeight || img.height || h;
      const s = Math.min((w * 0.86) / iw, (h * 0.88) / ih) * zoom;
      ctx.save();
      ctx.translate(cx, cy);
      if (vistaSel.espejar) ctx.scale(-1, 1);
      ctx.drawImage(img, (-iw * s) / 2, (-ih * s) / 2, iw * s, ih * s);
      ctx.restore();
    }
  } else {
    // Modo B: 3D Low-Poly PS1 (triángulos ordenados por Z + texturizado afín o sombreado facetado)
    const proj = (malla.vertices || []).map(v => ({ ...proyectar3D(v, cam), u: v.u, v: v.v }));
    const ordenados = (malla.triangulos || []).map(tr => {
      const p0 = proj[tr.i[0]], p1 = proj[tr.i[1]], p2 = proj[tr.i[2]];
      if (!p0 || !p1 || !p2) return null;
      const zm = (p0.z + p1.z + p2.z) / 3;
      const area = (p1.x - p0.x) * (p2.y - p0.y) - (p2.x - p0.x) * (p1.y - p0.y);
      return { tr, p0, p1, p2, zm, area };
    }).filter(Boolean).sort((a, b) => a.zm - b.zm);

    const tex = textura || vistasImg?.get?.(vistaSel.k) || alternativa || vistasImg?.get?.('frente') || null;
    for (const item of ordenados) {
      const { tr, p0, p1, p2, zm } = item;
      const brillo = Math.max(0.45, Math.min(1, 0.72 + zm * 0.65));
      const pintadoTex = tex && typeof ctx.clip === 'function'
        ? dibujarTrianguloTexturizado(ctx, tex, p0, p1, p2, p0.u, p0.v, p1.u, p1.v, p2.u, p2.v, brillo)
        : false;
      if (!pintadoTex) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.closePath();
        ctx.fillStyle = tr.color || '#338bff';
        ctx.fill();
        ctx.restore();
      }
      if (!salida && mostrarMalla) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.closePath();
        ctx.strokeStyle = 'rgba(185,248,255,0.45)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // Composición facial sincronizada sobre el nodo cabeza (visible en frente, 3/4 y perfil; oculta de espalda)
  const nodoCab = malla.nodos.find(n => n.id === 'cabeza');
  const aNorm = ((Number(yawDeg) || 0) % 360 + 360) % 360;
  const rostroVisible = !posterior && !(aNorm > 125 && aNorm < 235);
  const cabezaProj = nodoCab ? { ...proyectar3D(nodoCab, cam), rostroVisible, espejo: vistaSel.espejar } : null;
  if (cabezaProj && typeof onCabeza === 'function') onCabeza(ctx, cabezaProj);

  // Piel de cebolla de la pose anterior (solo en edición, nunca en salida)
  if (!salida && pielCebollaMalla?.nodos?.length) {
    const prevProj = new Map(pielCebollaMalla.nodos.map(n => [n.id, proyectar3D(n, cam)]));
    ctx.save();
    ctx.strokeStyle = 'rgba(147,197,253,0.34)';
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.006);
    for (const n of pielCebollaMalla.nodos) {
      if (!n.padre) continue;
      const a = prevProj.get(n.padre), b = prevProj.get(n.id);
      if (!a || !b) continue;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    ctx.restore();
  }

  // Guías de esqueleto y nodos (NUNCA en exportación / salida: true)
  const nodosProj = new Map();
  if (!salida && mostrarNodos) {
    for (const n of malla.nodos) nodosProj.set(n.id, proyectar3D(n, cam));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(2, Math.min(w, h) * 0.006);
    for (const n of malla.nodos) {
      if (!n.padre) continue;
      const a = nodosProj.get(n.padre), b = nodosProj.get(n.id);
      if (!a || !b) continue;
      ctx.strokeStyle = n.id.includes('dedos') ? '#34d399' : n.id === 'rostro_giro' ? '#fbbf24' : '#53cbff';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    const rad = Math.max(5, Math.min(w, h) * 0.015);
    for (const n of malla.nodos) {
      const p = nodosProj.get(n.id);
      ctx.beginPath();
      ctx.arc(p.x, p.y, n.id === nodoActivo ? rad * 1.4 : rad, 0, Math.PI * 2);
      ctx.fillStyle = n.id === nodoActivo ? '#fbbf24' : '#e0f2fe';
      ctx.fill();
      ctx.strokeStyle = '#080e1c';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  return { modoUsado: modoReal, triangulos: malla.triangulos?.length || 0, vistaElegida: vistaSel, nodosProj, cabezaProj };
}
