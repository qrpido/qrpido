import test from 'node:test';
import assert from 'node:assert/strict';
import { crearMontaje, validarMontaje, poseEn, retimarGrupo } from '../../public/pyrorig/factory/articulado.mjs';
import { espejarFlexionTramo, analizarTrayectoriaExtremo, resolverIK } from '../../public/pyrorig/factory/anatomia.mjs';
import { crearOrganico, evaluarPoseOrganica, referenciaSombraMontaje, estimarSueloMontaje } from '../../public/pyrorig/factory/organico.mjs';
import { dibujarSombraContacto, crearCine } from '../../public/pyrorig/factory/cine.mjs';
import { supervisarEscena } from '../../public/pyrorig/factory/supervisor.mjs';
import { validarEscenas, nuevaEscena, capa } from '../../public/pyrorig/core/escenas.mjs';
import { componerEscena } from '../../public/pyrorig/render/escenas.mjs';

const sha = c => c.repeat(64);
const actorId = '11111111111111111111111111111111';

function crearActor(receta = 'humano', escalaPierna = 1) {
  const m = crearMontaje(receta);
  m.frames = 48;
  m.huesos[0].pieza = sha('a');
  for (const b of m.huesos) {
    if (b.id.includes('rodilla')) b.y = Math.min(0.95, b.y * escalaPierna);
    if (b.id.includes('tobillo')) b.y = Math.min(0.98, b.y * escalaPierna);
  }
  return m;
}

test('FA-02: Espejar flexión preserva posición de tobillo (<0.001 px), compensa bota y persiste m.flexiones en 2 actores y Nilo', () => {
  for (const [m, extId] of [
    [crearActor('humano', 1.0), 'pierna_1_tobillo'],
    [crearActor('humano', 0.88), 'pierna_2_tobillo'],
    [crearActor({ brazos: 4, piernas: 2, cabezas: 1 }, 1.0), 'brazo_4_muneca']
  ]) {
    const fin = m.huesos.find(b => b.id === extId);
    const med = m.huesos.find(b => b.id === fin.padre);
    const raiz = m.huesos.find(b => b.id === med.padre);
    raiz.claves = [{ f: 0, a: 24 }, { f: 24, a: 18 }];
    med.claves = [{ f: 0, a: -54 }, { f: 24, a: -42 }];
    fin.claves = [{ f: 0, a: 30 }, { f: 24, a: 24 }];

    const pAntes0 = poseEn(m, 800, 800, 0).get(extId);
    const medAntes0 = poseEn(m, 800, 800, 0).get(med.id);

    // Previsualización no muta m
    const prev = espejarFlexionTramo(m, 800, 800, extId, { sentido: 1, alcance: 'clip', soloPrevia: true });
    assert.equal(prev.ok, true);
    assert.ok(prev.maxErrorPx < 0.001, 'maxErrorPx=' + prev.maxErrorPx);
    assert.equal(m.flexiones, undefined);

    // Aplicar en todo el clip y validar persistencia
    const ap = espejarFlexionTramo(m, 800, 800, extId, { sentido: 1, alcance: 'clip', soloPrevia: false });
    assert.equal(ap.ok, true);
    assert.equal(m.flexiones[extId], 1);
    assert.doesNotThrow(() => validarMontaje(m));

    const pDesp0 = poseEn(m, 800, 800, 0).get(extId);
    const medDesp0 = poseEn(m, 800, 800, 0).get(med.id);
    assert.ok(Math.hypot(pDesp0.x - pAntes0.x, pDesp0.y - pAntes0.y) < 0.001);
    const diffRot = Math.abs(Math.atan2(Math.sin(pDesp0.rot - pAntes0.rot), Math.cos(pDesp0.rot - pAntes0.rot)));
    assert.ok(diffRot < 1e-3, 'El ángulo del extremo (bota/mano) debe compensarse');
    assert.ok(Math.hypot(medDesp0.x - medAntes0.x, medDesp0.y - medAntes0.y) > 10, 'La bisagra debe haberse espejado al lado contrario');

    // Espejar de regreso al sentido opuesto (-1)
    const apInv = espejarFlexionTramo(m, 800, 800, extId, { sentido: -1, alcance: 'clip', soloPrevia: false });
    assert.equal(apInv.ok, true);
    assert.equal(m.flexiones[extId], -1);
  }
});

