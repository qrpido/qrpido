import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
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
  ORIGINS_AUTH,
  esOrigenAutorizado,
  construirHeadersFirestore,
  evaluarAccesoGeo,
  decodificarDocumentoFirestore,
  serializarProyectoFirestore,
  deserializarProyectoFirestore,
  resolverConflictoProyecto,
  extraerMetricasWhatsApp,
} from '../../public/edt/v-edt-vivo-1/superapp-sync.mjs';
import {
  POLITICA_COMERCIAL,
  evaluarEstadoBilletera,
  construirPreimagenLibroContable,
  calcularHashSha256Hex,
} from '../../public/edt/v-edt-vivo-1/superapp-billetera.mjs';

import {
  EVENTOS_KATU,
  normalizarContextoNegocio,
  construirVariablesAgenteDesdeContexto,
} from '../../public/katu/katu-bus.mjs';
import {
  normalizarOperario,
  normalizarSede,
  generarPinOperarioSeguro,
} from '../../public/katu/katu-config.mjs';
import {
  normalizarProductoWms,
  aplicarMovimientoWms,
  calcularResumenWms,
  filtrarProductosWms,
  exportarKardexCsv,
} from '../../public/katu/katu-wms.mjs';

const require = createRequire(import.meta.url);
const backendPolicy = require('../../functions-whatsapp/src/limits/billeteraPolicy.js');

test('SA-05 Contratos HTML raiz (index.html + geo.html + edt.html), CSP y Service Workers intactos', () => {
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  const edtHtml = fs.readFileSync('public/edt.html', 'utf8');
  const geoHtml = fs.readFileSync('public/geo.html', 'utf8');
  const swEdt = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const shell = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');
  const fbJson = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));

  // 1. Raiz / (index.html) ahora es el Shell Dual GEO | KATU y /edt sigue 100% vivo
  assert.match(indexHtml, /GEOKATU · GEO \| KATU/);
  assert.match(indexHtml, /app\.mjs\?v=gk80r4/);
  assert.match(indexHtml, /superapp-shell\.css\?v=sa5/);
  assert.match(indexHtml, /superapp-shell\.mjs\?v=sa5/);
  assert.match(indexHtml, /frame-src 'self'/);
  assert.match(indexHtml, /form-action 'none'/);
  assert.match(indexHtml, /https:\/\/firestore\.googleapis\.com/);

  assert.match(edtHtml, /edt-vivo\.css\?v=gk80r4/);
  assert.match(edtHtml, /app\.mjs\?v=gk80r4/);
  assert.match(edtHtml, /superapp-shell\.css\?v=sa5/);
  assert.match(edtHtml, /superapp-shell\.mjs\?v=sa5/);

  // 2. Mapa preservado en /geo (public/geo.html)
  assert.ok(geoHtml.length > 10000, 'public/geo.html debe conservar el mapa vectorial completo');
  assert.equal(geoHtml.includes('superapp-shell.mjs'), false, 'public/geo.html no debe ser reemplazado por EDT');

  // 3. SW unificado v24 en raiz + SW /edt v4
  assert.match(swEdt, /edt-sovereign-gk80r4-sa5/);
  assert.match(swEdt, /superapp-billetera\.mjs\?v=sa5/);
  assert.match(swRoot, /geokatu-cache-v25-pwa-geokatu/);
  for (const asset of [
    '/geo.html',
    '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
    '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa5',
    '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa5',
    '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa5',
    '/geokatu-whatsapp-cmv.html',
    '/wa-cmv/embed-bridge.js',
  ]) {
    assert.ok(swRoot.includes(asset), `Falta en SW raiz v24: ${asset}`);
  }

  // 4. Shell Dual GEO | KATU, registro SW raiz, onAuthStateChanged, popstate y AppCheck
  assert.match(shell, /sa-dual-switch/);
  assert.match(shell, /suscribirSesionFirebase/);
  assert.match(shell, /navigator\.serviceWorker\.register\('\/sw\.js'/);
  assert.match(shell, /bar\.hidden\s*=\s*false/);
  assert.match(shell, /addEventListener\('popstate'/);
  assert.match(shell, /event\.origin\s*!==\s*window\.location\.origin/);

  // 5. firebase.json con COOP + Permissions-Policy en / e /index.html
  const headers = fbJson.hosting.headers || [];
  assert.ok(headers.some((h) => h.source === '/' && h.headers.some((x) => x.key === 'Cross-Origin-Opener-Policy')));
  assert.ok(headers.some((h) => h.source === '/index.html' && h.headers.some((x) => x.key === 'Permissions-Policy')));
});

