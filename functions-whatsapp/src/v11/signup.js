'use strict';
const { randomBytes, randomInt } = require('node:crypto');
const { graph, version, check } = require('./graph');
const { guardarItemBoveda, leerSecretoBoveda } = require('../security/credentialsVault');
const digits = (s) => typeof s === 'string' && /^\d{5,30}$/.test(s);
function signup({ db, key, api = graph, env = process.env }) {
  const secret = (scope, item) =>
    leerSecretoBoveda({
      db,
      scopeId: scope,
      comercioId: scope,
      item,
      vaultKey: key(),
      soloScopeComercio: scope !== 'plataforma',
    });
  const save = (scopeId, item, valor) =>
    guardarItemBoveda({ db, scopeId, item, valor, vaultKey: key() });
  return async function (uid, action, b) {
    const config = (await db.doc('wa11_settings/meta').get()).data() || {};
    const appId = config.appId || env.WA_APP_ID,
      configId = config.configId || env.WA_CONFIG_ID;
    const coexistence = config.coexistence ?? env.WA_COEXISTENCE === 'true';
    const tenant = db.doc('wa_tenants/' + uid),
      state = db.doc('wa11_signup/' + uid);
    if (action === 'inicio') {
      check(digits(appId) && digits(configId), 'CONFIGURAR_META');
      const nonce = randomBytes(24).toString('hex');
      await state.set({ nonce, vence: new Date(Date.now() + 15 * 60000) });
      return { appId, configId, version, nonce, coexistencia: coexistence };
    }
    const { nonce, code, waba, phone, event } = b;
    check(
      digits(waba) &&
        digits(phone) &&
        typeof code === 'string' &&
        code.length > 5 &&
        code.length < 4096,
    );
    const coex = event === 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING';
    check(event === 'FINISH' || (coex && coexistence));
    await db.runTransaction(async (tx) => {
      const s = (await tx.get(state)).data();
      check(s && nonce && nonce === s.nonce && s.vence.toMillis() > Date.now(), 'REINICIAR_META');
      tx.delete(state);
    });
    const appSecret = await secret('plataforma', 'meta_firma');
    check(appSecret && digits(appId), 'CONFIGURAR_META');
    const before = (await tenant.get()).data();
    check(
      !before?.servicio_suspendido && (!before?.phone_number_id || before.phone_number_id === phone),
      'REVISAR_CUENTA',
    );
    const dir = await db.doc('Directorio/' + uid).get();
    check(
      !dir.exists || ['activo', 'aprobado', 'verificado'].includes(dir.data().estado_moderacion),
      'REVISAR_DIRECTORIO',
    );
    const token = (
      await api('oauth/access_token', null, { client_id: appId, client_secret: appSecret, code })
    ).access_token;
    check(token, 'AUTORIZACION_INVALIDA');
    const phones = await api(
      waba + '/phone_numbers?fields=id,display_phone_number,status&limit=100',
      token,
    );
    const line = phones.data?.find((x) => x.id === phone);
    check(line, 'LINEA_NO_AUTORIZADA');
    // La cuenta y el número deben estar disponibles antes de registrar nada.
    const lock = db.doc('wa11_numbers/' + phone);
    await db.runTransaction(async (tx) => {
      const t = (await tx.get(tenant)).data(),
        l = (await tx.get(lock)).data();
      const existing = await tx.get(
        db.collection('wa_tenants').where('phone_number_id', '==', phone).limit(2),
      );
      check(
        !t?.servicio_suspendido &&
          (!t?.phone_number_id || t.phone_number_id === phone) &&
          (!t?.comercioId || t.comercioId === uid),
        'REVISAR_CUENTA',
      );
      check((!l || l.uid === uid) && existing.docs.every((d) => d.id === uid), 'LINEA_OCUPADA');
      const previous = (await tx.get(db.doc('wa11_accounts/' + uid))).data();
      check(!previous || previous.phone === phone, 'REVISAR_CUENTA');
      tx.set(lock, { uid });
      tx.set(db.doc('wa11_accounts/' + uid), { phone, waba, coex, etapa: 'vinculando' });
    });
    await save(uid, 'meta_whatsapp', token);
    check((await api(waba + '/subscribed_apps', token, {})).success === true, 'FALTA_SUSCRIPCION');
    if (!coex && line.status !== 'CONNECTED') {
      let pin = await secret(uid, 'registro_meta_pin');
      if (!pin) {
        pin = String(randomInt(1000000)).padStart(6, '0');
        await save(uid, 'registro_meta_pin', pin);
      }
      check(
        (await api(phone + '/register', token, { messaging_product: 'whatsapp', pin })).success ===
          true,
        'FALTA_REGISTRO',
      );
    }
    const status = await api(phone + '?fields=id,status', token);
    check(status.id === phone && status.status === 'CONNECTED', 'REGISTRO_PENDIENTE');
    await db.runTransaction(async (tx) => {
      const t = (await tx.get(tenant)).data() || {};
      const directory = await tx.get(db.doc('Directorio/' + uid));
      check(
        !t.servicio_suspendido && (!t.phone_number_id || t.phone_number_id === phone),
        'REVISAR_CUENTA',
      );
      check(
        !directory.exists ||
          ['activo', 'aprobado', 'verificado'].includes(directory.data().estado_moderacion),
        'REVISAR_DIRECTORIO',
      );
      tx.set(
        tenant,
        {
          wa11: true,
          independiente: !directory.exists,
          comercioId: uid,
          phone_number_id: phone,
          waba_id: waba,
          coexistencia: coex,
          telefono_solicitado: line.display_phone_number || '',
          estado_activacion: 'activo',
          activo: t.activo === true && require('../comercio/canal').revisado(t),
          verificacion_comercio: { estado: 'verificado' },
          limites: t.limites || { conversaciones_24h_mes: 500, tokens_mes: 1500000 },
          actualizado_en_ms: Date.now(),
        },
        { merge: true },
      );
      tx.update(db.doc('wa11_accounts/' + uid), { etapa: 'conectado' });
    });
    return { conectado: true, numero: line.display_phone_number };
  };
}
module.exports = { signup };
