'use strict';

/**
 * Pipeline integral CMV (GWA-02..GWA-05 + GWA-10 r6).
 * Cascada 3 Capas respetando capacidades activables, auditoria_playbooks y modo simulacion:
 *  1. Telemetría entrante + sesión 24h (omitida en simulacion: true).
 *  2. Rate-limit doble + verificación de handoff activo + límites dinámicos (omitidos en simulacion: true).
 *  3. Blindaje promptShield -> Capa 0 ($0 tokens, 0 llamadas Gemini) -> Capa 1 (Enrutador JSON) -> Capa 2 (IA condicional).
 *  4. Carrito/Pre-orden solo si capacidades.preordenes === true y !simulacion.
 *  5. Registro de etiqueta de cierre/tipificación en wa_conversaciones si !simulacion.
 *  6. Envío vía adaptador Meta (omitido en simulacion: true) y telemetría atómica aditiva.
 */

const { ejecutarTurnoGemini } = require('../ai/geminiOrchestrator');
const { analizarEntradaUsuario } = require('../ai/promptShield');
const { guardarTurnosMemoria } = require('../ai/memory');
const {
  validarCarritoContraCatalogo,
  guardarCarritoBorrador,
  crearPreordenServidor,
} = require('../orders/cartAndPreorder');
const { activarHandoff, verificarHandoffActivo } = require('../handoff/handoffManager');
const {
  registrarUsoAtomico,
  TOKENS_ESTIMADOS_POR_TURNO_IA,
} = require('../telemetry/usageCounters');
const { evaluarLimitesTenant } = require('../limits/limitEvaluator');
const { verificarYConsumirRateLimit } = require('../limits/rateLimiter');
const { enviarMensajeTextoMeta } = require('../meta/client');
const { resolverPerfilTenant, buscarMatchCapa0 } = require('../playbooks/playbookEngine');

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
    simulacion = false,
  }) {
    const inicioPipelineMs = Date.now();
    const comercioId = tenant.comercioId;
    const clienteWaId = mensaje.from;
    const texto = String(mensaje.texto || mensaje.text || '').trim();
    const nuevaSesion24h = ventana?.nuevaSesion24h === true ? 1 : 0;
    const convVentana = conversacion || {
      ventana_24h_expira_en_ms: ventana?.venceEnMs || ahoraMs + 24 * 60 * 60 * 1000,
    };
    const perfil = resolverPerfilTenant(tenant);
    let evalLimites = { degradarAHumano: false, eventosUmbral: [] };

    if (!simulacion) {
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
      evalLimites = await evaluarLimitesTenant({ db, tenant, ahoraMs });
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
          deps: {
            getDefaultAccessToken: () =>
              typeof getDefaultAccessToken === 'function' ? getDefaultAccessToken(comercioId) : '',
            fetchImpl,
          },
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
    }

    // 5a. Capa 0 ($0 tokens): match determinista respetando auditoria_playbooks
    const analisisPrevio = analizarEntradaUsuario(texto);
    let resTurno = null;

    if (!analisisPrevio.sospechoso && Array.isArray(tenant.playbooks) && tenant.playbooks.length > 0) {
      const matchCapa0 = buscarMatchCapa0({
        texto: analisisPrevio.textoSanitizado,
        playbooks: tenant.playbooks,
        variables: perfil.variables_negocio,
        auditoria: perfil.auditoria_playbooks,
      });

      if (matchCapa0.matched) {
        if (!simulacion) {
          await guardarTurnosMemoria({
            db,
            conversacionId,
            comercioId,
            clienteWaId,
            nuevosTurnos: [
              { rol: 'user', texto: analisisPrevio.textoSanitizado, ts_ms: ahoraMs },
              { rol: 'assistant', texto: matchCapa0.respuesta, ts_ms: ahoraMs + 1 },
            ],
            maxTurnos: tenant.config?.max_turnos_memoria,
            ahoraMs,
          });
        }

        resTurno = {
          ok: true,
          bloqueadoPorSeguridad: false,
          alertasSeguridad: [],
          fallback: false,
          capaEjecutada: 'CAPA_0',
          plantillaId: matchCapa0.plantillaId,
          estadoAuditoriaPlantilla: matchCapa0.estadoAuditoriaPlantilla || null,
          etiquetaCierre: matchCapa0.etiquetaCierre,
          intencion: matchCapa0.disparaHandoff ? 'solicitar_handoff' : 'playbook_capa0',
          respuesta: matchCapa0.respuesta,
          itemsCarrito: [],
          datosEntrega: null,
          requiereHandoff: matchCapa0.disparaHandoff,
          tokensEntrada: 0,
          tokensSalida: 0,
          latenciaMs: Date.now() - inicioPipelineMs,
        };
      }
    }

    // 5b. Si Capa 0 no hizo match, ejecutar Capa 1 (enrutador JSON) -> Capa 2 (IA condicional)
    if (!resTurno) {
      const geminiApiKey = typeof getGeminiApiKey === 'function' ? await getGeminiApiKey(comercioId) : '';
      resTurno = await ejecutarTurnoGemini({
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
        simulacion,
      });
    }

    let textoSaliente = resTurno.respuesta;
    let preordenCreada = null;
    let handoffActivado = false;

    // 6a. Handoff solicitado por cliente / playbook / modelo
    if (resTurno.requiereHandoff) {
      handoffActivado = true;
      if (!simulacion) {
        await activarHandoff({
          db,
          conversacionId,
          comercioId,
          clienteWaId,
          motivo: 'SOLICITUD_CLIENTE',
          activadoPor: 'cliente',
          ahoraMs,
        });
      }
    }

    // 6b. Carrito / Pre-orden calculada 100% en servidor (solo si capacidades.preordenes === true y !simulacion)
    if (!simulacion && perfil.capacidades.preordenes) {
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
    }

    // 6c. Registro de tipificación / etiqueta de cierre en wa_conversaciones (solo productivo)
    if (!simulacion && resTurno.etiquetaCierre && db && conversacionId) {
      try {
        await db.collection('wa_conversaciones').doc(conversacionId).set(
          {
            comercioId,
            ultima_etiqueta_cierre: resTurno.etiquetaCierre,
            ultima_capa_ejecutada: resTurno.capaEjecutada || 'CAPA_2',
            actualizado_en_ms: ahoraMs,
          },
          { merge: true }
        );
      } catch (_) {
        // No bloquear flujo principal por metadato de tipificación
      }
    }

    // 7. Envío saliente vía adaptador Meta (0 envíos en modo simulación)
    let envio = { ok: false };
    if (!simulacion) {
      envio = await metaSender({
        tenant,
        phoneNumberId: tenant.phone_number_id,
        to: clienteWaId,
        text: textoSaliente,
        conversacion: convVentana,
        nowMs: ahoraMs,
        deps: { getDefaultAccessToken, fetchImpl },
      });

      // 8. Telemetría saliente + capas 0/1/2 + ahorro estimado + tokens Gemini + preórdenes
      const esCapa0 = resTurno.capaEjecutada === 'CAPA_0';
      const esCapa1 = resTurno.capaEjecutada === 'CAPA_1';
      const esCapa2 = !esCapa0 && !esCapa1;

      await registrarUsoAtomico({
        db,
        comercioId,
        ahoraMs,
        mensajesSalientes: envio.ok ? 1 : 0,
        tokensEntradaGemini: resTurno.tokensEntrada,
        tokensSalidaGemini: resTurno.tokensSalida,
        llamadasGemini: esCapa0 || resTurno.bloqueadoPorSeguridad ? 0 : 1,
        preordenesCreadas: preordenCreada ? 1 : 0,
        turnosCapa0CeroTokens: esCapa0 ? 1 : 0,
        turnosCapa1Playbook: esCapa1 ? 1 : 0,
        turnosCapa2Ia: esCapa2 ? 1 : 0,
        tokensAhorradosEst: esCapa0 ? TOKENS_ESTIMADOS_POR_TURNO_IA : 0,
      });
    }

    return {
      accion: handoffActivado
        ? 'handoff_activado'
        : preordenCreada
          ? 'preorden_creada'
          : resTurno.bloqueadoPorSeguridad
            ? 'bloqueado_inyeccion'
            : 'respuesta_cmv',
      simulacion,
      capaEjecutada: resTurno.capaEjecutada || 'CAPA_2',
      plantillaId: resTurno.plantillaId || null,
      estadoAuditoriaPlantilla: resTurno.estadoAuditoriaPlantilla || null,
      etiquetaCierre: resTurno.etiquetaCierre || null,
      intencion: resTurno.intencion,
      respuesta: textoSaliente,
      preorden: preordenCreada,
      handoffActivado,
      eventosUmbral: evalLimites.eventosUmbral,
      tokensEntrada: resTurno.tokensEntrada,
      tokensSalida: resTurno.tokensSalida,
      latenciaMs: resTurno.latenciaMs,
      enviadoMeta: simulacion ? false : envio.ok,
    };
  };
}

module.exports = {
  crearProcesadorCmv,
};