test('FA-02: Rama incompatible con límites se reporta y NO se invierte silenciosamente', () => {
  const m = crearActor('humano');
  const fin = m.huesos.find(b => b.id === 'pierna_1_tobillo');
  const med = m.huesos.find(b => b.id === fin.padre);
  const raiz = m.huesos.find(b => b.id === med.padre);
  med.min = -90; med.max = -10; // Solo permite doblar hacia sentido negativo
  raiz.claves = [{ f: 0, a: 20 }];
  med.claves = [{ f: 0, a: -45 }];
  const clAntes = structuredClone(med.claves);

  const res = espejarFlexionTramo(m, 800, 800, fin.id, { sentido: 1, alcance: 'cuadro', cuadro: 0, soloPrevia: false });
  assert.equal(res.ok, false);
  assert.equal(res.incompatibles.length, 1);
  assert.equal(res.incompatibles[0].cuadro, 0);
  assert.deepEqual(med.claves, clAntes, 'No debe sobreescribir con la rama contraria');
});

test('FA-03: Marcas de fase, retiming aislado de brazos (sin tocar piernas/pelvis) y detección de pico >25 px/cuadro', () => {
  const m = crearActor('humano');
  m.marcas = [{ f: 10, tipo: 'impulso' }, { f: 24, tipo: 'contacto' }, { f: 36, tipo: 'asentado' }];
  const pelvis = m.huesos[0];
  const cadera = m.huesos.find(b => b.id === 'pierna_1_cadera');
  const hombro = m.huesos.find(b => b.id === 'brazo_1_hombro');
  const codo = m.huesos.find(b => b.id === 'brazo_1_codo');
  pelvis.claves = [{ f: 0, a: 0 }, { f: 12, a: 10 }];
  cadera.claves = [{ f: 0, a: -20 }, { f: 12, a: 25 }];
  // Latigazo deliberado en brazo entre f=10 y f=12
  hombro.claves = [{ f: 0, a: -40 }, { f: 10, a: -40 }, { f: 12, a: 95 }, { f: 24, a: 95 }];
  codo.claves = [{ f: 0, a: 0 }, { f: 10, a: 0 }, { f: 12, a: 40 }];
  assert.doesNotThrow(() => validarMontaje(m));

  const pelvAntes = structuredClone(pelvis.claves);
  const cadAntes = structuredClone(cadera.claves);
  const rt = retimarGrupo(m, 'brazo_', 2);
  assert.equal(rt.modificados, 2);
  assert.deepEqual(pelvis.claves, pelvAntes);
  assert.deepEqual(cadera.claves, cadAntes);
  assert.equal(hombro.claves[1].f, 12);

  const tr = analizarTrayectoriaExtremo(m, 1280, 720, 'brazo_1_muneca', { umbralPx: 25 });
  assert.ok(tr.maxRelPx > 25, 'Debe detectar latigazo > 25 px/cuadro, max=' + tr.maxRelPx);
  assert.ok(tr.picos.some(p => p.superaUmbral));
});

test('FA-03: Interruptores independientes en Vida (usarBiomecanica, usarApoyos, usarSecundario)', () => {
  const m = crearActor({ brazos: 2, piernas: 2, colas: 1, cabezas: 1 });
  const cola = m.huesos.find(b => b.id.startsWith('cola_'));
  const padreCola = m.huesos.find(b => b.id === cola.padre);
  padreCola.claves = [{ f: 0, a: -25 }, { f: 24, a: 25 }];
  cola.secundario = { rigidez: 35, amortiguacion: 45, arrastre: 80 };
  m.organico = crearOrganico({ activo: true, usarBiomecanica: false, usarApoyos: false, usarSecundario: false, micro: 90, gravedad: 90 });
  assert.doesNotThrow(() => validarMontaje(m));

  const evApagado = evaluarPoseOrganica(m, 600, 800, 0.5);
  const baseFK = poseEn(m, 600, 800, 0.5);
  assert.ok(Math.abs(evApagado.pose.get(cola.id).rot - baseFK.get(cola.id).rot) < 1e-9);
  assert.equal(evApagado.metricas.secundariosActivos, false);

  m.organico.usarSecundario = true;
  const evSec = evaluarPoseOrganica(m, 600, 800, 0.5);
  assert.ok(Math.abs(evSec.pose.get(cola.id).rot - baseFK.get(cola.id).rot) > 0.05);
});

