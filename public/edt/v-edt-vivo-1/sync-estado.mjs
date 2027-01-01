// Capa 1 EDT: Estado de revision/sincronizacion (EDT-OPS-01) y ciclo de carga determinista (EDT-OPS-04)
// Modulo puro sin dependencias externas, compatible con navegador y Node.js.

const RECEIPT_PREFIX = 'edt_batch_receipt_v1:';

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function toIsoOrEmpty(val) {
  if (!val) return '';
  if (typeof val === 'number' && Number.isFinite(val)) return new Date(val).toISOString();
  const s = String(val).trim();
  if (!s) return '';
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : s;
}

export function normTicketStateForSync(st) {
  const s = String(st || 'pendiente').trim().toLowerCase();
  if (['aprobado', 'aprobada', 'done', 'approved'].includes(s)) return 'aprobado';
  if (['revision', 'enrevision', 'en_revision', 'review'].includes(s)) return 'revision';
  if (['activo', 'en_progreso', 'in_progress', 'active'].includes(s)) return 'activo';
  if (['bloqueado', 'bloqueada', 'blocked'].includes(s)) return 'bloqueado';
  return 'pendiente';
}

export function computeBoardFingerprint(tickets = []) {
  const list = Array.isArray(tickets) ? tickets : [];
  const rows = list
    .map((t) => {
      const id = String(t?.id || '').trim();
      const rev = Number(t?.revision ?? t?.rev ?? 1) || 1;
      const st = normTicketStateForSync(t?.state);
      const title = String(t?.title || '').trim();
      const deps = Array.isArray(t?.deps) ? t.deps.map((d) => String(d || '').trim()).filter(Boolean).sort().join(',') : '';
      return `${id}|r${rev}|${st}|${title}|${deps}`;
    })
    .sort();
  return {
    hash: fnv1aHex(rows.join('\n')),
    ids: list.map((t) => String(t?.id || '').trim()).filter(Boolean).sort(),
    count: list.length
  };
}

export function deriveBoardRevision(proj) {
  const tickets = Array.isArray(proj?.tickets) ? proj.tickets : [];
  const events = Array.isArray(proj?.events) ? proj.events : [];
  const fp = computeBoardFingerprint(tickets);
  const explicitRev = Number(proj?.project?.revision ?? proj?.revision ?? 0);
  const revSum = tickets.reduce((acc, t) => acc + (Number(t?.revision ?? t?.rev ?? 1) || 1), 0);
  const number = explicitRev > 0 ? explicitRev : (revSum + events.length);
  return {
    number,
    hash: fp.hash,
    label: `r${number} · #${fp.hash.slice(0, 6)}`,
    ticketCount: tickets.length,
    approvedCount: tickets.filter((t) => normTicketStateForSync(t?.state) === 'aprobado').length,
    eventCount: events.length,
    ids: fp.ids
  };
}

export function extractRemoteUpdatedAt(proj, fallbackIso = '') {
  const candidates = [
    proj?.project?.updatedAt,
    proj?.updatedAt,
    proj?.project?.mailbox?.lastSyncAt,
    ...(Array.isArray(proj?.events) ? proj.events.slice(0, 5).map((e) => e?.at) : [])
  ]
    .map(toIsoOrEmpty)
    .filter(Boolean);
  if (!candidates.length) return toIsoOrEmpty(fallbackIso);
  candidates.sort();
  return candidates[candidates.length - 1];
}