test('SA-05 Reglas de diseno: cero CDN, cero <select>, cero dialogos nativos, cero emojis', () => {
  const files = [
    'public/edt/v-edt-vivo-1/superapp-tablas.mjs',
    'public/edt/v-edt-vivo-1/superapp-sync.mjs',
    'public/edt/v-edt-vivo-1/superapp-billetera.mjs',
    'public/edt/v-edt-vivo-1/superapp-shell.mjs',
    'public/edt/v-edt-vivo-1/superapp-shell.css',
    'public/wa-cmv/embed-bridge.js',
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
    assert.equal(/<form\b/i.test(txt), false, `Sin <form> en ${f}`);
  }
});

test('SA-05 Perfiles, mapa en /geo.html (sin recursion de /) y pool LRU <= 2 iframes', () => {
  const comercio = crearProyectoConfig({
    projectKey: 'Floristeria Sol',
    nombre: 'Floristeria Sol',
    perfil: 'comercio',
    comercioId: 'uid_sol',
  });
  assert.equal(comercio.projectKey, 'floristeria_sol');
  assert.ok(comercio.modulosActivos.includes('whatsapp'));
  assert.ok(comercio.modulosActivos.includes('pos'));

  const mapaMod = CATALOGO_MODULOS.find((m) => m.id === 'mapa');
  assert.equal(mapaMod.ruta, '/geo.html');
  assert.equal(construirUrlModulo('mapa', { spaceId: 'sp1' }), '/geo.html?embed=1&proyectoEdtId=sp1');

  const finca = cambiarPerfilProyecto({ ...comercio, tablas: [] }, 'finca', true);
  assert.equal(finca.perfil, 'finca');
  assert.ok(finca.modulosActivos.includes('topografia'));
  assert.equal(alternarModuloConfig(finca, 'edt').modulosActivos.includes('edt'), true);

  const p3 = gestionarPoolFrames(['whatsapp', 'pos'], 'wms', 2, 'whatsapp');
  assert.deepEqual(p3.mantener, ['whatsapp', 'wms']);
  assert.deepEqual(p3.desmontar, ['pos']);

  assert.equal(Object.keys(PERFILES_PROYECTO).length, 4);
});

test('SA-05 AppCheck headers, ORIGINS_AUTH ampliado y puerta GEO para verificados', () => {
  assert.ok(ORIGINS_AUTH.includes('https://www.geokatu.com'));
  assert.ok(ORIGINS_AUTH.includes('https://geokatu.com'));
  assert.ok(ORIGINS_AUTH.includes('https://geo-katu.web.app'));
  assert.ok(ORIGINS_AUTH.includes('https://geo-katu.firebaseapp.com'));
  assert.equal(esOrigenAutorizado('https://geo-katu.web.app'), true);
  assert.equal(esOrigenAutorizado('https://sitio-falso.example'), false);

  const hdrs = construirHeadersFirestore({ token: 'tok_id', appCheckToken: 'tok_ac', json: true });
  assert.equal(hdrs.Authorization, 'Bearer tok_id');
  assert.equal(hdrs['X-Firebase-AppCheck'], 'tok_ac');
  assert.equal(hdrs['Content-Type'], 'application/json');

  assert.equal(evaluarAccesoGeo({ directorio: null, admin: null }).autorizado, false);
  assert.equal(evaluarAccesoGeo({ directorio: { estado_moderacion: 'pendiente' } }).autorizado, false);
  assert.equal(evaluarAccesoGeo({ directorio: { kyc_verificado: true } }).autorizado, true);
  assert.equal(evaluarAccesoGeo({ admin: { rol: 'superadmin' } }).autorizado, true);
});

