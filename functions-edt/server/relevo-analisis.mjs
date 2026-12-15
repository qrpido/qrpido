import { demand } from './validate.mjs';

export const ANALYSIS_LAYERS = new Set(['interfaz', 'logica', 'datos', 'infra', 'contenido', 'negocio']);
export const ANALYSIS_KINDS = new Set(['observado', 'causa', 'decision', 'restriccion', 'cambio', 'riesgo', 'hipotesis']);
export const ANALYSIS_STATUSES = new Set(['vigente', 'reemplazado', 'descartado', 'bloqueado']);
export const ANCHOR_TYPES = new Set(['route', 'selector', 'component', 'file', 'asset', 'version', 'ticket']);

const SAFE_ID_RE = /^[a-zA-Z0-9._-]{1,64}$/;
const CANON = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };
const canonState = s => CANON[s] || s || 'pendiente';
const cleanStr = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function normalizeHandoffResource(r, idx = 0) {
  if (typeof r === 'string') {
    const path = r.trim().slice(0, 220);
    if (!path) return null;
    return { id: `res_${idx + 1}`, name: (path.split('/').pop() || path).slice(0, 120), path, kind: 'local', required: true };
  }
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const path = cleanStr(r.path || r.name, 220);
  if (!path) return null;
  const name = cleanStr(r.name || path.split('/').pop() || path, 120);
  const rawId = cleanStr(r.id, 64);
  const id = SAFE_ID_RE.test(rawId) ? rawId : `res_${idx + 1}`;
  const kind = ['local', 'project', 'version'].includes(r.kind) ? r.kind : 'local';
  return { id, name, path, kind, required: r.required !== false };
}

export function sanitizeAnalysisEntry(raw, { actorUid = '', actorLabel = '', at = '', revision = 1, existingEntries = [] } = {}) {
  demand(raw && typeof raw === 'object' && !Array.isArray(raw), 'ANALISIS_INVALIDO');
  demand(Array.isArray(raw.items) && raw.items.length >= 1 && raw.items.length <= 25, 'ANALISIS_INVALIDO');

  const knownIds = new Set();
  for (const e of Array.isArray(existingEntries) ? existingEntries : []) {
    for (const it of Array.isArray(e?.items) ? e.items : []) {
      if (it?.id) knownIds.add(it.id);
    }
  }

  const batchIds = new Set();
  const items = raw.items.map((it, idx) => {
    demand(it && typeof it === 'object' && !Array.isArray(it), 'ANALISIS_INVALIDO');
    const layer = cleanStr(it.layer, 32).toLowerCase();
    const kind = cleanStr(it.kind, 32).toLowerCase();
    const status = it.status ? cleanStr(it.status, 32).toLowerCase() : 'vigente';
    demand(ANALYSIS_LAYERS.has(layer), 'CAPA_ANALISIS_INVALIDA');
    demand(ANALYSIS_KINDS.has(kind), 'TIPO_ANALISIS_INVALIDO');
    demand(ANALYSIS_STATUSES.has(status), 'ESTADO_ANALISIS_INVALIDO');

    const summary = cleanStr(it.summary, 600);
    demand(summary.length >= 1, 'RESUMEN_ANALISIS_REQUERIDO');

    const rawId = cleanStr(it.id, 64);
    const id = rawId && SAFE_ID_RE.test(rawId) ? rawId : `an_r${revision}_${idx + 1}`;
    demand(!batchIds.has(id) && !knownIds.has(id), 'ANALISIS_ID_DUPLICADO', 409);
    batchIds.add(id);

    let anchor = null;
    if (it.anchor !== undefined && it.anchor !== null) {
      demand(typeof it.anchor === 'object' && !Array.isArray(it.anchor), 'ANCLA_INVALIDA');
      const type = cleanStr(it.anchor.type, 32).toLowerCase();
      const ref = cleanStr(it.anchor.ref, 260);
      demand(ANCHOR_TYPES.has(type) && ref.length >= 1, 'ANCLA_INVALIDA');
      anchor = {
        type,
        ref,
        ...(cleanStr(it.anchor.componentId, 120) ? { componentId: cleanStr(it.anchor.componentId, 120) } : {}),
        ...(cleanStr(it.anchor.route, 240) ? { route: cleanStr(it.anchor.route, 240) } : {}),
        ...(cleanStr(it.anchor.selector, 240) ? { selector: cleanStr(it.anchor.selector, 240) } : {})
      };
    }

    const supersedes = cleanStr(it.supersedes, 64);
    if (supersedes) {
      demand(SAFE_ID_RE.test(supersedes) && (knownIds.has(supersedes) || batchIds.has(supersedes)) && supersedes !== id, 'SUPERSEDES_NO_EXISTE', 404);
    }

    return {
      id,
      layer,
      kind,
      status,
      verifiedAnchor: Boolean(anchor),
      ...(anchor ? { anchor } : {}),
      summary,
      ...(cleanStr(it.evidenceRef, 220) ? { evidenceRef: cleanStr(it.evidenceRef, 220) } : {}),
      ...(cleanStr(it.rejectedOption, 300) ? { rejectedOption: cleanStr(it.rejectedOption, 300) } : {}),
      ...(supersedes ? { supersedes } : {})
    };
  });

  const entryRawId = cleanStr(raw.id, 64);
  const entryId = entryRawId && SAFE_ID_RE.test(entryRawId) ? entryRawId : `ana_r${revision}_${(existingEntries?.length || 0) + 1}`;
  const actorKind = ['agent', 'human', 'system'].includes(raw.actorKind) ? raw.actorKind : 'agent';

  return {
    schema: 'EDT-ANALISIS/1',
    id: entryId,
    at: cleanStr(at, 40) || new Date().toISOString(),
    revision: Number.isInteger(revision) ? revision : 1,
    baseVersion: cleanStr(raw.baseVersion, 80),
    actorUid: cleanStr(actorUid, 128),
    actorLabel: cleanStr(raw.actorLabel || actorLabel, 80),
    actorKind,
    items
  };
}

