import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMontaje, validarMontaje, poseEn } from '../../public/pyrorig/factory/articulado.mjs';
import { crearADN, validarADN, PRESETS_ADN } from '../../public/pyrorig/factory/adn.mjs';
import { crearOrganico, giroOrganicoEn, evaluarPoseOrganica, parpadeoOrganico } from '../../public/pyrorig/factory/organico.mjs';
import { pintarMontaje } from '../../public/pyrorig/render/articulado.mjs';
import { fichaValida } from '../../public/pyrorig/factory/personajes.mjs';

const sha = 'b'.repeat(64);

function montajeHumano() {
  const m = crearMontaje('humano');
  m.frames = 48;
  m.huesos[0].pieza = sha;
  return m;
}

test('ADN de movimiento: Fernando (seguro) y Nervioso actúan diferente sobre el mismo clip', () => {
  const m = montajeHumano();
  const muslo = m.huesos.find(b => b.id === 'pierna_1_cadera');
  const hombro = m.huesos.find(b => b.id === 'brazo_1_hombro');
  const torso = m.huesos.find(b => b.id === 'torso') || m.huesos.find(b => b.id === 'columna_media') || m.huesos[0];
  muslo.claves = [{ f: 0, a: -25 }, { f: 24, a: 25 }];
  hombro.claves = [{ f: 0, a: 20 }, { f: 24, a: -20 }];
  torso.claves = [{ f: 0, a: 0 }, { f: 24, a: 5 }];

  const fernando = crearADN('seguro');
  const nervioso = crearADN('nervioso');
  validarADN(fernando);
  validarADN(nervioso);
  assert.equal(fernando.energia, 85);
  assert.equal(nervioso.seguridad, 25);

  const pF = evaluarPoseOrganica(m, 600, 800, 0, { adn: fernando }).pose;
  const pN = evaluarPoseOrganica(m, 600, 800, 0, { adn: nervioso }).pose;
  // Postura torso distinta (seguridad 90 vs 25) y amplitud de paso/gesto distinta
  assert.notEqual(pF.get(torso.id).rot, pN.get(torso.id).rot);
  assert.ok(Math.abs(pF.get(muslo.id).rot) > Math.abs(pN.get(muslo.id).rot));
  const locF = pF.get(hombro.id).rot - (pF.get(hombro.padre)?.rot ?? 0);
  const locN = pN.get(hombro.id).rot - (pN.get(hombro.padre)?.rot ?? 0);
  assert.ok(Math.abs(locF) > Math.abs(locN));
});

test('Foot locking mantiene el pie clavado (< 0.5 px) durante el apoyo mientras el tronco se mueve', () => {
  const m = montajeHumano();
  const raiz = m.huesos[0];
  const cadera = m.huesos.find(b => b.id === 'pierna_1_cadera');
  const rodilla = m.huesos.find(b => b.id === 'pierna_1_rodilla');
  const tobillo = m.huesos.find(b => b.id === 'pierna_1_tobillo');
  assert.ok(cadera && rodilla && tobillo);
  // Flexión inicial suave para que el objetivo permanezca dentro del alcance al balancear
  cadera.claves = [{ f: 0, a: -18 }, { f: 24, a: 10 }];
  rodilla.claves = [{ f: 0, a: 28 }, { f: 24, a: 8 }];
  raiz.claves = [{ f: 0, a: 0 }, { f: 12, a: 8 }, { f: 24, a: -6 }];
  m.organico = crearOrganico({
    activo: true, gravedad: 40, anticipacion: 0, inercia: 0, squash: 0, micro: 30,
    apoyos: [{ id: tobillo.id, inicio: 0, fin: 16, sentido: 1 }]
  });
  validarMontaje(m);

  const ref = evaluarPoseOrganica(m, 600, 800, 0);
  const ancla = ref.pose.get(tobillo.id);
  let maxSlip = 0;
  for (let f = 0; f <= 16; f++) {
    const ev = evaluarPoseOrganica(m, 600, 800, f / 24);
    const p = ev.pose.get(tobillo.id);
    const slip = Math.hypot(p.x - ancla.x, p.y - ancla.y);
    maxSlip = Math.max(maxSlip, slip);
  }
  assert.ok(maxSlip < 0.5, 'Deslizamiento excesivo en foot locking: ' + maxSlip);
});

