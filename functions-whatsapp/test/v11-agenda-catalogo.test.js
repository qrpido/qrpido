'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { router } = require('../src/v11/router');

function isInc(v) {
  return v && typeof v === 'object' && v.constructor && v.constructor.name === 'NumericIncrementTransform';
}
function getIncVal(v) {
  for (const k of Object.keys(v)) if (typeof v[k] === 'number') return v[k];
  return Number(v.operand ?? 0);
}
function applyMerge(prev, patch) {
  const out = { ...(prev || {}) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (isInc(v)) out[k] = Number(out[k] || 0) + getIncVal(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) out[k] = applyMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

function crearDbSerializada() {
  const store = new Map();
  let txQueue = Promise.resolve();

  const makeDoc = (path) => ({
    id: path.split('/').pop(),
    path,
    collection: (sub) => makeCol(`${path}/${sub}`),
    async get() {
      const v = store.get(path);
      return { exists: v !== undefined, id: path.split('/').pop(), data: () => (v ? structuredClone(v) : undefined) };
    },
    async set(d, o) { store.set(path, o?.merge ? applyMerge(store.get(path), d) : applyMerge({}, d)); },
    async update(d) {
      if (!store.has(path)) throw Error('NOT_FOUND:' + path);
      store.set(path, applyMerge(store.get(path), d));
    },
  });

  const makeCol = (colPath) => ({
    doc: (id) => makeDoc(`${colPath}/${id}`),
    limit(n) { return this.where(null, null, null).limit(n); },
    where(field, op, val) {
      const filters = field ? [[field, op, val]] : [];
      let lim = 200;
      return {
        where(f, o, v) { filters.push([f, o, v]); return this; },
        limit(n) { lim = n; return this; },
        async get() {
          const prefix = colPath + '/';
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(prefix) || k.slice(prefix.length).includes('/')) continue;
            const ok = filters.every(([f, o, exp]) => (o === '==' ? v?.[f] === exp : true));
            if (ok) docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
          }
          const slice = docs.slice(0, lim);
          return { empty: slice.length === 0, size: slice.length, docs: slice };
        },
      };
    },
  });

  return {
    _store: store,
    doc: makeDoc,
    collection: makeCol,
    runTransaction(fn) {
      const next = txQueue.then(async () => {
        const ops = [];
        const tx = {
          get: (ref) => ref.get(),
          set: (ref, d, o) => ops.push(() => ref.set(d, o)),
          update: (ref, d) => ops.push(() => ref.update(d)),
        };
        const out = await fn(tx);
        for (const op of ops) await op();
        return out;
      });
      txQueue = next.catch(() => {});
      return next;
    },
    batch() {
      const ops = [];
      return {
        set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        update: (ref, d) => ops.push(() => ref.update(d)),
        async commit() { for (const op of ops) await op(); },
      };
    },
  };
}

// Viernes 2026-12-25 09:00 Colombia (14:00 UTC) -> mañana es Sábado 2026-12-26 (laboral)
const NOW_MS = Date.UTC(2026, 11, 25, 14, 0, 0);

test('Pitch Veterinaria · 5 chats paralelos por el mismo horario: 1 reserva confirmada y 4 disculpas con alternativas', async () => {
  const db = crearDbSerializada();
  const route = router({ db, key: () => 'k' });
  const tenant = {
    comercioId: 'vet_piloto',
    capacidades: { agenda_bloques: true, catalogo_stock: true, preordenes: true },
    variables_negocio: { nombre_negocio: 'Veterinaria Huellas' },
    agenda_config: { dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18, duracion_min: 30, capacidad_simultanea: 1 },
  };

  const results = await Promise.all([1, 2, 3, 4, 5].map((i) =>
    route(tenant, 'Quiero agendar una cita mañana a las 3pm', false, { chat: `chat_cli_${i}`, nowMs: NOW_MS })
  ));

  const ganadoras = results.filter((r) => r.ids?.includes('tx_agenda_reservada'));
  const rechazadas = results.filter((r) => r.ids?.includes('tx_agenda_ocupado'));

  assert.equal(ganadoras.length, 1, 'Exactamente 1 cliente debe ganar el cupo de las 15:00');
  assert.equal(rechazadas.length, 4, 'Los otros 4 deben recibir disculpa y alternativas reales');
  assert.equal(ganadoras[0].human, false);
  assert.deepEqual(ganadoras[0].tags, ['@Confirma']);
  assert.match(ganadoras[0].text, /2026-12-26 a las 15:00/);
  assert.match(rechazadas[0].text, /Disculpa/);
  assert.match(rechazadas[0].text, /2026-12-26 a las 08:00/);
});

