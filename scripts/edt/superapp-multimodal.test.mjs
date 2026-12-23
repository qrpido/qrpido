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
  gestionarPoolFrames,
  calcularResumenTabla,
  exportarTablaCsv,
  validarImportacionTablas,
} from '../../public/edt/v-edt-vivo-1/superapp-tablas.mjs';
import {
  decodificarDocumentoFirestore,
  serializarProyectoFirestore,
  deserializarProyectoFirestore,
  resolverConflictoProyecto,
  extraerMetricasWhatsApp,
} from '../../public/edt/v-edt-vivo-1/superapp-sync.mjs';

test('SA-03 Contratos HTML, CSP, Firestore Rules y Service Worker Offline-First intactos', () => {
  const html = fs.readFileSync('public/edt.html', 'utf8');
  const sw = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const shell = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');

  assert.match(html, /edt-vivo\.css\?v=gk80r4/);
  assert.match(html, /app\.mjs\?v=gk80r4/);
  assert.match(html, /superapp-shell\.css\?v=sa3/);
  assert.match(html, /superapp-shell\.mjs\?v=sa3/);
  assert.match(html, /frame-src 'self'/);
  assert.match(html, /form-action 'none'/);
  assert.match(html, /https:\/\/firestore\.googleapis\.com/);

  assert.match(sw, /edt-sovereign-gk80r4-sa3/);
  assert.match(sw, /superapp-shell\.css\?v=sa3/);
  assert.match(sw, /superapp-shell\.mjs\?v=sa3/);
  assert.match(sw, /superapp-tablas\.mjs\?v=sa3/);
  assert.match(sw, /superapp-sync\.mjs\?v=sa3/);

  // Reglas blindadas: nuevo bloque aislado + cero regresiones en pyrorig_proyectos y wa11_stats
  assert.match(rules, /match \/superapp_proyectos\/\{docId\}/);
  assert.match(rules, /match \/pyrorig_proyectos\/\{proyectoId\}/);
  assert.match(rules, /match \/wa11_stats\/\{docId\}/);

  // Fix SA-03: barra de iframe restaurada al volver desde Tablas + popstate
  assert.match(shell, /bar\.hidden\s*=\s*false/);
  assert.match(shell, /addEventListener\('popstate'/);
  assert.match(shell, /event\.origin\s*!==\s*window\.location\.origin/);
});

test('SA-03 Reglas de diseno: cero CDN, cero <select>, cero dialogos nativos, cero emojis', () => {
  const files = [
    'public/edt/v-edt-vivo-1/superapp-tablas.mjs',
    'public/edt/v-edt-vivo-1/superapp-sync.mjs',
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

test('SA-03 Perfiles Comercio vs Finca, modulos, URLs embed=1 y pool LRU <= 2 iframes', () => {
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
    '/geokatu-whatsapp-cmv.html?embed=1&proyectoEdtId=sp1&comercioId=u1',
  );
  assert.equal(
    construirUrlModulo('catalogo', { comercioId: 'u1' }),
    '/negocio.html?embed=1&id=u1',
  );
  assert.equal(
    construirUrlModulo('catalogo', { comercioId: 'u1', embed: false }),
    '/negocio.html?id=u1',
  );

  // Pool LRU maximo 2 iframes preservando whatsapp
  const p1 = gestionarPoolFrames([], 'whatsapp', 2, 'whatsapp');
  assert.deepEqual(p1.mantener, ['whatsapp']);
  assert.deepEqual(p1.desmontar, []);

  const p2 = gestionarPoolFrames(p1.mantener, 'pos', 2, 'whatsapp');
  assert.deepEqual(p2.mantener, ['whatsapp', 'pos']);
  assert.deepEqual(p2.desmontar, []);

  const p3 = gestionarPoolFrames(p2.mantener, 'wms', 2, 'whatsapp');
  assert.deepEqual(p3.mantener, ['whatsapp', 'wms']);
  assert.deepEqual(p3.desmontar, ['pos']);

  const p4 = gestionarPoolFrames(['pos', 'catalogo'], 'wms', 2, 'whatsapp');
  assert.equal(p4.mantener.length, 2);
  assert.deepEqual(p4.desmontar, ['pos']);

  assert.ok(CATALOGO_MODULOS.length >= 10);
  assert.ok(Object.keys(PERFILES_PROYECTO).length === 4);
});

test('SA-03 Motor de Tablas: sumatorias, CSV e importacion segura', () => {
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

test('SA-03 Sync Firestore REST y puente de Analytics WhatsApp CMV (0 PII)', () => {
  const local = crearProyectoConfig({ projectKey: 'Clinica Pinares', nombre: 'Clinica Pinares', perfil: 'servicios' });
  const fsDoc = serializarProyectoFirestore(local, 'uid_clinica_01');
  const decoded = decodificarDocumentoFirestore(fsDoc);
  const restored = deserializarProyectoFirestore(decoded, 'clinica_pinares');

  assert.equal(restored.projectKey, 'clinica_pinares');
  assert.equal(restored.perfil, 'servicios');
  assert.equal(restored.tablas.length, 1);
  assert.equal(restored.tablas[0].filas.length, 2);

  // Resolucion de conflicto Last-Write-Wins
  const c1 = resolverConflictoProyecto({ ...local, actualizadoEnMs: 1000, pendingSync: true }, { ...restored, actualizadoEnMs: 2000 });
  assert.equal(c1.ganador, 'nube');
  assert.equal(c1.subirLocal, false);

  const c2 = resolverConflictoProyecto({ ...local, actualizadoEnMs: 3000, pendingSync: true }, { ...restored, actualizadoEnMs: 2000 });
  assert.equal(c2.ganador, 'local');
  assert.equal(c2.subirLocal, true);

  // Metricas WhatsApp (alerta 80% y tope 100%, 0 PII)
  const m80 = extraerMetricasWhatsApp({
    mes: '2026-12',
    stats: { cierres: { '@Pedido': 12, '@Confirma': 25, '@Reagenda': 4, '@Consulta': 40, '@Resuelto': 19 }, respuestas_bot: 180 },
    telemetria: { conversaciones_24h: 410 },
    tenant: { activo: true, estado_activacion: 'activo', limites: { conversaciones_24h_mes: 500 } },
  });
  assert.equal(m80.conversacionesMes, 410);
  assert.equal(m80.topeMes, 500);
  assert.equal(m80.porcentajeCuota, 82);
  assert.equal(m80.nivelAlerta, 'alerta80');
  assert.equal(m80.totalLogros, 100);
  assert.equal(m80.logros.confirma, 25);

  const m100 = extraerMetricasWhatsApp({
    mes: '2026-12',
    telemetria: { conversaciones_24h: 512 },
    tenant: { activo: true, estado_activacion: 'activo', limites: { conversaciones_24h_mes: 500 } },
  });
  assert.equal(m100.porcentajeCuota, 100);
  assert.equal(m100.nivelAlerta, 'tope');
});

test('SA-03 Auditoria integral pre-produccion: SW Offline, embed-bridge, TTL, reglas y cero regresiones', () => {
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const waHtml = fs.readFileSync('public/geokatu-whatsapp-cmv.html', 'utf8');
  const waCss = fs.readFileSync('public/wa-cmv/styles.css', 'utf8');
  const bridge = fs.readFileSync('public/wa-cmv/embed-bridge.js', 'utf8');
  const fbJson = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));
  const ttlSh = fs.readFileSync('docs/gwa11/ttl.sh', 'utf8');
  const rules = fs.readFileSync('firestore.rules', 'utf8');

  // 1. Precache offline completo de WhatsApp CMV y sub-ventanas en sw.js raiz
  assert.match(swRoot, /geokatu-cache-v23-pwa-geokatu/);
  for (const asset of [
    '/geokatu-whatsapp-cmv.html',
    '/wa-cmv/app.js',
    '/wa-cmv/wizard.js',
    '/wa-cmv/auditor-tinder.js',
    '/wa-cmv/portal.js',
    '/wa-cmv/embed-bridge.js',
    '/wa-cmv/styles.css',
    '/wa-cmv/sdk/firebase-app-compat.js',
    '/wa-cmv/sdk/firebase-auth-compat.js',
    '/wa-cmv/sdk/firebase-firestore-compat.js',
    '/agenda.html',
    '/topografia.html',
  ]) {
    assert.ok(swRoot.includes(asset), `Falta en precache sw.js: ${asset}`);
  }

  // 2. Puente embebido ?embed=1 y ?demo=1
  assert.match(waHtml, /wa-cmv\/embed-bridge\.js/);
  assert.match(waCss, /SA-03 EMBED COMPACT/);
  assert.match(bridge, /event\.origin\s*!==\s*window\.location\.origin/);
  assert.equal(/\b(alert|confirm|prompt)\s*\(/.test(bridge), false, 'Sin dialogos nativos en embed-bridge.js');
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(bridge), false, 'Sin emojis en embed-bridge.js');
  assert.equal(
    construirUrlModulo('whatsapp', { spaceId: 'sp1', comercioId: 'u1', demo: true }),
    '/geokatu-whatsapp-cmv.html?embed=1&demo=1&proyectoEdtId=sp1&comercioId=u1',
  );

  // 3. firebase.json SAMEORIGIN, SW scope /edt y rewrites de WhatsApp v11 intactos
  const headersFlat = JSON.stringify(fbJson.hosting.headers || []);
  const rewritesFlat = JSON.stringify(fbJson.hosting.rewrites || []);
  assert.match(headersFlat, /SAMEORIGIN/);
  assert.match(headersFlat, /Service-Worker-Allowed/);
  assert.match(rewritesFlat, /\/api\/wa\/v11\/\*\*/);
  assert.match(rewritesFlat, /\/api\/wa\/simular/);

  // 4. Politicas TTL completas en docs/gwa11/ttl.sh
  for (const col of ['wa11_text', 'wa11_chats', 'wa11_receipts', 'wa_eventos_dedupe', 'wa_telemetria_uso', 'wa11_signup']) {
    assert.ok(ttlSh.includes(col), `Falta coleccion TTL en ttl.sh: ${col}`);
  }

  // 5. Reglas de seguridad criticas preservadas
  for (const guard of [
    'match /pyrorig_proyectos/{proyectoId}',
    'match /edt_espacios/{spaceId}',
    'match /superapp_proyectos/{docId}',
    'match /wa11_stats/{docId}',
    'match /wa11_mercado/{docId}',
    'match /wa_tenants/{tenantId}',
  ]) {
    assert.ok(rules.includes(guard), `Falta regla critica: ${guard}`);
  }
});
