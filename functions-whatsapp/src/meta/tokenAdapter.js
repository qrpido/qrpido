'use strict';

/**
 * Adaptador desacoplado de autenticacion Meta Cloud API (Plan Tecnico v2):
 * - Default: lee WA_META_ACCESS_TOKEN desde Secret Manager via proveedor inyectado.
 * - Futuro: permite cambiar a 'embedded_signup' por comercio sin tocar webhook ni CMV.
 * @param {object} tenant
 * @param {{ getDefaultAccessToken: () => string|Promise<string>, resolveEmbeddedSignupToken?: (tenant: object) => Promise<string> }} deps
 * @returns {Promise<{ token: string, modo: string }>}
 */
async function obtenerTokenMeta(tenant, deps = {}) {
  const modo = tenant?.meta_auth?.modo || 'system_user_secret';

  if (modo === 'embedded_signup') {
    if (typeof deps.resolveEmbeddedSignupToken !== 'function') {
      throw new Error('META_EMBEDDED_SIGNUP_PROVIDER_NO_CONFIGURADO');
    }
    const token = await deps.resolveEmbeddedSignupToken(tenant);
    if (typeof token !== 'string' || token.trim().length === 0) {
      throw new Error('META_TOKEN_EMBEDDED_VACIO');
    }
    return { token: token.trim(), modo };
  }

  if (modo !== 'system_user_secret') {
    throw new Error(`META_AUTH_MODO_NO_SOPORTADO:${modo}`);
  }

  if (typeof deps.getDefaultAccessToken !== 'function') {
    throw new Error('META_ACCESS_TOKEN_PROVIDER_NO_CONFIGURADO');
  }
  const token = await deps.getDefaultAccessToken();
  if (typeof token !== 'string' || token.trim().length === 0) {
    throw new Error('WA_META_ACCESS_TOKEN_VACIO');
  }
  return { token: token.trim(), modo: 'system_user_secret' };
}

module.exports = {
  obtenerTokenMeta,
};