export function projectAnalysisState(entries = []) {
  const list = Array.isArray(entries) ? entries : [];
  const flat = [];
  const replacedBy = new Map();

  for (const e of list) {
    for (const it of Array.isArray(e?.items) ? e.items : []) {
      if (!it?.id) continue;
      if (it.supersedes) replacedBy.set(it.supersedes, it.id);
      flat.push({
        ...it,
        entryId: e.id || '',
        revision: e.revision ?? 1,
        at: e.at || '',
        actorUid: e.actorUid || '',
        actorLabel: e.actorLabel || ''
      });
    }
  }

  const allItems = flat.map(it => {
    const replacer = replacedBy.get(it.id) || '';
    const effectiveStatus = replacer ? 'reemplazado' : (it.status || 'vigente');
    return {
      ...it,
      effectiveStatus,
      ...(replacer ? { replacedBy: replacer } : {})
    };
  });

  const activeItems = allItems.filter(it => it.effectiveStatus === 'vigente');
  const byLayer = {};
  for (const it of activeItems) {
    byLayer[it.layer] = (byLayer[it.layer] || 0) + 1;
  }

  return {
    entriesCount: list.length,
    activeItems,
    allItems,
    byLayer
  };
}

export function sanitizeHandoff(raw, { actorUid = '', actorLabel = '', at = '', revision = 1, ticketState = 'pendiente' } = {}) {
  demand(raw && typeof raw === 'object' && !Array.isArray(raw), 'RELEVO_INVALIDO');
  const lastVerifiedStep = cleanStr(raw.lastVerifiedStep, 500);
  const nextAction = cleanStr(raw.nextAction, 500);
  demand(lastVerifiedStep.length >= 1, 'ULTIMO_PASO_REQUERIDO');
  demand(nextAction.length >= 1, 'SIGUIENTE_ACCION_REQUERIDA');

  const resources = Array.isArray(raw.resources)
    ? raw.resources.slice(0, 15).map((r, i) => normalizeHandoffResource(r, i)).filter(Boolean)
    : [];
  const evidenceRefs = Array.isArray(raw.evidenceRefs)
    ? [...new Set(raw.evidenceRefs.slice(0, 12).map(x => cleanStr(x, 120)).filter(Boolean))]
    : [];
  const blockers = Array.isArray(raw.blockers)
    ? raw.blockers.slice(0, 10).map(b => (typeof b === 'string' ? cleanStr(b, 240) : cleanStr(b?.reason, 240))).filter(Boolean)
    : [];

  return {
    schema: 'EDT-RELEVO/1',
    lastVerifiedStep,
    nextAction,
    pieceRef: cleanStr(raw.pieceRef, 180),
    adjustment: cleanStr(raw.adjustment, 500),
    resources,
    evidenceRefs,
    blockers,
    baseVersion: cleanStr(raw.baseVersion, 80),
    revision: Number.isInteger(revision) ? revision : 1,
    ticketState: canonState(ticketState),
    actorUid: cleanStr(actorUid, 128),
    actorLabel: cleanStr(raw.actorLabel || actorLabel, 80),
    at: cleanStr(at, 40) || new Date().toISOString()
  };
}

