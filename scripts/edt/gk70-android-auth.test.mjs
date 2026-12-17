import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { makeCuentaSync } from '../../functions-edt/server/cuenta-sync.mjs';
import { digest } from '../../functions-edt/server/validate.mjs';

function parseMultipart(body) {
  const lines = String(body || '').split('\r\n');
  const boundary = lines[0];
  const parts = String(body || '').split(boundary).slice(1, -1).map(p => {
    const idx = p.indexOf('\r\n\r\n');
    return idx >= 0 ? p.slice(idx + 4).replace(/\r\n$/, '') : '';
  });
  return { meta: JSON.parse(parts[0]), content: parts[1] };
}

function simAndroid() {
  const docs = new Map();
  const files = new Map();
  const master = randomBytes(32).toString('hex');
  const webOrigin = 'https://www.geokatu.com';
  const webClientId = '999-serverweb.apps.googleusercontent.com';
  const env = {
    EDT_DRIVE61_ON: 'true',
    EDT_DRIVE70_ANDROID_ON: 'true',
    EDT_DRIVE61_ORIGIN: webOrigin,
    EDT_DRIVE61_MASTER: master,
    EDT_DRIVE61_CLIENT_ID: webClientId,
    EDT_DRIVE61_CLIENT_SECRET: 'sec-server-only'
  };
  const stats = { httpCalls: 0, seq: 0, lastGrant: null };

  const listCol = prefix => {
    const out = [];
    for (const [k, v] of docs.entries()) {
      if (!k.startsWith(prefix + '/')) continue;
      const rest = k.slice(prefix.length + 1);
      if (rest.includes('/')) continue;
      out.push({ id: rest, exists: true, data: () => structuredClone(v) });
    }
    return out.sort((a, b) => a.id.localeCompare(b.id));
  };

  const mkCol = prefix => {
    const mkQuery = (afterId = null, lim = 1000) => ({
      orderBy: () => mkQuery(afterId, lim),
      limit: n => mkQuery(afterId, n),
      startAfter: d => mkQuery(typeof d === 'string' ? d : d?.id, lim),
      get: async () => {
        let arr = listCol(prefix);
        if (afterId) arr = arr.filter(x => x.id > afterId);
        return { docs: arr.slice(0, lim) };
      }
    });
    return { doc: id => mkDoc(prefix + '/' + id), ...mkQuery() };
  };

  const mkDoc = path => ({
    __path: path,
    get: async () => {
      const v = docs.get(path);
      return { exists: v !== undefined, data: () => (v === undefined ? undefined : structuredClone(v)) };
    },
    collection: sub => mkCol(path + '/' + sub)
  });

  const db = {
    collection: name => mkCol(name),
    runTransaction: async fn => fn({
      get: async ref => ref.get(),
      set: (ref, v) => { docs.set(ref.__path, structuredClone(v)); },
      create: (ref, v) => { if (docs.has(ref.__path)) throw Error('EXISTS'); docs.set(ref.__path, structuredClone(v)); },
      update: (ref, v) => { if (!docs.has(ref.__path)) throw Error('MISSING'); docs.set(ref.__path, { ...docs.get(ref.__path), ...structuredClone(v) }); },
      delete: ref => { docs.delete(ref.__path); }
    })
  };

  const seedBoard = (uid, projectId) => {
    docs.set('edt_portal_perfiles/' + digest('cuenta-sync-v1:' + uid) + '/identidad/edt', { uid, producto: 'edt', schema: 1 });
    docs.set('edt_espacios/' + projectId, { schema: 1, ownerUid: uid, name: 'Tablero ' + projectId, goal: 'Meta' });
    docs.set('edt_espacios/' + projectId + '/tickets/T-1', { id: 'T-1', title: 'Uno', state: 'pendiente', rev: 1 });
  };
  seedBoard('uidA', 'proj_A');
  seedBoard('uidB', 'proj_B');

  async function fetchImpl(url, opts = {}) {
    stats.httpCalls++;
    if (url.endsWith('/revoke')) return new Response(null, { status: 200 });
    if (url.endsWith('/token')) {
      stats.lastGrant = Object.fromEntries(opts.body.entries());
      const isB = String(stats.lastGrant.code || stats.lastGrant.refresh_token || '').includes('B');
      return Response.json({
        access_token: isB ? 'acc_B' : 'acc_A',
        refresh_token: stats.lastGrant.grant_type === 'authorization_code' ? (isB ? 'ref_B_priv' : 'ref_A_priv') : undefined,
        scope: 'https://www.googleapis.com/auth/drive.file'
      });
    }
    if (url.includes('/about?')) {
      const isB = String(opts.headers?.Authorization || '').includes('acc_B');
      return Response.json({ user: { permissionId: isB ? 'perm_B' : 'perm_A' } });
    }
    const u = new URL(url);
    const tail = u.pathname.split('/').pop();
    if (tail === 'generateIds') return Response.json({ ids: ['drv_' + (++stats.seq)] });
    if (u.pathname.startsWith('/upload/')) {
      const { meta, content } = parseMultipart(opts.body);
      const rec = { ...meta, ownedByMe: true, shared: false, trashed: false, headRevisionId: 'r1', modifiedTime: '2026-12-17T16:00:00Z', content };
      files.set(meta.id, rec);
      return Response.json({ id: rec.id, headRevisionId: 'r1', modifiedTime: rec.modifiedTime });
    }
    if (opts.method === 'POST') {
      const x = JSON.parse(opts.body);
      files.set(x.id, { ...x, ownedByMe: true, shared: false, trashed: false, capabilities: { canAddChildren: true } });
      return Response.json({ id: x.id });
    }
    const rec = files.get(tail);
    if (!rec) return new Response(null, { status: 404 });
    if (u.searchParams.get('alt') === 'media') return new Response(rec.content, { status: 200 });
    return Response.json(rec);
  }

  const call = async ({ uid, body, appId = '1:637616445634:android:debug1', origin, customEnv = env, androidAppIds = ['1:637616445634:android:debug1', '1:637616445634:android:prod1'] }) => {
    const handler = makeCuentaSync({
      db, enabled: true, env: customEnv, fetchImpl,
      verifyToken: async () => ({ uid, aud: 'geo-katu', email_verified: true }),
      entradaEdt: { projectId: 'geo-katu', appId: '1:637616445634:web:main', androidAppIds, verifyAppCheck: async () => ({ appId }) }
    });
    const out = { status: 200, data: null };
    const headers = { authorization: 'Bearer tok', 'content-type': 'application/json', 'x-firebase-appcheck': 'ac-ok', ...(origin !== undefined ? { origin } : {}) };
    const req = { method: 'POST', headers, rawBody: new TextEncoder().encode(JSON.stringify(body)) };
    const res = { setHeader() {}, status(c) { out.status = c; return { json(d) { out.data = d; return out; } }; } };
    await handler(req, res);
    return out;
  };

  return { docs, files, stats, env, webOrigin, webClientId, call };
}

