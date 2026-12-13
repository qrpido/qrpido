import { getLang, setLang, t, tCount, stateLabel, applyStaticI18n } from './i18n.mjs';
import { bootFirebase, loginGoogle, loginEmail, registerEmail, resetPassword, resendVerification, logout, syncApi, agentLink, agentRun, bridgeKeys } from './api.mjs';

const $ = id => document.getElementById(id);
const EST = { pendiente: 'Pendiente', activo: 'En curso', revision: 'Por revisar', bloqueado: 'Bloqueado', aprobado: 'Aprobado' };
const CATS = ['Negocio', 'Crear web', 'Contenido', 'Organización', 'Otro'];
const S = {
  user: null, view: 'inicio', projects: [], proj: null, tid: null, face: 'obj',
  agentMode: 'owner', invites: [], lastCode: '', selExec: '', selTask: '',
  grants: [], execCtx: null, execTask: '', lease: null, regMode: false, invitesLoaded: false, liveUrl: '/pos', editMode: false, refs: [], liveSlot: '', liveHtml: '', liveMeta: null, liveSession: '', liveFrame: null,
  theme: localStorage.getItem('edt_theme') || 'dark'
};

document.documentElement.dataset.theme = S.theme;
let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'cls') n.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k.startsWith('data-') || k.startsWith('aria-')) n.setAttribute(k, String(v));
    else n[k] = v;
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c)));
  return n;
}
function appendNodes(parent, ...nodes) {
  for (const n of nodes.flat()) if (n != null && n !== false) parent.append(n.nodeType ? n : document.createTextNode(String(n)));
}
function toggleLang() {
  setLang(getLang() === "es" ? "en" : "es");
  applyStaticI18n();
  if (S.user) render();
}
function openModal(title, bodyNode) {
  const root = $('modal-root');
  const close = () => { root.hidden = true; root.replaceChildren(); };
  const sheet = el('div', { cls: 'modal-sheet stack' },
    el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, title), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: close } }, 'Cerrar')),
    bodyNode
  );
  root.onclick = e => { if (e.target === root) close(); };
  root.replaceChildren(sheet); root.hidden = false;
  return close;
}
async function buildDeliveryV2(html, verNum) {
  const clean = html.trim();
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
  const sha256 = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const ids = [...new Set([...clean.matchAll(/data-edt-id=["']([A-Za-z0-9][A-Za-z0-9._-]{0,79})["']/g)].map(m => m[1]))].slice(0, 40);
  const v = Math.max(1, parseInt(verNum, 10) || 1);
  return {
    schemaVersion: 2,
    artifact: { type: 'webapp', version: v, baseVersion: v - 1, sha256, previewId: 'PREVIEW-' + String(v).padStart(3, '0'), bundleHtml: clean },
    changes: ids.map(cid => ({ componentId: cid, route: '/', selector: '[data-edt-id="' + cid + '"]', action: v === 1 ? 'created' : 'modified', summary: 'Entrega V' + v })),
    evidence: { testsPassed: 1, testsFailed: 0 }
  };
}
const spaceId = () => S.proj?.project?.spaceId || S.proj?.project?.id || '';

function modalNuevoProyecto() {
  let cat = 'Negocio';
  const chips = el('div', { cls: 'chips' });
  const paintCats = () => chips.replaceChildren(...CATS.map(c =>
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': c === cat, on: { click: () => { cat = c; paintCats(); } } }, c)
  ));
  paintCats();
  const goal = el('textarea', { placeholder: '¿Qué quieres lograr? Ej: Lanzar el catálogo de mi tienda…' });
  const succ = el('input', { type: 'text', placeholder: '¿Cómo sabrás que se logró? (opcional)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!goal.value.trim()) return toast('Describe tu objetivo primero');
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'crearProyectoEdt', draft: { draftId: crypto.randomUUID(), activity: cat, goal: goal.value.trim(), success: succ.value.trim() } });
      close(); toast('Proyecto creado'); await cargarEntrada(r.projectId);
    } catch (e) { toast('Error: ' + e.message); btn.disabled = false; }
  } } }, 'Crear proyecto');
  const close = openModal('Nuevo proyecto', el('div', { cls: 'stack' }, el('h3', {}, 'Tipo de proyecto'), chips, goal, succ, btn));
}

function modalImportarPlan() {
  const area = el('textarea', { placeholder: 'Pega aquí el JSON EDT/1 (type: "plan")…', style: 'min-height:130px;font-family:monospace;font-size:13px' });
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', on: { change: async () => { if (fileIn.files[0]) area.value = await fileIn.files[0].text(); } } });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const plan = JSON.parse(area.value);
      const r = await syncApi({ action: 'importarPlanEdt', plan });
      close(); toast(`Plan listo (${r.count} tickets)`); await cargarEntrada(r.projectId);
    } catch (e) { toast('JSON inválido: ' + e.message); btn.disabled = false; }
  } } }, 'Importar plan EDT/1');
  const close = openModal('Importar plan JSON', el('div', { cls: 'stack' }, el('p', { cls: 'muted' }, 'Selecciona un archivo .json o pega el plan directamente.'), fileIn, area, btn));
}
function modalNuevoTicket(preset = null) {
  if (!S.proj) return;
  const idIn = el('input', { type: 'text', placeholder: 'Código opcional (ej. GK-01)' });
  const tit = el('input', { type: 'text', value: preset?.title || '', placeholder: 'Título breve de la misión' });
  const goal = el('textarea', { value: preset?.goal || '', placeholder: 'Objetivo y detalles técnicos…' });
  const crit = el('textarea', { placeholder: 'Criterios de cierre (uno por línea)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!tit.value.trim()) return toast('Escribe un título');
    btn.disabled = true;
    try {
      const criteria = crit.value.split('\n').map(x => x.trim()).filter(Boolean);
      const r = await syncApi({ action: 'crearTicketEdt', projectId: spaceId(), ticket: { id: idIn.value.trim() || undefined, title: tit.value.trim(), goal: goal.value.trim(), mission: 'Misión', criteria } });
      close(); S.tid = r.ticketId; toast('Ticket creado: ' + r.ticketId); await abrirProyecto(S.proj.project.id);
    } catch (e) { toast('Error: ' + e.message); btn.disabled = false; }
  } } }, 'Guardar ticket');
  const close = openModal('Nuevo ticket', el('div', { cls: 'stack' }, idIn, tit, goal, crit, btn));
}

