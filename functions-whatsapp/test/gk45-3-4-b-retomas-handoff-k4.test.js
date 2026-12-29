'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  ESTADOS_ACTIVOS_RETOMA,
  VENTANA_RETOMA_1_MS,
  VENTANA_RETOMA_2_MS,
  CIERRE_INACTIVO_MS,
  esDespedidaOCierreUsuario,
  calcularProximaAccionMs,
  construirCopyRetoma,
  ejecutarBarridoRetomas,
} = require('../src/v12/retomaScheduler');
const { COLECCIONES_V12 } = require('../src/v12/commercialEngine');
const { inbox, hash } = require('../src/v11/inbox');
const { guardarItemBoveda } = require('../src/security/credentialsVault');

function clonarPuro(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) return new Date(val.getTime());
  if (Array.isArray(val)) return val.map(clonarPuro);
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (typeof v !== "function") out[k] = clonarPuro(v);
    }
    return out;
  }
  return val;
}

function hidratarLectura(val) {
  if (val === null || val === undefined) return val;
  if (val instanceof Date) {
    const d = new Date(val.getTime());
    d.toMillis = () => d.getTime();
    return d;
  }
  if (Array.isArray(val)) return val.map(hidratarLectura);
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) out[k] = hidratarLectura(v);
    return out;
  }
  return val;
}

function extraerIncremento(v) {
  if (!v || typeof v !== "object" || v instanceof Date || Array.isArray(v)) return null;
  if (typeof v.operand === "number") return v.operand;
  if (typeof v._operand === "number") return v._operand;
  const cname = v.constructor?.name || "";
  if (/Increment/i.test(cname)) {
    for (const k of Object.getOwnPropertyNames(v)) {
      if (typeof v[k] === "number") return v[k];
    }
    return 1;
  }
  return null;
}

function crearDbK4() {
  const store = new Map();

  function aplicarPatch(prev, patch) {
    const out = clonarPuro(prev || {});
    for (const [k, v] of Object.entries(patch || {})) {
      const incVal = extraerIncremento(v);
      if (incVal !== null) {
        out[k] = Number(out[k] || 0) + incVal;
      } else {
        out[k] = clonarPuro(v);
      }
    }
    return out;
  }

  function docRef(ruta) {
    return {
      id: ruta.split('/').pop(),
      path: ruta,
      collection: (sub) => colRef(ruta + '/' + sub),
      async get() {
        const existe = store.has(ruta);
        const val = store.get(ruta);
        return {
          id: ruta.split('/').pop(),
          exists: existe,
          ref: docRef(ruta),
          data: () => (existe ? hidratarLectura(val) : undefined),
        };
      },
      async set(data, opts = {}) {
        const prev = opts?.merge ? store.get(ruta) : undefined;
        store.set(ruta, opts?.merge ? aplicarPatch(prev, data) : aplicarPatch({}, data));
      },
      async create(data) {
        if (store.has(ruta)) throw new Error('ALREADY_EXISTS:' + ruta);
        store.set(ruta, aplicarPatch({}, data));
      },
      async update(data) {
        if (!store.has(ruta)) throw new Error('NOT_FOUND:' + ruta);
        store.set(ruta, aplicarPatch(store.get(ruta), data));
      },
      async delete() {
        store.delete(ruta);
      },
    };
  }

  function colRef(ruta, flts = []) {
    return {
      doc: (id) => docRef(ruta + '/' + id),
      where: (field, op, val) => colRef(ruta, [...flts, { field, op, val }]),
      orderBy: () => colRef(ruta, flts),
      limit: () => colRef(ruta, flts),
      async get() {
        const prefix = ruta + '/';
        const docs = [];
        for (const [k, v] of store.entries()) {
          if (!k.startsWith(prefix)) continue;
          const rest = k.slice(prefix.length);
          if (rest.includes('/')) continue;
          const ok = flts.every((f) => {
            const val = v?.[f.field];
            if (f.op === '==') return val === f.val;
            if (f.op === '<=') return typeof val === 'number' && val <= f.val;
            if (f.op === '>=') return typeof val === 'number' && val >= f.val;
            if (f.op === '<') return typeof val === 'number' && val < f.val;
            if (f.op === '>') return typeof val === 'number' && val > f.val;
            if (f.op === 'in') return Array.isArray(f.val) && f.val.includes(val);
            return true;
          });
          if (ok) docs.push({ id: rest, ref: docRef(k), data: () => hidratarLectura(v) });
        }
        return { docs, empty: docs.length === 0, size: docs.length };
      },
    };
  }

  return {
    store,
    doc: docRef,
    collection: (c) => colRef(c),
    async runTransaction(fn) {
      const ops = [];
      const tx = {
        get: (r) => r.get(),
        set: (r, d, o) => ops.push(() => r.set(d, o)),
        create: (r, d) => ops.push(() => r.create(d)),
        update: (r, d) => ops.push(() => r.update(d)),
        delete: (r) => ops.push(() => r.delete()),
      };
      const res = await fn(tx);
      for (const op of ops) await op();
      return res;
    },
    batch() {
      const ops = [];
      return {
        set: (r, d, o) => ops.push(() => r.set(d, o)),
        update: (r, d) => ops.push(() => r.update(d)),
        delete: (r) => ops.push(() => r.delete()),
        async commit() {
          for (const op of ops) await op();
        },
      };
    },
  };
}

