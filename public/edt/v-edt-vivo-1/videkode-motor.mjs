export const CONFIDENCE_LEVELS = {
  pendiente: { id: 'pendiente', label: 'Pendiente', rank: 0 },
  declarado: { id: 'declarado', label: 'Declarado', rank: 1 },
  comprobado: { id: 'comprobado', label: 'Comprobado', rank: 2 },
  documentado: { id: 'documentado', label: 'Documentado', rank: 3 },
  verificado: { id: 'verificado', label: 'Verificado', rank: 4 }
};

export const DEFAULT_ADN = {
  brand: 'videKode_',
  domain: 'videkode.com',
  projectId: '',
  repo: '',
  env: 'Android Alpine / Acode',
  routeId: 'r01_pwa',
  activeTargetId: '',
  targets: []
};

export const ROUTES = {
  r01_pwa: {
    id: 'r01_pwa',
    name: 'Ruta 01 · Web App / PWA Offline',
    shortName: 'WEB APP / PWA',
    missions: [
      {
        id: 'M00', phase: '01 · PROTOTIPO RAPIDO', title: 'Definir idea y primer prototipo',
        summary: 'Define que resuelve tu app y abre una primera vista funcional en local.',
        risk: 'Sin un objetivo acotado terminas acumulando pantallas que nunca se publican.',
        command: 'mkdir -p ~/{{slug}} && ls -la ~/{{slug}}',
        gateType: 'text', gateField: 'brand', gateLabel: 'Nombre de la app o proyecto',
        placeholder: 'Ej. videKode_'
      },
      {
        id: 'M01', phase: '01 · IDENTIDAD Y TALLER', title: 'Nombre y Dominio',
        summary: 'Registra el dominio principal para personalizar manifiesto, CORS y DNS.',
        risk: 'Usar dominios temporales retrasa configuraciones de Auth y certificados SSL.',
        command: 'nslookup {{domain}}',
        gateType: 'domain', gateField: 'domain', gateLabel: 'Dominio principal',
        placeholder: 'videkode.com'
      },
      {
        id: 'M02', phase: '01 · IDENTIDAD Y TALLER', title: 'Entorno Local Verificado',
        summary: 'Confirma Node 22 y Git activos en tu equipo o telefono para correr pruebas.',
        risk: 'Desarrollar sin pruebas locales te obliga a depurar a ciegas en produccion.',
        command: 'node -v && git --version',
        gateType: 'terminal', gateField: 'env', gateLabel: 'Salida de node -v / entorno',
        placeholder: 'v22.x / Android Alpine / Acode',
        expectRe: 'v(18|20|22|23|24)\\.|alpine|linux|node|acode|windows|mac'
      },
      {
        id: 'M03', phase: '02 · INFRAESTRUCTURA SEGURA', title: 'Proyecto Firebase + Alerta Blaze',
        summary: 'Establece tu backend y Hosting aislado en tu cuenta Blaze con alerta de $5 USD.',
        risk: 'La alerta avisa consumo pero no frena gastos: exige limites de instancias y memoria.',
        command: 'firebase use --add {{projectId}}',
        gateType: 'projectId', gateField: 'projectId', gateLabel: 'Firebase Project ID',
        placeholder: 'videkode-app'
      },
      {
        id: 'M04', phase: '02 · INFRAESTRUCTURA SEGURA', title: 'Conexion DNS y HTTPS',
        summary: 'Agrega registros TXT/A en Cloudflare (sin proxy en el alta inicial SSL).',
        risk: 'Proxy activo antes de emitir el certificado puede provocar bucles de validacion.',
        command: 'curl -I https://{{domain}}',
        gateType: 'terminal', gateField: '', gateLabel: 'Pega cabecera HTTP 200 o estado conectado',
        placeholder: 'HTTP/2 200 o Conectado',
        expectRe: '(200|301|302|conectado|connected|ssl)'
      },
      {
        id: 'M05', phase: '03 · BASE DETERMINISTA', title: 'Repositorio y Primer Respaldo',
        summary: 'Conecta tu repositorio Git para garantizar historial y rollback inmediato.',
        risk: 'Sin Git una edicion rota puede hacerte perder horas de trabajo irrecuperable.',
        command: 'git remote -v && git status -sb',
        gateType: 'repo', gateField: 'repo', gateLabel: 'URL del repositorio Git',
        placeholder: 'https://github.com/usuario/videkode.git'
      },
      {
        id: 'M06', phase: '03 · BASE DETERMINISTA', title: 'Blindaje Offline y Cero Nativos',
        summary: 'Verifica precarga segura del Service Worker y cero select/confirm nativos.',
        risk: 'Un fallo parcial en install puede borrar la cache valida y dejarte sin modo avion.',
        command: 'node --test scripts/edt/*.test.mjs',
        gateType: 'terminal', gateField: '', gateLabel: 'Pega el resumen de tests (# fail 0)',
        placeholder: '# pass 267 / # fail 0',
        expectRe: 'fail\\s*0|pass\\s*[1-9]'
      },
      {
        id: 'M07', phase: '04 · PRODUCCION', title: 'Despliegue y Empaquetado Movil',
        summary: 'Publica en Hosting, prueba boton Atras y prepara Digital Asset Links (TWA).',
        risk: 'El manifest por si solo no valida una TWA en Play Store sin assetlinks.json.',
        command: 'firebase deploy --only hosting',
        gateType: 'terminal', gateField: '', gateLabel: 'Pega Deploy complete! o URL publica',
        placeholder: 'Deploy complete!',
        expectRe: 'deploy complete|https://'
      }
    ]
  },
  r02_local: {
    id: 'r02_local',
    name: 'Ruta 02 · App 100% Local Offline',
    shortName: 'APP 100% OFFLINE',
    missions: [
      {
        id: 'L01', phase: '01 · PROTOTIPO LOCAL', title: 'Idea y Estructura Local',
        summary: 'Crea una app util que viva 100% en tu dispositivo sin pagar servidores.',
        risk: 'Agregar nube antes de validar uso real solo suma complejidad innecesaria.',
        command: 'mkdir -p ~/{{slug}}/public',
        gateType: 'text', gateField: 'brand', gateLabel: 'Nombre de tu app local',
        placeholder: 'MiAppOffline'
      },
      {
        id: 'L02', phase: '02 · OFFLINE REAL', title: 'IndexedDB + Service Worker Seguro',
        summary: 'Persiste datos en el navegador y asegura respaldo JSON exportable.',
        risk: 'Limpiar datos del navegador borra todo si el usuario no puede exportar copia.',
        command: 'node --check public/app.mjs',
        gateType: 'terminal', gateField: '', gateLabel: 'Confirma sintaxis y respaldo JSON',
        placeholder: 'OK / exportacion validada',
        expectRe: 'ok|pass|valid|export'
      }
    ]
  }
};

