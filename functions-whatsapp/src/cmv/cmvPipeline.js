'use strict';

/**
 * Pipeline integral CMV (GWA-02 + GWA-03 + GWA-04 + GWA-05).
 * Flujo por mensaje entrante validado:
 *  1. Registra mensaje entrante + sesión 24h en wa_telemetria_uso (atómico).
 *  2. Verifica rate-limit doble (cliente/min y comercio/min).
 *  3. Verifica estado de handoff activo (si está pausado, guarda turno y no responde el bot).
 *  4. Evalúa límites dinámicos desde wa_tenants.limites (si se excede tope, degrada a humano sin llamar a Gemini).
 *  5. Ejecuta orquestador Gemini con herramientas de solo lectura acotadas al comercioId.
 *  6. Si corresponde, valida carrito / crea pre-orden 100% en servidor (wa_preordenes) o activa handoff.
 *  7. Envía respuesta vía cliente Meta respetando ventana 24h y registra telemetría saliente + tokens Gemini.
 */

const { ejecutarTurnoGemini } = require('../ai/geminiOrchestrator');
const { guardarTurnosMemoria } = require('../ai/memory');
const {
  validarCarritoContraCatalogo,
  guardarCarritoBorrador,
  crearPreordenServidor,
} = require('../orders/cartAndPreorder');
const { activarHandoff, verificarHandoffActivo } = require('../handoff/handoffManager');
const { registrarUsoAtomico } = require('../telemetry/usageCounters');
const { evaluarLimitesTenant } = require('../limits/limitEvaluator');
const { verificarYConsumirRateLimit } = require('../limits/rateLimiter');
const { enviarMensajeTextoMeta } = require('../meta/client');

