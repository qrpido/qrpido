'use strict';

/**
 * Defaults tecnicos permisivos para desarrollo/emulador (Plan Tecnico v2):
 * null = sin tope comercial bloqueante; calibracion comercial final en GWA-08.
 */
const DEFAULTS_LIMITES_TECNICOS = Object.freeze({
  conversaciones_24h_mes: null,
  tokens_mes: null,
  permitir_fuera_ventana_24h: false,
  rate_limit_cliente_min: 10,
  rate_limit_comercio_min: 120,
});

const ESTADOS_MODERACION_BLOQUEADOS = new Set(['pendiente', 'rechazado', 'suspendido', 'bloqueado']);

function normalizarLimitesTenant(rawLimites) {
  const src = rawLimites && typeof rawLimites === 'object' && !Array.isArray(rawLimites) ? rawLimites : {};
  const numONull = (v, fallback) => {
    if (v === null) return null;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v;
    return fallback;
  };
  return {
    conversaciones_24h_mes: numONull(src.conversaciones_24h_mes ?? src.max_conversaciones_mes, DEFAULTS_LIMITES_TECNICOS.conversaciones_24h_mes),
    tokens_mes: numONull(src.tokens_mes ?? src.max_tokens_mes, DEFAULTS_LIMITES_TECNICOS.tokens_mes),
    permitir_fuera_ventana_24h: src.permitir_fuera_ventana_24h === true,
    rate_limit_cliente_min: numONull(src.rate_limit_cliente_min, DEFAULTS_LIMITES_TECNICOS.rate_limit_cliente_min),
    rate_limit_comercio_min: numONull(src.rate_limit_comercio_min, DEFAULTS_LIMITES_TECNICOS.rate_limit_comercio_min),
  };
}

/**
 * Enruta por phone_number_id y valida que el tenant y el comercio esten activos (fail-closed).
 * @param {FirebaseFirestore.Firestore} db
 * @param {string} phoneNumberId
 */
async function resolverTenantActivo(db, phoneNumberId) {
  const pid = typeof phoneNumberId === 'string' ? phoneNumberId.trim() : '';
  if (!pid || pid.length > 64) {
    return { ok: false, codigo: 'PHONE_NUMBER_ID_INVALIDO' };
  }

  const snap = await db
    .collection('wa_tenants')
    .where('phone_number_id', '==', pid)
    .limit(2)
    .get();

  if (snap.empty) {
    return { ok: false, codigo: 'TENANT_NO_ENCONTRADO' };
  }
  if (snap.size > 1) {
    return { ok: false, codigo: 'PHONE_NUMBER_ID_DUPLICADO' };
  }

  const tenantDoc = snap.docs[0];
  const data = tenantDoc.data() || {};
  const comercioId = typeof data.comercioId === 'string' && data.comercioId.trim()
    ? data.comercioId.trim()
    : tenantDoc.id;

  if (data.servicio_suspendido === true || (data.activo !== true && !data.wa11)) {
    return { ok: false, codigo: 'TENANT_INACTIVO', comercioId };
  }
  if (data.bot_pausado_global === true) {
    return { ok: false, codigo: 'BOT_PAUSADO_GLOBAL', comercioId };
  }
  if (data.verificacion_comercio?.estado !== 'verificado') {
    return { ok: false, codigo: 'COMERCIO_NO_VERIFICADO', comercioId };
  }

  const dirSnap = await db.collection('Directorio').doc(comercioId).get();
  if (!dirSnap.exists && !(data.wa11 === true && data.independiente === true && data.estado_activacion === 'activo')) {
    return { ok: false, codigo: 'COMERCIO_INEXISTENTE_DIRECTORIO', comercioId };
  }
  const dirData = dirSnap.data() || {};
  if(process.env.GK_PLANES_ESTRICTOS==='1'||dirData.gk_hasta!=null){
    const sus=await db.collection('gk_suscripciones').doc(comercioId).get();
    if(!require('../comercio/canal').revisado(data))return {ok:false,codigo:'REVISION_PENDIENTE',comercioId};
    if(!require('../comercio/portal').activa(sus.data()))return {ok:false,codigo:'PLAN_INACTIVO',comercioId};
  }
  const estadoMod = String(dirData.estado_moderacion || 'pendiente').toLowerCase().trim();
  if (dirSnap.exists && ESTADOS_MODERACION_BLOQUEADOS.has(estadoMod)) {
    return { ok: false, codigo: 'COMERCIO_MODERACION_NO_ACTIVA', comercioId, estadoMod };
  }

  return {
    ok: true,
    tenant: {
      ...data,
      reservasGK: Number(dirData.gk_hasta||0)>Date.now(),
      id: tenantDoc.id,
      comercioId,
      phone_number_id: pid,
      limites: normalizarLimitesTenant(data.limites),
    },
  };
}

module.exports = {
  DEFAULTS_LIMITES_TECNICOS,
  normalizarLimitesTenant,
  resolverTenantActivo,
};
