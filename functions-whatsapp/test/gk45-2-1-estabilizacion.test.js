'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');

const POLICY_URL = pathToFileURL(path.join(process.cwd(), 'public/katu/catalogo-publico-policy.mjs')).href;

function mockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

function mockFirestoreConMerge() {
  const store = new Map();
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
    set: async (d, opts) => { store.set(p, opts?.merge ? deepMerge(store.get(p), d) : d); },
    delete: async () => { store.delete(p); },
  });
  return {
    store,
    doc: makeDoc,
    listarPublico: (uid) => {
      const pref = 'Directorio/' + uid + '/catalogo_publico/';
      const out = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(pref)) out.push(v);
      }
      return out;
    },
    runTransaction: async (fn) => fn({
      get: (r) => r.get(),
      set: (r, d, o) => r.set(d, o),
      delete: (r) => r.delete(),
    }),
  };
}

test('GK45.2.1 F1: eliminación del último producto, eliminación parcial y alta invalidan caché aunque mapa_precios esté vacío {}', async () => {
  const policy = await import(POLICY_URL);
  const db = mockFirestoreConMerge();
  const uid = 'TEST_GK45_F1';
  const dirPath = 'Directorio/' + uid;
  const st = mockStorage();

  await db.doc(dirPath).set({ nombre: 'Ferreteria QA', catalogo_version: 'v1' });
  await db.doc(dirPath + '/productos/p1').set({ nombre: 'Martillo', precio: 15000, stock_actual: 10, stock_piso: 10 });
  await sincronizarProductoPublico(db, uid, 'p1', null, null, 1000);

  // Primera lectura puebla caché con p1 (rev 1000)
  const rIni = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: db.store.get(dirPath) }),
    leerProyeccionFirestore: async () => ({ docs: db.listarPublico(uid), vigente: true }),
  });
  assert.equal(rIni.data.length, 1);
  assert.equal(rIni.data[0].id_prod, 'p1');

  // 1. Alta de p2 con caché existente -> invalida caché y consulta proyección
  await db.doc(dirPath + '/productos/p2').set({ nombre: 'Clavos', precio: 3000, stock_actual: 5, stock_piso: 5 });
  await sincronizarProductoPublico(db, uid, 'p2', null, null, 2000);
  const rAlta = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: db.store.get(dirPath) }),
    leerProyeccionFirestore: async () => ({ docs: db.listarPublico(uid), vigente: true }),
  });
  assert.equal(rAlta.origen, 'proyeccion_firestore');
  assert.deepEqual(rAlta.data.map((x) => x.id_prod).sort(), ['p1', 'p2']);

  // 2. Eliminación parcial (borra p2) -> invalida caché y retira p2
  await db.doc(dirPath + '/productos/p2').delete();
  await sincronizarProductoPublico(db, uid, 'p2', null, null, 3000);
  const rParcial = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: db.store.get(dirPath) }),
    leerProyeccionFirestore: async () => ({ docs: db.listarPublico(uid), vigente: true }),
  });
  assert.equal(rParcial.origen, 'proyeccion_firestore');
  assert.deepEqual(rParcial.data.map((x) => x.id_prod), ['p1']);

  // 3. Eliminación del último producto (borra p1 -> mapa_precios queda {}) -> NO devuelve p1 disponible desde caché
  await db.doc(dirPath + '/productos/p1').delete();
  await sincronizarProductoPublico(db, uid, 'p1', null, null, 4000);
  assert.deepEqual(db.store.get(dirPath).mapa_precios, {});
  const rUltimo = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: db.store.get(dirPath) }),
    leerProyeccionFirestore: async () => ({ docs: db.listarPublico(uid), vigente: true }),
  });
  assert.equal(rUltimo.origen, 'proyeccion_firestore');
  assert.deepEqual(rUltimo.data, []);
  assert.deepEqual(policy.leerCachePublica(st, uid).productos, []);
});

