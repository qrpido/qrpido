import { demand } from './validate.mjs';
const OWN = (x, u) => x?.schema === 1 && x.ownerUid === u && x.migration?.status !== 'preparando';
const REC = s => (s?.exists ? s.data() : null);
const PID = /^[A-Za-z0-9_-]{4,128}$/, TID = /^[A-Za-z0-9_.-]{1,64}$/;
const STS = new Set(['pendiente', 'activo', 'revision', 'bloqueado', 'aprobado']);
const TXT = (v, max, min = 0) => {
  const s = typeof v === 'string' ? v.trim() : '';
  demand(s.length >= min && s.length <= max, 'SOLICITUD_INVALIDA');
  return s;
};
const ARR = (v, max, itemMax) => !Array.isArray(v) ? [] :
  v.slice(0, max).map(x => TXT(typeof x === 'string' ? x : (x?.title || x?.name || ''), itemMax, 1));
const evId = () => 'ev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
const PROTECTED_BRANCHES = new Set(['rescate-mapas', 'main', 'master', 'prod', 'production']);
const PROTECTED_PATHS = ['rescate-mapas', 'public/pos.html', 'public/pos.js', 'public/posven', 'public/core-db.js', 'public/estilos-pos.css', 'public/estilos-onboarding.css', 'functions-whatsapp', 'public/piro'];
const BRANCH_RE = /^[A-Za-z0-9._\/-]{2,80}$/;
const FILE_ID_RE = /^[A-Za-z0-9_-]{10,128}$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const SAFE_PATH = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))[A-Za-z0-9_.\/-]{1,240}$/;
const isProtectedPath = p => {
  const c = String(p || '').trim().replace(/^\/+/, '');
  return !SAFE_PATH.test(c) || PROTECTED_PATHS.some(x => c === x || c.startsWith(x + '/') || c.startsWith(x));
};

