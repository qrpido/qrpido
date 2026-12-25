'use strict';
const { signup } = require('./signup');
const { providers } = require('./router');
const { check } = require('./graph');
const { guardarItemBoveda, leerSecretoBoveda } = require('../security/credentialsVault');
const { gestionarCalendarioPortal } = require('./calendarSync');
function handler({ db, key, box, verify, connect = signup({ db, key }) }) {
  return async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.method !== 'POST' || !req.is('application/json'))
      return res.status(405).json({ ok: false });
    const session = await verify(
      /^Bearer (\S+)$/.exec(req.get('authorization') || '')?.[1] || '',
    ).catch(() => null);
    const uid = session?.uid;
    if (!uid || uid === 'plataforma' || !/^[\w-]{2,64}$/.test(uid))
      return res.status(401).json({ ok: false, error: 'INICIA_SESION' });
    try {
      const action = req.path.split('/').pop(),
        b = req.body || {};
      let result;
      if (['inicio', 'finalizar'].includes(action)) {
        check(session.email_verified === true, 'VERIFICA_CORREO');
        result = await connect(uid, action, b);
      } else if (['proveedor', 'configurar', 'meta'].includes(action)) {
        check(
          (await db.doc('Usuarios_Admin/' + uid).get()).data()?.rol === 'superadmin',
          'PERMISO_DENEGADO',
        );
        const settings = db.doc('wa11_settings/global');
        const meta = db.doc('wa11_settings/meta');
        if (action === 'meta') {
          check(
            typeof b.appId === 'string' &&
              typeof b.configId === 'string' &&
              /^\d{5,30}$/.test(b.appId) &&
              /^\d{5,30}$/.test(b.configId),
          );
          const previous = (await meta.get()).data();
          check(!previous || previous.appId === b.appId, 'CAMBIO_DE_APP_REQUIERE_MIGRACION');
          const credentials = [
            ['meta_firma', b.appSecret],
            ['webhook_token', b.verifyToken],
          ];
          for (const [item, value] of credentials) {
            if (value)
              check(
                typeof value === 'string' && value.length >= 16 && value.length <= 512,
                'CLAVE_INVALIDA',
              );
            else
              check(
                await leerSecretoBoveda({ db, comercioId: 'plataforma', item, vaultKey: key() }),
                'FALTA_CLAVE',
              );
          }
          for (const [item, valor] of credentials)
            if (valor)
              await guardarItemBoveda({ db, scopeId: 'plataforma', item, valor, vaultKey: key() });
          await meta.set({ appId: b.appId, configId: b.configId, coexistence: b.coexistence === true });
        }

        if (action === 'configurar') {
          const { provider } = b;
          const customModel = typeof b.model === 'string' ? b.model.trim() : '';
          check(provider === 'off' || Object.hasOwn(providers, provider));
          if (customModel) {
            check(/^[A-Za-z0-9._-]{3,64}$/.test(customModel), 'MODELO_INVALIDO');
          }
          const targetModel = provider === 'off' ? '' : (customModel || providers[provider].model);
          if (provider !== 'off') {
            const item = provider === 'openai' ? 'openai_ia' : 'gemini_ia';
            if (b.secret) {
              check(
                typeof b.secret === 'string' && b.secret.trim().length >= 16 && b.secret.length < 1024,
              );
              const url =
                provider === 'openai'
                  ? 'https://api.openai.com/v1/models/'
                  : 'https://generativelanguage.googleapis.com/v1beta/models/';
              const headers =
                provider === 'openai'
                  ? { Authorization: 'Bearer ' + b.secret.trim() }
                  : { 'x-goog-api-key': b.secret.trim() };
              const test = await fetch(url + targetModel, {
                headers,
                signal: AbortSignal.timeout(6500),
                redirect: 'error',
              });
              check(test.ok, 'VERIFICAR_CLAVE_Y_MODELO');
              await guardarItemBoveda({
                db,
                scopeId: 'plataforma',
                vaultKey: key(),
                item,
                valor: b.secret,
              });
            }
            check(
              await leerSecretoBoveda({ db, comercioId: 'plataforma', item, vaultKey: key() }),
              'FALTA_CLAVE',
            );
          }
          await settings.set({ provider, model: targetModel, updated: Date.now(), by: uid });
        }
        const stData = (await settings.get()).data() || {};
        result = {
          meta: (await meta.get()).data() || {},
          provider: stData.provider || 'off',
          model: stData.model || (providers[stData.provider]?.model || ''),
          providers,
        };
      } else if (action === 'calendario') {
        result = await gestionarCalendarioPortal({ db, uid, key, body: b });
      } else result = await box.portal(uid, action, b);
      return res.json({ ok: true, ...result });
    } catch (e) {
      return res
        .status(e.publicCode ? 400 : 503)
        .json({ ok: false, error: e.publicCode || 'SERVICIO_NO_DISPONIBLE' });
    }
  };
}
module.exports = { handler };
