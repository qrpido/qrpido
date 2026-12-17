import { normalizeTicketType, extractMetaCrossRefs, summarizeMetaForAI } from './tipos-ticket.mjs';
import { projectAnalysisState, evaluateHandoffReadiness } from './relevo-analisis.mjs';
const CANON = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };
const canon = s => CANON[s] || s || 'pendiente';

export async function readAllCollectionDocs(colRef, pageSize = 250, maxPages = 20, tx = null) {
  const runGet = q => (tx ? tx.get(q) : q.get());
  if (typeof colRef.orderBy === 'function') {
    const out = [];
    const seen = new Set();
    let last = null;
    for (let page = 0; page < maxPages; page++) {
      let q = colRef.orderBy('__name__').limit(pageSize);
      if (last && typeof q.startAfter === 'function') q = q.startAfter(last);
      const snap = await runGet(q);
      const docs = snap?.docs || [];
      let added = 0;
      for (const d of docs) {
        const key = d?.id ?? `idx_${out.length}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(d);
        added++;
      }
      if (docs.length < pageSize || added === 0 || typeof q.startAfter !== 'function') break;
      last = docs[docs.length - 1];
    }
    return out;
  }
  const snap = await runGet(typeof colRef.limit === 'function' ? colRef.limit(pageSize * maxPages) : colRef);
  return snap?.docs || [];
}

export async function readBoundedEvents(colRef, { ticketId = '', component = '', maxDocs = 250 } = {}) {
  const cap = Math.max(1, Math.min(500, Number(maxDocs) || 250));
  if (typeof colRef?.where === 'function') {
    let q = null;
    if (ticketId) q = colRef.where('ticket', '==', ticketId);
    else if (component) q = colRef.where('component', '==', component);
    const bounded = typeof q?.limit === 'function' ? q.limit(cap) : q;
    if (typeof bounded?.get === 'function') {
      const snap = await bounded.get();
      if (Array.isArray(snap?.docs)) return snap.docs.slice(0, cap);
    }
  }
  const docs = await readAllCollectionDocs(colRef, Math.min(200, cap), 3);
  return docs.slice(0, cap * 3);
}

export async function buildBoundedTicketContext(pRef, ticketId, { maxEvents = 12, availableResources = [], currentVersion = '', expectedRev = null } = {}) {
  const tSnap = await pRef.collection('tickets').doc(ticketId).get();
  if (!tSnap?.exists) return null;
  const t = { ...(tSnap.data() || {}), id: ticketId };

  const depIds = [...new Set((Array.isArray(t.deps) ? t.deps : []).map(d => String(d || '').trim()).filter(d => d && d !== ticketId))];
  const depSnaps = await Promise.all(depIds.map(d => pRef.collection('tickets').doc(d).get()));
  const dependencies = depIds.map((id, i) => {
    const d = depSnaps[i]?.exists ? depSnaps[i].data() : null;
    const state = d ? canon(d.state) : 'inexistente';
    return {
      id,
      exists: !!d,
      title: d?.title || id,
      state,
      approved: state === 'aprobado',
      proof: d?.proof ? String(d.proof).slice(0, 300) : ''
    };
  });

  const evDocs = await readBoundedEvents(pRef.collection('eventos'), { ticketId, maxDocs: Math.max(250, maxEvents * 8) });
  const ticketEvents = evDocs
    .map(d => ({ id: d.id, ...(d.data() || {}) }))
    .filter(e => e.ticket === ticketId)
    .sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')) || String(a.id || '').localeCompare(String(b.id || '')));

  const supersededIds = new Set(ticketEvents.map(e => e.supersedes).filter(Boolean));
  const recentEvents = ticketEvents.slice(-maxEvents).map(e => ({
    id: e.id,
    at: e.at || '',
    component: e.component || 'general',
    revision: e.revision ?? 1,
    actorUid: e.actorUid || '',
    actorLabel: e.actorLabel || '',
    event: e.event || '',
    activeDecision: !supersededIds.has(e.id),
    ...(e.supersedes ? { supersedes: e.supersedes } : {})
  }));

  return {
    ticket: {
      id: t.id,
      title: t.title || t.id,
      goal: t.goal || '',
      mission: t.mission || 'General',
      state: canon(t.state),
      rev: Number.isInteger(t.rev) ? t.rev : 1,
      criteria: Array.isArray(t.criteria) ? t.criteria : [],
      deps: depIds,
      unmetDeps: dependencies.filter(d => !d.approved).map(d => d.id),
      assignedUid: String(t.assigned?.uid || t.assignedUid || ''),
      assignedLabel: String(t.assignedLabel || t.assignedTo || t.responsable || ''),
      files: Array.isArray(t.files) ? t.files : [],
      notes: t.notes || '',
      proof: t.proof || '',
      ...(t.ticketType && t.ticketType !== 'general' ? { ticketType: normalizeTicketType(t.ticketType) } : {}),
      ...(t.meta && typeof t.meta === 'object' && !Array.isArray(t.meta) && Object.keys(t.meta).length ? { meta: t.meta, metaCrossRefs: extractMetaCrossRefs(t.ticketType, t.meta), metaSummary: summarizeMetaForAI(t.ticketType, t.meta, 'es') } : {})
    },
    dependencies,
    lastAttempt: {
      delivery: t.lastDelivery || null,
      reopenReason: t.reopenReason || t.reviewFeedback || '',
      blocker: t.blocker || null,
      lastComment: t.lastComment || null
    },
    recentEvents,
    totalTicketEvents: ticketEvents.length,
    ...(Array.isArray(t.visualLinks) && t.visualLinks.length ? { visualLinks: t.visualLinks.slice(0, 30) } : {}),
    ...(Array.isArray(t.evidences) && t.evidences.length ? {
      evidences: t.evidences.slice(0, 8).map(e => ({
        id: e.id, observed: e.observed, hypothesis: e.hypothesis || '', route: e.route || '',
        view: e.view || '', version: e.version || '', pieceRef: e.pieceRef || '',
        resources: Array.isArray(e.resources) ? e.resources : [], hasCapture: Boolean(e.capture)
      }))
    } : {}),
    handoff: t.handoff || null,
    analysis: projectAnalysisState(Array.isArray(t.analysis) ? t.analysis : []),
    readiness: evaluateHandoffReadiness({
      ticket: t,
      handoff: t.handoff || null,
      evidences: Array.isArray(t.evidences) ? t.evidences : [],
      visualLinks: Array.isArray(t.visualLinks) ? t.visualLinks : [],
      availableResources,
      currentVersion,
      expectedRev
    })
  };
}
