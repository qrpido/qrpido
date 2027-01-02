'use strict';
const { signup } = require('./signup');
const { gestionarCrmSuperadmin, obtenerLineaPublica, obtenerTarifasPublicas } = require('./superadminCrm');
const { verificarDisponibilidadHandle, reservarHandle } = require('./handles');
const {
  guardarPaqueteYGenerar,
  listarPaquetesUsuario,
  ocultarPaqueteUsuario,
  guardarRespuestasAprobadas,
  activarPlanOnboarding,
  obtenerEstadoOnboarding, guardarBorradorOnboarding, obtenerBorradorOnboarding,
} = require('./onboardingCamaleon');
const { providers } = require('./router');
const { check } = require('./graph');
const { evaluarAppCheck } = require('../security/appCheckMonitor');
const { guardarItemBoveda, leerSecretoBoveda, descifrarValor } = require('../security/credentialsVault');
const { gestionarCalendarioPortal } = require('./calendarSync');
const { normalizarConfigAgenda } = require('./agendaEngine');
const { normalizarConfigRecordatorios, renderMensajeRecordatorio } = require('./agendaReminders');
const nodeCrypto = require('node:crypto');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');
const { COLECCIONES_V12, leerReglasComercio } = require('../v12/commercialEngine');
const { limpiarCacheIndice } = require('../comercio/catalogoIndex');
const { disponible: stockDisponible } = require('../comercio/inventario');
const { resolverTicketConciliacion, calcularHashComprobante } = require('../v12/edtConciliationBridge');
const {
  generarInformeProactivoOwner,
  construirPaqueteAuditoriaFrontera,
  aplicarParcheJsonComercio,
} = require('../v12/buzzAndPatch');

