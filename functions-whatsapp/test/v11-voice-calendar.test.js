'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extraerMensajesMeta } = require('../src/webhook/ingestPost');
const { TRANSCRIBE_MODEL_DEFAULT, esUrlMediaMetaValida, transcribirNotaVoz } = require('../src/v11/voiceTranscriber');
const { validarUrlIcsSegura, gestionarCalendarioPortal } = require('../src/v11/calendarSync');
const { router } = require('../src/v11/router');
const { inbox, hash } = require('../src/v11/inbox');
const { guardarItemBoveda } = require('../src/security/credentialsVault');
const { obtenerPeriodoMensual } = require('../src/telemetry/usageCounters');

const KEY = () => 'clave-maestra-voz-cal-2026-geokatu';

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

test('Seguridad SSRF: bloquea URLs privadas en .ics y hosts no Meta en media de audio', () => {
  assert.equal(validarUrlIcsSegura('http://example.com/cal.ics').ok, false);
  assert.equal(validarUrlIcsSegura('https://127.0.0.1/cal.ics').ok, false);
  assert.equal(validarUrlIcsSegura('https://169.254.169.254/latest').ok, false);
  assert.equal(validarUrlIcsSegura('https://metadata.google.internal/cal.ics').ok, false);
  assert.equal(validarUrlIcsSegura('https://calendar.google.com/calendar/ical/demo/basic.ics').ok, true);

  assert.equal(esUrlMediaMetaValida('https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=123'), true);
  assert.equal(esUrlMediaMetaValida('https://evil.example.com/audio.ogg'), false);
});

test('Gemini Transcribe 1 dedicado: audio -> audio_transcription_config SMART + custom_vocabulary -> agenda atomica con botones', async () => {
  const db = crearDb();
  const nowMs = Date.UTC(2026, 11, 25, 14, 0, 0);
  const periodo = obtenerPeriodoMensual(nowMs);
  const uid = 'vet_voz';
  const pid = '777888999';
  const from = '573201112233';

  assert.equal(TRANSCRIBE_MODEL_DEFAULT, 'gemini-transcribe-1');

  const ex = extraerMensajesMeta({
    object: 'whatsapp_business_account',
    entry: [{
      changes: [{
        field: 'messages',
        value: {
          metadata: { phone_number_id: pid },
          messages: [{ id: 'wamid.aud.1', from, timestamp: String(Math.floor(nowMs / 1000)), type: 'audio', audio: { id: 'media_998877', mime_type: 'audio/ogg; codecs=opus', voice: true } }],
        },
      }],
    }],
  });
  assert.equal(ex.ok, true);
  assert.equal(ex.mensajes[0].mediaId, 'media_998877');

  await db.doc(`Directorio/${uid}`).set({ estado_moderacion: 'aprobado' });
  await db.doc(`wa_tenants/${uid}`).set({
    comercioId: uid, phone_number_id: pid, activo: true, wa11: true,
    verificacion_comercio: { estado: 'verificado' },
    capacidades: { agenda_bloques: true, notas_voz: true },
    variables_negocio: { nombre_negocio: 'Vet Huellas' },
    vocabulario_voz: ['Bravecto', 'Antirrabica'],
    agenda_config: { dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18, duracion_min: 30, capacidad_simultanea: 1 },
    limites: { conversaciones_24h_mes: 100, tokens_mes: 50000 },
  });
  await guardarItemBoveda({ db, scopeId: uid, item: 'meta_whatsapp', valor: 'token_meta_voz_12345', vaultKey: KEY() });
  await guardarItemBoveda({ db, scopeId: 'plataforma', item: 'gemini_ia', valor: 'token_gemini_voz_12345', vaultKey: KEY() });

  let capturedReq = null;
  const mockTransport = async (url, opts) => {
    if (url.includes('graph.facebook.com')) {
      return { ok: true, json: async () => ({ url: 'https://lookaside.fbsbx.com/audio/998877', file_size: 12000, mime_type: 'audio/ogg' }) };
    }
    if (url.includes('lookaside.fbsbx.com')) {
      return { ok: true, arrayBuffer: async () => Buffer.from('OggS-fake-voice-bytes') };
    }
    if (url.includes('/models/gemini-transcribe-1:generateContent')) {
      capturedReq = JSON.parse(opts.body);
      return {
        ok: true,
        json: async () => ({
          candidates: [{
            content: {
              parts: [
                { text: 'Quiero agendar una cita ' },
                { text: 'manana a las 3pm' },
              ],
            },
          }],
          usageMetadata: { promptTokenCount: 375, candidatesTokenCount: 12 },
        }),
      };
    }
    throw Error('URL_INESPERADA:' + url);
  };

  const sent = [];
  const box = inbox({
    db, key: KEY, route: router({ db, key: KEY }), now: () => nowMs,
    transcribe: (args) => transcribirNotaVoz({ ...args, transport: mockTransport }),
    api: async (_p, _tok, payload) => { sent.push(payload); return { messages: [{ id: 'wamid.out.1' }] }; },
  });

  await box.accept(ex.mensajes, { entry: [] });
  await box.work(uid, hash(`${uid}:${from}`), hash(`${pid}:wamid.aud.1`));

  // Verifica que uso modelo dedicado ASR sin prompt de chat y paso custom_vocabulary
  assert.ok(capturedReq, 'Debe llamar a /models/gemini-transcribe-1:generateContent');
  assert.equal(capturedReq.contents[0].parts.length, 1, 'Solo audio inline, 0 prompts de chat');
  assert.equal(capturedReq.generationConfig.audio_transcription_config.mode, 'SMART');
  assert.ok(capturedReq.generationConfig.audio_transcription_config.custom_vocabulary.includes('Bravecto'));

  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'interactive');
  assert.match(sent[0].interactive.body.text, /Cita registrada en Vet Huellas/);
  assert.match(sent[0].interactive.body.text, /2026-12-26 a las 15:00/);

  const usage = (await db.doc(`wa_telemetria_uso/${uid}_${periodo}`).get()).data();
  assert.equal(usage.reserva, 0);
  assert.equal(usage.notas_voz_transcritas, 1);

  // Fallo libera reserva sin fuga
  const failTr = await transcribirNotaVoz({
    db, tenant: (await db.doc(`wa_tenants/${uid}`).get()).data(), comercioId: uid,
    mediaId: 'media_fail', mediaMime: 'audio/ogg', key: KEY, nowMs,
    transport: async () => ({ ok: false, status: 500 }),
  });
  assert.equal(failTr.ok, false);
  const usage2 = (await db.doc(`wa_telemetria_uso/${uid}_${periodo}`).get()).data();
  assert.equal(usage2.reserva, 0);
  assert.equal(usage2.errores_voz, 1);
});