test('P1: Sombra dinámica sigue la pelvis, se reduce en vuelo y se puede apagar por capa sin guías en salida', () => {
  const m = crearActor('humano');
  const suelo = estimarSueloMontaje(m, 600, 800);
  // En suelo desplazado a la derecha vs en vuelo (saltando -120 px hacia arriba)
  const refSuelo = referenciaSombraMontaje(m, 600, 800, 0, {
    sueloLocalY: suelo,
    restricciones: { raizOffset: { x: 80, y: 0 } }
  });
  const refVuelo = referenciaSombraMontaje(m, 600, 800, 0, {
    sueloLocalY: suelo,
    restricciones: { raizOffset: { x: 160, y: -120 } }
  });
  assert.ok(refVuelo.pelvisX > refSuelo.pelvisX + 60, 'La sombra debe seguir el desplazamiento horizontal de pelvis');
  assert.ok(refVuelo.alturaLocal > 100, 'Debe medir la altura en vuelo');

  const elipses = [];
  const ctx = {
    fillStyle: '',
    save() {}, restore() {}, beginPath() {}, fill() {}, fillRect() {}, translate() {}, scale() {},
    ellipse(x, y, rx, ry) { elipses.push({ x, y, rx, ry }); }
  };
  const s1 = dibujarSombraContacto(ctx, { x: 640, y: 360 }, 1280, 720, 0.7, { w: 600, h: 800 }, refSuelo);
  const s2 = dibujarSombraContacto(ctx, { x: 640, y: 360 }, 1280, 720, 0.7, { w: 600, h: 800 }, refVuelo);
  assert.ok(s2.sx > s1.sx + 40, 'Sombra X en mundo debe acompañar a pelvis');
  assert.ok(s2.rx < s1.rx && s2.alpha < s1.alpha, 'En vuelo la sombra debe reducirse y suavizarse');

  // Validar c.sombra === false en validarEscenas y componerEscena
  const e = nuevaEscena(1);
  e.cine = crearCine({ sombras: true });
  const cSin = { ...capa({ actor: actorId, vista: 'frente' }, 3), sombra: false };
  e.capas = [cSin];
  const elFake = [{ id: actorId, nombre: 'FARO', rasgos: '', boca: 'plana', vistas: [{ k: 'frente', pieza: sha('a'), w: 600, h: 800, puntos: [] }] }];
  assert.doesNotThrow(() => validarEscenas([e], elFake));

  elipses.length = 0;
  const rec = { w: 600, h: 800, montaje: m, sueloLocalY: suelo, dibujar() {} };
  componerEscena(ctx, e, new Map([[cSin, rec]]), 1.0, { salida: true });
  assert.equal(elipses.length, 0, 'Con c.sombra=false no debe dibujarse sombra');
});

test('Supervisor detecta pico_velocidad en muñeca y rama_invertida contra m.flexiones', () => {
  const m = crearActor('humano');
  const hombro = m.huesos.find(b => b.id === 'brazo_1_hombro');
  hombro.claves = [{ f: 0, a: -40 }, { f: 10, a: -40 }, { f: 12, a: 95 }, { f: 24, a: 95 }];
  const fin = m.huesos.find(b => b.id === 'pierna_1_tobillo');
  const med = m.huesos.find(b => b.id === fin.padre);
  med.claves = [{ f: 0, a: -45 }];
  m.flexiones = { [fin.id]: 1 }; // Pide delante (+1), pero med dobla -45° (-1)

  const cA = { ...capa({ actor: actorId, vista: 'frente' }, 3) };
  const rec = { w: 1280, h: 720, montaje: m, auditoria: { actor: 'FARO', avisosCara: [] } };
  const rep = supervisarEscena({ formato: '16:9', duracion: 2, capas: [cA] }, new Map([[cA, rec]]), { pasoCuadros: 1 });
  assert.equal(rep.ok, false);
  assert.ok(rep.problemas.some(p => p.tipo === 'pico_velocidad'));
  assert.ok(rep.problemas.some(p => p.tipo === 'rama_invertida'));
});
