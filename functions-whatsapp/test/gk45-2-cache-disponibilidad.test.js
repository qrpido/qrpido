'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');

const POLICY_URL = pathToFileURL(path.join(process.cwd(), 'public/katu/catalogo-publico-policy.mjs')).href;
const MARCADORES_PRIVADOS = [
  'costo', 'costo_compra', 'margen', 'stock_actual', 'stock_total', 'stockTotal',
  'stock', 'stock_piso', 'stock_piso_venta', 'stockPiso', 'stock_bodega', 'stockBodega',
  'stock_reservado', 'minimo', 'ubicacion', 'ubicacion_wms', 'ubicacion_mueble',
  'proveedor', 'lotes', 'clave_desconocida',
];

function mockStorage(initial = {}, { failSet = false } = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      if (failSet) throw new Error('QuotaExceededError');
      map.set(k, String(v));
    },
    removeItem: (k) => { map.delete(k); },
  };
}

function assertSoloClavesPublicas(item, policy) {
  for (const k of Object.keys(item)) {
    assert.ok(policy.CLAVES_PUBLICAS_PERMITIDAS.includes(k), 'Clave no permitida expuesta: ' + k);
  }
  for (const p of MARCADORES_PRIVADOS) {
    assert.equal(Object.hasOwn(item, p), false, 'Marcador privado expuesto: ' + p);
  }
  assert.ok(!(item.disponible === true && item.agotado === true), 'Contradicción disponible=true y agotado=true');
}

function mockFirestoreConMerge() {
  const store = new Map();
  let writes = 0, deletes = 0;
  const deepMerge = (base, patch) => {
    const out = { ...(base || {}) };
    for (const [k, v] of Object.entries(patch || {})) {
      if (v && typeof v === 'object' && !Array.isArray(v) && v.constructor?.name === 'DeleteTransform') {
        delete out[k];
      } else if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype) {
        out[k] = deepMerge(out[k], v);
      } else {
        out[k] = v;
      }
    }
    return out;
  };
  const makeDoc = (p) => ({
    path: p,
    get: async () => ({ exists: store.has(p), data: () => store.get(p) }),
    set: async (d, opts) => {
      writes++;
      store.set(p, opts?.merge ? deepMerge(store.get(p), d) : d);
    },
    delete: async () => { deletes++; store.delete(p); },
  });
  return {
    store,
    stats: () => ({ writes, deletes }),
    doc: makeDoc,
    runTransaction: async (fn) => fn({
      get: (r) => r.get(),
      set: (r, d, o) => r.set(d, o),
      delete: (r) => r.delete(),
    }),
  };
}

