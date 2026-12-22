'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const admin = require('firebase-admin');

const wizard = require('../../public/wa-cmv/wizard.js');
const {
  resolverPerfilTenant,
  interpolarVariables,
  armarRespuestaCompuesta,
  buscarMatchCapa0,
  generarBancoPlaybooksLocal,
} = require('../src/playbooks/playbookEngine');
const { crearProcesadorCmv } = require('../src/cmv/cmvPipeline');
const { createPlaybookGeneratorApiHandler } = require('../src/playbooks/playbookGeneratorApi');
const { createChatSimulatorApiHandler } = require('../src/simulator/chatSimulatorApi');
const { leerUsoMensual, TOKENS_ESTIMADOS_POR_TURNO_IA } = require('../src/telemetry/usageCounters');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-geokatu-wa';

function initFirestore() {
  if (!admin.apps.length) {
    admin.initializeApp({ projectId: PROJECT_ID });
  }
  return admin.firestore();
}

function crearMockRes() {
  const out = { statusCode: 200, headers: {}, body: null };
  return {
    out,
    set(k, v) {
      out.headers[k.toLowerCase()] = v;
    },
    status(code) {
      out.statusCode = code;
      return this;
    },
    json(payload) {
      out.body = payload;
      return this;
    },
    send(payload) {
      out.body = payload;
      return this;
    },
  };
}

function crearVerifyIdTokenMock() {
  return async (token) => {
    if (token === 'token_owner_a') return { uid: 'comercio_gwa10_a', email: 'owner@a.test' };
    if (token === 'token_owner_b') return { uid: 'comercio_gwa10_b', email: 'owner@b.test' };
    if (token === 'token_superadmin') return { uid: 'admin_uid', email: 'admin@geokatu.test', role: 'superadmin' };
    throw new Error('INVALID_TOKEN');
  };
}

test('GWA-10 V-01/V-02/V-03: Encuesta Dual Duolingo (12/54 en 6 bloques), ramificación estricta, migración ascendente y JSON sin secretos', async (t) => {
  await t.test('Conteo exacto: 12 en Rápido y 54 en Profesional (6 bloques x 9) para todos los modos', () => {
    for (const modo of ['comercio_ventas', 'soporte_campana', 'servicios_citas', 'atencion_general']) {
      const qRap = wizard.obtenerPreguntas({ modo_operativo: modo, nivel: 'rapido' });
      const qPro = wizard.obtenerPreguntas({ modo_operativo: modo, nivel: 'profesional' });
      assert.equal(qRap.length, 12, `Modo ${modo} Rápido debe tener 12 preguntas`);
      assert.equal(qPro.length, 54, `Modo ${modo} Profesional debe tener 54 preguntas`);

      for (const b of wizard.BLOQUES) {
        const delBloque = qPro.filter((q) => q.bloque === b.id);
        assert.equal(delBloque.length, 9, `Bloque ${b.id} en ${modo} debe tener 9 preguntas`);
      }
    }
  });

  await t.test('Ramificación estricta: soporte_campana y servicios_citas omiten domicilios, carrito, pagos retail y stock en ambos modos', () => {
    const retailRx = /(domicilio|carrito|pre-?orden|medios de pago|stock|tienda f[ií]sica)/i;
    for (const modo of ['soporte_campana', 'servicios_citas']) {
      for (const nivel of ['rapido', 'profesional']) {
        const qs = wizard.obtenerPreguntas({ modo_operativo: modo, nivel });
        for (const q of qs) {
          const texto = `${q.id} ${q.etiqueta} ${q.ayuda || ''}`;
          assert.equal(
            retailRx.test(texto),
            false,
            `Pregunta retail filtrada indebidamente en ${modo}/${nivel}: ${q.id}`
          );
        }
      }
    }
  });

  await t.test('Compatibilidad ascendente Rápido -> Profesional conserva 100% de respuestas sin pérdida ni duplicación', () => {
    const qRap = wizard.obtenerPreguntas({ modo_operativo: 'soporte_campana', nivel: 'rapido' });
    const qPro = wizard.obtenerPreguntas({ modo_operativo: 'soporte_campana', nivel: 'profesional' });
    const idsPro = new Set(qPro.map((q) => q.id));
    const respuestas = {};
    for (const q of qRap) {
      assert.equal(idsPro.has(q.id), true, `Clave rápida ${q.id} debe existir en Profesional`);
      respuestas[q.id] = `Valor_${q.id}`;
    }

    const migrado = wizard.migrarRapidoAProfesional(
      { nivel: 'rapido', completada: true, porcentaje: 100, respuestas },
      'soporte_campana'
    );
    assert.equal(migrado.nivel, 'profesional');
    assert.equal(Object.keys(migrado.respuestas).length, 12);
    for (const q of qRap) {
      assert.equal(migrado.respuestas[q.id], `Valor_${q.id}`);
    }
    assert.equal(migrado.porcentaje, Math.round((12 / 54) * 100));
  });

  await t.test('Exportar / Importar Perfil JSON excluye secretos y rechaza JSON malformado', () => {
    const estadoConSecretos = {
      modo_operativo: 'soporte_campana',
      capacidades: wizard.CAPACIDADES_BASE.soporte_campana,
      variables_negocio: {
        nombre_negocio: 'TelcoConect',
        api_key: 'AIzaSyFakeKey1234567890123456789012345',
        meta_token: 'EAAFakeMetaToken12345678901234567890',
      },
      conexiones: { gemini_ia: { estado: 'conectado' } },
      perfil_encuesta: {
        nivel: 'rapido',
        respuestas: { p01_nombre: 'TelcoConect', p02_nombre_bot: 'Camila' },
      },
    };

    const exportado = wizard.exportarPerfilJson(estadoConSecretos);
    const serialized = JSON.stringify(exportado);
    assert.equal(serialized.includes('AIza'), false);
    assert.equal(serialized.includes('EAAFake'), false);
    assert.equal(serialized.includes('conexiones'), false);
    assert.equal(exportado.variables_negocio.nombre_negocio, 'TelcoConect');

    const importado = wizard.importarPerfilJson(serialized);
    assert.equal(importado.modo_operativo, 'soporte_campana');
    assert.equal(importado.capacidades.catalogo_stock, false);
    assert.equal(importado.variables_negocio.nombre_negocio, 'TelcoConect');

    assert.throws(() => wizard.importarPerfilJson('{json_roto'), SyntaxError);
    assert.throws(() => wizard.importarPerfilJson('null'), /inválido/i);
  });
});