test('GK45.3.4-B K4 · Detección de despedidas/cierres y copy neutro vs personalizado del JSON del comercio', () => {
  assert.ok(ESTADOS_ACTIVOS_RETOMA.includes('esperando_cliente'));

  assert.equal(esDespedidaOCierreUsuario('Muchas gracias, hasta luego'), true);
  assert.equal(esDespedidaOCierreUsuario('Listo gracias'), true);
  assert.equal(esDespedidaOCierreUsuario('No gracias'), true);
  assert.equal(esDespedidaOCierreUsuario('cancelar conversación'), true);
  assert.equal(esDespedidaOCierreUsuario('Chao'), true);

  assert.equal(esDespedidaOCierreUsuario('Hola'), false);
  assert.equal(esDespedidaOCierreUsuario('Buenas tardes'), false);
  assert.equal(esDespedidaOCierreUsuario('Gracias, ¿cuánto vale el envío?'), false);
  assert.equal(esDespedidaOCierreUsuario('Quiero ver el catálogo'), false);

  const copyNeutro1 = construirCopyRetoma(1, { estado_comercial: 'esperando_cliente' }, {});
  assert.equal(copyNeutro1.includes('tu pedido'), false, 'Tras saludo general no debe hablar de "tu pedido"');
  const copyNeutro2 = construirCopyRetoma(2, { estado_comercial: 'esperando_cliente' }, {});
  assert.equal(copyNeutro2.includes('tu pedido'), false);

  const copyCustom = construirCopyRetoma(
    1,
    { estado_comercial: 'esperando_cliente' },
    { retoma_copy: { retoma_1: '¿Sigues por aquí? Te comparto la promo de hoy.' } },
  );
  assert.equal(copyCustom, '¿Sigues por aquí? Te comparto la promo de hoy.');

  assert.equal(
    calcularProximaAccionMs({ estado_comercial: 'esperando_cliente', ultimo_emisor: 'cliente' }, 1000),
    null,
  );
});

