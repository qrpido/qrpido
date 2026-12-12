'use strict';

/**
 * Endpoint autenticado para fabricar el banco de playbooks 1 sola vez desde perfil_encuesta (GWA-10 r6).
 * - Rewrite en Firebase Hosting: /api/wa/playbook-generar -> waPlaybookGenerarApi (us-central1).
 * - Auth estricta Bearer Firebase ID Token (dueño del comercio o SuperAdmin).
 * - Asigna ejemplo_cliente + estado_auditoria: "pendiente" e inicializa auditoria_playbooks en 0%.
 */

const {
  resolverPerfilTenant,
  calcularResumenAuditoria,
  generarBancoPlaybooksLocal,
  autorizarSolicitudApi,
  verificarPermisoComercio,
} = require('./playbookEngine');

function createPlaybookGeneratorApiHandler({
  db,
  verifyIdToken,
  now = () => Date.now(),
}) {
  return async function waPlaybookGenerarHandler(req, res) {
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
    if (!comercioId || !/^[A-Za-z0-9_-]{2,64}$/.test(comercioId)) {
      return res.status(400).json({ ok: false, error: 'COMERCIO_ID_INVALIDO' });
    }

    const permitido = await verificarPermisoComercio({ db, auth, comercioId });
    if (!permitido) {
      return res.status(403).json({ ok: false, error: 'PERMISO_DENEGADO' });
    }

    let tenantActual = {};
    try {
      const snap = await db.collection('wa_tenants').doc(comercioId).get();
      if (snap.exists) tenantActual = snap.data() || {};
    } catch (_) {
      tenantActual = {};
    }

    const tenantCombinado = Object.assign({}, tenantActual, {
      comercioId,
      modo_operativo: body.modo_operativo || tenantActual.modo_operativo,
      capacidades: body.capacidades || tenantActual.capacidades,
      variables_negocio: body.variables_negocio || tenantActual.variables_negocio,
      areas_transferencia: body.areas_transferencia || tenantActual.areas_transferencia,
      etiquetas_cierre: body.etiquetas_cierre || tenantActual.etiquetas_cierre,
      perfil_encuesta: body.perfil_encuesta || tenantActual.perfil_encuesta,
    });

    const perfil = resolverPerfilTenant(tenantCombinado);
    const playbooks = generarBancoPlaybooksLocal(perfil);
    const ts = now();
    const auditoria_playbooks = calcularResumenAuditoria(
      playbooks,
      {
        habilitada: body.auditoria_playbooks?.habilitada !== false,
        solo_aprobadas: body.auditoria_playbooks?.solo_aprobadas === true,
      },
      ts
    );

    await db.collection('wa_tenants').doc(comercioId).set(
      {
        comercioId,
        modo_operativo: perfil.modo_operativo,
        capacidades: perfil.capacidades,
        variables_negocio: perfil.variables_negocio,
        areas_transferencia: perfil.areas_transferencia,
        etiquetas_cierre: perfil.etiquetas_cierre,
        perfil_encuesta: perfil.perfil_encuesta,
        auditoria_playbooks,
        playbooks,
        playbooks_actualizados_en_ms: ts,
        actualizado_en_ms: ts,
      },
      { merge: true }
    );

    return res.status(200).json({
      ok: true,
      comercioId,
      modo_operativo: perfil.modo_operativo,
      capacidades: perfil.capacidades,
      nivel: perfil.perfil_encuesta.nivel,
      total_playbooks: playbooks.length,
      auditoria_playbooks,
      playbooks,
    });
  };
}

module.exports = {
  createPlaybookGeneratorApiHandler,
};
