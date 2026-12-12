'use strict';

/**
 * Motor de Playbooks 3 Capas estilo BLIB, Perfil Agnóstico y Auditoría Humana (GWA-10 r6).
 * - Modos operativos: comercio_ventas | soporte_campana | servicios_citas | atencion_general.
 * - Interpolador agnóstico seguro {{clave}} (sin eval, sin fugas de secretos).
 * - Armador compuesto: encabezado_opc + texto + cierre_opc.
 * - Auditoría humana (auditoria_playbooks): nunca dispara plantillas descartadas;
 *   si habilitada && solo_aprobadas, restringe Capa 0 y Capa 1 a aprobada / personalizada.
 * - Generador determinista de banco de plantillas con ejemplo_cliente y estado_auditoria: "pendiente".
 */

const MODOS_OPERATIVOS = [
  'comercio_ventas',
  'soporte_campana',
  'servicios_citas',
  'atencion_general',
];

const CAPACIDADES_POR_MODO = {
  comercio_ventas: {
    catalogo_stock: true,
    preordenes: true,
    domicilios: true,
    agenda_bloques: false,
    tipificacion_casos: false,
  },
  soporte_campana: {
    catalogo_stock: false,
    preordenes: false,
    domicilios: false,
    agenda_bloques: true,
    tipificacion_casos: true,
  },
  servicios_citas: {
    catalogo_stock: false,
    preordenes: false,
    domicilios: false,
    agenda_bloques: true,
    tipificacion_casos: true,
  },
  atencion_general: {
    catalogo_stock: false,
    preordenes: false,
    domicilios: false,
    agenda_bloques: false,
    tipificacion_casos: true,
  },
};

const ETIQUETAS_DEFAULT_POR_MODO = {
  comercio_ventas: ['@Pedido', '@Consulta', '@Transferencia'],
  soporte_campana: ['@Confirma', '@Reagenda', '@Cancela', '@Transferencia', '@Inactivo'],
  servicios_citas: ['@Confirma', '@Reagenda', '@Cancela', '@Transferencia', '@Inactivo'],
  atencion_general: ['@Resuelto', '@Seguimiento', '@Transferencia'],
};

const CLAVES_SENSIBLES_RX = /(token|secret|password|clave_api|api_key|vault|bearer|private_key)/i;

function normalizarTextoMatch(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s@#]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sanitizarVariablesNegocio(varsRaw) {
  const out = {};
  if (!varsRaw || typeof varsRaw !== 'object') return out;
  for (const [k, v] of Object.entries(varsRaw)) {
    const clave = String(k || '').trim();
    if (!clave || !/^[A-Za-z0-9_.-]{1,64}$/.test(clave)) continue;
    if (CLAVES_SENSIBLES_RX.test(clave)) continue;
    if (v === null || v === undefined) continue;
    const val = String(v).trim();
    if (val) out[clave] = val.slice(0, 400);
  }
  return out;
}

function calcularResumenAuditoria(playbooks = [], auditoriaActual = {}, ahoraMs = Date.now()) {
  const lista = Array.isArray(playbooks) ? playbooks : [];
  const total = lista.length;
  let aprobadas = 0;
  let personalizadas = 0;
  let descartadas = 0;
  let primerPendiente = -1;

  for (let i = 0; i < lista.length; i += 1) {
    const est = String(lista[i]?.estado_auditoria || 'pendiente');
    if (est === 'aprobada') aprobadas += 1;
    else if (est === 'personalizada') personalizadas += 1;
    else if (est === 'descartada') descartadas += 1;
    else if (primerPendiente === -1) primerPendiente = i;
  }

  const revisadas = aprobadas + personalizadas + descartadas;
  const porcentaje = total > 0 ? Math.round((revisadas / total) * 100) : 0;
  const estado = total === 0 || revisadas === 0 ? 'pendiente' : revisadas >= total ? 'completada' : 'en_progreso';

  return {
    habilitada: auditoriaActual?.habilitada !== false,
    solo_aprobadas: auditoriaActual?.solo_aprobadas === true,
    estado,
    total,
    revisadas,
    aprobadas,
    personalizadas,
    descartadas,
    porcentaje,
    ultimo_indice: primerPendiente >= 0 ? primerPendiente : total,
    actualizado_en_ms: ahoraMs,
  };
}