function modalPublicarRama(cur) {
  if (!S.proj || !cur) return;
  const slug = String(cur.id || 'ticket').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const fileIn = el('input', { type: 'text', placeholder: 'ID del archivo .json en Drive' });
  const shaIn = el('input', { type: 'text', placeholder: 'SHA-256 esperado (64 hex)' });
  const baseIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: 'Rama base' });
  const branchIn = el('input', { type: 'text', value: 'feat/' + slug, placeholder: 'Rama destino (feat/...)' });
  const msgIn = el('input', { type: 'text', value: cur.id + ': ' + (cur.title || 'Entrega'), placeholder: 'Mensaje commit' });
  const pathsIn = el('textarea', { value: (cur.files || []).join('\n'), placeholder: 'Rutas permitidas (una por línea)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const allowedPaths = pathsIn.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!fileIn.value.trim() || !shaIn.value.trim() || !branchIn.value.trim() || !allowedPaths.length) return toast('Completa ID Drive, SHA-256, rama y rutas');
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'publicarRamaEdt', projectId: spaceId(), ticketId: cur.id, fileId: fileIn.value.trim(), expectedSha256: shaIn.value.trim(), baseBranch: baseIn.value.trim() || 'edt-vivo', targetBranch: branchIn.value.trim(), commitMessage: msgIn.value.trim() || (cur.id + ': entrega'), allowedPaths });
      close(); toast('Rama publicada: ' + r.branch + ' @ ' + r.sha.slice(0, 7)); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast('Error puente: ' + e.message); btn.disabled = false; }
  } } }, 'Confirmar publicación en GitHub');
  const close = openModal('Publicar rama · ' + cur.id, el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Solo propietario. Bloquea rescate-mapas, main y rutas protegidas.'), fileIn, shaIn, baseIn, branchIn, msgIn, pathsIn, btn));
}
function modalDesplegarVivo(cur) {
  if (!S.proj || !cur) return;
  let soloValidar = true;
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: 'Rama GitHub Actions' });
  const chips = el('div', { cls: 'chips' });
  const paint = () => chips.replaceChildren(
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': soloValidar, on: { click: () => { soloValidar = true; paint(); } } }, 'Solo validar (Preflight)'),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': !soloValidar, on: { click: () => { soloValidar = false; paint(); } } }, 'Desplegar a vivo (/edt)')
  );
  paint();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: cur.id, ref: refIn.value.trim() || 'edt-vivo', soloValidar });
      close(); toast((r.soloValidar ? 'Preflight disparado en ' : 'Deploy disparado en ') + r.ref); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast('Error deploy: ' + e.message); btn.disabled = false; }
  } } }, 'Confirmar ejecución');
  const close = openModal('Desplegar a vivo · ' + cur.id, el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Dispara el workflow aislado de /edt sin tocar POS, PIRO ni WhatsApp.'), chips, refIn, btn));
}
async function guardarTicket(tid, patch, msg = 'Actualizado') {
  try {
    await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId(), ticketId: tid, patch });
    toast(msg); await abrirProyecto(S.proj.project.id, true);
  } catch (e) { toast('No se guardó: ' + e.message); }
}

function renderInicio(vp) {
  const list = S.projects.length
    ? el('div', { cls: 'stack' }, ...S.projects.map(p =>
        el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => abrirProyecto(p.id) } },
          el('strong', {}, p.nombre || p.id), el('span', { cls: 'pill' }, 'Abrir'))
      ))
    : el('div', { cls: 'card' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Aún no tienes proyectos. Crea el primero o importa un plan EDT/1.'));
  vp.replaceChildren(
    el('div', { cls: 'card stack' },
      el('p', { cls: 'eyebrow' }, 'BIENVENIDO A GEOKATU'),
      el('h1', {}, '¿Qué quieres construir hoy?'),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary', type: 'button', on: { click: modalNuevoProyecto } }, t('btn_new_proj')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalImportarPlan } }, t('btn_import_json'))
      )
    ),
    el('h3', { style: 'margin:10px 4px' }, t('my_projects', { n: S.projects.length })),
    list
  );
}

