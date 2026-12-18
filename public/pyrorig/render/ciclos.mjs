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
    { p: 0, rotCuerpo: 10, rotCab: -5, rotBrazo: 38, rotAntebrazo: -62, rotBrazoTras: -40, rotAntebrazoTras: -68, rotMusloDel: -44, rotRodillaDel: 24, rotMusloTras: 40, rotRodillaTras: 64, scaleX: 0.98, scaleY: 1.02, offsetY: -26 },
    { p: 0.25, rotCuerpo: 12, rotCab: -4, rotBrazo: 0, rotAntebrazo: -56, rotBrazoTras: 0, rotAntebrazoTras: -56, rotMusloDel: 4, rotRodillaDel: 24, rotMusloTras: -12, rotRodillaTras: 74, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 0.5, rotCuerpo: 10, rotCab: -5, rotBrazo: -40, rotAntebrazo: -68, rotBrazoTras: 38, rotAntebrazoTras: -62, rotMusloDel: 40, rotRodillaDel: 64, rotMusloTras: -44, rotRodillaTras: 24, scaleX: 0.98, scaleY: 1.02, offsetY: -26 },
    { p: 0.75, rotCuerpo: 12, rotCab: -4, rotBrazo: 0, rotAntebrazo: -56, rotBrazoTras: 0, rotAntebrazoTras: -56, rotMusloDel: -12, rotRodillaDel: 74, rotMusloTras: 4, rotRodillaTras: 24, scaleX: 1.03, scaleY: 0.97, offsetY: 0 },
    { p: 1, rotCuerpo: 10, rotCab: -5, rotBrazo: 38, rotAntebrazo: -62, rotBrazoTras: -40, rotAntebrazoTras: -68, rotMusloDel: -44, rotRodillaDel: 24, rotMusloTras: 40, rotRodillaTras: 64, scaleX: 0.98, scaleY: 1.02, offsetY: -26 }
  ] },
};