export async function ejecutarAccionOwnerEdt({ db, roots, uid, input, now, digest, stable, env = process.env, fetchImpl = globalThis.fetch }) {
  if (input.action === 'crearTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId) && input.ticket, 'SOLICITUD_INVALIDA');
    const t = input.ticket;
    const tid = t.id ? TXT(t.id, 64, 1) : 'T-' + Date.now().toString(36).toUpperCase().slice(-5);
    demand(TID.test(tid) && tid !== '.' && tid !== '..' && tid !== '__proto__', 'SOLICITUD_INVALIDA');
    const title = TXT(t.title, 160, 1), goal = TXT(t.goal || '', 24000, 0), mission = TXT(t.mission || 'General', 160, 1);
    const crit = ARR(t.criteria, 30, 1000);
    const criteria = crit.length ? crit : ['Verificar resultado con el propietario.'];
    const deps = ARR(t.deps, 12, 64).filter(d => TID.test(d) && d !== tid);
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(tid);
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      demand(!REC(await tx.get(tRef)), 'TICKET_YA_EXISTE', 409);
      tx.create(tRef, { id: tid, title, goal, mission, state: 'pendiente', rev: 1, criteria, deps, checks: [], notes: '', proof: '', files: [], pieces: [], changes: [] });
      tx.create(root.collection('eventos').doc(evId()), { actorUid: uid, ticket: tid, event: 'Ticket creado: ' + title, at: now() });
      return { ok: true, ticketId: tid };
    });
  }
  if (input.action === 'actualizarTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    demand(typeof input.ticketId === 'string' && TID.test(input.ticketId), 'SOLICITUD_INVALIDA');
    const p = input.patch || {};
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(input.ticketId);
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const t = REC(await tx.get(tRef));
      demand(!!t, 'TAREA_NO_EXISTE', 404);
      const upd = { rev: (Number.isInteger(t.rev) ? t.rev : 0) + 1 }, log = [];
      if (p.state !== undefined) { demand(STS.has(p.state), 'SOLICITUD_INVALIDA'); upd.state = p.state; log.push('Estado: ' + p.state); }
      if (p.title !== undefined) upd.title = TXT(p.title, 160, 1);
      if (p.goal !== undefined) upd.goal = TXT(p.goal, 24000, 0);
      if (p.notes !== undefined) { upd.notes = TXT(p.notes, 24000, 0); log.push('Notas actualizadas'); }
      if (p.proof !== undefined) { upd.proof = TXT(p.proof, 24000, 0); log.push('Evidencia registrada'); }
      if (p.files !== undefined) { upd.files = ARR(p.files, 12, 160); log.push('Elementos actualizados'); }
      if (p.checks !== undefined) { demand(Array.isArray(p.checks) && p.checks.length <= 30, 'SOLICITUD_INVALIDA'); upd.checks = p.checks.map(Boolean); }
      const comment = p.comment ? TXT(p.comment, 1200, 1) : '';
      tx.update(tRef, upd);
      tx.create(root.collection('eventos').doc(evId()), { actorUid: uid, ticket: input.ticketId, event: comment || log.join(' · ') || 'Ticket actualizado', at: now() });
      return { ok: true, ticketId: input.ticketId, rev: upd.rev, state: upd.state || t.state };
    });
  }
  if (input.action === 'importarPlanEdt') {
    const p = input.plan;
    demand(p && p.protocol === 'EDT/1' && p.type === 'plan' && Array.isArray(p.tickets), 'PLAN_INVALIDO');
    demand(p.tickets.length > 0 && p.tickets.length <= 100, 'PLAN_INVALIDO');
    const name = TXT(p.name, 160, 1), goal = TXT(p.goal || '', 24000, 0), seen = new Set();
    const list = p.tickets.map(x => {
      const id = TXT(x?.id, 64, 1);
      demand(TID.test(id) && !seen.has(id), 'PLAN_INVALIDO'); seen.add(id);
      const crit = ARR(x?.criteria, 30, 1000);
      return { id, title: TXT(x?.title, 160, 1), goal: TXT(x?.goal || '', 24000, 0), mission: TXT(x?.mission || 'Plan', 160, 1), state: 'pendiente', rev: 1, criteria: crit.length ? crit : ['Verificar entrega.'], deps: ARR(x?.deps, 12, 64).filter(d => TID.test(d) && d !== id), checks: [], notes: '', proof: '', files: [], pieces: [], changes: [] };
    });
    const id = 'alta-' + digest(stable(['edt-plan-v1', uid, { name, goal, ids: list.map(x => x.id) }])).slice(0, 48);
    const root = roots.doc(id);
    return db.runTransaction(async tx => {
      const cur = REC(await tx.get(root));
      if (cur) { demand(OWN(cur, uid), 'ACCESO_DENEGADO', 403); return { ok: true, projectId: id, status: 'reabierto', count: list.length }; }
      tx.create(root, { ownerUid: uid, memberUids: [], name, goal, schema: 1, revision: 1 });
      for (const tk of list) tx.create(root.collection('tickets').doc(tk.id), tk);
      tx.create(root.collection('eventos').doc('importacion-inicial'), { actorUid: uid, ticket: list[0].id, event: 'Plan EDT/1 importado (' + list.length + ' tickets)', at: now() });
      return { ok: true, projectId: id, status: 'creado', count: list.length };
    });
  }
  if (input.action === 'publicarRamaEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    demand(typeof input.ticketId === 'string' && TID.test(input.ticketId), 'SOLICITUD_INVALIDA');
    const fileId = TXT(input.fileId, 128, 10);
    const expectedSha256 = TXT(input.expectedSha256, 64, 64).toLowerCase();
    const baseBranch = input.baseBranch ? TXT(input.baseBranch, 80, 2) : 'edt-vivo';
    const targetBranch = TXT(input.targetBranch, 80, 2);
    const commitMessage = TXT(input.commitMessage, 240, 3);
    const allowedPaths = ARR(input.allowedPaths, 30, 240);
    demand(FILE_ID_RE.test(fileId) && SHA256_RE.test(expectedSha256), 'SOLICITUD_INVALIDA');
    demand(BRANCH_RE.test(baseBranch) && !baseBranch.includes('..') && BRANCH_RE.test(targetBranch) && !targetBranch.includes('..'), 'SOLICITUD_INVALIDA');
    demand(!PROTECTED_BRANCHES.has(targetBranch.toLowerCase()), 'RAMA_PROTEGIDA', 403);
    demand(allowedPaths.length > 0 && !allowedPaths.some(isProtectedPath), 'RUTA_PROTEGIDA', 403);
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(input.ticketId);
    await db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      demand(!!REC(await tx.get(tRef)), 'TAREA_NO_EXISTE', 404);
    });
    const url = String(env.EDT_APPSCRIPT_BRIDGE_URL || '').trim();
    const secret = String(env.EDT_APPSCRIPT_BRIDGE_SECRET || '').trim();
    demand(url.startsWith('https://') && secret.length >= 16, 'PUENTE_NO_CONFIGURADO', 503);
    const r = await fetchImpl(url, {
      method: 'POST', redirect: 'follow',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, fileId, expectedSha256, baseBranch, targetBranch, commitMessage, allowedPaths }),
      signal: AbortSignal.timeout(25000)
    });
    const data = await r.json().catch(() => null);
    demand(r.ok && data?.ok === true && /^[a-f0-9]{40}$/i.test(data.sha || ''), data?.code || 'PUENTE_ERROR', 502);
    await db.runTransaction(async tx => {
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: input.ticketId,
        event: 'Rama publicada: ' + targetBranch + ' @ ' + data.sha.slice(0, 7),
        at: now()
      });
    });
    return { ok: true, branch: targetBranch, sha: data.sha, filesCount: data.filesCount || allowedPaths.length };
  }
  if (input.action === 'desplegarVivoEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    demand(typeof input.ticketId === 'string' && TID.test(input.ticketId), 'SOLICITUD_INVALIDA');
    const ref = input.ref ? TXT(input.ref, 80, 2) : 'edt-vivo';
    const soloValidar = input.soloValidar !== false;
    demand(BRANCH_RE.test(ref) && !ref.includes('..') && !PROTECTED_BRANCHES.has(ref.toLowerCase()), 'RAMA_PROTEGIDA', 403);
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(input.ticketId);
    await db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      demand(!!REC(await tx.get(tRef)), 'TAREA_NO_EXISTE', 404);
    });
    const pat = String(env.EDT_GITHUB_PAT || '').trim();
    const workflow = String(env.EDT_GITHUB_WORKFLOW || 'deploy-hosting.yml').trim();
    demand(pat.length >= 20, 'GITHUB_PAT_NO_CONFIGURADO', 503);
    const r = await fetchImpl('https://api.github.com/repos/qrpido/qrpido/actions/workflows/' + encodeURIComponent(workflow) + '/dispatches', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'GEOKATU-EDT-Vivo/1.0' },
      body: JSON.stringify({ ref, inputs: { alcance: 'edt-vivo', solo_validar: String(soloValidar) } }),
      signal: AbortSignal.timeout(20000)
    });
    demand(r.status === 204 || r.ok, 'GITHUB_DISPATCH_ERROR', 502);
    await db.runTransaction(async tx => {
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: input.ticketId,
        event: (soloValidar ? 'Preflight Hosting disparado: ' : 'Deploy Hosting disparado: ') + ref,
        at: now()
      });
    });
    return { ok: true, dispatched: true, ref, alcance: 'edt-vivo', soloValidar };
  }
  if (input.action === 'leerVersionEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const previewId = TXT(input.previewId, 64, 1);
    demand(TID.test(previewId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId), vRef = root.collection('versiones').doc(previewId);
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const v = REC(await tx.get(vRef));
      demand(!!v, 'VERSION_NO_EXISTE', 404);
      return { ok: true, previewId, version: v };
    });
  }
  if (input.action === 'publicarVersionEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const previewId = TXT(input.previewId, 64, 1);
    demand(TID.test(previewId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId), vRef = root.collection('versiones').doc(previewId);
    return db.runTransaction(async tx => {
      const proj = REC(await tx.get(root));
      demand(OWN(proj, uid), 'ACCESO_DENEGADO', 403);
      const v = REC(await tx.get(vRef));
      demand(!!v, 'VERSION_NO_EXISTE', 404);
      const prevPub = proj.versions?.publicada || null;
      const upd = { 'versions.publicada': previewId };
      if (prevPub && prevPub !== previewId) upd['versions.anteriorPublicada'] = prevPub;
      tx.update(root, upd);
      tx.create(root.collection('eventos').doc(evId()), { actorUid: uid, ticket: v.ticketId || 'proyecto', event: 'Versión publicada: ' + previewId, at: now() });
      return { ok: true, publicada: previewId, anteriorPublicada: prevPub };
    });
  }
  if (input.action === 'recuperarVersionEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const targetId = input.previewId ? TXT(input.previewId, 64, 1) : '';
    const root = roots.doc(input.projectId);
    return db.runTransaction(async tx => {
      const proj = REC(await tx.get(root));
      demand(OWN(proj, uid), 'ACCESO_DENEGADO', 403);
      const dest = targetId || proj.versions?.anteriorPublicada;
      demand(typeof dest === 'string' && TID.test(dest), 'SIN_VERSION_ANTERIOR', 409);
      const v = REC(await tx.get(root.collection('versiones').doc(dest)));
      demand(!!v, 'VERSION_NO_EXISTE', 404);
      const curPub = proj.versions?.publicada || null;
      tx.update(root, { 'versions.publicada': dest, ...(curPub && curPub !== dest ? { 'versions.anteriorPublicada': curPub } : {}) });
      tx.create(root.collection('eventos').doc(evId()), { actorUid: uid, ticket: v.ticketId || 'proyecto', event: 'Versión recuperada: ' + dest, at: now() });
      return { ok: true, publicada: dest, anteriorPublicada: curPub };
    });
  }
  demand(false, 'SOLICITUD_INVALIDA');
}
