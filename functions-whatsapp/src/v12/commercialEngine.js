'use strict';

/**
 * GEOKATU GWA-12.1 · Nucleo Determinista Comercial, Agenda Atomica, FAQ/Horarios y Cobro ($0 tokens).
 */

const crypto = require('node:crypto');
const { normalizarTextoMatch } = require('../playbooks/playbookEngine');

const COLECCIONES_V12 = Object.freeze({
  sessions: 'wa12_ops_sessions',
  slotLocks: 'wa12_slot_locks',
  citas: 'wa12_citas',
  tickets: 'wa12_conciliacion_tickets',
  conciliaciones: 'wa12_conciliaciones',
  receiptHashes: 'wa12_receipt_hashes',
  rules: 'wa12_commerce_rules',
  buzz: 'wa12_buzz_reports',
});

const DEFAULT_LOCK_TTL_MS = 15 * 60 * 1000;
const DEFAULT_SESSION_TTL_MS = 48 * 60 * 60 * 1000;
const CANCELAR_CONVERSACION_RE =
  /\b(cancelar conversacion|cancelar compra|cancelar pedido|no quiero continuar|salir del chat|detener mensajes|no me escriban|dejalo asi|ya no quiero)\b/;

function sha256Hex(input) {
  return crypto.createHash('sha256').update(String(input || ''), 'utf8').digest('hex');
}

function sanitizarIdDoc(raw, maxLen = 96) {
  return String(raw || '')
    .trim()
    .replace(/[^A-Za-z0-9_.:-]+/g, '_')
    .slice(0, maxLen);
}

function construirIdempotencyKey(comercioId, referenceCode) {
  const c = sanitizarIdDoc(comercioId, 64);
  const r = sanitizarIdDoc(referenceCode, 80);
  if (!c || !r) throw new Error('IDEMPOTENCY_KEY_INVALIDA');
  return `${c}:${r}`;
}

function formatearCop(valor) {
  const n = Math.round(Number(valor) || 0);
  return '$' + n.toLocaleString('es-CO');
}

