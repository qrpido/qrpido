'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');
const { compilarYPublicarCatalogoServidor } = require('../src/comercio/compiladorServidor');
const { comercio: portalComercio } = require('../src/comercio/portal');
const { handler: crearPortalHandler } = require('../src/v11/portal');
const { reservar, vencerConResumen } = require('../src/comercio/pedidos');

const CAMPOS_PRIVADOS = [
  'costo',
  'precio_costo',
  'margen',
  'proveedor',
  'stock_actual',
  'stock_piso',
  'stock_bodega',
  'stock_reservado',
];

function crearDbMemoriaK1(uid, productosIniciales = []) {
  const raiz = {
    nombre: 'Comercio K1 ' + uid,
    catalogo_version: 100,
    catalogo_estructura_rev: 10,
    disponibilidad_version: 10,
    precios_version: 200,
    catalogo_json_url: 'https://storage.test/' + uid + '/catalogo_base_100_init.json',
    catalogo_json_ruta: 'productos/' + uid + '/catalogo_base_100_init.json',
    catalogo_json_historial: ['productos/' + uid + '/catalogo_base_100_init.json'],
    mapa_precios: {},
  };
  const productos = new Map();
  const catalogoPublico = new Map();
  const admins = new Map();
  const storageObjetos = new Map();
  storageObjetos.set(raiz.catalogo_json_ruta, JSON.stringify({ id: uid, v: 100, p: [] }));

  for (const p of productosIniciales) {
    productos.set(p.id, { ...p });
    const disponible = Number(p.stock_actual || 0) - Number(p.stock_reservado || 0) > 0;
    catalogoPublico.set(p.id, {
      id_prod: p.id,
      nombre: p.nombre,
      precio: p.precio,
      categoria: p.categoria || 'General',
      disponible,
      agotado: !disponible,
      estado_disponibilidad: disponible ? 'disponible' : 'agotado',
      en_piso_venta: disponible,
      es_pesable: false,
      orden: 0,
      comercioId: uid,
      disponibilidad_rev: 10,
    });
    raiz.mapa_precios[p.id] = [p.precio, disponible ? 0 : 1];
  }

  function mergeDoc(target, patch) {
    for (const [k, v] of Object.entries(patch || {})) {
      if (k === 'mapa_precios' && v && typeof v === 'object' && !Array.isArray(v)) {
        target.mapa_precios = Object.assign({}, target.mapa_precios || {}, v);
      } else {
        target[k] = v;
      }
    }
  }

  function makeRef(ruta) {
    const mDir = /^Directorio\/([^/]+)$/.exec(ruta);
    const mProd = /^Directorio\/([^/]+)\/productos\/([^/]+)$/.exec(ruta);
    const mPub = /^Directorio\/([^/]+)\/catalogo_publico\/([^/]+)$/.exec(ruta);
    const mAdm = /^Usuarios_Admin\/([^/]+)$/.exec(ruta);
    return {
      path: ruta,
      async get() {
        if (mDir && mDir[1] === uid) {
          return {
            id: uid,
            exists: true,
            data: () => ({
              ...raiz,
              mapa_precios: { ...raiz.mapa_precios },
              catalogo_json_historial: [...(raiz.catalogo_json_historial || [])],
            }),
          };
        }
        if (mProd && mProd[1] === uid) {
          const d = productos.get(mProd[2]);
          return { id: mProd[2], exists: Boolean(d), data: () => (d ? { ...d } : undefined) };
        }
        if (mPub && mPub[1] === uid) {
          const d = catalogoPublico.get(mPub[2]);
          return { id: mPub[2], exists: Boolean(d), data: () => (d ? { ...d } : undefined) };
        }
        if (mAdm) {
          const d = admins.get(mAdm[1]);
          return { id: mAdm[1], exists: Boolean(d), data: () => (d ? { ...d } : undefined) };
        }
        return { id: ruta.split('/').pop(), exists: false, data: () => undefined };
      },
      async set(patch, opts = {}) {
        if (mDir && mDir[1] === uid) {
          if (opts.merge) {
            if (patch.catalogo_json_url && patch.mapa_precios) {
              const copia = { ...patch };
              raiz.mapa_precios = { ...patch.mapa_precios };
              delete copia.mapa_precios;
              Object.assign(raiz, copia);
            } else {
              mergeDoc(raiz, patch);
            }
          } else {
            Object.keys(raiz).forEach((k) => delete raiz[k]);
            Object.assign(raiz, patch);
          }
          return;
        }
        if (mProd && mProd[1] === uid) {
          const prev = productos.get(mProd[2]) || {};
          productos.set(mProd[2], opts.merge ? { ...prev, ...patch } : { ...patch });
          return;
        }
        if (mPub && mPub[1] === uid) {
          const prev = catalogoPublico.get(mPub[2]) || {};
          catalogoPublico.set(mPub[2], opts.merge ? { ...prev, ...patch } : { ...patch });
        }
      },
      async update(patch) {
        return this.set(patch, { merge: true });
      },
      async delete() {
        if (mPub && mPub[1] === uid) catalogoPublico.delete(mPub[2]);
        if (mProd && mProd[1] === uid) productos.delete(mProd[2]);
      },
    };
  }

  const db = {
    doc: (ruta) => makeRef(ruta),
    collection(col) {
      assert.equal(col, 'Directorio');
      return {
        doc() {
          return {
            collection(sub) {
              assert.equal(sub, 'productos');
              return {
                orderBy() {
                  let afterId = null;
                  const build = () => ({
                    startAfter(cursor) {
                      afterId = typeof cursor === 'string' ? cursor : cursor?.id;
                      return build();
                    },
                    limit(n) {
                      return {
                        async get() {
                          const keys = Array.from(productos.keys()).sort();
                          const start = afterId ? keys.findIndex((k) => k > afterId) : 0;
                          const slice = start === -1 ? [] : keys.slice(start, start + n);
                          return {
                            docs: slice.map((k) => ({ id: k, data: () => ({ ...productos.get(k) }) })),
                          };
                        },
                      };
                    },
                  });
                  return build();
                },
              };
            },
          };
        },
      };
    },
    async runTransaction(fn) {
      const tx = {
        get: (r) => r.get(),
        set: (r, d, o) => r.set(d, o),
        update: (r, d) => r.update(d),
        delete: (r) => r.delete(),
      };
      return fn(tx);
    },
  };

  const eliminados = [];
  const subidos = [];
  const subirJsonOverride = async ({ ruta, contenido }) => {
    storageObjetos.set(ruta, contenido);
    subidos.push(ruta);
    return { url: 'https://storage.test/' + ruta, ruta };
  };
  const eliminarObjetoOverride = async (ruta) => {
    eliminados.push(ruta);
    storageObjetos.delete(ruta);
  };

  return {
    db,
    raiz,
    productos,
    catalogoPublico,
    admins,
    storageObjetos,
    subidos,
    eliminados,
    subirJsonOverride,
    eliminarObjetoOverride,
  };
}

