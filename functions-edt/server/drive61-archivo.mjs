import { createHash } from 'node:crypto';
import { carpeta61 } from './drive61-folder.mjs';
import { escritor61 } from './drive61-escritor.mjs';

const API_FILES = 'https://www.googleapis.com/drive/v3/files';
const API_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const ID_RE = /^[A-Za-z0-9_-]{1,200}$/;
const hash = s => createHash('sha256').update(String(s), 'utf8').digest('hex');
const check = (ok, err) => { if (!ok) throw Error(err); };
const validId = x => typeof x === 'string' && ID_RE.test(x);

function stableJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  const ks = Object.keys(v).filter(k => v[k] !== undefined).sort();
  return '{' + ks.map(k => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
}

function buildMultipart(metadata, jsonText) {
  const boundary = 'edt62_' + hash(jsonText).slice(0, 16);
  const body = [
    '--' + boundary,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    '--' + boundary,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonText,
    '--' + boundary + '--',
    ''
  ].join('\r\n');
  return { contentType: 'multipart/related; boundary=' + boundary, body };
}

function normAssignees(raw) {
  const list = Array.isArray(raw) ? raw : [];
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

function isEmptyVal(field, val) {
  if (val === undefined || val === null || val === '') return true;
  if (field === 'ticketType' && val === 'general') return true;
  if (Array.isArray(val)) return val.length === 0;
  if (typeof val === 'object') return Object.keys(val).length === 0;
  return false;
}

async function driveFetch(http, url, access, opts = {}) {
  try {
    return await http(url, {
      ...opts,
      headers: { Authorization: 'Bearer ' + access, ...(opts.headers || {}) },
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
  } catch {
    throw Error('RED_DRIVE');
  }
}

// GK-62 · Escritura exclusiva y verificable de tablero_{projectId}.json en Drive v3.
export async function escribirTableroDrive61({
  db, roots, uid, projectId, session, plan, expectedHeadRev = null, http = fetch, enabled = false
}) {
  check(enabled === true, 'NO_HABILITADO');
  const account = session?.record?.account;
  const access = session?.access;
  check(validId(uid) && validId(projectId) && validId(account) && typeof access === 'string' && access.trim(), 'DATOS_INVALIDOS');
  check(plan && plan.protocol === 'EDT/1' && plan.type === 'plan' && Array.isArray(plan.tickets), 'PLAN_INVALIDO');

  const key = hash(JSON.stringify([uid, account, projectId]));
  const user = db.collection('edt_drive61_private').doc(hash(uid));
  const policyRef = user.collection('policies').doc('writer-' + hash(projectId));
  const fileRef = user.collection('files').doc(key);
  const root = roots.doc(projectId);

  // Verificar permisos y politica antes de tocar la red (0 llamadas en modo local).
  await db.runTransaction(async tx => {
    const u = (await tx.get(user)).data();
    const p = (await tx.get(root)).data();
    check(u?.state === 'active' && u.account === account && u.box && u.box === session.record.box, 'VINCULO_CAMBIO');
    check(p?.ownerUid === uid, 'SIN_ACCESO');
    const m = (await tx.get(policyRef)).data();
    check(m?.writer !== 'local', 'RED_PROHIBIDA');
    check(m?.writer === 'drive61' && m.account === account, 'ESCRITOR_NO_EXCLUSIVO');
  });

  const { folderId } = await carpeta61({ db, roots, uid, projectId, session, http, enabled });
  const polRev = await db.runTransaction(async tx => {
    const m = (await tx.get(policyRef)).data();
    check(m?.writer === 'drive61' && m.account === account && Number.isSafeInteger(m.rev), 'ESCRITOR_NO_EXCLUSIVO');
    return m.rev;
  });

  const jsonText = JSON.stringify(plan, null, 2);
  const sha256 = hash(jsonText);
  const gate = escritor61({ db, roots, uid, projectId });
  const tag = await gate.reservar(polRev, 'drive61', account);
  let confirmed = false;

  try {
    let stored = await db.runTransaction(async tx => {
      const snap = await tx.get(fileRef);
      return snap.exists ? snap.data() : null;
    });
    let fileId = stored?.fileId || '';
    if (!fileId) {
      const rId = await driveFetch(http, API_FILES + '/generateIds?count=1&space=drive', access);
      const dId = await rId.json().catch(() => null);
      check(rId.ok && validId(dId?.ids?.[0]), 'SIN_ID_DRIVE');
      fileId = dId.ids[0];
      stored = await db.runTransaction(async tx => {
        const snap = await tx.get(fileRef);
        if (snap.exists && validId(snap.data()?.fileId)) return snap.data();
        const fresh = { key, folderId, fileId, headRevisionId: null, lastSha256: null, pendingSha256: sha256 };
        tx.create(fileRef, fresh);
        return fresh;
      });
      fileId = stored.fileId;
    }

    const metaFields = 'fields=id,name,mimeType,trashed,ownedByMe,shared,parents,headRevisionId,modifiedTime,appProperties';
    const rMeta = await driveFetch(http, API_FILES + '/' + fileId + '?' + metaFields, access);
    let outFile = null;
    let idempotent = false;

    if (rMeta.status === 404) {
      const mp = buildMultipart({
        id: fileId,
        name: 'tablero_' + projectId + '.json',
        mimeType: 'application/json',
        parents: [folderId],
        appProperties: { edt62: key, edtSha256: sha256 }
      }, jsonText);
      const rPost = await driveFetch(http, API_UPLOAD + '?uploadType=multipart&fields=id,headRevisionId,modifiedTime', access, {
        method: 'POST',
        headers: { 'Content-Type': mp.contentType },
        body: mp.body
      });
      check(rPost.ok || rPost.status === 409, 'ESCRITURA_RECHAZADA');
      outFile = rPost.ok ? await rPost.json().catch(() => null) : null;
      if (!outFile) {
        const rCheck = await driveFetch(http, API_FILES + '/' + fileId + '?' + metaFields, access);
        outFile = rCheck.ok ? await rCheck.json().catch(() => null) : null;
      }
    } else {
      const f = rMeta.ok ? await rMeta.json().catch(() => null) : null;
      check(
        rMeta.ok && f?.id === fileId && f.trashed === false && f.ownedByMe === true && f.shared === false && f.appProperties?.edt62 === key,
        'ARCHIVO_NO_VERIFICADO'
      );
      if (f.appProperties?.edtSha256 === sha256) {
        outFile = f;
        idempotent = true;
      } else {
        const baseRev = expectedHeadRev || stored?.headRevisionId || null;
        if (baseRev && f.headRevisionId && f.headRevisionId !== baseRev) {
          throw Error('CONFLICTO_DRIVE');
        }
        const mp = buildMultipart({ appProperties: { edt62: key, edtSha256: sha256 } }, jsonText);
        const rPatch = await driveFetch(http, API_UPLOAD + '/' + fileId + '?uploadType=multipart&fields=id,headRevisionId,modifiedTime', access, {
          method: 'PATCH',
          headers: { 'Content-Type': mp.contentType },
          body: mp.body
        });
        check(rPatch.ok, 'ESCRITURA_RECHAZADA');
        outFile = await rPatch.json().catch(() => null);
      }
    }

    check(outFile?.id === fileId && typeof outFile.headRevisionId === 'string' && outFile.headRevisionId.trim(), 'RECIBO_DRIVE_INVALIDO');
    await db.runTransaction(async tx => {
      const next = { key, folderId, fileId, headRevisionId: outFile.headRevisionId, lastSha256: sha256, pendingSha256: null, updatedAt: Date.now() };
      if (typeof tx.set === 'function') tx.set(fileRef, next);
      else tx.update(fileRef, next);
    });

    confirmed = true;
    await gate.finalizar(tag, 'confirmado');
    return { ok: true, written: true, idempotent, projectId, folderId, fileId, headRevisionId: outFile.headRevisionId, sha256 };
  } finally {
    if (!confirmed) {
      try { await gate.finalizar(tag, 'sin_envio'); } catch {}
    }
  }
}

// GK-62 · Lectura verificada de tablero_{projectId}.json desde Drive v3.
export async function leerTableroDrive61({
  db, roots, uid, projectId, session, http = fetch, enabled = false
}) {
  check(enabled === true, 'NO_HABILITADO');
  const account = session?.record?.account;
  const access = session?.access;
  check(validId(uid) && validId(projectId) && validId(account) && typeof access === 'string' && access.trim(), 'DATOS_INVALIDOS');

  const key = hash(JSON.stringify([uid, account, projectId]));
  const user = db.collection('edt_drive61_private').doc(hash(uid));
  const policyRef = user.collection('policies').doc('writer-' + hash(projectId));
  const fileRef = user.collection('files').doc(key);
  const root = roots.doc(projectId);

  const stored = await db.runTransaction(async tx => {
    const u = (await tx.get(user)).data();
    const p = (await tx.get(root)).data();
    check(u?.state === 'active' && u.account === account && u.box && u.box === session.record.box, 'VINCULO_CAMBIO');
    check(p?.ownerUid === uid, 'SIN_ACCESO');
    const m = (await tx.get(policyRef)).data();
    check(m?.writer !== 'local', 'RED_PROHIBIDA');
    const snap = await tx.get(fileRef);
    return snap.exists ? snap.data() : null;
  });

  if (!stored || !validId(stored.fileId)) return { ok: true, found: false, projectId };
  const fileId = stored.fileId;
  const metaFields = 'fields=id,name,mimeType,trashed,ownedByMe,shared,headRevisionId,modifiedTime,appProperties';
  const rMeta = await driveFetch(http, API_FILES + '/' + fileId + '?' + metaFields, access);
  if (rMeta.status === 404) return { ok: true, found: false, projectId, fileId };
  const f = rMeta.ok ? await rMeta.json().catch(() => null) : null;
  check(
    rMeta.ok && f?.id === fileId && f.trashed === false && f.ownedByMe === true && f.shared === false && f.appProperties?.edt62 === key,
    'ARCHIVO_NO_VERIFICADO'
  );

  const rMedia = await driveFetch(http, API_FILES + '/' + fileId + '?alt=media', access);
  check(rMedia.ok, 'LECTURA_DRIVE_RECHAZADA');
  const rawText = await rMedia.text();
  let plan = null;
  try { plan = JSON.parse(rawText); } catch {}
  check(plan && plan.protocol === 'EDT/1' && plan.type === 'plan' && Array.isArray(plan.tickets), 'PLAN_DRIVE_INVALIDO');
  const sha256 = hash(rawText);
  const changedRemotely = Boolean(
    (stored.headRevisionId && f.headRevisionId && stored.headRevisionId !== f.headRevisionId) ||
    (stored.lastSha256 && stored.lastSha256 !== sha256)
  );
  return {
    ok: true,
    found: true,
    projectId,
    folderId: stored.folderId || '',
    fileId,
    headRevisionId: f.headRevisionId || '',
    modifiedTime: f.modifiedTime || '',
    sha256,
    changedRemotely,
    plan
  };
}

// GK-62 · Conciliacion determinista que respeta ediciones humanas locales.
export function conciliarTableroDrive61(localTickets = [], remoteTickets = []) {
  const localById = new Map((Array.isArray(localTickets) ? localTickets : []).filter(t => t?.id).map(t => [t.id, t]));
  const toCreate = [], toUpdate = [], conflicts = [];
  let unchangedCount = 0;
  const FIELDS = ['title', 'goal', 'mission', 'state', 'notes', 'proof', 'criteria', 'deps', 'ticketType', 'meta'];

  for (const rt of Array.isArray(remoteTickets) ? remoteTickets : []) {
    if (!rt?.id) continue;
    const lt = localById.get(rt.id);
    if (!lt) { toCreate.push(rt); continue; }
    const patch = {};
    let hadConflict = false;

    if (Array.isArray(rt.assignees) && rt.assignees.length) {
      const merged = normAssignees([...(lt.assignees || []), ...rt.assignees]);
      if (stableJson(merged) !== stableJson(normAssignees(lt.assignees || []))) patch.assignees = merged;
    }

    for (const k of FIELDS) {
      if (rt[k] === undefined) continue;
      const lVal = lt[k], rVal = rt[k];
      if (stableJson(lVal) === stableJson(rVal)) continue;
      if ((k === 'proof' || k === 'notes') && isEmptyVal(k, rVal) && !isEmptyVal(k, lVal)) continue;
      if (isEmptyVal(k, lVal)) {
        if (!isEmptyVal(k, rVal)) patch[k] = rVal;
      } else {
        hadConflict = true;
        conflicts.push({ ticketId: rt.id, field: k, localValue: lVal, remoteValue: rVal });
      }
    }

    if (Object.keys(patch).length) toUpdate.push({ id: rt.id, patch });
    else if (!hadConflict) unchangedCount++;
  }

  return { toCreate, toUpdate, conflicts, unchangedCount };
}