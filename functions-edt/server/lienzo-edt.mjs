import { createHash, randomBytes } from 'node:crypto';
import { demand } from './validate.mjs';

const PID = /^(?:esp_[a-f0-9]{16,32}|edt1_[a-f0-9]{24}|alta-[a-f0-9]{16,64})$/;
const TID = /^[a-zA-Z0-9._-]{1,64}$/;
const SAFE_ID = /^[a-zA-Z0-9._:/-]{1,120}$/;
const HEX64 = /^[a-f0-9]{64}$/;
const IMG_DATA_RE = /^data:(image\/(?:png|webp));base64,([A-Za-z0-9+/=]+)$/;
const DOM_RE = /<\s*(?:!doctype|html|head|body|script|svg)\b/i;
const LAYERS = new Set(['interfaz', 'logica', 'datos', 'integracion']);
const KINDS = new Set(['observado', 'cambio', 'hipotesis', 'riesgo', 'defecto']);
const STATUSES = new Set(['vigente', 'reemplazado', 'pendiente']);
const SEL_TTL_MS = 30 * 60 * 1000;
const MAX_IMG_BYTES = 350 * 1024;

const REC = s => (s?.exists ? s.data() : null);
const TXT = (v, max, min = 0) => {
  demand(typeof v === 'string', 'SOLICITUD_INVALIDA');
  const s = v.trim();
  demand(s.length >= min && s.length <= max, 'SOLICITUD_INVALIDA');
  return s;
};
const OPT_TXT = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function buildStableElementId({ componentId = '', instanceKey = '', elementId = '' } = {}) {
  const explicit = OPT_TXT(elementId, 120);
  if (explicit && /^[a-zA-Z0-9._:@-]{1,120}$/.test(explicit)) return explicit;
  const comp = OPT_TXT(componentId, 80).replace(/[^a-zA-Z0-9._-]/g, '_');
  const inst = OPT_TXT(instanceKey, 40).replace(/[^a-zA-Z0-9._-]/g, '_');
  if (comp && inst) return `${comp}@${inst}`;
  if (comp) return comp;
  return '';
}