export const normText = s =>
  String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function maskSecrets(raw) {
  let s = String(raw || '');
  s = s.replace(/(Bearer\s+)[A-Za-z0-9._-]{8,}/gi, '$1[REDACTADO]');
  s = s.replace(/\b(AIza[0-9A-Za-z_-]{20,}|ghp_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|sk-[0-9A-Za-z_-]{16,})\b/g, '[SECRETO_OCULTO]');
  s = s.replace(/((?:token|secret|password|passwd|apikey|api_key|private_key)\s*[:=]\s*)(["']?)[^\s"'`,;]{6,}\2/gi, '$1[REDACTADO]');
  return s;
}

export function slugify(s) {
  return normText(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'mi-app';
}

export function normalizeTargetUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || /^https?:\/\/(www\.?)?$/i.test(s)) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 240);
  if (s.startsWith('/')) return s.slice(0, 180);
  if (/^(localhost|127\.0\.0\.1|\d{1,3}(?:\.\d{1,3}){3})(:\d+)?(\/.*)?$/i.test(s)) {
    return 'http://' + s.slice(0, 230);
  }
  if (/^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(s)) {
    return 'https://' + s.slice(0, 230);
  }
  return '/' + s.replace(/^\/+/, '').slice(0, 179);
}

export function canonicalRoute(urlOrPath) {
  const s = String(urlOrPath || '').trim();
  if (!s) return '/';
  try {
    const u = new URL(s, 'https://vk.local');
    const cleanPath = (u.pathname || '/').replace(/\/+$/, '') || '/';
    return cleanPath + (u.search || '');
  } catch {
    const clean = s.startsWith('/') ? s : '/' + s;
    return clean.replace(/\/+$/, '') || '/';
  }
}

export function removeNoteAndReindex(notes = [], noteId) {
  return (Array.isArray(notes) ? notes : [])
    .filter(n => n && n.id !== noteId)
    .map((n, idx) => ({ ...n, order: idx + 1 }));
}

export function sanitizeAdn(raw = {}) {
  const seen = new Set();
  const targets = Array.isArray(raw.targets)
    ? raw.targets
        .map((t, idx) => {
          const url = normalizeTargetUrl(t?.url);
          if (!url || seen.has(url)) return null;
          seen.add(url);
          const fallbackLabel = url.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 42);
          return {
            id: String(t?.id || 'tg-' + (idx + 1)).trim().slice(0, 32),
            label: maskSecrets(String(t?.label || fallbackLabel)).trim().slice(0, 48) || fallbackLabel,
            url
          };
        })
        .filter(Boolean)
        .slice(0, 20)
    : [];

  const routeId = ROUTES[raw.routeId] ? raw.routeId : DEFAULT_ADN.routeId;
  const activeTargetId = targets.some(t => t.id === raw.activeTargetId)
    ? raw.activeTargetId
    : (targets[0]?.id || '');

  return {
    brand: maskSecrets(String(raw.brand ?? DEFAULT_ADN.brand)).trim().slice(0, 64) || DEFAULT_ADN.brand,
    domain: String(raw.domain ?? DEFAULT_ADN.domain).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').slice(0, 120),
    projectId: String(raw.projectId ?? '').trim().toLowerCase().slice(0, 64),
    repo: maskSecrets(String(raw.repo ?? '')).trim().slice(0, 180),
    env: String(raw.env ?? DEFAULT_ADN.env).trim().slice(0, 80) || DEFAULT_ADN.env,
    routeId,
    activeTargetId,
    targets
  };
}

