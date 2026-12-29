'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { consultarCatalogoDeterminista, COLECCIONES_V12 } = require('../src/v12/commercialEngine');
const { manejarCatalogoV11 } = require('../src/v11/catalogoEngine');
const { consultarProductosAcotados, limpiarCacheIndice } = require('../src/comercio/catalogoIndex');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');
const { ejecutarBarridoRetomas } = require('../src/v12/retomaScheduler');
const {
  CAMPOS_EFICIENCIA,
  crearAcumuladorTelemetria,
  aplicarTelemetriaEnBatch,
  leerUsoPeriodo,
  formatearCsvResumen,
} = require('../src/telemetry/usageCounters');

const POLICY_URL = pathToFileURL(path.join(process.cwd(), 'public/katu/catalogo-publico-policy.mjs')).href;

function crearDbInstrumentadaCatalogo(totalProductos, { conUrlJson = true } = {}) {
  const mapaProds = new Map();
  const listaJson = [];
  for (let i = 1; i <= totalProductos; i++) {
    const id = 'sku_' + String(i).padStart(4, '0');
    const esObjetivo = i === totalProductos - 7;
    const item = {
      id_prod: id,
      nombre: esObjetivo ? 'Martillo Carpintero 16oz Profesional' : `Tornillo Hexagonal Ref ${i}`,
      precio: esObjetivo ? 32000 : 500 + (i % 50) * 100,
      categoria: esObjetivo ? 'Herramientas' : 'Ferreteria',
      stock_actual: 12,
      stock_piso: 12,
      activo: true,
      disponible: true,
      agotado: false,
    };
    mapaProds.set(id, item);
    listaJson.push({
      id_prod: id,
      nombre: item.nombre,
      precio: item.precio,
      categoria: item.categoria,
      disponible: true,
      agotado: false,
    });
  }

  let lecturasRaiz = 0;
  let lecturasProdPuntual = 0;
  let lecturasProdBarrido = 0;
  let consultasBarrido = 0;

  const makeQuery = (arr, lim = 2000, offset = 0) => ({
    limit: (n) => makeQuery(arr, n, offset),
    startAfter: (lastDoc) => {
      const idx = arr.findIndex(([id]) => id === lastDoc.id);
      return makeQuery(arr, lim, idx >= 0 ? idx + 1 : arr.length);
    },
    get: async () => {
      consultasBarrido++;
      const slice = arr.slice(offset, offset + lim).map(([id, d]) => ({ id, exists: true, data: () => d }));
      lecturasProdBarrido += slice.length;
      return { docs: slice };
    },
  });

  const arrProds = Array.from(mapaProds.entries());
  const db = {
    stats: () => ({
      lecturasRaiz,
      lecturasProdPuntual,
      lecturasProdBarrido,
      consultasBarrido,
      totalDocsProductos: lecturasProdPuntual + lecturasProdBarrido,
    }),
    resetStats: () => {
      lecturasRaiz = 0;
      lecturasProdPuntual = 0;
      lecturasProdBarrido = 0;
      consultasBarrido = 0;
    },
    collection: (name) => ({
      doc: (uid) => ({
        get: async () => {
          if (name === 'Directorio') {
            lecturasRaiz++;
            return {
              exists: true,
              data: () => ({
                catalogo_version: 'v100',
                catalogo_json_url: conUrlJson ? `https://cdn.geokatu.test/${uid}/catalogo_base.json` : null,
              }),
            };
          }
          return { exists: false, data: () => ({}) };
        },
        collection: (sub) => {
          if (name === 'Directorio' && sub === 'productos') {
            return {
              doc: (id) => ({
                get: async () => {
                  lecturasProdPuntual++;
                  const d = mapaProds.get(id);
                  return { id, exists: Boolean(d), data: () => d };
                },
              }),
              limit: (n) => makeQuery(arrProds, n, 0),
              startAfter: (lastDoc) => makeQuery(arrProds, 2000, arrProds.findIndex(([id]) => id === lastDoc.id) + 1),
              get: async () => makeQuery(arrProds, 2000, 0).get(),
            };
          }
          return {
            doc: () => ({ get: async () => ({ exists: false, data: () => ({}) }) }),
            limit: () => ({ get: async () => ({ docs: [] }) }),
            get: async () => ({ docs: [] }),
          };
        },
      }),
    }),
  };

  const fetchJson = async () => ({ v: 'v100', p: listaJson });
  return { db, fetchJson, objetivoId: 'sku_' + String(totalProductos - 7).padStart(4, '0') };
}