test('GK45.3.4-A K1-A y K1-B · Precio cambia ($1.000->$1.500) y stock se agota (10->0) durante subida sin sobrescribir ni retroceder versiones', async () => {
  // K1-A: Cambio de precio durante subida (reproducción exacta de Astra)
  {
    const uid = 'TEST_K1A_PRECIO';
    const env = crearDbMemoriaK1(uid, [
      { id: 'pan', nombre: 'Pan Artesanal', precio: 1000, stock_actual: 10, stock_reservado: 0, costo: 400, proveedor: 'Sec', activo: true, eliminado: false },
    ]);
    let reloj = 200;
    let disparoCambio = false;

    const res = await compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => { reloj += 5; return reloj; },
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !disparoCambio) {
          disparoCambio = true;
          const antes = { ...env.productos.get('pan') };
          const despues = { ...antes, precio: 1500 };
          env.productos.set('pan', despues);
          await sincronizarProductoPublico(env.db, uid, 'pan', antes, despues, 300);
          assert.equal(env.raiz.precios_version, 300);
          assert.deepEqual(env.raiz.mapa_precios.pan, [1500, 0]);
        }
      },
    });

    assert.equal(res.publicado, true);
    assert.equal(res.intentos, 2, 'Debe descartar el intento 1 con precio $1.000 y reintentar');
    assert.equal(env.eliminados.length, 1, 'Debe eliminar el JSON huérfano obsoleto de Storage');
    assert.deepEqual(env.raiz.mapa_precios.pan, [1500, 0], 'mapa_precios debe reflejar el precio vigente $1.500');
    assert.ok(env.raiz.precios_version > 300, 'precios_version jamás puede retroceder por debajo de 300');
    const jsonPublicado = JSON.parse(env.storageObjetos.get(res.ruta));
    assert.equal(jsonPublicado.p[0].precio, 1500);
    for (const campo of CAMPOS_PRIVADOS) {
      assert.equal(Object.hasOwn(jsonPublicado.p[0], campo), false, 'Cero campos privados en JSON');
    }
  }

  // K1-B: Agotamiento durante subida (stock 10 -> 0)
  {
    const uid = 'TEST_K1B_AGOTADO';
    const env = crearDbMemoriaK1(uid, [
      { id: 'leche', nombre: 'Leche Entera', precio: 4200, stock_actual: 10, stock_reservado: 0, costo: 2100, activo: true, eliminado: false },
    ]);
    let disparoAgote = false;

    const res = await compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => 500,
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !disparoAgote) {
          disparoAgote = true;
          const antes = { ...env.productos.get('leche') };
          const despues = { ...antes, stock_actual: 0 };
          env.productos.set('leche', despues);
          await sincronizarProductoPublico(env.db, uid, 'leche', antes, despues, 600);
          assert.deepEqual(env.raiz.mapa_precios.leche, [4200, 1]);
        }
      },
    });

    assert.equal(res.publicado, true);
    assert.equal(res.intentos, 2);
    assert.equal(env.eliminados.length, 1);
    assert.deepEqual(env.raiz.mapa_precios.leche, [4200, 1], 'No puede reactivar disponibilidad de un producto agotado');
    const jsonPublicado = JSON.parse(env.storageObjetos.get(res.ruta));
    assert.equal(jsonPublicado.p[0].agotado, true);
    assert.equal(jsonPublicado.p[0].disponible, false);
  }
});

