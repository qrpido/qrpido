import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAiPrompt,
  screenRectToRelative,
  relativeRectToScreen,
  computePanelPlacement
} from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function makeFrame({ left, top, width, height, offsetWidth, offsetHeight, clientLeft = 0, clientTop = 0, clientWidth = offsetWidth, clientHeight = offsetHeight }) {
  return {
    offsetWidth, offsetHeight, clientLeft, clientTop, clientWidth, clientHeight,
    getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height })
  };
}

function makeCanvas({ left, top, width, height, naturalWidth = 1024, naturalHeight = 1024 }) {
  let pixelReadCalled = false;
  return {
    naturalWidth, naturalHeight,
    width: naturalWidth, height: naturalHeight,
    getBoundingClientRect: () => ({ left, top, right: left + width, bottom: top + height, width, height }),
    getContext: () => ({ getImageData: () => { pixelReadCalled = true; throw new Error('NO_PIXEL_READ'); } }),
    toDataURL: () => { pixelReadCalled = true; throw new Error('NO_PIXEL_READ'); },
    get pixelReadCalled() { return pixelReadCalled; }
  };
}

test('GK-34: ida y vuelta de rectángulo en lienzo con 2 marcos anidados, desplazamiento y 2 escalas (FAB-03 cuello de Vera a 45°)', () => {
  // Escala 1: marco exterior 0.5x y marco interior 1.0x, lienzo desplazado (scroll)
  const outer1 = makeFrame({ left: 20, top: 40, width: 400, height: 300, offsetWidth: 800, offsetHeight: 600 });
  const inner1 = makeFrame({ left: 40, top: 20, width: 600, height: 500, offsetWidth: 600, offsetHeight: 500 });
  const canvas1 = makeCanvas({ left: -50, top: -30, width: 400, height: 400, naturalWidth: 1024, naturalHeight: 1024 });

  // Pantalla: canvas1.raw -> inner(left=40-50=-10, top=20-30=-10, w=400, h=400) -> outer(0.5x): left=20+(-10)*0.5=15, top=40+(-10)*0.5=35, w=200, h=200
  // Dibujamos rectángulo sobre el cuello de Vera (x=0.40..0.60, y=0.30..0.45 del lienzo => pantalla left=95..135, top=95..125)
  const drawn = { left: 95, top: 95, right: 135, bottom: 125 };
  const rel = screenRectToRelative(drawn, canvas1, [outer1, inner1], { view: 'vera-45deg' });

  assert.equal(canvas1.pixelReadCalled, false, 'Nunca lee píxeles del lienzo');
  assert.deepEqual(rel, {
    x: 0.4, y: 0.3, w: 0.2, h: 0.15,
    canvasWidth: 1024, canvasHeight: 1024,
    scaleX: 0.5, scaleY: 0.5,
    view: 'vera-45deg', clipped: false
  });

  // Escala 2 + nuevo desplazamiento: marco exterior 1.25x y canvas desplazado dentro de inner
  const outer2 = makeFrame({ left: 10, top: 10, width: 1000, height: 750, offsetWidth: 800, offsetHeight: 600 });
  const inner2 = makeFrame({ left: 20, top: 30, width: 600, height: 500, offsetWidth: 600, offsetHeight: 500 });
  const canvas2 = makeCanvas({ left: 100, top: 80, width: 400, height: 400, naturalWidth: 1024, naturalHeight: 1024 });
  // raw2: inner(120, 110, w=400, h=400) -> outer(1.25x): left=10+120*1.25=160, top=10+110*1.25=147.5, w=500, h=500
  // Esperado: left=160+0.4*500=360, top=147.5+0.3*500=297.5, w=100, h=75
  const restored = relativeRectToScreen(rel, canvas2, [outer2, inner2]);
  assert.equal(restored.left, 360);
  assert.equal(restored.top, 297.5);
  assert.equal(restored.width, 100);
  assert.equal(restored.height, 75);

  // Recorte al desplazar parcialmente fuera del marco interior
  const canvasScrolled = makeCanvas({ left: -200, top: 80, width: 400, height: 400 });
  // inner2 clip en pantalla: left = 10 + 20*1.25 = 35
  // uLeft = 10 + (20 - 200)*1.25 + 0.4*500 = -215 + 200 = -15 => recortado a 35
  const clipped = relativeRectToScreen(rel, canvasScrolled, [outer2, inner2]);
  assert.equal(clipped.left, 35);
  assert.equal(clipped.right, 85);
});

test('GK-34: mantiene visible el área señalada al abrir panel y teclado móvil, y registra coordenadas en prompt', () => {
  // Área en mitad inferior con teclado móvil abierto (visualHeight 420 de 800): panel sube arriba
  const topPos = computePanelPlacement({ top: 280, bottom: 350 }, { innerHeight: 800, visualHeight: 420, offsetTop: 0 });
  assert.equal(topPos.placement, 'top');
  assert.ok(topPos.top + topPos.maxHeight <= 280, 'El panel superior no tapa el área señalada');

  // Área en mitad superior con teclado abierto: panel queda abajo sobre el teclado
  const botPos = computePanelPlacement({ top: 40, bottom: 110 }, { innerHeight: 800, visualHeight: 420, offsetTop: 0 });
  assert.equal(botPos.placement, 'bottom');
  assert.ok(botPos.bottom >= 380, 'El panel inferior respeta el alto del teclado');

  const prompt = buildAiPrompt({
    projectName: 'PyroRig',
    view: 'vera-45deg',
    notes: [{
      selector: 'iframe#frame-fabrica → canvas#rig',
      note: 'Hueco en el cuello de Vera a 45°',
      regionRect: { x: 0.4, y: 0.3, w: 0.2, h: 0.15, canvasWidth: 1024, canvasHeight: 1024, scaleX: 0.5, scaleY: 0.5, view: 'vera-45deg' }
    }]
  });
  assert.match(prompt, /\[zona: x=0\.4, y=0\.3, w=0\.2, h=0\.15 · lienzo=1024x1024 · escala=0\.5x0\.5 · vista=vera-45deg\]/);
});
