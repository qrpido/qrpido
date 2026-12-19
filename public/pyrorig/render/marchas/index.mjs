import { marchaNormal } from './normal.mjs';
import { marchaCojeo } from './cojeo.mjs';

export const MARCHAS = Object.freeze({
  normal: marchaNormal,
  cojeo: marchaCojeo
});

export const CLAVES_MARCHA = Object.freeze(Object.keys(MARCHAS));

export function obtenerMarcha(id) {
  return MARCHAS[id] || MARCHAS.normal;
}
