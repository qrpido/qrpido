import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { escribirTableroDrive61, leerTableroDrive61, conciliarTableroDrive61 } from '../../functions-edt/server/drive61-archivo.mjs';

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

function sim() {
  const docs = new Map();
  const files = new Map();
  const stats = { calls: 0, posts: 0, patches: 0, seq: 0, failNextUpload: false };
  const mkDoc = path => ({
    __path: path,
    collection: sub => ({ doc: id => mkDoc(path + '/' + sub + '/' + id) })
  });
  const db = {
    collection: name => ({ doc: id => mkDoc(name + '/' + id) }),
    runTransaction: async fn => fn({
      get: ref => {
        const v = docs.get(ref.__path);
        return { exists: v !== undefined, data: () => (v === undefined ? undefined : structuredClone(v)) };
      },
      set: (ref, v) => { docs.set(ref.__path, structuredClone(v)); },
      create: (ref, v) => { if (docs.has(ref.__path)) throw Error('ALREADY_EXISTS'); docs.set(ref.__path, structuredClone(v)); },
      update: (ref, v) => { if (!docs.has(ref.__path)) throw Error('NOT_FOUND'); docs.set(ref.__path, { ...docs.get(ref.__path), ...structuredClone(v) }); }
    })
  };
  const roots = { doc: id => mkDoc('edt_espacios/' + id) };
  const seed = (uid, account, box, projectId, writer = 'drive61') => {
    docs.set('edt_drive61_private/' + h(uid), { state: 'active', account, box });
    docs.set('edt_espacios/' + projectId, { ownerUid: uid });
    docs.set('edt_drive61_private/' + h(uid) + '/policies/writer-' + h(projectId), {
      writer, account: writer === 'drive61' ? account : null, rev: 2, busy: null
    });
  };
  seed('A', 'driveA', 'boxA', 'P1', 'drive61');
  seed('A', 'driveA', 'boxA', 'P2', 'drive61');
  seed('B', 'driveB', 'boxB', 'PB', 'drive61');

  async function http(url, opts = {}) {
    stats.calls++;
    const u = new URL(url);
    const tail = u.pathname.split('/').pop();
    if (tail === 'generateIds') return Response.json({ ids: ['drv_' + (++stats.seq)] });
    if (u.pathname.startsWith('/upload/')) {
      if (stats.failNextUpload) { stats.failNextUpload = false; throw Error('timeout'); }
      const { meta, content } = parseMultipart(opts.body);
      if (opts.method === 'POST') {
        stats.posts++;
        const rec = { ...meta, ownedByMe: true, shared: false, trashed: false, headRevisionId: 'rev_1', modifiedTime: '2026-12-17T14:00:00Z', content };
        files.set(meta.id, rec);
        return Response.json({ id: rec.id, headRevisionId: rec.headRevisionId, modifiedTime: rec.modifiedTime });
      }
      if (opts.method === 'PATCH') {
        stats.patches++;
        const rec = files.get(tail);
        if (!rec) return new Response(null, { status: 404 });
        const n = Number(String(rec.headRevisionId).split('_')[1] || 1) + 1;
        rec.headRevisionId = 'rev_' + n;
        rec.appProperties = { ...(rec.appProperties || {}), ...(meta.appProperties || {}) };
        rec.content = content;
        return Response.json({ id: rec.id, headRevisionId: rec.headRevisionId, modifiedTime: rec.modifiedTime });
      }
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

  const sessionA = { record: { account: 'driveA', box: 'boxA' }, access: 'tokA' };
  const sessionB = { record: { account: 'driveB', box: 'boxB' }, access: 'tokB' };
  const plan1 = { protocol: 'EDT/1', type: 'plan', projectId: 'P1', name: 'Demo', tickets: [{ id: 'T1', title: 'Uno', state: 'pendiente', notes: 'Local', proof: '' }] };
  return { db, roots, docs, files, stats, seed, http, sessionA, sessionB, plan1 };
}

test('GK62 escritura inicial crea archivo en carpeta privada y lectura confirma integridad', async () => {
  const s = sim();
  const w = await escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true });
  assert.equal(w.ok, true);
  assert.equal(w.written, true);
  assert.equal(w.headRevisionId, 'rev_1');
  assert.equal(s.stats.posts, 1);

  const r = await leerTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, http: s.http, enabled: true });
  assert.equal(r.found, true);
  assert.equal(r.changedRemotely, false);
  assert.equal(r.sha256, w.sha256);
  assert.equal(r.plan.tickets[0].id, 'T1');
});