test('SA-05 Billetera prepago ($180k / 3M garantia / 60d devolucion / $50k recarga / 30d hibernacion) + Hash libro', async () => {
  assert.equal(POLITICA_COMERCIAL.instalacionCop, 180000);
  assert.equal(POLITICA_COMERCIAL.garantiaMeses, 3);
  assert.equal(POLITICA_COMERCIAL.devolucionDiasCalendario, 60);
  assert.equal(POLITICA_COMERCIAL.recargaEstandarCop, 50000);
  assert.equal(POLITICA_COMERCIAL.diasHibernacion, 30);

  const now = 1770000000000;
  const dia = 86400000;

  // 1. Garantia vigente
  const wGar = evaluarEstadoBilletera({ saldo_cop: 0, garantia_hasta_ms: now + 60 * dia, ultimo_mensaje_ms: now - 2 * dia }, now);
  assert.equal(wGar.estado, 'garantia');
  assert.equal(wGar.botPausado, false);

  // 2. En reposo (12 dias sin mensajes, saldo positivo -> sigue activo)
  const wRep = evaluarEstadoBilletera({ saldo_cop: 50000, ultimo_mensaje_ms: now - 12 * dia }, now);
  assert.equal(wRep.estado, 'reposo');
  assert.equal(wRep.botPausado, false);

  // 3. Hibernado a 30 dias sin actividad -> bot pausado, saldo intacto y reactivable
  const wHib = evaluarEstadoBilletera({ saldo_cop: 38500, ultimo_mensaje_ms: now - 31 * dia }, now);
  assert.equal(wHib.estado, 'hibernado_30d');
  assert.equal(wHib.botPausado, true);
  assert.equal(wHib.saldoCop, 38500);
  assert.equal(wHib.puedeReactivar, true);
  assert.equal(wHib.puedeSolicitarDevolucion, true);

  // Paridad exacta con backend functions-whatsapp/src/limits/billeteraPolicy.js
  const bkHib = backendPolicy.evaluarInactividadYBudget({ saldo_cop: 38500, ultimo_mensaje_ms: now - 31 * dia }, now);
  assert.equal(bkHib.permitirBot, false);
  assert.equal(bkHib.motivo, 'hibernado_30d');
  assert.equal(bkHib.saldoProtegidoCop, 38500);

  const bkOk = backendPolicy.evaluarInactividadYBudget({ saldo_cop: 50000, ultimo_mensaje_ms: now - 5 * dia }, now);
  assert.equal(bkOk.permitirBot, true);

  // 4. Preimagen canonica y SHA-256 sin PII para memo blockchain
  const pre = construirPreimagenLibroContable({
    uidHash: 'u99_hash',
    tipo: 'recarga',
    montoCop: 50000,
    saldoResultanteCop: 50000,
    tsMs: now,
    hashPrevio: 'GENESIS',
  });
  assert.match(pre, /^GK-LEDGER-V1\|u99_hash\|recarga\|50000\|50000\|/);
  const hex = await calcularHashSha256Hex(pre);
  assert.equal(hex.length, 64);
});

