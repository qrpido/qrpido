'use strict';

/**
 * Memoria conversacional compacta en wa_conversaciones:
 * Mantiene un resumen rodante (resumen_rodante) + últimos N turnos configurables.
 */

const DEFAULT_MAX_TURNOS = 8;
const MAX_RESUMEN_CHARS = 1200;

function compactarTurnosEnResumen(resumenPrevio, turnosDescartados) {
  const fragmentos = [];
  if (resumenPrevio) fragmentos.push(String(resumenPrevio).trim());

  for (const t of turnosDescartados) {
    const rol = t.rol === 'assistant' ? 'Bot' : 'Cliente';
    const texto = String(t.texto || '').replace(/\s+/g, ' ').trim().slice(0, 140);
    if (texto) fragmentos.push(`${rol}: ${texto}`);
  }

  const unido = fragmentos.join(' | ');
  if (unido.length <= MAX_RESUMEN_CHARS) return unido;
  return unido.slice(unido.length - MAX_RESUMEN_CHARS);
}

async function leerMemoriaConversacion({ db, conversacionId }) {
  const snap = await db.collection('wa_conversaciones').doc(conversacionId).get();
  if (!snap.exists) {
    return {
      resumenRodante: '',
      turnos: [],
      handoffActivo: false,
      handoffPausaHastaMs: null,
      carrito: [],
    };
  }
  const d = snap.data() || {};
  return {
    resumenRodante: String(d.resumen_rodante || ''),
    turnos: Array.isArray(d.ultimos_turnos) ? d.ultimos_turnos : [],
    handoffActivo: d.handoff_activo === true,
    handoffPausaHastaMs: typeof d.handoff_pausa_hasta_ms === 'number' ? d.handoff_pausa_hasta_ms : null,
    carrito: Array.isArray(d.carrito_borrador) ? d.carrito_borrador : [],
  };
}

async function guardarTurnosMemoria({
  db,
  conversacionId,
  comercioId,
  clienteWaId,
  nuevosTurnos,
  maxTurnos = DEFAULT_MAX_TURNOS,
  ahoraMs = Date.now(),
}) {
  const ref = db.collection('wa_conversaciones').doc(conversacionId);
  const limite = Math.max(2, Math.min(Number(maxTurnos) || DEFAULT_MAX_TURNOS, 20));

  const resultado = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists ? snap.data() || {} : {};
    const previos = Array.isArray(data.ultimos_turnos) ? data.ultimos_turnos : [];
    const resumenPrevio = String(data.resumen_rodante || '');

    const combinados = [
      ...previos,
      ...nuevosTurnos.map((t) => ({
        rol: t.rol,
        texto: String(t.texto || '').slice(0, 1000),
        ts_ms: t.ts_ms || ahoraMs,
      })),
    ];

    let ultimosTurnos = combinados;
    let resumenRodante = resumenPrevio;

    if (combinados.length > limite) {
      const excedente = combinados.length - limite;
      const descartados = combinados.slice(0, excedente);
      ultimosTurnos = combinados.slice(excedente);
      resumenRodante = compactarTurnosEnResumen(resumenPrevio, descartados);
    }

    tx.set(
      ref,
      {
        comercioId,
        cliente_wa_id: clienteWaId,
        resumen_rodante: resumenRodante,
        ultimos_turnos: ultimosTurnos,
        max_turnos_memoria: limite,
        actualizado_en_ms: ahoraMs,
      },
      { merge: true }
    );

    return { resumenRodante, ultimosTurnos };
  });

  return resultado;
}

module.exports = {
  DEFAULT_MAX_TURNOS,
  compactarTurnosEnResumen,
  leerMemoriaConversacion,
  guardarTurnosMemoria,
};