test('GWA-10A / V-04: Compatibilidad hacia atrás, interpolador seguro y Cascada BLIB 3 Capas en Emulador', async (t) => {
  const db = initFirestore();
  const ahoraMs = Date.UTC(2026, 11, 15, 16, 0, 0);

  await t.test('Tenant legacy sin capacidades asume comercio_ventas por defecto; soporte_campana desactiva retail', () => {
    const legacy = resolverPerfilTenant({ comercioId: 'legacy_tienda' });
    assert.equal(legacy.modo_operativo, 'comercio_ventas');
    assert.equal(legacy.capacidades.catalogo_stock, true);
    assert.equal(legacy.capacidades.preordenes, true);
    assert.equal(legacy.capacidades.domicilios, true);

    const soporte = resolverPerfilTenant({ comercioId: 'telco_01', modo_operativo: 'soporte_campana' });
    assert.equal(soporte.capacidades.catalogo_stock, false);
    assert.equal(soporte.capacidades.preordenes, false);
    assert.equal(soporte.capacidades.domicilios, false);
    assert.equal(soporte.capacidades.agenda_bloques, true);
    assert.equal(soporte.capacidades.tipificacion_casos, true);
  });

  await t.test('Interpolador {{clave}} y armador compuesto omiten claves sensibles e indefinidas', () => {
    const texto = armarRespuestaCompuesta(
      {
        encabezado_opc: 'Hola desde {{nombre_negocio}}',
        texto: 'Tu asesor es {{nombre_agente}} y horario {{horarios}} {{api_key}} {{no_existe}}',
        cierre_opc: 'Gracias.',
      },
      { nombre_negocio: 'TelcoConect', nombre_agente: 'Camila', horarios: '8-18', api_key: 'SECRETO' }
    );
    assert.match(texto, /Hola desde TelcoConect/);
    assert.match(texto, /Camila/);
    assert.equal(texto.includes('SECRETO'), false);
    assert.equal(texto.includes('{{'), false);
  });

  await t.test('Capa 0 ($0 tokens): "confirmo cita" resuelve con 0 llamadas a Gemini, registra @Confirma y suma ahorro', async () => {
    const comercioId = `gwa10_capa0_${Date.now()}`;
    const convId = `${comercioId}__cli1`;
    const playbooks = generarBancoPlaybooksLocal({
      modo_operativo: 'soporte_campana',
      variables_negocio: { nombre_negocio: 'TelcoConect', nombre_agente: 'Camila' },
      perfil_encuesta: { nivel: 'rapido', respuestas: {} },
    });

    let llamadasGemini = 0;
    const procesador = crearProcesadorCmv({
      db,
      getGeminiApiKey: async () => 'fake_key',
      geminiClient: async () => {
        llamadasGemini += 1;
        throw new Error('NO_DEBE_LLAMAR_GEMINI_EN_CAPA_0');
      },
      metaSender: async () => ({ ok: true }),
    });

    const res = await procesador({
      tenant: {
        comercioId,
        phone_number_id: '5551001',
        modo_operativo: 'soporte_campana',
        playbooks,
      },
      mensaje: { from: '573001112233', texto: '¡Sí, confírmo!' },
      ventana: { nuevaSesion24h: true, venceEnMs: ahoraMs + 86400000 },
      conversacionId: convId,
      ahoraMs,
    });

    assert.equal(res.capaEjecutada, 'CAPA_0');
    assert.equal(res.plantillaId, 'pb_confirmar_cita');
    assert.equal(res.etiquetaCierre, '@Confirma');
    assert.equal(res.tokensEntrada, 0);
    assert.equal(res.tokensSalida, 0);
    assert.equal(llamadasGemini, 0);

    const uso = await leerUsoMensual({ db, comercioId, ahoraMs });
    assert.equal(uso.turnos_capa0_cero_tokens, 1);
    assert.equal(uso.tokens_ahorrados_est, TOKENS_ESTIMADOS_POR_TURNO_IA);

    const convSnap = await db.collection('wa_conversaciones').doc(convId).get();
    assert.equal(convSnap.data()?.ultima_etiqueta_cierre, '@Confirma');
  });

  await t.test('Capa 1 (Enrutador JSON) y Capa 2 condicional en soporte_campana sin tocar catálogo', async () => {
    const comercioId = `gwa10_capa12_${Date.now()}`;
    const playbooks = generarBancoPlaybooksLocal({
      modo_operativo: 'soporte_campana',
      variables_negocio: { nombre_negocio: 'TelcoConect', horarios: 'Lun-Vie 8-18' },
      perfil_encuesta: { nivel: 'profesional', respuestas: {} },
    });

    // Caso Capa 1
    const procCapa1 = crearProcesadorCmv({
      db,
      getGeminiApiKey: async () => 'fake_key',
      geminiClient: async ({ capa }) => {
        assert.equal(capa, 'CAPA_1');
        return {
          rawText: JSON.stringify({
            plantilla_id: 'pb_requisitos_servicio',
            variables_turno: {},
            etiqueta_cierre: '@Seguimiento',
            requiere_capa2: false,
            handoff: false,
          }),
          tokensEntrada: 55,
          tokensSalida: 22,
        };
      },
      metaSender: async () => ({ ok: true }),
    });

    const res1 = await procCapa1({
      tenant: { comercioId, phone_number_id: '5551002', modo_operativo: 'soporte_campana', variables_negocio: { nombre_negocio: 'TelcoConect', horarios: 'Lun-Vie 8-18' }, playbooks },
      mensaje: { from: '573001112244', texto: 'Qué papeles necesito tener listos para el técnico' },
      ventana: { nuevaSesion24h: true, venceEnMs: ahoraMs + 86400000 },
      conversacionId: `${comercioId}__c1`,
      ahoraMs,
    });

    assert.equal(res1.capaEjecutada, 'CAPA_1');
    assert.equal(res1.plantillaId, 'pb_requisitos_servicio');
    assert.equal(res1.etiquetaCierre, '@Seguimiento');
    assert.match(res1.respuesta, /TelcoConect/);

    // Caso Capa 2 en soporte_campana: herramientas === null (sin catálogo ni stock)
    let herramientasRecibidas = 'UNSET';
    let systemPromptRecibido = '';
    const procCapa2 = crearProcesadorCmv({
      db,
      getGeminiApiKey: async () => 'fake_key',
      geminiClient: async ({ capa, herramientas, systemInstruction }) => {
        if (capa === 'CAPA_1') {
          return {
            rawText: JSON.stringify({ plantilla_id: null, requiere_capa2: true, handoff: false }),
            tokensEntrada: 40,
            tokensSalida: 12,
          };
        }
        herramientasRecibidas = herramientas;
        systemPromptRecibido = systemInstruction;
        return {
          rawText: JSON.stringify({
            respuesta: 'Tu caso de fibra óptica fue registrado para seguimiento.',
            intencion: 'consulta_general',
            etiqueta_cierre: '@Seguimiento',
            requiere_handoff: false,
          }),
          tokensEntrada: 90,
          tokensSalida: 30,
        };
      },
      metaSender: async () => ({ ok: true }),
    });

    const res2 = await procCapa2({
      tenant: { comercioId, phone_number_id: '5551002', modo_operativo: 'soporte_campana', variables_negocio: { nombre_negocio: 'TelcoConect', horarios: 'Lun-Vie 8-18' }, playbooks },
      mensaje: { from: '573001112255', texto: 'El router tiene una luz roja parpadeando desde ayer' },
      ventana: { nuevaSesion24h: true, venceEnMs: ahoraMs + 86400000 },
      conversacionId: `${comercioId}__c2`,
      ahoraMs,
    });

    assert.equal(res2.capaEjecutada, 'CAPA_2');
    assert.equal(herramientasRecibidas, null, 'Capa 2 en soporte_campana no debe cargar herramientas de catálogo');
    assert.match(systemPromptRecibido, /NO ofrezcas carrito de compras/i);
    assert.equal(res2.preorden, null);

    const uso = await leerUsoMensual({ db, comercioId, ahoraMs });
    assert.equal(uso.turnos_capa1_playbook, 1);
    assert.equal(uso.turnos_capa2_ia, 1);
  });
});

