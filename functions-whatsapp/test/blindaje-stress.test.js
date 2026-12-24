'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { router } = require('../src/v11/router');
const { inbox, hash } = require('../src/v11/inbox');
const { guardarItemBoveda } = require('../src/security/credentialsVault');
const { obtenerPeriodoMensual } = require('../src/telemetry/usageCounters');

const KEY = () => 'clave-maestra-test-blindaje-2026-geokatu';

function isInc(v) {
  return v && typeof v === 'object' && v.constructor && v.constructor.name === 'NumericIncrementTransform';
}
function getIncVal(v) {
  for (const k of Object.keys(v)) {
    if (typeof v[k] === 'number') return v[k];
  }
  return Number(v.operand ?? 0);
}
function applyMerge(prev, patch) {
  const out = { ...(prev || {}) };
  for (const [k, v] of Object.entries(patch || {})) {
    if (isInc(v)) {
      out[k] = Number(out[k] || 0) + getIncVal(v);
    } else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      out[k] = applyMerge(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}
function wrapDates(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj };
  for (const [k, v] of Object.entries(out)) {
    if (v instanceof Date) out[k] = { toMillis: () => v.getTime(), _date: v };
  }
  return out;
}

function crearDbMemoria() {
  const store = new Map();
  const makeDoc = (path) => ({
    id: path.split('/').pop(),
    path,
    collection(sub) { return makeCol(`${path}/${sub}`); },
    async get() {
      const val = store.get(path);
      return { exists: val !== undefined, id: path.split('/').pop(), data: () => (val ? wrapDates(val) : undefined) };
    },
    async set(data, opts) {
      store.set(path, opts?.merge ? applyMerge(store.get(path), data) : applyMerge({}, data));
    },
    async create(data) {
      if (store.has(path)) { const e = new Error('ALREADY_EXISTS'); e.code = 6; throw e; }
      store.set(path, applyMerge({}, data));
    },
    async update(data) {
      if (!store.has(path)) throw new Error('NOT_FOUND:' + path);
      store.set(path, applyMerge(store.get(path), data));
    },
  });
  const makeCol = (colPath) => ({
    doc(id) { return makeDoc(`${colPath}/${id}`); },
    where(field, op, val) {
      const q = {
        _filters: [[field, op, val]],
        _limit: 100,
        _order: null,
        where(f, o, v) { this._filters.push([f, o, v]); return this; },
        orderBy(f, dir = 'asc') { this._order = [f, dir]; return this; },
        limit(n) { this._limit = n; return this; },
        async get() {
          const prefix = colPath + '/';
          let docs = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(prefix) || k.slice(prefix.length).includes('/')) continue;
            const ok = this._filters.every(([f, o, expected]) => {
              const cur = v?.[f];
              if (o === '==') return cur === expected;
              if (o === '>=') return cur >= expected;
              return true;
            });
            if (ok) docs.push({ id: k.slice(prefix.length), data: () => wrapDates(v) });
          }
          if (this._order) {
            const [f, dir] = this._order;
            docs.sort((a, b) => (dir === 'desc' ? b.data()[f] - a.data()[f] : a.data()[f] - b.data()[f]));
          }
          docs = docs.slice(0, this._limit);
          return { empty: docs.length === 0, size: docs.length, docs };
        },
      };
      return q;
    },
  });
  return {
    _store: store,
    doc: makeDoc,
    collection: makeCol,
    async runTransaction(fn) {
      const ops = [];
      const tx = {
        get: (ref) => ref.get(),
        set: (ref, d, o) => ops.push(() => ref.set(d, o)),
        create: (ref, d) => ops.push(() => ref.create(d)),
        update: (ref, d) => ops.push(() => ref.update(d)),
      };
      const res = await fn(tx);
      for (const op of ops) await op();
      return res;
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

test('Estrés 1 · Duplicados de webhook: 3 entregas del mismo wamid -> 1 envío Meta + 2 duplicados contados', async () => {
  const db = crearDbMemoria();
  const nowMs = Date.UTC(2026, 11, 24, 18, 0, 0);
  const periodo = obtenerPeriodoMensual(nowMs);
  const uid = 'tenant_a';
  const pid = '111000111';
  const pb = [{ id: 'pb_horarios', titulo: 'Horarios', disparadores: ['horarios'], estado_auditoria: 'aprobada', texto: 'Atendemos de 8 a 6.' }];

  await db.doc(`Directorio/${uid}`).set({ estado_moderacion: 'aprobado' });
  await db.doc(`wa_tenants/${uid}`).set({
    comercioId: uid, phone_number_id: pid, activo: true, wa11: true,
    verificacion_comercio: { estado: 'verificado' },
    limites: { conversaciones_24h_mes: 100, tokens_mes: 50000, rate_limit_cliente_min: 10, rate_limit_comercio_min: 100 },
    playbooks: pb,
  });
  await guardarItemBoveda({ db, scopeId: uid, item: 'meta_whatsapp', valor: 'token_valido_tenant_a_12345', vaultKey: KEY() });

  const sent = [];
  const box = inbox({
    db, key: KEY, route: router({ db, key: KEY }), now: () => nowMs,
    api: async (_p, _tok, body) => { sent.push(body.text.body); return { messages: [{ id: 'wamid.out.' + sent.length }] }; },
  });

  const msg = { from: '573001112233', phoneNumberId: pid, type: 'text', text: 'horarios', timestampMs: nowMs, wamid: 'wamid.dup.1' };
  const res = await box.accept([msg, msg, msg], { entry: [] });
  assert.equal(res.status, 200);

  const chat = hash(`${uid}:${msg.from}`);
  const item = hash(`${pid}:${msg.wamid}`);
  await box.work(uid, chat, item);
  await box.work(uid, chat, item);

  assert.equal(sent.length, 1);
  const usage = (await db.doc(`wa_telemetria_uso/${uid}_${periodo}`).get()).data();
  assert.equal(usage.mensajes_entrantes, 1);
  assert.equal(usage.duplicados_webhook, 2);
});

test('Estrés 2 · Aislamiento multi-tenant: fallo de token de Tenant A degrada solo a A; Tenant B responde OK', async () => {
  const db = crearDbMemoria();
  const nowMs = Date.UTC(2026, 11, 24, 18, 5, 0);
  const pb = [{ id: 'pb_horarios', titulo: 'Horarios', disparadores: ['horarios'], estado_auditoria: 'aprobada', texto: 'Horario oficial.' }];

  for (const [uid, pid] of [['tenant_sin_token', '222000111'], ['tenant_ok', '222000222']]) {
    await db.doc(`Directorio/${uid}`).set({ estado_moderacion: 'aprobado' });
    await db.doc(`wa_tenants/${uid}`).set({
      comercioId: uid, phone_number_id: pid, activo: true, wa11: true,
      verificacion_comercio: { estado: 'verificado' },
      limites: { conversaciones_24h_mes: 100, tokens_mes: 50000 },
      playbooks: pb,
    });
  }
  await guardarItemBoveda({ db, scopeId: 'tenant_ok', item: 'meta_whatsapp', valor: 'token_valido_tenant_ok_99999', vaultKey: KEY() });

  const sent = [];
  const box = inbox({
    db, key: KEY, route: router({ db, key: KEY }), now: () => nowMs,
    api: async (path, _tok, body) => { sent.push({ path, text: body.text.body }); return { messages: [{ id: 'wamid.b.1' }] }; },
  });

  const mA = { from: '573001110001', phoneNumberId: '222000111', type: 'text', text: 'horarios', timestampMs: nowMs, wamid: 'wamid.a.1' };
  const mB = { from: '573001110002', phoneNumberId: '222000222', type: 'text', text: 'horarios', timestampMs: nowMs, wamid: 'wamid.b.1' };
  const acc = await box.accept([mA, mB], { entry: [] });
  assert.equal(acc.status, 200);

  await box.work('tenant_sin_token', hash('tenant_sin_token:' + mA.from), hash('222000111:' + mA.wamid));
  await box.work('tenant_ok', hash('tenant_ok:' + mB.from), hash('222000222:' + mB.wamid));

  const headA = (await db.doc(`wa11_inbox/tenant_sin_token/wa11_chats/${hash('tenant_sin_token:' + mA.from)}`).get()).data();
  const headB = (await db.doc(`wa11_inbox/tenant_ok/wa11_chats/${hash('tenant_ok:' + mB.from)}`).get()).data();
  assert.equal(headA.human, true);
  assert.equal(headA.reason, 'FALTA_TOKEN');
  assert.equal(headB.human, false);
  assert.equal(sent.length, 1);
  assert.match(sent[0].path, /^222000222\//);
});

test('Estrés 3 · Timeout de LLM no filtra reserva de cuota y recupera al volver el proveedor', async () => {
  const db = crearDbMemoria();
  const uid = 'tenant_timeout';
  const periodo = obtenerPeriodoMensual();
  await guardarItemBoveda({ db, scopeId: 'plataforma', item: 'gemini_ia', valor: 'clave_gemini_simulada_1234567890', vaultKey: KEY() });
  await db.doc('wa11_settings/global').set({ provider: 'gemini', model: 'gemini-2.5-flash-lite' });

  let intento = 0;
  const route = router({
    db, key: KEY,
    call: async () => {
      intento += 1;
      if (intento <= 3) throw new Error('AbortError');
      return { ids: [0], incoming: 120, out: 12, model: 'gemini-2.5-flash-lite' };
    },
  });

  const tenant = {
    comercioId: uid,
    ia_habilitada: true,
    limites: { tokens_mes: 4000 },
    playbooks: [{ id: 'pb_horarios', titulo: 'Horarios de atención', disparadores: ['apertura'], estado_auditoria: 'aprobada', texto: 'Abrimos todos los días.' }],
  };

  for (let i = 0; i < 3; i += 1) {
    const d = await route(tenant, 'a que hora abren mañana', false);
    assert.equal(d.human, true);
    assert.equal(d.why, 'ia_no_disponible');
  }

  const afterFail = (await db.doc(`wa_telemetria_uso/${uid}_${periodo}`).get()).data();
  assert.equal(afterFail.reserva, 0, 'La reserva debe volver a 0 tras cada timeout/error de LLM');
  assert.equal(afterFail.errores_ia, 3);

  const okTurn = await route(tenant, 'a que hora abren mañana', false);
  assert.equal(okTurn.human, false);
  assert.equal(okTurn.layer, 'CAPA_1');
  assert.equal(okTurn.text, 'Abrimos todos los días.');
});

test('Estrés 4 · Tope de cuota Wa_telemetria_uso bloquea exceso de sesiones y tokens sin disparar IA', async () => {
  const db = crearDbMemoria();
  const nowMs = Date.UTC(2026, 11, 24, 18, 10, 0);
  const periodo = obtenerPeriodoMensual(nowMs);
  const uid = 'tenant_cuota';
  const pid = '333000111';

  await db.doc(`Directorio/${uid}`).set({ estado_moderacion: 'aprobado' });
  await db.doc(`wa_tenants/${uid}`).set({
    comercioId: uid, phone_number_id: pid, activo: true, wa11: true, ia_habilitada: true,
    verificacion_comercio: { estado: 'verificado' },
    limites: { conversaciones_24h_mes: 1, tokens_mes: 500 },
    playbooks: [{ id: 'pb_horarios', titulo: 'Horarios', disparadores: ['horarios'], estado_auditoria: 'aprobada', texto: 'De 8 a 6.' }],
  });
  await db.doc(`wa_telemetria_uso/${uid}_${periodo}`).set({
    comercioId: uid, periodo, sesiones_ventana_24h: 1, tokens_ia: 500,
  });
  await guardarItemBoveda({ db, scopeId: 'plataforma', item: 'gemini_ia', valor: 'clave_gemini_simulada_1234567890', vaultKey: KEY() });
  await db.doc('wa11_settings/global').set({ provider: 'gemini', model: 'gemini-2.5-flash-lite' });

  let llmCalls = 0;
  const route = router({ db, key: KEY, call: async () => { llmCalls += 1; return { ids: [0], incoming: 50, out: 5, model: 'mock' }; } });
  const box = inbox({ db, key: KEY, route, now: () => nowMs });

  // 1) Sesión 2 excede conversaciones_24h_mes=1 -> entra directo a human/cuota
  const m = { from: '573009998877', phoneNumberId: pid, type: 'text', text: 'horarios', timestampMs: nowMs, wamid: 'wamid.cuota.1' };
  await box.accept([m], { entry: [] });
  const h = (await db.doc(`wa11_inbox/${uid}/wa11_chats/${hash(uid + ':' + m.from)}`).get()).data();
  assert.equal(h.human, true);
  assert.equal(h.reason, 'cuota');

  // 2) Tope de tokens_mes alcanzado -> handoff('limite_ia') con 0 llamadas al LLM
  const t = (await db.doc(`wa_tenants/${uid}`).get()).data();
  const rTok = await route(t, 'consulta ambigua fuera de capa cero', false);
  assert.equal(rTok.human, true);
  assert.equal(rTok.why, 'limite_ia');
  assert.equal(llmCalls, 0);
});