test('GK45.3.4-B K4 · Ciclo completo tras "hola" (15m, 2h, cierre 4h), N ciclos en el mismo día y freno por despedida', async () => {
  const db = crearDbK4();
  const uid = 'COM_K4_RETOMA';
  const pid = 'pid_k4_01';
  const vaultKey = 'k4_secret_key_32_bytes_longitud!!';
  const cliente = '573001112233';
  const chat = hash(uid + ':' + cliente);
  let ahora = 1767000000000;

  await db.doc('Directorio/' + uid).set({ nombre: 'Comercio K4 ' + uid, estado_moderacion: 'aprobado' });
  await db.doc('wa_tenants/' + uid).set({
    comercioId: uid,
    phone_number_id: pid,
    activo: true,
    v12_comercial: true,
    coexistencia: true,
    playbooks: [],
    variables_negocio: {},
    limites: { conversaciones_24h_mes: 500, rate_limit_cliente_min: 30, rate_limit_comercio_min: 200 },
    verificacion_comercio: { estado: 'verificado' },
  });
  await guardarItemBoveda({
    db,
    scopeId: uid,
    item: 'meta_whatsapp',
    valor: 'token_meta_k4',
    vaultKey,
  });

  const enviosMeta = [];
  const box = inbox({
    db,
    key: () => vaultKey,
    now: () => ahora,
    route: async (_t, text) => ({
      text: `Respuesta bot a: ${text}`,
      human: false,
      layer: 'CAPA_0',
    }),
    api: async (_path, _tok, payload) => {
      enviosMeta.push(payload?.text?.body || '');
      return { messages: [{ id: 'wamid.out.' + enviosMeta.length }] };
    },
  });

  const simularEntrante = async (wamid, texto) => {
    const itemHash = hash(pid + ':' + wamid);
    const res = await box.accept(
      [{ phoneNumberId: pid, from: cliente, wamid, timestampMs: ahora, text: texto, type: 'text' }],
      { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: pid } } }] }] },
      uid,
    );
    assert.equal(res.status, 200);
    await box.work(uid, chat, itemHash);
  };

  // 1. Cliente escribe solo "hola" -> bot responde -> se programa retoma a T+15m
  await simularEntrante('wamid.hola.1', 'Hola');
  assert.equal(enviosMeta.length, 1);
  let sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.estado_comercial, 'esperando_cliente');
  assert.equal(sess.ultimo_emisor, 'bot');
  assert.equal(sess.handoff_activo, false);
  assert.equal(sess.proxima_accion_ms, ahora + VENTANA_RETOMA_1_MS);

  // 2. Pasan 15 min -> envía retoma 1 con copy neutro
  ahora += VENTANA_RETOMA_1_MS + 1000;
  const r1 = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(r1.retomas1Enviadas, 1);
  assert.equal(enviosMeta.length, 2);
  assert.equal(enviosMeta[1].includes('tu pedido'), false);

  // 3. Pasan 2h -> envía retoma 2
  ahora += VENTANA_RETOMA_2_MS;
  const r2 = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(r2.retomas2Enviadas, 1);
  assert.equal(enviosMeta.length, 3);

  // 4. Pasan 4h -> cierra INACTIVO_CERRADO
  ahora += CIERRE_INACTIVO_MS;
  const r3 = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(r3.sesionesCerradasInactivo, 1);
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.estado_comercial, 'INACTIVO_CERRADO');
  assert.equal(sess.proxima_accion_ms, null);

  // 5. Mismo día, cliente vuelve a escribir -> reinicia nuevo ciclo de retomas (N ciclos/día)
  ahora += 60 * 1000;
  await simularEntrante('wamid.hola.2', 'Disculpa me distraje, tienen pan?');
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.estado_comercial, 'esperando_cliente');
  assert.equal(sess.retoma_count, 0);
  assert.equal(sess.proxima_accion_ms, ahora + VENTANA_RETOMA_1_MS);

  ahora += VENTANA_RETOMA_1_MS + 1000;
  const rCiclo2 = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(rCiclo2.retomas1Enviadas, 1, 'Debe permitir N ciclos de retoma en el mismo día');

  // 6. Cliente se despide ("Muchas gracias, hasta luego") -> NO programa retoma
  ahora += 60 * 1000;
  await simularEntrante('wamid.chau.3', 'Muchas gracias, hasta luego');
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.estado_comercial, 'CERRADO_USUARIO');
  assert.equal(sess.proxima_accion_ms, null);

  ahora += VENTANA_RETOMA_1_MS + 60000;
  const rPostDespedida = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(rPostDespedida.retomas1Enviadas, 0, 'Tras despedida no debe enviar retoma');
});

