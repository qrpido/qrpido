import test from 'node:test';
import assert from 'node:assert/strict';
import { createVisualAnnotator } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function makeEnv() {
  const listeners = new Map();
  const makeNode = (tag) => {
    const node = {
      tagName: tag.toUpperCase(),
      id: '',
      className: '',
      style: { cssText: '' },
      hidden: false,
      value: '',
      children: [],
      attrs: {},
      parent: null,
      listeners: new Map(),
      get isConnected() { return true; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(ev, fn) {
        if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
        this.listeners.get(ev).add(fn);
      },
      removeEventListener(ev, fn) { this.listeners.get(ev)?.delete(fn); },
      dispatch(ev, payload = {}) {
        const e = { target: this, preventDefault() {}, stopImmediatePropagation() {}, ...payload };
        for (const fn of [...(this.listeners.get(ev) || [])]) fn(e);
      },
      append(...items) {
        for (const it of items) {
          if (!it || typeof it !== 'object') continue;
          it.parent = this;
          this.children.push(it);
        }
      },
      replaceChildren(...items) {
        this.children = [];
        this.append(...items);
      },
      contains(target) {
        if (target === this) return true;
        return this.children.some(c => c.contains?.(target));
      },
      closest() { return null; },
      querySelectorAll() { return []; },
      getBoundingClientRect: () => ({ left: 20, top: 30, right: 120, bottom: 80, width: 100, height: 50 }),
      findAll(pred, out = []) {
        if (pred(this)) out.push(this);
        for (const c of this.children) c.findAll?.(pred, out);
        return out;
      }
    };
    return node;
  };

  const body = makeNode('body');
  const docEl = makeNode('html');
  const doc = {
    body,
    documentElement: docEl,
    defaultView: null,
    createElement: tag => makeNode(tag),
    querySelectorAll: () => [],
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    clickTarget(target) {
      const e = { target, preventDefault() {}, stopImmediatePropagation() {} };
      for (const fn of [...(listeners.get('click') || [])]) fn(e);
    }
  };
  const win = {
    innerWidth: 390,
    innerHeight: 844,
    addEventListener() {},
    removeEventListener() {}
  };
  doc.defaultView = win;

  const el = (tag, props = {}, ...kids) => {
    const n = makeNode(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'cls') n.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else if (k === 'style') n.style.cssText = v;
      else if (k === 'placeholder') n.attrs.placeholder = typeof v === 'function' ? v() : v;
      else n.setAttribute(k, v);
    }
    for (const k of kids) {
      if (!k) continue;
      if (typeof k === 'string') n.text = (n.text || '') + k;
      else if (typeof k === 'function') n.text = (n.text || '') + k();
      else n.append(k);
    }
    return n;
  };

  const storeMap = new Map();
  const storage = {
    getItem: k => storeMap.has(k) ? storeMap.get(k) : null,
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: k => storeMap.delete(k)
  };

  const makeTarget = (id, label) => {
    const t = makeNode('button');
    t.id = id;
    t.innerText = label;
    return t;
  };

  return { doc, win, el, storage, makeTarget };
}