function esPlantillaElegible(plantilla, auditoria = null) {
  if (!plantilla || typeof plantilla !== 'object') return false;
  if (plantilla.activa === false) return false;
  const est = String(plantilla.estado_auditoria || 'pendiente');
  if (est === 'descartada') return false;
  if (auditoria && auditoria.habilitada === true && auditoria.solo_aprobadas === true) {
    return est === 'aprobada' || est === 'personalizada';
  }
  return true;
}

function resolverPerfilTenant(tenant = {}) {
  const modoRaw = String(tenant.modo_operativo || '').trim();
  const modo_operativo = MODOS_OPERATIVOS.includes(modoRaw) ? modoRaw : 'comercio_ventas';
  const capBase = CAPACIDADES_POR_MODO[modo_operativo];
  const capOverride = tenant.capacidades && typeof tenant.capacidades === 'object' ? tenant.capacidades : {};

  const capacidades = {
    catalogo_stock: typeof capOverride.catalogo_stock === 'boolean' ? capOverride.catalogo_stock : capBase.catalogo_stock,
    preordenes: typeof capOverride.preordenes === 'boolean' ? capOverride.preordenes : capBase.preordenes,
    domicilios: typeof capOverride.domicilios === 'boolean' ? capOverride.domicilios : capBase.domicilios,
    agenda_bloques: typeof capOverride.agenda_bloques === 'boolean' ? capOverride.agenda_bloques : capBase.agenda_bloques,
    tipificacion_casos: typeof capOverride.tipificacion_casos === 'boolean' ? capOverride.tipificacion_casos : capBase.tipificacion_casos,
  };

  const respuestas =
    tenant.perfil_encuesta && typeof tenant.perfil_encuesta.respuestas === 'object'
      ? tenant.perfil_encuesta.respuestas
      : {};

  const variables = Object.assign(
    {
      nombre_negocio: String(
        respuestas.p01_nombre ||
          tenant.config?.nombre_comercial ||
          tenant.nombre ||
          tenant.comercioId ||
          'nuestro equipo'
      ).trim(),
      horarios: String(
        respuestas.p05_horarios ||
          tenant.config?.horarios ||
          'Lunes a sábado de 8:00 a 19:00'
      ).trim(),
      ubicacion: String(
        respuestas.p06_ubicacion ||
          tenant.config?.ubicacion ||
          'Atención digital y presencial según cobertura'
      ).trim(),
      medios_pago: String(
        respuestas.p08_medios_pago || 'Efectivo, transferencia y canales habilitados'
      ).trim(),
      costo_domicilio: String(
        respuestas.p07_domicilio_costo || 'Según zona de entrega'
      ).trim(),
      sla_respuesta: String(
        respuestas.p10_sla_handoff || 'en menos de 10 minutos hábiles'
      ).trim(),
      canal_alterno: String(
        respuestas.p11_canal_alterno || 'nuestra línea de soporte'
      ).trim(),
      nombre_agente: String(
        respuestas.p02_nombre_bot || 'Asistente Virtual'
      ).trim(),
    },
    sanitizarVariablesNegocio(tenant.variables_negocio)
  );

  const areas_transferencia = Array.isArray(tenant.areas_transferencia) && tenant.areas_transferencia.length > 0
    ? tenant.areas_transferencia.map((a) => String(a || '').trim()).filter(Boolean)
    : ['Asesor humano', 'Soporte especializado'];

  const etiquetas_cierre = Array.isArray(tenant.etiquetas_cierre) && tenant.etiquetas_cierre.length > 0
    ? tenant.etiquetas_cierre.map((e) => String(e || '').trim()).filter(Boolean)
    : ETIQUETAS_DEFAULT_POR_MODO[modo_operativo];

  const perfil_encuesta = {
    nivel: tenant.perfil_encuesta?.nivel === 'profesional' ? 'profesional' : 'rapido',
    completada: tenant.perfil_encuesta?.completada === true,
    porcentaje: Number(tenant.perfil_encuesta?.porcentaje || 0),
    bloques: tenant.perfil_encuesta?.bloques && typeof tenant.perfil_encuesta.bloques === 'object'
      ? tenant.perfil_encuesta.bloques
      : {},
    respuestas,
  };

  const auditoria_playbooks =
    tenant.auditoria_playbooks && typeof tenant.auditoria_playbooks === 'object'
      ? calcularResumenAuditoria(tenant.playbooks || [], tenant.auditoria_playbooks)
      : {
          habilitada: false,
          solo_aprobadas: false,
          estado: 'pendiente',
          total: Array.isArray(tenant.playbooks) ? tenant.playbooks.length : 0,
          revisadas: 0,
          aprobadas: 0,
          personalizadas: 0,
          descartadas: 0,
          porcentaje: 0,
          ultimo_indice: 0,
          actualizado_en_ms: Date.now(),
        };

  return {
    modo_operativo,
    capacidades,
    variables_negocio: variables,
    areas_transferencia,
    etiquetas_cierre,
    perfil_encuesta,
    auditoria_playbooks,
  };
}

