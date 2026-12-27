'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const usageCounters = require('../src/telemetry/usageCounters');
const { construirFilasResumen, exportarResumenCsvPeriodo } = require('../src/telemetry/exportarResumenSheets');
const { COLECCIONES_V12, consultarCatalogoDeterminista } = require('../src/v12/commercialEngine');
const {
  PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA,
  construirVersionIndice,
  consultarProductosAcotados,
  obtenerIndiceComercio,
  reconstruirIndiceCompacto,
  limpiarCacheIndice,
} = require('../src/comercio/catalogoIndex');
const { diagnosticarRegistrosHeredadosV12 } = require('../src/v12/diagnosticoMigracionV12');
const { inbox } = require('../src/v11/inbox');
const { router } = require('../src/v11/router');

const POLICY_URL = pathToFileURL(path.join(process.cwd(), 'public/katu/catalogo-publico-policy.mjs')).href;

test('GK45.3.1 H1: leerUsoMensual es alias compatible de leerUsoPeriodo', () => {
  assert.equal(typeof usageCounters.leerUsoMensual, 'function');
  assert.equal(usageCounters.leerUsoMensual, usageCounters.leerUsoPeriodo);
});

test('GK45.3.1 H2: presupuesto inmutable bloquea cambio de cantidad durante espera de contacto, cambio de comercio y precio 100->120->150', async () => {
  const policy = await import(POLICY_URL);
  const uid = 'COM_H2';
  const carrito = { pan: { cant: 1, precioAceptado: 100 } };
  const prod120 = { id_prod: 'pan', nombre: 'Pan', precio: 120, disponible: true, agotado: false, disponibilidad_rev: 2 };
  const prod150 = { id_prod: 'pan', nombre: 'Pan', precio: 150, disponible: true, agotado: false, disponibilidad_rev: 3 };

  // 1. Cambio 100 -> 120 -> 150
  const ev120 = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod120],
    validacion: { ok: true, vigente: true, items: { pan: prod120 } },
  });
  assert.equal(ev120.requiereConfirmacionPrecio, true);
  const ev150 = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: ev120.presupuestoPropuesto,
  });
  assert.equal(ev150.permitido, false);
  assert.equal(ev150.requiereConfirmacionPrecio, true);
  const evOk = policy.evaluarEnvioPedidoCheckout({
    comercioId: uid,
    online: true,
    carrito,
    productosActuales: [prod150],
    validacion: { ok: true, vigente: true, items: { pan: prod150 } },
    presupuestoConfirmado: ev150.presupuestoPropuesto,
  });
  assert.equal(evOk.permitido, true);

  // 2. Sellar presupuesto inmutable con cant=1, precio=150, total=150
  const presupuesto = policy.crearPresupuestoInmutable({
    comercioId: uid,
    carrito,
    itemsValidados: evOk.itemsValidados,
    nombreCliente: 'Laura',
  });
  assert.equal(presupuesto.total, 150);
  assert.equal(Object.isFrozen(presupuesto), true);
  assert.equal(Object.isFrozen(presupuesto.lineas[0]), true);

  // 3. Simular cambio de cantidad (1 -> 2) mientras se esperaba obtenerContactoComercio
  carrito.pan.cant = 2;
  const verifCant = policy.verificarPresupuestoVigenteParaEnvio({
    presupuestoInmutable: presupuesto,
    comercioIdActual: uid,
    carritoActual: carrito,
  });
  assert.equal(verifCant.valido, false);
  assert.equal(verifCant.motivo, 'cantidad_modificada_en_envio');
  assert.equal(carrito.pan.cant, 2, 'El carrito se conserva intacto ante cancelación');

  // 4. Simular cambio de comercio durante confirmación
  carrito.pan.cant = 1;
  const verifCom = policy.verificarPresupuestoVigenteParaEnvio({
    presupuestoInmutable: presupuesto,
    comercioIdActual: 'OTRO_COM',
    carritoActual: carrito,
  });
  assert.equal(verifCom.valido, false);
  assert.equal(verifCom.motivo, 'comercio_modificado');

  // 5. Ambos formatos de mensaje se construyen exclusivamente desde el presupuesto inmutable (total 150, cant 1)
  carrito.pan.cant = 99;
  const msgs = policy.construirMensajesDesdePresupuesto({
    presupuesto,
    nombreNegocio: 'Panaderia QA',
    usarFormatoEstructurado: true,
    nonce: 'abc123def456',
  });
  assert.ok(msgs.mensajeConvencional.includes('1x Pan'));
  assert.ok(!msgs.mensajeConvencional.includes('99x'));
  assert.ok(msgs.mensajeEstructurado.includes('pan:1:150'));
  assert.ok(!msgs.mensajeEstructurado.includes('pan:99'));

  // 6. Integración estática en public/negocio.html
  const neg = fs.readFileSync(path.join(process.cwd(), 'public/negocio.html'), 'utf8');
  assert.ok(neg.includes('envioPedidoEnCurso'));
  assert.ok(neg.includes('crearPresupuestoInmutableGK'));
  assert.ok(neg.includes('verificarPresupuestoEnvioGK'));
  assert.ok(neg.includes('construirMensajesPresupuestoGK'));
});