function renderProyecto(vp) {
  if (!S.proj) {
    vp.replaceChildren(el('div', { cls: 'card stack' }, el('h2', {}, 'Sin proyecto abierto'), el('p', { cls: 'muted' }, 'Elige uno desde Inicio para ver su riel de misiones.'), el('button', { cls: 'btn primary', type: 'button', on: { click: () => go('inicio') } }, 'Ir a Inicio')));
    return;
  }
  const { project, tickets, events } = S.proj;
  const done = tickets.filter(t => t.state === 'aprobado').length;
  const pct = tickets.length ? Math.round((done / tickets.length) * 100) : 0;
  if (!tickets.some(t => t.id === S.tid)) S.tid = tickets[0]?.id || null;
  const cur = tickets.find(t => t.id === S.tid);

  const rail = el('div', { cls: 'rail' }, ...(tickets.length ? tickets.map(t =>
    el('button', { cls: 't-card', type: 'button', 'aria-pressed': t.id === S.tid, on: { click: () => { S.tid = t.id; render(); } } },
      el('div', { cls: 'row-between' }, el('span', { cls: 't-id' }, t.id), el('span', { cls: 'pill', 'data-s': t.state }, stateLabel(t.state))),
      el('span', { cls: 't-title' }, t.title || t.id),
      t.asignado ? el('small', { cls: 'muted' }, t.responsable || 'Asignado') : false
    )
  ) : [el('p', { cls: 'muted' }, 'Sin tickets. Pulsa + Ticket arriba.')]));

  const body = [];
  if (cur) {
    const seg = el('div', { cls: 'seg' }, ...[['obj', t('tab_obj')], ['elem', t('tab_elem')], ['bit', t('tab_bit')]].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': S.face === k, on: { click: () => { S.face = k; render(); } } }, l)
    ));
    const faceBox = el('div', { cls: 'stack' });
    if (S.face === 'obj') {
      const stChips = el('div', { cls: 'chips' }, ...Object.keys(EST).map(k => { const l = stateLabel(k); return
        el('button', { cls: 'chip', type: 'button', 'aria-pressed': cur.state === k, on: { click: () => k !== cur.state && guardarTicket(cur.id, { state: k }, t('lbl_state') + ': ' + l) } }, l); }) );
      const cks = (cur.criteria || []).map((txt, i) => {
        const cb = el('input', { type: 'checkbox', checked: !!(cur.checks || [])[i], on: { change: () => {
          const next = (cur.criteria || []).map((_, idx) => idx === i ? cb.checked : !!(cur.checks || [])[idx]);
          guardarTicket(cur.id, { checks: next }, 'Criterio guardado');
        } } });
        return el('label', { cls: 'check-row' }, cb, el('span', {}, txt));
      });
      const reviewBar = cur.deliveryState === 'recibida' && Number.isSafeInteger(cur.execRev)
        ? el('div', { cls: 'ev-item stack' },
            el('strong', {}, 'Entrega lista para revisar' + (cur.lastDelivery?.artifact?.previewId ? ' · ' + cur.lastDelivery.artifact.previewId : '')),
            el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
                try {
                  const checks = (cur.criteria?.length ? cur.criteria : ['OK']).map(() => true);
                  await agentRun({ op: 'aprobar', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, checks, requestId: crypto.randomUUID() });
                  toast('Entrega aprobada'); await abrirProyecto(S.proj.project.id, true);
                } catch (e) { toast(e.message); }
              } } }, 'Me gusta (Aprobar)'),
              el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
                const inp = el('textarea', { placeholder: '¿Qué quieres cambiar?' });
                const okBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
                  if (!inp.value.trim()) return toast('Describe el cambio');
                  okBtn.disabled = true;
                  try {
                    await agentRun({ op: 'pedirAjustes', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, notes: inp.value.trim(), requestId: crypto.randomUUID() });
                    close(); toast('Ajustes solicitados'); await abrirProyecto(S.proj.project.id, true);
                  } catch (e) { toast(e.message); okBtn.disabled = false; }
                } } }, 'Enviar solicitud de cambio');
                const close = openModal('Pedir cambios · ' + cur.id, el('div', { cls: 'stack' }, inp, okBtn));
              } } }, 'Quiero cambiar algo')
            )
          )
        : false;
      appendNodes(faceBox, reviewBar, el('h3', {}, t('lbl_state')), stChips, el('h3', {}, t('lbl_goal')), el('p', { cls: 'prose' }, cur.goal || t('no_goal')), el('h3', {}, t('lbl_criteria')), ...(cks.length ? cks : [el('p', { cls: 'muted' }, t('no_criteria'))]));
    } else if (S.face === 'elem') {
      const items = [...(cur.files || []), ...(cur.pieces || []), ...(cur.changes || []), ...(cur.receipts || []).map(r => r.title || r)];
      const addIn = el('input', { type: 'text', placeholder: 'Añadir ruta, commit o enlace de elemento…' });
      faceBox.append(
        ...(items.length ? items.map(x => el('div', { cls: 'ev-item' }, typeof x === 'string' ? x : (x.title || x.name || ''))) : [el('p', { cls: 'muted' }, 'Aún no hay elementos registrados.')]),
        el('div', { cls: 'row-gap' }, addIn, el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => { if (addIn.value.trim()) guardarTicket(cur.id, { files: [...(cur.files || []), addIn.value.trim()] }, 'Elemento añadido'); } } }, 'Añadir'))
      );
    } else {
      const txt = el('textarea', { placeholder: 'Escribe un comentario, avance o referencia de evidencia…' });
      const evs = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      appendNodes(faceBox,
        cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, t('lbl_proof')), el('div', { cls: 'prose' }, cur.proof)) : false,
        cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, t('lbl_notes')), el('div', { cls: 'prose' }, cur.notes)) : false,
        txt,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { comment: txt.value.trim() }, 'Comentario guardado') } }, 'Comentar'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { proof: txt.value.trim(), comment: 'Evidencia registrada' }, 'Evidencia guardada') } }, 'Guardar evidencia')
        ),
        ...evs.map(e => el('div', { cls: 'ev-item' }, el('small', {}, `${e.actorLabel || 'Sistema'} · ${(e.at || '').slice(0, 16).replace('T', ' ')}`), e.event))
      );
    }
    body.push(el('article', { cls: 'card' }, el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, cur.title || cur.id), el('span', { cls: 'pill', 'data-s': cur.state }, stateLabel(cur.state))), seg, faceBox));
  }

  vp.replaceChildren(
    el('div', { cls: 'card' },
      el('div', { cls: 'row-between' }, el('strong', {}, t('approved_prog', { done, total: tickets.length, pct })), el('span', { cls: 'muted' }, project.id.slice(0, 14))),
      el('div', { cls: 'prog-bar' }, el('i', { style: `width:${pct}%` })),
      project.goal ? el('p', { cls: 'muted prose', style: 'margin:6px 0 0' }, project.goal.slice(0, 220)) : false
    ),
    rail, ...body
  );
}
function appsScriptTemplate(bridgeId) {
  return [
    "const PUENTE_URL = 'https://www.geokatu.com/edt-api/puente/orden';",
    "const BRIDGE_ID = '" + (bridgeId || 'PEGA_TU_BRIDGE_ID') + "';",
    "const CARPETA_RAIZ = 'GEOKATU_Buzon_Gemini';",
    "",
    "function procesarBuzonEdt() {",
    "  const secret = (PropertiesService.getScriptProperties().getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret) throw new Error('Falta EDT_PUENTE_SECRET en Propiedades del Script');",
    "  const raiz = getOrCreateFolder_(DriveApp.getRootFolder(), CARPETA_RAIZ);",
    "  const entrada = getOrCreateFolder_(raiz, 'entrada');",
    "  const salida = getOrCreateFolder_(raiz, 'salida');",
    "  const recibos = getOrCreateFolder_(salida, 'recibos');",
    "  const procesados = getOrCreateFolder_(raiz, 'procesados');",
    "  const files = entrada.getFiles();",
    "  while (files.hasNext()) {",
    "    const f = files.next();",
    "    if (!f.getName().endsWith('.json')) continue;",
    "    const rawBody = f.getBlob().getDataAsString('UTF-8');",
    "    const ts = String(Date.now());",
    "    const nonce = Utilities.getUuid();",
    "    const sig = hmacHex_(ts + '.' + nonce + '.' + rawBody, secret);",
    "    const res = UrlFetchApp.fetch(PUENTE_URL, {",
    "      method: 'post', contentType: 'application/json', muteHttpExceptions: true,",
    "      headers: { 'X-Edt-Ts': ts, 'X-Edt-Nonce': nonce, 'X-Edt-Sig': sig, 'X-Edt-Bridge-Id': BRIDGE_ID },",
    "      payload: rawBody",
    "    });",
    "    const text = res.getContentText();",
    "    upsertJson_(recibos, f.getName(), text);",
    "    try {",
    "      const parsed = JSON.parse(text);",
    "      if (parsed.ok && parsed.board && parsed.board.project) {",
    "        upsertJson_(salida, 'tablero_' + parsed.board.project.id + '.json', JSON.stringify(parsed.board, null, 2));",
    "      }",
    "    } catch (_) {}",
    "    f.moveTo(procesados);",
    "  }",
    "}",
    "function hmacHex_(msg, secret) {",
    "  return Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8)",
    "    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');",
    "}",
    "function getOrCreateFolder_(p, n) { const it = p.getFoldersByName(n); return it.hasNext() ? it.next() : p.createFolder(n); }",
    "function upsertJson_(f, n, c) { const it = f.getFilesByName(n); if (it.hasNext()) it.next().setContent(c); else f.createFile(n, c, MimeType.PLAIN_TEXT); }"
  ].join('\n');
}

