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
  resolverSedeActivaTrasBorrado,
  aplicarCambioBorradorIdentidad,
  MIN_MS_CONFIRMAR_BORRADO,
} from '../../public/katu/katu-config.mjs';
import {
  normalizarProductoWms,
  aplicarMovimientoWms,
  calcularResumenWms,
  filtrarProductosWms,
  exportarKardexCsv,
} from '../../public/katu/katu-wms.mjs';

import {
  CAMPOS_SEGUROS_DIRECTORIO,
  WA_PERFIL_STORAGE_KEY,
  construirUrlPatchConMask,
  serializarContextoADirectorio,
  deserializarDirectorioAContexto,
  aplicarContextoAPerfilWhatsApp,
  encolarOperacionWms,
  cargarColaWmsLocal,
  fusionarInventariosWms,
  sincronizarConfigNube,
  drenarColaWmsNube,
} from '../../public/katu/katu-nube.mjs';

import {
  AGENTES_EXTERNOS,
  BLUEPRINTS_PROYECTO,
  obtenerBlueprint,
  crearEstadoOnboarding,
  marcarMisionOnboarding,
  calcularProgresoOnboarding,
  construirPromptParaAgenteExterno,
  construirTablaInicialPorBlueprint,
  generarGuiaKatuDeterminista,
  obtenerClaveOnboarding,
  cargarEstadoOnboarding,
  guardarEstadoOnboarding,
  validarPasoOnboarding,
  clasificarArchivoEntrenamiento,
  generarBancoRespuestasDesdeEncuesta,
  calcularProgresoRevisionWa,
  simularRespuestaGemeloDigital,
  validarUrlCatalogoWeb,
  esTextoRealMinimo,
  construirPayloadEstructuradoCmv,
} from '../../public/katu/katu-blueprints.mjs';
import {
  responderKatuCmv,
  BASE_CONOCIMIENTO_KATU,
} from '../../public/katu/katu-cmv-brain.mjs';

const require = createRequire(import.meta.url);
const backendPolicy = require('../../functions-whatsapp/src/limits/billeteraPolicy.js');

