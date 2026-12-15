const round4 = n => Math.round(n * 10000) / 10000;
const clamp01 = n => Math.min(1, Math.max(0, Number(n) || 0));
const SECRET_KEY_RE = /(token|secret|pass|auth|cookie|session|apikey|api_key|key|pat)/i;
const DOM_DUMP_RE = /<\s*(?:!doctype|html|head|body|script)\b/i;
const DATA_IMG_RE = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function normalizeBox(box) {
  if (!box || typeof box !== 'object') return null;
  const x = round4(clamp01(box.x));
  const y = round4(clamp01(box.y));
  const w = round4(Math.min(1 - x, clamp01(box.w)));
  const h = round4(Math.min(1 - y, clamp01(box.h)));
  if (w <= 0 || h <= 0) return null;
  return { x, y, w, h };
}

export function sanitizeSettings(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Object.keys(out).length >= 12) break;
    const key = String(k || '').trim().slice(0, 40);
    if (!key || SECRET_KEY_RE.test(key)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[key] = round4(v);
    else if (typeof v === 'boolean') out[key] = v;
    else if (typeof v === 'string' && !DOM_DUMP_RE.test(v)) out[key] = v.trim().slice(0, 120);
  }
  return out;
}

export function normalizeResourceRef(r, idx = 0) {
  if (typeof r === 'string') {
    const path = r.trim().slice(0, 220);
    if (!path) return null;
    const name = path.split('/').pop() || path;
    return { id: `res_${idx + 1}`, name: name.slice(0, 120), path, kind: 'local', required: true };
  }
  if (!r || typeof r !== 'object') return null;
  const path = String(r.path || r.name || '').trim().slice(0, 220);
  if (!path) return null;
  const name = String(r.name || path.split('/').pop() || path).trim().slice(0, 120);
  const id = String(r.id || `res_${idx + 1}`).trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64) || `res_${idx + 1}`;
  const kind = ['local', 'project', 'version'].includes(r.kind) ? r.kind : 'local';
  return { id, name, path, kind, required: r.required !== false };
}

