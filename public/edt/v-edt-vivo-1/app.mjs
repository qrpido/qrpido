import { createBaseDictionary } from './diccionario-base.mjs?v=m1';
import { recordOriginEntry, markOriginEntriesSynced } from './fuente-verdad.mjs?v=m1';
import { openCentroOfflineModal } from './centro-offline.mjs?v=m1';
import { readProjectProfile, saveProjectProfile, getProfileConfig } from './perfiles-proyecto.mjs?v=m1';
import { upsertProjectIndex, evaluateCrossTicketLinks, replaceCrossLinks } from './proyectos-grafo.mjs?v=m2';
import { openProfileModal, openCrossLinksModal, renderGlobalInboxCard } from './proyectos-conectados-ui.mjs?v=m2';
import {panelDrive61} from './drive61.mjs?v=gk62c3';
import {renderCentroVisual} from './centro-visual.mjs?v=gk59c2';
import { bootFirebase, loginGoogle, loginEmail, registerEmail, resetPassword, resendVerification, logout, syncApi, agentLink, agentRun, bridgeKeys } from './api.mjs';
import { normState, parseModulePath, computeDependencyStatus, buildModuleTree, detectCycle, listModules } from './hierarchy.mjs?v=gk45';
import { createKatuController } from './katu.mjs?v=katu09';
import { captureFrameTargets, createVisualAnnotator, describeFrameTarget, findLinkedTickets, normalizeVisualLink } from './annotator.mjs?v=gk39';
import { auditEvidenceResources, createEvidenceForm } from './evidencia.mjs?v=gk37';
import { sanitizeInternalRoute, resolveTargetWithIdentity, appendCorrectedReference } from './reabrir-punto.mjs?v=c3';
import { renderProjectMap, renderPlatformMap } from './maps.mjs?v=rd3';
import { computeLineDiff, formatStateTransition } from './cambios-diff.mjs?v=rd5';
import { createLienzoStore, renderTicketReferences, LIENZO_ENABLED } from './lienzo-ui.mjs?v=lz2';
import { cacheKeyForProjects, cacheKeyForProject, saveScopedCache, readScopedCache, clearAccountCache, clearLegacyUnscopedCache } from './cache-local.mjs?v=gk46';
import { collectProjectTypes, createTicketTypeForm, renderMetaCards } from './ficha-tipo-ui.mjs?v=tt2';
import { readOfflineQueue, enqueueOfflineOp, applyOpsToProject } from './offline-deltas.mjs?v=gk60b';
import { isNetworkOfflineError, flushOfflineQueue, openOfflineDeltaModal } from './offline-ui.mjs?v=gk60b';
import { createLocalStore } from './boveda-local.mjs?v=gk80r2';
import { createPatternPad, createPinPad } from './lock-ui.mjs?v=gk80r2';
import { openP2pSyncModal, bindNativeNearbyListener, mergeP2pPacket } from './p2p-sync.mjs?v=gk80r4';
import { deriveBoardRevision, extractRemoteUpdatedAt, compareBoardSnapshots, compareExpectedBatch, saveBatchReceipt, readLastBatchReceipt, mergeRemotePreservingDrafts, buildSyncSnapshot, createOpLifecycle } from './sync-estado.mjs?v=c1';
import { analyzeBatchImport, applyBatchLocally, buildBatchReceipt } from './lote-import.mjs?v=c2';
import { buildTicketPackage, parseTicketDeepLink, stageTicketProposal, resolveStagedProposal, archiveTicketSafe, restoreTicketSafe, findDependentTickets } from './agente-contrato.mjs?v=c4';

let dictionary = createBaseDictionary();
try {
 const resp=await fetch(new URL('./EDT-Studio.es-en.json?v=gk618m',import.meta.url),{cache:'no-cache',signal:AbortSignal.timeout(2500)});
 if(resp.ok){
  const catalog=await resp.json();
  const vars=str=>JSON.stringify(str.match(/\{\w+\}/g)?.sort()||[]);
  if(['es','en'].every(l=>Object.keys(dictionary[l]).every(k=>typeof catalog[l]?.[k]==='string'&&catalog[l][k].trim()&&vars(catalog[l][k])===vars(dictionary[l][k])))) dictionary=catalog;
 }
} catch { /* Usar el catálogo incluido en esta versión. */ }
// Textos explícitos. Los datos del proyecto no se buscan ni se sustituyen.
let lang='es';
try {if(localStorage.getItem('edt.language')==='en')lang='en'}catch{}
const readLabel=v=>typeof v==='function'?v():String(v);
const L=(key,args={})=>()=>dictionary[lang][key].replace(/\{(\w+)\}/g,(_,k)=>readLabel(args[k]));
function issue(e,fallback='error.generic'){
 const code=e?.code||e?.message;
 const known={'auth/invalid-email':'email','auth/weak-password':'password','auth/invalid-credential':'credentials','auth/invalid-login-credentials':'credentials','auth/wrong-password':'credentials','auth/user-not-found':'credentials','auth/email-already-in-use':'used','auth/too-many-requests':'busy','auth/network-request-failed':'offline','auth/popup-closed-by-user':'cancel','NO_AUTENTICADO':'session',401:'session',403:'denied',404:'missing',409:'conflict',429:'busy'};
 const key=(Object.hasOwn(known,code)&&known[code])||known[e?.status];
 return L(!navigator.onLine?'error.offline':key?'error.'+key:e instanceof SyntaxError&&fallback==='error.import'?'error.json':fallback);
}
const redraw=new WeakMap();
function bind(node,slot,label){
 let map=redraw.get(node);
 if(!map)redraw.set(node,map=new Map());
 const apply=()=>{const text=readLabel(label);if(slot==='text')node.textContent=text;else node.setAttribute(slot,text)};
 if(typeof label==='function')map.set(slot,apply);else map.delete(slot);
 apply();
}
function localizedText(label){
 const n=document.createTextNode('');
 bind(n,'text',label);
 return n;
}
function switchLang(){
 lang=lang==='es'?'en':'es';
 try{localStorage.setItem('edt.language',lang)}catch{}
 for(const input of document.querySelectorAll('#form-email input'))input.setCustomValidity('');
 document.documentElement.lang=lang;
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let n;while((n=walker.nextNode()))redraw.get(n)?.forEach(fn=>fn());
 if(typeof syncKatu==='function')syncKatu();
}
function languageButton(){
 const b=document.createElement('button');b.className='lang-toggle';b.type='button';
 bind(b,'aria-label',L('language.switch'));bind(b,'title',L('language.switch'));
 bind(b,'text',()=>lang==='es'?'EN':'ES');b.addEventListener('click',switchLang);return b;
}
document.documentElement.lang=lang;
document.querySelectorAll('[data-msg]').forEach(n=>bind(n,'text',L(n.dataset.msg)));
document.querySelectorAll('[data-ph]').forEach(n=>{for(const attr of ['placeholder','aria-label'])bind(n,attr,L(n.dataset.ph))});
document.querySelectorAll('[data-label]').forEach(n=>bind(n,'aria-label',L(n.dataset.label)));
for(const sel of ['.brand','.topbar'])document.querySelector(sel).append(languageButton());
// Solo plantillas de alta reconocidas. No modificar los datos ni los campos libres.
function goalView(text){
 const match=/^Actividad: (Negocio|Crear web|Contenido|Organización|Otro)\nObjetivo: ([\s\S]*?)\nResultado verificable: ([\s\S]*)$/.exec(text||'');
 if(!match)return text;
 const category=['business','website','content','organization','other'][CATS.indexOf(match[1])];
 const result=match[3]==='por acordar con el propietario.'?L('auto.pending'):match[3];
 return ()=>[L('auto.activity')()+': '+L('category.'+category)(),L('auto.goal')()+': '+match[2],L('auto.result')()+': '+readLabel(result)].join('\n');
}
function diagnostic(t){
 return t?.id==='diagnostico'&&t.title==='Aclarar alcance y primer paso'&&typeof goalView(t.goal)==='function';
}
function taskTitle(t){return diagnostic(t)?L('auto.title'):t.title||t.id}
for(const input of document.querySelectorAll('#form-email input')){
 input.addEventListener('invalid',()=>{input.setCustomValidity('');input.setCustomValidity(L(input.validity.typeMismatch?'error.email':'auth.required')())});
 input.addEventListener('input',()=>input.setCustomValidity(''));
}

const $ = id => document.getElementById(id);
const EST = { pendiente: L('state.pending'), activo: L('state.active'), revision: L('state.review'), bloqueado: L('state.blocked'), aprobado: L('state.approved') };
const normSt = normState;
const CATS = ['Negocio', 'Crear web', 'Contenido', 'Organización', 'Otro'];
const localStore = createLocalStore({ fallbackStorage: localStorage });
const S = {
  user: null, localMode: false, view: 'inicio', projects: [], proj: null, tid: null, face: 'obj', projView: 'tree', projFilter: 'all', projActionsOpen: false, projDetailOpen: false, projSearch: '', projSearchOpen: false, collapsedMods: {}, mapPage: 1, mapSearch: '', mapMode: (()=>{try{return localStorage.getItem('edt_map_mode')||'gamified'}catch{return 'gamified'}})(), platStation: '', bridgeLoading: false, bridgeError: '', bridgeFormOpen: false, refTab: 'list',
  agentMode: 'invite', liveDevice: 'mobile', livePreset: 'android', liveFull: false, katuOn: (()=>{try{return localStorage.getItem('edt_katu')!=='off'}catch{return true}})(), invites: [], lastCode: '', selExec: '', selTask: '',
  grants: [], execCtx: null, execTask: '', lease: null, regMode: false, invitesLoaded: false, liveUrl: '/pos', editMode: false, refs: [], liveSlot: '', liveHtml: '', liveMeta: null, liveSession: '', liveFrame: null, pendingLocate: null,
  syncSource: 'remote', localUpdatedAt: '', remoteUpdatedAt: '', syncError: '', pendingRemote: null, reanchorTarget: null, pendingDeepTicketId: '', opState: { status: 'idle', active: null, error: null },
  theme: (()=>{try{return localStorage.getItem('edt_theme')}catch{}})() || 'dark'
};

document.documentElement.dataset.theme = S.theme;
const lienzoStore = createLienzoStore();
let toastTimer;
function clearToast() {
  clearTimeout(toastTimer);
  const t = $('toast');
  if (t) t.hidden = true;
}
function toast(msg) {
  const t = $('toast'); bind(t,'text',msg); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
function fmtSyncTs(iso) {
  if (!iso) return '—';
  return String(iso).slice(0, 19).replace('T', ' ');
}
function ensureOpBar() {
  let bar = document.getElementById('edt-op-bar');
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'edt-op-bar';
  bar.className = 'edt-op-bar';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  bar.hidden = true;
  const shell = $('app-shell');
  const hdr = shell?.querySelector('.topbar');
  if (hdr && hdr.parentNode) hdr.insertAdjacentElement('afterend', bar);
  else document.body.appendChild(bar);
  return bar;
}
function retryLastOp() {
  const spec = opLife.getRetrySpec();
  if (!spec) return;
  const p = spec.retryPayload || {};
  if (spec.kind === 'open_project' && p.id) { void abrirProyecto(p.id, Boolean(p.silent)); return; }
  if (spec.kind === 'update_ticket' && p.tid) { void guardarTicket(p.tid, p.patch, p.msg, spec.idempotencyKey); return; }
  opLife.dismissError();
}
function paintOpBanner() {
  const bar = ensureOpBar();
  const st = S.opState || { status: 'idle', active: null, error: null };
  if (st.status === 'loading' && st.active?.label) {
    bar.dataset.state = 'loading';
    bar.hidden = false;
    bar.replaceChildren(
      el('span', { cls: 'edt-op-dot', 'aria-hidden': 'true' }),
      el('span', { cls: 'edt-op-msg' }, st.active.label)
    );
    return;
  }
  if (st.status === 'error' && st.error) {
    bar.dataset.state = 'error';
    bar.hidden = false;
    bar.replaceChildren(
      el('span', { cls: 'edt-op-msg' }, st.error.message),
      el('div', { cls: 'edt-op-acts' },
        st.error.retryable ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: retryLastOp } }, lang === 'en' ? 'Retry' : 'Reintentar') : false,
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => opLife.dismissError() } }, L('common.close'))
      )
    );
    return;
  }
  bar.dataset.state = 'idle';
  bar.hidden = true;
  bar.replaceChildren();
}
const opLife = createOpLifecycle({ onChange: (st) => { S.opState = st; paintOpBanner(); } });
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (typeof v === 'function' && ['title','placeholder','aria-label'].includes(k)) { bind(n,k,v); if(k==='placeholder')bind(n,'aria-label',v); }
    else if (k === 'cls') n.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k.startsWith('data-') || k.startsWith('aria-')) n.setAttribute(k, String(v));
    else n[k] = v;
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : localizedText(c));
  return n;
}

let activeRecStop = null;
function micButton(targetEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const labelNode = el('span', {}, L('voice.start'));
  const btn = el('button', { cls: 'btn ghost sm mic-btn', type: 'button' },
    svgIcon(['M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v3', 'M8 22h8']),
    labelNode
  );
  let rec = null;
  let wantRec = false;
  let baseText = '';

  const stopRec = () => {
    wantRec = false;
    if (rec) { try { rec.onend = null; rec.stop(); } catch {} rec = null; }
    if (activeRecStop === stopRec) activeRecStop = null;
    btn.classList.remove('is-rec');
    labelNode.replaceChildren(localizedText(L('voice.start')));
  };

  const startCycle = () => {
    if (!wantRec) return;
    rec = new SR();
    rec.lang = lang === 'en' ? 'en-US' : 'es-CO';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = ev => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const chunk = (ev.results[i][0]?.transcript || '').trim();
        if (!chunk) continue;
        if (ev.results[i].isFinal) finalText += (finalText ? ' ' : '') + chunk;
        else interim += (interim ? ' ' : '') + chunk;
      }
      const combined = [baseText, finalText, interim].filter(Boolean).join(' ').trim();
      targetEl.value = combined;
      targetEl.dispatchEvent(new Event('input'));
    };
    rec.onerror = ev => {
      const err = ev?.error || '';
      if (err === 'aborted') return;
      if (err === 'not-allowed' || err === 'service-not-allowed') toast(L('voice.errPerm'));
      else if (err === 'network') toast(L('voice.errNet'));
      else if (err === 'no-speech') toast(L('voice.errNoSpeech'));
      else toast(L('voice.errGeneric'));
      stopRec();
    };
    rec.onend = () => {
      baseText = targetEl.value.trim();
      if (wantRec) setTimeout(startCycle, 160);
      else stopRec();
    };
    try { rec.start(); } catch { toast(L('voice.errGeneric')); stopRec(); }
  };

  btn.addEventListener('click', () => {
    if (!SR) return toast(L('voice.unsupported'));
    if (wantRec) return stopRec();
    if (activeRecStop) activeRecStop();
    activeRecStop = stopRec;
    wantRec = true;
    baseText = targetEl.value.trim();
    btn.classList.add('is-rec');
    labelNode.replaceChildren(localizedText(L('voice.stop')));
    toast(L('voice.listening'));
    startCycle();
  });
  return btn;
}

function openModal(title, bodyNode, opts = {}) {
  const root = $('modal-root');
  const opener = opts.opener || document.activeElement;
  const canDismiss = opts.dismissible !== false;
  let closed = false;
  let pushedHist = false;
  const onKey = e => { if (canDismiss && e.key === 'Escape') close(); };
  const edtModalPop = () => { if (!closed && canDismiss) { pushedHist = false; close(true); } };
  const close = (fromPop = false) => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('popstate', edtModalPop);
    if (pushedHist && !fromPop) { pushedHist = false; try { history.back(); } catch {} }
    root.hidden = true;
    root.replaceChildren();
    if (opener && typeof opener.focus === 'function' && opener.isConnected !== false) {
      try { opener.focus(); } catch {}
    }
  };
  const closeBtn = canDismiss ? el('button', { cls: 'btn sm ghost', type: 'button', on: { click: close } }, L('common.close')) : false;
  const sheet = el('div', { cls: 'modal-sheet stack', role: 'dialog', 'aria-modal': 'true' },
    el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, title), closeBtn),
    bodyNode
  );
  root.onclick = e => { if (canDismiss && e.target === root) close(); };
  document.addEventListener('keydown', onKey);
  if (canDismiss) { try { history.pushState({ edtModal: 1 }, ''); pushedHist = true; window.addEventListener('popstate', edtModalPop); } catch {} }
  root.replaceChildren(sheet);
  root.hidden = false;
  try { if (closeBtn) closeBtn.focus(); } catch {}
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


function buildAgentMailboxPrompt(proj) {
  const pid = proj?.project?.spaceId || proj?.project?.id || '';
  const pname = proj?.project?.name || pid;
  const mb = proj?.project?.mailbox || {};
  const cad = mb.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  return [
    'EDT-BRIDGE/1 · Configuración y operación de buzón compartido',
    'Proyecto: ' + pname + ' (ID: ' + pid + ')',
    'Almacén / carpeta: ' + (mb.folderName || 'GEOKATU_Buzon_Gemini'),
    'Cadencia adaptativa: activo ' + cad.activeSec + 's · reposo ' + cad.idleMin + 'm · pausa ' + cad.sleepHours + 'h',
    'Reglas: usar firma HMAC-SHA256 + timestamp + nonce en cabecera, nunca incrustar secretos en el frontend, y registrar avances/bloqueos en la bitácora del proyecto.'
  ].join('\n');
}



function fmtLeft12h(expiresAtMs) {
  const ms = Math.max(0, Number(expiresAtMs || 0) - Date.now());
  const mins = Math.ceil(ms / 60000);
  const h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? h + 'h ' + m + 'm' : m + 'm';
}

async function modalCambio12h(meta, opener = null) {
  try {
    const r = await syncApi({ action: 'leerCambio12hEdt', projectId: spaceId(), changeId: meta.id });
    if (r.expired || !r.change) {
      toast(L('ch12.expired'));
      await abrirProyecto(S.proj.project.id, true);
      return;
    }
    const c = r.change;
    const curT = (S.proj?.tickets || []).find(t => t.id === c.ticketId) || {};
    const fieldName = k => {
      const map = { goal: 'ch12.fieldGoal', state: 'ch12.fieldState', proof: 'ch12.fieldProof', notes: 'ch12.fieldNotes', title: 'ch12.fieldTitle' };
      return map[k] ? L(map[k]) : k;
    };
    const stateLabel = k => (EST[k] ? EST[k]() : k);
    const prevStateRaw = c.prev?.state ?? c.prev?.estado;
    const nextStateRaw = curT.state ?? curT.estado;
    const tr = formatStateTransition(prevStateRaw, nextStateRaw, normSt, stateLabel);

    const renderLinesBox = (lines, side) => el('div', { cls: 'ch12-code ' + side },
      ...lines.map(ln => el('div', { cls: 'ch12-line is-' + ln.kind }, ln.text || ' '))
    );

    const items = Object.entries(c.prev || {})
      .filter(([k]) => !(tr && (k === 'state' || k === 'estado')))
      .map(([k, v]) => {
        const beforeVal = (k === 'state' || k === 'estado') ? stateLabel(normSt(v)) : v;
        const afterVal = (k === 'state' || k === 'estado') ? stateLabel(normSt(curT[k])) : curT[k];
        const diff = computeLineDiff(beforeVal, afterVal);
        return el('div', { cls: 'ev-item stack ch12-field' },
          el('strong', {}, fieldName(k)),
          el('div', { cls: 'ch12-cols' },
            el('div', { cls: 'ch12-pane' },
              el('small', { cls: 'ch12-pane-lbl' }, L('ch12.before')),
              renderLinesBox(diff.beforeLines, 'is-before')
            ),
            el('div', { cls: 'ch12-pane' },
              el('small', { cls: 'ch12-pane-lbl' }, L('ch12.after')),
              renderLinesBox(diff.afterLines, 'is-after')
            )
          )
        );
      });

    const confirmBox = el('div', { cls: 'ev-item stack', hidden: true });
    let close = () => {};
    const execRestore = async btn => {
      btn.disabled = true;
      try {
        const rr = await syncApi({ action: 'restaurarCambio12hEdt', projectId: spaceId(), changeId: c.id });
        if (rr?.expired) {
          close();
          toast(L('ch12.expired'));
          await abrirProyecto(S.proj.project.id, true);
          return;
        }
        close();
        toast(L('ch12.restored'));
        await abrirProyecto(S.proj.project.id, true);
      } catch (e) {
        toast(issue(e));
        btn.disabled = false;
      }
    };
    const confirmGo = el('button', { cls: 'btn primary full', type: 'button', on: { click: () => execRestore(confirmGo) } }, L('ch12.confirmRestoreBtn'));
    const confirmCancel = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { confirmBox.hidden = true; restoreBtn.hidden = false; restoreBtn.focus(); } } }, L('drive.cancel'));
    confirmBox.append(
      el('p', { style: 'margin:0' }, L('ch12.confirmRestore', { id: c.ticketId })),
      el('div', { cls: 'row-gap' }, confirmGo, confirmCancel)
    );

    const restoreBtn = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => {
      restoreBtn.hidden = true;
      confirmBox.hidden = false;
      confirmGo.focus();
    } } }, L('ch12.restore'));

    const headerCard = el('div', { cls: 'ch12-meta-card stack' },
      el('div', { cls: 'row-between' },
        el('strong', {}, c.ticketId),
        el('span', { cls: 'pill', 'data-s': 'revision' }, fmtLeft12h(c.expiresAtMs))
      ),
      el('small', { cls: 'muted' }, L('ch12.meta', { author: c.author, date: (c.editedAt || '').slice(0, 16).replace('T', ' '), left: fmtLeft12h(c.expiresAtMs) }))
    );

    const stateCard = tr ? el('div', { cls: 'ev-item ch12-state-row' },
      el('small', { cls: 'muted' }, L('ch12.stateChange')),
      el('div', { cls: 'row-gap' },
        el('span', { cls: 'pill', 'data-s': tr.fromKey }, tr.fromLabel),
        el('span', { cls: 'ch12-arrow', 'aria-hidden': 'true' }, '→'),
        el('span', { cls: 'pill', 'data-s': tr.toKey }, tr.toLabel)
      )
    ) : false;

    close = openModal(L('ch12.title', { id: c.ticketId }), el('div', { cls: 'stack' },
      headerCard,
      stateCard,
      ...items,
      restoreBtn,
      confirmBox
    ), { opener });
  } catch (e) { toast(issue(e)); }
}

function renderCambio12hBanner(cur) {
  const meta = S.proj?.changes12h?.[cur.id];
  if (!meta || Number(meta.expiresAtMs || 0) <= Date.now()) return false;
  const viewBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => modalCambio12h(meta, viewBtn) } }, L('ch12.viewBtn'));
  return el('div', { cls: 'ev-item stack' },
    el('small', {}, L('ch12.banner', { author: meta.author, fields: (meta.fields || []).join(', '), left: fmtLeft12h(meta.expiresAtMs) })),
    el('div', { cls: 'row-gap' }, viewBtn)
  );
}

function modalCabinaSegura() {
  const statusBox = el('div', { cls: 'stack' }, el('small', { cls: 'muted' }, L('auth.loading')));
  const urlIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.scriptUrl') });
  const secIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.scriptSecret') });
  const patIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.githubPat') });
  const repoIn = el('input', { type: 'text', placeholder: L('vault.githubRepo') });
  const wfIn = el('input', { type: 'text', placeholder: L('vault.githubWf') });
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('deploy.ref') });
  let preflightDoneRef = '';

  const paintStatus = v => {
    repoIn.value = v.githubRepo || 'qrpido/qrpido';
    wfIn.value = v.githubWorkflow || 'deploy-hosting.yml';
    const row = (lblKey, info) => el('div', { cls: 'ev-item row-between' },
      el('strong', {}, L(lblKey)),
      el('span', { cls: 'pill', 'data-s': info?.configured ? 'aprobado' : 'pendiente' },
        info?.configured ? L('vault.statusOn', { hint: info.hint || '****' }) : L('vault.statusOff'))
    );
    statusBox.replaceChildren(
      row('vault.scriptUrl', v.appsScriptUrl),
      row('vault.scriptSecret', v.appsScriptSecret),
      row('vault.githubPat', v.githubPat)
    );
  };

  const loadVault = async () => {
    try {
      const r = await syncApi({ action: 'estadoBovedaEdt' });
      paintStatus(r.vault || {});
    } catch (e) { statusBox.replaceChildren(el('p', { cls: 'status-msg' }, issue(e))); }
  };
  void loadVault();

  const saveBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    saveBtn.disabled = true;
    try {
      const r = await syncApi({
        action: 'configurarBovedaEdt',
        appsScriptUrl: urlIn.value.trim() || undefined,
        appsScriptSecret: secIn.value.trim() || undefined,
        githubPat: patIn.value.trim() || undefined,
        githubRepo: repoIn.value.trim() || undefined,
        githubWorkflow: wfIn.value.trim() || undefined
      });
      urlIn.value = secIn.value = patIn.value = '';
      paintStatus(r.vault || {});
      toast(L('vault.saved'));
    } catch (e) { toast(issue(e)); }
    saveBtn.disabled = false;
  } } }, L('vault.save'));

  const revokeBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    try {
      const r = await syncApi({ action: 'configurarBovedaEdt', clear: ['appsScriptUrl', 'appsScriptSecret', 'githubPat'] });
      paintStatus(r.vault || {});
      toast(L('vault.revoked'));
    } catch (e) { toast(issue(e)); }
  } } }, L('vault.revoke'));

  const curTicket = S.proj?.tickets?.find(t => t.id === S.tid) || S.proj?.tickets?.[0] || null;
  const deployBtn = el('button', { cls: 'btn primary sm', type: 'button', disabled: true, on: { click: async () => {
    if (!curTicket) return toast(L('task.noProject'));
    const ref = refIn.value.trim() || 'edt-vivo';
    if (preflightDoneRef !== ref) return toast(L('vault.needPreflight'));
    deployBtn.disabled = true;
    try {
      await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: curTicket.id, ref, soloValidar: false, confirmarProduccion: true });
      toast(L('deploy.started', { ref }));
      await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e, 'error.deploy')); deployBtn.disabled = false; }
  } } }, L('vault.deployBtn'));

  const preflightBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    if (!curTicket) return toast(L('task.noProject'));
    const ref = refIn.value.trim() || 'edt-vivo';
    preflightBtn.disabled = true;
    try {
      await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: curTicket.id, ref, soloValidar: true });
      preflightDoneRef = ref;
      deployBtn.disabled = false;
      toast(L('vault.preflightOk', { ref }));
    } catch (e) { toast(issue(e, 'error.deploy')); }
    preflightBtn.disabled = false;
  } } }, L('vault.preflightBtn'));

  const deployCard = curTicket ? el('div', { cls: 'ev-item stack' },
    el('strong', {}, L('vault.actions')),
    el('p', { cls: 'edt-hint' }, L('deploy.scope')),
    refIn,
    el('div', { cls: 'row-gap' },
      preflightBtn,
      deployBtn,
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { close(); modalPublicarRama(curTicket); } } }, L('vault.branchBtn'))
    )
  ) : false;

  const close = openModal(L('vault.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('vault.help')),
    statusBox,
    el('details', { cls: 'compact-details' },
      el('summary', {}, L('vault.save')),
      el('div', { cls: 'stack', style: 'margin-top:8px' }, urlIn, secIn, patIn, repoIn, wfIn, saveBtn, revokeBtn)
    ),
    deployCard
  ));
}

