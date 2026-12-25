'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extraerMensajesMeta } = require('../src/webhook/ingestPost');
const { buildButtons, buildList, buildOptions, buildMetaPayload } = require('../src/v11/interactive');
const { router } = require('../src/v11/router');
const { inbox, hash } = require('../src/v11/inbox');
const { guardarItemBoveda } = require('../src/security/credentialsVault');

const KEY = () => 'clave-maestra-interactive-2026-geokatu';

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
    else if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      out[k] = k === 'draft' ? v : applyMerge(out[k], v);
    } else out[k] = v;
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
function crearDb() {
  const store = new Map();
  let q = Promise.resolve();
  const makeDoc = (path) => ({
    id: path.split('/').pop(),
    path,
    collection: (sub) => makeCol(`${path}/${sub}`),
    async get() {
      const v = store.get(path);
      return { exists: v !== undefined, id: path.split('/').pop(), data: () => (v ? wrapDates(structuredClone(v)) : undefined) };
    },
    async set(d, o) { store.set(path, o?.merge ? applyMerge(store.get(path), d) : applyMerge({}, d)); },
    async create(d) {
      if (store.has(path)) { const e = Error('ALREADY_EXISTS'); e.code = 6; throw e; }
      store.set(path, applyMerge({}, d));
    },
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
      let order = null;
      return {
        where(f, o, v) { filters.push([f, o, v]); return this; },
        orderBy(f, dir = 'asc') { order = [f, dir]; return this; },
        limit(n) { lim = n; return this; },
        async get() {
          const prefix = colPath + '/';
          let docs = [];
          for (const [k, v] of store.entries()) {
            if (!k.startsWith(prefix) || k.slice(prefix.length).includes('/')) continue;
            const ok = filters.every(([f, o, exp]) => {
              const cur = v?.[f];
              if (o === '==') return cur === exp;
              if (o === '>=') return cur >= exp;
              return true;
            });
            if (ok) docs.push({ id: k.slice(prefix.length), data: () => wrapDates(structuredClone(v)) });
          }
          if (order) {
            const [f, dir] = order;
            docs.sort((a, b) => (dir === 'desc' ? b.data()[f] - a.data()[f] : a.data()[f] - b.data()[f]));
          }
          docs = docs.slice(0, lim);
          return { empty: docs.length === 0, size: docs.length, docs };
        },
      };
    },
  });
  return {
    _store: store,
    doc: makeDoc,
    collection: makeCol,
    runTransaction(fn) {
      const next = q.then(async () => {
        const ops = [];
        const tx = {
          get: (ref) => ref.get(),
          set: (ref, d, o) => ops.push(() => ref.set(d, o)),
          create: (ref, d) => ops.push(() => ref.create(d)),
          update: (ref, d) => ops.push(() => ref.update(d)),
        };
        const out = await fn(tx);
        for (const op of ops) await op();
        return out;
      });
      q = next.catch(() => {});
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

test('Interactive Meta API: <=3 opciones generan botones (<=20 chars) y >=4 generan lista (<=24 chars)', () => {
  const b = buildButtons('Elige', [
    { id: 'id1', title: 'Boton con un titulo demasiado largo para Meta' },
    { id: 'id2', title: 'Opcion 2' },
    { id: 'id3', title: 'Opcion 3' },
    { id: 'id4', title: 'Ignorado 4' },
  ]);
  assert.equal(b.type, 'button');
  assert.equal(b.action.buttons.length, 3);
  assert.ok(b.action.buttons[0].reply.title.length <= 20);

  const l = buildOptions('Horarios', [1, 2, 3, 4, 5].map((i) => ({ id: `s${i}`, title: `Horario ${i}`, description: 'Libre' })));
  assert.equal(l.type, 'list');
  assert.equal(l.action.sections[0].rows.length, 5);

  const pInt = buildMetaPayload('573001112233', 'fallback', b);
  assert.equal(pInt.type, 'interactive');
  assert.equal(pInt.interactive.type, 'button');

  const pTxt = buildMetaPayload('573001112233', 'Solo texto', null);
  assert.equal(pTxt.type, 'text');
  assert.equal(pTxt.text.body, 'Solo texto');
});

test('ingestPost extrae interactiveId desde button_reply y list_reply', () => {
  const ex = extraerMensajesMeta({
    object: 'whatsapp_business_account',
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          metadata: { phone_number_id: '999111' },
          messages: [
            { id: 'w1', from: '573001112233', timestamp: '1766671200', type: 'interactive', interactive: { type: 'button_reply', button_reply: { id: 'ag:menu', title: 'Agendar cita' } } },
            { id: 'w2', from: '573001112233', timestamp: '1766671205', type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: 'ag:book:2026-12-26:08:00', title: '26/12 08:00' } } },
          ],
        },
      }],
    }],
  });
  assert.equal(ex.ok, true);
  assert.equal(ex.mensajes[0].interactiveId, 'ag:menu');
  assert.equal(ex.mensajes[1].interactiveId, 'ag:book:2026-12-26:08:00');
});