test('SA-05 Motor de Tablas, Sync Firestore, Analytics WA 0 PII, TTL y Reglas Blindadas', () => {
  const cfg = crearProyectoConfig({ projectKey: 'Clinica Pinares', perfil: 'servicios' });
  const res = calcularResumenTabla(cfg.tablas[0]);
  assert.equal(res.totalFilas, 2);
  assert.match(exportarTablaCsv(cfg.tablas[0]), /Valoracion inicial/);
  assert.equal(validarImportacionTablas(JSON.stringify({ tablas: cfg.tablas })).length, 1);

  const fsDoc = serializarProyectoFirestore(cfg, 'uid_1');
  const restored = deserializarProyectoFirestore(decodificarDocumentoFirestore(fsDoc), 'clinica_pinares');
  assert.equal(restored.perfil, 'servicios');
  assert.equal(resolverConflictoProyecto({ ...cfg, actualizadoEnMs: 100 }, { ...restored, actualizadoEnMs: 200 }).ganador, 'nube');

  const m80 = extraerMetricasWhatsApp({
    mes: '2026-12',
    stats: { cierres: { '@Pedido': 10, '@Confirma': 20 } },
    telemetria: { conversaciones_24h: 410 },
    tenant: { activo: true, estado_activacion: 'activo', limites: { conversaciones_24h_mes: 500 } },
  });
  assert.equal(m80.nivelAlerta, 'alerta80');
  assert.equal(m80.totalLogros, 30);

  const rules = fs.readFileSync('firestore.rules', 'utf8');
  const ttlSh = fs.readFileSync('docs/gwa11/ttl.sh', 'utf8');
  for (const guard of [
    'match /pyrorig_proyectos/{proyectoId}',
    'match /superapp_proyectos/{docId}',
    'match /Billeteras_IA/{uid}',
    'match /Movimientos_IA/{movId}',
    'match /wa11_stats/{docId}',
  ]) {
    assert.ok(rules.includes(guard), `Regla faltante: ${guard}`);
  }
  for (const col of ['wa11_text', 'wa11_chats', 'wa11_receipts', 'wa_eventos_dedupe', 'wa_telemetria_uso', 'wa11_signup']) {
    assert.ok(ttlSh.includes(col), `TTL faltante: ${col}`);
  }
});