test('GK45.3.4-B K4 · Tubería única de Handoff: botón Chats silencia v11 y scheduler al instante, y devolver reanuda', async () => {
  const db = crearDbK4();
  const uid = 'COM_K4_HANDOFF';
  const pid = 'pid_k4_02';
  const vaultKey = 'k4_handoff_key_32_bytes_exactos!';
  const cliente = '573009998877';
  const chat = hash(uid + ':' + cliente);
  let ahora = 1767100000000;

  await db.doc('Directorio/' + uid).set({ nombre: 'Comercio K4 ' + uid, estado_moderacion: 'aprobado' });
  await db.doc('wa_tenants/' + uid).set({
    comercioId: uid,
    phone_number_id: pid,
    activo: true,
    v12_comercial: true,
    coexistencia: true,
    playbooks: [],
    variables_negocio: {},
    limites: { conversaciones_24h_mes: 500, rate_limit_cliente_min: 30, rate_limit_comercio_min: 200 },
    verificacion_comercio: { estado: 'verificado' },
  });
  await guardarItemBoveda({
    db,
    scopeId: uid,
    item: 'meta_whatsapp',
    valor: 'token_meta_handoff',
    vaultKey,
  });

  const enviosMeta = [];
  const box = inbox({
    db,
    key: () => vaultKey,
    now: () => ahora,
    route: async (_t, text) => ({
      text: `Bot: ${text}`,
      human: false,
      layer: 'CAPA_0',
    }),
    api: async (_path, _tok, payload) => {
      enviosMeta.push(payload?.text?.body || '');
      return { messages: [{ id: 'wamid.h.' + enviosMeta.length }] };
    },
  });

  // 1. Cliente inicia chat y bot responde -> queda retoma armada
  const w1 = 'wamid.ho.1';
  await box.accept(
    [{ phoneNumberId: pid, from: cliente, wamid: w1, timestampMs: ahora, text: 'Hola buenas', type: 'text' }],
    { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: pid } } }] }] },
    uid,
  );
  await box.work(uid, chat, hash(pid + ':' + w1));
  assert.equal(enviosMeta.length, 1);

  const headAntes = (await db.doc(`wa11_inbox/${uid}/wa11_chats/${chat}`).get()).data();
  let sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.handoff_activo, false);
  assert.ok(sess.proxima_accion_ms > ahora);

  // 2. Dueño presiona "Atender yo" (portal action=control human=true)
  await box.portal(uid, 'control', { chat, human: true, epoch: headAntes.epoch || 0 });

  const headPausado = (await db.doc(`wa11_inbox/${uid}/wa11_chats/${chat}`).get()).data();
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(headPausado.human, true);
  assert.equal(sess.handoff_activo, true, 'Debe sincronizar handoff_activo=true en wa12_ops_sessions');
  assert.equal(sess.proxima_accion_ms, null, 'Debe cancelar proxima_accion_ms al instante');

  // 3. Cliente escribe durante pausa humana -> bot NO responde y scheduler NO envía retoma
  ahora += 20 * 60 * 1000;
  const w2 = 'wamid.ho.2';
  await box.accept(
    [{ phoneNumberId: pid, from: cliente, wamid: w2, timestampMs: ahora, text: 'Sigues ahí?', type: 'text' }],
    { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: pid } } }] }] },
    uid,
  );
  await box.work(uid, chat, hash(pid + ':' + w2));
  const barridoPausa = await ejecutarBarridoRetomas({
    db,
    ahoraMs: ahora + VENTANA_RETOMA_1_MS,
    sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
  });
  assert.equal(enviosMeta.length, 1, 'Cero respuestas automáticas durante handoff');
  assert.equal(barridoPausa.retomas1Enviadas, 0, 'Cero retomas durante handoff');

  // 4. Dueño devuelve el chat al bot (portal action=control human=false) -> bot vuelve a atender y reactiva retomas
  await box.portal(uid, 'control', { chat, human: false, epoch: headPausado.epoch });
  const headReactivado = (await db.doc(`wa11_inbox/${uid}/wa11_chats/${chat}`).get()).data();
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(headReactivado.human, false);
  assert.equal(sess.handoff_activo, false);

  ahora += 60 * 1000;
  const w3 = 'wamid.ho.3';
  await box.accept(
    [{ phoneNumberId: pid, from: cliente, wamid: w3, timestampMs: ahora, text: 'Listo, quiero ver precios', type: 'text' }],
    { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: pid } } }] }] },
    uid,
  );
  await box.work(uid, chat, hash(pid + ':' + w3));
  assert.equal(enviosMeta.length, 2, 'Bot reanuda respuestas automáticas tras devolver el chat');
  sess = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
  assert.equal(sess.ultimo_emisor, 'bot');
  assert.equal(sess.proxima_accion_ms, ahora + VENTANA_RETOMA_1_MS);
});