function fechaColombiaIso(ms = Date.now()) {
  const d = new Date(Number(ms) - 5 * 3600000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function firstNonEmpty(...vals) {
  for (const v of vals) {
    const s = String(v ?? '').trim();
    if (s) return s;
  }
  return '';
}

function resolverDatosOperativosTenant(tenant = {}) {
  const ans = tenant.perfil_encuesta?.respuestas || {};
  const vars = tenant.variables_negocio || {};
  const cfg = tenant.config || {};
  return {
    nombre_negocio: firstNonEmpty(vars.nombre_negocio, ans.p01_nombre, cfg.nombre_comercial, tenant.nombre, 'nuestro negocio'),
    horarios: firstNonEmpty(vars.horarios, ans.p05_horarios, cfg.horarios),
    ubicacion: firstNonEmpty(vars.ubicacion, ans.p06_ubicacion, cfg.ubicacion),
    medios_pago: firstNonEmpty(vars.medios_pago, ans.p08_medios_pago),
    modo_operativo: String(tenant.modo_operativo || 'comercio_ventas'),
  };
}

function etiquetaObjetoPorModo(modo) {
  if (modo === 'servicios_citas') return 'esta cita';
  if (modo === 'soporte_campana' || modo === 'atencion_general') return 'este caso';
  return 'este pedido';
}

async function leerReglasComercio(db, comercioId) {
  if (!db || !comercioId) return {};
  try {
    const snap = await db.collection(COLECCIONES_V12.rules).doc(String(comercioId)).get();
    return snap.exists ? snap.data() || {} : {};
  } catch (_) {
    return {};
  }
}

async function consultarCatalogoDeterminista({ db, comercioId, busqueda = '', limite = 12, reglas = {}, tenant = null, fetchJson = null, metricas = null }) {
  if (!db || !comercioId) {
    return { ok: false, productos: [], agotados: [], alternativas: [] };
  }
  const q = normalizarTextoMatch(busqueda);
  const tokensQ = q.split(' ').filter((w) => w.length >= 3);
  const capLimite = Math.max(1, Math.min(Number(limite) || 5, 12));
  const { consultarProductosAcotados } = require('../comercio/catalogoIndex');
  const resAcotado = await consultarProductosAcotados({
    db,
    comercioId: String(comercioId),
    tenant,
    tokens: tokensQ,
    queryNorm: q,
    resumen: !q,
    maxCandidatos: Math.min(capLimite, 5),
    fetchJson,
    metricas,
  });

  const disponibles = [];
  const agotados = [];

  for (const p of resAcotado.items || []) {
    if (p.precio === null || p.precio <= 0) continue;
    if (q) {
      const hay = normalizarTextoMatch(`${p.nombre} ${p.sku} ${p.categoria}`);
      const exacto = hay.includes(q);
      const parcial = tokensQ.length > 0 && tokensQ.some((t) => hay.includes(t));
      if (!exacto && !parcial) continue;
    }

    const item = {
      productoId: p.productoId,
      sku: p.sku,
      nombre: p.nombre,
      categoria: p.categoria,
      precio: Math.round(p.precio),
      stock: p.stock,
      duracion_min: Number.isFinite(Number(p.duracion_min)) ? Number(p.duracion_min) : 45,
      moneda: p.moneda || 'COP',
    };

    if (p.stock > 0) disponibles.push(item);
    else agotados.push(item);
  }

  const alternativas = [];
  const mapaAlt = reglas?.out_of_stock_alternatives && typeof reglas.out_of_stock_alternatives === 'object'
    ? reglas.out_of_stock_alternatives
    : {};
  for (const ag of agotados) {
    const alt = mapaAlt[ag.sku] || mapaAlt[ag.productoId] || mapaAlt[normalizarTextoMatch(ag.nombre)];
    if (alt) alternativas.push({ para: ag.nombre, alternativa: String(alt) });
  }

  return {
    ok: true,
    productos: disponibles.slice(0, Math.max(1, Math.min(Number(limite) || 12, 30))),
    agotados: agotados.slice(0, 5),
    alternativas,
    indiceIncompleto: Boolean(resAcotado.indiceIncompleto),
    origenConsulta: resAcotado.origen || 'acotado',
  };
}

function seleccionarVentaCruzada(productoPrincipal, reglas = {}) {
  const rules = Array.isArray(reglas?.cross_sell_rules) ? reglas.cross_sell_rules : [];
  if (!rules.length) return null;
  const nombreNorm = normalizarTextoMatch(productoPrincipal?.nombre || '');
  const catNorm = normalizarTextoMatch(productoPrincipal?.categoria || '');
  const skuNorm = normalizarTextoMatch(productoPrincipal?.sku || '');

  for (const r of rules) {
    if (!r || typeof r !== 'object') continue;
    const trig = normalizarTextoMatch(r.trigger || r.cuando || '');
    const sug = String(r.suggestion || r.ofrecer || '').trim();
    if (!sug) continue;
    if (!trig || nombreNorm.includes(trig) || catNorm.includes(trig) || skuNorm === trig) {
      return sug.slice(0, 180);
    }
  }
  return null;
}

function buscarFaqReglas(q, reglas = {}) {
  const faqs = Array.isArray(reglas?.faq_responses) ? reglas.faq_responses : [];
  if (!q || !faqs.length) return null;
  for (const item of faqs) {
    if (!item || typeof item.reply !== 'string' || !item.reply.trim()) continue;
    const trigs = Array.isArray(item.triggers) ? item.triggers : [];
    for (const rawT of trigs) {
      const nt = normalizarTextoMatch(rawT);
      if (nt && (q === nt || (nt.length >= 4 && (` ${q} `).includes(` ${nt} `)))) {
        return item;
      }
    }
  }
  return null;
}

async function consultarDisponibilidadAgenda({
  db,
  comercioId,
  fechaIso,
  duracionMin = 45,
  ahoraMs = Date.now(),
  reglas = {},
}) {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(fechaIso || ''))
    ? String(fechaIso)
    : fechaColombiaIso(ahoraMs);
  const buffers = reglas?.schedule_buffers && typeof reglas.schedule_buffers === 'object'
    ? reglas.schedule_buffers
    : {};
  const horaInicio = Number.isInteger(buffers.hora_inicio) ? buffers.hora_inicio : 8;
  const horaFin = Number.isInteger(buffers.hora_fin) ? buffers.hora_fin : 19;
  const pasoMin = Math.max(15, Math.min(120, Number(duracionMin) || Number(buffers.duracion_default_min) || 45));
  const capacidad = Math.max(1, Math.min(20, Number(buffers.capacidad_simultanea) || 1));
  const festivos = Array.isArray(buffers.festivos) ? buffers.festivos : [];

  if (festivos.includes(fecha)) {
    return { ok: true, fecha, festivo: true, franjas: [] };
  }

  const ocupacion = new Map();
  if (db) {
    const locksSnap = await db
      .collection(COLECCIONES_V12.slotLocks)
      .where('comercioId', '==', String(comercioId))
      .limit(200)
      .get();
    for (const d of locksSnap.docs) {
      const x = d.data() || {};
      if (x.fecha !== fecha) continue;
      const activo =
        x.status === 'CONFIRMADO' ||
        (x.status === 'BLOQUEADO' && Number(x.expires_at_ms || 0) > ahoraMs);
      if (activo && x.hora) {
        ocupacion.set(x.hora, (ocupacion.get(x.hora) || 0) + 1);
      }
    }
  }

  const franjas = [];
  for (let mins = horaInicio * 60; mins + pasoMin <= horaFin * 60; mins += pasoMin) {
    const hh = String(Math.floor(mins / 60)).padStart(2, '0');
    const mm = String(mins % 60).padStart(2, '0');
    const hora = `${hh}:${mm}`;
    const usados = ocupacion.get(hora) || 0;
    if (usados < capacidad) {
      franjas.push({
        slotKey: `${fecha}T${hora}`,
        fecha,
        hora,
        cupos_libres: capacidad - usados,
      });
    }
    if (franjas.length >= 6) break;
  }

  return { ok: true, fecha, festivo: false, franjas };
}

async function bloquearCupoAtomico({
  db,
  comercioId,
  slotKey,
  chat,
  orderId,
  servicio = 'Servicio agendado',
  duracionMin = 45,
  montoPesos = 0,
  ttlMs = DEFAULT_LOCK_TTL_MS,
  ahoraMs = Date.now(),
}) {
  const safeCom = sanitizarIdDoc(comercioId, 64);
  const safeSlot = sanitizarIdDoc(slotKey, 48);
  if (!safeCom || !safeSlot || !chat) {
    return { ok: false, motivo: 'PARAMETROS_BLOQUEO_INVALIDOS' };
  }
  const lockId = `${safeCom}__${safeSlot}`;
  const ref = db.collection(COLECCIONES_V12.slotLocks).doc(lockId);
  const fecha = String(slotKey).slice(0, 10);
  const hora = String(slotKey).includes('T') ? String(slotKey).split('T')[1].slice(0, 5) : '';
  const expMs = ahoraMs + Math.max(60000, Number(ttlMs) || DEFAULT_LOCK_TTL_MS);

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const cur = snap.exists ? snap.data() || {} : null;
    if (cur) {
      if (cur.status === 'CONFIRMADO') {
        return { ok: false, motivo: 'CUPO_CONFIRMADO_OCUPADO', lockId };
      }
      if (
        cur.status === 'BLOQUEADO' &&
        Number(cur.expires_at_ms || 0) > ahoraMs &&
        cur.chat !== chat
      ) {
        return {
          ok: false,
          motivo: 'CUPO_RESERVADO_TEMPORALMENTE',
          lockId,
          expira_en_ms: cur.expires_at_ms,
        };
      }
    }

    const lockDoc = {
      lock_id: lockId,
      comercioId: safeCom,
      slot_key: safeSlot,
      fecha,
      hora,
      chat: String(chat),
      order_id: String(orderId || ''),
      servicio: String(servicio || '').slice(0, 120),
      duracion_min: Number(duracionMin) || 45,
      monto_pesos: Math.round(Number(montoPesos) || 0),
      status: 'BLOQUEADO',
      creado_en_ms: ahoraMs,
      expires_at_ms: expMs,
      expiresAt: new Date(expMs + 3600000),
    };
    tx.set(ref, lockDoc, { merge: false });
    return { ok: true, lock: lockDoc };
  });
}

