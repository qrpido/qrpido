// Capa 3 EDT: Anclaje semantico reproducible en iframes (EDT-OPS-05)
// Modulo puro: captura saneada (cero secretos/PII), desempate determinista y deteccion de obsolescencia.

const SECRET_PATTERNS = [
  /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}/g,
  /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{12,})\b/g,
  /([?&](?:token|key|api_?key|secret|auth|password|pass|session|jwt)=)[^&\s#]+/gi,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  /\b(?:\+?\d[\d\s-]{8,}\d)\b/g
];

const SECRET_KEY_RE = /(token|secret|pass|auth|cookie|key|jwt|session|credential|bearer)/i;

export function sanitizeAnchorText(raw, maxLen = 80) {
  let s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  for (const re of SECRET_PATTERNS) {
    s = s.replace(re, (m, p1) => (p1 ? `${p1}[oculto]` : '[oculto]'));
  }
  return s.slice(0, maxLen).trim();
}

export function normAnchorText(raw) {
  return String(raw ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

export function hashAnchorText(raw) {
  const s = normAnchorText(sanitizeAnchorText(raw, 200));
  if (!s) return '';
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function sanitizeFrameSrc(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'about:blank' || s.startsWith('javascript:') || s.startsWith('data:')) return '';
  try {
    const u = new URL(s, 'https://local.invalid');
    const p = u.pathname || '/';
    return p === '/srcdoc' || p === 'srcdoc' ? '' : p.slice(0, 160);
  } catch {
    const pathOnly = s.split(/[?#]/, 1)[0].trim();
    return pathOnly.startsWith('/') ? pathOnly.slice(0, 160) : '';
  }
}

function getAttr(el, name) {
  try { return String(el?.getAttribute?.(name) || '').trim(); } catch { return ''; }
}

function leafSelectorOf(el) {
  if (!el || !el.tagName) return '';
  const tag = String(el.tagName).toLowerCase();
  const esc = (v) => globalThis.CSS?.escape?.(v) ?? v;
  const id = el.id ? '#' + esc(String(el.id).trim()) : '';
  if (id) return tag + id;
  const clsRaw = typeof el.className === 'string' ? el.className.trim() : '';
  const cls = clsRaw
    ? '.' + clsRaw.split(/\s+/).filter((c) => c && !c.startsWith('katu-') && !c.startsWith('is-')).slice(0, 2).join('.')
    : '';
  return tag + cls;
}

function extractStableAttr(el) {
  if (!el) return null;
  const ordered = ['data-edt-id', 'data-testid', 'data-test-id', 'data-id', 'data-key', 'data-commerce-id', 'data-ticket-id', 'id', 'name'];
  for (const attr of ordered) {
    const val = attr === 'id' ? String(el.id || '').trim() : getAttr(el, attr);
    if (!val || SECRET_KEY_RE.test(val) || val.length > 100) continue;
    return { name: attr, value: sanitizeAnchorText(val, 100) };
  }
  return null;
}

function extractNodeText(el) {
  if (!el) return '';
  const raw = el.innerText || el.textContent || getAttr(el, 'aria-label') || getAttr(el, 'placeholder') || getAttr(el, 'title') || '';
  return sanitizeAnchorText(raw, 120);
}

export function describeFrameMeta(frame, index = 0) {
  if (!frame) return null;
  const srcAttr = getAttr(frame, 'src') || String(frame.src || '');
  let winPath = '';
  try {
    const p = frame.contentWindow?.location?.pathname || '';
    if (p && p !== 'srcdoc' && p !== 'blank') winPath = p;
  } catch {}
  return {
    index: Number.isInteger(index) && index >= 0 ? index : 0,
    selector: leafSelectorOf(frame) || 'iframe',
    id: sanitizeAnchorText(frame.id || '', 64),
    name: sanitizeAnchorText(getAttr(frame, 'name'), 64),
    title: sanitizeAnchorText(getAttr(frame, 'title'), 80),
    srcPath: sanitizeFrameSrc(winPath || srcAttr)
  };
}

export function buildSemanticAnchor(el, { frames = [], version = '', revision = '' } = {}) {
  if (!el || !el.tagName) return null;
  const doc = el.ownerDocument || null;
  const win = doc?.defaultView || null;
  const selector = leafSelectorOf(el);
  const text = extractNodeText(el);
  const textHash = hashAnchorText(text);
  const stableAttr = extractStableAttr(el);

  let parentSelector = '';
  let parentKey = '';
  let curParent = el.parentElement || null;
  for (let depth = 0; curParent && depth < 4; depth++) {
    const pTag = String(curParent.tagName || '').toLowerCase();
    if (pTag === 'body' || pTag === 'html') break;
    const pStable = extractStableAttr(curParent);
    const pSel = leafSelectorOf(curParent);
    if (!parentSelector && pSel) parentSelector = pSel;
    if (pStable) {
      parentSelector = pSel || parentSelector;
      parentKey = `${pStable.name}=${pStable.value}`;
      break;
    }
    curParent = curParent.parentElement || null;
  }

  let matchIndex = -1;
  let totalMatches = 0;
  if (doc && selector && typeof doc.querySelectorAll === 'function') {
    try {
      const all = [...doc.querySelectorAll(selector)];
      totalMatches = all.length;
      matchIndex = all.indexOf(el);
    } catch {}
  }

  let nthOfType = 0;
  try {
    if (el.parentElement?.children) {
      const sameTag = [...el.parentElement.children].filter((c) => c.tagName === el.tagName);
      nthOfType = sameTag.indexOf(el) + 1;
    }
  } catch {}

  const viewport = {
    w: Number(win?.innerWidth || globalThis.innerWidth || 0),
    h: Number(win?.innerHeight || globalThis.innerHeight || 0)
  };

  const frameMeta = (Array.isArray(frames) ? frames : [])
    .map((f, idx) => {
      let fIdx = idx;
      try {
        const pDoc = f?.ownerDocument;
        if (pDoc?.querySelectorAll) {
          const allF = [...pDoc.querySelectorAll('iframe, frame')];
          const found = allF.indexOf(f);
          if (found >= 0) fIdx = found;
        }
      } catch {}
      return describeFrameMeta(f, fIdx);
    })
    .filter(Boolean);

  return sanitizeVisualAnchor({
    schema: 'anchor/1',
    tag: String(el.tagName).toLowerCase(),
    selector,
    stableAttr,
    role: sanitizeAnchorText(getAttr(el, 'role'), 40),
    ariaLabel: sanitizeAnchorText(getAttr(el, 'aria-label'), 80),
    textSnippet: text.slice(0, 80),
    textHash,
    parentSelector: sanitizeAnchorText(parentSelector, 120),
    parentKey: sanitizeAnchorText(parentKey, 120),
    matchIndex,
    totalMatches,
    nthOfType,
    viewport,
    frameMeta,
    version: sanitizeAnchorText(version, 48),
    revision: sanitizeAnchorText(revision, 48),
    capturedAt: new Date().toISOString()
  });
}

export function sanitizeVisualAnchor(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {
    schema: 'anchor/1',
    tag: sanitizeAnchorText(raw.tag || '', 32).toLowerCase(),
    selector: sanitizeAnchorText(raw.selector || '', 160),
    role: sanitizeAnchorText(raw.role || '', 40),
    ariaLabel: sanitizeAnchorText(raw.ariaLabel || '', 80),
    textSnippet: sanitizeAnchorText(raw.textSnippet || '', 80),
    textHash: String(raw.textHash || '').replace(/[^a-f0-9]/gi, '').slice(0, 16),
    parentSelector: sanitizeAnchorText(raw.parentSelector || '', 120),
    parentKey: sanitizeAnchorText(raw.parentKey || '', 120),
    matchIndex: Number.isInteger(raw.matchIndex) ? raw.matchIndex : -1,
    totalMatches: Number.isInteger(raw.totalMatches) ? raw.totalMatches : 0,
    nthOfType: Number.isInteger(raw.nthOfType) ? raw.nthOfType : 0
  };
  if (raw.stableAttr && typeof raw.stableAttr === 'object' && raw.stableAttr.name && raw.stableAttr.value && !SECRET_KEY_RE.test(String(raw.stableAttr.name))) {
    out.stableAttr = {
      name: sanitizeAnchorText(raw.stableAttr.name, 40),
      value: sanitizeAnchorText(raw.stableAttr.value, 100)
    };
  }
  if (raw.viewport && typeof raw.viewport === 'object') {
    const w = Number(raw.viewport.w || 0);
    const h = Number(raw.viewport.h || 0);
    if (Number.isFinite(w) && Number.isFinite(h) && (w > 0 || h > 0)) out.viewport = { w: Math.round(w), h: Math.round(h) };
  }
  if (Array.isArray(raw.frameMeta) && raw.frameMeta.length) {
    out.frameMeta = raw.frameMeta.slice(0, 8).map((fm, i) => ({
      index: Number.isInteger(fm?.index) && fm.index >= 0 ? fm.index : i,
      selector: sanitizeAnchorText(fm?.selector || 'iframe', 120),
      id: sanitizeAnchorText(fm?.id || '', 64),
      name: sanitizeAnchorText(fm?.name || '', 64),
      title: sanitizeAnchorText(fm?.title || '', 80),
      srcPath: sanitizeFrameSrc(fm?.srcPath || '')
    }));
  }
  if (raw.version) out.version = sanitizeAnchorText(raw.version, 48);
  if (raw.revision) out.revision = sanitizeAnchorText(raw.revision, 48);
  if (raw.capturedAt) out.capturedAt = String(raw.capturedAt).slice(0, 40);
  return out;
}

export function disambiguateFrames(hits = [], meta = null) {
  if (!Array.isArray(hits) || hits.length <= 1 || !meta || typeof meta !== 'object') return null;
  let pool = [...hits];
  if (meta.srcPath) {
    const bySrc = pool.filter((f) => {
      const fSrc = sanitizeFrameSrc(getAttr(f, 'src') || String(f?.src || '') || f?.contentWindow?.location?.pathname || '');
      return fSrc && fSrc === meta.srcPath;
    });
    if (bySrc.length === 1) return bySrc[0];
    if (bySrc.length > 0) pool = bySrc;
  }
  for (const attr of ['id', 'name', 'title']) {
    if (!meta[attr]) continue;
    const byAttr = pool.filter((f) => {
      const v = attr === 'id' ? String(f?.id || '').trim() : getAttr(f, attr);
      return v && normAnchorText(v) === normAnchorText(meta[attr]);
    });
    if (byAttr.length === 1) return byAttr[0];
    if (byAttr.length > 0) pool = byAttr;
  }
  if (Number.isInteger(meta.index) && meta.index >= 0 && meta.index < hits.length && pool.includes(hits[meta.index])) {
    return hits[meta.index];
  }
  return null;
}

function matchesParentKey(el, parentKey) {
  const eq = String(parentKey || '').indexOf('=');
  if (eq <= 0) return false;
  const k = parentKey.slice(0, eq);
  const v = parentKey.slice(eq + 1);
  let cur = el?.parentElement || null;
  for (let depth = 0; cur && depth < 5; depth++) {
    const actual = k === 'id' ? String(cur.id || '').trim() : getAttr(cur, k);
    if (actual && actual === v) return true;
    cur = cur.parentElement || null;
  }
  return false;
}

function matchesParentContext(el, anchor) {
  if (!anchor?.parentKey && !anchor?.parentSelector) return true;
  if (anchor.parentKey) return matchesParentKey(el, anchor.parentKey);
  let cur = el?.parentElement || null;
  for (let depth = 0; cur && depth < 5; depth++) {
    if (anchor.parentSelector && leafSelectorOf(cur) === anchor.parentSelector) return true;
    cur = cur.parentElement || null;
  }
  return false;
}

export function disambiguateCandidates(candidates = [], link = {}) {
  if (!Array.isArray(candidates) || candidates.length <= 1) return null;
  const anchor = link?.anchor && typeof link.anchor === 'object' ? link.anchor : null;
  const compId = String(link?.componentId || '').trim();

  // 1. data-edt-id exacto
  if (compId) {
    const byComp = candidates.filter((el) => getAttr(el, 'data-edt-id') === compId);
    if (byComp.length === 1) return { target: byComp[0], matchedBy: 'component_id' };
  }

  // 2. Atributo estable del anchor (data-testid, data-id, id, name)
  if (anchor?.stableAttr?.name && anchor?.stableAttr?.value) {
    const { name, value } = anchor.stableAttr;
    const byStable = candidates.filter((el) => {
      const actual = name === 'id' ? String(el?.id || '').trim() : getAttr(el, name);
      return actual === value;
    });
    if (byStable.length === 1) return { target: byStable[0], matchedBy: 'stable_attr' };
  }

  let pool = [...candidates];
  let hasSemanticSignal = false;

  // 3. Texto visible saneado / hash semantico
  const wantHash = String(anchor?.textHash || '').trim();
  const wantText = normAnchorText(anchor?.textSnippet || link?.label || '');
  if (wantHash || wantText) {
    hasSemanticSignal = true;
    const byText = pool.filter((el) => {
      const txt = extractNodeText(el);
      if (wantHash && hashAnchorText(txt) === wantHash) return true;
      const nTxt = normAnchorText(txt);
      return Boolean(wantText && nTxt && (nTxt === wantText || nTxt.includes(wantText) || wantText.includes(nTxt)));
    });
    if (byText.length === 1) return { target: byText[0], matchedBy: 'semantic_text' };
    if (byText.length > 0) pool = byText;
    else return null; // Ningun candidato coincide con el texto esperado -> ambiguo / cambio DOM
  }

  // 4. Contexto de contenedor padre + role/ariaLabel
  if (anchor?.parentKey || anchor?.parentSelector) {
    hasSemanticSignal = true;
    const byParent = pool.filter((el) => matchesParentContext(el, anchor));
    if (byParent.length === 1) return { target: byParent[0], matchedBy: 'semantic_parent' };
    if (byParent.length > 0) pool = byParent;
  }
  if (anchor?.ariaLabel) {
    hasSemanticSignal = true;
    const byAria = pool.filter((el) => normAnchorText(getAttr(el, 'aria-label')) === normAnchorText(anchor.ariaLabel));
    if (byAria.length === 1) return { target: byAria[0], matchedBy: 'semantic_aria' };
    if (byAria.length > 0) pool = byAria;
  }
  if (anchor?.role) {
    hasSemanticSignal = true;
    const byRole = pool.filter((el) => normAnchorText(getAttr(el, 'role')) === normAnchorText(anchor.role));
    if (byRole.length === 1) return { target: byRole[0], matchedBy: 'semantic_role' };
    if (byRole.length > 0) pool = byRole;
  }

  // 5. Indice de desempate solo si el candidato sigue dentro del pool semantico valido
  if (anchor && Number.isInteger(anchor.matchIndex) && anchor.matchIndex >= 0 && anchor.matchIndex < candidates.length) {
    const indexed = candidates[anchor.matchIndex];
    if (pool.includes(indexed) && (hasSemanticSignal || anchor.totalMatches === candidates.length)) {
      return { target: indexed, matchedBy: 'semantic_index' };
    }
  }

  return null;
}

export function findMovedByStableAttr(doc, anchor) {
  if (!doc || typeof doc.querySelectorAll !== 'function' || !anchor?.stableAttr?.name || !anchor?.stableAttr?.value) return null;
  const { name, value } = anchor.stableAttr;
  const safeVal = String(value).replace(/"/g, '\\"');
  try {
    const hits = [...doc.querySelectorAll(`[${name}="${safeVal}"]`)];
    return hits.length === 1 ? hits[0] : null;
  } catch {
    return null;
  }
}
