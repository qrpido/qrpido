'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const {
  construirVersionIndice,
  limpiarCacheIndice,
  consultarProductosAcotados,
} = require('../src/comercio/catalogoIndex');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');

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

function crearStorageMemoria() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(String(k), String(v)),
    removeItem: (k) => m.delete(String(k)),
  };
}

function crearEntornoServidorJ1(uid, totalInicial = 5) {
  const raiz = {
    nombre: 'Tienda J1 ' + uid,
    catalogo_version: 1000,
    catalogo_estructura_rev: 10,
    catalogo_json_url: 'https://cdn.test/' + uid + '/catalogo_base_inicial.json',
    disponibilidad_version: 10,
    mapa_precios: {},
  };
  const productos = new Map();
  const catalogoPublico = new Map();
  const blobs = new Map();
  let lecturasCatalogoBuyer = 0;

  for (let i = 1; i <= totalInicial; i++) {
    const id = 'p_' + String(i).padStart(4, '0');
    const p = {
      nombre: i === totalInicial ? `Taladro Final ${i}` : `Articulo Base ${i}`,
      categoria: 'Ferreteria',
      precio: 1000 + i * 10,
      stock_actual: 20,
      stock_piso: 12,
      stock_bodega: 8,
      stock_reservado: 0,
      costo: 500,
      precio_costo: 500,
      margen: 50,
      proveedor: 'Proveedor Secreto SAS',
      activo: true,
      eliminado: false,
    };
    productos.set(id, p);
    catalogoPublico.set(id, {
      id_prod: id,
      nombre: p.nombre,
      precio: p.precio,
      categoria: p.categoria,
      disponible: true,
      agotado: false,
      estado_disponibilidad: 'disponible',
      en_piso_venta: true,
      es_pesable: false,
      orden: 0,
      comercioId: uid,
      disponibilidad_rev: 10,
    });
  }

  blobs.set(raiz.catalogo_json_url, JSON.stringify({
    v: 1000,
    id: uid,
    catalogo_version: 1000,
    catalogo_estructura_rev: 10,
    version_indice: construirVersionIndice({ catalogo_version: 1000, catalogo_estructura_rev: 10 }),
    p: Array.from(catalogoPublico.values()),
  }));

  const db = {
    doc(p) {
      const mDir = /^Directorio\/([^/]+)$/.exec(p);
      const mProd = /^Directorio\/([^/]+)\/productos\/([^/]+)$/.exec(p);
      const mPub = /^Directorio\/([^/]+)\/catalogo_publico\/([^/]+)$/.exec(p);
      return {
        path: p,
        async get() {
          if (mDir && mDir[1] === uid) {
            lecturasCatalogoBuyer += 1;
            return { exists: true, id: uid, data: () => ({ ...raiz }) };
          }
          if (mProd && mProd[1] === uid) {
            lecturasCatalogoBuyer += 1;
            const v = productos.get(mProd[2]);
            return { exists: Boolean(v), id: mProd[2], data: () => (v ? { ...v } : undefined) };
          }
          if (mPub && mPub[1] === uid) {
            const v = catalogoPublico.get(mPub[2]);
            return { exists: Boolean(v), id: mPub[2], data: () => (v ? { ...v } : undefined) };
          }
          return { exists: false, id: p.split('/').pop(), data: () => undefined };
        },
        async set(data, opts) {
          if (mDir && mDir[1] === uid) {
            Object.assign(raiz, data);
            return;
          }
          if (mProd && mProd[1] === uid) {
            productos.set(mProd[2], opts?.merge ? { ...(productos.get(mProd[2]) || {}), ...data } : { ...data });
            return;
          }
          if (mPub && mPub[1] === uid) {
            catalogoPublico.set(mPub[2], { ...data });
          }
        },
        async delete() {
          if (mPub && mPub[1] === uid) catalogoPublico.delete(mPub[2]);
        },
      };
    },
    collection(col) {
      return {
        doc(id) {
          const dirRef = db.doc(`${col}/${id}`);
          return {
            ...dirRef,
            collection(sub) {
              if (sub === 'catalogo_indices') {
                return {
                  doc() {
                    return {
                      async get() {
                        lecturasCatalogoBuyer += 1;
                        return { exists: false, data: () => undefined };
                      },
                    };
                  },
                };
              }
              return {
                doc(pid) {
                  return db.doc(`${col}/${id}/${sub}/${pid}`);
                },
                limit(n) {
                  return {
                    async get() {
                      const arr = Array.from(productos.entries()).slice(0, n);
                      lecturasCatalogoBuyer += Math.max(1, arr.length);
                      return { docs: arr.map(([pid, d]) => ({ id: pid, data: () => ({ ...d }) })) };
                    },
                  };
                },
                async get() {
                  const arr = Array.from(productos.entries());
                  lecturasCatalogoBuyer += Math.max(1, arr.length);
                  return { docs: arr.map(([pid, d]) => ({ id: pid, data: () => ({ ...d }) })) };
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
        delete: (r) => r.delete(),
      };
      return fn(tx);
    },
  };

  const fetchJson = async (url) => {
    const cleanUrl = String(url || '').split('?')[0];
    const raw = blobs.get(cleanUrl);
    if (!raw) throw new Error('JSON_404:' + cleanUrl);
    return JSON.parse(raw);
  };

  const construirDeps = (overrides = {}) => ({
    idNegocio: uid,
    estaEnLinea: () => true,
    leerRaizServidor: async () => ({ exists: true, data: { ...raiz } }),
    leerProductosServidor: async ({ tamanoPagina = 500 } = {}) => {
      const todos = Array.from(productos.entries()).sort(([a], [b]) => a.localeCompare(b));
      const docs = [];
      let paginas = 0;
      let lecturas = 0;
      for (let off = 0; off < todos.length || paginas === 0; off += tamanoPagina) {
        paginas += 1;
        const lote = todos.slice(off, off + tamanoPagina);
        lecturas += Math.max(1, lote.length);
        for (const [id, data] of lote) docs.push({ id, data: { ...data } });
        if (lote.length < tamanoPagina) break;
      }
      return { completo: true, docs, lecturas, paginas };
    },
    subirJson: async ({ ruta, contenido }) => {
      const url = 'https://cdn.test/' + ruta;
      blobs.set(url, contenido);
      return { url, ruta };
    },
    eliminarJsonHuerfano: async (ruta) => {
      blobs.delete('https://cdn.test/' + ruta);
    },
    publicarEnTransaccion: async (fn) =>
      fn({
        leerRaiz: async () => ({ exists: true, data: { ...raiz } }),
        escribirRaiz: async (patch) => Object.assign(raiz, patch),
      }),
    storageLocal: crearStorageMemoria(),
    ...overrides,
  });

  return {
    raiz,
    productos,
    catalogoPublico,
    blobs,
    db,
    fetchJson,
    construirDeps,
    getLecturasBuyer: () => lecturasCatalogoBuyer,
    resetLecturasBuyer: () => { lecturasCatalogoBuyer = 0; },
  };
}

test('GK45.3.3-A J1 · Reproducción exacta del bug de DOT (antes) y corrección autoritativa (después)', async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '../../public/katu/catalogo-publico-policy.mjs')).href);
  const { compilarYPublicarCatalogoAutoritativo } = mod;

  // --- ANTES DEL PARCHE (reproducción fiel del bug J1 encontrado por DOT) ---
  const uidAntes = 'TEST_J1_DOT_ANTES';
  const envAntes = crearEntornoServidorJ1(uidAntes, 25);
  const aguacate = { nombre: 'Aguacate Hass Especial', categoria: 'Frutas', precio: 6500, stock_actual: 15, costo: 3200, activo: true, eliminado: false };
  envAntes.productos.set('p_aguacate', aguacate);
  await sincronizarProductoPublico(envAntes.db, uidAntes, 'p_aguacate', null, aguacate, 2000);

  // Caché local incompleta (omite p_aguacate) pero compilador legado estampa catalogo_estructura_rev vigente del servidor
  const cacheIncompleta = Array.from(envAntes.catalogoPublico.values()).filter((p) => p.id_prod !== 'p_aguacate');
  const selloLegado = 2500;
  const revVigente = envAntes.raiz.catalogo_estructura_rev;
  const urlLegada = 'https://cdn.test/' + uidAntes + '/catalogo_base_bug_j1.json';
  envAntes.blobs.set(urlLegada, JSON.stringify({
    v: selloLegado,
    id: uidAntes,
    catalogo_version: selloLegado,
    catalogo_estructura_rev: revVigente,
    version_indice: construirVersionIndice({ catalogo_version: selloLegado, catalogo_estructura_rev: revVigente }),
    p: cacheIncompleta,
  }));
  envAntes.raiz.catalogo_version = selloLegado;
  envAntes.raiz.catalogo_json_url = urlLegada;

  limpiarCacheIndice(envAntes.db);
  const busqAntes = await consultarProductosAcotados({
    db: envAntes.db,
    comercioId: uidAntes,
    tokens: ['aguacate', 'hass', 'especial'],
    queryNorm: 'aguacate hass especial',
    maxCandidatos: 5,
    fetchJson: envAntes.fetchJson,
  });
  // Bug J1 reproducido: p_aguacate existe en servidor, el JSON incompleto es acreditado como vigente,
  // el producto desaparece de los resultados y el motor declara indiceIncompleto=false
  assert.equal(busqAntes.desdeIndice, true);
  assert.equal(busqAntes.sinCoincidenciaDirecta, true);
  assert.equal(busqAntes.items.some((x) => x.productoId === 'p_aguacate'), false);
  assert.equal(busqAntes.indiceIncompleto, false);

  // --- DESPUÉS DEL PARCHE (compilarYPublicarCatalogoAutoritativo) ---
  const uidDespues = 'TEST_J1_DOT_DESPUES';
  const envDespues = crearEntornoServidorJ1(uidDespues, 25);
  envDespues.productos.set('p_aguacate', aguacate);
  await sincronizarProductoPublico(envDespues.db, uidDespues, 'p_aguacate', null, aguacate, 2000);

  const storageLocalIncompleto = crearStorageMemoria();
  storageLocalIncompleto.setItem('geokatu_catalogo_' + uidDespues, JSON.stringify([{ id_prod: 'p_0001', nombre: 'Solo Uno Local', precio: 999 }]));

  const resComp = await compilarYPublicarCatalogoAutoritativo(
    envDespues.construirDeps({ storageLocal: storageLocalIncompleto }),
  );
  assert.equal(resComp.success, true);
  assert.equal(resComp.publicado, true);
  assert.equal(resComp.total, 26);

  limpiarCacheIndice(envDespues.db);
  const busqDespues = await consultarProductosAcotados({
    db: envDespues.db,
    comercioId: uidDespues,
    tokens: ['aguacate', 'hass', 'especial'],
    queryNorm: 'aguacate hass especial',
    maxCandidatos: 5,
    fetchJson: envDespues.fetchJson,
  });
  assert.equal(busqDespues.desdeIndice, true);
  assert.equal(busqDespues.sinCoincidenciaDirecta, false);
  assert.equal(busqDespues.items.length, 1);
  assert.equal(busqDespues.items[0].productoId, 'p_aguacate');
  assert.equal(busqDespues.indiceIncompleto, false);
});

test('GK45.3.3-A J1 · 11 escenarios obligatorios (caché vacía/incompleta/obsoleta, concurrencia, offline, reintentos, 100/500/2000 y cero campos privados)', async () => {
  const mod = await import(pathToFileURL(path.join(__dirname, '../../public/katu/catalogo-publico-policy.mjs')).href);
  const { compilarYPublicarCatalogoAutoritativo, claveCatalogoPendiente } = mod;

  // 1. Caché local vacía -> compila completo desde servidor y sin campos privados
  {
    const env = crearEntornoServidorJ1('TEST_J1_VACIA', 12);
    const st = crearStorageMemoria();
    const res = await compilarYPublicarCatalogoAutoritativo(env.construirDeps({ storageLocal: st }));
    assert.equal(res.publicado, true);
    assert.equal(res.total, 12);
    const json = JSON.parse(env.blobs.get(res.url));
    assert.equal(json.p.length, 12);
    for (const item of json.p) {
      for (const k of CAMPOS_PRIVADOS) assert.equal(k in item, false, `Campo privado filtrado: ${k}`);
    }
  }

  // 2 y 3. Caché local obsoleta + producto agregado desde otro dispositivo -> servidor prevalece
  {
    const env = crearEntornoServidorJ1('TEST_J1_OBSOLETA', 10);
    env.productos.set('p_0001', { ...env.productos.get('p_0001'), nombre: 'Nombre Nuevo Servidor', precio: 7777 });
    env.productos.set('p_otro_disp', { nombre: 'Bateria Otro Dispositivo', categoria: 'Energia', precio: 45000, stock_actual: 4, costo: 20000, activo: true, eliminado: false });
    await sincronizarProductoPublico(env.db, 'TEST_J1_OBSOLETA', 'p_otro_disp', null, env.productos.get('p_otro_disp'), 3000);
    const st = crearStorageMemoria();
    st.setItem('geokatu_catalogo_TEST_J1_OBSOLETA', JSON.stringify([{ id_prod: 'p_0001', nombre: 'Nombre Viejo Local', precio: 100 }]));
    const res = await compilarYPublicarCatalogoAutoritativo(env.construirDeps({ storageLocal: st }));
    assert.equal(res.publicado, true);
    assert.equal(res.total, 11);
    const json = JSON.parse(env.blobs.get(res.url));
    const p1 = json.p.find((x) => x.id_prod === 'p_0001');
    const pOtro = json.p.find((x) => x.id_prod === 'p_otro_disp');
    assert.equal(p1.nombre, 'Nombre Nuevo Servidor');
    assert.equal(p1.precio, 7777);
    assert.ok(pOtro);
  }

  // 4. Producto eliminado durante la compilación -> descarta snapshot, reintenta y publica limpio
  {
    const env = crearEntornoServidorJ1('TEST_J1_ELIM_CONC', 10);
    let vez = 0;
    const baseDeps = env.construirDeps();
    const res = await compilarYPublicarCatalogoAutoritativo({
      ...baseDeps,
      leerProductosServidor: async (opts) => {
        vez += 1;
        const r = await baseDeps.leerProductosServidor(opts);
        if (vez === 1) {
          env.productos.set('p_0005', { ...env.productos.get('p_0005'), eliminado: true });
          env.raiz.catalogo_estructura_rev = 99;
        }
        return r;
      },
    });
    assert.equal(res.publicado, true);
    assert.equal(res.intentos, 2);
    assert.equal(res.reintentos, 1);
    assert.equal(res.total, 9);
    const json = JSON.parse(env.blobs.get(res.url));
    assert.equal(json.p.some((x) => x.id_prod === 'p_0005'), false);
    assert.equal(json.catalogo_estructura_rev, 99);
  }

  // 5. Modificación concurrente durante la publicación (publicación antigua NO sobrescribe posterior y borra huérfano)
  {
    const env = crearEntornoServidorJ1('TEST_J1_PUB_CONC', 8);
    const urlInicialValida = env.raiz.catalogo_json_url;
    let rutaHuerfanaEliminada = null;
    const baseDeps = env.construirDeps();
    const res = await compilarYPublicarCatalogoAutoritativo({
      ...baseDeps,
      ahoraMs: () => 1500,
      eliminarJsonHuerfano: async (r) => {
        rutaHuerfanaEliminada = r;
        await baseDeps.eliminarJsonHuerfano(r);
      },
      publicarEnTransaccion: async (fn) => {
        env.raiz.catalogo_version = 5000;
        env.raiz.catalogo_json_url = 'https://cdn.test/TEST_J1_PUB_CONC/catalogo_mas_reciente.json';
        return baseDeps.publicarEnTransaccion(fn);
      },
    });
    assert.equal(res.publicado, false);
    assert.equal(res.conservoUltimoValido, true);
    assert.equal(res.motivo, 'publicacion_obsoleta_descartada');
    assert.equal(env.raiz.catalogo_version, 5000);
    assert.equal(env.raiz.catalogo_json_url, 'https://cdn.test/TEST_J1_PUB_CONC/catalogo_mas_reciente.json');
    assert.ok(rutaHuerfanaEliminada);
    assert.ok(env.blobs.has(urlInicialValida));
  }

  // 6. Desconexión durante la lectura y offline -> conserva último válido y marca pendiente
  {
    const env = crearEntornoServidorJ1('TEST_J1_OFFLINE', 10);
    const st = crearStorageMemoria();
    const urlAntes = env.raiz.catalogo_json_url;
    const verAntes = env.raiz.catalogo_version;

    const rOff = await compilarYPublicarCatalogoAutoritativo(
      env.construirDeps({ estaEnLinea: () => false, storageLocal: st }),
    );
    assert.equal(rOff.publicado, false);
    assert.equal(rOff.pendiente, true);
    assert.equal(rOff.conservoUltimoValido, true);
    assert.equal(env.raiz.catalogo_json_url, urlAntes);
    assert.equal(env.raiz.catalogo_version, verAntes);
    assert.ok(JSON.parse(st.getItem(claveCatalogoPendiente('TEST_J1_OFFLINE'))).pendiente === true);

    const rDrop = await compilarYPublicarCatalogoAutoritativo(
      env.construirDeps({
        storageLocal: st,
        leerProductosServidor: async () => { throw new Error('NETWORK_LOST_MID_PAGE'); },
      }),
    );
    assert.equal(rDrop.publicado, false);
    assert.equal(rDrop.pendiente, true);
    assert.equal(rDrop.conservoUltimoValido, true);
    assert.equal(rDrop.motivo, 'error_lectura_servidor');
    assert.equal(env.raiz.catalogo_json_url, urlAntes);
    assert.equal(env.raiz.catalogo_version, verAntes);
  }

  // 7. Reintentos agotados -> conserva último válido y marca pendiente
  {
    const env = crearEntornoServidorJ1('TEST_J1_REINTENTOS', 10);
    const st = crearStorageMemoria();
    const urlAntes = env.raiz.catalogo_json_url;
    const baseDeps = env.construirDeps({ storageLocal: st, maxIntentos: 3 });
    const res = await compilarYPublicarCatalogoAutoritativo({
      ...baseDeps,
      leerProductosServidor: async (opts) => {
        const r = await baseDeps.leerProductosServidor(opts);
        env.raiz.catalogo_estructura_rev += 1;
        return r;
      },
    });
    assert.equal(res.publicado, false);
    assert.equal(res.pendiente, true);
    assert.equal(res.conservoUltimoValido, true);
    assert.equal(res.intentos, 3);
    assert.equal(res.motivo, 'reintentos_agotados_cambio_concurrente');
    assert.equal(env.raiz.catalogo_json_url, urlAntes);
    assert.ok(JSON.parse(st.getItem(claveCatalogoPendiente('TEST_J1_REINTENTOS'))).pendiente === true);
  }

  // 8. Catálogos de 100, 500 y 2.000 referencias: coste editorial concentrado al publicar, comprador mantiene 2 frío / 1 caliente
  for (const n of [100, 500, 2000]) {
    const uid = `TEST_J1_SCALE_${n}`;
    const env = crearEntornoServidorJ1(uid, n);
    const res = await compilarYPublicarCatalogoAutoritativo(env.construirDeps({ tamanoPagina: 500 }));
    assert.equal(res.publicado, true);
    assert.equal(res.total, n);
    assert.equal(res.lecturasEditorial.productos, n);
    assert.equal(res.lecturasEditorial.estimadas, n + 3);

    limpiarCacheIndice(env.db);
    env.resetLecturasBuyer();
    const bFrio = await consultarProductosAcotados({
      db: env.db,
      comercioId: uid,
      tokens: ['taladro', 'final', String(n)],
      queryNorm: `taladro final ${n}`,
      maxCandidatos: 5,
      fetchJson: env.fetchJson,
    });
    assert.equal(bFrio.desdeIndice, true);
    assert.equal(bFrio.sinCoincidenciaDirecta, false);
    assert.equal(bFrio.items.length, 1);
    assert.equal(bFrio.items[0].productoId, 'p_' + String(n).padStart(4, '0'));
    assert.equal(bFrio.indiceIncompleto, false);
    assert.ok(env.getLecturasBuyer() <= 2, `Comprador frío en ${n} SKUs excedió 2 lecturas: ${env.getLecturasBuyer()}`);

    env.resetLecturasBuyer();
    const bCaliente = await consultarProductosAcotados({
      db: env.db,
      comercioId: uid,
      tenant: { ...env.raiz },
      tokens: ['taladro', 'final', String(n)],
      queryNorm: `taladro final ${n}`,
      maxCandidatos: 5,
      fetchJson: env.fetchJson,
    });
    assert.equal(bCaliente.desdeIndice, true);
    assert.equal(bCaliente.sinCoincidenciaDirecta, false);
    assert.equal(bCaliente.items.length, 1);
    assert.equal(bCaliente.items[0].productoId, 'p_' + String(n).padStart(4, '0'));
    assert.equal(env.getLecturasBuyer(), 1, `Comprador caliente en ${n} SKUs debe consumir 1 lectura`);
  }

  // 9. Coherencia de catalogo_estructura_rev en catalogoPublico.js
  {
    const uid = 'TEST_J1_REV_COHERENTE';
    const env = crearEntornoServidorJ1(uid, 2);
    const revBase = env.raiz.catalogo_estructura_rev;

    const p1Antes = { ...env.productos.get('p_0001') };
    const p1Precio = { ...p1Antes, precio: p1Antes.precio + 500 };
    env.productos.set('p_0001', p1Precio);
    const rPrecio = await sincronizarProductoPublico(env.db, uid, 'p_0001', p1Antes, p1Precio, 4000);
    assert.equal(rPrecio.accion, 'actualizado');
    assert.equal(rPrecio.catalogo_estructura_rev, undefined);
    assert.equal(env.raiz.catalogo_estructura_rev, revBase);

    const p1Nombre = { ...p1Precio, nombre: 'Taladro Inalambrico Pro' };
    env.productos.set('p_0001', p1Nombre);
    const rNombre = await sincronizarProductoPublico(env.db, uid, 'p_0001', p1Precio, p1Nombre, 5000);
    assert.equal(rNombre.accion, 'actualizado');
    assert.ok(rNombre.catalogo_estructura_rev > revBase);
    assert.equal(env.raiz.catalogo_estructura_rev, rNombre.catalogo_estructura_rev);
  }

  // 10. Verificación estática en public/core-db.js: prohibido leer geokatu_catalogo_ dentro de compilarCatalogoJSON
  const coreSrc = fs.readFileSync(path.join(__dirname, '../../public/core-db.js'), 'utf8');
  const iniComp = coreSrc.indexOf('compilarCatalogoJSON: async');
  const finComp = coreSrc.indexOf('guardarProducto: async', iniComp);
  const cuerpoComp = coreSrc.slice(iniComp, finComp);
  assert.ok(cuerpoComp.includes('compilarYPublicarCatalogoAutoritativo'));
  assert.ok(cuerpoComp.includes('getDocFromServer'));
  assert.ok(cuerpoComp.includes('getDocsFromServer'));
  assert.ok(cuerpoComp.includes('runTransaction'));
  assert.equal(cuerpoComp.includes('geokatu_catalogo_'), false, 'compilarCatalogoJSON no debe leer localStorage de catálogo');
});