async function liberarCupoAtomico({ db, comercioId, slotKey, motivo = 'expirado', ahoraMs = Date.now() }) {
  const safeCom = sanitizarIdDoc(comercioId, 64);
  const safeSlot = sanitizarIdDoc(slotKey, 48);
  if (!safeCom || !safeSlot) return { ok: false };
  const ref = db.collection(COLECCIONES_V12.slotLocks).doc(`${safeCom}__${safeSlot}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return { ok: true, liberado: false };
    const cur = snap.data() || {};
    if (cur.status === 'CONFIRMADO') return { ok: false, motivo: 'YA_CONFIRMADO' };
    tx.update(ref, {
      status: 'LIBERADO',
      motivo_liberacion: String(motivo).slice(0, 80),
      actualizado_en_ms: ahoraMs,
      expiresAt: new Date(ahoraMs + 3600000),
    });
    return { ok: true, liberado: true };
  });
}

async function generarCobroDeterminista({
  db,
  comercioId,
  orderId,
  montoPesos,
  pasarelaPreferida = '',
  ahoraMs = Date.now(),
}) {
  const safeCom = sanitizarIdDoc(comercioId, 64);
  const safeOrd = sanitizarIdDoc(orderId || `WA${ahoraMs}`, 32);
  const monto = Math.round(Number(montoPesos) || 0);
  if (!safeCom || !safeOrd || monto <= 0) {
    return { ok: false, motivo: 'MONTO_O_ORDEN_INVALIDA' };
  }

  const hashRef = sha256Hex(`${safeCom}|${safeOrd}|${monto}`).slice(0, 16).toUpperCase();
  const referenceCode = `GKWA_${safeOrd.slice(0, 14)}_${hashRef}`;

  const negRef = db.collection('Directorio').doc(safeCom);
  const [bovSnap, negSnap] = await Promise.all([
    negRef.collection('Boveda_Pasarelas_Privada').doc('Credenciales').get(),
    negRef.get(),
  ]);
  const boveda = bovSnap.exists ? bovSnap.data() || {} : {};
  const cfgPub = negSnap.exists ? negSnap.data()?.configuracion_pos || {} : {};
  const pasarela = String(pasarelaPreferida || boveda.pasarela || cfgPub.pasarela_activa || 'MANUAL').toUpperCase();
  const pubKey = String(boveda.public_key || cfgPub.pasarela_public_key || '').trim();
  const secKey = String(boveda.secret_key || '').trim();

  let urlCheckout = '';
  if (pubKey && (pasarela === 'WOMPI' || pasarela === 'BOLD')) {
    if (pasarela === 'BOLD') {
      const firma = secKey ? sha256Hex(`${referenceCode}${monto}COP${secKey}`) : '';
      urlCheckout =
        `https://checkout.bold.co/payment/${encodeURIComponent(pubKey)}` +
        `?order_id=${encodeURIComponent(referenceCode)}&amount=${monto}&currency=COP` +
        (firma ? `&integrity_signature=${encodeURIComponent(firma)}` : '');
    } else {
      const montoCentavos = monto * 100;
      const firma = secKey ? sha256Hex(`${referenceCode}${montoCentavos}COP${secKey}`) : '';
      urlCheckout =
        `https://checkout.wompi.co/p/?public-key=${encodeURIComponent(pubKey)}` +
        `&currency=COP&amount-in-cents=${montoCentavos}&reference=${encodeURIComponent(referenceCode)}` +
        (firma ? `&signature:integrity=${encodeURIComponent(firma)}` : '');
    }

    await Promise.all([
      db.collection('Indices_Pasarela_POS').doc(referenceCode).set(
        {
          idNegocio: safeCom,
          tktId: safeOrd,
          origen: 'whatsapp_v12',
          pasarela,
          ambiente: boveda.ambiente || 'PRODUCCION',
          monto_pesos: monto,
          creado_en_ms: ahoraMs,
        },
        { merge: true }
      ),
      negRef.collection('Pagos_POS_EnVivo').doc(safeOrd).set(
        {
          estado: 'PENDIENTE',
          origen: 'whatsapp_v12',
          pasarela,
          ambiente: boveda.ambiente || 'PRODUCCION',
          referencia: referenceCode,
          monto_pesos: monto,
          creado_en_ms: ahoraMs,
        },
        { merge: true }
      ),
    ]);
  }

  return {
    ok: true,
    orderId: safeOrd,
    referenceCode,
    pasarela: urlCheckout ? pasarela : 'TRANSFERENCIA_EDT',
    montoPesos: monto,
    urlCheckout,
    modo: urlCheckout ? 'pasarela_webhook' : 'conciliacion_edt',
  };
}