test('GK45.2 D2.1–D2.3: todas las lecturas públicas eliminan marcadores privados, migran caché heredada y protegen ante errores', async () => {
  const policy = await import(POLICY_URL);
  const prodSucio = {
    id_prod: 't',
    nombre: 'Test',
    precio: 2500,
    categoria: 'Panaderia',
    galeria: ['https://www.geokatu.com/a.webp', { objetoMalicioso: true }],
    layout: 'layout-hero',
    stock_actual: 0,
    costo: 14,
    margen: 45,
    stock_bodega: 8,
    stock_reservado: 2,
    ubicacion: 'B1',
    proveedor: 'Proveedor X',
    clave_desconocida: 'secreto',
  };

  // D2.1: Caché pública heredada (array) + versión coincidente
  const st1 = mockStorage({
    geokatu_cache_prods_com1: JSON.stringify([prodSucio]),
    geokatu_cache_ver_com1: 'v100',
    geokatu_catalogo_com1: JSON.stringify([{ id_prod: 't', costo: 14, stock_actual: 9 }]),
    pos_cola_com1: '[{"id":"venta_pendiente"}]',
  });
  const r21 = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    storage: st1,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v100', mapa_precios: { t: [2500, 1] } } }),
    leerProyeccionFirestore: async () => ({
      docs: [{ id_prod: 't', nombre: 'Test', precio: 2500, categoria: 'Panaderia', disponible: false, agotado: true, layout: 'layout-hero', galeria: ['https://www.geokatu.com/a.webp'] }],
    }),
  });
  assert.equal(r21.success, true);
  assert.equal(r21.data.length, 1);
  assertSoloClavesPublicas(r21.data[0], policy);
  assert.deepEqual(r21.data[0].galeria, ['https://www.geokatu.com/a.webp']);
  assert.equal(r21.data[0].layout, 'layout-hero');
  const guardado21 = JSON.parse(st1.getItem('geokatu_cache_prods_com1'));
  assert.equal(guardado21.formato, policy.FORMATO_CACHE_PUBLICA);
  assertSoloClavesPublicas(guardado21.productos[0], policy);
  // Caché privada del dueño y cola POS intactas
  assert.ok(st1.getItem('geokatu_catalogo_com1').includes('"costo":14'));
  assert.equal(st1.getItem('pos_cola_com1'), '[{"id":"venta_pendiente"}]');

  // D2.2: forzarNube=true NO reutiliza JSON antiguo simulado; y aun en ruta CDN limpia campos privados
  const st2 = mockStorage();
  let jsonLlamadoEnForzar = false;
  let fsLlamadoEnForzar = false;
  const r22Forzar = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    filtros: { forzarNube: true },
    storage: st2,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v100', catalogo_json_url: 'https://cdn.example/cat.json' } }),
    fetchJson: async () => { jsonLlamadoEnForzar = true; return { v: 100, p: [prodSucio] }; },
    leerProyeccionFirestore: async () => {
      fsLlamadoEnForzar = true;
      return { docs: [{ ...prodSucio, disponible: true, agotado: false }] };
    },
  });
  assert.equal(jsonLlamadoEnForzar, false, 'forzarNube no debe reutilizar el JSON estático');
  assert.equal(fsLlamadoEnForzar, true);
  assertSoloClavesPublicas(r22Forzar.data[0], policy);

  const st2Cdn = mockStorage();
  const r22Cdn = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    storage: st2Cdn,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v100', catalogo_json_url: 'https://cdn.example/cat.json' } }),
    fetchJson: async () => ({ v: 100, p: [prodSucio] }),
    leerProyeccionFirestore: async () => ({ docs: [] }),
  });
  assert.equal(r22Cdn.origen, 'cdn_json');
  assertSoloClavesPublicas(r22Cdn.data[0], policy);
  assert.equal(r22Cdn.data[0].estado_disponibilidad, 'por_confirmar');
  assertSoloClavesPublicas(JSON.parse(st2Cdn.getItem('geokatu_cache_prods_com1')).productos[0], policy);

  // D2.3: Falla getDetails y existe respaldo local heredado con costo y stock_actual
  const st3 = mockStorage({ geokatu_cache_prods_com1: JSON.stringify([prodSucio]) });
  const r23 = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    storage: st3,
    online: false,
    getDetails: async () => { throw new Error('sin red'); },
    leerProyeccionFirestore: async () => ({ docs: [] }),
  });
  assert.equal(r23.success, true);
  assert.equal(r23.porConfirmar, true);
  assertSoloClavesPublicas(r23.data[0], policy);
  assert.equal(r23.data[0].estado_disponibilidad, 'por_confirmar');
  assert.equal(r23.data[0].disponible, false);
  assert.equal(r23.data[0].agotado, false);

  // Fallo al guardar en storage: conserva limpio en memoria e invalida copia insegura
  const stFail = mockStorage({ geokatu_cache_prods_com1: JSON.stringify([prodSucio]), geokatu_cache_ver_com1: 'v1' }, { failSet: true });
  const rFail = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    storage: stFail,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v2' } }),
    leerProyeccionFirestore: async () => ({ docs: [{ id_prod: 't', nombre: 'Test', precio: 2000, disponible: true, agotado: false }] }),
  });
  assert.equal(rFail.success, true);
  assertSoloClavesPublicas(rFail.data[0], policy);
  assert.equal(stFail.getItem('geokatu_cache_prods_com1'), null);

  // Caché corrupta y catálogo vacío confirmado retiran artículos previos
  const stCorrupt = mockStorage({ geokatu_cache_prods_com1: '{invalido' });
  const lCorrupt = policy.leerCachePublica(stCorrupt, 'com1');
  assert.equal(lCorrupt.valida, false);
  assert.equal(stCorrupt.getItem('geokatu_cache_prods_com1'), null);

  const rVacio = await policy.resolverCatalogoPublico({
    idNegocio: 'com1',
    filtros: { forzarNube: true },
    storage: st1,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v101' } }),
    leerProyeccionFirestore: async () => ({ docs: [] }),
  });
  assert.equal(rVacio.success, true);
  assert.deepEqual(rVacio.data, []);
  assert.deepEqual(JSON.parse(st1.getItem('geokatu_cache_prods_com1')).productos, []);
});