test('Flujo completo conversacional sin friccion: botones de bienvenida -> lista horarios -> respuesta corta "la primera" -> nombre/motivo -> pedido + domicilio', async () => {
  const db = crearDb();
  let nowMs = Date.UTC(2026, 11, 25, 14, 0, 0);
  const uid = 'vet_interactiva';
  const pid = '555888999';
  const from = '573101112233';
  const chat = hash(`${uid}:${from}`);

  await db.doc(`Directorio/${uid}`).set({ estado_moderacion: 'aprobado', nombre: 'Vet Huellas' });
  await db.doc(`Directorio/${uid}/productos/vac_rabia`).set({ nombre: 'Vacuna Rabia', sku: 'VAC-1', precio: 45000, stock_actual: 6, activo: true });
  await db.doc(`wa_tenants/${uid}`).set({
    comercioId: uid,
    phone_number_id: pid,
    activo: true,
    wa11: true,
    verificacion_comercio: { estado: 'verificado' },
    capacidades: { agenda_bloques: true, catalogo_stock: true, preordenes: true },
    variables_negocio: { nombre_negocio: 'Vet Huellas' },
    agenda_config: { dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18, duracion_min: 30, capacidad_simultanea: 1 },
    limites: { conversaciones_24h_mes: 100, tokens_mes: 50000, rate_limit_cliente_min: 30, rate_limit_comercio_min: 100 },
    playbooks: [{ id: 'pb_saludo', titulo: 'Saludo', disparadores: ['hola'], estado_auditoria: 'aprobada', texto: 'Hola, bienvenido a Vet Huellas.' }],
  });
  await guardarItemBoveda({ db, scopeId: uid, item: 'meta_whatsapp', valor: 'token_valido_vet_123456', vaultKey: KEY() });

  const sent = [];
  const box = inbox({
    db,
    key: KEY,
    route: router({ db, key: KEY }),
    now: () => nowMs,
    api: async (_p, _tok, payload) => {
      sent.push(payload);
      return { messages: [{ id: `wamid.out.${sent.length}` }] };
    },
  });

  async function turno(text, interactiveId = '', type = 'text') {
    nowMs += 5000;
    const wamid = `wamid.in.${sent.length + 1}`;
    await box.accept([{ from, phoneNumberId: pid, type, text, interactiveId, timestampMs: nowMs, wamid }], { entry: [] });
    await box.work(uid, chat, hash(`${pid}:${wamid}`));
    return sent[sent.length - 1];
  }

  // 1. Saludo -> envia 3 botones rapidos (Agendar cita, Ver catalogo, Hablar con asesor)
  const p1 = await turno('Hola');
  assert.equal(p1.type, 'interactive');
  assert.equal(p1.interactive.type, 'button');
  assert.equal(p1.interactive.action.buttons.length, 3);
  assert.equal(p1.interactive.action.buttons[0].reply.id, 'ag:menu');

  // 2. Cliente toca "Agendar cita" -> lista interactiva con 5 horarios + draft guardado
  const p2 = await turno('Agendar cita', 'ag:menu', 'interactive');
  assert.equal(p2.type, 'interactive');
  assert.equal(p2.interactive.type, 'list');
  assert.equal(p2.interactive.action.sections[0].rows.length, 5);

  // 3. Cliente responde en lenguaje natural "la primera" (sin escribir fecha ni comando) -> reserva atomica
  const p3 = await turno('la primera');
  assert.equal(p3.type, 'interactive');
  assert.match(p3.interactive.body.text, /Cita registrada en Vet Huellas/);
  assert.equal(p3.interactive.action.buttons[0].reply.id, 'ag:done');

  // 4. Cliente escribe su nombre y mascota -> se anota en la cita y se limpia el draft
  const p4 = await turno('Ana Gomez - vacuna para Toby');
  assert.equal(p4.type, 'text');
  assert.match(p4.text.body, /Anotado para tu cita/);
  const citas = [...db._store.entries()].filter(([k]) => k.startsWith(`wa_agenda/${uid}/citas/`));
  assert.equal(citas.length, 1);
  assert.equal(citas[0][1].notas_cliente, 'Ana Gomez - vacuna para Toby');

  // 5. Cliente toca "Ver catalogo" -> boton para pedir Vacuna Rabia
  const p5 = await turno('Ver catalogo', 'cat:list', 'interactive');
  assert.equal(p5.type, 'interactive');
  assert.equal(p5.interactive.type, 'button');
  assert.equal(p5.interactive.action.buttons[0].reply.id, 'cat:order:vac_rabia:1');

  // 6. Cliente toca boton del producto -> crea pre-orden con botones Recoger / Domicilio / Cancelar
  const p6 = await turno('Pedir Vacuna Rabia', 'cat:order:vac_rabia:1', 'interactive');
  assert.equal(p6.type, 'interactive');
  assert.equal(p6.interactive.action.buttons.length, 3);
  const domBtnId = p6.interactive.action.buttons[1].reply.id;
  assert.match(domBtnId, /^po:mode:PO-.*:domicilio$/);

  // 7. Cliente toca "A domicilio" y luego envia su direccion -> se guarda en wa_preordenes
  const p7 = await turno('A domicilio', domBtnId, 'interactive');
  assert.equal(p7.type, 'text');
  assert.match(p7.text.body, /direccion exacta/i);

  const p8 = await turno('Cra 14 # 12-40 Apto 302, Ana');
  assert.equal(p8.type, 'text');
  assert.match(p8.text.body, /Direccion registrada/);
  const preordenes = [...db._store.entries()].filter(([k]) => k.startsWith('wa_preordenes/'));
  assert.equal(preordenes.length, 1);
  assert.equal(preordenes[0][1].entrega.direccion, 'Cra 14 # 12-40 Apto 302, Ana');
});