async function cerrarVentaIdempotente({
  db,
  comercioId,
  orderId,
  referenceCode,
  montoPesos,
  txExterno = '',
  origen = 'ticket_edt',
  slotKey = '',
  chat = '',
  ahoraMs = Date.now(),
}) {
  const safeCom = sanitizarIdDoc(comercioId, 64);
  const safeRef = sanitizarIdDoc(referenceCode || orderId, 80);
  const idempotencyKey = construirIdempotencyKey(safeCom, safeRef);
  const concId = sha256Hex(idempotencyKey);
  const concRef = db.collection(COLECCIONES_V12.conciliaciones).doc(concId);

  return db.runTransaction(async (tx) => {
    const prev = await tx.get(concRef);
    if (prev.exists && prev.data()?.cerrado === true) {
      return {
        ok: true,
        idempotentReplay: true,
        conciliacion: prev.data(),
      };
    }

    const registro = {
      conciliacion_id: concId,
      idempotency_key: idempotencyKey,
      comercioId: safeCom,
      order_id: String(orderId || ''),
      reference_code: safeRef,
      monto_pesos: Math.round(Number(montoPesos) || 0),
      tx_externo: String(txExterno || ''),
      origen: String(origen || 'ticket_edt'),
      slot_key: String(slotKey || ''),
      chat: String(chat || ''),
      cerrado: true,
      cerrado_en_ms: ahoraMs,
    };

    let preRef, preSnap, pedRef, pedSnap, lockId, lockRef, lockSnap;
    if (orderId) {
      preRef = db.collection('wa_preordenes').doc(String(orderId));
      preSnap = await tx.get(preRef);
      if(preSnap.exists && preSnap.data()?.version===43)throw new Error('GK43_CONCILIAR_EN_CAJA');
      if (preSnap.exists && preSnap.data()?.comercioId !== safeCom) throw new Error("PEDIDO_AJENO");
      pedRef = db
        .collection('Directorio')
        .doc(safeCom)
        .collection('pedidos_entrantes')
        .doc(String(orderId));
      pedSnap = await tx.get(pedRef);
    }
    if (slotKey) {
      lockId = `${safeCom}__${sanitizarIdDoc(slotKey, 48)}`;
      lockRef = db.collection(COLECCIONES_V12.slotLocks).doc(lockId);
      lockSnap = await tx.get(lockRef);
    }
    tx.set(concRef, registro, { merge: false });

    if (orderId) {
      if (preSnap.exists) {
        tx.update(preRef, {
          estado: 'confirmada',
          estado_pago: 'PAGADO_CONFIRMADO',
          referencia_pago: safeRef,
          actualizado_en_ms: ahoraMs,
        });
      }
      if (pedSnap.exists) {
        tx.update(pedRef, {
          estado: 'confirmado',
          estado_pago: 'PAGADO_CONFIRMADO',
          referencia_pago: safeRef,
        });
      }
    }

    if (slotKey) {
      if (lockSnap.exists) {
        const lData = lockSnap.data() || {};
        tx.update(lockRef, {
          status: 'CONFIRMADO',
          conciliacion_id: concId,
          confirmado_en_ms: ahoraMs,
        });
        tx.set(
          db.collection(COLECCIONES_V12.citas).doc(String(orderId || concId)),
          {
            cita_id: String(orderId || concId),
            comercioId: safeCom,
            slot_key: sanitizarIdDoc(slotKey, 48),
            fecha: lData.fecha || '',
            hora: lData.hora || '',
            servicio: lData.servicio || 'Cita confirmada',
            monto_pesos: Math.round(Number(montoPesos) || Number(lData.monto_pesos) || 0),
            estado: 'CONFIRMADA',
            conciliacion_id: concId,
            confirmada_en_ms: ahoraMs,
          },
          { merge: true }
        );
      }
    }

    if (chat) {
      const sessRef = db.collection(COLECCIONES_V12.sessions).doc(`${safeCom}__${chat}`);
      tx.set(
        sessRef,
        {
          comercioId: safeCom,
          chat: String(chat),
          estado_comercial: 'CONVERTIDO',
          ultima_conciliacion_id: concId,
          actualizado_en_ms: ahoraMs,
          expiresAt: new Date(ahoraMs + DEFAULT_SESSION_TTL_MS),
        },
        { merge: true }
      );
    }

    return {
      ok: true,
      idempotentReplay: false,
      conciliacion: registro,
    };
  });
}

