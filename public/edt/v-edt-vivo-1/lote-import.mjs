// Capa 2 EDT: Motor de previsualizacion, validacion de grafo y recibo de importacion JSON incremental (EDT-OPS-02)
import { computeDependencyStatus, normState } from './hierarchy.mjs';
import { deriveBoardRevision } from './sync-estado.mjs';

const VALID_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const DIFF_FIELDS = ['title', 'goal', 'mission', 'state', 'deps', 'criteria', 'notes', 'ticketType', 'meta'];

function stableJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
}

function normStrList(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.map((x) => String(x || '').trim()).filter(Boolean);
}

function normFieldValue(field, val) {
  if (field === 'state') return normState(val);
  if (field === 'deps') return [...new Set(normStrList(val))].sort();
  if (field === 'criteria') return normStrList(val);
  if (field === 'meta') return (val && typeof val === 'object' && !Array.isArray(val)) ? val : {};
  if (field === 'ticketType') return String(val || 'general').trim() || 'general';
  if (field === 'mission') return String(val || 'General').trim() || 'General';
  return String(val ?? '').trim();
}

function summarizeVal(v) {
  if (Array.isArray(v)) return v.length ? v.join(', ') : '—';
  if (v && typeof v === 'object') {
    const ks = Object.keys(v);
    return ks.length ? ks.map((k) => `${k}=${String(v[k])}`).join(' · ') : '—';
  }
  const s = String(v ?? '').trim();
  if (!s) return '—';
  return s.length > 90 ? s.slice(0, 87) + '…' : s;
}

export function normalizeIncomingTicket(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = String(raw.id || '').trim();
  const out = { id };
  if ('title' in raw) out.title = String(raw.title || '').trim();
  if ('goal' in raw) out.goal = String(raw.goal || '').trim();
  if ('mission' in raw) out.mission = String(raw.mission || '').trim() || 'General';
  if ('state' in raw) out.state = normState(raw.state);
  if ('deps' in raw) out.deps = [...new Set(normStrList(raw.deps))];
  if ('criteria' in raw) out.criteria = normStrList(raw.criteria);
  if ('notes' in raw) out.notes = String(raw.notes || '').trim();
  if ('proof' in raw) out.proof = String(raw.proof || '').trim();
  if ('ticketType' in raw) out.ticketType = String(raw.ticketType || '').trim() || 'general';
  if ('meta' in raw && raw.meta && typeof raw.meta === 'object' && !Array.isArray(raw.meta)) out.meta = { ...raw.meta };
  if ('checks' in raw && Array.isArray(raw.checks)) out.checks = raw.checks.map(Boolean);
  if ('files' in raw && Array.isArray(raw.files)) out.files = [...raw.files];
  if ('revision' in raw && Number.isFinite(Number(raw.revision))) out.revision = Number(raw.revision);
  if ('baseRevision' in raw && Number.isFinite(Number(raw.baseRevision))) out.baseRevision = Number(raw.baseRevision);
  return out;
}

export function computeTicketFieldDiffs(existing, incoming) {
  const diffs = [];
  for (const field of DIFF_FIELDS) {
    if (!(field in incoming)) continue;
    const before = normFieldValue(field, existing?.[field]);
    const after = normFieldValue(field, incoming[field]);
    if (stableJson(before) !== stableJson(after)) {
      diffs.push({
        field,
        before,
        after,
        beforeText: summarizeVal(before),
        afterText: summarizeVal(after)
      });
    }
  }
  return diffs;
}