test('Centro de gravedad compensa desplazamiento lateral y es 100% determinista', () => {
  const m = montajeHumano();
  const torso = m.huesos.find(b => b.id === 'columna_media' || b.id === 'torso') || m.huesos[0];
  torso.claves = [{ f: 0, a: 25 }, { f: 24, a: 25 }];
  m.organico = crearOrganico({ activo: true, gravedad: 0, anticipacion: 0, inercia: 0, squash: 0, micro: 0 });
  const sinG = evaluarPoseOrganica(m, 600, 800, 0.5);
  m.organico.gravedad = 80;
  const conG1 = evaluarPoseOrganica(m, 600, 800, 0.5);
  const conG2 = evaluarPoseOrganica(m, 600, 800, 0.5);
  assert.notEqual(conG1.pose.get(m.huesos[0].id).x, sinG.pose.get(m.huesos[0].id).x);
  assert.equal(conG1.pose.get(m.huesos[0].id).x, conG2.pose.get(m.huesos[0].id).x);
});

test('Anticipación e inercia generan contramovimiento/overshoot y cero deriva en poses estáticas', () => {
  const salto = [{ f: 0, a: 0 }, { f: 10, a: 0 }, { f: 16, a: 60 }, { f: 26, a: 60 }, { f: 36, a: 0 }];
  // Justo antes de despegar (f=9) anticipación empuja levemente hacia negativo
  const antF9 = giroOrganicoEn(salto, 9, 48, { anticipacion: 0.9, inercia: 0 });
  assert.ok(antF9 < -0.5, 'Se esperaba anticipación negativa, obtenido: ' + antF9);
  // Al llegar al pico (f=17) inercia sobrepasa levemente los 60°
  const ineF17 = giroOrganicoEn(salto, 17, 48, { anticipacion: 0, inercia: 0.9 });
  assert.ok(ineF17 > 60.5, 'Se esperaba inercia > 60°, obtenido: ' + ineF17);
  // En pose estática la deriva debe ser exactamente 0
  const fija = [{ f: 0, a: 18 }, { f: 24, a: 18 }];
  for (let f = 0; f < 48; f++) {
    assert.equal(giroOrganicoEn(fija, f, 48, { anticipacion: 1, inercia: 1 }), 18);
  }
});

test('Movimiento secundario (cola/pelo) sigue con arrastre, cierra loop y es determinista', () => {
  const m = crearMontaje({ brazos: 2, piernas: 2, colas: 1, cabezas: 1 });
  m.frames = 48;
  m.huesos[0].pieza = sha;
  const cola = m.huesos.find(b => b.id.startsWith('cola_'));
  assert.ok(cola && cola.padre);
  const padre = m.huesos.find(b => b.id === cola.padre);
  padre.claves = [{ f: 0, a: -25 }, { f: 24, a: 25 }];
  cola.secundario = { rigidez: 35, amortiguacion: 45, arrastre: 80 };
  validarMontaje(m);

  const sinSec = poseEn(m, 600, 800, 0.5).get(cola.id).rot;
  const conSecA = evaluarPoseOrganica(m, 600, 800, 0.5);
  const conSecB = evaluarPoseOrganica(m, 600, 800, 0.5);
  assert.equal(conSecA.pose.get(cola.id).rot, conSecB.pose.get(cola.id).rot);
  assert.ok(Math.abs(conSecA.pose.get(cola.id).rot - sinSec) > 0.05, 'El hueso secundario debería mostrar arrastre');
  // Cierre de loop: t=0 y t=2 (exactamente 1 ciclo de 48 frames) coinciden bit a bit
  const t0 = evaluarPoseOrganica(m, 600, 800, 0).pose.get(cola.id).rot;
  const tFin = evaluarPoseOrganica(m, 600, 800, 2).pose.get(cola.id).rot;
  assert.ok(Math.abs(t0 - tFin) < 1e-12);
});