async function evaluarFlujoComercialDeterminista({
  db,
  tenant,
  chat = '',
  texto = '',
  ahoraMs = Date.now(),
  simulacion = false,
  metricas = null,
}) {
  const q = normalizarTextoMatch(texto);
  if (!q) return null;

  const datosOp = resolverDatosOperativosTenant(tenant);

  // 1. Freno de salida explicito adaptado al modo operativo (pedido / cita / caso)
  if (CANCELAR_CONVERSACION_RE.test(q)) {
    if (!simulacion && db && tenant?.comercioId && chat) {
      const sessId = `${tenant.comercioId}__${chat}`;
      const sessRef = db.collection(COLECCIONES_V12.sessions).doc(sessId);
      const prev = (await sessRef.get()).data() || {};
      if (prev.slot_key) {
        await liberarCupoAtomico({
          db,
          comercioId: tenant.comercioId,
          slotKey: prev.slot_key,
          motivo: 'cancelado_usuario',
          ahoraMs,
        });
      }
      await sessRef.set(
        {
          comercioId: tenant.comercioId,
          chat,
          estado_comercial: 'CANCELADO_USUARIO',
          proxima_accion_ms: null,
          actualizado_en_ms: ahoraMs,
          expiresAt: new Date(ahoraMs + DEFAULT_SESSION_TTL_MS),
        },
        { merge: true }
      );
    }
    const objeto = etiquetaObjetoPorModo(datosOp.modo_operativo);
    return {
      text: `Listo, cancelamos esta gestión sin ningún compromiso y no te enviaremos más recordatorios de ${objeto}. Cuando nos necesites, solo vuelve a escribirnos.`,
      human: false,
      draft: null,
      layer: 'CAPA_0',
      ids: ['v12_cancelado_usuario'],
      tags: ['@Cancela'],
      terminalState: 'CANCELADO_USUARIO',
      buzzFlags: { intent_flag: 'cancelacion', urgency_flag: 'baja', objection_flag: 'cancelacion_explicita' },
    };
  }

  if (tenant?.v12_comercial !== true) return null;

  const comercioId = tenant.comercioId;
  const reglas = await leerReglasComercio(db, comercioId);

  // 2. Consulta directa de horarios y/o direccion/ubicacion (resuelve Turno 3 combinado sin derivar a humano)
  const pideHorario = /\b(horario|horarios|hora de atencion|a que hora|abren|cierran|atienden)\b/.test(q);
  const pideUbicacion = /\b(direccion|ubicacion|donde estan|donde quedan|cobertura|sede|pereira|dosquebradas)\b/.test(q);
  if (pideHorario || pideUbicacion) {
    const partes = [];
    if (pideHorario && datosOp.horarios) {
      partes.push(`Nuestro horario de atención en ${datosOp.nombre_negocio} es: ${datosOp.horarios}.`);
    }
    if (pideUbicacion && datosOp.ubicacion) {
      partes.push(`Nos encuentras en: ${datosOp.ubicacion}.`);
    }
    if (partes.length) {
      const cta = datosOp.modo_operativo === 'servicios_citas'
        ? '¿Deseas agendar un horario disponible?'
        : datosOp.modo_operativo === 'comercio_ventas'
          ? '¿Deseas consultar el catálogo o iniciar un pedido?'
          : '¿En qué más te podemos ayudar hoy?';
      partes.push(cta);
      return {
        text: partes.join('\n\n'),
        human: false,
        layer: 'CAPA_0',
        ids: [
          ...(pideHorario && datosOp.horarios ? ['pb_horarios'] : []),
          ...(pideUbicacion && datosOp.ubicacion ? ['pb_ubicacion'] : []),
        ],
        tags: ['@Consulta'],
        buzzFlags: { intent_flag: 'consulta', urgency_flag: 'normal', objection_flag: 'ninguna' },
      };
    }
  }

  // 3. Coincidencia determinista con faq_responses de wa12_commerce_rules (parche JSON)
  const faqMatch = buscarFaqReglas(q, reglas);
  if (faqMatch) {
    return {
      text: faqMatch.reply,
      human: false,
      layer: 'CAPA_0',
      ids: [faqMatch.id || 'v12_faq'],
      tags: ['@Consulta'],
      buzzFlags: { intent_flag: 'consulta', urgency_flag: 'normal', objection_flag: 'ninguna' },
    };
  }

  // 4. Consulta de agenda / citas / disponibilidad
  if (
    tenant.capacidades?.agenda_bloques === true &&
    /\b(cita|agenda|agendar|disponibilidad|horarios disponibles|cupo|turno|corte|barba|consulta|manana|hoy)\b/.test(q)
  ) {
    const manana = /\bmanana\b/.test(q);
    const fechaObj = fechaColombiaIso(ahoraMs + (manana ? 86400000 : 0));
    const disp = await consultarDisponibilidadAgenda({
      db,
      comercioId,
      fechaIso: fechaObj,
      ahoraMs,
      reglas,
    });
    if (disp.festivo || !disp.franjas.length) {
      return {
        text: `Para ${fechaObj} no tenemos cupos libres en este momento. ¿Deseas revisar disponibilidad para el siguiente día hábil? (Escribe "cancelar conversación" si prefieres salir).`,
        human: false,
        layer: 'CAPA_0',
        ids: ['v12_agenda_sin_cupo'],
        tags: ['@Consulta'],
        buzzFlags: { intent_flag: 'agenda', urgency_flag: 'media', objection_flag: 'sin_disponibilidad' },
      };
    }

    const lista = disp.franjas
      .slice(0, 3)
      .map((f, idx) => `${idx + 1}) ${f.hora}`)
      .join(' · ');
    const cross = seleccionarVentaCruzada({ nombre: texto, categoria: 'servicios' }, reglas);
    const bloqueCross = cross ? `\nSugerencia adicional: ${cross}` : '';

    if (!simulacion && db && chat) {
      await db.collection(COLECCIONES_V12.sessions).doc(`${comercioId}__${chat}`).set(
        {
          comercioId,
          chat,
          estado_comercial: 'cupo_bloqueado',
          franjas_ofrecidas: disp.franjas.slice(0, 3),
          last_user_msg_ms: ahoraMs,
          retoma_count: 0,
          actualizado_en_ms: ahoraMs,
          expiresAt: new Date(ahoraMs + DEFAULT_SESSION_TTL_MS),
        },
        { merge: true }
      );
    }

    return {
      text: `Tengo estos horarios disponibles para ${fechaObj}: ${lista}.${bloqueCross}\nRespóndeme con la hora que prefieres para apartar tu cupo 15 minutos, o escribe "cancelar conversación" si prefieres cerrar.`,
      human: false,
      layer: 'CAPA_0',
      ids: ['v12_agenda_disponibilidad'],
      tags: ['@Consulta'],
      buzzFlags: { intent_flag: 'agenda', urgency_flag: 'alta', objection_flag: 'ninguna' },
    };
  }

  // 5. Consulta determinista de catalogo / precios / pedido
  if (
    tenant.capacidades?.catalogo_stock !== false &&
    /\b(precio|precios|cuanto vale|cuanto cuesta|catalogo|menu|tienen|venden|disponible|stock|quiero pedir|comprar|pollo|combo|producto)\b/.test(q)
  ) {
    const limpioBusqueda = q
      .replace(/\b(hola|buenas|precio|precios|cuanto|vale|cuesta|catalogo|menu|tienen|venden|disponible|stock|quiero|pedir|comprar|por|favor|de|el|la|un|una)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const cat = await consultarCatalogoDeterminista({
      db,
      comercioId,
      busqueda: limpioBusqueda,
      limite: 5,
      reglas,
      tenant,
      metricas,
    });
    if (cat.indiceIncompleto && !cat.productos.length && !cat.agotados.length) {
      const urlCat = tenant.variables_negocio?.url_catalogo || `https://www.geokatu.com/negocio?id=${encodeURIComponent(comercioId)}`;
      return {
        text: `En este momento no pudimos verificar la referencia "${limpioBusqueda || texto}" en el catálogo completo. Revísala en ${urlCat} o escribe si deseas que un asesor te confirme disponibilidad.`,
        human: false,
        layer: 'CAPA_0',
        ids: ['v12_catalogo_por_confirmar'],
        tags: ['@Consulta'],
        buzzFlags: { intent_flag: 'compra', urgency_flag: 'media', objection_flag: 'indice_incompleto' },
      };
    }

    if (!cat.productos.length && cat.agotados.length) {
      const altTxt = cat.alternativas.length
        ? ` Te recomiendo como alternativa: ${cat.alternativas[0].alternativa}.`
        : ' ¿Quieres que te muestre otras opciones disponibles hoy?';
      return {
        text: `En este momento ${cat.agotados[0].nombre} está agotado.${altTxt}`,
        human: false,
        layer: 'CAPA_0',
        ids: ['v12_catalogo_agotado'],
        tags: ['@Consulta'],
        sinStockSku: cat.agotados[0].sku,
        buzzFlags: { intent_flag: 'compra', urgency_flag: 'media', objection_flag: 'producto_agotado' },
      };
    }

    if (cat.productos.length) {
      const lineas = cat.productos
        .slice(0, 4)
        .map((p) => `- ${p.nombre}: ${formatearCop(p.precio)} (Disponible)`);
      const cross = seleccionarVentaCruzada(cat.productos[0], reglas);
      const crossLine = cross ? `\nComplemento sugerido: ${cross}` : '';

      if (!simulacion && db && chat) {
        await db.collection(COLECCIONES_V12.sessions).doc(`${comercioId}__${chat}`).set(
          {
            comercioId,
            chat,
            estado_comercial: 'carrito_activo',
            ultimo_producto_interes: cat.productos[0].nombre,
            last_user_msg_ms: ahoraMs,
            retoma_count: 0,
            proxima_accion_ms: ahoraMs + 15 * 60 * 1000,
            actualizado_en_ms: ahoraMs,
            expiresAt: new Date(ahoraMs + DEFAULT_SESSION_TTL_MS),
          },
          { merge: true }
        );
      }

      return {
        text: `Estas son las opciones vigentes hoy:\n${lineas.join('\n')}${crossLine}\n¿Con cuál confirmamos tu pedido ahora y cuántas unidades te separo? (Si no deseas continuar, escribe "cancelar conversación").`,
        human: false,
        layer: 'CAPA_0',
        ids: ['v12_catalogo_oferta'],
        tags: ['@Pedido'],
        buzzFlags: { intent_flag: 'compra', urgency_flag: 'alta', objection_flag: 'ninguna' },
      };
    }
  }

  return null;
}

module.exports = {
  COLECCIONES_V12,
  DEFAULT_LOCK_TTL_MS,
  DEFAULT_SESSION_TTL_MS,
  CANCELAR_CONVERSACION_RE,
  sha256Hex,
  sanitizarIdDoc,
  construirIdempotencyKey,
  formatearCop,
  fechaColombiaIso,
  resolverDatosOperativosTenant,
  etiquetaObjetoPorModo,
  leerReglasComercio,
  consultarCatalogoDeterminista,
  seleccionarVentaCruzada,
  buscarFaqReglas,
  consultarDisponibilidadAgenda,
  bloquearCupoAtomico,
  liberarCupoAtomico,
  generarCobroDeterminista,
  cerrarVentaIdempotente,
  evaluarFlujoComercialDeterminista,
};