function renderMailboxCard(proj) {
  const mb = proj?.project?.mailbox || { provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 } };
  const cad = mb.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  const actIn = el('input', { type: 'number', min: '15', max: '3600', value: String(cad.activeSec), placeholder: L('mb.activeSec') });
  const idleIn = el('input', { type: 'number', min: '1', max: '240', value: String(cad.idleMin), placeholder: L('mb.idleMin') });
  const sleepIn = el('input', { type: 'number', min: '1', max: '72', value: String(cad.sleepHours), placeholder: L('mb.sleepHours') });

  const syncText = mb.lastSyncAt
    ? (typeof mb.lastSyncAt === 'string' ? mb.lastSyncAt.slice(0, 16).replace('T', ' ') : new Date(mb.lastSyncAt).toISOString().slice(0, 16).replace('T', ' '))
    : L('mb.never')();

  // GK61-7E
  const msg61 = el('small', { cls: 'muted', role: 'status', 'aria-live': 'polite' });
  msg61.hidden = true;
  const syncBtn = el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
    if (syncBtn.disabled) return;
    const uid61 = S.user?.uid;
    const id61 = S.proj?.project?.id;
    const target61 = spaceId();
    if (!uid61 || !id61 || !target61) return;
    const active61 = () => syncBtn.isConnected && S.user?.uid === uid61 &&
      S.proj?.project?.id === id61 && spaceId() === target61;
    const info61 = key => {
      const label = L(key);
      msg61.textContent = typeof label === 'function' ? label() : label;
      msg61.hidden = false;
    };
    syncBtn.disabled = true;
    try {
      info61('mb.checking61');
      const r = await syncApi({ action: 'sincronizarBuzonEdt', projectId: target61 });
      if (!active61()) return;
      if (!r || r.ok !== true || r.projectId !== target61) {
        info61('mb.pending');
        return;
      }
      if (r.recovered === true || r.remoteError === 'RECIBO_RECUPERADO') {
        const valid61 = r.recovered === true && r.remoteDispatched === false &&
          r.remoteError === 'RECIBO_RECUPERADO';
        info61(valid61 ? 'mb.recovered61' : 'mb.pending');
        return;
      }
      if (r.remoteDispatched === true && !r.remoteError) {
        msg61.hidden = true;
        toast(L('mb.synced', {
          count: (r.plan?.tickets || []).length
        }));
      } else {
        const key = r.remoteError === 'BOVEDA_SIN_WEBHOOK'
          ? 'mb.setup'
          : r.remoteError === 'CONFLICTO_EDICION_DRIVE'
          ? 'mb.conflict' : 'mb.pending';
        if (r.remoteError === 'DRIVE_TIMEOUT' || r.remoteError === 'DRIVE_NO_DISPONIBLE') {
          info61('mb.timeout61');
          return;
        }
        if (r.remoteError === 'CAMBIOS_PENDIENTES') {
          info61('mb.changed61');
          return;
        }
        info61(key);
        toast(L(key));
        return;
      }
      if (active61()) await abrirProyecto(id61, true);
    } catch (e) {
      if (!active61()) return;
      const code61 = [e?.code, e?.message, e?.error, e].find(x =>
        ['EN_CURSO','RECIBO_NO_CONFIRMADO','ESCRITOR_INVALIDO'].includes(x));
      if (code61 === 'EN_CURSO') info61('mb.busy61');
      else if (code61 === 'RECIBO_NO_CONFIRMADO') info61('mb.unverified61');
      else if (code61 === 'ESCRITOR_INVALIDO') info61('mb.writer61');
      else {
        info61('mb.pending');
        toast(issue(e));
      }
    } finally {
      syncBtn.disabled = false;
    }
  } } }, L('mb.syncNow'));

  const saveCadBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    saveCadBtn.disabled = true;
    const nextCad = {
      activeSec: Math.min(3600, Math.max(15, parseInt(actIn.value, 10) || 90)),
      idleMin: Math.min(240, Math.max(1, parseInt(idleIn.value, 10) || 15)),
      sleepHours: Math.min(72, Math.max(1, parseInt(sleepIn.value, 10) || 2))
    };
    try {
      await syncApi({ action: 'configurarBuzonEdt', projectId: spaceId(), folderName: mb.folderName || 'GEOKATU_Buzon_Gemini', cadence: nextCad });
      toast(L('mb.savedCadence'));
      await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e)); saveCadBtn.disabled = false; }
  } } }, L('mb.saveCadence'));

  const copyAgentBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
    const txt = buildAgentMailboxPrompt(proj);
    navigator.clipboard.writeText(txt).then(() => toast(L('mb.copiedAgent'))).catch(() => toast(L('clipboard.error')));
  } } }, L('mb.copyAgent'));

  const guideBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
    toast(L('mb.guideMsg'));
    if (typeof katuCtl?.highlight === 'function') katuCtl.highlight('#katu-root');
  } } }, L('mb.guideKatu'));

  return el('div', { cls: 'card stack', style: 'margin-top:10px;margin-bottom:0' },
    el('strong', {}, L('mb.title')),
    el('small', { cls: 'muted' }, () => L('mb.folder', { folder: mb.folderName || 'GEOKATU_Buzon_Gemini', sync: mb.lastSyncAt ? syncText : L('mb.never')() })()),
    panelDrive61({
      lang,uid:S.user?.uid,currentUid:()=>S.user?.uid,api:syncApi,
      projectId:spaceId(),
      onRefresh:()=>S.proj?.project?.id && abrirProyecto(S.proj.project.id, true),
      permitido:()=>{
        const curMb=S.proj?.project?.mailbox||mb;
        return navigator.onLine!==false && Boolean(proj?.project?.id) && S.proj?.project?.id===proj.project.id &&
          (curMb.mode==null||curMb.mode==='conectado') && curMb.writer!=='local' &&
          !curMb.localOnly && !curMb.offlineOnly && (curMb.provider==='drive'||curMb.provider==='drive61');
      }
    }),
    msg61,
    el('div', { cls: 'row-gap' }, syncBtn, guideBtn, copyAgentBtn, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: modalCabinaSegura } }, L('vault.open'))),
    el('small', { cls: 'muted' }, L('mb.cadenceTitle')),
    el('div', { cls: 'mb-cadence-grid' },
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.activeSec')), actIn),
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.idleMin')), idleIn),
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.sleepHours')), sleepIn)
    ),
    el('div', { cls: 'row-gap' }, saveCadBtn)
  );
}

function modalNuevoProyecto() {
  let cat = 'Negocio';
  const chips = el('div', { cls: 'chips' });
  const paintCats = () => chips.replaceChildren(...CATS.map(c =>
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': c === cat, on: { click: () => { cat = c; paintCats(); } } }, L(['category.business','category.website','category.content','category.organization','category.other'][CATS.indexOf(c)]))
  ));
  paintCats();
  const goal = el('textarea', { placeholder: L('project.goal') });
  const succ = el('input', { type: 'text', placeholder: L('project.success') });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!goal.value.trim()) return toast(L('project.required'));
    btn.disabled = true;
    try {
      const r = S.localMode ? await localStore.createProject({ activity: cat, goal: goal.value.trim(), success: succ.value.trim() }) : await syncApi({ action: 'crearProyectoEdt', draft: { draftId: crypto.randomUUID(), activity: cat, goal: goal.value.trim(), success: succ.value.trim() } });
      close(); toast(L('project.created')); await cargarEntrada(r.projectId);
    } catch (e) { toast(issue(e,'error.generic')); btn.disabled = false; }
  } } }, L('project.create'));
  const close = openModal(L('project.new'), el('div', { cls: 'stack' }, el('h3', {}, L('project.type')), chips, goal, succ, btn));
}


async function exportarProyectoActual() {
  if (!S.proj) return;
  try {
    const plan = S.localMode ? await localStore.exportPlan(S.proj.project.id) : (await syncApi({ action: 'exportarProyectoEdt', projectId: spaceId() })).plan;
    const slug = String(plan.name || plan.projectId || 'proyecto').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'proyecto';
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = slug + '-edt1.json';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(L('batch.exported', { count: (plan.tickets || []).length }));
  } catch (e) { toast(issue(e)); }
}

function showBatchReceiptModal(receipt) {
  const jsonText = JSON.stringify(receipt, null, 2);
  let closeRec = () => {};
  const copyBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    try { await navigator.clipboard.writeText(jsonText); toast(lang === 'en' ? 'Receipt copied' : 'Recibo JSON copiado'); }
    catch { toast(lang === 'en' ? 'Could not copy' : 'No se pudo copiar'); }
  } } }, lang === 'en' ? 'Copy receipt JSON' : 'Copiar recibo JSON');

  closeRec = openModal(lang === 'en' ? 'Batch import receipt' : 'Recibo de importación de lote', el('div', { cls: 'stack' },
    el('div', { cls: 'ev-item' },
      el('strong', {}, receipt.protocol + ' · ' + receipt.operationId.slice(0, 14)),
      el('small', { cls: 'muted' }, (lang === 'en' ? 'Project: ' : 'Proyecto: ') + receipt.projectId),
      el('small', { cls: 'muted' }, (lang === 'en' ? 'Revision: ' : 'Revisión: ') + (receipt.boardRevisionBefore || '—') + ' → ' + (receipt.boardRevisionAfter || '—')),
      el('small', { cls: 'muted' }, (lang === 'en' ? 'Mode: ' : 'Modo: ') + receipt.mode + ' · ' + fmtSyncTs(receipt.at)),
      el('small', {}, (lang === 'en' ? 'Created: ' : 'Altas: ') + receipt.created + ' · ' + (lang === 'en' ? 'Updated: ' : 'Actualizadas: ') + receipt.updated + ' · ' + (lang === 'en' ? 'Unchanged: ' : 'Sin cambios: ') + (receipt.unchanged || 0) + ' · ' + (lang === 'en' ? 'Skipped: ' : 'Omitidas: ') + receipt.skipped)
    ),
    receipt.createdIds?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, (lang === 'en' ? 'Created IDs' : 'IDs creados') + ' (' + receipt.createdIds.length + ')'), el('small', { cls: 'muted batch-id-list' }, receipt.createdIds.join(', '))) : false,
    receipt.updatedIds?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, (lang === 'en' ? 'Updated IDs' : 'IDs actualizados') + ' (' + receipt.updatedIds.length + ')'), el('small', { cls: 'muted batch-id-list' }, receipt.updatedIds.join(', '))) : false,
    receipt.unchangedIds?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, (lang === 'en' ? 'Unchanged IDs' : 'IDs sin cambios') + ' (' + receipt.unchangedIds.length + ')'), el('small', { cls: 'muted batch-id-list' }, receipt.unchangedIds.join(', '))) : false,
    receipt.skippedIds?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, (lang === 'en' ? 'Skipped IDs' : 'IDs omitidos') + ' (' + receipt.skippedIds.length + ')'), el('small', { cls: 'muted batch-id-list' }, receipt.skippedIds.join(', '))) : false,
    receipt.warnings?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, lang === 'en' ? 'Warnings' : 'Advertencias'), ...receipt.warnings.map(w => el('small', { cls: 'muted' }, w))) : false,
    receipt.errors?.length ? el('div', { cls: 'ev-item' }, el('strong', {}, lang === 'en' ? 'Errors' : 'Errores'), ...receipt.errors.map(er => el('small', { cls: 'status-msg' }, er))) : false,
    el('div', { cls: 'row-gap' }, copyBtn, el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => closeRec() } }, L('common.close')))
  ));
}

function modalImportarLote() {
  if (!S.proj) return;
  let onDuplicate = 'skip';
  let analysis = null;
  let ackWarnings = false;
  const area = el('textarea', { placeholder: L('batch.paste'), style: 'min-height:130px;font-family:monospace;font-size:12px' });
  const fileInfo = el('small', {}, L('file.empty'));
  const fileIn = el('input', { hidden: true, type: 'file', accept: '.json,application/json', on: { change: async () => {
    if (fileIn.files[0]) {
      fileInfo.replaceChildren(fileIn.files[0].name);
      try { area.value = await fileIn.files[0].text(); paintPreview(); } catch (e) { toast(issue(e, 'error.import')); }
    }
  } } });
  const modeBox = el('div', { cls: 'seg two' });
  const previewBox = el('div', { cls: 'stack' });
  const batchOpId = (crypto?.randomUUID ? crypto.randomUUID() : ('imp-' + Date.now().toString(36)));

  const syncConfirmBtn = () => {
    const actionable = analysis ? (analysis.summary.created + analysis.summary.updated) : 0;
    const blocked = !analysis || !analysis.canApply || (analysis.requiresAck && !ackWarnings);
    confirmBtn.disabled = blocked;
    if (!analysis || !analysis.valid) {
      bind(confirmBtn, 'text', L('batch.confirm', { count: 0 }));
      return;
    }
    if (actionable === 0) {
      confirmBtn.textContent = lang === 'en' ? 'Verify & issue receipt (0 changes)' : 'Verificar y emitir recibo (0 cambios)';
      return;
    }
    bind(confirmBtn, 'text', L('batch.confirm', { count: actionable }));
  };

  const confirmBtn = el('button', { cls: 'btn primary full', type: 'button', disabled: true, on: { click: async () => {
    if (!analysis || !analysis.canApply || (analysis.requiresAck && !ackWarnings)) return;
    const op = opLife.begin('import_batch', lang === 'en' ? 'Importing batch…' : 'Importando lote…', { idempotencyKey: batchOpId, blockDuplicate: true });
    if (op.duplicate) return;
    confirmBtn.disabled = true;
    const revBefore = deriveBoardRevision(S.proj).label;
    try {
      let receipt;
      if (S.localMode || analysis.ticketsToSend.length === 0) {
        const applied = applyBatchLocally({
          project: S.proj,
          analysis,
          operationId: batchOpId,
          actor: S.user?.displayName || S.user?.email || 'Local'
        });
        if (S.localMode && (applied.receipt.created + applied.receipt.updated) > 0) {
          S.proj = applied.project;
          await localStore.saveProject(S.proj);
          S.localUpdatedAt = new Date().toISOString();
        }
        receipt = applied.receipt;
      } else {
        const r = await syncApi({
          action: 'importarLoteEdt',
          projectId: spaceId(),
          requestId: batchOpId,
          tickets: analysis.ticketsToSend,
          onDuplicate
        });
        await abrirProyecto(S.proj.project.id, true);
        receipt = buildBatchReceipt({
          projectId: S.proj.project.id,
          operationId: batchOpId,
          mode: onDuplicate,
          boardRevisionBefore: revBefore,
          boardRevisionAfter: deriveBoardRevision(S.proj).label,
          createdIds: analysis.items.filter(i => i.effectiveAction === 'crear').map(i => i.id),
          updatedIds: analysis.items.filter(i => i.effectiveAction === 'actualizar' || i.effectiveAction === 'conflicto_actualizar').map(i => i.id),
          unchangedIds: analysis.items.filter(i => i.effectiveAction === 'sin_cambios').map(i => i.id),
          skippedIds: analysis.items.filter(i => i.effectiveAction === 'omitir').map(i => i.id),
          errors: Array.isArray(r?.errors) ? r.errors.map(String) : [],
          warnings: analysis.warnings.map(w => w.message)
        });
      }
      saveBatchReceipt(localStorage, offlineUid(), S.proj.project.id, receipt);
      opLife.succeed(op.token);
      close();
      render({ resetScroll: false });
      toast(L('batch.done', { created: receipt.created, updated: receipt.updated, skipped: receipt.skipped + (receipt.unchanged || 0) }));
      showBatchReceiptModal(receipt);
    } catch (e) {
      const errMsg = issue(e, 'error.import');
      opLife.fail(op.token, errMsg, { retryable: false });
      toast(errMsg);
      syncConfirmBtn();
    }
  } } }, L('batch.confirm', { count: 0 }));

  const paintMode = () => modeBox.replaceChildren(
    el('button', { type: 'button', 'aria-pressed': onDuplicate === 'skip', on: { click: () => { onDuplicate = 'skip'; ackWarnings = false; paintMode(); paintPreview(); } } }, L('batch.skip')),
    el('button', { type: 'button', 'aria-pressed': onDuplicate === 'update', on: { click: () => { onDuplicate = 'update'; ackWarnings = false; paintMode(); paintPreview(); } } }, L('batch.update'))
  );

  const badgeMeta = (item) => {
    if (item.effectiveAction === 'crear') return { cls: 'aprobado', txt: lang === 'en' ? 'New' : 'Alta' };
    if (item.effectiveAction === 'sin_cambios') return { cls: 'pendiente', txt: lang === 'en' ? 'Unchanged' : 'Sin cambios' };
    if (item.effectiveAction === 'conflicto_actualizar') return { cls: 'bloqueado', txt: lang === 'en' ? 'Conflict' : 'Conflicto' };
    if (item.effectiveAction === 'actualizar') return { cls: 'revision', txt: lang === 'en' ? 'Update' : 'Actualización' };
    return { cls: 'pendiente', txt: item.classification === 'conflicto' ? (lang === 'en' ? 'Skip (conflict)' : 'Omitir (conflicto)') : (lang === 'en' ? 'Skip' : 'Omitir') };
  };

  const paintPreview = () => {
    ackWarnings = false;
    const raw = area.value.trim();
    if (!raw) {
      analysis = null;
      syncConfirmBtn();
      previewBox.replaceChildren(el('p', { cls: 'muted', style: 'margin:0' }, L('batch.previewEmpty')));
      return;
    }
    const queue = readOfflineQueue(localStorage, offlineUid(), S.proj.project.id);
    analysis = analyzeBatchImport({
      rawInput: raw,
      existingTickets: S.proj.tickets || [],
      offlineQueue: queue,
      onDuplicate
    });
    syncConfirmBtn();

    const nodes = [];
    if (analysis.summary) {
      const s = analysis.summary;
      nodes.push(el('div', { cls: 'ev-item' },
        el('strong', {}, (lang === 'en' ? 'Preview · ' : 'Vista previa · ') + s.total + (lang === 'en' ? ' tasks' : ' tareas')),
        el('small', { cls: 'muted' },
          (lang === 'en' ? 'New: ' : 'Altas: ') + s.created +
          ' · ' + (lang === 'en' ? 'Updates: ' : 'Modificaciones: ') + s.updated +
          ' · ' + (lang === 'en' ? 'Unchanged: ' : 'Sin cambios: ') + s.unchanged +
          ' · ' + (lang === 'en' ? 'Skipped: ' : 'Omitidas: ') + s.skipped +
          (s.conflicts ? ' · ' + (lang === 'en' ? 'Conflicts: ' : 'Conflictos: ') + s.conflicts : '')
        )
      ));
    }

    if (analysis.hardErrors.length) {
      nodes.push(el('div', { cls: 'ev-item batch-box-err' },
        el('strong', {}, lang === 'en' ? 'Blocked before applying' : 'Bloqueado antes de aplicar'),
        ...analysis.hardErrors.map(er => el('small', { cls: 'status-msg' }, er.message))
      ));
    }

    if (analysis.warnings.length) {
      const ackIn = el('input', { type: 'checkbox', checked: ackWarnings, on: { change: () => { ackWarnings = ackIn.checked; syncConfirmBtn(); } } });
      nodes.push(el('div', { cls: 'ev-item batch-box-warn' },
        el('strong', {}, lang === 'en' ? 'Review warnings before applying' : 'Revisar advertencias antes de aplicar'),
        ...analysis.warnings.map(w => el('small', { cls: 'muted' }, w.message)),
        analysis.canApply ? el('label', { cls: 'batch-ack-row' }, ackIn, el('span', {}, lang === 'en' ? 'I reviewed warnings/conflicts and confirm applying this batch' : 'Revisé las advertencias/conflictos y autorizo aplicar el lote')) : false
      ));
    }

    if (analysis.items.length) {
      const listEl = el('div', { cls: 'batch-preview-list' }, ...analysis.items.map(item => {
        const bm = badgeMeta(item);
        return el('div', { cls: 'ev-item batch-row' },
          el('div', { cls: 'row-between' },
            el('strong', { cls: 'batch-full-id' }, item.id),
            el('span', { cls: 'pill', 'data-s': bm.cls }, bm.txt)
          ),
          el('small', { cls: 'batch-full-title' }, item.title),
          el('small', { cls: 'muted' },
            (lang === 'en' ? 'State: ' : 'Estado: ') + (readLabel(EST[normSt(item.state)]) || item.state) +
            ' · ' + (lang === 'en' ? 'Deps: ' : 'Deps: ') + (item.deps.length ? item.deps.join(', ') : (lang === 'en' ? 'none' : 'ninguna'))
          ),
          item.missingDeps.length ? el('small', { cls: 'status-msg' }, (lang === 'en' ? 'Missing deps: ' : 'Deps ausentes: ') + item.missingDeps.join(', ')) : false,
          item.hasCycle ? el('small', { cls: 'status-msg' }, (lang === 'en' ? 'Cycle: ' : 'Ciclo: ') + item.cyclePath.join(' → ')) : false,
          item.conflictReasons.length ? el('small', { cls: 'status-msg' }, (lang === 'en' ? 'Conflict: ' : 'Conflicto: ') + item.conflictReasons.join(' · ')) : false,
          item.fieldDiffs.length ? el('div', { cls: 'batch-diffs' }, ...item.fieldDiffs.map(df =>
            el('small', { cls: 'muted' }, df.field + ': ' + df.beforeText + ' → ' + df.afterText)
          )) : false
        );
      }));
      nodes.push(listEl);
    }

    previewBox.replaceChildren(...nodes);
  };

  area.addEventListener('input', paintPreview);
  paintMode(); paintPreview();
  const close = openModal(L('batch.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('batch.help')),
    fileIn,
    el('div', { cls: 'row-gap' }, el('button', { type: 'button', cls: 'btn ghost sm', on: { click: () => fileIn.click() } }, L('file.choose')), fileInfo),
    area,
    modeBox,
    previewBox,
    confirmBtn
  ));
}

function modalImportarPlan() {
  const area = el('textarea', { placeholder: L('import.paste'), style: 'min-height:130px;font-family:monospace;font-size:13px' });
  const fileInfo=el('small',{},L('file.empty'));
  const fileIn = el('input', { hidden:true, type: 'file', accept: '.json,application/json', on: { change: async () => { if (fileIn.files[0]) {fileInfo.replaceChildren(fileIn.files[0].name);try{area.value=await fileIn.files[0].text()}catch(e){toast(issue(e,'error.import'))}} } } });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const plan = JSON.parse(area.value);
      const r = S.localMode ? await localStore.importPlan(plan) : await syncApi({ action: 'importarPlanEdt', plan });
      close(); toast(L(r.count===1?'import.one':'import.done',{count:r.count})); await cargarEntrada(r.projectId);
    } catch (e) { toast(issue(e,'error.import')); btn.disabled = false; }
  } } }, L('import.confirm'));
  const localVaultBox = el('div', { cls: 'stack' });
  if (!S.localMode) {
    void localStore.listProjects().then(list => {
      if (!Array.isArray(list) || !list.length) return;
      localVaultBox.replaceChildren(
        el('small', { cls: 'muted' }, lang === 'en' ? 'Upload from Local Sovereign Vault:' : 'Subir proyecto desde Bóveda Local (offline):'),
        el('div', { cls: 'chips' }, ...list.slice(0, 8).map(p => el('button', {
          cls: 'chip', type: 'button',
          on: { click: async () => { try { const pl = await localStore.exportPlan(p.id); area.value = JSON.stringify(pl, null, 2); toast(lang === 'en' ? 'Local board loaded. Tap Import plan.' : 'Tablero local cargado. Pulsa Importar plan.'); } catch { toast(L('error.import')); } } }
        }, p.nombre || p.id)))
      );
    }).catch(() => {});
  }
  const close = openModal(L('import.title'), el('div', { cls: 'stack' }, el('p', { cls: 'muted' }, L('import.help')), localVaultBox, fileIn, el('button',{type:'button',cls:'btn ghost',on:{click:()=>fileIn.click()}},L('file.choose')),fileInfo, area, btn));
}
function modalNuevoTicket(preset = null) {
  if (!S.proj) return;
  const pre = preset && typeof preset === 'object' && !('target' in preset && 'type' in preset) ? preset : {};
  const mods = listModules(S.proj.tickets || []);
  const field = (lblKey, ctrl, extra = false) => el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L(lblKey)), ctrl, extra);
  const rawLinks = Array.isArray(pre.visualLinks) ? pre.visualLinks : (Array.isArray(pre.notes) ? pre.notes : []);
  const visualLinks = rawLinks.map(x => normalizeVisualLink(x, { path: S.liveUrl || location.pathname, view: S.view || '' })).filter(Boolean);
  const linkedRefs = [...new Set((Array.isArray(pre.refs) ? pre.refs : []).map(x => String(x || '').trim()).filter(Boolean))];
  const requestId = typeof crypto?.randomUUID === 'function' ? 'req_' + crypto.randomUUID().replace(/-/g, '') : 'req_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  const typeForm = createTicketTypeForm({ el, lang, initialType: pre.ticketType || 'general', initialMeta: pre.meta || {}, recentTypes: collectProjectTypes(S.proj?.tickets || []) });
  const idIn = el('input', { type: 'text', value: pre.id || '', placeholder: L('task.phCode') });
  const tit = el('input', { type: 'text', value: pre.title || '', placeholder: L('task.title') });
  const modIn = el('input', { type: 'text', value: pre.mission || '', placeholder: L('task.phMod') });
  const depsIn = el('input', { type: 'text', value: Array.isArray(pre.deps) ? pre.deps.join(', ') : '', placeholder: L('task.phDeps') });
  const goal = el('textarea', { value: pre.goal || '', placeholder: L('task.goal') });
  const crit = el('textarea', { value: Array.isArray(pre.criteria) ? pre.criteria.join('\n') : '', placeholder: L('task.criteria') });
  const modChips = mods.length
    ? el('div', { cls: 'chips', style: 'margin:2px 0 0' }, ...mods.slice(0, 10).map(m => el('button', { cls: 'chip', type: 'button', on: { click: () => { modIn.value = m; } } }, m)))
    : false;
  const firstLink = visualLinks[0] || null;
  const evForm = createEvidenceForm({
    el,
    preset: {
      route: firstLink?.path || S.liveUrl || location.pathname,
      view: firstLink?.view || S.view || '',
      version: S.proj?.versions?.publicada || 'v-edt-vivo-1',
      pieceRef: firstLink?.componentId || firstLink?.selector || '',
      scale: firstLink?.regionRect ? { x: firstLink.regionRect.scaleX || 1, y: firstLink.regionRect.scaleY || 1 } : { x: 1, y: 1 },
      regionRect: firstLink?.regionRect || null
    }
  });
  const mkChipSel = (opts, defVal, ariaLbl) => {
    let cur = defVal;
    const box = el('div', { cls: 'chips', role: 'group', 'aria-label': ariaLbl });
    const paint = () => {
      box.value = cur;
      box.replaceChildren(...opts.map(([val, lbl]) => el('button', {
        cls: 'chip', type: 'button', 'aria-pressed': String(cur === val),
        on: { click: () => { cur = val; paint(); } }
      }, lbl)));
    };
    paint();
    return box;
  };
  const layerSel = mkChipSel([
    ['interfaz', L('lienzo.layerUi')],
    ['logica', L('lienzo.layerLogic')],
    ['datos', L('lienzo.layerData')],
    ['integracion', L('lienzo.layerInteg')]
  ], 'interfaz', L('lienzo.lblLayer'));
  const kindSel = mkChipSel([
    ['observado', L('lienzo.kindObserved')],
    ['cambio', L('lienzo.kindChange')],
    ['hipotesis', L('lienzo.kindHypothesis')],
    ['riesgo', L('lienzo.kindRisk')],
    ['defecto', L('lienzo.kindDefect')]
  ], 'observado', L('lienzo.lblKind'));
  let cachedSelectionRefId = typeof pre.selectionRefId === 'string' ? pre.selectionRefId : '';
  const linkInfo = visualLinks.length || linkedRefs.length
    ? el('div', { cls: 'ev-item stack' },
        el('small', {}, `Vínculos atómicos: ${visualLinks.length} punto(s)${linkedRefs.length ? ` · ${linkedRefs.length} tarea(s): ${linkedRefs.join(', ')}` : ''}`),
        ...visualLinks.slice(0, 4).map(v => el('div', { cls: 'muted' }, `${v.selector}${v.path ? ' · ' + v.path : ''}`)),
        visualLinks.length ? el('div', { cls: 'lz-cls-row' },
          el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L('lienzo.lblLayer')), layerSel),
          el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L('lienzo.lblKind')), kindSel)
        ) : false
      )
    : false;
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!tit.value.trim()) return toast(L('task.required'));
    const createOp = opLife.begin('create_ticket', lang === 'en' ? 'Creating task…' : 'Guardando tarea…', { idempotencyKey: requestId, blockDuplicate: true });
    if (createOp.duplicate) return;
    btn.disabled = true;
    try {
      const criteria = crit.value.split('\n').map(x => x.trim()).filter(Boolean);
      const deps = depsIn.value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
      const classifiedLinks = visualLinks.map(vl => ({
        ...vl,
        layer: layerSel.value || 'interfaz',
        kind: kindSel.value || 'observado'
      }));
      if (S.localMode) {
        const tv = typeForm.getValue();
        const tkId = idIn.value.trim() || ('LOC-' + Date.now().toString(36).toUpperCase().slice(-5));
        const ev = evForm.build();
        const newTk = {
          id: tkId, title: tit.value.trim(), goal: goal.value.trim(),
          mission: modIn.value.trim() || 'General', state: 'pendiente', revision: 1,
          criteria, checks: criteria.map(() => false), deps,
          ...(linkedRefs.length ? { refs: linkedRefs } : {}),
          ...(classifiedLinks.length ? { visualLinks: classifiedLinks } : {}),
          ...(ev ? { evidences: [ev] } : {}),
          ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}),
          ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {})
        };
        S.proj = {
          ...S.proj,
          tickets: [...(S.proj.tickets || []), newTk],
          events: [{ at: new Date().toISOString(), actorLabel: S.user?.displayName || 'Local', ticketId: tkId, event: 'Tarea creada en local: ' + newTk.title }, ...(S.proj.events || [])]
        };
        await localStore.saveProject(S.proj);
        S.localUpdatedAt = new Date().toISOString();
        opLife.succeed(createOp.token);
        if (pre.clearManualRefs) S.refs = [];
        close(); S.tid = tkId; toast(L('task.created', { id: tkId })); render();
        return;
      }
      if (pre.fromVisor === true && firstLink && !cachedSelectionRefId) {
        const selRes = await syncApi({
          action: 'crearReferenciaSeleccionEdt',
          projectId: spaceId(),
          pageId: firstLink.path || S.liveUrl || '/',
          baseVersion: S.proj?.versions?.publicada || 'v-edt-vivo-1',
          selector: firstLink.selector,
          componentId: firstLink.componentId || '',
          frameChain: Array.isArray(firstLink.frameChain) ? firstLink.frameChain : [],
          layer: layerSel.value || 'interfaz',
          kind: kindSel.value || 'observado'
        });
        cachedSelectionRefId = selRes?.selectionRefId || '';
      }
      const r = await syncApi({
        action: 'crearTicketEdt',
        projectId: spaceId(),
        requestId,
        ...(cachedSelectionRefId ? { selectionRefId: cachedSelectionRefId } : {}),
        ticket: {
          id: idIn.value.trim() || undefined,
          title: tit.value.trim(),
          goal: goal.value.trim(),
          mission: modIn.value.trim() || 'General',
          criteria,
          deps,
          ...(linkedRefs.length ? { refs: linkedRefs } : {}),
          ...(classifiedLinks.length ? { visualLinks: classifiedLinks } : {}),
          ...(() => { const ev = evForm.build(); return ev ? { evidences: [ev] } : {}; })(),
          ...(() => { const tv = typeForm.getValue(); return { ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}), ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {}) }; })()
        }
      });
      opLife.succeed(createOp.token);
      if (pre.clearManualRefs) S.refs = [];
      close(); S.tid = r.ticketId; await abrirProyecto(S.proj.project.id, true); toast(L('task.created', { id: r.ticketId }));
    } catch (e) {
      if (isNetworkOfflineError(e) && S.proj) {
        const tv = typeForm.getValue();
        const locTk = { id: idIn.value.trim() || ('LOC-' + Date.now().toString(36).toUpperCase().slice(-5)), title: tit.value.trim(), goal: goal.value.trim(), mission: modIn.value.trim() || 'General', criteria: crit.value.split('\n').map(x => x.trim()).filter(Boolean), deps: depsIn.value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean), ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}), ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {}) };
        const q = enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, { kind: 'create_ticket', author: S.user?.displayName || S.user?.email || 'Local', ticket: locTk });
        recordOriginEntry(localStorage, offlineUid(), S.proj.project.id, { source: 'offline_usuario', action: 'queue_offline', ticketId: locTk.id, actor: S.user?.displayName || S.user?.email || 'Local', summary: 'Tarea en cola offline: ' + locTk.title, syncedToServer: false });
    applyLocalProjectUpdate(applyOpsToProject(S.proj, [q[q.length - 1]]));
        S.localUpdatedAt = new Date().toISOString(); opLife.succeed(createOp.token);
        S.tid = locTk.id; close(); toast(lang === 'en' ? 'Created locally (offline)' : 'Creada en local (offline)'); return;
      }
      const errMsg = issue(e, 'error.generic');
      opLife.fail(createOp.token, errMsg, { retryable: false });
      toast(errMsg); btn.disabled = false;
    }
  } } }, L('task.save'));
  const close = openModal(L('task.new'), el('div', { cls: 'stack' },
    linkInfo,
    typeForm.node,
    field('task.lblCode', idIn),
    field('task.lblTitle', tit),
    field('task.lblMod', modIn, modChips),
    field('task.lblDeps', depsIn),
    field('task.lblGoal', goal, el('div', { cls: 'row-gap' }, micButton(goal))),
    field('task.lblCriteria', crit),
    evForm.node,
    btn
  ));
}

