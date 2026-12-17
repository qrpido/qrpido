import {
  normalizeAssignees, readOfflineQueue, enqueueOfflineOp, removeOfflineOps,
  applyOpsToProject, buildDeltaPacket, reconcileDeltaPacket
} from './offline-deltas.mjs?v=gk60b';

export function isNetworkOfflineError(err) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const st = Number(err?.status || err?.code || 0);
  if (st >= 400 && st < 600) return false;
  const msg = String(err?.message || err?.error || err || '');
  return err instanceof TypeError || /failed to fetch|network|offline|load failed|timeout|abort/i.test(msg);
}

export async function flushOfflineQueue({ storage, uid, projectId, spaceId, syncApi }) {
  const ops = readOfflineQueue(storage, uid, projectId);
  if (!ops.length) return { synced: 0, remaining: 0, errors: [] };
  const done = [], errors = [];
  for (const op of ops) {
    try {
      if (op.kind === 'create_ticket' && op.ticket) {
        const assignees = normalizeAssignees(op.ticket.assignees);
        await syncApi({ action: 'crearTicketEdt', projectId: spaceId, ticket: { ...op.ticket, ...(assignees.length ? { assignees } : {}) } });
      } else if (op.kind === 'update_ticket' && op.ticketId) {
        await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId, ticketId: op.ticketId, patch: op.patch || {} });
      } else if (op.kind === 'assign_ticket' && op.ticketId) {
        const assignees = normalizeAssignees(op.patch?.assignees);
        const lbls = assignees.map(a => a.label).join(', ');
        await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId, ticketId: op.ticketId, patch: { assignees, comment: lbls ? 'Equipo asignado: ' + lbls : 'Asignación limpiada' } });
      }
      done.push(op.opId);
    } catch (e) {
      errors.push({ opId: op.opId, error: String(e?.message || e?.error || e) });
      if (isNetworkOfflineError(e)) break;
    }
  }
  const left = done.length ? removeOfflineOps(storage, uid, projectId, done) : ops;
  return { synced: done.length, remaining: left.length, errors };
}