function renderPuenteDriveCard() {
  const refreshKeys = async () => {
    try {
      S.bridgeLoaded = true;
      S.bridgeKeys = (await bridgeKeys({ op: 'listar' })).llaves || [];
      render();
    } catch (e) { toast(e.message); }
  };
  if (!S.bridgeLoaded) { S.bridgeLoaded = true; void refreshKeys(); }
  const lblIn = el('input', { type: 'text', placeholder: 'Nombre del puente (ej. Drive Principal)' });
  const crearLlave = async () => {
    try {
      const r = await bridgeKeys({ op: 'crear', label: lblIn.value.trim() || 'Mi puente Drive' });
      S.lastBridge = { bridgeId: r.bridgeId, secret: r.secret, label: r.label };
      lblIn.value = '';
      toast('Llave de puente creada');
      await refreshKeys();
    } catch (e) { toast(e.message); }
  };
  const copyTxt = (txt, msg) => navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => toast('No se pudo copiar'));
  const nb = S.lastBridge;
  return el('div', { cls: 'card stack' },
    el('h2', {}, t('bridge_title')),
    el('p', { cls: 'muted' }, t('bridge_sub')),
    lblIn,
    el('div', { cls: 'row-gap' },
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: crearLlave } }, t('bridge_gen')),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshKeys } }, t('bridge_refresh'))
    ),
    nb ? el('div', { cls: 'stack' },
      el('small', { cls: 'muted' }, 'Guarda el secreto ahora (no volverá a mostrarse):'),
      el('div', { cls: 'code-box', style: 'font-size:12px;word-break:break-all' }, 'Bridge ID: ' + nb.bridgeId + '\nSecret: ' + nb.secret),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.bridgeId, 'Bridge ID copiado') } }, 'Copiar ID'),
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.secret, 'Secreto copiado') } }, 'Copiar secreto'),
        el('button', { cls: 'btn sm primary', type: 'button', on: { click: () => copyTxt(appsScriptTemplate(nb.bridgeId), 'Script listo copiado') } }, 'Copiar script listo')
      )
    ) : false,
    ...(S.bridgeKeys || []).map(k => el('div', { cls: 'ev-item row-between' },
      el('div', {},
        el('strong', {}, (k.label || 'Puente') + ' · ' + k.bridgeId),
        el('small', {}, k.active ? t('bridge_active') : t('bridge_revoked'))
      ),
      k.active ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { await bridgeKeys({ op: 'revocar', bridgeId: k.bridgeId }); toast('Llave revocada'); await refreshKeys(); } catch (e) { toast(e.message); }
      } } }, t('bridge_revoke')) : false
    ))
  );
}