test('GK-35: añade 3 puntos con ID/ruta/destino, conserva borrador al borrar/reordenar/editar/cambiar idioma/cancelar compartir y recupera tras cerrar por cuenta+proyecto', async () => {
  const { doc, win, el, storage, makeTarget } = makeEnv();
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevNav = globalThis.navigator;
  const prevLoc = globalThis.location;

  let clipboardCalls = 0;
  let shareCalls = 0;
  globalThis.document = doc;
  globalThis.window = win;
  globalThis.location = { pathname: '/piro-shell' };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      share: async () => { shareCalls++; const e = new Error('Cancelado'); e.name = 'AbortError'; throw e; },
      clipboard: { writeText: async () => { clipboardCalls++; } }
    }
  });

  try {
    const ctx = { accountId: 'uid-samir', projectId: 'proj-edt', projectName: 'EDT', view: 'vivo', path: '/piro-shell', lang: 'es' };
    const dict = {
      es: { 'ann.title': 'Anotaciones', 'ann.notePh': 'Escribe nota', 'ann.addMore': 'Otro punto', 'ann.savePoint': 'Guardar punto', 'ann.shareAi': 'Compartir IA', 'ann.createTicket': 'Crear ticket', 'ann.pickHint': 'Toca elemento', 'common.close': 'Cerrar', 'ann.needNote': 'Falta nota', 'ann.tapNext': 'Siguiente', 'ann.empty': 'Vacío', 'ann.copiedAi': 'Copiado', 'ann.ticketTitle': 'Ticket visual' },
      en: { 'ann.title': 'Annotations', 'ann.notePh': 'Write note', 'ann.addMore': 'Another point', 'ann.savePoint': 'Save point', 'ann.shareAi': 'Share AI', 'ann.createTicket': 'Create ticket', 'ann.pickHint': 'Tap element', 'common.close': 'Close', 'ann.needNote': 'Need note', 'ann.tapNext': 'Next', 'ann.empty': 'Empty', 'ann.copiedAi': 'Copied', 'ann.ticketTitle': 'Visual ticket' }
    };
    const L = (key) => () => dict[ctx.lang][key] || key;

    const ann = createVisualAnnotator({
      el, L, toast: () => {}, getContext: () => ({ ...ctx }), onCreateTicket: () => {}, storage
    });

    const getPanel = () => doc.body.findAll(n => n.className === 'ann-panel stack')[0];
    const getTa = () => getPanel().findAll(n => n.tagName === 'TEXTAREA')[0];
    const clickAction = (act) => getPanel().findAll(n => n.getAttribute('data-ann-action') === act)[0].dispatch('click');

    ann.start();

    // Añadir 3 puntos en rutas distintas
    const targets = [
      { el: makeTarget('btn-uno', 'Presupuesto'), path: '/piro-shell', note: 'Ajustar contador' },
      { el: makeTarget('btn-dos', 'Cuello'), path: '/fabrica', note: 'Corregir escote 45' },
      { el: makeTarget('btn-tres', 'Escena'), path: '/rueda-2d', note: 'Revisar sombra' }
    ];
    for (let i = 0; i < targets.length; i++) {
      ctx.path = targets[i].path;
      doc.clickTarget(targets[i].el);
      const ta = getTa();
      ta.value = targets[i].note;
      ta.dispatch('input');
      clickAction(i < 2 ? 'add-more' : 'save-point');
    }

    const st3 = ann.getState();
    assert.equal(st3.notes.length, 3);
    assert.equal(new Set(st3.notes.map(n => n.id)).size, 3, 'Cada punto tiene ID único');
    assert.deepEqual(st3.notes.map(n => n.path), ['/piro-shell', '/fabrica', '/rueda-2d']);
    assert.deepEqual(st3.notes.map(n => n.selector), ['button#btn-uno', 'button#btn-dos', 'button#btn-tres']);

    // Empezar un 4to borrador sin guardar
    clickAction('pick-next');
    ctx.path = '/panel-vivo';
    doc.clickTarget(makeTarget('btn-cuatro', 'Zoom'));
    const taDraft = getTa();
    taDraft.value = 'Borrador vivo que no debe perderse';
    taDraft.dispatch('input');

    // Quitar el 2do punto mientras el borrador está en edición
    const secondId = st3.notes[1].id;
    getPanel().findAll(n => n.getAttribute('data-ann-del') === secondId)[0].dispatch('click');
    assert.equal(ann.getState().notes.length, 2);
    assert.deepEqual(ann.getState().notes.map(n => n.selector), ['button#btn-uno', 'button#btn-tres']);
    assert.equal(getTa().value, 'Borrador vivo que no debe perderse', 'Borrar otro punto conserva borrador');
    assert.equal(ann.getState().selectedInfo.selector, 'button#btn-cuatro', 'Borrar otro punto conserva destino');

    // Reordenar (subir el 2do restante) conservando borrador
    const thirdId = ann.getState().notes[1].id;
    getPanel().findAll(n => n.getAttribute('data-ann-move') === 'up' && n.getAttribute('data-note-id') === thirdId)[0].dispatch('click');
    assert.deepEqual(ann.getState().notes.map(n => n.selector), ['button#btn-tres', 'button#btn-uno']);
    assert.equal(getTa().value, 'Borrador vivo que no debe perderse', 'Reordenar conserva borrador');

    // Cambiar de idioma ES -> EN conservando texto y destino
    ctx.lang = 'en';
    ann.refresh();
    assert.equal(getTa().getAttribute('placeholder'), 'Write note');
    assert.equal(getTa().value, 'Borrador vivo que no debe perderse', 'Cambiar idioma conserva borrador');
    assert.equal(ann.getState().selectedInfo.selector, 'button#btn-cuatro', 'Cambiar idioma conserva destino');

    // Cancelar compartir: no copia ni borra borrador ni selección
    await clickAction('share-ai');
    assert.equal(shareCalls, 1);
    assert.equal(clipboardCalls, 0, 'Cancelar compartir no dispara portapapeles');
    assert.equal(ann.getState().draftText, 'Borrador vivo que no debe perderse');
    assert.equal(ann.getState().selectedInfo.selector, 'button#btn-cuatro');

    // Cerrar accidentalmente y reabrir en la misma cuenta y proyecto -> recupera todo
    ann.stop();
    ann.start();
    const recovered = ann.getState();
    assert.equal(recovered.notes.length, 2);
    assert.deepEqual(recovered.notes.map(n => n.selector), ['button#btn-tres', 'button#btn-uno']);
    assert.equal(recovered.draftText, 'Borrador vivo que no debe perderse');
    assert.equal(recovered.selectedInfo.selector, 'button#btn-cuatro');

    // Corregir una marca guardada conservando ID, orden y ruta
    const editId = recovered.notes[0].id;
    const origPath = recovered.notes[0].path;
    getPanel().findAll(n => n.getAttribute('data-ann-edit') === editId)[0].dispatch('click');
    const taEdit = getTa();
    taEdit.value = 'Revisar sombra corregida';
    taEdit.dispatch('input');
    clickAction('save-edit');
    assert.equal(ann.getState().notes[0].id, editId);
    assert.equal(ann.getState().notes[0].path, origPath);
    assert.equal(ann.getState().notes[0].note, 'Revisar sombra corregida');

    // Aislamiento por cuenta y proyecto
    ann.stop();
    ctx.accountId = 'uid-otra-cuenta';
    ann.start();
    assert.equal(ann.getState().notes.length, 0, 'Otra cuenta no ve el borrador ajeno');
    assert.equal(ann.getState().draftText, '');
    ann.stop();
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.location = prevLoc;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});
