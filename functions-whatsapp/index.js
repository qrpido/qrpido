'use strict';

const admin = require('firebase-admin');
const { onRequest } = require('firebase-functions/v2/https');
const { onDocumentCreated, onDocumentUpdated, onDocumentWritten } = require('firebase-functions/v2/firestore');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineSecret } = require('firebase-functions/params');

const { manejarVerificacionGet, validarComercioIdQuery } = require('./src/webhook/verifyGet');
const { manejarWebhookPost } = require('./src/webhook/ingestPost');
const { obtenerTokenMeta } = require('./src/meta/tokenAdapter');
const { enviarMensajeTextoMeta } = require('./src/meta/client');
const { crearProcesadorCmv } = require('./src/cmv/cmvPipeline');
const { leerSecretoBoveda } = require('./src/security/credentialsVault');
const { createCredentialsApiHandler } = require('./src/security/credentialsApi');
const { createPlaybookGeneratorApiHandler } = require('./src/playbooks/playbookGeneratorApi');
const { createChatSimulatorApiHandler } = require('./src/simulator/chatSimulatorApi');
const {
  procesarCambioEstadoTicket,
  sincronizarPagoConfirmadoPos,
} = require('./src/v12/edtConciliationBridge');
const { ejecutarBarridoRetomas, consolidarTelemetriaProgramadaEnBatch } = require('./src/v12/retomaScheduler');

if (!admin.apps.length) {
  admin.initializeApp();
}

const WA_VAULT_KEY = defineSecret('WA_VAULT_KEY');

function createWebhookHandler(deps) {
  return async function waWebhookHandler(req, res) {
    try {
      const checkScope = validarComercioIdQuery(req.query?.comercioId);
      if (!checkScope.ok) {
        return res.status(400).json({ ok: false, error: checkScope.error });
      }

      if (req.method === 'GET') {
        const verifyToken =
          typeof deps.getVerifyToken === 'function'
            ? await deps.getVerifyToken(checkScope.comercioId)
            : '';
        const out = manejarVerificacionGet({ query: req.query, verifyToken });
        res.status(out.status);
        if (out.contentType) res.set('Content-Type', out.contentType);
        return typeof out.body === 'string' ? res.send(out.body) : res.json(out.body);
      }

      if (req.method === 'POST') {
        const rawBody = Buffer.isBuffer(req.rawBody)
          ? req.rawBody
          : typeof req.rawBody === 'string'
            ? Buffer.from(req.rawBody, 'utf8')
            : null;
        const signatureHeader =
          typeof req.get === 'function'
            ? req.get('x-hub-signature-256')
            : req.headers?.['x-hub-signature-256'] || req.headers?.['X-Hub-Signature-256'];

        const out = await manejarWebhookPost({
          rawBody,
          signatureHeader,
          comercioIdEsperado: checkScope.comercioId,
          deps,
        });
        return res.status(out.status).json(out.body);
      }

      return res.status(405).json({ ok: false, error: 'METODO_NO_PERMITIDO' });
    } catch {
      return res.status(500).json({ ok: false, error: 'ERROR_INTERNO_WEBHOOK' });
    }
  };
}

const db = admin.firestore();

function resolverVaultKey() {
  try {
    return WA_VAULT_KEY.value() || process.env.WA_VAULT_KEY || '';
  } catch {
    return process.env.WA_VAULT_KEY || '';
  }
}

const getGeminiApiKey = (comercioId) =>
  leerSecretoBoveda({
    db,
    comercioId,
    item: 'gemini_ia',
    vaultKey: resolverVaultKey(),
    fallback: process.env.GEMINI_API_KEY || '',
  });

const { handler } = require('./src/v11/portal');
const key = resolverVaultKey;
const route = require('./src/v11/router').router({ db, key });
const box = require('./src/v11/inbox').inbox({ db, key, route });
const verify = (token) => admin.auth().verifyIdToken(token, true);
const options = { region: 'us-central1', secrets: [WA_VAULT_KEY], maxInstances: 10, memory: '256MiB' };
const verifyAppCheck = (token) => admin.appCheck().verifyToken(token);
const { evaluarAppCheck } = require('./src/security/appCheckMonitor');
function conMonitoreoAppCheck(endpoint, fn) {
  return async (req, res) => {
    if (req.method !== 'OPTIONS') {
      const ac = await evaluarAppCheck({ req, res, verifyAppCheck, endpoint });
      if (!ac.ok) return res.status(401).json({ ok: false, error: 'APP_CHECK_REQUERIDO' });
    }
    return fn(req, res);
  };
}
const getBucket = () => admin.storage().bucket();
const waPortalApi = onRequest(options, handler({ db, key, box, verify, verifyAppCheck, getBucket }));
const WA_RETRY_MAX_AGE_MS = 90 * 1000;