export function compareBoardSnapshots(localProj, remoteProj) {
  const lMap = new Map((Array.isArray(localProj?.tickets) ? localProj.tickets : []).map((t) => [String(t?.id || '').trim(), t]));
  const rMap = new Map((Array.isArray(remoteProj?.tickets) ? remoteProj.tickets : []).map((t) => [String(t?.id || '').trim(), t]));
  const onlyLocalIds = [];
  const onlyRemoteIds = [];
  const changedIds = [];
  const inBothIds = [];

  for (const [id, lt] of lMap.entries()) {
    if (!id) continue;
    if (!rMap.has(id)) {
      onlyLocalIds.push(id);
    } else {
      inBothIds.push(id);
      const rt = rMap.get(id);
      const lSig = `${Number(lt?.revision ?? 1)}|${normTicketStateForSync(lt?.state)}|${String(lt?.title || '')}|${String(lt?.goal || '')}`;
      const rSig = `${Number(rt?.revision ?? 1)}|${normTicketStateForSync(rt?.state)}|${String(rt?.title || '')}|${String(rt?.goal || '')}`;
      if (lSig !== rSig) changedIds.push(id);
    }
  }
  for (const id of rMap.keys()) {
    if (id && !lMap.has(id)) onlyRemoteIds.push(id);
  }
  onlyLocalIds.sort();
  onlyRemoteIds.sort();
  changedIds.sort();
  inBothIds.sort();

  const hasDiff = onlyLocalIds.length > 0 || onlyRemoteIds.length > 0 || changedIds.length > 0;
  return {
    localCount: lMap.size,
    remoteCount: rMap.size,
    inBothIds,
    onlyLocalIds,
    onlyRemoteIds,
    changedIds,
    hasDiff
  };
}

export function compareExpectedBatch(proj, expectedIds = []) {
  const want = [...new Set((Array.isArray(expectedIds) ? expectedIds : []).map((x) => String(x || '').trim()).filter(Boolean))];
  if (!want.length) return { expectedCount: 0, presentIds: [], missingIds: [], isNotImported: false };
  const presentSet = new Set((Array.isArray(proj?.tickets) ? proj.tickets : []).map((t) => String(t?.id || '').trim()));
  const presentIds = want.filter((id) => presentSet.has(id));
  const missingIds = want.filter((id) => !presentSet.has(id));
  return {
    expectedCount: want.length,
    presentIds,
    missingIds,
    isNotImported: missingIds.length > 0
  };
}

export function batchReceiptKey(uid, projectId) {
  return `${RECEIPT_PREFIX}${String(uid || 'local').trim()}:${String(projectId || '').trim()}`;
}

export function saveBatchReceipt(storage, uid, projectId, receipt) {
  if (!storage || !projectId || !receipt) return null;
  const clean = {
    operationId: String(receipt.operationId || ''),
    projectId: String(projectId),
    at: toIsoOrEmpty(receipt.at) || new Date().toISOString(),
    mode: String(receipt.mode || 'skip'),
    total: Number(receipt.total || 0),
    created: Number(receipt.created || 0),
    updated: Number(receipt.updated || 0),
    skipped: Number(receipt.skipped || 0),
    errors: Array.isArray(receipt.errors) ? receipt.errors.map(String) : [],
    ids: Array.isArray(receipt.ids) ? receipt.ids.map(String) : [],
    boardRevisionBefore: String(receipt.boardRevisionBefore || ''),
    boardRevisionAfter: String(receipt.boardRevisionAfter || '')
  };
  try {
    storage.setItem(batchReceiptKey(uid, projectId), JSON.stringify(clean));
  } catch {
    // Cuota llena: devolver el recibo en memoria sin romper flujo
  }
  return clean;
}