export function resolveTargetUrl(target, currentOrigin = '') {
  if (!target?.url) return '';
  if (/^https?:\/\//i.test(target.url)) return target.url;
  return (currentOrigin || '') + (target.url.startsWith('/') ? target.url : '/' + target.url);
}

export function buildPreviewUrl(adn, targetId = '', currentOrigin = '') {
  const safe = sanitizeAdn(adn);
  const t = safe.targets.find(x => x.id === (targetId || safe.activeTargetId)) || safe.targets[0];
  return resolveTargetUrl(t, currentOrigin);
}

export function interpolateCommand(tpl, adn) {
  const safe = sanitizeAdn(adn);
  const vars = {
    brand: safe.brand,
    slug: slugify(safe.brand),
    domain: safe.domain || 'tu-dominio.com',
    projectId: safe.projectId || 'tu-project-id',
    repo: safe.repo || 'https://github.com/usuario/proyecto.git',
    env: safe.env
  };
  return String(tpl || '').replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');
}

export function validateGate(mission, rawValue, { verified = false } = {}) {
  const clean = maskSecrets(String(rawValue || '')).trim();
  if (!clean) {
    return { passed: false, level: 'pendiente', value: '', reason: 'Ingresa un valor o evidencia para validar la compuerta.' };
  }
  if (verified) {
    return { passed: true, level: 'verificado', value: clean, reason: 'Verificado de forma independiente.' };
  }
  const t = mission?.gateType || 'text';
  if (t === 'domain') {
    const dom = clean.toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
    const ok = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z]{2,})+$/i.test(dom);
    return ok
      ? { passed: true, level: 'comprobado', value: dom, reason: 'Formato de dominio valido.' }
      : { passed: false, level: 'declarado', value: clean, reason: 'Escribe un dominio valido (ej. videkode.com).' };
  }
  if (t === 'projectId') {
    const pid = clean.toLowerCase();
    const ok = /^[a-z][a-z0-9-]{4,29}$/.test(pid);
    return ok
      ? { passed: true, level: 'comprobado', value: pid, reason: 'Formato de Project ID valido.' }
      : { passed: false, level: 'declarado', value: clean, reason: 'Project ID invalido (5-30 caracteres en minuscula, numeros o guiones).' };
  }
  if (t === 'repo') {
    const ok = /^(https?:\/\/|git@)[^\s]+$/i.test(clean);
    return ok
      ? { passed: true, level: 'comprobado', value: clean, reason: 'URL de repositorio reconocida.' }
      : { passed: false, level: 'declarado', value: clean, reason: 'Usa una URL Git valida (https://... o git@...).' };
  }
  if (t === 'terminal') {
    const re = mission.expectRe ? new RegExp(mission.expectRe, 'i') : null;
    if (re && re.test(clean)) {
      return { passed: true, level: 'documentado', value: clean.slice(0, 280), reason: 'Evidencia de terminal reconocida.' };
    }
    return { passed: false, level: 'declarado', value: clean.slice(0, 280), reason: 'Pega una salida real de terminal que confirme este paso.' };
  }
  return clean.length >= 2
    ? { passed: true, level: 'declarado', value: clean.slice(0, 180), reason: 'Registrado en el ADN del proyecto.' }
    : { passed: false, level: 'pendiente', value: clean, reason: 'Escribe al menos 2 caracteres.' };
}

