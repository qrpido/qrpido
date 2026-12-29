'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '../..');

test('GK45.3.3-C INI-01 · public/negocio.html elimina todos los alert/confirm/prompt nativos y expone helpers propios', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/negocio.html'), 'utf8');
  const nativos = html.match(/\b(alert|confirm|prompt)\s*\(/g) || [];
  assert.equal(nativos.length, 0, `Quedan diálogos nativos en negocio.html: ${nativos.join(', ')}`);
  assert.ok(html.includes('window.mostrarAvisoNegocio = function'));
  assert.ok(html.includes('window.confirmarAccionNegocio = function'));
  assert.ok(html.includes('await window.confirmarAccionNegocio('));
});

test('GK45.3.3-C INI-02 · public/sw.js sin 404, sin duplicados de query, versión v45-3-3 y exclusiones intactas', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'public/sw.js'), 'utf8');
  assert.ok(sw.includes("const CACHE_NAME = 'geokatu-cache-v45-3-4-gk45';"));
  assert.equal(sw.includes('directorio_matriz.json'), false, 'No debe precachear directorio_matriz.json inexistente');

  const mArr = /const urlsToCache = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(mArr, 'No se encontró urlsToCache en public/sw.js');
  const entradas = [...mArr[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entradas.length > 50, 'urlsToCache debe conservar los assets del shell');

  // 1. Cero duplicados exactos y cero duplicados por pathname con distinta query
  const vistosPath = new Map();
  for (const e of entradas) {
    const base = e.split('?')[0];
    assert.equal(
      vistosPath.has(base),
      false,
      `Entrada duplicada en urlsToCache: "${e}" choca con "${vistosPath.get(base)}"`,
    );
    vistosPath.set(base, e);
  }

  // 2. Cada entrada de urlsToCache debe resolverse a un archivo existente en public/ (o cleanUrl .html / index.html)
  const faltantes = [];
  for (const e of entradas) {
    const clean = e.split('?')[0];
    const rel = clean === '/' ? 'index.html' : clean.replace(/^\//, '');
    const candidatos = [
      path.join(ROOT, 'public', rel),
      path.join(ROOT, 'public', rel + '.html'),
      path.join(ROOT, 'public', rel, 'index.html'),
    ];
    if (!candidatos.some((c) => fs.existsSync(c))) {
      faltantes.push(e);
    }
  }
  assert.deepEqual(faltantes, [], `Assets inexistentes (404) en urlsToCache: ${faltantes.join(', ')}`);

  // 3. Exclusiones críticas intactas
  for (const exc of ['/edt-api', '/wa-api', '/api/', '/__/', '/sw.js']) {
    assert.ok(sw.includes(exc), `Falta exclusión crítica en sw.js: ${exc}`);
  }
});