function renderAgentes(vp) {
  const sw = el('div', { cls: 'seg two' },
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'owner', on: { click: () => { S.agentMode = 'owner'; render(); } } }, t('seg_owner')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'exec', on: { click: () => { S.agentMode = 'exec'; render(); } } }, t('seg_exec'))
  );
  const box = el('div', { cls: 'stack' });
  if (S.agentMode === 'owner') {
    if (!S.proj) {
      box.append(el('div', { cls: 'card stack' }, el('p', { cls: 'muted' }, 'Abre primero un proyecto para invitar colaboradores o agentes.'),
        el('div', { cls: 'chips' }, ...S.projects.map(p => el('button', { cls: 'chip', type: 'button', on: { click: () => abrirProyecto(p.id).then(() => go('agentes')) } }, p.nombre)))
      ));
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(e.message); } };
        if (!S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const mailIn = el('input', { type: 'email', placeholder: 'Correo del invitado (opcional: sin vencimiento)' });
      const genInv = async () => { try { const em = mailIn.value.trim(); const body = { op: 'crear', projectId: sid, scope: 'ejecutor', provider: 'chatgpt', draftId: crypto.randomUUID(), ...(em ? { targetEmail: em } : {}) }; const r = await agentLink(body); S.lastCode = r.code || ''; mailIn.value = ''; toast(em ? 'Código vinculado a ' + em + ' (sin vencimiento)' : 'Código clásico generado (7 días)'); await refreshInv(); } catch (e) { toast(e.message); } };
      const invCard = el('div', { cls: 'card stack' },
        el('h2', {}, 'Invitaciones · ' + S.proj.project.name),
        mailIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: genInv } }, 'Generar código'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, 'Ver solicitudes')
        ),
        S.lastCode ? el('div', { cls: 'stack' }, el('div', { cls: 'code-box' }, S.lastCode), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => navigator.clipboard.writeText(S.lastCode).then(() => toast('Código copiado')) } }, 'Copiar código')) : false,
        ...S.invites.filter(i => i.scope === 'ejecutor').map(i => el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, i.requesterAlias || 'Ejecutor'), el('small', {}, i.state)),
          el('div', { cls: 'row-gap' },
            i.state === 'solicitada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => agentLink({ op: 'aprobar', scope: 'ejecutor', projectId: sid, id: i.id }).then(() => { toast('Aprobado'); refreshInv(); }) } }, 'Aprobar') : false,
            ['pendiente', 'solicitada', 'aprobada'].includes(i.state) ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => agentLink({ op: 'revocar', projectId: sid, id: i.id }).then(() => { toast('Revocado'); refreshInv(); }) } }, t('bridge_revoke')) : false
          )
        ))
      );
      const execs = S.invites.filter(i => i.scope === 'ejecutor' && i.state === 'aprobada');
      const freeT = S.proj.tickets.filter(t => t.state === 'pendiente' && !t.asignado);
      const assignCard = el('div', { cls: 'card stack' },
        el('h2', {}, 'Asignar tarea'),
        el('h3', {}, '1. Ejecutor aprobado'),
        execs.length ? el('div', { cls: 'chips' }, ...execs.map(x => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selExec === x.id, on: { click: () => { S.selExec = x.id; render(); } } }, x.requesterAlias || 'Ejecutor'))) : el('p', { cls: 'muted' }, 'Pulsa «Ver solicitudes» para cargar ejecutores aprobados.'),
        el('h3', {}, '2. Tarea pendiente'),
        freeT.length ? el('div', { cls: 'chips' }, ...freeT.map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selTask === t.id, on: { click: () => { S.selTask = t.id; render(); } } }, t.id + ' · ' + (t.title || '').slice(0, 22)))) : el('p', { cls: 'muted' }, 'No hay tareas pendientes libres.'),
        el('button', { cls: 'btn primary full', type: 'button', disabled: !(S.selExec && S.selTask), on: { click: async () => {
          const tk = freeT.find(t => t.id === S.selTask); if (!tk) return;
          try { await agentRun({ op: 'asignar', spaceId: sid, ticketId: tk.id, generation: S.selExec, baseRev: tk.revision, requestId: crypto.randomUUID() }); toast('Tarea asignada'); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
        } } }, 'Asignar tarea')
      );
      box.append(invCard, assignCard);
    }
  } else {
    const codeIn = el('input', { type: 'text', placeholder: 'Pega el código de invitación recibido' });
    const reqCard = el('div', { cls: 'card stack' },
      el('h2', {}, 'Entrar como colaborador / agente'),
      codeIn,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { if (!codeIn.value.trim()) return; try { await agentLink({ op: 'solicitar', code: codeIn.value.trim(), scope: 'ejecutor' }); codeIn.value = ''; toast('Solicitud enviada al propietario'); } catch (e) { toast(e.message); } } } }, 'Solicitar acceso'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { S.grants = (await agentLink({ op: 'recibir' })).grants || []; render(); } catch (e) { toast(e.message); } } } }, 'Mis accesos')
      ),
      ...S.grants.filter(g => g.scope === 'ejecutor').map((g, i) => el('button', { cls: 'chip', type: 'button', on: { click: async () => { try { S.execCtx = await agentLink({ op: 'acceso', id: g.id }); S.execTask = S.execCtx.assigned?.[0]?.id || ''; S.lease = null; render(); } catch (e) { toast(e.message); } } } }, 'Abrir proyecto #' + (i + 1)))
    );
    box.append(reqCard);
    if (S.execCtx) {
      const ctx = S.execCtx, notes = el('textarea', { placeholder: 'Resultado del trabajo…' }), proof = el('textarea', { placeholder: 'Enlace o evidencia verificable…' }); const verIn = el('input', { type: 'number', value: '1', min: '1', placeholder: 'Versión (ej. 1)' }), htmlIn = el('textarea', { placeholder: 'HTML de la app (opcional, activa Entrega v2 + En vivo)…', style: 'min-height:96px;font-family:monospace;font-size:12px' });
      box.append(el('div', { cls: 'card stack' },
        el('h2', {}, ctx.project?.name || 'Proyecto asignado'),
        el('div', { cls: 'chips' }, ...(ctx.assigned || []).map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.execTask === t.id, on: { click: () => { S.execTask = t.id; render(); } } }, t.id + ' · ' + (stateLabel(t.state))))),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'reclamar', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); S.lease = { ticketId: S.execTask, execRev: r.execRev }; toast('Reserva tomada'); } catch (e) { toast(e.message); } } } }, 'Reclamar'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'consultarEntrega', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); toast(r.status === 'confirmada' ? 'Entrega confirmada en servidor' : 'Sin recibo aún'); } catch (e) { toast(e.message); } } } }, 'Comprobar entrega')
        ),
        notes, proof, verIn, htmlIn,
        el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => { if (!S.lease) return toast('Primero reclama la tarea'); try { const body = { op: 'entregar', spaceId: ctx.spaceId, ticketId: S.lease.ticketId, generation: ctx.generation, execRev: S.lease.execRev, notes: notes.value, proof: proof.value, requestId: crypto.randomUUID() }; if (htmlIn.value.trim()) body.delivery = await buildDeliveryV2(htmlIn.value, verIn.value); const r = await agentRun(body); S.lease = null; notes.value = proof.value = htmlIn.value = ''; toast(r.previewId ? 'Entrega v2 registrada: ' + r.previewId : 'Entrega registrada'); } catch (e) { toast(e.message); } } } }, 'Devolver para revisión')
      ));
    }
  }
  box.append(renderPuenteDriveCard());
  vp.replaceChildren(sw, box);
}

