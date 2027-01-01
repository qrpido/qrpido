import {
  DEFAULT_ADN, ROUTES, CONFIDENCE_LEVELS,
  sanitizeAdn, normalizeTargetUrl, resolveTargetUrl,
  canonicalRoute, removeNoteAndReindex,
  interpolateCommand, validateGate, computeRouteProgress,
  diagnoseTerminal, formatConsolidatedTicket, buildInspectionMarkdown,
  buildInspectionJson, upsertArchiveEntry, exportMissionJson,
  normText, maskSecrets
} from './videkode-motor.mjs?v=vk6';

const STORE_KEY = 'vk_studio_state_v3';
const INSP_KEY = 'vk_inspect_session_v1';
const THEME_KEY = 'vk_theme_v1';
const PREFS_KEY = 'vk_prefs_v1';
const GUIDE_KEY = 'vk_pv_guide_seen_v1';

const ICONS = {
  check: 'M5 13l4 4L19 7',
  lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z',
  play: 'M8 5v14l11-7z',
  pause: 'M7 5h4v14H7zm6 0h4v14h-4z',
  copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
  sun: 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m12.73 0-1.41-1.41M6.34 6.34 4.93 4.93M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2.4-2.4 2.3-2.3z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm7.4-3a7.4 7.4 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7.3 7.3 0 0 0-1.7-1L15 3.6h-4l-.3 2.5a7.3 7.3 0 0 0-1.7 1l-2.3-1-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2l-2 1.5 2 3.4 2.3-1a7.3 7.3 0 0 0 1.7 1l.3 2.5h4l.3-2.5a7.3 7.3 0 0 0 1.7-1l2.3 1 2-3.4-2-1.5c.1-.3.1-.7.1-1z',
  close: 'M6 6l12 12M18 6 6 18',
  chev: 'M6 9l6 6 6-6',
  expand: 'M4 9V4h5M15 4h5v5M4 15v5h5M15 20h5v-5',
  eye: 'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6zm10-2.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  reload: 'M21 12a9 9 0 1 1-2.64-6.36L21 8m0-5v5h-5',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
  list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
  help: 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4m.1 4h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z',
  archive: 'M4 4h16v4H4zM6 8v12h12V8M10 12h4',
  download: 'M12 3v12m0 0l-4-4m4 4l4-4M4 19h16',
  share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13'
};

const svgIcon = (name, size = 15) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[name] || ICONS.check}"/></svg>`;

const logoVideSvg = uid => `
<svg viewBox="0 0 66 26" aria-hidden="true">
  <defs>
    <pattern id="vkDot-${uid}" width="2.4" height="2.4" patternUnits="userSpaceOnUse">
      <circle cx="1.15" cy="1.15" r="0.98" fill="var(--vk-green)"/>
    </pattern>
  </defs>
  <text x="1" y="21" font-family="ui-monospace,SFMono-Regular,monospace" font-weight="900" font-size="24" letter-spacing="1" fill="url(#vkDot-${uid})">vide</text>
</svg>`;

const LOGO_KODE_SVG = `
<svg viewBox="0 0 88 26" aria-hidden="true">
  <text x="1" y="21" font-family="Inter,system-ui,sans-serif" font-weight="900" font-size="24" letter-spacing="-0.8" fill="var(--vk-blue)">Kode</text>
  <rect x="70" y="18" width="16" height="4.5" rx="1.4" fill="var(--vk-orange)"/>
</svg>`;

const DEVICES = [
  { id: 'm360', label: 'Movil 360x740', w: 360, h: 740 },
  { id: 'm390', label: 'Movil 390x844', w: 390, h: 844 },
  { id: 'm430', label: 'Movil 430x932', w: 430, h: 932 },
  { id: 'pc13', label: 'PC 1366x768', w: 1366, h: 768 },
  { id: 'pc19', label: 'PC 1920x1080', w: 1920, h: 1080 }
];

const esc = s => String(s ?? '')
  .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/* ===== BLOQUEO DE ALTURA PARA TECLADO FLOTANTE ===== */
let stableW = window.innerWidth;
let stableH = window.innerHeight;
function lockViewportHeight(force = false) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const orientationChanged = Math.abs(w - stableW) > 16;
  if (force || orientationChanged || h > stableH) {
    stableW = w;
    stableH = h;
    document.documentElement.style.setProperty('--vk-vh', stableH + 'px');
    fitPreviewDevice();
  }
}
window.addEventListener('resize', () => lockViewportHeight(false));
window.addEventListener('orientationchange', () => setTimeout(() => lockViewportHeight(true), 220));

function loadState() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw && typeof raw === 'object') {
      return {
        adn: sanitizeAdn(raw.adn || DEFAULT_ADN),
        gates: raw.gates && typeof raw.gates === 'object' ? raw.gates : {},
        filter: ['actual', 'pendientes', 'completadas'].includes(raw.filter) ? raw.filter : 'actual',
        device: DEVICES.some(d => d.id === raw.device) ? raw.device : 'm360'
      };
    }
  } catch {}
  return {
    adn: sanitizeAdn(DEFAULT_ADN),
    gates: {
      M00: { passed: true, level: 'declarado', value: 'videKode_' },
      M01: { passed: true, level: 'comprobado', value: 'videkode.com' }
    },
    filter: 'actual',
    device: 'm360'
  };
}

function loadInspection() {
  try {
    const raw = JSON.parse(localStorage.getItem(INSP_KEY) || 'null');
    if (raw && typeof raw === 'object' && Array.isArray(raw.notes)) {
      return {
        active: !!raw.active,
        paused: !!raw.paused,
        tool: ['dom', 'rect', 'draw'].includes(raw.tool) ? raw.tool : 'dom',
        notes: raw.notes.map(n => ({ ...n, route: canonicalRoute(n.route || '/') }))
      };
    }
  } catch {}
  return { active: false, paused: false, tool: 'dom', notes: [] };
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return { large: !!p.large, still: !!p.still };
  } catch { return { large: false, still: false }; }
}


const ARCHIVE_KEY = 'vk_inspection_archive_v1';
const LAST_FIN_KEY = 'vk_last_finished_inspection';

function loadArchive() {
  let list = [];
  try {
    const raw = JSON.parse(localStorage.getItem(ARCHIVE_KEY) || '[]');
    if (Array.isArray(raw)) list = raw.filter(x => x && Array.isArray(x.marks));
  } catch {}
  // Rescate automatico de sesiones guardadas antes de v=vk6 (ej. los 10 tickets)
  try {
    const legacy = JSON.parse(localStorage.getItem(LAST_FIN_KEY) || 'null');
    if (legacy && Array.isArray(legacy.marks) && legacy.marks.length) {
      const exists = list.some(x => x.at === legacy.at);
      if (!exists) {
        const rescued = {
          id: 'resc-' + (legacy.at || Date.now()).toString(36),
          at: legacy.at || Date.now(),
          title: legacy.title || ('Inspeccion recuperada (' + legacy.marks.length + ' marcas)'),
          body: legacy.body || '',
          marks: legacy.marks.map(m => ({ ...m, route: canonicalRoute(m.route || '/') })),
          ticketId: legacy.ticketId || '',
          projectId: legacy.projectId || '',
          projectName: legacy.projectName || '',
          mission: legacy.mission || 'Interfaz',
          rescued: true
        };
        list = upsertArchiveEntry(list, rescued);
        try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(list)); } catch {}
      }
    }
  } catch {}
  return list;
}

let ARCHIVE = loadArchive();

function saveArchive() {
  try { localStorage.setItem(ARCHIVE_KEY, JSON.stringify(ARCHIVE)); } catch {}
}

function downloadBlobFile(filename, content, mime = 'text/markdown;charset=utf-8') {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    showToast('Archivo descargado: ' + filename);
  } catch {
    copyText(content, 'Contenido copiado al portapapeles');
  }
}

async function shareWithAi(entry) {
  const md = buildInspectionMarkdown(entry);
  const fname = 'videkode-inspeccion-' + (entry.id || 'nota') + '.md';
  try {
    if (navigator.share) {
      const payload = { title: entry.title || 'Inspeccion videKode_', text: md };
      if (typeof File === 'function' && navigator.canShare) {
        const f = new File([md], fname, { type: 'text/markdown' });
        if (navigator.canShare({ files: [f] })) payload.files = [f];
      }
      await navigator.share(payload);
      showToast('Compartido con IA');
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return;
  }
  await copyText(md, 'Texto estructurado copiado para tu IA');
}

function openDeliveryModal(entry, saveInfo = null) {
  const md = buildInspectionMarkdown(entry);
  const jsonStr = JSON.stringify(buildInspectionJson(entry), null, 2);
  const stamp = new Date(entry.at || Date.now()).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const statusText = entry.ticketId
    ? (saveInfo?.mode === 'offline_queue'
        ? 'Guardado en tablero local (cola offline) · #' + entry.ticketId
        : 'Guardado en el tablero del EDT · #' + entry.ticketId)
    : 'Respaldo local asegurado · listo para enviar al tablero';

  pushDialog('Inspeccion lista (' + entry.marks.length + ' marcas)', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '10px';
    box.innerHTML = `
      <div class="vk-done-hero">
        <span class="vk-row-tight" style="color:var(--vk-green)">${svgIcon('check', 16)}<strong>${esc(entry.title)}</strong></span>
        <small style="color:var(--vk-text)">${esc(statusText)}</small>
        <small style="color:var(--vk-muted)">Copia permanente guardada en Historial de videKode_.</small>
      </div>
    `;

    const bShare = document.createElement('button');
    bShare.type = 'button';
    bShare.className = 'vk-btn blue lg';
    bShare.innerHTML = svgIcon('share', 16) + ' Compartir con IA';
    bShare.onclick = () => shareWithAi(entry);

    const dlRow = document.createElement('div');
    dlRow.className = 'vk-btn-grid';
    const bMd = document.createElement('button');
    bMd.type = 'button'; bMd.className = 'vk-btn';
    bMd.innerHTML = svgIcon('download', 14) + ' Descargar .md';
    bMd.onclick = () => downloadBlobFile('videkode-' + stamp + '.md', md, 'text/markdown;charset=utf-8');
    const bJs = document.createElement('button');
    bJs.type = 'button'; bJs.className = 'vk-btn';
    bJs.innerHTML = svgIcon('download', 14) + ' Descargar .json';
    bJs.onclick = () => downloadBlobFile('videkode-' + stamp + '.json', jsonStr, 'application/json;charset=utf-8');
    dlRow.append(bMd, bJs);

    const bCopy = document.createElement('button');
    bCopy.type = 'button'; bCopy.className = 'vk-btn';
    bCopy.innerHTML = svgIcon('copy', 14) + ' Copiar texto completo para IA';
    bCopy.onclick = () => copyText(md, 'Texto de inspeccion copiado');

    box.append(bShare, dlRow, bCopy);

    if (entry.ticketId && entry.projectId) {
      const bBoard = document.createElement('button');
      bBoard.type = 'button'; bBoard.className = 'vk-btn primary lg';
      bBoard.textContent = 'Abrir ticket #' + entry.ticketId + ' en el tablero';
      bBoard.onclick = () => {
        previewFull = false;
        document.body.classList.remove('vk-preview-full');
        close(async () => {
          kodeInPreview = false;
          setShell('kode');
          await window.__VK_EDT_BRIDGE__?.openTicket(entry.projectId, entry.ticketId);
        });
      };
      box.appendChild(bBoard);
    } else {
      const bSend = document.createElement('button');
      bSend.type = 'button'; bSend.className = 'vk-btn primary lg';
      bSend.textContent = 'Guardar ahora en el tablero del EDT';
      bSend.onclick = () => close(() => openFinalizeSessionModal(entry));
      box.appendChild(bSend);
    }

    const details = document.createElement('details');
    details.innerHTML = `<summary class="vk-muted" style="cursor:pointer;font-weight:600">Ver vista previa del texto (${entry.marks.length} marcas)</summary><pre class="vk-pre" style="margin-top:6px">${esc(md)}</pre>`;
    box.appendChild(details);

    return box;
  });
}