function modalEditarFicha(cur) {
  if (!S.proj || !cur) return;
  const tf = createTicketTypeForm({ el, lang, initialType: cur.ticketType || 'general', initialMeta: cur.meta || {}, recentTypes: collectProjectTypes(S.proj.tickets || []) });
  const sv = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    sv.disabled = true;
    try { const { ticketType, meta } = tf.getValue(); const ok = await guardarTicket(cur.id, { ticketType, meta }, lang === 'en' ? 'Card saved' : 'Ficha guardada'); if (ok) close(); else sv.disabled = false; }
    catch (e) { toast(issue(e, 'error.generic')); sv.disabled = false; }
  } } }, L('task.save'));
  const close = openModal((lang === 'en' ? 'Domain card · ' : 'Ficha · ') + cur.id, el('div', { cls: 'stack' }, tf.node, sv));
}

function modalEditarEstructura(cur) {
  if (!S.proj || !cur) return;
  const tickets = S.proj.tickets || [];
  const mods = listModules(tickets);
  const modIn = el('input', { type: 'text', value: parseModulePath(cur.mission).join(' / '), placeholder: L('mod.label') });
  let selectedDeps = new Set((cur.deps || []).map(d => String(d || '').trim()).filter(d => d && d !== cur.id));
  const depBox = el('div', { cls: 'chips' });
  const paintDeps = () => {
    const others = tickets.filter(t => t.id !== cur.id);
    depBox.replaceChildren(...(others.length ? others.map(t => {
      const on = selectedDeps.has(t.id);
      return el('button', { cls: 'chip', type: 'button', 'aria-pressed': on, on: { click: () => {
        if (on) selectedDeps.delete(t.id); else selectedDeps.add(t.id);
        paintDeps();
      } } }, t.id + ' · ' + readLabel(taskTitle(t)).slice(0, 18));
    }) : [el('p', { cls: 'muted', style: 'margin:0' }, L('dep.none'))]));
  };
  paintDeps();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const deps = [...selectedDeps];
    if (detectCycle(tickets, cur.id, deps)) return toast(L('dep.cycleError'));
    btn.disabled = true;
    await guardarTicket(cur.id, { mission: modIn.value.trim() || 'General', deps }, L('mod.saved'));
    close();
  } } }, L('mod.save'));
  const close = openModal(L('mod.editTitle', { id: cur.id }), el('div', { cls: 'stack' },
    el('h3', {}, L('mod.current')),
    modIn,
    mods.length ? el('div', { cls: 'chips' }, ...mods.slice(0, 10).map(m => el('button', { cls: 'chip', type: 'button', on: { click: () => { modIn.value = m; } } }, m))) : false,
    el('h3', {}, L('dep.pick')),
    depBox,
    btn
  ));
}

function modalPublicarRama(cur) {
  if (!S.proj || !cur) return;
  const slug = String(cur.id || 'ticket').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const fileIn = el('input', { type: 'text', placeholder: L('git.file') });
  const shaIn = el('input', { type: 'text', placeholder: L('git.hash') });
  const baseIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('git.base') });
  const branchIn = el('input', { type: 'text', value: 'feat/' + slug, placeholder: L('git.target') });
  const msgIn = el('input', { type: 'text', value: cur.id + ': ' + (cur.title || L('git.delivery')()), placeholder: L('git.message') });
  const pathsIn = el('textarea', { value: (cur.files || []).join('\n'), placeholder: L('git.paths') });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const allowedPaths = pathsIn.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!fileIn.value.trim() || !shaIn.value.trim() || !branchIn.value.trim() || !allowedPaths.length) return toast(L('git.required'));
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'publicarRamaEdt', projectId: spaceId(), ticketId: cur.id, fileId: fileIn.value.trim(), expectedSha256: shaIn.value.trim(), baseBranch: baseIn.value.trim() || 'edt-vivo', targetBranch: branchIn.value.trim(), commitMessage: msgIn.value.trim() || (cur.id + ': entrega'), allowedPaths });
      close(); toast(L('git.done',{branch:r.branch,sha:r.sha.slice(0,7)})); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e,'error.git')); btn.disabled = false; }
  } } }, L('git.publish'));
  const close = openModal(L('git.title',{id:cur.id}), el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, L('git.rules')), fileIn, shaIn, baseIn, branchIn, msgIn, pathsIn, btn));
}
function modalDesplegarVivo(cur) {
  if (!S.proj || !cur) return;
  let soloValidar = true;
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('deploy.ref') });
  const chips = el('div', { cls: 'chips' });
  const paint = () => chips.replaceChildren(
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': soloValidar, on: { click: () => { soloValidar = true; paint(); } } }, L('deploy.check')),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': !soloValidar, on: { click: () => { soloValidar = false; paint(); } } }, L('deploy.live'))
  );
  paint();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: cur.id, ref: refIn.value.trim() || 'edt-vivo', soloValidar });
      close(); toast(L(r.soloValidar?'deploy.checkStarted':'deploy.started',{ref:r.ref})); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e,'error.deploy')); btn.disabled = false; }
  } } }, L('deploy.confirm'));
  const close = openModal(L('deploy.title',{id:cur.id}), el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, L('deploy.scope')), chips, refIn, btn));
}
const offlineUid = () => S.user?.uid || 'local';
function applyLocalProjectUpdate(nextProj) {
  if (!nextProj?.project?.id) return;
  S.proj = nextProj;
  if (S.localMode) void localStore.saveProject(nextProj);
  else saveLocalCache('project', nextProj, nextProj.project.id);
  render({ resetScroll: false });
}
async function sincronizarPendientesOffline(silent = false) {
  if (S.localMode) { if (!silent) toast(lang === 'en' ? '100% local mode: share via Export JSON or EDT-DELTA/1' : 'Modo 100 % local: comparte vía Exportar JSON o paquetes EDT-DELTA/1'); return; }
  if (!S.proj || navigator.onLine === false) return;
  const res = await flushOfflineQueue({ storage: localStorage, uid: offlineUid(), projectId: S.proj.project.id, spaceId: spaceId(), syncApi });
  if (res.synced > 0) { markOriginEntriesSynced(localStorage, offlineUid(), S.proj.project.id, { actor: S.user?.displayName || 'Servidor' }); if (!silent) toast((lang === 'en' ? 'Synced offline changes: ' : 'Sincronizados offline: ') + res.synced); await abrirProyecto(S.proj.project.id, true); }
  else if (!silent && res.errors.length) toast(res.errors[0].error);
  else if (!silent) toast(lang === 'en' ? 'No pending offline changes' : 'Sin cambios offline pendientes');
}
function abrirCentroOffline() {
  if (!S.proj) return;
  openCentroOfflineModal({
    el, openModal, toast, lang,
    project: S.proj.project, fullProj: S.proj, uid: offlineUid(), storage: localStorage,
    localMode: S.localMode, online: navigator.onLine !== false, hasRemoteDiff: Boolean(S.pendingRemote),
    revisionLabel: deriveBoardRevision(S.proj).label,
    onSyncNow: () => sincronizarPendientesOffline(false),
    onRestoreServer: () => abrirProyecto(S.proj.project.id, true),
    onOpenDelta: abrirModalDeltaOffline,
    onExportFull: exportarProyectoActual
  });
}
function abrirModalDeltaOffline() {
  if (!S.proj) return;
  openOfflineDeltaModal({ el, openModal, toast, lang, project: S.proj, uid: offlineUid(), author: S.user?.displayName || S.user?.email || 'Propietario', storage: localStorage, onLocalProject: applyLocalProjectUpdate, onSyncNow: () => sincronizarPendientesOffline(false) });
}
function abrirModalP2p() {
  if (!S.proj) return;
  openP2pSyncModal({
    el, openModal, toast, lang, project: S.proj,
    sender: S.user?.displayName || S.user?.email || 'Local',
    onMerged: async res => {
      if (!S.localMode && Array.isArray(res.appliedOps) && res.appliedOps.length) {
        for (const op of res.appliedOps) enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, op);
      }
      recordOriginEntry(localStorage, offlineUid(), S.proj.project.id, { source: 'p2p', action: 'p2p_merge', actor: S.user?.displayName || 'Local', summary: 'Paquete P2P integrado', syncedToServer: false });
      applyLocalProjectUpdate(res.project);
    }
  });
}
if (!window.__KATU_NEARBY_BOUND__) {
  window.__KATU_NEARBY_BOUND__ = true;
  bindNativeNearbyListener({
    onPacket: async (raw, peer) => {
      if (!S.proj) return toast((lang === 'en' ? 'Open a project to receive P2P packet from ' : 'Abre un proyecto para recibir paquete P2P de ') + peer);
      const res = await mergeP2pPacket(S.proj, raw);
      if (!res.ok) return toast((lang === 'en' ? 'P2P rejected: ' : 'P2P rechazado: ') + res.error);
      if (!S.localMode && Array.isArray(res.appliedOps) && res.appliedOps.length) {
        for (const op of res.appliedOps) enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, op);
      }
      applyLocalProjectUpdate(res.project);
      toast((lang === 'en' ? 'Nearby P2P merged: +' : 'P2P Nearby conciliado: +') + res.created + ' / ~' + res.updated);
    }
  });
}
async function guardarTicket(tid, patch, msg = L('common.updated'), existingReqId = '') {
  const reqId = existingReqId || (crypto?.randomUUID ? crypto.randomUUID() : ('upd-' + Date.now().toString(36)));
  const op = opLife.begin('update_ticket', lang === 'en' ? 'Saving changes…' : 'Guardando cambios…', { idempotencyKey: reqId, blockDuplicate: true });
  if (op.duplicate) return false;
  if (S.localMode && S.proj) {
    try {
      const { comment, ...rest } = patch || {};
      const nextTks = (S.proj.tickets || []).map(t => t.id === tid ? { ...t, ...rest, revision: Number(t.revision || 1) + 1 } : t);
      const evText = comment || (patch?.state ? 'Estado · ' + patch.state : 'Tarea actualizada en local');
      const nextProj = {
        ...S.proj,
        tickets: nextTks,
        events: [{ at: new Date().toISOString(), actorLabel: S.user?.displayName || 'Local', ticketId: tid, event: evText }, ...(S.proj.events || [])]
      };
      S.proj = nextProj;
      S.localUpdatedAt = new Date().toISOString();
      await localStore.saveProject(nextProj);
      recordOriginEntry(localStorage, offlineUid(), S.proj.project.id, { source: 'offline_usuario', action: 'local_save', ticketId: tid, actor: S.user?.displayName || 'Local', summary: evText, syncedToServer: false });
      opLife.succeed(op.token);
      toast(msg);
      render({ resetScroll: false });
      return true;
    } catch (e) {
      opLife.fail(op.token, issue(e, 'error.save'), { retryable: true, retryPayload: { tid, patch, msg } });
      return false;
    }
  }
  const saveOff = () => {
    const cur = (S.proj?.tickets || []).find(t => t.id === tid);
    const q = enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, { kind: 'update_ticket', ticketId: tid, baseRev: cur?.revision || 1, author: S.user?.displayName || S.user?.email || 'Local', patch });
    S.localUpdatedAt = new Date().toISOString();
    applyLocalProjectUpdate(applyOpsToProject(S.proj, [q[q.length - 1]]));
    opLife.succeed(op.token);
    toast(lang === 'en' ? 'Saved locally (offline)' : 'Guardado en local (offline)');
    return true;
  };
  if (navigator.onLine === false && S.proj) return saveOff();
  try {
    await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId(), ticketId: tid, requestId: reqId, patch });
    recordOriginEntry(localStorage, offlineUid(), S.proj.project.id, { source: 'servidor', action: 'server_update', ticketId: tid, actor: S.user?.displayName || S.user?.email || 'Propietario', summary: patch?.comment || (patch?.state ? 'Estado · ' + patch.state : 'Actualizado en servidor'), syncedToServer: true });
    S.localUpdatedAt = new Date().toISOString();
    S.syncError = '';
    opLife.succeed(op.token);
    await abrirProyecto(S.proj.project.id, true);
    toast(msg);
    return true;
  } catch (e) {
    if (isNetworkOfflineError(e) && S.proj) return saveOff();
    const errMsg = issue(e, 'error.save');
    opLife.fail(op.token, errMsg, { retryable: true, retryPayload: { tid, patch, msg } });
    toast(errMsg);
    return false;
  }
}

async function persistirPerfilServidor(pid, profileId) {
  if (S.localMode || navigator.onLine === false) {
    recordOriginEntry(localStorage, offlineUid(), pid, { source: 'offline_usuario', action: 'profile_local', summary: 'Perfil local: ' + profileId, syncedToServer: false });
    return false;
  }
  try {
    await syncApi({ action: 'actualizarPerfilProyectoEdt', projectId: spaceId() || pid, profile: profileId });
    S.projects = (S.projects || []).map(x => x.id === pid ? { ...x, profile: profileId } : x);
    recordOriginEntry(localStorage, offlineUid(), pid, { source: 'servidor', action: 'profile_server', summary: 'Perfil guardado en servidor: ' + profileId, syncedToServer: true });
    return true;
  } catch { return false; }
}
async function persistirEnlaceServidor(link) {
  if (S.localMode || navigator.onLine === false) return null;
  try {
    const r = await syncApi({ action: 'guardarEnlaceCruzadoEdt', link });
    if (r?.ok) recordOriginEntry(localStorage, offlineUid(), link.fromProjectId, { source: 'servidor', action: 'cross_link_add', ticketId: link.fromTicketId, summary: 'Enlace hacia ' + link.toProjectId + ':' + link.toTicketId, syncedToServer: true });
    return r;
  } catch { return null; }
}
async function eliminarEnlaceServidor(linkId, pid, tid) {
  if (S.localMode || navigator.onLine === false) return null;
  try {
    const r = await syncApi({ action: 'eliminarEnlaceCruzadoEdt', linkId });
    if (r?.ok) recordOriginEntry(localStorage, offlineUid(), pid, { source: 'servidor', action: 'cross_link_del', ticketId: tid, summary: 'Enlace eliminado en servidor', syncedToServer: true });
    return r;
  } catch { return null; }
}
async function hidratarGrafoServidor() {
  if (S.localMode || navigator.onLine === false) return;
  try {
    const r = await syncApi({ action: 'leerGrafoCruzadoEdt' });
    if (r?.ok && Array.isArray(r.links)) {
      replaceCrossLinks(localStorage, offlineUid(), r.links);
      if (S.view === 'inicio' || S.view === 'proyecto') render({ resetScroll: false });
    }
  } catch {}
}
async function abrirProyectoTicket(pid, tid) {
  await abrirProyecto(pid, false);
  if (S.proj?.project?.id === pid) { S.tid = tid; S.projDetailOpen = true; render({ resetScroll: false }); }
}
function vkProfileSvg(profId) {
  const paths = profId === 'software'
    ? ['M8 9l-3 3 3 3', 'M16 9l3 3-3 3', 'M14 6l-4 12']
    : profId === 'creativo'
      ? ['M4 7h16v10H4z', 'M9 7v10', 'M15 7v10']
      : profId === 'operacion'
        ? ['M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3z']
        : ['M4 6h16', 'M4 12h16', 'M4 18h10'];
  return svgIcon(paths);
}

function buildProjectTile(p, onPick, ctaLabel) {
  const profId = readProjectProfile(localStorage, offlineUid(), p);
  const profCfg = getProfileConfig(profId, lang);
  const isCurrent = S.proj?.project?.id === p.id;
  return el('button', {
    cls: 'btn proj-card vk-proj-tile',
    type: 'button',
    on: { click: () => onPick(p) }
  },
    el('span', { cls: 'vk-proj-tile-top' },
      el('span', { cls: 'vk-proj-ico is-' + profId, 'aria-hidden': 'true' }, vkProfileSvg(profId)),
      el('span', { cls: 'vk-proj-tag' }, profCfg.labelText)
    ),
    el('span', { cls: 'proj-card-name vk-proj-tile-title' }, p.nombre || p.id),
    el('span', { cls: 'vk-proj-tile-foot' },
      el('span', {}, isCurrent ? (lang === 'en' ? 'Active' : 'Activo') : ctaLabel),
      svgIcon(['M9 6l6 6-6 6'])
    )
  );
}

function openProjectPreviewCard(p) {
  const profId = readProjectProfile(localStorage, offlineUid(), p);
  const profCfg = getProfileConfig(profId, lang);
  const statsSlot = el('div', { cls: 'stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Loading project overview...' : 'Cargando resumen del proyecto...')
  );
  let close = null;
  const paintStats = projData => {
    if (!projData || projData.project?.id !== p.id) return;
    const all = (projData.tickets || []).filter(t => !t.archived);
    const depMap = computeDependencyStatus(all);
    const done = all.filter(t => normSt(t.state) === 'aprobado').length;
    const avail = all.filter(t => depMap.get(t.id)?.isAvailable).length;
    const blk = all.filter(t => depMap.get(t.id)?.isDepBlocked || normSt(t.state) === 'bloqueado').length;
    const pct = all.length ? Math.round((done / all.length) * 100) : 0;
    const goalTxt = projData.project?.goal ? readLabel(goalView(projData.project.goal)) : (lang === 'en' ? 'No goal defined yet.' : 'Sin objetivo registrado todavia.');
    statsSlot.replaceChildren(
      el('p', { cls: 'muted', style: 'margin:0' }, goalTxt),
      el('div', { cls: 'vk-row-nowrap' },
        el('span', { cls: 'vk-eyebrow' }, lang === 'en' ? 'Overall progress' : 'Avance general'),
        el('strong', { style: 'font-size:13px' }, pct + '% (' + done + '/' + all.length + ')')
      ),
      el('div', { cls: 'vk-meter' }, el('i', { style: 'width:' + pct + '%' })),
      el('div', { cls: 'vk-stat-grid' },
        el('div', { cls: 'vk-stat-box' }, el('strong', {}, String(done)), el('small', {}, lang === 'en' ? 'Approved' : 'Aprobadas')),
        el('div', { cls: 'vk-stat-box' }, el('strong', {}, String(avail)), el('small', {}, lang === 'en' ? 'Ready' : 'Disponibles')),
        el('div', { cls: 'vk-stat-box' }, el('strong', {}, String(blk)), el('small', {}, lang === 'en' ? 'Blocked' : 'Bloqueadas'))
      )
    );
  };

  const body = el('div', { cls: 'stack' },
    el('div', { cls: 'vk-row-nowrap' },
      el('span', { cls: 'vk-row-tight' },
        el('span', { cls: 'vk-proj-ico is-' + profId, 'aria-hidden': 'true' }, vkProfileSvg(profId)),
        el('span', { cls: 'vk-proj-tag' }, profCfg.labelText)
      ),
      el('span', { cls: 'vk-pill info' }, p.id.slice(0, 12))
    ),
    statsSlot,
    el('div', { cls: 'vk-btn-grid' },
      el('button', { cls: 'btn ghost', type: 'button', on: { click: () => close?.() } }, lang === 'en' ? 'Close' : 'Cerrar'),
      el('button', { cls: 'btn primary', type: 'button', on: { click: async () => { close?.(); await abrirProyecto(p.id, true); } } }, lang === 'en' ? 'Open in Tasks' : 'Abrir en Tareas')
    )
  );
  close = openModal(p.nombre || p.id, body);
  if (S.proj?.project?.id === p.id) {
    paintStats(S.proj);
  } else {
    Promise.resolve(abrirProyecto(p.id, false)).then(() => paintStats(S.proj)).catch(() => {
      statsSlot.replaceChildren(el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Open in Tasks to load full details.' : 'Pulsa "Abrir en Tareas" para cargar el detalle completo.'));
    });
  }
}

function openQuickProjectSwitcher() {
  let close = null;
  const grid = S.projects.length
    ? el('div', { cls: 'vk-proj-grid' }, ...S.projects.map(p =>
        buildProjectTile(p, async proj => { close?.(); await abrirProyecto(proj.id, true); }, lang === 'en' ? 'Switch' : 'Abrir')
      ))
    : el('p', { cls: 'muted' }, L('home.empty'));
  close = openModal(lang === 'en' ? 'Choose project' : 'Elegir proyecto', el('div', { cls: 'stack' }, grid));
}

function renderInicio(vp) {
  const list = S.projects.length
    ? el('div', { cls: 'vk-proj-grid' }, ...S.projects.map(p =>
        buildProjectTile(p, openProjectPreviewCard, lang === 'en' ? 'Inspect' : 'Resumen')
      ))
    : el('div', { cls: 'card' }, el('p', { cls: 'muted', style: 'margin:0' }, L('home.empty')));
  const platformCard = el('button', { cls: 'plat-map-card', type: 'button', on: { click: () => go('mapa') } },
    el('span', { cls: 'plat-map-ico', 'aria-hidden': 'true' }, svgIcon([
      'M6 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M6 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M6 9v6',
      'M8 7l8 4',
      'M8 17l8-4'
    ])),
    el('span', { cls: 'plat-map-txt' },
      el('strong', {}, L('map.platformTitle')),
      el('small', {}, L('map.platformCardSub'))
    ),
    el('span', { cls: 'plat-map-arrow', 'aria-hidden': 'true' }, svgIcon(['M9 6l6 6-6 6']))
  );
  const inboxCard = renderGlobalInboxCard({ el, lang, uid: offlineUid(), storage: localStorage, onJump: abrirProyectoTicket });
  const nodes = [
    el('div', { cls: 'card stack' },
      el('p', { cls: 'eyebrow' }, lang === 'en' ? 'videKode_ · Workspace' : 'videKode_ · Taller de construccion'),
      el('h1', {}, L('home.ask')),
      el('div', { cls: 'home-actions' },
        el('button', { cls: 'btn primary', type: 'button', on: { click: modalNuevoProyecto } }, L('home.new')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalImportarPlan } }, L('home.import'))
      )
    ),
    inboxCard,
    el('h3', { style: 'margin:12px 4px 8px' }, L('home.projects', { count: S.projects.length })),
    list,
    platformCard
  ].filter(Boolean);
  vp.replaceChildren(...nodes);
}