test('Calendario Externo: feed .ics a 60 dias bloquea cupos ocupados y Google Calendar sincroniza alta y cancelacion', async () => {
  const db = crearDb();
  const nowMs = Date.UTC(2026, 11, 25, 14, 0, 0);
  const uid = 'vet_cal_ext';

  const icsSample = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'DTSTART:20270220T150000Z',
    'DTEND:20270220T160000Z',
    'SUMMARY:Cirugia programada hace meses',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'DTSTART:20270220T160000Z',
    'DTEND:20270220T170000Z',
    'STATUS:CANCELLED',
    'SUMMARY:Cancelada no bloquea',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const conn = await gestionarCalendarioPortal({
    db, uid, key: KEY, nowMs,
    body: { op: 'conectar_ics', url: 'https://calendar.example.com/vet/basic.ics' },
    transport: async () => ({ ok: true, text: async () => icsSample }),
  });
  assert.equal(conn.conectado, true);
  assert.equal(conn.total_bloques, 1);

  await db.doc(`wa_tenants/${uid}`).set({
    comercioId: uid,
    capacidades: { agenda_bloques: true },
    variables_negocio: { nombre_negocio: 'Vet Sync' },
    agenda_config: {
      dias_laborales: [1, 2, 3, 4, 5, 6], hora_inicio: 8, hora_fin: 18,
      duracion_min: 30, capacidad_simultanea: 1, dias_reserva_max: 90,
      externo: { tipo: 'ics', activo: true },
    },
  }, { merge: true });

  const tenant = (await db.doc(`wa_tenants/${uid}`).get()).data();
  const route = router({ db, key: KEY });

  const rBusy = await route(tenant, 'Agendar 2027-02-20 a las 10:00', false, { chat: 'c_ext', nowMs });
  assert.equal(rBusy.ids[0], 'tx_agenda_ocupado');
  assert.match(rBusy.text, /Disculpa/);

  const rFree = await route(tenant, 'Agendar 2027-02-20 a las 11:00', false, { chat: 'c_ext', nowMs });
  assert.equal(rFree.ids[0], 'tx_agenda_reservada');

  const gcalOps = [];
  const mockCalSync = {
    obtenerBloquesExternos: async () => [],
    sincronizarEventoExterno: async ({ op, cita }) => {
      gcalOps.push({ op, slotId: cita.slotId, codigo: cita.codigo });
      if (op === 'crear') {
        await db.doc(`wa_agenda/${uid}/citas/${cita.slotId}`).set({ externalEventId: 'gcal_ev_123' }, { merge: true });
      }
      return { synced: true, externalEventId: 'gcal_ev_123' };
    },
  };

  const rBookG = await route(tenant, 'Agendar 2026-12-26 a las 09:00', false, { chat: 'c_gcal', nowMs, calendarSync: mockCalSync });
  assert.equal(rBookG.ids[0], 'tx_agenda_reservada');
  assert.equal(gcalOps[0].op, 'crear');

  const rCancG = await route(tenant, 'Cancelar mi cita', false, { chat: 'c_gcal', nowMs, calendarSync: mockCalSync });
  assert.equal(rCancG.ids[0], 'tx_agenda_cancelada');
  assert.equal(gcalOps[1].op, 'cancelar');
});
