// Capa 4 EDT: Paquete portatil por ticket (EDT-TICKET-PKG/1), propuestas idempotentes con control de revision
// (EDT-TICKET-PROPOSAL/1), deep-link y archivo reversible con integridad referencial (EDT-OPS-06 + EDT-AGENTE-01).
import { computeDependencyStatus, normState } from './hierarchy.mjs';
import { deriveBoardRevision } from './sync-estado.mjs';
import { sanitizeAnchorText, sanitizeVisualAnchor } from './inspector-anchor.mjs';

const SECRET_RE = /(Bearer\s+[A-Za-z0-9._~+/=-]{8,}|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{6,}|\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{12,})\b)/i;
const SECRET_KEY_RE = /(token|secret|password|passwd|api_?key|authorization|cookie|private_?key|credential)/i;

function fnv1aHex(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function stableJson(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableJson).join(',') + ']';
  const keys = Object.keys(v).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + stableJson(v[k])).join(',') + '}';
}

export function containsSecretData(value, depth = 0) {
  if (depth > 8 || value == null) return false;
  if (typeof value === 'string') return SECRET_RE.test(value);
  if (Array.isArray(value)) return value.some((v) => containsSecretData(v, depth + 1));
  if (typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) {
      if (SECRET_KEY_RE.test(k) && v != null && String(v).trim() !== '') return true;
      if (containsSecretData(v, depth + 1)) return true;
    }
  }
  return false;
}

function sanitizeMeta(meta) {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return {};
  const out = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SECRET_KEY_RE.test(k)) continue;
    if (typeof v === 'string') out[k] = sanitizeAnchorText(v, 240);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v)) out[k] = v.slice(0, 20).map((x) => (typeof x === 'string' ? sanitizeAnchorText(x, 120) : x));
  }
  return out;
}

function sanitizeVisualLinks(links = []) {
  if (!Array.isArray(links)) return [];
  return links.slice(0, 12).map((vl) => {
    const clean = {
      ...(vl?.id ? { id: String(vl.id).slice(0, 64) } : {}),
      selector: sanitizeAnchorText(vl?.selector || '', 260),
      path: sanitizeAnchorText(vl?.path || '', 200),
      view: sanitizeAnchorText(vl?.view || '', 60),
      componentId: sanitizeAnchorText(vl?.componentId || '', 120),
      label: sanitizeAnchorText(vl?.label || '', 120),
      note: sanitizeAnchorText(vl?.note || '', 400),
      frameChain: Array.isArray(vl?.frameChain) ? vl.frameChain.slice(0, 8).map((f) => sanitizeAnchorText(f, 120)).filter(Boolean) : [],
      ...(vl?.version ? { version: sanitizeAnchorText(vl.version, 48) } : {}),
      ...(vl?.supersedes ? { supersedes: sanitizeAnchorText(vl.supersedes, 64) } : {})
    };
    if (vl?.anchor) {
      const a = sanitizeVisualAnchor(vl.anchor);
      if (a) clean.anchor = a;
    }
    if (vl?.regionRect && typeof vl.regionRect === 'object') clean.regionRect = vl.regionRect;
    return clean;
  });
}