function openArchiveModal() {
  ARCHIVE = loadArchive();
  pushDialog('Historial y Respaldos (' + ARCHIVE.length + ')', ({ close, repaint }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    if (!ARCHIVE.length) {
      box.innerHTML = '<p class="vk-muted">Aun no tienes inspecciones finalizadas. Cada vez que guardes una sesion quedara respaldada aqui permanentemente.</p>';
      return box;
    }
    box.innerHTML = '<p class="vk-muted">Todas tus inspecciones quedan guardadas aqui para descargar, compartir con IA o enviar al tablero.</p>';
    for (const entry of ARCHIVE) {
      const item = document.createElement('div');
      item.className = 'vk-arch-item';
      const when = entry.at ? new Date(entry.at).toLocaleString() : '';
      const routes = [...new Set((entry.marks || []).map(m => canonicalRoute(m.route || '/')))];
      item.innerHTML = `
        <div class="vk-row-nowrap">
          <strong class="vk-ell" style="font-size:13px">${esc(entry.title)}</strong>
          <span class="vk-pill ${entry.ticketId ? 'ok' : 'warn'}">${entry.ticketId ? '#' + esc(entry.ticketId) : (entry.rescued ? 'Recuperada' : 'Solo local')}</span>
        </div>
        <small class="vk-muted">${entry.marks.length} marcas · ${esc(routes.join(', '))} · ${esc(when)}</small>
      `;
      const row = document.createElement('div');
      row.className = 'vk-btn-grid';
      const bOpen = document.createElement('button');
      bOpen.type = 'button'; bOpen.className = 'vk-btn blue sm';
      bOpen.textContent = 'Abrir / Compartir';
      bOpen.onclick = () => close(() => openDeliveryModal(entry));

      const bRestore = document.createElement('button');
      bRestore.type = 'button'; bRestore.className = 'vk-btn sm';
      bRestore.textContent = 'Cargar en pantalla';
      bRestore.onclick = () => {
        INSP = { active: true, paused: false, tool: 'dom', notes: structuredClone(entry.marks || []) };
        saveInsp();
        close(() => { renderPreviewShell(); showToast('Marcas restauradas en pantalla'); });
      };
      row.append(bOpen, bRestore);
      item.appendChild(row);
      box.appendChild(item);
    }
    return box;
  });
}

let ST = loadState();
let INSP = loadInspection();
let PREFS = loadPrefs();
let pendingDraft = null;
let activeShell = 'vide';
let kodeInPreview = false;
let previewFull = false;
let currentFramePath = '/';
let dlgStack = [];
let dlgBusy = false;
let afterDialogClose = null;

function saveState() { try { localStorage.setItem(STORE_KEY, JSON.stringify(ST)); } catch {} }
function saveInsp() { try { localStorage.setItem(INSP_KEY, JSON.stringify(INSP)); } catch {} }
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(PREFS)); } catch {} }

function getTheme() {
  try {
    const t = localStorage.getItem(THEME_KEY);
    if (t === 'light' || t === 'dark') return t;
  } catch {}
  return 'light';
}

function applyThemeAndPrefs(theme = getTheme()) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = t;
  document.body.classList.toggle('vk-large', !!PREFS.large);
  document.body.classList.toggle('vk-still', !!PREFS.still);
  try {
    localStorage.setItem(THEME_KEY, t);
    localStorage.setItem('edt_theme', t);
  } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'dark' ? '#080c14' : '#f8fafc');
  const btn = document.getElementById('vk-btn-theme');
  if (btn) {
    btn.innerHTML = svgIcon(t === 'dark' ? 'sun' : 'moon', 15);
    btn.setAttribute('aria-label', t === 'dark' ? 'Tema claro' : 'Tema oscuro');
  }
}

function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(showToast._id);
  showToast._id = setTimeout(() => { t.hidden = true; }, 2600);
}

async function copyText(txt, okMsg = 'Copiado al portapapeles') {
  try {
    await navigator.clipboard.writeText(txt);
    showToast(okMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = txt;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    showToast(okMsg);
  }
}

/* ===== PILA DE MODALES CON BOTON ATRAS ANDROID Y COLA SEGURA ===== */
function ensureDialog() {
  let d = document.getElementById('vk-dialog');
  if (!d) {
    d = document.createElement('dialog');
    d.id = 'vk-dialog';
    d.addEventListener('cancel', e => { e.preventDefault(); popDialog(); });
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeAllDialogs();
    });
    document.body.appendChild(d);
  }
  return d;
}

function pushDialog(title, buildFn, opts = {}) {
  if (dlgBusy) return;
  dlgStack.push({ title, buildFn, onDismiss: opts.onDismiss || null });
  try { history.pushState({ vkDlg: dlgStack.length }, ''); } catch {}
  paintDialog();
}

function popDialog(afterFn = null) {
  if (!dlgStack.length || dlgBusy) { afterFn?.(); return; }
  dlgBusy = true;
  afterDialogClose = afterFn;
  try { history.back(); } catch {
    const popped = dlgStack.pop();
    popped?.onDismiss?.();
    dlgBusy = false;
    paintDialog();
    const fn = afterDialogClose; afterDialogClose = null; fn?.();
  }
}

function closeAllDialogs(afterFn = null) {
  if (!dlgStack.length) { afterFn?.(); return; }
  if (dlgBusy) { afterDialogClose = afterFn; return; }
  const n = dlgStack.length;
  dlgBusy = true;
  afterDialogClose = afterFn;
  try { history.go(-n); } catch {
    while (dlgStack.length) dlgStack.pop()?.onDismiss?.();
    dlgBusy = false;
    paintDialog();
    const fn = afterDialogClose; afterDialogClose = null; fn?.();
  }
}

window.addEventListener('popstate', e => {
  const depth = Number(e.state?.vkDlg || 0);
  if (dlgStack.length > depth) {
    const removed = dlgStack.splice(depth);
    removed.reverse().forEach(item => item.onDismiss?.());
    dlgBusy = false;
    paintDialog();
  } else {
    dlgBusy = false;
  }
  const fn = afterDialogClose;
  afterDialogClose = null;
  if (fn) setTimeout(fn, 0);
});

function paintDialog() {
  const d = ensureDialog();
  if (!dlgStack.length) {
    if (d.open) d.close();
    d.replaceChildren();
    return;
  }
  const top = dlgStack[dlgStack.length - 1];
  d.replaceChildren();
  const head = document.createElement('div');
  head.className = 'vk-dlg-head';
  head.innerHTML = `<h2>${esc(top.title)}</h2>`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'vk-btn sm';
  closeBtn.setAttribute('aria-label', 'Cerrar');
  closeBtn.innerHTML = svgIcon('close', 15);
  closeBtn.onclick = () => closeAllDialogs();
  head.appendChild(closeBtn);
  d.appendChild(head);
  const body = top.buildFn({ close: fn => closeAllDialogs(fn), back: fn => popDialog(fn), repaint: paintDialog });
  if (body) d.appendChild(body);
  if (!d.open) d.showModal();
}

function openPicker(title, items, activeId, onPick, { extraNode = null, onDelete = null } = {}) {
  let q = '';
  pushDialog(title, ({ back }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '8px';
    const inp = document.createElement('input');
    inp.className = 'vk-input';
    inp.placeholder = 'Buscar...';
    inp.setAttribute('aria-label', 'Buscar');
    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '6px';
    const draw = () => {
      list.replaceChildren();
      const filtered = items.filter(it => normText(it.label + ' ' + (it.sub || '')).includes(normText(q)));
      if (!filtered.length) {
        const p = document.createElement('p');
        p.className = 'vk-muted';
        p.textContent = 'Sin elementos configurados.';
        list.appendChild(p);
        return;
      }
      for (const it of filtered) {
        const row = document.createElement('div');
        row.className = 'vk-pick-row';
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'vk-pick-item' + (it.id === activeId ? ' is-on' : '');
        b.innerHTML = `<span class="vk-ell"><strong>${esc(it.label)}</strong>${it.sub ? `<br><small style="color:var(--vk-muted)">${esc(it.sub)}</small>` : ''}</span>${it.id === activeId ? svgIcon('check', 15) : ''}`;
        b.onclick = () => { onPick(it.id); back(); };
        row.appendChild(b);
        if (onDelete) {
          const del = document.createElement('button');
          del.type = 'button';
          del.className = 'vk-btn sm';
          del.setAttribute('aria-label', 'Eliminar ' + it.label);
          del.innerHTML = svgIcon('trash', 14);
          del.onclick = () => {
            onDelete(it.id);
            const idx = items.findIndex(x => x.id === it.id);
            if (idx >= 0) items.splice(idx, 1);
            draw();
          };
          row.appendChild(del);
        }
        list.appendChild(row);
      }
    };
    inp.oninput = e => { q = e.target.value; draw(); };
    if (items.length > 5) box.appendChild(inp);
    box.appendChild(list);
    if (extraNode) box.appendChild(extraNode);
    draw();
    return box;
  });
}

