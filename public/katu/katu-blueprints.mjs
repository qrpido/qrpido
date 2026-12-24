// GEOKATU · Blueprints de Proyectos, Prompts para Agentes y Asistente KATU Determinista (SA-10)
// 100% puro, Offline-First, cero CDN, cero dialogos nativos, cero emojis UI.

import { POLITICA_COMERCIAL } from '../edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa10';

export const ONBOARDING_STORAGE_KEY = 'geokatu.katu.onboarding.v1';
export const MISIONES_TABLERO_KEY = 'geokatu.katu.misiones_tablero.v1';

export const AGENTES_EXTERNOS = Object.freeze([
  Object.freeze({
    id: 'gemini',
    nombre: 'Gemini',
    subtitulo: 'Google AI (app o web)',
    url: 'https://gemini.google.com/app',
  }),
  Object.freeze({
    id: 'chatgpt',
    nombre: 'ChatGPT',
    subtitulo: 'OpenAI (app o web)',
    url: 'https://chatgpt.com/',
  }),
  Object.freeze({
    id: 'claude',
    nombre: 'Claude',
    subtitulo: 'Anthropic (app o web)',
    url: 'https://claude.ai/new',
  }),
  Object.freeze({
    id: 'deepseek',
    nombre: 'DeepSeek',
    subtitulo: 'Chat DeepSeek (web)',
    url: 'https://chat.deepseek.com/',
  }),
]);

export const CIUDADES_RAPIDAS = Object.freeze([
  'Pereira',
  'Dosquebradas',
  'Armenia',
  'Manizales',
  'Bogota',
  'Medellin',
]);