test('GK70 rechaza app Android no autorizada y mantiene bandera Android cerrada por defecto', async () => {
  const s = simAndroid();
  const badApp = await s.call({ uid: 'uidA', appId: '1:637616445634:android:pirata', body: { action: 'drive61', op: 'estado' } });
  assert.equal(badApp.status, 403);
  assert.equal(badApp.data.error, 'ACCESO_NO_CONFIRMADO');

  const offEnv = { ...s.env, EDT_DRIVE70_ANDROID_ON: 'false' };
  const closed = await s.call({ uid: 'uidA', customEnv: offEnv, body: { action: 'drive61', op: 'estado' } });
  assert.equal(closed.status, 400);
  assert.equal(closed.data.error, 'NO_HABILITADO');
  assert.equal(s.stats.httpCalls, 0);
});

test('GK70 Android canjea serverAuthCode sin redirect_uri y rechaza Origin falsificado', async () => {
  const s = simAndroid();
  const st = await s.call({ uid: 'uidA', body: { action: 'drive61', op: 'estado' } });
  assert.equal(st.status, 200);
  assert.equal(st.data.clientId, s.webClientId);
  assert.ok(!JSON.stringify(st.data).includes('sec-server-only'));

  const spoof = await s.call({ uid: 'uidA', origin: s.webOrigin, body: { action: 'drive61', op: 'estado' } });
  assert.equal(spoof.status, 400);
  assert.equal(spoof.data.error, 'ORIGEN_INVALIDO');

  const link = await s.call({ uid: 'uidA', body: { action: 'drive61', op: 'conectar', code: 'srv_code_A' } });
  assert.equal(link.status, 200);
  assert.equal(link.data.connected, true);
  assert.equal(s.stats.lastGrant.grant_type, 'authorization_code');
  assert.equal(s.stats.lastGrant.redirect_uri, undefined);
  assert.ok(!JSON.stringify(link.data).includes('ref_A_priv'));
});

test('GK70 compatibilidad Web intacta: exige Origin valido y envia redirect_uri', async () => {
  const s = simAndroid();
  const noOrig = await s.call({ uid: 'uidA', appId: '1:637616445634:web:main', body: { action: 'drive61', op: 'conectar', code: 'web_A' } });
  assert.equal(noOrig.status, 400);
  assert.equal(noOrig.data.error, 'ORIGEN_INVALIDO');

  const okWeb = await s.call({ uid: 'uidA', appId: '1:637616445634:web:main', origin: s.webOrigin, body: { action: 'drive61', op: 'conectar', code: 'web_A' } });
  assert.equal(okWeb.status, 200);
  assert.equal(s.stats.lastGrant.redirect_uri, s.webOrigin);
});

test('GK70 aislamiento de dos cuentas Android, escritura/lectura Drive, modo local y revocacion', async () => {
  const s = simAndroid();
  await s.call({ uid: 'uidA', body: { action: 'drive61', op: 'conectar', code: 'code_A' } });
  await s.call({ uid: 'uidB', body: { action: 'drive61', op: 'conectar', code: 'code_B' } });

  await s.call({ uid: 'uidA', body: { action: 'drive62', op: 'activar_escritor', projectId: 'proj_A', writer: 'drive61' } });
  await s.call({ uid: 'uidB', body: { action: 'drive62', op: 'activar_escritor', projectId: 'proj_B', writer: 'drive61' } });

  const wA = await s.call({ uid: 'uidA', body: { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A' } });
  const wB = await s.call({ uid: 'uidB', body: { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_B' } });
  assert.equal(wA.status, 200);
  assert.equal(wB.status, 200);
  assert.notEqual(wA.data.fileId, wB.data.fileId);

  const cross = await s.call({ uid: 'uidB', body: { action: 'drive62', op: 'leer_y_conciliar', projectId: 'proj_A', apply: false } });
  assert.equal(cross.status, 403);

  await s.call({ uid: 'uidA', body: { action: 'drive62', op: 'activar_escritor', projectId: 'proj_A', writer: 'local' } });
  const beforeCalls = s.stats.httpCalls;
  const locBlocked = await s.call({ uid: 'uidA', body: { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A' } });
  assert.equal(locBlocked.status, 409);
  assert.equal(locBlocked.data.error, 'RED_PROHIBIDA');
  assert.equal(s.stats.httpCalls, beforeCalls);

  const rev = await s.call({ uid: 'uidA', body: { action: 'drive61', op: 'revocar' } });
  assert.equal(rev.status, 200);
  assert.equal(rev.data.state, 'off');
});