test('GK45.3 R1 · Benchmarks 100, 500 y 2.000 productos: búsqueda indexada recupera ≤ 5 docs (ahorro 99,75 % en 2.000)', async () => {
  const tabla = [];
  for (const tam of [100, 500, 2000]) {
    const { db, fetchJson, objetivoId } = crearDbInstrumentadaCatalogo(tam, { conUrlJson: true });
    const metricas = crearAcumuladorTelemetria();

    // 1. Búsqueda específica por nombre en V12 (frío -> descarga JSON 0 lecturas subcolección + valida ≤ 5 candidatos)
    const rV12 = await consultarCatalogoDeterminista({
      db,
      comercioId: 'ferreteria_' + tam,
      busqueda: 'martillo carpintero',
      limite: 5,
      fetchJson,
      metricas,
    });
    assert.equal(rV12.ok, true);
    assert.equal(rV12.productos.length, 1);
    assert.equal(rV12.productos[0].productoId, objetivoId);
    const stFrio = db.stats();
    assert.equal(stFrio.lecturasProdBarrido, 0, `En ${tam} productos jamás debe barrer la subcolección`);
    assert.ok(stFrio.lecturasProdPuntual >= 1 && stFrio.lecturasProdPuntual <= 5);

    // 2. Segunda búsqueda (caché caliente -> 0 lecturas raíz, 0 barridos, ≤ 5 puntuales)
    db.resetStats();
    const rCaliente = await consultarProductosAcotados({
      db,
      comercioId: 'ferreteria_' + tam,
      tokens: ['martillo'],
      queryNorm: 'martillo',
      maxCandidatos: 5,
      fetchJson,
      metricas,
    });
    assert.equal(rCaliente.items[0].productoId, objetivoId);
    const stCal = db.stats();
    assert.equal(stCal.lecturasRaiz, 0);
    assert.equal(stCal.lecturasProdBarrido, 0);
    assert.ok(stCal.lecturasProdPuntual <= 5);
    assert.ok(metricas.cache_hits >= 1);

    // 3. Consulta directa por ID -> exactamente 1 lectura de producto
    db.resetStats();
    const rId = await consultarProductosAcotados({
      db,
      comercioId: 'ferreteria_' + tam,
      objetivo: objetivoId,
      metricas,
    });
    assert.equal(rId.items.length, 1);
    assert.equal(db.stats().totalDocsProductos, 1);

    // 4. Pregunta abierta en V11 ("hola que venden disponible") sin JSON -> acotada a ≤ 20 docs (jamás 2.000)
    const sinJson = crearDbInstrumentadaCatalogo(tam, { conUrlJson: false });
    const rAbierta = await manejarCatalogoV11({
      db: sinJson.db,
      tenant: {
        comercioId: 'sinjson_' + tam,
        capacidades: { catalogo_stock: true },
        variables_negocio: { nombre_negocio: 'Ferreteria QA' },
      },
      message: 'Hola que venden disponible',
      norm: 'hola que venden disponible',
      sim: true,
    });
    assert.ok(rAbierta && rAbierta.text.includes('Catalogo vigente'));
    assert.ok(sinJson.db.stats().totalDocsProductos <= 20, `Pregunta abierta en ${tam} SKUs debe leer <= 20 docs`);

    tabla.push({ tam, frioDocs: stFrio.totalDocsProductos, calienteDocs: stCal.totalDocsProductos, abiertaSinJson: sinJson.db.stats().totalDocsProductos });
    limpiarCacheIndice(db);
  }
  assert.equal(tabla.length, 3);
});