function svgIcon(paths) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  for (const d of paths) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d); s.append(p);
  }
  return s;
}

function modalCuenta() {
  const setTheme = th => { S.theme = th; localStorage.setItem('edt_theme', th); document.documentElement.dataset.theme = th; close(); modalCuenta(); };
  const close = openModal('Mi cuenta', el('div', { cls: 'stack' },
    el('p', { cls: 'eyebrow', style: 'margin:0' }, 'SESIÓN ACTIVA'),
    el('strong', {}, S.user?.email || 'Cuenta GEOKATU'),
    el('h3', {}, 'Apariencia'),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.theme === 'dark', on: { click: () => setTheme('dark') } }, 'Oscuro'),
      el('button', { type: 'button', 'aria-pressed': S.theme === 'light', on: { click: () => setTheme('light') } }, 'Claro')
    ),
    (!S.user?.emailVerified ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => { try { await resendVerification(); toast('Correo de verificación reenviado'); } catch (e) { toast(e.message); } } } }, 'Reenviar correo de verificación') : false),
    el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { close(); logout(); } } }, 'Cerrar sesión')
  ));
}

function modalHistorial() {
  if (!S.proj) return toast('Abre un proyecto para ver su historial');
  let tab = 'evs';
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const sw = el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': tab === 'evs', on: { click: () => { tab = 'evs'; paint(); } } }, 'Actividad (' + (S.proj.events || []).length + ')'),
      el('button', { type: 'button', 'aria-pressed': tab === 'done', on: { click: () => { tab = 'done'; paint(); } } }, 'Concluidos (' + S.proj.tickets.filter(t => t.state === 'aprobado').length + ')')
    );
    const list = tab === 'evs'
      ? (S.proj.events || []).slice(0, 60).map(e => el('div', { cls: 'ev-item' },
          el('small', {}, (e.ticketId || e.ticket || 'Proyecto') + ' · ' + (e.actorLabel || 'Sistema') + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')),
          e.event))
      : S.proj.tickets.filter(t => t.state === 'aprobado').map(t => el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => { S.tid = t.id; S.view = 'proyecto'; close(); render(); } } },
          el('strong', {}, t.id + ' · ' + (t.title || '')), el('span', { cls: 'pill', 'data-s': 'aprobado' }, 'Aprobado')));
    box.replaceChildren(sw, ...(list.length ? list : [el('p', { cls: 'muted' }, 'Sin registros todavía.')]));
  };
  paint();
  const close = openModal('Historial · ' + S.proj.project.name, box);
}

function modalInspectorElemento(info) {
  const tickets = S.proj?.tickets || [];
  const compId = (info.componentId || '').trim();
  const compHist = compId ? (S.proj?.componentHistory?.[compId] || []) : [];
  const routeKey = (info.path || '/').replace(/^\/+/, '').toLowerCase();
  const tokens = [compId, routeKey, info.id, info.cls].filter(Boolean).map(x => x.toLowerCase());
  const related = tickets.filter(t => {
    const hay = [t.id, t.title, t.goal, ...(t.files || []), ...(t.lastDelivery?.changes || []).map(c => c.componentId)].join(' ').toLowerCase();
    return tokens.some(k => k.length > 2 && hay.includes(k));
  });
  const list = related.length ? related : tickets.slice(0, 6);
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const refText = S.refs.length ? 'Referencias activas: ' + S.refs.join(', ') : 'Sin tickets referenciados aún.';
    box.replaceChildren(
      el('div', { cls: 'ev-item' },
        el('small', {}, compId ? 'Componente ' + compId + ' · ' + info.path : 'Elemento en ' + info.path),
        el('strong', {}, info.selector),
        info.label ? el('div', { cls: 'muted' }, info.label) : false
      ),
      el('p', { cls: 'muted', style: 'margin:0' }, refText),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        close();
        if (!S.proj) return toast('Abre un proyecto primero');
        const refsLine = S.refs.length ? '\nReferencias: ' + S.refs.join(', ') : '';
        modalNuevoTicket({
          title: 'Ajuste en ' + (compId || info.path) + ' (' + (info.label || info.selector).slice(0, 28) + ')',
          goal: (compId ? 'Componente (data-edt-id): ' + compId + '\n' : '') + 'Ruta: ' + info.path + '\nSelector: ' + info.selector + (info.label ? '\nTexto: ' + info.label : '') + refsLine + '\n\nCambio solicitado:'
        });
      } } }, 'Crear ticket sobre este elemento'),
      ...(compHist.length ? [
        el('h3', {}, 'Historial exacto de ' + compId),
        ...compHist.map(h => el('div', { cls: 'ev-item' },
          el('small', {}, 'V' + (h.version || '?') + ' · ' + h.ticketId + ' · ' + (h.actorLabel || 'Agente') + ' · ' + (h.action || '')),
          h.summary || h.selector || h.route || 'Modificación registrada'
        ))
      ] : []),
      el('h3', {}, related.length ? 'Tickets relacionados (referenciar)' : 'Tickets del proyecto (referenciar)'),
      ...list.map(t => {
        const isRef = S.refs.includes(t.id);
        return el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, t.id + ' · ' + (t.title || '').slice(0, 36)), el('small', {}, stateLabel(t.state))),
          el('button', { cls: isRef ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => {
            S.refs = isRef ? S.refs.filter(x => x !== t.id) : [...S.refs, t.id];
            paint();
          } } }, isRef ? 'Referenciado' : 'Referenciar')
        );
      })
    );
  };
  paint();
  const close = openModal('Inspector visual', box);
}