export function openOfflineDeltaModal({ el, openModal, toast, lang = 'es', project, uid, author = 'Propietario', storage, onLocalProject, onSyncNow }) {
  const isEn = lang === 'en';
  let curProject = project;
  const pid = curProject?.project?.id || '';
  const tickets = Array.isArray(curProject?.tickets) ? curProject.tickets : [];
  const queue = readOfflineQueue(storage, uid, pid);
  const statusEl = el('p', { cls: 'muted', style: 'margin:0' }, isEn
    ? `Pending offline ops: ${queue.length}`
    : `Cambios locales pendientes: ${queue.length}`);

  const syncBtn = el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
    syncBtn.disabled = true;
    try { await onSyncNow?.(); close(); } finally { syncBtn.disabled = false; }
  } } }, isEn ? 'Sync cloud' : 'Sincronizar nube');

  const outBox = el('textarea', { rows: '3', placeholder: isEn ? 'Signed EDT-DELTA/1 packet will appear here...' : 'Aquí aparecerá el paquete firmado EDT-DELTA/1...' });
  const expBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    const ops = readOfflineQueue(storage, uid, pid);
    if (!ops.length) return toast(isEn ? 'No pending local changes to pack.' : 'No hay cambios locales pendientes para empaquetar.');
    const pkt = await buildDeltaPacket({ projectId: pid, author, ops });
    const raw = JSON.stringify(pkt, null, 2);
    outBox.value = raw;
    try { await navigator.clipboard?.writeText(raw); } catch {}
    try {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([raw], { type: 'application/json' })), download: `delta-${pid.slice(0, 10)}-${pkt.sha256.slice(0, 8)}.json` });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    } catch {}
    toast((isEn ? 'Delta ready · SHA-256: ' : 'Delta listo · SHA-256: ') + pkt.sha256.slice(0, 12));
  } } }, isEn ? 'Export Delta (SHA-256)' : 'Exportar Delta (SHA-256)');

  let selTid = tickets[0]?.id || '';
  const tkStrip = el('div', { cls: 'h-scroll zt-type-strip' });
  const asgIn = el('input', { type: 'text', placeholder: isEn ? 'Names or agents separated by commas' : 'Personas o agentes separados por comas' });
  const syncAsgInput = () => {
    const cur = (curProject?.tickets || tickets).find(t => t.id === selTid);
    asgIn.value = Array.isArray(cur?.assignees) ? cur.assignees.map(a => a.label).join(', ') : (cur?.responsable || '');
  };
  const drawTkChips = () => tkStrip.replaceChildren(...tickets.map(t => el('button', { type: 'button', cls: 'chip' + (selTid === t.id ? ' on' : ''), 'aria-pressed': selTid === t.id, on: { click: () => { selTid = t.id; drawTkChips(); syncAsgInput(); } } }, t.id)));
  drawTkChips(); syncAsgInput();
  const tkSel = tkStrip;
  const asgBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
    if (!selTid) return;
    const list = normalizeAssignees(asgIn.value);
    const cur = (curProject?.tickets || tickets).find(t => t.id === selTid);
    const nextOps = enqueueOfflineOp(storage, uid, pid, { kind: 'assign_ticket', ticketId: selTid, baseRev: cur?.revision || 1, author, patch: { assignees: list, replaceAssignees: true } });
    curProject = applyOpsToProject(curProject, [nextOps[nextOps.length - 1]]);
    onLocalProject?.(curProject);
    toast(isEn ? `Assigned (${list.length}) locally` : `Asignación guardada (${list.length}) en local`);
    close();
  } } }, isEn ? 'Save team assignment' : 'Guardar asignación');

  const inBox = el('textarea', { rows: '3', placeholder: isEn ? 'Paste EDT-DELTA/1 JSON or load file...' : 'Pega aquí JSON EDT-DELTA/1 o carga archivo...' });
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true, on: { change: async e => {
    const f = e.target.files?.[0]; if (f) inBox.value = await f.text();
  } } });
  const repEl = el('div', { cls: 'muted', style: 'font-size:.82rem' });
  const impBtn = el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
    try {
      const pkt = JSON.parse(inBox.value.trim());
      const res = await reconcileDeltaPacket(curProject, pkt);
      if (!res.ok) return toast((isEn ? 'Rejected: ' : 'Rechazado: ') + res.error);
      if (res.applied.length) {
        for (const aop of res.appliedOps || []) enqueueOfflineOp(storage, uid, pid, aop);
        curProject = res.project;
        onLocalProject?.(curProject);
        const qLen = readOfflineQueue(storage, uid, pid).length;
        statusEl.textContent = isEn ? 'Pending offline ops: ' + qLen : 'Cambios locales pendientes: ' + qLen;
      }
      repEl.textContent = isEn
        ? `Applied: ${res.applied.length} · Skipped: ${res.skipped.length} · Conflicts preserved: ${res.conflicts.length}`
        : `Aplicadas: ${res.applied.length} · Omitidas: ${res.skipped.length} · Conflictos protegidos: ${res.conflicts.length}`;
      toast(repEl.textContent);
    } catch { toast(isEn ? 'Invalid JSON packet' : 'Paquete JSON inválido'); }
  } } }, isEn ? 'Verify SHA-256 & reconcile' : 'Verificar SHA-256 y conciliar');

  const close = openModal(isEn ? 'Offline · Delta & Team' : 'Offline · Paquetes Delta y Equipo', el('div', { cls: 'stack' },
    statusEl,
    el('div', { cls: 'row-gap' }, syncBtn, expBtn),
    outBox,
    el('div', { cls: 'ev-item stack' },
      el('strong', {}, isEn ? 'Multi-assignee (works offline)' : 'Asignación múltiple (funciona offline)'),
      tkSel, asgIn, asgBtn
    ),
    el('div', { cls: 'ev-item stack' },
      el('strong', {}, isEn ? 'Reconcile incoming Delta (EDT-DELTA/1)' : 'Conciliar paquete Delta entrante (EDT-DELTA/1)'),
      el('div', { cls: 'row-gap' }, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => fileIn.click() } }, isEn ? 'Load .json' : 'Cargar .json'), impBtn),
      fileIn, inBox, repEl
    )
  ));
}