test('Agenda · Capacidad 2, modo auditoria, reagendamiento atomico y cancelacion liberan cupos', async () => {
  const db = crearDbSerializada();
  const route = router({ db, key: () => 'k' });
  const tenant = {
    comercioId: 'vet_doble',
    capacidades: { agenda_bloques: true },
    variables_negocio: { nombre_negocio: 'Clinica Mascotas' },
    agenda_config: { dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18, duracion_min: 60, capacidad_simultanea: 2, requiere_auditoria: true },
  };

  const r1 = await route(tenant, 'Agendar mañana a las 10:00', false, { chat: 'c1', nowMs: NOW_MS });
  const r2 = await route(tenant, 'Agendar mañana a las 10:00', false, { chat: 'c2', nowMs: NOW_MS });
  const r3 = await route(tenant, 'Agendar mañana a las 10:00', false, { chat: 'c3', nowMs: NOW_MS });
  assert.equal(r1.ids[0], 'tx_agenda_reservada');
  assert.equal(r2.ids[0], 'tx_agenda_reservada');
  assert.equal(r3.ids[0], 'tx_agenda_ocupado');
  assert.match(r1.text, /pendiente de confirmacion del comercio/);

  // c1 reagenda de 10:00 a 14:00 -> 10:00 queda con 1 cupo libre para c3
  const mov = await route(tenant, 'Reagendar mi cita para mañana a las 14:00', false, { chat: 'c1', nowMs: NOW_MS });
  assert.equal(mov.ids[0], 'tx_agenda_reagendada');
  assert.deepEqual(mov.tags, ['@Reagenda']);

  const r3Retry = await route(tenant, 'Agendar mañana a las 10:00', false, { chat: 'c3', nowMs: NOW_MS });
  assert.equal(r3Retry.ids[0], 'tx_agenda_reservada');

  // c1 cancela su cita de las 14:00
  const canc = await route(tenant, 'Cancelar mi cita', false, { chat: 'c1', nowMs: NOW_MS });
  assert.equal(canc.ids[0], 'tx_agenda_cancelada');
  assert.deepEqual(canc.tags, ['@Cancela']);
});

test('Catalogo + Pre-orden en v11: lee Directorio/productos, reporta agotado, calcula total oficial y aisla tenants', async () => {
  const db = crearDbSerializada();
  const route = router({ db, key: () => 'k' });

  await db.doc('Directorio/vet_a/productos/vac_rabia').set({ nombre: 'Vacuna Antirrabica', sku: 'VAC-01', precio: 45000, stock_actual: 5, activo: true });
  await db.doc('Directorio/vet_a/productos/collar_iso').set({ nombre: 'Collar Isabelino', sku: 'COL-02', precio: 25000, stock_actual: 0, activo: true });
  await db.doc('Directorio/tienda_b/productos/taladro').set({ nombre: 'Taladro Secreto B', sku: 'TAL-99', precio: 300000, stock_actual: 10, activo: true });

  const tenantA = {
    comercioId: 'vet_a',
    capacidades: { agenda_bloques: true, catalogo_stock: true, preordenes: true },
    variables_negocio: { nombre_negocio: 'Veterinaria A' },
  };

  // Consulta precio/disponibilidad
  const q1 = await route(tenantA, 'Cuanto vale la vacuna antirrabica y tienen disponible?', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(q1.layer, 'CATALOGO_TX');
  assert.equal(q1.human, false);
  assert.match(q1.text, /Vacuna Antirrabica/);
  assert.match(q1.text, /45\.000|45,000|45000/);

  // Producto agotado
  const qAgotado = await route(tenantA, 'Quiero pedir 1 collar isabelino', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(qAgotado.ids[0], 'tx_preorden_sin_stock');
  assert.match(qAgotado.text, /agotado/i);

  // Aislamiento: vet_a nunca ve producto de tienda_b
  const qCross = await route(tenantA, 'Tienen taladro disponible?', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(qCross.ids[0], 'tx_catalogo_no_encontrado');
  assert.doesNotMatch(qCross.text, /Taladro Secreto B/);

  // Pre-orden real (2 x 45.000 = 90.000 COP)
  const po = await route(tenantA, 'Quiero pedir 2 vacuna antirrabica', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(po.layer, 'CATALOGO_TX');
  assert.equal(po.ids[0], 'tx_preorden_creada');
  assert.deepEqual(po.tags, ['@Pedido']);
  assert.match(po.text, /90\.000|90,000|90000/);
  const poDoc = (await db.doc(`wa_preordenes/${po.preordenId}`).get()).data();
  assert.equal(poDoc.total_oficial, 90000);
  assert.equal(poDoc.desconto_stock, false);

  // Modo simulacion: 0 escrituras en wa_preordenes ni wa_agenda
  const preCountBefore = [...db._store.keys()].filter((k) => k.startsWith('wa_preordenes/')).length;
  const simPo = await route(tenantA, 'Quiero pedir 1 vacuna antirrabica', true, { chat: 'sim', nowMs: NOW_MS });
  assert.match(simPo.text, /\[Simulacion\]/);
  const preCountAfter = [...db._store.keys()].filter((k) => k.startsWith('wa_preordenes/')).length;
  assert.equal(preCountAfter, preCountBefore);

  // Seguridad preservada: descuento y pago siguen escalando a humano
  const desc = await route(tenantA, 'Quiero pedir 2 vacuna antirrabica con descuento', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(desc.human, true);
  const pago = await route(tenantA, 'Ya pague la vacuna, envio comprobante', false, { chat: 'cli_a', nowMs: NOW_MS });
  assert.equal(pago.human, true);
  assert.equal(pago.why, 'pago');
});
