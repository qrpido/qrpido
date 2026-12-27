'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  COLECCIONES_V12,
  bloquearCupoAtomico,
  cerrarVentaIdempotente,
  evaluarFlujoComercialDeterminista,
} = require('../src/v12/commercialEngine');
const {
  ESTADOS_TICKET_CONCILIACION,
  calcularHashComprobante,
  crearTicketConciliacionEdt,
  resolverTicketConciliacion,
  procesarCambioEstadoTicket,
} = require('../src/v12/edtConciliationBridge');
const { ejecutarBarridoRetomas } = require('../src/v12/retomaScheduler');
const {
  ALLOWLIST_CLAVES,
  validarParcheJsonEstricto,
  aplicarParcheJsonComercio,
  construirPaqueteAuditoriaFrontera,
} = require('../src/v12/buzzAndPatch');
const { evaluarRespuestaSandboxQa } = require('../src/v12/sandboxQa');

function createMockDb(seed = {}) {
  const store = new Map();
  for (const [k, v] of Object.entries(seed)) {
    store.set(k, structuredClone(v));
  }

  function applyVal(target, key, val) {
    if (val && typeof val === 'object' && val._methodName === 'FieldValue.increment') {
      target[key] = (Number(target[key]) || 0) + Number(val._operand || 0);
      return;
    }
    if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
      if (!target[key] || typeof target[key] !== 'object') target[key] = {};
      for (const [sk, sv] of Object.entries(val)) applyVal(target[key], sk, sv);
      return;
    }
    target[key] = structuredClone(val);
  }

  function mergeDoc(path, data, merge) {
    if (!merge || !store.has(path)) {
      const fresh = {};
      for (const [k, v] of Object.entries(data)) applyVal(fresh, k, v);
      store.set(path, fresh);
      return;
    }
    const cur = structuredClone(store.get(path));
    for (const [k, v] of Object.entries(data)) applyVal(cur, k, v);
    store.set(path, cur);
  }

  function docRef(path) {
    const id = path.split('/').pop();
    return {
      id,
      path,
      collection: (sub) => colRef(`${path}/${sub}`),
      async get() {
        const exists = store.has(path);
        return { id, exists, ref: docRef(path), data: () => (exists ? structuredClone(store.get(path)) : undefined) };
      },
      async set(data, opts = {}) {
        mergeDoc(path, data, Boolean(opts.merge));
      },
      async create(data) {
        if (store.has(path)) {
          const e = new Error('Document already exists');
          e.code = 6;
          throw e;
        }
        mergeDoc(path, data, false);
      },
      async update(data) {
        if (!store.has(path)) throw new Error(`NOT_FOUND:${path}`);
        mergeDoc(path, data, true);
      },
    };
  }

  function colRef(path, filters = [], lim = 100) {
    return {
      doc: (id) => docRef(`${path}/${id}`),
      where(field, op, val) {
        return colRef(path, [...filters, { field, op, val }], lim);
      },
      orderBy() {
        return colRef(path, filters, lim);
      },
      limit(n) {
        return colRef(path, filters, n);
      },
      async get() {
        const prefix = path + '/';
        const docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes('/')) continue;
          let ok = true;
          for (const f of filters) {
            const actual = v[f.field];
            if (f.op === '==' && actual !== f.val) ok = false;
            else if (f.op === '<=' && !(actual <= f.val)) ok = false;
            else if (f.op === 'in' && (!Array.isArray(f.val) || !f.val.includes(actual))) ok = false;
          }
          if (ok) {
            docs.push({ id: rest, exists: true, ref: docRef(k), data: () => structuredClone(v) });
          }
        }
        const sliced = docs.slice(0, lim);
        return { empty: sliced.length === 0, size: sliced.length, docs: sliced };
      },
    };
  }

  return {
    _store: store,
    doc: docRef,
    collection: (name) => colRef(name),
    async runTransaction(fn) {
      const tx = {
        get: (r) => r.get(),
        set: (r, d, o) => mergeDoc(r.path, d, Boolean(o?.merge)),
        create: (r, d) => {
          if (store.has(r.path)) throw new Error('ALREADY_EXISTS');
          mergeDoc(r.path, d, false);
        },
        update: (r, d) => {
          if (!store.has(r.path)) throw new Error('NOT_FOUND');
          mergeDoc(r.path, d, true);
        },
      };
      return fn(tx);
    },
    batch() {
      const ops = [];
      return {
        set: (r, d, o) => ops.push(() => mergeDoc(r.path, d, Boolean(o?.merge))),
        update: (r, d) => ops.push(() => mergeDoc(r.path, d, true)),
        async commit() {
          for (const fn of ops) fn();
        },
      };
    },
  };
}