test('GK62 detecta edicion externa en Drive sin pisarla (CONFLICTO_DRIVE) y marca changedRemotely', async () => {
  const s = sim();
  const w = await escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true });
  const rec = s.files.get(w.fileId);
  rec.headRevisionId = 'rev_99';
  rec.content = JSON.stringify({ ...s.plan1, tickets: [{ id: 'T1', title: 'Uno', state: 'activo', notes: 'Editado por humano en Drive', proof: 'Evidencia humana' }] });
  rec.appProperties.edtSha256 = h(rec.content);

  const planLocal = { ...s.plan1, tickets: [{ id: 'T1', title: 'Uno', state: 'revision', notes: 'Otra nota local', proof: '' }] };
  await assert.rejects(
    escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: planLocal, http: s.http, enabled: true }),
    /CONFLICTO_DRIVE/
  );
  assert.equal(s.stats.patches, 0);

  const r = await leerTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, http: s.http, enabled: true });
  assert.equal(r.changedRemotely, true);
  assert.equal(r.headRevisionId, 'rev_99');
});

test('GK62 reintento tras timeout en creacion reutiliza fileId reservado sin duplicar archivo', async () => {
  const s = sim();
  s.stats.failNextUpload = true;
  await assert.rejects(
    escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true }),
    /RED_DRIVE/
  );
  const w2 = await escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true });
  assert.equal(w2.ok, true);
  assert.equal(s.stats.posts, 1);
});

test('GK62 modo local y apagado bloquean red con 0 llamadas HTTP', async () => {
  const s = sim();
  s.seed('A', 'driveA', 'boxA', 'PLOC', 'local');
  await assert.rejects(
    escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'PLOC', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true }),
    /RED_PROHIBIDA/
  );
  await assert.rejects(
    leerTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'PLOC', session: s.sessionA, http: s.http, enabled: true }),
    /RED_PROHIBIDA/
  );
  await assert.rejects(
    escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: false }),
    /NO_HABILITADO/
  );
  assert.equal(s.stats.calls, 0);
});

test('GK62 aislamiento estricto entre dos cuentas y dos tableros', async () => {
  const s = sim();
  const wA = await escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'A', projectId: 'P1', session: s.sessionA, plan: s.plan1, http: s.http, enabled: true });
  const wB = await escribirTableroDrive61({ db: s.db, roots: s.roots, uid: 'B', projectId: 'PB', session: s.sessionB, plan: { ...s.plan1, projectId: 'PB' }, http: s.http, enabled: true });
  assert.notEqual(wA.fileId, wB.fileId);
  await assert.rejects(
    leerTableroDrive61({ db: s.db, roots: s.roots, uid: 'B', projectId: 'P1', session: s.sessionB, http: s.http, enabled: true }),
    /SIN_ACCESO/
  );
});

test('GK62 conciliarTableroDrive61 preserva ediciones humanas, une assignees y reporta conflictos', () => {
  const local = [
    { id: 'T1', title: 'Uno', state: 'activo', notes: 'Nota humana local', proof: 'Prueba local', assignees: [{ id: 'ana', label: 'Ana' }] },
    { id: 'T2', title: 'Dos', state: 'pendiente', notes: '', proof: '' }
  ];
  const remote = [
    { id: 'T1', title: 'Uno', state: 'revision', notes: '', proof: 'Prueba remota distinta', assignees: [{ id: 'luis', label: 'Luis' }] },
    { id: 'T2', title: 'Dos', state: 'pendiente', notes: 'Completada en Drive', proof: '' },
    { id: 'T3', title: 'Nueva en Drive', state: 'pendiente' }
  ];
  const res = conciliarTableroDrive61(local, remote);
  assert.equal(res.toCreate.length, 1);
  assert.equal(res.toCreate[0].id, 'T3');
  assert.equal(res.toUpdate.length, 2);
  const u1 = res.toUpdate.find(x => x.id === 'T1');
  assert.deepEqual(u1.patch.assignees.map(a => a.label), ['Ana', 'Luis']);
  assert.equal(u1.patch.notes, undefined);
  const u2 = res.toUpdate.find(x => x.id === 'T2');
  assert.equal(u2.patch.notes, 'Completada en Drive');
  assert.deepEqual(res.conflicts.map(c => c.field).sort(), ['proof', 'state']);
});