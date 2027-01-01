import { elementScreenGeometry, relativeRectToScreen } from './annotator.mjs';
import { disambiguateFrames, disambiguateCandidates, findMovedByStableAttr } from './inspector-anchor.mjs';

const ALLOWED_ROUTE_RE = /^\/(?:[a-zA-Z0-9._~!$&'()*+,;=:@%/-]*)?(?:\?[a-zA-Z0-9._~!$&'()*+,;=:@%/?-]*)?(?:#[a-zA-Z0-9._~!$&'()*+,;=:@%/?-]*)?$/;
const CTRL_RE = /[\u0000-\u001f\u007f]/;
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function sanitizeInternalRoute(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 300 || CTRL_RE.test(s)) return null;
  if (SCHEME_RE.test(s) || s.startsWith('//') || s.includes('\\')) return null;
  if (!s.startsWith('/') || !ALLOWED_ROUTE_RE.test(s)) return null;
  const pathOnly = s.split(/[?#]/, 1)[0];
  const segments = pathOnly.split('/');
  if (segments.some(seg => seg === '..' || seg === '.')) return null;
  return s;
}

const cleanLeafSelector = (sel) => {
  const parts = String(sel || '').split('→').map(x => x.trim()).filter(Boolean);
  return parts.length ? parts[parts.length - 1] : '';
};

const normText = (v) => String(v || '').replace(/\s+/g, ' ').trim().toLowerCase();

const safeQueryAll = (doc, sel) => {
  if (!doc || !sel || typeof doc.querySelectorAll !== 'function') return [];
  try { return [...doc.querySelectorAll(sel)]; } catch { return []; }
};

export function resolveFrameChain(rootDoc, frameChain = [], rootFrames = [], frameMeta = []) {
  let doc = rootDoc;
  const frames = [...rootFrames];
  if (!doc) return { ok: false, reason: 'frame_inaccessible', doc: null, frames, failedAt: 'root' };
  const chain = Array.isArray(frameChain) ? frameChain.map(f => String(f || '').trim()).filter(Boolean) : [];
  for (let i = 0; i < chain.length; i++) {
    const sel = chain[i];
    const hits = safeQueryAll(doc, sel);
    if (!hits.length) {
      return { ok: false, reason: 'frame_missing', doc: null, frames, failedAt: sel };
    }
    let frame = hits[0];
    if (hits.length > 1) {
      const resolvedFrame = disambiguateFrames(hits, Array.isArray(frameMeta) ? frameMeta[i] : null);
      if (!resolvedFrame) {
        return { ok: false, reason: 'ambiguous_frame', doc: null, frames, failedAt: sel, matchCount: hits.length };
      }
      frame = resolvedFrame;
    }
    let childDoc = null;
    try { childDoc = frame.contentDocument || null; } catch { childDoc = null; }
    if (!childDoc) {
      return { ok: false, reason: 'frame_inaccessible', doc: null, frames, failedAt: sel };
    }
    frames.push(frame);
    doc = childDoc;
  }
  return { ok: true, reason: 'ok', doc, frames };
}

export function resolveTargetWithIdentity({
  rootDoc,
  rootFrames = [],
  link = {},
  evidence = null,
  currentVersion = '',
  allowVersionDrift = false
} = {}) {
  const safeRoute = link.path ? sanitizeInternalRoute(link.path) : '/';
  if (link.path && !safeRoute) {
    return { ok: false, reason: 'route_not_allowed', route: link.path, originalLink: link, originalEvidence: evidence, canReassign: false };
  }

  const expectedVersion = String(link.version || evidence?.version || '').trim();
  const actualVersion = String(currentVersion || '').trim();
  const versionMismatch = Boolean(expectedVersion && actualVersion && expectedVersion !== actualVersion);

  const chainRes = resolveFrameChain(rootDoc, link.frameChain || [], rootFrames, link.anchor?.frameMeta || link.frameMeta || []);
  if (!chainRes.ok) {
    return {
      ok: false,
      reason: versionMismatch ? 'version_mismatch' : chainRes.reason,
      failedAt: chainRes.failedAt,
      expectedVersion,
      actualVersion,
      versionMismatch,
      originalLink: link,
      originalEvidence: evidence,
      canReassign: true
    };
  }

  const doc = chainRes.doc;
  const frames = chainRes.frames;
  const leaf = cleanLeafSelector(link.selector);
  const compId = String(link.componentId || '').trim();
  const expectedLabel = normText(link.label);

  const bySelector = leaf ? safeQueryAll(doc, leaf) : [];
  const byCompId = compId ? safeQueryAll(doc, `[data-edt-id="${compId.replace(/"/g, '\\"')}"]`) : [];

  let target = null;
  let moved = false;
  let matchedBy = 'selector';

  if (bySelector.length === 1) {
    const candidate = bySelector[0];
    const actualComp = String(candidate.getAttribute?.('data-edt-id') || '').trim();
    const actualLabel = normText(candidate.innerText || candidate.getAttribute?.('aria-label') || candidate.getAttribute?.('placeholder') || '');
    if (compId && actualComp && actualComp !== compId) {
      return {
        ok: false,
        reason: versionMismatch ? 'version_mismatch' : 'identity_mismatch',
        expectedVersion,
        actualVersion,
        versionMismatch,
        candidate,
        originalLink: link,
        originalEvidence: evidence,
        canReassign: true
      };
    }
    if (!compId && expectedLabel && actualLabel && actualLabel !== expectedLabel && !actualLabel.includes(expectedLabel) && !expectedLabel.includes(actualLabel)) {
      return {
        ok: false,
        reason: versionMismatch ? 'version_mismatch' : 'identity_mismatch',
        expectedVersion,
        actualVersion,
        versionMismatch,
        candidate,
        originalLink: link,
        originalEvidence: evidence,
        canReassign: true
      };
    }
    target = candidate;
  } else if (bySelector.length > 1) {
    const disamb = disambiguateCandidates(bySelector, link);
    if (disamb?.target) {
      target = disamb.target;
      matchedBy = disamb.matchedBy;
    }
    if (!target) {
      return {
        ok: false,
        reason: 'ambiguous_selector',
        anchorStatus: 'ambiguous',
        selector: leaf,
        matchCount: bySelector.length,
        expectedVersion,
        actualVersion,
        versionMismatch,
        originalLink: link,
        originalEvidence: evidence,
        canReassign: true
      };
    }
  } else if (byCompId.length === 1) {
    target = byCompId[0];
    moved = true;
    matchedBy = 'component_id';
  } else {
    const movedStable = findMovedByStableAttr(doc, link.anchor);
    if (movedStable) {
      target = movedStable;
      moved = true;
      matchedBy = 'stable_attr';
    } else {
      return {
        ok: false,
        reason: versionMismatch ? 'version_mismatch' : 'element_not_found',
        obsolete: true,
        anchorStatus: 'obsolete',
        selector: leaf,
        expectedVersion,
        actualVersion,
        versionMismatch,
        originalLink: link,
        originalEvidence: evidence,
        canReassign: true
      };
    }
  }

  const regionRect = link.regionRect || evidence?.regionRect || null;
  const screenRect = regionRect
    ? relativeRectToScreen(regionRect, target, frames)
    : elementScreenGeometry(target, frames).visible;

  if (moved) {
    return {
      ok: false,
      reason: 'element_moved',
      selector: leaf,
      candidate: target,
      frames,
      screenRect,
      expectedVersion,
      actualVersion,
      versionMismatch,
      originalLink: link,
      originalEvidence: evidence,
      canReassign: true
    };
  }

  if (versionMismatch && !allowVersionDrift) {
    return {
      ok: false,
      reason: 'version_mismatch',
      selector: leaf,
      candidate: target,
      frames,
      screenRect,
      expectedVersion,
      actualVersion,
      versionMismatch: true,
      originalLink: link,
      originalEvidence: evidence,
      canReassign: true
    };
  }

  return {
    ok: true,
    reason: 'verified',
    anchorStatus: 'valid',
    matchedBy,
    route: safeRoute,
    target,
    frames,
    regionRect,
    screenRect,
    expectedVersion,
    actualVersion,
    versionMismatch,
    originalLink: link,
    originalEvidence: evidence
  };
}

export function appendCorrectedReference(existingLinks = [], { originalId, newLink, reason = '', at = new Date().toISOString() } = {}) {
  if (!originalId || !newLink || typeof newLink !== 'object' || !String(newLink.selector || '').trim()) {
    throw new Error('CORRECCION_INVALIDA');
  }
  const list = Array.isArray(existingLinks) ? existingLinks.map(x => ({ ...x })) : [];
  const orig = list.find(x => x.id === originalId);
  if (!orig) throw new Error('REFERENCIA_ORIGINAL_NO_EXISTE');
  const nextId = String(newLink.id || `${originalId}_r${list.length + 1}`).trim().slice(0, 64);
  const corrected = {
    ...newLink,
    id: nextId,
    supersedes: originalId,
    correctedAt: String(at).slice(0, 40),
    correctionReason: String(reason || '').trim().slice(0, 240)
  };
  return [...list, corrected];
}
