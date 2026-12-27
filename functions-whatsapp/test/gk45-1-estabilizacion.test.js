'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { manejarCatalogoV11 } = require('../src/v11/catalogoEngine');
const { evaluarFlujoComercialDeterminista } = require('../src/v12/commercialEngine');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');

function mockCatalogDb(productos) {
  const docs = productos.map((p) => ({ id: p.id, data: () => p }));
  return {
    collection: (name) => ({
      doc: () => ({
        collection: (sub) => {
          if (name === 'Directorio' && sub === 'productos') {
            return {
              limit: () => ({ get: async () => ({ docs }) }),
              get: async () => ({ docs }),
            };
          }
          return { limit: () => ({ get: async () => ({ docs: [] }) }), get: async () => ({ docs: [] }) };
        },
        get: async () => ({ exists: false, data: () => ({}) }),
        set: async () => {},
      }),
    }),
  };
}

function mockTxDb() {
  const store = new Map();
  let writes = 0, deletes = 0;
  const makeDoc = (p) => ({
    path: p,
    get: async () => ({ exists: store.has(p), data: () => store.get(p) }),
    set: async (d) => { writes++; store.set(p, d); },
    delete: async () => { deletes++; store.delete(p); },
  });
  return {
    store,
    stats: () => ({ writes, deletes }),
    doc: makeDoc,
    runTransaction: async (fn) => fn({
      get: (r) => r.get(),
      set: (r, d) => r.set(d),
      delete: (r) => r.delete(),
    }),
  };
}

test('GK45.1-A: catalogoEngine y commercialEngine nunca revelan existencias exactas al cliente', async () => {
  const db = mockCatalogDb([
    { id: 'pan_01', nombre: 'Pan Artesanal', precio: 2000, stock_actual: 9, stock_piso: 9, activo: true },
    { id: 'cafe_01', nombre: 'Cafe Molido', precio: 12000, stock_actual: 0, stock_piso: 0, activo: true },
  ]);
  const tenant = {
    comercioId: 't_gk451',
    capacidades: { catalogo_stock: true, preordenes: true },
    variables_negocio: { nombre_negocio: 'Panaderia Prueba' },
  };

  // 1. Consulta de catálogo: debe decir Disponible sin (9) ni Stock 9
  const rCat = await manejarCatalogoV11({ db, tenant, message: 'Ver catalogo', norm: 'ver catalogo', sim: true });
  assert.ok(rCat.text.includes('Pan Artesanal'));
  assert.ok(rCat.text.includes('Disponible'));
  assert.ok(!/Disponible\s*\(\s*9\s*\)|Stock\s*9|\(9\)/i.test(rCat.text));
  assert.ok(!/Stock\s*9|\(9\)/i.test(JSON.stringify(rCat.interactive || {})));

  // 2. Cantidad solicitada mayor a existencias (pide 12 habiendo 9): no debe revelar 9
  const rInsuf = await manejarCatalogoV11({ db, tenant, message: 'Quiero 12 pan artesanal', norm: 'quiero 12 pan artesanal', sim: true });
  assert.ok(rInsuf.text.includes('No tenemos suficiente cantidad'));
  assert.ok(!/\b9\b/.test(rInsuf.text));
  assert.ok(!/\b9\b|cat:order:pan_01:9/.test(JSON.stringify(rInsuf.interactive || {})));

  // 3. Producto agotado
  const rAgot = await manejarCatalogoV11({ db, tenant, message: 'Quiero 1 cafe molido', norm: 'quiero 1 cafe molido', sim: true });
  assert.ok(/agotado/i.test(rAgot.text));

  // 4. Motor comercial v12 tampoco revela "(disponibles: 7)"
  const dbV12 = mockCatalogDb([
    { id: 'emp_01', nombre: 'Empanada', precio: 3000, stock_actual: 7, stock_piso: 7, activo: true },
  ]);
  const rV12 = await evaluarFlujoComercialDeterminista({
    db: dbV12,
    comercioId: 't_gk451',
    tenant: { comercioId: 't_gk451', v12_comercial: true, capacidades: { catalogo_stock: true }, config: { nombre_comercial: 'Panaderia Prueba' } },
    message: 'Cuanto vale la empanada',
    text: 'Cuanto vale la empanada',
    texto: 'Cuanto vale la empanada',
    norm: 'cuanto vale la empanada',
    simulacion: true,
  });
  assert.ok(rV12.text.includes('Empanada'));
  assert.ok(rV12.text.includes('(Disponible)'));
  assert.ok(!/disponibles:\s*7|\(7\)/i.test(rV12.text));
});