export function computeRouteProgress(routeId, gates = {}) {
  const route = ROUTES[routeId] || ROUTES.r01_pwa;
  const missions = route.missions;
  let completed = 0;
  let current = missions[missions.length - 1];
  let foundCurrent = false;
  const items = missions.map((m, idx) => {
    const g = gates[m.id] || { passed: false, level: 'pendiente', value: '' };
    if (g.passed) {
      completed++;
      return { ...m, state: 'completada', gate: g, index: idx };
    }
    if (!foundCurrent) {
      foundCurrent = true;
      current = m;
      return { ...m, state: 'actual', gate: g, index: idx };
    }
    return { ...m, state: 'bloqueada', gate: g, index: idx };
  });
  const pct = Math.round((completed / Math.max(1, missions.length)) * 100);
  return { route, items, completed, total: missions.length, pct, current };
}

const KNOWN_ERRORS = [
  {
    id: 'perm_storage',
    re: /PermissionError|EACCES|permission denied/i,
    title: 'Permiso bloqueado en carpeta o almacenamiento',
    cause: 'Android o Alpine restringe lectura directa en /sdcard/Download o falta permiso en el archivo.',
    fix: 'Copia el archivo dentro de tu carpeta del proyecto (~/qrpido) o abre la herramienta en Chrome en lugar del visor interno.',
    cmd: 'ls -ld . && chmod +r <archivo>'
  },
  {
    id: 'mod_not_found',
    re: /ERR_MODULE_NOT_FOUND|Cannot find module|Failed to fetch dynamically imported module/i,
    title: 'Modulo ES (.mjs) no encontrado o version desalineada',
    cause: 'Ruta mal escrita, extension .mjs omitida o version ?v= diferente entre HTML y Service Worker.',
    fix: 'Comprueba que el archivo exista y sincroniza versiones con bump-version.mjs.',
    cmd: 'node scripts/edt/bump-version.mjs --check'
  },
  {
    id: 'appcheck_auth',
    re: /ACCESO_NO_CONFIRMADO|ACCESO_DENEGADO|403|appcheck/i,
    title: 'Bloqueo de Auth, App Check o dominio no autorizado',
    cause: 'El dominio actual no esta en Dominios Autorizados de Firebase Auth o el token de App Check caduco.',
    fix: 'Agrega el dominio en Firebase Console -> Authentication -> Dominios autorizados y recarga sesion.',
    cmd: 'grep -n "projectId" functions-edt/server/cuenta-sync.mjs'
  },
  {
    id: 'port_busy',
    re: /EADDRINUSE|Address already in use/i,
    title: 'Puerto local ocupado',
    cause: 'Ya existe un servidor local escuchando en el mismo puerto.',
    fix: 'Usa otro puerto (ej. 8081) o cierra el proceso anterior.',
    cmd: 'python3 -m http.server 8081 -d public'
  },
  {
    id: 'git_rejected',
    re: /not a git repository|rejected|non-fast-forward|merge conflict/i,
    title: 'Estado o sincronizacion Git bloqueada',
    cause: 'La rama remota tiene cambios que no estan en local o estas fuera de la raiz del repo.',
    fix: 'Verifica carpeta, rama activa y trae cambios antes de subir.',
    cmd: 'git status -sb && git branch --show-current'
  },
  {
    id: 'sw_cache',
    re: /ServiceWorker|sw-edt|precarga|RIESGO \|/i,
    title: 'Fallo de Service Worker o cache offline',
    cause: 'Un modulo listado en el precache devolvio 404 o HTML en lugar de JavaScript.',
    fix: 'Valida que cada archivo del precache exista en public/ y actualiza el nombre de cache.',
    cmd: 'node scripts/edt/bump-version.mjs --check'
  }
];

