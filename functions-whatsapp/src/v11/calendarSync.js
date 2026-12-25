'use strict';

const { leerSecretoBoveda, guardarItemBoveda } = require('../security/credentialsVault');

const COL_OFFSET_MS = 5 * 3600000;
const SYNC_CACHE_TTL_MS = 5 * 60000;
const HORIZONTE_MAX_DIAS = 90;
const MAX_ICS_BYTES = 1.5 * 1024 * 1024;
const BLOCKED_HOST_RE = /^(localhost|.*\.local|.*\.internal|metadata\.google\.internal|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|\[::1\]|::1)$/i;

function validarUrlIcsSegura(rawUrl) {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'https:') return { ok: false, error: 'ICS_DEBE_SER_HTTPS' };
    if (!u.hostname || BLOCKED_HOST_RE.test(u.hostname)) return { ok: false, error: 'ICS_HOST_BLOQUEADO' };
    if (u.username || u.password) return { ok: false, error: 'ICS_CREDENCIALES_EN_URL' };
    return { ok: true, url: u.toString() };
  } catch {
    return { ok: false, error: 'ICS_URL_INVALIDA' };
  }
}

function parseIcsDateMs(rawVal, params = '') {
  const val = String(rawVal || '').trim();
  const dOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dOnly) {
    const [, y, m, d] = dOnly.map(Number);
    return { ms: Date.UTC(y, m - 1, d, 0, 0, 0) + COL_OFFSET_MS, allDay: true };
  }
  const dt = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (!dt) return null;
  const y = Number(dt[1]), m = Number(dt[2]), d = Number(dt[3]);
  const hh = Number(dt[4]), mm = Number(dt[5]), ss = Number(dt[6]);
  const isUtc = dt[7] === 'Z';
  if (isUtc) return { ms: Date.UTC(y, m - 1, d, hh, mm, ss), allDay: false };
  const offset = /UTC|GMT/i.test(params) ? 0 : COL_OFFSET_MS;
  return { ms: Date.UTC(y, m - 1, d, hh, mm, ss) + offset, allDay: false };
}

function parseIcsEvents(icsText, startMs, endMs) {
  const unfolded = String(icsText || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const blocks = [];
  let ev = null;

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') { ev = { status: '', transp: '', start: null, end: null }; continue; }
    if (line === 'END:VEVENT') {
      if (ev && ev.start && ev.status !== 'CANCELLED' && ev.transp !== 'TRANSPARENT') {
        const sMs = ev.start.ms;
        const eMs = ev.end ? ev.end.ms : (ev.start.allDay ? sMs + 86400000 : sMs + 30 * 60000);
        if (eMs > sMs && eMs > startMs && sMs < endMs) {
          blocks.push({ startMs: sMs, endMs: eMs });
        }
      }
      ev = null;
      continue;
    }
    if (!ev) continue;
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const head = line.slice(0, colon);
    const val = line.slice(colon + 1).trim();
    const [propRaw, ...paramParts] = head.split(';');
    const prop = propRaw.toUpperCase();
    const params = paramParts.join(';');
    if (prop === 'STATUS') ev.status = val.toUpperCase();
    else if (prop === 'TRANSP') ev.transp = val.toUpperCase();
    else if (prop === 'DTSTART') ev.start = parseIcsDateMs(val, params);
    else if (prop === 'DTEND') ev.end = parseIcsDateMs(val, params);
  }
  blocks.sort((a, b) => a.startMs - b.startMs);
  return blocks.slice(0, 1500);
}

async function fetchIcsBusyBlocks({ url, nowMs = Date.now(), horizonDays = HORIZONTE_MAX_DIAS, transport = fetch }) {
  const check = validarUrlIcsSegura(url);
  if (!check.ok) throw new Error(check.error);
  const res = await transport(check.url, {
    method: 'GET',
    headers: { Accept: 'text/calendar, text/plain' },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
  });
  if (!res.ok) throw new Error(`ICS_HTTP_${res.status}`);
  const text = await res.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_ICS_BYTES) throw new Error('ICS_DEMASIADO_GRANDE');
  if (!text.includes('BEGIN:VCALENDAR')) throw new Error('ICS_FORMATO_INVALIDO');
  const startMs = nowMs - 60 * 60000;
  const endMs = nowMs + Math.min(HORIZONTE_MAX_DIAS, Math.max(7, horizonDays)) * 86400000;
  return parseIcsEvents(text, startMs, endMs);
}