function renderProyecto(vp) {
  if (!S.proj) {
    vp.classList.remove('is-proj-zero');
    const pickerGrid = S.projects.length
      ? el('div', { cls: 'vk-proj-grid' }, ...S.projects.map(p =>
          buildProjectTile(p, proj => abrirProyecto(proj.id, true), lang === 'en' ? 'Open tasks' : 'Ver tareas')
        ))
      : el('div', { cls: 'card' }, el('p', { cls: 'muted', style: 'margin:0' }, L('home.empty')));
    vp.replaceChildren(
      el('div', { cls: 'card stack' },
        el('p', { cls: 'eyebrow' }, lang === 'en' ? 'Tasks · Project selector' : 'Tareas · Selector de proyecto'),
        el('h2', { style: 'margin:0' }, lang === 'en' ? 'Choose a project to continue' : 'Elige un proyecto aqui mismo'),
        el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Select any project below or create a new one without leaving Tasks.' : 'Selecciona cualquiera de tus proyectos sin salir de la pestana Tareas.'),
        el('div', { cls: 'home-actions' },
          el('button', { cls: 'btn primary', type: 'button', on: { click: modalNuevoProyecto } }, L('home.new')),
          el('button', { cls: 'btn ghost', type: 'button', on: { click: modalImportarPlan } }, L('home.import'))
        )
      ),
      el('h3', { style: 'margin:12px 4px 8px' }, L('home.projects', { count: S.projects.length })),
      pickerGrid
    );
    return;
  }
  vp.classList.add('is-proj-zero');
  const { project, tickets: allTicketsRaw, events } = S.proj;
  const archivedTickets = allTicketsRaw.filter(t => t.archived);
  const tickets = allTicketsRaw.filter(t => !t.archived);
  const depMap = computeDependencyStatus(tickets);
  upsertProjectIndex(localStorage, offlineUid(), S.proj, depMap);
  const activeProfId = readProjectProfile(localStorage, offlineUid(), project);
  const profCfg = getProfileConfig(activeProfId, lang);
  const done = tickets.filter(t => normSt(t.state) === 'aprobado').length;
  const availCount = tickets.filter(t => depMap.get(t.id)?.isAvailable).length;
  const blockedCount = tickets.filter(t => {
    const info = depMap.get(t.id);
    return info?.isDepBlocked || normSt(t.state) === 'bloqueado';
  }).length;
  const pct = tickets.length ? Math.round((done / tickets.length) * 100) : 0;

  const filtered = S.projFilter === 'archived'
    ? archivedTickets
    : tickets.filter(t => {
        const info = depMap.get(t.id);
        if (S.projFilter === 'available') return !!info?.isAvailable;
        if (S.projFilter === 'blocked') return !!(info?.isDepBlocked || normSt(t.state) === 'bloqueado');
        if (S.projFilter === 'approved') return normSt(t.state) === 'aprobado';
        return true;
      });

  const visiblePool = S.projFilter === 'archived' ? archivedTickets : tickets;
  if (!visiblePool.some(t => t.id === S.tid)) S.tid = filtered[0]?.id || visiblePool[0]?.id || null;
  const cur = allTicketsRaw.find(t => t.id === S.tid);
  const curDep = cur ? depMap.get(cur.id) : null;

  const jumpToTicket = id => {
    if (!tickets.some(t => t.id === id)) return;
    S.tid = id;
    S.projDetailOpen = true;
    if (!filtered.some(t => t.id === id)) S.projFilter = 'all';
    render({ resetScroll: false });
  };

  const readinessPill = info => {
    if (!info) return false;
    if (info.isAvailable) return el('span', { cls: 'pill pill-ready' }, L('dep.available'));
    if (info.canPrepareDraft) return el('span', { cls: 'pill pill-prep' }, (lang === 'en' ? 'Prep · Blk (' : 'Preparable · Bloq. (') + info.unmetDeps.length + ')');
    if (info.isDepBlocked) return el('span', { cls: 'pill pill-depblock' }, L('dep.blockedCount', { count: info.unmetDeps.length }));
    return false;
  };

  const openBuzonModal = () => {
    openModal(L('mb.title'), el('div', { cls: 'stack' },
      renderCentroVisual({el,lang,proj:S.proj,online:navigator.onLine!==false,bridgeKeys:S.bridgeKeys||[],katuOn:S.katuOn!==false}),
      renderMailboxCard(S.proj)
    ));
  };

  const openGoalModal = () => {
    if (!project.goal) return;
    openModal(L('task.target'), el('div', { cls: 'stack' }, el('p', { cls: 'prose' }, () => readLabel(goalView(project.goal)))));
  };

  const syncQueue = readOfflineQueue(localStorage, offlineUid(), project.id);
  const lastReceipt = readLastBatchReceipt(localStorage, offlineUid(), project.id);
  const syncSnap = buildSyncSnapshot({
    proj: S.proj,
    source: S.localMode ? 'local_store' : S.syncSource,
    account: S.localMode ? 'Local' : (S.user?.email || S.user?.displayName || 'Local'),
    localUpdatedAt: S.localUpdatedAt,
    remoteUpdatedAt: S.remoteUpdatedAt,
    offlineQueue: syncQueue,
    lastBatchReceipt: lastReceipt,
    pendingRemote: S.pendingRemote,
    syncError: S.syncError
  });
  const syncStatusLbl = {
    sincronizado: lang === 'en' ? 'Synced' : 'Sincronizado',
    remoto_mas_reciente: lang === 'en' ? 'Remote newer' : 'Remoto más reciente',
    sin_importar: lang === 'en' ? 'Not imported' : 'Sin importar',
    pendiente_local: lang === 'en' ? 'Local pending' : 'Pendiente local',
    error_sync: lang === 'en' ? 'Sync error' : 'Error de sincronización'
  }[syncSnap.status] || syncSnap.status;
  const syncSrcLbl = {
    remote: lang === 'en' ? 'Cloud' : 'Nube',
    cache_offline: lang === 'en' ? 'Offline cache' : 'Caché offline',
    local_store: lang === 'en' ? 'Local vault' : 'Bóveda local'
  }[syncSnap.source] || syncSnap.source;
  const openSyncDiagModal = () => {
    const checkIn = el('input', { type: 'text', placeholder: lang === 'en' ? 'Verify IDs (e.g. VET-00, VET-01)' : 'Comprobar IDs (ej. VET-00, VET-01)' });
    const checkOut = el('div', { cls: 'stack' });
    const runCheck = () => {
      const ids = checkIn.value.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
      if (!ids.length) { checkOut.replaceChildren(); return; }
      const res = compareExpectedBatch(S.proj, ids);
      checkOut.replaceChildren(
        el('div', { cls: 'ev-item' },
          el('strong', {}, res.isNotImported
            ? (lang === 'en' ? 'Not imported on this board: ' : 'Sin importar en este tablero: ') + res.missingIds.length + '/' + res.expectedCount
            : (lang === 'en' ? 'All IDs present: ' : 'Todos los IDs presentes: ') + res.presentIds.length + '/' + res.expectedCount),
          res.missingIds.length ? el('small', { cls: 'muted' }, (lang === 'en' ? 'Missing: ' : 'Faltantes: ') + res.missingIds.join(', ')) : false,
          res.presentIds.length ? el('small', { cls: 'muted' }, (lang === 'en' ? 'Present: ' : 'Presentes: ') + res.presentIds.join(', ')) : false
        )
      );
    };
    let closeSyncModal = () => {};
    const remoteBox = (S.pendingRemote && syncSnap.remoteDiff?.hasDiff) ? el('div', { cls: 'card stack' },
      el('strong', {}, lang === 'en' ? 'Remote board is newer' : 'El tablero remoto es más reciente'),
      el('small', { cls: 'muted' }, (lang === 'en' ? 'Local vs Remote: ' : 'Local vs Remoto: ') + syncSnap.remoteDiff.localCount + ' / ' + syncSnap.remoteDiff.remoteCount),
      syncSnap.remoteDiff.onlyRemoteIds.length ? el('small', { cls: 'muted' }, (lang === 'en' ? 'New in remote: ' : 'Nuevas en remoto: ') + syncSnap.remoteDiff.onlyRemoteIds.join(', ')) : false,
      syncSnap.remoteDiff.changedIds.length ? el('small', { cls: 'muted' }, (lang === 'en' ? 'Modified: ' : 'Modificadas: ') + syncSnap.remoteDiff.changedIds.join(', ')) : false,
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => {
        const m = mergeRemotePreservingDrafts({ localProj: S.proj, remoteProj: S.pendingRemote, offlineQueue: syncQueue, applyOps: applyOpsToProject });
        S.proj = m.mergedProject;
        S.pendingRemote = null;
        S.syncSource = 'remote';
        S.localUpdatedAt = new Date().toISOString();
        saveLocalCache('project', m.mergedProject, project.id);
        closeSyncModal();
        render({ resetScroll: false });
        toast(m.conflicts.length
          ? (lang === 'en' ? 'Updated keeping drafts. Review conflicts: ' : 'Actualizado conservando borradores. Revisar conflictos: ') + m.conflicts.join(', ')
          : (lang === 'en' ? 'Updated keeping local drafts' : 'Actualizado conservando borradores locales'));
      } } }, lang === 'en' ? 'Update keeping drafts' : 'Actualizar conservando borradores')
    ) : false;
    const receiptBox = syncSnap.lastBatchReceipt ? el('div', { cls: 'ev-item' },
      el('strong', {}, (lang === 'en' ? 'Last imported batch · ' : 'Último lote importado · ') + fmtSyncTs(syncSnap.lastBatchReceipt.at)),
      el('small', { cls: 'muted' }, 'Op: ' + syncSnap.lastBatchReceipt.operationId.slice(0, 12) + ' · +' + syncSnap.lastBatchReceipt.created + ' / ~' + syncSnap.lastBatchReceipt.updated + ' / =' + syncSnap.lastBatchReceipt.skipped),
      syncSnap.lastBatchReceipt.boardRevisionAfter ? el('small', { cls: 'muted' }, (lang === 'en' ? 'Rev: ' : 'Rev: ') + syncSnap.lastBatchReceipt.boardRevisionBefore + ' → ' + syncSnap.lastBatchReceipt.boardRevisionAfter) : false,
      syncSnap.lastBatchReceipt.ids?.length ? el('small', { cls: 'muted' }, 'IDs: ' + syncSnap.lastBatchReceipt.ids.join(', ')) : false
    ) : el('small', { cls: 'muted' }, lang === 'en' ? 'No batch import receipt recorded on this device.' : 'Sin recibo de lote importado registrado en este dispositivo.');
    closeSyncModal = openModal(lang === 'en' ? 'Board revision & sync' : 'Revisión y sincronización del tablero', el('div', { cls: 'stack' },
      el('div', { cls: 'ev-item' },
        el('strong', {}, syncStatusLbl + ' · ' + syncSnap.revision.label),
        el('small', { cls: 'muted' }, (lang === 'en' ? 'Source: ' : 'Origen: ') + syncSrcLbl + ' · ' + (lang === 'en' ? 'Account: ' : 'Cuenta: ') + syncSnap.account),
        el('small', { cls: 'muted' }, (lang === 'en' ? 'Tasks: ' : 'Tareas: ') + syncSnap.revision.ticketCount + ' (' + syncSnap.revision.approvedCount + ' ' + (lang === 'en' ? 'approved' : 'aprobadas') + ') · ' + (lang === 'en' ? 'Offline queue: ' : 'Cola local: ') + syncSnap.pendingOfflineCount),
        el('small', { cls: 'muted' }, (lang === 'en' ? 'Local update: ' : 'Actualización local: ') + fmtSyncTs(syncSnap.localUpdatedAt)),
        el('small', { cls: 'muted' }, (lang === 'en' ? 'Remote update: ' : 'Actualización remota: ') + fmtSyncTs(syncSnap.remoteUpdatedAt))
      ),
      syncSnap.syncError ? el('div', { cls: 'ev-item' }, el('strong', {}, lang === 'en' ? 'Last sync error' : 'Último fallo de sincronización'), el('small', { cls: 'muted' }, syncSnap.syncError)) : false,
      remoteBox,
      receiptBox,
      el('div', { cls: 'row-gap' }, checkIn, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: runCheck } }, lang === 'en' ? 'Check IDs' : 'Verificar IDs')),
      checkOut,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => { closeSyncModal(); void abrirProyecto(project.id, false); } } }, lang === 'en' ? 'Refresh remote now' : 'Comprobar remoto ahora'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => closeSyncModal() } }, L('common.close'))
      )
    ));
  };

  const offlineCount = readOfflineQueue(localStorage, offlineUid(), project.id).length;
  const projStrip = el('div', { cls: 'card proj-strip gk-proj-strip' + (S.projActionsOpen ? ' is-open' : '') },
    el('button', {
      cls: 'gk-proj-pill', type: 'button', 'aria-expanded': S.projActionsOpen, 'data-sync-status': syncSnap.status,
      on: { click: () => { S.projActionsOpen = !S.projActionsOpen; render({ resetScroll: false }); } }
    },
      el('span', { cls: 'gk-sync-dot', 'data-sync': syncSnap.status }),
      el('span', { cls: 'gk-pill-status' }, syncStatusLbl),
      el('span', { cls: 'gk-pill-sep' }, '·'),
      el('strong', { cls: 'proj-strip-pct' }, done + '/' + tickets.length + ' (' + pct + '%)'),
      el('div', { cls: 'prog-bar gk-mini-bar' }, el('i', { style: 'width:' + pct + '%' })),
      el('span', { cls: 'gk-pill-act' }, (lang === 'en' ? 'Actions ' : 'Acciones ') + (S.projActionsOpen ? '▴' : '▾'))
    ),
    S.projActionsOpen ? el('div', { cls: 'gk-proj-tray' },
      el('button', { cls: 'proj-sync-bar', type: 'button', 'data-sync-status': syncSnap.status, on: { click: openSyncDiagModal } },
        el('span', { cls: 'pill proj-sync-pill', 'data-sync': syncSnap.status }, syncStatusLbl),
        el('span', { cls: 'proj-sync-meta' }, syncSnap.revision.label + ' · ' + syncSrcLbl + ' · ' + syncSnap.account),
        syncSnap.lastBatchReceipt ? el('span', { cls: 'proj-sync-batch' }, 'Lote +' + syncSnap.lastBatchReceipt.created) : false
      ),
      el('div', { cls: 'h-scroll proj-strip-actions' },
        el('button', { cls: 'btn primary sm', type: 'button', 'data-proj-action': 'mailbox', on: { click: openBuzonModal } }, lang === 'en' ? 'Drive / Mailbox' : 'Drive / Buzón'),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'export', on: { click: exportarProyectoActual } }, L('batch.export')),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'import', on: { click: modalImportarLote } }, L('batch.open')),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'profile', on: { click: () => openProfileModal({ el, openModal, toast, lang, project, currentProfile: activeProfId, uid: offlineUid(), storage: localStorage, onSaveServer: pid => persistirPerfilServidor(project.id, pid), onChanged: () => render({ resetScroll: false }) }) } }, vkProfileSvg(activeProfId), el('span', { style: 'margin-left:4px' }, profCfg.labelText)), el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'switch-project', on: { click: openQuickProjectSwitcher } }, lang === 'en' ? 'Switch project' : 'Cambiar proyecto'),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'truth-center', on: { click: abrirCentroOffline } }, (lang === 'en' ? 'Truth / Offline' : 'Fuente / Offline') + (offlineCount ? ' (' + offlineCount + ')' : '')),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'offline-delta', on: { click: abrirModalDeltaOffline } }, 'Offline / Delta' + (offlineCount ? ' (' + offlineCount + ')' : '')),
        el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'p2p-sync', on: { click: abrirModalP2p } }, 'P2P / BT'),
        project.goal ? el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'goal', on: { click: openGoalModal } }, L('task.target')) : false
      )
    ) : false
  );

  const treeAll = buildModuleTree(filtered, depMap);
  const modList = [];
  const walkMods = nodes => { for (const n of nodes) { modList.push(n); if (n.children?.length) walkMods(n.children); } };
  walkMods(treeAll);
  if (S.projMod && !modList.some(m => m.path === S.projMod)) S.projMod = '';

  const modSelect = el('select', {
    cls: 'gk-mod-select', 'aria-label': lang === 'en' ? 'Phase or module' : 'Fase o módulo',
    on: { change: e => { S.projMod = e.target.value; render({ resetScroll: false }); } }
  },
    el('option', { value: '', selected: !S.projMod }, (lang === 'en' ? 'All phases' : 'Todas las fases') + ' (' + filtered.length + ')'),
    ...modList.map(m => el('option', { value: m.path, selected: S.projMod === m.path }, m.name + ' (' + m.stats.approved + '/' + m.stats.total + ')'))
  );

  const qNorm = String(S.projSearch || '').trim().toLowerCase();
  const getVisibleTickets = () => {
    const q = String(S.projSearch || '').trim().toLowerCase();
    return filtered.filter(t => {
      if (S.projMod) {
        const mp = parseModulePath(t.mission).join(' / ');
        if (!(mp === S.projMod || mp.startsWith(S.projMod + ' / '))) return false;
      }
      if (!q) return true;
      return (t.id + ' ' + taskTitle(t) + ' ' + (t.mission || '')).toLowerCase().includes(q);
    });
  };

  const searchBtn = el('button', {
    cls: 'chip gk-search-btn', type: 'button', 'aria-pressed': S.projSearchOpen || !!qNorm,
    'aria-label': lang === 'en' ? 'Search tasks' : 'Buscar tareas',
    on: { click: () => { S.projSearchOpen = !S.projSearchOpen; if (!S.projSearchOpen) S.projSearch = ''; render({ resetScroll: false }); } }
  }, qNorm ? '✕' : '⌕');

  const controlsBar = el('div', { cls: 'gk-ctrl-wrap' },
    el('div', { cls: 'h-scroll proj-ctrl' },
      el('div', { cls: 'seg zt-seg-inline gk-view-seg' },
        el('button', { type: 'button', 'aria-pressed': S.projView === 'tree', on: { click: () => { S.projView = 'tree'; render({ resetScroll: false }); } } }, lang === 'en' ? 'List' : 'Lista'),
        el('button', { type: 'button', 'aria-pressed': S.projView === 'rail', on: { click: () => { S.projView = 'rail'; render({ resetScroll: false }); } } }, L('mod.viewRail')),
        el('button', { type: 'button', 'aria-pressed': S.projView === 'map', on: { click: () => { S.projView = 'map'; render({ resetScroll: false }); } } }, L('map.viewMap'))
      ),
      searchBtn,
      modList.length ? modSelect : false,
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'all', on: { click: () => { S.projFilter = 'all'; render({ resetScroll: false }); } } }, L('mod.filterAll', { count: tickets.length })),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'available', on: { click: () => { S.projFilter = 'available'; render({ resetScroll: false }); } } }, L('mod.filterAvail', { count: availCount })),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'blocked', on: { click: () => { S.projFilter = 'blocked'; render({ resetScroll: false }); } } }, L('mod.filterBlocked', { count: blockedCount })),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'approved', on: { click: () => { S.projFilter = 'approved'; render({ resetScroll: false }); } } }, L('mod.filterDone', { count: done })),
      archivedTickets.length ? el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'archived', on: { click: () => { S.projFilter = 'archived'; render({ resetScroll: false }); } } }, (lang === 'en' ? 'Archived' : 'Archivados') + ' (' + archivedTickets.length + ')') : false
    ),
    (S.projSearchOpen || qNorm) ? el('div', { cls: 'gk-search-row' },
      el('input', {
        cls: 'gk-search-in', type: 'search', value: S.projSearch || '',
        placeholder: lang === 'en' ? 'Filter by title, ID or phase…' : 'Filtrar por título, ID o fase…',
        on: { input: e => { S.projSearch = e.target.value; navSlot.replaceChildren(buildNavContent()); } }
      })
    ) : false
  );

  const buildList = list => el('div', { cls: 'gk-ticket-list' }, ...(list.length ? list.map(t => {
    const info = depMap.get(t.id);
    const st = normSt(t.state);
    return el('button', {
      cls: 'gk-tcard', type: 'button', 'data-s': st, 'aria-pressed': t.id === S.tid,
      on: { click: () => { S.tid = t.id; S.projDetailOpen = true; render({ resetScroll: false }); } }
    },
      el('div', { cls: 'gk-tcard-title' }, taskTitle(t)),
      el('div', { cls: 'gk-tcard-meta' },
        el('span', { cls: 'gk-tcard-id' }, t.id),
        el('span', { cls: 'pill', 'data-s': st }, EST[st] || t.state),
        readinessPill(info),
        el('span', { cls: 'gk-tcard-phase' }, parseModulePath(t.mission).at(-1))
      )
    );
  }) : [el('div', { cls: 'card gk-empty-list' }, el('p', { cls: 'muted', style: 'margin:0' }, tickets.length ? L('mod.emptyFilter') : L('task.empty')))]));

  const buildRail = list => el('div', { cls: 'rail zt-rail' }, ...(list.length ? list.map(t => {
    const info = depMap.get(t.id);
    return el('button', { cls: 't-card', type: 'button', 'aria-pressed': t.id === S.tid, on: { click: () => { S.tid = t.id; S.projDetailOpen = true; render({ resetScroll: false }); } } },
      el('div', { cls: 'row-between' }, el('span', { cls: 't-id' }, t.id), el('span', { cls: 'pill', 'data-s': normSt(t.state) }, EST[normSt(t.state)] || t.state)),
      el('span', { cls: 't-title' }, taskTitle(t)),
      el('div', { cls: 'row-gap zt-card-meta' }, readinessPill(info), el('small', { cls: 'muted' }, parseModulePath(t.mission).at(-1)))
    );
  }) : [el('p', { cls: 'muted', style: 'margin:4px 0' }, tickets.length ? L('mod.emptyFilter') : L('task.empty'))]));

  const buildNavContent = () => {
    const list = getVisibleTickets();
    if (S.projView === 'tree') return buildList(list);
    if (S.projView === 'map') {
      return el('div', { cls: 'zt-map-wrap' }, renderProjectMap({
        el, L, project, tickets: list, allTickets: tickets, depMap,
        mode: S.mapMode, selectedId: S.tid, page: S.mapPage, search: S.mapSearch,
        onMode: m => { S.mapMode = m; try { localStorage.setItem('edt_map_mode', m); } catch {} render(); },
        onPage: p => { S.mapPage = p; render(); },
        onSearch: q => { S.mapSearch = q; S.mapPage = 1; render(); },
        onSelect: id => { S.tid = id; S.projDetailOpen = true; render({ resetScroll: false }); }
      }));
    }
    return buildRail(list);
  };
  const navSlot = el('div', { cls: 'gk-nav-slot' }, buildNavContent());

  let stageNode = el('div', { cls: 'card zt-empty' }, el('p', { cls: 'muted', style: 'margin:0' }, tickets.length ? L('mod.emptyFilter') : L('task.empty')));
  if (cur) {
    const openFullTicket = () => {
      const evsAll = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      openModal(cur.id + ' · ' + taskTitle(cur), el('div', { cls: 'stack' },
        el('h3', {}, L('task.target')),
        el('p', { cls: 'prose' }, goalView(cur.goal) || L('task.noGoal')),
        cur.criteria?.length ? el('div', { cls: 'stack' }, el('h3', {}, L('task.requirements')), ...cur.criteria.map((c, i) => el('div', { cls: 'ev-item' }, ((cur.checks || [])[i] ? '✓ ' : '• ') + c))) : false,
        cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.proof')), el('div', { cls: 'prose' }, cur.proof)) : false,
        cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.notes')), el('div', { cls: 'prose' }, cur.notes)) : false,
        evsAll.length ? el('div', { cls: 'stack' }, el('h3', {}, L('task.log')), ...evsAll.slice(0, 15).map(e => el('div', { cls: 'ev-item' }, el('small', {}, (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')), e.event))) : false
      ));
    };

    const seg = el('div', { cls: 'seg zt-face-seg' }, ...[['obj', L('task.overview')], ['elem', profCfg.assetsText], ['bit', L('task.log')]].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': S.face === k, on: { click: () => { S.face = k; render(); } } }, l)
    ));

    const panes = [];
    if (S.face === 'obj') {
      const stChips = el('div', { cls: 'h-scroll zt-chips-row' }, ...Object.entries(EST).map(([k, l]) =>
        el('button', { cls: 'chip', type: 'button', 'aria-pressed': normSt(cur.state) === k, on: { click: () => k !== normSt(cur.state) && guardarTicket(cur.id, { state: k }, L('task.statusChanged', { state: l })) } }, l)
      ));
      const cks = (cur.criteria || []).map((txt, i) => {
        const cb = el('input', { type: 'checkbox', checked: !!(cur.checks || [])[i], on: { change: () => {
          const next = (cur.criteria || []).map((_, idx) => idx === i ? cb.checked : !!(cur.checks || [])[idx]);
          guardarTicket(cur.id, { checks: next }, L('task.checked'));
        } } });
        return el('label', { cls: 'check-row zt-check-card' }, cb, el('span', {}, diagnostic(cur) && txt === 'Acordar con el propietario cómo verificar el resultado.' ? L('auto.criteria') : txt));
      });
      const reviewBar = cur.deliveryState === 'recibida' && Number.isSafeInteger(cur.execRev)
        ? el('div', { cls: 'ev-item stack' },
            el('strong', {}, L('review.ready', { suffix: cur.lastDelivery?.artifact?.previewId ? ' · ' + cur.lastDelivery.artifact.previewId : '' })), el('p', { cls: 'edt-hint' }, L('review.warning')),
            el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
                try {
                  const checks = (cur.criteria?.length ? cur.criteria : ['OK']).map(() => true);
                  await agentRun({ op: 'aprobar', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, checks, requestId: crypto.randomUUID() });
                  toast(L('review.approved')); await abrirProyecto(S.proj.project.id, true);
                } catch (e) { toast(issue(e)); }
              } } }, L('review.approve')),
              el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
                const inp = el('textarea', { placeholder: L('review.what') });
                const okBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
                  if (!inp.value.trim()) return toast(L('review.required'));
                  okBtn.disabled = true;
                  try {
                    await agentRun({ op: 'pedirAjustes', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, notes: inp.value.trim(), requestId: crypto.randomUUID() });
                    close(); toast(L('review.requested')); await abrirProyecto(S.proj.project.id, true);
                  } catch (e) { toast(issue(e)); okBtn.disabled = false; }
                } } }, L('review.submit'));
                const close = openModal(L('review.title', { id: cur.id }), el('div', { cls: 'stack' }, inp, el('div', { cls: 'row-gap' }, micButton(inp)), okBtn));
              } } }, L('review.edit'))
            )
          )
        : false;

      const depBanner = curDep?.isDepBlocked
        ? el('div', { cls: 'dep-banner is-blocked' },
            el('strong', {}, L('dep.blockedMsg', { ids: curDep.unmetDeps.join(', ') })),
            el('div', { cls: 'h-scroll zt-chips-row' }, ...curDep.unmetDeps.map(d =>
              el('button', { cls: 'chip', type: 'button', on: { click: () => jumpToTicket(d) } },
                curDep.missingDeps.includes(d) ? () => d + ' (' + L('dep.missingTag')() + ')' : d
              )
            ))
          )
        : curDep?.isAvailable
          ? el('div', { cls: 'dep-banner is-ready' }, el('strong', {}, L('dep.readyMsg')))
          : false;

      const prepNotice = curDep?.canPrepareDraft
        ? el('div', { cls: 'dep-banner is-prep' },
            el('strong', {}, lang === 'en' ? 'Can prepare draft · Blocked by dependency' : 'Se puede preparar · Bloqueada por dependencia'),
            el('small', { cls: 'muted' }, lang === 'en' ? 'Marked executable today in metadata, but graph prerequisites must be approved first.' : 'Marcada ejecutable hoy en metadatos, pero el grafo exige aprobar primero sus requisitos.'),
            el('div', { cls: 'h-scroll zt-chips-row' }, ...(curDep.blockingDetails || []).map(b =>
              b.missing
                ? el('span', { cls: 'pill pill-depblock' }, (lang === 'en' ? 'Missing: ' : 'Ausente: ') + b.id)
                : el('button', { cls: 'chip', type: 'button', on: { click: () => jumpToTicket(b.id) } }, (lang === 'en' ? 'Prerequisite: ' : 'Requisito: ') + b.id + ' (' + (readLabel(EST[b.state]) || b.state) + ')')
            ))
          )
        : false;
      const orgBox = el('div', { cls: 'ev-item zt-org-box' },
        prepNotice,
        el('div', { cls: 'org-hdr' },
          el('strong', {}, L('mod.current'), ': ' + parseModulePath(cur.mission).join(' / ')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => modalEditarEstructura(cur) } }, L('mod.edit'))
        ),
        curDep?.deps?.length
          ? el('div', { cls: 'h-scroll zt-chips-row' }, ...curDep.deps.map(d => {
              const met = curDep.metDeps.includes(d);
              const miss = curDep.missingDeps.includes(d);
              return el('button', { cls: 'chip', type: 'button', on: { click: () => jumpToTicket(d) } }, (met ? '✓ ' : miss ? '! ' : '• ') + d);
            }))
          : el('small', { cls: 'muted' }, L('dep.none'))
      );

      panes.push(
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.state'), ' · 1/4'), el('small', { cls: 'muted' }, '↔')),
          ...(reviewBar ? [reviewBar] : []),
          ...(depBanner ? [depBanner] : []),
          stChips,
          orgBox
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.target'), ' · 2/4'), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Read all' : 'Ver todo')),
          el('p', { cls: 'prose zt-clamp' }, goalView(cur.goal) || L('task.noGoal'))
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.requirements'), ' · 3/4'), el('small', { cls: 'muted' }, String(cks.length))),
          el('div', { cls: 'h-scroll zt-h-cards' }, ...(cks.length ? cks : [el('p', { cls: 'muted' }, L('task.none'))]))
        ),
        renderMetaCards({ el, lang, ticket: cur, onEdit: modalEditarFicha })
      );
    } else if (S.face === 'elem') {
      const items = [...(cur.files || []), ...(cur.pieces || []), ...(cur.changes || []), ...(cur.receipts || []).map(r => r.title || r)];
      const openPointOnScreen = (link, evidence = null) => {
        const targetRoute = sanitizeInternalRoute(link?.path || evidence?.route || '/');
        if (!targetRoute) return toast('Ruta no permitida para reabrir en pantalla.');
        S.pendingLocate = { ticketId: cur.id, link, evidence, version: S.proj?.versions?.publicada || 'v-edt-vivo-1' };
        S.liveSlot = 'local';
        S.liveUrl = targetRoute;
        S.view = 'vivo';
        render();
      };
      const linkCards = (cur.visualLinks || []).map((vl, idx) => {
        const matchEv = (cur.evidences || []).find(ev => (ev.pieceRef && vl.componentId && ev.pieceRef.includes(vl.componentId)) || (ev.route && vl.path && ev.route === vl.path)) || (cur.evidences || [])[0] || null;
        return el('div', { cls: 'ev-item zt-h-card' },
          el('div', { cls: 'row-between' },
            el('small', {}, 'Punto ' + (idx + 1) + ' · ' + vl.selector),
            el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => openPointOnScreen(vl, matchEv) } }, 'Ver en pantalla')
          ),
          vl.note ? el('div', { cls: 'prose zt-clamp-sm' }, vl.note) : false
        );
      });
      const evCards = (cur.evidences || []).map(ev => {
        const audit = auditEvidenceResources(ev, cur.files || []);
        return el('div', { cls: 'ev-item zt-h-card' },
          el('small', {}, 'Evidencia ' + ev.id + ' · ' + (ev.route || '/')),
          el('div', { cls: 'prose zt-clamp-sm' }, el('strong', {}, 'Observado: '), ev.observed),
          !audit.ok ? el('small', { style: 'color:var(--warn,#f59e0b)' }, audit.message) : false
        );
      });
      const addIn = el('input', { type: 'text', placeholder: L('asset.placeholder') });
      const renderList = () => el('div', { cls: 'zt-elem-box' },
        el('div', { cls: 'row-gap' }, addIn, el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => { if (addIn.value.trim()) guardarTicket(cur.id, { files: [...(cur.files || []), addIn.value.trim()] }, L('asset.added')); } } }, L('asset.add'))),
        el('div', { cls: 'h-scroll zt-h-cards' }, ...(items.length ? items.map(x => el('div', { cls: 'ev-item zt-h-card' }, typeof x === 'string' ? x : (x.title || x.name || ''))) : [el('p', { cls: 'muted' }, L('asset.empty'))]))
      );
      const renderVisual = () => el('div', { cls: 'h-scroll zt-h-cards' },
        ...(linkCards.length || evCards.length ? [...linkCards, ...evCards] : [el('p', { cls: 'muted' }, L('asset.empty'))])
      );
      panes.push(el('section', { cls: 'zt-pane' }, renderTicketReferences({
        el, L,
        ticket: cur,
        projectId: spaceId(),
        uid: S.user?.uid || '',
        refTab: S.refTab,
        onRefTab: t => { S.refTab = t; render(); },
        renderList,
        renderVisual,
        syncApi,
        lienzoStore,
        lienzoEnabled: LIENZO_ENABLED,
        toast
      })));
    } else {
      const txt = el('textarea', { cls: 'zt-txt', rows: '2', placeholder: L('log.placeholder') });
      const evs = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      panes.push(
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('log.comment'), ' · 1/3'), el('small', { cls: 'muted' }, '↔')),
          txt,
          el('div', { cls: 'h-scroll proj-strip-actions' },
            el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { comment: txt.value.trim() }, L('log.saved')) } }, L('log.comment')),
            el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { proof: txt.value.trim(), comment: 'Evidencia registrada' }, L('log.proofSaved')) } }, L('log.saveProof')),
            micButton(txt)
          ),
          renderCambio12hBanner(cur)
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('log.proof'), ' · 2/3'), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Read all' : 'Ver todo')),
          cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.proof')), el('div', { cls: 'prose zt-clamp-sm' }, cur.proof)) : el('p', { cls: 'muted' }, L('task.none')),
          cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.notes')), el('div', { cls: 'prose zt-clamp-sm' }, cur.notes)) : false
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.log'), ' · 3/3'), el('small', { cls: 'muted' }, String(evs.length))),
          el('div', { cls: 'h-scroll zt-h-cards' }, ...(evs.length ? evs.map(e => el('div', { cls: 'ev-item zt-h-card' }, el('small', {}, () => (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')), e.event)) : [el('p', { cls: 'muted' }, L('task.none'))]))
        )
      );
    }

    const persistProjectMutation = async (nextProj, tid, patchForCloud, okMsg) => {
      S.proj = nextProj;
      S.localUpdatedAt = new Date().toISOString();
      if (S.localMode) {
        await localStore.saveProject(nextProj);
        toast(okMsg);
        render({ resetScroll: false });
        return true;
      }
      return guardarTicket(tid, patchForCloud, okMsg);
    };
    const openAgentPkgModal = () => {
      const mb = project?.mailbox || {};
      const pkgRes = buildTicketPackage({
        project: S.proj,
        ticketId: cur.id,
        baseUrl: location.origin + '/edt',
        bridgeConnected: Boolean(mb.enabled || mb.folderId || mb.lastSyncAt),
        bridgeFolder: mb.folderName || ''
      });
      if (!pkgRes.ok) return toast(pkgRes.error);
      const pkgJson = JSON.stringify(pkgRes.pkg, null, 2);
      const propArea = el('textarea', { rows: '5', placeholder: lang === 'en' ? 'Paste EDT-TICKET-PROPOSAL/1 JSON here…' : 'Pega aquí la propuesta JSON (EDT-TICKET-PROPOSAL/1)…', style: 'font-family:monospace;font-size:12px' });
      const pendingProps = (cur.proposals || []).filter(p => p.status === 'pendiente_aprobacion');
      let closePkg = () => {};
      closePkg = openModal((lang === 'en' ? 'Agent package · ' : 'Paquete agente · ') + cur.id, el('div', { cls: 'stack' },
        el('div', { cls: 'ev-item' },
          el('strong', {}, pkgRes.pkg.protocol + ' · r' + pkgRes.pkg.ticket.baseRevision),
          el('small', { cls: 'muted' }, (lang === 'en' ? 'Bridge: ' : 'Puente: ') + pkgRes.pkg.bridge.mode),
          el('small', { cls: 'muted batch-id-list' }, pkgRes.pkg.deepLink)
        ),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(pkgJson); toast(lang === 'en' ? 'Ticket JSON copied' : 'Paquete JSON copiado'); } catch { toast('No se pudo copiar'); } } } }, lang === 'en' ? 'Copy ticket JSON' : 'Copiar JSON ticket'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { await navigator.clipboard.writeText(pkgRes.pkg.deepLink); toast(lang === 'en' ? 'Deep link copied' : 'Enlace profundo copiado'); } catch { toast('No se pudo copiar'); } } } }, lang === 'en' ? 'Copy link' : 'Copiar enlace')
        ),
        pendingProps.length ? el('div', { cls: 'stack' },
          el('h3', {}, (lang === 'en' ? 'Pending proposals' : 'Propuestas por aprobar') + ' (' + pendingProps.length + ')'),
          ...pendingProps.map(pr => el('div', { cls: 'ev-item stack' },
            el('strong', {}, pr.id + ' · ' + pr.author + ' (r' + pr.baseRevision + ')'),
            el('small', {}, pr.summary),
            pr.files?.length ? el('small', { cls: 'muted' }, 'Archivos: ' + pr.files.join(', ')) : false,
            el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
                const r = resolveStagedProposal({ project: S.proj, ticketId: cur.id, proposalId: pr.id, decision: 'aprobar', actor: S.user?.displayName || 'Propietario', isOwner: true });
                if (!r.ok) return toast(r.error);
                closePkg();
                await persistProjectMutation(r.project, cur.id, { proposals: r.ticket.proposals, files: r.ticket.files, proof: r.ticket.proof, notes: r.ticket.notes, comment: 'Propuesta aprobada: ' + pr.id }, 'Propuesta aprobada y aplicada');
              } } }, lang === 'en' ? 'Approve' : 'Aprobar'),
              el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
                const r = resolveStagedProposal({ project: S.proj, ticketId: cur.id, proposalId: pr.id, decision: 'rechazar', actor: S.user?.displayName || 'Propietario', isOwner: true });
                if (!r.ok) return toast(r.error);
                closePkg();
                await persistProjectMutation(r.project, cur.id, { proposals: r.ticket.proposals, comment: 'Propuesta rechazada: ' + pr.id }, 'Propuesta rechazada');
              } } }, lang === 'en' ? 'Reject' : 'Rechazar')
            )
          ))
        ) : false,
        el('h3', {}, lang === 'en' ? 'Import agent proposal (manual JSON)' : 'Recibir propuesta de agente (JSON manual)'),
        propArea,
        el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
          const r = stageTicketProposal({ project: S.proj, proposal: propArea.value, actor: S.user?.displayName || 'agente', authorized: true });
          if (!r.ok) return toast(r.error);
          closePkg();
          if (r.idempotent) return toast('Propuesta ya registrada (idempotente)');
          await persistProjectMutation(r.project, cur.id, { proposals: r.ticket.proposals, comment: 'Propuesta recibida: ' + r.proposal.id }, 'Propuesta adjuntada para revisión');
        } } }, lang === 'en' ? 'Stage proposal for review' : 'Adjuntar propuesta para revisión')
      ));
    };
    const openArchiveModal = () => {
      if (cur.archived) {
        const r = restoreTicketSafe({ project: S.proj, ticketId: cur.id, actor: S.user?.displayName || 'Propietario', isOwner: true });
        if (!r.ok) return toast(r.error);
        S.projFilter = 'all';
        void persistProjectMutation(r.project, cur.id, { archived: false, comment: 'Ticket restaurado desde papelera' }, 'Ticket restaurado');
        return;
      }
      const depsOnMe = findDependentTickets(S.proj.tickets || [], cur.id);
      const reasonIn = el('input', { type: 'text', placeholder: lang === 'en' ? 'Reason (e.g. duplicate or test ticket)' : 'Motivo (ej. ticket de prueba o duplicado)' });
      let allowDeps = false;
      const depChk = el('input', { type: 'checkbox', on: { change: () => { allowDeps = depChk.checked; } } });
      let closeArch = () => {};
      closeArch = openModal((lang === 'en' ? 'Archive ticket · ' : 'Archivar ticket · ') + cur.id, el('div', { cls: 'stack' },
        el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Reversible trash: keeps full history and can be restored anytime.' : 'Papelera reversible: conserva toda la bitácora y se puede restaurar en cualquier momento.'),
        depsOnMe.length ? el('div', { cls: 'ev-item batch-box-warn' },
          el('strong', {}, (lang === 'en' ? 'Active tickets depend on this one: ' : 'Tickets activos dependen de este: ') + depsOnMe.map(d => d.id).join(', ')),
          el('label', { cls: 'batch-ack-row' }, depChk, el('span', {}, lang === 'en' ? 'Confirm archiving anyway' : 'Confirmo archivar revisando estas dependencias'))
        ) : false,
        reasonIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
            const r = archiveTicketSafe({ project: S.proj, ticketId: cur.id, reason: reasonIn.value, actor: S.user?.displayName || 'Propietario', isOwner: true, confirmed: true, allowWithDependents: allowDeps });
            if (!r.ok) return toast(r.error);
            closeArch();
            await persistProjectMutation(r.project, cur.id, { archived: true, archiveReason: r.ticket.archiveReason, comment: 'Ticket archivado: ' + r.ticket.archiveReason }, 'Ticket archivado (reversible)');
          } } }, lang === 'en' ? 'Confirm archive' : 'Confirmar archivo'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => closeArch() } }, L('common.close'))
        )
      ));
    };
    const pendingPropCount = (cur.proposals || []).filter(p => p.status === 'pendiente_aprobacion').length;
    const crossEval = evaluateCrossTicketLinks(localStorage, offlineUid(), project.id, cur.id);
    const crossCount = crossEval.outgoing.length + crossEval.incoming.length;
    const curSt = normSt(cur.state);
    const nextActionMap = {
      pendiente: { st: 'en_curso', es: 'Iniciar tarea', en: 'Start task' },
      en_curso: { st: 'revision', es: 'Pasar a revisión', en: 'Move to review' },
      revision: { st: 'aprobado', es: 'Aprobar tarea', en: 'Approve task' },
      aprobado: { st: 'en_curso', es: 'Reabrir tarea', en: 'Reopen task' },
      bloqueado: { st: 'en_curso', es: 'Desbloquear y seguir', en: 'Unblock & continue' }
    };
    const nextAct = nextActionMap[curSt] || nextActionMap.pendiente;
    const closeDetail = () => { S.projDetailOpen = false; render({ resetScroll: false }); };

    const sheetCard = el('article', { cls: 'card zt-stage gk-detail-sheet', id: 'edt-active-ticket', on: { click: e => e.stopPropagation() } },
      el('div', { cls: 'gk-sheet-handle' }),
      el('div', { cls: 'gk-sheet-top' },
        el('div', { cls: 'gk-sheet-idrow' },
          el('span', { cls: 'gk-tcard-id' }, cur.id),
          el('span', { cls: 'pill', 'data-s': curSt }, EST[curSt] || cur.state),
          readinessPill(curDep),
          el('button', { cls: 'icon-btn gk-sheet-close', type: 'button', 'aria-label': L('common.close'), on: { click: closeDetail } }, '✕')
        ),
        el('h2', { cls: 'zt-ticket-title gk-sheet-title' }, taskTitle(cur)),
        el('div', { cls: 'h-scroll zt-ticket-pills gk-sheet-acts' },
          el('button', { cls: 'btn ghost sm', type: 'button', 'data-ticket-action': 'cross-links', on: { click: () => openCrossLinksModal({ el, openModal, toast, lang, project, ticket: cur, uid: offlineUid(), storage: localStorage, onAddServer: persistirEnlaceServidor, onRemoveServer: lid => eliminarEnlaceServidor(lid, project.id, cur.id), onJump: abrirProyectoTicket, onUpdated: () => render({ resetScroll: false }) }) } }, (lang === 'en' ? 'Links' : 'Conexiones') + (crossCount ? ' (' + crossCount + ')' : '')),
          el('button', { cls: 'btn ghost sm', type: 'button', 'data-ticket-action': 'agent-pkg', on: { click: openAgentPkgModal } }, (lang === 'en' ? 'Agent / ID' : 'Agente / ID') + (pendingPropCount ? ' (' + pendingPropCount + ')' : '')),
          el('button', { cls: 'btn ghost sm', type: 'button', 'data-ticket-action': 'archive', on: { click: openArchiveModal } }, cur.archived ? (lang === 'en' ? 'Restore' : 'Restaurar') : (lang === 'en' ? 'Archive' : 'Archivar')),
          el('button', { cls: 'btn ghost sm zt-expand-btn', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Expand' : 'Ampliar')
        )
      ),
      seg,
      crossEval.crossBlocked ? el('div', { cls: 'dep-banner is-blocked gk-cross-alert' },
        el('strong', {}, (lang === 'en' ? 'Blocked by another project: ' : 'Bloqueado por otro proyecto: ') + crossEval.unmetCross.map(x => x.target.projectName + ' · ' + x.toTicketId).join(', ')),
        el('div', { cls: 'h-scroll zt-chips-row' }, ...crossEval.unmetCross.map(x =>
          el('button', { cls: 'chip', type: 'button', on: { click: () => abrirProyectoTicket(x.toProjectId, x.toTicketId) } }, '↗ ' + x.target.projectName + ' · ' + x.toTicketId)
        ))
      ) : false,
      el('div', { cls: 'zt-deck gk-sheet-deck' }, ...panes),
      el('div', { cls: 'gk-sheet-foot' },
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: closeDetail } }, L('common.close')),
        el('button', {
          cls: 'btn primary sm gk-sheet-cta', type: 'button',
          on: { click: () => guardarTicket(cur.id, { state: nextAct.st }, L('task.statusChanged', { state: EST[nextAct.st] })) }
        }, lang === 'en' ? nextAct.en : nextAct.es)
      )
    );
    stageNode = el('div', {
      cls: 'gk-detail-backdrop' + (S.projDetailOpen ? ' is-open' : ''),
      on: { click: closeDetail }
    }, sheetCard);
  }

  vp.classList.toggle('is-sheet-open', Boolean(cur && S.projDetailOpen));
  vp.replaceChildren(projStrip, controlsBar, navSlot, stageNode);
}
function appsScriptTemplate(bridgeId) {
  return [
    "const PUENTE_URL = 'https://www.geokatu.com/edt-api/puente/orden';",
    "const BRIDGE_ID = '" + (bridgeId || 'PEGA_TU_BRIDGE_ID') + "';",
    "const CARPETA_RAIZ = 'GEOKATU_Buzon_Gemini';",
      "const CARPETA_RAIZ_ID = ''; // Opcional: ID de carpeta compartida (o propiedad EDT_CARPETA_RAIZ_ID)",
    "",
    "// GK61-7D",
    "function key61_(uid,projectId){",
    "  return 'EDT61_' + sha256Hex_(JSON.stringify([uid,projectId]));",
    "}",
    "function keep61_(data,raw){",
    "  if (!data.deliveryId || !data.uid) return;",
    "  PropertiesService.getScriptProperties().setProperty(key61_(data.uid,data.projectId),sha256Hex_(raw));",
    "}",
    "function mac61_(s,k){",
    "  return Utilities.computeHmacSha256Signature(s,k,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');",
    "}",
    "function query61_(e){",
    "  const fail=()=>jsonOut_({ok:false,error:'RECIBO_NO_CONFIRMADO'});",
    "  try{",
    "    const p=PropertiesService.getScriptProperties();",
    "    const secret=p.getProperty('EDT_PUENTE_SECRET');",
    "    const raw=e.postData.contents;",
    "    if(!secret || secret.length<16 || !raw || raw.length>2048) return fail();",
    "    const q=JSON.parse(raw);",
    "    if(q.action!=='receipt61'||typeof q.uid!=='string'||!q.uid||typeof q.projectId!=='string'||!q.projectId) return fail();",
    "    if(!Number.isSafeInteger(q.at)||Math.abs(Date.now()-q.at)>90000||!/^[a-f0-9]{32}$/.test(q.nonce)) return fail();",
    "    const expected=mac61_('EDT61-Q:'+raw,secret);",
    "    const sig=String(e.parameter.sig||'');",
    "    if(sig.length!==64) return fail();",
    "    let diff=0;",
    "    for(let i=0;i<64;i++) diff|=sig.charCodeAt(i)^expected.charCodeAt(i);",
    "    if(diff) return fail();",
    "    const h=p.getProperty(key61_(q.uid,q.projectId));",
    "    if(!h||!/^[a-f0-9]{64}$/.test(h)) return fail();",
    "    return jsonOut_({ok:true,written:true,projectId:q.projectId,requestHash:h,proof:mac61_('EDT61-R:'+raw+':'+h,secret)});",
    "  }catch(err){return fail();}",
    "}",
    "// FIN GK61-7D",
    "function doPost(e) {",
    "  if(e && e.parameter && e.parameter.receipt61==='1') return query61_(e);",
    "  const raw = e?.postData?.contents || '';",
    "  const sig = String(e?.parameter?.sig || '');",
    "  const secret = (PropertiesService.getScriptProperties().getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret || !sig || hmacHex_(raw, secret) !== sig) return jsonOut_({ ok: false, error: 'FIRMA_INVALIDA' });",
    "  try {",
    "    const data = JSON.parse(raw);",
    "    if (data?.plan?.projectId) {",
    "      const props = PropertiesService.getScriptProperties();",
    "      const salida = getOrCreateFolder_(getRootMailboxFolder_(), 'salida');",
    "      const recibos = getOrCreateFolder_(salida, 'recibos');",
    "      const txt = JSON.stringify(data.plan, null, 2);",
    "      const fname = 'tablero_' + data.plan.projectId + '.json';",
    "      const prevHash = props.getProperty('HASH_' + fname) || '';",
    "      const curIt = salida.getFilesByName(fname);",
    "      const curHash = curIt.hasNext() ? sha256Hex_(curIt.next().getBlob().getDataAsString('UTF-8')) : '';",
    "      if (curHash && prevHash && curHash !== prevHash) {",
    "        upsertJson_(recibos, 'conflicto_dopost_' + fname, JSON.stringify({ conflict: true, source: 'doPost', file: fname, at: new Date().toISOString() }, null, 2));",
    "        return jsonOut_({ ok: false, error: 'CONFLICTO_EDICION_DRIVE', conflict: true, file: fname });",
    "      }",
    "      if (data.action !== 'sync_mailbox' || data.projectId !== data.plan.projectId || data.plan.protocol !== 'EDT/1' || !Array.isArray(data.plan.tickets)) return jsonOut_({ok:false,error:'PLAN_INVALIDO'});",
    "      upsertJson_(salida, fname, txt);",
    "      const check = salida.getFilesByName(fname);",
    "      if (!check.hasNext()) return jsonOut_({ok:false,error:'ARCHIVO_NO_ENCONTRADO'});",
    "      const saved = check.next().getBlob().getDataAsString('UTF-8');",
    "      if (check.hasNext() || sha256Hex_(saved) !== sha256Hex_(txt)) return jsonOut_({ok:false,error:'ESCRITURA_NO_CONFIRMADA'});",
    "      props.setProperty('HASH_' + fname, sha256Hex_(saved));",
    "      keep61_(data,raw);",
    "      return jsonOut_({ok:true,written:true,projectId:data.projectId,requestHash:sha256Hex_(raw)});",
    "    }",
    "    return jsonOut_({ok:false,error:'PLAN_INVALIDO'});",
    "  } catch (err) { return jsonOut_({ ok: false, error: String(err) }); }",
    "}",
    "",
    "function procesarBuzonEdt() {",
    "  const props = PropertiesService.getScriptProperties();",
    "  const secret = (props.getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret) throw new Error('Falta EDT_PUENTE_SECRET en Propiedades del Script');",
    "  const raiz = getRootMailboxFolder_();",
    "  const entrada = getOrCreateFolder_(raiz, 'entrada');",
    "  const salida = getOrCreateFolder_(raiz, 'salida');",
    "  const recibos = getOrCreateFolder_(salida, 'recibos');",
    "  const procesados = getOrCreateFolder_(raiz, 'procesados');",
    "  const conflicted = {};",
      "  // A) Órdenes explícitas en entrada/",
    "  const inFiles = entrada.getFiles();",
    "  while (inFiles.hasNext()) {",
    "    const f = inFiles.next();",
    "    if (!f.getName().endsWith('.json')) continue;",
    "    // GK-57-C3 · Entrega confirmada",
    "    try {",
    "      const raw = f.getBlob().getDataAsString('UTF-8');",
    "      let request;",
    "      try {",
    "        request = JSON.parse(raw);",
    "      } catch (invalidJson) {",
    "        upsertJson_(recibos, 'rechazo_' + f.getName(), JSON.stringify({ok:false,error:'JSON_INVALIDO',at:new Date().toISOString()}));",
    "        f.moveTo(getOrCreateFolder_(raiz, 'rechazados'));",
    "        continue;",
    "      }",
    "      const meta = {};",
    "      const text = sendSigned_(raw, secret, meta);",
    "      upsertJson_(recibos, f.getName(), text);",
    "      const parsed = JSON.parse(text);",
    "      if (meta.status < 200 || meta.status >= 300 || parsed.ok !== true) {",
    "        const permanent = [400,404,409,422].includes(meta.status) && parsed.ok === false;",
    "        if (permanent) {",
    "          upsertJson_(recibos, 'rechazo_' + f.getName(), JSON.stringify({ok:false,status:meta.status,error:parsed.error || 'ORDEN_RECHAZADA',at:new Date().toISOString()}));",
    "          f.moveTo(getOrCreateFolder_(raiz, 'rechazados'));",
    "        }",
    "        continue;",
    "      }",
    "      if (!request || !request.orderId || parsed.orderId !== request.orderId) {",
    "        throw new Error('RECIBO_NO_CORRESPONDE');",
    "      }",
    "      if (request.op === 'importar_lote' && request.payload?.compact !== true && (!parsed.plan || !Array.isArray(parsed.plan.tickets))) {",
    "        throw new Error('PLAN_NO_CONFIRMADO');",
    "      }",
    "      if (request.projectId && ((parsed.plan?.projectId && parsed.plan.projectId !== request.projectId) || (parsed.board?.project?.id && parsed.board.project.id !== request.projectId))) {",
    "        throw new Error('PROYECTO_NO_CORRESPONDE');",
    "      }",
    "      const full = parsed.plan || (parsed.board?.project?.id ? parsed.board : null);",
    "      const pid = full?.projectId || full?.project?.id || '';",
    "      if (parsed.ok && pid) {",
    "        const fname = 'tablero_' + pid + '.json';",
    "        const outTxt = JSON.stringify(full, null, 2);",
    "        const prevHash = props.getProperty('HASH_' + fname) || '';",
    "        const curIt = salida.getFilesByName(fname);",
    "        const curHash = curIt.hasNext() ? sha256Hex_(curIt.next().getBlob().getDataAsString('UTF-8')) : '';",
    "        if (!curHash || !prevHash || curHash === prevHash) {",
    "          upsertJson_(salida, fname, outTxt);",
    "          props.setProperty('HASH_' + fname, sha256Hex_(outTxt));",
    "        } else {",
    "          conflicted[fname] = true;",
      "          upsertJson_(recibos, 'conflicto_' + fname, JSON.stringify({ conflict: true, file: fname, sourceOrder: f.getName(), at: new Date().toISOString() }, null, 2));",
    "        }",
    "      }",
    "    } catch (err) {",
    "      upsertJson_(recibos, 'error_entrada_' + f.getName(), JSON.stringify({ ok: false, stage: 'entrada', file: f.getName(), error: String(err), at: new Date().toISOString() }, null, 2));",
    "      continue;",
    "    }",
    "    try { f.moveTo(procesados); } catch (mvErr) {",
    "      upsertJson_(recibos, 'error_mover_' + f.getName(), JSON.stringify({ ok: false, stage: 'moveTo', file: f.getName(), error: String(mvErr), at: new Date().toISOString() }, null, 2));",
    "    }",
    "  }",
    "  // B) Ediciones directas de un modelo sobre salida/tablero_<id>.json -> importar_lote",
    "  const outFiles = salida.getFiles();",
    "  while (outFiles.hasNext()) {",
    "    const f = outFiles.next();",
    "    const name = f.getName();",
    "    if (!/^tablero_[A-Za-z0-9_-]+\.json$/.test(name)) continue;",
      "    if (conflicted[name]) continue;",
    "    const txt = f.getBlob().getDataAsString('UTF-8');",
    "    const hash = sha256Hex_(txt);",
    "    if (props.getProperty('HASH_' + name) === hash) continue;",
    "    try {",
    "      const doc = JSON.parse(txt);",
    "      const pid = doc.projectId || doc.project?.id || name.slice(8, -5);",
    "      const tickets = Array.isArray(doc.tickets) ? doc.tickets : (Array.isArray(doc.plan?.tickets) ? doc.plan.tickets : null);",
    "      if (!pid || !tickets || !tickets.length) continue;",
    "      const who = String(doc.editedBy || doc.author || '').trim() || 'DriveSync'; const editedAt = f.getLastUpdated().toISOString(); const order = JSON.stringify({ protocol: 'EDT-BRIDGE/1', orderId: Utilities.getUuid(), projectId: pid, op: 'importar_lote', payload: { tickets, onDuplicate: 'update', author: who, editedAt } });",
    "      const resTxt = sendSigned_(order, secret);",
    "      upsertJson_(recibos, 'sync_' + name, resTxt);",
    "      const parsed = JSON.parse(resTxt);",
    "      if (parsed.ok) {",
    "        const afterHash = sha256Hex_(f.getBlob().getDataAsString('UTF-8'));",
    "        if (afterHash === hash) {",
    "          if (parsed.plan?.projectId) {",
    "            const outTxt = JSON.stringify(parsed.plan, null, 2);",
    "            f.setContent(outTxt);",
    "            props.setProperty('HASH_' + name, sha256Hex_(outTxt));",
    "          } else {",
    "            props.setProperty('HASH_' + name, hash);",
    "          }",
    "        } else {",
    "          upsertJson_(recibos, 'conflicto_sync_' + name, JSON.stringify({ conflict: true, file: name, at: new Date().toISOString() }, null, 2));",
    "        }",
    "      }",
    "    } catch (err) {",
    "      upsertJson_(recibos, 'error_sync_' + name, JSON.stringify({ ok: false, stage: 'salida', file: name, error: String(err), at: new Date().toISOString() }, null, 2));",
    "    }",
    "  }",
    "}",
    "",
    "function sendSigned_(rawBody, secret, meta) {",
    "  const ts = String(Date.now());",
    "  const nonce = Utilities.getUuid();",
    "  const sig = hmacHex_(ts + '.' + nonce + '.' + rawBody, secret);",
    "  const response = UrlFetchApp.fetch(PUENTE_URL, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'X-Edt-Ts': ts, 'X-Edt-Nonce': nonce, 'X-Edt-Sig': sig, 'X-Edt-Bridge-Id': BRIDGE_ID }, payload: rawBody });",
    "  if (meta) meta.status = response.getResponseCode();",
    "  return response.getContentText();",
    "}",
    "function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }",
    "function hmacHex_(msg, secret) { return Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8).map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }",
    "function sha256Hex_(msg) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, msg, Utilities.Charset.UTF_8).map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }",
    "function getRootMailboxFolder_() { const id = (PropertiesService.getScriptProperties().getProperty('EDT_CARPETA_RAIZ_ID') || CARPETA_RAIZ_ID || '').trim(); return id ? DriveApp.getFolderById(id) : getOrCreateFolder_(DriveApp.getRootFolder(), CARPETA_RAIZ); }",
      "function getOrCreateFolder_(p, n) { const it = p.getFoldersByName(n); return it.hasNext() ? it.next() : p.createFolder(n); }",
    "function upsertJson_(f, n, c) { const it = f.getFilesByName(n); if (it.hasNext()) it.next().setContent(c); else f.createFile(n, c, MimeType.PLAIN_TEXT); }"
  ].join('\n');
}

