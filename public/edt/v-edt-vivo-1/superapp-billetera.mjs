// GEOKATU Super App · Motor de Billetera Prepago, Garantia 3M/60D e Hibernacion 30 Dias (SA-08)
// 100% puro, sin dependencias externas, 0 PII en huellas contables.

export const POLITICA_COMERCIAL = Object.freeze({
  instalacionCop: 180000,
  garantiaMeses: 3,
  garantiaDias: 90,
  devolucionDiasCalendario: 60,
  recargaEstandarCop: 50000,
  diasAvisoReposo: 10,
  diasHibernacion: 30,
});

const MS_DIA = 86400000;

function aNumeroSeguro(v, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Evalua el estado operativo de la billetera prepago y la regla de hibernacion por inactividad (30 dias).
 * Separa ausencia de actividad (saldo congelado y protegible) de agotamiento de saldo.
 */
export function evaluarEstadoBilletera(raw = {}, ahoraMs = Date.now()) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const saldoCop = Math.round(
    aNumeroSeguro(b.saldo_cop ?? b.saldoCop ?? b.saldo ?? 0, 0),
  );
  const tokensDisponibles = Math.round(
    aNumeroSeguro(b.tokens_disponibles ?? b.tokensDisponibles ?? b.tokens ?? 0, 0),
  );
  const garantiaHastaMs = aNumeroSeguro(
    b.garantia_hasta_ms ?? b.garantiaHastaMs ?? b.cortesia_hasta_ms ?? 0,
    0,
  );
  const ultimoMensajeMs = aNumeroSeguro(
    b.ultimo_mensaje_ms ?? b.ultimoMensajeMs ?? 0,
    0,
  );
  const ultimoIngresoMs = aNumeroSeguro(
    b.ultimo_ingreso_ms ?? b.ultimoIngresoMs ?? 0,
    0,
  );
  const ultimaActividadMs = Math.max(ultimoMensajeMs, ultimoIngresoMs);
  const diasInactivo =
    ultimaActividadMs > 0 && ahoraMs > ultimaActividadMs
      ? Math.floor((ahoraMs - ultimaActividadMs) / MS_DIA)
      : 0;

  const enGarantia = garantiaHastaMs > ahoraMs;
  const diasGarantiaRestantes = enGarantia
    ? Math.max(1, Math.ceil((garantiaHastaMs - ahoraMs) / MS_DIA))
    : 0;

  const tieneSaldo = saldoCop > 0 || tokensDisponibles > 0;
  const hibernadoManual = b.hibernado_inactividad === true || b.estado === 'hibernado_30d';

  let estado = 'activo';
  let etiqueta = 'Activo';
  let botPausado = false;
  let mensaje = 'Servicio activo. Saldo protegido en libro contable.';

  if (hibernadoManual || (diasInactivo >= POLITICA_COMERCIAL.diasHibernacion && ultimaActividadMs > 0)) {
    estado = 'hibernado_30d';
    etiqueta = 'Hibernado (30 dias)';
    botPausado = true;
    mensaje = tieneSaldo
      ? 'Bot pausado por 30 dias sin actividad. Tu saldo sigue intacto para reactivar en 1 clic o devolucion (60 dias calendario).'
      : 'Bot pausado por inactividad. Recarga $50.000 COP para reactivar.';
  } else if (!enGarantia && !tieneSaldo) {
    estado = 'sin_saldo';
    etiqueta = 'Sin saldo';
    botPausado = true;
    mensaje = 'Recarga $50.000 COP en tokens para continuar atendiendo con el agente.';
  } else if (diasInactivo >= POLITICA_COMERCIAL.diasAvisoReposo) {
    estado = 'reposo';
    etiqueta = 'En reposo';
    botPausado = false;
    const faltan = Math.max(1, POLITICA_COMERCIAL.diasHibernacion - diasInactivo);
    mensaje = `Sin mensajes hace ${diasInactivo} dias. Sigue activo a $0 costo; hibernara automaticamente en ${faltan} dias.`;
  } else if (enGarantia) {
    estado = 'garantia';
    etiqueta = 'Garantia 3M';
    botPausado = false;
    mensaje = `Garantia operativa vigente (${diasGarantiaRestantes} dias restantes · devolucion 60 dias calendario).`;
  }

  return {
    estado,
    etiqueta,
    botPausado,
    mensaje,
    saldoCop,
    tokensDisponibles,
    tieneSaldo,
    enGarantia,
    diasGarantiaRestantes,
    diasInactivo,
    puedeReactivar: estado === 'hibernado_30d' && (tieneSaldo || enGarantia),
    puedeSolicitarDevolucion: tieneSaldo || enGarantia,
    ultimoTxSui: String(b.ultimo_tx_sui ?? b.ultimoTxSui ?? b.tx_sui ?? '').trim().slice(0, 128),
    ultimoHashLibro: String(b.ultimo_hash_libro ?? b.ultimoHashLibro ?? '').trim().slice(0, 128),
    fuente: b._fuente || (Object.keys(b).length > 0 ? 'nube' : 'sin_datos'),
  };
}

/**
 * Construye una cadena canonica libre de PII para trituracion SHA-256 y anclaje en memo on-chain (SUI/Base/Polygon).
 */
export function construirPreimagenLibroContable({
  uidHash = '',
  tipo = 'recarga',
  montoCop = 0,
  saldoResultanteCop = 0,
  tsMs = 0,
  hashPrevio = 'GENESIS',
} = {}) {
  const tiposValidos = new Set(['instalacion', 'recarga', 'consumo_cierre', 'devolucion', 'hibernacion']);
  const t = tiposValidos.has(tipo) ? tipo : 'recarga';
  const uid = String(uidHash || '').trim().slice(0, 64);
  const monto = Math.round(Number(montoCop || 0));
  const saldo = Math.max(0, Math.round(Number(saldoResultanteCop || 0)));
  const ts = Math.max(0, Math.round(Number(tsMs || 0)));
  const prev = String(hashPrevio || 'GENESIS').trim().slice(0, 64) || 'GENESIS';
  return `GK-LEDGER-V1|${uid}|${t}|${monto}|${saldo}|${ts}|${prev}`;
}

export async function calcularHashSha256Hex(texto) {
  const bytes = new TextEncoder().encode(String(texto || ''));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