export function buildTicketDeepLink({ baseUrl = '/edt', projectId = '', ticketId = '' } = {}) {
  const base = String(baseUrl || '/edt').split(/[?#]/, 1)[0] || '/edt';
  const params = new URLSearchParams();
  if (projectId) params.set('project', String(projectId).trim());
  if (ticketId) params.set('ticket', String(ticketId).trim());
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

export function parseTicketDeepLink(search = '') {
  const raw = String(search || '').trim();
  if (!raw) return { projectId: '', ticketId: '' };
  const qs = raw.startsWith('?') ? raw.slice(1) : (raw.includes('?') ? raw.split('?')[1].split('#')[0] : raw);
  const p = new URLSearchParams(qs);
  return {
    projectId: String(p.get('project') || p.get('projectId') || '').trim().slice(0, 120),
    ticketId: String(p.get('ticket') || p.get('ticketId') || '').trim().slice(0, 120)
  };
}

export function buildTicketPackage({
  project = null,
  ticketId = '',
  baseUrl = '/edt',
  bridgeConnected = false,
  bridgeFolder = '',
  operationId = ''
} = {}) {
  const pid = String(project?.project?.id || '').trim();
  const tickets = Array.isArray(project?.tickets) ? project.tickets : [];
  const ticket = tickets.find((t) => t.id === ticketId);
  if (!pid || !ticket) {
    return { ok: false, error: 'TICKET_O_PROYECTO_NO_ENCONTRADO' };
  }
  const activeTickets = tickets.filter((t) => !t.archived);
  const depMap = computeDependencyStatus(activeTickets);
  const depInfo = depMap.get(ticket.id) || null;
  const boardRev = deriveBoardRevision(project);
  const opId = String(operationId || ('pkg-' + fnv1aHex(`${pid}:${ticket.id}:${ticket.revision || 1}:${Date.now()}`)));

  const pkg = {
    protocol: 'EDT-TICKET-PKG/1',
    exportedAt: new Date().toISOString(),
    operationId: opId,
    projectId: pid,
    projectName: sanitizeAnchorText(project?.project?.name || project?.project?.nombre || pid, 120),
    boardRevision: boardRev.label,
    deepLink: buildTicketDeepLink({ baseUrl, projectId: pid, ticketId: ticket.id }),
    bridge: {
      connected: Boolean(bridgeConnected),
      mode: bridgeConnected ? 'drive_bridge' : 'manual_json',
      ...(bridgeConnected && bridgeFolder ? { folderName: sanitizeAnchorText(bridgeFolder, 80) } : {}),
      fallbackManual: 'Pegar/importar EDT-TICKET-PROPOSAL/1 en el detalle del ticket o vía GEOKATU_AGENT.exec({ op: "ticket.proponer", ... }).'
    },
    ticket: {
      id: ticket.id,
      baseRevision: Number(ticket.revision || 1),
      title: sanitizeAnchorText(ticket.title || '', 200),
      goal: sanitizeAnchorText(ticket.goal || '', 1800),
      mission: sanitizeAnchorText(ticket.mission || 'General', 160),
      state: normState(ticket.state),
      archived: Boolean(ticket.archived),
      ticketType: String(ticket.ticketType || 'general'),
      criteria: Array.isArray(ticket.criteria) ? ticket.criteria.map((c) => sanitizeAnchorText(c, 260)) : [],
      checks: Array.isArray(ticket.checks) ? ticket.checks.map(Boolean) : [],
      deps: Array.isArray(ticket.deps) ? ticket.deps.map((d) => String(d).trim()).filter(Boolean) : [],
      availability: depInfo ? {
        isAvailable: depInfo.isAvailable,
        executionCategory: depInfo.executionCategory,
        blockingDetails: depInfo.blockingDetails || []
      } : null,
      notes: sanitizeAnchorText(ticket.notes || '', 800),
      files: Array.isArray(ticket.files) ? ticket.files.slice(0, 30).map((f) => sanitizeAnchorText(typeof f === 'string' ? f : (f?.name || f?.title || ''), 180)).filter(Boolean) : [],
      visualLinks: sanitizeVisualLinks(ticket.visualLinks || []),
      meta: sanitizeMeta(ticket.meta)
    },
    returnContract: {
      protocol: 'EDT-TICKET-PROPOSAL/1',
      requiredFields: ['protocol', 'operationId', 'projectId', 'ticketId', 'baseRevision', 'summary'],
      optionalFields: ['author', 'patch', 'files', 'evidence', 'mockup'],
      rules: [
        'Dirigido exclusivamente a este projectId y ticketId; nunca modifica otros tickets.',
        'baseRevision debe coincidir con ticket.baseRevision o se rechaza con CONFLICTO_REVISION_OBSOLETA.',
        'Mismo operationId + mismo contenido es idempotente; la propuesta queda en estado pendiente_aprobacion hasta revision del propietario.',
        'Prohibido incluir secretos, tokens o credenciales.'
      ]
    }
  };

  return { ok: true, pkg };
}

export function stageTicketProposal({
  project = null,
  proposal = null,
  actor = 'agente',
  authorized = true
} = {}) {
  if (!authorized) {
    return { ok: false, code: 'NO_AUTORIZADO', error: 'Cuenta no autorizada para proponer cambios sobre este ticket.' };
  }
  if (!project || !project.project?.id || !Array.isArray(project.tickets)) {
    return { ok: false, code: 'PROYECTO_INVALIDO', error: 'No hay proyecto abierto.' };
  }
  let p = proposal;
  if (typeof p === 'string') {
    try { p = JSON.parse(p); } catch {
      return { ok: false, code: 'JSON_INVALIDO', error: 'El paquete de propuesta no es JSON válido.' };
    }
  }
  if (!p || typeof p !== 'object' || Array.isArray(p)) {
    return { ok: false, code: 'PROPUESTA_INVALIDA', error: 'Objeto de propuesta inválido.' };
  }
  if (p.protocol && p.protocol !== 'EDT-TICKET-PROPOSAL/1') {
    return { ok: false, code: 'PROTOCOLO_NO_SOPORTADO', error: 'Protocolo esperado: EDT-TICKET-PROPOSAL/1.' };
  }
  if (containsSecretData(p)) {
    return { ok: false, code: 'SECRETO_BLOQUEADO_EN_PAYLOAD', error: 'Se bloqueó la propuesta por contener posibles credenciales o secretos.' };
  }

  const pid = String(project.project.id).trim();
  const targetPid = String(p.projectId || '').trim();
  if (targetPid && targetPid !== pid) {
    return { ok: false, code: 'PROYECTO_NO_COINCIDE', error: `La propuesta pertenece a ${targetPid}, no a ${pid}.` };
  }

  const tid = String(p.ticketId || '').trim();
  const idx = project.tickets.findIndex((t) => t.id === tid);
  if (!tid || idx === -1) {
    return { ok: false, code: 'TICKET_NO_ENCONTRADO', error: `Ticket no encontrado: ${tid || '(vacío)'}.` };
  }
  const target = project.tickets[idx];
  if (target.archived) {
    return { ok: false, code: 'TICKET_ARCHIVADO', error: `El ticket ${tid} está archivado; restáuralo antes de adjuntar propuestas.` };
  }

  const opId = String(p.operationId || '').trim();
  if (!opId) {
    return { ok: false, code: 'OPERATION_ID_REQUERIDO', error: 'operationId es obligatorio para garantizar idempotencia.' };
  }

  const summary = sanitizeAnchorText(p.summary || '', 400);
  if (!summary) {
    return { ok: false, code: 'RESUMEN_REQUERIDO', error: 'summary es obligatorio en la propuesta.' };
  }

  const expectedBaseRev = Number(p.baseRevision);
  const currentRev = Number(target.revision || 1);
  if (!Number.isFinite(expectedBaseRev) || expectedBaseRev <= 0) {
    return { ok: false, code: 'BASE_REVISION_REQUERIDA', error: 'baseRevision es obligatoria para controlar conflictos.' };
  }

  // Normalizar contenido verificable para idempotencia
  const safePatch = {};
  if (p.patch && typeof p.patch === 'object' && !Array.isArray(p.patch)) {
    for (const k of ['title', 'goal', 'notes', 'proof', 'criteria', 'deps']) {
      if (k in p.patch) safePatch[k] = p.patch[k];
    }
  }
  const safeFiles = Array.isArray(p.files) ? p.files.slice(0, 30).map((f) => sanitizeAnchorText(typeof f === 'string' ? f : (f?.path || f?.name || ''), 200)).filter(Boolean) : [];
  const safeEvidence = p.evidence ? sanitizeAnchorText(typeof p.evidence === 'string' ? p.evidence : JSON.stringify(p.evidence), 1200) : '';
  const safeMockup = p.mockup ? sanitizeAnchorText(typeof p.mockup === 'string' ? p.mockup : JSON.stringify(p.mockup), 600) : '';

  const contentHash = fnv1aHex(stableJson({
    ticketId: tid,
    baseRevision: expectedBaseRev,
    summary,
    patch: safePatch,
    files: safeFiles,
    evidence: safeEvidence,
    mockup: safeMockup
  }));

  const existingProposals = Array.isArray(target.proposals) ? target.proposals : [];
  const prevSameOp = existingProposals.find((x) => x.operationId === opId);
  if (prevSameOp) {
    if (prevSameOp.contentHash === contentHash) {
      return {
        ok: true,
        idempotent: true,
        project,
        ticket: target,
        proposal: prevSameOp,
        receipt: {
          protocol: 'EDT-PROPOSAL-RECEIPT/1',
          operationId: opId,
          projectId: pid,
          ticketId: tid,
          baseRevision: currentRev,
          status: prevSameOp.status,
          idempotent: true,
          at: new Date().toISOString()
        }
      };
    }
    return {
      ok: false,
      code: 'CONFLICTO_OPERATION_ID',
      error: `operationId "${opId}" ya existe con contenido distinto.`
    };
  }

  if (expectedBaseRev !== currentRev) {
    return {
      ok: false,
      code: 'CONFLICTO_REVISION_OBSOLETA',
      expectedBaseRev,
      currentRev,
      error: `Revisión obsoleta: propuesta para r${expectedBaseRev}, pero el ticket ${tid} está en r${currentRev}.`
    };
  }

  const record = {
    id: 'prop-' + fnv1aHex(`${tid}:${opId}`).slice(0, 8),
    operationId: opId,
    contentHash,
    status: 'pendiente_aprobacion',
    author: sanitizeAnchorText(p.author || actor || 'agente', 80),
    baseRevision: expectedBaseRev,
    receivedAt: new Date().toISOString(),
    summary,
    patch: safePatch,
    files: safeFiles,
    evidence: safeEvidence,
    mockup: safeMockup
  };

  // No modifica state/goal/title del ticket ni toca otros tickets antes de aprobacion del propietario
  const nextTicket = {
    ...target,
    proposals: [record, ...existingProposals]
  };
  const nextTickets = project.tickets.map((t, i) => (i === idx ? nextTicket : t));
  const nextEvents = [
    {
      at: record.receivedAt,
      actorLabel: record.author,
      ticketId: tid,
      event: `Propuesta recibida (${record.id}, pendiente de aprobación): ${record.summary.slice(0, 90)}`
    },
    ...(project.events || [])
  ];

  return {
    ok: true,
    idempotent: false,
    project: { ...project, tickets: nextTickets, events: nextEvents },
    ticket: nextTicket,
    proposal: record,
    receipt: {
      protocol: 'EDT-PROPOSAL-RECEIPT/1',
      operationId: opId,
      proposalId: record.id,
      projectId: pid,
      ticketId: tid,
      baseRevision: currentRev,
      status: record.status,
      idempotent: false,
      at: record.receivedAt
    }
  };
}

export function resolveStagedProposal({
  project = null,
  ticketId = '',
  proposalId = '',
  decision = 'aprobar',
  actor = 'Propietario',
  isOwner = true,
  note = ''
} = {}) {
  if (!isOwner) {
    return { ok: false, code: 'SOLO_PROPIETARIO', error: 'Solo el propietario puede aprobar o rechazar propuestas.' };
  }
  const idx = (project?.tickets || []).findIndex((t) => t.id === ticketId);
  if (idx === -1) return { ok: false, code: 'TICKET_NO_ENCONTRADO', error: 'Ticket no encontrado.' };
  const target = project.tickets[idx];
  const proposals = Array.isArray(target.proposals) ? target.proposals : [];
  const prop = proposals.find((x) => x.id === proposalId || x.operationId === proposalId);
  if (!prop) return { ok: false, code: 'PROPUESTA_NO_ENCONTRADA', error: 'Propuesta no encontrada.' };
  if (prop.status !== 'pendiente_aprobacion') {
    return { ok: false, code: 'PROPUESTA_YA_RESUELTA', error: `La propuesta ya está en estado ${prop.status}.` };
  }

  const now = new Date().toISOString();
  const approved = decision === 'aprobar';
  const nextProposals = proposals.map((x) => x.id === prop.id ? {
    ...x,
    status: approved ? 'aprobada' : 'rechazada',
    resolvedAt: now,
    resolvedBy: sanitizeAnchorText(actor, 80),
    resolutionNote: sanitizeAnchorText(note, 240)
  } : x);

  const mergedFiles = approved && prop.files?.length
    ? [...new Set([...(target.files || []), ...prop.files])]
    : (target.files || []);
  const appliedPatch = approved ? (prop.patch || {}) : {};
  const nextProof = approved && prop.evidence
    ? [target.proof, `[${prop.id}] ${prop.evidence}`].filter(Boolean).join('\n')
    : (target.proof || '');

  const nextTicket = {
    ...target,
    ...appliedPatch,
    files: mergedFiles,
    proof: nextProof,
    proposals: nextProposals,
    revision: Number(target.revision || 1) + (approved ? 1 : 0)
  };
  const nextTickets = project.tickets.map((t, i) => (i === idx ? nextTicket : t));
  const nextEvents = [
    {
      at: now,
      actorLabel: actor,
      ticketId,
      event: approved
        ? `Propuesta ${prop.id} aprobada y aplicada: ${prop.summary.slice(0, 80)}`
        : `Propuesta ${prop.id} rechazada${note ? ': ' + sanitizeAnchorText(note, 90) : ''}`
    },
    ...(project.events || [])
  ];

  return {
    ok: true,
    decision: approved ? 'aprobada' : 'rechazada',
    project: { ...project, tickets: nextTickets, events: nextEvents },
    ticket: nextTicket
  };
}

export function findDependentTickets(tickets = [], ticketId = '') {
  const tid = String(ticketId || '').trim();
  if (!tid) return [];
  return (Array.isArray(tickets) ? tickets : [])
    .filter((t) => !t.archived && t.id !== tid && Array.isArray(t.deps) && t.deps.includes(tid))
    .map((t) => ({ id: t.id, title: String(t.title || t.id), state: normState(t.state) }));
}

export function archiveTicketSafe({
  project = null,
  ticketId = '',
  reason = '',
  actor = 'Propietario',
  isOwner = true,
  confirmed = false,
  allowWithDependents = false
} = {}) {
  if (!isOwner) {
    return { ok: false, code: 'SOLO_PROPIETARIO', error: 'Solo el propietario puede archivar tickets.' };
  }
  if (!confirmed) {
    return { ok: false, code: 'CONFIRMACION_REQUERIDA', error: 'Se requiere confirmación explícita para archivar.' };
  }
  const idx = (project?.tickets || []).findIndex((t) => t.id === ticketId);
  if (idx === -1) return { ok: false, code: 'TICKET_NO_ENCONTRADO', error: 'Ticket no encontrado.' };
  const target = project.tickets[idx];
  if (target.archived) {
    return { ok: true, idempotent: true, project, ticket: target, dependents: [] };
  }

  const dependents = findDependentTickets(project.tickets, ticketId);
  if (dependents.length > 0 && !allowWithDependents) {
    return {
      ok: false,
      code: 'TIENE_DEPENDIENTES',
      dependents,
      error: `Hay ${dependents.length} ticket(s) activos que dependen de ${ticketId}: ${dependents.map((d) => d.id).join(', ')}.`
    };
  }

  const now = new Date().toISOString();
  const cleanReason = sanitizeAnchorText(reason || 'Archivado desde papelera reversible', 200);
  const archivedTicket = {
    ...target,
    archived: true,
    archivedAt: now,
    archivedBy: sanitizeAnchorText(actor, 80),
    archiveReason: cleanReason,
    revision: Number(target.revision || 1) + 1
  };
  const nextTickets = project.tickets.map((t, i) => (i === idx ? archivedTicket : t));
  const nextEvents = [
    {
      at: now,
      actorLabel: actor,
      ticketId,
      event: `Ticket archivado (reversible): ${cleanReason}`
    },
    ...(project.events || [])
  ];

  return {
    ok: true,
    idempotent: false,
    dependents,
    project: { ...project, tickets: nextTickets, events: nextEvents },
    ticket: archivedTicket
  };
}

export function restoreTicketSafe({
  project = null,
  ticketId = '',
  actor = 'Propietario',
  isOwner = true
} = {}) {
  if (!isOwner) {
    return { ok: false, code: 'SOLO_PROPIETARIO', error: 'Solo el propietario puede restaurar tickets.' };
  }
  const idx = (project?.tickets || []).findIndex((t) => t.id === ticketId);
  if (idx === -1) return { ok: false, code: 'TICKET_NO_ENCONTRADO', error: 'Ticket no encontrado.' };
  const target = project.tickets[idx];
  if (!target.archived) {
    return { ok: true, idempotent: true, project, ticket: target };
  }

  const now = new Date().toISOString();
  const restored = {
    ...target,
    archived: false,
    restoredAt: now,
    restoredBy: sanitizeAnchorText(actor, 80),
    revision: Number(target.revision || 1) + 1
  };
  const nextTickets = project.tickets.map((t, i) => (i === idx ? restored : t));
  const nextEvents = [
    {
      at: now,
      actorLabel: actor,
      ticketId,
      event: 'Ticket restaurado desde papelera'
    },
    ...(project.events || [])
  ];

  return {
    ok: true,
    idempotent: false,
    project: { ...project, tickets: nextTickets, events: nextEvents },
    ticket: restored
  };
}