function crearProcesadorCmv({
  db,
  getGeminiApiKey,
  getDefaultAccessToken,
  geminiClient,
  metaSender = enviarMensajeTextoMeta,
  fetchImpl,
  model,
  timeoutMs,
} = {}) {
  return async function procesarMensajeCmv({
    tenant,
    mensaje,
    ventana,
    conversacion,
    conversacionId,
    ahoraMs = Date.now(),
  }) {
    const comercioId = tenant.comercioId;
    const clienteWaId = mensaje.from;
    const texto = String(mensaje.texto || mensaje.text || '').trim();
    const nuevaSesion24h = ventana?.nuevaSesion24h === true ? 1 : 0;
    const convVentana = conversacion || {
      ventana_24h_expira_en_ms: ventana?.venceEnMs || ahoraMs + 24 * 60 * 60 * 1000,
    };

    // 1. Telemetría entrante atómica
    await registrarUsoAtomico({
      db,
      comercioId,
      ahoraMs,
      mensajesEntrantes: 1,
      sesionesVentana24h: nuevaSesion24h,
    });

    // 2. Rate-limit técnico doble
    const rl = await verificarYConsumirRateLimit({
      db,
      comercioId,
      clienteWaId,
      limitesTenant: tenant.limites,
      ahoraMs,
    });

    if (!rl.permitido) {
      await registrarUsoAtomico({
        db,
        comercioId,
        ahoraMs,
        bloqueosRateLimit: 1,
      });
      return {
        accion: 'bloqueado_rate_limit',
        motivo: rl.motivo,
        enviadoMeta: false,
      };
    }

    // 3. Verificar handoff activo (pausa bot sin perder historial)
    const estadoHandoff = await verificarHandoffActivo({
      db,
      conversacionId,
      ahoraMs,
    });

    if (estadoHandoff.activo) {
      await guardarTurnosMemoria({
        db,
        conversacionId,
        comercioId,
        clienteWaId,
        nuevosTurnos: [{ rol: 'user', texto, ts_ms: ahoraMs }],
        maxTurnos: tenant.config?.max_turnos_memoria,
        ahoraMs,
      });
      return {
        accion: 'pausado_handoff',
        motivo: estadoHandoff.motivo,
        enviadoMeta: false,
      };
    }

    // 4. Evaluar límites dinámicos desde wa_tenants.limites
    const evalLimites = await evaluarLimitesTenant({ db, tenant, ahoraMs });
    if (evalLimites.degradarAHumano) {
      await activarHandoff({
        db,
        conversacionId,
        comercioId,
        clienteWaId,
        motivo: evalLimites.motivo,
        activadoPor: 'sistema_limites',
        ahoraMs,
      });

      const envioDegradacion = await metaSender({
        tenant,
        phoneNumberId: tenant.phone_number_id,
        to: clienteWaId,
        text: evalLimites.mensajeDegradacion,
        conversacion: convVentana,
        nowMs: ahoraMs,
        deps: { getDefaultAccessToken: () => (typeof getDefaultAccessToken === 'function' ? getDefaultAccessToken(comercioId) : ''), fetchImpl },
      });

      await registrarUsoAtomico({
        db,
        comercioId,
        ahoraMs,
        mensajesSalientes: envioDegradacion.ok ? 1 : 0,
        degradacionesLimite: 1,
      });

      return {
        accion: 'degradado_por_limite',
        motivo: evalLimites.motivo,
        eventosUmbral: evalLimites.eventosUmbral,
        enviadoMeta: envioDegradacion.ok,
      };
    }

    // 5. Ejecutar orquestador Gemini (herramientas de solo lectura + blindaje anti-inyección)
    const geminiApiKey = typeof getGeminiApiKey === 'function' ? await getGeminiApiKey(comercioId) : '';
    const resTurno = await ejecutarTurnoGemini({
      db,
      tenant,
      conversacionId,
      clienteWaId,
      textoUsuario: texto,
      geminiApiKey,
      geminiClient,
      model,
      timeoutMs,
      ahoraMs,
    });

    let textoSaliente = resTurno.respuesta;
    let preordenCreada = null;
    let handoffActivado = false;

    // 6a. Handoff solicitado por cliente / modelo
    if (resTurno.requiereHandoff) {
      await activarHandoff({
        db,
        conversacionId,
        comercioId,
        clienteWaId,
        motivo: 'SOLICITUD_CLIENTE',
        activadoPor: 'cliente',
        ahoraMs,
      });
      handoffActivado = true;
    }

    // 6b. Carrito / Pre-orden calculada 100% en servidor
    if (resTurno.intencion === 'cotizacion' && resTurno.itemsCarrito.length > 0) {
      const val = await validarCarritoContraCatalogo({
        db,
        comercioId,
        itemsSolicitados: resTurno.itemsCarrito,
      });
      if (val.itemsValidos.length > 0) {
        await guardarCarritoBorrador({
          db,
          conversacionId,
          comercioId,
          itemsValidos: val.itemsValidos,
          ahoraMs,
        });
      }
    } else if (resTurno.intencion === 'crear_preorden' && resTurno.itemsCarrito.length > 0) {
      const resPre = await crearPreordenServidor({
        db,
        comercioId,
        conversacionId,
        clienteWaId,
        itemsSolicitados: resTurno.itemsCarrito,
        datosEntrega: resTurno.datosEntrega || {},
        ahoraMs,
      });
      if (resPre.ok) {
        preordenCreada = resPre.preorden;
        textoSaliente = `${textoSaliente}\n\nPre-orden registrada: ${preordenCreada.preordenId} · Total oficial: $${preordenCreada.total_oficial.toLocaleString('es-CO')} ${preordenCreada.moneda}.`;
      }
    }

    // 7. Envío saliente vía adaptador Meta respetando ventana 24h
    const envio = await metaSender({
      tenant,
      phoneNumberId: tenant.phone_number_id,
      to: clienteWaId,
      text: textoSaliente,
      conversacion: convVentana,
      nowMs: ahoraMs,
      deps: { getDefaultAccessToken, fetchImpl },
    });

    // 8. Telemetría saliente + tokens Gemini + preórdenes
    await registrarUsoAtomico({
      db,
      comercioId,
      ahoraMs,
      mensajesSalientes: envio.ok ? 1 : 0,
      tokensEntradaGemini: resTurno.tokensEntrada,
      tokensSalidaGemini: resTurno.tokensSalida,
      llamadasGemini: resTurno.bloqueadoPorSeguridad ? 0 : 1,
      preordenesCreadas: preordenCreada ? 1 : 0,
    });

    return {
      accion: handoffActivado
        ? 'handoff_activado'
        : preordenCreada
          ? 'preorden_creada'
          : resTurno.bloqueadoPorSeguridad
            ? 'bloqueado_inyeccion'
            : 'respuesta_cmv',
      intencion: resTurno.intencion,
      respuesta: textoSaliente,
      preorden: preordenCreada,
      handoffActivado,
      eventosUmbral: evalLimites.eventosUmbral,
      tokensEntrada: resTurno.tokensEntrada,
      tokensSalida: resTurno.tokensSalida,
      latenciaMs: resTurno.latenciaMs,
      enviadoMeta: envio.ok,
    };
  };
}

module.exports = {
  crearProcesadorCmv,
};