export function diagnoseTerminal(rawLog, { adn = DEFAULT_ADN, missionId = '' } = {}) {
  const safeLog = maskSecrets(String(rawLog || '')).trim().slice(0, 4000);
  const safeAdn = sanitizeAdn(adn);
  const hit = KNOWN_ERRORS.find(k => k.re.test(safeLog));
  const llmPacket = {
    format: 'videKode-diagnostic/1',
    missionId: missionId || 'general',
    env: safeAdn.env,
    domain: safeAdn.domain,
    projectId: safeAdn.projectId || null,
    matchedRule: hit ? hit.id : 'unknown',
    sanitizedLog: safeLog,
    instructions: 'Analiza el error sanitizado y entrega causa raiz + comando exacto de reparacion sin pedir secretos.'
  };
  if (hit) {
    return { matched: true, rule: hit, sanitizedLog: safeLog, llmPacket };
  }
  return {
    matched: false,
    rule: {
      id: 'unknown',
      title: 'Error no catalogado localmente',
      cause: 'No coincide con los fallos frecuentes de entorno, modulos, Git o Firebase.',
      fix: 'Copia el paquete JSON sanitizado (sin credenciales) y pegalo en tu IA favorita.',
      cmd: ''
    },
    sanitizedLog: safeLog,
    llmPacket
  };
}

export function formatConsolidatedTicket(sessionTitle, notes = []) {
  const list = Array.isArray(notes) ? notes : [];
  const lines = [];
  const cleanTitle = maskSecrets(String(sessionTitle || '')).trim() || `Inspeccion visual (${list.length} marcas)`;
  lines.push('=== SESION DE INSPECCION videKode_ ===');
  lines.push(`Total de observaciones: ${list.length}`);
  lines.push('');
  list.forEach((n, idx) => {
    const num = idx + 1;
    const modeLabel = n.tool === 'dom' ? 'DOM' : n.tool === 'rect' ? 'Rectangulo' : 'Lapiz';
    lines.push(`#${num} [${modeLabel}] Ruta: ${canonicalRoute(n.route || '/')}`);
    if (n.selector) lines.push(`   Selector: ${n.selector}${n.size ? ' (' + n.size + ')' : ''}`);
    if (n.padding) lines.push(`   Padding: ${n.padding}${n.radius ? ' · Radius: ' + n.radius : ''}`);
    if (n.rect) lines.push(`   Region (%): x:${Number(n.rect.x).toFixed(1)} y:${Number(n.rect.y).toFixed(1)} w:${Number(n.rect.w).toFixed(1)} h:${Number(n.rect.h).toFixed(1)}`);
    if (Array.isArray(n.points) && n.points.length) lines.push(`   Trazo libre: ${n.points.length} puntos`);
    lines.push(`   Nota: ${maskSecrets(n.comment || 'Sin comentario adicional')}`);
    lines.push('');
  });
  return { title: cleanTitle, body: lines.join('\n').trim() };
}