function interpolarVariables(texto, variables = {}) {
  const vars = variables && typeof variables === 'object' ? variables : {};
  return String(texto || '').replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_m, clave) => {
    if (CLAVES_SENSIBLES_RX.test(clave)) return '';
    if (Object.prototype.hasOwnProperty.call(vars, clave) && vars[clave] !== null && vars[clave] !== undefined) {
      return String(vars[clave]);
    }
    return '';
  }).replace(/[ \t]{2,}/g, ' ').trim();
}

function armarRespuestaCompuesta(plantilla, variables = {}) {
  if (!plantilla || typeof plantilla !== 'object') return '';
  const partes = [plantilla.encabezado_opc, plantilla.texto, plantilla.cierre_opc]
    .map((p) => interpolarVariables(p, variables))
    .filter(Boolean);
  return partes.join('\n\n').trim();
}

function buscarMatchCapa0({ texto, playbooks = [], variables = {}, auditoria = null, auditoriaPlaybooks = null }) {
  const audCfg = auditoria || auditoriaPlaybooks;
  const normTexto = normalizarTextoMatch(texto);
  if (!normTexto || !Array.isArray(playbooks) || playbooks.length === 0) {
    return { matched: false };
  }

  for (const pl of playbooks) {
    if (!esPlantillaElegible(pl, audCfg) || pl.modo !== 'capa0_fijo') continue;
    const disparadores = Array.isArray(pl.disparadores) ? pl.disparadores : [];
    for (const rawDisp of disparadores) {
      const disp = normalizarTextoMatch(rawDisp);
      if (!disp) continue;
      const exacto = normTexto === disp;
      const rodeado = ` ${normTexto} `.includes(` ${disp} `);
      if (exacto || (disp.length >= 3 && rodeado)) {
        const respuesta = armarRespuestaCompuesta(pl, variables);
        if (!respuesta) continue;
        return {
          matched: true,
          plantilla: pl,
          plantillaId: pl.id,
          estadoAuditoriaPlantilla: pl.estado_auditoria || 'pendiente',
          disparador: rawDisp,
          respuesta,
          etiquetaCierre: pl.etiqueta_cierre || null,
          disparaHandoff: pl.dispara_handoff === true,
        };
      }
    }
  }
  return { matched: false };
}

function obtenerPlaybooksCapa1(playbooks = [], auditoria = null) {
  if (!Array.isArray(playbooks)) return [];
  return playbooks
    .filter((p) => esPlantillaElegible(p, auditoria) && (p.modo === 'capa1_enrutador' || p.modo === 'capa0_fijo'))
    .map((p) => ({
      id: String(p.id || ''),
      titulo: String(p.titulo || ''),
      categoria: String(p.categoria || 'general'),
      disparadores: Array.isArray(p.disparadores) ? p.disparadores.slice(0, 6) : [],
      etiqueta_cierre: p.etiqueta_cierre || null,
      dispara_handoff: p.dispara_handoff === true,
    }))
    .filter((p) => p.id);
}

function ensamblarPlantillaPorId(playbooks = [], plantillaId, variables = {}, auditoria = null) {
  if (!Array.isArray(playbooks) || !plantillaId) return null;
  const found = playbooks.find((p) => esPlantillaElegible(p, auditoria) && p.id === plantillaId);
  if (!found) return null;
  const respuesta = armarRespuestaCompuesta(found, variables);
  if (!respuesta) return null;
  return {
    plantilla: found,
    plantillaId: found.id,
    estadoAuditoriaPlantilla: found.estado_auditoria || 'pendiente',
    respuesta,
    etiquetaCierre: found.etiqueta_cierre || null,
    disparaHandoff: found.dispara_handoff === true,
  };
}

function enriquecerPlantillasConAuditoria(lista) {
  return lista.map((pl) => ({
    ...pl,
    ejemplo_cliente: pl.ejemplo_cliente || `Consulta sobre ${String(pl.titulo || 'servicio').toLowerCase()}`,
    estado_auditoria: pl.estado_auditoria || 'pendiente',
  }));
}

