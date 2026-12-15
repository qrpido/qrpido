import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAiPrompt, redactPrivateValues, createVisualAnnotator } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function makeDomEnv() {
  const listeners = new Map();
  const makeNode = (tag) => ({
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    style: { cssText: '' },
    hidden: false,
    value: '',
    children: [],
    attrs: {},
    listeners: new Map(),
    get isConnected() { return true; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
      this.listeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) { this.listeners.get(ev)?.delete(fn); },
    async dispatch(ev, payload = {}) {
      const e = { target: this, preventDefault() {}, stopImmediatePropagation() {}, ...payload };
      let last;
      for (const fn of [...(this.listeners.get(ev) || [])]) last = await fn(e);
      return last;
    },
    append(...items) {
      for (const it of items) {
        if (!it || typeof it !== 'object') continue;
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
    getBoundingClientRect: () => ({ left: 10, top: 20, right: 110, bottom: 70, width: 100, height: 50 }),
    findAll(pred, out = []) {
      if (pred(this)) out.push(this);
      for (const c of this.children) c.findAll?.(pred, out);
      return out;
    }
  });
  const body = makeNode('body');
  const doc = {
    body,
    documentElement: makeNode('html'),
    defaultView: { innerWidth: 390, innerHeight: 844, addEventListener() {}, removeEventListener() {} },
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
  const el = (tag, props = {}, ...kids) => {
    const n = makeNode(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (k === 'cls') n.className = v;
      else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
      else if (k === 'style') n.style.cssText = v;
      else n.setAttribute(k, typeof v === 'function' ? v() : v);
    }
    for (const k of kids) {
      if (!k || typeof k === 'string' || typeof k === 'function') continue;
      n.append(k);
    }
    return n;
  };
  const storeMap = new Map();
  const storage = {
    getItem: k => storeMap.has(k) ? storeMap.get(k) : null,
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: k => storeMap.delete(k)
  };
  return { doc, win: doc.defaultView, el, storage, makeTarget: (id, label) => Object.assign(makeNode('button'), { id, innerText: label }) };
}

test('GK-39: buildAiPrompt separa vista y ruta, ordena notas, delimita captura y excluye credenciales en ES y EN', () => {
  const input = {
    projectName: 'PyroRig',
    projectId: 'alta-demo',
    ticketId: 'FAB-03',
    ticketTitle: 'Ajustar cuello Vera 45°',
    view: 'vivo-fabrica',
    path: '/piro-shell?token=secretToken999&mode=45',
    observed: 'Hueco visible con Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiIxIn0.sig1234567890',
    expected: 'Unión continua del cuello sin hueco',
    criteria: ['Sin hueco a 45°', 'No exponer ghp_12345678901234567890123456'],
    notes: [
      { order: 2, selector: 'span#lbl-presupuesto-in', path: '/fabrica', view: 'fabrica', note: 'Segundo punto password=MiClaveSecreta!' },
      { order: 1, selector: 'canvas#rig-vera', path: '/piro-shell', view: 'vera-45deg', note: 'Primer punto AIzaSyD12345678901234567890123' }
    ]
  };

  const es = buildAiPrompt({ ...input, lang: 'es' });
  assert.match(es, /Proyecto: PyroRig \(alta-demo\)/);
  assert.match(es, /Ticket: FAB-03 · Ajustar cuello Vera 45°/);
  assert.match(es, /Vista: vivo-fabrica/);
  assert.match(es, /Ruta: \/piro-shell\?token=\[REDACTADO\]&mode=45/);
  assert.match(es, /Resultado observado:/);
  assert.match(es, /Resultado esperado: Unión continua/);
  assert.match(es, /Criterios:\n- Sin hueco a 45°/);
  assert.match(es, /<<<CAPTURA_INICIO>>>[\s\S]*1\. canvas#rig-vera[\s\S]*2\. span#lbl-presupuesto-in[\s\S]*<<<CAPTURA_FIN>>>/);
  assert.match(es, /Instrucciones:/);
  assert.ok(!es.includes('secretToken999'));
  assert.ok(!es.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!es.includes('ghp_12345678901234567890123456'));
  assert.ok(!es.includes('MiClaveSecreta'));
  assert.ok(!es.includes('AIzaSyD12345678901234567890123'));

  const en = buildAiPrompt({ ...input, lang: 'en' });
  assert.match(en, /Project: PyroRig \(alta-demo\)/);
  assert.match(en, /Ticket: FAB-03 · Ajustar cuello Vera 45°/);
  assert.match(en, /View: vivo-fabrica/);
  assert.match(en, /Route: \/piro-shell\?token=\[REDACTED\]&mode=45/);
  assert.match(en, /Observed result:/);
  assert.match(en, /Expected result:/);
  assert.match(en, /Acceptance criteria:/);
  assert.match(en, /<<<CAPTURE_START>>>[\s\S]*1\. canvas#rig-vera[\s\S]*2\. span#lbl-presupuesto-in[\s\S]*<<<CAPTURE_END>>>/);
  assert.match(en, /Instructions:/);
  assert.ok(!en.includes('MiClaveSecreta'));
  assert.equal(redactPrivateValues('cookie=abc123token', 'en'), 'cookie=[REDACTED]');
});

test('GK-39: vista previa ES/EN coincide con texto copiado y compartido; cancelar no envía ni copia y excluye credenciales editadas', async () => {
  const { doc, win, el, storage, makeTarget } = makeDomEnv();
  const prevDoc = globalThis.document, prevWin = globalThis.window, prevNav = globalThis.navigator, prevLoc = globalThis.location;

  const sharedTexts = [];
  const copiedTexts = [];
  let rejectShare = false;

  globalThis.document = doc;
  globalThis.window = win;
  globalThis.location = { pathname: '/piro-shell' };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      share: async (payload) => {
        if (rejectShare) { const e = new Error('Cancelado'); e.name = 'AbortError'; throw e; }
        sharedTexts.push(payload.text);
      },
      clipboard: { writeText: async (txt) => { copiedTexts.push(txt); } }
    }
  });

  try {
    const ctx = {
      accountId: 'uid-owner', projectId: 'proj-1', projectName: 'PyroRig',
      ticketId: 'FAB-03', ticketTitle: 'Cuello Vera', view: 'vivo', path: '/piro-shell',
      observed: 'Hueco 45°', expected: 'Sin hueco', criteria: ['Cerrar unión'], lang: 'es'
    };
    const L = k => () => k;
    const ann = createVisualAnnotator({ el, L, toast: () => {}, getContext: () => ({ ...ctx }), onCreateTicket: () => {}, storage });
    const getPanel = () => doc.body.findAll(n => n.className === 'ann-panel stack')[0];
    const clickAct = (act) => getPanel().findAll(n => n.getAttribute('data-ann-action') === act)[0].dispatch('click');
    const getPreview = () => getPanel().findAll(n => n.getAttribute('data-ann-preview') === 'prompt')[0];

    ann.start();
    // Añadir dos puntos en orden
    for (const [id, lbl, txt, next] of [
      ['p1', 'Cuello', 'Punto uno', 'add-more'],
      ['p2', 'Hombro', 'Punto dos', 'save-point']
    ]) {
      doc.clickTarget(makeTarget(id, lbl));
      const ta = getPanel().findAll(n => n.tagName === 'TEXTAREA')[0];
      ta.value = txt;
      await ta.dispatch('input');
      await clickAct(next);
    }

    // 1) Abrir vista previa en ES -> coincide exacto al compartir
    await clickAct('preview-ai');
    const esPreview = getPreview().value;
    assert.match(esPreview, /1\. button#p1[\s\S]*2\. button#p2/);
    await clickAct('share-ai');
    assert.equal(sharedTexts.length, 1);
    assert.equal(copiedTexts.length, 0, 'Compartir no dispara copiar');
    assert.equal(sharedTexts[0], esPreview, 'Texto compartido coincide exactamente con la vista previa ES');

    // 2) Cambiar idioma a EN -> vista previa se actualiza y coincide exacto al copiar
    ctx.lang = 'en';
    ann.refresh();
    const enPreview = getPreview().value;
    assert.match(enPreview, /View: vivo\nRoute: \/piro-shell/);
    assert.match(enPreview, /1\. button#p1[\s\S]*2\. button#p2/);
    await clickAct('copy-ai');
    assert.equal(copiedTexts.length, 1);
    assert.equal(sharedTexts.length, 1, 'Copiar no dispara compartir');
    assert.equal(copiedTexts[0], enPreview, 'Texto copiado coincide exactamente con la vista previa EN');

    // 3) Cancelar vista previa no envía ni copia nada
    await clickAct('cancel-preview');
    assert.equal(getPreview(), undefined);
    assert.equal(copiedTexts.length, 1);
    assert.equal(sharedTexts.length, 1);

    // 4) Cancelar compartir del sistema (AbortError) no copia ni modifica nada
    await clickAct('preview-ai');
    const pv = getPreview();
    pv.value = pv.value + '\nNota extra con secret=TOPSECRET999';
    await pv.dispatch('input');
    rejectShare = true;
    await clickAct('share-ai');
    assert.equal(sharedTexts.length, 1);
    assert.equal(copiedTexts.length, 1);

    // 5) Copiar texto editado excluye la credencial introducida manualmente
    await clickAct('copy-ai');
    assert.equal(copiedTexts.length, 2);
    assert.ok(!copiedTexts[1].includes('TOPSECRET999'));
    assert.match(copiedTexts[1], /secret=\[REDACTED\]/);

    ann.stop();
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.location = prevLoc;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
  }
});
