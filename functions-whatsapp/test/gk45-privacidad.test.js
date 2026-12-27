'use strict';
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const { proyectarProducto, sincronizarProductoPublico, sincronizarComercio } = require('../src/comercio/catalogoPublico');

function mockDb() {
  const store = new Map();
  let writes = 0, deletes = 0;
  const makeDoc = (path) => ({
    path,
    id: path.split('/').pop(),
    collection: (sub) => makeCol(path + '/' + sub),
    get: async () => ({
      exists: store.has(path),
      id: path.split('/').pop(),
      data: () => store.get(path),
    }),
    set: async (data) => { writes++; store.set(path, data); },
    delete: async () => { deletes++; store.delete(path); },
  });
  const makeCol = (base) => ({
    doc: (id) => makeDoc(base + '/' + id),
    get: async () => {
      const prefix = base + '/';
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
          docs.push({ id: k.slice(prefix.length), data: () => v });
        }
      }
      return { docs };
    },
  });
  return {
    store,
    stats: () => ({ writes, deletes }),
    doc: makeDoc,
    collection: makeCol,
    runTransaction: async (fn) => {
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, data) => ref.set(data),
        delete: (ref) => ref.delete(),
      };
      return fn(tx);
    },
  };
}

test('Proyección pública aplica lista blanca y excluye datos privados del inventario', () => {
  const privado = {
    nombre: 'Café Especial 500g',
    precio: 18500,
    costo: 9200,
    costo_compra: 9200,
    margen: 50.2,
    stock_actual: 42,
    stock_piso: 12,
    stock_bodega: 30,
    stock_reservado: 2,
    minimo: 5,
    ubicacion: 'B1-A4',
    proveedor: 'Tostadora Quindío',
    lotes: [{ id: 'L-01', vence: '2027-01-01' }],
    categoria: 'Café',
    imagen: 'https://www.geokatu.com/img/cafe.webp',
    codigo_barras: '7701234567890',
  };
  const pub = proyectarProducto('cafe_500', privado, 'uid_tienda');
  assert.equal(pub.nombre, 'Café Especial 500g');
  assert.equal(pub.precio, 18500);
  assert.equal(pub.disponible, true);
  assert.equal(pub.agotado, false);
  assert.equal(pub.codigo_barras, '7701234567890');
  for (const secreto of [
    'costo', 'costo_compra', 'margen', 'stock_actual', 'stock_piso',
    'stock_bodega', 'stock_reservado', 'minimo', 'ubicacion', 'proveedor', 'lotes',
  ]) {
    assert.equal(Object.hasOwn(pub, secreto), false, 'No debe exponer ' + secreto);
  }
});

test('Trigger transaccional proyecta disponibilidad desde DB vigente, omite cambios privados y borra en baja lógica', async () => {
  const db = mockDb();
  const base = { nombre: 'Pan de queso', precio: 3500, costo: 1200, stock_actual: 10, stock_piso: 10 };
  await db.doc('Directorio/t1/productos/pan').set(base);
  const w0 = db.stats().writes;

  const r1 = await sincronizarProductoPublico(db, 't1', 'pan', null, base, 1000);
  assert.equal(r1.accion, 'actualizado');
  assert.equal(db.stats().writes, w0 + 1);

  // Cambia stock de 10 a 9 y cambia costo privado -> vista pública idéntica -> 0 escrituras extra
  const cambioPrivado = { ...base, stock_actual: 9, stock_piso: 9, costo: 1400 };
  await db.doc('Directorio/t1/productos/pan').set(cambioPrivado);
  const w1 = db.stats().writes;
  const r2 = await sincronizarProductoPublico(db, 't1', 'pan', base, cambioPrivado, 2000);
  assert.equal(r2.accion, 'sin_cambios');
  assert.equal(db.stats().writes, w1);

  // Stock llega a 0 (todo reservado) -> cambia disponibilidad -> sí actualiza
  const agotado = { ...cambioPrivado, stock_actual: 2, stock_piso: 2, stock_reservado: 2 };
  await db.doc('Directorio/t1/productos/pan').set(agotado);
  const r3 = await sincronizarProductoPublico(db, 't1', 'pan', cambioPrivado, agotado, 3000);
  assert.equal(r3.accion, 'actualizado');
  assert.equal(db.store.get('Directorio/t1/catalogo_publico/pan').disponible, false);
  assert.equal(db.store.get('Directorio/t1/catalogo_publico/pan').agotado, true);

  // Baja lógica -> elimina proyección pública
  await db.doc('Directorio/t1/productos/pan').set({ ...agotado, eliminado: true });
  const r4 = await sincronizarProductoPublico(db, 't1', 'pan', agotado, { ...agotado, eliminado: true }, 4000);
  assert.equal(r4.accion, 'eliminado');
  assert.equal(db.store.has('Directorio/t1/catalogo_publico/pan'), false);
});

