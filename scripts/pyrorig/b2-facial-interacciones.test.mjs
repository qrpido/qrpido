import test from 'node:test';
import assert from 'node:assert/strict';
import { analizar } from '../../public/pyrorig/render/actuacion.mjs';
import { evaluarCoarticulacion } from '../../public/pyrorig/factory/coarticulacion.mjs';
import { nuevaCara, situar, revisarCara, canalesAvanzados } from '../../public/pyrorig/factory/rostro.mjs';
import { componer } from '../../public/pyrorig/render/rostro.mjs';
import { crearMontaje } from '../../public/pyrorig/factory/articulado.mjs';
import { evaluarPoseOrganica } from '../../public/pyrorig/factory/organico.mjs';
import { resolverInteraccionesEscena, mundoDesdeLocal } from '../../public/pyrorig/factory/interacciones.mjs';
import { validarEscenas, nuevaEscena, capa } from '../../public/pyrorig/core/escenas.mjs';
import { componerEscena } from '../../public/pyrorig/render/escenas.mjs';

const sha = c => c.repeat(64);
const actorIdA = '11111111111111111111111111111111';
const actorIdB = '22222222222222222222222222222222';
const piezaProp = sha('c');

function mockBuffer(samples, sampleRate = 24000) {
  return { sampleRate, numberOfChannels: 1, length: samples.length, getChannelData: () => samples };
}

test('Análisis acústico local distingue vocal abierta (baja ZCR) de sibilante (alta ZCR) sin texto', () => {
  const sr = 24000, nWin = Math.round(sr * 0.04);
  const data = new Float32Array(nWin * 3);
  for (let i = 0; i < nWin; i++) data[i] = 0.85 * Math.sin((2 * Math.PI * 220 * i) / sr);
  for (let i = 0; i < nWin; i++) data[nWin + i] = 0.30 * Math.sin((2 * Math.PI * 5200 * i) / sr);
  const res = analizar(mockBuffer(data, sr), '');
  assert.equal(res.cuadros[0], 'boca_aa');
  assert.ok(['boca_sh', 'boca_fv'].includes(res.cuadros[1]), 'Esperaba fricativa/sibilante, obtuvo: ' + res.cuadros[1]);
  assert.equal(res.cuadros[2], null);
  assert.ok(res.zcr[1] > res.zcr[0]);
});

test('Coarticulación pre-abre antes de boca_aa, respeta cierre bilabial en MBP y acopla mejillas', () => {
  const pista = {
    inicio: 0, dt: 0.04, alto: 0.5,
    energia: [0, 0, 0, 0.45, 0.5, 0.48, 0.35, 0],
    cuadros: [null, null, null, 'boca_aa', 'boca_aa', 'boca_mbp', 'boca_oh', null]
  };
  const sil = evaluarCoarticulacion(pista, 0.01);
  const pre = evaluarCoarticulacion(pista, 0.09);
  const pico = evaluarCoarticulacion(pista, 0.14);
  const mbpSello = evaluarCoarticulacion(pista, 0.21);
  const mbpSoltar = evaluarCoarticulacion(pista, 0.235);
  assert.equal(sil.apertura, 0);
  assert.ok(pre.apertura > 0.2);
  assert.ok(pico.apertura > 0.75 && pico.mejillas > 0.4);
  assert.equal(mbpSello.apertura, 0);
  assert.ok(mbpSoltar.apertura > 0.1 && mbpSoltar.siguiente === 'boca_oh' && mbpSoltar.pesoSiguiente > 0.1);
});