test('SA-12 Contratos HTML raiz (index.html + geo.html + edt.html), CSP y Service Workers intactos', () => {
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
  assert.match(indexHtml, /superapp-shell\.css\?v=sa12/);
  assert.match(indexHtml, /superapp-shell\.mjs\?v=sa12/);
  assert.match(indexHtml, /frame-src 'self'/);
  assert.match(indexHtml, /form-action 'none'/);
  assert.match(indexHtml, /https:\/\/firestore\.googleapis\.com/);

  assert.match(edtHtml, /edt-vivo\.css\?v=gk80r4/);
  assert.match(edtHtml, /app\.mjs\?v=gk80r4/);
  assert.match(edtHtml, /superapp-shell\.css\?v=sa12/);
  assert.match(edtHtml, /superapp-shell\.mjs\?v=sa12/);

  // 2. Mapa preservado en /geo (public/geo.html)
  assert.ok(geoHtml.length > 10000, 'public/geo.html debe conservar el mapa vectorial completo');
  assert.equal(geoHtml.includes('superapp-shell.mjs'), false, 'public/geo.html no debe ser reemplazado por EDT');

  // 3. SW unificado v24 en raiz + SW /edt v4
  assert.match(swEdt, /edt-sovereign-gk80r4-sa12/);
  assert.match(swEdt, /superapp-billetera\.mjs\?v=sa12/);
  assert.match(swRoot, /geokatu-cache-v31-pwa-geokatu/);
  for (const asset of [
    '/geo',
    '/edt/v-edt-vivo-1/app.mjs?v=gk80r4',
    '/edt/v-edt-vivo-1/superapp-shell.mjs?v=sa12',
    '/edt/v-edt-vivo-1/superapp-sync.mjs?v=sa12',
    '/edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa12',
    '/geokatu-whatsapp-cmv',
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

test('SA-12 Reglas de diseno: cero CDN, cero <select>, cero dialogos nativos, cero emojis', () => {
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

test('SA-12 Perfiles, mapa en /geo.html (sin recursion de /) y pool LRU <= 2 iframes', () => {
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
  assert.equal(mapaMod.ruta, '/geo');
  assert.equal(construirUrlModulo('mapa', { spaceId: 'sp1' }), '/geo?embed=1&proyectoEdtId=sp1');

  const finca = cambiarPerfilProyecto({ ...comercio, tablas: [] }, 'finca', true);
  assert.equal(finca.perfil, 'finca');
  assert.ok(finca.modulosActivos.includes('topografia'));
  assert.equal(alternarModuloConfig(finca, 'edt').modulosActivos.includes('edt'), true);

  const p3 = gestionarPoolFrames(['whatsapp', 'pos'], 'wms', 2, 'whatsapp');
  assert.deepEqual(p3.mantener, ['whatsapp', 'wms']);
  assert.deepEqual(p3.desmontar, ['pos']);

  assert.equal(Object.keys(PERFILES_PROYECTO).length, 4);
});

test('SA-12 AppCheck headers, ORIGINS_AUTH ampliado y puerta GEO para verificados', () => {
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

test('SA-12 Billetera prepago ($180k / 3M garantia / 60d devolucion / $50k recarga / 30d hibernacion) + Hash libro', async () => {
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

test('SA-12 Motor de Tablas, Sync Firestore, Analytics WA 0 PII, TTL y Reglas Blindadas', () => {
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

test('SA-12 Nucleo limpio KATU: Identidad /, Bus, Config/Branding, WMS Produccion y reglas estrictas', () => {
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
  assert.equal(wmsMod.ruta, '/wms');
  assert.equal(CATALOGO_MODULOS.some((m) => m.ruta === '/oficina.html'), false);
  assert.equal(CATALOGO_MODULOS.some((m) => m.ruta === '/stock.html'), false);

  // 3. Precache v25 incluye /wms.html y /katu/*
  for (const asset of [
    '/wms',
    '/katu/katu-bus.mjs?v=sa12',
    '/katu/katu-embed.js?v=sa12',
    '/katu/katu-config.mjs?v=sa12',
    '/katu/katu-wms.mjs?v=sa12',
    '/katu/katu-wms-ui.mjs?v=sa12',
    '/katu/katu-wms.css?v=sa12',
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
  assert.match(wmsHtml, /katu-embed\.js\?v=sa12/);
  assert.match(wmsHtml, /katu-wms-ui\.mjs\?v=sa12/);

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

test('SA-12 Sync Firestore (updateMask seguro, AppCheck, Outbox WMS, perfil WA) y saneamiento de SW/enlaces', async () => {
  // 1. updateMask estricto en Directorio/{uid}: NUNCA incluye kyc_verificado ni premium
  const urlMask = construirUrlPatchConMask('Directorio/u1', CAMPOS_SEGUROS_DIRECTORIO);
  assert.match(urlMask, /updateMask\.fieldPaths=nombre/);
  assert.equal(urlMask.includes('kyc_verificado'), false);
  assert.equal(urlMask.includes('premium'), false);
  assert.equal(urlMask.includes('estado_moderacion'), false);

  const fsPayload = serializarContextoADirectorio({
    nombre: 'Ferreteria Pereira',
    nicho: 'Ferreteria / Repuestos',
    whatsapp: '573101112233',
  });
  const back = deserializarDirectorioAContexto({
    nombre: fsPayload.fields.nombre.stringValue,
    nicho: fsPayload.fields.nicho.stringValue,
    whatsapp: fsPayload.fields.whatsapp.stringValue,
    actualizado_katu_ms: Number(fsPayload.fields.actualizado_katu_ms.integerValue),
  });
  assert.equal(back.nombre, 'Ferreteria Pereira');

  // 2. Empujar contexto al perfil local del Agente WhatsApp sin borrar respuestas existentes
  const memMap = new Map();
  const mockStorage = {
    getItem: (k) => (memMap.has(k) ? memMap.get(k) : null),
    setItem: (k, v) => memMap.set(k, String(v)),
  };
  mockStorage.setItem(WA_PERFIL_STORAGE_KEY, JSON.stringify({ respuestas: [{ id: 'r1', texto: 'Hola' }] }));
  const waRes = aplicarContextoAPerfilWhatsApp({ nombre: 'Cafe Pinares', whatsapp: '573001112233' }, mockStorage);
  assert.equal(waRes.ok, true);
  const waSaved = JSON.parse(mockStorage.getItem(WA_PERFIL_STORAGE_KEY));
  assert.equal(waSaved.respuestas.length, 1);
  assert.equal(waSaved.variables_negocio.nombre_negocio, 'Cafe Pinares');

  // 3. Mock fetch: sincronizarConfigNube y drenarColaWmsNube envian Authorization + X-Firebase-AppCheck
  const calls = [];
  const mockFetch = async (url, opts) => {
    calls.push({ url, method: opts.method, headers: opts.headers });
    return { ok: true, status: 200, json: async () => ({}) };
  };
  const sesion = { uid: 'uid_comercio', token: 'tok_id', appCheckToken: 'tok_appcheck' };

  const cfgSync = await sincronizarConfigNube(
    {
      ctx: { nombre: 'Cafe Pinares' },
      equipo: [{ id: 'op1', nombre: 'Luis', rol: 'cajero', pin: '1234' }],
      sedes: [{ id: 's1', nombre: 'Centro', tipo: 'piso_venta' }],
    },
    { sesionOverride: sesion, fetchImpl: mockFetch },
  );
  assert.equal(cfgSync.ok, true);
  assert.ok(calls.some((c) => c.url.includes('Directorio/uid_comercio?updateMask.fieldPaths=')));
  assert.ok(calls.every((c) => c.headers['X-Firebase-AppCheck'] === 'tok_appcheck'));

  // 4. Outbox WMS: encolar producto + kardex y drenar
  const prod = normalizarProductoWms({ id: 'p1', sku: 'CAF-1', nombre: 'Cafe', stockPiso: 4, stockBodega: 10 });
  encolarOperacionWms({ tipo: 'producto_upsert', id: 'p1', payload: prod }, mockStorage);
  encolarOperacionWms({ tipo: 'kardex_create', id: 'k1', payload: { id: 'k1', sku: 'CAF-1', cantidad: 2 } }, mockStorage);
  assert.equal(cargarColaWmsLocal(mockStorage).length, 2);

  const drained = await drenarColaWmsNube({ sesionOverride: sesion, fetchImpl: mockFetch, storage: mockStorage });
  assert.equal(drained.ok, true);
  assert.equal(drained.procesadas, 2);
  assert.equal(cargarColaWmsLocal(mockStorage).length, 0);

  // Fusion conserva cambios locales sucios o mas recientes
  const merged = fusionarInventariosWms(
    [normalizarProductoWms({ id: 'p1', nombre: 'Local Nuevo', actualizadoEnMs: 500 })],
    [normalizarProductoWms({ id: 'p1', nombre: 'Remoto Viejo', actualizadoEnMs: 200 })],
    [],
  );
  assert.equal(merged[0].nombre, 'Local Nuevo');

  // 5. SW v26 sin rutas muertas de legados + katu-embed.js en pos, negocio, agenda, geo
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  assert.ok(swRoot.includes('/katu/katu-nube.mjs?v=sa12'));
  for (const dead of ["'/oficina.html'", "'/stock.html'", "'/inventario.html'", "'/mapatienda.html'", "'/terminal.html'"]) {
    assert.equal(swRoot.includes(dead), false, `Ruta muerta aun en sw.js: ${dead}`);
  }
  for (const page of ['public/pos.html', 'public/negocio.html', 'public/agenda.html', 'public/geo.html', 'public/wms.html']) {
    const html = fs.readFileSync(page, 'utf8');
    assert.ok(html.includes('/katu/katu-embed.js?v=sa12'), `Falta katu-embed.js en ${page}`);
  }

  // 6. Cero CDN / emojis / dialogos / <select> en katu-nube.mjs
  const nubeTxt = fs.readFileSync('public/katu/katu-nube.mjs', 'utf8');
  assert.equal(/\b(alert|confirm|prompt)\s*\(/.test(nubeTxt), false);
  assert.equal(/<select\b/i.test(nubeTxt), false);
});

test('SA-12 Cierre total auditoria INI: cleanUrls SW v27 (0 .html + unwrap 301), borrador identidad, doble toque, sede huerfana, popstate y CSP /wms', () => {
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const swEdt = fs.readFileSync('public/edt/sw-edt.js', 'utf8');
  const shell = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');
  const shellCss = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.css', 'utf8');
  const wmsHtml = fs.readFileSync('public/wms.html', 'utf8');
  const agendaHtml = fs.readFileSync('public/agenda.html', 'utf8');
  const offlineHtml = fs.readFileSync('public/offline.html', 'utf8');
  const fbJson = JSON.parse(fs.readFileSync('firebase.json', 'utf8'));

  // 1. P0: Ninguna ruta .html en precache de /sw.js ni en CATALOGO_MODULOS, y unwrap 301 presente en ambos SW
  assert.match(swRoot, /clonarSinRedireccion/);
  assert.match(swRoot, /normalizarRutaCleanUrl/);
  assert.match(swEdt, /clonarSinRedireccion/);
  const arrMatch = swRoot.match(/const urlsToCache = \[([\s\S]*?)\];/);
  assert.ok(arrMatch, 'urlsToCache debe existir en public/sw.js');
  assert.equal(/\.html['"]/i.test(arrMatch[1]), false, 'urlsToCache NO debe contener rutas .html');
  for (const mod of CATALOGO_MODULOS) {
    assert.equal(/\.html$/i.test(mod.ruta), false, `Modulo ${mod.id} no debe usar .html: ${mod.ruta}`);
  }

  // 2. P1: Preservar texto tecleado al tocar chips 24h / nicho / tema
  const draft1 = { nombre: 'TEST_INI_Cafe', whatsapp: '573001112233', direccion: 'Cra 14 #12-40', horario24h: false, nicho: 'Tienda / Minimercado', tema: 'carbon' };
  const draft2 = aplicarCambioBorradorIdentidad(draft1, { horario24h: true });
  const draft3 = aplicarCambioBorradorIdentidad(draft2, { nicho: 'Restaurante / Cafe', tema: 'ambar' });
  assert.equal(draft3.nombre, 'TEST_INI_Cafe');
  assert.equal(draft3.whatsapp, '573001112233');
  assert.equal(draft3.direccion, 'Cra 14 #12-40');
  assert.equal(draft3.horario24h, true);
  assert.equal(draft3.nicho, 'Restaurante / Cafe');

  // 3. P1: Doble toque seguro con cooldown minimo y boton Cancelar en katu-config.mjs
  assert.ok(MIN_MS_CONFIRMAR_BORRADO >= 200);
  const cfgTxt = fs.readFileSync('public/katu/katu-config.mjs', 'utf8');
  assert.match(cfgTxt, /confirmDelOpTs/);
  assert.match(cfgTxt, /href = '\/oficinaempleado'/);
  assert.match(cfgTxt, /href = '\/kyc'/);
  assert.match(cfgTxt, /href = '\/pasarelas'/);

  // 4. P1: popstate cierra drawer y sub-ventanas sin restriccion < 1024 + marca KATU blindada en /
  assert.equal(shell.includes('if (state.drawerOpen && window.innerWidth < 1024)'), false);
  assert.match(shell, /blindarMarcaCabeceraKatu/);
  assert.match(shell, /etiquetaRaizActiva/);
  assert.equal(shell.includes("href = '/kyc.html'"), false);

  // 5. P2: Sede eliminada no deja referencia huerfana
  const reasig = resolverSedeActivaTrasBorrado(
    { nombre: 'Cafe', sedeActivaId: 'sede_del', sedeActivaNombre: 'TEST_INI_Bodega' },
    [{ id: 'principal', nombre: 'Sede Principal', tipo: 'piso_venta' }],
  );
  assert.equal(reasig.cambiado, true);
  assert.equal(reasig.contexto.sedeActivaId, 'principal');
  assert.equal(reasig.contexto.sedeActivaNombre, 'Sede Principal');

  // 6. P2: Meta CSP en wms.html, headers /wms en firebase.json, 0 marca QRpido/emoji en agenda y offline, filtro installations/app-offline
  assert.match(wmsHtml, /http-equiv="Content-Security-Policy"/);
  assert.ok((fbJson.hosting.headers || []).some((h) => h.source === '/wms'));
  assert.equal(/QRpido/i.test(agendaHtml), false, 'agenda.html sin marca QRpido');
  assert.equal(/QRpido/i.test(offlineHtml), false, 'offline.html sin marca QRpido');
  assert.equal(offlineHtml.includes('📡'), false, 'offline.html sin emoji');
  const embedTxt = fs.readFileSync('public/katu/katu-embed.js', 'utf8');
  assert.match(embedTxt, /installations\/app-offline/);

  // 7. P3: Boton Quitar no se parte en 2 lineas
  assert.match(shellCss, /\.sa-del-btn\{[^}]*white-space:nowrap/);
});

test('SA-12 Embudo Zero-Scroll (6 rutas), Prompts Agentes IA, Ciclo Prueba->Pago->Hub, KATU Determinista y cierre P2', () => {
  // 1. Exactamente 6 rutas de proyecto con honestidad comercial en Finanzas y estrella en WhatsApp
  assert.equal(BLUEPRINTS_PROYECTO.length, 6);
  const waBp = obtenerBlueprint('whatsapp');
  const finBp = obtenerBlueprint('finanzas');
  const aniBp = obtenerBlueprint('animacion');
  assert.equal(waBp.destacado, true);
  assert.equal(waBp.moduloPrueba, 'whatsapp');
  assert.match(finBp.promesa, /contador/i);
  assert.match(finBp.beneficios.join(' '), /no sustituye asesoria tributaria/i);
  assert.equal(aniBp.moduloPrueba, 'pyrorig');
  assert.ok(CATALOGO_MODULOS.some((m) => m.id === 'hub' && m.tipo === 'nativo'));
  assert.ok(CATALOGO_MODULOS.some((m) => m.id === 'pyrorig' && m.ruta === '/pyrorig'));

  // 2. Progreso determinista de misiones hasta el pago (20% -> 80% -> 100%)
  let st = crearEstadoOnboarding({
    blueprintId: 'whatsapp',
    usuarioNombre: 'Samir',
    usuarioCiudad: 'Pereira',
    proyectoNombre: 'Cafe Pinares',
    proyectoCategoria: 'Restaurante / Cafe',
    proyectoDetalle: 'Cafe de origen y domicilios',
    agenteExternoId: 'gemini',
  });
  st = marcarMisionOnboarding(st, 'elegir_ruta');
  assert.equal(calcularProgresoOnboarding(st).porcentaje, 20);
  st = marcarMisionOnboarding(st, 'cuenta_perfil');
  st = marcarMisionOnboarding(st, 'entorno_listo');
  st = marcarMisionOnboarding(st, 'prueba_producto');
  assert.equal(calcularProgresoOnboarding(st).porcentaje, 80);
  assert.equal(calcularProgresoOnboarding(st).siguiente.id, 'activar_plan');

  // 3. Prompt personalizado para agentes externos + URLs validas de redireccion
  assert.equal(AGENTES_EXTERNOS.length, 4);
  const prompt = construirPromptParaAgenteExterno(st);
  assert.match(prompt, /Gemini/);
  assert.match(prompt, /Cafe Pinares/);
  assert.match(prompt, /Pereira/);
  assert.match(prompt, /@Pedido/);

  // 4. Plantilla financiera y guia KATU determinista ($0 costo) antes y despues del pago
  const tblFin = construirTablaInicialPorBlueprint('finanzas');
  assert.ok(tblFin && tblFin.columnas.length === 4);
  const guiaAntes = generarGuiaKatuDeterminista({ onboarding: st });
  assert.equal(guiaAntes.porcentaje, 80);
  assert.equal(guiaAntes.accionesRapidas[0].accion, 'abrir_pago');

  st = marcarMisionOnboarding(st, 'activar_plan');
  const guiaDespues = generarGuiaKatuDeterminista({ onboarding: st });
  assert.equal(guiaDespues.porcentaje, 100);
  assert.equal(guiaDespues.accionesRapidas[0].modulo, 'whatsapp');

  // 5. Reglas estrictas (0 emojis, 0 select, 0 alert/confirm/prompt, 0 CDN, 0 <form>) en archivos nuevos SA-12
  const emojiRx = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
  const dialogRx = /\b(alert|confirm|prompt)\s*\(/;
  const cdnRx = /https?:\/\/(cdn|unpkg|jsdelivr|cdnjs|checkout\.wompi)/i;
  for (const f of ['public/katu/katu-blueprints.mjs', 'public/katu/katu-onboarding.mjs', 'public/katu/katu-onboarding.css']) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.equal(emojiRx.test(txt), false, `Sin emojis en ${f}`);
    assert.equal(dialogRx.test(txt), false, `Sin dialogos en ${f}`);
    assert.equal(cdnRx.test(txt), false, `Sin CDN en ${f}`);
    assert.equal(/<select\b/i.test(txt), false, `Sin <select> en ${f}`);
    assert.equal(/<form\b/i.test(txt), false, `Sin <form> en ${f}`);
  }

  // 6. Cierre P2 de Ronda 2 + Zero-Scroll CSS en index.html + SW v28 + toast WMS embebido
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  const edtHtml = fs.readFileSync('public/edt.html', 'utf8');
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const fbCfg = fs.readFileSync('public/firebase-config.js', 'utf8');
  const agendaHtml = fs.readFileSync('public/agenda.html', 'utf8');
  const wmsCss = fs.readFileSync('public/katu/katu-wms.css', 'utf8');

  assert.match(indexHtml, /katu-onboarding\.css\?v=sa12/);
  assert.equal(edtHtml.includes('katu-onboarding.css'), false, '/edt no debe cargar el embudo comercial');
  assert.ok(swRoot.includes('/katu/katu-blueprints.mjs?v=sa12'));
  assert.ok(swRoot.includes('/katu/katu-onboarding.mjs?v=sa12'));
  assert.ok(swRoot.includes('/katu/katu-onboarding.css?v=sa12'));
  assert.equal(fbCfg.includes('firebase-analytics.js'), false, 'firebase-config.js sin firebase-analytics.js');
  assert.equal(/qrpido/i.test(agendaHtml), false, 'agenda.html sin QRPIDO');
  assert.match(wmsCss, /html\[data-sa-embed="1"\] \.wms-toast\{top:54px;bottom:auto\}/);
});

test('SA-12 Rediseño UX KATU: aislamiento onboarding por UID, herramientas estrictas por ruta, motor CMV proactivo ($0), login rapido y cero scroll', () => {
  const mem = new Map();
  const mockStore = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };
  guardarEstadoOnboarding({ completado: true, blueprintId: 'whatsapp' }, mockStore, 'uid_admin');
  const nuevaCuenta = cargarEstadoOnboarding(mockStore, 'uid_nueva_cuenta');
  assert.equal(nuevaCuenta.completado, false);
  assert.equal(nuevaCuenta.omitido, false);
  assert.equal(nuevaCuenta.blueprintId, '');
  assert.notEqual(obtenerClaveOnboarding('uid_admin'), obtenerClaveOnboarding('uid_nueva_cuenta'));

  const waBp = obtenerBlueprint('whatsapp');
  assert.equal(waBp.modulos.includes('pyrorig'), false, 'WhatsApp no debe mostrar PYRORIG');
  assert.equal(waBp.modulos.includes('pos'), false, 'WhatsApp no debe mostrar POS por defecto');
  assert.equal(waBp.modulos.includes('wms'), false, 'WhatsApp no debe mostrar WMS por defecto');

  assert.ok(BASE_CONOCIMIENTO_KATU.length >= 10);
  const rHola0 = responderKatuCmv('Hola catu', { nombre: 'Samir', tieneProyectos: false });
  assert.equal(rHola0.fuente, 'cmv_local_0usd');
  assert.match(rHola0.respuesta, /proyecto/i);
  assert.equal(rHola0.acciones[0].accion, 'abrir_onboarding');

  const rPrecio = responderKatuCmv('Cuanto vale la garantia y recarga?', { nombre: 'Samir', tieneProyectos: false });
  assert.match(rPrecio.respuesta, /180\.000/);
  assert.match(rPrecio.respuesta, /60 dias/i);

  const rFin = responderKatuCmv('quiero declarar renta con mi contador', { nombre: 'Samir', tieneProyectos: false });
  assert.match(rFin.respuesta, /contador/i);
  assert.match(rFin.respuesta, /no sustituye asesoria tributaria/i);

  const cmvTxt = fs.readFileSync('public/katu/katu-cmv-brain.mjs', 'utf8');
  assert.equal(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(cmvTxt), false);
  assert.equal(/\b(alert|confirm|prompt)\s*\(/.test(cmvTxt), false);
  assert.equal(/<select\b|<form\b/i.test(cmvTxt), false);

  const shell = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');
  const shellCss = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.css', 'utf8');
  const onbTxt = fs.readFileSync('public/katu/katu-onboarding.mjs', 'utf8');
  const indexHtml = fs.readFileSync('public/index.html', 'utf8');
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const waApp = fs.readFileSync('public/wa-cmv/app.js', 'utf8');

  assert.match(shell, /renderSidebarUsuarioRaiz/);
  assert.match(shell, /renderHerramientasVista/);
  assert.match(shell, /abrirModalKatuCmv/);
  assert.match(shell, /precalentarAuthFirebase/);
  assert.match(shell, /iniciarSesionGoogleRapido/);
  assert.match(shellCss, /\.sa-app-rail\{/);
  assert.match(shellCss, /\.sa-katu-sheet\{/);
  assert.equal(onbTxt.includes('directo a probar ${bp.etiquetaPrueba}'), false, 'Typo P3 eliminado');
  assert.match(indexHtml, /https:\/\/accounts\.google\.com/);
  assert.ok(swRoot.includes('/katu/katu-cmv-brain.mjs?v=sa12'));
  assert.match(waApp, /SA-1[012]: hidratar contexto KATU/);
});

test('SA-12 Disena tu Agente WhatsApp (validacion estricta, archivos sin video, Tinder 100%, gemelo /reiniciar, panel Zero-Scroll e indice GEO)', () => {
  // 1. Validacion estricta impide pasar sin datos reales (ciudad libre + actividad libre + WhatsApp obligatorio)
  assert.equal(
    validarPasoOnboarding('wa_negocio', {
      blueprintId: 'whatsapp',
      proyectoNombre: 'Guarderia Huellas',
      proyectoDireccion: '',
      proyectoCategoria: 'Mascotas',
      proyectoWhatsapp: '5215512345678',
    }).ok,
    false,
    'Direccion vacia debe bloquear avance',
  );
  assert.equal(
    validarPasoOnboarding('wa_negocio', {
      blueprintId: 'whatsapp',
      proyectoNombre: 'Guarderia Huellas',
      proyectoDireccion: 'Cra 14 #12-40 Pereira',
      proyectoCategoria: 'Guarderia de mascotas',
      proyectoWhatsapp: '5215512345678',
    }).ok,
    true,
  );

  // 2. Clasificador de archivos: acepta PDF, capturas y audios; rechaza videos
  assert.equal(clasificarArchivoEntrenamiento({ name: 'catalogo.pdf', type: 'application/pdf', size: 20480 }).valido, true);
  assert.equal(clasificarArchivoEntrenamiento({ name: 'chat.png', type: 'image/png', size: 40960 }).tipo, 'imagen');
  assert.equal(clasificarArchivoEntrenamiento({ name: 'explicacion.m4a', type: 'audio/mp4', size: 80000 }).tipo, 'audio');
  assert.equal(clasificarArchivoEntrenamiento({ name: 'promo.mp4', type: 'video/mp4', size: 900000 }).valido, false);

  // 3. Generacion de respuestas, progreso Tinder 100% y Gemelo Digital con /reiniciar
  const stWa = crearEstadoOnboarding({
    blueprintId: 'whatsapp',
    usuarioNombre: 'Zamyr',
    usuarioCiudad: 'Pereira, Colombia',
    proyectoNombre: 'Huellas Felices',
    proyectoCategoria: 'Guarderia de mascotas',
    proyectoDetalle: 'Guarderia y bano canino',
    proyectoWhatsapp: '573001112233',
    waEncuesta: {
      tipoAtencion: 'citas_soporte',
      catalogoServicios: 'Guarderia dia $35.000, Bano $40.000',
      horariosEntregas: 'Lunes a sabado 7am a 7pm',
      mediosPago: 'Nequi y efectivo',
      preguntasClientes: 'Aceptan perros grandes?',
      tonoVoz: 'cercano',
    },
  });
  const banco = generarBancoRespuestasDesdeEncuesta(stWa);
  assert.ok(banco.length >= 6);
  assert.equal(calcularProgresoRevisionWa(banco).porcentaje, 0);
  assert.equal(validarPasoOnboarding('wa_revision', { ...stWa, waRespuestas: banco }).ok, false);

  const aprobadas = banco.map((r) => ({ ...r, estado: 'aprobada' }));
  assert.equal(calcularProgresoRevisionWa(aprobadas).porcentaje, 100);
  assert.equal(validarPasoOnboarding('wa_revision', { ...stWa, waRespuestas: aprobadas }).ok, true);

  const simPrecio = simularRespuestaGemeloDigital('Cuanto vale el servicio?', { ...stWa, waRespuestas: aprobadas });
  assert.match(simPrecio.respuesta, /35\.000/);
  const simReset = simularRespuestaGemeloDigital('/reiniciar', { ...stWa, waRespuestas: aprobadas });
  assert.equal(simReset.reiniciado, true);

  // 4. Contratos de cierre SA-12 (portada honesta, 0 barra 60%, dock aria-current, Zero-Scroll WA, indice GEO, P3)
  const onbTxt = fs.readFileSync('public/katu/katu-onboarding.mjs', 'utf8');
  const shellTxt = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');
  const shellCss = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.css', 'utf8');
  const waHtml = fs.readFileSync('public/geokatu-whatsapp-cmv.html', 'utf8');
  const waZs = fs.readFileSync('public/katu/katu-wa-zeroscroll.js', 'utf8');
  const swRoot = fs.readFileSync('public/sw.js', 'utf8');
  const indexes = JSON.parse(fs.readFileSync('firestore.indexes.json', 'utf8'));

  assert.match(onbTxt, /Organiza tus proyectos con tus agentes/);
  assert.equal(onbTxt.includes('Crea y dirige tu proyecto con agentes'), false);
  assert.equal(onbTxt.includes('renderMissionBar'), false, 'Barra flotante 60% eliminada');
  assert.match(shellTxt, /setAttribute\('aria-current', 'page'\)/);
  assert.match(shellTxt, /Ayuda inteligente KATU \(\?\)/);
  assert.match(shellCss, /backdrop-filter:blur\(18px\)/);
  assert.match(waHtml, /katu-wa-zeroscroll\.js\?v=sa12/);
  assert.match(waZs, /wa-zs-launchpad/);
  assert.ok(swRoot.includes('/katu/katu-wa-zeroscroll.js?v=sa12'));
  assert.ok(indexes.indexes.some((ix) => ix.collectionGroup === 'Directorio'));
});

test('SA-12 3 Tarjetas Tactiles (0 ciudades fijas, anti-basura, anti-redes-sociales) + Tuberias EDT Inspector/Drive para PYRORIG', () => {
  // 1. Validacion anti-basura y anti-redes-sociales en catalogo
  assert.equal(esTextoRealMinimo('Jxjdx', 2, 12), false);
  assert.equal(esTextoRealMinimo('Corte clasico $25.000, Barba $15.000', 2, 12), true);
  assert.equal(validarUrlCatalogoWeb('https://instagram.com/mitienda').ok, false);
  assert.equal(validarUrlCatalogoWeb('https://facebook.com/mitienda').ok, false);
  assert.equal(validarUrlCatalogoWeb('https://mitienda.com/catalogo').ok, true);

  // 2. Tarjeta 2 (reglas tactiles) y Tarjeta 3 (catalogo)
  assert.equal(
    validarPasoOnboarding('wa_reglas', { waEncuesta: { dias: [], mediosPago: ['Nequi'], modalidades: ['Domicilio'] } }).ok,
    false,
  );
  assert.equal(
    validarPasoOnboarding('wa_reglas', { waEncuesta: { dias: ['L', 'M'], mediosPago: ['Nequi'], modalidades: ['Domicilio'] } }).ok,
    true,
  );
  assert.equal(
    validarPasoOnboarding('wa_catalogo', { waArchivos: [], waEncuesta: { catalogoUrl: '', catalogoServicios: 'Jxjdx' } }).ok,
    false,
  );
  assert.equal(
    validarPasoOnboarding('wa_catalogo', { waArchivos: [], waEncuesta: { catalogoUrl: 'https://mitienda.com/catalogo', catalogoServicios: '' } }).ok,
    true,
  );

  // 3. Payload estructurado separado para modelo frontera
  const payload = construirPayloadEstructuradoCmv({
    blueprintId: 'whatsapp',
    proyectoNombre: 'Huellas',
    proyectoDireccion: 'Cra 14 #12-40',
    proyectoCategoria: 'Guarderia de mascotas',
    proyectoWhatsapp: '573001112233',
    waEncuesta: { dias: ['L', 'V'], horaAbre: '08:00', horaCierra: '18:00', mediosPago: ['Nequi', 'Efectivo'], modalidades: ['Presencial'] },
  });
  assert.equal(payload.ubicacion.direccion_exacta, 'Cra 14 #12-40');
  assert.deepEqual(payload.pagos, ['Nequi', 'Efectivo']);

  // 4. Contratos de tuberias EDT <-> PYRORIG / Apps internas (Inspector + Buzon Drive)
  const embedTxt = fs.readFileSync('public/katu/katu-embed.js', 'utf8');
  const shellTxt = fs.readFileSync('public/edt/v-edt-vivo-1/superapp-shell.mjs', 'utf8');
  const onbCss = fs.readFileSync('public/katu/katu-onboarding.css', 'utf8');
  const onbTxt = fs.readFileSync('public/katu/katu-onboarding.mjs', 'utf8');

  assert.match(embedTxt, /GEOKATU_EDT_BRIDGE/);
  assert.match(embedTxt, /edt-inspector\.js/);
  assert.match(embedTxt, /geokatu:edt:inspect-picked/);
  assert.match(embedTxt, /geokatu:edt:drive-inbox-req/);
  assert.match(shellTxt, /alternarInspeccionVisualEnFrame/);
  assert.match(shellTxt, /guardarTicketDesdeInspeccion/);
  assert.match(shellTxt, /geokatu:edt:drive-inbox-res/);
  assert.match(onbCss, /flex:0 1 auto;margin:auto 0/);
  assert.equal(onbTxt.includes('CIUDADES_SUGERIDAS'), false, '0 botones de ciudades');

  // 5. Manual Operativo Obligatorio del Agente implicito y accesible en plataforma
  const manualPub = fs.readFileSync('public/edt/MANUAL_AGENTE.md', 'utf8');
  const manualDoc = fs.readFileSync('docs/edt/MANUAL_AGENTE.md', 'utf8');
  assert.match(manualPub, /OBLIGATORIA/);
  assert.match(manualPub, /Buzón de Drive/);
  assert.match(manualPub, /Inspeccionar/);
  assert.equal(manualPub, manualDoc);
  assert.match(embedTxt, /manualObligatorio: true/);
  assert.match(embedTxt, /obtenerManualAgente/);
  assert.match(shellTxt, /abrirManualAgenteObligatorio/);
  assert.match(fs.readFileSync('public/index.html', 'utf8'), /\/edt\/MANUAL_AGENTE\.md/);
  assert.match(fs.readFileSync('public/edt.html', 'utf8'), /\/edt\/MANUAL_AGENTE\.md/);
  assert.ok(fs.readFileSync('public/sw.js', 'utf8').includes('/edt/MANUAL_AGENTE.md'));
  assert.ok(fs.readFileSync('public/edt/sw-edt.js', 'utf8').includes('/edt/MANUAL_AGENTE.md'));
});
