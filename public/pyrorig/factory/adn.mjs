// PYRORIG · ADN de movimiento por personaje (personalidad motriz determinista para 2D articulado)
import { exigir } from '../core/base.mjs';

export const CLAVES_ADN = Object.freeze([
  'energia',
  'seguridad',
  'expresividad',
  'rigidez',
  'gesticulacion',
  'amplitudPaso'
]);

export const PRESETS_ADN = Object.freeze({
  neutro: Object.freeze({
    preset: 'neutro',
    energia: 50,
    seguridad: 50,
    expresividad: 50,
    rigidez: 50,
    gesticulacion: 50,
    amplitudPaso: 50
  }),
  seguro: Object.freeze({
    preset: 'seguro',
    energia: 85,
    seguridad: 90,
    expresividad: 95,
    rigidez: 15,
    gesticulacion: 90,
    amplitudPaso: 75
  }),
  nervioso: Object.freeze({
    preset: 'nervioso',
    energia: 95,
    seguridad: 25,
    expresividad: 70,
    rigidez: 75,
    gesticulacion: 40,
    amplitudPaso: 35
  }),
  cansado: Object.freeze({
    preset: 'cansado',
    energia: 22,
    seguridad: 35,
    expresividad: 30,
    rigidez: 45,
    gesticulacion: 25,
    amplitudPaso: 38
  }),
  dramatico: Object.freeze({
    preset: 'dramatico',
    energia: 80,
    seguridad: 78,
    expresividad: 100,
    rigidez: 20,
    gesticulacion: 95,
    amplitudPaso: 80
  })
});

const acotar = (v, a, b) => Math.min(b, Math.max(a, v));

export function crearADN(origen = 'neutro') {
  if (typeof origen === 'string') {
    const base = PRESETS_ADN[origen] || PRESETS_ADN.neutro;
    return { ...base };
  }
  const base = PRESETS_ADN[origen?.preset] || PRESETS_ADN.neutro;
  const out = { preset: typeof origen?.preset === 'string' && origen.preset.length <= 32 ? origen.preset : 'personalizado' };
  for (const k of CLAVES_ADN) {
    const n = origen?.[k];
    out[k] = Number.isFinite(n) ? Math.round(acotar(n, 0, 100)) : base[k];
  }
  return out;
}

export function validarADN(adn) {
  exigir(adn && typeof adn === 'object' && !Array.isArray(adn), 'ADN de movimiento inválido.');
  if (adn.preset !== undefined) {
    exigir(typeof adn.preset === 'string' && adn.preset.length <= 32, 'Preset de ADN inválido.');
  }
  for (const k of CLAVES_ADN) {
    const v = adn[k];
    exigir(Number.isFinite(v) && v >= 0 && v <= 100, 'Parámetro ADN fuera de rango: ' + k);
  }
  return adn;
}

export function esADNNeutro(adn) {
  if (!adn) return true;
  return CLAVES_ADN.every(k => Math.abs((adn[k] ?? 50) - 50) < 1e-6);
}

export function factoresADN(adn) {
  const a = crearADN(adn || 'neutro');
  const en = a.energia / 100;
  const seg = a.seguridad / 100;
  const exp = a.expresividad / 100;
  const rig = a.rigidez / 100;
  const gest = a.gesticulacion / 100;
  const paso = a.amplitudPaso / 100;
  const fluidez = 1 - rig;

  return {
    ritmo: 0.72 + en * 0.60,
    // Seguridad alta abre el pecho y levanta ligeramente la cabeza; baja encorva hacia delante
    posturaTorso: (0.5 - seg) * 14,
    posturaCabeza: (0.5 - seg) * 9,
    ampGesto: (0.45 + gest * 0.95) * (0.78 + exp * 0.36) * (1 - rig * 0.18),
    ampPaso: (0.45 + paso * 0.95) * (0.85 + seg * 0.25),
    ampTorso: (0.55 + exp * 0.85) * (0.75 + fluidez * 0.35),
    anticipacion: (0.35 + en * 0.65) * (0.45 + fluidez * 0.75),
    inercia: (0.30 + exp * 0.65) * (0.35 + fluidez * 0.90),
    squash: (0.20 + exp * 0.85) * (0.25 + fluidez * 0.95),
    microAmp: (0.35 + en * 0.65) * (0.45 + fluidez * 0.65),
    microFreq: 0.24 + en * 0.36 + (1 - seg) * 0.14,
    secundarioDamp: 0.70 + rig * 0.65,
    secundarioAmp: 0.45 + fluidez * 0.85
  };
}

export function modularAnguloADN(id, anguloDeg, fac) {
  if (!fac) return anguloDeg;
  if (/^(brazo|ala)_/i.test(id)) return anguloDeg * fac.ampGesto;
  if (/^pierna_/i.test(id)) return anguloDeg * fac.ampPaso;
  if (/^(torso|pecho)/i.test(id)) return anguloDeg * fac.ampTorso + fac.posturaTorso;
  if (/^columna/i.test(id)) return anguloDeg * fac.ampTorso;
  if (/^cabeza/i.test(id)) return anguloDeg * fac.ampTorso + fac.posturaCabeza;
  if (/^cuello/i.test(id)) return anguloDeg * fac.ampTorso;
  return anguloDeg * (0.75 + (fac.ampTorso - 1) * 0.5);
}
