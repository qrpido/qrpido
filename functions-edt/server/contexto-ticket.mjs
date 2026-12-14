const CANON = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };
const canon = s => CANON[s] || s || 'pendiente';

export async function readAllCollectionDocs(colRef, pageSize = 250, maxPages = 20) {
  if (typeof colRef.orderBy === 'function') {
    const out = [];
    let last = null;
    for (let page = 0; page < maxPages; page++) {
      let q = colRef.orderBy('__name__').limit(pageSize);
      if (last && typeof q.startAfter === 'function') q = q.startAfter(last);
      const snap = await q.get();
      const docs = snap?.docs || [];
      out.push(...docs);
      if (docs.length < pageSize) break;
      last = docs[docs.length - 1];
    }
    return out;
  }
  const snap = await colRef.limit(500).get();
  return snap?.docs || [];
}

export async function buildBoundedTicketContext(pRef, ticketId, { maxEvents = 12 } = {}) {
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

  const evDocs = await readAllCollectionDocs(pRef.collection('eventos'), 250, 10);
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
      proof: t.proof || ''
    },
    dependencies,
    lastAttempt: {
      delivery: t.lastDelivery || null,
      reopenReason: t.reopenReason || t.reviewFeedback || '',
      blocker: t.blocker || null,
      lastComment: t.lastComment || null
    },
    recentEvents,
    totalTicketEvents: ticketEvents.length
  };
}