test('sincronizarComercio soporta dry-run y limpieza de huérfanos en catalogo_publico', async () => {
  const db = mockDb();
  await db.doc('Directorio/t2/productos/p1').set({ nombre: 'Arepa', precio: 2000, stock_actual: 5 });
  await db.doc('Directorio/t2/catalogo_publico/viejo').set({ id_prod: 'viejo', nombre: 'Viejo', precio: 100 });

  const sim = await sincronizarComercio(db, 't2', { confirmar: false });
  assert.equal(sim.actualizados, 1);
  assert.equal(sim.eliminados, 1);
  assert.equal(db.store.has('Directorio/t2/catalogo_publico/p1'), false);

  const real = await sincronizarComercio(db, 't2', { confirmar: true });
  assert.equal(real.actualizados, 1);
  assert.equal(real.eliminados, 1);
  assert.equal(db.store.has('Directorio/t2/catalogo_publico/p1'), true);
  assert.equal(db.store.has('Directorio/t2/catalogo_publico/viejo'), false);
});

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  test('Reglas GK45-A (emulador)', { skip: true }, () => {});
} else {
  const { randomUUID } = require('node:crypto');
  const app = require('firebase-admin').initializeApp({ projectId: process.env.GCLOUD_PROJECT }, 'gk45a');
  const db = app.firestore();
  after(() => app.delete());

  test('Reglas GK45-A bloquean lectura pública de productos/stock_ubicaciones y permiten catalogo_publico', async () => {
    const uid = 't' + randomUUID();
    await db.doc('Directorio/' + uid + '/productos/cafe').set({ nombre: 'Café', precio: 4000, costo: 1500, stock_actual: 10 });
    await db.doc('Directorio/' + uid + '/productos/cafe/stock_ubicaciones/b1').set({ cantidad: 10 });
    await db.doc('Directorio/' + uid + '/catalogo_publico/cafe').set({ id_prod: 'cafe', nombre: 'Café', precio: 4000, disponible: true });

    const base = 'http://' + process.env.FIRESTORE_EMULATOR_HOST + '/v1/projects/' + process.env.GCLOUD_PROJECT + '/databases/(default)/documents/Directorio/' + uid;
    assert.equal((await fetch(base + '/productos/cafe')).status, 403);
    assert.equal((await fetch(base + '/productos/cafe/stock_ubicaciones/b1')).status, 403);
    assert.equal((await fetch(base + '/catalogo_publico/cafe')).status, 200);

    const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const tok = (u) => enc({ alg: 'none', typ: 'JWT' }) + '.' + enc({ sub: u, user_id: u, aud: process.env.GCLOUD_PROJECT, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600, firebase: { sign_in_provider: 'password' } }) + '.';
    assert.equal((await fetch(base + '/productos/cafe', { headers: { Authorization: 'Bearer ' + tok(uid) } })).status, 200);
    assert.equal((await fetch(base + '/catalogo_publico/cafe', { method: 'PATCH', headers: { Authorization: 'Bearer ' + tok(uid), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { precio: { integerValue: '1' } } }) })).status, 403);
  });
}
