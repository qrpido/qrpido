const CACHE_PREFIX = 'edt_cache_v2:';
const LEGACY_KEYS = ['edt_cache_projects'];
const LEGACY_PROJ_PREFIX = 'edt_cache_proj_';

function cleanId(v, max = 128) {
  const s = typeof v === 'string' ? v.trim() : '';
  return s && /^[A-Za-z0-9._:@-]{1,128}$/.test(s) ? s.slice(0, max) : '';
}

export function cacheKeyForProjects(uid) {
  const u = cleanId(uid);
  return u ? `${CACHE_PREFIX}${u}:projects` : '';
}

export function cacheKeyForProject(uid, projectId) {
  const u = cleanId(uid);
  const p = cleanId(projectId);
  return u && p ? `${CACHE_PREFIX}${u}:proj:${p}` : '';
}

export function saveScopedCache(storage, key, data, { uid = '', projectId = '' } = {}) {
  if (!storage || !key) return false;
  const u = cleanId(uid);
  if (!u) return false;
  const p = projectId ? cleanId(projectId) : '';
  try {
    storage.setItem(key, JSON.stringify({
      v: 2,
      uid: u,
      ...(p ? { projectId: p } : {}),
      savedAt: new Date().toISOString(),
      data
    }));
    return true;
  } catch {
    return false;
  }
}

export function readScopedCache(storage, key, { expectedUid = '', expectedProjectId = '' } = {}) {
  if (!storage || !key) return null;
  const u = cleanId(expectedUid);
  if (!u) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.v !== 2 || parsed.uid !== u) return null;
    if (expectedProjectId && parsed.projectId !== cleanId(expectedProjectId)) return null;
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

export function clearLegacyUnscopedCache(storage) {
  if (!storage) return 0;
  let removed = 0;
  try {
    for (const k of LEGACY_KEYS) {
      if (storage.getItem(k) !== null) { storage.removeItem(k); removed++; }
    }
    const toDrop = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(LEGACY_PROJ_PREFIX)) toDrop.push(k);
    }
    for (const k of toDrop) { storage.removeItem(k); removed++; }
  } catch {}
  return removed;
}

export function clearAccountCache(storage, uid = '') {
  if (!storage) return 0;
  let removed = clearLegacyUnscopedCache(storage);
  const u = cleanId(uid);
  const prefix = u ? `${CACHE_PREFIX}${u}:` : CACHE_PREFIX;
  try {
    const toDrop = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(prefix)) toDrop.push(k);
    }
    for (const k of toDrop) { storage.removeItem(k); removed++; }
  } catch {}
  return removed;
}