export function analyzeBatchImport({
  rawInput,
  existingTickets = [],
  offlineQueue = [],
  onDuplicate = 'skip',
  maxTickets = 200
} = {}) {
  const hardErrors = [];
  const warnings = [];
  let parsedData = null;

  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { valid: false, canApply: false, requiresAck: false, empty: true, hardErrors: [], warnings: [], items: [], summary: null, ticketsToSend: [] };
    }
    try {
      parsedData = JSON.parse(trimmed);
    } catch (e) {
      hardErrors.push({ code: 'INVALID_JSON', message: 'JSON mal formado: ' + String(e?.message || 'error de sintaxis') });
      return { valid: false, canApply: false, requiresAck: false, empty: false, hardErrors, warnings, items: [], summary: null, ticketsToSend: [] };
    }
  } else {
    parsedData = rawInput;
  }

  const rawList = Array.isArray(parsedData)
    ? parsedData
    : (Array.isArray(parsedData?.tickets) ? parsedData.tickets : null);

  if (!rawList || !rawList.length) {
    hardErrors.push({ code: 'EMPTY_BATCH', message: 'El JSON debe incluir un arreglo no vacío en tickets[] o en la raíz.' });
    return { valid: false, canApply: false, requiresAck: false, empty: false, hardErrors, warnings, items: [], summary: null, ticketsToSend: [] };
  }
  if (rawList.length > maxTickets) {
    hardErrors.push({ code: 'MAX_EXCEEDED', message: `El lote supera el máximo permitido (${rawList.length}/${maxTickets}).` });
    return { valid: false, canApply: false, requiresAck: false, empty: false, hardErrors, warnings, items: [], summary: null, ticketsToSend: [] };
  }

  const existingMap = new Map((Array.isArray(existingTickets) ? existingTickets : []).map((t) => [String(t?.id || '').trim(), t]));
  const offlineTouched = new Set(
    (Array.isArray(offlineQueue) ? offlineQueue : [])
      .map((op) => String(op?.ticketId || op?.ticket?.id || '').trim())
      .filter(Boolean)
  );

  const seenInFile = new Set();
  const normalized = [];

  rawList.forEach((raw, idx) => {
    const tk = normalizeIncomingTicket(raw);
    if (!tk) {
      hardErrors.push({ code: 'INVALID_ROW', index: idx, message: `Fila #${idx + 1}: objeto de tarea inválido.` });
      return;
    }
    if (!tk.id || !VALID_ID_RE.test(tk.id)) {
      hardErrors.push({ code: 'INVALID_ID', index: idx, ticketId: tk.id, message: `Fila #${idx + 1}: ID inválido "${tk.id || '(vacío)'}". Usa solo letras, números, ".", "_" o "-".` });
      return;
    }
    if (seenInFile.has(tk.id)) {
      hardErrors.push({ code: 'DUP_IN_FILE', index: idx, ticketId: tk.id, message: `ID repetido dentro del mismo archivo: ${tk.id}.` });
      return;
    }
    seenInFile.add(tk.id);

    const isNew = !existingMap.has(tk.id);
    if (isNew && !String(tk.title || '').trim()) {
      hardErrors.push({ code: 'MISSING_TITLE', index: idx, ticketId: tk.id, message: `Tarea nueva ${tk.id} sin título.` });
      return;
    }
    normalized.push(tk);
  });

  // Simular tablero resultante para detectar dependencias ausentes y ciclos en el grafo combinado
  const mergedMap = new Map(existingMap);
  for (const tk of normalized) {
    if (!mergedMap.has(tk.id)) {
      mergedMap.set(tk.id, { state: 'pendiente', revision: 1, criteria: [], checks: [], deps: [], ...tk });
    } else if (onDuplicate === 'update') {
      mergedMap.set(tk.id, { ...mergedMap.get(tk.id), ...tk, id: tk.id });
    }
  }
  const mergedDepMap = computeDependencyStatus([...mergedMap.values()]);

  const items = [];
  const missingDepsList = [];
  const cycleSet = new Set();
  const cyclesList = [];
  const ticketsToSend = [];

  for (const tk of normalized) {
    const existing = existingMap.get(tk.id) || null;
    const depInfo = mergedDepMap.get(tk.id);
    const declaredDeps = Array.isArray(tk.deps) ? tk.deps : (Array.isArray(existing?.deps) ? existing.deps : []);
    const selfDep = declaredDeps.includes(tk.id);
    const missingDeps = declaredDeps.filter((d) => d !== tk.id && !mergedMap.has(d));
    const validDeps = declaredDeps.filter((d) => d !== tk.id && mergedMap.has(d));

    for (const md of missingDeps) {
      missingDepsList.push({ ticketId: tk.id, depId: md });
    }

    if (selfDep || depInfo?.hasCycle) {
      const path = selfDep ? [tk.id, tk.id] : depInfo.cyclePath;
      const sig = path.join('->');
      if (!cycleSet.has(sig)) {
        cycleSet.add(sig);
        cyclesList.push({ ticketId: tk.id, path });
        hardErrors.push({ code: 'DEP_CYCLE', ticketId: tk.id, path, message: `Ciclo de dependencias detectado: ${path.join(' → ')}.` });
      }
    }

    let classification = 'alta';
    let fieldDiffs = [];
    const conflictReasons = [];

    if (existing) {
      fieldDiffs = computeTicketFieldDiffs(existing, tk);
      if (fieldDiffs.length === 0) {
        classification = 'sin_cambios';
      } else {
        const localRev = Number(existing.revision || 1);
        const inBaseRev = Number(tk.baseRevision ?? tk.revision ?? 0);
        if (offlineTouched.has(tk.id)) conflictReasons.push('tiene edición local pendiente en cola offline');
        if (inBaseRev > 0 && localRev > inBaseRev) conflictReasons.push(`revisión local (${localRev}) > revisión base del lote (${inBaseRev})`);
        if (normState(existing.state) !== 'pendiente' && 'state' in tk && normState(tk.state) !== normState(existing.state)) {
          conflictReasons.push(`cambio de estado local (${normState(existing.state)} → ${normState(tk.state)})`);
        }
        if (existing.proof && 'proof' in tk && String(tk.proof || '') !== String(existing.proof || '')) {
          conflictReasons.push('reemplazaría evidencia/prueba local existente');
        }
        classification = conflictReasons.length ? 'conflicto' : 'actualizacion';
      }
    }

    let effectiveAction = 'crear';
    if (classification === 'alta') {
      effectiveAction = 'crear';
      ticketsToSend.push(tk);
    } else if (classification === 'sin_cambios') {
      effectiveAction = 'sin_cambios';
    } else if (onDuplicate === 'update') {
      effectiveAction = classification === 'conflicto' ? 'conflicto_actualizar' : 'actualizar';
      ticketsToSend.push(tk);
    } else {
      effectiveAction = 'omitir';
    }

    items.push({
      id: tk.id,
      title: tk.title || existing?.title || tk.id,
      state: tk.state || existing?.state || 'pendiente',
      existingState: existing ? normState(existing.state) : null,
      classification,
      effectiveAction,
      fieldDiffs,
      conflictReasons,
      deps: declaredDeps,
      validDeps,
      missingDeps,
      hasCycle: Boolean(selfDep || depInfo?.hasCycle),
      cyclePath: selfDep ? [tk.id, tk.id] : (depInfo?.cyclePath || []),
      ticket: tk
    });
  }

  if (missingDepsList.length) {
    warnings.push({
      code: 'MISSING_DEPS',
      count: missingDepsList.length,
      details: missingDepsList,
      message: `${missingDepsList.length} dependencia(s) ausente(s) en tablero y lote: ${missingDepsList.map((m) => `${m.ticketId}→${m.depId}`).join(', ')}.`
    });
  }

  const activeConflicts = items.filter((i) => i.effectiveAction === 'conflicto_actualizar');
  if (activeConflicts.length) {
    warnings.push({
      code: 'LOCAL_CONFLICT',
      count: activeConflicts.length,
      ids: activeConflicts.map((i) => i.id),
      message: `${activeConflicts.length} tarea(s) con conflicto respecto a edición local: ${activeConflicts.map((i) => i.id).join(', ')}.`
    });
  }

  const summary = {
    total: items.length,
    created: items.filter((i) => i.effectiveAction === 'crear').length,
    updated: items.filter((i) => i.effectiveAction === 'actualizar' || i.effectiveAction === 'conflicto_actualizar').length,
    unchanged: items.filter((i) => i.effectiveAction === 'sin_cambios').length,
    skipped: items.filter((i) => i.effectiveAction === 'omitir').length,
    conflicts: items.filter((i) => i.classification === 'conflicto').length,
    missingDepsCount: missingDepsList.length,
    cyclesCount: cyclesList.length
  };

  const valid = hardErrors.length === 0 && items.length > 0;
  const canApply = valid;
  const requiresAck = valid && warnings.length > 0;

  return {
    valid,
    canApply,
    requiresAck,
    empty: false,
    onDuplicate,
    hardErrors,
    warnings,
    missingDeps: missingDepsList,
    cycles: cyclesList,
    items,
    summary,
    tickets: normalized,
    ticketsToSend
  };
}