test('GK45.2 E · Coherencia de 3 estados: sin disponible=true+agotado=true, sin inferir de stock=0/reservado ni "false"', async () => {
  const policy = await import(POLICY_URL);

  // Contradicción en hidratarPreciosEnCatalogo([100, 1]) corregida
  const hid1 = policy.fusionarMapaPreciosYDisponibilidad(
    [{ id_prod: 't', nombre: 'Test', precio: 2000, disponible: true, agotado: false }],
    { t: [100, 1] },
  )[0];
  assert.equal(hid1.precio, 100);
  assert.equal(hid1.disponible, false);
  assert.equal(hid1.agotado, true);
  assert.equal(hid1.estado_disponibilidad, 'agotado');

  // Precio solo (número o { p }) no altera disponibilidad
  const hidSoloPrecio = policy.fusionarMapaPreciosYDisponibilidad(
    [{ id_prod: 't', nombre: 'Test', precio: 2000, disponible: false, agotado: true }],
    { t: 3200 },
  )[0];
  assert.equal(hidSoloPrecio.precio, 3200);
  assert.equal(hidSoloPrecio.estado_disponibilidad, 'agotado');
  assert.equal(hidSoloPrecio.agotado, true);
  assert.equal(hidSoloPrecio.disponible, false);

  // Heredado stock=0 y reservado 3/3 sin indicadores públicos -> por_confirmar (jamás disponible)
  const leg0 = policy.sanitizarProductoPublico({ id_prod: 't1', nombre: 'Pan', precio: 1000, stock_actual: 0 });
  assert.equal(leg0.estado_disponibilidad, 'por_confirmar');
  assert.equal(leg0.disponible, false);
  assert.equal(leg0.agotado, false);

  const legRes = policy.sanitizarProductoPublico({ id_prod: 't2', nombre: 'Cafe', precio: 1000, stock_actual: 3, stock_reservado: 3 });
  assert.equal(legRes.estado_disponibilidad, 'por_confirmar');
  assert.equal(legRes.disponible, false);

  // Cadena "false" y contradicción { disponible: true, agotado: true } -> por_confirmar
  const strFalse = policy.sanitizarProductoPublico({ id_prod: 't3', nombre: 'Arepa', precio: 1000, disponible: 'false' });
  assert.equal(strFalse.estado_disponibilidad, 'por_confirmar');
  assert.equal(strFalse.disponible, false);

  const contra = policy.sanitizarProductoPublico({ id_prod: 't4', nombre: 'Jugo', precio: 1000, disponible: true, agotado: true });
  assert.equal(contra.estado_disponibilidad, 'por_confirmar');
  assert.equal(contra.disponible, false);
  assert.equal(contra.agotado, false);

  // Ausencia de agotado (solo agotado: false sin disponible: true) -> por_confirmar
  const soloNoAgot = policy.sanitizarProductoPublico({ id_prod: 't5', nombre: 'Te', precio: 1000, agotado: false });
  assert.equal(soloNoAgot.estado_disponibilidad, 'por_confirmar');
  assert.equal(soloNoAgot.disponible, false);
});