/* ===== GUIA RAPIDA INTRODUCTORIA DE BOTONES ===== */
function openPreviewGuideModal() {
  pushDialog('Guia rapida · Vista previa e Inspector', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '8px';
    const steps = [
      ['plus', 'Vistas del proyecto', 'Usa el primer selector arriba para registrar tus URLs (con https://www.) o rutas locales (/) y cambiar de pagina.'],
      ['eye', 'Boton Ojo (Inspeccionar)', 'Enciende la sesion de auditoria visual. El numero indica cuantas marcas llevas guardadas.'],
      ['check', 'DOM · Marco · Lapiz (abajo)', 'Elige si señalar un elemento exacto (DOM), encerrar un area (Marco) o dibujar libremente (Lapiz). Ninguna marca se guarda hasta que pulses "Guardar marca"; puedes "Anular" cualquier toque por error.'],
      ['pause', 'Navegar / Marcar', 'Pausa la captura para hacer scroll o entrar a otra pantalla dentro de tu app sin perder tus marcas.'],
      ['list', 'Lista y Finalizar', 'Abre "Lista" para revisar o eliminar cualquier numero (los demas se reordenan automaticamente). Cuando termines, "Finalizar" agrupa todo en 1 solo ticket del EDT.']
    ];
    for (const [ic, title, desc] of steps) {
      const row = document.createElement('div');
      row.className = 'vk-guide-item';
      row.innerHTML = `<span class="vk-guide-ic">${svgIcon(ic, 16)}</span><div><strong style="font-size:13px">${esc(title)}</strong><p class="vk-muted">${esc(desc)}</p></div>`;
      box.appendChild(row);
    }
    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = 'vk-btn primary';
    okBtn.textContent = 'Entendido';
    okBtn.onclick = () => {
      try { localStorage.setItem(GUIDE_KEY, '1'); } catch {}
      close();
    };
    box.appendChild(okBtn);
    return box;
  }, {
    onDismiss: () => { try { localStorage.setItem(GUIDE_KEY, '1'); } catch {} }
  });
}

/* ===== AGREGAR VISTA / URL PROPIA (CON https://www. LISTO ABAJO) ===== */
function openAddTargetModal() {
  pushDialog('Agregar URL o ruta', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    box.innerHTML = `
      <p class="vk-muted">Registra la pagina o ruta de tu proyecto. Incluye <strong>www.</strong> si tu dominio redirige a www.</p>
      <label class="vk-muted">Nombre corto (opcional)<input class="vk-input" data-f="label" placeholder="Ej. PYRORIG, POS, Mi App"></label>
      <label class="vk-muted">URL o ruta<input class="vk-input" data-f="url" value="https://www." placeholder="Ej. https://www.videkode.com/ruta"></label>
      <div class="vk-chips-row">
        <button type="button" class="vk-btn sm" data-pre="https://www.">https://www.</button>
        <button type="button" class="vk-btn sm" data-pre="/">Ruta local /</button>
        <button type="button" class="vk-btn sm" data-pre="">Limpiar</button>
      </div>
    `;
    const urlInput = box.querySelector('[data-f="url"]');
    box.querySelectorAll('[data-pre]').forEach(btn => {
      btn.onclick = () => {
        urlInput.value = btn.dataset.pre;
        urlInput.focus();
        try { urlInput.setSelectionRange(urlInput.value.length, urlInput.value.length); } catch {}
      };
    });
    const err = document.createElement('div');
    err.className = 'vk-muted';
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'vk-btn primary';
    saveBtn.textContent = 'Agregar y abrir';
    saveBtn.onclick = () => {
      const rawUrl = urlInput.value.trim();
      const rawLabel = box.querySelector('[data-f="label"]').value.trim();
      const url = normalizeTargetUrl(rawUrl);
      if (!url) { err.textContent = 'Completa el dominio (ej. https://www.geokatu.com/pyrorig) o una ruta (/pyrorig).'; return; }
      const id = 'tg-' + Date.now().toString(36);
      const nextTargets = [...ST.adn.targets, { id, label: rawLabel || url.replace(/^https?:\/\/(www\.)?/i, ''), url }];
      ST.adn = sanitizeAdn({ ...ST.adn, targets: nextTargets, activeTargetId: id });
      saveState();
      close(() => { renderPreviewShell(); showToast('Vista agregada'); });
    };
    box.append(err, saveBtn);
    setTimeout(() => {
      try {
        urlInput.focus();
        urlInput.setSelectionRange(urlInput.value.length, urlInput.value.length);
      } catch {}
    }, 30);
    return box;
  });
}

/* ===== MODALES DE ADN, AJUSTES, SOS Y EXPORTACION ===== */
function openAdnModal() {
  const draft = structuredClone(ST.adn);
  pushDialog('ADN del Proyecto', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    box.innerHTML = `
      <p class="vk-muted">Variables vivas que personalizan comandos y paquetes JSON. Nunca pegues claves privadas aqui.</p>
      <label class="vk-muted">Nombre / Marca<input class="vk-input" data-f="brand" value="${esc(draft.brand)}"></label>
      <label class="vk-muted">Dominio principal<input class="vk-input" data-f="domain" value="${esc(draft.domain)}" placeholder="videkode.com"></label>
      <label class="vk-muted">Firebase Project ID<input class="vk-input" data-f="projectId" value="${esc(draft.projectId)}" placeholder="videkode-app"></label>
      <label class="vk-muted">Repositorio Git<input class="vk-input" data-f="repo" value="${esc(draft.repo)}" placeholder="https://github.com/usuario/repo.git"></label>
      <label class="vk-muted">Entorno de trabajo<input class="vk-input" data-f="env" value="${esc(draft.env)}"></label>
    `;
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'vk-btn primary';
    saveBtn.textContent = 'Guardar ADN';
    saveBtn.onclick = () => {
      const get = k => box.querySelector(`[data-f="${k}"]`)?.value || '';
      ST.adn = sanitizeAdn({
        ...draft,
        brand: get('brand'),
        domain: get('domain'),
        projectId: get('projectId'),
        repo: get('repo'),
        env: get('env')
      });
      saveState();
      close(() => { renderActiveView(); showToast('ADN guardado'); });
    };
    box.appendChild(saveBtn);
    return box;
  });
}

function openPrefsModal() {
  pushDialog('Preferencias de videKode_', ({ repaint, close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '8px';
    const curTheme = getTheme();
    const mkToggle = (label, active, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vk-pick-item' + (active ? ' is-on' : '');
      b.innerHTML = `<span>${esc(label)}</span><strong>${active ? 'Si' : 'No'}</strong>`;
      b.onclick = () => { onClick(); repaint(); };
      return b;
    };
    box.appendChild(mkToggle('Tema oscuro', curTheme === 'dark', () => applyThemeAndPrefs(curTheme === 'dark' ? 'light' : 'dark')));
    box.appendChild(mkToggle('Texto mas grande', PREFS.large, () => { PREFS.large = !PREFS.large; savePrefs(); applyThemeAndPrefs(); }));
    box.appendChild(mkToggle('Reducir movimiento', PREFS.still, () => { PREFS.still = !PREFS.still; savePrefs(); applyThemeAndPrefs(); }));
    const curLang = (() => { try { return localStorage.getItem('edt_lang') || 'es'; } catch { return 'es'; } })();
    box.appendChild(mkToggle('Idioma interfaz (ES / EN)', curLang === 'en', () => {
      const langBtn = document.querySelector('.topbar button[aria-label*="idioma" i], .topbar button[aria-label*="language" i], .topbar > button:not(#btn-back):not(.vk-hdr-btn)');
      if (langBtn) langBtn.click();
      else { try { localStorage.setItem('edt_lang', curLang === 'en' ? 'es' : 'en'); } catch {} location.reload(); }
    }));
    const bGuide = document.createElement('button');
    bGuide.type = 'button';
    bGuide.className = 'vk-btn';
    bGuide.textContent = 'Ver guia de botones de Vista previa';
    bGuide.onclick = () => close(openPreviewGuideModal);
    const bBridge = document.createElement('button');
    bBridge.type = 'button';
    bBridge.className = 'vk-btn';
    bBridge.textContent = 'Copiar script puente para otros dominios';
    bBridge.onclick = () => copyText(`<script src="${location.origin}/edt/v-edt-vivo-1/videkode-bridge.js?v=vk6"></script>`, 'Script puente copiado');
    box.append(bGuide, bBridge);
    return box;
  });
}

function openDiagnosticModal(missionId = '') {
  pushDialog('Algo salio mal · Diagnostico Offline', () => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    box.innerHTML = `<p class="vk-muted">Pega la salida de tu terminal. Se censuran secretos automaticamente antes de analizar o exportar.</p>`;
    const ta = document.createElement('textarea');
    ta.className = 'vk-textarea';
    ta.placeholder = 'Pega el error de Alpine, Node, Git o Firebase...';
    const out = document.createElement('div');
    out.style.display = 'grid';
    out.style.gap = '8px';
    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'vk-btn primary';
    runBtn.textContent = 'Analizar error sin internet';
    runBtn.onclick = () => {
      if (!ta.value.trim()) { showToast('Pega primero el texto del error'); return; }
      const res = diagnoseTerminal(ta.value, { adn: ST.adn, missionId });
      out.innerHTML = `
        <div class="vk-card">
          <span class="vk-pill ${res.matched ? 'ok' : 'warn'}">${res.matched ? 'Solucion local encontrada' : 'No catalogado · Listo para IA'}</span>
          <strong>${esc(res.rule.title)}</strong>
          <p class="vk-muted">${esc(res.rule.cause)}</p>
          <p style="margin:0;font-size:12.5px"><strong>Reparacion:</strong> ${esc(res.rule.fix)}</p>
          ${res.rule.cmd ? `<div class="vk-cmd"><code>${esc(res.rule.cmd)}</code></div>` : ''}
        </div>`;
      const row = document.createElement('div');
      row.className = 'vk-btn-grid';
      if (res.rule.cmd) {
        const c1 = document.createElement('button');
        c1.type = 'button'; c1.className = 'vk-btn'; c1.textContent = 'Copiar comando';
        c1.onclick = () => copyText(res.rule.cmd, 'Comando copiado');
        row.appendChild(c1);
      }
      const c2 = document.createElement('button');
      c2.type = 'button'; c2.className = 'vk-btn blue'; c2.textContent = 'Copiar JSON para IA';
      c2.onclick = () => copyText(JSON.stringify(res.llmPacket, null, 2), 'Diagnostico JSON copiado');
      row.appendChild(c2);
      out.appendChild(row);
    };
    box.append(ta, runBtn, out);
    return box;
  });
}

