import test from 'node:test';
import assert from 'node:assert/strict';
import { captureFrameTargets, describeFrameTarget } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function makeListeners() {
  const map = new Map();
  return {
    map,
    add(type, fn) { if (!map.has(type)) map.set(type, new Set()); map.get(type).add(fn); },
    remove(type, fn) { map.get(type)?.delete(fn); },
    count(type) { return map.get(type)?.size || 0; },
    emit(type, ev) { for (const fn of [...(map.get(type) || [])]) fn(ev); }
  };
}

function makeEl(tag, { id = '', className = '', innerText = '', attrs = {}, rect = { left: 10, top: 20, right: 110, bottom: 50, width: 100, height: 30 } } = {}) {
  const ls = makeListeners();
  const el = {
    tagName: tag.toUpperCase(),
    id, className, innerText, isConnected: true, style: {},
    offsetWidth: rect.width, offsetHeight: rect.height,
    clientLeft: 0, clientTop: 0, clientWidth: rect.width, clientHeight: rect.height,
    getAttribute: k => attrs[k] ?? null,
    setAttribute: (k, v) => { attrs[k] = String(v); },
    closest: () => null,
    matches: sel => sel.toLowerCase().includes(tag.toLowerCase()),
    getBoundingClientRect: () => rect,
    addEventListener: (t, fn) => ls.add(t, fn),
    removeEventListener: (t, fn) => ls.remove(t, fn),
    remove() { this.isConnected = false; this._parent?.splice(this._parent.indexOf(this), 1); },
    _ls: ls
  };
  return el;
}

function makeDoc(frames = []) {
  const ls = makeListeners();
  const winLs = makeListeners();
  const bodyChildren = [];
  return {
    _frames: frames,
    _ls: ls,
    _winLs: winLs,
    defaultView: {
      addEventListener: (t, fn) => winLs.add(t, fn),
      removeEventListener: (t, fn) => winLs.remove(t, fn)
    },
    body: {
      children: bodyChildren,
      append(node) { node._parent = bodyChildren; bodyChildren.push(node); }
    },
    createElement: tag => makeEl(tag),
    querySelectorAll: () => frames,
    addEventListener: (t, fn) => ls.add(t, fn),
    removeEventListener: (t, fn) => ls.remove(t, fn)
  };
}

function makeEvent(target) {
  return {
    target, defaultPrevented: false, stopped: false,
    preventDefault() { this.defaultPrevented = true; },
    stopImmediatePropagation() { this.stopped = true; }
  };
}

test('GK-33: dos niveles (/piro-shell -> frame-fabrica -> span#lbl-presupuesto-in), clic único, recarga interior y marco inaccesible', () => {
  // Nivel 2: Fábrica con span#lbl-presupuesto-in (FAB-01)
  const spanPresupuesto = makeEl('span', { id: 'lbl-presupuesto-in', innerText: '120 / 250' });
  let fabricaDoc = makeDoc();
  const frameFabrica = makeEl('iframe', { id: 'frame-fabrica', rect: { left: 0, top: 40, right: 360, bottom: 600, width: 360, height: 560 } });
  Object.defineProperty(frameFabrica, 'contentDocument', { get: () => fabricaDoc, configurable: true });

  // Marco hermano inaccesible (cross-origin)
  const frameExterno = makeEl('iframe', { id: 'frame-externo', rect: { left: 10, top: 610, right: 210, bottom: 710, width: 200, height: 100 } });
  Object.defineProperty(frameExterno, 'contentDocument', { get() { throw new Error('SecurityError'); } });

  // Nivel 1: /piro-shell
  const shellDoc = makeDoc([frameFabrica, frameExterno]);
  const rootFrame = makeEl('iframe', { id: 'edt-live-frame', rect: { left: 0, top: 0, right: 360, bottom: 740, width: 360, height: 740 } });
  Object.defineProperty(rootFrame, 'contentDocument', { get: () => shellDoc, configurable: true });

  const hostDoc = makeDoc([rootFrame]);
  const picks = [];
  let controlExecuted = false;

  const cap = captureFrameTargets({
    host: hostDoc,
    rootFrame,
    enabled: () => true,
    onPick(target, frames, region) {
      const info = describeFrameTarget(target, frames, region);
      picks.push({ ...info, fullSelector: [...info.frameChain, info.selector].join(' → ') });
    }
  });

  // 1. Toque en span#lbl-presupuesto-in dentro de frame-fabrica
  const ev1 = makeEvent(spanPresupuesto);
  fabricaDoc._ls.emit('click', ev1);
  if (!ev1.defaultPrevented && !ev1.stopped) controlExecuted = true;

  assert.equal(controlExecuted, false);
  assert.equal(ev1.defaultPrevented, true);
  assert.equal(ev1.stopped, true);
  assert.equal(picks.length, 1);
  assert.ok(picks[0].fullSelector.includes('iframe#frame-fabrica'));
  assert.ok(picks[0].fullSelector.endsWith('span#lbl-presupuesto-in'));
  assert.equal(picks[0].label, '120 / 250');

  // 2. Recarga interior de frame-fabrica: nuevo documento, listeners viejos limpiados, clic único sin duplicar
  const oldFabricaDoc = fabricaDoc;
  fabricaDoc = makeDoc();
  shellDoc._ls.emit('load', makeEvent(frameFabrica));
  assert.equal(oldFabricaDoc._ls.count('click'), 0);
  assert.equal(fabricaDoc._ls.count('click'), 1);

  const ev2 = makeEvent(spanPresupuesto);
  fabricaDoc._ls.emit('click', ev2);
  assert.equal(picks.length, 2);

  // 3. Marco inaccesible ofrece botón de región sin leer contenido
  assert.equal(hostDoc.body.children.length, 1);
  const regionBtn = hostDoc.body.children[0];
  const evReg = makeEvent(regionBtn);
  regionBtn._ls.emit('click', evReg);
  assert.equal(picks.length, 3);
  assert.equal(picks[2].region, true);
  assert.equal(picks[2].label, 'Marcar región del marco');

  // 4. Desmontar al salir limpia listeners y botones de región
  cap.stop();
  assert.equal(shellDoc._ls.count('click'), 0);
  assert.equal(fabricaDoc._ls.count('click'), 0);
  assert.equal(hostDoc.body.children.length, 0);
});

test('GK-33: rootFrame inaccesible ofrece marcar región directamente sin fallar', () => {
  const blockedRoot = makeEl('iframe', { id: 'sandbox-frame', rect: { left: 0, top: 0, right: 360, bottom: 640, width: 360, height: 640 } });
  Object.defineProperty(blockedRoot, 'contentDocument', { get() { throw new Error('SecurityError'); } });
  const hostDoc = makeDoc([blockedRoot]);
  const picks = [];

  const cap = captureFrameTargets({
    host: hostDoc,
    rootFrame: blockedRoot,
    enabled: () => true,
    onPick(target, frames, region) { picks.push(describeFrameTarget(target, frames, region)); }
  });

  assert.equal(hostDoc.body.children.length, 1);
  hostDoc.body.children[0]._ls.emit('click', makeEvent(hostDoc.body.children[0]));
  assert.equal(picks.length, 1);
  assert.equal(picks[0].region, true);
  assert.equal(picks[0].selector, 'iframe#sandbox-frame');
  cap.stop();
  assert.equal(hostDoc.body.children.length, 0);
});