test('GWA-10D / V-05: Seguridad 401/403/200 de waPlaybookGenerarApi y waSimuladorApi (0 efectos secundarios)', async (t) => {
  const db = initFirestore();
  const verifyIdToken = crearVerifyIdTokenMock();
  await db.doc('Usuarios_Admin/admin_uid').set({rol:'superadmin'});
  t.after(()=>db.doc('Usuarios_Admin/admin_uid').delete());
  const genHandler = createPlaybookGeneratorApiHandler({ db, verifyIdToken });
  const simHandler = createChatSimulatorApiHandler({
    db,
    verifyIdToken,
    getGeminiApiKey: async () => 'fake_key',
    geminiClient: async () => ({
      rawText: JSON.stringify({
        respuesta: 'Respuesta simulada Capa 2',
        intencion: 'consulta_general',
        etiqueta_cierre: '@Seguimiento',
        requiere_handoff: false,
      }),
      tokensEntrada: 30,
      tokensSalida: 15,
    }),
  });

  await t.test('waPlaybookGenerarApi: 401 anónimo, 403 comercio ajeno, 200 dueño (8-12 rápido / >=20 profesional)', async () => {
    const res401 = crearMockRes();
    await genHandler({ method: 'POST', headers: {}, body: { comercioId: 'comercio_gwa10_a' } }, res401);
    assert.equal(res401.out.statusCode, 401);

    const res403 = crearMockRes();
    await genHandler(
      { method: 'POST', headers: { authorization: 'Bearer token_owner_b' }, body: { comercioId: 'comercio_gwa10_a' } },
      res403
    );
    assert.equal(res403.out.statusCode, 403);

    const resRap = crearMockRes();
    await genHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_a' },
        body: {
          comercioId: 'comercio_gwa10_a',
          modo_operativo: 'soporte_campana',
          perfil_encuesta: { nivel: 'rapido', completada: true, porcentaje: 100, respuestas: { p01_nombre: 'TelcoA' } },
        },
      },
      resRap
    );
    assert.equal(resRap.out.statusCode, 200);
    assert.equal(resRap.out.body.ok, true);
    assert.ok(resRap.out.body.total_playbooks >= 8 && resRap.out.body.total_playbooks <= 12);

    const resPro = crearMockRes();
    await genHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_superadmin' },
        body: {
          comercioId: 'comercio_gwa10_a',
          modo_operativo: 'soporte_campana',
          perfil_encuesta: { nivel: 'profesional', completada: true, porcentaje: 100, respuestas: { p01_nombre: 'TelcoA' } },
        },
      },
      resPro
    );
    assert.equal(resPro.out.statusCode, 200);
    assert.ok(resPro.out.body.total_playbooks >= 20, 'Modo profesional debe fabricar >= 20 playbooks');
  });

  await t.test('waSimuladorApi: 401/403/200 y 0 efectos secundarios en Meta y Firestore productivo', async () => {
    const res401 = crearMockRes();
    await simHandler({ method: 'POST', headers: {}, body: { comercioId: 'comercio_gwa10_a', mensaje: 'hola' } }, res401);
    assert.equal(res401.out.statusCode, 401);

    const res403 = crearMockRes();
    await simHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_b' },
        body: { comercioId: 'comercio_gwa10_a', mensaje: 'hola' },
      },
      res403
    );
    assert.equal(res403.out.statusCode, 403);

    const ahoraMs = Date.UTC(2026, 11, 20, 12, 0, 0);
    // GWA-11 genera el banco en modo estricto. La prueba del motor anterior requiere aprobación previa.
    const ficha=db.doc('wa_tenants/comercio_gwa10_a')
    const plantillas=(await ficha.get()).data().playbooks
    await ficha.update({playbooks:plantillas.map(p=>p.id==='pb_confirmar_cita'?{...p,estado_auditoria:'aprobada'}:p)})
    const usoAntes = await leerUsoMensual({ db, comercioId: 'comercio_gwa10_a', ahoraMs });

    const res200 = crearMockRes();
    await simHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_a' },
        body: { comercioId: 'comercio_gwa10_a', mensaje: 'Confirmo cita' },
      },
      res200
    );
    assert.equal(res200.out.statusCode, 200);
    assert.equal(res200.out.body.ok, true);
    assert.equal(res200.out.body.simulacion, true);
    assert.equal(res200.out.body.capa_ejecutada, 'CAPA_0');
    assert.equal(res200.out.body.etiqueta_cierre, '@Confirma');
    assert.equal(res200.out.body.tokens_usados, 0);
    assert.ok(Array.isArray(res200.out.body.productos_consultados));

    // Confirmar 0 escrituras en telemetría y conversación de simulador
    const usoDespues = await leerUsoMensual({ db, comercioId: 'comercio_gwa10_a', ahoraMs });
    assert.equal(usoDespues.mensajes_entrantes, usoAntes.mensajes_entrantes);
    const simConvSnap = await db.collection('wa_conversaciones').doc('comercio_gwa10_a__simulador_preview').get();
    assert.equal(simConvSnap.exists, false, 'Simulador no debe escribir en wa_conversaciones');
  });
});