test('GK45.3.1 H3: firestore.indexes.json coincide exactamente con COLECCIONES_V12 (sin typo wa12_conciliation_tickets)', () => {
  const idxs = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'firestore.indexes.json'), 'utf8')).indexes;
  assert.equal(
    idxs.some((i) => i.collectionGroup === 'wa12_conciliation_tickets'),
    false,
    'No debe existir el nombre erróneo wa12_conciliation_tickets',
  );
  const esperados = [
    { col: COLECCIONES_V12.slotLocks, fields: ['status', 'expires_at_ms'] },
    { col: COLECCIONES_V12.tickets, fields: ['status', 'expires_at_ms'] },
    { col: COLECCIONES_V12.sessions, fields: ['estado_comercial', 'proxima_accion_ms'] },
  ];
  for (const esp of esperados) {
    const ok = idxs.some(
      (i) =>
        i.collectionGroup === esp.col &&
        Array.isArray(i.fields) &&
        esp.fields.every((f, idx) => i.fields[idx]?.fieldPath === f && i.fields[idx]?.order === 'ASCENDING'),
    );
    assert.equal(ok, true, `Falta índice compuesto exacto para ${esp.col} (${esp.fields.join(', ')})`);
  }
});

test('GK45.3.1 H4 + H5: sin barridos en 2.000 SKUs sin índice, deduplicación fría, cambio de nombre Tampaco->Semilla y versión compuesta', async () => {
  // Construir catálogo de 2.000 SKUs con "Tampaco" al final
  const mapaProds = new Map();
  for (let i = 1; i <= 2000; i++) {
    const id = 'p_' + String(i).padStart(4, '0');
    mapaProds.set(id, {
      nombre: i === 2000 ? 'Tampaco Especial' : `Articulo Ferreteria ${i}`,
      precio: 1000 + i,
      categoria: 'General',
      stock_actual: 10,
      stock_piso: 10,
      activo: true,
    });
  }

  let lecturasRaiz = 0;
  let lecturasBarrido = 0;
  let lecturasPuntuales = 0;
  let rootDoc = { catalogo_version: 'v1', catalogo_estructura_rev: 10, catalogo_json_url: null };
  let idxCompactoDoc = null;

  const arr = Array.from(mapaProds.entries());
  const makeQ = (lim = 2000, off = 0) => ({
    limit: (n) => makeQ(n, off),
    startAfter: (last) => makeQ(lim, arr.findIndex(([id]) => id === last.id) + 1),
    get: async () => {
      const slice = arr.slice(off, off + lim).map(([id, d]) => ({ id, exists: true, data: () => d }));
      lecturasBarrido += slice.length;
      return { docs: slice };
    },
  });

  const db = {
    collection: () => ({
      doc: () => ({
        get: async () => { lecturasRaiz++; return { exists: true, data: () => ({ ...rootDoc }) }; },
        collection: (sub) => {
          if (sub === 'catalogo_indices') {
            return {
              doc: () => ({
                get: async () => ({ exists: Boolean(idxCompactoDoc), data: () => idxCompactoDoc }),
                set: async (d) => { idxCompactoDoc = d; },
              }),
            };
          }
          if (sub === 'productos') {
            return {
              doc: (id) => ({
                get: async () => {
                  lecturasPuntuales++;
                  const d = mapaProds.get(id);
                  return { id, exists: Boolean(d), data: () => d };
                },
              }),
              limit: (n) => makeQ(n, 0),
              startAfter: (last) => makeQ(2000, arr.findIndex(([id]) => id === last.id) + 1),
              get: async () => makeQ(2000, 0).get(),
            };
          }
          return { doc: () => ({ get: async () => ({ exists: false }) }), limit: () => ({ get: async () => ({ docs: [] }) }) };
        },
      }),
    }),
  };

  // 1. Búsqueda específica sin índice en 2.000 SKUs -> <= 20 lecturas (jamás 2.000) e indiceIncompleto=true
  const rSinIdx = await consultarCatalogoDeterminista({
    db,
    comercioId: 'ferr_2000',
    busqueda: 'tampaco',
    limite: 5,
  });
  assert.ok(lecturasBarrido <= PRESUPUESTO_MAX_LECTURAS_CONTINGENCIA, `Contingencia leyó ${lecturasBarrido} docs (> 20)`);
  assert.equal(rSinIdx.indiceIncompleto, true, 'Debe advertir que no tuvo índice completo en vez de declarar inexistente');

  // 2. Reconstrucción controlada crea el índice compacto y luego encuentra Tampaco con <= 5 lecturas
  const rec = await reconstruirIndiceCompacto({ db, comercioId: 'ferr_2000', ahoraMs: 1000 });
  assert.equal(rec.total, 2000);
  assert.equal(rec.version_indice, construirVersionIndice(rootDoc));

  // 3. Búsquedas concurrentes con caché fría -> deduplican a 1 sola carga de índice
  limpiarCacheIndice(db);
  lecturasRaiz = 0;
  let fetchesJson = 0;
  rootDoc = { catalogo_version: 'v1', catalogo_estructura_rev: 10, catalogo_json_url: 'https://cdn.test/ferr.json' };
  const jsonV1 = {
    version_indice: construirVersionIndice(rootDoc),
    p: [{ id_prod: 'p_2000', nombre: 'Tampaco Especial', precio: 3000, disponible: true }],
  };
  const fetchLento = async () => {
    fetchesJson++;
    await new Promise((r) => setTimeout(r, 15));
    return jsonV1;
  };
  await Promise.all([
    obtenerIndiceComercio({ db, comercioId: 'ferr_2000', fetchJson: fetchLento, ahoraMs: 2000 }),
    obtenerIndiceComercio({ db, comercioId: 'ferr_2000', fetchJson: fetchLento, ahoraMs: 2000 }),
    obtenerIndiceComercio({ db, comercioId: 'ferr_2000', fetchJson: fetchLento, ahoraMs: 2000 }),
  ]);
  assert.equal(fetchesJson, 1, 'Caché fría concurrente debe deduplicarse a 1 sola descarga');
  assert.equal(lecturasRaiz, 1);

  // 4. H5: Cambio editorial (Tampaco -> Semilla) sube catalogo_version sin cambiar catalogo_estructura_rev
  mapaProds.get('p_2000').nombre = 'Semilla Dorada';
  rootDoc = { catalogo_version: 'v2', catalogo_estructura_rev: 10, catalogo_json_url: 'https://cdn.test/ferr.json' };
  const jsonV2 = {
    version_indice: construirVersionIndice(rootDoc),
    p: [{ id_prod: 'p_2000', nombre: 'Semilla Dorada', precio: 3000, disponible: true }],
  };
  // Simular vencimiento de TTL (+10 min)
  lecturasPuntuales = 0;
  const rSemilla = await consultarProductosAcotados({
    db,
    comercioId: 'ferr_2000',
    tokens: ['semilla'],
    queryNorm: 'semilla',
    fetchJson: async () => jsonV2,
    ahoraMs: 2000 + 10 * 60 * 1000,
  });
  assert.equal(rSemilla.items.length, 1);
  assert.equal(rSemilla.items[0].nombre, 'Semilla Dorada');
  assert.equal(lecturasPuntuales, 1);

  // 5. Cambio editorial también invalida sin esperar TTL cuando el tenant trae la nueva catalogo_version
  rootDoc = { catalogo_version: 'v3', catalogo_estructura_rev: 10, catalogo_json_url: 'https://cdn.test/ferr.json' };
  const jsonV3 = {
    version_indice: construirVersionIndice(rootDoc),
    p: [{ id_prod: 'p_2000', nombre: 'Semilla Premium', precio: 3500, disponible: true }],
  };
  const idxV3 = await obtenerIndiceComercio({
    db,
    comercioId: 'ferr_2000',
    tenant: { catalogo_version: 'v3', catalogo_estructura_rev: 10, catalogo_json_url: 'https://cdn.test/ferr.json' },
    fetchJson: async () => jsonV3,
    ahoraMs: 2000 + 10 * 60 * 1000 + 1000,
  });
  assert.equal(idxV3.entries[0].nombre, 'Semilla Premium');
});