export function evaluateHandoffReadiness({
  ticket = {},
  handoff = null,
  evidences = [],
  visualLinks = [],
  availableResources = [],
  currentVersion = '',
  expectedRev = null
} = {}) {
  const st = canonState(ticket.state);
  const workflowPhase = st === 'revision' ? 'en_revision' : (st === 'aprobado' ? 'aprobado' : (st === 'bloqueado' ? 'bloqueado' : 'pendiente'));
  const currentRev = Number.isInteger(ticket.rev) ? ticket.rev : 1;
  const revisionChanged = Number.isInteger(expectedRev) && expectedRev !== currentRev;
  const baseVersion = cleanStr(handoff?.baseVersion, 80);
  const actualVersion = cleanStr(currentVersion, 80);
  const versionChanged = Boolean(baseVersion && actualVersion && baseVersion !== actualVersion);

  const missingData = [];
  if (!handoff) {
    missingData.push({ field: 'handoff', reason: 'No hay relevo guardado en EDT para esta tarea.' });
  } else {
    if (!cleanStr(handoff.lastVerifiedStep, 500)) missingData.push({ field: 'handoff.lastVerifiedStep', reason: 'Falta el último paso verificado.' });
    if (!cleanStr(handoff.nextAction, 500)) missingData.push({ field: 'handoff.nextAction', reason: 'Falta la siguiente acción pendiente.' });
    if (!cleanStr(handoff.pieceRef, 180) && !(Array.isArray(visualLinks) && visualLinks.length)) {
      missingData.push({ field: 'pieceRef', reason: 'Falta referencia de pieza o vínculo visual.' });
    }
  }

  const evList = Array.isArray(evidences) ? evidences : [];
  const evIds = new Set(evList.map(e => e?.id).filter(Boolean));
  for (const ref of Array.isArray(handoff?.evidenceRefs) ? handoff.evidenceRefs : []) {
    if (!evIds.has(ref)) {
      missingData.push({ field: 'evidence', ref, reason: 'Evidencia referenciada ausente: ' + ref });
    }
  }

  const avail = new Set((Array.isArray(availableResources) ? availableResources : []).map(x => String(x || '').trim().toLowerCase()).filter(Boolean));
  for (const f of Array.isArray(ticket.files) ? ticket.files : []) avail.add(String(f || '').trim().toLowerCase());

  const requiredRes = new Map();
  for (const r of Array.isArray(handoff?.resources) ? handoff.resources : []) {
    if (r?.required !== false && r?.path) requiredRes.set(r.path.toLowerCase(), r);
  }
  for (const ev of evList) {
    for (const r of Array.isArray(ev?.resources) ? ev.resources : []) {
      if (r?.required !== false && r?.path) requiredRes.set(r.path.toLowerCase(), r);
    }
  }
  for (const [, r] of requiredRes) {
    const ok = avail.has(r.path.toLowerCase()) || avail.has(String(r.name || '').toLowerCase());
    if (!ok) {
      missingData.push({ field: 'resource', path: r.path, name: r.name, reason: 'Recurso local ausente: ' + r.path });
    }
  }

  return {
    reproducible: missingData.length === 0,
    missingData,
    workflowPhase,
    state: st,
    revision: currentRev,
    revisionChanged,
    versionChanged,
    canContinueWork: workflowPhase === 'pendiente' && !(handoff?.blockers?.length > 0),
    needsOwnerReview: workflowPhase === 'en_revision',
    alreadyApproved: workflowPhase === 'aprobado'
  };
}
