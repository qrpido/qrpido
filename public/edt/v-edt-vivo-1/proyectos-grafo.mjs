const normSt = s => String(s || 'pendiente').toLowerCase().trim();
const idxKey = uid => `edt_proj_index_v1:${String(uid || 'anon')}`;
const lnkKey = uid => `edt_cross_links_v1:${String(uid || 'anon')}`;
export const CROSS_KINDS = ['depende_de', 'entrega_a', 'relacionado'];

export function readProjectIndex(storage, uid) {
  try {
    const obj = JSON.parse(storage?.getItem?.(idxKey(uid)) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch { return {}; }
}

export function upsertProjectIndex(storage, uid, proj, depMap) {
  const pid = proj?.project?.id;
  if (!pid) return readProjectIndex(storage, uid);
  const all = readProjectIndex(storage, uid);
  const active = (proj.tickets || []).filter(t => !t.archived);
  const done = active.filter(t => normSt(t.state) === 'aprobado').length;
  all[pid] = {
    projectId: pid,
    name: String(proj.project.nombre || proj.project.name || pid),
    activity: String(proj.project.activity || ''),
    updatedAt: new Date().toISOString(),
    total: active.length,
    done,
    tickets: active.map(t => {
      const info = depMap?.get?.(t.id);
      return {
        id: t.id,
        title: String(t.title || t.id).slice(0, 140),
        state: normSt(t.state),
        mission: String(t.mission || 'Plan'),
        isAvailable: Boolean(info?.isAvailable),
        isDepBlocked: Boolean(info?.isDepBlocked)
      };
    })
  };
  try { storage?.setItem?.(idxKey(uid), JSON.stringify(all)); } catch {}
  return all;
}

export function readCrossLinks(storage, uid) {
  try {
    const arr = JSON.parse(storage?.getItem?.(lnkKey(uid)) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}

export function addCrossLink(storage, uid, raw = {}) {
  const fromProjectId = String(raw.fromProjectId || '').trim();
  const fromTicketId = String(raw.fromTicketId || '').trim();
  const toProjectId = String(raw.toProjectId || '').trim();
  const toTicketId = String(raw.toTicketId || '').trim();
  const kind = CROSS_KINDS.includes(raw.kind) ? raw.kind : 'depende_de';
  if (!fromProjectId || !fromTicketId || !toProjectId || !toTicketId) return { ok: false, error: 'Datos incompletos para el enlace' };
  if (fromProjectId === toProjectId && fromTicketId === toTicketId) return { ok: false, error: 'No puedes enlazar una tarea consigo misma' };
  const links = readCrossLinks(storage, uid);
  const dup = links.find(l => l.fromProjectId === fromProjectId && l.fromTicketId === fromTicketId && l.toProjectId === toProjectId && l.toTicketId === toTicketId && l.kind === kind);
  if (dup) return { ok: true, idempotent: true, link: dup, links };
  const link = {
    id: 'xl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
    fromProjectId, fromTicketId, toProjectId, toTicketId, kind,
    note: String(raw.note || '').trim().slice(0, 140),
    createdAt: new Date().toISOString()
  };
  const next = [link, ...links];
  try { storage?.setItem?.(lnkKey(uid), JSON.stringify(next)); } catch {}
  return { ok: true, link, links: next };
}

export function removeCrossLink(storage, uid, linkId) {
  const next = readCrossLinks(storage, uid).filter(l => l.id !== linkId);
  try { storage?.setItem?.(lnkKey(uid), JSON.stringify(next)); } catch {}
  return next;
}

function lookupIndexedTicket(index, pid, tid) {
  const p = index[pid];
  const t = p?.tickets?.find(x => x.id === tid) || null;
  return { projectName: p?.name || pid, ticket: t, state: t?.state || 'desconocido', approved: t?.state === 'aprobado' };
}

export function evaluateCrossTicketLinks(storage, uid, projectId, ticketId) {
  const index = readProjectIndex(storage, uid);
  const links = readCrossLinks(storage, uid);
  const outgoing = links.filter(l => l.fromProjectId === projectId && l.fromTicketId === ticketId).map(l => ({
    ...l, target: lookupIndexedTicket(index, l.toProjectId, l.toTicketId)
  }));
  const incoming = links.filter(l => l.toProjectId === projectId && l.toTicketId === ticketId).map(l => ({
    ...l, source: lookupIndexedTicket(index, l.fromProjectId, l.fromTicketId)
  }));
  const unmetCross = outgoing.filter(l => l.kind === 'depende_de' && !l.target.approved);
  return { outgoing, incoming, crossBlocked: unmetCross.length > 0, unmetCross };
}

export function buildGlobalInbox(storage, uid, { maxItems = 12 } = {}) {
  const index = readProjectIndex(storage, uid);
  const items = [];
  for (const p of Object.values(index)) {
    for (const t of (p.tickets || [])) {
      if (t.state === 'aprobado' || t.isDepBlocked || !t.isAvailable) continue;
      const ev = evaluateCrossTicketLinks(storage, uid, p.projectId, t.id);
      if (ev.crossBlocked) continue;
      items.push({
        projectId: p.projectId, projectName: p.name,
        ticketId: t.id, title: t.title, state: t.state, mission: t.mission,
        crossLinksCount: ev.outgoing.length + ev.incoming.length
      });
    }
  }
  return { totalProjects: Object.keys(index).length, totalAvailable: items.length, items: items.slice(0, maxItems) };
}

export function replaceCrossLinks(storage, uid, links = []) {
  const clean = Array.isArray(links) ? links.filter(l => l && l.id && l.fromProjectId && l.fromTicketId && l.toProjectId && l.toTicketId) : [];
  try { storage?.setItem?.(lnkKey(uid), JSON.stringify(clean)); } catch {}
  return clean;
}