export const BLUEPRINTS_PROYECTO = Object.freeze([
  Object.freeze({
    id: 'whatsapp',
    titulo: 'Agente WhatsApp 24/7',
    badge: 'Estrella',
    destacado: true,
    icono: 'whatsapp',
    gancho: 'Responde, cotiza y agenda clientes en piloto automatico',
    promesa: 'Tu propio agente entrenado para atender clientes en WhatsApp sin mensualidades amarradas.',
    beneficios: Object.freeze([
      'Responde preguntas frecuentes, precios y horarios 24/7.',
      'Clasifica cierres (@Pedido, @Confirma, @Reagenda) sin exponer PII.',
      'Incluye pruebas en vivo, respaldo JSON y billetera prepago transparente.',
    ]),
    precioResumen: 'Instalacion $180.000 COP (3 meses garantia · devolucion 60 dias) · Recargas $50.000 COP',
    perfilBase: 'comercio',
    modulos: Object.freeze(['hub', 'whatsapp', 'tablas', 'config', 'edt']),
    moduloPrueba: 'whatsapp',
    etiquetaPrueba: 'Probar mi Agente WhatsApp',
    nichoDefault: 'Tienda / Minimercado',
    opcionesChip: Object.freeze(['Tienda / Minimercado', 'Restaurante / Cafe', 'Clinica / Salud', 'Servicios / Taller']),
    labelProyecto: 'Nombre de tu negocio',
    placeholderProyecto: 'Ej. Clinica Sonrisa Pinares',
    labelDetalle: 'Que vendes o atiendes principalmente',
    placeholderDetalle: 'Ej. Citas odontologicas y limpiezas',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: Agente WhatsApp 24/7', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar cuenta y ADN del negocio', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Configurar respuestas (Agente IA o Manual)', modulo: 'whatsapp' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar simulador y flujo de WhatsApp', modulo: 'whatsapp' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar suscripcion e instalacion', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'pos_catalogo',
    titulo: 'Ventas POS y Catalogo',
    badge: 'Tienda',
    destacado: false,
    icono: 'pos',
    gancho: 'Cobra en caja, controla bodega WMS y vende por catalogo virtual',
    promesa: 'Unifica tu tienda fisica, tu inventario bodega/piso y tu vitrina digital aunque se caiga el internet.',
    beneficios: Object.freeze([
      'Caja POS rapida sincronizada con tu catalogo virtual.',
      'WMS movil con traslados Bodega <-> Piso y Kardex auditable.',
      'Funciona 100 % Offline-First desde tu telefono.',
    ]),
    precioResumen: 'Instalacion $180.000 COP (3 meses garantia · devolucion 60 dias) · Uso offline incluido',
    perfilBase: 'comercio',
    modulos: Object.freeze(['hub', 'pos', 'wms', 'catalogo', 'tablas', 'config', 'edt']),
    moduloPrueba: 'wms',
    etiquetaPrueba: 'Probar WMS y Caja POS',
    nichoDefault: 'Tienda / Minimercado',
    opcionesChip: Object.freeze(['Tienda / Minimercado', 'Ferreteria / Repuestos', 'Ropa / Calzado', 'Restaurante / Cafe']),
    labelProyecto: 'Nombre de tu tienda o local',
    placeholderProyecto: 'Ej. Ferreteria El Punto',
    labelDetalle: 'Producto estrella para empezar',
    placeholderDetalle: 'Ej. Cafe especial 500g',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: Ventas POS y Catalogo', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar tienda, sede y branding', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar catalogo base y bodega', modulo: 'wms' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar WMS, Kardex y Caja POS', modulo: 'pos' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan comercial de tienda', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'finanzas',
    titulo: 'Finanzas y Renta',
    badge: 'Control',
    destacado: false,
    icono: 'tablas',
    gancho: 'Ordena ingresos, gastos y reportes listos para tu contador',
    promesa: 'Centraliza tus movimientos y soportes para preparar tu declaracion de renta con tu contador sin perder facturas.',
    beneficios: Object.freeze([
      'Tablas listas de ingresos, gastos deducibles y flujo mensual.',
      'Exportacion limpia a CSV y respaldo JSON en 1 toque.',
      'Orden fiscal listo para entregar a tu contador (no sustituye asesoria tributaria).',
    ]),
    precioResumen: 'Acceso a Tablas y Control Financiero Offline · Activacion con plan KATU',
    perfilBase: 'servicios',
    modulos: Object.freeze(['hub', 'tablas', 'config', 'edt']),
    moduloPrueba: 'tablas',
    etiquetaPrueba: 'Probar Tablas Financieras',
    nichoDefault: 'Servicios / Taller',
    opcionesChip: Object.freeze(['Persona natural', 'Comerciante', 'Empresa SAS', 'Profesional independiente']),
    labelProyecto: 'Nombre del negocio o perfil fiscal',
    placeholderProyecto: 'Ej. Finanzas 2026 - Mi Negocio',
    labelDetalle: 'Meta principal este trimestre',
    placeholderDetalle: 'Ej. Separar gastos deducibles y caja',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: Finanzas y Renta', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Definir perfil financiero basico', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Cargar estructura de gastos e ingresos', modulo: 'tablas' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Registrar movimiento y probar exporte CSV', modulo: 'tablas' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan de respaldo nube KATU', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'animacion',
    titulo: 'Series Animadas',
    badge: 'PYRORIG',
    destacado: false,
    icono: 'pyrorig',
    gancho: 'Crea personajes, guiones y clips animados para redes sociales',
    promesa: 'Produce episodios cortos y personajes 2D cut-out desde el celular con PYRORIG Studio y tablero de produccion.',
    beneficios: Object.freeze([
      'Estudio 2D PYRORIG integrado para armar y animar personajes.',
      'Tablero de episodios, guiones y calendario de publicacion.',
      'Flujo asistido por agentes IA para acelerar libretos y escenas.',
    ]),
    precioResumen: 'Estudio creativo PYRORIG + Tablero de produccion KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'pyrorig', 'tablas', 'config', 'edt']),
    moduloPrueba: 'pyrorig',
    etiquetaPrueba: 'Abrir Estudio PYRORIG',
    nichoDefault: 'Serie animada',
    opcionesChip: Object.freeze(['Comedia cotidiana', 'Noticias / Satira', 'Historia seriada', 'Contenido de marca']),
    labelProyecto: 'Nombre de tu serie o canal',
    placeholderProyecto: 'Ej. Mi Serie Animada',
    labelDetalle: 'Personaje principal o tematica',
    placeholderDetalle: 'Ej. Comedia corta de 45 segundos',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: Series Animadas', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Definir identidad de tu serie', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar guia de episodios y personajes', modulo: 'edt' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar lienzo y escena en PYRORIG', modulo: 'pyrorig' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan de produccion KATU', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'finca',
    titulo: 'Gestion de Finca',
    badge: 'Agro',
    destacado: false,
    icono: 'topografia',
    gancho: 'Mide lotes, controla jornales, insumos y cosechas sin senal',
    promesa: 'Lleva el control total de tu predio en el campo sin depender de internet y sincroniza al volver a zona con senal.',
    beneficios: Object.freeze([
      'Topografia y registro de lotes y cultivos.',
      'Tablas de jornales, insumos, costos y cosecha 100 % offline.',
      'Mapa territorial GEO para predios y comercios verificados.',
    ]),
    precioResumen: 'Operacion agro 100 % offline + Respaldo nube KATU',
    perfilBase: 'finca',
    modulos: Object.freeze(['hub', 'topografia', 'tablas', 'config', 'edt']),
    moduloPrueba: 'topografia',
    etiquetaPrueba: 'Probar Topografia y Lotes',
    nichoDefault: 'Finca / Agro',
    opcionesChip: Object.freeze(['Cafe', 'Platano / Aguacate', 'Ganaderia', 'Cultivos mixtos']),
    labelProyecto: 'Nombre de tu finca o predio',
    placeholderProyecto: 'Ej. Finca La Esperanza',
    labelDetalle: 'Actividad o lote principal',
    placeholderDetalle: 'Ej. Lote Norte - 4 hectareas',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: Gestion de Finca', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar datos de la finca', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar tablas de lotes e insumos', modulo: 'tablas' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar modulo de Topografia y Lotes', modulo: 'topografia' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan de respaldo nube KATU', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'app_medida',
    titulo: 'App a tu Medida',
    badge: 'Agentes',
    destacado: false,
    icono: 'edt',
    gancho: 'Disena y construye tu propia app guiado por agentes IA',
    promesa: 'Convierte tu idea en tickets claros, trabaja con agentes IA externos y controla entregas desde el telefono.',
    beneficios: Object.freeze([
      'Tablero de tickets con % de avance, dependencias y entregas.',
      'Prompts estructurados listos para Gemini, ChatGPT o Claude.',
      'Boveda local y respaldo seguro sin depender de un PC.',
    ]),
    precioResumen: 'Espacio de proyectos con agentes IA + Tablero KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'edt', 'tablas', 'config']),
    moduloPrueba: 'edt',
    etiquetaPrueba: 'Probar Tablero de Tickets',
    nichoDefault: 'Aplicacion web / movil',
    opcionesChip: Object.freeze(['App para mi negocio', 'Herramienta interna', 'Producto SaaS', 'Automatizacion']),
    labelProyecto: 'Nombre de tu aplicacion o idea',
    placeholderProyecto: 'Ej. Gestor de Pedidos Express',
    labelDetalle: 'Que problema resuelve tu app',
    placeholderDetalle: 'Ej. Controlar pedidos diarios desde el celular',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir objetivo: App a tu Medida', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Definir alcance y usuarios', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Generar plan inicial con agente IA', modulo: 'edt' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Revisar tablero y % de avance', modulo: 'edt' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan KATU', modulo: 'tablas' }),
    ]),
  }),
]);