export function buildInspectionMarkdown(entry = {}) {
  const marks = Array.isArray(entry.marks) ? entry.marks : [];
  const routes = [...new Set(marks.map(m => canonicalRoute(m.route || '/')))];
  const dateIso = entry.at ? new Date(entry.at).toISOString() : new Date().toISOString();
  const out = [
    `# ${maskSecrets(entry.title || 'Inspeccion visual videKode_')}`,
    '',
    `- **Fecha:** ${dateIso}`,
    `- **Proyecto:** ${maskSecrets(entry.projectName || entry.projectId || 'Local')}`,
    `- **Fase / Modulo:** ${maskSecrets(entry.mission || 'Interfaz')}`,
    ...(entry.ticketId ? [`- **Ticket EDT:** ${entry.ticketId}`] : []),
    `- **Vistas auditadas (${routes.length}):** ${routes.join(', ') || '/'}`,
    `- **Observaciones:** ${marks.length}`,
    '',
    '## Observaciones numeradas',
    ''
  ];
  marks.forEach((n, idx) => {
    const num = idx + 1;
    const mode = n.tool === 'dom' ? 'DOM' : n.tool === 'rect' ? 'Marco libre' : 'Lapiz';
    out.push(`### #${num} · ${mode} · \`${canonicalRoute(n.route || '/')}\``);
    if (n.selector) out.push(`- **Selector:** \`${n.selector}\`${n.size ? ` (${n.size})` : ''}`);
    if (n.padding) out.push(`- **Estilos:** padding \`${n.padding}\`${n.radius ? `, radius \`${n.radius}\`` : ''}`);
    if (n.rect) out.push(`- **Region (%):** x=${Number(n.rect.x).toFixed(1)}, y=${Number(n.rect.y).toFixed(1)}, w=${Number(n.rect.w).toFixed(1)}, h=${Number(n.rect.h).toFixed(1)}`);
    if (Array.isArray(n.points) && n.points.length) out.push(`- **Trazo libre:** ${n.points.length} puntos`);
    out.push(`- **Indicacion:** ${maskSecrets(n.comment || 'Sin comentario adicional')}`);
    out.push('');
  });
  out.push('---');
  out.push('Instruccion para agente IA: aplica cada punto numerado respetando arquitectura offline-first, sin CDNs externos, sin elementos select ni dialogos nativos del navegador, y sin emojis en UI.');
  return out.join('\n');
}

export function buildInspectionJson(entry = {}) {
  const marks = Array.isArray(entry.marks) ? entry.marks : [];
  return {
    format: 'videKode-inspection/1',
    id: entry.id || 'insp-' + Date.now().toString(36),
    createdAt: entry.at ? new Date(entry.at).toISOString() : new Date().toISOString(),
    title: maskSecrets(entry.title || 'Inspeccion visual'),
    projectId: entry.projectId || null,
    projectName: maskSecrets(entry.projectName || ''),
    mission: maskSecrets(entry.mission || 'Interfaz'),
    ticketId: entry.ticketId || null,
    routes: [...new Set(marks.map(m => canonicalRoute(m.route || '/')))],
    marks: marks.map((m, idx) => ({
      order: idx + 1,
      tool: m.tool || 'dom',
      route: canonicalRoute(m.route || '/'),
      selector: m.selector || '',
      size: m.size || '',
      padding: m.padding || '',
      radius: m.radius || '',
      rect: m.rect || null,
      pointsCount: Array.isArray(m.points) ? m.points.length : 0,
      comment: maskSecrets(m.comment || '')
    }))
  };
}

export function upsertArchiveEntry(list = [], entry) {
  if (!entry || typeof entry !== 'object') return Array.isArray(list) ? list : [];
  const clean = (Array.isArray(list) ? list : []).filter(x => x && x.id !== entry.id && !(entry.at && x.at === entry.at));
  return [entry, ...clean].slice(0, 30);
}

export function exportMissionJson({ projectName, adn, mission, gateState }) {
  const safe = sanitizeAdn(adn);
  return {
    format: 'videKode-mission/1',
    project: String(projectName || safe.brand),
    adn: {
      brand: safe.brand,
      domain: safe.domain,
      projectId: safe.projectId || null,
      repo: safe.repo || null,
      env: safe.env
    },
    mission: {
      id: mission.id,
      phase: mission.phase,
      title: mission.title,
      summary: mission.summary,
      command: interpolateCommand(mission.command, safe),
      confidence: gateState?.level || 'pendiente',
      evidence: maskSecrets(gateState?.value || '')
    },
    rules: [
      'No solicitar ni exponer contraseñas, tokens ni claves privadas.',
      'Mantener arquitectura offline-first sin CDNs externos.',
      'Responder con pasos verificables y comando de prueba.'
    ]
  };
}