test('GK45.3 R3 · Reconexión/reapertura sin cambios consume 0 lecturas de productos (cache_revalidado y cache_delta_mapa)', async () => {
  const policy = await import(POLICY_URL);
  const map = new Map();
  const storage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };

  policy.escribirCachePublica(
    storage,
    'com_r3',
    [{ id_prod: 'p1', nombre: 'Pan', precio: 2000, disponible: true, agotado: false, disponibilidad_rev: 10 }],
    { catalogoVersion: 'v1', disponibilidadRev: 10, estructuraRev: 10, preciosRev: 10 },
  );

  // 1. Revalidación por versiones sin cambios -> 0 lecturas de productos
  let lecturasFs = 0;
  const rSinCambios = await policy.resolverCatalogoPublico({
    idNegocio: 'com_r3',
    filtros: { revalidarPorVersiones: true },
    storage,
    online: true,
    infoNegocio: {
      success: true,
      vigente: true,
      data: { catalogo_version: 'v1', disponibilidad_version: 10, catalogo_estructura_rev: 10, precios_version: 10 },
    },
    getDetails: async () => { throw new Error('No debe duplicar lectura raíz'); },
    leerProyeccionFirestore: async () => { lecturasFs++; return { docs: [], vigente: true }; },
  });
  assert.equal(rSinCambios.success, true);
  assert.equal(rSinCambios.vigente, true);
  assert.equal(rSinCambios.origen, 'cache_revalidado');
  assert.equal(rSinCambios.lecturasProductos, 0);
  assert.equal(lecturasFs, 0);

  // 2. Cambio de disponibilidad cubierto 1:1 por mapa_precios (sin alta/baja) -> 0 lecturas de productos
  const rDelta = await policy.resolverCatalogoPublico({
    idNegocio: 'com_r3',
    filtros: { revalidarPorVersiones: true },
    storage,
    online: true,
    infoNegocio: {
      success: true,
      vigente: true,
      data: {
        catalogo_version: 'v1',
        disponibilidad_version: 15,
        catalogo_estructura_rev: 10,
        precios_version: 15,
        mapa_precios: { p1: [2500, 1] },
      },
    },
    getDetails: async () => { throw new Error('No debe duplicar lectura raíz'); },
    leerProyeccionFirestore: async () => { lecturasFs++; return { docs: [], vigente: true }; },
  });
  assert.equal(rDelta.origen, 'cache_delta_mapa');
  assert.equal(rDelta.lecturasProductos, 0);
  assert.equal(rDelta.data[0].precio, 2500);
  assert.equal(rDelta.data[0].estado_disponibilidad, 'agotado');
  assert.equal(lecturasFs, 0);

  // 3. Alta o baja (catalogo_estructura_rev sube a 20) -> sí consulta proyección
  const rEst = await policy.resolverCatalogoPublico({
    idNegocio: 'com_r3',
    filtros: { revalidarPorVersiones: true },
    storage,
    online: true,
    infoNegocio: {
      success: true,
      vigente: true,
      data: { catalogo_version: 'v1', disponibilidad_version: 20, catalogo_estructura_rev: 20, mapa_precios: {} },
    },
    getDetails: async () => ({ success: true, data: {} }),
    leerProyeccionFirestore: async () => { lecturasFs++; return { docs: [], vigente: true }; },
  });
  assert.equal(rEst.origen, 'proyeccion_firestore');
  assert.equal(lecturasFs, 1);
  assert.deepEqual(rEst.data, []);
});

