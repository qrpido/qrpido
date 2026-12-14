import { demand } from './validate.mjs';

export const isCanonApproved = s => s === 'aprobado' || s === 'hecho';

export function getAssignedIdentity(t) {
  const uid = String(t?.assigned?.uid || t?.assignedUid || '').trim();
  const label = String(t?.assignedLabel || t?.assignedTo || t?.responsable || '').trim();
  return { uid, label };
}

export function isAssignedToOther(t, actorUid = '') {
  const { uid, label } = getAssignedIdentity(t);
  if (uid) return uid !== actorUid;
  if (t?.asignado === true || label) {
    if (!actorUid) return true;
    return label !== actorUid;
  }
  return false;
}

export async function checkDepsInTx(tx, projectRef, ticketId, deps, read) {
  const list = [...new Set((Array.isArray(deps) ? deps : []).map(d => String(d || '').trim()).filter(Boolean))];
  for (const d of list) {
    demand(d !== ticketId, 'DEPENDENCIA_PENDIENTE', 409);
    const depDoc = read(await tx.get(projectRef.collection('tickets').doc(d)));
    demand(depDoc && isCanonApproved(depDoc.state), 'DEPENDENCIA_PENDIENTE', 409);
  }
}