export function normalizePageId(raw) {
  const s = OPT_TXT(raw, 120).split(/[?#]/, 1)[0].trim();
  if (!s) return '';
  if (!SAFE_ID.test(s) || s.includes('..') || /^https?:/i.test(s)) return '';
  return s.startsWith('/') ? s : '/' + s;
}

export function hasAccreditedVisorOrigin(ticket) {
  return Boolean(
    ticket &&
    ticket.origin &&
    typeof ticket.origin === 'object' &&
    ticket.origin.kind === 'visor' &&
    ticket.origin.accredited === true &&
    typeof ticket.origin.selectionRefId === 'string' &&
    ticket.origin.selectionRefId.length >= 8
  );
}

export function sanitizeLinkClassification(vl = {}) {
  const layerRaw = OPT_TXT(vl.layer, 24).toLowerCase();
  const kindRaw = OPT_TXT(vl.kind, 24).toLowerCase();
  const statusRaw = OPT_TXT(vl.status, 24).toLowerCase();
  const layer = LAYERS.has(layerRaw) ? layerRaw : 'interfaz';
  const kind = KINDS.has(kindRaw) ? kindRaw : 'observado';
  const status = STATUSES.has(statusRaw) ? statusRaw : 'vigente';
  const verified = vl.verified === true;
  const instanceKey = OPT_TXT(vl.instanceKey, 48);
  const elementId = buildStableElementId({
    elementId: vl.elementId,
    componentId: vl.componentId,
    instanceKey
  });
  const pageId = normalizePageId(vl.pageId || vl.path || '');
  const anchor = OPT_TXT(vl.anchor, 220) || [pageId || OPT_TXT(vl.path, 120), OPT_TXT(vl.selector, 120)].filter(Boolean).join(' · ');
  return {
    ...(elementId ? { elementId } : {}),
    ...(instanceKey ? { instanceKey } : {}),
    ...(pageId ? { pageId } : {}),
    layer,
    kind,
    status,
    verified,
    verificationLabel: verified ? 'verificado' : 'hipotesis',
    ...(anchor ? { anchor } : {})
  };
}

export function decodeAndVerifyImage(rawDataUrl, expectedSha256 = '') {
  demand(typeof rawDataUrl === 'string' && rawDataUrl.length <= 500 * 1024, 'CAPTURA_INVALIDA');
  const m = IMG_DATA_RE.exec(rawDataUrl.trim());
  demand(!!m, 'FORMATO_CAPTURA_NO_PERMITIDO');
  const mimeType = m[1];
  const b64 = m[2];
  const bytes = Buffer.from(b64, 'base64');
  demand(bytes.length > 0 && bytes.length <= MAX_IMG_BYTES, 'CAPTURA_INVALIDA');
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  if (expectedSha256) {
    demand(HEX64.test(expectedSha256) && expectedSha256 === sha256, 'HUELLA_NO_COINCIDE');
  }
  return { mimeType, base64: b64, byteLength: bytes.length, sha256 };
}

function normalizeRect(raw) {
  if (raw === null || raw === undefined) return null;
  let arr;
  if (Array.isArray(raw)) {
    demand(raw.length === 4, 'RECT_INVALIDO');
    arr = raw.map(Number);
  } else if (typeof raw === 'object') {
    arr = [raw.x, raw.y, raw.w, raw.h].map(Number);
  } else {
    demand(false, 'RECT_INVALIDO');
  }
  demand(arr.every(n => Number.isFinite(n) && n >= 0 && n <= 1) && arr[2] > 0 && arr[3] > 0, 'RECT_INVALIDO');
  return arr.map(n => Math.round(n * 10000) / 10000);
}

function sanitizeTargets(raw, { isolatedRegion = false } = {}) {
  if (raw === undefined || raw === null) return [];
  demand(Array.isArray(raw) && raw.length <= 40, 'TARGETS_INVALIDOS');
  return raw.map((item, idx) => {
    demand(item && typeof item === 'object' && !Array.isArray(item), 'TARGETS_INVALIDOS');
    demand(!('outerHTML' in item) && !('innerHTML' in item) && !('dom' in item) && !('html' in item), 'DOM_COMPLETO_PROHIBIDO');
    const isOpaque = Boolean(isolatedRegion || item.isolatedRegion);
    const elementId = isOpaque ? '' : buildStableElementId(item);
    const rect = normalizeRect(item.rect);
    const cls = sanitizeLinkClassification(item);
    const title = OPT_TXT(item.title || item.label, 120);
    const description = OPT_TXT(item.description, 1000);
    demand(!DOM_RE.test(title) && !DOM_RE.test(description), 'DOM_COMPLETO_PROHIBIDO');
    const analysisRefs = Array.isArray(item.analysisRefs)
      ? [...new Set(item.analysisRefs.map(x => OPT_TXT(x, 64)).filter(x => TID.test(x)))].slice(0, 12)
      : [];
    const evidenceRefs = Array.isArray(item.evidenceRefs)
      ? [...new Set(item.evidenceRefs.map(x => OPT_TXT(x, 64)).filter(x => TID.test(x)))].slice(0, 12)
      : [];
    return {
      elementId: elementId || (isOpaque ? `region_${idx + 1}` : `el_${idx + 1}`),
      opaqueRegion: isOpaque,
      ...(OPT_TXT(item.visualLinkId, 64) ? { visualLinkId: OPT_TXT(item.visualLinkId, 64) } : {}),
      ...(rect ? { rect } : { rect: null }),
      layer: cls.layer,
      kind: cls.kind,
      status: cls.status,
      verified: isOpaque ? false : cls.verified,
      verificationLabel: isOpaque ? 'hipotesis' : cls.verificationLabel,
      anchor: cls.anchor || '',
      title: title || elementId || `Elemento ${idx + 1}`,
      description: description || '',
      analysisRefs,
      evidenceRefs
    };
  });
}

function sanitizeRelations(raw, defaultVersion = '') {
  if (raw === undefined || raw === null) return [];
  demand(Array.isArray(raw) && raw.length <= 60, 'RELACIONES_INVALIDAS');
  return raw.map(r => {
    demand(r && typeof r === 'object' && !Array.isArray(r), 'RELACIONES_INVALIDAS');
    const from = TXT(r.from, 120, 1);
    const to = TXT(r.to, 120, 1);
    const verb = TXT(r.verb, 120, 1);
    const version = OPT_TXT(r.version, 80) || defaultVersion || 'v1';
    const evidenceRef = OPT_TXT(r.evidenceRef, 80);
    demand(evidenceRef.length >= 1, 'RELACION_SIN_EVIDENCIA');
    const pageId = normalizePageId(r.pageId || '');
    const toPageId = normalizePageId(r.toPageId || '');
    const fromTitle = OPT_TXT(r.fromTitle, 120);
    const toTitle = OPT_TXT(r.toTitle, 120);
    const fromKind = OPT_TXT(r.fromKind, 40);
    const toKind = OPT_TXT(r.toKind, 40);
    return {
      from, to, verb, version, evidenceRef,
      ...(pageId ? { pageId } : {}),
      ...(toPageId ? { toPageId } : {}),
      ...(fromTitle ? { fromTitle } : {}),
      ...(toTitle ? { toTitle } : {}),
      ...(fromKind ? { fromKind } : {}),
      ...(toKind ? { toKind } : {})
    };
  });
}

export async function resolveServerPlan({ db, pDoc, uid, now }) {
  const nowMs = Date.parse(now()) || Date.now();
  const isActiveMonthly = sub => {
    if (!sub || typeof sub !== 'object') return false;
    const tier = String(sub.tier || sub.plan || '').trim().toLowerCase();
    const status = String(sub.status || '').trim().toLowerCase();
    if (!['mensual', 'monthly', 'paid', 'pro'].includes(tier)) return false;
    if (!['activa', 'active'].includes(status)) return false;
    const expMs = Number.isFinite(Number(sub.expiresAtMs))
      ? Number(sub.expiresAtMs)
      : (sub.expiresAt ? Date.parse(sub.expiresAt) : Infinity);
    return Number.isFinite(expMs) ? expMs > nowMs : true;
  };
  if (typeof db?.collection === 'function') {
    const subSnap = await db.collection('edt_suscripciones').doc(uid).get();
    const sub = REC(subSnap);
    if (isActiveMonthly(sub)) return { tier: 'mensual', expiresAt: sub.expiresAt || null };
  }
  if (isActiveMonthly(pDoc?.subscription)) {
    return { tier: 'mensual', expiresAt: pDoc.subscription.expiresAt || null };
  }
  return { tier: 'gratis', expiresAt: null };
}

function pageVisibleForCaller(snap, uid, pDoc) {
  if (!snap || snap.status === 'retirada') return false;
  if (snap.restricted === true) {
    if (pDoc?.ownerUid === uid && snap.allowOwner !== false) return false;
    return false;
  }
  if (Array.isArray(snap.allowedUids) && snap.allowedUids.length && !snap.allowedUids.includes(uid)) {
    return false;
  }
  return true;
}

export function selectFreeTierSnapshot({ ticketId, ticketSnapshots = [], allTickets = [], allSnapshots = [], uid, pDoc }) {
  const eligibleShots = ticketSnapshots.filter(s =>
    s &&
    s.ticketId === ticketId &&
    s.status === 'disponible' &&
    HEX64.test(s.sha256 || '') &&
    pageVisibleForCaller(s, uid, pDoc)
  );
  if (!eligibleShots.length) return null;

  const candidatePages = new Set(eligibleShots.map(s => s.pageId).filter(Boolean));
  const restrictedPages = new Set(
    allSnapshots.filter(s => s && !pageVisibleForCaller(s, uid, pDoc) && s.pageId).map(s => s.pageId)
  );
  for (const rp of restrictedPages) candidatePages.delete(rp);
  if (!candidatePages.size) return null;

  // Contar tickets distintos visibles del proyecto por pageId con vínculos vigentes (sin duplicar por múltiples elementos)
  const ticketsByPage = new Map([...candidatePages].map(p => [p, new Set()]));
  for (const t of allTickets) {
    if (!t || !t.id) continue;
    const links = Array.isArray(t.visualLinks) ? t.visualLinks : [];
    for (const vl of links) {
      if (!vl || vl.status === 'reemplazado') continue;
      const pid = normalizePageId(vl.pageId || vl.path || '');
      if (pid && ticketsByPage.has(pid)) ticketsByPage.get(pid).add(t.id);
    }
  }
  for (const s of allSnapshots) {
    if (!s || !s.ticketId || !s.pageId || !ticketsByPage.has(s.pageId)) continue;
    if (!pageVisibleForCaller(s, uid, pDoc)) continue;
    if (s.status === 'retirada') continue;
    ticketsByPage.get(s.pageId).add(s.ticketId);
  }

  const pageStats = [...candidatePages].map(pageId => {
    const pageShots = eligibleShots
      .filter(s => s.pageId === pageId)
      .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || String(b.snapshotId).localeCompare(String(a.snapshotId)));
    const latest = pageShots[0];
    return {
      pageId,
      ticketCount: ticketsByPage.get(pageId)?.size || 0,
      latestAtMs: Date.parse(latest?.at || '') || 0,
      latest
    };
  });

  pageStats.sort((a, b) => {
    if (b.ticketCount !== a.ticketCount) return b.ticketCount - a.ticketCount;
    if (b.latestAtMs !== a.latestAtMs) return b.latestAtMs - a.latestAtMs;
    return a.pageId.localeCompare(b.pageId);
  });

  const winner = pageStats[0];
  return winner ? { pageId: winner.pageId, ticketCount: winner.ticketCount, snapshot: winner.latest } : null;
}

export async function ejecutarAccionLienzoEdt({
  db, roots, uid, input, now, readAllCollectionDocs, CAN_READ, OWN, evId
}) {
  if (input.action === 'crearReferenciaSeleccionEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const pageId = normalizePageId(input.pageId || input.path || '');
    demand(!!pageId, 'PAGINA_INVALIDA');
    const baseVersion = TXT(input.baseVersion || 'v-edt-vivo-1', 80, 1);
    const selector = TXT(input.selector, 300, 1);
    const frameChain = Array.isArray(input.frameChain)
      ? input.frameChain.slice(0, 8).map(f => OPT_TXT(f, 160)).filter(Boolean)
      : [];
    const componentId = OPT_TXT(input.componentId, 120);
    const instanceKey = OPT_TXT(input.instanceKey, 48);
    const elementId = buildStableElementId({ elementId: input.elementId, componentId, instanceKey }) || `sel_${randomBytes(4).toString('hex')}`;
    const cls = sanitizeLinkClassification({ ...input, pageId, componentId, instanceKey, elementId, selector });
    const root = roots.doc(input.projectId);
    const nowIso = now();
    const nowMs = Date.parse(nowIso) || Date.now();
    const selectionRefId = 'sel_' + randomBytes(10).toString('hex');

    return db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
      const refDoc = {
        selectionRefId,
        projectId: input.projectId,
        uid,
        pageId,
        baseVersion,
        elementId,
        componentId,
        instanceKey,
        selector,
        frameChain,
        layer: cls.layer,
        kind: cls.kind,
        anchor: cls.anchor,
        status: cls.status,
        verified: cls.verified,
        createdAt: nowIso,
        expiresAtMs: nowMs + SEL_TTL_MS,
        consumedAt: null,
        consumedByTicketId: null
      };
      tx.create(root.collection('lienzo_selecciones').doc(selectionRefId), refDoc);
      return {
        ok: true,
        selectionRefId,
        pageId,
        baseVersion,
        elementId,
        expiresAtMs: refDoc.expiresAtMs
      };
    });
  }

  if (input.action === 'guardarCapturaLienzoEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 1);
    demand(TID.test(tid), 'SOLICITUD_INVALIDA');
    const pageId = normalizePageId(input.pageId || '');
    demand(!!pageId, 'PAGINA_INVALIDA');
    const baseVersion = TXT(input.baseVersion || 'v-edt-vivo-1', 80, 1);
    const capturePending = input.capturePending === true;
    const isolatedRegion = input.isolatedRegion === true;
    const supersedes = input.supersedes ? TXT(input.supersedes, 64, 1) : null;
    if (supersedes) demand(TID.test(supersedes), 'SOLICITUD_INVALIDA');
    const restricted = input.restricted === true;

    let img = null;
    let size = [0, 0];
    if (!capturePending) {
      img = decodeAndVerifyImage(input.imageDataUrl, OPT_TXT(input.expectedSha256, 64).toLowerCase());
      demand(Array.isArray(input.size) && input.size.length === 2, 'DIMENSIONES_INVALIDAS');
      const w = Math.round(Number(input.size[0]));
      const h = Math.round(Number(input.size[1]));
      demand(Number.isFinite(w) && Number.isFinite(h) && w >= 1 && h >= 1 && w <= 8192 && h <= 8192, 'DIMENSIONES_INVALIDAS');
      size = [w, h];
    }

    const targets = sanitizeTargets(input.targets, { isolatedRegion });
    const relations = sanitizeRelations(input.relations, baseVersion);
    const snapshotId = input.snapshotId && TID.test(String(input.snapshotId).trim())
      ? String(input.snapshotId).trim()
      : 's_' + randomBytes(6).toString('hex');

    const root = roots.doc(input.projectId);
    const tRef = root.collection('tickets').doc(tid);
    const snapRef = root.collection('lienzo_capturas').doc(snapshotId);
    const objRef = img ? root.collection('lienzo_objetos').doc(img.sha256) : null;

    return db.runTransaction(async tx => {
      const pDoc = REC(await tx.get(root));
      demand(OWN(pDoc, uid), 'ACCESO_DENEGADO', 403);
      const t = REC(await tx.get(tRef));
      demand(!!t, 'TAREA_NO_EXISTE', 404);
      demand(hasAccreditedVisorOrigin(t), 'ORIGEN_VISOR_REQUERIDO', 403);
      demand(!REC(await tx.get(snapRef)), 'CAPTURA_YA_EXISTE', 409);

      if (supersedes) {
        const prevSnap = REC(await tx.get(root.collection('lienzo_capturas').doc(supersedes)));
        demand(!!prevSnap && prevSnap.ticketId === tid, 'PREDECESOR_NO_EXISTE', 404);
      }

      let deduplicated = false;
      if (img && objRef) {
        const existingObj = REC(await tx.get(objRef));
        if (existingObj) {
          deduplicated = true;
        } else {
          tx.create(objRef, {
            sha256: img.sha256,
            mimeType: img.mimeType,
            base64: img.base64,
            byteLength: img.byteLength,
            projectId: input.projectId,
            createdAt: now(),
            createdBy: uid
          });
        }
      }

      const snapDoc = {
        schema: 'EDT-LIENZO/1',
        snapshotId,
        supersedes,
        ticketId: tid,
        pageId,
        baseVersion,
        at: now(),
        actorId: uid,
        sha256: img ? img.sha256 : null,
        mimeType: img ? img.mimeType : null,
        size,
        status: capturePending ? 'pendiente' : 'disponible',
        isolatedRegion,
        ...(restricted ? { restricted: true } : {}),
        targets,
        relations
      };
      tx.create(snapRef, snapDoc);
      tx.create(root.collection('eventos').doc(evId()), {
        actorUid: uid,
        ticket: tid,
        event: capturePending
          ? `Captura pendiente registrada en lienzo (${pageId})`
          : `Captura de lienzo guardada (${pageId} · ${img.sha256.slice(0, 8)})`,
        at: now()
      });
      return {
        ok: true,
        schema: 'EDT-LIENZO/1',
        snapshotId,
        sha256: snapDoc.sha256,
        status: snapDoc.status,
        deduplicated,
        at: snapDoc.at
      };
    });
  }

  if (input.action === 'leerLienzoTicketEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 1);
    demand(TID.test(tid), 'SOLICITUD_INVALIDA');
    const grantId = input.grantId ? TXT(input.grantId, 80, 1) : '';
    const root = roots.doc(input.projectId);
    const pDoc = REC(await root.get());
    const gDoc = grantId && /^[a-zA-Z0-9._-]{1,80}$/.test(grantId)
      ? REC(await root.collection('vinculos').doc(grantId).get())
      : null;
    demand(CAN_READ(pDoc, uid, gDoc), 'ACCESO_DENEGADO', 403);

    const t = REC(await root.collection('tickets').doc(tid).get());
    demand(!!t, 'TAREA_NO_EXISTE', 404);
    if (!hasAccreditedVisorOrigin(t)) {
      return { ok: true, eligible: false, reason: 'SIN_ORIGEN_VISOR' };
    }

    const plan = await resolveServerPlan({ db, pDoc, uid, now });
    const [allTicketDocs, allSnapDocs] = await Promise.all([
      readAllCollectionDocs(root.collection('tickets'), 250, 20),
      readAllCollectionDocs(root.collection('lienzo_capturas'), 250, 20)
    ]);
    const allTickets = allTicketDocs.map(d => ({ ...(d.data() || {}), id: d.id }));
    const allSnapshots = allSnapDocs.map(d => ({ ...(d.data() || {}), snapshotId: d.id }));
    const ticketSnapshots = allSnapshots
      .filter(s => s.ticketId === tid)
      .sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0));

    if (plan.tier !== 'mensual') {
      const winner = selectFreeTierSnapshot({
        ticketId: tid,
        ticketSnapshots,
        allTickets,
        allSnapshots,
        uid,
        pDoc
      });
      if (!winner) {
        return {
          ok: true,
          schema: 'EDT-LIENZO/1',
          eligible: true,
          plan: 'gratis',
          available: false,
          reason: 'CAPTURA_AUSENTE',
          snapshot: null
        };
      }
      const s = winner.snapshot;
      return {
        ok: true,
        schema: 'EDT-LIENZO/1',
        eligible: true,
        plan: 'gratis',
        available: true,
        pageId: winner.pageId,
        ticketCount: winner.ticketCount,
        snapshot: {
          snapshotId: s.snapshotId,
          pageId: s.pageId,
          baseVersion: s.baseVersion,
          at: s.at,
          size: s.size,
          sha256: s.sha256,
          status: s.status
        }
      };
    }

    // Plan mensual: páginas vinculadas, capturas por fecha, áreas seleccionables, explicación y mapa
    const visibleTicketSnaps = ticketSnapshots.filter(s => pageVisibleForCaller(s, uid, pDoc));
    const pageTicketSets = new Map();
    for (const s of visibleTicketSnaps) {
      if (s.pageId && !pageTicketSets.has(s.pageId)) pageTicketSets.set(s.pageId, new Set());
    }
    for (const tk of allTickets) {
      for (const vl of Array.isArray(tk.visualLinks) ? tk.visualLinks : []) {
        if (!vl || vl.status === 'reemplazado') continue;
        const pid = normalizePageId(vl.pageId || vl.path || '');
        if (pid && pageTicketSets.has(pid)) pageTicketSets.get(pid).add(tk.id);
      }
    }
    for (const s of allSnapshots) {
      if (s?.pageId && pageTicketSets.has(s.pageId) && pageVisibleForCaller(s, uid, pDoc) && s.status !== 'retirada') {
        pageTicketSets.get(s.pageId).add(s.ticketId);
      }
    }

    const pages = [...pageTicketSets.entries()]
      .map(([pageId, set]) => ({
        pageId,
        ticketCount: set.size,
        snapshotIds: visibleTicketSnaps.filter(s => s.pageId === pageId).map(s => s.snapshotId)
      }))
      .sort((a, b) => b.ticketCount - a.ticketCount || a.pageId.localeCompare(b.pageId));

    return {
      ok: true,
      schema: 'EDT-LIENZO/1',
      eligible: true,
      plan: 'mensual',
      available: visibleTicketSnaps.length > 0,
      pages,
      snapshots: visibleTicketSnaps.map(s => ({
        schema: 'EDT-LIENZO/1',
        snapshotId: s.snapshotId,
        supersedes: s.supersedes || null,
        ticketId: s.ticketId,
        pageId: s.pageId,
        baseVersion: s.baseVersion,
        at: s.at,
        actorId: s.actorId,
        sha256: s.sha256,
        mimeType: s.mimeType || null,
        size: s.size || [0, 0],
        status: s.status,
        isolatedRegion: Boolean(s.isolatedRegion),
        targets: Array.isArray(s.targets) ? s.targets : [],
        relations: Array.isArray(s.relations) ? s.relations : []
      }))
    };
  }

  if (input.action === 'leerImagenLienzoEdt') {
    demand(typeof input.projectId === 'string' && PID.test(input.projectId), 'SOLICITUD_INVALIDA');
    const tid = TXT(input.ticketId, 64, 1);
    const snapshotId = TXT(input.snapshotId, 64, 1);
    demand(TID.test(tid) && TID.test(snapshotId), 'SOLICITUD_INVALIDA');
    const grantId = input.grantId ? TXT(input.grantId, 80, 1) : '';
    const root = roots.doc(input.projectId);
    const pDoc = REC(await root.get());
    const gDoc = grantId && /^[a-zA-Z0-9._-]{1,80}$/.test(grantId)
      ? REC(await root.collection('vinculos').doc(grantId).get())
      : null;
    demand(CAN_READ(pDoc, uid, gDoc), 'ACCESO_DENEGADO', 403);

    const t = REC(await root.collection('tickets').doc(tid).get());
    demand(!!t, 'TAREA_NO_EXISTE', 404);
    demand(hasAccreditedVisorOrigin(t), 'ORIGEN_VISOR_REQUERIDO', 403);

    const snap = REC(await root.collection('lienzo_capturas').doc(snapshotId).get());
    if (!snap || snap.ticketId !== tid || !pageVisibleForCaller(snap, uid, pDoc)) {
      return { ok: true, available: false, verified: false, reason: 'CAPTURA_AUSENTE' };
    }
    if (snap.status === 'pendiente' || !HEX64.test(snap.sha256 || '')) {
      return { ok: true, available: false, verified: false, reason: snap.status === 'pendiente' ? 'CAPTURA_PENDIENTE' : 'CAPTURA_AUSENTE' };
    }

    const plan = await resolveServerPlan({ db, pDoc, uid, now });
    if (plan.tier !== 'mensual') {
      const [allTicketDocs, allSnapDocs] = await Promise.all([
        readAllCollectionDocs(root.collection('tickets'), 250, 20),
        readAllCollectionDocs(root.collection('lienzo_capturas'), 250, 20)
      ]);
      const allTickets = allTicketDocs.map(d => ({ ...(d.data() || {}), id: d.id }));
      const allSnapshots = allSnapDocs.map(d => ({ ...(d.data() || {}), snapshotId: d.id }));
      const winner = selectFreeTierSnapshot({
        ticketId: tid,
        ticketSnapshots: allSnapshots.filter(s => s.ticketId === tid),
        allTickets,
        allSnapshots,
        uid,
        pDoc
      });
      demand(winner && winner.snapshot.snapshotId === snapshotId, 'PLAN_REQUERIDO', 403);
    }

    const obj = REC(await root.collection('lienzo_objetos').doc(snap.sha256).get());
    if (!obj || typeof obj.base64 !== 'string' || !obj.base64) {
      return { ok: true, available: false, verified: false, reason: 'CAPTURA_AUSENTE' };
    }
    const bytes = Buffer.from(obj.base64, 'base64');
    const actualSha = createHash('sha256').update(bytes).digest('hex');
    if (actualSha !== snap.sha256) {
      return { ok: true, available: false, verified: false, reason: 'HUELLA_INVALIDA' };
    }
    const mime = obj.mimeType === 'image/webp' ? 'image/webp' : 'image/png';
    return {
      ok: true,
      available: true,
      verified: true,
      snapshotId,
      sha256: snap.sha256,
      mimeType: mime,
      dataUrl: `data:${mime};base64,${obj.base64}`
    };
  }

  return null;
}