function handler({ db, key, box, verify, verifyAppCheck, getBucket = null, subirJsonOverride = null, eliminarObjetoOverride = null, connect = signup({ db, key }) }) {
  return async (req, res) => {
        const pubAct = String(req.path || '').replace(/\/+$/, '').split('/').pop();
    if (req.method === 'GET' && pubAct === 'tarifas-publicas') {
      res.set('Cache-Control', 'public, max-age=30');
      try { return res.json({ ok: true, tarifas: await obtenerTarifasPublicas({ db }) }); }
      catch (_) { return res.status(500).json({ ok: false, error: 'TARIFAS_ERROR' }); }
    }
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
      } else if (action === 'onboarding-borrador-cargar') {
        result = await obtenerBorradorOnboarding({ db, uid });
} else if (action === 'onboarding-borrador-guardar') {
        const out = await guardarBorradorOnboarding({ db, uid, body: b });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (action === 'onboarding-estado') {
        result = await obtenerEstadoOnboarding({ db, uid });
      } else if (action === 'onboarding-paquete') {
        const out = await guardarPaqueteYGenerar({ db, key, uid, body: b, getBucket });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (action === 'onboarding-paquetes') {
        result = await listarPaquetesUsuario({ db, uid });
      } else if (action === 'onboarding-paquete-ocultar') {
        const out = await ocultarPaqueteUsuario({ db, uid, paqueteId: b.paqueteId });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (action === 'onboarding-aprobar') {
        const out = await guardarRespuestasAprobadas({ db, uid, body: b });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (action === 'crm') {
        const out = await gestionarCrmSuperadmin({ db, key, uid, email: session.email || '', emailVerified: session.email_verified === true, body: b });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (action === 'linea-publica') {
        result = await obtenerLineaPublica({ db });
      } else if (action === 'activar-plan') {
        const tarifas = await obtenerTarifasPublicas({ db }).catch(() => null);
        const out = await activarPlanOnboarding({ db, uid, planId: b.planId, handle: b.handle, body: b, tarifas });
        if (!out.ok) return res.status(out.status || 400).json(out);
        result = out;
      } else if (['inicio', 'finalizar'].includes(action)) {
        check(session.email_verified === true, 'VERIFICA_CORREO');
        result = await connect(uid, action, b);
      } else if (action === 'tickets-conciliacion') {
        const ahora = Date.now();
        const hoyCorte = ahora - 24 * 3600 * 1000;
        const [snap, tSnap] = await Promise.all([
          db.collection(COLECCIONES_V12.tickets)
            .where('comercioId', '==', uid)
            .limit(150)
            .get(),
          db.doc('wa_tenants/' + uid).get(),
        ]);
        const tickets = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() || {}) }))
          .sort((a, b2) => Number(b2.creado_en_ms || 0) - Number(a.creado_en_ms || 0));
        const counts = { total: tickets.length, pendientes: 0, aprobados: 0, alertas: 0, montoHoyCop: 0 };
        for (const tk of tickets) {
          if (tk.status === 'PENDIENTE_REVISION') counts.pendientes++;
          else if (tk.status === 'APROBADO_CONCILIADO') {
            counts.aprobados++;
            if (Number(tk.resuelto_en_ms || tk.actualizado_en_ms || 0) >= hoyCorte) {
              counts.montoHoyCop += Number(tk.monto_recibido_cop || tk.amount_cop || 0);
            }
          } else counts.alertas++;
        }
        const bc = (tSnap.exists && tSnap.data()?.banco_conciliacion) || {};
        const bancoConfig = {
          pais: String(bc.pais || 'CO'),
          provider: String(bc.provider || 'manual'),
          enabled: bc.enabled === true && String(bc.provider || 'manual') !== 'manual',
          accountHint: String(bc.accountHint || ''),
          hasSecret: bc.hasSecret === true,
          updatedAt: Number(bc.updatedAt || 0),
        };
        result = { tickets, counts, bancoConfig, serverNow: ahora };
      } else if (action === 'banco-config') {
        const provAllow = new Set([
          'manual',
          'bancolombia_empresas', 'nequi_negocios', 'wompi_api',
          'stripe_us', 'plaid_ach', 'mercury_us',
          'bdv_api', 'banesco_ve', 'bancamiga_ve', 'binance_pay',
          'pix_efi_openfinance', 'mercadopago_br',
          'spei_stp', 'mercadopago_mx', 'conekta_mx',
          'mercadopago_ar', 'modo_ar', 'bind_coelsa_ar',
          'khipu_cl', 'fintoc_cl', 'flow_cl', 'mercadopago_cl',
          'webhook_erp',
        ]);
        const paisAllow = new Set(['CO', 'US', 'VE', 'BR', 'MX', 'AR', 'CL']);
        const prov = String(b.provider || 'manual').trim().toLowerCase();
        check(provAllow.has(prov), 'PROVEEDOR_BANCO_INVALIDO');
        const paisRaw = String(b.pais || 'CO').trim().toUpperCase();
        const pais = paisAllow.has(paisRaw) ? paisRaw : 'CO';
        const accountHint = String(b.accountHint || '').trim().slice(0, 64);
        const secretKey = String(b.secretKey || '').trim();
        let hasSecret = false;
        if (secretKey) {
          check(secretKey.length >= 8 && secretKey.length <= 512, 'CLAVE_BANCO_INVALIDA');
          await guardarItemBoveda({
            db, comercioId: uid, item: 'banco_api', valor: secretKey, vaultKey: key(),
          });
          hasSecret = true;
        } else {
          const prev = await db.doc('wa_tenants/' + uid).get();
          hasSecret = Boolean(prev.exists && prev.data()?.banco_conciliacion?.hasSecret);
        }
        const enabled = prov !== 'manual' && b.enabled !== false && hasSecret;
        const bancoConfig = {
          pais,
          provider: prov,
          enabled,
          accountHint,
          hasSecret,
          updatedAt: Date.now(),
        };
        await db.doc('wa_tenants/' + uid).set({ banco_conciliacion: bancoConfig }, { merge: true });
        result = { bancoConfig };
      } else if (action === 'registrar-voucher-ocr') {
        const ahora = Date.now();
        const paisAllow = new Set(['CO', 'US', 'VE', 'BR', 'MX', 'AR', 'CL']);
        const monAllow = new Set(['COP', 'USD', 'VES', 'BRL', 'MXN', 'ARS', 'CLP']);
        const DEF_MON = { CO: 'COP', US: 'USD', VE: 'VES', BR: 'BRL', MX: 'MXN', AR: 'ARS', CL: 'CLP' };
        const INT_MON = new Set(['COP', 'CLP']);
        const paisRaw = String(b.pais || 'CO').trim().toUpperCase();
        const pais = paisAllow.has(paisRaw) ? paisRaw : 'CO';
        const monRaw = String(b.moneda || DEF_MON[pais] || 'COP').trim().toUpperCase();
        const moneda = monAllow.has(monRaw) ? monRaw : (DEF_MON[pais] || 'COP');
        const banco = String(b.banco || '').trim().slice(0, 48);
        const referencia = String(b.referencia || '').trim().toUpperCase().replace(/[^A-Z0-9\-]/g, '').slice(0, 64);
        const rawMonto = Number(b.monto ?? b.montoCop ?? 0);
        const monto = Number.isFinite(rawMonto) && rawMonto > 0
          ? (INT_MON.has(moneda) ? Math.round(rawMonto) : Math.round(rawMonto * 100) / 100)
          : 0;
        const montoCop = moneda === 'COP' ? Math.round(monto) : 0;
        const fecha = String(b.fecha || '').trim().slice(0, 40);
        const origen = ['ocr_local', 'qr_local', 'texto_pegado'].includes(b.origen) ? b.origen : 'ocr_local';
        const rawHash = String(b.receiptHash || '').trim().toLowerCase();
        const receiptHash = /^[a-f0-9]{64}$/.test(rawHash)
          ? rawHash
          : calcularHashComprobante({
              monto: Math.round(monto * 100),
              referencia,
              texto: [pais, moneda, banco, fecha, referencia].join(':'),
            });
        const hashSnap = await db.collection(COLECCIONES_V12.receiptHashes)
          .doc(uid + '__' + receiptHash).get();
        const prevHash = hashSnap.exists ? (hashSnap.data() || {}) : null;
        const targetTicket = String(b.ticketId || '').trim().slice(0, 80);
        const duplicate = Boolean(prevHash && prevHash.ticket_id && prevHash.ticket_id !== targetTicket);

        let matchedTicketId = targetTicket;
        if (!matchedTicketId) {
          const pSnap = await db.collection(COLECCIONES_V12.tickets)
            .where('comercioId', '==', uid)
            .limit(80)
            .get();
          const pend = pSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() || {}) }))
            .filter((x) => x.status === 'PENDIENTE_REVISION');
          const byRef = referencia
            ? pend.find((x) => String(x.reference_code || '').trim().toUpperCase() === referencia)
            : null;
          const byAmt = !byRef && monto > 0
            ? pend.find((x) => {
                const tkMon = String(x.currency || 'COP').toUpperCase();
                const tkVal = Number(x.amount_value ?? x.amount_cop ?? 0);
                return tkMon === moneda && Math.abs(tkVal - monto) < 0.015;
              })
            : null;
          matchedTicketId = (byRef || byAmt)?.id || '';
        }

        if (matchedTicketId && !duplicate) {
          const tRef = db.collection(COLECCIONES_V12.tickets).doc(matchedTicketId);
          const tDoc = await tRef.get();
          if (tDoc.exists && tDoc.data()?.comercioId === uid) {
            const cur = tDoc.data() || {};
            await tRef.set({
              country: pais,
              currency: moneda,
              bank_entity: banco || cur.bank_entity || '',
              reference_code: referencia || cur.reference_code || '',
              amount_value: cur.amount_value || monto,
              amount_cop: cur.amount_cop || montoCop,
              ocr_data: {
                pais, moneda, banco, referencia, monto, fecha, origen, receiptHash,
                verificacion: 'EXTRAIDO_PENDIENTE_BANCO',
                extraido_en_ms: ahora,
              },
              actualizado_en_ms: ahora,
            }, { merge: true });
          }
        }

        const tenSnap = await db.doc('wa_tenants/' + uid).get();
        const bc = (tenSnap.exists && tenSnap.data()?.banco_conciliacion) || {};
        const bankCheck = bc.enabled && bc.provider && bc.provider !== 'manual'
          ? {
              checked: false,
              provider: bc.provider,
              status: 'EN_COLA_API_BANCO',
              message: 'Extracto ' + pais + ' (' + moneda + ') listo para cruce por referencia + monto en ' + bc.provider + '.',
            }
          : {
              checked: false,
              provider: 'manual',
              status: 'PENDIENTE_VERIFICACION_BANCO',
              message: 'Lectura local ' + pais + ' (' + moneda + ') lista ($0 IA). Confirma el ingreso real en tu banco antes de aprobar.',
            };
        result = {
          duplicate,
          duplicateTicketId: duplicate ? String(prevHash.ticket_id || '') : '',
          matchedTicketId,
          receiptHash,
          extracted: { pais, moneda, banco, referencia, monto, fecha, origen },
          bankCheck,
        };
      } else if (action === 'resolver-ticket') {
        const monAllow = new Set(['COP', 'USD', 'VES', 'BRL', 'MXN', 'ARS', 'CLP']);
        const INT_MON = new Set(['COP', 'CLP']);
        const monRaw = String(b.moneda || 'COP').trim().toUpperCase();
        const moneda = monAllow.has(monRaw) ? monRaw : 'COP';
        const montoDec = Number(b.montoRecibido ?? b.montoRecibidoCop);
        const montoNorm = Number.isFinite(montoDec)
          ? (INT_MON.has(moneda) ? Math.round(montoDec) : Math.round(montoDec * 100) / 100)
          : null;
        const out = await resolverTicketConciliacion({
          db,
          ticketId: b.ticketId,
          comercioId: uid,
          nuevoEstado: b.estado,
          montoRecibidoCop: montoNorm !== null ? Math.round(montoNorm) : null,
          resolutionNote: b.nota,
          resueltoPor: uid,
          txExterno: b.txExterno || '',
        });
        check(out.ok, out.error || 'NO_RESUELTO');
        if (moneda !== 'COP' && montoNorm !== null && out.ticket?.ticket_id) {
          await db.collection(COLECCIONES_V12.tickets).doc(out.ticket.ticket_id).set({
            currency: moneda,
            monto_recibido_valor: montoNorm,
          }, { merge: true }).catch(() => {});
        }
        result = out;
      } else if (action === 'bandeja') {
        const ahora = Date.now();
        const col = db.collection('wa11_inbox').doc(uid).collection('wa11_chats');
        const snap = await col.orderBy('last', 'desc').limit(250).get()
          .catch(() => col.limit(250).get());
        const heads = snap.docs.map((d) => {
          const x = d.data() || {};
          const until = Number(x.until || 0);
          const windowOpen = until > ahora;
          const archived = x.archived === true;
          let preview = '';
          try { if (x.previewEnc) preview = descifrarValor(x.previewEnc, key()); } catch (_) {}
          return {
            id: d.id,
            masked: x.masked || 'Chat',
            last: Number(x.last || 0),
            until,
            windowOpen,
            archived,
            archivedAt: Number(x.archivedAt || 0),
            human: x.human === true,
            reason: x.reason || '',
            revision: Number(x.revision || 0),
            epoch: Number(x.epoch || 0),
            lastTag: x.lastTag || '',
            lastKind: x.lastKind || 'text',
            hasVoice: Boolean(x.hasVoice),
            hasReceipt: Boolean(x.hasReceipt),
            preview: String(preview || '').slice(0, 120),
          };
        }).sort((a, b2) => (b2.last || b2.until) - (a.last || a.until));
        const counts = { total: heads.length, urgentes: 0, bot: 0, human: 0, historial: 0, activos: 0 };
        for (const h of heads) {
          if (h.archived || !h.windowOpen) { counts.historial++; }
          else {
            counts.activos++;
            if (h.human && h.reason !== 'manual') counts.urgentes++;
            else if (h.human) counts.human++;
            else counts.bot++;
          }
        }
        result = { heads, counts, serverNow: ahora };
      } else if (action === 'buzz-informe') {
        const periodo = obtenerPeriodoMensual();
        const [tSnap, buzzSnap, statsSnap, usageSnap, reglasDoc] = await Promise.all([
          db.doc('wa_tenants/' + uid).get(),
          db.collection(COLECCIONES_V12.buzz).doc(uid + '_' + periodo).get(),
          db.doc('wa11_stats/' + uid + '_' + periodo).get(),
          db.doc('wa11_usage/' + uid + '_' + periodo).get().catch(() => null),
          leerReglasComercio(db, uid),
        ]);
        const tenantData = tSnap.exists ? (tSnap.data() || {}) : {};
        const statsData = statsSnap.exists ? (statsSnap.data() || {}) : {};
        const usageData = (usageSnap && usageSnap.exists) ? (usageSnap.data() || {}) : {};
        const mNum = (k) => Math.max(Number(statsData[k] || 0), Number(usageData[k] || 0));

        const planId = String(tenantData.plan || tenantData.plan_id || 'base').trim().toLowerCase();
        const PLAN_DEF = {
          base: { lbl: 'Plan Base', msg: 1500, tok: 1500000 },
          self_service_base: { lbl: 'Plan Base', msg: 1500, tok: 1500000 },
          self_service_anual: { lbl: 'Plan Anual', msg: 2500, tok: 2500000 },
          crecimiento: { lbl: 'Crecimiento', msg: 5000, tok: 4000000 },
          plan_pro: { lbl: 'Plan Pro', msg: 10000, tok: 8000000 },
          escala: { lbl: 'Escala', msg: 15000, tok: 12000000 },
        };
        const pDef = PLAN_DEF[planId] || { lbl: 'Plan Base', msg: 1500, tok: 1500000 };
        const lim = tenantData.limites || {};
        const extraMsg = Math.max(0, Number(tenantData.paquete_extra_mensajes || lim.mensajes_extra || 0));
        const baseMsg = Number(lim.mensajes_mes ?? lim.respuestas_mes ?? pDef.msg);
        const mensajesLimite = Math.max(100, (Number.isFinite(baseMsg) && baseMsg > 0 ? baseMsg : pDef.msg) + extraMsg);
        const baseTok = Number(lim.tokens_mes ?? pDef.tok);
        const tokensLimite = Math.max(100000, Number.isFinite(baseTok) && baseTok > 0 ? baseTok : pDef.tok);

        const capa0 = mNum('turnos_capa0_cero_tokens');
        const transac = mNum('turnos_transaccionales');
        const respDet = Math.max(mNum('respuestas_deterministas'), capa0 + transac);
        const turnosIa = Math.max(mNum('turnos_ia'), mNum('llamadas_ia'), mNum('turnos_llm'));
        const entrantes = mNum('mensajes_entrantes');
        const salientes = mNum('mensajes_salientes');
        const informe = generarInformeProactivoOwner({
          buzzDoc: buzzSnap.exists ? buzzSnap.data() : {},
          statsDoc: statsData,
          reglasDoc,
          modoOperativo: tenantData.modo_operativo || 'comercio_ventas',
        });
        const turnosInf = Number(informe?.resumen?.turnos_totales || 0);
        const mensajesUsados = Math.max(salientes, respDet + turnosIa, turnosInf, entrantes);
        const tokensUsados = Math.max(mNum('tokens_totales_gemini'), mNum('tokens_consumidos'), mNum('tokens_ia'));
        const tokensAhorrados = Math.max(mNum('tokens_ahorrados_est'), respDet * 650);
        const notasVoz = mNum('notas_voz_transcritas');
        const erroresVoz = mNum('errores_voz');
        const sesiones24h = mNum('sesiones_ventana_24h');

        const pctMensajes = Math.round((mensajesUsados / mensajesLimite) * 100);
        const pctTokens = Math.min(100, Math.round((tokensUsados / tokensLimite) * 100));
        const totalClasif = Math.max(mensajesUsados, respDet + turnosIa);
        const pctCeroCosto = totalClasif > 0 ? Math.min(100, Math.round((respDet / totalClasif) * 100)) : 100;
        const alertaNivel = pctMensajes >= 100 ? 'blocked' : (pctMensajes >= 95 ? 'crit' : (pctMensajes >= 80 ? 'warn' : 'ok'));

        result = {
          informe,
          consumo: {
            periodo,
            planId,
            planLabel: pDef.lbl,
            activo: tenantData.activo !== false,
            mensajesUsados,
            mensajesLimite,
            extraMsg,
            pctMensajes,
            alertaNivel,
            tokensUsados,
            tokensLimite,
            pctTokens,
            respuestasDeterministas: respDet,
            turnosIa: Math.max(turnosIa, Math.max(0, mensajesUsados - respDet)),
            pctCeroCosto,
            tokensAhorrados,
            notasVoz,
            erroresVoz,
            vozHabilitada: tenantData?.capacidades?.notas_voz !== false,
            sesiones24h,
            mensajesEntrantes: entrantes,
          },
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
      } else if (action === 'catalogo-express-listar') {
        const raiz = db.doc('Directorio/' + uid);
        let snap = await raiz.collection('productos').limit(120).get();
        let colNombre = 'productos';
        if (!snap.docs.length) {
          const altSnap = await raiz.collection('Inventario').limit(120).get();
          if (altSnap.docs.length) { snap = altSnap; colNombre = 'Inventario'; }
        }
        const reglas = await leerReglasComercio(db, uid);
        const mapaAlt = (reglas && reglas.out_of_stock_alternatives && typeof reglas.out_of_stock_alternatives === 'object')
          ? reglas.out_of_stock_alternatives : {};
        const items = snap.docs
          .map((d) => {
            const p = d.data() || {};
            if (p.eliminado === true) return null;
            const stockDisp = stockDisponible(p);
            const agotado = Boolean(p.agotado_manual || p.agotado || p.activo === false || stockDisp <= 0);
            return {
              id: d.id,
              nombre: String(p.nombre || p.titulo || '').trim(),
              precio: Number(p.precio || 0),
              moneda: String(p.moneda || 'COP').toUpperCase(),
              categoria: String(p.categoria || 'General').trim(),
              stock_actual: Number(p.stock_actual ?? p.stock ?? (agotado ? 0 : 10)),
              agotado_manual: Boolean(p.agotado_manual || p.agotado),
              disponible: !agotado,
              alternativa: String(mapaAlt[d.id] || mapaAlt[String(p.sku || '')] || '').trim(),
              actualizado_en_ms: Number(p.actualizado_en_ms || 0),
            };
          })
          .filter((x) => x && x.nombre)
          .sort((a, b2) => Number(b2.disponible) - Number(a.disponible) || a.nombre.localeCompare(b2.nombre, 'es'));
        result = { items, coleccion: colNombre };
      } else if (action === 'catalogo-express-guardar') {
        const ahora = Date.now();
        const nombre = String(b.nombre || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 120);
        check(nombre.length >= 2, 'NOMBRE_PRODUCTO_INVALIDO');
        const precioRaw = Number(b.precio);
        check(Number.isFinite(precioRaw) && precioRaw >= 0 && precioRaw <= 1e9, 'PRECIO_INVALIDO');
        const monAllow = new Set(['COP', 'USD', 'VES', 'BRL', 'MXN', 'ARS', 'CLP']);
        const moneda = monAllow.has(String(b.moneda || 'COP').toUpperCase()) ? String(b.moneda).toUpperCase() : 'COP';
        const precio = (moneda === 'COP' || moneda === 'CLP') ? Math.round(precioRaw) : Math.round(precioRaw * 100) / 100;
        const categoria = String(b.categoria || 'General').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 60) || 'General';
        const stockRaw = Number(b.stock_actual ?? 10);
        const stockActual = Number.isFinite(stockRaw) && stockRaw >= 0 ? Math.min(999999, Math.round(stockRaw)) : 10;
        const agotadoManual = b.agotado_manual === true || stockActual <= 0;
        const alternativa = String(b.alternativa || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 140);
        const rawId = String(b.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
        const docId = rawId || ('p_' + ahora.toString(36) + '_' + Math.random().toString(36).slice(2, 6));

        const raiz = db.doc('Directorio/' + uid);
        const pRef = raiz.collection('productos').doc(docId);
        await pRef.set({
          id_prod: docId,
          nombre,
          precio,
          moneda,
          categoria,
          stock_actual: stockActual,
          stock: stockActual,
          agotado_manual: agotadoManual,
          agotado: agotadoManual,
          activo: true,
          eliminado: false,
          actualizado_en_ms: ahora,
        }, { merge: true });
        await raiz.set({ catalogo_version: ahora, catalogo_json_url: '' }, { merge: true });
        if (typeof b.alternativa === 'string') {
          const rRef = db.collection(COLECCIONES_V12.rules).doc(uid);
          const curR = (await rRef.get()).data() || {};
          const mapAlt = { ...(curR.out_of_stock_alternatives || {}) };
          if (alternativa) mapAlt[docId] = alternativa;
          else delete mapAlt[docId];
          await rRef.set({ out_of_stock_alternatives: mapAlt, actualizado_en_ms: ahora }, { merge: true });
        }
        limpiarCacheIndice(db, uid);
        result = {
          item: {
            id: docId, nombre, precio, moneda, categoria,
            stock_actual: stockActual, agotado_manual: agotadoManual,
            disponible: !agotadoManual && stockActual > 0, alternativa,
          },
        };
      } else if (action === 'catalogo-express-toggle') {
        const ahora = Date.now();
        const docId = String(b.id || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
        check(Boolean(docId), 'ID_PRODUCTO_INVALIDO');
        const agotado = b.agotado === true;
        const raiz = db.doc('Directorio/' + uid);
        let pRef = raiz.collection('productos').doc(docId);
        let snap = await pRef.get();
        if (!snap.exists) {
          const altRef = raiz.collection('Inventario').doc(docId);
          const altSnap = await altRef.get();
          if (altSnap.exists) { pRef = altRef; snap = altSnap; }
        }
        check(snap.exists, 'PRODUCTO_NO_ENCONTRADO');
        const cur = snap.data() || {};
        const patch = { agotado_manual: agotado, agotado, actualizado_en_ms: ahora };
        if (!agotado && Number(cur.stock_actual ?? cur.stock ?? 0) <= 0) {
          patch.stock_actual = 10;
          patch.stock = 10;
        }
        await pRef.set(patch, { merge: true });
        await raiz.set({ catalogo_version: ahora, catalogo_json_url: '' }, { merge: true });
        limpiarCacheIndice(db, uid);
        result = { id: docId, agotado_manual: agotado, disponible: !agotado };
      } else if (action === 'salud-linea') {
        const ahora = Date.now();
        const [tSnap, metaSnap, chatSnap, tokenOk] = await Promise.all([
          db.doc('wa_tenants/' + uid).get(),
          db.doc('wa11_settings/meta').get(),
          db.collection('wa11_inbox').doc(uid).collection('wa11_chats').orderBy('last', 'desc').limit(100).get().catch(() => ({ docs: [] })),
          leerSecretoBoveda({ db, comercioId: uid, item: 'meta_whatsapp', vaultKey: key() }).then(Boolean).catch(() => false),
        ]);
        const t = tSnap.exists ? (tSnap.data() || {}) : {};
        const m = metaSnap.exists ? (metaSnap.data() || {}) : {};
        let ventanasActivas = 0, ventanasVencidas = 0, enviosFallidos = 0;
        for (const d of (chatSnap.docs || [])) {
          const x = d.data() || {};
          if (Number(x.until || 0) > ahora && x.archived !== true) ventanasActivas++;
          else ventanasVencidas++;
          if (x.reason === 'failed') enviosFallidos++;
        }
        const pausa = t.pausa_global || {};
        const pausado = pausa.activa === true || (Boolean(t.phone_number_id) && t.activo === false);
        const conectado = Boolean(t.phone_number_id && tokenOk);
        const semaforo = !conectado ? 'sin_conectar'
          : (pausado ? 'pausado' : (enviosFallidos >= 3 ? 'alerta' : 'saludable'));
        const plantillasDef = [
          { id: 'reactivacion_pedido', nombre: 'seguimiento_pedido', categoria: 'UTILITY', idioma: 'es', texto: 'Hola {{1}}, tu pedido o consulta en {{2}} sigue disponible. Responde este mensaje si deseas continuar.' },
          { id: 'confirmacion_cita', nombre: 'recordatorio_cita', categoria: 'UTILITY', idioma: 'es', texto: 'Hola {{1}}, te recordamos tu cita programada en {{2}}. Responde SI para confirmar o REAGENDAR.' },
          { id: 'pago_pendiente', nombre: 'verificacion_pago', categoria: 'UTILITY', idioma: 'es', texto: 'Hola {{1}}, recibimos tu solicitud en {{2}}. Si ya realizaste la transferencia, envíanos el comprobante por aquí.' },
        ];
        result = {
          salud: {
            semaforo,
            conectado,
            pausado,
            tokenOk,
            metaAppLista: Boolean(m.appId && m.configId),
            coexistencia: m.coexistence === true,
            phoneIdMask: t.phone_number_id ? ('***' + String(t.phone_number_id).slice(-4)) : '',
            wabaMask: t.waba_id ? ('***' + String(t.waba_id).slice(-4)) : '',
            estadoActivacion: String(t.estado_activacion || (conectado ? 'activo' : 'pendiente')),
            mensajePausa: String(pausa.mensaje || 'En este momento nuestro equipo está fuera de horario. Te responderemos apenas volvamos.'),
            pausadoEnMs: Number(pausa.actualizado_en_ms || 0),
            ventanasActivas,
            ventanasVencidas,
            enviosFallidos,
            plantillas: Array.isArray(t.plantillas_reactivacion) && t.plantillas_reactivacion.length ? t.plantillas_reactivacion : plantillasDef,
          },
        };
      } else if (action === 'pausa-global') {
        const ahora = Date.now();
        const pausado = b.pausado === true;
        const mensaje = String(b.mensaje || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 260)
          || 'En este momento nuestro equipo está atendiendo de forma manual. Te responderemos pronto.';
        const tRef = db.doc('wa_tenants/' + uid);
        const tSnap = await tRef.get();
        const cur = tSnap.exists ? (tSnap.data() || {}) : {};
        const patch = {
          pausa_global: { activa: pausado, mensaje, actualizado_en_ms: ahora },
          actualizado_en_ms: ahora,
        };
        if (cur.phone_number_id || cur.estado_activacion === 'activo') {
          patch.activo = !pausado;
        }
        await tRef.set(patch, { merge: true });
        result = { pausado, mensaje, actualizado_en_ms: ahora };
      } else if (action === 'plantillas-guardar') {
        const ahora = Date.now();
        const raw = Array.isArray(b.plantillas) ? b.plantillas : [];
        check(raw.length <= 12, 'MAX_PLANTILLAS');
        const clean = raw.map((p, i) => ({
          id: String(p.id || ('tpl_' + (i + 1))).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || ('tpl_' + (i + 1)),
          nombre: String(p.nombre || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 60),
          categoria: ['UTILITY', 'MARKETING', 'AUTHENTICATION'].includes(String(p.categoria || '').toUpperCase())
            ? String(p.categoria).toUpperCase() : 'UTILITY',
          idioma: ['es', 'es_CO', 'es_MX', 'en_US', 'pt_BR'].includes(String(p.idioma || '')) ? String(p.idioma) : 'es',
          texto: String(p.texto || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 500),
        })).filter((p) => p.nombre.length >= 2 && p.texto.length >= 8);
        await db.doc('wa_tenants/' + uid).set({
          plantillas_reactivacion: clean,
          actualizado_en_ms: ahora,
        }, { merge: true });
        result = { plantillas: clean };
      } else if (action === 'agenda-panel') {
        const ahora = Date.now();
        const COL_OFF = 5 * 3600000;
        const dHoy = new Date(ahora - COL_OFF);
        const hoyStr = dHoy.getUTCFullYear() + '-' + String(dHoy.getUTCMonth() + 1).padStart(2, '0') + '-' + String(dHoy.getUTCDate()).padStart(2, '0');
        const desdeMs = ahora - 24 * 3600000;
        const [tSnap, cSnap, extEstado] = await Promise.all([
          db.doc('wa_tenants/' + uid).get(),
          db.collection('wa_agenda').doc(uid).collection('citas').where('slotStartMs', '>=', desdeMs).limit(160).get().catch(() => ({ docs: [] })),
          gestionarCalendarioPortal({ db, uid, key, body: { op: 'estado' } }).catch(() => ({ conectado: false, tipo: 'ninguno', total_bloques: 0 })),
        ]);
        const t = tSnap.exists ? (tSnap.data() || {}) : {};
        const config = normalizarConfigAgenda(t);
        const recordatorios = normalizarConfigRecordatorios(t);
        const citas = (cSnap.docs || [])
          .map((d) => ({ id: d.id, ...(d.data() || {}) }))
          .sort((a, b2) => Number(a.slotStartMs || 0) - Number(b2.slotStartMs || 0));
        const counts = { total: citas.length, hoy: 0, porConfirmar: 0, confirmadas: 0, canceladas: 0, recordatoriosEnviados: 0 };
        for (const c of citas) {
          const activa = c.estado === 'confirmada' || c.estado === 'pendiente_auditoria';
          if (activa && c.fecha === hoyStr) counts.hoy++;
          if (activa) {
            if (c.confirmacion_asistencia === 'confirmada_cliente') counts.confirmadas++;
            else counts.porConfirmar++;
          } else {
            counts.canceladas++;
          }
          if (Number(c.ultimo_recordatorio_ms || 0) > 0) counts.recordatoriosEnviados++;
        }
        result = {
          agendaActiva: t.capacidades?.agenda_bloques === true,
          hoyFecha: hoyStr,
          config,
          recordatorios,
          calendarioExterno: extEstado,
          counts,
          citas,
          serverNow: ahora,
        };
      } else if (action === 'agenda-config-guardar') {
        const ahora = Date.now();
        const tRef = db.doc('wa_tenants/' + uid);
        const tSnap = await tRef.get();
        const cur = tSnap.exists ? (tSnap.data() || {}) : {};
        const nextAgenda = normalizarConfigAgenda({
          agenda_config: { ...(cur.agenda_config || {}), ...(b.config || {}) },
        });
        if (cur.agenda_config?.externo) nextAgenda.externo = cur.agenda_config.externo;
        const nextRem = normalizarConfigRecordatorios({
          agenda_recordatorios: { ...(cur.agenda_recordatorios || {}), ...(b.recordatorios || {}) },
        });
        const patch = {
          agenda_config: nextAgenda,
          agenda_recordatorios: nextRem,
          actualizado_en_ms: ahora,
        };
        if (typeof b.agendaActiva === 'boolean') {
          patch.capacidades = { ...(cur.capacidades || {}), agenda_bloques: b.agendaActiva };
        }
        await tRef.set(patch, { merge: true });
        result = {
          agendaActiva: typeof b.agendaActiva === 'boolean' ? b.agendaActiva : (cur.capacidades?.agenda_bloques === true),
          config: nextAgenda,
          recordatorios: nextRem,
        };
      } else if (action === 'agenda-cita-crear') {
        const ahora = Date.now();
        const fecha = String(b.fecha || '').trim();
        const hora = String(b.hora || '').trim();
        check(/^20\d{2}-\d{2}-\d{2}$/.test(fecha), 'FECHA_INVALIDA');
        check(/^([01]\d|2[0-3]):([0-5]\d)$/.test(hora), 'HORA_INVALIDA');
        const clienteNombre = String(b.clienteNombre || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 90);
        check(clienteNombre.length >= 2, 'CLIENTE_INVALIDO');
        const servicio = String(b.servicio || 'Cita agendada').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 100);
        const notas = String(b.notas || '').trim().replace(/[<>\x00-\x1f]/g, '').slice(0, 220);
        const telHint = String(b.telefonoHint || '').trim().replace(/[^0-9+\-\s]/g, '').slice(0, 24);
        const [y, m, d] = fecha.split('-').map(Number);
        const [hh, mm] = hora.split(':').map(Number);
        const slotStartMs = Date.UTC(y, m - 1, d, hh, mm, 0) + 5 * 3600000;
        const hhmm = String(hh).padStart(2, '0') + String(mm).padStart(2, '0');
        const tSnap = await db.doc('wa_tenants/' + uid).get();
        const cfg = normalizarConfigAgenda(tSnap.exists ? (tSnap.data() || {}) : {});
        const citasCol = db.collection('wa_agenda').doc(uid).collection('citas');
        const refs = Array.from({ length: cfg.capacidad_simultanea }, (_, i) => citasCol.doc(fecha + '_' + hhmm + '_' + i));
        const cre = await db.runTransaction(async (tx) => {
          const snaps = await Promise.all(refs.map((r) => tx.get(r)));
          const idxLibre = snaps.findIndex((s) => !s.exists || !['confirmada', 'pendiente_auditoria'].includes(s.data()?.estado));
          if (idxLibre === -1) return { ok: false, error: 'HORARIO_OCUPADO' };
          const codigo = 'AG-' + uid.slice(0, 6).toUpperCase() + '-' + nodeCrypto.randomBytes(2).toString('hex').toUpperCase();
          const docData = {
            comercioId: uid,
            slotId: refs[idxLibre].id,
            recursoIdx: idxLibre,
            chatHash: String(b.chatHash || '').trim() || ('manual_' + nodeCrypto.randomBytes(4).toString('hex')),
            origen: 'panel_manual',
            cliente_nombre: clienteNombre,
            telefono_hint: telHint,
            servicio,
            notas_cliente: notas,
            fecha,
            hora,
            slotStartMs,
            duracion_min: cfg.duracion_min,
            estado: 'confirmada',
            confirmacion_asistencia: 'pendiente',
            codigo,
            creado_en_ms: ahora,
            actualizado_en_ms: ahora,
          };
          tx.set(refs[idxLibre], docData);
          return { ok: true, cita: { id: refs[idxLibre].id, ...docData } };
        });
        check(cre.ok, cre.error || 'NO_CREADA');
        result = { cita: cre.cita };
      } else if (action === 'agenda-cita-estado') {
        const ahora = Date.now();
        const citaId = String(b.citaId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const op = String(b.op || '').trim();
        check(Boolean(citaId), 'CITA_ID_INVALIDO');
        check(['confirmar_asistencia', 'cancelar', 'no_show', 'reagendar', 'enviar_recordatorio'].includes(op), 'OP_AGENDA_INVALIDA');
        const citasCol = db.collection('wa_agenda').doc(uid).collection('citas');
        const ref = citasCol.doc(citaId);
        const snap = await ref.get();
        check(snap.exists, 'CITA_NO_ENCONTRADA');
        const cur = snap.data() || {};

        if (op === 'confirmar_asistencia') {
          await ref.set({
            estado: 'confirmada',
            confirmacion_asistencia: 'confirmada_cliente',
            confirmada_cliente_en_ms: ahora,
            actualizado_en_ms: ahora,
          }, { merge: true });
          result = { citaId, estado: 'confirmada', confirmacion_asistencia: 'confirmada_cliente' };
        } else if (op === 'cancelar' || op === 'no_show') {
          const est = op === 'no_show' ? 'no_show' : 'cancelada';
          await ref.set({
            estado: est,
            confirmacion_asistencia: est,
            actualizado_en_ms: ahora,
          }, { merge: true });
          result = { citaId, estado: est, cupoLiberado: true };
        } else if (op === 'reagendar') {
          const nf = String(b.nuevaFecha || '').trim();
          const nh = String(b.nuevaHora || '').trim();
          check(/^20\d{2}-\d{2}-\d{2}$/.test(nf), 'FECHA_INVALIDA');
          check(/^([01]\d|2[0-3]):([0-5]\d)$/.test(nh), 'HORA_INVALIDA');
          const [y, m, d] = nf.split('-').map(Number);
          const [hh, mm] = nh.split(':').map(Number);
          const newMs = Date.UTC(y, m - 1, d, hh, mm, 0) + 5 * 3600000;
          const hhmm = String(hh).padStart(2, '0') + String(mm).padStart(2, '0');
          const tSnap = await db.doc('wa_tenants/' + uid).get();
          const cfg = normalizarConfigAgenda(tSnap.exists ? (tSnap.data() || {}) : {});
          const refs = Array.from({ length: cfg.capacidad_simultanea }, (_, i) => citasCol.doc(nf + '_' + hhmm + '_' + i));
          const mv = await db.runTransaction(async (tx) => {
            const snaps = await Promise.all(refs.map((r) => tx.get(r)));
            const idxL = snaps.findIndex((s) => !s.exists || !['confirmada', 'pendiente_auditoria'].includes(s.data()?.estado));
            if (idxL === -1) return { ok: false, error: 'HORARIO_OCUPADO' };
            const nuevo = {
              ...cur,
              slotId: refs[idxL].id,
              recursoIdx: idxL,
              fecha: nf,
              hora: nh,
              slotStartMs: newMs,
              estado: 'confirmada',
              confirmacion_asistencia: 'pendiente',
              recordatorios_enviados: {},
              ultimo_recordatorio_ms: 0,
              reagendada_desde: citaId,
              actualizado_en_ms: ahora,
            };
            tx.set(refs[idxL], nuevo);
            if (refs[idxL].id !== citaId) {
              tx.set(ref, { estado: 'reagendada', reagendada_a: refs[idxL].id, actualizado_en_ms: ahora }, { merge: true });
            }
            return { ok: true, cita: { id: refs[idxL].id, ...nuevo } };
          });
          check(mv.ok, mv.error || 'NO_REAGENDADA');
          result = { cita: mv.cita };
        } else if (op === 'enviar_recordatorio') {
          const tSnap = await db.doc('wa_tenants/' + uid).get();
          const t = tSnap.exists ? (tSnap.data() || {}) : {};
          const cfgRem = normalizarConfigRecordatorios(t);
          const negocio = t.variables_negocio?.nombre_negocio || t.config?.nombre_comercial || 'nuestro negocio';
          const texto = renderMensajeRecordatorio(cfgRem.mensaje, {
            negocio,
            cliente: cur.cliente_nombre || '',
            servicio: cur.servicio || cur.notas_cliente || 'tu cita',
            fecha: cur.fecha,
            hora: cur.hora,
            codigo: cur.codigo,
          });
          const ch = String(cur.chatHash || '').trim();
          const esManual = !ch || ch === 'anon' || ch.startsWith('manual_');
          let outSend = { ok: false, motivo: 'CITA_MANUAL', requierePlantillaMeta: false };
          if (!esManual && typeof box?.sendSystemNotice === 'function') {
            outSend = await box.sendSystemNotice(uid, ch, texto, {
              idempotencyKey: 'ag_rem_man_' + uid + '_' + citaId + '_' + Math.floor(ahora / 60000),
              layer: 'AGENDA_RECORDATORIO',
              tags: ['@Recordatorio'],
            });
          }
          await ref.set({
            ultimo_recordatorio_ms: ahora,
            ultimo_recordatorio_hito: 'manual',
            ultimo_recordatorio_canal: outSend.ok ? 'ventana_24h' : (esManual ? 'manual_copiar' : 'requiere_plantilla_meta'),
            confirmacion_asistencia: cur.confirmacion_asistencia || 'pendiente',
            actualizado_en_ms: ahora,
          }, { merge: true });
          result = {
            citaId,
            enviado: outSend.ok === true,
            esManual,
            requierePlantillaMeta: outSend.requierePlantillaMeta === true,
            plantillaMeta: cfgRem.plantilla_meta,
            texto,
          };
        }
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
