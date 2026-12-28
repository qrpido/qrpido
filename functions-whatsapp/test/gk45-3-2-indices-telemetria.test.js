'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA,
  construirVersionIndice,
  validarVersionPaquete,
  obtenerIndiceComercio,
  consultarProductosAcotados,
  reconstruirIndiceCompacto,
  limpiarCacheIndice,
} = require('../src/comercio/catalogoIndex');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');
const { diagnosticarIndicesJsonComercios } = require('../src/comercio/diagnosticoIndicesJson');
const { consultarCatalogoDeterminista, COLECCIONES_V12 } = require('../src/v12/commercialEngine');
const {
  ejecutarBarridoRetomas,
  consolidarTelemetriaProgramadaEnBatch,
  COMERCIO_GLOBAL_SCHEDULER,
} = require('../src/v12/retomaScheduler');
const { vencerConResumen, reservar } = require('../src/comercio/pedidos');
const usageCounters = require('../src/telemetry/usageCounters');
const { exportarResumenCsvPeriodo } = require('../src/telemetry/exportarResumenSheets');
const { inbox } = require('../src/v11/inbox');
const { router } = require('../src/v11/router');
const { cifrarValor, guardarItemBoveda } = require('../src/security/credentialsVault');

function crearMemoriaCatalogo(totalInicial, uid = 'COM_I1') {
  const store = new Map();
  const listaJsonInicial = [];
  for (let i = 1; i <= totalInicial; i++) {
    const id = 'p_' + String(i).padStart(4, '0');
    const prod = {
      id_prod: id,
      nombre: i === totalInicial ? `Taladro Percutor Unico ${i}` : `Articulo Base ${i}`,
      precio: 1000 + i,
      categoria: 'General',
      stock_actual: 10,
      stock_piso: 10,
      activo: true,
      disponible: true,
      agotado: false,
    };
    store.set(`Directorio/${uid}/productos/${id}`, prod);
    store.set(`Directorio/${uid}/catalogo_publico/${id}`, {
      id_prod: id,
      nombre: prod.nombre,
      precio: prod.precio,
      disponible: true,
      agotado: false,
      disponibilidad_rev: 10,
    });
    listaJsonInicial.push({
      id_prod: id,
      nombre: prod.nombre,
      precio: prod.precio,
      disponible: true,
      agotado: false,
    });
  }
  store.set(`Directorio/${uid}`, {
    nombre: 'Tienda I1',
    catalogo_version: 'v_ed_1',
    catalogo_estructura_rev: 10,
    disponibilidad_version: 10,
    catalogo_json_url: `https://cdn.test/${uid}/catalogo_base.json`,
  });

  const crearInstanciaDb = () => {
    const cont = { raiz: 0, barrido: 0, puntual: 0, compacto: 0 };
    const getProdsArr = () =>
      Array.from(store.entries())
        .filter(([k]) => k.startsWith(`Directorio/${uid}/productos/`))
        .map(([k, v]) => [k.split('/').pop(), v]);

    const makeQ = (lim = 2500, off = 0) => ({
      limit: (n) => makeQ(n, off),
      startAfter: (last) => {
        const arr = getProdsArr();
        const pos = arr.findIndex(([id]) => id === last.id);
        return makeQ(lim, pos >= 0 ? pos + 1 : arr.length);
      },
      get: async () => {
        const arr = getProdsArr();
        const slice = arr.slice(off, off + lim).map(([id, d]) => ({ id, exists: true, data: () => ({ ...d }) }));
        cont.barrido += slice.length;
        return { docs: slice };
      },
    });

    const applySet = (p, data, opts) => {
      if (opts && opts.merge && store.has(p)) {
        store.set(p, { ...store.get(p), ...data });
      } else {
        store.set(p, { ...data });
      }
    };

    const makeDoc = (p) => ({
      id: p.split('/').pop(),
      path: p,
      get: async () => {
        if (p === `Directorio/${uid}`) cont.raiz++;
        else if (p.startsWith(`Directorio/${uid}/productos/`)) cont.puntual++;
        else if (p === `Directorio/${uid}/catalogo_indices/compacto`) cont.compacto++;
        return { id: p.split('/').pop(), exists: store.has(p), data: () => (store.has(p) ? { ...store.get(p) } : undefined) };
      },
      set: async (d, o) => applySet(p, d, o),
      delete: async () => { store.delete(p); },
      collection: (sub) => makeCol(`${p}/${sub}`),
    });

    const makeCol = (p) => {
      if (p === `Directorio/${uid}/productos`) {
        return {
          doc: (id) => makeDoc(`${p}/${id}`),
          limit: (n) => makeQ(n, 0),
          startAfter: (last) => makeQ(2500, getProdsArr().findIndex(([id]) => id === last.id) + 1),
          get: async () => makeQ(2500, 0).get(),
        };
      }
      return {
        doc: (id) => makeDoc(`${p}/${id}`),
        limit: () => ({
          get: async () => ({
            docs: Array.from(store.entries())
              .filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/'))
              .map(([k, v]) => ({ id: k.split('/').pop(), exists: true, data: () => ({ ...v }) })),
          }),
        }),
        get: async () => ({
          docs: Array.from(store.entries())
            .filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/'))
            .map(([k, v]) => ({ id: k.split('/').pop(), exists: true, data: () => ({ ...v }) })),
        }),
      };
    };

    const db = {
      cont,
      doc: makeDoc,
      collection: makeCol,
      runTransaction: async (fn) =>
        fn({
          get: (ref) => ref.get(),
          set: (ref, d, o) => ref.set(d, o),
          delete: (ref) => ref.delete(),
        }),
    };
    return db;
  };

  return { store, listaJsonInicial, crearInstanciaDb };
}