function openExportJsonModal(mission) {
  const pkt = exportMissionJson({ projectName: ST.adn.brand, adn: ST.adn, mission, gateState: ST.gates[mission.id] });
  const text = JSON.stringify(pkt, null, 2);
  pushDialog('Paquete JSON · ' + mission.id, () => {
    const box = document.createElement('div');
    box.style.display = 'grid'; box.style.gap = '9px';
    box.innerHTML = `<p class="vk-muted">Contexto limpio y sin credenciales para Gemini, ChatGPT o Claude.</p><pre class="vk-pre">${esc(text)}</pre>`;
    const btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'vk-btn primary'; btn.textContent = 'Copiar JSON';
    btn.onclick = () => copyText(text, 'JSON de mision copiado');
    box.appendChild(btn);
    return box;
  });
}


function openProgressSummaryModal() {
  const prog = computeRouteProgress(ST.adn.routeId, ST.gates);
  const done = prog.items.filter(m => m.state === 'completada');
  const now = prog.items.filter(m => m.state === 'actual');
  const left = prog.items.filter(m => m.state === 'bloqueada');
  pushDialog('Resumen de avance · ' + prog.pct + '%', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '10px';
    box.innerHTML = `
      <div class="vk-card" style="padding:10px">
        <div class="vk-row-nowrap">
          <span class="vk-eyebrow">${esc(prog.route.shortName)}</span>
          <strong style="font-size:15px">${prog.pct}% (${prog.completed}/${prog.total})</strong>
        </div>
        <div class="vk-meter"><i style="width:${prog.pct}%"></i></div>
      </div>
      <div style="display:grid;gap:6px">
        <span class="vk-eyebrow" style="color:var(--vk-green)">Lo que ya lograste (${done.length})</span>
        ${done.length ? done.map(m => `<div class="vk-sum-row is-done"><span class="vk-row-tight vk-ell">${svgIcon('check', 14)}<span class="vk-ell">${esc(m.id)} · ${esc(m.title)}</span></span><span class="vk-pill ok">${esc(CONFIDENCE_LEVELS[m.gate.level]?.label || 'Listo')}</span></div>`).join('') : '<p class="vk-muted">Completa tu primera mision para iniciar tu historial.</p>'}
      </div>
      <div style="display:grid;gap:6px">
        <span class="vk-eyebrow" style="color:var(--vk-orange)">Lo que te falta (${now.length + left.length})</span>
        ${now.map(m => `<div class="vk-sum-row is-now"><span class="vk-row-tight vk-ell">${svgIcon('play', 14)}<span class="vk-ell">${esc(m.id)} · ${esc(m.title)}</span></span><span class="vk-pill warn">En curso</span></div>`).join('')}
        ${left.map(m => `<div class="vk-sum-row"><span class="vk-row-tight vk-ell">${svgIcon('lock', 14)}<span class="vk-ell">${esc(m.id)} · ${esc(m.title)}</span></span><small style="color:var(--vk-muted)">Pendiente</small></div>`).join('')}
      </div>
    `;
    const ok = document.createElement('button');
    ok.type = 'button'; ok.className = 'vk-btn primary'; ok.textContent = 'Continuar';
    ok.onclick = () => close();
    box.appendChild(ok);
    return box;
  });
}

/* ===== SHELL 1: VIDE (VENTANA FIJA + FILTROS) ===== */
function renderVideShell() {
  const root = document.getElementById('vk-studio-root');
  if (!root || activeShell !== 'vide') return;
  const prog = computeRouteProgress(ST.adn.routeId, ST.gates);
  const online = navigator.onLine !== false;

  const listActual = prog.items.filter(m => m.state === 'actual');
  const listPend = prog.items.filter(m => m.state === 'bloqueada');
  const listDone = prog.items.filter(m => m.state === 'completada');
  const visible = ST.filter === 'pendientes' ? listPend : ST.filter === 'completadas' ? listDone : listActual;

  const wrap = document.createElement('div');
  wrap.className = 'vk-fixed-wrap';

  const topFixed = document.createElement('div');
  topFixed.className = 'vk-top-fixed';
  topFixed.innerHTML = `
    <div class="vk-row-nowrap">
      <button type="button" class="vk-pill vk-pill-btn" id="vk-pick-route">
        <span class="vk-ell">${esc(ST.adn.domain || ST.adn.brand)}</span>${svgIcon('chev', 13)}
      </button>
      <div class="vk-row-tight">
        <span class="vk-pill ok">${online ? 'Sincronizado' : 'Offline'}</span>
        <span class="vk-pill warn">Local 100%</span>
      </div>
    </div>
    <div class="vk-card">
      <button type="button" class="vk-prog-trigger" id="vk-prog-summary" aria-label="Ver resumen de avance">
        <div class="vk-row-nowrap">
          <span class="vk-eyebrow vk-ell">${esc(prog.current.phase)}</span>
          <span class="vk-row-tight" style="white-space:nowrap"><strong style="font-size:12px">${prog.pct}% (${prog.completed}/${prog.total})</strong>${svgIcon('chev', 13)}</span>
        </div>
        <div class="vk-meter"><i style="width:${prog.pct}%"></i></div>
      </button>
      <div class="vk-row-nowrap" style="margin-top:2px">
        <span class="vk-eyebrow">ADN del Proyecto</span>
        <button type="button" class="vk-btn sm" id="vk-edit-adn">Editar ADN</button>
      </div>
      <div class="vk-adn-compact">
        <div class="vk-adn-item"><span class="vk-adn-k">DOM:</span><span class="vk-adn-v">${esc(ST.adn.domain || '-')}</span></div>
        <div class="vk-adn-item"><span class="vk-adn-k">ID:</span><span class="vk-adn-v">${esc(ST.adn.projectId || 'M03')}</span></div>
        <div class="vk-adn-item"><span class="vk-adn-k">REPO:</span><span class="vk-adn-v">${esc(ST.adn.repo || 'Sin conectar')}</span></div>
        <div class="vk-adn-item"><span class="vk-adn-k">ENV:</span><span class="vk-adn-v">${esc(ST.adn.env)}</span></div>
      </div>
    </div>
    <div class="vk-filters" role="tablist" aria-label="Filtrar misiones">
      <button type="button" data-vk-f="actual" class="${ST.filter === 'actual' ? 'is-on' : ''}">En curso (${listActual.length})</button>
      <button type="button" data-vk-f="pendientes" class="${ST.filter === 'pendientes' ? 'is-on' : ''}">Pendientes (${listPend.length})</button>
      <button type="button" data-vk-f="completadas" class="${ST.filter === 'completadas' ? 'is-on' : ''}">Completadas (${listDone.length})</button>
    </div>
  `;

  const scrollList = document.createElement('div');
  scrollList.className = 'vk-missions-scroll';

  if (!visible.length) {
    const empty = document.createElement('div');
    empty.className = 'vk-card';
    empty.innerHTML = `<p class="vk-muted" style="text-align:center;padding:12px 0">${ST.filter === 'actual' ? 'Todas las misiones de esta ruta estan completas.' : 'No hay misiones en esta categoria.'}</p>`;
    scrollList.appendChild(empty);
  }

  for (const m of visible) {
    if (m.state === 'completada') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-m-done';
      const lv = CONFIDENCE_LEVELS[m.gate.level]?.label || 'Declarado';
      btn.innerHTML = `
        <span class="vk-row-tight vk-ell">${svgIcon('check', 15)}<span class="vk-ell">${esc(m.id)} · ${esc(m.title)}</span></span>
        <span class="vk-pill ok">${esc(lv)}</span>`;
      btn.onclick = () => {
        pushDialog(`${m.id} · ${m.title}`, ({ close }) => {
          const d = document.createElement('div');
          d.style.display = 'grid'; d.style.gap = '9px';
          d.innerHTML = `<p class="vk-muted">Nivel de confianza: <strong>${esc(lv)}</strong></p><pre class="vk-pre">${esc(m.gate.value || 'Completada')}</pre>`;
          const bRe = document.createElement('button');
          bRe.type = 'button'; bRe.className = 'vk-btn'; bRe.textContent = 'Reabrir esta mision';
          bRe.onclick = () => { delete ST.gates[m.id]; ST.filter = 'actual'; saveState(); close(renderVideShell); };
          d.appendChild(bRe);
          return d;
        });
      };
      scrollList.appendChild(btn);
    } else if (m.state === 'actual') {
      const cmd = interpolateCommand(m.command, ST.adn);
      const card = document.createElement('div');
      card.className = 'vk-m-active';
      const prefill = (m.gateField && ST.adn[m.gateField]) || m.gate.value || '';
      card.innerHTML = `
        <div class="vk-row-nowrap">
          <span class="vk-row-tight vk-ell" style="color:var(--vk-orange)">${svgIcon('play', 15)}<strong class="vk-ell">${esc(m.id)} · ${esc(m.title)}</strong></span>
          <span class="vk-pill warn">Activa</span>
        </div>
        <p class="vk-muted">${esc(m.summary)}</p>
        <div class="vk-risk"><strong>Por que importa:</strong> ${esc(m.risk)}</div>
        <div class="vk-cmd"><code>${esc(cmd)}</code><button type="button" class="vk-btn sm" data-copy-cmd>${svgIcon('copy', 13)} Copiar</button></div>
        <label class="vk-muted">Compuerta · ${esc(m.gateLabel)}
          <input class="vk-input" id="vk-gate-in" value="${esc(prefill)}" placeholder="${esc(m.placeholder || '')}">
        </label>
        <div id="vk-gate-msg" class="vk-muted"></div>
        <div class="vk-btn-grid">
          <button type="button" class="vk-btn" id="vk-btn-export">JSON para IA</button>
          <button type="button" class="vk-btn primary" id="vk-btn-unlock">Desbloquear</button>
        </div>
        <div class="vk-row-nowrap">
          <button type="button" class="vk-btn sm" id="vk-btn-already">Ya tengo este paso</button>
          <button type="button" class="vk-btn sm" id="vk-btn-sos-m">${svgIcon('wrench', 13)} Algo salio mal</button>
        </div>
      `;
      card.querySelector('[data-copy-cmd]').onclick = () => copyText(cmd, 'Comando copiado');
      card.querySelector('#vk-btn-export').onclick = () => openExportJsonModal(m);
      card.querySelector('#vk-btn-sos-m').onclick = () => openDiagnosticModal(m.id);
      const completeGate = (forceDeclarado = false) => {
        const val = card.querySelector('#vk-gate-in').value;
        const res = forceDeclarado
          ? { passed: true, level: 'declarado', value: maskSecrets(val.trim() || 'Completado previamente') }
          : validateGate(m, val);
        if (!res.passed) {
          card.querySelector('#vk-gate-msg').textContent = res.reason;
          return;
        }
        ST.gates[m.id] = { passed: true, level: res.level, value: res.value, at: Date.now() };
        if (m.gateField && res.value) ST.adn = sanitizeAdn({ ...ST.adn, [m.gateField]: res.value });
        saveState();
        showToast(`${m.id} completada (${CONFIDENCE_LEVELS[res.level].label})`);
        renderVideShell();
      };
      card.querySelector('#vk-btn-unlock').onclick = () => completeGate(false);
      card.querySelector('#vk-btn-already').onclick = () => completeGate(true);
      scrollList.appendChild(card);
    } else {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-m-lock';
      btn.innerHTML = `<span class="vk-row-tight vk-ell">${svgIcon('lock', 14)}<span class="vk-ell">${esc(m.id)} · ${esc(m.title)}</span></span><small>Pendiente</small>`;
      btn.onclick = () => showToast(`Completa ${prog.current.id} primero para desbloquear ${m.id}`);
      scrollList.appendChild(btn);
    }
  }

  wrap.append(topFixed, scrollList);
  root.replaceChildren(wrap);

  topFixed.querySelector('#vk-prog-summary').onclick = openProgressSummaryModal;
  topFixed.querySelector('#vk-edit-adn').onclick = openAdnModal;
  topFixed.querySelector('#vk-pick-route').onclick = () => {
    const items = Object.values(ROUTES).map(r => ({ id: r.id, label: r.name, sub: `${r.missions.length} misiones` }));
    openPicker('Elegir Ruta de Ingenieria', items, ST.adn.routeId, id => {
      ST.adn = sanitizeAdn({ ...ST.adn, routeId: id });
      ST.filter = 'actual';
      saveState();
      renderVideShell();
    });
  };
  topFixed.querySelectorAll('[data-vk-f]').forEach(b => {
    b.onclick = () => { ST.filter = b.dataset.vkF; saveState(); renderVideShell(); };
  });
}

