import { createHmac } from 'node:crypto';
import { demand } from './validate.mjs';
import { sealSecret, openSecret } from './puente-llaves.mjs';
import { buildBoundedTicketContext } from './contexto-ticket.mjs';
const OWN = (x, u) => x?.schema === 1 && x.ownerUid === u && x.migration?.status !== 'preparando';
const REC = s => (s?.exists ? s.data() : null);
const PID = /^[A-Za-z0-9_-]{4,128}$/, TID = /^[A-Za-z0-9_.-]{1,64}$/;
const STS = new Set(['pendiente', 'activo', 'revision', 'bloqueado', 'aprobado']);
const STATE_ALIAS = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };
const normState = s => STATE_ALIAS[s] || s;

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
const REPO_RE = /^[A-Za-z0-9_.-]{1,80}\/[A-Za-z0-9_.-]{1,80}$/;
const WF_RE = /^[A-Za-z0-9_.-]{3,80}\.ya?ml$/i;
const VAULT_FIELDS = ['appsScriptUrl', 'appsScriptSecret', 'githubPat'];
const getVaultMaster = env => String(env.EDT_VAULT_MASTER_SECRET || env.EDT_PUENTE_SECRET || '').trim();
const vaultSummary = (vDoc, env) => {
  const mk = (field, envVal) => {
    const entry = vDoc?.[field];
    if (entry?.enc) return { configured: true, source: 'vault', hint: entry.hint || '****', updatedAt: entry.updatedAt || null };
    const ev = String(envVal || '').trim();
    if (ev) return { configured: true, source: 'env', hint: ev.slice(-4), updatedAt: null };
    return { configured: false, source: 'none', hint: '', updatedAt: null };
  };
  return {
    appsScriptUrl: mk('appsScriptUrl', env.EDT_APPSCRIPT_MAILBOX_URL || env.EDT_APPSCRIPT_BRIDGE_URL),
    appsScriptSecret: mk('appsScriptSecret', env.EDT_APPSCRIPT_BRIDGE_SECRET),
    githubPat: mk('githubPat', env.EDT_GITHUB_PAT),
    githubRepo: vDoc?.githubRepo || String(env.EDT_GITHUB_REPO || 'qrpido/qrpido').trim(),
    githubWorkflow: vDoc?.githubWorkflow || String(env.EDT_GITHUB_WORKFLOW || 'deploy-hosting.yml').trim()
  };
};
const readOwnerSecret = (vDoc, field, env, envFallback) => {
  const entry = vDoc?.[field];
  if (entry?.enc) {
    const master = getVaultMaster(env);
    demand(master.length >= 32, 'BOVEDA_NO_HABILITADA', 503);
    return openSecret(entry.enc, master);
  }
  return String(envFallback || '').trim();
};
const isProtectedPath = p => {
  const c = String(p || '').trim().replace(/^\/+/, '');
  return !SAFE_PATH.test(c) || PROTECTED_PATHS.some(x => c === x || c.startsWith(x + '/') || c.startsWith(x));
};