test('GK45.3.2 I1 (10 escenarios): catálogos 100 y 2.000, alta Aguacate con JSON antiguo, baja, instancia nueva, sin metadatos, otro comercio y 3 concurrentes', async () => {
  // Verificar publicación de metadatos completos en public/core-db.js
  const coreSrc = fs.readFileSync(path.join(process.cwd(), 'public/core-db.js'), 'utf8');
  const policySrc = fs.readFileSync(path.join(__dirname, '../../public/katu/catalogo-publico-policy.mjs'), 'utf8');
  assert.ok(coreSrc.includes('compilarYPublicarCatalogoAutoritativo'));
  assert.ok(policySrc.includes('catalogo_estructura_rev:'));
  assert.ok(policySrc.includes('version_indice: versionIndice'));

  for (const tam of [100, 2000]) {
    const uid = `TIENDA_${tam}`;
    const { store, listaJsonInicial, crearInstanciaDb } = crearMemoriaCatalogo(tam, uid);
    const db = crearInstanciaDb();

    // 1. Catálogo inicial con JSON vigente y metadatos completos
    const jsonVigente = {
      v: 'v_ed_1',
      id: uid,
      catalogo_version: 'v_ed_1',
      catalogo_estructura_rev: 10,
      version_indice: construirVersionIndice({ catalogo_version: 'v_ed_1', catalogo_estructura_rev: 10 }),
      p: listaJsonInicial,
    };
    const rIni = await consultarCatalogoDeterminista({
      db,
      comercioId: uid,
      busqueda: `Taladro Percutor Unico ${tam}`,
      limite: 5,
      fetchJson: async () => jsonVigente,
    });
    assert.equal(rIni.ok, true);
    assert.equal(rIni.productos.length, 1);
    assert.equal(rIni.indiceIncompleto, false);
    assert.equal(db.cont.barrido, 0);

    // 2. JSON de otro comercio rechazado aunque coincida la versión
    limpiarCacheIndice(db);
    const jsonOtroComercio = { ...jsonVigente, id: 'OTRO_COMERCIO_X' };
    assert.equal(
      validarVersionPaquete(jsonOtroComercio, jsonVigente.version_indice, { catalogo_version: 'v_ed_1', catalogo_estructura_rev: 10 }, uid),
      false,
    );

    // 3. JSON legado sin metadatos estructurales rechazado cuando existe catalogo_estructura_rev
    const jsonSinEstructura = { v: 'v_ed_1', id: uid, p: listaJsonInicial };
    assert.equal(
      validarVersionPaquete(jsonSinEstructura, jsonVigente.version_indice, { catalogo_version: 'v_ed_1', catalogo_estructura_rev: 10 }, uid),
      false,
    );

    // 4. Alta de producto "Aguacate" con proyector real (sube catalogo_estructura_rev, misma catalogo_version 'v_ed_1', sin regenerar JSON)
    const prodAguacate = {
      id_prod: 'p_aguacate',
      nombre: 'Aguacate Hass Premium',
      precio: 6500,
      categoria: 'Frutas',
      stock_actual: 20,
      stock_piso: 20,
      activo: true,
    };
    store.set(`Directorio/${uid}/productos/p_aguacate`, prodAguacate);
    const projAlta = await sincronizarProductoPublico(db, uid, 'p_aguacate', null, prodAguacate, 5000);
    assert.equal(projAlta.accion, 'actualizado');
    assert.ok(projAlta.catalogo_estructura_rev > 10);
    assert.equal(store.get(`Directorio/${uid}`).catalogo_version, 'v_ed_1', 'Misma versión editorial');

    // Buscar Aguacate con JSON anterior (misma versión editorial, estructura antigua) -> rechazado, contingencia <= 20 e indiceIncompleto=true
    limpiarCacheIndice(db);
    db.cont.barrido = 0;
    const rAguacateSinIdx = await consultarCatalogoDeterminista({
      db,
      comercioId: uid,
      busqueda: 'aguacate',
      limite: 5,
      fetchJson: async () => jsonVigente,
    });
    assert.ok(db.cont.barrido <= PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA, `Contingencia leyó ${db.cont.barrido}`);
    assert.equal(rAguacateSinIdx.indiceIncompleto, true, 'Debe marcar indiceIncompleto en vez de declarar inexistente');

    // 5. Reconstruir índice compacto -> ahora el JSON antiguo es desplazado por catalogo_indices/compacto vigente
    const rec = await reconstruirIndiceCompacto({ db, comercioId: uid, ahoraMs: 6000 });
    assert.equal(rec.total, tam + 1);

    // 6. Vaciar caché RAM y repetir búsqueda -> sigue encontrando Aguacate desde índice compacto vigente
    limpiarCacheIndice(db);
    db.cont.barrido = 0;
    db.cont.puntual = 0;
    const rAguacateCompacto = await consultarCatalogoDeterminista({
      db,
      comercioId: uid,
      busqueda: 'aguacate',
      limite: 5,
      fetchJson: async () => jsonVigente, // JSON sigue antiguo
    });
    assert.equal(rAguacateCompacto.productos.length, 1);
    assert.equal(rAguacateCompacto.productos[0].nombre, 'Aguacate Hass Premium');
    assert.equal(rAguacateCompacto.indiceIncompleto, false);
    assert.equal(db.cont.barrido, 0);
    assert.equal(db.cont.puntual, 1);

    // 7. Instancia nueva (nuevo objeto db sin estado en RAM) después de reconstrucción -> sigue priorizando índice compacto vigente
    const dbInstanciaNueva = crearInstanciaDb();
    const rInstNueva = await consultarCatalogoDeterminista({
      db: dbInstanciaNueva,
      comercioId: uid,
      busqueda: 'aguacate',
      limite: 5,
      fetchJson: async () => jsonSinEstructura, // JSON legado sin metadatos estructurales
    });
    assert.equal(rInstNueva.productos.length, 1);
    assert.equal(rInstNueva.productos[0].productoId, 'p_aguacate');
    assert.equal(dbInstanciaNueva.cont.barrido, 0);

    // 8. Eliminación con JSON antiguo -> sube catalogo_estructura_rev; producto eliminado jamás aparece disponible
    store.delete(`Directorio/${uid}/productos/p_aguacate`);
    const projBaja = await sincronizarProductoPublico(db, uid, 'p_aguacate', prodAguacate, null, 7000);
    assert.equal(projBaja.accion, 'eliminado');
    assert.ok(projBaja.catalogo_estructura_rev > projAlta.catalogo_estructura_rev);
    limpiarCacheIndice(db);
    const rBaja = await consultarCatalogoDeterminista({
      db,
      comercioId: uid,
      busqueda: 'aguacate',
      limite: 5,
      fetchJson: async () => ({
        ...jsonVigente,
        p: [...listaJsonInicial, { id_prod: 'p_aguacate', nombre: 'Aguacate Hass Premium', precio: 6500, disponible: true }],
      }),
    });
    assert.equal(rBaja.productos.some((p) => p.productoId === 'p_aguacate'), false);

    // 9. Tres consultas simultáneas con caché fría -> 1 sola descarga
    await reconstruirIndiceCompacto({ db, comercioId: uid, ahoraMs: 8000 });
    limpiarCacheIndice(db);
    let descargas = 0;
    const revActual = store.get(`Directorio/${uid}`).catalogo_estructura_rev;
    const jsonActual = {
      v: 'v_ed_1',
      id: uid,
      catalogo_version: 'v_ed_1',
      catalogo_estructura_rev: revActual,
      version_indice: construirVersionIndice({ catalogo_version: 'v_ed_1', catalogo_estructura_rev: revActual }),
      p: listaJsonInicial,
    };
    const fetchLento = async () => {
      descargas++;
      await new Promise((r) => setTimeout(r, 15));
      return jsonActual;
    };
    const [i1, i2, i3] = await Promise.all([
      obtenerIndiceComercio({ db, comercioId: uid, fetchJson: fetchLento, ahoraMs: 9000 }),
      obtenerIndiceComercio({ db, comercioId: uid, fetchJson: fetchLento, ahoraMs: 9000 }),
      obtenerIndiceComercio({ db, comercioId: uid, fetchJson: fetchLento, ahoraMs: 9000 }),
    ]);
    assert.equal(descargas, 1);
    assert.equal(i1.origen, 'cdn_json');
    assert.equal(i2.origen, 'cdn_json');
    assert.equal(i3.origen, 'cdn_json');
  }
});