test('Motor facial avanzado renderiza boca interna detrás de boca, párpados independientes y mirada dirigida respetando trufa', () => {
  const v = { k: 'frente', pieza: sha('0'), w: 400, h: 400, puntos: [{ k: 'mandibula_bisagra', x: 200, y: 260 }] };
  const r = nuevaCara();
  r.zonas.trufa_fija = { x: 170, y: 170, w: 60, h: 40 };
  r.zonas.mandibula_mascara = { x: 140, y: 230, w: 120, h: 90 };
  const mkP = (c, w = 80, h = 40) => ({ sha: sha(c), clave: sha(c), w, h, rig: { fuente: sha('9'), corte: { x: 0, y: 0, w, h }, pivote: { x: w / 2, y: h / 2 } } });
  const pOjos = mkP('1', 100, 40), pParpL = mkP('2', 40, 20), pInt = mkP('3', 70, 35), pLen = mkP('4', 50, 25), pBoca = mkP('5', 80, 40);
  situar(v, r, 'ojos_abiertos', pOjos);
  situar(v, r, 'parpado_izq', pParpL);
  situar(v, r, 'boca_interior', pInt);
  situar(v, r, 'boca_lengua', pLen);
  situar(v, r, 'boca_aa', pBoca);
  r.anclas.ojos = { x: 200, y: 150, s: 1 };
  r.anclas.boca = { x: 200, y: 265, s: 1 };
  const idx = new Map([[pOjos.clave, pOjos], [pParpL.clave, pParpL], [pInt.clave, pInt], [pLen.clave, pLen], [pBoca.clave, pBoca]]);
  assert.doesNotThrow(() => revisarCara(v, r, true, idx));
  assert.ok(canalesAvanzados.includes('boca_lengua') && canalesAvanzados.includes('parpado_izq'));

  const ordenDibujo = [];
  let traslacionOjos = null, rotaciones = 0;
  const imgs = new Map([...idx].map(([k, p]) => [k, { p, img: { id: k, width: p.w, height: p.h } }]));
  let tx = 0, ty = 0;
  const ctx = {
    globalAlpha: 1,
    save() { tx = 0; ty = 0; }, restore() {}, beginPath() {}, rect() {}, clip() {}, scale() {},
    translate(x, y) { tx += x; ty += y; },
    rotate(a) { if (Math.abs(a) > 1e-4) rotaciones++; },
    drawImage(img) {
      ordenDibujo.push(img.id);
      if (img.id === pOjos.clave) traslacionOjos = { tx, ty };
    }
  };
  const aviso = componer(ctx, v, r, imgs, 'boca_aa', 'ojos_abiertos', true, 'cejas', false,
    { clave: 'sarcasmo', ceja: { yL: 0.4, yR: -0.2, rotL: 0.3, rotR: -0.1 }, pupila: { x: 0, y: 0 }, parpadoL: 0.7, parpadoR: 0.2 },
    18,
    { coarticulacion: { apertura: 0.9, mejillas: 0.5, siguiente: null, pesoSiguiente: 0 }, miradaObjetivo: { x: 0.8, y: -0.2 } }
  );
  assert.equal(aviso, '');
  assert.ok(ordenDibujo.indexOf(pInt.clave) < ordenDibujo.indexOf(pBoca.clave));
  assert.ok(ordenDibujo.indexOf(pLen.clave) < ordenDibujo.indexOf(pBoca.clave));
  assert.ok(ordenDibujo.includes(pParpL.clave));
  assert.ok(rotaciones >= 3);
  assert.ok(traslacionOjos && traslacionOjos.tx > 200);
});

function crearParActores() {
  const mA = crearMontaje('humano'), mB = crearMontaje('humano');
  mA.huesos[0].pieza = sha('a'); mB.huesos[0].pieza = sha('b');
  const cA = { ...capa({ actor: actorIdA, vista: 'frente' }, 3), x: -0.14, y: 0.05, s: 1 };
  const cB = { ...capa({ actor: actorIdB, vista: 'frente' }, 3), x: 0.14, y: 0.05, s: 1 };
  const recA = { w: 600, h: 800, montaje: mA, adn: null, dibujar() {} };
  const recB = { w: 600, h: 800, montaje: mB, adn: null, dibujar() {} };
  const trA = { im: recA, pt: { x: 480, y: 380 }, s: 0.65 };
  const trB = { im: recB, pt: { x: 760, y: 380 }, s: 0.65 };
  const transforms = new Map([[cA, trA], [cB, trB]]);
  const recursos = new Map([[cA, recA], [cB, recB]]);
  return { mA, mB, cA, cB, recA, recB, trA, trB, transforms, recursos };
}

