export const PROJECT_PROFILES = {
  software: {
    id: 'software', icon: '💻',
    label: { es: 'Software / Web', en: 'Software / Web' },
    desc: { es: 'Muestra Vista previa, Inspector, código y agentes.', en: 'Shows Preview, Inspector, code and agents.' },
    showPreview: true, showInspector: true, showAgentPkg: true,
    assetsLabel: { es: 'Archivos / Código', en: 'Files / Code' }
  },
  creativo: {
    id: 'creativo', icon: '🎬',
    label: { es: 'Creativo / Editorial', en: 'Creative / Editorial' },
    desc: { es: 'Enfocado en guiones, capítulos, piezas y entregas sin ruido técnico.', en: 'Focused on scripts, chapters, assets and deliveries without dev clutter.' },
    showPreview: false, showInspector: false, showAgentPkg: true,
    assetsLabel: { es: 'Piezas / Guiones', en: 'Assets / Scripts' }
  },
  operacion: {
    id: 'operacion', icon: '🧭',
    label: { es: 'Operación / Negocio', en: 'Operations / Business' },
    desc: { es: 'Enfocado en checklists, soportes y seguimiento operativo.', en: 'Focused on checklists, proofs and operational tracking.' },
    showPreview: false, showInspector: false, showAgentPkg: true,
    assetsLabel: { es: 'Soportes / Evidencias', en: 'Docs / Proofs' }
  },
  general: {
    id: 'general', icon: '📌',
    label: { es: 'General / Personal', en: 'General / Personal' },
    desc: { es: 'Vista limpia y ligera para cualquier tipo de proyecto.', en: 'Clean lightweight view for any project type.' },
    showPreview: false, showInspector: false, showAgentPkg: false,
    assetsLabel: { es: 'Recursos / Notas', en: 'Resources / Notes' }
  }
};

export function profileKey(uid, projectId) {
  return `edt_proj_profile_v1:${String(uid || 'anon')}:${String(projectId || 'default')}`;
}
export function normalizeProfileId(raw) {
  const k = String(raw || '').trim().toLowerCase();
  return PROJECT_PROFILES[k] ? k : '';
}
export function inferProjectProfile(project) {
  const explicit = normalizeProfileId(project?.profile || project?.perfil);
  if (explicit) return explicit;
  const act = String(project?.activity || project?.nombre || project?.name || '').toLowerCase();
  if (/sitio|web|app|soft|codigo|código|pos|wms|edt|saas|api|dev/.test(act)) return 'software';
  if (/conten|libro|serie|anim|guion|guión|video|creativ|edit|piro|novela/.test(act)) return 'creativo';
  if (/negoc|operac|finca|tienda|venta|admin|organi|comerc/.test(act)) return 'operacion';
  return 'general';
}
export function readProjectProfile(storage, uid, project) {
  const pid = project?.id || project?.projectId || '';
  try {
    const saved = normalizeProfileId(storage?.getItem?.(profileKey(uid, pid)));
    if (saved) return saved;
  } catch {}
  return inferProjectProfile(project);
}
export function saveProjectProfile(storage, uid, projectId, profileId) {
  const valid = normalizeProfileId(profileId) || 'general';
  try { storage?.setItem?.(profileKey(uid, projectId), valid); } catch {}
  return valid;
}
export function getProfileConfig(profileId, lang = 'es') {
  const p = PROJECT_PROFILES[normalizeProfileId(profileId) || 'general'];
  const l = lang === 'en' ? 'en' : 'es';
  return { ...p, labelText: p.label[l], descText: p.desc[l], assetsText: p.assetsLabel[l] };
}
