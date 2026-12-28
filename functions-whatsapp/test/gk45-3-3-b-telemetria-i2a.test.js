'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { reservar, vencerConResumen } = require('../src/comercio/pedidos');
const { sincronizarProductoPublico } = require('../src/comercio/catalogoPublico');
const {
  crearAcumuladorTelemetria,
  construirResumenCostesEficiencia,
  formatearCsvCostesEficiencia,
} = require('../src/telemetry/usageCounters');
const planesDisponibles = require('../src/comercio/planes.json');

function crearDbContencion(store, { reintentosAntesDeExito = 0, fallarEnIntento = 0 } = {}) {
  let lecturasObservadas = 0;
  let intentosTotales = 0;

  const makeDoc = (p) => ({
    id: p.split('/').pop(),
    path: p,
    get: async () => {
      lecturasObservadas += 1;
      return {
        id: p.split('/').pop(),
        exists: store.has(p),
        data: () => (store.has(p) ? { ...store.get(p) } : undefined),
      };
    },
    set: async (d, o) => {
      store.set(p, o?.merge ? { ...(store.get(p) || {}), ...d } : { ...d });
    },
    update: async (d) => {
      store.set(p, { ...(store.get(p) || {}), ...d });
    },
    create: async (d) => {
      store.set(p, { ...d });
    },
    delete: async () => {
      store.delete(p);
    },
  });

  const makeCol = (p) => ({
    where: () => makeCol(p),
    limit: () => makeCol(p),
    get: async () => {
      const docs = [];
      for (const [k, v] of store.entries()) {
        if (!k.startsWith(p + '/') || k.slice(p.length + 1).includes('/')) continue;
        docs.push({ id: k.split('/').pop(), ref: makeDoc(k), data: () => ({ ...v }) });
      }
      lecturasObservadas += Math.max(1, docs.length);
      return { docs, empty: docs.length === 0, size: docs.length };
    },
  });

  return {
    doc: makeDoc,
    collection: makeCol,
    getLecturasObservadas: () => lecturasObservadas,
    getIntentosTotales: () => intentosTotales,
    async runTransaction(fn) {
      let intentoLocal = 0;
      let reintentosRestantes = reintentosAntesDeExito;
      while (true) {
        intentoLocal += 1;
        intentosTotales += 1;
        const ops = [];
        const tx = {
          get: (r) => r.get(),
          set: (r, d, o) => ops.push(() => r.set(d, o)),
          update: (r, d) => ops.push(() => r.update(d)),
          create: (r, d) => ops.push(() => r.create(d)),
          delete: (r) => ops.push(() => r.delete()),
        };
        const out = await fn(tx);
        if (fallarEnIntento > 0 && intentoLocal >= fallarEnIntento) {
          throw Object.assign(new Error('ABORTED_TX'), { code: 10 });
        }
        if (reintentosRestantes > 0) {
          reintentosRestantes -= 1;
          continue; // intento descartado por contención
        }
        for (const op of ops) await op();
        return out;
      }
    },
  };
}

