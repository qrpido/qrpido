export const ORIGENES_VALIDOS = ['servidor', 'offline_usuario', 'lote_json', 'drive_buzon', 'agente', 'p2p'];
const MAX_LEDGER = 80;

export function originLedgerKey(uid, projectId) {
  return `edt_origin_ledger_v1:${String(uid || 'anon')}:${String(projectId || 'global')}`;
}
export function normalizeOrigin(raw) {
  const k = String(raw || '').trim().toLowerCase();
  return ORIGENES_VALIDOS.includes(k) ? k : 'servidor';
}
export function originLabel(source, lang = 'es') {
  const k = normalizeOrigin(source);
  const m = lang === 'en'
    ? { servidor: 'Server (Truth)', offline_usuario: 'User Offline', lote_json: 'JSON Batch', drive_buzon: 'Drive Mailbox', agente: 'AI Agent', p2p: 'P2P / Local' }
    : { servidor: 'Servidor (Verdad)', offline_usuario: 'Offline usuario', lote_json: 'Lote JSON', drive_buzon: 'Buzón Drive', agente: 'Agente IA', p2p: 'P2P / Local' };
  return m[k] || k;
}
export function readOriginLedger(storage, uid, projectId) {
  try {
    const arr = JSON.parse(storage?.getItem?.(originLedgerKey(uid, projectId)) || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
export function recordOriginEntry(storage, uid, projectId, entry = {}) {
  const prev = readOriginLedger(storage, uid, projectId);
  const source = normalizeOrigin(entry.source);
  const row = {
    id: String(entry.id || ('org-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6))),
    at: String(entry.at || new Date().toISOString()),
    source, action: String(entry.action || 'update'),
    ticketId: String(entry.ticketId || ''), actor: String(entry.actor || 'Usuario'),
    summary: String(entry.summary || '').slice(0, 180), revision: String(entry.revision || ''),
    syncedToServer: source === 'servidor' ? true : Boolean(entry.syncedToServer)
  };
  const next = [row, ...prev].slice(0, MAX_LEDGER);
  try { storage?.setItem?.(originLedgerKey(uid, projectId), JSON.stringify(next)); } catch {}
  return next;
}
export function markOriginEntriesSynced(storage, uid, projectId, { revision = '', actor = 'Servidor' } = {}) {
  const prev = readOriginLedger(storage, uid, projectId);
  const updated = prev.map(r => r.syncedToServer ? r : { ...r, syncedToServer: true, syncedAt: new Date().toISOString() });
  try { storage?.setItem?.(originLedgerKey(uid, projectId), JSON.stringify(updated)); } catch {}
  return recordOriginEntry(storage, uid, projectId, {
    source: 'servidor', action: 'reconcile_server', actor, revision,
    summary: 'Cambios offline consolidados en el servidor', syncedToServer: true
  });
}
export function summarizeTruthState({ localMode = false, online = true, pendingOps = [], hasRemoteDiff = false, ledger = [] } = {}) {
  const pendingCount = Array.isArray(pendingOps) ? pendingOps.length : 0;
  const bySource = {};
  for (const r of (ledger || [])) bySource[r.source] = (bySource[r.source] || 0) + 1;
  const lastServer = (ledger || []).find(r => r.source === 'servidor' || r.syncedToServer) || null;
  let state = 'server_synced';
  if (localMode) state = 'local_sovereign';
  else if (pendingCount > 0 && hasRemoteDiff) state = 'divergent';
  else if (pendingCount > 0) state = 'offline_pending';
  else if (hasRemoteDiff) state = 'server_newer';
  else if (!online) state = 'offline_readonly';
  return {
    authority: localMode ? 'boveda_local_usuario' : 'servidor',
    state, pendingCount, hasRemoteDiff: Boolean(hasRemoteDiff),
    lastServerAt: lastServer?.at || '', lastUpdate: (ledger || [])[0] || null, bySource
  };
}
