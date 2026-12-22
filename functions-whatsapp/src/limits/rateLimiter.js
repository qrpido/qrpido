'use strict';

/**
 * Rate-limit técnico doble (por cliente final/minuto y por comercio/minuto)
 * usando ventanas atómicas por minuto en Firestore (GWA-05).
 */

const { normalizarLimitesTenant } = require('../security/tenantGate');

function obtenerMinutoBucket(ahoraMs = Date.now()) {
  return Math.floor(ahoraMs / 60000);
}

async function verificarYConsumirRateLimit({
  db,
  comercioId,
  clienteWaId,
  limitesTenant,
  ahoraMs = Date.now(),
}) {
  const limites = normalizarLimitesTenant(limitesTenant);
  const bucket = obtenerMinutoBucket(ahoraMs);

  const refCliente = db
    .collection('wa_telemetria_uso')
    .doc(`rl_cli__${comercioId}__${clienteWaId}__${bucket}`);
  const refComercio = db
    .collection('wa_telemetria_uso')
    .doc(`rl_com__${comercioId}__${bucket}`);

  const resultado = await db.runTransaction(async (tx) => {
    const [snapCli, snapCom] = await Promise.all([tx.get(refCliente), tx.get(refComercio)]);
    const countCli = snapCli.exists ? Number(snapCli.data()?.conteo || 0) : 0;
    const countCom = snapCom.exists ? Number(snapCom.data()?.conteo || 0) : 0;

    if (limites.rate_limit_cliente_min > 0 && countCli >= limites.rate_limit_cliente_min) {
      return {
        permitido: false,
        motivo: 'RATE_LIMIT_CLIENTE_MIN',
        conteoCliente: countCli,
        limiteCliente: limites.rate_limit_cliente_min,
      };
    }

    if (limites.rate_limit_comercio_min > 0 && countCom >= limites.rate_limit_comercio_min) {
      return {
        permitido: false,
        motivo: 'RATE_LIMIT_COMERCIO_MIN',
        conteoComercio: countCom,
        limiteComercio: limites.rate_limit_comercio_min,
      };
    }

    tx.set(
      refCliente,
      {
        tipo: 'rate_limit_cliente',
        comercioId,
        cliente_wa_id: clienteWaId,
        bucket_minuto: bucket,
        conteo: countCli + 1,
        expira_en_ms: (bucket + 2) * 60000,
        expiresAt: new Date((bucket + 2) * 60000),
      },
      { merge: true }
    );

    tx.set(
      refComercio,
      {
        tipo: 'rate_limit_comercio',
        comercioId,
        bucket_minuto: bucket,
        conteo: countCom + 1,
        expira_en_ms: (bucket + 2) * 60000,
        expiresAt: new Date((bucket + 2) * 60000),
      },
      { merge: true }
    );

    return {
      permitido: true,
      motivo: null,
      conteoCliente: countCli + 1,
      conteoComercio: countCom + 1,
    };
  });

  return resultado;
}

module.exports = {
  obtenerMinutoBucket,
  verificarYConsumirRateLimit,
};