function generarBancoPlaybooksLocal({
  modo_operativo = 'comercio_ventas',
  capacidades,
  variables_negocio = {},
  perfil_encuesta = {},
  areas_transferencia = [],
  etiquetas_cierre = [],
} = {}) {
  const perfil = resolverPerfilTenant({
    modo_operativo,
    capacidades,
    variables_negocio,
    perfil_encuesta,
    areas_transferencia,
    etiquetas_cierre,
  });

  const nivel = perfil.perfil_encuesta.nivel === 'profesional' ? 'profesional' : 'rapido';
  const esComercio = perfil.modo_operativo === 'comercio_ventas' && perfil.capacidades.catalogo_stock;
  const esSoporteOCitas =
    perfil.modo_operativo === 'soporte_campana' || perfil.modo_operativo === 'servicios_citas';
  const areaPrincipal = perfil.areas_transferencia[0] || 'Asesor humano';
  const areaSecundaria = perfil.areas_transferencia[1] || 'Soporte especializado';

  const baseComun = [
    {
      id: 'pb_saludo',
      categoria: 'bienvenida',
      titulo: 'Saludo inicial',
      ejemplo_cliente: 'Hola, buenas tardes',
      disparadores: ['hola', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'inicio'],
      modo: 'capa0_fijo',
      encabezado_opc: 'Hola, te saluda {{nombre_agente}} de {{nombre_negocio}}.',
      texto: esComercio
        ? 'Estoy listo para ayudarte con productos, precios vigentes, disponibilidad y pedidos.'
        : 'Estoy listo para ayudarte con tu solicitud, seguimiento o gestión de agenda.',
      cierre_opc: '¿En qué te puedo ayudar hoy?',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_horarios',
      categoria: 'informacion',
      titulo: 'Horarios de atención',
      ejemplo_cliente: '¿Cuál es su horario de atención hoy?',
      disparadores: ['horario', 'horarios', 'a que hora abren', 'a que hora cierran', 'estan abiertos'],
      modo: 'capa0_fijo',
      encabezado_opc: '',
      texto: 'Nuestro horario de atención en {{nombre_negocio}} es: {{horarios}}.',
      cierre_opc: 'Si deseas dejar tu consulta ahora, con gusto te ayudo.',
      etiqueta_cierre: esComercio ? '@Consulta' : null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_ubicacion',
      categoria: 'informacion',
      titulo: 'Ubicación y cobertura',
      ejemplo_cliente: '¿Dónde están ubicados o qué cobertura tienen?',
      disparadores: ['ubicacion', 'direccion', 'donde estan', 'donde quedan', 'cobertura'],
      modo: 'capa0_fijo',
      encabezado_opc: '',
      texto: 'Nos encuentras en: {{ubicacion}}.',
      cierre_opc: '¿Necesitas alguna indicación adicional?',
      etiqueta_cierre: esComercio ? '@Consulta' : null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_handoff_asesor',
      categoria: 'handoff',
      titulo: 'Transferencia a asesor humano',
      ejemplo_cliente: 'Necesito hablar con un asesor humano por favor',
      disparadores: ['asesor', 'humano', 'hablar con alguien', 'agente', 'operador', 'persona real'],
      modo: 'capa0_fijo',
      encabezado_opc: 'Entendido, voy a transferir tu caso de inmediato.',
      texto: `Un integrante de ${areaPrincipal} continuará tu atención en {{nombre_negocio}} ({{sla_respuesta}}).`,
      cierre_opc: 'Por favor permanece atento a este chat.',
      etiqueta_cierre: '@Transferencia',
      dispara_handoff: true,
      activa: true,
    },
    {
      id: 'pb_gracias_cierre',
      categoria: 'cierre',
      titulo: 'Agradecimiento y despedida',
      ejemplo_cliente: 'Muchas gracias, todo claro',
      disparadores: ['gracias', 'muchas gracias', 'listo gracias', 'chao', 'hasta luego'],
      modo: 'capa0_fijo',
      encabezado_opc: '',
      texto: 'Con mucho gusto. Gracias por comunicarte con {{nombre_negocio}}.',
      cierre_opc: 'Cuando necesites algo más, solo escríbenos por aquí.',
      etiqueta_cierre: esComercio ? '@Consulta' : '@Resuelto',
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_canales_contacto',
      categoria: 'informacion',
      titulo: 'Canales alternos de contacto',
      ejemplo_cliente: '¿Tienen otro teléfono o correo de soporte?',
      disparadores: ['telefono', 'correo', 'contacto', 'linea de atencion', 'otro canal'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: 'Además de este WhatsApp, puedes comunicarte con {{nombre_negocio}} por {{canal_alterno}} en horario {{horarios}}.',
      cierre_opc: '¿Deseas continuar tu gestión por aquí?',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
  ];

  const especificasRapido = esComercio
    ? [
        {
          id: 'pb_domicilios',
          categoria: 'operacion',
          titulo: 'Información de domicilios',
          ejemplo_cliente: '¿Hacen envíos a domicilio y cuánto cuesta?',
          disparadores: ['domicilio', 'domicilios', 'envio', 'cuanto vale el envio', 'llevan a casa'],
          modo: 'capa0_fijo',
          encabezado_opc: '',
          texto: 'Manejamos envíos a domicilio con tarifa {{costo_domicilio}}. También puedes confirmar disponibilidad antes de cerrar tu pre-orden.',
          cierre_opc: '¿A qué barrio o dirección deseas el envío?',
          etiqueta_cierre: '@Consulta',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_medios_pago',
          categoria: 'operacion',
          titulo: 'Medios de pago aceptados',
          ejemplo_cliente: '¿Aceptan Nequi o transferencia?',
          disparadores: ['medios de pago', 'como pago', 'nequi', 'daviplata', 'tarjeta', 'transferencia'],
          modo: 'capa0_fijo',
          encabezado_opc: '',
          texto: 'En {{nombre_negocio}} aceptamos: {{medios_pago}}.',
          cierre_opc: '¿Qué producto deseas agregar a tu pedido?',
          etiqueta_cierre: '@Consulta',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_catalogo_guia',
          categoria: 'ventas',
          titulo: 'Cómo ver el catálogo y pedir',
          ejemplo_cliente: '¿Me compartes el catálogo y precios?',
          disparadores: ['catalogo', 'menu', 'lista de precios', 'que venden', 'productos'],
          modo: 'capa1_enrutador',
          encabezado_opc: 'Claro, con gusto te ayudo con el catálogo de {{nombre_negocio}}.',
          texto: 'Indícame qué producto o categoría buscas y te confirmo precio oficial y stock vigente.',
          cierre_opc: 'También puedes escribir directamente la cantidad que necesitas.',
          etiqueta_cierre: '@Consulta',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_estado_pedido',
          categoria: 'operacion',
          titulo: 'Seguimiento de pedido',
          ejemplo_cliente: '¿Dónde va mi pedido?',
          disparadores: ['mi pedido', 'donde va mi pedido', 'estado del pedido', 'preorden'],
          modo: 'capa1_enrutador',
          encabezado_opc: '',
          texto: 'Para revisar el estado de tu pedido en {{nombre_negocio}}, compárteme tu código de pre-orden o el nombre con el que lo registraste.',
          cierre_opc: 'Si es urgente, puedo pasarte con un asesor.',
          etiqueta_cierre: '@Pedido',
          dispara_handoff: false,
          activa: true,
        },
      ]
    : [
        {
          id: 'pb_confirmar_cita',
          categoria: 'confirmacion',
          titulo: 'Confirmación de cita o visita',
          ejemplo_cliente: 'Hola, sí confirmo la visita técnica para mañana',
          disparadores: ['confirmo', 'si confirmo', 'confirmar cita', 'asistire', 'si voy', 'confirmado'],
          modo: 'capa0_fijo',
          encabezado_opc: 'Perfecto, hemos registrado tu confirmación.',
          texto: 'Tu asistencia con {{nombre_negocio}} queda confirmada en la franja acordada.',
          cierre_opc: 'Gracias por confirmarnos a tiempo.',
          etiqueta_cierre: '@Confirma',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_reagendar_cita',
          categoria: 'reagendamiento',
          titulo: 'Solicitud de reagendamiento',
          ejemplo_cliente: 'No voy a poder ese día, necesito reagendar',
          disparadores: ['reagendar', 'cambiar fecha', 'cambiar hora', 'otra fecha', 'no puedo ese dia', 'mover cita'],
          modo: 'capa0_fijo',
          encabezado_opc: 'Con gusto te ayudamos a reagendar.',
          texto: 'Indícame el día y la franja horaria que mejor te funcione dentro de nuestro horario ({{horarios}}) para actualizar tu programación.',
          cierre_opc: 'Un coordinador validará el nuevo espacio.',
          etiqueta_cierre: '@Reagenda',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_cancelar_cita',
          categoria: 'cancelacion',
          titulo: 'Cancelación de cita o gestión',
          ejemplo_cliente: 'Por favor cancelar la visita programada',
          disparadores: ['cancelar', 'cancelar cita', 'no voy a poder', 'anular', 'dar de baja'],
          modo: 'capa0_fijo',
          encabezado_opc: 'Hemos tomado nota de tu solicitud de cancelación.',
          texto: 'Registramos tu caso para liberar el espacio en {{nombre_negocio}}. Si más adelante deseas retomar el servicio, puedes escribirnos en cualquier momento.',
          cierre_opc: '¿Deseas que te contactemos en otra fecha?',
          etiqueta_cierre: '@Cancela',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_requisitos_servicio',
          categoria: 'ejecucion',
          titulo: 'Requisitos y preparación',
          ejemplo_cliente: '¿Qué documentos debo tener listos para la atención?',
          disparadores: ['requisitos', 'que debo llevar', 'documentos', 'como prepararme', 'procedimiento'],
          modo: 'capa1_enrutador',
          encabezado_opc: '',
          texto: 'Para agilizar tu atención en {{nombre_negocio}}, ten a mano tu documento de identificación y el número de caso o referencia asignado.',
          cierre_opc: '¿Tienes alguna duda adicional antes de tu atención?',
          etiqueta_cierre: null,
          dispara_handoff: false,
          activa: true,
        },
      ];

  const rapidoList = enriquecerPlantillasConAuditoria([...baseComun, ...especificasRapido]);
  if (nivel === 'rapido') {
    return rapidoList;
  }

  const extrasProfesionalComunes = [
    {
      id: 'pb_objecion_tiempo',
      categoria: 'objeciones',
      titulo: 'Objeción por tiempo de espera',
      ejemplo_cliente: 'Llevo mucho tiempo esperando una respuesta',
      disparadores: ['muy demorado', 'se demora mucho', 'llevo esperando', 'tardan demasiado'],
      modo: 'capa1_enrutador',
      encabezado_opc: 'Lamentamos la demora y agradecemos tu paciencia.',
      texto: 'Estamos priorizando tu solicitud en {{nombre_negocio}} para darte respuesta {{sla_respuesta}}.',
      cierre_opc: 'Si prefieres, escalo tu caso de inmediato con un especialista.',
      etiqueta_cierre: '@Seguimiento',
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_reclamo_escalamiento',
      categoria: 'retencion',
      titulo: 'Queja o inconformidad',
      ejemplo_cliente: 'Quiero poner una queja formal por la atención',
      disparadores: ['queja', 'reclamo', 'pesimo servicio', 'molesto', 'inconformidad', 'mala atencion'],
      modo: 'capa1_enrutador',
      encabezado_opc: 'Lamentamos lo sucedido; tu experiencia es prioridad para {{nombre_negocio}}.',
      texto: `Voy a escalar tu caso directamente al área de ${areaSecundaria} para revisión prioritaria.`,
      cierre_opc: 'Por favor indícame brevemente el detalle para agilizar la solución.',
      etiqueta_cierre: '@Transferencia',
      dispara_handoff: true,
      activa: true,
    },
    {
      id: 'pb_privacidad_datos',
      categoria: 'blindaje',
      titulo: 'Tratamiento de datos y privacidad',
      ejemplo_cliente: '¿Cómo protegen mis datos personales?',
      disparadores: ['privacidad', 'datos personales', 'habeas data', 'proteccion de datos'],
      modo: 'capa0_fijo',
      encabezado_opc: '',
      texto: 'En {{nombre_negocio}} usamos tus datos únicamente para gestionar tu atención y seguimiento conforme a la normativa vigente.',
      cierre_opc: 'Nunca te solicitaremos claves bancarias ni contraseñas por WhatsApp.',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_fuera_horario',
      categoria: 'informacion',
      titulo: 'Mensaje fuera de horario',
      ejemplo_cliente: '¿Atienden los domingos en la noche?',
      disparadores: ['fuera de horario', 'atienden domingos', 'atienden festivos', 'madrugada'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: 'Nuestro horario habitual es {{horarios}}. Si escribes fuera de esa franja, tu mensaje queda registrado para atenderte a primera hora.',
      cierre_opc: 'Déjanos tus datos y el motivo de tu consulta.',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_estado_caso',
      categoria: 'seguimiento',
      titulo: 'Consulta de radicado o seguimiento',
      ejemplo_cliente: 'Quisiera saber cómo va mi número de caso',
      disparadores: ['radicado', 'numero de caso', 'seguimiento', 'como va mi caso'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: 'Compárteme tu número de caso o documento para ubicar tu gestión actual en {{nombre_negocio}}.',
      cierre_opc: 'Enseguida verifico la información disponible.',
      etiqueta_cierre: '@Seguimiento',
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_encuesta_satisfaccion',
      categoria: 'cierre',
      titulo: 'Cierre con calificación de servicio',
      ejemplo_cliente: 'Deseo calificar la atención recibida',
      disparadores: ['calificar', 'encuesta', 'evaluar atencion'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: 'Tu opinión nos ayuda a mejorar en {{nombre_negocio}}. Del 1 al 5, ¿cómo calificas la atención recibida hoy?',
      cierre_opc: 'Gracias por tu tiempo.',
      etiqueta_cierre: esComercio ? '@Consulta' : '@Resuelto',
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_retencion_duda',
      categoria: 'retencion',
      titulo: 'Cliente indeciso o pide pensarlo',
      ejemplo_cliente: 'Déjame lo voy a pensar y luego te aviso',
      disparadores: ['lo voy a pensar', 'despues te aviso', 'mas tarde decido', 'no estoy seguro'],
      modo: 'capa1_enrutador',
      encabezado_opc: 'Sin ningún afán, tómate el tiempo que necesites.',
      texto: 'Quedamos atentos en {{nombre_negocio}} por si quieres resolver alguna duda puntual antes de decidir.',
      cierre_opc: '¿Te gustaría que te resumiera las opciones disponibles?',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_transferencia_especializada',
      categoria: 'handoff',
      titulo: 'Escalamiento a área secundaria',
      ejemplo_cliente: 'Necesito pasar con soporte técnico o facturación',
      disparadores: ['soporte tecnico', 'facturacion', 'garantia', 'supervisor'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: `Entendido. Dirijo tu conversación al equipo de ${areaSecundaria} de {{nombre_negocio}} para atención especializada.`,
      cierre_opc: 'Tiempo estimado de respuesta: {{sla_respuesta}}.',
      etiqueta_cierre: '@Transferencia',
      dispara_handoff: true,
      activa: true,
    },
    {
      id: 'pb_no_entiendo_guia',
      categoria: 'blindaje',
      titulo: 'Aclaración de mensaje ambiguo',
      ejemplo_cliente: 'Ayuda, ¿qué opciones tienen aquí?',
      disparadores: ['ayuda', 'menu principal', 'opciones', 'que puedes hacer'],
      modo: 'capa0_fijo',
      encabezado_opc: 'Con gusto te guío.',
      texto: esComercio
        ? 'Puedo ayudarte con: 1) Catálogo y precios, 2) Domicilios y medios de pago, 3) Estado de tu pedido o 4) Hablar con un asesor.'
        : 'Puedo ayudarte con: 1) Confirmar tu cita, 2) Reagendar o cancelar, 3) Horarios y requisitos o 4) Hablar con un asesor.',
      cierre_opc: 'Escríbeme el tema que prefieras.',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
    {
      id: 'pb_audio_no_soportado',
      categoria: 'blindaje',
      titulo: 'Solicitud de texto claro ante mensaje incompleto',
      ejemplo_cliente: 'Te mandé una nota de voz, ¿la pudiste escuchar?',
      disparadores: ['audio', 'nota de voz', 'imagen borrosa'],
      modo: 'capa1_enrutador',
      encabezado_opc: '',
      texto: 'Para responderte más rápido y con total precisión, ¿podrías escribirme tu consulta en un mensaje de texto corto?',
      cierre_opc: 'Si prefieres, te conecto con un asesor humano.',
      etiqueta_cierre: null,
      dispara_handoff: false,
      activa: true,
    },
  ];

  const extrasProfesionalRubro = esComercio
    ? [
        {
          id: 'pb_recogida_tienda',
          categoria: 'operacion',
          titulo: 'Recogida en tienda física',
          ejemplo_cliente: '¿Puedo pasar a recoger mi pedido en tienda?',
          disparadores: ['recoger en tienda', 'paso a recoger', 'retiro en punto', 'punto fisico'],
          modo: 'capa0_fijo',
          encabezado_opc: '',
          texto: 'Puedes recoger tu pedido directamente en {{ubicacion}} durante nuestro horario {{horarios}}.',
          cierre_opc: 'Avísame qué productos deseas separar.',
          etiqueta_cierre: '@Consulta',
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_objecion_precio',
          categoria: 'objeciones',
          titulo: 'Objeción por precio o solicitud de descuento',
          ejemplo_cliente: 'Está un poco caro, ¿tienen algún descuento?',
          disparadores: ['esta caro', 'descuento', 'rebaja', 'promocion', 'precio menor'],
          modo: 'capa1_enrutador',
          encabezado_opc: '',
          texto: 'Nuestros precios reflejan la tarifa oficial vigente en {{nombre_negocio}}. Puedo revisar si hay presentaciones o combos disponibles en catálogo.',
          cierre_opc: '¿Deseas ver alternativas dentro de tu presupuesto?',
          etiqueta_cierre: '@Consulta',
          dispara_handoff: false,
          activa: true,
        },
      ]
    : [
        {
          id: 'pb_recordatorio_franja',
          categoria: 'agenda',
          titulo: 'Recordatorio de franja horaria',
          ejemplo_cliente: '¿A qué hora quedó programada mi cita?',
          disparadores: ['a que hora es mi cita', 'franja horaria', 'recordatorio', 'hora programada'],
          modo: 'capa1_enrutador',
          encabezado_opc: '',
          texto: esSoporteOCitas
            ? 'Por favor indícame tu nombre completo o número de caso para verificar la franja horaria programada en {{nombre_negocio}}.'
            : 'Indícame tu referencia para consultar el estado de tu solicitud en {{nombre_negocio}}.',
          cierre_opc: 'Si necesitas cambiar el horario, responde "Reagendar".',
          etiqueta_cierre: null,
          dispara_handoff: false,
          activa: true,
        },
        {
          id: 'pb_no_titular',
          categoria: 'blindaje',
          titulo: 'Validación de titularidad del caso',
          ejemplo_cliente: 'Creo que es número equivocado, no soy el titular',
          disparadores: ['soy familiar', 'llamo por otra persona', 'no soy el titular', 'numero equivocado'],
          modo: 'capa1_enrutador',
          encabezado_opc: '',
          texto: 'Por seguridad en {{nombre_negocio}}, validamos los datos con el titular registrado. Si recibiste este mensaje por error, indícanos para actualizar nuestros registros.',
          cierre_opc: '¿Deseas hablar con un asesor para corregir el contacto?',
          etiqueta_cierre: '@Seguimiento',
          dispara_handoff: false,
          activa: true,
        },
      ];

  return enriquecerPlantillasConAuditoria([
    ...rapidoList,
    ...extrasProfesionalComunes,
    ...extrasProfesionalRubro,
  ]);
}

async function autorizarSolicitudApi({ req, db, verifyIdToken }) {
  const authHeader =
    (typeof req.get === 'function' ? req.get('authorization') : req.headers?.authorization) || '';
  const match = String(authHeader).match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return { ok: false, status: 401, error: 'AUTENTICACION_REQUERIDA' };
  }
  let decoded;
  try {
    decoded = await verifyIdToken(match[1].trim());
  } catch (_) {
    return { ok: false, status: 401, error: 'TOKEN_SESION_INVALIDO' };
  }

  const uid = decoded?.uid || '';
  const email = String(decoded?.email || '').toLowerCase();
  let isSuperAdmin = decoded?.superadmin === true || decoded?.role === 'superadmin';

  if (!isSuperAdmin && email && db) {
    try {
      const adminSnap = await db.collection('Usuarios_Admin').doc(email).get();
      if (adminSnap.exists && adminSnap.data()?.rol === 'superadmin') {
        isSuperAdmin = true;
      }
    } catch (_) {
      // Continuar validación por comercio
    }
  }

  return { ok: true, uid, email, isSuperAdmin };
}

async function verificarPermisoComercio({ db, auth, comercioId }) {
  if (auth.isSuperAdmin) return true;
  if (!comercioId || comercioId === '__plataforma__') return false;
  if (auth.uid === comercioId) return true;
  try {
    const snap = await db.collection('comercios').doc(comercioId).get();
    if (snap.exists && (snap.data()?.ownerUid === auth.uid || snap.data()?.uid === auth.uid)) {
      return true;
    }
  } catch (_) {
    return false;
  }
  return false;
}

module.exports = {
  MODOS_OPERATIVOS,
  CAPACIDADES_POR_MODO,
  ETIQUETAS_DEFAULT_POR_MODO,
  normalizarTextoMatch,
  sanitizarVariablesNegocio,
  calcularResumenAuditoria,
  esPlantillaElegible,
  resolverPerfilTenant,
  interpolarVariables,
  armarRespuestaCompuesta,
  buscarMatchCapa0,
  obtenerPlaybooksCapa1,
  ensamblarPlantillaPorId,
  generarBancoPlaybooksLocal,
  autorizarSolicitudApi,
  verificarPermisoComercio,
};
