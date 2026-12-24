// GEOKATU · Motor CMV-KATU Proactivo de Plataforma ($0 costo, 0 ms, 100% Offline) (SA-10)
// Reutiliza la filosofia de ranker local sin LLM para resolver 85-90% de preguntas al instante,
// guiando proactivamente al usuario a la siguiente accion logica segun su estado real.
// Cero CDN, cero select nativo, cero dialogos nativos, cero emojis UI.

export function normalizarTextoCmv(raw = '') {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@$\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export const BASE_CONOCIMIENTO_KATU = Object.freeze([
  Object.freeze({
    id: 'saludo',
    claves: ['hola', 'holi', 'buenas', 'buenos dias', 'buenas tardes', 'buenas noches', 'hey', 'ey', 'katu', 'catu', 'cato', 'quien eres', 'que haces', 'saludos'],
    pesoBase: 1,
    responder({ nombre, tieneProyectos, bpTitulo, porcentaje, siguienteTitulo, moduloPrincipal }) {
      if (!tieneProyectos) {
        return {
          intentId: 'saludo',
          respuesta: `Hola ${nombre}. Soy KATU, tu guia en GEOKATU. Aun no tienes un proyecto creado: elige en 10 segundos que quieres lanzar hoy (Agente WhatsApp, Tienda POS, Finanzas, Serie Animada o Finca) y te dejo todo armado.`,
          acciones: [
            { texto: 'Crear mi primer proyecto', accion: 'abrir_onboarding', primario: true },
            { texto: 'Ver precios y garantia', accion: 'preguntar', query: 'cuanto vale y garantia' },
          ],
        };
      }
      if (porcentaje < 100 && siguienteTitulo) {
        return {
          intentId: 'saludo',
          respuesta: `Hola ${nombre}. Vas en ${porcentaje}% de tu proyecto "${bpTitulo}". Tu siguiente paso es: ${siguienteTitulo}.`,
          acciones: [
            { texto: 'Continuar siguiente paso', accion: 'abrir_modulo', modulo: moduloPrincipal, primario: true },
            { texto: 'Abrir mis herramientas', accion: 'abrir_herramientas' },
          ],
        };
      }
      return {
        intentId: 'saludo',
        respuesta: `Hola ${nombre}. Tu espacio "${bpTitulo}" esta listo al 100%. Dime que quieres hacer hoy o toca un acceso rapido.`,
        acciones: [
          { texto: 'Abrir mis herramientas', accion: 'abrir_herramientas', primario: true },
          { texto: 'Crear otro proyecto', accion: 'abrir_onboarding' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'whatsapp',
    claves: ['whatsapp', 'wasap', 'guasap', 'bot', 'agente', 'responder', 'clientes', 'mensajes', 'cmv', 'automatizar', 'chat', 'pedido'],
    pesoBase: 2.2,
    responder({ tieneProyectos, blueprintId }) {
      const yaTiene = tieneProyectos && blueprintId === 'whatsapp';
      return {
        intentId: 'whatsapp',
        respuesta: 'El Agente WhatsApp 24/7 responde preguntas, precios y horarios en piloto automatico, y clasifica cierres (@Pedido, @Confirma, @Reagenda) sin mensualidades amarradas.',
        acciones: [
          yaTiene
            ? { texto: 'Abrir mi Agente WhatsApp', accion: 'abrir_modulo', modulo: 'whatsapp', primario: true }
            : { texto: 'Configurar Agente WhatsApp', accion: 'abrir_onboarding', blueprintId: 'whatsapp', primario: true },
          { texto: 'Ver precios ($180.000)', accion: 'preguntar', query: 'precio garantia' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'precios_garantia',
    claves: ['precio', 'precios', 'cuanto vale', 'costo', 'vale', 'pagar', 'pago', 'suscripcion', 'mensualidad', 'plan', 'garantia', 'devolucion', 'recarga', 'saldo', '180000', '50000'],
    pesoBase: 2.5,
    responder({ tieneProyectos }) {
      return {
        intentId: 'precios_garantia',
        respuesta: 'Modelo prepago transparente: Instalacion $180.000 COP con 3 meses de garantia real y devolucion en 60 dias calendario. Luego recargas solo cuando uses ($50.000 COP), sin mensualidades obligatorias.',
        acciones: [
          { texto: tieneProyectos ? 'Activar o recargar plan' : 'Empezar gratis ahora', accion: tieneProyectos ? 'abrir_pago' : 'abrir_onboarding', primario: true },
          { texto: 'Ver Billetera y Garantia', accion: 'abrir_modulo', modulo: 'tablas' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'pos_wms',
    claves: ['pos', 'caja', 'tienda', 'vender', 'ventas', 'catalogo', 'bodega', 'wms', 'inventario', 'stock', 'productos', 'sku', 'kardex'],
    pesoBase: 2.1,
    responder({ tieneProyectos, blueprintId }) {
      const yaTiene = tieneProyectos && blueprintId === 'pos_catalogo';
      return {
        intentId: 'pos_wms',
        respuesta: 'Con Ventas POS y Catalogo cobras rapido en caja, controlas bodega y piso en WMS con Kardex auditable y publicas tu catalogo virtual, incluso sin internet.',
        acciones: [
          yaTiene
            ? { texto: 'Abrir mis herramientas de tienda', accion: 'abrir_herramientas', primario: true }
            : { texto: 'Crear proyecto Tienda POS', accion: 'abrir_onboarding', blueprintId: 'pos_catalogo', primario: true },
          { texto: 'Abrir WMS Bodega', accion: 'abrir_modulo', modulo: 'wms' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'finanzas_renta',
    claves: ['finanzas', 'renta', 'declaracion', 'impuestos', 'contador', 'gastos', 'ingresos', 'facturas', 'dian', 'deducible', 'contabilidad'],
    pesoBase: 2.2,
    responder() {
      return {
        intentId: 'finanzas_renta',
        respuesta: 'Finanzas y Renta ordena tus ingresos, gastos deducibles y soportes en tablas limpias listas para exportar a CSV/JSON y entregar a tu contador (no sustituye asesoria tributaria profesional).',
        acciones: [
          { texto: 'Configurar Finanzas y Renta', accion: 'abrir_onboarding', blueprintId: 'finanzas', primario: true },
          { texto: 'Abrir Tablas', accion: 'abrir_modulo', modulo: 'tablas' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'animacion',
    claves: ['animacion', 'animada', 'serie', 'pyrorig', 'personajes', 'dibujo', 'video', 'redes', 'tiktok', 'youtube', 'guion', 'escena'],
    pesoBase: 2.2,
    responder() {
      return {
        intentId: 'animacion',
        respuesta: 'Con Series Animadas usas PYRORIG Studio para crear personajes 2D cut-out, guiones y escenas para redes sociales desde tu celular.',
        acciones: [
          { texto: 'Crear proyecto Serie Animada', accion: 'abrir_onboarding', blueprintId: 'animacion', primario: true },
          { texto: 'Abrir PYRORIG Studio', accion: 'abrir_modulo', modulo: 'pyrorig' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'finca',
    claves: ['finca', 'agro', 'campo', 'lote', 'lotes', 'topografia', 'cultivo', 'cafe', 'ganado', 'jornales', 'insumos', 'cosecha'],
    pesoBase: 2.2,
    responder() {
      return {
        intentId: 'finca',
        respuesta: 'Gestion de Finca funciona 100% sin senal en el campo: mide lotes en Topografia y lleva el control de jornales, insumos y cosechas.',
        acciones: [
          { texto: 'Crear proyecto Finca', accion: 'abrir_onboarding', blueprintId: 'finca', primario: true },
          { texto: 'Abrir Topografia', accion: 'abrir_modulo', modulo: 'topografia' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'geo_kyc',
    claves: ['geo', 'mapa', 'ubicacion', 'kyc', 'verificar', 'verificado', 'pereira', 'dosquebradas', 'territorio', 'comercios'],
    pesoBase: 2.1,
    responder() {
      return {
        intentId: 'geo_kyc',
        respuesta: 'GEO es el mapa territorial real de GEOKATU. Solo los usuarios y comercios verificados por KYC acceden al mapa completo para garantizar negocios reales sin intermediarios.',
        acciones: [
          { texto: 'Ir a GEO (Mapa)', accion: 'abrir_modulo', modulo: 'mapa', primario: true },
          { texto: 'Verificar mi cuenta (KYC)', accion: 'abrir_url', url: '/kyc' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'agentes_externos',
    claves: ['gemini', 'chatgpt', 'claude', 'deepseek', 'prompt', 'ia', 'inteligencia artificial', 'app a medida', 'programar', 'crear app'],
    pesoBase: 2.0,
    responder({ tieneProyectos }) {
      return {
        intentId: 'agentes_externos',
        respuesta: 'Puedes configurar tu proyecto usando tu agente IA favorito (Gemini, ChatGPT, Claude o DeepSeek): KATU te arma el prompt exacto con tus datos para copiar y pegar en 1 toque.',
        acciones: [
          tieneProyectos
            ? { texto: 'Abrir mi prompt para Agente IA', accion: 'abrir_prompt_agente', primario: true }
            : { texto: 'Crear proyecto con Agente IA', accion: 'abrir_onboarding', primario: true },
          { texto: 'Crear App a mi Medida', accion: 'abrir_onboarding', blueprintId: 'app_medida' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'offline',
    claves: ['offline', 'sin internet', 'internet', 'senal', 'avion', 'datos', 'sincronizar', 'nube', 'guardar'],
    pesoBase: 1.9,
    responder() {
      return {
        intentId: 'offline',
        respuesta: 'GEOKATU es 100% Offline-First: todo lo que guardes funciona sin internet en tu celular y se sincroniza automaticamente con la nube cuando vuelve la senal.',
        acciones: [
          { texto: 'Abrir mi cuenta y perfil', accion: 'abrir_perfil', primario: true },
          { texto: 'Abrir mis herramientas', accion: 'abrir_herramientas' },
        ],
      };
    },
  }),
  Object.freeze({
    id: 'ayuda_como_empezar',
    claves: ['ayuda', 'como funciona', 'empezar', 'inicio', 'no entiendo', 'perdido', 'crear', 'proyecto', 'herramientas', 'menu', 'perfil', 'configurar'],
    pesoBase: 1.6,
    responder({ tieneProyectos, bpTitulo }) {
      if (!tieneProyectos) {
        return {
          intentId: 'ayuda_como_empezar',
          respuesta: 'Es muy simple: 1) Elige tu objetivo en el asistente de 6 opciones, 2) Pon el nombre de tu negocio o idea, y 3) Te abrimos solo las herramientas que necesitas sin menus complicados.',
          acciones: [
            { texto: 'Empezar ahora (6 opciones)', accion: 'abrir_onboarding', primario: true },
            { texto: 'Ver Agente WhatsApp', accion: 'preguntar', query: 'como funciona whatsapp' },
          ],
        };
      }
      return {
        intentId: 'ayuda_como_empezar',
        respuesta: `En "${bpTitulo}" tienes todo en 2 lugares: abajo en "Herramientas" usas tus apps directo en pantalla completa, y arriba en tu icono de perfil configuras tu negocio, branding y cuenta.`,
        acciones: [
          { texto: 'Ir a mis Herramientas', accion: 'abrir_herramientas', primario: true },
          { texto: 'Abrir Mi Perfil / Negocio', accion: 'abrir_perfil' },
        ],
      };
    },
  }),
]);

/**
 * Motor CMV-KATU determinista ($0 costo, 0 ms).
 * Puntuacion por coincidencia exacta de frase + tokens normalizados.
 */
export function responderKatuCmv(consulta = '', contexto = {}) {
  const texto = normalizarTextoCmv(consulta);
  const tokens = texto ? texto.split(' ') : [];
  const ctx = {
    nombre: String(contexto.nombre || 'Creador').trim() || 'Creador',
    tieneProyectos: Boolean(contexto.tieneProyectos),
    blueprintId: String(contexto.blueprintId || ''),
    bpTitulo: String(contexto.bpTitulo || 'Tu proyecto'),
    porcentaje: Number(contexto.porcentaje || 0) || 0,
    siguienteTitulo: String(contexto.siguienteTitulo || ''),
    moduloPrincipal: String(contexto.moduloPrincipal || 'hub'),
  };

  if (!texto) {
    return BASE_CONOCIMIENTO_KATU[0].responder(ctx);
  }

  let mejor = null;
  let mejorScore = 0;

  for (const item of BASE_CONOCIMIENTO_KATU) {
    let score = 0;
    for (const kw of item.claves) {
      const kwNorm = normalizarTextoCmv(kw);
      if (!kwNorm) continue;
      if (texto === kwNorm) {
        score += 5 * item.pesoBase;
      } else if (kwNorm.includes(' ') && texto.includes(kwNorm)) {
        score += 4 * item.pesoBase;
      } else if (tokens.includes(kwNorm)) {
        score += 2.6 * item.pesoBase;
      } else if (kwNorm.length >= 4 && texto.includes(kwNorm)) {
        score += 1.4 * item.pesoBase;
      }
    }
    if (score > mejorScore) {
      mejorScore = score;
      mejor = item;
    }
  }

  if (mejor && mejorScore >= 1.4) {
    return {
      ...mejor.responder(ctx),
      score: Math.round(mejorScore * 10) / 10,
      fuente: 'cmv_local_0usd',
    };
  }

  if (!ctx.tieneProyectos) {
    return {
      intentId: 'fallback_sin_proyecto',
      score: 0,
      fuente: 'cmv_local_0usd',
      respuesta: `Aun no tienes un proyecto activo, ${ctx.nombre}. Si me dices si buscas Agente WhatsApp, Tienda POS, Finanzas, Serie Animada o Finca te guio al instante, o toca abajo para elegir visualmente.`,
      acciones: [
        { texto: 'Elegir que quiero crear', accion: 'abrir_onboarding', primario: true },
        { texto: 'Ver precios y garantia', accion: 'preguntar', query: 'precio garantia' },
      ],
    };
  }

  return {
    intentId: 'fallback_activo',
    score: 0,
    fuente: 'cmv_local_0usd',
    respuesta: `Puedo ayudarte con tu proyecto "${ctx.bpTitulo}", precios, Agente WhatsApp, POS/WMS, GEO o prompts para tu IA. Elige una opcion rapida o pregunta lo que necesites.`,
    acciones: [
      { texto: 'Abrir mis herramientas', accion: 'abrir_herramientas', primario: true },
      { texto: 'Abrir Mi Negocio / Perfil', accion: 'abrir_perfil' },
    ],
  };
}
