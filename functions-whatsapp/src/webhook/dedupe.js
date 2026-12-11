'use strict';

const TTL_DEDUPE_MS = 7 * 24 * 60 * 60 * 1000;

function esErrorYaExiste(err) {
  if (!err) return false;
  if (err.code === 6 || err.code === 'already-exists' || err.code === 'ALREADY_EXISTS') return true;
  const msg = String(err.message || '');
  return msg.includes('ALREADY_EXISTS') || msg.includes('Document already exists');
}

function normalizarWamid(wamid) {
  const s = typeof wamid === 'string' ? wamid.trim() : '';
  if (!s || s.length > 256 || s.includes('/')) {
    throw new Error('WAMID_INVALIDO');
  }
  return s;
}

/**
 * Deduplicacion atomica por wamid usando create() de Firestore (falla si ya existe).
 */
async function registrarEventoDedupeAtomico(db, { wamid, comercioId, phoneNumberId, nowMs = Date.now() }) {
  const id = normalizarWamid(wamid);
  const ref = db.collection('wa_eventos_dedupe').doc(id);
  try {
    await ref.create({
      wamid: id,
      comercioId: String(comercioId || ''),
      phone_number_id: String(phoneNumberId || ''),
      estado: 'procesando',
      recibido_en_ms: nowMs,
      expira_en_ms: nowMs + TTL_DEDUPE_MS,
    });
    return { duplicado: false, wamid: id, ref };
  } catch (err) {
    if (esErrorYaExiste(err)) {
      return { duplicado: true, wamid: id, ref };
    }
    throw err;
  }
}

async function marcarEstadoEventoDedupe(db, wamid, estado, detalle = null) {
  const id = normalizarWamid(wamid);
  const payload = {
    estado: String(estado),
    actualizado_en_ms: Date.now(),
  };
  if (detalle !== null && detalle !== undefined) {
    payload.detalle = String(detalle).slice(0, 300);
  }
  await db.collection('wa_eventos_dedupe').doc(id).set(payload, { merge: true });
}

module.exports = {
  TTL_DEDUPE_MS,
  normalizarWamid,
  registrarEventoDedupeAtomico,
  marcarEstadoEventoDedupe,
};
