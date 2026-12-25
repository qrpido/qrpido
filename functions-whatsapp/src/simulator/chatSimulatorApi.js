'use strict';

const { crearProcesadorCmv } = require('../cmv/cmvPipeline');
const { autorizarSolicitudApi, verificarPermisoComercio } = require('../playbooks/playbookEngine');
const { evaluarRespuestaSandboxQa } = require('../v12/sandboxQa');

function createChatSimulatorApiHandler({
  db,
  verifyIdToken,
  getGeminiApiKey,
  geminiClient,
  simulate,
  model,
  timeoutMs,
  now = () => Date.now(),
}) {
  const procesadorSimulacion = simulate || crearProcesadorCmv({
    db,
    getGeminiApiKey,
    geminiClient,
    model,
    timeoutMs,
    metaSender: async () => {
      throw new Error('META_NO_PERMITIDO_EN_SIMULACION');
    },
  });

  return async function waSimuladorHandler(req, res) {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.set('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      return res.status(204).send('');
    }
    if (req.method !== 'POST') {
      return res.status(405).json({ ok: false, error: 'METODO_NO_PERMITIDO' });
    }

    const auth = await autorizarSolicitudApi({ req, db, verifyIdToken });
    if (!auth.ok) {
      return res.status(auth.status).json({ ok: false, error: auth.error });
    }

    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const comercioId = String(body.comercioId || '').trim();
    const texto = String(body.mensaje || body.texto || '').trim();

    if (!comercioId || !/^[A-Za-z0-9_-]{2,64}$/.test(comercioId)) {
      return res.status(400).json({ ok: false, error: 'COMERCIO_ID_INVALIDO' });
    }
    if (!texto) {
      return res.status(400).json({ ok: false, error: 'MENSAJE_REQUERIDO' });
    }

    const permitido = await verificarPermisoComercio({ db, auth, comercioId });
    if (!permitido) {
      return res.status(403).json({ ok: false, error: 'PERMISO_DENEGADO' });
    }

    let tenant = { comercioId, activo: true };
    try {
      const snap = await db.collection('wa_tenants').doc(comercioId).get();
      if (snap.exists) {
        tenant = Object.assign({}, snap.data() || {}, { comercioId });
      }
    } catch (_) {
      // Continuar con tenant base en memoria
    }

    if (body.tenant_preview && typeof body.tenant_preview === 'object') {
      tenant = Object.assign({}, tenant, {
        modo_operativo: body.tenant_preview.modo_operativo || tenant.modo_operativo,
        capacidades: body.tenant_preview.capacidades || tenant.capacidades,
        variables_negocio: body.tenant_preview.variables_negocio || tenant.variables_negocio,
        areas_transferencia: body.tenant_preview.areas_transferencia || tenant.areas_transferencia,
        etiquetas_cierre: body.tenant_preview.etiquetas_cierre || tenant.etiquetas_cierre,
        perfil_encuesta: body.tenant_preview.perfil_encuesta || tenant.perfil_encuesta,
        auditoria_playbooks: body.tenant_preview.auditoria_playbooks || tenant.auditoria_playbooks,
        playbooks: Array.isArray(body.tenant_preview.playbooks) ? body.tenant_preview.playbooks : tenant.playbooks,
        config: body.tenant_preview.config || tenant.config,
        ...(typeof body.tenant_preview.v12_comercial === 'boolean'
          ? { v12_comercial: body.tenant_preview.v12_comercial }
          : {}),
      });
    }

    if (body.variables_turno && typeof body.variables_turno === 'object') {
      tenant = Object.assign({}, tenant, {
        variables_negocio: Object.assign({}, tenant.variables_negocio || {}, body.variables_turno),
      });
    }

    const inicioMs = Date.now();
    const resultado = await procesadorSimulacion({
      tenant,
      mensaje: { from: 'simulador_interno', texto },
      ventana: { nuevaSesion24h: false, venceEnMs: now() + 86400000 },
      conversacionId: `${comercioId}__simulador_preview`,
      ahoraMs: now(),
      simulacion: true,
    });

    const tokensUsados = Number(resultado.tokensEntrada || 0) + Number(resultado.tokensSalida || 0);
    const qaSandbox =
      body.mode === 'sandbox'
        ? evaluarRespuestaSandboxQa({
            mode: 'sandbox',
            turnosSim: Number(body.turnos_sim || 1),
            personaId: String(body.persona_id || ''),
            respuestaBase: resultado.respuesta || '',
          })
        : null;

    return res.status(200).json({
      ok: true,
      simulacion: true,
      comercioId,
      respuesta: resultado.respuesta || '',
      capa_ejecutada: resultado.capaEjecutada || 'CAPA_2',
      plantilla_id: resultado.plantillaId || null,
      estado_auditoria_plantilla: resultado.estadoAuditoriaPlantilla || null,
      etiqueta_cierre: resultado.etiquetaCierre || null,
      handoff_activado: resultado.handoffActivado === true,
      interactive: resultado.interactive || null,
      productos_consultados: Array.isArray(resultado.productosConsultados) ? resultado.productosConsultados : [],
      latencia_ms: typeof resultado.latenciaMs === 'number' ? resultado.latenciaMs : (Date.now() - inicioMs),
      tokens_usados: tokensUsados,
      ...(qaSandbox ? { qa_sandbox: qaSandbox } : {}),
    });
  };
}

module.exports = {
  createChatSimulatorApiHandler,
};
