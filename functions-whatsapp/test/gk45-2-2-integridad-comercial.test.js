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

test('GK45.2.2 G1: revisiones independientes por producto (Pan 100 / Café 200 y catálogo de 100 productos)', async () => {
  const policy = await import(POLICY_URL);
  const uid = 'TEST_GK45_G1';
  const ctrl = policy.crearControladorSincronizacion(uid);

  // Escenario exacto de Astra: Pan (rev 100) y Café (rev 200)
  const tGlobal = ctrl.iniciar(uid);
  const catalogoInicial = [
    { id_prod: 'pan', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 100 },
    { id_prod: 'cafe', nombre: 'Café', precio: 5000, disponible: true, agotado: false, disponibilidad_rev: 200 },
  ];
  assert.equal(ctrl.puedeAplicar(tGlobal, 200, 200, catalogoInicial), true);
  assert.equal(ctrl.estado().revAplicada, 200);

  const leer = (id) => {
    const p = catalogoInicial.find((x) => x.id_prod === id);
    return async () => ({ exists: true, vigente: true, data: p });
  };

  // Comprar Pan (rev 100) -> Aceptado
  const vPan1 = await policy.validarItemsCarritoVigente({
    idNegocio: uid,
    ids: ['pan'],
    online: true,
    controlador: ctrl,
    ticket: ctrl.iniciarPuntual(uid),
    leerProductoServidor: leer('pan'),
  });
  assert.equal(vPan1.ok, true);
  assert.equal(vPan1.descartada, false);

  // Comprar Café (rev 200) -> Aceptado
  const vCafe = await policy.validarItemsCarritoVigente({
    idNegocio: uid,
    ids: ['cafe'],
    online: true,
    controlador: ctrl,
    ticket: ctrl.iniciarPuntual(uid),
    leerProductoServidor: leer('cafe'),
  });
  assert.equal(vCafe.ok, true);

  // Comprar Pan nuevamente (rev 100) -> Aceptado y revisión global intacta en 200
  const vPan2 = await policy.validarItemsCarritoVigente({
    idNegocio: uid,
    ids: ['pan'],
    online: true,
    controlador: ctrl,
    ticket: ctrl.iniciarPuntual(uid),
    leerProductoServidor: leer('pan'),
  });
  assert.equal(vPan2.ok, true);
  assert.equal(ctrl.estado().revAplicada, 200);

  // Respuesta obsoleta para Pan (rev 90 < rev conocida 100) SÍ se descarta
  const vPanViejo = await policy.validarItemsCarritoVigente({
    idNegocio: uid,
    ids: ['pan'],
    online: true,
    controlador: ctrl,
    ticket: ctrl.iniciarPuntual(uid),
    leerProductoServidor: async () => ({
      exists: true,
      vigente: true,
      data: { nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 90 },
    }),
  });
  assert.equal(vPanViejo.descartada, true);

  // Prueba obligatoria: catálogo de 100 productos con revisiones diferentes (1..100)
  const ctrl100 = policy.crearControladorSincronizacion('SUPER_100');
  const prods100 = Array.from({ length: 100 }, (_, i) => ({
    id_prod: 'p_' + String(i + 1).padStart(3, '0'),
    nombre: 'Producto ' + (i + 1),
    precio: 1000 + i * 100,
    disponible: true,
    agotado: false,
    disponibilidad_rev: (i + 1) * 10,
  }));
  const mapa100 = new Map(prods100.map((p) => [p.id_prod, p]));
  assert.equal(ctrl100.puedeAplicar(ctrl100.iniciar('SUPER_100'), 1000, 1000, prods100), true);

  // Comprar los 100 individualmente (empezando por el más reciente 100 hasta el 1)
  for (let i = 99; i >= 0; i--) {
    const p = prods100[i];
    const val = await policy.validarItemsCarritoVigente({
      idNegocio: 'SUPER_100',
      ids: [p.id_prod],
      online: true,
      controlador: ctrl100,
      ticket: ctrl100.iniciarPuntual('SUPER_100'),
      leerProductoServidor: async (id) => ({ exists: true, vigente: true, data: mapa100.get(id) }),
    });
    assert.equal(val.ok, true, 'Producto ' + p.id_prod + ' (rev ' + p.disponibilidad_rev + ') debe poder comprarse');
    const ev = policy.evaluarEnvioPedidoCheckout({
      comercioId: 'SUPER_100',
      online: true,
      carrito: { [p.id_prod]: { cant: 1, precioAceptado: p.precio } },
      productosActuales: prods100,
      validacion: val,
    });
    assert.equal(ev.permitido, true, 'Evaluación de compra para ' + p.id_prod + ' debe aprobarse');
  }
  // Consultas puntuales no alteraron la revisión global (1000)
  assert.equal(ctrl100.estado().revAplicada, 1000);
});