const waAtender = onDocumentCreated(
  { ...options, document: 'wa11_inbox/{uid}/wa11_chats/{chat}/wa11_text/{item}', retry: true },
  async (event) => {
    const { data, params: { uid, chat, item } } = event;
    if (data?.data()?.status !== 'queued') return;
    const eventMs = Date.parse(event.time || '') || Date.now();
    if (Date.now() - eventMs > WA_RETRY_MAX_AGE_MS) {
      const cid = String(item || '').slice(0, 16);
      console.error(JSON.stringify({ ev: 'wa_work_dead_letter', correlationId: cid, tenantId: uid, messageId: item, reason: 'retry_expired' }));
      await db.doc('wa11_dead_letter/' + uid + '_' + item).set({
        comercioId: uid,
        chat,
        item,
        stage: 'work',
        correlationId: cid,
        reason: 'retry_expired',
        at: Date.now(),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      }, { merge: true }).catch(() => {});
      await db.doc('wa11_inbox/' + uid + '/wa11_chats/' + chat).set(
        { human: true, reason: 'dead_letter', revision: admin.firestore.FieldValue.increment(1) },
        { merge: true },
      ).catch(() => {});
      return;
    }
    await box.work(uid, chat, item);
  },
);

const wa12OnTicketConciliacion = onDocumentUpdated(
  { ...options, document: 'wa12_conciliacion_tickets/{ticketId}', retry: true },
  async (event) => {
    const eventMs = Date.parse(event.time || '') || Date.now();
    if (Date.now() - eventMs > WA_RETRY_MAX_AGE_MS) return;
    const { data, params: { ticketId } } = event;
    await procesarCambioEstadoTicket({
      db,
      beforeData: data?.before?.data() || null,
      afterData: data?.after?.data() || null,
      ticketId,
      notifyCustomer: (uid, chat, text, meta) => box.sendSystemNotice(uid, chat, text, meta),
    });
  },
);

const wa12OnPagoPasarelaAprobado = onDocumentWritten(
  { ...options, document: 'Directorio/{comercioId}/Pagos_Confirmados/{pagoId}', retry: true },
  async (event) => {
    const eventMs = Date.parse(event.time || '') || Date.now();
    if (Date.now() - eventMs > WA_RETRY_MAX_AGE_MS) return;
    const { data, params: { comercioId } } = event;
    const after = data?.after?.data() || null;
    if (!after) return;
    await sincronizarPagoConfirmadoPos({
      db,
      comercioId,
      pagoData: after,
    });
  },
);

const wa12RetomaScheduler = onSchedule(
  {
    schedule: 'every 5 minutes',
    timeZone: 'America/Bogota',
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 1,
    secrets: [WA_VAULT_KEY],
  },
  async () => {
    const ahoraMs = Date.now();
    const resVenc = await require('./src/comercio/pedidos')
      .vencerConResumen(db, ahoraMs)
      .catch((e) => {
        console.error('GK43_VENCIMIENTOS', e.code);
        return { lecturasGlobalesInfra: 0, lecturasPorComercio: {}, reintentosPorComercio: {} };
      });
    const resRet = await ejecutarBarridoRetomas({
      db,
      ahoraMs,
      consolidarTelemetria: false,
      sendWithin24h: (uid, chat, text, meta) => box.sendSystemNotice(uid, chat, text, meta),
    });
    const resRem = await require('./src/v11/agendaReminders')
      .ejecutarBarridoRecordatoriosAgenda({
        db,
        ahoraMs,
        sendWithin24h: (uid, chat, text, meta) => box.sendSystemNotice(uid, chat, text, meta),
      })
      .catch((e) => {
        console.error('GK50_AGENDA_REMINDERS', e.message);
        return { enviados: 0, pendientesPlantilla: 0, lecturasGlobalesInfra: 0, lecturasPorComercio: {} };
      });
    const lecturasPorComercio = { ...(resRet.lecturasPorComercio || {}) };
    for (const [cid, n] of Object.entries(resRem.lecturasPorComercio || {})) {
      lecturasPorComercio[cid] = (lecturasPorComercio[cid] || 0) + Number(n || 0);
    }
    for (const [cid, n] of Object.entries(resVenc.lecturasPorComercio || {})) {
      lecturasPorComercio[cid] = (lecturasPorComercio[cid] || 0) + Number(n || 0);
    }
    await consolidarTelemetriaProgramadaEnBatch({
      db,
      ahoraMs,
      lecturasGlobalesInfra: Number(resVenc.lecturasGlobalesInfra || 0) + Number(resRet.lecturasGlobalesInfra || 0) + Number(resRem.lecturasGlobalesInfra || 0),
      lecturasPorComercio,
      reintentosPorComercio: resVenc.reintentosPorComercio || {},
    }).catch((e) => console.error('GK45_TELEMETRIA_SCHEDULER', e.message));
  },
);