function renderPuenteDriveCard() {
  const refreshKeys = async () => {
    S.bridgeLoading = true;
    S.bridgeError = '';
    render();
    try {
      S.bridgeLoaded = true;
      S.bridgeKeys = (await bridgeKeys({ op: 'listar' })).llaves || [];
      S.bridgeLoading = false;
      render();
    } catch (e) {
      S.bridgeLoading = false;
      S.bridgeError = issue(e);
      toast(S.bridgeError);
      render();
    }
  };
  if (!S.localMode && !S.bridgeLoaded) { S.bridgeLoaded = true; void refreshKeys(); }

  const copyTxt = (txt, msg) => navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => toast(L('clipboard.error')));
  const lblIn = el('input', { type: 'text', placeholder: L('drive.name') });
  const crearLlave = async () => {
    try {
      const r = await bridgeKeys({ op: 'crear', label: lblIn.value.trim() || L('drive.default')() });
      S.lastBridge = { bridgeId: r.bridgeId, secret: r.secret, label: r.label };
      S.bridgeFormOpen = false;
      lblIn.value = '';
      toast(L('drive.created'));
      await refreshKeys();
    } catch (e) { toast(issue(e)); }
  };

  const openConnMenu = (k, openerBtn) => {
    const connName = k.label || L('drive.connection')();
    let close = () => {};
    const confirmBox = el('div', { cls: 'ev-item stack', hidden: true });
    const doRevoke = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
      doRevoke.disabled = true;
      try {
        await bridgeKeys({ op: 'revocar', bridgeId: k.bridgeId });
        close();
        toast(L('drive.revokedToast'));
        await refreshKeys();
      } catch (e) { toast(issue(e)); doRevoke.disabled = false; }
    } } }, L('drive.confirmRevokeBtn'));
    const cancelRevoke = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { confirmBox.hidden = true; revokeBtn.hidden = false; revokeBtn.focus(); } } }, L('drive.cancel'));
    confirmBox.append(
      el('p', { style: 'margin:0' }, L('drive.confirmRevoke', { name: connName })),
      el('div', { cls: 'row-gap' }, doRevoke, cancelRevoke)
    );
    const revokeBtn = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => {
      revokeBtn.hidden = true;
      confirmBox.hidden = false;
      doRevoke.focus();
    } } }, L('drive.revoke'));
    const body = el('div', { cls: 'stack' },
      el('div', { cls: 'row-between' },
        el('strong', {}, connName),
        el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('drive.active'))
      ),
      el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { copyTxt(appsScriptTemplate(k.bridgeId), L('drive.scriptCopied')); close(); } } }, L('drive.script')),
      revokeBtn,
      confirmBox
    );
    close = openModal(connName, body, { opener: openerBtn });
  };

  const nb = S.lastBridge;
  const activeKeys = (S.bridgeKeys || []).filter(k => k.active);
  const revokedKeys = (S.bridgeKeys || []).filter(k => !k.active);

  const listState = S.bridgeLoading
    ? el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('drive.loading')))
    : S.bridgeError
      ? el('div', { cls: 'ev-item stack' },
          el('small', { cls: 'status-msg' }, L('drive.errorLoad')),
          el('small', { cls: 'muted' }, S.bridgeError)
        )
      : activeKeys.length
        ? el('div', { cls: 'stack' }, ...activeKeys.map(k => {
            const connName = k.label || L('drive.connection')();
            const menuBtn = el('button', {
              cls: 'icon-btn drive-menu-btn',
              type: 'button',
              'aria-haspopup': 'dialog',
              'aria-label': L('drive.menuAria', { name: connName }),
              on: { click: () => openConnMenu(k, menuBtn) }
            }, svgIcon(['M12 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M12 21a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z']));
            return el('div', { cls: 'ev-item drive-conn-row' },
              el('div', { cls: 'drive-conn-info' },
                el('strong', { cls: 'drive-conn-name' }, connName),
                el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('drive.active'))
              ),
              menuBtn
            );
          }))
        : el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('drive.empty')));

  const newForm = S.bridgeFormOpen
    ? el('div', { cls: 'ev-item stack drive-new-form' },
        lblIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary', type: 'button', on: { click: crearLlave } }, L('drive.generate')),
          el('button', { cls: 'btn ghost', type: 'button', on: { click: () => { S.bridgeFormOpen = false; render(); } } }, L('drive.cancel'))
        )
      )
    : false;

  return el('div', { cls: 'card stack' },
    el('h2', {}, L('drive.title')),
    el('p', { cls: 'muted', style: 'margin:0' }, L('drive.help')),
    listState,
    nb ? el('div', { cls: 'ev-item stack' },
      el('small', { cls: 'muted' }, L('drive.warning')),
      el('div', { cls: 'code-box', style: 'font-size:12px;word-break:break-all' }, L('drive.credentials', { id: nb.bridgeId, secret: nb.secret })),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.bridgeId, L('drive.copied')) } }, L('drive.copy')),
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.secret, L('drive.secretCopied')) } }, L('drive.secret')),
        el('button', { cls: 'btn sm primary', type: 'button', on: { click: () => copyTxt(appsScriptTemplate(nb.bridgeId), L('drive.scriptCopied')) } }, L('drive.script'))
      )
    ) : false,
    newForm,
    el('div', { cls: 'stack' },
      !S.bridgeFormOpen ? el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { S.bridgeFormOpen = true; render(); } } }, L('drive.newConn')) : false,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn ghost', type: 'button', on: { click: refreshKeys } }, L('common.refresh')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalCabinaSegura } }, L('vault.open'))
      )
    ),
    revokedKeys.length ? el('details', { cls: 'compact-details' },
      el('summary', {}, L('drive.revokedList', { count: revokedKeys.length })),
      el('div', { cls: 'stack', style: 'margin-top:8px' }, ...revokedKeys.map(k => el('div', { cls: 'ev-item row-between' },
        el('strong', { cls: 'drive-conn-name' }, k.label || L('drive.connection')),
        el('span', { cls: 'pill', 'data-s': 'pendiente' }, L('drive.revoked'))
      )))
    ) : false
  );
}

