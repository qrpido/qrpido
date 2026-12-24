import {randomBytes as randomBytes61,timingSafeEqual as equal61} from 'node:crypto';
import {escritor61} from './drive61-escritor.mjs';
import {vigente61} from './drive61-integridad.mjs';
import { sanitizeAnalysisEntry, sanitizeHandoff } from './relevo-analisis.mjs';
import { ejecutarAccionLienzoEdt, sanitizeLinkClassification } from './lienzo-edt.mjs';
import { createHmac, createHash } from 'node:crypto';
import { demand } from './validate.mjs';
import { sealSecret, openSecret } from './puente-llaves.mjs';
import { buildBoundedTicketContext, readAllCollectionDocs, readBoundedEvents } from './contexto-ticket.mjs';
import { normalizeTicketType, sanitizeTicketMeta } from './tipos-ticket.mjs';
const sanitizeAssignees=raw=>{const list=Array.isArray(raw)?raw:(typeof raw==='string'?raw.split(','):[]);const seen=new Set(),out=[];for(const item of list){const label=typeof item==='string'?item.trim():String(item?.label||item?.name||item?.id||'').trim();const id=typeof item==='object'&&item?.id?String(item.id).trim().slice(0,80):label.toLowerCase().slice(0,80);if(!label||!id||seen.has(id))continue;seen.add(id);out.push({id,label:label.slice(0,80),...(item?.role?{role:String(item.role).slice(0,32)}:{})});if(out.length>=12)break;}return out;};
const sparseMetaEdt=x=>{const o={};if(x?.ticketType&&x.ticketType!=='general')o.ticketType=normalizeTicketType(x.ticketType);if(x?.meta&&typeof x.meta==='object'&&!Array.isArray(x.meta)&&Object.keys(x.meta).length)o.meta=x.meta;if(Array.isArray(x?.assignees)&&x.assignees.length)o.assignees=sanitizeAssignees(x.assignees);return o;};
const OWN = (x, u) => x?.schema === 1 && x.ownerUid === u && x.migration?.status !== 'preparando';
const CAN_READ = (x, u, grant = null) => x?.schema === 1 && x.migration?.status !== 'preparando' && (x.ownerUid === u || (Array.isArray(x.memberUids) && x.memberUids.includes(u)) || (grant?.state === 'activa' && (!grant.memberUid || grant.memberUid === u)));
const CAN_WRITE_HANDOFF = (x, u, grant = null) => x?.schema === 1 && x.migration?.status !== 'preparando' && (x.ownerUid === u || (grant ? (grant.state === 'activa' && grant.scope === 'ejecutor' && (!grant.memberUid || grant.memberUid === u)) : (Array.isArray(x.memberUids) && x.memberUids.includes(u))));
const EV_SECRET_RE = /(token|secret|pass|auth|cookie|session|apikey|api_key|key|pat)/i;
const EV_DOM_RE = /<\s*(?:!doctype|html|head|body|script)\b/i;
const EV_IMG_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
function sanitizeEvidences(raw) {
  if (raw === undefined) return [];
  demand(Array.isArray(raw) && raw.length <= 8, 'EVIDENCIA_INVALIDA');
  const normBox = b => {
    demand(b && typeof b === 'object' && !Array.isArray(b), 'EVIDENCIA_INVALIDA');
    const [x, y, w, h] = ['x', 'y', 'w', 'h'].map(k => Number(b[k]));
    demand([x, y, w, h].every(n => Number.isFinite(n) && n >= 0 && n <= 1) && w > 0 && h > 0, 'EVIDENCIA_INVALIDA');
    return { x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000, w: Math.round(w * 10000) / 10000, h: Math.round(h * 10000) / 10000 };
  };
  return raw.map((ev, idx) => {
    demand(ev && typeof ev === 'object' && !Array.isArray(ev), 'EVIDENCIA_INVALIDA');
    demand(!('outerHTML' in ev) && !('innerHTML' in ev) && !('dom' in ev) && !('html' in ev), 'DOM_COMPLETO_PROHIBIDO');
    const observed = typeof ev.observed === 'string' ? ev.observed.trim().slice(0, 1500) : '';
    const hypothesis = typeof ev.hypothesis === 'string' ? ev.hypothesis.trim().slice(0, 1500) : '';
    demand(observed.length >= 1, 'OBSERVADO_REQUERIDO');
    demand(!EV_DOM_RE.test(observed) && !EV_DOM_RE.test(hypothesis), 'DOM_COMPLETO_PROHIBIDO');
    const idRaw = typeof ev.id === 'string' ? ev.id.trim().slice(0, 64) : '';
    const id = idRaw && /^[a-zA-Z0-9._-]+$/.test(idRaw) ? idRaw : `ev_${idx + 1}`;
    let capture = null;
    if (ev.capture !== undefined && ev.capture !== null && ev.capture !== '') {
      const c = String(ev.capture).trim();
      demand(EV_IMG_RE.test(c) && c.length <= 120000, 'CAPTURA_INVALIDA');
      capture = c;
    }
    const regionRect = ev.regionRect ? {
      ...normBox(ev.regionRect),
      canvasWidth: Math.max(0, Math.round(Number(ev.regionRect.canvasWidth) || 0)),
      canvasHeight: Math.max(0, Math.round(Number(ev.regionRect.canvasHeight) || 0))
    } : null;
    const redactions = Array.isArray(ev.redactions) ? ev.redactions.slice(0, 12).map(normBox) : [];
    const settings = {};
    if (ev.settings && typeof ev.settings === 'object' && !Array.isArray(ev.settings)) {
      for (const [k, v] of Object.entries(ev.settings)) {
        if (Object.keys(settings).length >= 12) break;
        const key = String(k || '').trim().slice(0, 40);
        if (!key || EV_SECRET_RE.test(key)) continue;
        if (typeof v === 'number' && Number.isFinite(v)) settings[key] = Math.round(v * 10000) / 10000;
        else if (typeof v === 'boolean') settings[key] = v;
        else if (typeof v === 'string' && !EV_DOM_RE.test(v)) settings[key] = v.trim().slice(0, 120);
      }
    }
    const resources = Array.isArray(ev.resources) ? ev.resources.slice(0, 12).map((r, ri) => {
      const path = typeof r === 'string' ? r.trim().slice(0, 220) : String(r?.path || r?.name || '').trim().slice(0, 220);
      if (!path) return null;
      const name = typeof r === 'string' ? (path.split('/').pop() || path).slice(0, 120) : String(r?.name || path.split('/').pop() || path).trim().slice(0, 120);
      const rid = typeof r === 'object' && typeof r?.id === 'string' && /^[a-zA-Z0-9._-]+$/.test(r.id.trim()) ? r.id.trim().slice(0, 64) : `res_${ri + 1}`;
      return { id: rid, name, path, kind: ['local', 'project', 'version'].includes(r?.kind) ? r.kind : 'local', required: r?.required !== false };
    }).filter(Boolean) : [];
    return {
      schema: 'EDT-EV/1',
      id,
      observed,
      hypothesis,
      route: typeof ev.route === 'string' ? ev.route.trim().slice(0, 240) : '',
      view: typeof ev.view === 'string' ? ev.view.trim().slice(0, 80) : '',
      version: typeof ev.version === 'string' ? ev.version.trim().slice(0, 80) : '',
      pieceRef: typeof ev.pieceRef === 'string' ? ev.pieceRef.trim().slice(0, 160) : '',
      scale: {
        x: Number.isFinite(Number(ev.scale?.x)) ? Math.round(Number(ev.scale.x) * 10000) / 10000 : 1,
        y: Number.isFinite(Number(ev.scale?.y)) ? Math.round(Number(ev.scale.y) * 10000) / 10000 : 1
      },
      settings,
      ...(regionRect ? { regionRect } : {}),
      redactions,
      capture,
      resources
    };
  });
}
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
      const hasProof = x.proof !== undefined;
      const proof = hasProof ? TXT(x.proof, 24000, 0) : '';
      const hasNotes = x.notes !== undefined;
      const notes = hasNotes ? TXT(x.notes, 24000, 0) : '';
      const hasTicketType=x.ticketType!==undefined;let ticketType='general';if(hasTicketType){try{ticketType=normalizeTicketType(x.ticketType,{strict:true});}catch(e){demand(false,e?.message||'TIPO_TICKET_INVALIDO',400);}}const hasMeta=x.meta!==undefined;let meta={};if(hasMeta){try{meta=sanitizeTicketMeta(x.meta,ticketType);}catch(e){demand(false,e?.message||'META_INVALIDA',400);}}
      return { id, hasTitle, title, hasGoal, goal, hasMission, mission, hasCriteria, crit, hasDeps, deps, hasState, state, hasFiles, files, hasProof, proof, hasNotes, notes, hasTicketType, ticketType, hasMeta, meta };
    });
    const root = roots.doc(input.projectId);
    const existingSnap = { docs: await readAllCollectionDocs(root.collection('tickets')) };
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
            deps: it.deps, checks: [], notes: it.notes, proof: it.proof, files: it.files, pieces: [], changes: [], ...sparseMetaEdt({ticketType:it.hasTicketType?it.ticketType:undefined,meta:it.hasMeta?it.meta:undefined})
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
          if (it.hasProof) upd.proof = it.proof;
          if (it.hasTicketType) upd.ticketType = it.ticketType;
          if (it.hasMeta) { try { upd.meta = sanitizeTicketMeta(it.meta, upd.ticketType || cur.ticketType || 'general'); } catch (e) { demand(false, e?.message || 'META_INVALIDA', 400); } }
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
    const [pSnap, tDocs] = await Promise.all([root.get(), readAllCollectionDocs(root.collection('tickets'))]);
    const tSnap = { docs: tDocs };
    const pDoc = REC(pSnap);
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const tickets = tSnap.docs.map(d => {
      const x = d.data() || {};
      return {
        id: d.id, title: x.title || d.id, goal: x.goal || '', mission: x.mission || 'General',
        state: normState(x.state || 'pendiente'), criteria: Array.isArray(x.criteria) ? x.criteria : [],
        deps: Array.isArray(x.deps) ? x.deps : [], checks: Array.isArray(x.checks) ? x.checks : [],
        notes: x.notes || '', proof: x.proof || '', files: Array.isArray(x.files) ? x.files : [], ...sparseMetaEdt(x)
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
  if (input.action === 'guardarRelevoEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 2);
    demand(TID.test(tid), 'SOLICITUD_INVALIDA');
    const grantId = input.grantId ? TXT(input.grantId, 80, 1) : '';
    const actorLabel = input.actorLabel ? TXT(input.actorLabel, 80, 1) : '';
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(tid);
    const gRef = grantId && /^[a-zA-Z0-9._-]{1,80}$/.test(grantId) ? root.collection('vinculos').doc(grantId) : null;
    return db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      const gDoc = gRef ? REC(await tx.get(gRef)) : null;
      demand(CAN_WRITE_HANDOFF(pDoc, uid, gDoc), 'ACCESO_DENEGADO', 403);
      const t = REC(await tx.get(tRef));
      demand(!!t, 'TAREA_NO_EXISTE', 404);
      const curRev = Number.isInteger(t.rev) ? t.rev : 1;
      if (input.expectedRev !== undefined) {
        demand(Number.isInteger(input.expectedRev) && input.expectedRev === curRev, 'REVISION_CAMBIO', 409);
      }
      const nextRev = curRev + 1;
      const stamped = now();
      const upd = { rev: nextRev };
      const log = [];
      if (input.handoff !== undefined) {
        const cleanHandoff = sanitizeHandoff(input.handoff, {
          actorUid: uid,
          actorLabel,
          at: stamped,
          revision: nextRev,
          ticketState: t.state || 'pendiente'
        });
        const prevHist = Array.isArray(t.handoffHistory) ? t.handoffHistory : [];
        if (t.handoff) upd.handoffHistory = [...prevHist.slice(-11), t.handoff];
        upd.handoff = cleanHandoff;
        log.push('Relevo guardado: ' + cleanHandoff.nextAction.slice(0, 80));
      }
      if (input.analysis !== undefined) {
        const curAnalysis = Array.isArray(t.analysis) ? t.analysis : [];
        const entry = sanitizeAnalysisEntry(input.analysis, {
          actorUid: uid,
          actorLabel,
          at: stamped,
          revision: nextRev,
          existingEntries: curAnalysis
        });
        upd.analysis = [...curAnalysis.slice(-19), entry];
        log.push('Análisis clasificado (' + entry.items.length + ' ítem(s))');
      }
      if (input.evidences !== undefined) {
        const incoming = sanitizeEvidences(input.evidences);
        const merged = [...(Array.isArray(t.evidences) ? t.evidences : [])];
        for (const ev of incoming) {
          if (!merged.some(x => x?.id === ev.id)) merged.push(ev);
        }
        demand(merged.length <= 8, 'EVIDENCIA_INVALIDA');
        upd.evidences = merged;
        log.push('Evidencia de relevo adjunta (' + incoming.length + ')');
      }
      demand(log.length > 0, 'SOLICITUD_INVALIDA');
      tx.update(tRef, upd);
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid,
        actorLabel: actorLabel || (pDoc.ownerUid === uid ? 'Propietario' : 'Ejecutor'),
        ticket: tid,
        component: upd.handoff?.pieceRef || 'relevo',
        revision: nextRev,
        event: log.join(' · '),
        at: stamped
      });
      return { ok: true, projectId: input.projectId, ticketId: tid, rev: nextRev, handoff: upd.handoff || t.handoff || null, analysisCount: (upd.analysis || t.analysis || []).length };
    });
  }
  if (input.action === 'contextoTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 2);
    demand(TID.test(tid), 'SOLICITUD_INVALIDA');
    const grantId = input.grantId ? TXT(input.grantId, 80, 1) : '';
    const availableResources = ARR(input.availableResources, 200, 220);
    const expectedRev = Number.isInteger(input.expectedRev) ? input.expectedRev : null;
    const root = roots.doc(input.projectId);
    const pDoc = REC(await root.get());
    const gDoc = grantId && /^[a-zA-Z0-9._-]{1,80}$/.test(grantId) ? REC(await root.collection('vinculos').doc(grantId).get()) : null;
    demand(CAN_READ(pDoc, uid, gDoc), 'ACCESO_DENEGADO', 403);
    const ctx = await buildBoundedTicketContext(root, tid, {
      availableResources,
      currentVersion: pDoc.versions?.publicada || '',
      expectedRev
    });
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
    const evSnap = { docs: await readBoundedEvents(root.collection('eventos'), { ticketId: ticketFilter, component: compFilter, maxDocs: 300 }) };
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
      const allowed = ['title', 'goal', 'mission', 'state', 'criteria', 'deps', 'proof', 'notes', 'ticketType', 'meta'];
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
    const vDoc = typeof db?.collection === 'function' ? REC(await db.collection('edt_boveda_owner').doc(uid).get()) : null;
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
    demand(OWN(REC(await root.get()), uid), 'ACCESO_DENEGADO', 403);
    const gate = escritor61({db,roots,uid,projectId:input.projectId});
    try {
    return await gate.legacy(async signal61 => {
    const pSnap = await root.get();
    demand(OWN(REC(pSnap), uid), 'ACCESO_DENEGADO', 403);
    const tDocs = await readAllCollectionDocs(root.collection('tickets'));
    const tSnap = { docs: tDocs };
    const pDoc = REC(pSnap);
    demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
    const tickets = tSnap.docs.map(d => {
      const x = d.data() || {};
      return {
        id: d.id, title: x.title || d.id, goal: x.goal || '', mission: x.mission || 'General',
        state: normState(x.state || 'pendiente'), criteria: Array.isArray(x.criteria) ? x.criteria : [],
        deps: Array.isArray(x.deps) ? x.deps : [], checks: Array.isArray(x.checks) ? x.checks : [],
        notes: x.notes || '', proof: x.proof || '', files: Array.isArray(x.files) ? x.files : [], ...sparseMetaEdt(x)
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
      // GK-57-C4B · Sincronización verificable
      dirty: true,
      lastAttemptAt: stampedAt
    };
    let remoteDispatched = false;
    let remoteError = '';
    const vDoc = typeof db?.collection === 'function' ? REC(await db.collection('edt_boveda_owner').doc(uid).get()) : null;
    const hookUrl = readOwnerSecret(vDoc, 'appsScriptUrl', env, '');
    const hookSecret = readOwnerSecret(vDoc, 'appsScriptSecret', env, '');
    if (hookUrl.startsWith('https://') && hookSecret.length >= 16) {
      const payloadStr = JSON.stringify({ action: 'sync_mailbox', uid, projectId: input.projectId, mailbox, plan, deliveryId: signal61.deliveryId });
      const sig = createHmac('sha256', hookSecret).update(payloadStr).digest('hex');
      const sep = hookUrl.includes('?') ? '&' : '?';
      try {
        await signal61.envio(payloadStr);
        const resp = await fetchImpl(hookUrl + sep + 'sig=' + encodeURIComponent(sig), {
          method: 'POST', redirect: 'follow',
          headers: { 'Content-Type': 'application/json' },
          body: payloadStr,
          signal: AbortSignal.timeout(15000)
        });
        let body = null;
        try { body = await resp.json(); } catch {}
        const expectedHash = createHash('sha256')
          .update(payloadStr,'utf8').digest('hex');

        remoteDispatched = Boolean(
          resp?.ok &&
          body?.ok === true &&
          body?.written === true &&
          body?.projectId === input.projectId &&
          body?.requestHash === expectedHash
        );

        if (remoteDispatched) signal61.confirmado();
        else signal61.respuesta();
        if (!remoteDispatched) {
          remoteError = !resp?.ok
            ? 'HTTP_' + (resp?.status || 0)
            : body?.error === 'CONFLICTO_EDICION_DRIVE'
            ? 'CONFLICTO_EDICION_DRIVE'
            : body?.error === 'FIRMA_INVALIDA'
            ? 'FIRMA_INVALIDA'
            : 'DRIVE_SIN_CONFIRMACION';
        }
      } catch (err) {
        remoteDispatched = false;
        remoteError = err?.name === 'TimeoutError'
          ? 'DRIVE_TIMEOUT' : 'DRIVE_NO_DISPONIBLE';
      }
    } else {
      remoteError = 'BOVEDA_SIN_WEBHOOK';
    }
    const syncOutcome = await db.runTransaction(async tx => {
      const current = REC(await tx.get(root));
      demand(OWN(current, uid), 'ACCESO_DENEGADO', 403);

      const previous = current.mailbox || {};
      const previousAttempt = previous.lastAttemptAt;

      if (!vigente61(pDoc.mailbox, previous)) {
        return 'CAMBIOS_PENDIENTES';
      }

      if (previousAttempt &&
          Date.parse(previousAttempt) > Date.parse(stampedAt)) {
        return 'INTENTO_SUPERADO';
      }

      Object.assign(mailbox, previous, {
        lastAttemptAt: stampedAt,
        dirty: !remoteDispatched,
        lastSyncError: remoteError || ''
      });

      if (remoteDispatched) {
        mailbox.lastSyncAt = stampedAt;
      }

      tx.update(root, { mailbox, lastActivityAt: stampedAt });
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid, ticket: 'buzon',
        event: remoteDispatched
          ? 'Buzón confirmado por Drive (' + tickets.length + ' tareas)'
          : 'Buzón pendiente de sincronización · ' + remoteError,
        at: stampedAt
      });
    });
    if (syncOutcome === 'CAMBIOS_PENDIENTES' ||
        syncOutcome === 'INTENTO_SUPERADO') {
      const latest = REC(await root.get());
      demand(OWN(latest, uid), 'ACCESO_DENEGADO', 403);
      return {
        ok: true,
        projectId: input.projectId,
        mailbox: latest.mailbox || {},
        remoteDispatched: false,
        remoteError: syncOutcome,
        plan
      };
    }

    return { ok: true, projectId: input.projectId, mailbox, remoteDispatched, ...(remoteError ? { remoteError } : {}), plan };
    });
    } catch (err) {
      if (err?.message === 'EN_CURSO') {
        let recovered=false;
        try {
          recovered=await gate.recuperar(async pending=>{
            const vault=REC(await db.collection('edt_boveda_owner').doc(uid).get());
            return consulta61({...pending,uid,fetchImpl,
              hookUrl:readOwnerSecret(vault,'appsScriptUrl',env,''),
              hookSecret:readOwnerSecret(vault,'appsScriptSecret',env,'')});
          });
        } catch (recoveryError) {
          if(recoveryError?.message!=='NO_RECUPERABLE')
            demand(false,'RECIBO_NO_CONFIRMADO',409);
        }
        if(recovered){
          const current=REC(await root.get());
          demand(OWN(current,uid),'ACCESO_DENEGADO',403);
          return {ok:true,projectId:input.projectId,mailbox:current.mailbox||{},
            recovered:true,remoteDispatched:false,remoteError:'RECIBO_RECUPERADO'};
        }
      }
      if (['EN_CURSO','ESCRITOR_INVALIDO','RESERVA_INVALIDA','POLITICA_INVALIDA'].includes(err?.message))
        demand(false,err.message,409);
      throw err;
    }
  }
  if (input.action === 'crearTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId) && input.ticket && typeof input.ticket === 'object', 'SOLICITUD_INVALIDA');
    const t = input.ticket;
    const rawReqId = input.requestId !== undefined ? String(input.requestId).trim() : '';
    if (rawReqId) demand(/^[a-zA-Z0-9_-]{8,80}$/.test(rawReqId), 'SOLICITUD_INVALIDA');
    const hasExplicitId = Boolean(t.id && String(t.id).trim());
    const tid = hasExplicitId ? TXT(t.id, 64, 1) : 'T-' + Date.now().toString(36).toUpperCase().slice(-5);
    demand(TID.test(tid) && tid !== '.' && tid !== '..' && tid !== '__proto__', 'SOLICITUD_INVALIDA');
    const title = TXT(t.title, 160, 1), goal = TXT(t.goal || '', 24000, 0), mission = TXT(t.mission || 'General', 160, 1);
    let ticketType, meta; if(t.ticketType!==undefined){try{ticketType=normalizeTicketType(t.ticketType,{strict:true});}catch(e){demand(false,e?.message||'TIPO_TICKET_INVALIDO',400);}} if(t.meta!==undefined){try{meta=sanitizeTicketMeta(t.meta,ticketType||'general');}catch(e){demand(false,e?.message||'META_INVALIDA',400);}}
    const crit = ARR(t.criteria, 30, 1000);
    const criteria = crit.length ? crit : ['Verificar resultado con el propietario.'];
    const deps = [...new Set(ARR(t.deps, 12, 64).filter(d => TID.test(d) && d !== tid))];
    const refs = [...new Set(ARR(t.refs, 20, 64).filter(r => TID.test(r) && r !== tid))];
    const assignees = t.assignees !== undefined ? sanitizeAssignees(t.assignees) : [];
    let visualLinks = [];
    if (t.visualLinks !== undefined) {
      demand(Array.isArray(t.visualLinks) && t.visualLinks.length <= 30, 'VINCULO_INVALIDO');
      visualLinks = t.visualLinks.map((vl, idx) => {
        demand(vl && typeof vl === 'object' && !Array.isArray(vl), 'VINCULO_INVALIDO');
        const selector = typeof vl.selector === 'string' ? vl.selector.trim().slice(0, 300) : '';
        demand(selector.length >= 1, 'VINCULO_INVALIDO');
        const ptIdRaw = typeof vl.id === 'string' ? vl.id.trim().slice(0, 64) : '';
        const ptId = ptIdRaw && /^[a-zA-Z0-9._-]+$/.test(ptIdRaw) ? ptIdRaw : `pt_${idx + 1}`;
        const frameChain = Array.isArray(vl.frameChain) ? vl.frameChain.slice(0, 8).map(f => String(f || '').trim().slice(0, 160)).filter(Boolean) : [];
        let regionRect = null;
        if (vl.regionRect !== undefined && vl.regionRect !== null) {
          const rr = vl.regionRect;
          demand(rr && typeof rr === 'object' && !Array.isArray(rr), 'VINCULO_INVALIDO');
          const nums = ['x', 'y', 'w', 'h'].map(k => Number(rr[k]));
          demand(nums.every(n => Number.isFinite(n) && n >= 0 && n <= 1) && nums[2] > 0 && nums[3] > 0, 'VINCULO_INVALIDO');
          regionRect = {
            x: Math.round(nums[0] * 10000) / 10000,
            y: Math.round(nums[1] * 10000) / 10000,
            w: Math.round(nums[2] * 10000) / 10000,
            h: Math.round(nums[3] * 10000) / 10000,
            canvasWidth: Math.max(0, Math.round(Number(rr.canvasWidth) || 0)),
            canvasHeight: Math.max(0, Math.round(Number(rr.canvasHeight) || 0)),
            scaleX: Number.isFinite(Number(rr.scaleX)) ? Math.round(Number(rr.scaleX) * 10000) / 10000 : 1,
            scaleY: Number.isFinite(Number(rr.scaleY)) ? Math.round(Number(rr.scaleY) * 10000) / 10000 : 1,
            view: typeof rr.view === 'string' ? rr.view.trim().slice(0, 80) : '',
            clipped: Boolean(rr.clipped)
          };
        }
        return {
          id: ptId,
          selector,
          path: typeof vl.path === 'string' ? vl.path.trim().slice(0, 300) : '',
          view: typeof vl.view === 'string' ? vl.view.trim().slice(0, 80) : '',
          componentId: typeof vl.componentId === 'string' ? vl.componentId.trim().slice(0, 120) : '',
          label: typeof vl.label === 'string' ? vl.label.trim().slice(0, 160) : '',
          note: typeof vl.note === 'string' ? vl.note.trim().slice(0, 2000) : '',
          frameChain,
          region: Boolean(vl.region),
          ...(typeof vl.version === 'string' && vl.version.trim() ? { version: vl.version.trim().slice(0, 80) } : {}),
          ...sanitizeLinkClassification(vl),
          ...(typeof vl.supersedes === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(vl.supersedes.trim()) ? { supersedes: vl.supersedes.trim() } : {}),
          ...(vl.contextoApp && typeof vl.contextoApp === 'object' && !Array.isArray(vl.contextoApp) ? { contextoApp: Object.fromEntries(Object.entries(vl.contextoApp).slice(0, 10).filter(([k]) => /^[a-zA-Z0-9_]{1,32}$/.test(k) && !EV_SECRET_RE.test(k)).map(([k, v]) => [k, typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'boolean' ? v : String(v ?? '').trim().slice(0, 120)])) } : {}),
          ...(regionRect ? { regionRect } : {})
        };
      });
    }
    const rawSelRef = input.selectionRefId ?? t.selectionRefId ?? '';
    const selectionRefId = typeof rawSelRef === 'string' ? rawSelRef.trim() : '';
    if (selectionRefId) demand(/^[a-zA-Z0-9._-]{8,96}$/.test(selectionRefId), 'SELECCION_INVALIDA');
    const evidences = sanitizeEvidences(t.evidences);
    const reqFinger = rawReqId ? digest(stable(['crearTicketEdt-v1', input.projectId, hasExplicitId ? tid : '', title, goal, mission, criteria, deps, refs, visualLinks, evidences, selectionRefId])) : '';
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(tid);
    const reqRef = rawReqId ? root.collection('solicitudes_ticket').doc(rawReqId) : null;
    const selRef = selectionRefId ? root.collection('lienzo_selecciones').doc(selectionRefId) : null;
    return db.runTransaction(async tx => {
      demand(OWN(REC(await tx.get(root)), uid), 'ACCESO_DENEGADO', 403);
      const prevReq = reqRef ? REC(await tx.get(reqRef)) : null;
      const curTicket = REC(await tx.get(tRef));
      const selDoc = selRef ? REC(await tx.get(selRef)) : null;
      if (prevReq) {
        demand(prevReq.finger === reqFinger, 'SOLICITUD_CONFLICTO', 409);
        return {
          ok: true,
          ticketId: prevReq.ticketId,
          idempotentReplay: true,
          linksCount: prevReq.linksCount || 0,
          refs: prevReq.refs || [],
          lienzoEligible: Boolean(prevReq.lienzoEligible)
        };
      }
      demand(!curTicket, 'TICKET_YA_EXISTE', 409);
      let origin = { kind: 'manual', accredited: false };
      if (selRef) {
        const nowMs = Date.parse(now()) || Date.now();
        demand(!!selDoc && selDoc.projectId === input.projectId && selDoc.uid === uid, 'SELECCION_INVALIDA', 403);
        demand(!selDoc.consumedAt, 'SELECCION_CONSUMIDA', 409);
        demand(Number(selDoc.expiresAtMs || 0) > nowMs, 'SELECCION_EXPIRADA', 410);
        tx.update(selRef, { consumedAt: now(), consumedByTicketId: tid, requestId: rawReqId || null });
        origin = {
          kind: 'visor',
          accredited: true,
          selectionRefId,
          pageId: selDoc.pageId,
          baseVersion: selDoc.baseVersion,
          elementId: selDoc.elementId,
          accreditedAt: now(),
          accreditedBy: uid
        };
      }
      const lienzoEligible = origin.kind === 'visor' && origin.accredited === true;
      tx.create(tRef, {
        id: tid, title, goal, mission, state: 'pendiente', rev: 1, criteria, deps,
        refs, visualLinks, evidences, origin, checks: [], notes: '', proof: '', files: [], pieces: [], changes: [], ...sparseMetaEdt({ticketType,meta,assignees})
      });
      if (reqRef) {
        tx.create(reqRef, { requestId: rawReqId, ticketId: tid, finger: reqFinger, linksCount: visualLinks.length, refs, lienzoEligible, at: now() });
      }
      const evSuffix = visualLinks.length || refs.length ? ` (${visualLinks.length} punto(s), ${refs.length} vínculo(s))` : '';
      tx.create(root.collection('eventos').doc(evId()), { actorUid: uid, ticket: tid, event: 'Ticket creado: ' + title + evSuffix, at: now() });
      return { ok: true, ticketId: tid, linksCount: visualLinks.length, refs, lienzoEligible };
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
      const curRev = Number.isInteger(t.rev) ? t.rev : 1;
      if (p.expectedRev !== undefined) demand(Number.isInteger(p.expectedRev) && p.expectedRev === curRev, 'REVISION_CAMBIO', 409);
      const upd = { rev: curRev + 1 }, log = [];
      if (p.state !== undefined) { const st = normState(p.state); demand(STS.has(st), 'SOLICITUD_INVALIDA'); upd.state = st; log.push('Estado: ' + st); }
      if (p.title !== undefined) upd.title = TXT(p.title, 160, 1);
      if (p.goal !== undefined) upd.goal = TXT(p.goal, 24000, 0);
        if (p.mission !== undefined) { upd.mission = TXT(p.mission || 'General', 160, 1); log.push('Módulo: ' + upd.mission); }
        if (p.deps !== undefined) { upd.deps = [...new Set(ARR(p.deps, 12, 64).filter(d => TID.test(d) && d !== input.ticketId))]; log.push('Dependencias actualizadas'); }
      if (p.notes !== undefined) { upd.notes = TXT(p.notes, 24000, 0); log.push('Notas actualizadas'); }
      if (p.ticketType !== undefined) { try { upd.ticketType = normalizeTicketType(p.ticketType, { strict: true }); } catch (e) { demand(false, e?.message || 'TIPO_TICKET_INVALIDO', 400); } log.push('Tipo: ' + upd.ticketType); }
      if (p.meta !== undefined) { try { upd.meta = sanitizeTicketMeta(p.meta, upd.ticketType || t.ticketType || 'general'); } catch (e) { demand(false, e?.message || 'META_INVALIDA', 400); } log.push('Ficha meta actualizada'); }
      if (p.assignees !== undefined) { upd.assignees = sanitizeAssignees(p.assignees); log.push(upd.assignees.length ? 'Equipo asignado: ' + upd.assignees.map(a => a.label).join(', ') : 'Asignación limpiada'); }
      if (p.handoff !== undefined) {
        const cleanH = sanitizeHandoff(p.handoff, { actorUid: uid, actorLabel: p.actorLabel || 'Propietario', at: now(), revision: upd.rev, ticketState: upd.state || t.state || 'pendiente' });
        if (t.handoff) upd.handoffHistory = [...(Array.isArray(t.handoffHistory) ? t.handoffHistory.slice(-11) : []), t.handoff];
        upd.handoff = cleanH;
        log.push('Relevo actualizado');
      }
      if (p.analysis !== undefined) {
        const curAn = Array.isArray(t.analysis) ? t.analysis : [];
        const entry = sanitizeAnalysisEntry(p.analysis, { actorUid: uid, actorLabel: p.actorLabel || 'Propietario', at: now(), revision: upd.rev, existingEntries: curAn });
        upd.analysis = [...curAn.slice(-19), entry];
        log.push('Análisis clasificado (' + entry.items.length + ')');
      }
      if (p.proof !== undefined) { upd.proof = TXT(p.proof, 24000, 0); log.push('Evidencia registrada'); }
      if (p.evidences !== undefined) { upd.evidences = sanitizeEvidences(p.evidences); log.push('Evidencia revisable adjuntada (' + upd.evidences.length + ')'); }
      if (p.correctVisualLink !== undefined) {
        const c = p.correctVisualLink;
        demand(c && typeof c === 'object' && !Array.isArray(c), 'VINCULO_INVALIDO');
        const origId = typeof c.originalId === 'string' ? c.originalId.trim().slice(0, 64) : '';
        demand(/^[a-zA-Z0-9._-]+$/.test(origId), 'VINCULO_INVALIDO');
        const curLinks = Array.isArray(t.visualLinks) ? t.visualLinks : [];
        demand(curLinks.some(x => x?.id === origId), 'REFERENCIA_ORIGINAL_NO_EXISTE', 404);
        demand(curLinks.length < 30, 'VINCULO_INVALIDO');
        const nl = c.link;
        demand(nl && typeof nl === 'object' && !Array.isArray(nl), 'VINCULO_INVALIDO');
        const selector = typeof nl.selector === 'string' ? nl.selector.trim().slice(0, 300) : '';
        demand(selector.length >= 1, 'VINCULO_INVALIDO');
        const frameChain = Array.isArray(nl.frameChain) ? nl.frameChain.slice(0, 8).map(f => String(f || '').trim().slice(0, 160)).filter(Boolean) : [];
        let regionRect = null;
        if (nl.regionRect !== undefined && nl.regionRect !== null) {
          const rr = nl.regionRect;
          demand(rr && typeof rr === 'object' && !Array.isArray(rr), 'VINCULO_INVALIDO');
          const nums = ['x', 'y', 'w', 'h'].map(k => Number(rr[k]));
          demand(nums.every(n => Number.isFinite(n) && n >= 0 && n <= 1) && nums[2] > 0 && nums[3] > 0, 'VINCULO_INVALIDO');
          regionRect = {
            x: Math.round(nums[0] * 10000) / 10000, y: Math.round(nums[1] * 10000) / 10000,
            w: Math.round(nums[2] * 10000) / 10000, h: Math.round(nums[3] * 10000) / 10000,
            canvasWidth: Math.max(0, Math.round(Number(rr.canvasWidth) || 0)),
            canvasHeight: Math.max(0, Math.round(Number(rr.canvasHeight) || 0)),
            scaleX: Number.isFinite(Number(rr.scaleX)) ? Math.round(Number(rr.scaleX) * 10000) / 10000 : 1,
            scaleY: Number.isFinite(Number(rr.scaleY)) ? Math.round(Number(rr.scaleY) * 10000) / 10000 : 1,
            view: typeof rr.view === 'string' ? rr.view.trim().slice(0, 80) : '',
            clipped: Boolean(rr.clipped)
          };
        }
        const nextIdRaw = typeof nl.id === 'string' ? nl.id.trim().slice(0, 64) : '';
        const nextId = nextIdRaw && /^[a-zA-Z0-9._-]+$/.test(nextIdRaw) && !curLinks.some(x => x?.id === nextIdRaw) ? nextIdRaw : `${origId}_r${curLinks.length + 1}`;
        const entry = {
          id: nextId,
          selector,
          path: typeof nl.path === 'string' ? nl.path.trim().slice(0, 300) : '',
          view: typeof nl.view === 'string' ? nl.view.trim().slice(0, 80) : '',
          version: typeof nl.version === 'string' ? nl.version.trim().slice(0, 80) : '',
          componentId: typeof nl.componentId === 'string' ? nl.componentId.trim().slice(0, 120) : '',
          label: typeof nl.label === 'string' ? nl.label.trim().slice(0, 160) : '',
          note: typeof nl.note === 'string' ? nl.note.trim().slice(0, 2000) : '',
          frameChain,
          region: Boolean(nl.region),
          supersedes: origId,
          correctedAt: now(),
          correctionReason: typeof c.reason === 'string' ? c.reason.trim().slice(0, 240) : '',
          ...(regionRect ? { regionRect } : {})
        };
        upd.visualLinks = [...curLinks, entry];
        log.push('Referencia visual corregida (conserva original ' + origId + ')');
      }
      if (p.files !== undefined) { upd.files = ARR(p.files, 12, 160); log.push('Elementos actualizados'); }
      if (p.checks !== undefined) { demand(Array.isArray(p.checks) && p.checks.length <= 30, 'SOLICITUD_INVALIDA'); upd.checks = p.checks.map(Boolean); }
      const comment = p.comment ? TXT(p.comment, 8000, 1) : '';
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
      let tType,tMeta; if(x?.ticketType!==undefined){try{tType=normalizeTicketType(x.ticketType,{strict:true});}catch(e){demand(false,e?.message||'TIPO_TICKET_INVALIDO',400);}} if(x?.meta!==undefined){try{tMeta=sanitizeTicketMeta(x.meta,tType||'general');}catch(e){demand(false,e?.message||'META_INVALIDA',400);}} return { id, title: TXT(x?.title, 160, 1), goal: TXT(x?.goal || '', 24000, 0), mission: TXT(x?.mission || 'Plan', 160, 1), state: 'pendiente', rev: 1, criteria: crit.length ? crit : ['Verificar entrega.'], deps: ARR(x?.deps, 12, 64).filter(d => TID.test(d) && d !== id), checks: [], notes: '', proof: '', files: [], pieces: [], changes: [], ...sparseMetaEdt({ticketType:tType,meta:tMeta}) };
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
    const vDoc = typeof db?.collection === 'function' ? REC(await db.collection('edt_boveda_owner').doc(uid).get()) : null;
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
    const vDoc = typeof db?.collection === 'function' ? REC(await db.collection('edt_boveda_owner').doc(uid).get()) : null;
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
  if (['crearReferenciaSeleccionEdt', 'guardarCapturaLienzoEdt', 'leerLienzoTicketEdt', 'leerImagenLienzoEdt'].includes(input.action)) {
    return ejecutarAccionLienzoEdt({ db, roots, uid, input, now, readAllCollectionDocs, CAN_READ, OWN, evId });
  }
  if (input.action === 'leerEvidenciaEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    demand(typeof input.ticketId === 'string' && TID.test(input.ticketId), 'SOLICITUD_INVALIDA');
    const grantId = input.grantId ? TXT(input.grantId, 80, 1) : '';
    const available = new Set(ARR(input.availableResources, 200, 220).map(x => x.toLowerCase()));
    const root = roots.doc(input.projectId), tRef = root.collection('tickets').doc(input.ticketId);
    const gRef = grantId && TID.test(grantId) ? root.collection('vinculos').doc(grantId) : null;
    return db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      const gDoc = gRef ? REC(await tx.get(gRef)) : null;
      demand(CAN_READ(pDoc, uid, gDoc), 'ACCESO_DENEGADO', 403);
      const t = REC(await tx.get(tRef));
      demand(!!t, 'TAREA_NO_EXISTE', 404);
      const evidences = Array.isArray(t.evidences) ? t.evidences : [];
      for (const f of Array.isArray(t.files) ? t.files : []) available.add(String(f || '').trim().toLowerCase());
      const missingResources = [];
      for (const ev of evidences) {
        for (const r of Array.isArray(ev.resources) ? ev.resources : []) {
          if (r.required === false) continue;
          const hit = available.has(String(r.path || '').toLowerCase()) || available.has(String(r.name || '').toLowerCase());
          if (!hit) missingResources.push({ evidenceId: ev.id, id: r.id, name: r.name, path: r.path, kind: r.kind });
        }
      }
      return {
        ok: true,
        projectId: input.projectId,
        ticketId: input.ticketId,
        version: pDoc.versions?.publicada || '',
        evidences,
        missingResources
      };
    });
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
  const appendAuditEvent = (tx, root, { uid: aUid, ticket, component, revision, event, extra }) => {
    tx.create(root.collection('eventos').doc(evId()), {
      actorUid: aUid || uid,
      ticket: ticket || 'proyecto',
      component: component || 'version',
      revision: Number.isInteger(revision) ? revision : 1,
      event: String(event || ''),
      ...(extra && typeof extra === 'object' ? extra : {}),
      at: now()
    });
  };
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

// GK61-7D · Solo servidor
async function consulta61({uid,projectId,requestHash,hookUrl,hookSecret,fetchImpl}){
  const url=new URL(hookUrl);
  if(url.origin!=='https://script.google.com'||url.username||url.password||
     !/^\/macros\/s\/[\w-]+\/exec$/.test(url.pathname)||hookSecret.length<16)
    throw Error('RECIBO_NO_CONFIRMADO');
  const raw=JSON.stringify({action:'receipt61',uid,projectId,at:Date.now(),nonce:randomBytes61(16).toString('hex')});
  const mac=s=>createHmac('sha256',hookSecret).update(s,'utf8').digest('hex');
  url.searchParams.set('receipt61','1');
  url.searchParams.set('sig',mac('EDT61-Q:'+raw));
  const r=await fetchImpl(url.href,{method:'POST',headers:{'Content-Type':'application/json'},body:raw,
    redirect:'follow',signal:AbortSignal.timeout(8000)});
  const b=r.ok?await r.json():null;
  if(!b||b.ok!==true||b.written!==true||b.projectId!==projectId||b.requestHash!==requestHash||
     !/^[a-f0-9]{64}$/.test(b.proof)||typeof b.proof!=='string'||
     !equal61(Buffer.from(b.proof,'hex'),Buffer.from(mac('EDT61-R:'+raw+':'+requestHash),'hex')))
    throw Error('RECIBO_NO_CONFIRMADO');
  return {ok:true,written:true,projectId,requestHash};
}
// FIN GK61-7D