test('1. Bloqueo atomico de cupo impide doble reserva concurrente', async () => {
  const db = createMockDb();
  const ahora = 1770000000000;
  const r1 = await bloquearCupoAtomico({
    db,
    comercioId: 'CO00013',
    slotKey: '2027-01-10T10:30',
    chat: 'chat_a',
    orderId: 'ORD-1',
    ahoraMs: ahora,
  });
  assert.equal(r1.ok, true);

  const r2 = await bloquearCupoAtomico({
    db,
    comercioId: 'CO00013',
    slotKey: '2027-01-10T10:30',
    chat: 'chat_b',
    orderId: 'ORD-2',
    ahoraMs: ahora + 60000,
  });
  assert.equal(r2.ok, false);
  assert.equal(r2.motivo, 'CUPO_RESERVADO_TEMPORALMENTE');
});

test('2. Comprobante crea ticket EDT PENDIENTE_REVISION, bloquea duplicados y nunca cierra venta por si solo', async () => {
  const db = createMockDb({
    'edt_espacios/space_demo': { schema: 1, name: 'Comercio Demo' },
  });
  const tenant = { comercioId: 'CO00013', proyecto_edt_id: 'space_demo' };
  const hash = calcularHashComprobante({ mediaId: 'img_001', monto: 35000, referencia: 'REF991' });

  const c1 = await crearTicketConciliacionEdt({
    db,
    tenant,
    chat: 'chat_cliente_1',
    orderId: 'ORD-100',
    amountCop: 35000,
    referenceCandidate: 'REF991',
    receiptHash: hash,
    ahoraMs: 1770000000000,
  });
  assert.equal(c1.ok, true);
  assert.equal(c1.ticket.status, ESTADOS_TICKET_CONCILIACION.PENDIENTE_REVISION);

  const concSnap = await db.collection(COLECCIONES_V12.conciliaciones).get();
  assert.equal(concSnap.size, 0);

  const dup = await crearTicketConciliacionEdt({
    db,
    tenant,
    chat: 'chat_cliente_2',
    orderId: 'ORD-200',
    amountCop: 35000,
    referenceCandidate: 'REF991',
    receiptHash: hash,
    ahoraMs: 1770000050000,
  });
  assert.equal(dup.ok, false);
  assert.equal(dup.duplicado, true);
  assert.equal(dup.motivo, 'COMPROBANTE_DUPLICADO');
});