function attachLiveInspector(frame) {
  let doc;
  try { doc = frame.contentDocument; } catch { return; }
  if (!doc || !doc.body) return;
  if (doc.__gkInspectorAttached) { doc.__gkEditMode = S.editMode; return; }
  doc.__gkInspectorAttached = true;
  doc.__gkEditMode = S.editMode;
  let lastEl = null;
  const stop = e => {
    if (!doc.__gkEditMode) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    if (lastEl?.style) lastEl.style.outline = '';
    const n = e.target?.closest?.('[data-edt-id]') || e.target;
    lastEl = n;
    if (n?.style) n.style.outline = '2px solid #ff6b00';
    const tag = (n?.tagName || 'div').toLowerCase();
    const id = n?.id ? '#' + n.id : '';
    const clsRaw = typeof n?.className === 'string' ? n.className.trim() : '';
    const cls = clsRaw ? '.' + clsRaw.split(/\s+/).slice(0, 2).join('.') : '';
    modalInspectorElemento({
      componentId: n?.getAttribute?.('data-edt-id') || '',
      path: frame.contentWindow?.location?.pathname || S.liveUrl,
      selector: tag + id + cls, id: n?.id || '', cls: clsRaw.split(/\s+/)[0] || '',
      label: (n?.innerText || n?.getAttribute?.('aria-label') || n?.getAttribute?.('placeholder') || '').trim().slice(0, 60)
    });
  };
  doc.addEventListener('click', stop, true);
  doc.addEventListener('submit', stop, true);
}

if (!window.__EDT_MSG_BOUND__) {
  window.__EDT_MSG_BOUND__ = true;
  window.addEventListener('message', e => {
    if (!S.liveFrame || e.source !== S.liveFrame.contentWindow) return;
    const d = e.data;
    if (!d || d.type !== 'edt:select' || d.sessionId !== S.liveSession || d.projectId !== spaceId()) return;
    modalInspectorElemento(d.payload || {});
  });
}

function buildSandboxedDoc(rawHtml, sessionId, projectId, editMode) {
  const tag = '<script src="' + location.origin + '/edt/v-edt-vivo-1/edt-inspector.js" data-edt-session="' + sessionId + '" data-edt-project="' + projectId + '" data-edt-mode="' + (editMode ? '1' : '0') + '"><\/script>';
  return /<\/body>/i.test(rawHtml) ? rawHtml.replace(/<\/body>/i, tag + '</body>') : rawHtml + tag;
}

async function cargarVersionEnVivo(slot, previewId) {
  if (!S.proj || !previewId) return;
  try {
    const r = await syncApi({ action: 'leerVersionEdt', projectId: spaceId(), previewId });
    S.liveSlot = slot;
    S.liveMeta = r.version?.artifact || { previewId };
    S.liveHtml = r.version?.artifact?.bundleHtml || '';
    S.liveSession = crypto.randomUUID();
    render();
  } catch (e) { toast('Error cargando versión: ' + e.message); }
}

function renderVivo(vp) {
  const vers = S.proj?.versions || {};
  const slots = [['enRevision', 'En revisión'], ['aprobada', 'Aprobada'], ['publicada', 'Publicada']].filter(([k]) => !!vers[k]);
  if (!S.liveSlot && slots.length) {
    S.liveSlot = slots[0][0];
    void cargarVersionEnVivo(slots[0][0], vers[slots[0][0]]);
  }
  const useSandbox = !!S.liveHtml && S.liveSlot !== 'local';
  const frame = useSandbox
    ? el('iframe', { cls: 'live-frame' + (S.editMode ? ' edit-on' : ''), sandbox: 'allow-scripts', srcdoc: buildSandboxedDoc(S.liveHtml, S.liveSession, spaceId(), S.editMode), title: 'Vista previa aislada' })
    : el('iframe', { cls: 'live-frame' + (S.editMode ? ' edit-on' : ''), src: S.liveUrl, title: 'Vista en vivo' });
  S.liveFrame = frame;
  if (!useSandbox) frame.addEventListener('load', () => attachLiveInspector(frame));

  const toggleEdit = () => {
    S.editMode = !S.editMode;
    frame.classList.toggle('edit-on', S.editMode);
    if (useSandbox) frame.contentWindow?.postMessage({ type: 'edt:mode', sessionId: S.liveSession, editMode: S.editMode }, '*');
    else attachLiveInspector(frame);
    toast(S.editMode ? 'Modo edición activo: toca cualquier elemento' : 'Modo navegación normal');
    render();
  };

  const controls = [];
  if (slots.length) {
    const curPreviewId = vers[S.liveSlot] || '';
    controls.push(el('div', { cls: 'chips' },
      ...slots.map(([k, lbl]) => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === k, on: { click: () => cargarVersionEnVivo(k, vers[k]) } }, lbl + ' · ' + vers[k])),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === 'local', on: { click: () => { S.liveSlot = 'local'; render(); } } }, 'Rutas locales')
    ));
    controls.push(el('div', { cls: 'row-gap' },
      el('button', { cls: S.editMode ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: toggleEdit } }, S.editMode ? 'Edición: ON' : 'Modo edición'),
      curPreviewId && S.liveSlot !== 'publicada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
        try { await syncApi({ action: 'publicarVersionEdt', projectId: spaceId(), previewId: curPreviewId }); toast('Versión publicada: ' + curPreviewId); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
      } } }, 'Publicar esta versión') : false,
      vers.anteriorPublicada ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { const r = await syncApi({ action: 'recuperarVersionEdt', projectId: spaceId() }); toast('Recuperada: ' + r.publicada); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
      } } }, 'Recuperar anterior') : false
    ));
  } else {
    const urlIn = el('input', { type: 'text', value: S.liveUrl, placeholder: '/pos, /mapatienda, /piro-shell…' });
    const loadPath = p => { const c = p.startsWith('/') ? p : '/' + p; S.liveUrl = c; urlIn.value = c; frame.src = c; };
    controls.push(
      el('div', { cls: 'live-bar' }, urlIn, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadPath(urlIn.value.trim() || '/') } }, 'Ir'), el('button', { cls: S.editMode ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: toggleEdit } }, S.editMode ? 'Edición: ON' : 'Modo edición')),
      el('div', { cls: 'chips' }, ...['/pos', '/mapatienda', '/inventario', '/piro-shell', '/edt'].map(r => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveUrl === r, on: { click: () => loadPath(r) } }, r)))
    );
  }
  vp.replaceChildren(el('div', { cls: 'live-wrap' }, el('div', { cls: 'stack' }, ...controls), frame));
}

