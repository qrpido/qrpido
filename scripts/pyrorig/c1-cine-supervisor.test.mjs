import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCine, tiempoCuantizado, resolverCamaraCine, dibujarSombraContacto, aplicarIluminacionEscena } from '../../public/pyrorig/factory/cine.mjs';
import { supervisarEscena } from '../../public/pyrorig/factory/supervisor.mjs';
import { crearMontaje } from '../../public/pyrorig/factory/articulado.mjs';
import { validarEscenas, nuevaEscena, capa } from '../../public/pyrorig/core/escenas.mjs';

const sha = c => c.repeat(64);
const actorA = '11111111111111111111111111111111';
const actorB = '22222222222222222222222222222222';

test('tiempoCuantizado respeta 12 FPS y 24 FPS', () => {
  assert.equal(tiempoCuantizado(0.11, 24), 0.11);
  assert.equal(tiempoCuantizado(0.11, 12), 1 / 12);
  assert.equal(tiempoCuantizado(0.26, 12), 3 / 12);
});

test('resolverCamaraCine encuadra conversación y alterna en plano/contraplano', () => {
  const cA = { ...capa({ actor: actorA, vista: 'frente' }, 3), x: -0.25, y: 0 };
  const cB = { ...capa({ actor: actorB, vista: 'frente' }, 3), x: 0.25, y: 0 };
  const eConv = { duracion: 6, cine: crearCine({ plano: 'conversacion' }), capas: [cA, cB] };
  const camC = resolverCamaraCine(eConv, 1, { x: 0, y: 0, z: 1 });
  assert.equal(camC.x, 0);
  assert.ok(camC.z > 1.0);

  const eCP = { duracion: 6, cine: crearCine({ plano: 'contraplano' }), capas: [cA, cB] };
  const cam1 = resolverCamaraCine(eCP, 1, { x: 0, y: 0, z: 1 });
  const cam2 = resolverCamaraCine(eCP, 4, { x: 0, y: 0, z: 1 });
  assert.ok(cam1.x < 0 && cam2.x > 0);
});

test('Sombra de contacto e iluminación ambiental dibujan sin errores', () => {
  let elipses = 0, rects = 0;
  const ctx = {
    globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, beginPath() {}, fill() {},
    ellipse() { elipses++; },
    fillRect() { rects++; }
  };
  dibujarSombraContacto(ctx, { x: 400, y: 360 }, 1280, 720, 0.7, { w: 600, h: 800 });
  aplicarIluminacionEscena(ctx, { cine: { luz: 'atardecer' } }, 1280, 720);
  assert.equal(elipses, 1);
  assert.equal(rects, 1);
});

test('Supervisor de Calidad detecta actor fuera de encuadre y diálogo sin voz', () => {
  const m = crearMontaje('humano');
  m.huesos[0].pieza = sha('a');
  const cFuera = { ...capa({ actor: actorA, vista: 'frente' }, 3), x: 1.5, y: 0 };
  const rec = { w: 600, h: 800, montaje: m, auditoria: { actor: 'Fernando', textoSinVoz: true, avisosCara: [] } };
  const e = { formato: '16:9', duracion: 2, capas: [cFuera] };
  const rep = supervisarEscena(e, new Map([[cFuera, rec]]));
  assert.equal(rep.ok, false);
  assert.ok(rep.problemas.some(p => p.tipo === 'fuera_encuadre'));
  assert.ok(rep.problemas.some(p => p.tipo === 'audio_sin_voz'));
});

test('validarEscenas acepta configuración cine válida y rechaza FPS inválidos', () => {
  const e = nuevaEscena(1);
  e.cine = crearCine({ plano: 'medio', luz: 'noche', fpsActuacion: 12, sombras: true, desenfoque: 4 });
  assert.doesNotThrow(() => validarEscenas([e], []));
  e.cine.fpsActuacion = 30;
  assert.throws(() => validarEscenas([e], []));
});