export function obtenerBlueprint(id) {
  return BLUEPRINTS_PROYECTO.find((b) => b.id === id) || BLUEPRINTS_PROYECTO[0];
}

export function crearEstadoOnboarding(raw = {}) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const bpId = BLUEPRINTS_PROYECTO.some((b) => b.id === d.blueprintId) ? d.blueprintId : '';
  const misionesMap = {};
  if (d.misiones && typeof d.misiones === 'object') {
    for (const [k, v] of Object.entries(d.misiones)) {
      misionesMap[k] = Boolean(v);
    }
  }
  return {
    version: 1,
    blueprintId: bpId,
    paso: String(d.paso || 'elegir'),
    modoConfig: d.modoConfig === 'agente' || d.modoConfig === 'manual' ? d.modoConfig : '',
    agenteExternoId: AGENTES_EXTERNOS.some((a) => a.id === d.agenteExternoId) ? d.agenteExternoId : 'gemini',
    usuarioNombre: String(d.usuarioNombre || '').trim().slice(0, 60),
    usuarioCiudad: String(d.usuarioCiudad || 'Pereira').trim().slice(0, 48) || 'Pereira',
    proyectoNombre: String(d.proyectoNombre || '').trim().slice(0, 80),
    proyectoCategoria: String(d.proyectoCategoria || '').trim().slice(0, 60),
    proyectoDetalle: String(d.proyectoDetalle || '').trim().slice(0, 140),
    proyectoWhatsapp: String(d.proyectoWhatsapp || '').replace(/\D+/g, '').slice(0, 15),
    misiones: misionesMap,
    esperandoAuth: Boolean(d.esperandoAuth),
    pagado: Boolean(d.pagado),
    completado: Boolean(d.completado),
    omitido: Boolean(d.omitido),
    actualizadoEnMs: Number(d.actualizadoEnMs || Date.now()) || Date.now(),
  };
}