test('GK45.3.3-B I2-A · reservar() acumula lecturas en reintentos descartados y en fallos parciales', async () => {
  const planValido = Object.keys(planesDisponibles)[0];
  const uid = 'TEST_I2A_RESERVA';
  const now = Date.now();

  // Caso 1: 2 reintentos descartados + 1 intento exitoso = 3 intentos * 4 lecturas (suscripcion + preorden + 2 items) = 12 lecturas
  {
    const store = new Map([
      [`gk_suscripciones/${uid}`, { estado: 'activa', plan: planValido, hasta: now + 86400000 }],
      [`Directorio/${uid}/productos/p1`, { nombre: 'Cafe', precio: 10000, moneda: 'COP', stock_actual: 10, stock_piso: 10, stock_reservado: 0 }],
      [`Directorio/${uid}/productos/p2`, { nombre: 'Pan', precio: 5000, moneda: 'COP', stock_actual: 10, stock_piso: 10, stock_reservado: 0 }],
    ]);
    const db = crearDbContencion(store, { reintentosAntesDeExito: 2 });
    const metricas = crearAcumuladorTelemetria();

    await reservar({
      db,
      uid,
      chat: '573001112233',
      nonce: 'a'.repeat(24),
      lineas: [['p1', 1, 10000], ['p2', 2, 5000]],
      nowMs: now,
      metricas,
    });

    assert.equal(metricas.reintentos_transaccion, 2);
    assert.equal(metricas.lecturas_validacion_pedido, 12, 'Debe acumular las 4 lecturas de los 3 intentos');
    assert.equal(metricas.lecturas_validacion_pedido, db.getLecturasObservadas());
    assert.equal(metricas.documentos_recuperados, 9); // 3 intentos * (1 sus + 0 preorden + 2 prods)
    assert.equal(metricas.documentos_utilizados, 2);
  }

  // Caso 2: Fallo a mitad de lectura (p2 ausente) -> contabiliza las lecturas previas a lanzar PRODUCTO_AUSENTE
  {
    const store = new Map([
      [`gk_suscripciones/${uid}`, { estado: 'activa', plan: planValido, hasta: now + 86400000 }],
      [`Directorio/${uid}/productos/p1`, { nombre: 'Cafe', precio: 10000, moneda: 'COP', stock_actual: 10, stock_piso: 10, stock_reservado: 0 }],
    ]);
    const db = crearDbContencion(store);
    const metricas = crearAcumuladorTelemetria();

    await assert.rejects(
      () => reservar({
        db,
        uid,
        chat: '573001112233',
        nonce: 'b'.repeat(24),
        lineas: [['p1', 1, 10000], ['p_inexistente', 1, 5000]],
        nowMs: now,
        metricas,
      }),
      /PRODUCTO_AUSENTE/,
    );

    assert.equal(metricas.lecturas_validacion_pedido, 4); // sus + preorden + p1 + p_inexistente
    assert.equal(metricas.lecturas_validacion_pedido, db.getLecturasObservadas());
    assert.equal(metricas.documentos_recuperados, 2); // sus + p1
  }
});

test('GK45.3.3-B I2-A · vencerConResumen() y sincronizarProductoPublico() acumulan intentos descartados y fallidos', async () => {
  const uid = 'TEST_I2A_VENCER';
  const now = Date.now();

  // vencerConResumen con 2 reintentos exitosos: 1 query + 3 intentos * (1 preorden + 1 item) = 7 lecturas para el comercio
  {
    const store = new Map([
      [`wa_preordenes/GK-1`, {
        version: 43,
        comercioId: uid,
        estado: 'pendiente_confirmacion',
        vence: now - 1000,
        items: [{ productoId: 'p1', cantidad: 2 }],
      }],
      [`Directorio/${uid}/productos/p1`, { nombre: 'Cafe', precio: 10000, stock_actual: 10, stock_reservado: 2 }],
    ]);
    const db = crearDbContencion(store, { reintentosAntesDeExito: 2 });
    const res = await vencerConResumen(db, now);
    assert.equal(res.vencidas, 1);
    assert.equal(res.reintentosPorComercio[uid], 2);
    assert.equal(res.lecturasPorComercio[uid], 7);
    assert.equal(res.lecturasProgramadas, db.getLecturasObservadas());
  }

  // vencerConResumen con fallo en el intento 2: no pierde las lecturas acumuladas antes del abort
  {
    const store = new Map([
      [`wa_preordenes/GK-2`, {
        version: 43,
        comercioId: uid,
        estado: 'pendiente_confirmacion',
        vence: now - 1000,
        items: [{ productoId: 'p1', cantidad: 1 }],
      }],
      [`Directorio/${uid}/productos/p1`, { nombre: 'Cafe', precio: 10000, stock_actual: 10, stock_reservado: 1 }],
    ]);
    const db = crearDbContencion(store, { reintentosAntesDeExito: 3, fallarEnIntento: 2 });
    const res = await vencerConResumen(db, now);
    assert.equal(res.vencidas, 0);
    assert.equal(res.reintentosPorComercio[uid], 1);
    assert.equal(res.lecturasPorComercio[uid], 5); // 1 query + 2 intentos * 2 lecturas
    assert.equal(res.lecturasProgramadas, db.getLecturasObservadas());
  }

  // sincronizarProductoPublico con 2 reintentos (3 intentos * 3 lecturas = 9)
  {
    const store = new Map([
      [`Directorio/${uid}`, { nombre: 'Tienda', catalogo_estructura_rev: 1, disponibilidad_version: 1 }],
      [`Directorio/${uid}/productos/p1`, { nombre: 'Cafe Nuevo', precio: 12000, stock_actual: 5, activo: true }],
    ]);
    const db = crearDbContencion(store, { reintentosAntesDeExito: 2 });
    const metricas = crearAcumuladorTelemetria();
    const r = await sincronizarProductoPublico(db, uid, 'p1', null, store.get(`Directorio/${uid}/productos/p1`), now, { metricas });
    assert.equal(r.intentos, 3);
    assert.equal(r.reintentos, 2);
    assert.equal(r.lecturas, 9);
    assert.equal(metricas.lecturas_inventario, 9);
    assert.equal(metricas.reintentos_transaccion, 2);
    assert.equal(r.lecturas, db.getLecturasObservadas());
  }
});