test('GK45.3.2 I1.5: diagnóstico de solo lectura identifica JSON históricos desactualizados sin escribir en Firestore', async () => {
  let escrituras = 0;
  const dirs = {
    c_vigente: {
      nombre: 'Vigente',
      catalogo_version: 'v1',
      catalogo_estructura_rev: 5,
      catalogo_json_url: 'https://cdn.test/c_vigente.json',
    },
    c_legado: {
      nombre: 'Legado Sin Rev',
      catalogo_version: 'v1',
      catalogo_estructura_rev: 8,
      catalogo_json_url: 'https://cdn.test/c_legado.json',
    },
    c_desact: {
      nombre: 'Desactualizado',
      catalogo_version: 'v2',
      catalogo_estructura_rev: 9,
      catalogo_json_url: 'https://cdn.test/c_desact.json',
    },
    c_sin_json: {
      nombre: 'Sin JSON',
      catalogo_version: 'v1',
      catalogo_estructura_rev: 3,
      catalogo_json_url: null,
    },
  };
  const jsons = {
    'https://cdn.test/c_vigente.json': {
      id: 'c_vigente',
      catalogo_version: 'v1',
      catalogo_estructura_rev: 5,
      version_indice: construirVersionIndice({ catalogo_version: 'v1', catalogo_estructura_rev: 5 }),
      p: [],
    },
    'https://cdn.test/c_legado.json': { v: 'v1', id: 'c_legado', p: [] },
    'https://cdn.test/c_desact.json': {
      id: 'c_desact',
      catalogo_version: 'v1',
      catalogo_estructura_rev: 7,
      version_indice: construirVersionIndice({ catalogo_version: 'v1', catalogo_estructura_rev: 7 }),
      p: [],
    },
  };
  const db = {
    collection: (col) => ({
      limit: () => ({
        get: async () => ({
          docs: Object.entries(dirs).map(([id, data]) => ({ id, exists: true, data: () => data })),
        }),
      }),
      doc: (id) => ({
        get: async () => ({ id, exists: Boolean(dirs[id]), data: () => dirs[id] }),
        set: () => { escrituras++; throw new Error('SOLO_LECTURA'); },
        collection: () => ({
          doc: () => ({ get: async () => ({ exists: false }) }),
        }),
      }),
    }),
  };

  const rep = await diagnosticarIndicesJsonComercios({
    db,
    fetchJson: async (u) => jsons[u] || null,
  });
  assert.equal(escrituras, 0);
  assert.equal(rep.soloLectura, true);
  assert.equal(rep.resumen.revisados, 4);
  assert.equal(rep.resumen.vigentes, 1);
  assert.equal(rep.resumen.requierenRegeneracion, 2);
  assert.equal(rep.resumen.sinJson, 1);
  assert.equal(rep.comercios.find((c) => c.comercioId === 'c_legado').estadoJson, 'sin_metadatos_estructurales');
  assert.equal(rep.comercios.find((c) => c.comercioId === 'c_desact').estadoJson, 'desactualizado');
});

