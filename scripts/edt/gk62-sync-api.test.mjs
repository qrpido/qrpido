import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { makeCuentaSync } from '../../functions-edt/server/cuenta-sync.mjs';
import { vault61 } from '../../functions-edt/server/drive61-vault.mjs';
import { digest } from '../../functions-edt/server/validate.mjs';

const h = s => createHash('sha256').update(s).digest('hex');

function parseMultipart(body) {
  const lines = String(body || '').split('\r\n');
  const boundary = lines[0];
  const parts = String(body || '').split(boundary).slice(1, -1).map(p => {
    const idx = p.indexOf('\r\n\r\n');
    return idx >= 0 ? p.slice(idx + 4).replace(/\r\n$/, '') : '';
  });
  return { meta: JSON.parse(parts[0]), content: parts[1] };
}

function simHttp() {
  const docs = new Map();
  const files = new Map();
  const master = randomBytes(32).toString('hex');
  const vault = vault61(master);
  const origin = 'https://www.geokatu.com';
  const env = {
    EDT_DRIVE61_ON: 'true',
    EDT_DRIVE61_ORIGIN: origin,
    EDT_DRIVE61_MASTER: master,
    EDT_DRIVE61_CLIENT_ID: '123-demo.apps.googleusercontent.com',
    EDT_DRIVE61_CLIENT_SECRET: 'sec-demo'
  };
  const stats = { httpCalls: 0, seq: 0, rotateNext: null };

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
      update: (ref, v) => { if (!docs.has(ref.__path)) throw Error('MISSING'); docs.set(ref.__path, { ...docs.get(ref.__path), ...structuredClone(v) }); }
    })
  };

  const seedUser = (uid, permId, projectId) => {
    const acc = h(permId);
    const box = vault.sellar(uid, acc, 'ref_' + uid);
    docs.set('edt_portal_perfiles/' + digest('cuenta-sync-v1:' + uid) + '/identidad/edt', { uid, producto: 'edt', schema: 1 });
    docs.set('edt_drive61_private/' + h(uid), { state: 'active', account: acc, box });
    docs.set('edt_espacios/' + projectId, { schema: 1, ownerUid: uid, name: 'Tablero ' + projectId, goal: 'Meta' });
    docs.set('edt_espacios/' + projectId + '/tickets/T-1', {
      id: 'T-1', title: 'Base', goal: 'Objetivo', mission: 'M1', state: 'activo', rev: 2,
      notes: 'Nota humana local', proof: '', ticketType: 'narrativo', meta: { tension: 7 },
      assignees: [{ id: 'ana', label: 'Ana' }]
    });
  };
  seedUser('userA', 'permA', 'proj_A1');
  seedUser('userB', 'permB', 'proj_B1');

  async function fetchImpl(url, opts = {}) {
    stats.httpCalls++;
    const u = new URL(url);
    if (url.endsWith('/token')) {
      const tok = opts.body.get('refresh_token');
      const who = tok.includes('userB') ? 'userB' : 'userA';
      const rot = stats.rotateNext;
      stats.rotateNext = null;
      return Response.json({
        access_token: 'acc_' + who,
        scope: 'https://www.googleapis.com/auth/drive.file',
        ...(rot ? { refresh_token: rot } : {})
      });
    }
    if (url.includes('/about?')) {
      const auth = opts.headers?.Authorization || '';
      return Response.json({ user: { permissionId: auth.includes('userB') ? 'permB' : 'permA' } });
    }
    const tail = u.pathname.split('/').pop();
    if (tail === 'generateIds') return Response.json({ ids: ['drv_' + (++stats.seq)] });
    if (u.pathname.startsWith('/upload/')) {
      const { meta, content } = parseMultipart(opts.body);
      if (opts.method === 'POST') {
        const rec = { ...meta, ownedByMe: true, shared: false, trashed: false, headRevisionId: 'r1', modifiedTime: '2026-12-17T15:00:00Z', content };
        files.set(meta.id, rec);
        return Response.json({ id: rec.id, headRevisionId: rec.headRevisionId, modifiedTime: rec.modifiedTime });
      }
      const rec = files.get(tail);
      rec.headRevisionId = 'r2';
      rec.appProperties = { ...(rec.appProperties || {}), ...(meta.appProperties || {}) };
      rec.content = content;
      return Response.json({ id: rec.id, headRevisionId: rec.headRevisionId, modifiedTime: rec.modifiedTime });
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

  const call = async (uid, body, extraEnv = env, reqOrigin = origin) => {
    const handler = makeCuentaSync({
      db, enabled: true, env: extraEnv, fetchImpl,
      verifyToken: async () => ({ uid, aud: 'geo-katu', email_verified: true }),
      entradaEdt: { projectId: 'geo-katu', appId: 'app-web', verifyAppCheck: async () => ({ appId: 'app-web' }) }
    });
    const out = { status: 200, data: null };
    const req = {
      method: 'POST',
      headers: { authorization: 'Bearer tok', 'content-type': 'application/json', 'x-firebase-appcheck': 'ac-ok', origin: reqOrigin },
      rawBody: new TextEncoder().encode(JSON.stringify(body))
    };
    const res = { setHeader() {}, status(c) { out.status = c; return { json(d) { out.data = d; return out; } }; } };
    await handler(req, res);
    return out;
  };
  return { docs, files, stats, call };
}

test('GK62 HTTP estado_tablero sin red, migracion legacy->drive61 y escritura con rotacion OAuth', async () => {
  const s = simHttp();
  const st = await s.call('userA', { action: 'drive62', op: 'estado_tablero', projectId: 'proj_A1' });
  assert.equal(st.status, 200);
  assert.equal(st.data.writer, 'legacy');
  assert.equal(s.stats.httpCalls, 0);

  const mig = await s.call('userA', { action: 'drive62', op: 'activar_escritor', projectId: 'proj_A1', writer: 'drive61', expectedRev: 0 });
  assert.equal(mig.status, 200);
  assert.equal(mig.data.writer, 'drive61');
  assert.equal(mig.data.policyRev, 2);

  s.stats.rotateNext = 'ref_userA_rotado';
  const wr = await s.call('userA', { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A1' });
  assert.equal(wr.status, 200);
  assert.equal(wr.data.written, true);
  assert.equal(wr.data.ticketsCount, 1);
  assert.ok(!JSON.stringify(wr.data).includes('acc_userA'));
  assert.ok(!JSON.stringify(wr.data).includes('rotado'));
  const savedPlan = JSON.parse(s.files.get(wr.data.fileId).content);
  assert.equal(savedPlan.tickets[0].ticketType, 'narrativo');
  assert.deepEqual(savedPlan.tickets[0].assignees.map(a => a.label), ['Ana']);
});

test('GK62 HTTP conflicto externo en Drive y conciliacion respetando ediciones humanas', async () => {
  const s = simHttp();
  await s.call('userA', { action: 'drive62', op: 'activar_escritor', projectId: 'proj_A1', writer: 'drive61' });
  const wr = await s.call('userA', { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A1' });
  const rec = s.files.get(wr.data.fileId);
  rec.headRevisionId = 'r_ext';
  rec.content = JSON.stringify({
    protocol: 'EDT/1', type: 'plan', projectId: 'proj_A1', name: 'Tablero',
    tickets: [
      { id: 'T-1', title: 'Base', state: 'revision', notes: 'Otra nota remota', proof: 'Evidencia desde Drive', assignees: [{ id: 'luis', label: 'Luis' }] },
      { id: 'T-2', title: 'Creada en Drive', state: 'pendiente', ticketType: 'codigo', meta: { modulo: 'sync' } }
    ]
  });
  rec.appProperties.edtSha256 = h(rec.content);

  const clash = await s.call('userA', { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A1' });
  assert.equal(clash.status, 409);
  assert.equal(clash.data.error, 'CONFLICTO_DRIVE');

  const recApply = await s.call('userA', { action: 'drive62', op: 'leer_y_conciliar', projectId: 'proj_A1', apply: true });
  assert.equal(recApply.status, 200);
  assert.equal(recApply.data.created, 1);
  assert.equal(recApply.data.updated, 1);
  assert.deepEqual(recApply.data.conflicts.map(c => c.field).sort(), ['notes', 'state']);
  const t1 = s.docs.get('edt_espacios/proj_A1/tickets/T-1');
  assert.equal(t1.notes, 'Nota humana local');
  assert.equal(t1.proof, 'Evidencia desde Drive');
  assert.deepEqual(t1.assignees.map(a => a.label), ['Ana', 'Luis']);
  assert.equal(s.docs.get('edt_espacios/proj_A1/tickets/T-2').ticketType, 'codigo');
});

test('GK62 HTTP modo local bloquea red y aisla cuentas/tableros', async () => {
  const s = simHttp();
  const loc = await s.call('userA', { action: 'drive62', op: 'activar_escritor', projectId: 'proj_A1', writer: 'local' });
  assert.equal(loc.status, 200);
  const blocked = await s.call('userA', { action: 'drive62', op: 'escribir_tablero', projectId: 'proj_A1' });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.error, 'RED_PROHIBIDA');
  const alien = await s.call('userB', { action: 'drive62', op: 'estado_tablero', projectId: 'proj_A1' });
  assert.equal(alien.status, 403);
  assert.equal(s.stats.httpCalls, 0);
});