function resolveGoogleOAuthClient(env = process.env) {
  const clientId = env.WA_GCAL_CLIENT_ID || env.EDT_DRIVE61_CLIENT_ID || '';
  const clientSecret = env.WA_GCAL_CLIENT_SECRET || env.EDT_DRIVE61_CLIENT_SECRET || '';
  return { clientId: String(clientId).trim(), clientSecret: String(clientSecret).trim() };
}

async function refrescarAccessTokenGoogle({ refreshToken, env = process.env, transport = fetch }) {
  const { clientId, clientSecret } = resolveGoogleOAuthClient(env);
  if (!clientId || !clientSecret || !refreshToken) throw new Error('GCAL_OAUTH_NO_CONFIGURADO');
  const res = await transport('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`GCAL_TOKEN_HTTP_${res.status}`);
  const data = await res.json();
  if (!data?.access_token) throw new Error('GCAL_TOKEN_VACIO');
  return data.access_token;
}

async function fetchGoogleFreeBusy({ accessToken, calendarId = 'primary', nowMs = Date.now(), horizonDays = HORIZONTE_MAX_DIAS, transport = fetch }) {
  const timeMin = new Date(nowMs - 60 * 60000).toISOString();
  const timeMax = new Date(nowMs + Math.min(HORIZONTE_MAX_DIAS, Math.max(7, horizonDays)) * 86400000).toISOString();
  const res = await transport('https://www.googleapis.com/calendar/v3/freeBusy', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
    body: JSON.stringify({
      timeMin,
      timeMax,
      timeZone: 'America/Bogota',
      items: [{ id: calendarId }],
    }),
  });
  if (!res.ok) throw new Error(`GCAL_FREEBUSY_HTTP_${res.status}`);
  const data = await res.json();
  const busyRaw = data?.calendars?.[calendarId]?.busy || [];
  return busyRaw
    .map((b) => ({ startMs: Date.parse(b.start), endMs: Date.parse(b.end) }))
    .filter((b) => Number.isFinite(b.startMs) && Number.isFinite(b.endMs) && b.endMs > b.startMs)
    .slice(0, 1500);
}

async function obtenerBloquesExternos({ db, tenant, key, nowMs = Date.now(), force = false, env = process.env, transport = fetch }) {
  const comercioId = tenant?.comercioId;
  const extCfg = tenant?.agenda_config?.externo;
  if (!db || !comercioId || !extCfg || !['ics', 'google'].includes(extCfg.tipo) || extCfg.activo === false) {
    return [];
  }

  const cacheRef = db.collection('wa_agenda').doc(comercioId).collection('sync').doc('externo');
  if (!force) {
    try {
      const snap = await cacheRef.get();
      if (snap.exists) {
        const d = snap.data() || {};
        if (d.tipo === extCfg.tipo && Number(d.actualizado_en_ms || 0) + SYNC_CACHE_TTL_MS > nowMs && Array.isArray(d.bloques)) {
          return d.bloques;
        }
      }
    } catch {
      // Continuar a sincronizacion
    }
  }

  if (typeof key !== 'function') return [];
  const vaultKey = key();
  if (!vaultKey) return [];

  try {
    let bloques = [];
    if (extCfg.tipo === 'ics') {
      const icsUrl = await leerSecretoBoveda({ db, comercioId, item: 'calendar_ics', vaultKey, soloScopeComercio: true });
      if (!icsUrl) return [];
      bloques = await fetchIcsBusyBlocks({ url: icsUrl, nowMs, horizonDays: HORIZONTE_MAX_DIAS, transport });
    } else if (extCfg.tipo === 'google') {
      const rawAuth = await leerSecretoBoveda({ db, comercioId, item: 'google_calendar_oauth', vaultKey, soloScopeComercio: true });
      if (!rawAuth) return [];
      const cred = JSON.parse(rawAuth);
      const accessToken = await refrescarAccessTokenGoogle({ refreshToken: cred.refresh_token, env, transport });
      bloques = await fetchGoogleFreeBusy({
        accessToken,
        calendarId: cred.calendar_id || extCfg.calendar_id || 'primary',
        nowMs,
        horizonDays: HORIZONTE_MAX_DIAS,
        transport,
      });
    }

    await cacheRef.set({
      comercioId,
      tipo: extCfg.tipo,
      bloques,
      total_bloques: bloques.length,
      ultimo_error: '',
      actualizado_en_ms: nowMs,
    }, { merge: true });
    return bloques;
  } catch (err) {
    const errMsg = String(err?.message || 'CAL_SYNC_ERROR').slice(0, 140);
    await cacheRef.set({ comercioId, tipo: extCfg.tipo, ultimo_error: errMsg, error_en_ms: nowMs }, { merge: true }).catch(() => {});
    const snap = await cacheRef.get().catch(() => null);
    return Array.isArray(snap?.data?.()?.bloques) ? snap.data().bloques : [];
  }
}