test('GK45.2.1 F2: respuesta tardía rev 2 jamás sobrescribe rev 3 en persistencia ni al cerrar y reabrir', async () => {
  const policy = await import(POLICY_URL);
  const st = mockStorage();
  const uid = 'TEST_GK45_F2';
  const ctrl = policy.crearControladorSincronizacion(uid);

  const ticketLento = ctrl.iniciar(uid); // traerá rev 2 (Disponible) tarde
  const ticketRapido = ctrl.iniciar(uid); // trae rev 3 (Agotado) primero

  // Llega primero rev 3 (Agotado)
  const r3 = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    filtros: { forzarNube: true },
    storage: st,
    online: true,
    controlador: ctrl,
    ticket: ticketRapido,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v1', disponibilidad_version: 3 } }),
    leerProyeccionFirestore: async () => ({
      docs: [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: false, agotado: true, disponibilidad_rev: 3 }],
      vigente: true,
    }),
  });
  assert.equal(r3.success, true);
  assert.equal(r3.data[0].estado_disponibilidad, 'agotado');

  // Llega después respuesta antigua rev 2 (Disponible)
  const r2 = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    filtros: { forzarNube: true },
    storage: st,
    online: true,
    controlador: ctrl,
    ticket: ticketLento,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v1', disponibilidad_version: 2 } }),
    leerProyeccionFirestore: async () => ({
      docs: [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 2 }],
      vigente: true,
    }),
  });
  assert.equal(r2.descartada, true);

  // También sin controlador (dos llamadas concurrentes directas): rev 2 no pisa rev 3 en storage
  const r2SinCtrl = await policy.resolverCatalogoPublico({
    idNegocio: uid,
    filtros: { forzarNube: true },
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v1', disponibilidad_version: 2 } }),
    leerProyeccionFirestore: async () => ({
      docs: [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 2 }],
      vigente: true,
    }),
  });
  assert.equal(r2SinCtrl.descartada, true);

  // Simular cerrar y reabrir la app (lectura fresca de storage) -> sigue Agotado en rev 3
  const reapertura = policy.leerCachePublica(st, uid);
  assert.equal(reapertura.disponibilidad_rev, 3);
  assert.equal(reapertura.productos[0].estado_disponibilidad, 'agotado');
  assert.equal(reapertura.productos[0].disponible, false);

  // Cambio de comercio descarta escritura pendiente del comercio anterior
  ctrl.cambiarComercio('OTRO_COMERCIO');
  const rOtro = policy.escribirCachePublica(st, uid, [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false }], {
    disponibilidadRev: 99,
    controlador: ctrl,
    ticket: ticketRapido,
  });
  assert.equal(rOtro.descartada, true);
  assert.equal(policy.leerCachePublica(st, uid).productos[0].estado_disponibilidad, 'agotado');
});

test('GK45.2.1 F3 + P1: checkout exige disponibilidad vigente, conserva carrito, bloquea fallos/offline/descartada/por_confirmar y lee solo IDs del carrito', async () => {
  const policy = await import(POLICY_URL);
  const carrito = { pan: { cant: 2 } };
  const prodDisp = [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, estado_disponibilidad: 'disponible' }];
  const prodConf = [{ id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: false, agotado: false, estado_disponibilidad: 'por_confirmar' }];

  // 1. Checkout sin conexión -> bloqueado, carrito intacto
  const evOff = policy.evaluarEnvioPedidoCheckout({ online: false, carrito, productosActuales: prodDisp, validacion: null });
  assert.equal(evOff.permitido, false);
  assert.equal(evOff.motivo, 'sin_conexion');
  assert.equal(carrito.pan.cant, 2);

  // 2. Consulta acotada fallida (getDocFromServer falla) -> vigente:false y bloquea
  let llamadas = 0;
  const valErr = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ['pan'],
    online: true,
    leerProductoServidor: async () => { llamadas++; throw new Error('unavailable'); },
  });
  assert.equal(llamadas, 1);
  assert.equal(valErr.ok, false);
  assert.equal(valErr.vigente, false);
  const evErr = policy.evaluarEnvioPedidoCheckout({ online: true, carrito, productosActuales: prodDisp, validacion: valErr });
  assert.equal(evErr.permitido, false);
  assert.equal(evErr.motivo, 'error_validacion');
  assert.equal(evErr.puedeConsultarAsesor, true);

  // 3. Respuesta descartada -> bloquea
  const ctrl = policy.crearControladorSincronizacion('c1');
  const t1 = ctrl.iniciar('c1');
  const t2 = ctrl.iniciar('c1');
  ctrl.puedeAplicar(t2, 10);
  const valDesc = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ['pan'],
    online: true,
    controlador: ctrl,
    ticket: t1,
    leerProductoServidor: async () => ({ exists: true, vigente: true, data: { nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 5 } }),
  });
  assert.equal(valDesc.descartada, true);
  const evDesc = policy.evaluarEnvioPedidoCheckout({ online: true, carrito, productosActuales: prodDisp, validacion: valDesc });
  assert.equal(evDesc.permitido, false);
  assert.equal(evDesc.motivo, 'respuesta_descartada');

  // 4. Producto por_confirmar -> bloquea pedido formal y ofrece consulta diferenciada
  const valConf = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ['pan'],
    online: true,
    leerProductoServidor: async () => ({ exists: true, vigente: true, data: { nombre: 'Pan', precio: 2000 } }),
  });
  const evConf = policy.evaluarEnvioPedidoCheckout({ online: true, carrito, productosActuales: prodConf, validacion: valConf });
  assert.equal(evConf.permitido, false);
  assert.equal(evConf.motivo, 'por_confirmar');
  assert.equal(evConf.puedeConsultarAsesor, true);
  const msgAsesor = policy.construirMensajeConsultaAsesor({ nombreNegocio: 'Panaderia QA', items: [{ id_prod: 'pan', cant: 2, nombre: 'Pan' }], nombreCliente: 'Ana' });
  assert.ok(msgAsesor.includes('CONSULTAR disponibilidad'));
  assert.ok(!msgAsesor.includes('Pedido GEOKATU'));

  // 5. Recuperación de conexión con el mismo carrito + validación acotada exitosa -> permitido con solo 1 lectura
  let lecturasRec = 0;
  const valOk = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ['pan', 'pan'],
    online: true,
    leerProductoServidor: async () => {
      lecturasRec++;
      return { exists: true, vigente: true, data: { nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 12 } };
    },
  });
  assert.equal(lecturasRec, 1);
  const evOk = policy.evaluarEnvioPedidoCheckout({ online: true, carrito, productosActuales: prodDisp, validacion: valOk, preciosAntes: { pan: 2000 } });
  assert.equal(evOk.permitido, true);

  // 6. Fallo de getDocsFromServer (vigente:false) jamás acredita caché local como vigente
  const st = mockStorage();
  policy.escribirCachePublica(st, 'c1', prodDisp, { catalogoVersion: 'v1', disponibilidadRev: 10 });
  const rNoVig = await policy.resolverCatalogoPublico({
    idNegocio: 'c1',
    filtros: { forzarNube: true },
    storage: st,
    online: true,
    getDetails: async () => ({ success: true, data: { catalogo_version: 'v1', disponibilidad_version: 11 } }),
    leerProyeccionFirestore: async () => ({ docs: prodDisp, vigente: false, error: 'Failed to get documents from server' }),
  });
  assert.equal(rNoVig.vigente, false);
  assert.equal(rNoVig.porConfirmar, true);
  assert.equal(rNoVig.data[0].estado_disponibilidad, 'por_confirmar');
  assert.equal(rNoVig.data[0].disponible, false);
});