/* ===== SHELL 2 (KODE_) -> VISTA PREVIA A ESCALA REAL + BORRADOR HASTA GUARDAR ===== */
function fitPreviewDevice() {
  const stage = document.getElementById('vk-pv-stage');
  const devEl = document.getElementById('vk-pv-device');
  const iframe = document.getElementById('vk-live-iframe');
  if (!stage || !devEl || !iframe) return;
  const devObj = DEVICES.find(d => d.id === ST.device) || DEVICES[0];
  const availW = Math.max(120, stage.clientWidth - 16);
  const availH = Math.max(160, stage.clientHeight - 16);
  const scale = Math.max(0.15, Math.min(availW / devObj.w, availH / devObj.h, 1));
  devEl.style.width = Math.floor(devObj.w * scale) + 'px';
  devEl.style.height = Math.floor(devObj.h * scale) + 'px';
  iframe.style.width = devObj.w + 'px';
  iframe.style.height = devObj.h + 'px';
  iframe.style.transform = `scale(${scale})`;
}

function clearIframeGuides() {
  const iframe = document.getElementById('vk-live-iframe');
  try { iframe?.contentWindow?.postMessage({ target: 'videkode-bridge', type: 'clear' }, '*'); } catch {}
}

function openDraftComposer(draft) {
  pendingDraft = draft;
  renderOverlayGraphics();
  const nextNum = INSP.notes.length + 1;
  const modeLabel = draft.tool === 'dom' ? 'DOM' : draft.tool === 'rect' ? 'Marco libre' : 'Trazo lapiz';
  let saved = false;

  pushDialog(`Nueva marca #${nextNum} · ${modeLabel}`, ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    box.innerHTML = `
      <p class="vk-muted">Esta seleccion aun es borrador. Solo aparece como numero en pantalla si pulsas <strong>Guardar marca</strong>.</p>
      <div class="vk-row-nowrap">
        <span class="vk-pill info">Ruta: ${esc(draft.route)}</span>
        ${draft.size ? `<span class="vk-pill">${esc(draft.size)}</span>` : ''}
      </div>
      ${draft.selector ? `<div class="vk-cmd"><code>${esc(draft.selector)}</code></div>` : ''}
    `;
    const ta = document.createElement('textarea');
    ta.className = 'vk-textarea';
    ta.placeholder = 'Escribe que hay que corregir o mejorar aqui...';
    ta.value = draft.comment || '';
    ta.oninput = e => { draft.comment = e.target.value; };

    const row = document.createElement('div');
    row.className = 'vk-btn-grid';
    const bCancel = document.createElement('button');
    bCancel.type = 'button';
    bCancel.className = 'vk-btn danger';
    bCancel.textContent = 'Anular';
    bCancel.onclick = () => {
      pendingDraft = null;
      clearIframeGuides();
      close(() => { renderOverlayGraphics(); renderPreviewToolbar(); showToast('Marca anulada'); });
    };
    const bSave = document.createElement('button');
    bSave.type = 'button';
    bSave.className = 'vk-btn blue';
    bSave.textContent = `Guardar marca #${nextNum}`;
    bSave.onclick = () => {
      saved = true;
      draft.comment = ta.value.trim();
      INSP.notes.push(draft);
      pendingDraft = null;
      saveInsp();
      clearIframeGuides();
      close(() => { renderOverlayGraphics(); renderPreviewToolbar(); showToast(`Marca #${nextNum} guardada`); });
    };
    row.append(bCancel, bSave);
    box.append(ta, row);
    setTimeout(() => { try { ta.focus(); } catch {} }, 30);
    return box;
  }, {
    onDismiss: () => {
      if (!saved) {
        pendingDraft = null;
        clearIframeGuides();
        renderOverlayGraphics();
        renderPreviewToolbar();
      }
    }
  });
}

function openEditNoteModal(noteId) {
  const note = INSP.notes.find(n => n.id === noteId);
  if (!note) return;
  const num = INSP.notes.indexOf(note) + 1;
  const modeLabel = note.tool === 'dom' ? 'DOM' : note.tool === 'rect' ? 'Marco libre' : 'Trazo lapiz';

  pushDialog(`Marca #${num} · ${modeLabel}`, ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '9px';
    box.innerHTML = `
      <div class="vk-row-nowrap">
        <span class="vk-pill info">Ruta: ${esc(note.route || '/')}</span>
        ${note.size ? `<span class="vk-pill">${esc(note.size)}</span>` : ''}
      </div>
      ${note.selector ? `<div class="vk-cmd"><code>${esc(note.selector)}</code></div>` : ''}
    `;
    const ta = document.createElement('textarea');
    ta.className = 'vk-textarea';
    ta.placeholder = 'Escribe tu observacion para esta marca...';
    ta.value = note.comment || '';
    ta.oninput = e => { note.comment = e.target.value; saveInsp(); };

    const row = document.createElement('div');
    row.className = 'vk-btn-grid';
    const bDel = document.createElement('button');
    bDel.type = 'button';
    bDel.className = 'vk-btn danger';
    bDel.textContent = 'Eliminar marca';
    bDel.onclick = () => {
      INSP.notes = removeNoteAndReindex(INSP.notes, note.id);
      saveInsp();
      close(() => { renderOverlayGraphics(); renderPreviewToolbar(); showToast('Marca eliminada · numeracion reordenada'); });
    };
    const bDone = document.createElement('button');
    bDone.type = 'button';
    bDone.className = 'vk-btn blue';
    bDone.textContent = 'Guardar y minimizar';
    bDone.onclick = () => {
      note.comment = ta.value.trim();
      saveInsp();
      close(() => { renderOverlayGraphics(); renderPreviewToolbar(); });
    };
    row.append(bDel, bDone);
    box.append(ta, row);
    return box;
  });
}

function openMarksListModal() {
  pushDialog(`Lista de marcas (${INSP.notes.length})`, ({ close, repaint }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '8px';
    if (!INSP.notes.length) {
      box.innerHTML = `<p class="vk-muted">Aun no has guardado marcas en esta sesion. Elige DOM, Marco o Lapiz abajo y guarda tu primera observacion.</p>`;
      return box;
    }
    box.innerHTML = `<p class="vk-muted">Toca una marca para editarla o el icono de papelera para eliminarla (los numeros siguientes se reordenan automaticamente).</p>`;
    const list = document.createElement('div');
    list.style.display = 'grid';
    list.style.gap = '6px';

    INSP.notes.forEach((n, idx) => {
      const num = idx + 1;
      const modeLabel = n.tool === 'dom' ? 'DOM' : n.tool === 'rect' ? 'Marco' : 'Lapiz';
      const row = document.createElement('div');
      row.className = 'vk-pick-row';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vk-pick-item';
      btn.innerHTML = `
        <span class="vk-num-badge">${num}</span>
        <span class="vk-ell" style="flex:1 1 0">
          <strong>${esc(modeLabel)} · ${esc(n.route || '/')}</strong>
          <br><small style="color:var(--vk-muted)">${esc(n.comment || n.selector || 'Sin nota escrita')}</small>
        </span>`;
      btn.onclick = () => close(() => openEditNoteModal(n.id));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'vk-btn sm danger';
      del.setAttribute('aria-label', `Eliminar marca ${num}`);
      del.innerHTML = svgIcon('trash', 14);
      del.onclick = () => {
        INSP.notes = removeNoteAndReindex(INSP.notes, n.id);
        saveInsp();
        renderOverlayGraphics();
        renderPreviewToolbar();
        showToast('Marca eliminada · numeros reordenados');
        if (INSP.notes.length) {
          dlgStack[dlgStack.length - 1].title = `Lista de marcas (${INSP.notes.length})`;
          repaint();
        } else {
          close();
        }
      };

      row.append(btn, del);
      list.appendChild(row);
    });

    const finBtn = document.createElement('button');
    finBtn.type = 'button';
    finBtn.className = 'vk-btn primary';
    finBtn.textContent = `Finalizar y guardar en 1 ticket (${INSP.notes.length})`;
    finBtn.onclick = () => close(openFinalizeSessionModal);

    box.append(list, finBtn);
    return box;
  });
}