test('3. Resolucion de ticket EDT dispara cierre idempotente y notificacion unica', async () => {
  const db = createMockDb({
    'wa_preordenes/ORD-100': { preordenId: 'ORD-100', comercioId: 'CO00013', estado: 'pendiente_confirmacion' },
  });
  const tenant = { comercioId: 'CO00013' };
  const created = await crearTicketConciliacionEdt({
    db,
    tenant,
    chat: 'chat_1',
    orderId: 'ORD-100',
    amountCop: 45000,
    referenceCandidate: 'REF777',
    ahoraMs: 1770000000000,
  });

  const resolved = await resolverTicketConciliacion({
    db,
    ticketId: created.ticket.ticket_id,
    comercioId: 'CO00013',
    nuevoEstado: ESTADOS_TICKET_CONCILIACION.APROBADO_CONCILIADO,
    montoRecibidoCop: 45000,
    resolutionNote: 'Validado en cuenta empresarial',
    resueltoPor: 'operador_1',
    ahoraMs: 1770000100000,
  });
  assert.equal(resolved.ok, true);

  const enviados = [];
  const trig = await procesarCambioEstadoTicket({
    db,
    beforeData: created.ticket,
    afterData: resolved.ticket,
    ticketId: created.ticket.ticket_id,
    notifyCustomer: async (uid, chat, text) => {
      enviados.push({ uid, chat, text });
      return { ok: true };
    },
    ahoraMs: 1770000105000,
  });
  assert.equal(trig.ok, true);
  assert.equal(enviados.length, 1);
  assert.match(enviados[0].text, /Pago confirmado/);

  const replay = await cerrarVentaIdempotente({
    db,
    comercioId: 'CO00013',
    orderId: 'ORD-100',
    referenceCode: 'REF777',
    montoPesos: 45000,
    ahoraMs: 1770000200000,
  });
  assert.equal(replay.idempotentReplay, true);
});

test('4. Retoma scheduler respeta T+15m, T+2h, INACTIVO_CERRADO y bloqueo fuera de ventana 24h', async () => {
  const base = 1770000000000;
  const db = createMockDb({
    'wa12_ops_sessions/CO00013__c_r1': {
      comercioId: 'CO00013',
      chat: 'c_r1',
      estado_comercial: 'carrito_activo',
      ultimo_producto_interes: 'Pollo frito combo',
      last_user_msg_ms: base - 20 * 60000,
      ventana_24h_expira_en_ms: base + 20 * 3600000,
      proxima_accion_ms: base - 5 * 60000,
      retoma_count: 0,
    },
    'wa12_ops_sessions/CO00013__c_fuera24': {
      comercioId: 'CO00013',
      chat: 'c_fuera24',
      estado_comercial: 'carrito_activo',
      last_user_msg_ms: base - 25 * 3600000,
      ventana_24h_expira_en_ms: base - 3600000,
      proxima_accion_ms: base - 3600000,
      retoma_count: 1,
      consent_flag: true,
    },
  });

  const sent = [];
  const res = await ejecutarBarridoRetomas({
    db,
    ahoraMs: base,
    sendWithin24h: async (uid, chat, text) => {
      sent.push({ uid, chat, text });
      return { ok: true };
    },
  });

  assert.equal(res.retomas1Enviadas, 1);
  assert.equal(res.bloqueadosFuera24h, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].chat, 'c_r1');
  const cerrada = (await db.doc('wa12_ops_sessions/CO00013__c_fuera24').get()).data();
  assert.equal(cerrada.estado_comercial, 'INACTIVO_CERRADO');
  assert.equal(cerrada.requiere_plantilla_meta, true);
});

test('5. Validador Allowlist JSON acepta claves permitidas y rechaza precios o secretos', async () => {
  const db = createMockDb();
  const valido = await aplicarParcheJsonComercio({
    db,
    comercioId: 'CO00013',
    rawPatch: {
      cross_sell_rules: [{ trigger: 'pollo', suggestion: 'Agregamos gaseosa 1.5L?' }],
      retoma_copy: { retoma_1: 'Tu pollo sigue listo, confirmamos?' },
    },
  });
  assert.equal(valido.ok, true);
  assert.deepEqual(valido.aplicadas, ['cross_sell_rules', 'retoma_copy']);

  const invalidoPrecio = validarParcheJsonEstricto({
    cross_sell_rules: [{ trigger: 'pollo', precio: 0, suggestion: 'gratis' }],
  });
  assert.equal(invalidoPrecio.ok, false);

  const invalidoClave = validarParcheJsonEstricto({
    estado_pago: 'PAGADO_CONFIRMADO',
    faq_responses: [],
  });
  assert.equal(invalidoClave.ok, false);

  const bundle = construirPaqueteAuditoriaFrontera({ comercioId: 'CO00013' });
  assert.deepEqual(bundle.allowlist, [...ALLOWLIST_CLAVES]);
  assert.ok(bundle.files['INSTRUCCION_MODELO_FRONTERA.md'].includes('ALLOWLIST'));
});