test('GK45.3.4-A K1 · Reserva, liberación, dos publicaciones concurrentes, publicación antigua después de nueva y error Storage', async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '../../public/katu/catalogo-publico-policy.mjs')).href);
  const { compilarYPublicarCatalogoAutoritativo } = mod;

  // 1. Reserva que agota durante compilación (disponibilidad_version cambia)
  {
    const uid = 'TEST_K1_RESERVA';
    const env = crearDbMemoriaK1(uid, [
      { id: 'cafe', nombre: 'Café', precio: 12000, stock_actual: 2, stock_reservado: 0, activo: true, eliminado: false },
    ]);
    let reservo = false;
    const res = await compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => 1000,
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
      onDespuesDePaginar: async ({ intento }) => {
        if (intento === 1 && !reservo) {
          reservo = true;
          const antes = { ...env.productos.get('cafe') };
          const despues = { ...antes, stock_reservado: 2 };
          env.productos.set('cafe', despues);
          await sincronizarProductoPublico(env.db, uid, 'cafe', antes, despues, 1200);
        }
      },
    });
    assert.equal(res.publicado, true);
    assert.equal(res.intentos, 2);
    assert.deepEqual(env.raiz.mapa_precios.cafe, [12000, 1]);
  }

  // 2. Liberación que reactiva stock durante compilación
  {
    const uid = 'TEST_K1_LIBERA';
    const env = crearDbMemoriaK1(uid, [
      { id: 'cafe', nombre: 'Café', precio: 12000, stock_actual: 2, stock_reservado: 2, activo: true, eliminado: false },
    ]);
    let libero = false;
    const res = await compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => 2000,
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !libero) {
          libero = true;
          const antes = { ...env.productos.get('cafe') };
          const despues = { ...antes, stock_reservado: 0 };
          env.productos.set('cafe', despues);
          await sincronizarProductoPublico(env.db, uid, 'cafe', antes, despues, 2300);
        }
      },
    });
    assert.equal(res.publicado, true);
    assert.equal(res.intentos, 2);
    assert.deepEqual(env.raiz.mapa_precios.cafe, [12000, 0]);
  }

  // 3. Dos publicaciones concurrentes y publicación antigua intentando cerrar después de una nueva
  {
    const uid = 'TEST_K1_CONCURRENTE';
    const env = crearDbMemoriaK1(uid, [
      { id: 'arroz', nombre: 'Arroz', precio: 5000, stock_actual: 5, stock_reservado: 0, activo: true, eliminado: false },
    ]);
    let resolverPausaA;
    const pausaA = new Promise((r) => { resolverPausaA = r; });

    const pubAntigua = compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => 3000,
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
      onAntesDeTransaccion: async () => { await pausaA; },
    });

    const pubNueva = await compilarYPublicarCatalogoServidor({
      db: env.db,
      uid,
      ahoraMs: () => 4000,
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
    });
    assert.equal(pubNueva.publicado, true);
    assert.equal(env.raiz.catalogo_version, 4000);
    const urlVigente = env.raiz.catalogo_json_url;

    resolverPausaA();
    const resAntigua = await pubAntigua;
    assert.equal(resAntigua.publicado, false);
    assert.equal(resAntigua.motivo, 'publicacion_obsoleta_descartada');
    assert.equal(resAntigua.conservoUltimoValido, true);
    assert.equal(env.raiz.catalogo_version, 4000, 'Conserva versión 4000 más reciente');
    assert.equal(env.raiz.catalogo_json_url, urlVigente, 'Conserva URL válida más reciente');
    assert.ok(env.eliminados.length >= 1, 'Elimina el objeto huérfano de la publicación obsoleta');
  }

  // 4. Error de permisos Storage conserva último catálogo válido
  {
    const uid = 'TEST_K2_STORAGE_DENIED';
    const raiz = {
      catalogo_version: 500,
      catalogo_estructura_rev: 5,
      disponibilidad_version: 500,
      precios_version: 500,
      catalogo_json_url: 'https://storage.test/' + uid + '/valido_500.json',
    };
    const res = await compilarYPublicarCatalogoAutoritativo({
      idNegocio: uid,
      leerRaizServidor: async () => ({ exists: true, data: { ...raiz } }),
      leerProductosServidor: async () => ({ completo: true, docs: [{ id: 'p1', data: { nombre: 'Item', precio: 1000, activo: true } }], lecturas: 1, paginas: 1 }),
      subirJson: async () => {
        const err = new Error('Firebase Storage: User does not have permission to access object (storage/unauthorized)');
        err.code = 'storage/unauthorized';
        throw err;
      },
      publicarEnTransaccion: async () => { throw new Error('No debe abrir transacción si Storage falló'); },
    });
    assert.equal(res.publicado, false);
    assert.equal(res.motivo, 'error_permisos_storage');
    assert.equal(res.conservoUltimoValido, true);
    assert.equal(res.pendiente, true);
    assert.equal(raiz.catalogo_json_url, 'https://storage.test/' + uid + '/valido_500.json');
  }
});

