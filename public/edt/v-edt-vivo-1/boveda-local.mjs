// Bóveda soberana 100% offline: IndexedDB transaccional + bloqueo local PBKDF2 (PIN 4-8 o Patrón 3x3).
// Cero red, cero dependencias externas, cero secretos en texto plano.

const DB_NAME = 'katu_edt_sovereign_v1';
const DB_VERSION = 1;
const STORE_KV = 'kv';
const DEFAULT_ITER = 100000;

const enc = new TextEncoder();
const toHex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const fromHex = hex => {
  const clean = String(hex || '').trim();
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(clean)) return new Uint8Array(0);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
};

export function validatePin(pin) {
  return typeof pin === 'string' && /^\d{4,8}$/.test(pin.trim());
}

export function validatePattern(points) {
  if (!Array.isArray(points) || points.length < 4 || points.length > 9) return false;
  const seen = new Set();
  for (const p of points) {
    if (!Number.isSafeInteger(p) || p < 0 || p > 8 || seen.has(p)) return false;
    seen.add(p);
  }
  return true;
}

export function normalizeLockSecret(kind, raw) {
  if (kind === 'pin') {
    const clean = String(raw ?? '').trim();
    if (!validatePin(clean)) throw new Error('PIN_INVALIDO');
    return 'pin:' + clean;
  }
  if (kind === 'pattern') {
    const pts = Array.isArray(raw)
      ? raw.map(Number)
      : String(raw ?? '').split(/[,-\s]+/).filter(Boolean).map(Number);
    if (!validatePattern(pts)) throw new Error('PATRON_INVALIDO');
    return 'pattern:' + pts.join('-');
  }
  throw new Error('TIPO_CANDADO_INVALIDO');
}

export function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || !a.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function deriveSecretHash(normalizedSecret, saltHex, iterations = DEFAULT_ITER) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WEBCRYPTO_NO_DISPONIBLE');
  const keyMat = await subtle.importKey('raw', enc.encode(normalizedSecret), 'PBKDF2', false, ['deriveBits']);
  const bits = await subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' },
    keyMat,
    256
  );
  return toHex(bits);
}

function randomSaltHex() {
  const buf = new Uint8Array(16);
  globalThis.crypto.getRandomValues(buf);
  return toHex(buf);
}

function openIdb(idb, dbName) {
  return new Promise((resolve, reject) => {
    const req = idb.open(dbName, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IDB_ERROR'));
  });
}

function createKvDriver({ idb = globalThis.indexedDB, fallbackStorage = null, dbName = DB_NAME } = {}) {
  const mem = new Map();
  let dbPromise = null;
  const getDb = () => {
    if (!idb || typeof idb.open !== 'function') return null;
    if (!dbPromise) dbPromise = openIdb(idb, dbName).catch(() => null);
    return dbPromise;
  };
  const prefix = dbName + ':';

  return {
    async get(key) {
      const db = await getDb();
      if (db) {
        return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_KV, 'readonly');
          const req = tx.objectStore(STORE_KV).get(key);
          req.onsuccess = () => resolve(req.result === undefined ? null : structuredClone(req.result));
          req.onerror = () => reject(req.error || new Error('IDB_READ'));
        });
      }
      if (fallbackStorage) {
        try {
          const raw = fallbackStorage.getItem(prefix + key);
          return raw ? JSON.parse(raw) : null;
        } catch { return null; }
      }
      return mem.has(key) ? structuredClone(mem.get(key)) : null;
    },
    async set(key, value) {
      const copy = structuredClone(value);
      const db = await getDb();
      if (db) {
        return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_KV, 'readwrite');
          tx.objectStore(STORE_KV).put(copy, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error || new Error('IDB_WRITE'));
        });
      }
      if (fallbackStorage) {
        fallbackStorage.setItem(prefix + key, JSON.stringify(copy));
        return true;
      }
      mem.set(key, copy);
      return true;
    },
    async del(key) {
      const db = await getDb();
      if (db) {
        return new Promise((resolve, reject) => {
          const tx = db.transaction(STORE_KV, 'readwrite');
          tx.objectStore(STORE_KV).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error || new Error('IDB_DEL'));
        });
      }
      if (fallbackStorage) {
        fallbackStorage.removeItem(prefix + key);
        return true;
      }
      mem.delete(key);
      return true;
    }
  };
}

function localMailbox(folderName = 'Local_Offline') {
  return {
    provider: 'local',
    mode: 'local',
    writer: 'local',
    localOnly: true,
    offlineOnly: true,
    folderName,
    autoSync: false,
    cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 },
    dirty: false,
    lastSyncAt: null
  };
}