export function normalizeEvidence(raw = {}, ctx = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('EVIDENCIA_INVALIDA');
  if ('outerHTML' in raw || 'innerHTML' in raw || 'dom' in raw || 'html' in raw) {
    throw new Error('DOM_COMPLETO_PROHIBIDO');
  }
  const observed = String(raw.observed ?? '').trim().slice(0, 1500);
  const hypothesis = String(raw.hypothesis ?? '').trim().slice(0, 1500);
  if (!observed) throw new Error('OBSERVADO_REQUERIDO');
  if (DOM_DUMP_RE.test(observed) || DOM_DUMP_RE.test(hypothesis)) throw new Error('DOM_COMPLETO_PROHIBIDO');

  const idRaw = String(raw.id || '').trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 64);
  const id = idRaw || `ev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const regionRect = raw.regionRect ? normalizeBox(raw.regionRect) : null;
  const redactions = Array.isArray(raw.redactions)
    ? raw.redactions.slice(0, 12).map(normalizeBox).filter(Boolean)
    : [];
  let capture = null;
  if (raw.capture !== undefined && raw.capture !== null && raw.capture !== '') {
    const dataUrl = String(raw.capture).trim();
    if (!DATA_IMG_RE.test(dataUrl) || dataUrl.length > 120000) throw new Error('CAPTURA_INVALIDA');
    capture = dataUrl;
  }
  const resources = Array.isArray(raw.resources)
    ? raw.resources.slice(0, 12).map((r, i) => normalizeResourceRef(r, i)).filter(Boolean)
    : [];

  return {
    schema: 'EDT-EV/1',
    id,
    observed,
    hypothesis,
    route: String(raw.route ?? ctx.route ?? ctx.path ?? '').trim().slice(0, 240),
    view: String(raw.view ?? ctx.view ?? '').trim().slice(0, 80),
    version: String(raw.version ?? ctx.version ?? '').trim().slice(0, 80),
    pieceRef: String(raw.pieceRef ?? ctx.pieceRef ?? '').trim().slice(0, 160),
    scale: {
      x: Number.isFinite(Number(raw.scale?.x)) ? round4(Number(raw.scale.x)) : 1,
      y: Number.isFinite(Number(raw.scale?.y)) ? round4(Number(raw.scale.y)) : 1
    },
    settings: sanitizeSettings(raw.settings),
    ...(regionRect ? {
      regionRect: {
        ...regionRect,
        canvasWidth: Math.max(0, Math.round(Number(raw.regionRect?.canvasWidth) || 0)),
        canvasHeight: Math.max(0, Math.round(Number(raw.regionRect?.canvasHeight) || 0))
      }
    } : {}),
    redactions,
    capture,
    resources
  };
}

export function prepareCaptureDraft({ sourceWidth = 0, sourceHeight = 0, regionRect = null, redactions = [], renderCropped = null } = {}) {
  let crop = regionRect ? normalizeBox(regionRect) : { x: 0, y: 0, w: 1, h: 1 };
  let masks = Array.isArray(redactions) ? redactions.map(normalizeBox).filter(Boolean) : [];
  let discarded = false;

  const setCrop = (next) => {
    const norm = normalizeBox(next);
    if (!norm) return false;
    crop = norm;
    discarded = false;
    return true;
  };
  const addRedaction = (box) => {
    const norm = normalizeBox(box);
    if (!norm || masks.length >= 12) return false;
    masks.push(norm);
    return true;
  };
  const clearRedactions = () => { masks = []; };
  const discard = () => { discarded = true; masks = []; };
  const restore = () => { discarded = false; };

  const preview = () => {
    if (discarded || !crop) return { discarded: true, crop: null, redactions: [], capture: null };
    const capture = typeof renderCropped === 'function'
      ? renderCropped({ crop, redactions: masks.map(m => ({ ...m })), sourceWidth, sourceHeight })
      : null;
    return {
      discarded: false,
      crop: { ...crop, canvasWidth: Math.max(0, Math.round(sourceWidth)), canvasHeight: Math.max(0, Math.round(sourceHeight)) },
      redactions: masks.map(m => ({ ...m })),
      capture
    };
  };

  return { setCrop, addRedaction, clearRedactions, discard, restore, preview };
}

export function auditEvidenceResources(evidence, available = []) {
  const refs = Array.isArray(evidence?.resources) ? evidence.resources : [];
  const hasFn = typeof available === 'function'
    ? available
    : (() => {
        const set = new Set((Array.isArray(available) ? available : [...(available || [])]).map(x => String(x || '').trim().toLowerCase()));
        return (ref) => set.has(ref.path.toLowerCase()) || set.has(ref.name.toLowerCase()) || set.has(ref.id.toLowerCase());
      })();
  const missing = refs.filter(r => r.required !== false && !hasFn(r));
  const message = missing.length
    ? 'Recurso local ausente: ' + missing.map(m => m.path || m.name).join(', ')
    : '';
  return { ok: missing.length === 0, missing, message };
}

export function createEvidenceForm({ el, preset = {} }) {
  const region0 = preset.regionRect || null;
  const draft = prepareCaptureDraft({
    sourceWidth: region0?.canvasWidth || 0,
    sourceHeight: region0?.canvasHeight || 0,
    regionRect: region0,
    renderCropped: preset.renderCropped || null
  });
  let attachedCapture = preset.capture || null;

  const obsIn = el('textarea', { value: preset.observed || '', placeholder: 'Lo observado directamente (hechos visibles)...', style: 'min-height:54px' });
  const hypIn = el('textarea', { value: preset.hypothesis || '', placeholder: 'Hipótesis o causa probable (opcional, separada de lo observado)...', style: 'min-height:46px' });
  const pieceIn = el('input', { type: 'text', value: preset.pieceRef || '', placeholder: 'Referencia de pieza (ej. FAB-03 · vera-cuello-45)' });
  const viewIn = el('input', { type: 'text', value: preset.view || '', placeholder: 'Vista (ej. vera-45deg)' });
  const resIn = el('input', { type: 'text', value: (preset.resources || []).map(r => typeof r === 'string' ? r : r.path).join(', '), placeholder: 'Recursos locales (ej. vera_45deg.png, rig.json)' });
  const cropIn = el('input', { type: 'text', value: region0 ? `${region0.x},${region0.y},${region0.w},${region0.h}` : '0,0,1,1', placeholder: 'Recorte x,y,w,h (0..1)' });
  const statusEl = el('small', { cls: 'muted' }, attachedCapture ? 'Captura lista (puedes recortar, ocultar datos o descartar).' : 'Captura opcional sin adjuntar.');

  const applyCrop = () => {
    const parts = cropIn.value.split(',').map(v => Number(v.trim()));
    if (parts.length === 4 && draft.setCrop({ x: parts[0], y: parts[1], w: parts[2], h: parts[3] })) {
      const p = draft.preview();
      if (p.capture) attachedCapture = p.capture;
      statusEl.replaceChildren(`Recorte aplicado (${p.crop.x}, ${p.crop.y}, ${p.crop.w}×${p.crop.h}) · ${p.redactions.length} zona(s) oculta(s).`);
    }
  };
  const addMask = () => {
    draft.addRedaction({ x: 0.05, y: 0.05, w: 0.35, h: 0.14 });
    const p = draft.preview();
    if (p.capture) attachedCapture = p.capture;
    statusEl.replaceChildren(`Datos ocultos aplicados: ${p.redactions.length} máscara(s).`);
  };
  const discardCapture = () => {
    draft.discard();
    attachedCapture = null;
    statusEl.replaceChildren('Captura descartada (solo se guardará el registro si escribes lo observado).');
  };

  const node = el('details', { cls: 'ev-item' },
    el('summary', { style: 'cursor:pointer;font-weight:600' }, 'Evidencia revisable (opcional)'),
    el('div', { cls: 'stack', style: 'margin-top:8px' },
      el('label', { cls: 'field-lbl' }, 'Observado'),
      obsIn,
      el('label', { cls: 'field-lbl' }, 'Hipótesis (separada)'),
      hypIn,
      el('div', { cls: 'row-gap' }, pieceIn, viewIn),
      resIn,
      el('div', { cls: 'row-gap' },
        cropIn,
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: applyCrop } }, 'Recortar'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: addMask } }, 'Ocultar datos'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: discardCapture } }, 'Descartar captura')
      ),
      statusEl
    )
  );

  const build = () => {
    const obs = obsIn.value.trim();
    if (!obs) return null;
    const p = draft.preview();
    const resources = resIn.value.split(',').map(x => x.trim()).filter(Boolean);
    return normalizeEvidence({
      observed: obs,
      hypothesis: hypIn.value.trim(),
      route: preset.route || '',
      view: viewIn.value.trim() || preset.view || '',
      version: preset.version || '',
      pieceRef: pieceIn.value.trim(),
      scale: preset.scale || { x: 1, y: 1 },
      settings: preset.settings || {},
      ...(p.crop ? { regionRect: p.crop } : {}),
      redactions: p.redactions || [],
      capture: p.discarded ? null : (p.capture || attachedCapture || null),
      resources
    });
  };

  return { node, build };
}
