import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  PERFILES_PROYECTO,
  CATALOGO_MODULOS,
  crearProyectoConfig,
  alternarModuloConfig,
  cambiarPerfilProyecto,
  construirUrlModulo,
  calcularResumenTabla,
  exportarTablaCsv,
  validarImportacionTablas,
} from '../../public/edt/v-edt-vivo-1/superapp-tablas.mjs';

test('SA-01 Contratos HTML, CSP y Service Worker Offline-First intactos', () => {
  const html = fs.readFileSync('public/edt.html', 'utf8');
  const sw = fs.readFileSync('public/edt/sw-edt.js', 'utf8');

  assert.match(html, /edt-vivo\.css\?v=gk80r4/);
  assert.match(html, /app\.mjs\?v=gk80r4/);
  assert.match(html, /superapp-shell\.css\?v=sa1/);
  assert.match(html, /superapp-shell\.mjs\?v=sa1/);
  assert.match(html, /frame-src 'self'/);
  assert.match(html, /form-action 'none'/);

  assert.match(sw, /superapp-shell\.css\?v=sa1/);
  assert.match(sw, /superapp-shell\.mjs\?v=sa1/);
  assert.match(sw, /superapp-tablas\.mjs\?v=sa1/);
});

test('SA-01 Reglas de diseño: cero CDN, cero <select>, cero dialogos nativos, cero emojis', () => {
  const files = [
    'public/edt/v-edt-vivo-1/superapp-tablas.mjs',
    'public/edt/v-edt-vivo-1/superapp-shell.mjs',
    'public/edt/v-edt-vivo-1/superapp-shell.css',
  ];
  const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const dialogRx = /\b(alert|confirm|prompt)\s*\(/;
  const cdnRx = /https?:\/\/(cdn|unpkg|jsdelivr|cdnjs)/i;

  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRx.test(txt), false, `Sin emojis en ${f}`);
    assert.equal(dialogRx.test(txt), false, `Sin dialogos nativos en ${f}`);
    assert.equal(cdnRx.test(txt), false, `Sin CDN en ${f}`);
    assert.equal(/<select\b/i.test(txt), false, `Sin <select> en ${f}`);
    assert.equal(/<form\b/i.test(txt), false, `Sin <form> por CSP form-action none en ${f}`);
  }
});

test('SA-01 Perfiles Comercio vs Finca, modulos y URLs del ecosistema', () => {
  const comercio = crearProyectoConfig({
    projectKey: 'Floristeria Sol',
    nombre: 'Floristeria Sol',
    perfil: 'comercio',
    comercioId: 'uid_sol',
  });
  assert.equal(comercio.projectKey, 'floristeria_sol');
  assert.ok(comercio.modulosActivos.includes('whatsapp'));
  assert.ok(comercio.modulosActivos.includes('pos'));
  assert.ok(comercio.modulosActivos.includes('wms'));

  const sinPos = alternarModuloConfig(comercio, 'pos');
  assert.equal(sinPos.modulosActivos.includes('pos'), false);
  const sinEdt = alternarModuloConfig(sinPos, 'edt');
  assert.equal(sinEdt.modulosActivos.includes('edt'), true);

  const finca = cambiarPerfilProyecto({ ...comercio, tablas: [] }, 'finca', true);
  assert.equal(finca.perfil, 'finca');
  assert.ok(finca.modulosActivos.includes('topografia'));
  assert.equal(finca.modulosActivos.includes('pos'), false);
  assert.ok(finca.tablas.some((t) => t.id === 'tbl_lotes_finca'));

  assert.equal(
    construirUrlModulo('whatsapp', { spaceId: 'sp1', comercioId: 'u1' }),
    '/geokatu-whatsapp-cmv.html?proyectoEdtId=sp1&comercioId=u1',
  );
  assert.equal(
    construirUrlModulo('catalogo', { comercioId: 'u1' }),
    '/negocio.html?id=u1',
  );
  assert.ok(CATALOGO_MODULOS.length >= 10);
  assert.ok(Object.keys(PERFILES_PROYECTO).length === 4);
});

test('SA-01 Motor de Tablas: sumatorias, CSV e importacion segura', () => {
  const cfg = crearProyectoConfig({ projectKey: 'demo', perfil: 'comercio' });
  const t0 = cfg.tablas[0];
  const res = calcularResumenTabla(t0);
  assert.equal(res.totalFilas, 2);
  assert.equal(res.sumaNumerica, 1247000);
  assert.equal(res.barras.length, 2);

  const csv = exportarTablaCsv(t0);
  assert.match(csv, /Arriendo local/);
  assert.match(csv, /47000/);

  const reimp = validarImportacionTablas(JSON.stringify({ tablas: [t0] }));
  assert.equal(reimp.length, 1);
  assert.equal(reimp[0].filas.length, 2);
});