const simulate = async ({ tenant, mensaje }) => {
  const d = await route(tenant, mensaje.texto, true, { chat: 'simulador_preview', nowMs: Date.now() });
  return {
    respuesta: d.text,
    capaEjecutada: d.layer,
    plantillaId: d.ids?.join(','),
    handoffActivado: d.human,
    interactive: d.interactive || null,
    tokensEntrada: d.incoming || 0,
    tokensSalida: d.out || 0,
  };
};

const waWebhook = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 20,
    secrets: [WA_VAULT_KEY],
  },
  createWebhookHandler({
    db,
    getAppSecret: (comercioId) =>
      leerSecretoBoveda({
        db,
        comercioId,
        item: 'meta_firma',
        vaultKey: resolverVaultKey(),
        fallback: comercioId ? '' : process.env.WA_META_APP_SECRET || '',
        soloScopeComercio: Boolean(comercioId),
      }),
    getVerifyToken: (comercioId) =>
      leerSecretoBoveda({
        db,
        comercioId,
        item: 'webhook_token',
        vaultKey: resolverVaultKey(),
        fallback: comercioId ? '' : process.env.WA_META_VERIFY_TOKEN || '',
        soloScopeComercio: Boolean(comercioId),
      }),
    getDefaultAccessToken: (comercioId) =>
      leerSecretoBoveda({
        db,
        comercioId,
        item: 'meta_whatsapp',
        vaultKey: resolverVaultKey(),
        fallback: process.env.WA_META_ACCESS_TOKEN || '',
      }),
    inbox: box,
  }),
);

const waCredencialesApi = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 10,
    secrets: [WA_VAULT_KEY],
  },
  conMonitoreoAppCheck('waCredencialesApi', createCredentialsApiHandler({
    db,
    getVaultKey: resolverVaultKey,
    verifyIdToken: verify,
  })),
);

const waPlaybookGenerarApi = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 10,
    secrets: [WA_VAULT_KEY],
  },
  conMonitoreoAppCheck('waPlaybookGenerarApi', createPlaybookGeneratorApiHandler({
    db,
    verifyIdToken: verify,
  })),
);

const waSimuladorApi = onRequest(
  {
    region: 'us-central1',
    memory: '256MiB',
    maxInstances: 10,
    secrets: [WA_VAULT_KEY],
  },
  conMonitoreoAppCheck('waSimuladorApi', createChatSimulatorApiHandler({
    db,
    verifyIdToken: verify,
    getGeminiApiKey,
    simulate,
  })),
);

function observarCanal(coleccion){
 return onDocumentWritten({region:'us-central1',document:coleccion+'/{uid}',retry:true,maxInstances:4},async e=>{
   if(coleccion==='Directorio'&&e.data?.before.exists&&e.data?.after.exists&&
      e.data.before.data().estado_moderacion===e.data.after.data().estado_moderacion)return;
   await require('./src/comercio/canal').sincronizar(db,e.params.uid);
 });
}
const gkProyectarCatalogo = onDocumentWritten(
  { region: 'us-central1', document: 'Directorio/{uid}/productos/{productoId}', retry: true, maxInstances: 4 },
  async (e) => {
    const before = e.data?.before?.exists ? e.data.before.data() : null;
    const after = e.data?.after?.exists ? e.data.after.data() : null;
    await require('./src/comercio/catalogoPublico').sincronizarProductoPublico(
      db,
      e.params.uid,
      e.params.productoId,
      before,
      after,
    );
  },
);

module.exports = {
  gkProyectarCatalogo,
  gkCambioPlan:observarCanal('gk_suscripciones'),
  gkCambioCanal:observarCanal('wa_tenants'),
  gkCambioDirectorio:observarCanal('Directorio'),
  gkCambioConsentimiento:observarCanal('gk_solicitudes'),
  waPortalApi,
  waAtender,
  wa12OnTicketConciliacion,
  wa12OnPagoPasarelaAprobado,
  wa12RetomaScheduler,
  waWebhook,
  waCredencialesApi,
  waPlaybookGenerarApi,
  waSimuladorApi,
  createWebhookHandler,
  createCredentialsApiHandler,
  createPlaybookGeneratorApiHandler,
  createChatSimulatorApiHandler,
  crearProcesadorCmv,
  obtenerTokenMeta,
  enviarMensajeTextoMeta,
};