test('Interacción dar_mano acerca las muñecas de ambos actores al mismo punto de contacto (< 2 px) y activa mirada mutua', () => {
  const { mA, mB, cA, cB, trA, trB, transforms, recursos } = crearParActores();
  const e = { duracion: 6, interacciones: [{ tipo: 'dar_mano', a: actorIdA, b: actorIdB, inicio: 0, fin: 6, intensidad: 1 }] };
  const res = resolverInteraccionesEscena(e, recursos, transforms, 2.0);
  const outA = res.get(cA), outB = res.get(cB);
  assert.ok(outA && outB);
  assert.ok(outA.miradaObjetivo.x > 0 && outB.miradaObjetivo.x < 0);
  const idA = outA.restricciones.objetivosIK[0].id;
  const idB = outB.restricciones.objetivosIK[0].id;
  const pA = evaluarPoseOrganica(mA, 600, 800, 2.0, { restricciones: outA.restricciones }).pose.get(idA);
  const pB = evaluarPoseOrganica(mB, 600, 800, 2.0, { restricciones: outB.restricciones }).pose.get(idB);
  const wA = mundoDesdeLocal(pA.x, pA.y, trA);
  const wB = mundoDesdeLocal(pB.x, pB.y, trB);
  const dist = Math.hypot(wA.x - wB.x, wA.y - wB.y);
  assert.ok(dist < 2.0, 'dist=' + dist);
});

test('Interacción mirarse genera vectores de mirada opuestos e inclinación de cabeza', () => {
  const { cA, cB, transforms, recursos } = crearParActores();
  const e = { duracion: 6, interacciones: [{ tipo: 'mirarse', a: actorIdA, b: actorIdB, inicio: 0, fin: 6 }] };
  const res = resolverInteraccionesEscena(e, recursos, transforms, 1.5);
  assert.ok(res.get(cA).miradaObjetivo.x > 0.5);
  assert.ok(res.get(cB).miradaObjetivo.x < -0.5);
});

test('Interacciones empujar y abrazarse aplican contacto IK y retroceso/inclinación física', () => {
  const { cA, cB, transforms, recursos } = crearParActores();
  const eEmp = { duracion: 4, interacciones: [{ tipo: 'empujar', a: actorIdA, b: actorIdB, inicio: 0, fin: 4 }] };
  const rEmp = resolverInteraccionesEscena(eEmp, recursos, transforms, 2.0);
  assert.ok(rEmp.get(cB).restricciones.raizOffset.x > 5);
  assert.ok(rEmp.get(cA).restricciones.torsoRotDelta > 0);

  const eAbr = { duracion: 4, interacciones: [{ tipo: 'abrazarse', a: actorIdA, b: actorIdB, inicio: 0, fin: 4 }] };
  const rAbr = resolverInteraccionesEscena(eAbr, recursos, transforms, 2.0);
  assert.equal(rAbr.get(cA).restricciones.objetivosIK.length, 1);
  assert.equal(rAbr.get(cB).restricciones.objetivosIK.length, 1);
  assert.ok(rAbr.get(cA).restricciones.torsoRotDelta > 0 && rAbr.get(cB).restricciones.torsoRotDelta < 0);
});

test('Interacción entregar_objeto avanza el punto de entrega desde A hacia B a lo largo del tiempo', () => {
  const { cA, cB, transforms, recursos } = crearParActores();
  const e = { duracion: 4, interacciones: [{ tipo: 'entregar_objeto', a: actorIdA, b: actorIdB, inicio: 0, fin: 4 }] };
  const rIni = resolverInteraccionesEscena(e, recursos, transforms, 0.6).get(cA).restricciones.objetivosIK[0].x;
  const rFin = resolverInteraccionesEscena(e, recursos, transforms, 3.2).get(cA).restricciones.objetivosIK[0].x;
  assert.ok(rFin > rIni);
});