function go(v) { S.view = v; render(); }
function render() {
  const vp = $('viewport'), act = $('hdr-actions'); act.replaceChildren();
  $('btn-back').hidden = S.view === 'inicio';
  if (S.view === 'proyecto' && S.proj) {
    $('hdr-title').textContent = S.proj.project.name;
    $('hdr-sub').textContent = tCount(S.proj.tickets.length, 'mission_one', 'mission_many');
    act.append(
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: modalNuevoTicket } }, '+ Ticket'),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => abrirProyecto(S.proj.project.id, true) } }, 'Sync')
    );
  } else {
    $('hdr-title').textContent = S.view === 'agentes' ? t('hdr_agentes') : S.view === 'vivo' ? t('hdr_vivo') : 'EDT Studio';
    $('hdr-sub').textContent = t('hdr_sub_live');
  }
  act.append(
    el('button', { cls: 'btn ghost sm', type: 'button', 'aria-label': 'Idioma / Language', on: { click: toggleLang } }, getLang() === 'es' ? 'EN' : 'ES'),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': 'Historial y notificaciones', on: { click: modalHistorial } },
      svgIcon(['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']),
      (S.proj?.events?.length ? el('i', { cls: 'hdr-dot' }) : false)
    ),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': 'Mi cuenta', on: { click: modalCuenta } },
      svgIcon(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21v-2a8 8 0 0 1 16 0v2'])
    )
  );
  for (const b of $('dock').querySelectorAll('button')) {
    if (b.dataset.nav === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (S.view === 'inicio') renderInicio(vp);
  else if (S.view === 'proyecto') renderProyecto(vp);
  else if (S.view === 'agentes') renderAgentes(vp);
  else renderVivo(vp);
  vp.scrollTop = 0;
}

async function abrirProyecto(id, silent = false) {
  if (!silent) toast('Abriendo proyecto…');
  try {
    S.proj = await syncApi({ action: 'abrirProyectoEdt', projectId: id });
    S.invites = []; S.invitesLoaded = false; S.selExec = ''; S.selTask = ''; S.liveHtml = ''; S.liveMeta = null; S.liveSlot = '';
    if (!silent) S.view = 'proyecto';
    render();
  } catch (e) { toast('Error abriendo proyecto: ' + e.message); }
}

async function cargarEntrada(openId = null) {
  $('auth-msg').textContent = 'Cargando tu estudio…';
  try {
    const d = await syncApi({ action: 'abrirEntradaEdt' });
    S.projects = d.proyectos || [];
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
  } catch (e) {
    $('auth-view').hidden = false; $('app-shell').hidden = true;
    $('auth-actions').hidden = true; $('auth-err-box').hidden = false;
    $('auth-msg').textContent = 'Error cargando espacio: ' + e.message;
  }
}

$('btn-back').onclick = () => go('inicio');
for (const b of $('dock').querySelectorAll('button')) b.onclick = () => go(b.dataset.nav);
$('btn-google').onclick = async () => { $('auth-msg').textContent = 'Abriendo Google…'; try { await loginGoogle(); } catch (e) { $('auth-msg').textContent = 'Error Google: ' + (e.code || e.message); } };
$('btn-toggle-reg').onclick = () => { S.regMode = !S.regMode; $('btn-email-go').textContent = S.regMode ? 'Crear cuenta' : 'Entrar con correo'; $('btn-toggle-reg').textContent = S.regMode ? 'Ya tengo cuenta' : 'Crear cuenta con correo'; };
$('form-email').onsubmit = async e => { e.preventDefault(); $('auth-msg').textContent = 'Procesando…'; try { if (S.regMode) { await registerEmail($('in-email').value, $('in-pass').value); $('auth-msg').textContent = 'Cuenta creada. Verifica tu correo y pulsa Reintentar.'; } else await loginEmail($('in-email').value, $('in-pass').value); } catch (err) { $('auth-msg').textContent = 'Error: ' + (err.code || err.message); } };
$('btn-retry').onclick = () => cargarEntrada();
$('btn-auth-out').onclick = () => logout();

bootFirebase(u => {
  S.user = u;
  if (!u) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true; $('auth-msg').textContent = ''; return; }
  if (!u.emailVerified) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = true; $('auth-err-box').hidden = false; $('auth-msg').textContent = 'Confirma tu correo electrónico para entrar.'; return; }
  cargarEntrada();
}).catch(e => { $('auth-msg').textContent = 'Error arranque: ' + e.message; });

$('btn-reset-pass')?.addEventListener('click', async () => {
  const em = $('in-email')?.value?.trim();
  if (!em) return toast('Escribe primero tu correo electrónico');
  try { await resetPassword(em); toast('Te enviamos un enlace para restablecer tu contraseña'); } catch (e) { toast(e.message); }
});


applyStaticI18n();
if ($('btn-lang-auth')) $('btn-lang-auth').addEventListener('click', toggleLang);