test('GK45.2 E1–E7 · Secuencia completa de disponibilidad, reconexión sin recarga y descarte de respuesta tardía/otro comercio', async () => {
  const policy = await import(POLICY_URL);
  const db = mockFirestoreConMerge();
  const uid = 'TEST_GK45_E';
  const dirPath = 'Directorio/' + uid;
  const prodPath = dirPath + '/productos/pan';
  const pubPath = dirPath + '/catalogo_publico/pan';

  await db.doc(dirPath).set({ nombre: 'Panaderia QA', catalogo_version: 'v1' });

  // E1: Alta con 10 libres -> Disponible
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 800, stock_actual: 10, stock_piso: 10, stock_reservado: 0 });
  const e1 = await sincronizarProductoPublico(db, uid, 'pan', null, null, 1000);
  assert.equal(e1.accion, 'actualizado');
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'disponible');
  assert.deepEqual(db.store.get(dirPath).mapa_precios.pan, [2000, 0]);

  // E2: Bajar a 9 y editar solo costo -> Disponible, sin cambios públicos (0 escrituras extra)
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 9, stock_piso: 9, stock_reservado: 0 });
  const wE2 = db.stats().writes;
  const e2 = await sincronizarProductoPublico(db, uid, 'pan', null, null, 2000);
  assert.equal(e2.accion, 'sin_cambios');
  assert.equal(db.stats().writes, wE2);

  // E3: Bajar a 0 -> Agotado
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 0, stock_piso: 0, stock_reservado: 0 });
  await sincronizarProductoPublico(db, uid, 'pan', null, null, 3000);
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'agotado');
  assert.equal(db.store.get(pubPath).disponible, false);
  assert.deepEqual(db.store.get(dirPath).mapa_precios.pan, [2000, 1]);

  // E4: Reponer 3 -> Disponible
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 3, stock_piso: 3, stock_reservado: 0 });
  await sincronizarProductoPublico(db, uid, 'pan', null, null, 4000);
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'disponible');

  // E5: Reservar las 3 por WhatsApp -> Agotado para otros compradores (catálogo y mapa_precios actualizados aunque catalogo_version='v1' no cambió)
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 3, stock_piso: 3, stock_reservado: 3 });
  await sincronizarProductoPublico(db, uid, 'pan', null, null, 5000);
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'agotado');
  assert.deepEqual(db.store.get(dirPath).mapa_precios.pan, [2000, 1]);

  // Simular dispositivo desconectado durante E5 que reconecta sin recarga manual (catalogo_version sigue siendo 'v1')
  const stDisp = mockStorage();
  policy.escribirCachePublica(stDisp, uid, [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false }], {
    catalogoVersion: 'v1',
    disponibilidadRev: 4000,
  });
  const rReconn = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    filtros: { reconexion: true },
    storage: stDisp,
    online: true,
    getDetails: async () => ({ success: true, data: db.store.get(dirPath) }),
    fetchJson: async () => ({ v: 1000, p: [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false }] }),
    leerProyeccionFirestore: async () => ({ docs: [db.store.get(pubPath)] }),
  });
  assert.equal(rReconn.origen, 'proyeccion_firestore');
  assert.equal(rReconn.data[0].estado_disponibilidad, 'agotado');
  assert.equal(rReconn.data[0].disponible, false);

  // Controlador monotónico: respuesta antigua tardía y respuesta de otro comercio son descartadas
  const ctrl = policy.crearControladorSincronizacion(uid);
  const tViejo = ctrl.iniciar(uid);
  const tNuevo = ctrl.iniciar(uid);
  assert.equal(ctrl.puedeAplicar(tNuevo, 5000), true);
  assert.equal(ctrl.puedeAplicar(tViejo, 4000), false, 'Respuesta tardía no debe sobrescribir la más reciente');
  ctrl.cambiarComercio('OTRO_COMERCIO');
  assert.equal(ctrl.puedeAplicar(tNuevo, 9000), false, 'Respuesta de comercio inactivo debe descartarse');

  // E6: Liberar reserva (y repetir por vencimiento) -> Disponible sin duplicar saldo
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 3, stock_piso: 3, stock_reservado: 0 });
  await sincronizarProductoPublico(db, uid, 'pan', null, null, 6000);
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'disponible');
  assert.equal(db.store.get(prodPath).stock_actual, 3);

  // E7: Venta de las últimas 3 unidades -> Agotado
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, costo: 950, stock_actual: 0, stock_piso: 0, stock_reservado: 0 });
  await sincronizarProductoPublico(db, uid, 'pan', null, null, 7000);
  assert.equal(db.store.get(pubPath).estado_disponibilidad, 'agotado');
  assert.equal(db.store.get(pubPath).agotado, true);
  assert.equal(db.store.get(pubPath).disponible, false);
});