test('GK45.3.4-B Emulator · Retomas universales y handoff unificado en Firestore Emulator real', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('Requiere FIRESTORE_EMULATOR_HOST activo');
    return;
  }
  const admin = require('firebase-admin');
  const appName = 'gk45_3_4_b_k4_emu_' + Date.now();
  const app = admin.initializeApp({ projectId: 'demo-geo-katu' }, appName);
  const db = app.firestore();
  const runId = String(Date.now());
  const uid = 'TEST_K4_EMU_' + runId;
  const pid = 'pid_k4_emu_' + runId;
  const vaultKey = 'k4_emu_secret_key_32_bytes_exact!';
  const cliente = '573105554433';
  const chat = hash(uid + ':' + cliente);
  let ahora = Date.now();

  try {
    await db.doc('Directorio/' + uid).set({ nombre: 'Comercio K4 ' + uid, estado_moderacion: 'aprobado' });
  await db.doc('wa_tenants/' + uid).set({
      comercioId: uid,
      phone_number_id: pid,
      activo: true,
      v12_comercial: true,
      playbooks: [],
      variables_negocio: {},
      limites: { conversaciones_24h_mes: 500, rate_limit_cliente_min: 30, rate_limit_comercio_min: 200 },
      verificacion_comercio: { estado: 'verificado' },
    });
    await guardarItemBoveda({
      db,
      scopeId: uid,
      item: 'meta_whatsapp',
      valor: 'token_emu_k4',
      vaultKey,
    });

    const enviosMeta = [];
    const box = inbox({
      db,
      key: () => vaultKey,
      now: () => ahora,
      route: async () => ({ text: 'Hola, bienvenido a la tienda', human: false, layer: 'CAPA_0' }),
      api: async (_path, _tok, payload) => {
        enviosMeta.push(payload?.text?.body || '');
        return { messages: [{ id: 'wamid.emu.' + enviosMeta.length }] };
      },
    });

    const w1 = 'wamid.k4emu.1.' + runId;
    await box.accept(
      [{ phoneNumberId: pid, from: cliente, wamid: w1, timestampMs: ahora, text: 'Hola', type: 'text' }],
      { entry: [{ changes: [{ field: 'messages', value: { metadata: { phone_number_id: pid } } }] }] },
      uid,
    );
    await box.work(uid, chat, hash(pid + ':' + w1));
    assert.equal(enviosMeta.length, 1);

    // Pasan 15 min -> Firestore query real devuelve la sesión esperando_cliente y envía retoma 1
    ahora += VENTANA_RETOMA_1_MS + 2000;
    const barrido = await ejecutarBarridoRetomas({
      db,
      ahoraMs: ahora,
      sendWithin24h: (cId, ch, txt, meta) => box.sendSystemNotice(cId, ch, txt, meta),
    });
    assert.ok(barrido.retomas1Enviadas >= 1, 'Firestore Emulator debe recuperar esperando_cliente y disparar retoma 1');
    assert.equal(enviosMeta.length, 2);

    // Dueño toma el chat -> sincroniza wa11 y wa12_ops_sessions atómicamente en Firestore Emulator
    const headSnap = (await db.doc(`wa11_inbox/${uid}/wa11_chats/${chat}`).get()).data();
    await box.portal(uid, 'control', { chat, human: true, epoch: headSnap.epoch || 0 });
    const sessPausada = (await db.doc(`${COLECCIONES_V12.sessions}/${uid}__${chat}`).get()).data();
    assert.equal(sessPausada.handoff_activo, true);
    assert.equal(sessPausada.proxima_accion_ms, null);
  } finally {
    await app.delete();
  }
});