function openFinalizeSessionModal(archiveEntry = null) {
  const sourceMarks = archiveEntry ? (archiveEntry.marks || []) : INSP.notes;
  if (!sourceMarks.length) {
    showToast('Guarda al menos una marca antes de finalizar');
    return;
  }
  const routes = [...new Set(sourceMarks.map(m => canonicalRoute(m.route || '/')))];
  const ctx = window.__VK_EDT_BRIDGE__?.getBoardContext?.() || { projects: [], activeProjectId: '', modules: [] };
  let selProjectId = archiveEntry?.projectId || ctx.activeProjectId || ctx.projects[0]?.id || '';
  let selMission = archiveEntry?.mission || 'Interfaz';
  let availableMods = [...new Set(['Interfaz', 'General', ...(ctx.modules || [])])].slice(0, 8);
  let sessionTitle = archiveEntry?.title || ('Auditoria visual · ' + (routes.length === 1 ? routes[0] : routes.length + ' vistas') + ' (' + sourceMarks.length + ' marcas)');

  pushDialog('Guardar inspeccion (' + sourceMarks.length + ' marcas)', ({ close }) => {
    const box = document.createElement('div');
    box.style.display = 'grid';
    box.style.gap = '10px';

    box.innerHTML = `
      <div class="vk-row-nowrap">
        <span class="vk-pill info">${sourceMarks.length} marcas</span>
        <span class="vk-pill vk-ell">${esc(routes.join(', '))}</span>
      </div>
    `;

    const titLbl = document.createElement('label');
    titLbl.className = 'vk-muted';
    titLbl.textContent = 'Titulo del ticket';
    const inp = document.createElement('input');
    inp.className = 'vk-input';
    inp.value = sessionTitle;
    inp.oninput = e => { sessionTitle = e.target.value; };
    titLbl.appendChild(inp);
    box.appendChild(titLbl);

    // Selector tactil de Proyecto
    const projWrap = document.createElement('div');
    projWrap.style.display = 'grid'; projWrap.style.gap = '6px';
    const projHdr = document.createElement('span');
    projHdr.className = 'vk-eyebrow';
    projHdr.textContent = 'Proyecto destino';
    const projChips = document.createElement('div');
    projChips.className = 'vk-step-chips';

    // Selector tactil de Fase / Modulo
    const modWrap = document.createElement('div');
    modWrap.style.display = 'grid'; modWrap.style.gap = '6px';
    const modHdr = document.createElement('span');
    modHdr.className = 'vk-eyebrow';
    modHdr.textContent = 'Fase o modulo';
    const modChips = document.createElement('div');
    modChips.className = 'vk-step-chips';

    const paintMods = () => {
      modChips.replaceChildren();
      for (const m of availableMods) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'vk-step-chip' + (selMission === m ? ' is-on' : '');
        b.textContent = m;
        b.onclick = () => { selMission = m; paintMods(); };
        modChips.appendChild(b);
      }
    };

    const paintProjects = () => {
      projChips.replaceChildren();
      if (!ctx.projects.length) {
        const p = document.createElement('p');
        p.className = 'vk-muted';
        p.textContent = 'Sin proyectos en el tablero aun: se guardara en tu Historial listo para descargar y compartir con IA.';
        projChips.appendChild(p);
        return;
      }
      for (const p of ctx.projects) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'vk-step-chip' + (selProjectId === p.id ? ' is-on' : '');
        b.textContent = p.name;
        b.onclick = async () => {
          selProjectId = p.id;
          paintProjects();
          const mods = await window.__VK_EDT_BRIDGE__?.loadProjectModules?.(p.id);
          if (Array.isArray(mods)) {
            availableMods = [...new Set(['Interfaz', 'General', ...mods])].slice(0, 8);
            if (!availableMods.includes(selMission)) selMission = availableMods[0];
            paintMods();
          }
        };
        projChips.appendChild(b);
      }
    };

    paintProjects();
    paintMods();
    projWrap.append(projHdr, projChips);
    modWrap.append(modHdr, modChips);
    box.append(projWrap, modWrap);

    const btnContinue = document.createElement('button');
    btnContinue.type = 'button';
    btnContinue.className = 'vk-btn primary lg';
    btnContinue.textContent = 'Guardar y Continuar';
    btnContinue.onclick = async () => {
      btnContinue.disabled = true;
      btnContinue.textContent = 'Guardando en tablero...';
      const formatted = formatConsolidatedTicket(sessionTitle, sourceMarks);
      const criteria = sourceMarks.map((n, i) => {
        const noteTxt = maskSecrets(n.comment || n.selector || ('Punto ' + (i + 1))).trim();
        return '#' + (i + 1) + ' (' + canonicalRoute(n.route || '/') + '): ' + noteTxt.slice(0, 120);
      });

      // 1) Respaldo indestructible PRIMERO antes de cualquier llamada o limpieza
      const entry = {
        id: archiveEntry?.id || ('insp-' + Date.now().toString(36)),
        at: archiveEntry?.at || Date.now(),
        title: formatted.title,
        body: formatted.body,
        marks: structuredClone(sourceMarks),
        projectId: selProjectId,
        projectName: ctx.projects.find(x => x.id === selProjectId)?.name || '',
        mission: selMission,
        ticketId: archiveEntry?.ticketId || '',
        rescued: false
      };
      ARCHIVE = upsertArchiveEntry(ARCHIVE, entry);
      saveArchive();
      try { localStorage.setItem(LAST_FIN_KEY, JSON.stringify(entry)); } catch {}

      // 2) Crear ticket directo en el tablero (nube u offline sin perder nada)
      let saveRes = null;
      if (selProjectId && window.__VK_EDT_BRIDGE__?.saveInspectionTicket) {
        try {
          saveRes = await window.__VK_EDT_BRIDGE__.saveInspectionTicket({
            projectId: selProjectId,
            title: formatted.title,
            mission: selMission,
            goal: formatted.body,
            criteria
          });
          if (saveRes?.ok && saveRes.ticketId) {
            entry.ticketId = saveRes.ticketId;
            entry.projectName = saveRes.projectName || entry.projectName;
            ARCHIVE = upsertArchiveEntry(ARCHIVE, entry);
            saveArchive();
            try { localStorage.setItem(LAST_FIN_KEY, JSON.stringify(entry)); } catch {}
          }
        } catch {}
      }

      // 3) Solo limpiamos la sesion activa DESPUES de asegurar respaldo + guardado
      if (!archiveEntry) {
        INSP = { active: false, paused: false, tool: 'dom', notes: [] };
        pendingDraft = null;
        saveInsp();
        clearIframeGuides();
      }
      close(() => {
        renderPreviewShell();
        openDeliveryModal(entry, saveRes);
      });
    };

    const row = document.createElement('div');
    row.className = 'vk-btn-grid';
    const bList = document.createElement('button');
    bList.type = 'button'; bList.className = 'vk-btn'; bList.textContent = 'Revisar marcas';
    bList.onclick = () => close(openMarksListModal);
    const bDrop = document.createElement('button');
    bDrop.type = 'button'; bDrop.className = 'vk-btn danger'; bDrop.textContent = 'Descartar sesion';
    bDrop.onclick = () => {
      if (bDrop.dataset.armed !== '1') { bDrop.dataset.armed = '1'; bDrop.textContent = 'Confirmar descarte'; return; }
      INSP = { active: false, paused: false, tool: 'dom', notes: [] };
      pendingDraft = null;
      saveInsp();
      close(() => { renderPreviewShell(); showToast('Sesion descartada'); });
    };
    row.append(bList, bDrop);

    box.append(btnContinue, row);
    return box;
  });
}

function syncIframeBridgeState() {
  const iframe = document.getElementById('vk-live-iframe');
  if (!iframe) return;
  const domActive = INSP.active && !INSP.paused && INSP.tool === 'dom';
  try { iframe.contentWindow?.postMessage({ target: 'videkode-bridge', type: 'toggle', active: domActive }, '*'); } catch {}
}