export function obtenerClaveOnboarding(uid = '') {
  const limpio = String(uid || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 64);
  return limpio ? `${ONBOARDING_STORAGE_KEY}.${limpio}` : `${ONBOARDING_STORAGE_KEY}.anon`;
}

export function cargarEstadoOnboarding(storage = globalThis.localStorage, uid = '') {
  const clave = obtenerClaveOnboarding(uid);
  try {
    const raw = storage?.getItem(clave);
    if (raw) return crearEstadoOnboarding(JSON.parse(raw));
    if (!uid) {
      const legacy = storage?.getItem(ONBOARDING_STORAGE_KEY);
      if (legacy) return crearEstadoOnboarding(JSON.parse(legacy));
    }
  } catch {
    // Fallback
  }
  return crearEstadoOnboarding({});
}

export function guardarEstadoOnboarding(estado, storage = globalThis.localStorage, uid = '') {
  const clean = crearEstadoOnboarding({ ...estado, actualizadoEnMs: Date.now() });
  const clave = obtenerClaveOnboarding(uid);
  try {
    storage?.setItem(clave, JSON.stringify(clean));
  } catch {
    // Ignorar cuota llena
  }
  return clean;
}

export function marcarMisionOnboarding(estado, misionId) {
  const st = crearEstadoOnboarding(estado);
  st.misiones = { ...st.misiones, [String(misionId)]: true };
  return st;
}

export function calcularProgresoOnboarding(estado) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const total = bp.misionesBase.length;
  const lista = bp.misionesBase.map((m) => ({
    ...m,
    completada: Boolean(st.misiones[m.id]),
  }));
  const completadas = lista.filter((m) => m.completada).length;
  const porcentaje = total > 0 ? Math.round((completadas / total) * 100) : 0;
  const siguiente = lista.find((m) => !m.completada) || null;
  return {
    total,
    completadas,
    porcentaje,
    lista,
    siguiente,
    todoListo: completadas >= total,
  };
}

/**
 * Construye un prompt personalizado y determinista para que el usuario lo copie y lleve a su agente IA favorito.
 */
