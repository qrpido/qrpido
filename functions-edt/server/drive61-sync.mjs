import { createHash, randomBytes } from 'node:crypto';
import { oauth61 } from './drive61-oauth.mjs';
import { escritor61 } from './drive61-escritor.mjs';
import { escribirTableroDrive61, leerTableroDrive61, conciliarTableroDrive61 } from './drive61-archivo.mjs';
import { carpeta61 } from './drive61-folder.mjs';
import { readAllCollectionDocs } from './contexto-ticket.mjs';
import { normalizeTicketType, sanitizeTicketMeta } from './tipos-ticket.mjs';

const PID_RE = /^[A-Za-z0-9_-]{4,128}$/;
const TID_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const OPS = new Set(['estado_tablero', 'activar_escritor', 'escribir_tablero', 'leer_y_conciliar', 'listar_activos', 'descargar_activo', 'subir_activo']);
const TARGET_WRITERS = new Set(['drive61', 'local', 'legacy']);
const STS = new Set(['pendiente', 'activo', 'revision', 'bloqueado', 'aprobado']);
const STATE_ALIAS = { en_curso: 'activo', en_revision: 'revision', hecho: 'aprobado' };
const normState = s => STATE_ALIAS[s] || s || 'pendiente';
const hash = s => createHash('sha256').update(String(s), 'utf8').digest('hex');
const evId = () => 'ev-' + Date.now().toString(36) + '-' + randomBytes(3).toString('hex');
const OWN = (x, u) => x?.schema === 1 && x.ownerUid === u && x.migration?.status !== 'preparando';
const REC = s => (s?.exists ? s.data() : null);

const ERR_STATUS = {
  NO_HABILITADO: 404,
  ORIGEN_INVALIDO: 403,
  SIN_ACCESO: 403,
  ACCESO_DENEGADO: 403,
  CONFLICTO_DRIVE: 409,
  EN_CURSO: 409,
  VERIFICAR_ENTREGA: 409,
  REVISION_CAMBIO: 409,
  ESCRITOR_NO_EXCLUSIVO: 409,
  ESCRITOR_INVALIDO: 409,
  RED_PROHIBIDA: 409,
  VINCULO_CAMBIO: 409,
  VINCULO_INVALIDO: 409,
  SIN_VINCULO: 409,
  REAUTORIZAR: 401,
  RED_DRIVE: 502,
  RED_GOOGLE: 502
};