test('GK45.2 · Integración estática en core-db.js, negocio.html y sw.js v45-2', () => {
  const core = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  assert.ok(core.includes("from './katu/catalogo-publico-policy.mjs'"));
  assert.ok(!core.includes('JSON.parse(respaldoLocal)'));
  assert.ok(!core.includes("key.startsWith('geokatu_catalogo_')"));
  assert.ok(core.includes('{ soloPublico: false }'));

  const neg = fs.readFileSync(path.join(process.cwd(), 'public/negocio.html'), 'utf8');
  assert.ok(neg.includes("from './katu/catalogo-publico-policy.mjs'"));
  assert.ok(neg.includes('Por confirmar'));
  assert.ok(neg.includes('visibilitychange'));
  assert.ok(neg.includes('refrescarDisponibilidadVigente'));
  assert.ok(!neg.includes('stockDisponible') && !neg.includes('en mostrador'));
  assert.ok(!neg.includes("Solo hay ") && !neg.includes("stockDisponible"));

  const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
  assert.ok(sw.includes('geokatu-cache-v45-3-1-gk45'));
  assert.ok(sw.includes('/katu/catalogo-publico-policy.mjs'));
});

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('GK45.2 E1–E7 en Firestore Emulator', { skip: true }, () => {});
} else {
  const { randomUUID } = require('node:crypto');
  const app = require('firebase-admin').initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'gk452e');
  const db = app.firestore();
  after(() => app.delete());

  test('GK45.2 E1–E7 en Firestore Emulator: proyector actualiza catalogo_publico y Directorio.disponibilidad_version atómicamente', async () => {
    const uid = 't_' + randomUUID();
    const dir = db.doc('Directorio/' + uid);
    const prod = db.doc('Directorio/' + uid + '/productos/pan');
    const pub = db.doc('Directorio/' + uid + '/catalogo_publico/pan');

    await dir.set({ nombre: 'Comercio Emu', catalogo_version: 'v1' });
    await prod.set({ nombre: 'Pan', precio: 2000, costo: 800, stock_actual: 10, stock_piso: 10, stock_reservado: 0 });
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 1000);
    assert.equal((await pub.get()).data().estado_disponibilidad, 'disponible');
    assert.deepEqual((await dir.get()).data().mapa_precios.pan, [2000, 0]);

    // E5: Reservar las 10 unidades -> agotado en ambos documentos sin cambiar catalogo_version
    await prod.set({ nombre: 'Pan', precio: 2000, costo: 800, stock_actual: 10, stock_piso: 10, stock_reservado: 10 });
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 2000);
    assert.equal((await pub.get()).data().estado_disponibilidad, 'agotado');
    assert.equal((await pub.get()).data().disponible, false);
    assert.equal((await dir.get()).data().disponibilidad_version, 2000);
    assert.deepEqual((await dir.get()).data().mapa_precios.pan, [2000, 1]);

    // E6: Liberar -> disponible de nuevo
    await prod.set({ nombre: 'Pan', precio: 2000, costo: 800, stock_actual: 10, stock_piso: 10, stock_reservado: 0 });
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 3000);
    assert.equal((await pub.get()).data().estado_disponibilidad, 'disponible');
    assert.deepEqual((await dir.get()).data().mapa_precios.pan, [2000, 0]);
  });
}