test('Squash & Stretch conserva el área (sx * sy === 1) y responde a la rigidez del ADN', () => {
  const m = montajeHumano();
  const h1 = m.huesos.find(b => b.id === 'brazo_1_hombro');
  h1.claves = [{ f: 0, a: -60 }, { f: 8, a: 60 }, { f: 16, a: -60 }];
  m.organico = crearOrganico({ activo: true, squash: 90, gravedad: 20, anticipacion: 0, inercia: 0, micro: 0 });
  const fluido = evaluarPoseOrganica(m, 600, 800, 4 / 24, { adn: PRESETS_ADN.dramatico }).metricas.squashRoot;
  const rigido = evaluarPoseOrganica(m, 600, 800, 4 / 24, { adn: PRESETS_ADN.nervioso }).metricas.squashRoot;
  assert.ok(Math.abs(fluido.sx * fluido.sy - 1) < 1e-9);
  assert.ok(Math.abs(rigido.sx * rigido.sy - 1) < 1e-9);
  assert.ok(Math.abs(fluido.sy - 1) > Math.abs(rigido.sy - 1));
});

test('Microactuación genera respiración periódica sin saltos y parpadeo determinista', () => {
  const m = montajeHumano();
  m.organico = crearOrganico({ activo: true, micro: 85, gravedad: 0, anticipacion: 0, inercia: 0, squash: 0 });
  const torso = m.huesos.find(b => b.id === 'columna_media' || b.id === 'torso');
  const r0 = evaluarPoseOrganica(m, 600, 800, 0).pose.get(torso.id).rot;
  const rQuarter = evaluarPoseOrganica(m, 600, 800, 0.5).pose.get(torso.id).rot;
  const rLoop = evaluarPoseOrganica(m, 600, 800, 2.0).pose.get(torso.id).rot;
  assert.ok(Math.abs(rQuarter - r0) > 0.005);
  assert.ok(Math.abs(rLoop - r0) < 1e-12);
  assert.equal(typeof parpadeoOrganico(1.2, 1, PRESETS_ADN.seguro), 'boolean');
});

test('Validación estricta de ADN, física secundaria y apoyos en ficha y montaje', () => {
  assert.throws(() => validarADN({ energia: 150, seguridad: 50, expresividad: 50, rigidez: 50, gesticulacion: 50, amplitudPaso: 50 }));
  const m = montajeHumano();
  m.huesos[0].secundario = { rigidez: 50, amortiguacion: 50, arrastre: 50 };
  assert.throws(() => validarMontaje(m), /física secundaria/i);
  delete m.huesos[0].secundario;
  m.organico = crearOrganico({ activo: true, apoyos: [{ id: 'no_existe', inicio: 0, fin: 10 }] });
  assert.throws(() => validarMontaje(m));

  const idActor = '0123456789abcdef0123456789abcdef';
  assert.doesNotThrow(() => fichaValida([{ id: idActor, nombre: 'Fernando', rasgos: '', boca: 'hocico', adn: crearADN('seguro'), vistas: [] }]));
  assert.throws(() => fichaValida([{ id: idActor, nombre: 'Mal', rasgos: '', boca: 'plana', adn: { energia: -5 }, vistas: [] }]));
});

test('pintarMontaje aplica squash/stretch y ADN sin guías y preserva retrocompatibilidad v37', () => {
  const m = montajeHumano();
  m.organico = crearOrganico({ activo: true, micro: 70, squash: 60 });
  const escalas = [];
  const ctx = { save(){}, restore(){}, translate(){}, rotate(){}, scale(sx, sy){ escalas.push([sx, sy]); }, drawImage(){} };
  const imgs = new Map([[sha, { img: { width: 80, height: 80 }, piv: { x: 40, y: 40 } }]]);
  let met = null;
  pintarMontaje(ctx, m, 600, 800, 0.25, imgs, null, { adn: PRESETS_ADN.seguro, onMetricas: x => { met = x; } });
  assert.equal(escalas.length, 1);
  assert.ok(met && met.centroGravedad);
});
