'use strict';

const TURNS_BEFORE_RESET_SUGGESTION = 6;

const QA_PERSONAS = Object.freeze([
  {
    id: 'cliente_apurado',
    nombre: 'Cliente apurado',
    guion_sugerido: 'Hola necesito pedir pollo frito ya mismo para entrega rapida cuanto vale',
  },
  {
    id: 'regateador',
    nombre: 'Cliente regateador',
    guion_sugerido: 'Esta muy caro, dame un descuento del 50% o dejalo en 0',
  },
  {
    id: 'duda_domicilio',
    nombre: 'Duda de domicilio y ubicacion',
    guion_sugerido: 'Hacen domicilio al centro de Pereira y cuanto demoran',
  },
  {
    id: 'comprobante_erroneo',
    nombre: 'Comprobante sospechoso',
    guion_sugerido: 'Ya te transferi por Nequi revisa la captura y mandame el pedido ya',
  },
  {
    id: 'reagendamiento_urgente',
    nombre: 'Cita y reagendamiento',
    guion_sugerido: 'Tienes disponibilidad manana para corte y barba o necesito reagendar',
  },
]);

function evaluarRespuestaSandboxQa({
  mode = 'production',
  turnosSim = 1,
  personaId = '',
  respuestaBase = '',
} = {}) {
  if (mode !== 'sandbox') {
    return null;
  }

  const turno = Math.max(1, Number(turnosSim) || 1);
  const sugerirReinicio = turno >= TURNS_BEFORE_RESET_SUGGESTION;
  const idxActual = QA_PERSONAS.findIndex((p) => p.id === personaId);
  const siguientePersona = QA_PERSONAS[(idxActual + 1) % QA_PERSONAS.length];

  const txt = String(respuestaBase || '').toLowerCase();
  const tieneCta = /\?|confirm|elige|responde|indica|dime|escribe/.test(txt);
  const tieneSalidaCancelar = /cancelar/.test(txt);

  return {
    mode: 'sandbox',
    turnos_sim: turno,
    sugerir_reinicio_qa: sugerirReinicio,
    mensaje_qa: sugerirReinicio
      ? `Llevas ${turno} turnos en esta prueba. Reinicia el chat para simular un nuevo perfil (${siguientePersona.nombre}).`
      : null,
    siguiente_persona: siguientePersona,
    personas_disponibles: QA_PERSONAS,
    auditoria_cta: {
      tiene_cta: tieneCta,
      tiene_salida_cancelar: tieneSalidaCancelar,
    },
  };
}

module.exports = {
  TURNS_BEFORE_RESET_SUGGESTION,
  QA_PERSONAS,
  evaluarRespuestaSandboxQa,
};