export function readLastBatchReceipt(storage, uid, projectId) {
  if (!storage || !projectId) return null;
  try {
    const raw = storage.getItem(batchReceiptKey(uid, projectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.projectId !== String(projectId)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function mergeRemotePreservingDrafts({ localProj, remoteProj, offlineQueue = [], applyOps = null }) {
  const queue = Array.isArray(offlineQueue) ? offlineQueue : [];
  const diff = compareBoardSnapshots(localProj, remoteProj);
  const touchedByQueue = new Set(
    queue
      .map((op) => String(op?.ticketId || op?.ticket?.id || '').trim())
      .filter(Boolean)
  );
  const remoteChangedSet = new Set([...diff.changedIds, ...diff.onlyRemoteIds]);
  const conflicts = [...touchedByQueue].filter((id) => remoteChangedSet.has(id)).sort();
  const mergedProject = (queue.length && typeof applyOps === 'function')
    ? applyOps(remoteProj, queue)
    : remoteProj;
  return {
    mergedProject,
    preservedOpsCount: queue.length,
    conflicts,
    diff
  };
}

export function buildSyncSnapshot({
  proj = null,
  source = 'remote',
  account = 'Local',
  localUpdatedAt = '',
  remoteUpdatedAt = '',
  offlineQueue = [],
  lastBatchReceipt = null,
  pendingRemote = null,
  syncError = '',
  expectedIds = []
} = {}) {
  const rev = deriveBoardRevision(proj);
  const queueCount = Array.isArray(offlineQueue) ? offlineQueue.length : 0;
  const remoteDiff = pendingRemote ? compareBoardSnapshots(proj, pendingRemote) : null;
  const batchCheck = compareExpectedBatch(proj, expectedIds);
  const normSource = ['remote', 'cache_offline', 'local_store'].includes(source) ? source : 'remote';

  let status = 'sincronizado';
  if (syncError) status = 'error_sync';
  else if (remoteDiff && remoteDiff.hasDiff) status = 'remoto_mas_reciente';
  else if (batchCheck.isNotImported) status = 'sin_importar';
  else if (queueCount > 0 || normSource === 'cache_offline') status = 'pendiente_local';

  return {
    projectId: String(proj?.project?.id || ''),
    account: String(account || 'Local'),
    source: normSource,
    status,
    revision: rev,
    localUpdatedAt: toIsoOrEmpty(localUpdatedAt),
    remoteUpdatedAt: toIsoOrEmpty(remoteUpdatedAt || extractRemoteUpdatedAt(proj)),
    pendingOfflineCount: queueCount,
    lastBatchReceipt: lastBatchReceipt || null,
    remoteDiff,
    batchCheck,
    syncError: String(syncError || '')
  };
}

export function createOpLifecycle({ onChange = null } = {}) {
  let seq = 0;
  let active = null; // { token, kind, label, startedAt, idempotencyKey }
  let lastError = null; // { kind, message, at, retryable, idempotencyKey, retryPayload }
  const inFlightKeys = new Map(); // `${kind}:${idempotencyKey}` -> token

  const emit = () => {
    if (typeof onChange === 'function') onChange(getState());
  };

  function getState() {
    return {
      status: active ? 'loading' : (lastError ? 'error' : 'idle'),
      active: active ? { ...active } : null,
      error: lastError ? { ...lastError } : null
    };
  }

  function begin(kind, label = '', { idempotencyKey = '', blockDuplicate = false } = {}) {
    const k = String(kind || 'op');
    const idem = String(idempotencyKey || '');
    const lockKey = idem ? `${k}:${idem}` : '';
    if (blockDuplicate && lockKey && inFlightKeys.has(lockKey)) {
      return { duplicate: true, token: inFlightKeys.get(lockKey), idempotencyKey: idem };
    }
    seq += 1;
    const token = seq;
    if (lockKey) inFlightKeys.set(lockKey, token);
    active = { token, kind: k, label: String(label || ''), startedAt: new Date().toISOString(), idempotencyKey: idem, lockKey };
    lastError = null;
    emit();
    return { duplicate: false, token, idempotencyKey: idem };
  }

  function isCurrent(token) {
    return Boolean(active && active.token === token);
  }

  function releaseLock(token) {
    for (const [lk, tk] of inFlightKeys.entries()) {
      if (tk === token) inFlightKeys.delete(lk);
    }
  }

  function succeed(token) {
    releaseLock(token);
    const current = Boolean(active && active.token === token);
    if (current) {
      active = null;
      lastError = null;
      emit();
    }
    return current;
  }

  function fail(token, err, { retryable = true, retryPayload = null } = {}) {
    releaseLock(token);
    const current = Boolean(active && active.token === token);
    if (!current) return false;
    const prev = active;
    active = null;
    lastError = {
      kind: prev.kind,
      message: typeof err === 'string' ? err : String(err?.message || 'Error de operación'),
      at: new Date().toISOString(),
      retryable: Boolean(retryable),
      idempotencyKey: prev.idempotencyKey || '',
      retryPayload
    };
    emit();
    return true;
  }

  function getRetrySpec() {
    if (!lastError || !lastError.retryable) return null;
    return {
      kind: lastError.kind,
      idempotencyKey: lastError.idempotencyKey,
      retryPayload: lastError.retryPayload
    };
  }

  function dismissError() {
    if (!lastError) return;
    lastError = null;
    emit();
  }

  return { begin, isCurrent, succeed, fail, getRetrySpec, dismissError, getState };
}