test('GK45.3 R4 · Proyector ahorra 3 lecturas (0 lecturas / 0 escrituras) en cambios de costo o stock 10->9', async () => {
  let reads = 0;
  let writes = 0;
  const store = new Map();
  const db = {
    doc: (p) => ({
      path: p,
      get: async () => { reads++; return { exists: store.has(p), data: () => store.get(p) }; },
      set: async (d) => { writes++; store.set(p, d); },
      delete: async () => { writes++; store.delete(p); },
    }),
    runTransaction: async (fn) => fn({
      get: (r) => r.get(),
      set: (r, d) => r.set(d),
      delete: (r) => r.delete(),
    }),
  };

  const before = { nombre: 'Pan', precio: 2000, costo: 800, stock_actual: 10, stock_piso: 10 };
  const afterSoloCosto = { ...before, costo: 950 };
  const afterStock9 = { ...before, stock_actual: 9, stock_piso: 9 };

  const r1 = await sincronizarProductoPublico(db, 't1', 'pan', before, afterSoloCosto, 1000);
  const r2 = await sincronizarProductoPublico(db, 't1', 'pan', before, afterStock9, 2000);
  assert.equal(r1.accion, 'sin_cambios');
  assert.equal(r1.omitidoPorFiltroPrevio, true);
  assert.equal(r2.accion, 'sin_cambios');
  assert.equal(r2.omitidoPorFiltroPrevio, true);
  assert.equal(reads, 0, 'Cambios puramente privados deben consumir 0 lecturas');
  assert.equal(writes, 0);

  // Cambio a stock 0 SÍ ejecuta transacción
  await db.doc('Directorio/t1/productos/pan').set({ ...before, stock_actual: 0, stock_piso: 0 });
  reads = 0;
  const rAgot = await sincronizarProductoPublico(db, 't1', 'pan', afterStock9, { ...before, stock_actual: 0, stock_piso: 0 }, 3000);
  assert.equal(rAgot.accion, 'actualizado');
  assert.equal(reads, 3);
});

test('GK45.3 R5 · Scheduler filtra vencimientos y proxima_accion_ms en Firestore sin leer activos no vencidos', async () => {
  const ahora = 1770000000000;
  const docs = {
    'wa12_slot_locks/activo_no_vencido': { status: 'BLOQUEADO', expires_at_ms: ahora + 600000, comercioId: 'c1', slot_key: 's1' },
    'wa12_conciliation_tickets/pendiente_no_vencido': { status: 'PENDIENTE_REVISION', expires_at_ms: ahora + 600000, comercioId: 'c1' },
    'wa12_ops_sessions/c1__joven': {
      comercioId: 'c1',
      chat: 'joven',
      estado_comercial: 'carrito_activo',
      last_user_msg_ms: ahora - 60000,
      proxima_accion_ms: ahora + 14 * 60000,
      ventana_24h_expira_en_ms: ahora + 86000000,
      retoma_count: 0,
    },
    'wa12_ops_sessions/c1__vencida': {
      comercioId: 'c1',
      chat: 'vencida',
      estado_comercial: 'carrito_activo',
      ultimo_producto_interes: 'Martillo',
      last_user_msg_ms: ahora - 20 * 60000,
      proxima_accion_ms: ahora - 5 * 60000,
      ventana_24h_expira_en_ms: ahora + 80000000,
      retoma_count: 0,
    },
  };
  const store = new Map(Object.entries(docs));
  const filtrosVistos = [];

  const docRef = (p) => ({
    id: p.split('/').pop(),
    path: p,
    get: async () => ({ exists: store.has(p), data: () => store.get(p) }),
    set: async (d, o) => { store.set(p, o?.merge ? { ...(store.get(p) || {}), ...d } : d); },
  });
  const colRef = (p, flts = []) => ({
    doc: (id) => docRef(`${p}/${id}`),
    where: (field, op, val) => colRef(p, [...flts, { field, op, val }]),
    orderBy: () => colRef(p, flts),
    limit: () => colRef(p, flts),
    get: async () => {
      filtrosVistos.push({ col: p, flts });
      const out = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(p + '/')) continue;
        const ok = flts.every((f) => {
          const val = v[f.field];
          if (f.op === '==') return val === f.val;
          if (f.op === '<=') return typeof val === 'number' && val <= f.val;
          if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
          return true;
        });
        if (ok) out.push({ id: k.split('/').pop(), ref: docRef(k), data: () => v });
      }
      return { docs: out };
    },
  });
  const db = { collection: (p) => colRef(p), doc: docRef };

  const res = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: async () => ({ ok: true }),
  });

  // Las 3 consultas deben filtrar en Firestore por <= ahoraMs y recuperar solo 1 documento (el vencido)
  assert.equal(filtrosVistos.length, 3);
  assert.ok(filtrosVistos.every((q) => q.flts.some((f) => f.op === '<=' && f.val === ahora)));
  assert.equal(res.lecturasProgramadas, 1, 'No debe leer locks, tickets ni sesiones aún no vencidas');
  assert.equal(res.retomas1Enviadas, 1);
  const act = store.get('wa12_ops_sessions/c1__vencida');
  assert.equal(act.retoma_count, 1);
  assert.ok(act.proxima_accion_ms > ahora, 'Debe reprogramar proxima_accion_ms hacia retoma 2');
});

