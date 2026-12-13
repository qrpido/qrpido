export const DICT = {
  tag_live: { es: 'Espacio vivo', en: 'Live workspace' },
  eyebrow: { es: 'LABORATORIO DE PROYECTOS', en: 'PROJECT LAB' },
  hero_title: { es: 'De una idea a una entrega.', en: 'From idea to delivery.' },
  hero_sub: { es: 'Organiza misiones, coordina agentes y valida resultados desde tu teléfono.', en: 'Organize missions, coordinate agents, and verify results from your phone.' },
  btn_google: { es: 'Continuar con Google', en: 'Continue with Google' },
  alt_email: { es: 'Usar correo y contraseña', en: 'Use email and password' },
  ph_email: { es: 'Correo electrónico', en: 'Email address' },
  ph_pass: { es: 'Contraseña', en: 'Password' },
  btn_email_go: { es: 'Entrar con correo', en: 'Sign in with email' },
  btn_toggle_reg: { es: 'Crear cuenta con correo', en: 'Create account with email' },
  btn_reset_pass: { es: 'Olvidé mi contraseña', en: 'Forgot password' },
  btn_retry: { es: 'Reintentar', en: 'Retry' },
  btn_logout: { es: 'Cerrar sesión', en: 'Sign out' },
  auth_checking: { es: 'Comprobando sesión…', en: 'Checking session…' },
  nav_inicio: { es: 'Inicio', en: 'Home' },
  nav_proyecto: { es: 'Misiones', en: 'Missions' },
  nav_agentes: { es: 'Agentes', en: 'Agents' },
  nav_vivo: { es: 'En vivo', en: 'Live' },
  hdr_sub_live: { es: 'GEOKATU · ESPACIO VIVO', en: 'GEOKATU · LIVE SPACE' },
  hdr_agentes: { es: 'Agentes', en: 'Agents' },
  hdr_vivo: { es: 'Vista en vivo', en: 'Live view' },
  mission_one: { es: '{n} misión', en: '{n} mission' },
  mission_many: { es: '{n} misiones', en: '{n} missions' },
  btn_new_proj: { es: '+ Nuevo proyecto', en: '+ New project' },
  btn_import_json: { es: 'Importar JSON', en: 'Import JSON' },
  my_projects: { es: 'Mis proyectos ({n})', en: 'My projects ({n})' },
  no_proj_title: { es: 'Sin proyecto abierto', en: 'No project open' },
  no_proj_sub: { es: 'Elige uno desde Inicio para ver su riel de misiones.', en: 'Pick one from Home to view its mission rail.' },
  go_home: { es: 'Ir a Inicio', en: 'Go to Home' },
  no_tickets: { es: 'Sin tickets. Pulsa + Ticket arriba.', en: 'No tickets yet. Tap + Ticket above.' },
  tab_obj: { es: 'Objetivo', en: 'Goal' },
  tab_elem: { es: 'Elementos', en: 'Assets' },
  tab_bit: { es: 'Bitácora', en: 'Log' },
  lbl_state: { es: 'Estado', en: 'Status' },
  lbl_goal: { es: 'Meta', en: 'Goal' },
  no_goal: { es: 'Sin meta descrita.', en: 'No goal described yet.' },
  lbl_criteria: { es: 'Criterios de cierre', en: 'Acceptance criteria' },
  no_criteria: { es: 'Sin criterios.', en: 'No criteria yet.' },
  approved_prog: { es: '{done} de {total} aprobadas ({pct}%)', en: '{done} of {total} approved ({pct}%)' },
  delivery_ready: { es: 'Entrega lista para revisar', en: 'Delivery ready for review' },
  btn_approve: { es: 'Me gusta (Aprobar)', en: 'Looks good (Approve)' },
  btn_changes: { es: 'Quiero cambiar algo', en: 'Request changes' },
  no_assets: { es: 'Aún no hay elementos registrados.', en: 'No assets recorded yet.' },
  ph_asset: { es: 'Añadir ruta, commit o enlace de elemento…', en: 'Add file path, commit, or asset link…' },
  btn_add: { es: 'Añadir', en: 'Add' },
  ph_comment: { es: 'Escribe un comentario, avance o referencia de evidencia…', en: 'Write a comment, update, or evidence link…' },
  btn_comment: { es: 'Comentar', en: 'Comment' },
  btn_save_proof: { es: 'Guardar evidencia', en: 'Save evidence' },
  lbl_proof: { es: 'Evidencia vigente', en: 'Current evidence' },
  lbl_notes: { es: 'Notas', en: 'Notes' },
  btn_close: { es: 'Cerrar', en: 'Close' },
  seg_owner: { es: 'Invitar y asignar', en: 'Invite & assign' },
  seg_exec: { es: 'Modo ejecutor', en: 'Executor mode' },
  bridge_title: { es: 'Puente Drive · EDT-BRIDGE/1', en: 'Drive Bridge · EDT-BRIDGE/1' },
  bridge_sub: { es: 'Conecta agentes externos mediante carpetas en Google Drive con aislamiento por cuenta.', en: 'Connect external agents via Google Drive folders with per-account isolation.' },
  bridge_gen: { es: 'Generar llave', en: 'Generate key' },
  bridge_refresh: { es: 'Actualizar', en: 'Refresh' },
  bridge_active: { es: 'Activa', en: 'Active' },
  bridge_revoked: { es: 'Revocada', en: 'Revoked' },
  bridge_revoke: { es: 'Revocar', en: 'Revoke' },
  st_pendiente: { es: 'Pendiente', en: 'Pending' },
  st_activo: { es: 'En curso', en: 'In progress' },
  st_en_curso: { es: 'En curso', en: 'In progress' },
  st_revision: { es: 'Por revisar', en: 'In review' },
  st_en_revision: { es: 'Por revisar', en: 'In review' },
  st_bloqueado: { es: 'Bloqueado', en: 'Blocked' },
  st_aprobado: { es: 'Aprobado', en: 'Approved' },
  st_hecho: { es: 'Aprobado', en: 'Done' }
};

let currentLang = (typeof localStorage !== 'undefined' && localStorage.getItem('edt_lang')) || 'es';
if (currentLang !== 'es' && currentLang !== 'en') currentLang = 'es';

export function getLang() { return currentLang; }

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'es';
  if (typeof localStorage !== 'undefined') localStorage.setItem('edt_lang', currentLang);
  if (typeof document !== 'undefined') document.documentElement.lang = currentLang;
  return currentLang;
}

export function t(key, vars = {}) {
  const entry = DICT[key];
  let out = entry ? (entry[currentLang] || entry.es) : key;
  for (const [k, v] of Object.entries(vars)) out = out.replaceAll('{' + k + '}', String(v));
  return out;
}

export function tCount(n, oneKey, manyKey) {
  return t(Number(n) === 1 ? oneKey : manyKey, { n });
}

export function stateLabel(state) {
  const k = 'st_' + state;
  return DICT[k] ? t(k) : state;
}

export function applyStaticI18n(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  document.documentElement.lang = currentLang;
  for (const node of root.querySelectorAll('[data-i18n]')) {
    node.textContent = t(node.getAttribute('data-i18n'));
  }
  for (const node of root.querySelectorAll('[data-i18n-ph]')) {
    node.setAttribute('placeholder', t(node.getAttribute('data-i18n-ph')));
  }
  const bAuth = root.getElementById ? root.getElementById('btn-lang-auth') : null;
  if (bAuth) bAuth.textContent = currentLang === 'es' ? 'EN' : 'ES';
}