export function construirPromptParaAgenteExterno(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const agente = AGENTES_EXTERNOS.find((a) => a.id === st.agenteExternoId) || AGENTES_EXTERNOS[0];
  const nombreU = st.usuarioNombre || 'Emprendedor';
  const ciudad = st.usuarioCiudad || 'Pereira';
  const proyecto = st.proyectoNombre || bp.titulo;
  const cat = st.proyectoCategoria || bp.nichoDefault;
  const detalle = st.proyectoDetalle || bp.gancho;

  const instruccionesPorRuta = {
    whatsapp: [
      '1. Redacta un banco de 12 preguntas frecuentes y respuestas cortas (maximo 3 lineas cada una) con tono cercano para WhatsApp.',
      '2. Incluye saludo inicial, horario, direccion/domicilio, lista de 5 productos o servicios con precio estimado y mensaje de cierre con etiqueta @Pedido o @Confirma.',
      '3. Devuelvelo tambien en un bloque JSON simple compatible con GEOKATU WhatsApp CMV.',
    ],
    pos_catalogo: [
      '1. Propone una lista inicial de 10 productos (SKU, nombre, categoria, precio COP sugerido, stock minimo) listos para cargar al WMS y Caja POS.',
      '2. Redacta una descripcion corta de vitrina virtual para el catalogo.',
    ],
    finanzas: [
      '1. Disena una estructura clara de categorias de ingresos y gastos deducibles adecuada para preparar informacion ordenada para mi contador y declaracion de renta.',
      '2. Dame una lista de 8 gastos fijos y variables tipicos a controlar cada mes en formato tabla.',
    ],
    animacion: [
      '1. Propone la biblia corta de la serie (premisa, tono y 3 personajes principales con 5 expresiones clave cada uno para 2D cut-out).',
      '2. Escribe el guion piloto de 45 segundos dividido en 4 escenas listas para montar en PYRORIG.',
    ],
    finca: [
      '1. Estructura un plan de control operativo por lotes, labores semanales, jornales e insumos para llevar sin internet en GEOKATU.',
      '2. Incluye una tabla inicial de costos estimados y alertas de mantenimiento.',
    ],
    app_medida: [
      '1. Divide la idea de la aplicacion en 4 modulos concretos y 8 tickets pequenos con criterios de aceptacion verificables.',
      '2. Prioriza un MVP funcional en una sola semana.',
    ],
  };

  const bloque = (instruccionesPorRuta[bp.id] || instruccionesPorRuta.app_medida).join('\n');
  return [
    `Hola ${agente.nombre}, estoy configurando mi proyecto en GEOKATU (${bp.titulo}).`,
    `Soy ${nombreU} desde ${ciudad}.`,
    `Proyecto: ${proyecto}`,
    `Categoria: ${cat}`,
    `Enfoque principal: ${detalle}`,
    st.proyectoWhatsapp ? `WhatsApp de contacto: ${st.proyectoWhatsapp}` : '',
    '',
    'Por favor ayudame con lo siguiente de forma directa y lista para pegar en KATU:',
    bloque,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Crea la tabla plantilla inicial especifica para rutas como Finanzas o Animacion.
 */
export function construirTablaInicialPorBlueprint(blueprintId) {
  if (blueprintId === 'finanzas') {
    return {
      id: 'tbl_finanzas_renta',
      nombre: 'Ingresos y gastos (soporte contador)',
      columnas: [
        { id: 'concepto', titulo: 'Concepto / Factura', tipo: 'texto' },
        { id: 'tipo', titulo: 'Ingreso / Deducible', tipo: 'texto' },
        { id: 'valor', titulo: 'Monto (COP)', tipo: 'numero' },
        { id: 'soporte', titulo: 'Soporte', tipo: 'texto' },
      ],
      filas: [
        { id: 'f1', concepto: 'Ventas del mes', tipo: 'Ingreso', valor: 0, soporte: 'Por cargar' },
        { id: 'f2', concepto: 'Arriendo / Servicios', tipo: 'Gasto deducible', valor: 0, soporte: 'Factura' },
      ],
    };
  }
  if (blueprintId === 'animacion') {
    return {
      id: 'tbl_episodios_serie',
      nombre: 'Episodios y escenas PYRORIG',
      columnas: [
        { id: 'episodio', titulo: 'Episodio', tipo: 'texto' },
        { id: 'personajes', titulo: 'Personajes', tipo: 'texto' },
        { id: 'valor', titulo: 'Duracion (seg)', tipo: 'numero' },
        { id: 'estado', titulo: 'Estado', tipo: 'texto' },
      ],
      filas: [
        { id: 'e1', episodio: 'Ep. 01 · Piloto', personajes: 'Protagonista', valor: 45, estado: 'Guion' },
      ],
    };
  }
  return null;
}

/**
 * Siembra las misiones estructuradas en almacenamiento local del tablero para reflejar % de avance real.
 */
export function sincronizarMisionesEnTableroLocal(estado, storage = globalThis.localStorage) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const prog = calcularProgresoOnboarding(st);
  const registro = {
    version: 1,
    blueprintId: bp.id,
    proyectoNombre: st.proyectoNombre || bp.titulo,
    porcentaje: prog.porcentaje,
    completadas: prog.completadas,
    total: prog.total,
    tickets: prog.lista.map((m, i) => ({
      id: `M-${String(i + 1).padStart(2, '0')}`,
      misionId: m.id,
      titulo: m.titulo,
      modulo: m.modulo,
      estado: m.completada ? 'hecho' : 'pendiente',
    })),
    actualizadoEnMs: Date.now(),
  };
  try {
    storage?.setItem(MISIONES_TABLERO_KEY, JSON.stringify(registro));
  } catch {
    // Ignorar cuota llena
  }
  return registro;
}

/**
 * Asistente KATU Determinista ($0 costo, 0 ms, 100% offline).
 * Analiza estado real del usuario y entrega 2 acciones exactas sin depender de LLM externo.
 */
export function generarGuiaKatuDeterminista({
  onboarding = {},
  contextoNegocio = null,
  totalSkusWms = 0,
} = {}) {
  const st = crearEstadoOnboarding(onboarding);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const prog = calcularProgresoOnboarding(st);
  const nombre = st.usuarioNombre || contextoNegocio?.nombre || 'Creador';

  if (!prog.todoListo && prog.siguiente) {
    return {
      saludo: `Hola ${nombre}, soy KATU`,
      porcentaje: prog.porcentaje,
      mensaje: `Llevas ${prog.porcentaje}% de tu inicio en ${bp.titulo}. Siguiente paso: ${prog.siguiente.titulo}.`,
      accionesRapidas: [
        {
          texto: prog.siguiente.id === 'activar_plan' ? 'Activar plan ($180.000)' : 'Completar paso ahora',
          modulo: prog.siguiente.modulo || bp.moduloPrueba,
          accion: prog.siguiente.id === 'activar_plan' ? 'abrir_pago' : 'abrir_modulo',
        },
        {
          texto: 'Ver prompt para mi agente',
          modulo: 'config',
          accion: 'abrir_agente_externo',
        },
      ],
    };
  }

  // Usuario con inicio al 100%: guia determinista segun su ruta
  const guiaPostPago = {
    whatsapp: {
      mensaje: `Tu Agente WhatsApp de ${st.proyectoNombre || bp.titulo} esta listo. Revisa tus logros del mes o ajusta respuestas rapidas.`,
      accionesRapidas: [
        { texto: 'Abrir Agente WhatsApp', modulo: 'whatsapp', accion: 'abrir_modulo' },
        { texto: 'Ver logros y billetera', modulo: 'tablas', accion: 'abrir_modulo' },
      ],
    },
    pos_catalogo: {
      mensaje:
        totalSkusWms <= 1
          ? 'Tu tienda esta activa. Carga tus primeros productos en WMS para vender desde Caja POS y Catalogo.'
          : `Tienes ${totalSkusWms} SKUs activos en WMS. Abre Caja POS para facturar o revisa tu Catalogo virtual.`,
      accionesRapidas: [
        { texto: 'Abrir WMS Bodega', modulo: 'wms', accion: 'abrir_modulo' },
        { texto: 'Abrir Caja POS', modulo: 'pos', accion: 'abrir_modulo' },
      ],
    },
    finanzas: {
      mensaje: 'Tu espacio financiero esta listo. Registra tus movimientos de hoy o exporta el CSV ordenado para tu contador.',
      accionesRapidas: [
        { texto: 'Abrir Tablas Financieras', modulo: 'tablas', accion: 'abrir_modulo' },
        { texto: 'Ajustar perfil negocio', modulo: 'config', accion: 'abrir_modulo' },
      ],
    },
    animacion: {
      mensaje: `Tu estudio para ${st.proyectoNombre || 'tu serie'} esta listo. Abre PYRORIG o revisa tus episodios en el tablero.`,
      accionesRapidas: [
        { texto: 'Abrir PYRORIG Studio', modulo: 'pyrorig', accion: 'abrir_modulo' },
        { texto: 'Ver tablero de episodios', modulo: 'edt', accion: 'abrir_modulo' },
      ],
    },
    finca: {
      mensaje: `Tu finca ${st.proyectoNombre || ''} opera 100 % offline. Mide un lote en Topografia o registra jornales e insumos.`,
      accionesRapidas: [
        { texto: 'Abrir Topografia', modulo: 'topografia', accion: 'abrir_modulo' },
        { texto: 'Registrar insumos y lotes', modulo: 'tablas', accion: 'abrir_modulo' },
      ],
    },
    app_medida: {
      mensaje: `Tu proyecto ${st.proyectoNombre || ''} tiene el tablero listo. Avanza tus tickets o copia el prompt actualizado para tu agente IA.`,
      accionesRapidas: [
        { texto: 'Abrir Tablero EDT', modulo: 'edt', accion: 'abrir_modulo' },
        { texto: 'Prompt para mi agente', modulo: 'config', accion: 'abrir_agente_externo' },
      ],
    },
  };

  const elegida = guiaPostPago[bp.id] || guiaPostPago.whatsapp;
  return {
    saludo: `Hola ${nombre}, tu espacio esta al 100%`,
    porcentaje: 100,
    mensaje: elegida.mensaje,
    accionesRapidas: elegida.accionesRapidas,
    politica: POLITICA_COMERCIAL,
  };
}