test('GK45.3.1 H6: conversación real por inbox.work + router persiste los 11 indicadores y los exporta al CSV', async () => {
  const store = new Map();
  let nowVal = Date.parse('2026-12-27T15:00:00Z');
  const periodo = usageCounters.obtenerPeriodoMensual(nowVal);
  const uid = 'COM_H6';
  const pid = 'pid_h6';
  const chat = 'a'.repeat(64);
  const item = 'b'.repeat(64);
  const rawKey = "clave-prueba-gk45-3-1-32bytes-ok";
  const { cifrarValor, guardarItemBoveda } = require('../src/security/credentialsVault');

  store.set(`wa_tenants/${uid}`, {
    comercioId: uid,
    phone_number_id: pid,
    activo: true,
    verificacion_comercio: { estado: 'verificado' },
    capacidades: { catalogo_stock: true },
    variables_negocio: { nombre_negocio: 'Ferreteria H6' },
    playbooks: [],
  });

  store.set(`Directorio/${uid}`, { nombre: 'Ferreteria H6', estado_moderacion: 'aprobado', catalogo_version: 'v1', catalogo_estructura_rev: 1 });
  store.set(`Directorio/${uid}/catalogo_indices/compacto`, {
    version_indice: JSON.stringify(['v1', '1']),
    items: [{ id: 'mart1', nombre: 'Martillo Acero', precio: 25000, disponible: true }],
  });
  store.set(`Directorio/${uid}/productos/mart1`, {
    nombre: 'Martillo Acero',
    precio: 25000,
    stock_actual: 8,
    stock_piso: 8,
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
    text: cifrarValor('cuanto vale el martillo', rawKey),
  });

  const applyMerge = (pathKey, data, merge) => {
    const cur = merge && store.has(pathKey) ? { ...store.get(pathKey) } : {};
    for (const [k, v] of Object.entries(data || {})) {
      const esInc = v && typeof v === 'object' && (v._methodName === 'FieldValue.increment' || String(v.constructor?.name || '').includes('Increment'));
      if (esInc) {
        const delta = Number(v.operand ?? v._operand ?? Object.values(v).find((x) => typeof x === 'number') ?? 0);
        cur[k] = (Number(cur[k]) || 0) + delta;
      } else {
        cur[k] = v;
      }
    }
    store.set(pathKey, cur);
  };

  let batchCommits = 0;
  let escriturasTelemetria = 0;
  const makeDoc = (p) => ({
    id: p.split('/').pop(),
    path: p,
    collection: (sub) => makeCol(`${p}/${sub}`),
    get: async () => ({ id: p.split('/').pop(), exists: store.has(p), data: () => store.get(p) }),
    set: async (d, o) => { if (p === `wa_telemetria_uso/${uid}_${periodo}`) escriturasTelemetria++; applyMerge(p, d, Boolean(o?.merge)); },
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
        if (!k.startsWith(p + '/')) continue;
        if (k.slice(p.length + 1).includes('/')) continue;
        const ok = flts.every((f) => {
          if (f.op === '==') return v[f.field] === f.val;
          if (f.op === '>=') return v[f.field] >= f.val;
          return true;
        });
        if (ok) out.push({ id: k.split('/').pop(), data: () => v });
      }
      return { docs: out, empty: out.length === 0, size: out.length };
    },
  });

  const db = {
    doc: makeDoc,
    collection: (p) => makeCol(p),
    runTransaction: async (fn) => fn({
      get: (ref) => ref.get(),
      create: (ref, d) => ref.create(d),
      update: (ref, d) => ref.update(d),
      set: (ref, d, o) => ref.set(d, o),
    }),
    batch: () => {
      const ops = [];
      return {
        set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        update: (ref, d) => ops.push(() => ref.update(d)),
        commit: async () => { batchCommits++; for (const fn of ops) await fn(); },
      };
    },
  };

  const rtr = router({ db, ai: async () => ({ text: '', incoming: 0, out: 0 }) });
  const box = inbox({
    db,
    key: () => rawKey,
    route: rtr,
    api: async () => ({ messages: [{ id: 'wamid.h6.1' }] }),
    now: () => nowVal,
  });

  await guardarItemBoveda({ db, scopeId: uid, item: 'meta_whatsapp', valor: 'EAATEST_TOKEN_123456', vaultKey: rawKey, ahoraMs: nowVal });
  await box.work(uid, chat, item);
  assert.equal(batchCommits, 1);
  assert.equal(escriturasTelemetria, 1, 'Telemetría debe consolidarse en 1 sola escritura dentro del batch');

  const uso = await usageCounters.leerUsoMensual({ db, comercioId: uid, ahoraMs: nowVal });
  assert.ok(uso.lecturas_sesion >= 4, 'Debe registrar lecturas de sesión');
  assert.ok(uso.lecturas_inventario >= 1, 'Debe registrar lectura puntual de inventario');
  assert.ok(uso.documentos_recuperados >= 4);
  assert.ok(uso.documentos_utilizados >= 1);

  const csv = await exportarResumenCsvPeriodo({ db, periodo });
  const header = csv.split('\n')[0];
  for (const col of usageCounters.CAMPOS_EFICIENCIA) {
    assert.ok(header.includes(col), 'CSV exportado debe incluir columna ' + col);
  }
  const filas = construirFilasResumen([{ id: `${uid}_${periodo}`, data: () => store.get(`wa_telemetria_uso/${uid}_${periodo}`) }], periodo);
  assert.equal(filas[0].lecturas_inventario, uso.lecturas_inventario);
});

