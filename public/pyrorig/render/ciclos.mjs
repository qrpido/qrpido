// PIRO · cuadros de actuación del compositor original, caminar y correr.
export const ciclos={
  caminar: { id: 'caminar', nombre: 'Caminar', durCiclo: 1.16, loop: true, curva: 'easeInOut', anclarSuelo: true, rampInSeg: 0.22, rampOutSeg: 0.22, frames: [
    { p: 0, rotCuerpo: 2, rotCab: -1, rotBrazo: 14, rotAntebrazo: -12, rotBrazoTras: -14, rotAntebrazoTras: -14, rotMusloDel: 0, rotRodillaDel: 2, rotMusloTras: -3, rotRodillaTras: 26, scaleX: 0.996, scaleY: 1.004, offsetY: 0 },
    { p: 0.25, rotCuerpo: 3, rotCab: 0.5, rotBrazo: 0, rotAntebrazo: -10, rotBrazoTras: 0, rotAntebrazoTras: -10, rotMusloDel: 6.5, rotRodillaDel: 5.5, rotMusloTras: -6.5, rotRodillaTras: 3, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 0.5, rotCuerpo: 2, rotCab: -1, rotBrazo: -15, rotAntebrazo: -16, rotBrazoTras: 14, rotAntebrazoTras: -12, rotMusloDel: -3, rotRodillaDel: 26, rotMusloTras: 0, rotRodillaTras: 2, scaleX: 0.996, scaleY: 1.004, offsetY: 0 },
    { p: 0.75, rotCuerpo: 3, rotCab: 0.5, rotBrazo: 0, rotAntebrazo: -10, rotBrazoTras: 0, rotAntebrazoTras: -10, rotMusloDel: -6.5, rotRodillaDel: 3, rotMusloTras: 6.5, rotRodillaTras: 5.5, scaleX: 1, scaleY: 1, offsetY: 0 },
    { p: 1, rotCuerpo: 2, rotCab: -1, rotBrazo: 14, rotAntebrazo: -12, rotBrazoTras: -14, rotAntebrazoTras: -14, rotMusloDel: 0, rotRodillaDel: 2, rotMusloTras: -3, rotRodillaTras: 26, scaleX: 0.996, scaleY: 1.004, offsetY: 0 }
  ] },
  correr: { id: 'correr', nombre: 'Correr', durCiclo: 0.62, loop: true, curva: 'easeInOut', frames: [
    { p: 0, rotCuerpo: 7, rotCab: -7, rotBrazo: 24, rotAntebrazo: -38, rotBrazoTras: -26, rotAntebrazoTras: -44, rotMusloDel: -40, rotRodillaDel: 24, rotMusloTras: 36, rotRodillaTras: 62, scaleX: 0.985, scaleY: 1.015, offsetY: -18 },
    { p: 0.25, rotCuerpo: 8, rotCab: -8, rotBrazo: 0, rotAntebrazo: -36, rotBrazoTras: 0, rotAntebrazoTras: -36, rotMusloDel: 4, rotRodillaDel: 22, rotMusloTras: -10, rotRodillaTras: 70, scaleX: 1.02, scaleY: 0.98, offsetY: 0 },
    { p: 0.5, rotCuerpo: 7, rotCab: -7, rotBrazo: -26, rotAntebrazo: -44, rotBrazoTras: 24, rotAntebrazoTras: -38, rotMusloDel: 36, rotRodillaDel: 62, rotMusloTras: -40, rotRodillaTras: 24, scaleX: 0.985, scaleY: 1.015, offsetY: -18 },
    { p: 0.75, rotCuerpo: 8, rotCab: -8, rotBrazo: 0, rotAntebrazo: -36, rotBrazoTras: 0, rotAntebrazoTras: -36, rotMusloDel: -10, rotRodillaDel: 70, rotMusloTras: 4, rotRodillaTras: 22, scaleX: 1.02, scaleY: 0.98, offsetY: 0 },
    { p: 1, rotCuerpo: 7, rotCab: -7, rotBrazo: 24, rotAntebrazo: -38, rotBrazoTras: -26, rotAntebrazoTras: -44, rotMusloDel: -40, rotRodillaDel: 24, rotMusloTras: 36, rotRodillaTras: 62, scaleX: 0.985, scaleY: 1.015, offsetY: -18 }
  ] },
};