test('GK45.2.2 G2: confirmación vinculada a huella exacta (100 -> 120 -> 150 bloquea reenvío silencioso y conserva precioAceptado)', async () => {
  const policy = await import(POLICY_URL);
  const uid = 'TEST_GK45_G2';
  // El comprador agregó Pan cuando costaba $100
  const carrito = { pan: { cant: 2, precioAceptado: 100 } };

  // Paso 1: Servidor sube a $120 (incluso aunque productosActuales ya muestre $120 por refresco en segundo plano)
  const prod120 = { id_prod: 'pan', nombre: 'Pan', precio: 120, disponible: true, agotado: false, disponibilidad_rev: 20 };
  const ev120 = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod120],
    validacion: { ok: true, vigente: true, items: { pan: prod120 } },
  });
  assert.equal(ev120.permitido, false);
  assert.equal(ev120.requiereConfirmacionPrecio, true);
  assert.equal(ev120.presupuestoPropuesto.total, 240);

  // Paso 2: Cliente acepta exactamente la propuesta de $120, pero durante la confirmación el precio cambia a $150
  const prod150 = { id_prod: 'pan', nombre: 'Pan', precio: 150, disponible: true, agotado: false, disponibilidad_rev: 30 };
  const ev150 = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: ev120.presupuestoPropuesto,
  });
  assert.equal(ev150.permitido, false, 'Aceptación de $120 no debe autorizar envío a $150');
  assert.equal(ev150.requiereConfirmacionPrecio, true);
  assert.equal(ev150.presupuestoPropuesto.total, 300);

  // Paso 3: Bandera genérica sin huella coincidente tampoco autoriza envío
  const evGenerico = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: true,
  });
  assert.equal(evGenerico.permitido, false);

  // Paso 4: Cliente acepta la propuesta exacta de $150 y el servidor sigue en $150 -> permitido
  const evOk150 = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: ev150.presupuestoPropuesto,
  });
  assert.equal(evOk150.permitido, true);
  assert.equal(evOk150.presupuestoConfirmado.total, 300);

  // Paso 5: Si cambia el comercio o la cantidad sobre la misma huella -> vuelve a pedir confirmación
  const evOtroComercio = policy.evaluarEnvioPedidoCheckout({
    comercioId: 'OTRO_COMERCIO',
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: ev150.presupuestoPropuesto,
  });
  assert.equal(evOtroComercio.permitido, false);
});

test('GK45.2.2 G3: carrito de 31 referencias bloqueado sin truncamiento silencioso y sin aprobar artículos sin consultar', async () => {
  const policy = await import(POLICY_URL);
  const ids31 = Array.from({ length: 31 }, (_, i) => 'ref_' + (i + 1));
  const carrito31 = Object.fromEntries(ids31.map((id) => [id, { cant: 1, precioAceptado: 1000 }]));
  const prods31 = ids31.map((id) => ({ id_prod: id, nombre: id, precio: 1000, disponible: true, agotado: false }));

  // 1. validarItemsCarritoVigente rechaza 31 referencias sin hacer lecturas ni slice(0, 30)
  let lecturas = 0;
  const val31 = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ids31,
    online: true,
    leerProductoServidor: async () => { lecturas++; return { exists: true, vigente: true, data: { nombre: 'x', precio: 1000, disponible: true, agotado: false } }; },
  });
  assert.equal(val31.ok, false);
  assert.equal(val31.razon, 'limite_referencias');
  assert.equal(lecturas, 0);

  // 2. evaluarEnvioPedidoCheckout también rechaza 31 referencias
  const ev31 = policy.evaluarEnvioPedidoCheckout({
    comercioId: 'c1',
    online: true,
    carrito: carrito31,
    productosActuales: prods31,
    validacion: val31,
  });
  assert.equal(ev31.permitido, false);
  assert.equal(ev31.motivo, 'limite_referencias');

  // 3. Si falta un artículo en validacion.items (no fue consultado en servidor), jamás se aprueba por datos locales
  const carrito3 = { a: { cant: 1, precioAceptado: 1000 }, b: { cant: 1, precioAceptado: 1000 }, c: { cant: 1, precioAceptado: 1000 } };
  const prods3 = ['a', 'b', 'c'].map((id) => ({ id_prod: id, nombre: id, precio: 1000, disponible: true, agotado: false }));
  const evIncompleto = policy.evaluarEnvioPedidoCheckout({
    comercioId: 'c1',
    online: true,
    carrito: carrito3,
    productosActuales: prods3,
    validacion: { ok: true, vigente: true, items: { a: prods3[0], b: prods3[1] } }, // falta 'c'
  });
  assert.equal(evIncompleto.permitido, false);
  assert.equal(evIncompleto.motivo, 'por_confirmar');
  assert.deepEqual(evIncompleto.porConfirmar, ['c']);

  // 4. Carrito exacto de 30 referencias todas disponibles -> permitido con 30 lecturas
  const ids30 = ids31.slice(0, 30);
  const carrito30 = Object.fromEntries(ids30.map((id) => [id, { cant: 1, precioAceptado: 1000 }]));
  let lecturas30 = 0;
  const val30 = await policy.validarItemsCarritoVigente({
    idNegocio: 'c1',
    ids: ids30,
    online: true,
    leerProductoServidor: async (id) => {
      lecturas30++;
      return { exists: true, vigente: true, data: { nombre: id, precio: 1000, disponible: true, agotado: false, disponibilidad_rev: 1 } };
    },
  });
  assert.equal(val30.ok, true);
  assert.equal(lecturas30, 30);
  const ev30 = policy.evaluarEnvioPedidoCheckout({
    comercioId: 'c1',
    online: true,
    carrito: carrito30,
    productosActuales: prods31.slice(0, 30),
    validacion: val30,
  });
  assert.equal(ev30.permitido, true);
});

