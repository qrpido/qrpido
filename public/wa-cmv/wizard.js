(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GeokatuWaWizard = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Motor de Encuesta Dual tipo Duolingo para GEOKATU WhatsApp CMV (GWA-10).
   * - Modo Rápido: 12 preguntas esenciales (~2 min).
   * - Modo Profesional: 54 preguntas distribuidas en 6 bloques (9 por bloque).
   * - Ramificación estricta según modo_operativo:
   *   soporte_campana / servicios_citas / atencion_general omiten por completo
   *   domicilios, carrito, pagos retail y stock en ambos modos.
   * - Compatibilidad ascendente: las 12 claves de Rápido son un subconjunto exacto
   *   de Profesional (0 pérdida y 0 duplicación al subir de nivel).
   * - Exportar / Importar Perfil JSON sin secretos ni credenciales.
   */

  const DRAFT_PREFIX = 'geokatu_wa_wizard_draft_v23_';
  const SECRET_KEY_RX = /(token|secret|password|clave_api|api_key|vault|bearer|private_key|conexiones|wa_credenciales)/i;

  const BLOQUES = [
    { id: 'b1', numero: 1, titulo: 'Identidad y Voz' },
    { id: 'b2', numero: 2, titulo: 'Operación del Rubro' },
    { id: 'b3', numero: 3, titulo: 'Objeciones y Retención' },
    { id: 'b4', numero: 4, titulo: 'Handoff y Tipificación' },
    { id: 'b5', numero: 5, titulo: 'Capa 0 y Armador' },
    { id: 'b6', numero: 6, titulo: 'Blindaje y Variables' },
  ];

  const CAPACIDADES_BASE = {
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

  const SOLO_COMERCIO = ['comercio_ventas'];
  const NO_COMERCIO = ['soporte_campana', 'servicios_citas', 'atencion_general'];
  const TODOS_MODOS = ['comercio_ventas', 'soporte_campana', 'servicios_citas', 'atencion_general'];

  /**
   * Catálogo maestro de preguntas:
   * - Para cada modo operativo hay exactamente 9 preguntas por bloque (54 en Profesional)
   *   y exactamente 12 preguntas marcadas rapido: true (2 por bloque).
   */
  const CATALOGO_PREGUNTAS = [
    // ==================== BLOQUE 1: Identidad y Voz (9) ====================
    {
      id: 'p01_nombre',
      bloque: 'b1',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'nombre_negocio',
      etiqueta: '¿Cómo se llama tu negocio, marca o campaña?',
      ayuda: 'Se usará en {{nombre_negocio}} en saludos y plantillas.',
      placeholder: 'Ej. Panadería El Trigo o Campaña Agenda Salud',
    },
    {
      id: 'p02_nombre_bot',
      bloque: 'b1',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'nombre_agente',
      etiqueta: '¿Qué nombre tendrá tu asistente virtual?',
      ayuda: 'Se interpola en {{nombre_agente}}.',
      placeholder: 'Ej. Sofía, Asistente GEOKATU, Coordinador Virtual',
    },
    {
      id: 'p03_tono',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['amable, claro y conciso', 'profesional y directo', 'cercano y local', 'institucional y formal'],
      etiqueta: '¿Qué tono de voz debe mantener el asistente?',
      ayuda: 'Define el estilo de redacción de Capa 2 y encabezados.',
    },
    {
      id: 'b1_tratamiento',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Tuteo cercano (tú)', 'Trato respetuoso (usted)', 'Neutral según el cliente'],
      etiqueta: '¿Cómo debe dirigirse a cada persona que escribe?',
      ayuda: 'Mantiene coherencia de marca en cada respuesta.',
    },
    {
      id: 'b1_saludo_apertura',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: 'Escribe la frase de bienvenida que prefieres al abrir chat',
      ayuda: 'Puedes usar {{nombre_negocio}} y {{nombre_agente}}.',
      placeholder: 'Hola, te saluda {{nombre_agente}} de {{nombre_negocio}}.',
    },
    {
      id: 'b1_propuesta_valor',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: '¿Cuál es el objetivo principal de este canal de WhatsApp?',
      ayuda: 'Resume en 1 o 2 líneas qué resuelve tu operación.',
      placeholder: 'Ej. Confirmar citas sin demoras o recibir pedidos locales.',
    },
    {
      id: 'b1_publico',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Quién es tu público o usuario habitual?',
      ayuda: 'Ayuda a calibrar el vocabulario del asistente.',
      placeholder: 'Ej. Familias del barrio, pacientes agendados, clientes B2B',
    },
    {
      id: 'b1_longitud',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Muy breve (1-2 líneas)', 'Equilibrada (2-4 líneas)', 'Detallada cuando se requiera'],
      etiqueta: '¿Qué extensión máxima prefieres por mensaje?',
      ayuda: 'Mensajes cortos mejoran la lectura en móvil.',
    },
    {
      id: 'b1_idioma_regional',
      bloque: 'b1',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Español neutro Latinoamérica', 'Español Colombia', 'Español internacional'],
      etiqueta: '¿Qué variante de español prefieres?',
      ayuda: 'Evita modismos ajenos a tu audiencia.',
    },

    // ==================== BLOQUE 2: Operación del Rubro (9 por modo) ====================
    {
      id: 'p05_horarios',
      bloque: 'b2',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'horarios',
      etiqueta: '¿Cuál es tu horario oficial de atención?',
      ayuda: 'Se guarda en {{horarios}} para respuestas instantáneas Capa 0.',
      placeholder: 'Ej. Lun-Sab 8:00 a 19:00',
    },
    {
      id: 'p06_ubicacion',
      bloque: 'b2',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'ubicacion',
      etiqueta: '¿Cuál es tu ubicación o zona de cobertura?',
      ayuda: 'Se guarda en {{ubicacion}}.',
      placeholder: 'Ej. Chapinero, Bogotá o Atención nacional',
    },
    // --- Rama exclusiva COMERCIO VENTAS (7 preguntas retail) ---
    {
      id: 'p07_domicilio_costo',
      bloque: 'b2',
      rapido: true,
      modos: SOLO_COMERCIO,
      tipo: 'text',
      variable: 'costo_domicilio',
      etiqueta: '¿Cómo manejas el costo y tiempos de domicilio?',
      ayuda: 'Se usa en {{costo_domicilio}} para clientes que preguntan por envío.',
      placeholder: 'Ej. $5.000 zona norte, entrega en 40 min',
    },
    {
      id: 'p08_medios_pago',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'text',
      variable: 'medios_pago',
      etiqueta: '¿Qué medios de pago aceptas para pedidos y ventas?',
      ayuda: 'Se guarda en {{medios_pago}}.',
      placeholder: 'Ej. Efectivo, Nequi, Daviplata, transferencia y datáfono',
    },
    {
      id: 'b2_com_recogida',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'select',
      opciones: ['Sí, recogida en tienda habilitada', 'Solo domicilios', 'Recogida con cita previa'],
      etiqueta: '¿Permites recogida en tienda física?',
      ayuda: 'Afecta las opciones ofrecidas al cerrar pre-órdenes.',
    },
    {
      id: 'b2_com_pedido_minimo',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'text',
      etiqueta: '¿Existe monto mínimo para domicilio o carrito?',
      ayuda: 'Déjalo en "Sin mínimo" si no aplica.',
      placeholder: 'Ej. $20.000 COP o Sin mínimo',
    },
    {
      id: 'b2_com_stock_agotado',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'select',
      opciones: ['Sugerir producto similar en catálogo', 'Indicar fecha estimada de reposición', 'Transferir a asesor'],
      etiqueta: '¿Qué hacer cuando un producto tiene stock 0?',
      ayuda: 'Nunca inventará disponibilidad fuera del inventario real.',
    },
    {
      id: 'b2_com_confirmacion_preorden',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'select',
      opciones: ['Pedir nombre, dirección y forma de pago', 'Pedir solo nombre y teléfono', 'Confirmar y avisar tiempo de entrega'],
      etiqueta: '¿Qué datos debe recopilar antes de registrar una pre-orden?',
      ayuda: 'Ordena la captura del carrito en servidor.',
    },
    {
      id: 'b2_com_promociones',
      bloque: 'b2',
      rapido: false,
      modos: SOLO_COMERCIO,
      tipo: 'text',
      etiqueta: '¿Manejas combos o condiciones de promociones vigentes?',
      ayuda: 'Solo promociones autorizadas por el comercio.',
      placeholder: 'Ej. Envío gratis por compras superiores a $80.000',
    },
    // --- Rama exclusiva SOPORTE / CITAS / ATENCIÓN GENERAL (7 preguntas SIN retail) ---
    {
      id: 'p07_franjas_agenda',
      bloque: 'b2',
      rapido: true,
      modos: NO_COMERCIO,
      tipo: 'text',
      variable: 'franjas_agenda',
      etiqueta: '¿Qué bloques o franjas horarias manejas para agenda o gestión?',
      ayuda: 'Se guarda en {{franjas_agenda}} para confirmar o reagendar.',
      placeholder: 'Ej. Mañana 8:00-12:00 / Tarde 14:00-18:00',
    },
    {
      id: 'p08_requisitos_gestion',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'text',
      variable: 'requisitos_gestion',
      etiqueta: '¿Qué datos o documentos debe tener listos la persona?',
      ayuda: 'Se usa al orientar confirmaciones y seguimientos.',
      placeholder: 'Ej. Cédula y número de orden o radicado',
    },
    {
      id: 'b2_sop_confirmacion',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'select',
      opciones: ['Confirmar con 1 palabra ("Confirmo")', 'Confirmar validando nombre y franja', 'Confirmar y enviar recomendaciones'],
      etiqueta: '¿Cómo debe validarse una confirmación de cita o visita?',
      ayuda: 'Dispara automáticamente la etiqueta @Confirma.',
    },
    {
      id: 'b2_sop_reagenda_regla',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'text',
      etiqueta: '¿Cuál es la regla o antelación para reagendar?',
      ayuda: 'Se aplica al recibir solicitudes @Reagenda.',
      placeholder: 'Ej. Mínimo 2 horas antes de la franja programada',
    },
    {
      id: 'b2_sop_cancelacion_regla',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'text',
      etiqueta: '¿Qué pasos siguen cuando un usuario cancela?',
      ayuda: 'Se aplica al tipificar @Cancela.',
      placeholder: 'Ej. Liberar cupo y ofrecer nueva fecha opcional',
    },
    {
      id: 'b2_sop_datos_validacion',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'text',
      etiqueta: '¿Qué campo identifica cada caso o contacto?',
      ayuda: 'Ej. Número de documento, radicado o código de cita.',
      placeholder: 'Ej. Número de caso o documento del titular',
    },
    {
      id: 'b2_sop_recordatorio',
      bloque: 'b2',
      rapido: false,
      modos: NO_COMERCIO,
      tipo: 'select',
      opciones: ['Recordar 24h antes', 'Recordar el mismo día en la mañana', 'Solo respuesta reactiva entrante'],
      etiqueta: '¿Cómo manejan los recordatorios de atención?',
      ayuda: 'Define el mensaje de franja horaria.',
    },

    // ==================== BLOQUE 3: Objeciones y Retención (9) ====================
    {
      id: 'p09_objecion_principal',
      bloque: 'b3',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Cuál es la duda u objeción más frecuente de tus usuarios?',
      ayuda: 'Sirve para crear respuestas rápidas de retención.',
      placeholder: 'Ej. Tiempos de espera, cobertura o disponibilidad',
    },
    {
      id: 'b3_respuesta_demora',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: '¿Cómo responder si alguien reclama demora en la atención?',
      ayuda: 'Tono empático y tiempo claro de solución.',
      placeholder: 'Ofrecer disculpas breves y priorizar con asesor.',
    },
    {
      id: 'b3_cliente_indeciso',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Resumir beneficios sin presionar', 'Ofrecer resolver una duda puntual', 'Dejar canal abierto y despedir amablemente'],
      etiqueta: '¿Cómo actuar si el usuario dice "lo voy a pensar"?',
      ayuda: 'Guía la plantilla de retención suave.',
    },
    {
      id: 'b3_queja_formal',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Escalar de inmediato a humano (@Transferencia)', 'Pedir breve detalle y escalar', 'Registrar seguimiento y dar SLA'],
      etiqueta: '¿Qué hacer ante una queja o molestia evidente?',
      ayuda: 'Reduce fricción y protege la reputación.',
    },
    {
      id: 'b3_comparacion_competencia',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué diferencial clave destaca tu operación?',
      ayuda: 'Se usa para responder preguntas sobre calidad o respaldo.',
      placeholder: 'Ej. Atención verificada, garantía directa y puntualidad',
    },
    {
      id: 'b3_solicitud_excepcion',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['No autorizar excepciones; derivar a asesor', 'Explicar política vigente con amabilidad'],
      etiqueta: '¿Cómo responder ante solicitudes fuera de política?',
      ayuda: 'Evita promesas no autorizadas por el bot.',
    },
    {
      id: 'b3_seguimiento_sin_respuesta',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué frase de cierre amable usar cuando el usuario pausa?',
      ayuda: 'Mantiene la puerta abierta dentro de la ventana 24h.',
      placeholder: 'Quedamos atentos aquí apenas puedas continuar.',
    },
    {
      id: 'b3_beneficio_continuar',
      bloque: 'b3',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué argumento breve ayuda a evitar cancelaciones?',
      ayuda: 'Ej. Reagendar sin costo o mantener prioridad de turno.',
      placeholder: 'Podemos ajustar la fecha para que no pierdas tu espacio.',
    },
    {
      id: 'b3_calificacion_cierre',
      bloque: 'b3',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Sí, pedir calificación 1 a 5 al cerrar', 'No pedir calificación, solo despedida breve'],
      etiqueta: '¿Deseas incluir pregunta breve de satisfacción al finalizar?',
      ayuda: 'Activa o desactiva el playbook de encuesta de cierre.',
    },

    // ==================== BLOQUE 4: Handoff y Tipificación (9) ====================
    {
      id: 'p10_sla_handoff',
      bloque: 'b4',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'sla_respuesta',
      etiqueta: '¿En cuánto tiempo responde un asesor humano tras transferencia?',
      ayuda: 'Se interpola en {{sla_respuesta}}.',
      placeholder: 'Ej. en menos de 10 minutos hábiles',
    },
    {
      id: 'b4_areas_transferencia',
      bloque: 'b4',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué áreas o roles humanos reciben transferencias? (separadas por coma)',
      ayuda: 'Define el catálogo de áreas de handoff.',
      placeholder: 'Ej. Asesor humano, Soporte técnico, Coordinación',
    },
    {
      id: 'b4_etiquetas_cierre',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué etiquetas de cierre usarás para tipificar chats?',
      ayuda: 'Ej. @Confirma, @Reagenda, @Cancela, @Transferencia.',
      placeholder: '@Confirma, @Reagenda, @Cancela, @Transferencia',
    },
    {
      id: 'b4_disparadores_handoff',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Qué palabras del usuario deben pausar el bot y llamar a un humano?',
      ayuda: 'Separadas por coma.',
      placeholder: 'asesor, humano, queja, reclamo, supervisor',
    },
    {
      id: 'b4_mensaje_transferencia',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: 'Mensaje exacto al transferir la conversación a un asesor',
      ayuda: 'Informa el tiempo estimado usando {{sla_respuesta}}.',
      placeholder: 'Te comunico con un asesor de {{nombre_negocio}} ({{sla_respuesta}}).',
    },
    {
      id: 'b4_reactivacion_bot',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Solo reactivación manual desde el panel', 'Reactivación automática tras 30 min', 'Reactivación automática tras 2 horas'],
      etiqueta: '¿Cómo prefieres devolver el control al bot tras un handoff?',
      ayuda: 'Por defecto el panel permite devolver control en 1 clic.',
    },
    {
      id: 'b4_fuera_horario_handoff',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: '¿Qué avisar si solicitan asesor fuera de horario?',
      ayuda: 'Usa {{horarios}} para informar cuándo se retomará.',
      placeholder: 'En este momento estamos fuera de horario ({{horarios}}). Tu mensaje queda priorizado.',
    },
    {
      id: 'b4_urgencias',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Existe un criterio de prioridad alta o urgencia?',
      ayuda: 'Ayuda al asesor a identificar casos críticos.',
      placeholder: 'Ej. Visita programada para hoy o incidente activo',
    },
    {
      id: 'b4_nota_interna',
      bloque: 'b4',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Resumen corto + última etiqueta', 'Solo última etiqueta de cierre'],
      etiqueta: '¿Qué resumen prefieres ver en la bandeja de Handoff?',
      ayuda: 'Facilita la toma rápida por el equipo humano.',
    },

    // ==================== BLOQUE 5: Capa 0 y Armador (9) ====================
    {
      id: 'p11_canal_alterno',
      bloque: 'b5',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'text',
      variable: 'canal_alterno',
      etiqueta: '¿Cuál es tu canal alterno oficial (teléfono, web o correo)?',
      ayuda: 'Se guarda en {{canal_alterno}} para plantillas informativas.',
      placeholder: 'Ej. soporte@minegocio.com o línea 601-000-0000',
    },
    {
      id: 'b5_prioridad_capa0',
      bloque: 'b5',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Máximo ahorro (priorizar Capa 0 $0 tokens)', 'Equilibrado (Capa 0 + Capa 1)', 'Conservador (solo saludos y horarios en Capa 0)'],
      etiqueta: '¿Qué nivel de agresividad quieres para el ahorro Capa 0 ($0 tokens)?',
      ayuda: 'Capa 0 responde al instante sin consumir tokens de IA.',
    },
    {
      id: 'b5_encabezado_estandar',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Encabezado opcional para armador compuesto de respuestas',
      ayuda: 'Puede dejarse vacío si prefieres respuestas directas.',
      placeholder: 'Ej. Hola, desde {{nombre_negocio}} te informamos:',
    },
    {
      id: 'b5_cierre_estandar',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Cierre opcional para armador compuesto de respuestas',
      ayuda: 'Se añade al final de las plantillas que lo usen.',
      placeholder: 'Ej. ¿Te puedo ayudar con algo más?',
    },
    {
      id: 'b5_preguntas_frecuentes_1',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Pregunta frecuente #1 que debe responderse siempre igual',
      ayuda: 'Ideal para activar como disparador determinista.',
      placeholder: 'Ej. ¿Cuáles son los horarios o requisitos?',
    },
    {
      id: 'b5_preguntas_frecuentes_2',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Pregunta frecuente #2 que debe responderse siempre igual',
      ayuda: 'Complementa el banco inicial de playbooks.',
      placeholder: 'Ej. ¿Dónde están ubicados o cómo reagendo?',
    },
    {
      id: 'b5_emojis_whatsapp',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Sin emojis (texto limpio)', 'Uso moderado en respuestas al cliente'],
      etiqueta: '¿Cómo prefieres el formato del texto enviado al cliente por WhatsApp?',
      ayuda: 'La consola operativa siempre se mantiene limpia sin emojis.',
    },
    {
      id: 'b5_capa1_enrutador',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Activo (enrutador JSON corto a plantilla)', 'Directo de Capa 0 a Capa 2'],
      etiqueta: '¿Activar Capa 1 (enrutador JSON corto a plantillas)?',
      ayuda: 'Ahorra tokens frente a redactar respuestas largas desde cero.',
    },
    {
      id: 'b5_audio_multimedia',
      bloque: 'b5',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Pedir mensaje de texto breve', 'Transferir a asesor humano'],
      etiqueta: '¿Qué responder si un usuario envía contenido incompleto o borroso?',
      ayuda: 'Mantiene la precisión de respuesta.',
    },

    // ==================== BLOQUE 6: Blindaje y Variables (9) ====================
    {
      id: 'p12_prohibiciones',
      bloque: 'b6',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'textarea',
      etiqueta: '¿Qué temas o promesas tiene estrictamente prohibido hacer el bot?',
      ayuda: 'Se inyecta en el blindaje de Capa 2.',
      placeholder: 'Ej. No dar descuentos no autorizados ni pedir claves bancarias.',
    },
    {
      id: 'b6_privacidad_aviso',
      bloque: 'b6',
      rapido: true,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Recordar que nunca se piden claves ni contraseñas', 'Enlazar política de privacidad cuando pregunten'],
      etiqueta: '¿Qué regla de privacidad y seguridad debe reforzar el asistente?',
      ayuda: 'Protege a tus usuarios contra suplantación.',
    },
    {
      id: 'b6_validacion_titular',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Validar solo con titular del caso', 'Permitir gestión a tercero autorizado'],
      etiqueta: '¿Cómo actuar si escribe alguien que no es el titular?',
      ayuda: 'Refuerza la plantilla de verificación de identidad.',
    },
    {
      id: 'b6_temas_fuera_alcance',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: '¿Cómo redirigir mensajes ajenos a tu operación?',
      ayuda: 'Mantiene el bot enfocado y evita consumo innecesario.',
      placeholder: 'Indicar amablemente los temas que sí atendemos en este canal.',
    },
    {
      id: 'b6_variable_extra_1_clave',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Variable personalizada #1 (nombre corto sin espacios)',
      ayuda: 'Opcional. Ej. link_portal o tiempo_garantia.',
      placeholder: 'Ej. link_portal',
    },
    {
      id: 'b6_variable_extra_1_valor',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Valor de la variable personalizada #1',
      ayuda: 'Se podrá usar como {{tu_variable}} en cualquier playbook.',
      placeholder: 'Ej. portal.minegocio.com',
    },
    {
      id: 'b6_variable_extra_2_clave',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Variable personalizada #2 (nombre corto sin espacios)',
      ayuda: 'Opcional. Ej. sede_principal.',
      placeholder: 'Ej. sede_principal',
    },
    {
      id: 'b6_variable_extra_2_valor',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'text',
      etiqueta: 'Valor de la variable personalizada #2',
      ayuda: 'Nunca escribas contraseñas ni tokens aquí.',
      placeholder: 'Ej. Sede Norte Calle 80',
    },
    {
      id: 'b6_revision_simulador',
      bloque: 'b6',
      rapido: false,
      modos: TODOS_MODOS,
      tipo: 'select',
      opciones: ['Sí, abrir Simulador de Chat al terminar', 'Guardar y permanecer en Cerebro'],
      etiqueta: '¿Deseas probar tu asistente en el Simulador apenas generes los playbooks?',
      ayuda: 'El simulador no envía mensajes reales a Meta ni consume cuota productiva.',
    },
  ];

  function obtenerPreguntas({ modo_operativo = 'comercio_ventas', nivel = 'rapido' } = {}) {
    const modo = Object.prototype.hasOwnProperty.call(CAPACIDADES_BASE, modo_operativo)
      ? modo_operativo
      : 'comercio_ventas';
    const soloRapido = nivel !== 'profesional';

    return CATALOGO_PREGUNTAS.filter(function (q) {
      if (!q.modos.includes(modo)) return false;
      if (soloRapido && !q.rapido) return false;
      return true;
    });
  }

  function calcularProgreso({ modo_operativo = 'comercio_ventas', nivel = 'rapido', respuestas = {} } = {}) {
    const preguntas = obtenerPreguntas({ modo_operativo, nivel });
    const resp = respuestas && typeof respuestas === 'object' ? respuestas : {};
    let contestadas = 0;
    const porBloque = {};

    BLOQUES.forEach(function (b) {
      porBloque[b.id] = { total: 0, contestadas: 0, porcentaje: 0 };
    });

    preguntas.forEach(function (q) {
      const b = porBloque[q.bloque];
      if (b) b.total += 1;
      const val = resp[q.id];
      const ok = val !== undefined && val !== null && String(val).trim() !== '';
      if (ok) {
        contestadas += 1;
        if (b) b.contestadas += 1;
      }
    });

    const bloquesPct = {};
    BLOQUES.forEach(function (b) {
      const info = porBloque[b.id];
      info.porcentaje = info.total > 0 ? Math.round((info.contestadas / info.total) * 100) : 0;
      bloquesPct[b.id] = info.porcentaje;
    });

    const total = preguntas.length;
    const porcentaje = total > 0 ? Math.round((contestadas / total) * 100) : 0;
    return {
      total,
      contestadas,
      porcentaje,
      bloques: bloquesPct,
      detalleBloques: porBloque,
    };
  }

  function migrarRapidoAProfesional(perfilActual = {}, modo_operativo = 'comercio_ventas') {
    const respuestas = Object.assign({}, perfilActual.respuestas || {});
    const prog = calcularProgreso({ modo_operativo, nivel: 'profesional', respuestas });
    return {
      nivel: 'profesional',
      completada: prog.porcentaje === 100,
      porcentaje: prog.porcentaje,
      bloques: prog.bloques,
      respuestas,
    };
  }

  function derivarVariablesDesdeRespuestas(respuestas = {}, variablesActuales = {}) {
    const out = Object.assign({}, variablesActuales || {});
    const resp = respuestas && typeof respuestas === 'object' ? respuestas : {};

    CATALOGO_PREGUNTAS.forEach(function (q) {
      if (q.variable && resp[q.id] && String(resp[q.id]).trim()) {
        out[q.variable] = String(resp[q.id]).trim();
      }
    });

    if (resp.b6_variable_extra_1_clave && resp.b6_variable_extra_1_valor) {
      const k1 = String(resp.b6_variable_extra_1_clave).trim().replace(/[^A-Za-z0-9_.-]/g, '_');
      if (k1 && !SECRET_KEY_RX.test(k1)) out[k1] = String(resp.b6_variable_extra_1_valor).trim();
    }
    if (resp.b6_variable_extra_2_clave && resp.b6_variable_extra_2_valor) {
      const k2 = String(resp.b6_variable_extra_2_clave).trim().replace(/[^A-Za-z0-9_.-]/g, '_');
      if (k2 && !SECRET_KEY_RX.test(k2)) out[k2] = String(resp.b6_variable_extra_2_valor).trim();
    }

    return limpiarSecretosRecursivo(out);
  }

  function limpiarSecretosRecursivo(obj) {
    if (Array.isArray(obj)) {
      return obj.map(limpiarSecretosRecursivo);
    }
    if (obj && typeof obj === 'object') {
      const limpio = {};
      Object.keys(obj).forEach(function (k) {
        if (SECRET_KEY_RX.test(k)) return;
        const val = obj[k];
        if (typeof val === 'string' && /(EAA[A-Za-z0-9]{15,}|AIza[0-9A-Za-z\-_]{25,}|BEGIN [A-Z ]*PRIVATE KEY)/.test(val)) {
          return;
        }
        limpio[k] = limpiarSecretosRecursivo(val);
      });
      return limpio;
    }
    return obj;
  }

  function exportarPerfilJson(estado = {}) {
    const modo = Object.prototype.hasOwnProperty.call(CAPACIDADES_BASE, estado.modo_operativo)
      ? estado.modo_operativo
      : 'comercio_ventas';
    const perfilSeguro = limpiarSecretosRecursivo({
      schema: 'geokatu_wa_perfil_v2_3',
      exportado_en: new Date().toISOString(),
      modo_operativo: modo,
      capacidades: Object.assign({}, CAPACIDADES_BASE[modo], estado.capacidades || {}),
      variables_negocio: estado.variables_negocio || {},
      areas_transferencia: Array.isArray(estado.areas_transferencia) ? estado.areas_transferencia : [],
      etiquetas_cierre: Array.isArray(estado.etiquetas_cierre) ? estado.etiquetas_cierre : [],
      perfil_encuesta: estado.perfil_encuesta || {
        nivel: 'rapido',
        completada: false,
        porcentaje: 0,
        bloques: {},
        respuestas: {},
      },
      playbooks: Array.isArray(estado.playbooks) ? estado.playbooks : [],
    });
    return perfilSeguro;
  }

  function importarPerfilJson(entrada) {
    let parsed = entrada;
    if (typeof entrada === 'string') {
      parsed = JSON.parse(entrada);
    }
    if (!parsed || typeof parsed !== 'object') {
      throw new Error('JSON de perfil inválido.');
    }
    const limpio = limpiarSecretosRecursivo(parsed);
    const modo = Object.prototype.hasOwnProperty.call(CAPACIDADES_BASE, limpio.modo_operativo)
      ? limpio.modo_operativo
      : 'comercio_ventas';
    const nivel = limpio.perfil_encuesta?.nivel === 'profesional' ? 'profesional' : 'rapido';
    const respuestas =
      limpio.perfil_encuesta && typeof limpio.perfil_encuesta.respuestas === 'object'
        ? limpio.perfil_encuesta.respuestas
        : {};
    const prog = calcularProgreso({ modo_operativo: modo, nivel, respuestas });

    return {
      modo_operativo: modo,
      capacidades: Object.assign({}, CAPACIDADES_BASE[modo], limpio.capacidades || {}),
      variables_negocio: derivarVariablesDesdeRespuestas(respuestas, limpio.variables_negocio || {}),
      areas_transferencia: Array.isArray(limpio.areas_transferencia) ? limpio.areas_transferencia : [],
      etiquetas_cierre: Array.isArray(limpio.etiquetas_cierre) ? limpio.etiquetas_cierre : [],
      perfil_encuesta: {
        nivel,
        completada: prog.porcentaje === 100 || limpio.perfil_encuesta?.completada === true,
        porcentaje: prog.porcentaje,
        bloques: prog.bloques,
        respuestas,
      },
      playbooks: Array.isArray(limpio.playbooks) ? limpio.playbooks : [],
    };
  }

  function guardarBorradorLocal(comercioId, borrador) {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const seguro = limpiarSecretosRecursivo(borrador);
      window.localStorage.setItem(DRAFT_PREFIX + comercioId, JSON.stringify(seguro));
    } catch (_) {
      // Ignorar cuota llena en modo privado
    }
  }

  function cargarBorradorLocal(comercioId) {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    try {
      const raw = window.localStorage.getItem(DRAFT_PREFIX + comercioId);
      if (!raw) return null;
      return limpiarSecretosRecursivo(JSON.parse(raw));
    } catch (_) {
      return null;
    }
  }

  return {
    BLOQUES,
    CAPACIDADES_BASE,
    CATALOGO_PREGUNTAS,
    obtenerPreguntas,
    calcularProgreso,
    migrarRapidoAProfesional,
    derivarVariablesDesdeRespuestas,
    limpiarSecretosRecursivo,
    exportarPerfilJson,
    importarPerfilJson,
    guardarBorradorLocal,
    cargarBorradorLocal,
  };
});