export function applyBatchLocally({ project, analysis, operationId = '', actor = 'Local' }) {
  if (!analysis || !analysis.canApply) {
    throw new Error('Lote bloqueado por errores de validación.');
  }
  const revBefore = deriveBoardRevision(project).label;
  const map = new Map((Array.isArray(project?.tickets) ? project.tickets : []).map((t) => [String(t.id), t]));
  const createdIds = [];
  const updatedIds = [];
  const unchangedIds = [];
  const skippedIds = [];

  for (const item of analysis.items) {
    const tid = item.id;
    if (item.effectiveAction === 'crear') {
      const tk = {
        state: 'pendiente',
        revision: 1,
        criteria: [],
        checks: Array.isArray(item.ticket.criteria) ? item.ticket.criteria.map(() => false) : [],
        deps: [],
        notes: '',
        proof: '',
        files: [],
        ...item.ticket,
        id: tid
      };
      map.set(tid, tk);
      createdIds.push(tid);
    } else if (item.effectiveAction === 'actualizar' || item.effectiveAction === 'conflicto_actualizar') {
      const prev = map.get(tid);
      const { revision: _r, baseRevision: _br, ...safeIncoming } = item.ticket;
      const merged = {
        ...prev,
        ...safeIncoming,
        id: tid,
        revision: Number(prev?.revision || 1) + 1
      };
      map.set(tid, merged);
      updatedIds.push(tid);
    } else if (item.effectiveAction === 'sin_cambios') {
      unchangedIds.push(tid);
    } else {
      skippedIds.push(tid);
    }
  }

  const changedCount = createdIds.length + updatedIds.length;
  const nextEvents = changedCount > 0
    ? [{
        at: new Date().toISOString(),
        actorLabel: actor,
        event: `Lote JSON (+${createdIds.length} nuevas, ~${updatedIds.length} actualizadas, =${unchangedIds.length} sin cambios)`
      }, ...(project?.events || [])]
    : (project?.events || []);

  const nextProject = {
    ...project,
    tickets: [...map.values()],
    events: nextEvents
  };
  const revAfter = deriveBoardRevision(nextProject).label;

  const receipt = buildBatchReceipt({
    projectId: project?.project?.id || '',
    operationId,
    mode: analysis.onDuplicate,
    boardRevisionBefore: revBefore,
    boardRevisionAfter: revAfter,
    createdIds,
    updatedIds,
    unchangedIds,
    skippedIds,
    errors: [],
    warnings: analysis.warnings.map((w) => w.message)
  });

  return { project: nextProject, receipt };
}

export function buildBatchReceipt({
  projectId = '',
  operationId = '',
  mode = 'skip',
  at = '',
  boardRevisionBefore = '',
  boardRevisionAfter = '',
  createdIds = [],
  updatedIds = [],
  unchangedIds = [],
  skippedIds = [],
  errors = [],
  warnings = []
} = {}) {
  const allIds = [...new Set([...createdIds, ...updatedIds, ...unchangedIds, ...skippedIds])];
  return {
    protocol: 'EDT-BATCH-RECEIPT/1',
    projectId: String(projectId),
    operationId: String(operationId || ('imp-' + Date.now().toString(36))),
    at: at || new Date().toISOString(),
    mode: String(mode),
    boardRevisionBefore: String(boardRevisionBefore),
    boardRevisionAfter: String(boardRevisionAfter),
    total: allIds.length,
    created: createdIds.length,
    updated: updatedIds.length,
    unchanged: unchangedIds.length,
    skipped: skippedIds.length,
    ids: allIds,
    createdIds: [...createdIds],
    updatedIds: [...updatedIds],
    unchangedIds: [...unchangedIds],
    skippedIds: [...skippedIds],
    errors: [...errors],
    warnings: [...warnings]
  };
}
