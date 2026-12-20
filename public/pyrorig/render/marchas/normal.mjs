// Marcha bípeda simétrica natural: contacto extendido -> down (0.11) -> passing alto (0.36), zancada natural y yaw pélvico sutil en 3/4
export const marchaNormal = {
  id: 'normal',
  nombre: 'Normal',
  multDuracion: 1,
  multAvance: 1.12,
  centrarCadera: true,
  desfase: { Del: 0, Tras: 0.5 },
  apoyo: { Del: 0.58, Tras: 0.58 },
  altura: { Del: 0.68, Tras: 0.68 },
  sesgoX: { Del: 0, Tras: 0 },
  brazoMult: { Del: 1, Tras: 1 },
  faseBaja: 0.11,
  pelvisBaja: 0.032,
  pelvisAlta: -0.008,
  yawCadera: 0.028,
  troncoBase: 0,
  troncoAsim: () => 0,
  pelvisExtra: () => 0
};