test('Interacción sentarse desplaza la pelvis hacia la silla y clava ambos tobillos al piso por IK', () => {
  const { cA, recA, trA } = crearParActores();
  const cSilla = { ...capa({ pieza: piezaProp }, 2), x: -0.14, y: 0.12, s: 1 };
  const recSilla = { w: 220, h: 260, dibujar() {} };
  const trSilla = { im: recSilla, pt: { x: 480, y: 460 }, s: 0.7 };
  const transforms = new Map([[cA, trA], [cSilla, trSilla]]);
  const recursos = new Map([[cA, recA], [cSilla, recSilla]]);
  const e = { duracion: 4, interacciones: [{ tipo: 'sentarse', a: actorIdA, b: piezaProp, inicio: 0, fin: 4 }] };
  const outA = resolverInteraccionesEscena(e, recursos, transforms, 2.0).get(cA);
  assert.ok(Math.abs(outA.restricciones.raizOffset.y) > 1);
  assert.equal(outA.restricciones.objetivosIK.length, 2);
});

test('Interacciones beber_vaso y levantar_objeto arrastran el objeto con la mano', () => {
  const { cA, recA, trA } = crearParActores();
  const cVaso = { ...capa({ pieza: piezaProp }, 4), x: -0.05, y: 0.1, s: 0.5 };
  const recVaso = { w: 100, h: 120, dibujar() {} };
  const trVaso = { im: recVaso, pt: { x: 560, y: 440 }, s: 0.5 };
  const transforms = new Map([[cA, trA], [cVaso, trVaso]]);
  const recursos = new Map([[cA, recA], [cVaso, recVaso]]);

  const eBeb = { duracion: 4, interacciones: [{ tipo: 'beber_vaso', a: actorIdA, b: piezaProp, inicio: 0, fin: 4 }] };
  const rBeb = resolverInteraccionesEscena(eBeb, recursos, transforms, 2.0);
  assert.ok(rBeb.get(cVaso).propOffset.dy < -50);
  assert.ok(rBeb.get(cA).restricciones.cabezaRotDelta !== 0);

  const eLev = { duracion: 4, interacciones: [{ tipo: 'levantar_objeto', a: actorIdA, b: piezaProp, inicio: 0, fin: 4 }] };
  const rLev = resolverInteraccionesEscena(eLev, recursos, transforms, 3.0);
  assert.ok(rLev.get(cVaso).propOffset.dy < -40);
});

test('validarEscenas y componerEscena validan e integran interacciones físicas sin guías en salida', () => {
  const { cA, cB, recA, recB, recursos } = crearParActores();
  const e = nuevaEscena(1);
  e.capas = [cA, cB];
  e.interacciones = [{ tipo: 'dar_mano', a: actorIdA, b: actorIdB, inicio: 0, fin: 6, intensidad: 1 }];
  const elencoFake = [
    { id: actorIdA, nombre: 'A', rasgos: '', boca: 'plana', vistas: [{ k: 'frente', pieza: sha('a'), w: 600, h: 800, puntos: [] }] },
    { id: actorIdB, nombre: 'B', rasgos: '', boca: 'plana', vistas: [{ k: 'frente', pieza: sha('b'), w: 600, h: 800, puntos: [] }] }
  ];
  assert.doesNotThrow(() => validarEscenas([e], elencoFake));
  const invalida = structuredClone(e);
  invalida.interacciones[0].tipo = 'volar_invalido';
  assert.throws(() => validarEscenas([invalida], elencoFake));

  let recibioInter = 0;
  recA.dibujar = (_, __, o) => { if (o?.interaccion?.restricciones?.objetivosIK?.length) recibioInter++; };
  recB.dibujar = (_, __, o) => { if (o?.interaccion?.restricciones?.objetivosIK?.length) recibioInter++; };
  const ctx = { fillStyle: '', fillRect() {}, save() {}, restore() {}, translate() {}, scale() {} };
  componerEscena(ctx, e, recursos, 2.0, { salida: true });
  assert.equal(recibioInter, 2);
});
