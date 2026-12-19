// Marcha antálgica (cojeo): ritmo sincopado, descarga rápida en pierna delantera y caída pélvica unilateral
export const marchaCojeo = {
  id: 'cojeo',
  nombre: 'Cojeo',
  multDuracion: 1.18,
  multAvance: 0.78,
  centrarCadera: true,
  desfase: { Del: 0, Tras: 0.36 },
  apoyo: { Del: 0.44, Tras: 0.68 },
  altura: { Del: 0.62, Tras: 1.08 },
  sesgoX: { Del: 0.05, Tras: -0.04 },
  brazoMult: { Del: 0.55, Tras: 1.15 },
  troncoBase: -4,
  troncoAsim: f => -4.5 * Math.sin(2 * Math.PI * f),
  pelvisExtra: (f, L) => L * 0.042 * Math.max(0, Math.sin(2 * Math.PI * (f - 0.08)))
};