test('GK45.2.1 · Integración estática: sin alert/confirm en checkout, lectura acotada y sin fallback silencioso en core-db.js', () => {
  const core = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  assert.ok(core.includes('validarProductosPublicosPorIds'));
  assert.ok(!core.includes('try { querySnapshot = await getDocsFromServer(q); } catch { querySnapshot = await getDocs(q); }'));
  assert.ok(!core.includes('try { docSnap = await getDocFromServer(docRef); } catch { docSnap = await getDoc(docRef); }'));

  const neg = fs.readFileSync(path.join(process.cwd(), 'public/negocio.html'), 'utf8');
  const iniEnviar = neg.indexOf('window.enviarPedido = async function');
  const finEnviar = neg.indexOf('// 6. MINIMAPA', iniEnviar);
  const bloqueCheckout = neg.slice(iniEnviar, finEnviar);
  assert.ok(!/\balert\s*\(|\bconfirm\s*\(/.test(bloqueCheckout), 'Checkout no debe usar alert() ni confirm() nativos');
  assert.ok(bloqueCheckout.includes('validarProductosPublicosPorIds'));
  assert.ok(bloqueCheckout.includes('evaluarCheckoutGK'));
  assert.ok(bloqueCheckout.includes('mostrarDialogoTactilCatalogo'));
  assert.ok(neg.includes('promesaSyncEnCurso'));
});

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('GK45.2.1 F1 en Firestore Emulator', { skip: true }, () => {});
} else {
  const { randomUUID } = require('node:crypto');
  const app = require('firebase-admin').initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'gk4521f1');
  const db = app.firestore();
  after(() => app.delete());

  test('GK45.2.1 F1 en Firestore Emulator: eliminar último producto borra proyección, incrementa estructura_rev y limpia caché', async () => {
    const policy = await import(POLICY_URL);
    const uid = 't_' + randomUUID();
    const dir = db.doc('Directorio/' + uid);
    const prod = db.doc('Directorio/' + uid + '/productos/pan');
    const st = mockStorage();

    await dir.set({ nombre: 'Comercio Emu F1', catalogo_version: 'v1' });
    await prod.set({ nombre: 'Pan', precio: 2000, stock_actual: 10, stock_piso: 10, stock_reservado: 0 });
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 1000);

    const leerFs = async () => {
      const snap = await db.collection('Directorio/' + uid + '/catalogo_publico').get();
      return { docs: snap.docs.map((d) => ({ id_prod: d.id, ...d.data() })), vigente: true };
    };
    const r1 = await policy.resolverCatalogoPublico({
      idNegocio: uid,
      storage: st,
      online: true,
      getDetails: async () => ({ success: true, data: (await dir.get()).data() }),
      leerProyeccionFirestore: leerFs,
    });
    assert.equal(r1.data.length, 1);

    await prod.delete();
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 2000);
    const dirDespues = (await dir.get()).data();
    assert.equal(dirDespues.catalogo_estructura_rev, 2000);
    assert.deepEqual(dirDespues.mapa_precios, {});

    const r2 = await policy.resolverCatalogoPublico({
      idNegocio: uid,
      storage: st,
      online: true,
      getDetails: async () => ({ success: true, data: dirDespues }),
      leerProyeccionFirestore: leerFs,
    });
    assert.equal(r2.origen, 'proyeccion_firestore');
    assert.deepEqual(r2.data, []);
  });
}