test('GK45.1-B: proyector transaccional resiste eventos fuera de orden, duplicados, bajas, cambios simultáneos y reservas vencidas', async () => {
  const db = mockTxDb();
  const prodPath = 'Directorio/t1/productos/pan';
  const pubPath = 'Directorio/t1/catalogo_publico/pan';

  // Stock baja de 9 a 0
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2000, stock_actual: 0, stock_piso: 0 });
  const rAgotado = await sincronizarProductoPublico(db, 't1', 'pan', null, { nombre: 'Pan', precio: 2000, stock_actual: 0 }, 1000);
  assert.equal(rAgotado.accion, 'actualizado');
  assert.equal(db.store.get(pubPath).disponible, false);
  assert.equal(db.store.get(pubPath).agotado, true);

  // 1. Evento retrasado (10 -> 9) llega tarde: NO debe revivir disponible:true
  const wAntes = db.stats().writes;
  const rTardio = await sincronizarProductoPublico(
    db, 't1', 'pan',
    { nombre: 'Pan', precio: 2000, stock_actual: 10, stock_piso: 10 },
    { nombre: 'Pan', precio: 2000, stock_actual: 9, stock_piso: 9 },
    2000,
  );
  assert.equal(rTardio.accion, 'sin_cambios');
  assert.equal(db.stats().writes, wAntes);
  assert.equal(db.store.get(pubPath).disponible, false);

  // 2. Evento duplicado: 0 escrituras extra
  const rDup = await sincronizarProductoPublico(db, 't1', 'pan', null, null, 2500);
  assert.equal(rDup.accion, 'sin_cambios');
  assert.equal(db.stats().writes, wAntes);

  // 3. Cambio simultáneo de precio y stock + liberación de reserva vencida
  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2500, stock_actual: 2, stock_piso: 2, stock_reservado: 2 });
  await sincronizarProductoPublico(db, 't1', 'pan', null, null, 3000);
  assert.equal(db.store.get(pubPath).precio, 2500);
  assert.equal(db.store.get(pubPath).disponible, false);

  await db.doc(prodPath).set({ nombre: 'Pan', precio: 2500, stock_actual: 2, stock_piso: 2, stock_reservado: 0 });
  const rLib = await sincronizarProductoPublico(db, 't1', 'pan', null, null, 4000);
  assert.equal(rLib.accion, 'actualizado');
  assert.equal(db.store.get(pubPath).disponible, true);
  assert.equal(db.store.get(pubPath).agotado, false);

  // 4. Producto eliminado + evento retrasado activo: NO debe republicarse
  await db.doc(prodPath).delete();
  const rDel = await sincronizarProductoPublico(db, 't1', 'pan', null, null, 5000);
  assert.equal(rDel.accion, 'eliminado');
  assert.equal(db.store.has(pubPath), false);

  const rResurreccion = await sincronizarProductoPublico(
    db, 't1', 'pan',
    null,
    { nombre: 'Pan', precio: 2500, stock_actual: 5, stock_piso: 5 },
    6000,
  );
  assert.equal(rResurreccion.accion, 'sin_cambios');
  assert.equal(db.store.has(pubPath), false);
});

test('GK45.1-C y D: edición en negocio.html no toca stock, no copia caché privada y catalogo_matriz.json es limpio', () => {
  const neg = fs.readFileSync(path.join(process.cwd(), 'public/negocio.html'), 'utf8');
  assert.ok(!neg.includes('p.stock_actual !== undefined ? p.stock_actual : 0'));
  assert.ok(!neg.includes("localStorage.getItem('geokatu_catalogo_' + idNegocio)"));
  assert.ok(neg.includes('elStockEdit.disabled = true'));
  assert.match(neg, /if \(!idProd\) \{\s*payload\.stock_actual = stock;/);
  assert.ok(neg.includes('sanitizarProductoPublicoLocal') || neg.includes('sanitizarPublicoGK'));

  const core = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  assert.ok(!core.includes('stock_actual: payloadFinal.stock_actual !== undefined ? Number(payloadFinal.stock_actual) : 0'));
  assert.ok(core.includes('if (payloadFinal.stock_actual !== undefined)'));

  const matriz = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/catalogo_matriz.json'), 'utf8'));
  assert.deepEqual(Object.keys(matriz).sort(), ['n', 'p']);
  for (const fila of matriz.p.slice(0, 50)) {
    assert.ok(Array.isArray(fila) && fila.length === 3);
  }
});

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('GK45.1-B en Firestore Emulator', { skip: true }, () => {});
} else {
  const { randomUUID } = require('node:crypto');
  const app = require('firebase-admin').initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'gk451b');
  const db = app.firestore();
  after(() => app.delete());

  test('GK45.1-B en Firestore Emulator: evento tardío no revive producto agotado ni eliminado', async () => {
    const uid = 't' + randomUUID();
    const prod = db.doc('Directorio/' + uid + '/productos/pan');
    const pub = db.doc('Directorio/' + uid + '/catalogo_publico/pan');

    await prod.set({ nombre: 'Pan', precio: 2000, stock_actual: 0, stock_piso: 0 });
    await sincronizarProductoPublico(db, uid, 'pan', null, { nombre: 'Pan', precio: 2000, stock_actual: 0 }, 1000);
    assert.equal((await pub.get()).data().disponible, false);

    const r = await sincronizarProductoPublico(db, uid, 'pan', { stock_actual: 10 }, { nombre: 'Pan', precio: 2000, stock_actual: 9, stock_piso: 9 }, 2000);
    assert.equal(r.accion, 'sin_cambios');
    assert.equal((await pub.get()).data().disponible, false);

    await prod.delete();
    await sincronizarProductoPublico(db, uid, 'pan', null, null, 3000);
    assert.equal((await pub.get()).exists, false);
    await sincronizarProductoPublico(db, uid, 'pan', null, { nombre: 'Pan', precio: 2000, stock_actual: 5, stock_piso: 5 }, 4000);
    assert.equal((await pub.get()).exists, false);
  });
}
