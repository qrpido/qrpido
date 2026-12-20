// PYRORIG · Chroma Key verde global (#00FF00), despill, borde plano y extractor de silueta 2.5D/3D (zero-CDN)

export function detectarFondoVerde(data, w, h) {
  if (!data?.length || w < 2 || h < 2) return { esVerde: false, porcentaje: 0 };
  let total = 0, verdes = 0;
  const pasoX = Math.max(1, Math.floor(w / 40));
  const pasoY = Math.max(1, Math.floor(h / 40));
  const revisar = (x, y) => {
    const i = (y * w + x) * 4;
    if (data[i + 3] < 128) return;
    total++;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    if (g >= 110 && g - Math.max(r, b) >= 55) verdes++;
  };
  for (let x = 0; x < w; x += pasoX) { revisar(x, 0); revisar(x, h - 1); }
  for (let y = 0; y < h; y += pasoY) { revisar(0, y); revisar(w - 1, y); }
  const porcentaje = total ? verdes / total : 0;
  return { esVerde: porcentaje >= 0.35, porcentaje };
}

export function limpiarChromaVerde(data, w, h, { tolerancia = 36, bordePlano = true } = {}) {
  if (!data?.length || w < 1 || h < 1) return { borrados: 0, despilled: 0 };
  const t = Math.max(0, Math.min(130, Number(tolerancia) || 0));
  const hardCut = Math.max(18, 102 - t * 1.05);
  const softCut = Math.max(6, hardCut * 0.42);
  const minG = Math.max(45, 110 - t * 0.65);
  const n = w * h;
  let borrados = 0, despilled = 0;

  // Pasada 1: Chroma Key global (elimina fondo exterior e islas verdes entre brazos y piernas)
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    const a = data[idx + 3];
    if (a === 0) continue;
    const r = data[idx], g = data[idx + 1], b = data[idx + 2];
    const maxRB = r > b ? r : b;
    const dom = g - maxRB;
    if (g >= minG && dom >= hardCut) {
      data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0;
      borrados++;
    } else if (g >= minG * 0.7 && dom > softCut) {
      const k = (dom - softCut) / (hardCut - softCut);
      const na = Math.max(0, Math.min(255, Math.round(a * (1 - k))));
      data[idx + 1] = maxRB;
      data[idx + 3] = na;
      despilled++;
      if (na === 0) {
        data[idx] = data[idx + 1] = data[idx + 2] = 0;
        borrados++;
      }
    }
  }

  // Pasada 2: Limpieza de halo en bordes, despill con vecinos opacos y borde plano
  if (bordePlano) {
    const alfa = new Uint8Array(n);
    for (let i = 0; i < n; i++) alfa[i] = data[i * 4 + 3];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      for (let x = 0; x < w; x++) {
        const p = row + x;
        const a = alfa[p];
        if (a === 0) continue;
        let cercaTrans = false, opR = 0, opG = 0, opB = 0, opN = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= h) { cercaTrans = true; continue; }
          const rrow = yy * w;
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const xx = x + dx;
            if (xx < 0 || xx >= w) { cercaTrans = true; continue; }
            const na = alfa[rrow + xx];
            if (na < 64) {
              cercaTrans = true;
            } else if (na >= 230) {
              const ni = (rrow + xx) * 4;
              const nr = data[ni], ng = data[ni + 1], nb = data[ni + 2];
              if (ng - (nr > nb ? nr : nb) < 16) {
                opR += nr; opG += ng; opB += nb; opN++;
              }
            }
          }
        }
        if (!cercaTrans) continue;
        const idx = p * 4;
        const r = data[idx], g = data[idx + 1], b = data[idx + 2];
        const maxRB = r > b ? r : b;
        const dom = g - maxRB;
        if (a < 110 || (a < 210 && dom > 10)) {
          data[idx] = data[idx + 1] = data[idx + 2] = data[idx + 3] = 0;
          borrados++;
        } else {
          if (dom > 2) {
            let ng = maxRB;
            if (opN > 0) {
              const wm = Math.min(0.75, dom / 40);
              data[idx] = Math.round(r * (1 - wm) + (opR / opN) * wm);
              ng = Math.round(ng * (1 - wm) + (opG / opN) * wm);
              data[idx + 2] = Math.round(b * (1 - wm) + (opB / opN) * wm);
            }
            data[idx + 1] = ng;
            despilled++;
          }
          if (a >= 180) data[idx + 3] = 255;
        }
      }
    }
  }
  return { borrados, despilled };
}

export function extraerContorno(data, w, h, { maxPuntos = 48 } = {}) {
  if (!data?.length || w < 2 || h < 2) return [];
  const n = w * h;
  const mask = new Uint8Array(n);
  let sx = -1, sy = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[(row + x) * 4 + 3] >= 128) {
        mask[row + x] = 1;
        if (sx < 0) { sx = x; sy = y; }
      }
    }
  }
  if (sx < 0) return [];
  const dirs = [[-1, 0], [-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1]];
  const pts = [[sx, sy]];
  let cx = sx, cy = sy, back = 0;
  const lim = Math.min(n, (w + h) * 8);
  for (let step = 0; step < lim; step++) {
    let found = false;
    for (let k = 0; k < 8; k++) {
      const d = (back + k) % 8;
      const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
      if (nx >= 0 && nx < w && ny >= 0 && ny < h && mask[ny * w + nx]) {
        cx = nx; cy = ny; back = (d + 5) % 8; found = true; break;
      }
    }
    if (!found || (cx === sx && cy === sy)) break;
    pts.push([cx, cy]);
  }
  if (pts.length < 3) return [];
  const out = [];
  if (pts.length > maxPuntos) {
    const paso = pts.length / maxPuntos;
    for (let i = 0; i < maxPuntos; i++) {
      const [px, py] = pts[Math.floor(i * paso)];
      out.push({ x: Math.round((px / w) * 10000) / 10000, y: Math.round((py / h) * 10000) / 10000 });
    }
  } else {
    for (const [px, py] of pts) {
      out.push({ x: Math.round((px / w) * 10000) / 10000, y: Math.round((py / h) * 10000) / 10000 });
    }
  }
  return out;
}
