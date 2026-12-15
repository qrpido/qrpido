import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderPlatformMap } from '../../public/edt/v-edt-vivo-1/maps.mjs';

const dict = JSON.parse(fs.readFileSync('public/edt/v-edt-vivo-1/EDT-Studio.es-en.json', 'utf8'));

function makeNode(tag) {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  const node = {
    tagName: tag.toUpperCase(),
    children: [],
    text: '',
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c)); },
    classList: {
      toggle(c, force) { if (force === undefined) classes.has(c) ? classes.delete(c) : classes.add(c); else if (force) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) ?? null; },
    addEventListener(ev, fn) { listeners.set(ev, fn); },
    click() { listeners.get('click')?.(); },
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

function walk(n, out = []) {
  if (!n) return out;
  out.push(n);
  for (const c of n.children || []) walk(c, out);
  return out;
}

function fullText(n) {
  return walk(n).map(x => x.text).filter(Boolean).join(' ');
}

const L = (k, vars = {}) => () => {
  let s = dict.es[k] || k;
  for (const [vk, vv] of Object.entries(vars)) s = s.replaceAll('{' + vk + '}', String(vv));
  return s;
};

test('Paso 3: Mapa de plataforma muestra 7 estaciones compactas, selección independiente y Abrir conexiones en Drive', () => {
  let selected = '';
  let triggered = '';
  const root = renderPlatformMap({
    el, L,
    ctx: { projects: [{ id: 'p1' }], user: { uid: 'u1', email: 'demo@edt.local', emailVerified: true }, katuOn: true, bridgeKeys: [], theme: 'dark', lang: 'es', online: true },
    mode: 'gamified',
    selectedStation: '',
    onSelectStation: k => { selected = k; },
    onMode: () => {},
    onAction: act => { triggered = act; }
  });

  const all = walk(root);
  const stBtns = all.filter(n => n.classList.contains('plat-st-btn'));
  assert.equal(stBtns.length, 7);
  assert.deepEqual(
    stBtns.map(b => fullText(b.children[1])),
    ['Cuenta e idioma', 'Proyectos', 'Equipo', 'Google Drive', 'Vista previa', 'KATU y voz', 'Modo sin conexión']
  );

  // Tocar Google Drive (pendiente / inactiva): queda seleccionada en naranja pero su estado sigue Pendiente
  const driveBtn = stBtns[3];
  assert.equal(driveBtn.getAttribute('data-ready'), '0');
  driveBtn.click();
  assert.equal(driveBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(driveBtn.classList.contains('is-sel'), true);
  assert.ok(selected);

  const detail = all.find(n => n.classList.contains('plat-st-detail'));
  const dText = fullText(detail);
  assert.ok(dText.includes('Puente Google Drive'));
  assert.ok(dText.includes('Pendiente'));
  assert.ok(dText.includes('Abrir conexiones'));

  const cta = walk(detail).find(n => n.tagName === 'BUTTON');
  cta.click();
  assert.equal(triggered, 'drive');

  // Tocar Cuenta e idioma (activa): deselecciona Drive y muestra estado Activa + nombre completo
  stBtns[0].click();
  assert.equal(driveBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(stBtns[0].getAttribute('aria-pressed'), 'true');
  assert.ok(fullText(detail).includes('Cuenta e idioma'));
  assert.ok(fullText(detail).includes('Activa'));
});