test('GK45.3 R6 + Telemetría: 11 contadores consolidados en batch, listeners acotados/compartidos e índices compuestos', async () => {
  // 1. Telemetría: acumulador + 1 sola escritura en batch + lectura + CSV ampliado
  const store = new Map();
  let escrituras = 0;
  const db = {
    collection: (col) => ({
      doc: (id) => ({
        path: `${col}/${id}`,
        get: async () => ({ exists: store.has(`${col}/${id}`), data: () => store.get(`${col}/${id}`) }),
      }),
    }),
  };
  const batch = {
    set: (ref, data) => {
      escrituras++;
      const cur = store.get(ref.path) || {};
      const next = { ...cur };
      for (const [k, v] of Object.entries(data)) {
        const esInc = v && typeof v === 'object' && (v._methodName === 'FieldValue.increment' || String(v.constructor?.name || '').includes('Increment'));
        if (esInc) {
          const delta = Number(v.operand ?? v._operand ?? Object.values(v).find((x) => typeof x === 'number') ?? 0);
          next[k] = (Number(next[k]) || 0) + delta;
        } else {
          next[k] = v;
        }
      }
      store.set(ref.path, next);
    },
  };

  const acc = crearAcumuladorTelemetria();
  acc.lecturas_catalogo = 1;
  acc.lecturas_inventario = 5;
  acc.cache_hits = 4;
  acc.documentos_recuperados = 6;
  acc.documentos_utilizados = 5;
  acc.latencia_consulta_ms = 18;

  aplicarTelemetriaEnBatch({ db, batch, comercioId: 'c_tel', ahoraMs: 1770000000000, mensajesEntrantes: 1, eficiencia: acc });
  assert.equal(escrituras, 1);
  const leido = await leerUsoPeriodo({ db, comercioId: 'c_tel', ahoraMs: 1770000000000 });
  assert.equal(leido.lecturas_inventario, 5);
  assert.equal(leido.cache_hits, 4);
  for (const k of CAMPOS_EFICIENCIA) assert.equal(typeof leido[k], 'number');
  const csv = formatearCsvResumen([leido], { incluirEficiencia: true });
  assert.ok(csv.includes('lecturas_inventario') && csv.includes('cache_hits') && csv.includes('latencia_consulta_ms'));

  // 2. Verificación estática R6 (listeners), índices R5 y SW v45-3
  const core = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  assert.ok(core.includes('_listenersInventarioCompartidos'));
  assert.ok(core.includes('_suscribirInventarioCompartido'));
  assert.ok(core.includes('detenerListenersInventario'));

  const portal = fs.readFileSync(path.join(process.cwd(), 'public/wa-cmv/portal.js'), 'utf8');
  assert.ok(portal.includes('.limit(LIMITE_BANDEJA_CHATS)'));
  assert.ok(portal.includes("document.addEventListener('visibilitychange'"));
  assert.ok(portal.includes("window.addEventListener('pagehide'"));

  const idxs = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firestore.indexes.json'), 'utf8')).indexes;
  for (const col of [COLECCIONES_V12.slotLocks, COLECCIONES_V12.tickets, COLECCIONES_V12.sessions]) {
    assert.ok(idxs.some((i) => i.collectionGroup === col), 'Falta índice compuesto para ' + col);
  }

  const sw = fs.readFileSync(path.join(process.cwd(), 'public/sw.js'), 'utf8');
  assert.ok(sw.includes('geokatu-cache-v45-3-4-gk45'));
});
