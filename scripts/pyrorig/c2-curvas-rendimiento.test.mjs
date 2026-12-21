import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS_CURVA, evaluarBezier, interpolarClaveBezier, esCurvaValida,
  capturarPoseCuadro, aplicarPoseCuadro, espejarActuacionCompleta
} from '../../public/pyrorig/factory/curvas.mjs';
import { crearMontaje, validarMontaje, giroEn } from '../../public/pyrorig/factory/articulado.mjs';
import { CacheLRU, calcularEscalaLOD, GestorCheckpointsExport } from '../../public/pyrorig/core/rendimiento.mjs';

const sha = c => c.repeat(64);

test('Curvas Bézier: extremos exactos, aceleración/frenado y overshoot en rebote', () => {
  assert.equal(evaluarBezier(0, ...PRESETS_CURVA.suave), 0);
  assert.equal(evaluarBezier(1, ...PRESETS_CURVA.suave), 1);
  assert.ok(Math.abs(evaluarBezier(0.5, ...PRESETS_CURVA.lineal) - 0.5) < 1e-6);
  const vIn = evaluarBezier(0.3, ...PRESETS_CURVA.acelerar);
  const vOut = evaluarBezier(0.3, ...PRESETS_CURVA.frenar);
  assert.ok(vIn < 0.3 && vOut > 0.3, `Ease-in (${vIn}) < 0.3 < Ease-out (${vOut})`);
  const vReb = evaluarBezier(0.75, ...PRESETS_CURVA.rebote);
  assert.ok(vReb > 1.0, 'Rebote debe generar overshoot > 1.0, obtuvo ' + vReb);
});

test('giroEn y validarMontaje soportan k.curva Bézier y rechazan curvas inválidas', () => {
  const m = crearMontaje('humano');
  m.huesos[0].pieza = sha('a');
  const h = m.huesos.find(b => b.id === 'brazo_1_hombro');
  h.claves = [{ f: 0, a: 0, curva: 'golpe' }, { f: 24, a: 100 }];
  assert.doesNotThrow(() => validarMontaje(m));
  const vGolpe = giroEn(h.claves, 6, m.frames);
  h.claves[0].curva = 'acelerar';
  const vAcel = giroEn(h.claves, 6, m.frames);
  assert.ok(vGolpe > vAcel + 25, 'Golpe debe avanzar mucho más rápido al inicio que Acelerar');

  h.claves[0].curva = 'invalida_xyz';
  assert.throws(() => validarMontaje(m));
  assert.equal(esCurvaValida([1.5, 0, 0.5, 1]), false);
});

test('Copiar/pegar pose entre actores y espejar actuación completa son reversibles', () => {
  const mA = crearMontaje('humano'), mB = crearMontaje('humano');
  mA.huesos[0].pieza = sha('a'); mB.huesos[0].pieza = sha('b');
  mA.huesos.find(b => b.id === 'brazo_1_hombro').claves = [{ f: 0, a: 40 }];
  mA.huesos.find(b => b.id === 'brazo_2_hombro').claves = [{ f: 0, a: -15 }];
  mA.huesos.find(b => b.id === 'torso').claves = [{ f: 0, a: 12 }];

  const pose = capturarPoseCuadro(mA, 0, giroEn);
  const n = aplicarPoseCuadro(mB, 4, pose);
  assert.equal(n, mB.huesos.length);
  assert.equal(giroEn(mB.huesos.find(b => b.id === 'brazo_1_hombro').claves, 4, mB.frames), 40);

  espejarActuacionCompleta(mA);
  assert.equal(mA.huesos.find(b => b.id === 'brazo_1_hombro').claves[0].a, 15);
  assert.equal(mA.huesos.find(b => b.id === 'brazo_2_hombro').claves[0].a, -40);
  assert.equal(mA.huesos.find(b => b.id === 'torso').claves[0].a, -12);
});

test('CacheLRU respeta límite de entradas y bytes invocando onEvict', () => {
  const expulsados = [];
  const cache = new CacheLRU({ maxEntradas: 3, maxBytes: 5000, onEvict: (_, k) => expulsados.push(k) });
  cache.set('a', 1, 2000);
  cache.set('b', 2, 2000);
  assert.equal(cache.get('a'), 1); // 'a' ahora es el más reciente
  cache.set('c', 3, 2000); // excede 5000 bytes -> debe expulsar 'b'
  assert.deepEqual(expulsados, ['b']);
  assert.equal(cache.size, 2);
});

test('calcularEscalaLOD preserva 100% en salida y reduce en edición móvil para lienzos grandes', () => {
  assert.equal(calcularEscalaLOD(1920, 1080, { modo: 'salida', memoriaGB: 4 }), 1);
  assert.equal(calcularEscalaLOD(1920, 1080, { modo: 'edicion', memoriaGB: 4 }), 0.6);
  assert.equal(calcularEscalaLOD(1920, 1080, { modo: 'edicion', memoriaGB: 8 }), 0.75);
});

test('GestorCheckpointsExport guarda, reanuda y limpia checkpoints de exportación', () => {
  const mem = new Map();
  const fakeSt = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  const g = new GestorCheckpointsExport(fakeSt);
  g.guardar('epi_01', { toma: 3, cuadro: 72, total: 240 });
  const leido = g.leer('epi_01');
  assert.equal(leido.toma, 3);
  assert.equal(leido.cuadro, 72);
  g.limpiar('epi_01');
  assert.equal(g.leer('epi_01'), null);
});
