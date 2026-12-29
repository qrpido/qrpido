'use strict';
const { signup } = require('./signup');
const { verificarDisponibilidadHandle, reservarHandle } = require('./handles');
const { providers } = require('./router');
const { check } = require('./graph');
const { evaluarAppCheck } = require('../security/appCheckMonitor');
const { guardarItemBoveda, leerSecretoBoveda } = require('../security/credentialsVault');
const { gestionarCalendarioPortal } = require('./calendarSync');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');
const { COLECCIONES_V12, leerReglasComercio } = require('../v12/commercialEngine');
const { resolverTicketConciliacion } = require('../v12/edtConciliationBridge');
const {
  generarInformeProactivoOwner,
  construirPaqueteAuditoriaFrontera,
  aplicarParcheJsonComercio,
} = require('../v12/buzzAndPatch');

function handler({ db, key, box, verify, verifyAppCheck, getBucket = null, subirJsonOverride = null, eliminarObjetoOverride = null, connect = signup({ db, key }) }) {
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
    const ac = await evaluarAppCheck({ req, res, verifyAppCheck, endpoint: 'waPortalApi:' + (req.path.split('/').pop() || ''), uid });
    if (!ac.ok) return res.status(401).json({ ok: false, error: 'APP_CHECK_REQUERIDO' });
    try {
      const action = req.path.split('/').pop(),
        b = req.body || {};
      let result;
      if(action==='comercio'){
        result=await require('../comercio/portal').comercio(db,uid,b,{session,getBucket,subirJsonOverride,eliminarObjetoOverride});
      } else if (action === 'handle-disponible') {
        result = await verificarDisponibilidadHandle(db, uid, b.handle);
      } else if (action === 'handle-reservar') {
        const out = await reservarHandle(db, uid, b.handle);
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (['inicio', 'finalizar'].includes(action)) {
        check(session.email_verified === true, 'VERIFICA_CORREO');
        result = await connect(uid, action, b);
      } else if (action === 'tickets-conciliacion') {
        const snap = await db
          .collection(COLECCIONES_V12.tickets)
          .where('comercioId', '==', uid)
          .limit(60)
          .get();
        const tickets = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() || {}) }))
          .sort((a, b2) => Number(b2.creado_en_ms || 0) - Number(a.creado_en_ms || 0))
          .slice(0, 40);
        result = { tickets };
      } else if (action === 'resolver-ticket') {
        const out = await resolverTicketConciliacion({
          db,
          ticketId: b.ticketId,
          comercioId: uid,
          nuevoEstado: b.estado,
          montoRecibidoCop: b.montoRecibidoCop,
          resolutionNote: b.nota,
          resueltoPor: uid,
        });
        check(out.ok, out.error || 'NO_RESUELTO');
        result = out;
      } else if (action === 'bandeja') {
        const ahora = Date.now();
        const snap = await db
          .collection('wa11_inbox')
          .doc(uid)
          .collection('wa11_chats')
          .limit(60)
          .get();
        const heads = snap.docs
          .map((d) => {
            const x = d.data() || {};
            return {
              id: d.id,
              masked: x.masked || 'Chat',
              last: Number(x.last || 0),
              until: Number(x.until || 0),
              human: x.human === true,
              reason: x.reason || '',
              revision: Number(x.revision || 0),
              epoch: Number(x.epoch || 0),
              lastTag: x.lastTag || '',
            };
          })
          .filter((h) => h.until > ahora)
          .sort((a, b2) => b2.until - a.until);
        result = { heads };
      } else if (action === 'buzz-informe') {
        const periodo = obtenerPeriodoMensual();
        const [tSnap, buzzSnap, statsSnap, reglasDoc] = await Promise.all([
          db.doc(`wa_tenants/${uid}`).get(),
          db.collection(COLECCIONES_V12.buzz).doc(`${uid}_${periodo}`).get(),
          db.doc(`wa11_stats/${uid}_${periodo}`).get(),
          leerReglasComercio(db, uid),
        ]);
        const tenantData = tSnap.exists ? tSnap.data() || {} : {};
        result = {
          informe: generarInformeProactivoOwner({
            buzzDoc: buzzSnap.exists ? buzzSnap.data() : {},
            statsDoc: statsSnap.exists ? statsSnap.data() : {},
            reglasDoc,
            modoOperativo: tenantData.modo_operativo || 'comercio_ventas',
          }),
        };
      } else if (action === 'exportar-paquete-ia') {
        const periodo = obtenerPeriodoMensual();
        const [tSnap, buzzSnap, statsSnap, reglasDoc] = await Promise.all([
          db.doc(`wa_tenants/${uid}`).get(),
          db.collection(COLECCIONES_V12.buzz).doc(`${uid}_${periodo}`).get(),
          db.doc(`wa11_stats/${uid}_${periodo}`).get(),
          leerReglasComercio(db, uid),
        ]);
        result = construirPaqueteAuditoriaFrontera({
          comercioId: uid,
          tenant: tSnap.exists ? tSnap.data() : {},
          buzzDoc: buzzSnap.exists ? buzzSnap.data() : {},
          statsDoc: statsSnap.exists ? statsSnap.data() : {},
          reglasDoc,
        });
      } else if (action === 'importar-parche-ia') {
        const out = await aplicarParcheJsonComercio({
          db,
          comercioId: uid,
          rawPatch: b.patch,
          actorUid: uid,
        });
        if (!out.ok) {
          return res.status(400).json({ ok: false, error: out.error, rechazadas: out.rechazadas || [] });
        }
        result = out;
      } else if (action === 'modo-comercial-v12') {
        const habilitado = b.v12_comercial === true;
        await db.doc(`wa_tenants/${uid}`).set(
          {
            comercioId: uid,
            v12_comercial: habilitado,
            actualizado_en_ms: Date.now(),
          },
          { merge: true }
        );
        result = { v12_comercial: habilitado };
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