async function sincronizarEventoExterno({ db, tenant, key, op, cita, nowMs = Date.now(), env = process.env, transport = fetch }) {
  const comercioId = tenant?.comercioId;
  const extCfg = tenant?.agenda_config?.externo;
  if (!db || !comercioId || !extCfg || extCfg.tipo !== 'google' || extCfg.activo === false || typeof key !== 'function') {
    return { synced: false, reason: 'no_google_sync' };
  }

  try {
    const rawAuth = await leerSecretoBoveda({ db, comercioId, item: 'google_calendar_oauth', vaultKey: key(), soloScopeComercio: true });
    if (!rawAuth) return { synced: false, reason: 'sin_token_google' };
    const cred = JSON.parse(rawAuth);
    const calId = encodeURIComponent(cred.calendar_id || extCfg.calendar_id || 'primary');
    const accessToken = await refrescarAccessTokenGoogle({ refreshToken: cred.refresh_token, env, transport });

    if (op === 'crear') {
      const startIso = new Date(cita.slotStartMs).toISOString();
      const endIso = new Date(cita.slotStartMs + (Number(cita.duracion_min || 30) * 60000)).toISOString();
      const res = await transport(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
        body: JSON.stringify({
          summary: `Cita GEOKATU ${cita.codigo || ''}`.trim(),
          description: cita.notas_cliente ? `Detalle: ${cita.notas_cliente}` : 'Reserva automatica via WhatsApp GEOKATU',
          start: { dateTime: startIso, timeZone: 'America/Bogota' },
          end: { dateTime: endIso, timeZone: 'America/Bogota' },
        }),
      });
      if (!res.ok) throw new Error(`GCAL_CREATE_HTTP_${res.status}`);
      const ev = await res.json();
      if (ev?.id && cita.slotId) {
        await db.collection('wa_agenda').doc(comercioId).collection('citas').doc(cita.slotId).set(
          { externalEventId: String(ev.id), externalProvider: 'google', actualizado_en_ms: nowMs },
          { merge: true }
        );
      }
      return { synced: true, externalEventId: ev?.id || '' };
    }

    if (op === 'cancelar' && cita?.externalEventId) {
      const res = await transport(
        `https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(cita.externalEventId)}`,
        {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${accessToken}` },
          signal: AbortSignal.timeout(6000),
          redirect: 'error',
        }
      );
      if (!res.ok && res.status !== 404 && res.status !== 410) {
        throw new Error(`GCAL_DELETE_HTTP_${res.status}`);
      }
      return { synced: true };
    }

    return { synced: false, reason: 'op_no_aplicable' };
  } catch (err) {
    const errMsg = String(err?.message || 'GCAL_SYNC_ERR').slice(0, 160);
    await db.doc(`wa11_dead_letter/cal_${comercioId}_${cita?.slotId || nowMs}`).set({
      comercioId,
      stage: 'calendar_' + op,
      slotId: cita?.slotId || '',
      error: errMsg,
      at: nowMs,
      expiresAt: new Date(nowMs + 7 * 86400000),
    }, { merge: true }).catch(() => {});
    return { synced: false, error: errMsg };
  }
}

async function gestionarCalendarioPortal({ db, uid, key, body = {}, nowMs = Date.now(), env = process.env, transport = fetch }) {
  const op = String(body.op || 'estado').trim();
  const tenantRef = db.collection('wa_tenants').doc(uid);
  const cacheRef = db.collection('wa_agenda').doc(uid).collection('sync').doc('externo');

  if (op === 'estado') {
    const [tSnap, cSnap] = await Promise.all([tenantRef.get(), cacheRef.get()]);
    const ext = tSnap.data()?.agenda_config?.externo || null;
    const sync = cSnap.exists ? cSnap.data() || {} : {};
    return {
      conectado: Boolean(ext && ext.activo !== false && ['ics', 'google'].includes(ext.tipo)),
      tipo: ext?.tipo || 'ninguno',
      calendar_id: ext?.calendar_id || '',
      total_bloques: Number(sync.total_bloques || 0),
      actualizado_en_ms: sync.actualizado_en_ms || null,
      ultimo_error: sync.ultimo_error || '',
    };
  }

  if (op === 'conectar_ics') {
    const val = validarUrlIcsSegura(body.url);
    if (!val.ok) throw Object.assign(new Error(val.error), { publicCode: val.error });
    const bloques = await fetchIcsBusyBlocks({ url: val.url, nowMs, horizonDays: HORIZONTE_MAX_DIAS, transport });
    await guardarItemBoveda({
      db, scopeId: uid, item: 'calendar_ics', valor: val.url, vaultKey: key(),
      estado: 'conectado', detalle: 'Feed iCal sincronizado (90 dias)', ahoraMs: nowMs,
    });
    await tenantRef.set({
      agenda_config: { externo: { tipo: 'ics', activo: true, actualizado_en_ms: nowMs } },
      actualizado_en_ms: nowMs,
    }, { merge: true });
    await cacheRef.set({
      comercioId: uid, tipo: 'ics', bloques, total_bloques: bloques.length, ultimo_error: '', actualizado_en_ms: nowMs,
    }, { merge: true });
    return { conectado: true, tipo: 'ics', total_bloques: bloques.length };
  }

  if (op === 'conectar_google') {
    const calendarId = String(body.calendarId || 'primary').trim().slice(0, 120) || 'primary';
    let refreshToken = String(body.refreshToken || '').trim();
    if (!refreshToken && body.code) {
      const { clientId, clientSecret } = resolveGoogleOAuthClient(env);
      if (!clientId || !clientSecret) throw Object.assign(new Error('GCAL_OAUTH_NO_CONFIGURADO'), { publicCode: 'GCAL_OAUTH_NO_CONFIGURADO' });
      const res = await transport('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        signal: AbortSignal.timeout(6000),
        redirect: 'error',
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          code: String(body.code),
          grant_type: 'authorization_code',
          redirect_uri: String(body.redirectUri || 'postmessage'),
        }),
      });
      if (!res.ok) throw Object.assign(new Error('GCAL_AUTH_RECHAZADA'), { publicCode: 'GCAL_AUTH_RECHAZADA' });
      const tok = await res.json();
      refreshToken = String(tok?.refresh_token || '').trim();
    }
    if (!refreshToken || refreshToken.length < 10) {
      throw Object.assign(new Error('FALTA_REFRESH_TOKEN'), { publicCode: 'FALTA_REFRESH_TOKEN' });
    }
    const accessToken = await refrescarAccessTokenGoogle({ refreshToken, env, transport });
    const bloques = await fetchGoogleFreeBusy({ accessToken, calendarId, nowMs, horizonDays: HORIZONTE_MAX_DIAS, transport });
    await guardarItemBoveda({
      db, scopeId: uid, item: 'google_calendar_oauth',
      valor: JSON.stringify({ refresh_token: refreshToken, calendar_id: calendarId }),
      vaultKey: key(), estado: 'conectado', detalle: `Google Calendar (${calendarId})`, ahoraMs: nowMs,
    });
    await tenantRef.set({
      agenda_config: { externo: { tipo: 'google', calendar_id: calendarId, activo: true, actualizado_en_ms: nowMs } },
      actualizado_en_ms: nowMs,
    }, { merge: true });
    await cacheRef.set({
      comercioId: uid, tipo: 'google', bloques, total_bloques: bloques.length, ultimo_error: '', actualizado_en_ms: nowMs,
    }, { merge: true });
    return { conectado: true, tipo: 'google', calendar_id: calendarId, total_bloques: bloques.length };
  }

  if (op === 'sincronizar') {
    const tSnap = await tenantRef.get();
    const tenant = { ...(tSnap.data() || {}), comercioId: uid };
    const bloques = await obtenerBloquesExternos({ db, tenant, key, nowMs, force: true, env, transport });
    return { sincronizado: true, total_bloques: bloques.length };
  }

  if (op === 'desconectar') {
    await tenantRef.set({
      agenda_config: { externo: { tipo: 'ninguno', activo: false, actualizado_en_ms: nowMs } },
      actualizado_en_ms: nowMs,
    }, { merge: true });
    await cacheRef.set({
      comercioId: uid, tipo: 'ninguno', bloques: [], total_bloques: 0, ultimo_error: '', actualizado_en_ms: nowMs,
    }, { merge: true });
    return { conectado: false, tipo: 'ninguno' };
  }

  throw Object.assign(new Error('OPERACION_INVALIDA'), { publicCode: 'OPERACION_INVALIDA' });
}

module.exports = {
  HORIZONTE_MAX_DIAS,
  validarUrlIcsSegura,
  parseIcsEvents,
  fetchIcsBusyBlocks,
  obtenerBloquesExternos,
  sincronizarEventoExterno,
  gestionarCalendarioPortal,
};