function renderAgentes(vp) {
  if (S.agentMode === 'owner') S.agentMode = 'invite';
  const sw = el('div', { cls: 'seg four' },
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'invite', on: { click: () => { S.agentMode = 'invite'; render(); } } }, L('team.tabInvite')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'assign', on: { click: () => { S.agentMode = 'assign'; render(); } } }, L('team.tabAssign')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'exec', on: { click: () => { S.agentMode = 'exec'; render(); } } }, L('team.tabTasks')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'drive', on: { click: () => { S.agentMode = 'drive'; render(); } } }, L('team.tabDrive'))
  );
  const box = el('div', { cls: 'stack' });
  if (S.proj) box.append(el('div', { cls: 'card row-between' }, el('span', { cls: 'muted' }, () => (lang === 'en' ? 'Offline Delta & multi-assignee' : 'Paquetes Delta offline y asignación múltiple')), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: abrirModalDeltaOffline } }, 'Offline / Delta')));
  const needProjCard = () => el('div', { cls: 'card stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('team.open')),
    el('div', { cls: 'chips' }, ...S.projects.map(p => el('button', { cls: 'chip', type: 'button', on: { click: () => abrirProyecto(p.id).then(() => go('agentes')) } }, p.nombre)))
  );

  if (S.agentMode === 'invite') {
    if (!S.proj) {
      box.append(needProjCard());
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(issue(e)); } };
      if (!S.localMode && !S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const mailIn = el('input', { type: 'email', placeholder: L('invite.email') });
      const genInv = async () => { try { const em = mailIn.value.trim(); const body = { op: 'crear', projectId: sid, scope: 'ejecutor', provider: 'chatgpt', draftId: crypto.randomUUID(), ...(em ? { targetEmail: em } : {}) }; const r = await agentLink(body); S.lastCode = r.code || ''; mailIn.value = ''; toast(em ? L('invite.bound', { email: em }) : L('invite.temp')); await refreshInv(); } catch (e) { toast(issue(e)); } };
      const allInv = S.invites.filter(i => i.scope === 'ejecutor');
      const liveInv = allInv.filter(i => ['pendiente', 'solicitada', 'aprobada'].includes(i.state));
      const pastInv = allInv.filter(i => !['pendiente', 'solicitada', 'aprobada'].includes(i.state));
      const invItem = i => el('div', { cls: 'ev-item row-between' },
        el('div', {}, el('strong', {}, i.requesterAlias || L('team.person')), el('small', {}, L(Object.hasOwn(dictionary.es, 'invite.' + i.state) ? 'invite.' + i.state : i.state === 'expirada' ? 'invite.vencida' : 'invite.unknown'))),
        el('div', { cls: 'row-gap' },
          i.state === 'solicitada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => agentLink({ op: 'aprobar', scope: 'ejecutor', projectId: sid, id: i.id }).then(() => { toast(L('invite.granted')); refreshInv(); }).catch(e => toast(issue(e))) } }, L('invite.approve')) : false,
          ['pendiente', 'solicitada', 'aprobada'].includes(i.state) ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => agentLink({ op: 'revocar', projectId: sid, id: i.id }).then(() => { toast(L(i.state === 'aprobada' ? 'invite.revoked' : 'invite.cancelled')); refreshInv(); }).catch(e => toast(issue(e))) } }, L(i.state === 'aprobada' ? 'invite.revoke' : 'invite.cancel')) : false
        )
      );
      box.append(el('div', { cls: 'card stack' },
        el('h2', {}, L('invite.title', { name: S.proj.project.name })),
        mailIn,
        el('p', { cls: 'edt-hint' }, L('invite.help')),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: genInv } }, L('invite.create')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, L('invite.requests'))
        ),
        S.lastCode ? el('div', { cls: 'stack' }, el('div', { cls: 'code-box' }, S.lastCode), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => Promise.resolve().then(() => navigator.clipboard.writeText(S.lastCode)).then(() => toast(L('invite.copied'))).catch(() => toast(L('error.copyCode'))) } }, L('invite.copy'))) : false,
        ...liveInv.map(invItem),
        pastInv.length ? el('details', { cls: 'compact-details' },
          el('summary', {}, L('team.historyInv', { count: pastInv.length })),
          el('div', { cls: 'stack', style: 'margin-top:8px' }, ...pastInv.map(invItem))
        ) : false
      ));
    }
  } else if (S.agentMode === 'assign') {
    if (!S.proj) {
      box.append(needProjCard());
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(issue(e)); } };
      if (!S.localMode && !S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const execs = S.invites.filter(i => i.scope === 'ejecutor' && i.state === 'aprobada');
      const freeT = S.proj.tickets.filter(t => normSt(t.state) === 'pendiente' && !t.asignado);
      box.append(el('div', { cls: 'card stack' },
        el('div', { cls: 'row-between' },
          el('h2', { style: 'margin:0' }, L('assign.title')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, L('common.refresh'))
        ),
        el('h3', {}, L('assign.who')),
        execs.length ? el('div', { cls: 'chips' }, ...execs.map(x => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selExec === x.id, on: { click: () => { S.selExec = x.id; render(); } } }, x.requesterAlias || L('team.person')))) : el('p', { cls: 'muted', style: 'margin:0' }, L('assign.empty')),
        el('h3', {}, L('assign.what')),
        freeT.length ? el('div', { cls: 'chips' }, ...freeT.map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selTask === t.id, on: { click: () => { S.selTask = t.id; render(); } } }, () => t.id + ' · ' + readLabel(taskTitle(t)).slice(0, 22)))) : el('p', { cls: 'muted', style: 'margin:0' }, L('assign.none')),
        el('button', { cls: 'btn primary full', type: 'button', disabled: !(S.selExec && S.selTask), on: { click: async () => {
          const tk = freeT.find(t => t.id === S.selTask); if (!tk) return;
          try { await agentRun({ op: 'asignar', spaceId: sid, ticketId: tk.id, generation: S.selExec, baseRev: tk.revision, requestId: crypto.randomUUID() }); toast(L('assign.done')); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
        } } }, L('assign.title'))
      ));
    }
  } else if (S.agentMode === 'exec') {
    const codeIn = el('input', { type: 'text', placeholder: L('access.code') });
    const reqCard = el('div', { cls: 'card stack' },
      el('h2', {}, L('access.join')),
      codeIn,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { if (!codeIn.value.trim()) return; try { await agentLink({ op: 'solicitar', code: codeIn.value.trim(), scope: 'ejecutor' }); codeIn.value = ''; toast(L('access.sent')); } catch (e) { toast(issue(e)); } } } }, L('access.request')),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { S.grants = (await agentLink({ op: 'recibir' })).grants || []; render(); } catch (e) { toast(issue(e)); } } } }, L('access.mine'))
      ),
      ...S.grants.filter(g => g.scope === 'ejecutor').map((g, i) => el('button', { cls: 'chip', type: 'button', on: { click: async () => { try { S.execCtx = await agentLink({ op: 'acceso', id: g.id }); S.execTask = S.execCtx.assigned?.[0]?.id || ''; S.lease = null; render(); } catch (e) { toast(issue(e)); } } } }, L('access.open', { number: i + 1 })))
    );
    if (S.execCtx) {
      const ctx = S.execCtx, notes = el('textarea', { placeholder: L('submit.notes') }), proof = el('textarea', { placeholder: L('submit.proof') });
      const verIn = el('input', { type: 'number', value: '1', min: '1', placeholder: L('submit.version') }), htmlIn = el('textarea', { placeholder: L('submit.html'), style: 'min-height:80px;font-family:monospace;font-size:12px' });
      box.append(el('div', { cls: 'card stack' },
        el('div', { cls: 'row-between' },
          el('h2', { style: 'margin:0' }, ctx.project?.name || L('submit.project')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { S.execCtx = null; render(); } } }, L('nav.back'))
        ),
        el('div', { cls: 'chips' }, ...(ctx.assigned || []).map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.execTask === t.id, on: { click: () => { S.execTask = t.id; render(); } } }, t.id + ' · ', EST[normSt(t.state)] || t.state))),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'reclamar', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); S.lease = { ticketId: S.execTask, execRev: r.execRev }; toast(L('submit.started')); } catch (e) { toast(issue(e)); } } } }, L('submit.start')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'consultarEntrega', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); toast(r.status === 'confirmada' ? L('submit.received') : L('submit.waiting')); } catch (e) { toast(issue(e)); } } } }, L('submit.check'))
        ),
        notes, proof, verIn, htmlIn,
        el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => { if (!S.lease) return toast(L('submit.first')); try { const body = { op: 'entregar', spaceId: ctx.spaceId, ticketId: S.lease.ticketId, generation: ctx.generation, execRev: S.lease.execRev, notes: notes.value, proof: proof.value, requestId: crypto.randomUUID() }; if (htmlIn.value.trim()) body.delivery = await buildDeliveryV2(htmlIn.value, verIn.value); const r = await agentRun(body); S.lease = null; notes.value = proof.value = htmlIn.value = ''; toast(r.previewId ? L('submit.preview', { id: r.previewId }) : L('submit.done')); } catch (e) { toast(issue(e)); } } } }, L('submit.send'))
      ));
    } else {
      box.append(reqCard);
    }
  } else {
    box.append(renderPuenteDriveCard());
  }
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

function modalFaq() {
  const qs = [
    ['faq.q1', 'faq.a1'],
    ['faq.q2', 'faq.a2'],
    ['faq.q3', 'faq.a3'],
    ['faq.q4', 'faq.a4']
  ];
  openModal(L('faq.title'), el('div', { cls: 'stack' }, ...qs.map(([q, a], idx) =>
    el('details', { cls: 'faq-item', ...(idx === 0 ? { open: true } : {}) },
      el('summary', {}, L(q)),
      el('p', {}, L(a))
    )
  )));
}

async function pedirDesbloqueoLocal() {
  const prof = await localStore.getProfile();
  if (!prof?.lock) return true;
  return new Promise(resolve => {
    const statusMsg = el('p', { cls: 'status-msg', style: 'text-align:center;margin:0' },
      prof.lock.kind === 'pattern'
        ? (lang === 'en' ? 'Draw your 3×3 unlock pattern' : 'Dibuja tu patrón 3×3 para desbloquear')
        : (lang === 'en' ? 'Enter your local PIN' : 'Ingresa tu PIN local')
    );
    const onAttempt = async secret => {
      const r = await localStore.verifyLock(secret);
      if (r.ok) { close(); resolve(true); return; }
      pad.reset();
      statusMsg.textContent = r.error === 'BLOQUEADO_TEMPORAL'
        ? (lang === 'en' ? 'Locked for ' + Math.ceil((r.retryAfterMs || 30000) / 1000) + 's' : 'Bloqueado por ' + Math.ceil((r.retryAfterMs || 30000) / 1000) + 's')
        : (lang === 'en' ? 'Wrong code (' + (r.remainingAttempts ?? 0) + ' left)' : 'Clave incorrecta (' + (r.remainingAttempts ?? 0) + ' intentos)');
    };
    const pad = prof.lock.kind === 'pattern'
      ? createPatternPad({ onComplete: seq => { if (seq.length >= 4) void onAttempt(seq); else { pad.reset(); statusMsg.textContent = lang === 'en' ? 'Connect at least 4 dots' : 'Conecta al menos 4 puntos'; } } })
      : createPinPad({ el, lang, minLen: 4, maxLen: 6, onSubmit: pin => void onAttempt(pin) });
    const backBtn = el('button', { cls: 'btn link full', type: 'button', on: { click: () => { close(); resolve(false); } } },
      lang === 'en' ? 'Back to sign in' : 'Volver al inicio'
    );
    const close = openModal(
      lang === 'en' ? 'Local Vault · Unlock' : 'Bóveda local · Desbloquear',
      el('div', { cls: 'stack' }, statusMsg, pad.node, backBtn),
      { dismissible: false }
    );
  });
}

async function modalConfigurarCandado() {
  const prof = await localStore.getProfile();
  let kind = prof?.lock?.kind || 'pin';
  let firstSecret = null;
  let confirmRemove = false;
  const aliasIn = el('input', { type: 'text', value: prof?.alias || 'Usuario Local', placeholder: lang === 'en' ? 'Local profile name' : 'Nombre de perfil local' });
  const hint = el('p', { cls: 'status-msg', style: 'text-align:center;margin:0' }, '');
  const padHost = el('div', { cls: 'stack' });
  const kindBar = el('div', { cls: 'seg two' });

  const paintKind = () => {
    firstSecret = null;
    kindBar.replaceChildren(
      el('button', { type: 'button', 'aria-pressed': kind === 'pin', on: { click: () => { kind = 'pin'; paintKind(); } } }, 'PIN (4–6)'),
      el('button', { type: 'button', 'aria-pressed': kind === 'pattern', on: { click: () => { kind = 'pattern'; paintKind(); } } }, lang === 'en' ? '3×3 Pattern' : 'Patrón 3×3')
    );
    hint.textContent = kind === 'pattern'
      ? (lang === 'en' ? 'Step 1/2: Draw a 3×3 pattern (min 4 dots)' : 'Paso 1/2: Dibuja tu patrón 3×3 (mín. 4 puntos)')
      : (lang === 'en' ? 'Step 1/2: Enter a 4–6 digit PIN and press OK' : 'Paso 1/2: Escribe tu PIN (4–6 dígitos) y pulsa OK');
    const handleStep = async val => {
      if (!firstSecret) {
        firstSecret = val;
        pad.reset();
        hint.textContent = lang === 'en' ? 'Step 2/2: Confirm to save locally' : 'Paso 2/2: Repítelo para confirmar';
        return;
      }
      const same = Array.isArray(firstSecret) ? firstSecret.join('-') === val.join('-') : firstSecret === val;
      if (!same) {
        firstSecret = null;
        pad.reset();
        hint.textContent = lang === 'en' ? 'Does not match. Try step 1 again.' : 'No coincide. Intenta el paso 1 de nuevo.';
        return;
      }
      await localStore.setLock({ kind, secret: val, alias: aliasIn.value.trim() || 'Usuario Local' });
      close();
      toast(lang === 'en' ? 'Local lock enabled (PBKDF2)' : 'Bloqueo local activado (PBKDF2)');
    };
    const pad = kind === 'pattern'
      ? createPatternPad({ onComplete: seq => { if (seq.length >= 4) void handleStep(seq); else { pad.reset(); hint.textContent = lang === 'en' ? 'Connect at least 4 dots' : 'Conecta al menos 4 puntos'; } } })
      : createPinPad({ el, lang, minLen: 4, maxLen: 6, onSubmit: pin => void handleStep(pin) });
    padHost.replaceChildren(pad.node);
  };

  const removeBtn = prof?.lock ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => {
    if (!confirmRemove) { confirmRemove = true; removeBtn.textContent = lang === 'en' ? 'Tap again to remove lock' : 'Pulsa de nuevo para quitar bloqueo'; return; }
    await localStore.clearLock();
    close();
    toast(lang === 'en' ? 'Local lock removed' : 'Bloqueo local eliminado');
  } } }, lang === 'en' ? 'Remove local lock' : 'Quitar bloqueo local') : false;

  const close = openModal(
    lang === 'en' ? 'Local security (PIN / Pattern)' : 'Seguridad local (PIN / Patrón)',
    el('div', { cls: 'stack' },
      el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Stored only on this device with PBKDF2-SHA256. Works 100% offline.' : 'Se guarda solo en este dispositivo con PBKDF2-SHA256. Funciona 100 % sin internet.'),
      aliasIn,
      kindBar,
      hint,
      padHost,
      removeBtn
    )
  );
  paintKind();
}

function modalCuenta() {
  const setTheme = th => { S.theme = th; try { localStorage.setItem('edt_theme', th); } catch {} document.documentElement.dataset.theme = th; close(); modalCuenta(); };
  const setKatu = on => { S.katuOn = on; try { localStorage.setItem('edt_katu', on ? 'on' : 'off'); } catch {} toast(on ? L('account.katuOn') : L('account.katuOff')); syncKatu(); close(); modalCuenta(); };
  const lockNowBtn = el('button', { cls: 'btn ghost full', type: 'button', hidden: true, on: { click: async () => { close(); const ok = await pedirDesbloqueoLocal(); if (!ok) salirModoLocal(); } } }, lang === 'en' ? 'Lock now' : 'Bloquear ahora');
  void localStore.getProfile().then(p => { if (p?.lock) lockNowBtn.hidden = false; }).catch(() => {});
  const close = openModal(L('account.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'eyebrow', style: 'margin:0' }, S.localMode ? (lang === 'en' ? '100% Offline Sovereign Mode' : 'Modo 100 % Local (Sin internet)') : L('account.active')),
    el('strong', {}, S.user?.email || L('account.default')),
    el('h3', {}, L('account.theme')),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.theme === 'dark', on: { click: () => setTheme('dark') } }, L('account.dark')),
      el('button', { type: 'button', 'aria-pressed': S.theme === 'light', on: { click: () => setTheme('light') } }, L('account.light'))
    ),
    el('h3', {}, L('account.katu')),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.katuOn, on: { click: () => setKatu(true) } }, L('account.on')),
      el('button', { type: 'button', 'aria-pressed': !S.katuOn, on: { click: () => setKatu(false) } }, L('account.off'))
    ),
    el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { close(); void modalConfigurarCandado(); } } }, lang === 'en' ? 'Local lock (PIN / 3×3 Pattern)' : 'Seguridad local (PIN / Patrón 3×3)'),
    lockNowBtn,
    el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { close(); modalFaq(); } } }, L('account.faq')),
    (!S.localMode && !S.user?.emailVerified ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => { try { await resendVerification(); toast(L('account.resent')); } catch (e) { toast(issue(e)); } } } }, L('account.resend')) : false),
    el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { close(); if (S.localMode) salirModoLocal(); else logout(); } } }, S.localMode ? (lang === 'en' ? 'Exit local mode / Sign in' : 'Salir de modo local / Ir a nube') : L('account.logout'))
  ));
}

function modalHistorial() {
  if (!S.proj) return toast(L('history.open'));
  let tab = 'evs';
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const sw = el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': tab === 'evs', on: { click: () => { tab = 'evs'; paint(); } } }, L('history.activity',{count:(S.proj.events||[]).length})),
      el('button', { type: 'button', 'aria-pressed': tab === 'done', on: { click: () => { tab = 'done'; paint(); } } }, L('history.done',{count:S.proj.tickets.filter(t=>t.state==='aprobado').length}))
    );
    const list = tab === 'evs'
      ? (S.proj.events || []).slice(0, 60).map(e => el('div', { cls: 'ev-item' },
          el('small', {}, ()=>(e.ticketId || e.ticket || L('common.project')()) + ' · ' + (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')),
          e.event))
      : S.proj.tickets.filter(t => normSt(t.state) === 'aprobado').map(t => el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => { S.tid = t.id; S.view = 'proyecto'; close(); render(); } } },
          el('strong', {}, ()=>t.id+' · '+readLabel(taskTitle(t))), el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('state.approved'))));
    box.replaceChildren(sw, ...(list.length ? list : [el('p', { cls: 'muted' }, L('history.empty'))]));
  };
  paint();
  const close = openModal(L('history.title',{name:S.proj.project.name}), box);
}

function modalInspectorElemento(info) {
  const tickets = S.proj?.tickets || [];
  const compId = (info.componentId || '').trim();
  const compHist = compId ? (S.proj?.componentHistory?.[compId] || []) : [];
  const matched = findLinkedTickets(tickets, info);
  const exactIds = new Set(matched.exact.map(t => t.id));
  const related = matched.all;
  const list = related.length ? related : tickets.slice(0, 6);
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const refText = S.refs.length ? L('inspect.links',{ids:S.refs.join(', ')}) : L('inspect.empty');
    box.replaceChildren(
      el('div', { cls: 'ev-item' },
        el('small', {}, compId ? L('inspect.component',{id:compId,path:info.path}) : L('inspect.element',{path:info.path})),
        el('strong', {}, info.selector),
        info.label ? el('div', { cls: 'muted' }, info.label) : false,
        info.contextoApp ? el('small', { cls: 'muted' }, 'Contexto: ' + Object.entries(info.contextoApp).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + v).join(' · ')) : false
      ),
      S.reanchorTarget ? el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
        const rt = S.reanchorTarget;
        const targetTk = (S.proj?.tickets || []).find(t => t.id === rt.ticketId);
        if (!targetTk) { S.reanchorTarget = null; close(); return; }
        const newLink = normalizeVisualLink({
          selector: info.selector || '', path: info.path || S.liveUrl || '/', view: S.view || '',
          componentId: compId, label: info.label || '', frameChain: Array.isArray(info.frameChain) ? info.frameChain : [],
          version: S.proj?.versions?.publicada || 'v-edt-vivo-1', ...(info.anchor ? { anchor: info.anchor } : {})
        });
        const baseLinks = Array.isArray(targetTk.visualLinks) ? targetTk.visualLinks : [];
        const nextLinks = rt.originalId && baseLinks.some(x => x.id === rt.originalId)
          ? appendCorrectedReference(baseLinks, { originalId: rt.originalId, newLink, reason: rt.reason })
          : [...baseLinks, { ...newLink, id: 'pt_' + Date.now().toString(36) }];
        S.reanchorTarget = null;
        close();
        await guardarTicket(targetTk.id, { visualLinks: nextLinks, comment: 'Referencia visual reanclada conservando evidencia original' }, 'Punto reanclado');
      } } }, 'Guardar reanclaje en ' + S.reanchorTarget.ticketId) : false,
      el('p', { cls: 'muted', style: 'margin:0' }, refText),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        close();
        if (!S.proj) return toast(L('inspect.open'));
        const refsLine = S.refs.length ? "\n" + L('inspect.refs')() + ": " + S.refs.join(', ') : '';
        const ctxApp = info.contextoApp && typeof info.contextoApp === 'object' ? info.contextoApp : null;
        const ctxSummary = ctxApp ? Object.entries(ctxApp).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + v).join(' · ') : '';
        const autoMission = [info.path || S.liveUrl, ctxApp?.modulo, ctxApp?.escena || ctxApp?.personaje].filter(Boolean).join(' / ').slice(0, 140) || 'General';
        const pointLink = normalizeVisualLink({
          selector: info.selector || '',
          path: info.path || S.liveUrl || location.pathname,
          view: ctxApp?.modulo || S.view || '',
          componentId: compId,
          label: info.label || '',
          frameChain: Array.isArray(info.frameChain) ? info.frameChain : [],
          region: Boolean(info.region),
          version: S.proj?.versions?.publicada || 'v-edt-vivo-1',
          ...(info.anchor ? { anchor: info.anchor } : {}),
          ...(ctxApp ? { contextoApp: ctxApp } : {}),
          ...(info.regionRect ? { regionRect: info.regionRect } : {})
        });
        modalNuevoTicket({
          title: L('inspect.draft',{target:compId||info.path,label:(info.label||info.selector).slice(0,28)})(),
          mission: autoMission,
          goal: (compId ? "" + L('inspect.id')() + ": " + compId + '\n' : '') + "" + L('inspect.path')() + ": " + info.path + "\n" + L('inspect.selector')() + ": " + info.selector + (info.label ? "\n" + L('inspect.text')() + ": " + info.label : '') + (ctxSummary ? "\nContexto app: " + ctxSummary : '') + refsLine + "\n\n" + L('inspect.change')() + ":",
          refs: [...S.refs],
          visualLinks: pointLink ? [pointLink] : [],
          fromVisor: true,
          clearManualRefs: true
        });
      } } }, L('inspect.new')),
      ...(compHist.length ? [
        el('h3', {}, L('inspect.history',{id:compId})),
        ...compHist.map(h => el('div', { cls: 'ev-item' },
          el('small', {}, ()=>'V' + (h.version || '?') + ' · ' + h.ticketId + ' · ' + (h.actorLabel || L('inspect.agent')()) + ' · ' + (Object.hasOwn(dictionary.es,'action.'+h.action)?L('action.'+h.action)():h.action||'')),
          h.summary || h.selector || h.route || L('inspect.recorded')
        ))
      ] : []),
      el('h3', {}, related.length ? L('inspect.related') : L('inspect.all')),
      ...list.map(t => {
        const isRef = S.refs.includes(t.id);
        const isDirect = exactIds.has(t.id);
        return el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, ()=>t.id+' · '+readLabel(taskTitle(t)).slice(0,36)), el('small', {}, () => (isDirect ? 'Vinculada al punto · ' : '') + (EST[normSt(t.state)] ? EST[normSt(t.state)]() : t.state))),
          el('button', { cls: isRef ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => {
            S.refs = isRef ? S.refs.filter(x => x !== t.id) : [...S.refs, t.id];
            paint();
          } } }, isRef ? L('inspect.remove') : L('inspect.link'))
        );
      })
    );
  };
  paint();
  const close = openModal(L('inspect.title'), box);
}

let liveInspectorCapture = null;
let inspectedFrame = null;
let outlinedElement = null;

function detachLiveInspector() {
  liveInspectorCapture?.stop();
  liveInspectorCapture = null;
  inspectedFrame = null;
  if (outlinedElement) {
    outlinedElement.node.style.outline = outlinedElement.outline;
    outlinedElement = null;
  }
}

function attachLiveInspector(frame) {
  if (!S.editMode || !frame?.isConnected || visualAnnotator.isActive()) {
    detachLiveInspector();
    return;
  }
  if (inspectedFrame === frame) return;
  detachLiveInspector();
  inspectedFrame = frame;
  liveInspectorCapture = captureFrameTargets({
    rootFrame: frame,
    enabled: () => S.editMode,
    onPick(target, frames, region) {
      const node = region ? target : target.closest?.('[data-edt-id]') || target;
      if (outlinedElement) outlinedElement.node.style.outline = outlinedElement.outline;
      outlinedElement = node.style ? { node, outline: node.style.outline } : null;
      if (outlinedElement) node.style.outline = '2px solid #ff6b00';
      const info = describeFrameTarget(target, frames, region);
      let currentPath = S.liveUrl;
      let contextoApp = null;
      try {
        currentPath = node.ownerDocument.location?.pathname || currentPath;
        const win = node.ownerDocument.defaultView || frames[frames.length - 1]?.contentWindow;
        if (typeof win?.GEOKATU_APP_CONTEXT === 'function') contextoApp = win.GEOKATU_APP_CONTEXT();
        else if (win?.PYRORIG_STATE) contextoApp = { ...win.PYRORIG_STATE };
      } catch {}
      modalInspectorElemento({
        ...info, path: currentPath,
        ...(contextoApp ? { contextoApp } : {}),
        selector: [...info.frameChain, info.selector].join(' → '),
        id: node.id || '', cls: typeof node.className === 'string' ? node.className.trim().split(/\s+/)[0] : ''
      });
    }
  });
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
  } catch (e) { toast(issue(e,'error.version')); }
}

const PREVIEW_PRESETS = {
  mobile: [
    { id: 'android', label: '360×740', w: 360, h: 740 },
    { id: 'iphone', label: '390×844', w: 390, h: 844 },
    { id: 'max', label: '430×932', w: 430, h: 932 }
  ],
  desktop: [
    { id: 'hd', label: '1280×720', w: 1280, h: 720 },
    { id: 'laptop', label: '1440×900', w: 1440, h: 900 },
    { id: 'fhd', label: '1920×1080', w: 1920, h: 1080 }
  ]
};

