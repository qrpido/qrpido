import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createLienzoStore, getDirectNeighbors, renderTicketReferences } from '../../public/edt/v-edt-vivo-1/lienzo-ui.mjs';

const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));

function makeNode(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  const node = {
    tagName: tag.toUpperCase(),
    children: [],
    text: '',
    value: '',
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    classList: {
      toggle(c, f) { if (f === undefined) classes.has(c) ? classes.delete(c) : classes.add(c); else if (f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'value') node.value = String(v); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(ev, fn) { listeners.set(ev, fn); },
    click() { listeners.get('click')?.({ target: node }); },
    trigger(ev, payload) { listeners.get(ev)?.(payload || { target: node }); },
    append(...kids) {
      for (const k of kids) {
        if (!k && k !== 0) continue;
        if (typeof k === 'string') node.text += k;
        else if (typeof k === 'function') node.text += String(k());
        else node.children.push(k);
      }
    },
    replaceChildren(...kids) { node.children = []; node.text = ''; node.append(...kids); }
  };
  return node;
}

function el(tag, attrs = {}, ...kids) {
  const n = makeNode(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'cls') n.className = v;
    else if (k === 'on') Object.entries(v).forEach(([ev, fn]) => n.addEventListener(ev, fn));
    else n.setAttribute(k, typeof v === 'function' ? v() : v);
  }
  n.append(...kids);
  return n;
}

const walk = (n, out = []) => { if (!n) return out; out.push(n); (n.children || []).forEach(c => walk(c, out)); return out; };
const fullText = n => walk(n).map(x => x.text).filter(Boolean).join(' ');
const L = (k, vars = {}) => () => {
  let s = dict.es[k] || k;
  for (const [vk, vv] of Object.entries(vars)) s = s.replaceAll('{' + vk + '}', String(vv));
  return s;
};
const tick = () => new Promise(r => setTimeout(r, 10));

test('EDT-LIENZO Corte 2: ticket manual oculta Lienzo y no consulta API; flag desactivable preserva Lista y Visual', () => {
  const calls = [];
  const store = createLienzoStore();

  // Ticket manual (sin origen acreditado)
  const manualTree = renderTicketReferences({
    el, L,
    ticket: { id: 'POS-25', lienzoEligible: false },
    projectId: 'esp_1111222233334444',
    uid: 'u1',
    refTab: 'canvas',
    onRefTab: () => {},
    renderList: () => el('div', {}, 'LISTA_OK'),
    renderVisual: () => el('div', {}, 'VISUAL_OK'),
    syncApi: async p => { calls.push(p); return {}; },
    lienzoStore: store
  });
  const manTabs = walk(manualTree).filter(n => n.classList.contains('lz-subtab')).map(n => n.getAttribute('data-reftab'));
  assert.deepEqual(manTabs, ['list', 'visual']);
  assert.equal(calls.length, 0);
  assert.ok(fullText(manualTree).includes('LISTA_OK'));

  // Ticket elegible con flag desactivado -> conserva Lista y Visual sin Lienzo
  const disabledTree = renderTicketReferences({
    el, L,
    ticket: { id: 'POS-24', lienzoEligible: true },
    projectId: 'esp_1111222233334444',
    uid: 'u1',
    refTab: 'canvas',
    onRefTab: () => {},
    renderList: () => el('div', {}, 'LISTA_OK'),
    renderVisual: () => el('div', {}, 'VISUAL_OK'),
    syncApi: async p => { calls.push(p); return {}; },
    lienzoStore: store,
    lienzoEnabled: false
  });
  assert.deepEqual(walk(disabledTree).filter(n => n.classList.contains('lz-subtab')).map(n => n.getAttribute('data-reftab')), ['list', 'visual']);
  assert.equal(calls.length, 0);
});

test('EDT-LIENZO Corte 2: Gratis muestra 1 imagen estática sin mapa; Mensual explora con 0 llamadas por toque, cambia fecha y evita ciclos', async () => {
  const store = createLienzoStore();
  const calls = [];
  const fakePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  // 1) Plan GRATIS
  const freeTree = renderTicketReferences({
    el, L,
    ticket: { id: 'POS-24', lienzoEligible: true },
    projectId: 'esp_1111222233334444',
    uid: 'u_free',
    refTab: 'canvas',
    onRefTab: () => {},
    renderList: () => el('div', {}),
    renderVisual: () => el('div', {}),
    lienzoStore: store,
    syncApi: async req => {
      calls.push(req.action);
      if (req.action === 'leerLienzoTicketEdt') {
        return {
          ok: true, eligible: true, plan: 'gratis', available: true, pageId: '/caja', ticketCount: 8,
          snapshot: { snapshotId: 's2', pageId: '/caja', baseVersion: 'demo-v2', at: '2026-12-14T10:35:00Z', size: [340, 238], sha256: 'a'.repeat(64), status: 'disponible' }
        };
      }
      if (req.action === 'leerImagenLienzoEdt') {
        return { ok: true, available: true, verified: true, snapshotId: 's2', sha256: 'a'.repeat(64), dataUrl: fakePng };
      }
    }
  });
  await tick();
  assert.deepEqual(calls, ['leerLienzoTicketEdt', 'leerImagenLienzoEdt']);
  const freeNodes = walk(freeTree);
  assert.equal(freeNodes.filter(n => n.classList.contains('lz-hit')).length, 0);
  assert.equal(freeNodes.filter(n => n.classList.contains('lz-node')).length, 0);
  assert.equal(freeNodes.filter(n => n.tagName === 'IMG').length, 1);
  assert.ok(fullText(freeTree).includes('PLAN GRATUITO'));

  // 2) Plan MENSUAL con 2 capturas (Antes/Después), descripción vacía y ciclo en relaciones
  const paidCalls = [];
  const paidTree = renderTicketReferences({
    el, L,
    ticket: { id: 'POS-24', lienzoEligible: true },
    projectId: 'esp_1111222233334444',
    uid: 'u_paid',
    refTab: 'canvas',
    onRefTab: () => {},
    renderList: () => el('div', {}),
    renderVisual: () => el('div', {}),
    lienzoStore: store,
    syncApi: async req => {
      paidCalls.push(req.action + ':' + (req.snapshotId || ''));
      if (req.action === 'leerLienzoTicketEdt') {
        return {
          ok: true, eligible: true, plan: 'mensual', available: true,
          pages: [{ pageId: '/caja', ticketCount: 8 }, { pageId: '/recibo', ticketCount: 3 }],
          snapshots: [
            {
              snapshotId: 's1', pageId: '/caja', baseVersion: 'demo-v1', at: '2026-12-14T09:10:00Z',
              sha256: '1'.repeat(64), size: [340, 238], status: 'disponible',
              targets: [{ elementId: 'cobrar', rect: [0.05, 0.76, 0.9, 0.18], layer: 'interfaz', kind: 'observado', status: 'reemplazado', verified: true, title: 'Continuar', description: 'Botón antiguo', anchor: '/caja · #cobrar' }],
              relations: [{ from: 'total', to: 'cobrar', verb: 'entrega el importe', version: 'demo-v1', evidenceRef: 'ev_1', pageId: '/caja' }]
            },
            {
              snapshotId: 's2', supersedes: 's1', pageId: '/caja', baseVersion: 'demo-v2', at: '2026-12-14T10:35:00Z',
              sha256: '2'.repeat(64), size: [340, 238], status: 'disponible',
              targets: [
                { elementId: 'total', rect: [0.05, 0.56, 0.9, 0.17], layer: 'interfaz', kind: 'observado', status: 'vigente', verified: false, title: 'Total', description: '', anchor: '/caja · #total' },
                { elementId: 'cobrar', rect: [0.05, 0.76, 0.9, 0.18], layer: 'interfaz', kind: 'cambio', status: 'vigente', verified: true, title: 'Cobrar $18.000', description: 'Muestra el importe', anchor: '/caja · #cobrar' }
              ],
              relations: [
                { from: 'total', to: 'cobrar', verb: 'muestra el importe en', version: 'demo-v2', evidenceRef: 'ev_2', pageId: '/caja' },
                { from: 'cobrar', to: 'total', verb: 'ciclo de prueba', version: 'demo-v2', evidenceRef: 'ev_2', pageId: '/caja' }
              ]
            }
          ]
        };
      }
      if (req.action === 'leerImagenLienzoEdt') {
        return { ok: true, available: true, verified: true, snapshotId: req.snapshotId, sha256: '2'.repeat(64), dataUrl: fakePng };
      }
    }
  });
  await tick();
  const initialCalls = paidCalls.length;
  assert.equal(initialCalls, 2);

  // Tocar elemento "total" (sin descripción) -> 0 llamadas nuevas a servidor/modelos, muestra "Sin descripción verificada" y "Hipótesis"
  const totalHit = walk(paidTree).find(n => n.getAttribute('data-target') === 'total');
  assert.ok(totalHit);
  totalHit.click();
  assert.equal(paidCalls.length, initialCalls);
  assert.ok(fullText(paidTree).includes('Sin descripción verificada'));
  assert.ok(fullText(paidTree).includes('Hipótesis'));

  // Cambiar a captura anterior (Antes -> s1) muestra texto y estado de s1 ("Continuar", "Reemplazado")
  const beforeBtn = walk(paidTree).find(n => n.getAttribute('data-snap') === 's1');
  assert.ok(beforeBtn);
  beforeBtn.click();
  await tick();
  assert.ok(fullText(paidTree).includes('Continuar'));
  assert.ok(fullText(paidTree).includes('Reemplazado'));

  // Protección contra ciclos en vecinos directos
  const g = getDirectNeighbors([
    { from: 'a', to: 'b', verb: 'v1', version: '1', evidenceRef: 'e1' },
    { from: 'b', to: 'a', verb: 'v2', version: '1', evidenceRef: 'e2' },
    { from: 'a', to: 'a', verb: 'self', version: '1', evidenceRef: 'e3' }
  ], 'a');
  assert.deepEqual(g.nodes.map(x => x.id), ['a', 'b']);

  // Limpiar store al cerrar sesión / cambiar cuenta
  assert.ok(store.size() > 0);
  store.clear();
  assert.equal(store.size(), 0);
});
