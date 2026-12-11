'use strict';

/**
 * Evaluador dinámico de límites por tenant (GWA-05).
 * - Lee topes opcionales directamente desde wa_tenants.limites (null = sin tope comercial).
 * - Cero lógica de precios ni nombres de planes quemados en código.
 * - Emite eventos de umbral (80%, 100%) y activa degradación limpia sin invocar Gemini al exceder tope.
 */

const { normalizarLimitesTenant } = require('../security/tenantGate');
const { leerUsoPeriodo } = require('../telemetry/usageCounters');

function evaluarMetricaContraTope(actual, tope, nombreMetrica) {
  if (tope === null || tope === undefined) {
    return { excedido: false, umbral80: false, metrica: nombreMetrica, actual, tope: null };
  }
  const limite = Number(tope);
  if (!Number.isFinite(limite) || limite < 0) {
    return { excedido: false, umbral80: false, metrica: nombreMetrica, actual, tope: null };
  }
  const excedido = actual >= limite;
  const umbral80 = !excedido && limite > 0 && actual / limite >= 0.8;
  return { excedido, umbral80, metrica: nombreMetrica, actual, tope: limite };
}

async function evaluarLimitesTenant({ db, tenant, ahoraMs = Date.now() }) {
  const limites = normalizarLimitesTenant(tenant.limites);
  const uso = await leerUsoPeriodo({ db, comercioId: tenant.comercioId, ahoraMs });

  const evalConv = evaluarMetricaContraTope(
    uso.sesiones_ventana_24h,
    limites.conversaciones_24h_mes,
    'conversaciones_24h_mes'
  );
  const evalTokens = evaluarMetricaContraTope(
    uso.tokens_totales_gemini,
    limites.tokens_mes,
    'tokens_mes'
  );

  const eventosUmbral = [];
  for (const ev of [evalConv, evalTokens]) {
    if (ev.excedido) {
      eventosUmbral.push({ nivel: '100%', metrica: ev.metrica, actual: ev.actual, tope: ev.tope });
    } else if (ev.umbral80) {
      eventosUmbral.push({ nivel: '80%', metrica: ev.metrica, actual: ev.actual, tope: ev.tope });
    }
  }

  const excedido = evalConv.excedido || evalTokens.excedido;

  return {
    permitirIA: !excedido,
    degradarAHumano: excedido,
    motivo: evalConv.excedido
      ? 'LIMITE_CONVERSACIONES_24H_MES'
      : evalTokens.excedido
        ? 'LIMITE_TOKENS_MES'
        : null,
    eventosUmbral,
    usoActual: uso,
    limitesAplicados: limites,
    mensajeDegradacion: excedido
      ? 'Gracias por escribirnos. En este momento un asesor humano de nuestra tienda continuará tu atención directamente.'
      : null,
  };
}

module.exports = {
  evaluarMetricaContraTope,
  evaluarLimitesTenant,
};