function makeLocalId(prefix = 'loc') {
  const tail = typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  return `${prefix}-${tail}`;
}

export function createLocalStore({ idb = globalThis.indexedDB, fallbackStorage = null, dbName = DB_NAME, iterations = DEFAULT_ITER } = {}) {
  const kv = createKvDriver({ idb, fallbackStorage, dbName });

  async function getProfile() {
    return (await kv.get('profile')) || {
      uid: 'local-sovereign',
      alias: 'Usuario Local',
      mode: 'local',
      createdAt: null,
      lock: null
    };
  }

  async function saveProfile(patch = {}) {
    const cur = await getProfile();
    const next = {
      ...cur,
      ...(typeof patch.alias === 'string' && patch.alias.trim() ? { alias: patch.alias.trim().slice(0, 60) } : {}),
      ...(patch.createdAt ? { createdAt: patch.createdAt } : cur.createdAt ? {} : { createdAt: new Date().toISOString() })
    };
    await kv.set('profile', next);
    return next;
  }

  async function setLock({ kind, secret, alias } = {}) {
    const norm = normalizeLockSecret(kind, secret);
    const salt = randomSaltHex();
    const hash = await deriveSecretHash(norm, salt, iterations);
    const cur = await getProfile();
    const next = {
      ...cur,
      ...(typeof alias === 'string' && alias.trim() ? { alias: alias.trim().slice(0, 60) } : {}),
      createdAt: cur.createdAt || new Date().toISOString(),
      lock: {
        kind,
        salt,
        hash,
        iterations,
        fails: 0,
        lockedUntil: 0,
        updatedAt: new Date().toISOString()
      }
    };
    await kv.set('profile', next);
    return { ok: true, kind, alias: next.alias };
  }

  async function clearLock() {
    const cur = await getProfile();
    await kv.set('profile', { ...cur, lock: null });
    return { ok: true };
  }

  async function verifyLock(rawSecret, nowMs = Date.now()) {
    const cur = await getProfile();
    const lk = cur.lock;
    if (!lk || !lk.hash || !lk.salt) return { ok: true, unlocked: true, noLock: true };
    if (Number(lk.lockedUntil || 0) > nowMs) {
      return { ok: false, error: 'BLOQUEADO_TEMPORAL', retryAfterMs: lk.lockedUntil - nowMs };
    }
    let norm = '';
    try {
      norm = normalizeLockSecret(lk.kind, rawSecret);
    } catch {
      return await recordFail(cur, nowMs);
    }
    const candidate = await deriveSecretHash(norm, lk.salt, lk.iterations || DEFAULT_ITER);
    if (timingSafeHexEqual(candidate, lk.hash)) {
      if (lk.fails || lk.lockedUntil) {
        await kv.set('profile', { ...cur, lock: { ...lk, fails: 0, lockedUntil: 0 } });
      }
      return { ok: true, unlocked: true };
    }
    return await recordFail(cur, nowMs);
  }

  async function recordFail(cur, nowMs) {
    const fails = Number(cur.lock?.fails || 0) + 1;
    const cooldownMs = fails >= 8 ? 120000 : fails >= 5 ? 30000 : 0;
    const lockedUntil = cooldownMs ? nowMs + cooldownMs : 0;
    await kv.set('profile', { ...cur, lock: { ...cur.lock, fails, lockedUntil } });
    return {
      ok: false,
      error: cooldownMs ? 'BLOQUEADO_TEMPORAL' : 'CLAVE_INCORRECTA',
      fails,
      ...(cooldownMs ? { retryAfterMs: cooldownMs } : { remainingAttempts: Math.max(0, 5 - fails) })
    };
  }

  async function readIndex() {
    const idx = await kv.get('projects_index');
    return Array.isArray(idx) ? idx : [];
  }

  async function listProjects() {
    return readIndex();
  }

  async function getProject(projectId) {
    if (!projectId) return null;
    return kv.get('proj:' + projectId);
  }

  async function saveProject(bundle) {
    if (!bundle?.project?.id) throw new Error('PROYECTO_INVALIDO');
    const id = String(bundle.project.id);
    const now = new Date().toISOString();
    const clean = {
      ...bundle,
      project: {
        ...bundle.project,
        id,
        spaceId: bundle.project.spaceId || id,
        mailbox: bundle.project.mailbox || localMailbox(),
        updatedAt: now
      },
      tickets: Array.isArray(bundle.tickets) ? bundle.tickets : [],
      events: Array.isArray(bundle.events) ? bundle.events : [],
      changes12h: bundle.changes12h || {}
    };
    await kv.set('proj:' + id, clean);
    const idx = await readIndex();
    const entry = { id, nombre: clean.project.name || id, updatedAt: now, localOnly: true };
    const nextIdx = [entry, ...idx.filter(p => p.id !== id)];
    await kv.set('projects_index', nextIdx);
    return clean;
  }

  async function createProject({ activity = 'Otro', goal = '', success = '', name = '' } = {}) {
    const cleanGoal = String(goal || '').trim();
    if (!cleanGoal) throw new Error('OBJETIVO_REQUERIDO');
    const id = makeLocalId('loc');
    const projName = String(name || '').trim() || cleanGoal.split('\n')[0].slice(0, 48);
    const fullGoal = `Actividad: ${activity}\nObjetivo: ${cleanGoal}\nResultado verificable: ${String(success || '').trim() || 'por acordar con el propietario.'}`;
    const now = new Date().toISOString();
    const bundle = {
      project: {
        id,
        spaceId: id,
        name: projName,
        goal: fullGoal,
        mailbox: localMailbox()
      },
      tickets: [
        {
          id: 'diagnostico',
          title: 'Aclarar alcance y primer paso',
          goal: fullGoal,
          mission: 'Inicio',
          state: 'pendiente',
          revision: 1,
          criteria: ['Acordar con el propietario cómo verificar el resultado.'],
          checks: [false],
          deps: []
        }
      ],
      events: [
        { at: now, actorLabel: (await getProfile()).alias || 'Local', ticketId: 'diagnostico', event: 'Proyecto creado en modo 100% local' }
      ],
      changes12h: {}
    };
    await saveProject(bundle);
    return { ok: true, projectId: id, bundle };
  }

  async function importPlan(plan) {
    if (!plan || plan.protocol !== 'EDT/1' || !Array.isArray(plan.tickets) || !plan.tickets.length) {
      throw new Error('PLAN_INVALIDO');
    }
    const id = String(plan.projectId || '').trim() || makeLocalId('loc');
    const now = new Date().toISOString();
    const tickets = plan.tickets.map((t, i) => ({
      id: String(t.id || `T-${i + 1}`).trim(),
      title: String(t.title || t.id || `Tarea ${i + 1}`).trim(),
      goal: String(t.goal || ''),
      mission: String(t.mission || 'General'),
      state: String(t.state || 'pendiente'),
      revision: Number(t.revision || t.rev || 1),
      criteria: Array.isArray(t.criteria) ? t.criteria.map(String) : [],
      checks: Array.isArray(t.checks) ? t.checks.map(Boolean) : [],
      deps: Array.isArray(t.deps) ? t.deps.map(String) : [],
      ...(t.ticketType ? { ticketType: t.ticketType } : {}),
      ...(t.meta && typeof t.meta === 'object' ? { meta: t.meta } : {}),
      ...(Array.isArray(t.assignees) ? { assignees: t.assignees } : {}),
      ...(t.notes ? { notes: String(t.notes) } : {}),
      ...(t.proof ? { proof: String(t.proof) } : {})
    }));
    const bundle = {
      project: {
        id,
        spaceId: id,
        name: String(plan.name || id),
        goal: String(plan.goal || ''),
        mailbox: localMailbox()
      },
      tickets,
      events: [
        { at: now, actorLabel: (await getProfile()).alias || 'Local', event: `Plan EDT/1 importado en local (${tickets.length} tareas)` }
      ],
      changes12h: {}
    };
    await saveProject(bundle);
    return { ok: true, projectId: id, count: tickets.length, bundle };
  }

  async function exportPlan(projectId) {
    const b = await getProject(projectId);
    if (!b) throw new Error('NO_ENCONTRADO');
    return {
      protocol: 'EDT/1',
      type: 'plan',
      projectId: b.project.id,
      name: b.project.name || b.project.id,
      goal: b.project.goal || '',
      exportedAt: new Date().toISOString(),
      tickets: b.tickets || []
    };
  }

  async function deleteProject(projectId) {
    await kv.del('proj:' + projectId);
    const idx = await readIndex();
    await kv.set('projects_index', idx.filter(p => p.id !== projectId));
    return { ok: true };
  }

  return {
    getProfile,
    saveProfile,
    setLock,
    clearLock,
    verifyLock,
    listProjects,
    getProject,
    saveProject,
    createProject,
    importPlan,
    exportPlan,
    deleteProject
  };
}
