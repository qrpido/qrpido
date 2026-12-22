// PYRORIG · Motor facial avanzado: coarticulación, transición de visemas y acoplamiento de mejillas (zero-CDN)

export const APERTURA_VISEMA = Object.freeze({
  boca_mbp: 0,
  boca_fv: 0.18,
  boca_sh: 0.26,
  boca_ee: 0.42,
  boca_oo: 0.56,
  boca_oh: 0.80,
  boca_aa: 1.0,
  boca_feliz: 0.25,
  boca_triste: 0.15,
  boca_enojado: 0.22,
  boca_sorpresa: 0.85
});

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

export function evaluarCoarticulacion(pista, t, { reposo = 'boca_mbp' } = {}) {
  const baseRep = APERTURA_VISEMA[reposo] ?? 0;
  if (!pista?.cuadros?.length) {
    return { apertura: baseRep, mejillas: 0, siguiente: null, pesoSiguiente: 0, energiaNorm: 0 };
  }
  const dt = Math.max(0.01, Number(pista.dt) || 0.04);
  const tp = t - (Number(pista.inicio) || 0);
  const cuadros = pista.cuadros;
  const energias = Array.isArray(pista.energia) ? pista.energia : [];
  const alto = Math.max(0.004, Number(pista.alto) || 0.1);

  if (tp < 0 || tp > cuadros.length * dt + 0.08) {
    return { apertura: baseRep, mejillas: 0, siguiente: null, pesoSiguiente: 0, energiaNorm: 0 };
  }

  const idx = Math.floor(tp / dt + 1e-7);
  const frac = (tp / dt) - idx;
  const rawCur = idx >= 0 && idx < cuadros.length ? cuadros[idx] : null;

  const visEn = i => (i < 0 || i >= cuadros.length) ? reposo : (cuadros[i] || reposo);
  const eneEn = i => (i < 0 || i >= energias.length) ? 0 : acotar((Number(energias[i]) || 0) / alto, 0, 1);

  const vPrev = visEn(idx - 1);
  const vCur = visEn(idx);
  const vNext = visEn(idx + 1);
  const vNext2 = visEn(idx + 2);

  const aPrev = APERTURA_VISEMA[vPrev] ?? 0.2;
  const aCur = APERTURA_VISEMA[vCur] ?? 0.2;
  const aNext = APERTURA_VISEMA[vNext] ?? 0.2;
  const aNext2 = APERTURA_VISEMA[vNext2] ?? 0.2;

  let apertura;
  if (rawCur === 'boca_mbp') {
    // M/B/P hablada: conserva el cierre bilabial en la primera mitad y prepara el siguiente fonema al soltar
    apertura = frac < 0.5 ? 0 : aNext * 0.24 * ((frac - 0.5) / 0.5);
  } else if (rawCur === null && vPrev === reposo && vNext === reposo && vNext2 === reposo) {
    apertura = baseRep;
  } else {
    // Kernel de coarticulación: 55% actual, 22% (+40ms), 10% (+80ms), 13% arrastre (-40ms)
    apertura = 0.13 * aPrev + 0.55 * aCur + 0.22 * aNext + 0.10 * aNext2;
  }

  const energiaNorm = eneEn(idx);
  if (rawCur !== null && energiaNorm > 0.05) {
    apertura = acotar(apertura * (0.72 + 0.42 * energiaNorm), 0, 1);
  }

  let pesoSiguiente = 0;
  if (vNext !== vCur && frac > 0.55) {
    pesoSiguiente = acotar(((frac - 0.55) / 0.45) * 0.42, 0, 0.42);
  }

  const factorMej = (vCur === 'boca_aa' || vCur === 'boca_oh' || vCur === 'boca_oo') ? 0.65 : 0.35;
  const mejillas = acotar(apertura * factorMej, 0, 1);

  return {
    apertura: Math.round(apertura * 10000) / 10000,
    mejillas: Math.round(mejillas * 10000) / 10000,
    siguiente: pesoSiguiente > 0 ? vNext : null,
    pesoSiguiente: Math.round(pesoSiguiente * 10000) / 10000,
    energiaNorm: Math.round(energiaNorm * 10000) / 10000
  };
}