test('SA-05 Nucleo limpio KATU: Identidad /, Bus, Config/Branding, WMS Produccion y reglas estrictas', () => {
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  const wmsHtml = fs.readFileSync('public/wms.html', 'utf8');
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');

  // 1. Identidad limpia en / (sin EDT Studio en portada)
  assert.match(indexHtml, /Tu negocio 24\/7 en un solo lugar\./);
  assert.equal(indexHtml.includes('<strong>EDT Studio</strong>'), false, 'Portada / ya no debe decir EDT Studio');

  // 2. Catalogo unificado: config nativo (reemplaza oficina.html) y wms -> /wms.html
  const cfgMod = CATALOGO_MODULOS.find((m) => m.id === 'config');
  const wmsMod = CATALOGO_MODULOS.find((m) => m.id === 'wms');
  assert.equal(cfgMod.tipo, 'nativo');
  assert.equal(wmsMod.ruta, '/wms.html');
  assert.equal(CATALOGO_MODULOS.some((m) => m.ruta === '/oficina.html'), false);
  assert.equal(CATALOGO_MODULOS.some((m) => m.ruta === '/stock.html'), false);

  // 3. Precache v25 incluye /wms.html y /katu/*
  for (const asset of [
    '/wms.html',
    '/katu/katu-bus.mjs?v=sa5',
    '/katu/katu-embed.js?v=sa5',
    '/katu/katu-config.mjs?v=sa5',
    '/katu/katu-wms.mjs?v=sa5',
    '/katu/katu-wms-ui.mjs?v=sa5',
    '/katu/katu-wms.css?v=sa5',
  ]) {
    assert.ok(swRoot.includes(asset), `Falta en SW v25: ${asset}`);
  }

  // 4. Cero CDN, cero <select>, cero dialogos nativos, cero emojis en toda la carpeta nueva public/katu y public/wms.html
  const nuevos = [
    'public/wms.html',
    'public/katu/katu-bus.mjs',
    'public/katu/katu-embed.js',
    'public/katu/katu-config.mjs',
    'public/katu/katu-wms.mjs',
    'public/katu/katu-wms-ui.mjs',
    'public/katu/katu-wms.css',
  ];
  const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const dialogRx = /\b(alert|confirm|prompt)\s*\(/;
  const cdnRx = /https?:\/\/(cdn|unpkg|jsdelivr|cdnjs|checkout\.wompi)/i;
  for (const f of nuevos) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRx.test(txt), false, `Sin emojis en ${f}`);
    assert.equal(dialogRx.test(txt), false, `Sin dialogos nativos en ${f}`);
    assert.equal(cdnRx.test(txt), false, `Sin CDN en ${f}`);
    assert.equal(/<select\b/i.test(txt), false, `Sin <select> en ${f}`);
  }
  assert.match(wmsHtml, /katu-embed\.js\?v=sa5/);
  assert.match(wmsHtml, /katu-wms-ui\.mjs\?v=sa5/);

  // 5. Bus de identidad -> variables_negocio para Agente WhatsApp
  const ctx = normalizarContextoNegocio({
    nombre: 'Clinica Sonrisa Pinares',
    nicho: 'Clinica / Salud',
    whatsapp: '+57 310-555-1234',
    horario24h: false,
    horaInicio: '08:00',
    horaFin: '18:30',
  });
  assert.equal(ctx.whatsapp, '573105551234');
  const vars = construirVariablesAgenteDesdeContexto(ctx);
  assert.equal(vars.nombre_negocio, 'Clinica Sonrisa Pinares');
  assert.match(vars.horario_atencion, /08:00 a 18:30/);
  assert.ok(EVENTOS_KATU.STOCK_MOVIDO);

  // 6. Configuracion: operarios y sedes
  const op = normalizarOperario({ nombre: 'Camila', rol: 'bodega', pin: generarPinOperarioSeguro() });
  assert.equal(op.rol, 'bodega');
  assert.match(op.pin, /^\d{4}$/);
  const sede = normalizarSede({ nombre: 'Bodega Cuba', tipo: 'bodega' });
  assert.equal(sede.tipo, 'bodega');

  // 7. Motor WMS: entradas, traslados Bodega <-> Piso, salidas, alertas y Kardex CSV
  let prod = normalizarProductoWms({
    sku: 'caf 01',
    nombre: 'Cafe Origen 500g',
    precio: 24000,
    stockPiso: 2,
    stockBodega: 10,
    minimo: 5,
  });
  assert.equal(prod.sku, 'CAF-01');
  assert.equal(prod.stockTotal, 12);

  const mv1 = aplicarMovimientoWms(prod, { tipo: 'traslado_a_piso', cantidad: 4 });
  assert.equal(mv1.producto.stockPiso, 6);
  assert.equal(mv1.producto.stockBodega, 6);
  assert.equal(mv1.movimiento.saldoTotal, 12);

  const mv2 = aplicarMovimientoWms(mv1.producto, { tipo: 'salida', zona: 'piso', cantidad: 3, causa: 'venta' });
  assert.equal(mv2.producto.stockPiso, 3);
  assert.equal(mv2.producto.stockTotal, 9);

  assert.throws(
    () => aplicarMovimientoWms(mv2.producto, { tipo: 'salida', zona: 'piso', cantidad: 99 }),
    /STOCK_INSUFICIENTE_PISO/,
  );

  const resumen = calcularResumenWms([mv2.producto]);
  assert.equal(resumen.totalSkus, 1);
  assert.equal(resumen.totalPiso, 3);
  assert.equal(resumen.totalBodega, 6);
  assert.equal(filtrarProductosWms([mv2.producto], { busqueda: 'caf-01' }).length, 1);
  assert.match(exportarKardexCsv([mv1.movimiento, mv2.movimiento]), /CAF-01/);
});
