'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('firebase-admin');

const { registrarUsoAtomico, leerUsoPeriodo } = require('../src/telemetry/usageCounters');
const { evaluarLimitesTenant } = require('../src/limits/limitEvaluator');
const { crearProcesadorCmv } = require('../src/cmv/cmvPipeline');
const { enviarMensajeTextoMeta } = require('../src/meta/client');
const { puedeEnviarSaliente } = require('../src/webhook/ventana24h');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-geokatu-wa';

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp({ projectId: PROJECT_ID });
  }
  return admin.firestore();
}

test('GWA-05 (Emulator): Contadores atómicos, límites dinámicos, rate-limit y bloqueo fuera de ventana 24h', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('Requiere FIRESTORE_EMULATOR_HOST activo');
    return;
  }

  const db = getDb();
  const ahoraMs = Date.UTC(2026, 11, 11, 14, 30, 0);

  await t.test('Contadores atómicos concurrentes en wa_telemetria_uso sin colisiones', async () => {
    const comercioId = 'comercio_gwa05_atom';
    await Promise.all(
      Array.from({ length: 10 }, () =>
        registrarUsoAtomico({
          db,
          comercioId,
          ahoraMs,
          mensajesEntrantes: 1,
          mensajesSalientes: 1,
          sesionesVentana24h: 1,
          tokensEntradaGemini: 100,
          tokensSalidaGemini: 25,
          llamadasGemini: 1,
        })
      )
    );

    const uso = await leerUsoPeriodo({ db, comercioId, ahoraMs });
    assert.equal(uso.mensajes_entrantes, 10);
    assert.equal(uso.mensajes_salientes, 10);
    assert.equal(uso.sesiones_ventana_24h, 10);
    assert.equal(uso.tokens_entrada_gemini, 1000);
    assert.equal(uso.tokens_salida_gemini, 250);
    assert.equal(uso.tokens_totales_gemini, 1250);
    assert.equal(uso.llamadas_gemini, 10);
  });

  await t.test('Cambiar wa_tenants.limites dinámicamente degrada a humano sin llamar a Gemini ni redesplegar', async () => {
    const comercioId = 'comercio_gwa05_lim';
    await db.collection('Directorio').doc(comercioId).set({ nombre: 'Tienda Límites' });

    await registrarUsoAtomico({
      db,
      comercioId,
      ahoraMs,
      tokensEntradaGemini: 700,
      tokensSalidaGemini: 150,
    });

    const tenantSinTope = { comercioId, limites: { tokens_mes: null, conversaciones_24h_mes: null } };
    const evNull = await evaluarLimitesTenant({ db, tenant: tenantSinTope, ahoraMs });
    assert.equal(evNull.permitirIA, true);
    assert.equal(evNull.degradarAHumano, false);

    const tenantUmbral = { comercioId, limites: { tokens_mes: 1000 } };
    const ev80 = await evaluarLimitesTenant({ db, tenant: tenantUmbral, ahoraMs });
    assert.equal(ev80.permitirIA, true);
    assert.equal(ev80.eventosUmbral.some((e) => e.nivel === '80%' && e.metrica === 'tokens_mes'), true);

    let llamadasGemini = 0;
    const enviosMeta = [];
    const procesador = crearProcesadorCmv({
      db,
      getGeminiApiKey: () => 'demo-key',
      getDefaultAccessToken: () => 'demo-token',
      geminiClient: async () => {
        llamadasGemini += 1;
        return { rawText: '{}', tokensEntrada: 10, tokensSalida: 10 };
      },
      metaSender: async ({ text }) => {
        enviosMeta.push(text);
        return { ok: true, status: 200 };
      },
    });

    const res = await procesador({
      tenant: {
        comercioId,
        phone_number_id: 'pn_lim',
        limites: { tokens_mes: 800, rate_limit_cliente_min: 10, rate_limit_comercio_min: 100 },
      },
      mensaje: { from: '573200000001', text: 'Hola, necesito ayuda' },
      ventana: { abierta: true, venceEnMs: ahoraMs + 3600000, nuevaSesion24h: false },
      conversacionId: 'conv_gwa05_lim',
      ahoraMs,
    });

    assert.equal(res.accion, 'degradado_por_limite');
    assert.equal(res.motivo, 'LIMITE_TOKENS_MES');
    assert.equal(llamadasGemini, 0);
    assert.equal(enviosMeta.length, 1);
    assert.match(enviosMeta[0], /asesor humano/i);
  });

  await t.test('Rate-limit anti-spam por cliente/min bloquea exceso y bloqueo por defecto fuera de ventana 24h', async () => {
    const comercioId = 'comercio_gwa05_rl';
    await db.collection('Directorio').doc(comercioId).set({ nombre: 'Tienda RL' });

    const procesador = crearProcesadorCmv({
      db,
      getGeminiApiKey: () => 'demo-key',
      getDefaultAccessToken: () => 'demo-token',
      geminiClient: async () => ({
        rawText: JSON.stringify({
          respuesta: 'Recibido',
          intencion: 'saludo',
          items_carrito: [],
          datos_entrega: null,
          requiere_handoff: false,
        }),
        tokensEntrada: 50,
        tokensSalida: 10,
      }),
      metaSender: async () => ({ ok: true, status: 200 }),
    });

    const tenantRl = {
      comercioId,
      phone_number_id: 'pn_rl',
      limites: { rate_limit_cliente_min: 2, rate_limit_comercio_min: 50 },
    };
    const ventana = { abierta: true, venceEnMs: ahoraMs + 3600000, nuevaSesion24h: false };

    const r1 = await procesador({
      tenant: tenantRl,
      mensaje: { from: '573200000099', text: 'msg 1' },
      ventana,
      conversacionId: 'conv_gwa05_rl',
      ahoraMs,
    });
    const r2 = await procesador({
      tenant: tenantRl,
      mensaje: { from: '573200000099', text: 'msg 2' },
      ventana,
      conversacionId: 'conv_gwa05_rl',
      ahoraMs,
    });
    const r3 = await procesador({
      tenant: tenantRl,
      mensaje: { from: '573200000099', text: 'msg 3 spam' },
      ventana,
      conversacionId: 'conv_gwa05_rl',
      ahoraMs,
    });

    assert.equal(r1.accion, 'respuesta_cmv');
    assert.equal(r2.accion, 'respuesta_cmv');
    assert.equal(r3.accion, 'bloqueado_rate_limit');
    assert.equal(r3.motivo, 'RATE_LIMIT_CLIENTE_MIN');

    // Bloqueo por defecto fuera de ventana 24h en envío de texto y plantilla
    const convExpirada = { ventana_24h_expira_en_ms: ahoraMs - 1000 };
    const outBloqueado = await enviarMensajeTextoMeta({
      tenant: {
        comercioId,
        phone_number_id: 'pn_rl',
        limites: { permitir_fuera_ventana_24h: false },
      },
      to: '573200000099',
      text: 'Mensaje fuera de ventana',
      conversacion: convExpirada,
      nowMs: ahoraMs,
      deps: { getDefaultAccessToken: () => 'demo-token' },
    });
    assert.equal(outBloqueado.ok, false);
    assert.equal(outBloqueado.bloqueado, true);
    assert.equal(outBloqueado.motivo, 'fuera_ventana_24h_bloqueado');

    // Plantilla fuera de 24h bloqueada por defecto y permitida solo con permitir_fuera_ventana_24h: true
    const permDefault = puedeEnviarSaliente(
      { limites: { permitir_fuera_ventana_24h: false } },
      convExpirada,
      { tipoMensaje: 'plantilla', nowMs: ahoraMs }
    );
    assert.equal(permDefault.permitido, false);

    const permFlag = puedeEnviarSaliente(
      { limites: { permitir_fuera_ventana_24h: true } },
      convExpirada,
      { tipoMensaje: 'plantilla', nowMs: ahoraMs }
    );
    assert.equal(permFlag.permitido, true);
    assert.equal(permFlag.motivo, 'plantilla_autorizada_fuera_24h');
  });
});