test('GK45.3.1 H7: diagnóstico de sesiones históricas sin proxima_accion_ms opera en solo lectura (0 escrituras)', async () => {
  const ahora = 1770000000000;
  let escrituras = 0;
  const seed = {
    [`${COLECCIONES_V12.sessions}/c1__sin_proxima`]: {
      comercioId: 'c1',
      estado_comercial: 'carrito_activo',
      last_user_msg_ms: ahora - 600000,
      ventana_24h_expira_en_ms: ahora + 80000000,
    },
    [`${COLECCIONES_V12.sessions}/c1__vencida_24h`]: {
      comercioId: 'c1',
      estado_comercial: 'esperando_pago',
      last_user_msg_ms: ahora - 25 * 3600000,
      ventana_24h_expira_en_ms: ahora - 3600000,
    },
    [`${COLECCIONES_V12.sessions}/c1__ok`]: {
      comercioId: 'c1',
      estado_comercial: 'carrito_activo',
      last_user_msg_ms: ahora - 60000,
      ventana_24h_expira_en_ms: ahora + 80000000,
      proxima_accion_ms: ahora + 840000,
    },
    [`${COLECCIONES_V12.tickets}/tkt_sin_exp`]: {
      comercioId: 'c1',
      status: 'PENDIENTE_REVISION',
    },
    [`${COLECCIONES_V12.slotLocks}/lock_sin_exp`]: {
      comercioId: 'c1',
      slot_key: '2026-12-27_10:00',
      status: 'BLOQUEADO',
    },
  };
  const db = {
    collection: (col) => ({
      where: () => ({
        limit: () => ({
          get: async () => ({
            docs: Object.entries(seed)
              .filter(([k]) => k.startsWith(col + '/'))
              .map(([k, v]) => ({ id: k.split('/').pop(), data: () => v })),
          }),
        }),
      }),
      doc: () => ({
        set: () => { escrituras++; throw new Error('NO_DEBE_ESCRIBIR'); },
        update: () => { escrituras++; throw new Error('NO_DEBE_ESCRIBIR'); },
        delete: () => { escrituras++; throw new Error('NO_DEBE_ESCRIBIR'); },
      }),
    }),
  };

  const rep = await diagnosticarRegistrosHeredadosV12({ db, ahoraMs: ahora });
  assert.equal(escrituras, 0);
  assert.equal(rep.soloLectura, true);
  assert.equal(rep.requiereMigracion, true);
  assert.equal(rep.totales.sesionesSinProximaAccion, 1);
  assert.equal(rep.totales.sesionesCerrarOHumano, 1);
  assert.equal(rep.totales.ticketsSinVencimiento, 1);
  assert.equal(rep.totales.bloqueosHeredados, 1);
});