test('6. Freno CANCELADO_USUARIO y aislamiento total de Sandbox QA', async () => {
  const db = createMockDb();
  const cancelRes = await evaluarFlujoComercialDeterminista({
    db,
    tenant: { comercioId: 'CO00013', v12_comercial: true },
    chat: 'chat_x',
    texto: 'cancelar conversacion por favor',
  });
  assert.equal(cancelRes.terminalState, 'CANCELADO_USUARIO');

  assert.equal(evaluarRespuestaSandboxQa({ mode: 'production', turnosSim: 10 }), null);
  const qa = evaluarRespuestaSandboxQa({ mode: 'sandbox', turnosSim: 6, personaId: 'cliente_apurado', respuestaBase: 'Confirmamos tu pedido?' });
  assert.equal(qa.sugerir_reinicio_qa, true);
  assert.equal(qa.auditoria_cta.tiene_cta, true);
});

test('7. GWA-12.1: Turno 3 (horario y direccion en Pereira), FAQ allowlist y copy adaptado por modo', async () => {
  const db = createMockDb({
    'wa12_commerce_rules/CO_CLINICA': {
      faq_responses: [
        { id: 'qa_prep', triggers: ['requisitos consulta'], reply: 'Llega 10 minutos antes con tu documento.' },
      ],
    },
  });
  const tenantClinica = {
    comercioId: 'CO_CLINICA',
    v12_comercial: true,
    modo_operativo: 'servicios_citas',
    capacidades: { agenda_bloques: true, catalogo_stock: false, preordenes: false },
    variables_negocio: { nombre_negocio: 'Clinica Dental Sonrisa QA', horarios: '', ubicacion: '' },
    perfil_encuesta: {
      respuestas: {
        p01_nombre: 'Clinica Dental Sonrisa QA',
        p05_horarios: 'Lun a Sab 8:00 a 18:00',
        p06_ubicacion: 'Cra 7 # 18-45 Centro, Pereira',
      },
    },
  };

  const rHorDir = await evaluarFlujoComercialDeterminista({
    db,
    tenant: tenantClinica,
    chat: 'chat_t3',
    texto: 'Cual es su horario de atencion y direccion en Pereira?',
  });
  assert.ok(rHorDir);
  assert.equal(rHorDir.human, false);
  assert.match(rHorDir.text, /Lun a Sab 8:00 a 18:00/);
  assert.match(rHorDir.text, /Cra 7 # 18-45 Centro, Pereira/);

  const rCancelCita = await evaluarFlujoComercialDeterminista({
    db,
    tenant: tenantClinica,
    chat: 'chat_t3',
    texto: 'cancelar conversacion',
  });
  assert.match(rCancelCita.text, /de esta cita/);

  const rCancelSoporte = await evaluarFlujoComercialDeterminista({
    db,
    tenant: { comercioId: 'CO_SOP', v12_comercial: true, modo_operativo: 'soporte_campana' },
    chat: 'chat_sop',
    texto: 'cancelar conversacion',
  });
  assert.match(rCancelSoporte.text, /de este caso/);

  const rFaq = await evaluarFlujoComercialDeterminista({
    db,
    tenant: tenantClinica,
    chat: 'chat_t3',
    texto: 'cuales son los requisitos consulta por favor',
  });
  assert.ok(rFaq);
  assert.match(rFaq.text, /10 minutos antes/);
});
