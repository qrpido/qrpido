'use strict';

/**
 * Politica comercial y de hibernacion GEOKATU (SA-04):
 * - Instalacion: $180.000 COP con garantia operativa de 3 meses (devolucion 60 dias calendario).
 * - Post-garantia: recargas prepago de $50.000 COP en tokens de plataforma.
 * - Hibernacion automatica: tras 30 dias sin mensajes entrantes ni actividad, el bot se pausa
 *   protegiendo el 100% del saldo restante para reactivacion o devolucion.
 */

const POLITICA_COMERCIAL = Object.freeze({
  instalacion_cop: 180000,
  garantia_meses: 3,
  garantia_dias: 90,
  devolucion_dias_calendario: 60,
  recarga_estandar_cop: 50000,
  dias_aviso_reposo: 10,
  dias_hibernacion: 30,
});

const MS_DIA = 86400000;

function evaluarInactividadYBudget(billetera = {}, ahoraMs = Date.now()) {
  const b = billetera && typeof billetera === 'object' ? billetera : {};
  const saldoCop = Math.max(0, Math.round(Number(b.saldo_cop || 0) || 0));
  const tokens = Math.max(0, Math.round(Number(b.tokens_disponibles || 0) || 0));
  const garantiaHastaMs = Math.max(0, Number(b.garantia_hasta_ms || 0) || 0);
  const ultimoActividadMs = Math.max(
    Number(b.ultimo_mensaje_ms || 0) || 0,
    Number(b.ultimo_ingreso_ms || 0) || 0,
  );

  const diasInactivo =
    ultimoActividadMs > 0 && ahoraMs > ultimoActividadMs
      ? Math.floor((ahoraMs - ultimoActividadMs) / MS_DIA)
      : 0;

  const enGarantia = garantiaHastaMs > ahoraMs;
  const tieneSaldo = saldoCop > 0 || tokens > 0;

  if (b.hibernado_inactividad === true || (ultimoActividadMs > 0 && diasInactivo >= POLITICA_COMERCIAL.dias_hibernacion)) {
    return {
      permitirBot: false,
      motivo: 'hibernado_30d',
      saldoProtegidoCop: saldoCop,
      diasInactivo,
      enGarantia,
    };
  }

  if (!enGarantia && !tieneSaldo) {
    return {
      permitirBot: false,
      motivo: 'sin_saldo',
      saldoProtegidoCop: 0,
      diasInactivo,
      enGarantia: false,
    };
  }

  return {
    permitirBot: true,
    motivo: diasInactivo >= POLITICA_COMERCIAL.dias_aviso_reposo ? 'reposo_activo' : 'activo',
    saldoProtegidoCop: saldoCop,
    diasInactivo,
    enGarantia,
  };
}

module.exports = {
  POLITICA_COMERCIAL,
  evaluarInactividadYBudget,
};