test('GK45.3.3-B I2-A · Reporte y CSV distinguen estimadas app, observadas emulador, facturadas, compilación editorial y consulta comprador', () => {
  const filas = [
    construirResumenCostesEficiencia({
      escenario: 'compilacion_editorial_2000',
      comercioId: 'TEST_SCALE_2000',
      catalogoSkus: 2000,
      costeCompilacionEditorial: 2003,
      costeConsultaComprador: 0,
      lecturasObservadasEmulador: 2003,
      lecturasFacturadas: null,
      evidenciaFacturacion: 'sin_facturacion_emulador',
    }),
    construirResumenCostesEficiencia({
      escenario: 'consulta_comprador_frio_2000',
      comercioId: 'TEST_SCALE_2000',
      catalogoSkus: 2000,
      metricasApp: { lecturas_catalogo: 2 },
      lecturasObservadasEmulador: 2,
      lecturasFacturadas: null,
      evidenciaFacturacion: 'sin_facturacion_emulador',
    }),
    construirResumenCostesEficiencia({
      escenario: 'consulta_comprador_caliente_2000',
      comercioId: 'TEST_SCALE_2000',
      catalogoSkus: 2000,
      metricasApp: { lecturas_catalogo: 1 },
      lecturasObservadasEmulador: 1,
      lecturasFacturadas: null,
      evidenciaFacturacion: 'sin_facturacion_emulador',
    }),
  ];

  assert.equal(filas[0].coste_compilacion_editorial, 2003);
  assert.equal(filas[0].coste_consulta_comprador, 0);
  assert.equal(filas[1].coste_compilacion_editorial, 0);
  assert.equal(filas[1].coste_consulta_comprador, 2);
  assert.equal(filas[2].coste_consulta_comprador, 1);

  const csv = formatearCsvCostesEficiencia(filas);
  const lineas = csv.split('\n');
  assert.equal(lineas.length, 4);
  assert.ok(lineas[0].includes('lecturas_estimadas_app'));
  assert.ok(lineas[0].includes('lecturas_observadas_emulador'));
  assert.ok(lineas[0].includes('lecturas_facturadas'));
  assert.ok(lineas[0].includes('coste_compilacion_editorial'));
  assert.ok(lineas[0].includes('coste_consulta_comprador'));
  assert.ok(lineas[1].includes(',2003,2003,N/A,'));
  assert.ok(lineas[2].includes(',2,2,N/A,"sin_facturacion_emulador",0,2,'));
});
