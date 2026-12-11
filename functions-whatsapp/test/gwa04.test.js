'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('firebase-admin');

const { crearPreordenServidor } = require('../src/orders/cartAndPreorder');
const { activarHandoff, desactivarHandoff, verificarHandoffActivo } = require('../src/handoff/handoffManager');
const { crearProcesadorCmv } = require('../src/cmv/cmvPipeline');
const { leerMemoriaConversacion } = require('../src/ai/memory');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-geokatu-wa';

function getDb() {
  if (!admin.apps.length) {
    admin.initializeApp({ projectId: PROJECT_ID });
  }
  return admin.firestore();
}

test('GWA-04 (Emulator): Carrito y pre-órdenes calculadas en servidor + flujo handoff completo', async (t) => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) {
    t.skip('Requiere FIRESTORE_EMULATOR_HOST activo');
    return;
  }

  const db = getDb();
  const comercioId = 'comercio_gwa04';
  const tenant = {
    comercioId,
    phone_number_id: 'pn_gwa04',
    activo: true,
    limites: {
      conversaciones_24h_mes: null,
      tokens_mes: null,
      permitir_fuera_ventana_24h: false,
      rate_limit_cliente_min: 20,
      rate_limit_comercio_min: 120,
    },
    config: { tono: 'amable', max_turnos_memoria: 10 },
  };

  await db.collection('Directorio').doc(comercioId).set({
    nombre: 'Panadería Pereira',
    costo_domicilio: 4000,
    moneda: 'COP',
  });
  await db.collection('Directorio').doc(comercioId).collection('Inventario').doc('pan_masa_madre').set({
    nombre: 'Pan Masa Madre',
    sku: 'PMM-01',
    precio: 15000,
    stock: 10,
    activo: true,
  });

  await t.test('Pre-orden en wa_preordenes ignora precios manipulados del modelo y no descuenta stock definitivo', async () => {
    const res = await crearPreordenServidor({
      db,
      comercioId,
      conversacionId: 'conv_gwa04_precio',
      clienteWaId: '573110000001',
      itemsSolicitados: [
        // Aunque el cliente o modelo pasara precio: 100, el servidor solo usa productoId + cantidad
        { productoId: 'pan_masa_madre', cantidad: 3, precio: 100, subtotal: 300 },
      ],
      datosEntrega: {
        modalidad: 'domicilio',
        direccion: 'Cra 7 # 18-20, Pereira',
        nombre: 'Laura Gómez',
      },
    });

    assert.equal(res.ok, true);
    assert.equal(res.preorden.subtotal_oficial, 45000); // 3 * 15000
    assert.equal(res.preorden.costo_domicilio_oficial, 4000);
    assert.equal(res.preorden.total_oficial, 49000);
    assert.equal(res.preorden.desconto_stock, false);

    // Verificar persistencia en wa_preordenes
    const poSnap = await db.collection('wa_preordenes').doc(res.preorden.preordenId).get();
    assert.equal(poSnap.exists, true);
    assert.equal(poSnap.data().total_oficial, 49000);

    // Confirmar que el stock en Directorio NO fue descontado automáticamente
    const invSnap = await db
      .collection('Directorio')
      .doc(comercioId)
      .collection('Inventario')
      .doc('pan_masa_madre')
      .get();
    assert.equal(invSnap.data().stock, 10);
  });

  await t.test('Flujo completo: consulta -> cotización -> pre-orden -> pausa handoff -> reactivación sin pérdida de historial', async () => {
    const convId = 'conv_gwa04_e2e';
    const clienteWaId = '573110000002';
    const ventana = { abierta: true, venceEnMs: Date.now() + 3600000, nuevaSesion24h: false };
    const enviosMeta = [];

    let paso = 0;
    const respuestasSimuladas = [
      {
        respuesta: 'Tenemos Pan Masa Madre a $15.000 COP (10 disponibles).',
        intencion: 'consulta_catalogo',
        items_carrito: [],
        datos_entrega: null,
        requiere_handoff: false,
      },
      {
        respuesta: 'Dos unidades de Pan Masa Madre serían $30.000 COP más domicilio.',
        intencion: 'cotizacion',
        items_carrito: [{ productoId: 'pan_masa_madre', cantidad: 2 }],
        datos_entrega: null,
        requiere_handoff: false,
      },
      {
        respuesta: 'Perfecto, registro tu pedido para recogida en tienda.',
        intencion: 'crear_preorden',
        items_carrito: [{ productoId: 'pan_masa_madre', cantidad: 2 }],
        datos_entrega: { modalidad: 'recogida', nombre: 'Carlos Ruiz' },
        requiere_handoff: false,
      },
      {
        respuesta: '¡Hola de nuevo! Ya estoy activo para ayudarte con tu pedido.',
        intencion: 'saludo',
        items_carrito: [],
        datos_entrega: null,
        requiere_handoff: false,
      },
    ];

    const procesador = crearProcesadorCmv({
      db,
      getGeminiApiKey: () => 'demo-key',
      getDefaultAccessToken: () => 'demo-meta-token',
      geminiClient: async () => {
        const resp = respuestasSimuladas[paso];
        paso += 1;
        return { rawText: JSON.stringify(resp), tokensEntrada: 150, tokensSalida: 40 };
      },
      metaSender: async ({ to, texto }) => {
        enviosMeta.push({ to, texto });
        return { ok: true, status: 200 };
      },
    });

    // 1. Consulta
    const r1 = await procesador({
      tenant,
      mensaje: { from: clienteWaId, text: '¿Tienen pan masa madre?' },
      ventana,
      conversacionId: convId,
    });
    assert.equal(r1.accion, 'respuesta_cmv');

    // 2. Cotización (guarda carrito borrador)
    const r2 = await procesador({
      tenant,
      mensaje: { from: clienteWaId, text: 'Cotízame 2 panes' },
      ventana,
      conversacionId: convId,
    });
    assert.equal(r2.accion, 'respuesta_cmv');

    // 3. Pre-orden
    const r3 = await procesador({
      tenant,
      mensaje: { from: clienteWaId, text: 'Confirmo los 2 panes para recoger' },
      ventana,
      conversacionId: convId,
    });
    assert.equal(r3.accion, 'preorden_creada');
    assert.equal(r3.preorden.total_oficial, 30000);

    // 4. Activar handoff -> el siguiente mensaje NO debe disparar respuesta automática ni llamar a Gemini
    await activarHandoff({
      db,
      conversacionId: convId,
      comercioId,
      clienteWaId,
      motivo: 'ATENCION_HUMANA_COMERCIO',
      activadoPor: 'comercio',
    });

    const r4 = await procesador({
      tenant,
      mensaje: { from: clienteWaId, text: 'Hola, ¿hablo con alguien del local?' },
      ventana,
      conversacionId: convId,
    });
    assert.equal(r4.accion, 'pausado_handoff');
    assert.equal(r4.enviadoMeta, false);
    assert.equal(enviosMeta.length, 3); // Siguen siendo 3 envíos, el bot respetó la pausa

    // 5. Reactivar handoff -> el bot vuelve a responder conservando todo el historial previo
    await desactivarHandoff({ db, conversacionId: convId, reactivadoPor: 'comercio' });
    const estadoH = await verificarHandoffActivo({ db, conversacionId: convId });
    assert.equal(estadoH.activo, false);

    const r5 = await procesador({
      tenant,
      mensaje: { from: clienteWaId, text: 'Gracias, ya quedó todo claro' },
      ventana,
      conversacionId: convId,
    });
    assert.equal(r5.accion, 'respuesta_cmv');
    assert.equal(enviosMeta.length, 4);

    // Confirmar que el mensaje enviado durante handoff se conservó en el historial
    const mem = await leerMemoriaConversacion({ db, conversacionId: convId });
    assert.ok(mem.turnos.some((t) => t.texto.includes('¿hablo con alguien del local?')));
  });
});