test('GWA-10 r6: Auditoría Humana tipo Tinder (auditor-tinder.js), Rewind 20 niveles, pausa/reanudación y enforcement en Cascada 3 Capas', async (t) => {
  const auditor = require('../../public/wa-cmv/auditor-tinder.js');
  const db = initFirestore();
  const ahoraMs = Date.UTC(2026, 11, 22, 15, 0, 0);

  await t.test('auditor-tinder.js: aprobar, personalizar, descartar, Rewind hasta 20 niveles y pausa/reanudación exacta', () => {
    const playbooks = [];
    for (let i = 0; i < 22; i += 1) {
      playbooks.push({
        id: `pb_${i}`,
        titulo: `Plantilla ${i}`,
        disparadores: [`trigger_${i}`],
        ejemplo_cliente: `Pregunta cliente ${i}`,
        modo: 'capa0_fijo',
        texto: `Respuesta original ${i} de {{nombre_negocio}}`,
        etiqueta_cierre: '@Seguimiento',
        estado_auditoria: 'pendiente',
        activa: true,
      });
    }

    const sesion = auditor.crearSesionAuditoria({
      comercioId: 'tenant_tinder_1',
      playbooks,
      auditoria: { habilitada: true, solo_aprobadas: true },
    });

    // 1. Aprobar pb_0
    const r0 = auditor.aprobarActual(sesion);
    assert.equal(r0.ok, true);
    assert.equal(playbooks[0].estado_auditoria, 'aprobada');
    assert.equal(sesion.indice, 1);

    // 2. Personalizar pb_1
    const r1 = auditor.personalizarActual(sesion, {
      texto: 'Respuesta editada por dueño',
      disparadores: 'nuevo_trigger, otro_trigger',
      etiqueta_cierre: '@Confirma',
    });
    assert.equal(r1.ok, true);
    assert.equal(playbooks[1].estado_auditoria, 'personalizada');
    assert.equal(playbooks[1].texto, 'Respuesta editada por dueño');
    assert.deepEqual(playbooks[1].disparadores, ['nuevo_trigger', 'otro_trigger']);
    assert.equal(playbooks[1].etiqueta_cierre, '@Confirma');

    // 3. Descartar pb_2
    const r2 = auditor.descartarActual(sesion);
    assert.equal(r2.ok, true);
    assert.equal(playbooks[2].estado_auditoria, 'descartada');
    assert.equal(playbooks[2].activa, false);

    // 4. Pausar y guardar en storage simulado -> verificar % y ultimo_indice exactos
    const memStore = {};
    const mockStorage = {
      setItem: (k, v) => { memStore[k] = v; },
      getItem: (k) => memStore[k] || null,
    };
    const pausa = auditor.pausarYGuardar(sesion, mockStorage);
    assert.equal(pausa.ultimo_indice, 3);
    assert.equal(pausa.resumen.revisadas, 3);
    assert.equal(pausa.resumen.porcentaje, Math.round((3 / 22) * 100));

    const recuperado = auditor.cargarProgresoLocal('tenant_tinder_1', mockStorage);
    assert.equal(recuperado.ultimo_indice, 3);
    assert.equal(recuperado.resumen.porcentaje, pausa.resumen.porcentaje);

    // 5. Rewind deshace pb_2 (restaura pendiente + activa: true)
    const rw = auditor.deshacerUltimo(sesion);
    assert.equal(rw.ok, true);
    assert.equal(rw.indice, 2);
    assert.equal(playbooks[2].estado_auditoria, 'pendiente');
    assert.equal(playbooks[2].activa, true);

    // 6. Probar tope estricto de 20 niveles en la pila Rewind
    for (let i = 0; i < 21; i += 1) {
      auditor.aprobarActual(sesion);
    }
    assert.equal(sesion.historial.length, 20, 'Pila Rewind debe caparse exactamente a 20 niveles');
  });

  await t.test('Cascada 3 Capas: ignora descartada siempre y restringe a aprobada/personalizada cuando solo_aprobadas === true', async () => {
    const comercioId = `gwa10_r6_audit_${Date.now()}`;
    const playbooks = [
      {
        id: 'pb_desc',
        titulo: 'Descartada',
        disparadores: ['promo vieja'],
        ejemplo_cliente: 'promo vieja',
        modo: 'capa0_fijo',
        texto: 'NO_DEBE_SALIR',
        estado_auditoria: 'descartada',
        activa: true,
      },
      {
        id: 'pb_pend',
        titulo: 'Pendiente',
        disparadores: ['horario'],
        ejemplo_cliente: 'horario',
        modo: 'capa0_fijo',
        texto: 'PENDIENTE_NO_APROBADA',
        estado_auditoria: 'pendiente',
        activa: true,
      },
      {
        id: 'pb_aprob',
        titulo: 'Aprobada',
        disparadores: ['confirmo cita'],
        ejemplo_cliente: 'confirmo cita',
        modo: 'capa0_fijo',
        texto: 'Cita confirmada oficialmente.',
        etiqueta_cierre: '@Confirma',
        estado_auditoria: 'aprobada',
        activa: true,
      },
    ];

    // 1. Nunca disparar descartada
    const mDesc = buscarMatchCapa0({
      texto: 'promo vieja',
      playbooks,
      variables: {},
      auditoriaPlaybooks: { habilitada: true, solo_aprobadas: false },
    });
    assert.equal(mDesc.matched, false, 'Plantilla descartada jamás debe dispararse');

    // 2. Con solo_aprobadas === true, pendiente NO dispara Capa 0
    const mPend = buscarMatchCapa0({
      texto: 'horario',
      playbooks,
      variables: {},
      auditoriaPlaybooks: { habilitada: true, solo_aprobadas: true },
    });
    assert.equal(mPend.matched, false, 'Plantilla pendiente no debe dispararse con solo_aprobadas=true');

    // 3. Con solo_aprobadas === true, aprobada SÍ dispara Capa 0
    const mAprob = buscarMatchCapa0({
      texto: 'confirmo cita',
      playbooks,
      variables: {},
      auditoriaPlaybooks: { habilitada: true, solo_aprobadas: true },
    });
    assert.equal(mAprob.matched, true);
    assert.equal(mAprob.estadoAuditoriaPlantilla, 'aprobada');

    // 4. Simulador devuelve estado_auditoria_plantilla y respeta solo_aprobadas
    const verifyIdToken = crearVerifyIdTokenMock();
    await db.doc('Usuarios_Admin/admin_uid').set({rol:'superadmin'});
  t.after(()=>db.doc('Usuarios_Admin/admin_uid').delete());
  const genHandler = createPlaybookGeneratorApiHandler({ db, verifyIdToken });
    const resGen = crearMockRes();
    await genHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_a' },
        body: {
          comercioId: 'comercio_gwa10_a',
          modo_operativo: 'soporte_campana',
          perfil_encuesta: { nivel: 'rapido', completada: true, porcentaje: 100, respuestas: { p01_nombre: 'TelcoR6' } },
        },
      },
      resGen
    );
    assert.equal(resGen.out.statusCode, 200);
    assert.equal(resGen.out.body.auditoria_playbooks.porcentaje, 0);
    assert.equal(resGen.out.body.auditoria_playbooks.estado, 'pendiente');
    for (const pb of resGen.out.body.playbooks) {
      assert.ok(typeof pb.ejemplo_cliente === 'string' && pb.ejemplo_cliente.length > 0);
      assert.equal(pb.estado_auditoria, 'pendiente');
    }

    const simHandler = createChatSimulatorApiHandler({
      db,
      verifyIdToken,
      getGeminiApiKey: async () => 'fake_key',
      geminiClient: async () => ({
        rawText: JSON.stringify({
          respuesta: 'Escalado a Capa 2 por solo_aprobadas',
          intencion: 'consulta_general',
          etiqueta_cierre: '@Seguimiento',
          requiere_handoff: false,
        }),
        tokensEntrada: 20,
        tokensSalida: 10,
      }),
    });

    const resSimAprob = crearMockRes();
    await simHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_a' },
        body: {
          comercioId: 'comercio_gwa10_a',
          mensaje: 'confirmo cita',
          tenant_preview: {
            modo_operativo: 'soporte_campana',
            playbooks,
            auditoria_playbooks: { habilitada: true, solo_aprobadas: true },
          },
        },
      },
      resSimAprob
    );
    assert.equal(resSimAprob.out.statusCode, 200);
    assert.equal(resSimAprob.out.body.capa_ejecutada, 'CAPA_0');
    assert.equal(resSimAprob.out.body.estado_auditoria_plantilla, 'aprobada');

    const resSimPend = crearMockRes();
    await simHandler(
      {
        method: 'POST',
        headers: { authorization: 'Bearer token_owner_a' },
        body: {
          comercioId: 'comercio_gwa10_a',
          mensaje: 'horario',
          tenant_preview: {
            modo_operativo: 'soporte_campana',
            playbooks,
            auditoria_playbooks: { habilitada: true, solo_aprobadas: true },
          },
        },
      },
      resSimPend
    );
    assert.equal(resSimPend.out.statusCode, 200);
    assert.equal(resSimPend.out.body.capa_ejecutada, 'CAPA_2', 'Pendiente debe escalar a Capa 2 cuando solo_aprobadas=true');
  });
});