function renderOverlayGraphics(liveShape = null) {
  const svg = document.getElementById('vk-insp-svg');
  const pins = document.getElementById('vk-pins-layer');
  const overlay = document.getElementById('vk-insp-overlay');
  const dev = document.getElementById('vk-pv-device');
  if (!svg || !pins || !overlay || !dev) return;

  const isDrawingTool = INSP.active && !INSP.paused && (INSP.tool === 'rect' || INSP.tool === 'draw');
  overlay.classList.toggle('is-drawing', isDrawingTool);
  dev.classList.toggle('is-inspecting', INSP.active && !INSP.paused);
  syncIframeBridgeState();

  const cur = canonicalRoute(currentFramePath);
  const routeNotes = INSP.notes.filter(n => !n.route || canonicalRoute(n.route) === cur);
  const shapes = [];

  for (const n of routeNotes) {
    if (n.rect) {
      shapes.push(`<rect x="${n.rect.x}" y="${n.rect.y}" width="${n.rect.w}" height="${n.rect.h}" fill="rgba(37,99,235,0.14)" stroke="#2563eb" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`);
    }
    if (Array.isArray(n.points) && n.points.length > 1) {
      const pts = n.points.map(p => `${p[0]},${p[1]}`).join(' ');
      shapes.push(`<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`);
    }
  }

  // Borrador pendiente (discontinuo, sin numero hasta confirmar Guardar)
  if (pendingDraft && canonicalRoute(pendingDraft.route) === cur) {
    if (pendingDraft.rect) {
      const r = pendingDraft.rect;
      shapes.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="rgba(37,99,235,0.22)" stroke="#2563eb" stroke-width="2" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>`);
    }
    if (Array.isArray(pendingDraft.points) && pendingDraft.points.length > 1) {
      const pts = pendingDraft.points.map(p => `${p[0]},${p[1]}`).join(' ');
      shapes.push(`<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-dasharray="4 3" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`);
    }
  }

  if (liveShape?.type === 'rect') {
    const r = liveShape.rect;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    shapes.push(`<line x1="0" y1="${cy}" x2="100" y2="${cy}" stroke="rgba(37,99,235,0.75)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`);
    shapes.push(`<line x1="${cx}" y1="0" x2="${cx}" y2="100" stroke="rgba(37,99,235,0.75)" stroke-width="1" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`);
    shapes.push(`<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="rgba(37,99,235,0.18)" stroke="#2563eb" stroke-width="2" vector-effect="non-scaling-stroke"/>`);
  } else if (liveShape?.type === 'draw' && liveShape.points.length > 1) {
    const pts = liveShape.points.map(p => `${p[0]},${p[1]}`).join(' ');
    shapes.push(`<polyline points="${pts}" fill="none" stroke="#2563eb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`);
  }

  svg.innerHTML = shapes.join('');
  pins.replaceChildren();
  if (INSP.active) {
    INSP.notes.forEach((n, idx) => {
      if (n.route && canonicalRoute(n.route) !== cur) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'vk-pin';
      b.style.left = (n.pinX ?? 50) + '%';
      b.style.top = (n.pinY ?? 50) + '%';
      b.textContent = String(idx + 1);
      b.setAttribute('aria-label', `Ver marca ${idx + 1}`);
      b.onclick = ev => { ev.stopPropagation(); openEditNoteModal(n.id); };
      pins.appendChild(b);
    });
  }
}

function renderPreviewToolbar() {
  const dock = document.getElementById('vk-insp-dock');
  const toggleBtn = document.getElementById('vk-pv-insp-btn');
  if (toggleBtn) {
    toggleBtn.className = INSP.active ? 'vk-btn sm blue' : 'vk-btn sm';
    toggleBtn.innerHTML = svgIcon('eye', 14) + (INSP.active ? ` (${INSP.notes.length})` : '');
    toggleBtn.setAttribute('aria-label', INSP.active ? 'Ver lista de marcas' : 'Iniciar inspeccion');
  }
  if (!dock) return;
  dock.hidden = !INSP.active;
  if (!INSP.active) { requestAnimationFrame(fitPreviewDevice); return; }

  dock.innerHTML = `
    <div class="vk-tool-seg" role="group" aria-label="Modo de seleccion">
      <button type="button" data-vk-tool="dom" class="${INSP.tool === 'dom' ? 'is-on' : ''}">DOM</button>
      <button type="button" data-vk-tool="rect" class="${INSP.tool === 'rect' ? 'is-on' : ''}">Marco</button>
      <button type="button" data-vk-tool="draw" class="${INSP.tool === 'draw' ? 'is-on' : ''}">Lapiz</button>
    </div>
    <button type="button" class="vk-btn sm" id="vk-insp-pause" aria-label="Pausar o marcar">${svgIcon(INSP.paused ? 'play' : 'pause', 13)}</button>
    <button type="button" class="vk-btn sm" id="vk-insp-list">${svgIcon('list', 13)} ${INSP.notes.length}</button>
    <button type="button" class="vk-btn sm primary" id="vk-insp-finish">Finalizar</button>
  `;

  dock.querySelectorAll('[data-vk-tool]').forEach(b => {
    b.onclick = () => { INSP.tool = b.dataset.vkTool; INSP.paused = false; saveInsp(); renderPreviewToolbar(); renderOverlayGraphics(); };
  });
  dock.querySelector('#vk-insp-pause').onclick = () => {
    INSP.paused = !INSP.paused;
    saveInsp(); renderPreviewToolbar(); renderOverlayGraphics();
    showToast(INSP.paused ? 'Modo navegar: toca la app normalmente' : 'Modo marcar activo');
  };
  dock.querySelector('#vk-insp-list').onclick = openMarksListModal;
  dock.querySelector('#vk-insp-finish').onclick = openFinalizeSessionModal;
  requestAnimationFrame(fitPreviewDevice);
}

function bindOverlayDrawing(overlay) {
  let drawing = false, start = null, pts = [];
  const normPt = ev => {
    const r = overlay.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((ev.clientX - r.left) / Math.max(1, r.width)) * 100));
    const y = Math.max(0, Math.min(100, ((ev.clientY - r.top) / Math.max(1, r.height)) * 100));
    return [Number(x.toFixed(2)), Number(y.toFixed(2))];
  };
  overlay.onpointerdown = ev => {
    if (!INSP.active || INSP.paused || INSP.tool === 'dom' || ev.target.closest('.vk-pin')) return;
    ev.preventDefault();
    overlay.setPointerCapture?.(ev.pointerId);
    drawing = true; start = normPt(ev); pts = [start];
  };
  overlay.onpointermove = ev => {
    if (!drawing) return;
    ev.preventDefault();
    const cur = normPt(ev);
    if (INSP.tool === 'rect') {
      renderOverlayGraphics({ type: 'rect', rect: { x: Math.min(start[0], cur[0]), y: Math.min(start[1], cur[1]), w: Math.max(1.5, Math.abs(cur[0] - start[0])), h: Math.max(1.5, Math.abs(cur[1] - start[1])) } });
    } else if (INSP.tool === 'draw') {
      pts.push(cur);
      renderOverlayGraphics({ type: 'draw', points: pts });
    }
  };
  const finishDraw = ev => {
    if (!drawing) return;
    drawing = false;
    const end = normPt(ev);
    const id = 'mk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
    const route = canonicalRoute(currentFramePath);
    if (INSP.tool === 'rect') {
      const w = Math.abs(end[0] - start[0]), h = Math.abs(end[1] - start[1]);
      if (w < 2 && h < 2) { renderOverlayGraphics(); return; }
      const rect = { x: Math.min(start[0], end[0]), y: Math.min(start[1], end[1]), w, h };
      openDraftComposer({
        id, route, tool: 'rect', rect,
        pinX: Math.min(96, rect.x + rect.w), pinY: Math.max(4, rect.y),
        comment: '', createdAt: Date.now()
      });
    } else if (INSP.tool === 'draw') {
      if (pts.length < 3) { renderOverlayGraphics(); return; }
      const sampled = pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1).slice(0, 120);
      const last = sampled[sampled.length - 1];
      openDraftComposer({
        id, route, tool: 'draw', points: sampled,
        pinX: Math.max(4, Math.min(96, last[0])), pinY: Math.max(4, Math.min(96, last[1])),
        comment: '', createdAt: Date.now()
      });
    }
  };
  overlay.onpointerup = finishDraw;
  overlay.onpointercancel = () => { drawing = false; renderOverlayGraphics(); };
}

