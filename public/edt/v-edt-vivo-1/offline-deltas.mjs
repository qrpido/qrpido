const Q_PREFIX = 'edt_queue_v1:';
const UTF8 = new TextEncoder();
const cleanId = (v, max = 128) => {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && /^[A-Za-z0-9._:@-]{1,128}$/.test(s) ? s.slice(0, max) : '';
};

export function canonJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(canonJson).join(',') + ']';
  const ks = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return '{' + ks.map(k => JSON.stringify(k) + ':' + canonJson(v[k])).join(',') + '}';
}

export async function sha256Hex(text) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WEB_CRYPTO_NO_DISPONIBLE');
  const buf = await subtle.digest('SHA-256', UTF8.encode(String(text)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export function normalizeAssignees(raw) {
  const list = Array.isArray(raw) ? raw : (typeof raw === 'string' ? raw.split(',') : []);
  const seen = new Set(), out = [];
  for (const item of list) {
    const label = typeof item === 'string' ? item.trim() : String(item?.label || item?.name || item?.id || '').trim();
    const id = typeof item === 'object' && item?.id ? String(item.id).trim().slice(0, 80) : label.toLowerCase().slice(0, 80);
    if (!label || !id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: label.slice(0, 80), ...(item?.role ? { role: String(item.role).slice(0, 32) } : {}) });
    if (out.length >= 12) break;
  }
  return out;
}

export function queueKeyForProject(uid, projectId) {
  const u = cleanId(uid), p = cleanId(projectId);
  return u && p ? `${Q_PREFIX}${u}:${p}` : '';
}

export function readOfflineQueue(storage, uid, projectId) {
  const k = queueKeyForProject(uid, projectId);
  if (!storage || !k) return [];
  try {
    const raw = JSON.parse(storage.getItem(k) || 'null');
    return Array.isArray(raw?.ops) ? raw.ops : [];
  } catch { return []; }
}

export function writeOfflineQueue(storage, uid, projectId, ops) {
  const k = queueKeyForProject(uid, projectId);
  if (!storage || !k) return false;
  try {
    if (!ops.length) { storage.removeItem(k); return true; }
    storage.setItem(k, JSON.stringify({ v: 1, uid: cleanId(uid), projectId: cleanId(projectId), updatedAt: new Date().toISOString(), ops: ops.slice(-200) }));
    return true;
  } catch { return false; }
}

export function enqueueOfflineOp(storage, uid, projectId, op) {
  const cur = readOfflineQueue(storage, uid, projectId);
  const id = op.opId || (typeof crypto?.randomUUID === 'function' ? 'op_' + crypto.randomUUID().slice(0, 12) : 'op_' + Date.now().toString(36));
  if (op.opId && cur.some(x => x.opId === id)) return cur;
  const next = [...cur, { ...op, opId: id, at: op.at || new Date().toISOString() }];
  writeOfflineQueue(storage, uid, projectId, next);
  return next;
}

export function removeOfflineOps(storage, uid, projectId, opIds) {
  const drop = new Set(Array.isArray(opIds) ? opIds : []);
  const next = readOfflineQueue(storage, uid, projectId).filter(o => !drop.has(o.opId));
  writeOfflineQueue(storage, uid, projectId, next);
  return next;
}

function applyTicketPatch(t, patch, at, author) {
  const next = { ...t };
  for (const k of ['title', 'goal', 'mission', 'state', 'notes', 'proof', 'ticketType', 'meta', 'criteria', 'deps', 'files']) {
    if (patch[k] !== undefined) next[k] = structuredClone(patch[k]);
  }
  if (patch.assignees !== undefined) {
    const inc = normalizeAssignees(patch.assignees);
    const list = patch.replaceAssignees ? inc : normalizeAssignees([...(t.assignees || []), ...inc]);
    next.assignees = list;
    next.asignado = list.length > 0;
    next.responsable = list.map(x => x.label).join(', ');
  }
  next.revision = (Number.isInteger(next.revision) ? next.revision : (Number.isInteger(next.rev) ? next.rev : 1)) + 1;
  next.rev = next.revision;
  next._offlineDirty = true;
  const ev = patch.comment ? { ticketId: next.id, actorLabel: author || 'Local (offline)', event: String(patch.comment).slice(0, 400), at } : null;
  return { ticket: next, ev };
}

export function applyOpsToProject(projectData, ops = []) {
  if (!projectData || typeof projectData !== 'object') return projectData;
  const out = structuredClone(projectData);
  out.tickets = Array.isArray(out.tickets) ? out.tickets : [];
  out.events = Array.isArray(out.events) ? out.events : [];
  const seenOps = new Set(Array.isArray(out._appliedOpIds) ? out._appliedOpIds : []);
  for (const op of Array.isArray(ops) ? ops : []) {
    if (op?.opId && seenOps.has(op.opId)) continue;
    if (op.kind === 'create_ticket' && op.ticket?.id) {
      if (!out.tickets.some(x => x.id === op.ticket.id)) {
        const assignees = normalizeAssignees(op.ticket.assignees);
        out.tickets.push({
          state: 'pendiente', mission: 'General', criteria: ['Verificar resultado con el propietario.'],
          deps: [], files: [], pieces: [], changes: [], receipts: [], notes: '', proof: '', revision: 1, rev: 1,
          ...structuredClone(op.ticket),
          ...(assignees.length ? { assignees, asignado: true, responsable: assignees.map(x => x.label).join(', ') } : {}),
          _offlineDirty: true
        });
        out.events.unshift({ ticketId: op.ticket.id, actorLabel: op.author || 'Local (offline)', event: 'Ticket creado (offline): ' + (op.ticket.title || op.ticket.id), at: op.at });
        if (op.opId) seenOps.add(op.opId);
      }
    } else if ((op.kind === 'update_ticket' || op.kind === 'assign_ticket') && op.ticketId) {
      const idx = out.tickets.findIndex(x => x.id === op.ticketId);
      if (idx >= 0) {
        const { ticket, ev } = applyTicketPatch(out.tickets[idx], op.patch || {}, op.at, op.author);
        out.tickets[idx] = ticket;
        if (ev) out.events.unshift(ev);
        if (op.opId) seenOps.add(op.opId);
      }
    }
  }
  if (seenOps.size) out._appliedOpIds = [...seenOps].slice(-300);
  return out;
}

export async function buildDeltaPacket({ projectId, author = 'Propietario', deviceId = 'local', ops = [] } = {}) {
  if (!cleanId(projectId)) throw new Error('PROYECTO_INVALIDO');
  if (!Array.isArray(ops) || !ops.length) throw new Error('DELTA_VACIO');
  const body = {
    protocol: 'EDT-DELTA/1',
    packetId: typeof crypto?.randomUUID === 'function' ? 'pkt_' + crypto.randomUUID().slice(0, 12) : 'pkt_' + Date.now().toString(36),
    projectId: cleanId(projectId),
    author: String(author || 'Propietario').slice(0, 80),
    deviceId: cleanId(deviceId, 64) || 'local',
    createdAt: new Date().toISOString(),
    opsCount: ops.length,
    ops: ops.slice(0, 200)
  };
  return { ...body, sha256: await sha256Hex(canonJson(body)) };
}

export async function verifyDeltaPacket(packet) {
  if (!packet || typeof packet !== 'object' || packet.protocol !== 'EDT-DELTA/1') return { ok: false, error: 'PROTOCOLO_DELTA_INVALIDO' };
  if (!cleanId(packet.projectId) || !Array.isArray(packet.ops) || !packet.ops.length) return { ok: false, error: 'DELTA_INCOMPLETO' };
  if (typeof packet.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(packet.sha256)) return { ok: false, error: 'FIRMA_SHA256_INVALIDA' };
  const { sha256, ...body } = packet;
  const expected = await sha256Hex(canonJson(body));
  return expected === sha256 ? { ok: true, packetId: packet.packetId, projectId: packet.projectId, opsCount: packet.ops.length } : { ok: false, error: 'HASH_NO_COINCIDE' };
}

export async function reconcileDeltaPacket(projectData, packet) {
  const check = await verifyDeltaPacket(packet);
  if (!check.ok) return { ok: false, error: check.error };
  const pid = projectData?.project?.id || projectData?.project?.spaceId || '';
  if (pid && pid !== packet.projectId && projectData?.project?.spaceId !== packet.projectId) {
    return { ok: false, error: 'PROYECTO_NO_COINCIDE' };
  }
  const out = structuredClone(projectData);
  out.tickets = Array.isArray(out.tickets) ? out.tickets : [];
  out.events = Array.isArray(out.events) ? out.events : [];
  const appliedSet = new Set(Array.isArray(out._appliedOpIds) ? out._appliedOpIds : []);
  const applied = [], appliedOps = [], skipped = [], conflicts = [];
  const markOp = (op, qOp) => { applied.push(op.opId); if (op.opId) appliedSet.add(op.opId); appliedOps.push(qOp); };
  for (const op of packet.ops) {
    if (op.opId && appliedSet.has(op.opId)) { skipped.push({ opId: op.opId, ticketId: op.ticketId || op.ticket?.id || '', reason: 'YA_APLICADA' }); continue; }
    if (op.kind === 'create_ticket' && op.ticket?.id) {
      if (out.tickets.some(t => t.id === op.ticket.id)) { skipped.push({ opId: op.opId, ticketId: op.ticket.id, reason: 'YA_EXISTE' }); continue; }
      const merged = applyOpsToProject(out, [op]);
      out.tickets = merged.tickets; out.events = merged.events;
      markOp(op, op);
    } else if ((op.kind === 'update_ticket' || op.kind === 'assign_ticket') && op.ticketId) {
      const idx = out.tickets.findIndex(t => t.id === op.ticketId);
      if (idx < 0) { skipped.push({ opId: op.opId, ticketId: op.ticketId, reason: 'NO_EXISTE' }); continue; }
      const cur = out.tickets[idx];
      const curRev = Number.isInteger(cur.revision) ? cur.revision : (Number.isInteger(cur.rev) ? cur.rev : 1);
      const safePatch = {};
      for (const [k, v] of Object.entries(op.patch || {})) {
        if (k === 'assignees') {
          safePatch.assignees = normalizeAssignees([...(cur.assignees || []), ...normalizeAssignees(v)]);
          continue;
        }
        const same = canonJson(cur[k]) === canonJson(v);
        if (same) continue;
        if (Number.isInteger(op.baseRev) && curRev > op.baseRev && cur[k] !== undefined && cur[k] !== '') {
          conflicts.push({ opId: op.opId, ticketId: cur.id, field: k, localValue: cur[k], incomingValue: v, author: op.author || packet.author });
        } else {
          safePatch[k] = v;
        }
      }
      if (Object.keys(safePatch).length) {
        const { ticket, ev } = applyTicketPatch(cur, safePatch, op.at || packet.createdAt, op.author || packet.author);
        out.tickets[idx] = ticket;
        if (ev) out.events.unshift(ev);
        markOp(op, { ...op, patch: safePatch });
      } else {
        skipped.push({ opId: op.opId, ticketId: cur.id, reason: conflicts.length ? 'CONFLICTO' : 'SIN_CAMBIOS' });
      }
    }
  }
  out._appliedOpIds = [...appliedSet].slice(-300);
  return { ok: true, packetId: packet.packetId, project: out, applied, appliedOps, skipped, conflicts };
}
