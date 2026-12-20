// Marcha antálgica (cojeo): perfil aislado idéntico a la referencia validada v25 (0% fase aérea, apoyo asimétrico y caída pélvica unilateral)
export const marchaCojeo = {
  id: 'cojeo',
  nombre: 'Cojeo',
  multDuracion: 1.18,
  multAvance: 0.78,
  escalaTresCuartos: 0.7,
  curvaVueloExp: 1,
  signoTronco: -1,
  compensarPelvis: false,
  centrarCadera: true,
  desfase: { Del: 0, Tras: 0.60 },
  apoyo: { Del: 0.46, Tras: 0.68 },
  altura: { Del: 0.62, Tras: 1.08 },
  sesgoX: { Del: -0.04, Tras: 0.04 },
  brazoMult: { Del: 0.55, Tras: 1.15 },
  faseBaja: 0,
  pelvisBaja: 0.062,
  pelvisAlta: 0.014,
  yawCadera: 0,
  troncoBase: -4,
  troncoAsim: f => -4.5 * Math.sin(2 * Math.PI * f),
  pelvisExtra: (f, L) => L * 0.042 * Math.max(0, Math.sin(2 * Math.PI * (f - 0.08)))
};