function renderPreviewShell() {
  const root = document.getElementById('vk-preview-root');
  if (!root || activeShell !== 'kode' || !kodeInPreview) return;

  const devObj = DEVICES.find(d => d.id === ST.device) || DEVICES[0];
  const activeTarget = ST.adn.targets.find(t => t.id === ST.adn.activeTargetId) || ST.adn.targets[0] || null;
  const url = activeTarget ? resolveTargetUrl(activeTarget, location.origin) : '';
  currentFramePath = activeTarget ? canonicalRoute(activeTarget.url) : '/';

  root.innerHTML = `
    <div class="vk-pv-bar">
      <button type="button" class="vk-pv-pick" id="vk-pv-route-btn">
        <span class="vk-ell">${esc(activeTarget ? activeTarget.label : 'Sin vistas · Agregar')}</span>${svgIcon('chev', 13)}
      </button>
      <button type="button" class="vk-pv-pick" id="vk-pv-dev-btn" style="max-width:105px">
        <span class="vk-ell">${esc(devObj.label.split(' ')[0])}</span>${svgIcon('chev', 13)}
      </button>
      <button type="button" class="vk-btn sm" id="vk-pv-insp-btn" aria-label="Inspeccionar" ${activeTarget ? '' : 'disabled'}>${svgIcon('eye', 14)}</button>
      <button type="button" class="vk-btn sm" id="vk-pv-reload" aria-label="Recargar" ${activeTarget ? '' : 'disabled'}>${svgIcon('reload', 14)}</button>
      <button type="button" class="vk-btn sm" id="vk-pv-archive" aria-label="Historial de inspecciones">${svgIcon('archive', 14)}</button>
      <button type="button" class="vk-btn sm" id="vk-pv-guide" aria-label="Guia de botones">${svgIcon('help', 14)}</button>
      <button type="button" class="vk-btn sm" id="vk-pv-full" aria-label="${previewFull ? 'Salir pantalla completa' : 'Pantalla completa'}">${svgIcon(previewFull ? 'close' : 'expand', 14)}</button>
    </div>
    ${(() => {
      ARCHIVE = loadArchive();
      const rescued = ARCHIVE.find(x => x.rescued && !x.ticketId);
      return rescued ? `<div class="vk-rescue-bar" id="vk-rescue-bar"><span class="vk-ell">Respaldo recuperado (${rescued.marks.length} marcas)</span><button type="button" class="vk-btn blue sm" id="vk-rescue-open">Abrir</button></div>` : '';
    })()}
    <div class="vk-pv-stage" id="vk-pv-stage">
      ${activeTarget ? `
        <div class="vk-pv-device" id="vk-pv-device">
          <iframe id="vk-live-iframe" title="Vista previa videKode_" src="${esc(url)}"></iframe>
          <div class="vk-insp-overlay" id="vk-insp-overlay">
            <svg class="vk-insp-svg" id="vk-insp-svg" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>
          </div>
          <div class="vk-pins-layer" id="vk-pins-layer"></div>
        </div>
      ` : `
        <div class="vk-card vk-pv-empty">
          <span class="vk-eyebrow">Vista previa limpia</span>
          <strong style="font-size:15px">Aun no has agregado enlaces</strong>
          <p class="vk-muted">Registra las URLs (con https://www.) o rutas de tu proyecto para verlas a escala real e inspeccionarlas.</p>
          <button type="button" class="vk-btn primary" id="vk-empty-add">${svgIcon('plus', 15)} Agregar URL o ruta</button>
          <button type="button" class="vk-btn sm" id="vk-empty-guide">${svgIcon('help', 14)} Como funciona</button>
        </div>
      `}
    </div>
    <div class="vk-insp-dock" id="vk-insp-dock" hidden></div>
  `;

  root.querySelector('#vk-pv-archive').onclick = openArchiveModal;
  root.querySelector('#vk-pv-guide').onclick = openPreviewGuideModal;
  const rOpen = root.querySelector('#vk-rescue-open');
  if (rOpen) rOpen.onclick = () => { const rec = loadArchive().find(x => x.rescued && !x.ticketId); if (rec) openDeliveryModal(rec); };

  root.querySelector('#vk-pv-route-btn').onclick = () => {
    const items = ST.adn.targets.map(t => ({ id: t.id, label: t.label, sub: t.url }));
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'vk-btn primary';
    addBtn.innerHTML = svgIcon('plus', 14) + ' Agregar nueva URL o ruta';
    addBtn.onclick = () => closeAllDialogs(openAddTargetModal);

    openPicker('Vistas del proyecto', items, ST.adn.activeTargetId, id => {
      ST.adn = sanitizeAdn({ ...ST.adn, activeTargetId: id });
      saveState();
      renderPreviewShell();
    }, {
      extraNode: addBtn,
      onDelete: id => {
        ST.adn = sanitizeAdn({ ...ST.adn, targets: ST.adn.targets.filter(x => x.id !== id) });
        saveState();
        renderPreviewShell();
      }
    });
  };

  root.querySelector('#vk-pv-dev-btn').onclick = () => {
    openPicker('Pantalla real', DEVICES.map(d => ({ id: d.id, label: d.label, sub: `${d.w} x ${d.h} px reales` })), ST.device, id => {
      ST.device = id;
      saveState();
      renderPreviewShell();
    });
  };

  root.querySelector('#vk-pv-full').onclick = () => {
    previewFull = !previewFull;
    document.body.classList.toggle('vk-preview-full', previewFull);
    renderPreviewShell();
  };

  if (!activeTarget) {
    root.querySelector('#vk-empty-add').onclick = openAddTargetModal;
    root.querySelector('#vk-empty-guide').onclick = openPreviewGuideModal;
    maybeShowIntroGuide();
    return;
  }

  const iframe = root.querySelector('#vk-live-iframe');
  iframe.addEventListener('load', () => {
    try {
      const doc = iframe.contentDocument;
      if (doc && !doc.getElementById('vk-bridge-v6')) {
        const s = doc.createElement('script');
        s.id = 'vk-bridge-v6';
        s.src = '/edt/v-edt-vivo-1/videkode-bridge.js?v=vk6';
        doc.head?.appendChild(s);
      }
    } catch {}
    setTimeout(syncIframeBridgeState, 120);
  });

  bindOverlayDrawing(root.querySelector('#vk-insp-overlay'));

  root.querySelector('#vk-pv-insp-btn').onclick = () => {
    if (!INSP.active) {
      INSP.active = true; INSP.paused = false; saveInsp();
      showToast('Inspeccion activa · elige DOM, Marco o Lapiz abajo');
      renderPreviewToolbar();
      renderOverlayGraphics();
    } else if (!INSP.notes.length) {
      INSP.active = false; pendingDraft = null; saveInsp(); clearIframeGuides();
      showToast('Inspeccion cerrada');
      renderPreviewToolbar();
      renderOverlayGraphics();
    } else {
      openMarksListModal();
    }
  };

  root.querySelector('#vk-pv-reload').onclick = () => { iframe.src = url; };

  renderPreviewToolbar();
  renderOverlayGraphics();
  requestAnimationFrame(fitPreviewDevice);
  maybeShowIntroGuide();
}

function maybeShowIntroGuide() {
  try {
    if (!localStorage.getItem(GUIDE_KEY) && !dlgStack.length) {
      localStorage.setItem(GUIDE_KEY, '1');
      setTimeout(() => { if (activeShell === 'kode' && kodeInPreview && !dlgStack.length) openPreviewGuideModal(); }, 180);
    }
  } catch {}
}

/* ===== COORDINACION DE LOS 2 SHELLS (vide | Kode_) ===== */
function renderActiveView() {
  if (activeShell === 'vide') renderVideShell();
  else if (kodeInPreview) renderPreviewShell();
}

function setShell(next) {
  activeShell = next === 'kode' ? 'kode' : 'vide';
  const vp = document.getElementById('viewport');
  const studio = document.getElementById('vk-studio-root');
  const pv = document.getElementById('vk-preview-root');

  document.body.classList.toggle('vk-shell-vide', activeShell === 'vide');
  document.body.classList.toggle('vk-shell-kode', activeShell === 'kode');
  document.body.classList.toggle('vk-in-preview', activeShell === 'kode' && kodeInPreview);
  if (activeShell === 'vide') {
    previewFull = false;
    document.body.classList.remove('vk-preview-full');
  }

  document.querySelectorAll('.vk-shell-tab').forEach(btn => {
    const on = btn.dataset.vkShell === activeShell;
    btn.classList.toggle('is-active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  if (studio) studio.hidden = activeShell !== 'vide';
  if (pv) pv.hidden = !(activeShell === 'kode' && kodeInPreview);
  if (vp) vp.hidden = activeShell === 'vide' || (activeShell === 'kode' && kodeInPreview);

  if (activeShell === 'vide') renderVideShell();
  else if (kodeInPreview) renderPreviewShell();
}

function mountTopbarAndShells() {
  document.body.classList.add('vk-mode');
  const shell = document.getElementById('app-shell');
  const topbar = shell?.querySelector('.topbar');
  const dock = document.getElementById('dock');
  const hdrActions = document.getElementById('hdr-actions');
  if (!shell || !topbar || !dock) return;

  dock.querySelectorAll('[data-vk-nav]').forEach(el => el.remove());

  if (!document.getElementById('vk-shell-switch')) {
    const sw = document.createElement('div');
    sw.id = 'vk-shell-switch';
    sw.className = 'vk-shell-switch';
    sw.setAttribute('role', 'tablist');
    sw.setAttribute('aria-label', 'Cambiar entre vide y Kode_');
    sw.innerHTML = `
      <button type="button" class="vk-shell-tab" role="tab" data-vk-shell="vide" aria-label="vide · Configuracion y Misiones">${logoVideSvg('top')}</button>
      <button type="button" class="vk-shell-tab" role="tab" data-vk-shell="kode" aria-label="Kode_ · Construccion">${LOGO_KODE_SVG}</button>
    `;
    sw.querySelectorAll('.vk-shell-tab').forEach(b => {
      b.onclick = () => setShell(b.dataset.vkShell);
    });
    topbar.prepend(sw);
  }

  if (hdrActions) {
    if (!document.getElementById('vk-btn-sos')) {
      const sos = document.createElement('button');
      sos.id = 'vk-btn-sos';
      sos.type = 'button';
      sos.className = 'vk-hdr-btn vk-sos';
      sos.setAttribute('aria-label', 'Algo salio mal');
      sos.innerHTML = svgIcon('wrench', 14) + '<span>SOS</span>';
      sos.onclick = () => openDiagnosticModal();
      hdrActions.prepend(sos);
    }
    if (!document.getElementById('vk-btn-theme')) {
      const th = document.createElement('button');
      th.id = 'vk-btn-theme';
      th.type = 'button';
      th.className = 'vk-hdr-btn';
      th.onclick = () => applyThemeAndPrefs(getTheme() === 'dark' ? 'light' : 'dark');
      hdrActions.prepend(th);
    }
    if (!document.getElementById('vk-btn-prefs')) {
      const pr = document.createElement('button');
      pr.id = 'vk-btn-prefs';
      pr.type = 'button';
      pr.className = 'vk-hdr-btn';
      pr.setAttribute('aria-label', 'Preferencias');
      pr.innerHTML = svgIcon('gear', 15);
      pr.onclick = openPrefsModal;
      hdrActions.appendChild(pr);
    }
  }

  if (!document.getElementById('vk-studio-root')) {
    const s = document.createElement('section');
    s.id = 'vk-studio-root';
    s.hidden = true;
    shell.insertBefore(s, dock);
  }
  if (!document.getElementById('vk-preview-root')) {
    const p = document.createElement('section');
    p.id = 'vk-preview-root';
    p.hidden = true;
    shell.insertBefore(p, dock);
  }

  dock.querySelectorAll('button[data-nav]').forEach(btn => {
    if (btn.dataset.vkDockBound) return;
    btn.dataset.vkDockBound = '1';
    btn.addEventListener('click', () => {
      kodeInPreview = btn.dataset.nav === 'vivo';
      document.body.classList.toggle('vk-in-preview', activeShell === 'kode' && kodeInPreview);
      if (activeShell !== 'kode') setShell('kode');
      else {
        const vp = document.getElementById('viewport');
        const pv = document.getElementById('vk-preview-root');
        if (pv) pv.hidden = !kodeInPreview;
        if (vp) vp.hidden = kodeInPreview;
        if (kodeInPreview) renderPreviewShell();
      }
    });
  });

  const authBrand = document.querySelector('#auth-view .brand > div');
  if (authBrand && !authBrand.dataset.vkAuth) {
    authBrand.dataset.vkAuth = '1';
    authBrand.innerHTML = `<div style="display:inline-flex;align-items:center;gap:2px">${logoVideSvg('auth')}${LOGO_KODE_SVG}</div><span style="display:block;font-size:11px;color:var(--vk-muted)">Sistema operativo de proyectos</span>`;
  }
  const authImg = document.querySelector('#auth-view .brand img');
  if (authImg) authImg.style.display = 'none';

  applyThemeAndPrefs(getTheme());
}

window.addEventListener('message', e => {
  const d = e.data;
  if (!d || d.source !== 'videkode-bridge') return;
  if (d.type === 'route' && d.payload?.path) {
    currentFramePath = canonicalRoute(d.payload.path);
    renderOverlayGraphics();
  }
  if (d.type === 'inspect' && d.payload && INSP.active && !INSP.paused && INSP.tool === 'dom') {
    const p = d.payload;
    const id = 'mk-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5);
    openDraftComposer({
      id,
      route: canonicalRoute(p.path || currentFramePath),
      tool: 'dom',
      selector: p.selector || '',
      size: p.size || '',
      padding: p.padding || '',
      radius: p.radius || '',
      rect: p.rect || null,
      pinX: p.pinX ?? 50,
      pinY: p.pinY ?? 50,
      comment: '',
      createdAt: Date.now()
    });
  }
});

function boot() {
  lockViewportHeight(true);
  applyThemeAndPrefs(getTheme());
  mountTopbarAndShells();
  const shell = document.getElementById('app-shell');
  if (!shell) return;
  const onReady = () => {
    if (!shell.hidden) {
      mountTopbarAndShells();
      if (!shell.dataset.vkInitShell) {
        shell.dataset.vkInitShell = '1';
        setShell('vide');
      }
    }
  };
  new MutationObserver(onReady).observe(shell, { attributes: true, attributeFilter: ['hidden'] });
  const hdrActions = document.getElementById('hdr-actions');
  if (hdrActions) new MutationObserver(mountTopbarAndShells).observe(hdrActions, { childList: true });
  onReady();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