function sanitizeAssignees(raw) {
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

function sparseTicketFields(x) {
  const o = {};
  if (x?.ticketType && x.ticketType !== 'general') o.ticketType = normalizeTicketType(x.ticketType);
  if (x?.meta && typeof x.meta === 'object' && !Array.isArray(x.meta) && Object.keys(x.meta).length) o.meta = x.meta;
  if (Array.isArray(x?.assignees) && x.assignees.length) o.assignees = sanitizeAssignees(x.assignees);
  return o;
}

function sanitizeRemoteNewTicket(rt) {
  const id = typeof rt?.id === 'string' ? rt.id.trim() : '';
  if (!TID_RE.test(id) || id === '.' || id === '..' || id === '__proto__') return null;
  const title = typeof rt.title === 'string' && rt.title.trim() ? rt.title.trim().slice(0, 160) : id;
  const goal = typeof rt.goal === 'string' ? rt.goal.trim().slice(0, 24000) : '';
  const mission = typeof rt.mission === 'string' && rt.mission.trim() ? rt.mission.trim().slice(0, 160) : 'General';
  const st = normState(String(rt.state || 'pendiente'));
  const state = STS.has(st) ? st : 'pendiente';
  const criteria = Array.isArray(rt.criteria) && rt.criteria.length
    ? rt.criteria.slice(0, 30).map(c => String(c || '').trim().slice(0, 1000)).filter(Boolean)
    : ['Verificar resultado con el propietario.'];
  const deps = Array.isArray(rt.deps)
    ? [...new Set(rt.deps.slice(0, 12).map(d => String(d || '').trim()).filter(d => TID_RE.test(d) && d !== id))]
    : [];
  const notes = typeof rt.notes === 'string' ? rt.notes.trim().slice(0, 24000) : '';
  const proof = typeof rt.proof === 'string' ? rt.proof.trim().slice(0, 24000) : '';
  const files = Array.isArray(rt.files) ? rt.files.slice(0, 12).map(f => String(f || '').trim().slice(0, 160)).filter(Boolean) : [];
  let ticketType = 'general', meta = {};
  try { if (rt.ticketType !== undefined) ticketType = normalizeTicketType(rt.ticketType, { strict: true }); } catch {}
  try { if (rt.meta !== undefined) meta = sanitizeTicketMeta(rt.meta, ticketType); } catch {}
  const assignees = sanitizeAssignees(rt.assignees);
  return {
    id, title, goal, mission, state, rev: 1, criteria, deps, checks: [], notes, proof, files, pieces: [], changes: [],
    ...sparseTicketFields({ ticketType, meta, assignees })
  };
}

function sanitizeRemotePatch(cur, patch) {
  const upd = {};
  if (typeof patch.title === 'string' && patch.title.trim()) upd.title = patch.title.trim().slice(0, 160);
  if (typeof patch.goal === 'string') upd.goal = patch.goal.trim().slice(0, 24000);
  if (typeof patch.mission === 'string' && patch.mission.trim()) upd.mission = patch.mission.trim().slice(0, 160);
  if (patch.state !== undefined) { const st = normState(String(patch.state)); if (STS.has(st)) upd.state = st; }
  if (typeof patch.notes === 'string') upd.notes = patch.notes.trim().slice(0, 24000);
  if (typeof patch.proof === 'string') upd.proof = patch.proof.trim().slice(0, 24000);
  if (Array.isArray(patch.criteria) && patch.criteria.length) upd.criteria = patch.criteria.slice(0, 30).map(c => String(c || '').trim().slice(0, 1000)).filter(Boolean);
  if (Array.isArray(patch.deps)) upd.deps = [...new Set(patch.deps.slice(0, 12).map(d => String(d || '').trim()).filter(d => TID_RE.test(d) && d !== cur.id))];
  if (patch.assignees !== undefined) upd.assignees = sanitizeAssignees(patch.assignees);
  if (patch.ticketType !== undefined) {
    try { upd.ticketType = normalizeTicketType(patch.ticketType, { strict: true }); } catch {}
  }
  if (patch.meta !== undefined) {
    try { upd.meta = sanitizeTicketMeta(patch.meta, upd.ticketType || cur.ticketType || 'general'); } catch {}
  }
  return upd;
}

export async function syncDrive61({ db, roots, uid, input, env, origin, clientPlatform = 'web', now = () => new Date().toISOString(), http = fetch }) {
  const fail = (error, status) => ({ ok: false, error, status: status || ERR_STATUS[error] || 400 });
  if (env?.EDT_DRIVE61_ON !== 'true') return fail('NO_HABILITADO', 404);
  const isAndroid = clientPlatform === 'android';
  if (isAndroid) {
    if (env?.EDT_DRIVE70_ANDROID_ON !== 'true') return fail('NO_HABILITADO', 404);
    if (!uid || origin) return fail('ORIGEN_INVALIDO', 403);
  } else if (!uid || !origin || origin !== env.EDT_DRIVE61_ORIGIN) {
    return fail('ORIGEN_INVALIDO', 403);
  }
  if (!input || input.action !== 'drive62' || !OPS.has(input.op)) return fail('SOLICITUD_INVALIDA', 400);
  const projectId = typeof input.projectId === 'string' ? input.projectId.trim() : '';
  if (!PID_RE.test(projectId)) return fail('SOLICITUD_INVALIDA', 400);

  const userRef = db.collection('edt_drive61_private').doc(hash(uid));
  const policyRef = userRef.collection('policies').doc('writer-' + hash(projectId));
  const root = roots.doc(projectId);

  try {
    if (input.op === 'estado_tablero') {
      const state = await db.runTransaction(async tx => {
        const pDoc = REC(await tx.get(root));
        if (!OWN(pDoc, uid)) throw Error('ACCESO_DENEGADO');
        const uDoc = REC(await tx.get(userRef));
        const pol = REC(await tx.get(policyRef)) || { writer: 'legacy', rev: 0, account: null, busy: null };
        let fileDoc = null;
        if (uDoc?.account) {
          const fKey = hash(JSON.stringify([uid, uDoc.account, projectId]));
          fileDoc = REC(await tx.get(userRef.collection('files').doc(fKey)));
        }
        return { uDoc, pol, fileDoc };
      });
      return {
        ok: true,
        projectId,
        accountLinked: state.uDoc?.state === 'active',
        writer: state.pol.writer,
        policyRev: state.pol.rev,
        busy: Boolean(state.pol.busy),
        uncertain: Boolean(state.pol.uncertain),
        file: state.fileDoc ? {
          folderId: state.fileDoc.folderId || '',
          fileId: state.fileDoc.fileId || '',
          headRevisionId: state.fileDoc.headRevisionId || '',
          lastSha256: state.fileDoc.lastSha256 || '',
          updatedAt: state.fileDoc.updatedAt || null
        } : null
      };
    }

    if (input.op === 'activar_escritor') {
      const target = String(input.writer || '').trim();
      if (!TARGET_WRITERS.has(target)) return fail('SOLICITUD_INVALIDA', 400);
      const snap = await db.runTransaction(async tx => {
        const pDoc = REC(await tx.get(root));
        if (!OWN(pDoc, uid)) throw Error('ACCESO_DENEGADO');
        const uDoc = REC(await tx.get(userRef));
        const pol = REC(await tx.get(policyRef)) || { writer: 'legacy', rev: 0, account: null, busy: null };
        return { uDoc, pol };
      });
      if (input.expectedRev !== undefined && input.expectedRev !== snap.pol.rev) return fail('REVISION_CAMBIO', 409);
      const targetAccount = target === 'drive61' ? (snap.uDoc?.state === 'active' ? snap.uDoc.account : null) : null;
      if (target === 'drive61' && !targetAccount) return fail('SIN_VINCULO', 409);
      if (snap.pol.writer === target && snap.pol.account === targetAccount) {
        return { ok: true, projectId, writer: target, policyRev: snap.pol.rev, unchanged: true };
      }
      const gate = escritor61({ db, roots, uid, projectId });
      let nextRev = snap.pol.rev;
      if (snap.pol.writer !== 'pausa') nextRev = await gate.cambiar(nextRev, 'pausa', null);
      nextRev = await gate.cambiar(nextRev, target, targetAccount);
      return { ok: true, projectId, writer: target, policyRev: nextRev, unchanged: false };
    }

    const pre = await db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      if (!OWN(pDoc, uid)) throw Error('ACCESO_DENEGADO');
      const pol = REC(await tx.get(policyRef)) || { writer: 'legacy', rev: 0, account: null, busy: null };
      if (pol.writer === 'local') throw Error('RED_PROHIBIDA');
      const uDoc = REC(await tx.get(userRef));
      if (uDoc?.state !== 'active' || !uDoc.account || !uDoc.box) throw Error('SIN_VINCULO');
      return { pDoc, pol, uDoc };
    });

    const oauth = oauth61({
      master: env.EDT_DRIVE61_MASTER,
      clientId: env.EDT_DRIVE61_CLIENT_ID,
      secret: env.EDT_DRIVE61_CLIENT_SECRET,
      origin, clientPlatform, http
    });
    const renewed = await oauth.renovar(uid, { account: pre.uDoc.account, box: pre.uDoc.box });
    if (renewed.record.box !== pre.uDoc.box) {
      await db.runTransaction(async tx => {
        const cur = REC(await tx.get(userRef));
        if (cur?.state === 'active' && cur.account === pre.uDoc.account && cur.box === pre.uDoc.box) {
          tx.update(userRef, { box: renewed.record.box });
        }
      });
    }
    const session = { access: renewed.access, record: renewed.record };

    if (input.op === 'escribir_tablero') {
      const tDocs = await readAllCollectionDocs(root.collection('tickets'));
      const tickets = tDocs.map(d => {
        const x = d.data() || {};
        return {
          id: d.id, title: x.title || d.id, goal: x.goal || '', mission: x.mission || 'General',
          state: normState(x.state || 'pendiente'), criteria: Array.isArray(x.criteria) ? x.criteria : [],
          deps: Array.isArray(x.deps) ? x.deps : [], checks: Array.isArray(x.checks) ? x.checks : [],
          notes: x.notes || '', proof: x.proof || '', files: Array.isArray(x.files) ? x.files : [],
          ...sparseTicketFields(x)
        };
      }).sort((a, b) => a.id.localeCompare(b.id));
      const stampedAt = now();
      const plan = {
        protocol: 'EDT/1', type: 'plan', exportedAt: stampedAt,
        projectId, name: pre.pDoc.name || projectId, goal: pre.pDoc.goal || '', tickets
      };
      const resW = await escribirTableroDrive61({
        db, roots, uid, projectId, session, plan,
        expectedHeadRev: typeof input.expectedHeadRev === 'string' && input.expectedHeadRev.trim() ? input.expectedHeadRev.trim() : null,
        http, enabled: true
      });
      await db.runTransaction(async tx => {
        const cur = REC(await tx.get(root));
        if (!OWN(cur, uid)) throw Error('ACCESO_DENEGADO');
        const mailbox = {
          ...(cur.mailbox && typeof cur.mailbox === 'object' ? cur.mailbox : {}),
          provider: 'drive61', dirty: false, lastSyncAt: stampedAt, lastSyncError: '',
          folderId: resW.folderId, fileId: resW.fileId, headRevisionId: resW.headRevisionId
        };
        tx.update(root, { mailbox, lastActivityAt: stampedAt });
        tx.create(root.collection('eventos').doc(evId()), {
          actorUid: uid, ticket: 'buzon',
          event: 'Drive OAuth confirmado (' + tickets.length + ' tareas · ' + resW.sha256.slice(0, 8) + ')',
          at: stampedAt
        });
      });
      return {
        ok: true, written: true, idempotent: resW.idempotent, projectId,
        folderId: resW.folderId, fileId: resW.fileId, headRevisionId: resW.headRevisionId,
        sha256: resW.sha256, ticketsCount: tickets.length, syncedAt: stampedAt
      };
    }


    if (input.op === 'listar_activos' || input.op === 'descargar_activo' || input.op === 'subir_activo') {
      const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
      const DRIVE_UP = 'https://www.googleapis.com/upload/drive/v3/files';
      const DRIVE_ID_RE = /^[A-Za-z0-9_-]{10,200}$/;
      const ALLOWED_ASSET_MIME = new Set([
        'image/png', 'image/jpeg', 'image/webp', 'application/json',
        'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/webm', 'audio/ogg'
      ]);
      const driveReq = async (url, opts = {}) => {
        try {
          return await http(url, {
            ...opts,
            headers: { Authorization: 'Bearer ' + session.access, ...(opts.headers || {}) },
            redirect: 'error',
            signal: AbortSignal.timeout(15000)
          });
        } catch {
          throw Error('RED_DRIVE');
        }
      };
      const fKey = hash(JSON.stringify([uid, session.record.account, projectId]));
      let folderId = '';
      if (pre.pol.writer === 'drive61' && pre.pol.account === session.record.account) {
        const resC = await carpeta61({ db, roots, uid, projectId, session, http, enabled: true });
        folderId = resC.folderId;
      } else {
        const fSnap = await userRef.collection('folders').doc(fKey).get();
        folderId = fSnap.exists && DRIVE_ID_RE.test(fSnap.data()?.folderId || '') ? fSnap.data().folderId : '';
        if (!folderId && DRIVE_ID_RE.test(pre.pDoc?.mailbox?.folderId || '')) folderId = pre.pDoc.mailbox.folderId;
      }

      if (input.op === 'listar_activos') {
        if (!folderId) {
          return { ok: true, projectId, folderId: '', writer: pre.pol.writer, items: [], aviso: 'SIN_CARPETA_DRIVE' };
        }
        const items = [];
        const cola = [{ id: folderId, prefijo: '', nivel: 0 }];
        const vistos = new Set([folderId]);
        while (cola.length && items.length < 200) {
          const cur = cola.shift();
          const q = encodeURIComponent(`'${cur.id}' in parents and trashed = false`);
          const fields = encodeURIComponent('files(id,name,mimeType,size,modifiedTime,sha256Checksum)');
          const rList = await driveReq(`${DRIVE_API}?q=${q}&fields=${fields}&pageSize=200&orderBy=name`);
          if (!rList.ok) throw Error('RED_DRIVE');
          const dList = await rList.json().catch(() => ({ files: [] }));
          for (const f of (Array.isArray(dList?.files) ? dList.files : [])) {
            if (!f?.id || !f?.name) continue;
            if (f.mimeType === 'application/vnd.google-apps.folder') {
              if (cur.nivel < 3 && !vistos.has(f.id)) {
                vistos.add(f.id);
                cola.push({ id: f.id, prefijo: cur.prefijo ? `${cur.prefijo}/${f.name}` : f.name, nivel: cur.nivel + 1 });
              }
              continue;
            }
            if (f.name === 'tablero_' + projectId + '.json') continue;
            if (!ALLOWED_ASSET_MIME.has(f.mimeType)) continue;
            items.push({
              fileId: f.id,
              name: f.name,
              carpeta: cur.prefijo,
              mimeType: f.mimeType,
              size: Number(f.size) || 0,
              modifiedTime: f.modifiedTime || '',
              sha256: f.sha256Checksum || ''
            });
            if (items.length >= 200) break;
          }
        }
        return { ok: true, projectId, folderId, writer: pre.pol.writer, total: items.length, items };
      }

      if (input.op === 'descargar_activo') {
        if (!folderId) return fail('CARPETA_NO_VERIFICADA', 404);
        const fileId = typeof input.fileId === 'string' ? input.fileId.trim() : '';
        if (!DRIVE_ID_RE.test(fileId)) return fail('SOLICITUD_INVALIDA', 400);
        const rMeta = await driveReq(`${DRIVE_API}/${encodeURIComponent(fileId)}?fields=id,name,mimeType,trashed,size,sha256Checksum,parents`);
        if (rMeta.status === 404) return fail('ARCHIVO_NO_ENCONTRADO', 404);
        if (!rMeta.ok) throw Error('RED_DRIVE');
        const meta = await rMeta.json().catch(() => null);
        if (!meta?.id || meta.trashed || !ALLOWED_ASSET_MIME.has(meta.mimeType)) return fail('ARCHIVO_NO_VERIFICADO', 403);
        if (Number(meta.size || 0) > 10 * 1024 * 1024) return fail('LIMITE_BYTES', 413);
        let dentro = false;
        let padres = Array.isArray(meta.parents) ? meta.parents.slice(0, 4) : [];
        for (let depth = 0; depth < 4 && padres.length && !dentro; depth++) {
          if (padres.includes(folderId)) { dentro = true; break; }
          const nextPadres = [];
          for (const pidParent of padres) {
            if (!DRIVE_ID_RE.test(pidParent)) continue;
            const rp = await driveReq(`${DRIVE_API}/${encodeURIComponent(pidParent)}?fields=id,parents,trashed`);
            if (!rp.ok) continue;
            const jp = await rp.json().catch(() => null);
            if (jp && !jp.trashed && Array.isArray(jp.parents)) nextPadres.push(...jp.parents);
          }
          padres = nextPadres.slice(0, 4);
        }
        if (!dentro) return fail('ACCESO_DENEGADO', 403);
        const rBin = await driveReq(`${DRIVE_API}/${encodeURIComponent(fileId)}?alt=media`);
        if (!rBin.ok) throw Error('RED_DRIVE');
        const buf = Buffer.from(await rBin.arrayBuffer());
        if (!buf.length || buf.length > 10 * 1024 * 1024) return fail('LIMITE_BYTES', 413);
        return {
          ok: true,
          projectId,
          fileId,
          name: String(meta.name || 'activo.png').slice(0, 160),
          mimeType: meta.mimeType,
          size: buf.length,
          sha256: createHash('sha256').update(buf).digest('hex'),
          dataBase64: buf.toString('base64')
        };
      }

      // op === 'subir_activo'
      if (pre.pol.writer !== 'drive61' || pre.pol.account !== session.record.account) return fail('ESCRITOR_NO_EXCLUSIVO', 409);
      const rawName = String(input.name || '').trim();
      const safeName = rawName.replace(/[\\/]/g, '').slice(0, 160);
      if (!safeName || safeName === '.' || safeName === '..' || safeName.includes('..') || safeName === 'tablero_' + projectId + '.json') {
        return fail('SOLICITUD_INVALIDA', 400);
      }
      const mimeType = String(input.mimeType || 'image/png').trim().toLowerCase();
      if (!ALLOWED_ASSET_MIME.has(mimeType)) return fail('TIPO_NO_PERMITIDO', 415);
      const b64Clean = String(input.dataBase64 || '').replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
      if (!b64Clean) return fail('SOLICITUD_INVALIDA', 400);
      const bin = Buffer.from(b64Clean, 'base64');
      if (!bin.length || bin.length > 6 * 1024 * 1024) return fail('LIMITE_BYTES', 413);
      const sha256 = createHash('sha256').update(bin).digest('hex');

      const escName = safeName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
      const qFind = encodeURIComponent(`'${folderId}' in parents and name = '${escName}' and trashed = false`);
      const rFind = await driveReq(`${DRIVE_API}?q=${qFind}&fields=files(id,name)&pageSize=2`);
      const dFind = rFind.ok ? await rFind.json().catch(() => null) : null;
      const existingId = Array.isArray(dFind?.files) && dFind.files[0]?.id ? dFind.files[0].id : '';

      const boundary = 'pyro70_' + sha256.slice(0, 16);
      const metaObj = existingId
        ? { name: safeName, appProperties: { edtAssetSha: sha256 } }
        : { name: safeName, mimeType, parents: [folderId], appProperties: { edtAssetSha: sha256 } };
      const headPart = Buffer.from(
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metaObj)}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
        'utf8'
      );
      const tailPart = Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8');
      const bodyBuf = Buffer.concat([headPart, bin, tailPart]);
      const upUrl = existingId
        ? `${DRIVE_UP}/${encodeURIComponent(existingId)}?uploadType=multipart&fields=id,name,mimeType,size`
        : `${DRIVE_UP}?uploadType=multipart&fields=id,name,mimeType,size`;
      const rUp = await driveReq(upUrl, {
        method: existingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'multipart/related; boundary=' + boundary },
        body: bodyBuf
      });
      if (!rUp.ok) return fail('ESCRITURA_RECHAZADA', 502);
      const outUp = await rUp.json().catch(() => null);
      if (!outUp?.id) return fail('RECIBO_DRIVE_INVALIDO', 502);
      return {
        ok: true,
        projectId,
        folderId,
        fileId: outUp.id,
        name: safeName,
        mimeType,
        size: bin.length,
        sha256,
        replaced: Boolean(existingId)
      };
    }

    // op === 'leer_y_conciliar'
    const remote = await leerTableroDrive61({ db, roots, uid, projectId, session, http, enabled: true });
    if (!remote.found) {
      return { ok: true, found: false, applied: false, projectId, created: 0, updated: 0, conflicts: [] };
    }
    const localDocs = await readAllCollectionDocs(root.collection('tickets'));
    const localTickets = localDocs.map(d => ({ ...(d.data() || {}), id: d.id }));
    const diff = conciliarTableroDrive61(localTickets, remote.plan.tickets);
    if (input.apply !== true) {
      return {
        ok: true, found: true, applied: false, projectId,
        fileId: remote.fileId, headRevisionId: remote.headRevisionId, sha256: remote.sha256,
        changedRemotely: remote.changedRemotely,
        toCreateCount: diff.toCreate.length, toUpdateCount: diff.toUpdate.length,
        conflicts: diff.conflicts, unchangedCount: diff.unchangedCount
      };
    }

    const toCreate = diff.toCreate.slice(0, 100).map(sanitizeRemoteNewTicket).filter(Boolean);
    const toUpdate = diff.toUpdate.slice(0, 100);
    const fKey = hash(JSON.stringify([uid, session.record.account, projectId]));
    const fileRef = userRef.collection('files').doc(fKey);
    const stampedAt = now();

    const counts = await db.runTransaction(async tx => {
      const cRefs = toCreate.map(t => root.collection('tickets').doc(t.id));
      const uRefs = toUpdate.map(u => root.collection('tickets').doc(u.id));
      const [pSnap, fSnap, ...tkSnaps] = await Promise.all([
        tx.get(root), tx.get(fileRef),
        ...cRefs.map(r => tx.get(r)),
        ...uRefs.map(r => tx.get(r))
      ]);
      const pDoc = REC(pSnap);
      if (!OWN(pDoc, uid)) throw Error('ACCESO_DENEGADO');
      const cSnaps = tkSnaps.slice(0, cRefs.length);
      const uSnaps = tkSnaps.slice(cRefs.length);
      let created = 0, updated = 0;

      for (let i = 0; i < toCreate.length; i++) {
        if (!cSnaps[i].exists) { tx.create(cRefs[i], toCreate[i]); created++; }
      }
      for (let i = 0; i < toUpdate.length; i++) {
        const cur = REC(uSnaps[i]);
        if (!cur) continue;
        const cleanUpd = sanitizeRemotePatch(cur, toUpdate[i].patch || {});
        if (Object.keys(cleanUpd).length) {
          cleanUpd.rev = (Number.isInteger(cur.rev) ? cur.rev : 1) + 1;
          tx.update(uRefs[i], cleanUpd);
          updated++;
        }
      }
      if (diff.conflicts.length === 0 && fSnap.exists) {
        const nextF = { ...fSnap.data(), headRevisionId: remote.headRevisionId, lastSha256: remote.sha256, updatedAt: Date.now() };
        if (typeof tx.set === 'function') tx.set(fileRef, nextF); else tx.update(fileRef, nextF);
      }
      if (created || updated) {
        tx.create(root.collection('eventos').doc(evId()), {
          actorUid: uid, ticket: 'buzon',
          event: 'Conciliado desde Drive OAuth: ' + created + ' creadas, ' + updated + ' actualizadas, ' + diff.conflicts.length + ' conflictos',
          at: stampedAt
        });
      }
      return { created, updated };
    });

    return {
      ok: true, found: true, applied: true, projectId,
      fileId: remote.fileId, headRevisionId: remote.headRevisionId, sha256: remote.sha256,
      created: counts.created, updated: counts.updated,
      conflicts: diff.conflicts, unchangedCount: diff.unchangedCount
    };
  } catch (e) {
    const code = String(e?.message || 'ERROR_SYNC_DRIVE');
    return fail(code, ERR_STATUS[code] || 400);
  }
}