test('GK45.3.2 I2: incrementos efectivos reales de lecturas_validacion_pedido, reintentos_transaccion y lecturas_programadas (global vs comercio) en batch', async () => {
  const store = new Map();
  const planesDisponibles = require('../src/comercio/planes.json');
  const planValido = Object.keys(planesDisponibles)[0];
  const nowVal = Date.now();
  const periodo = usageCounters.obtenerPeriodoMensual(nowVal);
  const uid = 'COM_I2';
  const pid = 'pid_i2';
  const chat = 'c'.repeat(64);
  const item = 'd'.repeat(64);
  const rawKey = 'clave-prueba-gk45-3-2-32bytes-ok';

  store.set(`wa_tenants/${uid}`, {
    comercioId: uid,
    phone_number_id: pid,
    activo: true,
    verificacion_comercio: { estado: 'verificado' },
    capacidades: { catalogo_stock: true, preordenes: true },
    variables_negocio: { nombre_negocio: 'Tienda I2' },
    playbooks: [{ id: 'pb_ok', estado_auditoria: 'aprobada', texto: 'Hola, bienvenido a Tienda I2' }],
  });
  store.set(`Directorio/${uid}`, {
    nombre: 'Tienda I2',
    estado_moderacion: 'aprobado',
    gk_hasta: nowVal + 86400000,
    catalogo_version: 'v1',
    catalogo_estructura_rev: 1,
  });
  store.set(`gk_suscripciones/${uid}`, { estado: 'activa', plan: planValido, hasta: Math.floor(nowVal + 86400000) });
  store.set(`Directorio/${uid}/productos/cafe1`, {
    nombre: 'Cafe Especial 500g',
    precio: 24000,
    moneda: 'COP',
    stock_actual: 10,
    stock_piso: 10,
    stock_reservado: 0,
    activo: true,
  });
  store.set(`wa11_inbox/${uid}/wa11_chats/${chat}`, {
    pid,
    recipient: cifrarValor('573001112233', rawKey),
    until: nowVal + 3600000,
    human: false,
    latest: item,
    epoch: 1,
    revision: 1,
  });
  store.set(`wa11_inbox/${uid}/wa11_chats/${chat}/wa11_text/${item}`, {
    dir: 'in',
    kind: 'text',
    status: 'queued',
    epoch: 1,
    at: nowVal - 1000,
    received: nowVal - 900,
    expiresAt: { toMillis: () => nowVal + 3600000 },
    text: cifrarValor('Pedido GEOKATU aaaaaaaaaaaaaaaaaaaaaaaa\ncafe1:2:24000\nCliente QA', rawKey),
  });

  const applyMerge = (p, data, merge) => {
    const cur = merge && store.has(p) ? { ...store.get(p) } : {};
    for (const [k, v] of Object.entries(data || {})) {
      const esInc = v && typeof v === 'object' && (v._methodName === 'FieldValue.increment' || String(v.constructor?.name || '').includes('Increment'));
      if (esInc) {
        const delta = Number(v.operand ?? v._operand ?? Object.values(v).find((x) => typeof x === 'number') ?? 0);
        cur[k] = (Number(cur[k]) || 0) + delta;
      } else {
        cur[k] = v;
      }
    }
    store.set(p, cur);
  };

  let batchCommits = 0;
  let escriturasDocMensual = 0;
  let simularContencionRestante = 2; // Forzar 2 reintentos reales de runTransaction en reservar()

  const makeDoc = (p) => ({
    id: p.split('/').pop(),
    path: p,
    collection: (sub) => makeCol(`${p}/${sub}`),
    get: async () => ({ id: p.split('/').pop(), exists: store.has(p), data: () => (store.has(p) ? { ...store.get(p) } : undefined) }),
    set: async (d, o) => {
      if (p === `wa_telemetria_uso/${uid}_${periodo}`) escriturasDocMensual++;
      applyMerge(p, d, Boolean(o?.merge));
    },
    update: async (d) => applyMerge(p, d, true),
    create: async (d) => applyMerge(p, d, false),
  });
  const makeCol = (p, flts = []) => ({
    doc: (id) => makeDoc(`${p}/${id}`),
    where: (field, op, val) => makeCol(p, [...flts, { field, op, val }]),
    orderBy: () => makeCol(p, flts),
    limit: () => makeCol(p, flts),
    get: async () => {
      const out = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(p + '/') || k.slice(p.length + 1).includes('/')) continue;
        const ok = flts.every((f) => {
          if (f.op === '==') return v[f.field] === f.val;
          if (f.op === '<=') return v[f.field] <= f.val;
          if (f.op === '>=') return v[f.field] >= f.val;
          if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(v[f.field]);
          return true;
        });
        if (ok) out.push({ id: k.split('/').pop(), ref: makeDoc(k), data: () => ({ ...v }) });
      }
      return { docs: out, empty: out.length === 0, size: out.length };
    },
  });

  const db = {
    doc: makeDoc,
    collection: (p) => makeCol(p),
    runTransaction: async (fn) => {
      // Simular reintento real de Firestore antes de confirmar una reserva de pedido
      let intentosLocales = 0;
      while (true) {
        intentosLocales++;
        const ops = [];
        const tx = {
          get: (ref) => ref.get(),
          create: (ref, d) => ops.push(() => ref.create(d)),
          update: (ref, d) => ops.push(() => ref.update(d)),
          set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        };
        const out = await fn(tx);
        const tocaPreorden = ops.length > 0 && simularContencionRestante > 0 && out && out.preordenId;
        if (tocaPreorden) {
          simularContencionRestante--;
          continue;
        }
        for (const op of ops) await op();
        return out;
      }
    },
    batch: () => {
      const ops = [];
      return {
        set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        update: (ref, d) => ops.push(() => ref.update(d)),
        commit: async () => { batchCommits++; for (const op of ops) await op(); },
      };
    },
  };

  await guardarItemBoveda({ db, scopeId: uid, item: 'meta_whatsapp', valor: 'EAATEST_I2_TOKEN', vaultKey: rawKey, ahoraMs: nowVal });
  const rtr = router({ db, ai: async () => ({ text: '', incoming: 0, out: 0 }) });
  const box = inbox({ db, key: () => rawKey, route: rtr, api: async () => ({ messages: [{ id: 'wamid.i2.1' }] }), now: () => nowVal });

  // 1. Ejecutar Pedido GEOKATU real por inbox.work -> router -> pedidoWeb -> reservar (con 2 reintentos simulados)
  await box.work(uid, chat, item);
  assert.equal(batchCommits, 1);
  assert.equal(escriturasDocMensual, 1, 'Consolidado en 1 escritura dentro del batch existente');

  const usoPostPedido = await usageCounters.leerUsoMensual({ db, comercioId: uid, ahoraMs: nowVal });
  assert.ok(usoPostPedido.lecturas_validacion_pedido >= 3, 'Debe registrar lecturas_validacion_pedido positivas');
  assert.equal(usoPostPedido.reintentos_transaccion, 2, 'Debe registrar los 2 reintentos transaccionales reales');

  // 2. Ejecutar scheduler (retomas + vencimientos) con 1 sesión vencida de COM_I2 y 0 locks/tickets vencidos (genera consumo global + por comercio)
  store.set(`${COLECCIONES_V12.sessions}/${uid}__chat_ret`, {
    comercioId: uid,
    chat: 'chat_ret',
    estado_comercial: 'carrito_activo',
    last_user_msg_ms: nowVal - 25 * 3600000,
    ventana_24h_expira_en_ms: nowVal - 1000,
    proxima_accion_ms: nowVal - 500,
  });
  const resVenc = await vencerConResumen(db, nowVal);
  const resRet = await ejecutarBarridoRetomas({
    db,
    ahoraMs: nowVal,
    consolidarTelemetria: false,
    sendWithin24h: async () => ({ ok: true }),
  });
  assert.ok(resRet.lecturasGlobalesInfra >= 2, 'Consultas vacías de locks/tickets se imputan a infraestructura global');
  assert.equal(resRet.lecturasPorComercio[uid], 1, 'Sesión vencida de COM_I2 se imputa al comercio');

  const commitsAntes = batchCommits;
  const lectPorCom = { ...resRet.lecturasPorComercio };
  for (const [c, n] of Object.entries(resVenc.lecturasPorComercio)) lectPorCom[c] = (lectPorCom[c] || 0) + n;
  const cons = await consolidarTelemetriaProgramadaEnBatch({
    db,
    ahoraMs: nowVal,
    lecturasGlobalesInfra: resVenc.lecturasGlobalesInfra + resRet.lecturasGlobalesInfra,
    lecturasPorComercio: lectPorCom,
    reintentosPorComercio: resVenc.reintentosPorComercio,
  });
  assert.equal(cons.consolidado, true);
  assert.equal(batchCommits, commitsAntes + 1, 'Toda la telemetría programada se consolida en 1 solo batch');

  const usoCom = await usageCounters.leerUsoMensual({ db, comercioId: uid, ahoraMs: nowVal });
  const usoGlobal = await usageCounters.leerUsoMensual({ db, comercioId: COMERCIO_GLOBAL_SCHEDULER, ahoraMs: nowVal });
  assert.ok(usoCom.lecturas_programadas >= 1, 'Comercio tiene lecturas_programadas > 0');
  assert.ok(usoGlobal.lecturas_programadas >= 3, 'Infraestructura global separada tiene lecturas_programadas > 0');

  // 3. Exportación CSV refleja todos los valores reales positivos
  const csv = await exportarResumenCsvPeriodo({ db, periodo });
  assert.ok(csv.includes(`"${uid}"`));
  assert.ok(csv.includes(`"${COMERCIO_GLOBAL_SCHEDULER}"`));
});