export async function ejecutarAccionOwnerEdt({ db, roots, uid, input, now, digest, stable, env = process.env, fetchImpl = globalThis.fetch }) {
  if (input.action === 'importarLoteEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const rawList = Array.isArray(input.tickets) ? input.tickets : (Array.isArray(input.plan?.tickets) ? input.plan.tickets : null);
    demand(Array.isArray(rawList) && rawList.length > 0 && rawList.length <= 100, 'LOTE_INVALIDO');
    const mode = input.onDuplicate === 'update' ? 'update' : 'skip';
    const strictDeps = input.strictDeps === true;
    const seen = new Set();
    const items = rawList.map(x => {
      demand(x && typeof x === 'object' && !Array.isArray(x), 'LOTE_INVALIDO');
      const id = TXT(x.id, 64, 1);
      demand(TID.test(id) && id !== '.' && id !== '..' && id !== '__proto__', 'CODIGO_INVALIDO');
      demand(!seen.has(id), 'CODIGO_DUPLICADO_EN_LOTE');
      seen.add(id);
      const hasTitle = x.title !== undefined;
      const title = hasTitle ? TXT(x.title, 160, 1) : '';
      const hasGoal = x.goal !== undefined;
      const goal = hasGoal ? TXT(x.goal, 24000, 0) : '';
      const hasMission = x.mission !== undefined;
      const mission = hasMission ? TXT(x.mission, 160, 1) : 'General';
      const hasCriteria = x.criteria !== undefined;
      const crit = hasCriteria ? ARR(x.criteria, 30, 1000) : [];
      const hasDeps = x.deps !== undefined;
      const deps = hasDeps ? ARR(x.deps, 12, 64).filter(d => TID.test(d) && d !== id) : [];
      const hasState = x.state !== undefined;
      const state = hasState ? normState(String(x.state)) : 'pendiente';
      demand(STS.has(state), 'ESTADO_INVALIDO');
      const hasFiles = x.files !== undefined;
      const files = hasFiles ? ARR(x.files, 12, 160) : [];
      const hasNotes = x.notes !== undefined;
      const notes = hasNotes ? TXT(x.notes, 24000, 0) : '';
      return { id, hasTitle, title, hasGoal, goal, hasMission, mission, hasCriteria, crit, hasDeps, deps, hasState, state, hasFiles, files, hasNotes, notes };
    });
    const root = roots.doc(input.projectId);
    const existingSnap = await root.collection('tickets').limit(500).get();
    const knownIds = new Set([...existingSnap.docs.map(d => d.id), ...items.map(it => it.id)]);
    const missingDeps = [];
    for (const it of items) {
      for (const dep of it.deps) if (!knownIds.has(dep)) missingDeps.push({ ticketId: it.id, missing: dep });
    }
    if (strictDeps) demand(missingDeps.length === 0, 'DEPENDENCIA_INEXISTENTE');
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const refs = items.map(it => root.collection('tickets').doc(it.id));
      const snaps = await Promise.all(refs.map(r => tx.get(r)));
      let created = 0, updated = 0, skipped = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i], cur = REC(snaps[i]), tRef = refs[i];
        if (!cur) {
          demand(it.title.length >= 1, 'TITULO_REQUERIDO');
          tx.create(tRef, {
            id: it.id, title: it.title, goal: it.goal, mission: it.mission, state: it.state, rev: 1,
            criteria: it.crit.length ? it.crit : ['Verificar resultado con el propietario.'],
            deps: it.deps, checks: [], notes: it.notes, proof: '', files: it.files, pieces: [], changes: []
          });
          created++;
        } else if (mode === 'skip') {
          skipped++;
        } else {
          const upd = { rev: (Number.isInteger(cur.rev) ? cur.rev : 0) + 1 };
          if (it.hasTitle) upd.title = it.title;
          if (it.hasGoal) upd.goal = it.goal;
          if (it.hasMission) upd.mission = it.mission;
          if (it.hasCriteria && it.crit.length) upd.criteria = it.crit;
          if (it.hasDeps) upd.deps = it.deps;
          if (it.hasState) upd.state = it.state;
          if (it.hasFiles) upd.files = it.files;
          if (it.hasNotes) upd.notes = it.notes;
          tx.update(tRef, upd);
          updated++;
        }
      }
      if (created || updated) {
        tx.create(root.collection('eventos').doc(evId()), {
          actorUid: uid, ticket: items[0].id,
          event: 'Lote importado: ' + created + ' creadas, ' + updated + ' actualizadas, ' + skipped + ' omitidas',
          at: now()
        });
      }
      return { ok: true, projectId: input.projectId, created, updated, skipped, missingDeps, total: items.length };
    });
  }
  if (input.action === 'exportarProyectoEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId);
    const [pSnap, tSnap] = await Promise.all([root.get(), root.collection('tickets').limit(500).get()]);
    const pDoc = REC(pSnap);
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const tickets = tSnap.docs.map(d => {
      const x = d.data() || {};
      return {
        id: d.id, title: x.title || d.id, goal: x.goal || '', mission: x.mission || 'General',
        state: normState(x.state || 'pendiente'), criteria: Array.isArray(x.criteria) ? x.criteria : [],
        deps: Array.isArray(x.deps) ? x.deps : [], checks: Array.isArray(x.checks) ? x.checks : [],
        notes: x.notes || '', proof: x.proof || '', files: Array.isArray(x.files) ? x.files : []
      };
    }).sort((a, b) => a.id.localeCompare(b.id));
    return {
      ok: true,
      plan: {
        protocol: 'EDT/1', type: 'plan', exportedAt: now(),
        projectId: input.projectId, name: pDoc.name || input.projectId, goal: pDoc.goal || '', tickets
      }
    };
  }
  if (input.action === 'contextoTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 2);
    demand(TID.test(tid), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId);
    const pDoc = REC(await root.get());
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const ctx = await buildBoundedTicketContext(root, tid);
    demand(ctx, 'TAREA_NO_EXISTE', 404);
    return { ok: true, projectId: input.projectId, ...ctx };
  }
  if (input.action === 'historialComponenteEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const ticketFilter = input.ticketId ? TXT(input.ticketId, 80, 1) : '';
    const compFilter = input.component ? TXT(input.component, 80, 1) : '';
    const root = roots.doc(input.projectId);
    const pDoc = REC(await root.get());
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const evSnap = await root.collection('eventos').limit(500).get();
    const all = evSnap.docs.map(d => ({ id: d.id, ...(d.data() || {}) }));
    const entries = all
      .filter(e => (!ticketFilter || e.ticket === ticketFilter) && (!compFilter || e.component === compFilter))
      .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')) || String(a.id || '').localeCompare(String(b.id || '')));
    return { ok: true, projectId: input.projectId, ticketId: ticketFilter || null, component: compFilter || null, count: entries.length, entries };
  }
  if (input.action === 'leerCambio12hEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const changeId = TXT(input.changeId, 64, 3);
    demand(TID.test(changeId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId);
    const cRef = root.collection('cambios_12h').doc(changeId);
    const nowMs = Date.parse(now()) || Date.now();
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const cDoc = REC(await tx.get(cRef));
      if (!cDoc) return { ok: true, expired: true, change: null };
      if (Number(cDoc.expiresAtMs || 0) <= nowMs) {
        if (typeof tx.delete === 'function') tx.delete(cRef);
        return { ok: true, expired: true, change: null };
      }
      return {
        ok: true, expired: false,
        remainingMs: Math.max(0, Number(cDoc.expiresAtMs) - nowMs),
        change: { id: changeId, ticketId: cDoc.ticketId, author: cDoc.author || 'DriveSync', editedAt: cDoc.editedAt || '', fields: cDoc.fields || [], prev: cDoc.prev || {}, expiresAtMs: cDoc.expiresAtMs }
      };
    });
  }
  if (input.action === 'restaurarCambio12hEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const changeId = TXT(input.changeId, 64, 3);
    demand(TID.test(changeId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId);
    const cRef = root.collection('cambios_12h').doc(changeId);
    const nowMs = Date.parse(now()) || Date.now();
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const cDoc = REC(await tx.get(cRef));
      demand(!!cDoc && Number(cDoc.expiresAtMs || 0) > nowMs, 'COPIA_EXPIRADA', 410);
      const tRef = root.collection('tickets').doc(cDoc.ticketId);
      const cur = REC(await tx.get(tRef));
      demand(!!cur, 'TAREA_NO_EXISTE', 404);
      const allowed = ['title', 'goal', 'mission', 'state', 'criteria', 'deps', 'proof', 'notes'];
      const upd = { updatedAt: nowMs, rev: (Number.isInteger(cur.rev) ? cur.rev : 0) + 1 };
      const restored = [];
      for (const k of allowed) {
        if (cDoc.prev && Object.hasOwn(cDoc.prev, k)) { upd[k] = cDoc.prev[k]; restored.push(k); }
      }
      tx.update(tRef, upd);
      if (typeof tx.delete === 'function') tx.delete(cRef);
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: cDoc.ticketId,
        event: 'Versión anterior restaurada (' + restored.join(', ') + ')',
        at: now()
      });
      return { ok: true, ticketId: cDoc.ticketId, restored };
    });
  }
  if (input.action === 'estadoBovedaEdt') {
    const vDoc = REC(await db.collection('edt_boveda_owner').doc(uid).get());
    return { ok: true, vault: vaultSummary(vDoc, env) };
  }
  if (input.action === 'configurarBovedaEdt') {
    const master = getVaultMaster(env);
    demand(master.length >= 32, 'BOVEDA_NO_HABILITADA', 503);
    const vRef = db.collection('edt_boveda_owner').doc(uid);
    const clearList = Array.isArray(input.clear) ? input.clear.filter(k => VAULT_FIELDS.includes(k)) : [];
    const stamped = now();
    return db.runTransaction(async tx => {
      const cur = REC(await tx.get(vRef)) || { ownerUid: uid, schema: 1 };
      const next = { ...cur, ownerUid: uid, schema: 1, updatedAt: stamped };
      for (const k of clearList) delete next[k];
      if (input.appsScriptUrl !== undefined && String(input.appsScriptUrl).trim()) {
        const u = TXT(input.appsScriptUrl, 500, 12);
        demand(u.startsWith('https://'), 'URL_HTTPS_REQUERIDA');
        next.appsScriptUrl = { enc: sealSecret(u, master), hint: u.slice(-6), updatedAt: stamped };
      }
      if (input.appsScriptSecret !== undefined && String(input.appsScriptSecret).trim()) {
        const s = TXT(input.appsScriptSecret, 256, 16);
        next.appsScriptSecret = { enc: sealSecret(s, master), hint: s.slice(-4), updatedAt: stamped };
      }
      if (input.githubPat !== undefined && String(input.githubPat).trim()) {
        const pat = TXT(input.githubPat, 256, 20);
        next.githubPat = { enc: sealSecret(pat, master), hint: pat.slice(-4), updatedAt: stamped };
      }
      if (input.githubRepo !== undefined && String(input.githubRepo).trim()) {
        const repo = TXT(input.githubRepo, 165, 3);
        demand(REPO_RE.test(repo), 'REPO_INVALIDO');
        next.githubRepo = repo;
      }
      if (input.githubWorkflow !== undefined && String(input.githubWorkflow).trim()) {
        const wf = TXT(input.githubWorkflow, 90, 5);
        demand(WF_RE.test(wf), 'WORKFLOW_INVALIDO');
        next.githubWorkflow = wf;
      }
      if (cur.updatedAt) tx.set ? tx.set(vRef, next) : tx.update(vRef, next);
      else tx.create(vRef, next);
      return { ok: true, vault: vaultSummary(next, env) };
    });
  }
  if (input.action === 'configurarBuzonEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const cfg = input.cadence || {};
    const activeSec = Math.min(3600, Math.max(15, Number.isFinite(Number(cfg.activeSec)) ? Math.round(Number(cfg.activeSec)) : 90));
    const idleMin = Math.min(240, Math.max(1, Number.isFinite(Number(cfg.idleMin)) ? Math.round(Number(cfg.idleMin)) : 15));
    const sleepHours = Math.min(72, Math.max(1, Number.isFinite(Number(cfg.sleepHours)) ? Math.round(Number(cfg.sleepHours)) : 2));
    const folderName = input.folderName ? TXT(input.folderName, 120, 1) : 'GEOKATU_Buzon_Gemini';
    const root = roots.doc(input.projectId);
    return db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
      const mailbox = {
        ...(pDoc.mailbox && typeof pDoc.mailbox === 'object' ? pDoc.mailbox : {}),
        provider: 'drive',
        folderName,
        cadence: { activeSec, idleMin, sleepHours }
      };
      tx.update(root, { mailbox, revision: (Number.isInteger(pDoc.revision) ? pDoc.revision : 1) + 1 });
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: 'buzon',
        event: 'Buzón configurado (' + activeSec + 's activo / ' + idleMin + 'm reposo / ' + sleepHours + 'h pausa)',
        at: now()
      });
      return { ok: true, projectId: input.projectId, mailbox };
    });
  }
  if (input.action === 'sincronizarBuzonEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const root = roots.doc(input.projectId);
    const [pSnap, tSnap] = await Promise.all([root.get(), root.collection('tickets').limit(500).get()]);
    const pDoc = REC(pSnap);
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const tickets = tSnap.docs.map(d => {
      const x = d.data() || {};
      return {
        id: d.id, title: x.title || d.id, goal: x.goal || '', mission: x.mission || 'General',
        state: normState(x.state || 'pendiente'), criteria: Array.isArray(x.criteria) ? x.criteria : [],
        deps: Array.isArray(x.deps) ? x.deps : [], checks: Array.isArray(x.checks) ? x.checks : [],
        notes: x.notes || '', proof: x.proof || '', files: Array.isArray(x.files) ? x.files : []
      };
    }).sort((a, b) => a.id.localeCompare(b.id));
    const stampedAt = now();
    const plan = {
      protocol: 'EDT/1', type: 'plan', exportedAt: stampedAt,
      projectId: input.projectId, name: pDoc.name || input.projectId, goal: pDoc.goal || '', tickets
    };
    const mailbox = {
      ...(pDoc.mailbox && typeof pDoc.mailbox === 'object' ? pDoc.mailbox : {}),
      provider: 'drive',
      folderName: pDoc.mailbox?.folderName || 'GEOKATU_Buzon_Gemini',
      cadence: pDoc.mailbox?.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 },
      dirty: false,
      lastSyncAt: stampedAt
    };
    let remoteDispatched = false;
    let remoteError = '';
    const vDoc = REC(await db.collection('edt_boveda_owner').doc(uid).get());
    const hookUrl = readOwnerSecret(vDoc, 'appsScriptUrl', env, env.EDT_APPSCRIPT_MAILBOX_URL || env.EDT_APPSCRIPT_BRIDGE_URL);
    const hookSecret = readOwnerSecret(vDoc, 'appsScriptSecret', env, env.EDT_APPSCRIPT_BRIDGE_SECRET);
    if (hookUrl.startsWith('https://') && hookSecret.length >= 16) {
      const payloadStr = JSON.stringify({ action: 'sync_mailbox', uid, projectId: input.projectId, mailbox, plan });
      const sig = createHmac('sha256', hookSecret).update(payloadStr).digest('hex');
      const sep = hookUrl.includes('?') ? '&' : '?';
      try {
        const resp = await fetchImpl(hookUrl + sep + 'sig=' + encodeURIComponent(sig), {
          method: 'POST', redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: payloadStr,
          signal: AbortSignal.timeout(15000)
        });
        let body = null;
        try { body = await resp.json(); } catch {}
        remoteDispatched = Boolean(resp?.ok && (body === null || body?.ok === true));
        if (!remoteDispatched) remoteError = String(body?.error || ('HTTP_' + (resp?.status || 0)));
      } catch (err) {
        remoteDispatched = false;
        remoteError = String(err?.message || 'FETCH_ERROR').slice(0, 120);
      }
    } else {
      remoteError = 'BOVEDA_SIN_WEBHOOK';
    }
    await db.runTransaction(async tx => {
      tx.update(root, { mailbox, lastActivityAt: stampedAt });
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: 'buzon',
        event: 'Buzón sincronizado (' + tickets.length + ' tareas' + (remoteDispatched ? ' · macro OK' : '') + ')',
        at: stampedAt
      });
    });
    return { ok: true, projectId: input.projectId, mailbox, remoteDispatched, ...(remoteError ? { remoteError } : {}), plan };
  }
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
      if (p.state !== undefined) { const st = normState(p.state); demand(STS.has(st), 'SOLICITUD_INVALIDA'); upd.state = st; log.push('Estado: ' + st); }
      if (p.title !== undefined) upd.title = TXT(p.title, 160, 1);
      if (p.goal !== undefined) upd.goal = TXT(p.goal, 24000, 0);
        if (p.mission !== undefined) { upd.mission = TXT(p.mission || 'General', 160, 1); log.push('Módulo: ' + upd.mission); }
        if (p.deps !== undefined) { upd.deps = [...new Set(ARR(p.deps, 12, 64).filter(d => TID.test(d) && d !== input.ticketId))]; log.push('Dependencias actualizadas'); }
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
      tx.create(root, { ownerUid: uid, memberUids: [], name, goal, schema: 1, revision: 1, mailbox: { provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', autoSync: true, cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 }, dirty: false, lastSyncAt: null } });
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
    const vDoc = REC(await db.collection('edt_boveda_owner').doc(uid).get());
    const url = readOwnerSecret(vDoc, 'appsScriptUrl', env, env.EDT_APPSCRIPT_BRIDGE_URL);
    const secret = readOwnerSecret(vDoc, 'appsScriptSecret', env, env.EDT_APPSCRIPT_BRIDGE_SECRET);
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
    const pCheck = await db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
      demand(!!REC(await tx.get(tRef)), 'TAREA_NO_EXISTE', 404);
      return pDoc;
    });
    if (!soloValidar) {
      demand(input.confirmarProduccion === true, 'CONFIRMACION_REQUERIDA', 400);
      const pf = pCheck.lastPreflight;
      const pfTs = Date.parse(pf?.at || '');
      const nowTs = Date.parse(now()) || Date.now();
      demand(pf?.ref === ref && Number.isFinite(pfTs) && (nowTs - pfTs) <= 2 * 60 * 60 * 1000, 'PREFLIGHT_REQUERIDO', 409);
    }
    const vDoc = REC(await db.collection('edt_boveda_owner').doc(uid).get());
    const pat = readOwnerSecret(vDoc, 'githubPat', env, env.EDT_GITHUB_PAT);
    const repo = vDoc?.githubRepo || String(env.EDT_GITHUB_REPO || 'qrpido/qrpido').trim();
    const workflow = vDoc?.githubWorkflow || String(env.EDT_GITHUB_WORKFLOW || 'deploy-hosting.yml').trim();
    demand(pat.length >= 20, 'GITHUB_PAT_NO_CONFIGURADO', 503);
    const r = await fetchImpl('https://api.github.com/repos/' + repo + '/actions/workflows/' + encodeURIComponent(workflow) + '/dispatches', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + pat, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'GEOKATU-EDT-Vivo/1.0' },
      body: JSON.stringify({ ref, inputs: { alcance: 'edt-vivo', solo_validar: String(soloValidar) } }),
      signal: AbortSignal.timeout(20000)
    });
    demand(r.status === 204 || r.ok, 'GITHUB_DISPATCH_ERROR', 502);
    const stamped = now();
    await db.runTransaction(async tx => {
      if (soloValidar) tx.update(root, { lastPreflight: { ref, at: stamped, uid } });
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: input.ticketId,
        event: (soloValidar ? 'Preflight Hosting disparado: ' : 'Deploy Hosting disparado: ') + ref + ' (' + repo + ')',
        at: stamped
      });
    });
    return { ok: true, dispatched: true, ref, repo, alcance: 'edt-vivo', soloValidar };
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
      appendAuditEvent(tx, root, { uid, ticket: v.ticketId || 'proyecto', component: 'version', revision: proj.revision || 1, event: 'Versión publicada: ' + previewId });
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
      appendAuditEvent(tx, root, { uid, ticket: v.ticketId || 'proyecto', component: 'version', revision: proj.revision || 1, event: 'Versión recuperada: ' + dest, extra: { restoredFrom: dest } });
      return { ok: true, publicada: dest, anteriorPublicada: curPub };
    });
  }
  demand(false, 'SOLICITUD_INVALIDA');
}