test('GK45.2.2 P1 (R2 + R3): sin doble lectura raíz en refresco, abrirCheckout no descarga 2.000 productos y SW v45-2-2', async () => {
  const policy = await import(POLICY_URL);
  const st = mockStorage();
  let llamadasGetDetails = 0;

  // R3: Cuando se entrega infoNegocio ya consultado, resolverCatalogoPublico hace 0 lecturas extra a getDetails
  const r = await policy.resolverCatalogoPublico({
    idNegocio: 'com_r3',
    filtros: { forzarNube: true },
    storage: st,
    online: true,
    infoNegocio: { success: true, vigente: true, data: { catalogo_version: 'v1', disponibilidad_version: 5 } },
    getDetails: async () => { llamadasGetDetails++; return { success: true, data: {} }; },
    leerProyeccionFirestore: async () => ({
      docs: [{ id_prod: 'p1', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 5 }],
      vigente: true,
    }),
  });
  assert.equal(r.success, true);
  assert.equal(llamadasGetDetails, 0);

  // R2 + estática en negocio.html, core-db.js y sw.js
  const neg = fs.readFileSync(path.join(process.cwd(), 'public/negocio.html'), 'utf8');
  const iniOpen = neg.indexOf('window.abrirCheckout = function()');
  const finOpen = neg.indexOf('window.limpiarCarrito = function()', iniOpen);
  const bloqueOpen = neg.slice(iniOpen, finOpen);
  assert.ok(bloqueOpen.includes('revalidarSoloItemsDelCarrito'));
  assert.ok(!bloqueOpen.includes('refrescarDisponibilidadVigente'));
  assert.ok(neg.includes('MAX_REFERENCIAS_PEDIDO_GK'));
  assert.ok(neg.includes('infoNegocio: resNegocio'));
  assert.ok(!neg.includes('precioConfirmado: true'));

  const core = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  assert.ok(core.includes('infoNegocio: filtros?.infoNegocio || null'));
  assert.ok(core.includes('metaCatalogo'));

  const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
  assert.ok(sw.includes('geokatu-cache-v45-3-3-gk45'));
});

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('GK45.2.2 G1 en Firestore Emulator', { skip: true }, () => {});
} else {
  const { randomUUID } = require('node:crypto');
  const app = require('firebase-admin').initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'gk4522g1');
  const db = app.firestore();
  after(() => app.delete());

  test('GK45.2.2 G1 en Firestore Emulator: Pan (rev 100) comprable después de actualizar Café (rev 200)', async () => {
    const policy = await import(POLICY_URL);
    const uid = 't_' + randomUUID();
    const dir = db.doc('Directorio/' + uid);
    await dir.set({ nombre: 'Super Emu G1', catalogo_version: 'v1' });
    await db.doc('Directorio/' + uid + '/productos/pan').set({ nombre: 'Pan', precio: 2000, stock_actual: 10, stock_piso: 10 });
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 100);
    await db.doc('Directorio/' + uid + '/productos/cafe').set({ nombre: 'Café', precio: 5000, stock_actual: 10, stock_piso: 10 });
    await sincronizarProductoPublico(db, uid, 'cafe', null, null, 200);

    const ctrl = policy.crearControladorSincronizacion(uid);
    const snapAll = await db.collection('Directorio/' + uid + '/catalogo_publico').get();
    const prods = snapAll.docs.map((d) => ({ id_prod: d.id, ...d.data() }));
    assert.equal(ctrl.puedeAplicar(ctrl.iniciar(uid), 200, 200, prods), true);

    const leerSrv = async (id) => {
      const s = await db.doc('Directorio/' + uid + '/catalogo_publico/' + id).get();
      return { exists: s.exists, vigente: true, data: s.exists ? s.data() : null };
    };

    for (const id of ['pan', 'cafe', 'pan']) {
      const v = await policy.validarItemsCarritoVigente({
        idNegocio: uid,
        ids: [id],
        online: true,
        controlador: ctrl,
        ticket: ctrl.iniciarPuntual(uid),
        leerProductoServidor: leerSrv,
      });
      assert.equal(v.ok, true, 'Debe aceptar compra de ' + id);
    }
  });
}
