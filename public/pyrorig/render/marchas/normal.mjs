// Marcha bípeda simétrica estándar (centrada bajo cada cadera)
export const marchaNormal = {
  id: 'normal',
  nombre: 'Normal',
  multDuracion: 1,
  multAvance: 1,
  centrarCadera: true,
  desfase: { Del: 0, Tras: 0.5 },
  apoyo: { Del: 0.59, Tras: 0.59 },
  altura: { Del: 1, Tras: 1 },
  sesgoX: { Del: 0, Tras: 0 },
  brazoMult: { Del: 1, Tras: 1 },
  troncoBase: 0,
  troncoAsim: () => 0,
  pelvisExtra: () => 0
};