function renderVivo(vp) {
  const vers = S.proj?.versions || {};
  const slots = [['enRevision', L('preview.review')], ['aprobada', L('preview.approved')], ['publicada', L('preview.published')]].filter(([k]) => !!vers[k]);
  if (!S.liveSlot && slots.length) {
    S.liveSlot = slots[0][0];
    void cargarVersionEnVivo(slots[0][0], vers[slots[0][0]]);
  }
  const presets = PREVIEW_PRESETS[S.liveDevice] || PREVIEW_PRESETS.mobile;
  const preset = presets.find(p => p.id === S.livePreset) || presets[0];
  S.livePreset = preset.id;

  const useSandbox = !!S.liveHtml && S.liveSlot !== 'local';
  const frame = useSandbox
    ? el('iframe', { sandbox: 'allow-scripts', srcdoc: buildSandboxedDoc(S.liveHtml, S.liveSession, spaceId(), S.editMode), title: L('preview.sandbox') })
    : el('iframe', { src: S.liveUrl, title: L('preview.title') });
  S.liveFrame = frame;
  const runPendingLocate = () => {
    const req = S.pendingLocate;
    if (!req || useSandbox || !frame.isConnected) return;
    let doc = null;
    try { doc = frame.contentDocument; } catch { doc = null; }
    const res = resolveTargetWithIdentity({
      rootDoc: doc,
      rootFrames: [frame],
      link: req.link || {},
      evidence: req.evidence || null,
      currentVersion: S.proj?.versions?.publicada || 'v-edt-vivo-1'
    });
    S.pendingLocate = null;
    if (res.ok) {
      res.target?.scrollIntoView?.({ block: 'center', inline: 'center' });
      const prevOutline = res.target?.style?.outline || '';
      if (res.target?.style) res.target.style.outline = '3px solid #22c55e';
      setTimeout(() => { if (res.target?.style) res.target.style.outline = prevOutline; }, 5000);
      toast('Punto verificado en pantalla: ' + (req.link?.selector || 'zona'));
      return;
    }
    const reasonMap = {
      ambiguous_selector: 'Selector ambiguo (' + (res.matchCount || 2) + ' coincidencias).',
      element_moved: 'El elemento se movió de lugar respecto al selector original.',
      element_not_found: 'No se encontró el elemento original en la pantalla.',
      version_mismatch: 'La versión cambió (' + (res.expectedVersion || '?') + ' → ' + (res.actualVersion || '?') + ').',
      identity_mismatch: 'El elemento encontrado ya no corresponde a la identidad original.',
      frame_missing: 'Falta el marco anidado original (' + (res.failedAt || '') + ').',
      frame_inaccessible: 'No se pudo acceder al marco anidado.'
    };
    const evOrig = res.originalEvidence;
    const modalBody = el('div', { cls: 'stack' },
      el('p', { cls: 'muted', style: 'margin:0' }, reasonMap[res.reason] || 'La interfaz cambió desde que se registró este punto.'),
      el('div', { cls: 'ev-item stack' },
        el('small', {}, 'Evidencia original conservada (no se modifica el historial)'),
        el('div', { cls: 'prose' }, evOrig?.observed || req.link?.note || req.link?.selector || 'Sin descripción'),
        evOrig?.capture ? el('img', { src: evOrig.capture, alt: 'Evidencia original', style: 'max-width:100%;border-radius:8px;border:1px solid var(--line)' }) : false
      ),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        S.reanchorTarget = { ticketId: req.ticketId, originalId: req.link?.id || '', reason: res.reason || 'selector_obsolete' };
        closeLoc();
        if (!S.editMode) toggleEdit();
        toast('Señala el nuevo punto para guardar una referencia corregida sin borrar la original.');
      } } }, 'Volver a señalar')
    );
    const closeLoc = openModal('Verificación de punto en pantalla', modalBody);
  };
  if (!useSandbox) frame.addEventListener('load', () => { attachLiveInspector(frame); runPendingLocate(); });

  const inspectButtons = [];
  const keepFrameFocus = event => {
    if (document.activeElement === frame) event.preventDefault();
  };
  const refreshInspector = () => {
    screen.classList.toggle('edit-on', S.editMode);
    for (const button of inspectButtons) {
      button.classList.toggle('primary', S.editMode);
      button.classList.toggle('ghost', !S.editMode);
      button.textContent = readLabel(S.editMode ? L('preview.exit') : L('preview.inspect'));
      button.setAttribute('aria-pressed', String(S.editMode));
    }
  };
  const toggleEdit = () => {
    S.editMode = !S.editMode;
    if (useSandbox) frame.contentWindow?.postMessage({ type: 'edt:mode', sessionId: S.liveSession, editMode: S.editMode }, '*');
    else attachLiveInspector(frame);
    refreshInspector();
    toast(S.editMode ? L('preview.picking') : L('preview.browsing'));
  };

  const inspectButton = style => {
    const button = el('button', {
      cls: 'btn ghost sm', type: 'button', ...(style ? { style } : {}),
      on: { pointerdown: keepFrameFocus, click: toggleEdit }
    });
    inspectButtons.push(button);
    return button;
  };
  const setDevice = dev => {
    S.liveDevice = dev;
    S.livePreset = PREVIEW_PRESETS[dev][0].id;
    render();
  };

  const controls = [];
  if (slots.length) {
    const curPreviewId = vers[S.liveSlot] || '';
    controls.push(el('div', { cls: 'chips' },
      ...slots.map(([k, lbl]) => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === k, on: { click: () => cargarVersionEnVivo(k, vers[k]) } }, lbl, ' · ' + vers[k])),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === 'local', on: { click: () => { S.liveSlot = 'local'; render(); } } }, L('preview.local'))
    ));
    controls.push(el('div', { cls: 'row-gap' },
      inspectButton(),
      curPreviewId && S.liveSlot !== 'publicada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
        try { await syncApi({ action: 'publicarVersionEdt', projectId: spaceId(), previewId: curPreviewId }); toast(L('preview.publishedToast', { id: curPreviewId })); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
      } } }, L('preview.publish')) : false,
      vers.anteriorPublicada ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { const r = await syncApi({ action: 'recuperarVersionEdt', projectId: spaceId() }); toast(L('preview.restored', { id: r.publicada })); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
      } } }, L('preview.restore')) : false
    ));
  } else {
    const urlIn = el('input', { type: 'text', value: S.liveUrl, placeholder: L('preview.path') });
    const loadPath = p => { const c = p.startsWith('/') ? p : '/' + p; S.liveUrl = c; urlIn.value = c; frame.src = c; };
    controls.push(
      el('div', { cls: 'live-bar' },
        urlIn,
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadPath(urlIn.value.trim() || '/') } }, L('preview.go')),
        inspectButton()
      ),
      el('div', { cls: 'chips', style: 'margin:0' }, ...['/pos', '/mapatienda', '/inventario', '/pyrorig', '/edt'].map(r => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveUrl === r, on: { click: () => loadPath(r) } }, r)))
    );
  }

  const enterFull = el('button', {
    cls: 'btn ghost sm', type: 'button',
    on: { pointerdown: keepFrameFocus, click: () => setFull(true, enterFull, exitFull) }
  }, L('preview.fullscreen'));

  // Selector Móvil / PC + tamaños + Pantalla completa
  controls.push(el('div', { cls: 'row-between', style: 'flex-wrap:wrap;gap:6px' },
    el('div', { cls: 'row-gap' },
      el('button', { cls: S.liveDevice === 'mobile' ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => setDevice('mobile') } }, L('preview.mobile')),
      el('button', { cls: S.liveDevice === 'desktop' ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => setDevice('desktop') } }, L('preview.desktop')),
      ...presets.map(p => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.livePreset === p.id, on: { click: () => { S.livePreset = p.id; render(); } } }, p.label))
    ),
    enterFull
  ));

  const stage = el('div', { cls: 'device-stage' });
  frame.style.width = preset.w + 'px';
  frame.style.height = preset.h + 'px';
  const screen = el('div', { cls: 'device-screen' }, frame);
  const shell = S.liveDevice === 'mobile'
    ? el('div', { cls: 'device-shell is-mobile' }, el('div', { cls: 'device-notch' }), screen, el('div', { cls: 'device-homebar' }))
    : el('div', { cls: 'stack', style: 'justify-items:center;gap:0' },
        el('div', { cls: 'device-shell is-desktop' },
          el('div', { cls: 'device-chrome' },
            el('span', { cls: 'device-dots' }, el('i'), el('i'), el('i')),
            el('span', { cls: 'device-url' }, useSandbox ? (S.liveMeta?.previewId || 'sandbox') : S.liveUrl)
          ),
          screen
        ),
        el('div', { cls: 'device-stand' })
      );
  stage.append(shell);
  const fitDevice = () => {
    const padX = S.liveFull ? 16 : S.liveDevice === 'mobile' ? 38 : 30;
    const padY = S.liveFull ? 16 : S.liveDevice === 'mobile' ? 60 : 62;
    const aw = Math.max(160, stage.clientWidth - padX);
    const ah = Math.max(180, stage.clientHeight - padY);
    const sc = Math.min(aw / preset.w, ah / preset.h, 1);
    screen.style.width = Math.round(preset.w * sc) + 'px';
    screen.style.height = Math.round(preset.h * sc) + 'px';
    frame.style.transform = 'scale(' + sc + ')';
  };
  const normalBar = el('div', { cls: 'stack', style: 'gap:6px' }, ...controls);
  const exitFull = el('button', {
    cls: 'btn ghost sm', type: 'button',
    on: { pointerdown: keepFrameFocus, click: () => setFull(false, exitFull, enterFull) }
  }, L('preview.exitFull'));
  const fullBar = el('div', { cls: 'live-full-bar' }, exitFull,
    ...['mobile', 'desktop'].map(device => el('button', {
      cls: S.liveDevice === device ? 'btn primary sm' : 'btn ghost sm',
      type: 'button', on: { click: () => setDevice(device) }
    }, L('preview.' + device))),
    inspectButton('margin-left:auto')
  );
  const wrap = el('div', { cls: 'live-wrap' }, normalBar, fullBar, stage);
  function setFull(full, trigger, focusTarget) {
    const moveFocus = trigger && document.activeElement === trigger;
    S.liveFull = full;
    normalBar.style.display = full ? 'none' : '';
    fullBar.style.display = full ? '' : 'none';
    wrap.classList.toggle('live-full', full);
    stage.classList.toggle('live-full-body', full);
    fitDevice();
    if (moveFocus) focusTarget.focus({ preventScroll: true });
  }

  vp.replaceChildren(wrap);
  refreshInspector();
  setFull(S.liveFull);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      if (wrap.isConnected) fitDevice();
      else observer.disconnect();
    });
    observer.observe(stage);
  }
}



const visualAnnotator = createVisualAnnotator({
  onStart: detachLiveInspector,
  onStop: () => attachLiveInspector(S.liveFrame),
  el, L, toast, micButton,
  getContext: () => {
    const activeTk = (S.proj?.tickets || []).find(t => t.id === S.tid) || null;
    return {
      accountId: S.user?.uid || S.user?.email || 'anon',
      projectId: S.proj?.project?.id || '',
      projectName: S.proj?.project?.name || '',
      ticketId: activeTk?.id || '',
      ticketTitle: activeTk?.title || '',
      observed: activeTk?.evidences?.[0]?.observed || '',
      expected: activeTk?.goal || '',
      criteria: Array.isArray(activeTk?.criteria) ? activeTk.criteria : [],
      ticketType: activeTk?.ticketType || 'general',
      meta: activeTk?.meta || null,
      view: S.view,
      path: S.liveUrl || location.pathname,
      lang
    };
  },
  onCreateTicket: preset => {
    if (!S.proj) return toast(L('inspect.open'));
    modalNuevoTicket({ ...(preset || {}), ...(S.view === 'vivo' ? { fromVisor: true } : {}) });
  }
});
const katuCtl = createKatuController({
  el, L,
  micButton: typeof micButton === 'function' ? micButton : null,
  onAction: (action, targetId) => {
    if (action === 'openTicket' && targetId && S.proj) {
      S.view = 'proyecto'; S.tid = targetId; S.face = 'obj'; S.projFilter = 'all';
      render({ focusTicket: true });
    } else if (action === 'filterBlocked' && S.proj) {
      S.view = 'proyecto'; S.projFilter = 'blocked';
      if (targetId) S.tid = targetId;
      render({ focusTicket: true });
    } else if (action === 'projectMap' && S.proj) {
      S.view = 'proyecto'; S.projView = 'map';
      render({ resetScroll: true });
    } else if (action === 'platformMap') {
      go('mapa');
    } else if (action === 'newTask' && S.proj) {
      modalNuevoTicket();
    } else if (action === 'newProject') {
      modalNuevoProyecto();
    } else if (action === 'openDrive') {
      S.agentMode = 'drive'; go('agentes');
    } else if (action === 'openPreview') {
      go('vivo');
    } else if (action === 'toggleDevice') {
      S.liveDevice = S.liveDevice === 'desktop' ? 'mobile' : 'desktop';
      go('vivo');
    } else if (action === 'faq' && typeof modalFaq === 'function') {
      modalFaq();
    }
  }
});
function syncKatu() {
  katuCtl.update({
    enabled: S.katuOn !== false,
    loggedIn: !!(S.user && S.user.emailVerified),
    view: S.view,
    proj: S.proj,
    projects: S.projects,
    online: navigator.onLine !== false,
    liveFull: !!S.liveFull
  });
}

let lastUserTouchAt = Date.now();
let hydrateTimer = null;
const touchActivity = () => { lastUserTouchAt = Date.now(); };
window.addEventListener('pointerdown', touchActivity, { passive: true });
window.addEventListener('keydown', touchActivity, { passive: true });

function computeHydrateDelayMs(proj) {
  const cad = proj?.project?.mailbox?.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  const idleAge = Date.now() - lastUserTouchAt;
  const activeMs = Math.max(15, Number(cad.activeSec) || 90) * 1000;
  const idleMs = Math.max(1, Number(cad.idleMin) || 15) * 60000;
  const sleepMs = Math.max(1, Number(cad.sleepHours) || 2) * 3600000;
  if (idleAge <= idleMs) return activeMs;
  if (idleAge <= sleepMs) return idleMs;
  return sleepMs;
}

let hydrateFailCount = 0;
function hasRemoteAutoSync(proj) {
  const mb = proj?.project?.mailbox;
  return Boolean(mb?.enabled || mb?.folderId || mb?.lastSyncAt || (Array.isArray(S.bridgeKeys) && S.bridgeKeys.length));
}
function scheduleAutoHydrate() {
  clearTimeout(hydrateTimer);
  if (!S.proj || !S.user?.emailVerified || !hasRemoteAutoSync(S.proj) || hydrateFailCount >= 3) return;
  const delay = computeHydrateDelayMs(S.proj) * Math.min(4, 1 + hydrateFailCount);
  hydrateTimer = setTimeout(async () => {
    const busy = document.hidden || !navigator.onLine || S.view !== 'proyecto' || !S.proj
      || document.getElementById('modal-root')?.children.length > 0
      || visualAnnotator?.isActive?.()
      || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!busy) {
      try {
        const pid = S.proj.project.id;
        const fresh = await syncApi({ action: 'abrirProyectoEdt', projectId: pid });
        hydrateFailCount = 0;
        const nowIso = new Date().toISOString();
        const prevSig = JSON.stringify([S.proj.tickets, S.proj.events?.length, S.proj.project?.mailbox?.lastSyncAt]);
        const nextSig = JSON.stringify([fresh.tickets, fresh.events?.length, fresh.project?.mailbox?.lastSyncAt]);
        S.remoteUpdatedAt = extractRemoteUpdatedAt(fresh, nowIso);
        S.syncError = '';
        if (prevSig !== nextSig) {
          const q = readOfflineQueue(localStorage, offlineUid(), pid);
          if (q.length > 0) {
            S.pendingRemote = fresh;
            render({ resetScroll: false });
          } else {
            S.syncSource = 'remote';
            S.localUpdatedAt = nowIso;
            S.pendingRemote = null;
            saveLocalCache('project', fresh, pid);
            applyOpenedProject(fresh, true);
          }
        }
      } catch (e) { hydrateFailCount += 1; S.syncError = issue(e, 'error.project'); }
    }
    scheduleAutoHydrate();
  }, delay);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.proj) { hydrateFailCount = 0; scheduleAutoHydrate(); } });
window.addEventListener('online', () => { syncKatu(); if (S.proj) void sincronizarPendientesOffline(true); });
window.addEventListener('offline', syncKatu);

function go(v) { S.liveFull = false; document.getElementById('edt-live-full')?.remove(); S.view = v; render({ resetScroll: true }); }
function render(opts = {}) {
  const vp = $('viewport'), act = $('hdr-actions'); act.replaceChildren();
  $('btn-back').hidden = S.view === 'inicio';
  if (S.view === 'proyecto' && S.proj) {
    bind($('hdr-title'),'text',S.proj.project.name);
    bind($('hdr-sub'),'text',L(S.proj.tickets.length===1?'nav.one':'nav.count',{count:S.proj.tickets.length}));
    act.append(
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: modalNuevoTicket } }, L('nav.add')),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => abrirProyecto(S.proj.project.id, true) } }, L('nav.sync'))
    );
  } else {
    bind($('hdr-title'),'text',S.view === 'agentes' ? L('nav.team') : S.view === 'vivo' ? L('preview.title') : S.view === 'mapa' ? L('map.platformTitle') : 'EDT Studio');
    bind($('hdr-sub'),'text',S.view === 'mapa' ? L('map.platformSub') : L('nav.workspace'));
  }
  act.append(
    (!(S.view === 'proyecto' && S.proj) || getProfileConfig(readProjectProfile(localStorage, offlineUid(), S.proj.project), lang).showInspector) ? el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('ann.helpBtn'), title: L('ann.helpBtn'), on: { click: () => visualAnnotator.isActive() ? visualAnnotator.stop() : visualAnnotator.start() } }, '?') : false,
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('nav.history'), on: { click: modalHistorial } },
      svgIcon(['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']),
      (S.proj?.events?.length ? el('i', { cls: 'hdr-dot' }) : false)
    ),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('account.title'), on: { click: modalCuenta } },
      svgIcon(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21v-2a8 8 0 0 1 16 0v2'])
    )
  );
  const hidePreviewDock = Boolean(S.proj && S.view === 'proyecto' && !getProfileConfig(readProjectProfile(localStorage, offlineUid(), S.proj.project), lang).showPreview);
  for (const b of $('dock').querySelectorAll('button')) {
    if (b.dataset.nav === 'vivo') b.hidden = hidePreviewDock;
    if (b.dataset.nav === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  vp.classList.remove('is-proj-zero');
  if (S.view === 'inicio') renderInicio(vp);
  else if (S.view === 'proyecto') renderProyecto(vp);
  else if (S.view === 'agentes') renderAgentes(vp);
  else if (S.view === 'mapa') {
    vp.replaceChildren(renderPlatformMap({
      el, L,
      ctx: { projects: S.projects, user: S.user, katuOn: S.katuOn !== false, bridgeKeys: S.bridgeKeys || [], theme: S.theme, lang, online: navigator.onLine !== false },
      mode: S.mapMode,
      selectedStation: S.platStation,
      onSelectStation: k => { S.platStation = k; },
      onMode: m => { S.mapMode = m; try { localStorage.setItem('edt_map_mode', m); } catch {} render(); },
      onAction: act => {
        if (act === 'account') modalCuenta();
        else if (act === 'projects') go('inicio');
        else if (act === 'team') go('agentes');
        else if (act === 'drive') { S.agentMode = 'drive'; go('agentes'); }
        else if (act === 'preview') go('vivo');
      }
    }));
  }
  else renderVivo(vp);
  if (opts.resetScroll) vp.scrollTop = 0;
  else if (opts.focusTicket) document.getElementById("edt-active-ticket")?.scrollIntoView({ behavior: "smooth", block: "start" });
  syncKatu();
}

function saveLocalCache(kind, val, projectId = '') {
  const uid = S.user?.uid || '';
  const key = kind === 'projects' ? cacheKeyForProjects(uid) : cacheKeyForProject(uid, projectId);
  return saveScopedCache(localStorage, key, val, { uid, projectId });
}
function readLocalCache(kind, projectId = '') {
  const uid = S.user?.uid || '';
  const key = kind === 'projects' ? cacheKeyForProjects(uid) : cacheKeyForProject(uid, projectId);
  return readScopedCache(localStorage, key, { expectedUid: uid, expectedProjectId: projectId });
}

function applyOpenedProject(data, silent) {
  const _q = readOfflineQueue(localStorage, offlineUid(), data?.project?.id);
  S.proj = _q.length ? applyOpsToProject(data, _q) : data;
  S.invites = []; S.invitesLoaded = false; S.selExec = ''; S.selTask = ''; S.liveHtml = ''; S.liveMeta = null; S.liveSlot = '';
  if (S.pendingDeepTicketId && (S.proj?.tickets || []).some(t => t.id === S.pendingDeepTicketId)) {
    S.tid = S.pendingDeepTicketId;
    S.pendingDeepTicketId = '';
  }
  if (!silent) {
    S.view = 'proyecto';
    S.collapsedMods = {};
    const tks = S.proj?.tickets || [];
    if (tks.length > 10) {
      const firstPath = parseModulePath(tks[0]?.mission);
      const keep = new Set(firstPath.map((_, i) => firstPath.slice(0, i + 1).join(' / ')));
      for (const t of tks) {
        const segs = parseModulePath(t.mission);
        for (let i = 0; i < segs.length; i++) {
          const p = segs.slice(0, i + 1).join(' / ');
          if (!keep.has(p)) S.collapsedMods[p] = true;
        }
      }
    }
  }
  render({ resetScroll: !silent });
  scheduleAutoHydrate();
}

async function abrirProyecto(id, silent = false) {
  const op = opLife.begin('open_project', silent ? '' : L('project.opening'));
  if (S.localMode) {
    try {
      const localData = await localStore.getProject(id);
      if (!opLife.isCurrent(op.token)) return;
      if (localData) {
        S.syncSource = 'local_store';
        S.localUpdatedAt = new Date().toISOString();
        S.remoteUpdatedAt = '';
        S.syncError = '';
        S.pendingRemote = null;
        opLife.succeed(op.token);
        clearToast();
        applyOpenedProject(localData, silent);
        return;
      }
      opLife.fail(op.token, L('error.project'), { retryable: true, retryPayload: { id, silent } });
      toast(L('error.project'));
    } catch (e) {
      if (!opLife.isCurrent(op.token)) return;
      const errMsg = issue(e, 'error.project');
      opLife.fail(op.token, errMsg, { retryable: true, retryPayload: { id, silent } });
      toast(errMsg);
    }
    return;
  }
  try {
    const data = await syncApi({ action: 'abrirProyectoEdt', projectId: id });
    if (!opLife.isCurrent(op.token)) return;
    const nowIso = new Date().toISOString();
    const q = readOfflineQueue(localStorage, offlineUid(), id);
    if (silent && S.proj?.project?.id === id && q.length > 0 && compareBoardSnapshots(S.proj, data).hasDiff) {
      S.pendingRemote = data;
      S.remoteUpdatedAt = extractRemoteUpdatedAt(data, nowIso);
      S.syncError = '';
      opLife.succeed(op.token);
      clearToast();
      render({ resetScroll: false });
      return;
    }
    S.syncSource = 'remote';
    S.localUpdatedAt = nowIso;
    S.remoteUpdatedAt = extractRemoteUpdatedAt(data, nowIso);
    S.syncError = '';
    S.pendingRemote = null;
    if (data?.project?.profile) saveProjectProfile(localStorage, offlineUid(), data.project.id, data.project.profile);
    saveLocalCache('project', data, id);
    opLife.succeed(op.token);
    clearToast();
    applyOpenedProject(data, silent);
  } catch (e) {
    if (!opLife.isCurrent(op.token)) return;
    const errMsg = issue(e, 'error.project');
    S.syncError = errMsg;
    const cached = readLocalCache('project', id);
    if (cached) {
      S.syncSource = 'cache_offline';
      S.localUpdatedAt = S.localUpdatedAt || new Date().toISOString();
      opLife.fail(op.token, errMsg, { retryable: true, retryPayload: { id, silent } });
      applyOpenedProject(cached, silent);
      toast(L('map.offlineCache'));
      return;
    }
    opLife.fail(op.token, errMsg, { retryable: true, retryPayload: { id, silent } });
    toast(errMsg);
  }
}

async function cargarEntrada(openId = null) {
  const dl = parseTicketDeepLink(location.search);
  if (!openId && dl.projectId) openId = dl.projectId;
  if (dl.ticketId) S.pendingDeepTicketId = dl.ticketId;
  if (S.localMode) {
    S.projects = await localStore.listProjects();
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
    return;
  }
  bind($('auth-msg'), 'text', L('auth.loading'));
  try {
    const d = await syncApi({ action: 'abrirEntradaEdt' });
    S.projects = d.proyectos || [];
    for (const pr of S.projects) { if (pr?.profile) saveProjectProfile(localStorage, offlineUid(), pr.id, pr.profile); }
    saveLocalCache('projects', S.projects);
    void hidratarGrafoServidor();
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
  } catch (e) {
    const cached = readLocalCache('projects');
    if (Array.isArray(cached) && cached.length) {
      S.projects = cached;
      $('auth-view').hidden = true; $('app-shell').hidden = false;
      toast(L('map.offlineCache'));
      if (openId) await abrirProyecto(openId); else render();
      return;
    }
    $('auth-view').hidden = false; $('app-shell').hidden = true;
    $('auth-actions').hidden = true; $('auth-err-box').hidden = false;
    bind($('auth-msg'), 'text', issue(e, 'error.workspace'));
  }
}

$('btn-back').onclick = () => go('inicio');
for (const b of $('dock').querySelectorAll('button')) b.onclick = () => go(b.dataset.nav);
let cloudBootPromise = null;
function ensureCloudBoot() {
  if (cloudBootPromise) return cloudBootPromise;
  cloudBootPromise = bootFirebase(u => {
    if (S.localMode) return;
    const prevUid = S.user?.uid || '';
    clearLegacyUnscopedCache(localStorage);
    if (!u || (prevUid && prevUid !== u.uid)) {
      if (prevUid) clearAccountCache(localStorage, prevUid);
      S.projects = []; S.proj = null; S.tid = null; S.mapPage = 1; S.mapSearch = ''; S.refTab = 'list'; lienzoStore.clear();
    }
    S.user = u;
    if (!u) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true; bind($('auth-msg'),'text',''); syncKatu(); return; }
    if (!u.emailVerified) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = true; $('auth-err-box').hidden = false; bind($('auth-msg'),'text',L('auth.verify')); return; }
    cargarEntrada();
  }).catch(e => {
    cloudBootPromise = null;
    if (S.localMode) return;
    $('auth-actions').hidden = false;
    $('auth-err-box').hidden = true;
    bind($('auth-msg'), 'text', navigator.onLine === false
      ? (lang === 'en' ? 'Offline · Use 100% local mode or retry when back online.' : 'Sin conexión · Usa el modo 100 % local o reintenta cuando vuelva internet.')
      : issue(e, 'error.boot'));
  });
  return cloudBootPromise;
}

async function entrarModoLocal() {
  const ok = await pedirDesbloqueoLocal();
  if (!ok) {
    $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false;
    return;
  }
  const prof = await localStore.saveProfile({});
  S.localMode = true;
  try { localStorage.setItem('edt.mode', 'local'); } catch {}
  S.projects = []; S.proj = null; S.tid = null; S.view = 'inicio';
  S.user = { uid: prof.uid || 'local-sovereign', email: prof.alias || 'Modo 100 % Local', displayName: prof.alias || 'Usuario Local', emailVerified: true, isLocal: true };
  await cargarEntrada();
}

function salirModoLocal() {
  S.localMode = false;
  try { localStorage.removeItem('edt.mode'); } catch {}
  S.projects = []; S.proj = null; S.tid = null; S.user = null;
  $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true;
  bind($('auth-msg'), 'text', '');
  syncKatu();
  if (navigator.onLine !== false) void ensureCloudBoot();
}

$('btn-offline-enter')?.addEventListener('click', () => { void entrarModoLocal(); });
$('btn-google').onclick = async () => { if (location.hostname === 'edt.local.geokatu.com' && typeof window.KatuNearby?.openCloudMode === 'function') { window.KatuNearby.openCloudMode(); return; } bind($('auth-msg'),'text',L('auth.googleWait')); try { await ensureCloudBoot(); await loginGoogle(); } catch (e) { bind($('auth-msg'),'text',issue(e,'error.google')); } };
$('btn-toggle-reg').onclick = () => { S.regMode = !S.regMode; bind($('btn-email-go'),'text',S.regMode ? L('auth.create') : L('auth.signin')); bind($('btn-toggle-reg'),'text',S.regMode ? L('auth.existing') : L('auth.register')); };
$('form-email').onsubmit = async e => { e.preventDefault(); bind($('auth-msg'),'text',L('auth.wait')); try { await ensureCloudBoot(); if (S.regMode) { await registerEmail($('in-email').value, $('in-pass').value); bind($('auth-msg'),'text',L('auth.created')); } else await loginEmail($('in-email').value, $('in-pass').value); } catch (err) { bind($('auth-msg'),'text',issue(err,'error.auth')); } };
$('btn-retry').onclick = () => { if (S.localMode) void cargarEntrada(); else void ensureCloudBoot().then(() => cargarEntrada()); };
$('btn-auth-out').onclick = () => { if (S.localMode) salirModoLocal(); else logout(); };

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('/edt/sw-edt.js', { scope: '/edt' }).catch(() => {});
}

let savedMode = '';
try { savedMode = localStorage.getItem('edt.mode') || ''; } catch {}
if (savedMode === 'local' || location.hostname === 'edt.local.geokatu.com') {
  void entrarModoLocal();
} else if (navigator.onLine === false) {
  $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true;
  bind($('auth-msg'), 'text', lang === 'en' ? 'Offline · Use 100% local mode or retry when back online.' : 'Sin conexión · Usa el modo 100 % local o reintenta cuando vuelva internet.');
} else {
  void ensureCloudBoot();
}