test('GK45.3.4-A K2 y K3 · Publicación desde servidor vía waPortalApi, storage.rules cerrado, retención de 3 versiones e importación masiva sin recompilaciones', async () => {
  // 1. Verificar que storage.rules NO abre application/json al cliente
  const rulesTxt = fs.readFileSync(path.join(__dirname, '../../storage.rules'), 'utf8');
  assert.ok(rulesTxt.includes('match /productos/{negocioId}/{allPaths=**}'));
  assert.ok(rulesTxt.includes("request.resource.contentType.matches('image/.*')"));
  assert.equal(rulesTxt.includes('application/json'), false, 'storage.rules no debe abrir escritura JSON al cliente');

  // 2. Publicación autenticada vía waPortalApi (dueño permitido, tercero bloqueado)
  const uid = 'TEST_K2_FICTICIO';
  const env = crearDbMemoriaK1(uid, [
    { id: 'p1', nombre: 'Empanada', precio: 3000, stock_actual: 20, stock_reservado: 0, costo: 1100, margen: 63, proveedor: 'Interno', activo: true, eliminado: false },
    { id: 'p2', nombre: 'Avena', precio: 4500, stock_actual: 15, stock_reservado: 0, costo: 1500, activo: true, eliminado: false },
  ]);

  const portalHandler = crearPortalHandler({
    db: env.db,
    key: () => 'clave_test_k2',
    box: { portal: async () => ({}) },
    verify: async (tok) => (tok === 'tok_dueno' ? { uid } : tok === 'tok_ajeno' ? { uid: 'intruso_99' } : null),
    verifyAppCheck: async () => ({}),
    subirJsonOverride: env.subirJsonOverride,
    eliminarObjetoOverride: env.eliminarObjetoOverride,
  });

  const invocar = async (token, body) => {
    let statusCode = 200;
    let payload = null;
    const req = {
      method: 'POST',
      path: '/api/wa/v11/comercio',
      body,
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      is: (t) => t === 'application/json',
      get: (h) => req.headers[String(h).toLowerCase()] || '',
    };
    const res = {
      set: () => {},
      status: (c) => { statusCode = c; return res; },
      json: (j) => { payload = j; return res; },
    };
    await portalHandler(req, res);
    return { statusCode, payload };
  };

  const resAjeno = await invocar('tok_ajeno', { accion: 'compilar_catalogo', sede: uid });
  assert.equal(resAjeno.statusCode, 400);
  assert.equal(resAjeno.payload.error, 'PERMISO_DENEGADO');

  const resDueno = await invocar('tok_dueno', { accion: 'compilar_catalogo', sede: uid });
  assert.equal(resDueno.statusCode, 200);
  assert.equal(resDueno.payload.ok, true);
  assert.equal(resDueno.payload.publicado, true);
  assert.equal(resDueno.payload.fuente, 'servidor_autoritativo');
  assert.equal(resDueno.payload.total, 2);
  const publicado = JSON.parse(env.storageObjetos.get(resDueno.payload.ruta));
  assert.equal(publicado.p.length, 2);
  for (const prod of publicado.p) {
    for (const campo of CAMPOS_PRIVADOS) {
      assert.equal(Object.hasOwn(prod, campo), false, 'Campo privado filtrado en servidor: ' + campo);
    }
  }

  // 3. K3: Retención y limpieza selectiva (publicar 5 versiones -> conserva últimas 3, limpia las viejas)
  for (let i = 1; i <= 4; i++) {
    const r = await portalComercio(env.db, uid, { accion: 'compilar_catalogo', conservarVersiones: 3 }, {
      session: { uid },
      subirJsonOverride: env.subirJsonOverride,
      eliminarObjetoOverride: env.eliminarObjetoOverride,
    });
    assert.equal(r.publicado, true);
  }
  assert.equal(env.raiz.catalogo_json_historial.length, 3, 'Debe conservar exactamente 3 versiones válidas');
  assert.equal(env.storageObjetos.size, 3, 'Storage debe conservar solo las 3 versiones recientes');
  assert.ok(env.eliminados.length >= 3, 'Debe haber limpiado versiones históricas antiguas');

  // 4. K3: Verificar en core-db.js y comercio.mjs
  const coreDbSrc = fs.readFileSync(path.join(__dirname, '../../public/core-db.js'), 'utf8');
  assert.ok(coreDbSrc.includes('importarProductosLote:'), 'core-db.js expone importarProductosLote');
  assert.ok(coreDbSrc.includes("accion: 'compilar_catalogo'"), 'core-db.js prioriza compilación desde servidor');
  assert.ok(coreDbSrc.includes('_compilacionesEnVuelo'), 'core-db.js aplica coalescencia single-flight');
  assert.ok(coreDbSrc.includes('omitirCompilacion'), 'guardarProducto permite diferir compilación en lotes');
  const comercioMjs = fs.readFileSync(path.join(__dirname, '../../public/katu/comercio.mjs'), 'utf8');
  assert.ok(comercioMjs.includes("'compilar_catalogo'"), 'comercio.mjs admite compilar_catalogo por sede');
});

