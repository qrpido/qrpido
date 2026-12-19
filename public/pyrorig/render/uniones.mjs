// Procesado de uniones articuladas y defringe zero-CDN (cacheado por imagen)
const REDONDEAR_PIVOTE = new Set([
  'musloDel', 'musloTras',
  'piernaDel', 'piernaTras',
  'antebrazoDel', 'antebrazoTras'
]);

const cacheImg = new WeakMap();

export function defringeRgba(data, w, h) {
  const src = new Uint8ClampedArray(data);
  const dirs1 = [-1, 0, 1];
  const dirs2 = [-2, -1, 0, 1, 2];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = src[i + 3];
      if (a === 0 || a >= 242) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const dy of dirs1) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (const dx of dirs1) {
          if (!dx && !dy) continue;
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const j = (ny * w + nx) * 4;
          if (src[j + 3] >= 242) {
            r += src[j]; g += src[j + 1]; b += src[j + 2]; n++;
          }
        }
      }
      if (!n) {
        for (const dy of dirs2) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (const dx of dirs2) {
            if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const j = (ny * w + nx) * 4;
            if (src[j + 3] >= 242) {
              r += src[j]; g += src[j + 1]; b += src[j + 2]; n++;
            }
          }
        }
      }
      if (n) {
        data[i] = Math.round(r / n);
        data[i + 1] = Math.round(g / n);
        data[i + 2] = Math.round(b / n);
      } else if (a < 24) {
        data[i + 3] = 0;
      }
    }
  }
  return data;
}

export function analizarUnionRgba(data, w, h, piv, dirUnit) {
  if (!piv || !dirUnit) return null;
  const ux = dirUnit.x, uy = dirUnit.y;
  const nx = -uy, ny = ux;
  const maxScan = Math.min(Math.max(w, h), 220);
  const radios = [], centros = [];
  for (const s of [4, 8, 12, 16]) {
    const bx = piv.x + ux * s, by = piv.y + uy * s;
    let minN = Infinity, maxN = -Infinity;
    for (let k = -maxScan; k <= maxScan; k++) {
      const px = Math.round(bx + nx * k), py = Math.round(by + ny * k);
      if (px < 0 || px >= w || py < 0 || py >= h) continue;
      if (data[(py * w + px) * 4 + 3] >= 200) {
        if (k < minN) minN = k;
        if (k > maxN) maxN = k;
      }
    }
    if (Number.isFinite(minN) && maxN - minN >= 4) {
      radios.push((maxN - minN) / 2);
      centros.push((maxN + minN) / 2);
    }
  }
  if (!radios.length) return null;
  radios.sort((a, b) => a - b);
  centros.sort((a, b) => a - b);
  const radio = radios[Math.floor(radios.length / 2)];
  const cN = centros[Math.floor(centros.length / 2)];

  const muestras = [];
  const lim = Math.max(2, Math.floor(radio * 0.68));
  for (const s of [4, 7, 10, 14, 18]) {
    const bx = piv.x + ux * s + nx * cN;
    const by = piv.y + uy * s + ny * cN;
    for (let k = -lim; k <= lim; k += 2) {
      const px = Math.round(bx + nx * k), py = Math.round(by + ny * k);
      if (px < 0 || px >= w || py < 0 || py >= h) continue;
      const i = (py * w + px) * 4;
      if (data[i + 3] >= 245) {
        const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        muestras.push({ r: data[i], g: data[i + 1], b: data[i + 2], lum });
      }
    }
  }
  if (!muestras.length) return null;
  muestras.sort((a, b) => a.lum - b.lum);
  // Ignorar el 25% más oscuro (trazos de contorno) y promediar el relleno central
  const ini = Math.floor(muestras.length * 0.25);
  const fin = Math.max(ini + 1, Math.ceil(muestras.length * 0.85));
  let rr = 0, gg = 0, bb = 0, cnt = 0;
  for (let i = ini; i < fin; i++) {
    rr += muestras[i].r; gg += muestras[i].g; bb += muestras[i].b; cnt++;
  }
  const rgb = [Math.round(rr / cnt), Math.round(gg / cnt), Math.round(bb / cnt)];
  return {
    radio,
    cN,
    nx,
    ny,
    ux,
    uy,
    rgb,
    color: `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
  };
}

export function redondearExtremoRgba(data, w, h, piv, dirUnit, radio, cN = 0) {
  if (!piv || !dirUnit || !(radio > 3)) return data;
  const ux = dirUnit.x, uy = dirUnit.y;
  const nx = -uy, ny = ux;
  const cx = piv.x + cN * nx, cy = piv.y + cN * ny;
  const rLim = Math.max(3, radio * 0.98);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const a = data[i + 3];
      if (!a) continue;
      const rx = x - cx, ry = y - cy;
      if (rx * ux + ry * uy >= 0) continue;
      const dist = Math.hypot(rx, ry);
      if (dist > rLim + 1) data[i + 3] = 0;
      else if (dist > rLim - 1) data[i + 3] = Math.round(a * Math.max(0, (rLim + 1 - dist) / 2));
    }
  }
  return data;
}

export function prepararCapaUniones(f, id, piv, dirRest = null) {
  const img = f?.img;
  if (!img || typeof document === 'undefined') return { img, union: null };
  const w = img.naturalWidth || img.width || 0;
  const h = img.naturalHeight || img.height || 0;
  if (!w || !h) return { img, union: null };

  const redondear = REDONDEAR_PIVOTE.has(id) && Boolean(dirRest && Math.hypot(dirRest.x, dirRest.y) > 1e-4);
  let dirUnit = null;
  if (redondear) {
    const L = Math.hypot(dirRest.x, dirRest.y);
    dirUnit = { x: dirRest.x / L, y: dirRest.y / L };
  }
  const clave = redondear
    ? `${id}|${Math.round(piv.x)},${Math.round(piv.y)}|${Math.round(dirUnit.x * 100)},${Math.round(dirUnit.y * 100)}`
    : `defringe`;

  let mapa = cacheImg.get(img);
  if (mapa?.has(clave)) return mapa.get(clave);

  try {
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext?.('2d', { willReadFrequently: true });
    if (!ctx || typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
      return { img, union: null };
    }
    ctx.drawImage(img, 0, 0);
    const idata = ctx.getImageData(0, 0, w, h);
    defringeRgba(idata.data, w, h);
    let union = null;
    if (redondear) {
      union = analizarUnionRgba(idata.data, w, h, piv, dirUnit);
      if (union) redondearExtremoRgba(idata.data, w, h, piv, dirUnit, union.radio, union.cN);
    }
    ctx.putImageData(idata, 0, 0);
    const res = { img: cv, union };
    if (!mapa) { mapa = new Map(); cacheImg.set(img, mapa); }
    mapa.set(clave, res);
    return res;
  } catch {
    return { img, union: null };
  }
}