$('btn-reset-pass')?.addEventListener('click', async () => {
  const em = $('in-email')?.value?.trim();
  if (!em) return toast(L('auth.enterEmail'));
  try { await resetPassword(em); toast(L('auth.sent')); } catch (e) { toast(issue(e)); }
});

// __EDT_AGENT_ADAPTER_V1__ · Control JSON directo de EDT (caja negra auditable, 0 DOM)
if (typeof window !== 'undefined') {
  const registrarEdtEnBus = (bus) => {
    if (!bus || typeof bus.registerModule !== 'function') return;
    bus.registerModule('edt', {
      version: '2.0',
      descripcion: 'Control JSON dual 100% paridad con la interfaz HTML de EDT (cero clics, minimo consumo de tokens, WebMCP).',
      flagsRecomendados: ['EDT', 'CREAR', 'ACTUALIZAR', 'CERRAR', 'CIERRE_DIARIO', 'OFFLINE', 'NUBE', 'VERIFICADO', 'AUTO_AGENTE'],
      opsMeta: {
        'proyectos.listar': { datos: 'ninguno', salida: 'Lista compacta de proyectos disponibles' },
        'proyecto.abrir': { datos: '{ projectId, silent? }', salida: 'Abre proyecto en memoria' },
        'proyecto.sync': { datos: '{ action?: "estado"|"refrescar"|"conciliar_borradores" }', salida: 'Diagnostico de revision, origen, recibo y conciliacion' },
        'ui.navegar': { datos: '{ view?, projView?, projFilter?, face?, ticketId? }', salida: 'Cambia vista/filtro/ticket sin clics en el DOM' },
        'tickets.listar': { datos: '{ state?, type?, availability?, includeArchived?, fields?, limit?, offset? }', salida: 'Lista paginada y proyectada de tickets' },
        'ticket.leer': { datos: '{ ticketId }', salida: 'Detalle estructurado + dependencias + propuestas' },
        'ticket.crear': { datos: '{ id?, title, goal?, mission?, criteria?, deps?, meta? }', salida: 'Crea ticket (local o nube) sin abrir modal' },
        'ticket.actualizar': { datos: '{ ticketId, patch, comment?, requestId? }', salida: 'Actualiza ticket con diff e idempotencia' },
        'ticket.flags': { datos: '{ ticketId, flags: string[], nota?, patch? }', salida: 'Registra huella traducida ($0 IA) y cadena SHA-256' },
        'ticket.paquete': { datos: '{ ticketId }', salida: 'Genera EDT-TICKET-PKG/1 saneado con deepLink y contrato de retorno' },
        'ticket.proponer': { datos: '{ proposal }', salida: 'Adjunta EDT-TICKET-PROPOSAL/1 idempotente sin auto-aprobar' },
        'ticket.propuesta.resolver': { datos: '{ ticketId, proposalId, decision: "aprobar"|"rechazar", note? }', salida: 'Aprueba o rechaza propuesta en espera' },
        'ticket.archivar': { datos: '{ ticketId, reason?, confirmed: true, allowWithDependents? }', salida: 'Archiva ticket en papelera reversible revisando dependientes' },
        'ticket.restaurar': { datos: '{ ticketId }', salida: 'Restaura ticket archivado conservando bitacora' },
        'lote.previsualizar': { datos: '{ rawInput, onDuplicate?: "skip"|"update" }', salida: 'Dry-run de lote JSON con diffs, deps ausentes, ciclos y conflictos' },
        'lote.importar': { datos: '{ rawInput, onDuplicate?: "skip"|"update", acknowledgeWarnings?: boolean, operationId? }', salida: 'Aplica lote validado y devuelve EDT-BATCH-RECEIPT/1' },
        'cierre.consolidar': { datos: '{ fecha?, nota? }', salida: 'Consolida resumen diario auditable del tablero' }
      },
      state: (scope = 'resumen', opts = {}) => {
        const allTks = Array.isArray(S.proj?.tickets) ? S.proj.tickets : [];
        const activeTks = allTks.filter(t => !t.archived);
        const archivedTks = allTks.filter(t => t.archived);
        const depMap = computeDependencyStatus(activeTks);
        const q = S.proj?.project?.id ? readOfflineQueue(localStorage, offlineUid(), S.proj.project.id) : [];
        const lastRec = S.proj?.project?.id ? readLastBatchReceipt(localStorage, offlineUid(), S.proj.project.id) : null;
        const snap = S.proj ? buildSyncSnapshot({
          proj: S.proj,
          source: S.localMode ? 'local_store' : S.syncSource,
          account: S.localMode ? 'Local' : (S.user?.email || S.user?.displayName || 'Local'),
          localUpdatedAt: S.localUpdatedAt,
          remoteUpdatedAt: S.remoteUpdatedAt,
          offlineQueue: q,
          lastBatchReceipt: lastRec,
          pendingRemote: S.pendingRemote,
          syncError: S.syncError
        }) : null;

        if (scope === 'sync') return snap || { status: 'sin_proyecto' };
        if (scope === 'cola') return { pendingCount: q.length, ops: q.slice(0, 30) };
        if (scope === 'archivados') return { total: archivedTks.length, items: archivedTks.map(t => ({ id: t.id, title: t.title, archivedAt: t.archivedAt || '', archiveReason: t.archiveReason || '' })) };
        if (scope === 'bloqueos') {
          return {
            disponibles: activeTks.filter(t => depMap.get(t.id)?.isAvailable).map(t => t.id),
            preparables: activeTks.filter(t => depMap.get(t.id)?.canPrepareDraft).map(t => ({ id: t.id, faltan: depMap.get(t.id)?.unmetDeps || [] })),
            bloqueados: activeTks.filter(t => depMap.get(t.id)?.isDepBlocked && !depMap.get(t.id)?.canPrepareDraft).map(t => ({ id: t.id, faltan: depMap.get(t.id)?.unmetDeps || [] }))
          };
        }
        if (scope === 'ticket') {
          const tid = String(opts?.ticketId || S.tid || '').trim();
          const t = allTks.find(x => x.id === tid);
          return t ? { ticket: t, deps: depMap.get(t.id) || null } : { error: 'TICKET_NO_ENCONTRADO', ticketId: tid };
        }
        if (scope === 'anclas') {
          const tid = String(opts?.ticketId || S.tid || '').trim();
          const t = allTks.find(x => x.id === tid);
          return { ticketId: tid || null, visualLinks: t?.visualLinks || [], reanchorTarget: S.reanchorTarget || null };
        }
        return {
          localMode: Boolean(S.localMode),
          view: S.view || 'inicio',
          projView: S.projView,
          projFilter: S.projFilter,
          face: S.face,
          opStatus: S.opState?.status || 'idle',
          projectId: S.proj?.project?.id || null,
          projectName: S.proj?.project?.name || S.proj?.project?.nombre || null,
          boardRevision: snap?.revision?.label || null,
          syncStatus: snap?.status || null,
          totalProjects: Array.isArray(S.projects) ? S.projects.length : 0,
          totalTickets: activeTks.length,
          archivedTickets: archivedTks.length,
          availableCount: activeTks.filter(t => depMap.get(t.id)?.isAvailable).length,
          ticketActivo: S.tid || null
        };
      },
      handlers: {
        'proyectos.listar': () => ({
          ok: true,
          resumen: (S.projects || []).map((pr) => ({
            id: pr.id,
            nombre: pr.nombre || pr.name || pr.id,
            abierto: Boolean(S.proj?.project?.id === pr.id)
          })),
          flags: ['EDT', 'AUDITAR', 'VERIFICADO']
        }),
        'proyecto.abrir': async (datos) => {
          const pid = String(datos?.projectId || '').trim();
          if (!pid) return { ok: false, resumen: { error: 'PROJECT_ID_REQUERIDO' } };
          const previo = S.proj?.project?.id || null;
          await abrirProyecto(pid, Boolean(datos?.silent));
          return {
            ok: Boolean(S.proj?.project?.id === pid),
            antes: { projectId: previo },
            despues: { projectId: S.proj?.project?.id || null },
            resumen: S.proj?.project ? { id: S.proj.project.id, nombre: S.proj.project.name || S.proj.project.nombre, tickets: (S.proj.tickets || []).length, revision: deriveBoardRevision(S.proj).label } : { error: 'NO_ABIERTO' },
            flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO']
          };
        },
        'proyecto.sync': async (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const act = String(datos?.action || 'estado');
          if (act === 'refrescar') {
            await abrirProyecto(S.proj.project.id, true);
          } else if (act === 'conciliar_borradores' && S.pendingRemote) {
            const q = readOfflineQueue(localStorage, offlineUid(), S.proj.project.id);
            const m = mergeRemotePreservingDrafts({ localProj: S.proj, remoteProj: S.pendingRemote, offlineQueue: q, applyOps: applyOpsToProject });
            S.proj = m.mergedProject; S.pendingRemote = null; S.syncSource = 'remote'; S.localUpdatedAt = new Date().toISOString();
            saveLocalCache('project', m.mergedProject, S.proj.project.id);
            render({ resetScroll: false });
            return { ok: true, resumen: { preservedOpsCount: m.preservedOpsCount, conflicts: m.conflicts, revision: deriveBoardRevision(S.proj).label }, flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO'] };
          }
          const q = readOfflineQueue(localStorage, offlineUid(), S.proj.project.id);
          const snap = buildSyncSnapshot({
            proj: S.proj, source: S.localMode ? 'local_store' : S.syncSource,
            account: S.localMode ? 'Local' : (S.user?.email || 'Local'),
            localUpdatedAt: S.localUpdatedAt, remoteUpdatedAt: S.remoteUpdatedAt,
            offlineQueue: q, lastBatchReceipt: readLastBatchReceipt(localStorage, offlineUid(), S.proj.project.id),
            pendingRemote: S.pendingRemote, syncError: S.syncError
          });
          return { ok: true, resumen: snap, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'ui.navegar': (datos) => {
          const antes = { view: S.view, projView: S.projView, projFilter: S.projFilter, face: S.face, tid: S.tid };
          if (datos?.view && ['inicio', 'proyecto', 'agentes', 'mapa', 'vivo'].includes(datos.view)) S.view = datos.view;
          if (datos?.projView && ['rail', 'tree', 'map'].includes(datos.projView)) S.projView = datos.projView;
          if (datos?.projFilter && ['all', 'available', 'blocked', 'approved', 'archived'].includes(datos.projFilter)) S.projFilter = datos.projFilter;
          if (datos?.face && ['obj', 'elem', 'bit'].includes(datos.face)) S.face = datos.face;
          if (datos?.ticketId && (S.proj?.tickets || []).some(t => t.id === datos.ticketId)) S.tid = datos.ticketId;
          render({ resetScroll: false });
          return { ok: true, antes, despues: { view: S.view, projView: S.projView, projFilter: S.projFilter, face: S.face, tid: S.tid }, resumen: { ok: true }, flags: ['EDT', 'VERIFICADO'] };
        },
        'tickets.listar': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const all = Array.isArray(S.proj.tickets) ? S.proj.tickets : [];
          const pool = datos?.includeArchived ? all : all.filter(t => !t.archived);
          const depMap = computeDependencyStatus(all.filter(t => !t.archived));
          const stFilter = datos?.state ? normSt(datos.state) : '';
          const tpFilter = datos?.type ? String(datos.type) : '';
          const avFilter = datos?.availability ? String(datos.availability) : '';
          const offset = Math.max(0, Number(datos?.offset) || 0);
          const limit = Math.max(1, Math.min(200, Number(datos?.limit) || 50));
          const fields = Array.isArray(datos?.fields) && datos.fields.length ? datos.fields.map(String) : null;
          const filtered = pool.filter((t) => {
            if (stFilter && normSt(t.state) !== stFilter) return false;
            if (tpFilter && (t.ticketType || t.type || 'general') !== tpFilter) return false;
            if (avFilter && depMap.get(t.id)?.executionCategory !== avFilter) return false;
            return true;
          });
          const items = filtered.slice(offset, offset + limit).map((t) => {
            const info = depMap.get(t.id);
            const row = {
              id: t.id,
              title: String(t.title || '').slice(0, 120),
              state: normSt(t.state),
              archived: Boolean(t.archived),
              revision: Number(t.revision || 1),
              executionCategory: info?.executionCategory || 'archivada',
              unmetDeps: info?.unmetDeps || []
            };
            if (!fields) return row;
            const proj = { id: t.id };
            for (const f of fields) if (f in row) proj[f] = row[f]; else if (f in t) proj[f] = t[f];
            return proj;
          });
          return { ok: true, resumen: { projectId: S.proj.project?.id || null, total: filtered.length, offset, limit, items }, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'ticket.leer': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const tid = String(datos?.ticketId || S.tid || '').trim();
          const t = (S.proj.tickets || []).find((x) => x.id === tid);
          if (!t) return { ok: false, resumen: { error: 'TICKET_NO_ENCONTRADO', ticketId: tid } };
          const depMap = computeDependencyStatus((S.proj.tickets || []).filter(x => !x.archived));
          return { ok: true, resumen: { ticket: t, deps: depMap.get(t.id) || null }, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'ticket.crear': async (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const title = String(datos?.title || '').trim();
          if (!title) return { ok: false, resumen: { error: 'TITLE_REQUERIDO' } };
          const tkId = String(datos?.id || '').trim() || ('AGT-' + Date.now().toString(36).toUpperCase().slice(-5));
          const reqId = String(datos?.requestId || (crypto?.randomUUID ? crypto.randomUUID() : ('cr-' + Date.now())));
          const newTk = {
            id: tkId, title, goal: String(datos?.goal || '').trim(), mission: String(datos?.mission || 'General').trim() || 'General',
            state: 'pendiente', revision: 1, criteria: Array.isArray(datos?.criteria) ? datos.criteria : [],
            checks: Array.isArray(datos?.criteria) ? datos.criteria.map(() => false) : [],
            deps: Array.isArray(datos?.deps) ? datos.deps : [],
            ...(datos?.meta && typeof datos.meta === 'object' ? { meta: datos.meta } : {})
          };
          if (S.localMode) {
            S.proj = { ...S.proj, tickets: [...(S.proj.tickets || []), newTk] };
            await localStore.saveProject(S.proj);
            S.tid = tkId; render({ resetScroll: false });
            return { ok: true, resumen: { ticketId: tkId, mode: 'local' }, flags: ['EDT', 'CREAR', 'OFFLINE', 'AUTO_AGENTE'] };
          }
          const r = await syncApi({ action: 'crearTicketEdt', projectId: spaceId(), requestId: reqId, ticket: newTk });
          await abrirProyecto(S.proj.project.id, true);
          return { ok: true, resumen: { ticketId: r.ticketId || tkId, mode: 'cloud' }, flags: ['EDT', 'CREAR', 'NUBE', 'AUTO_AGENTE'] };
        },
        'ticket.actualizar': async (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const tid = String(datos?.ticketId || S.tid || '').trim();
          const cur = (S.proj.tickets || []).find((x) => x.id === tid);
          if (!cur) return { ok: false, resumen: { error: 'TICKET_NO_ENCONTRADO', ticketId: tid } };
          const patch = Object.assign({}, datos?.patch && typeof datos.patch === 'object' ? datos.patch : {});
          if (datos?.comment) patch.comment = String(datos.comment).slice(0, 400);
          const antes = { state: cur.state || null, revision: Number(cur.revision || 1) };
          const ok = await guardarTicket(tid, patch, 'Actualizado via JSON', String(datos?.requestId || ''));
          const after = (S.proj.tickets || []).find((x) => x.id === tid) || cur;
          const despues = { state: after.state || null, revision: Number(after.revision || 1) };
          return { ok: Boolean(ok), antes, despues, resumen: { ticketId: tid, state: despues.state, revision: despues.revision }, flags: ['EDT', 'ACTUALIZAR', S.localMode ? 'OFFLINE' : 'NUBE', 'AUTO_AGENTE'] };
        },
        'ticket.flags': async (datos, ctx) => {
          const flags = Array.isArray(datos?.flags) && datos.flags.length ? datos.flags : ctx.flags;
          const trad = ctx.bus.describeFlags(flags, 'ticket.flags');
          if (!trad.orden.length) return { ok: false, resumen: { error: 'FLAGS_REQUERIDOS' } };
          const tid = String(datos?.ticketId || ctx.ticketId || S.tid || '').trim();
          const nota = datos?.nota ? ' · ' + String(datos.nota).slice(0, 180) : '';
          const lineaHuella = '[' + trad.huella + '] ' + trad.texto + nota;
          let guardadoEnTicket = false;
          if (S.proj && tid && (S.proj.tickets || []).some((x) => x.id === tid)) {
            const patch = Object.assign({}, datos?.patch && typeof datos.patch === 'object' ? datos.patch : {}, { comment: lineaHuella });
            guardadoEnTicket = Boolean(await guardarTicket(tid, patch, 'Huella registrada'));
          }
          return { ok: true, resumen: { ticketId: tid || null, guardadoEnTicket, lineaHuella }, flags: trad.orden };
        },
        'ticket.paquete': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const tid = String(datos?.ticketId || S.tid || '').trim();
          const mb = S.proj.project?.mailbox || {};
          const res = buildTicketPackage({ project: S.proj, ticketId: tid, baseUrl: location.origin + '/edt', bridgeConnected: Boolean(mb.enabled || mb.folderId || mb.lastSyncAt), bridgeFolder: mb.folderName || '' });
          return { ok: res.ok, resumen: res.ok ? res.pkg : { error: res.error }, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'ticket.proponer': async (datos, ctx) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const r = stageTicketProposal({ project: S.proj, proposal: datos?.proposal || datos, actor: ctx.actor || 'agente', authorized: true });
          if (!r.ok) return { ok: false, resumen: { code: r.code, error: r.error } };
          if (!r.idempotent) {
            S.proj = r.project;
            if (S.localMode) await localStore.saveProject(r.project);
            else await guardarTicket(r.ticket.id, { proposals: r.ticket.proposals, comment: 'Propuesta agente: ' + r.proposal.id }, 'Propuesta registrada');
            render({ resetScroll: false });
          }
          return { ok: true, resumen: r.receipt, flags: ['EDT', 'ACTUALIZAR', 'AUTO_AGENTE'] };
        },
        'ticket.propuesta.resolver': async (datos, ctx) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const r = resolveStagedProposal({ project: S.proj, ticketId: String(datos?.ticketId || S.tid || ''), proposalId: String(datos?.proposalId || ''), decision: String(datos?.decision || 'aprobar'), actor: ctx.actor || 'Propietario', isOwner: true, note: String(datos?.note || '') });
          if (!r.ok) return { ok: false, resumen: { code: r.code, error: r.error } };
          S.proj = r.project;
          if (S.localMode) await localStore.saveProject(r.project);
          else await guardarTicket(r.ticket.id, { proposals: r.ticket.proposals, files: r.ticket.files, proof: r.ticket.proof, notes: r.ticket.notes, comment: 'Propuesta ' + r.decision }, 'Propuesta ' + r.decision);
          render({ resetScroll: false });
          return { ok: true, resumen: { ticketId: r.ticket.id, decision: r.decision, revision: r.ticket.revision }, flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO'] };
        },
        'ticket.archivar': async (datos, ctx) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const r = archiveTicketSafe({ project: S.proj, ticketId: String(datos?.ticketId || S.tid || ''), reason: String(datos?.reason || ''), actor: ctx.actor || 'Propietario', isOwner: true, confirmed: Boolean(datos?.confirmed), allowWithDependents: Boolean(datos?.allowWithDependents) });
          if (!r.ok) return { ok: false, resumen: { code: r.code, error: r.error, dependents: r.dependents || [] } };
          S.proj = r.project;
          if (S.localMode) await localStore.saveProject(r.project);
          else await guardarTicket(r.ticket.id, { archived: true, archiveReason: r.ticket.archiveReason, comment: 'Archivado via JSON' }, 'Ticket archivado');
          render({ resetScroll: false });
          return { ok: true, resumen: { ticketId: r.ticket.id, archived: true }, flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO'] };
        },
        'ticket.restaurar': async (datos, ctx) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const r = restoreTicketSafe({ project: S.proj, ticketId: String(datos?.ticketId || S.tid || ''), actor: ctx.actor || 'Propietario', isOwner: true });
          if (!r.ok) return { ok: false, resumen: { code: r.code, error: r.error } };
          S.proj = r.project;
          if (S.localMode) await localStore.saveProject(r.project);
          else await guardarTicket(r.ticket.id, { archived: false, comment: 'Restaurado via JSON' }, 'Ticket restaurado');
          render({ resetScroll: false });
          return { ok: true, resumen: { ticketId: r.ticket.id, archived: false }, flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO'] };
        },
        'lote.previsualizar': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const q = readOfflineQueue(localStorage, offlineUid(), S.proj.project.id);
          const a = analyzeBatchImport({ rawInput: datos?.rawInput ?? datos?.tickets ?? '', existingTickets: S.proj.tickets || [], offlineQueue: q, onDuplicate: datos?.onDuplicate === 'update' ? 'update' : 'skip' });
          return { ok: a.canApply, resumen: { canApply: a.canApply, requiresAck: a.requiresAck, summary: a.summary, hardErrors: a.hardErrors, warnings: a.warnings, items: a.items.map(i => ({ id: i.id, classification: i.classification, effectiveAction: i.effectiveAction, missingDeps: i.missingDeps, diffs: i.fieldDiffs.map(d => d.field) })) }, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'lote.importar': async (datos, ctx) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const mode = datos?.onDuplicate === 'update' ? 'update' : 'skip';
          const q = readOfflineQueue(localStorage, offlineUid(), S.proj.project.id);
          const a = analyzeBatchImport({ rawInput: datos?.rawInput ?? datos?.tickets ?? '', existingTickets: S.proj.tickets || [], offlineQueue: q, onDuplicate: mode });
          if (!a.canApply) return { ok: false, resumen: { error: 'LOTE_BLOQUEADO', hardErrors: a.hardErrors } };
          if (a.requiresAck && !datos?.acknowledgeWarnings) return { ok: false, resumen: { error: 'CONFIRMACION_ADVERTENCIAS_REQUERIDA', warnings: a.warnings } };
          const opId = String(datos?.operationId || (crypto?.randomUUID ? crypto.randomUUID() : ('imp-' + Date.now().toString(36))));
          const revBefore = deriveBoardRevision(S.proj).label;
          let receipt;
          if (S.localMode || a.ticketsToSend.length === 0) {
            const res = applyBatchLocally({ project: S.proj, analysis: a, operationId: opId, actor: ctx.actor || 'agente' });
            if (S.localMode && (res.receipt.created + res.receipt.updated) > 0) { S.proj = res.project; await localStore.saveProject(S.proj); }
            receipt = res.receipt;
          } else {
            const r = await syncApi({ action: 'importarLoteEdt', projectId: spaceId(), requestId: opId, tickets: a.ticketsToSend, onDuplicate: mode });
            await abrirProyecto(S.proj.project.id, true);
            receipt = buildBatchReceipt({
              projectId: S.proj.project.id, operationId: opId, mode, boardRevisionBefore: revBefore, boardRevisionAfter: deriveBoardRevision(S.proj).label,
              createdIds: a.items.filter(i => i.effectiveAction === 'crear').map(i => i.id),
              updatedIds: a.items.filter(i => i.effectiveAction === 'actualizar' || i.effectiveAction === 'conflicto_actualizar').map(i => i.id),
              unchangedIds: a.items.filter(i => i.effectiveAction === 'sin_cambios').map(i => i.id),
              skippedIds: a.items.filter(i => i.effectiveAction === 'omitir').map(i => i.id),
              errors: Array.isArray(r?.errors) ? r.errors.map(String) : [], warnings: a.warnings.map(w => w.message)
            });
          }
          saveBatchReceipt(localStorage, offlineUid(), S.proj.project.id, receipt);
          render({ resetScroll: false });
          return { ok: true, resumen: receipt, flags: ['EDT', 'ACTUALIZAR', S.localMode ? 'OFFLINE' : 'NUBE', 'AUTO_AGENTE'] };
        },
        'cierre.consolidar': (datos) => {
          const fecha = String(datos?.fecha || new Date().toISOString().slice(0, 10)).slice(0, 10);
          const tks = Array.isArray(S.proj?.tickets) ? S.proj.tickets.filter(t => !t.archived) : [];
          const porEstado = {};
          for (const t of tks) {
            const st = normSt(t.state);
            porEstado[st] = (porEstado[st] || 0) + 1;
          }
          return { ok: true, resumen: { fecha, projectId: S.proj?.project?.id || null, totalTickets: tks.length, porEstado, nota: datos?.nota ? String(datos.nota).slice(0, 240) : null }, flags: ['EDT', 'CIERRE_DIARIO', S.localMode ? 'OFFLINE' : 'NUBE', 'VERIFICADO'] };
        }
      }
    });
  };
  if (window.GEOKATU_AGENT) registrarEdtEnBus(window.GEOKATU_AGENT);
  else {
    window.__GEOKATU_AGENT_QUEUE__ = window.__GEOKATU_AGENT_QUEUE__ || [];
    window.__GEOKATU_AGENT_QUEUE__.push(registrarEdtEnBus);
  }
}


window.__VK_EDT_BRIDGE__ = {
  getBoardContext() {
    const projects = (S.projects || []).map(p => ({ id: p.id, name: p.nombre || p.name || p.id }));
    const activeProjectId = S.proj?.project?.id || projects[0]?.id || '';
    const modules = S.proj?.tickets ? listModules(S.proj.tickets) : [];
    return { projects, activeProjectId, modules, localMode: !!S.localMode };
  },
  async loadProjectModules(pid) {
    if (pid && S.proj?.project?.id !== pid) {
      try { await abrirProyecto(pid, false); } catch {}
    }
    return S.proj?.tickets ? listModules(S.proj.tickets) : [];
  },
  async saveInspectionTicket({ projectId, title, mission = 'Interfaz', goal = '', criteria = [] } = {}) {
    const targetPid = projectId || S.proj?.project?.id || S.projects?.[0]?.id || '';
    if (!targetPid) return { ok: false, error: 'NO_PROJECT' };
    if (S.proj?.project?.id !== targetPid) {
      await abrirProyecto(targetPid, false);
    }
    if (!S.proj || S.proj.project?.id !== targetPid) {
      return { ok: false, error: 'PROJECT_LOAD_FAILED' };
    }
    const cleanTitle = String(title || '').trim().slice(0, 140) || 'Inspeccion visual videKode_';
    const cleanMission = String(mission || 'Interfaz').trim().slice(0, 80) || 'Interfaz';
    const cleanGoal = String(goal || '').trim();
    const cleanCriteria = Array.isArray(criteria) ? criteria.map(x => String(x || '').trim()).filter(Boolean).slice(0, 20) : [];
    const requestId = typeof crypto?.randomUUID === 'function'
      ? 'req_' + crypto.randomUUID().replace(/-/g, '')
      : 'req_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);

    const saveOfflineFallback = async (reasonMsg = '') => {
      const tkId = 'INS-' + Date.now().toString(36).toUpperCase().slice(-5);
      const locTk = {
        id: tkId, title: cleanTitle, goal: cleanGoal, mission: cleanMission,
        state: 'pendiente', revision: 1,
        criteria: cleanCriteria, checks: cleanCriteria.map(() => false), deps: []
      };
      if (S.localMode) {
        S.proj = {
          ...S.proj,
          tickets: [...(S.proj.tickets || []), locTk],
          events: [{ at: new Date().toISOString(), actorLabel: S.user?.displayName || 'Local', ticketId: tkId, event: 'Inspeccion guardada en local: ' + cleanTitle }, ...(S.proj.events || [])]
        };
        await localStore.saveProject(S.proj);
        S.localUpdatedAt = new Date().toISOString();
        return { ok: true, ticketId: tkId, projectId: targetPid, projectName: S.proj.project.name || targetPid, mode: 'local' };
      }
      const q = enqueueOfflineOp(localStorage, offlineUid(), targetPid, {
        kind: 'create_ticket',
        author: S.user?.displayName || S.user?.email || 'Local',
        ticket: locTk
      });
      recordOriginEntry(localStorage, offlineUid(), targetPid, {
        source: 'offline_usuario', action: 'queue_offline', ticketId: tkId,
        actor: S.user?.displayName || S.user?.email || 'Local',
        summary: 'Inspeccion en cola offline: ' + cleanTitle, syncedToServer: false
      });
      applyLocalProjectUpdate(applyOpsToProject(S.proj, [q[q.length - 1]]));
      S.localUpdatedAt = new Date().toISOString();
      return { ok: true, ticketId: tkId, projectId: targetPid, projectName: S.proj.project.name || targetPid, mode: 'offline_queue', note: reasonMsg };
    };

    if (S.localMode || navigator.onLine === false) {
      return await saveOfflineFallback();
    }
    try {
      const r = await syncApi({
        action: 'crearTicketEdt',
        projectId: spaceId(),
        requestId,
        ticket: {
          title: cleanTitle,
          goal: cleanGoal,
          mission: cleanMission,
          criteria: cleanCriteria,
          deps: []
        }
      });
      const newId = r?.ticketId || ('INS-' + Date.now().toString(36).toUpperCase().slice(-5));
      S.tid = newId;
      await abrirProyecto(targetPid, false);
      return { ok: true, ticketId: newId, projectId: targetPid, projectName: S.proj?.project?.name || targetPid, mode: 'cloud' };
    } catch (e) {
      return await saveOfflineFallback(String(e?.message || ''));
    }
  },
  async openTicket(projectId, ticketId) {
    if (projectId && S.proj?.project?.id !== projectId) {
      await abrirProyecto(projectId, false);
    }
    S.view = 'proyecto';
    if (ticketId) { S.tid = ticketId; S.projDetailOpen = true; }
    render({ resetScroll: false });
  }
};