test('GK45.3.4-A Emulator · Consistencia real de las 4 revisiones en Firestore Emulator ante precio, agotamiento, reserva y liberación', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('Requiere FIRESTORE_EMULATOR_HOST activo');
    return;
  }
  const admin = require('firebase-admin');
  const appName = 'gk45_3_4_a_emu_' + Date.now();
  const app = admin.initializeApp({ projectId: 'demo-geo-katu' }, appName);
  const db = app.firestore();
  const uid = 'TEST_K1_EMU_' + Date.now();
  const blobs = new Map();
  const eliminados = [];

  try {
    await db.doc('Directorio/' + uid).set({
      nombre: 'Tienda Emulador K1',
      catalogo_version: 100,
      catalogo_estructura_rev: 10,
      disponibilidad_version: 10,
      precios_version: 200,
      catalogo_json_url: 'https://storage.test/' + uid + '/init.json',
      mapa_precios: { pan: [1000, 0] },
    });
    await db.doc('gk_suscripciones/' + uid).set({ plan: "base", estado: 'activa', hasta: Date.now() + 30 * 86400000 });
    await db.doc('Directorio/' + uid + '/productos/pan').set({
      nombre: 'Pan Emulador',
      precio: 1000,
      stock_actual: 5,
      stock_reservado: 0,
      costo: 350,
      activo: true,
      eliminado: false,
      moneda: 'COP',
    });

    // K1-A en Firestore Emulator real: cambio de precio 1000 -> 1500 durante subida
    let disparo = false;
    const res1 = await compilarYPublicarCatalogoServidor({
      db,
      uid,
      ahoraMs: () => 250,
      subirJsonOverride: async ({ ruta, contenido }) => {
        blobs.set(ruta, contenido);
        return { url: 'https://storage.test/' + ruta, ruta };
      },
      eliminarObjetoOverride: async (ruta) => {
        eliminados.push(ruta);
        blobs.delete(ruta);
      },
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !disparo) {
          disparo = true;
          const antes = (await db.doc('Directorio/' + uid + '/productos/pan').get()).data();
          await db.doc('Directorio/' + uid + '/productos/pan').update({ precio: 1500 });
          await sincronizarProductoPublico(db, uid, 'pan', antes, { ...antes, precio: 1500 }, 300);
        }
      },
    });
    assert.equal(res1.publicado, true);
    assert.equal(res1.intentos, 2);
    assert.equal(eliminados.length, 1);
    const dirTras1 = (await db.doc('Directorio/' + uid).get()).data();
    assert.deepEqual(dirTras1.mapa_precios.pan, [1500, 0]);
    assert.ok(dirTras1.precios_version > 300);

    // K1-B + Reserva real vía pedidos.reservar agotando las 5 unidades durante subida
    let disparoReserva = false;
    const res2 = await compilarYPublicarCatalogoServidor({
      db,
      uid,
      ahoraMs: () => 400,
      subirJsonOverride: async ({ ruta, contenido }) => {
        blobs.set(ruta, contenido);
        return { url: 'https://storage.test/' + ruta, ruta };
      },
      eliminarObjetoOverride: async (ruta) => {
        eliminados.push(ruta);
        blobs.delete(ruta);
      },
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !disparoReserva) {
          disparoReserva = true;
          const antes = (await db.doc('Directorio/' + uid + '/productos/pan').get()).data();
          await reservar({
            db,
            uid,
            chat: 'chat_k1_emu',
            nonce: 'nonce_k1_emu_1',
            lineas: [['pan', 5, 1500]],
            nowMs: 500,
          });
          const despues = (await db.doc('Directorio/' + uid + '/productos/pan').get()).data();
          await sincronizarProductoPublico(db, uid, 'pan', antes, despues, 550);
        }
      },
    });
    assert.equal(res2.publicado, true);
    assert.equal(res2.intentos, 2);
    const dirTras2 = (await db.doc('Directorio/' + uid).get()).data();
    assert.deepEqual(dirTras2.mapa_precios.pan, [1500, 1], 'Tras reserva agotadora, mapa_precios debe quedar agotado');
    assert.ok(dirTras2.disponibilidad_version > 550);

    // Liberación real vía vencerConResumen reactivando disponibilidad durante subida
    let disparoLib = false;
    const res3 = await compilarYPublicarCatalogoServidor({
      db,
      uid,
      ahoraMs: () => 700,
      subirJsonOverride: async ({ ruta, contenido }) => {
        blobs.set(ruta, contenido);
        return { url: 'https://storage.test/' + ruta, ruta };
      },
      eliminarObjetoOverride: async (ruta) => {
        eliminados.push(ruta);
        blobs.delete(ruta);
      },
      onAntesDeTransaccion: async ({ intento }) => {
        if (intento === 1 && !disparoLib) {
          disparoLib = true;
          const antes = (await db.doc('Directorio/' + uid + '/productos/pan').get()).data();
          await vencerConResumen(db, 500 + 30 * 60 * 1000);
          const despues = (await db.doc('Directorio/' + uid + '/productos/pan').get()).data();
          await sincronizarProductoPublico(db, uid, 'pan', antes, despues, 800);
        }
      },
    });
    assert.equal(res3.publicado, true);
    assert.equal(res3.intentos, 2);
    const dirTras3 = (await db.doc('Directorio/' + uid).get()).data();
    assert.deepEqual(dirTras3.mapa_precios.pan, [1500, 0], 'Tras liberación, mapa_precios debe reactivar disponibilidad');
    assert.ok(dirTras3.disponibilidad_version > 800);
  } finally {
    await app.delete();
  }
});
