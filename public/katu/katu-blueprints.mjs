// GEOKATU · Blueprints de Proyectos, Encuesta Tactil 3 Tarjetas, Revision Tinder y Gemelo Digital (SA-12)
// 100% puro, Offline-First, cero CDN, cero dialogos nativos, cero emojis UI.

import { POLITICA_COMERCIAL } from '../edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa12';

export const ONBOARDING_STORAGE_KEY = 'geokatu.katu.onboarding.v1';
export const MANUAL_AGENTE_URL = '/edt/MANUAL_AGENTE.md';
export const MISIONES_TABLERO_KEY = 'geokatu.katu.misiones_tablero.v1';

export const AGENTES_EXTERNOS = Object.freeze([
  Object.freeze({ id: 'gemini', nombre: 'Gemini', subtitulo: 'Google AI', url: 'https://gemini.google.com/app' }),
  Object.freeze({ id: 'chatgpt', nombre: 'ChatGPT', subtitulo: 'OpenAI', url: 'https://chatgpt.com/' }),
  Object.freeze({ id: 'claude', nombre: 'Claude', subtitulo: 'Anthropic', url: 'https://claude.ai/new' }),
  Object.freeze({ id: 'deepseek', nombre: 'DeepSeek', subtitulo: 'DeepSeek', url: 'https://chat.deepseek.com/' }),
]);

export const DIAS_SEMANA_WA = Object.freeze([
  Object.freeze({ id: 'L', nombre: 'Lunes' }),
  Object.freeze({ id: 'M', nombre: 'Martes' }),
  Object.freeze({ id: 'X', nombre: 'Miercoles' }),
  Object.freeze({ id: 'J', nombre: 'Jueves' }),
  Object.freeze({ id: 'V', nombre: 'Viernes' }),
  Object.freeze({ id: 'S', nombre: 'Sabado' }),
  Object.freeze({ id: 'D', nombre: 'Domingo' }),
]);

export const MEDIOS_PAGO_WA = Object.freeze([
  'Efectivo',
  'Nequi',
  'Daviplata',
  'Transferencia',
  'Tarjeta',
  'Contra entrega',
]);

export const MODALIDADES_ATENCION_WA = Object.freeze([
  'Domicilio',
  'Recoger en tienda',
  'Presencial',
  'Virtual',
]);

export const TONOS_VOZ_WA = Object.freeze([
  Object.freeze({ id: 'cercano', titulo: 'Cercano' }),
  Object.freeze({ id: 'formal', titulo: 'Formal' }),
  Object.freeze({ id: 'directo', titulo: 'Directo' }),
]);

export const BLUEPRINTS_PROYECTO = Object.freeze([
  Object.freeze({
    id: 'whatsapp',
    titulo: 'Agente WhatsApp 24/7',
    badge: 'Estrella',
    destacado: true,
    icono: 'whatsapp',
    pngSlot: '/katu/assets/bp-whatsapp.png',
    gancho: 'Atiende clientes, responde dudas y toma pedidos solo',
    promesa: 'Disena tu asistente automatico de WhatsApp con datos ordenados de tu negocio y pruebalo chateando antes de pagar.',
    beneficios: Object.freeze([
      'Configuracion tactil en 3 tarjetas: negocio, horario/pagos y catalogo.',
      'Sube PDF, capturas, audios o enlace web de tu catalogo (sin reescribir 30 productos).',
      'Aprueba cada respuesta en contexto y prueba tu gemelo digital con /reiniciar.',
    ]),
    precioResumen: 'Instalacion $180.000 COP (3 meses garantia · devolucion 60 dias) · Recargas $50.000 COP',
    perfilBase: 'comercio',
    modulos: Object.freeze(['hub', 'whatsapp', 'tablas', 'config', 'edt']),
    moduloPrueba: 'whatsapp',
    etiquetaPrueba: 'Probar mi Agente WhatsApp',
    nichoDefault: 'Comercio',
    opcionesChip: Object.freeze(['Comercio', 'Restaurante', 'Salud', 'Mascotas', 'Servicios', 'Otra']),
    labelProyecto: 'Nombre de tu negocio',
    placeholderProyecto: 'Ej. Guarderia Huellas Felices',
    labelDetalle: 'Que vendes o atiendes',
    placeholderDetalle: 'Ej. Guarderia canina y bano a domicilio',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Agente WhatsApp 24/7', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Negocio, WhatsApp y ubicacion exacta', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Horario, pagos y catalogo cargado', modulo: 'whatsapp' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Aprobar respuestas (100%) y probar gemelo', modulo: 'whatsapp' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar suscripcion y conectar Meta', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'pos_catalogo',
    titulo: 'Ventas y Tienda',
    badge: 'Tienda',
    destacado: false,
    icono: 'pos',
    pngSlot: '/katu/assets/bp-tienda.png',
    gancho: 'Cobra en caja, controla bodega y vende con catalogo',
    promesa: 'Lleva tu caja diaria, tu bodega y tu vitrina virtual desde el celular aunque se caiga el internet.',
    beneficios: Object.freeze([
      'Caja rapida conectada a tu catalogo virtual.',
      'Control de bodega y piso de venta con historial claro.',
      'Opera 100 % sin internet y sincroniza al volver la senal.',
    ]),
    precioResumen: 'Instalacion $180.000 COP (3 meses garantia · devolucion 60 dias) · Uso offline incluido',
    perfilBase: 'comercio',
    modulos: Object.freeze(['hub', 'pos', 'wms', 'catalogo', 'tablas', 'config', 'edt']),
    moduloPrueba: 'wms',
    etiquetaPrueba: 'Abrir mi Bodega y Caja',
    nichoDefault: 'Comercio',
    opcionesChip: Object.freeze(['Minimercado', 'Ferreteria', 'Ropa', 'Restaurante', 'Otra']),
    labelProyecto: 'Nombre de tu tienda o local',
    placeholderProyecto: 'Ej. Ferreteria El Punto',
    labelDetalle: 'Producto principal',
    placeholderDetalle: 'Ej. Cafe especial 500g',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Ventas y Tienda', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar tienda, direccion y branding', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar catalogo base y bodega', modulo: 'wms' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar Bodega y Caja POS', modulo: 'pos' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan comercial de tienda', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'finanzas',
    titulo: 'Finanzas y Renta',
    badge: 'Control',
    destacado: false,
    icono: 'tablas',
    pngSlot: '/katu/assets/bp-finanzas.png',
    gancho: 'Ordena ingresos, gastos y reportes para tu contador',
    promesa: 'Centraliza tus movimientos y soportes para preparar tu declaracion de renta con tu contador sin perder facturas.',
    beneficios: Object.freeze([
      'Tablas listas de ingresos, gastos deducibles y flujo mensual.',
      'Exportacion limpia a CSV y respaldo JSON en 1 toque.',
      'Orden fiscal listo para entregar a tu contador (no sustituye asesoria tributaria).',
    ]),
    precioResumen: 'Control financiero offline + Respaldo nube KATU',
    perfilBase: 'servicios',
    modulos: Object.freeze(['hub', 'tablas', 'config', 'edt']),
    moduloPrueba: 'tablas',
    etiquetaPrueba: 'Abrir mis Tablas Financieras',
    nichoDefault: 'Persona natural',
    opcionesChip: Object.freeze(['Persona natural', 'Comerciante', 'Empresa SAS', 'Independiente', 'Otra']),
    labelProyecto: 'Nombre del perfil fiscal',
    placeholderProyecto: 'Ej. Finanzas 2026 - Mi Negocio',
    labelDetalle: 'Meta principal este trimestre',
    placeholderDetalle: 'Ej. Separar gastos deducibles y caja',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Finanzas y Renta', modulo: 'hub' }),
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
    pngSlot: '/katu/assets/bp-animacion.png',
    gancho: 'Crea personajes, guiones y videos cortos para redes',
    promesa: 'Produce episodios cortos y personajes 2D desde tu celular con PYRORIG Studio conectado a EDT.',
    beneficios: Object.freeze([
      'Estudio 2D PYRORIG conectado a tickets visuales e inspeccion EDT.',
      'Tablero de episodios, guiones y buzon de assets en Drive.',
      'Listo para coordinar guiones y escenas con tus agentes.',
    ]),
    precioResumen: 'Estudio creativo PYRORIG + Tablero EDT KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'pyrorig', 'tablas', 'config', 'edt']),
    moduloPrueba: 'pyrorig',
    etiquetaPrueba: 'Abrir Estudio PYRORIG',
    nichoDefault: 'Comedia',
    opcionesChip: Object.freeze(['Comedia', 'Satira', 'Historia seriada', 'Marca', 'Otra']),
    labelProyecto: 'Nombre de tu serie o canal',
    placeholderProyecto: 'Ej. Mi Serie Animada',
    labelDetalle: 'Personaje o tematica',
    placeholderDetalle: 'Ej. Comedia corta de 45 segundos',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Series Animadas', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Definir identidad de tu serie', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar guia de episodios y personajes', modulo: 'edt' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar lienzo y escena en PYRORIG', modulo: 'pyrorig' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan de produccion KATU', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'finca',
    titulo: 'Control de Finca',
    badge: 'Agro',
    destacado: false,
    icono: 'topografia',
    pngSlot: '/katu/assets/bp-finca.png',
    gancho: 'Mide lotes, jornales, insumos y cosechas sin senal',
    promesa: 'Lleva el control completo de tu predio en el campo sin internet y sincroniza al volver a zona con senal.',
    beneficios: Object.freeze([
      'Topografia y registro de lotes y cultivos.',
      'Tablas de jornales, insumos, costos y cosecha 100 % offline.',
      'Mapa territorial GEO para predios y comercios verificados.',
    ]),
    precioResumen: 'Operacion agro 100 % offline + Respaldo nube KATU',
    perfilBase: 'finca',
    modulos: Object.freeze(['hub', 'topografia', 'tablas', 'config', 'edt']),
    moduloPrueba: 'topografia',
    etiquetaPrueba: 'Abrir Topografia y Lotes',
    nichoDefault: 'Cafe',
    opcionesChip: Object.freeze(['Cafe', 'Platano / Aguacate', 'Ganaderia', 'Cultivos mixtos', 'Otra']),
    labelProyecto: 'Nombre de tu finca o predio',
    placeholderProyecto: 'Ej. Finca La Esperanza',
    labelDetalle: 'Actividad o lote principal',
    placeholderDetalle: 'Ej. Lote Norte - 4 hectareas',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Control de Finca', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar datos de la finca', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Preparar tablas de lotes e insumos', modulo: 'tablas' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Probar modulo de Topografia y Lotes', modulo: 'topografia' }),
      Object.freeze({ id: 'activar_plan', titulo: 'Activar plan de respaldo nube KATU', modulo: 'tablas' }),
    ]),
  }),
  Object.freeze({
    id: 'app_medida',
    titulo: 'App a tu Medida',
    badge: 'Tus Agentes',
    destacado: false,
    icono: 'edt',
    pngSlot: '/katu/assets/bp-app.png',
    gancho: 'Construye tu propia app paso a paso con tus agentes',
    promesa: 'Convierte tu idea en tareas claras, coordina tus agentes IA externos y prueba avances desde el telefono.',
    beneficios: Object.freeze([
      'Tablero de tareas con % de avance, dependencias y entregas.',
      'Instrucciones claras listas para Gemini, ChatGPT o Claude.',
      'Vista movil y PC dedicada con inspector visual de HTML.',
    ]),
    precioResumen: 'Espacio para organizar proyectos con tus agentes + Tablero KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'edt', 'tablas', 'config']),
    moduloPrueba: 'edt',
    etiquetaPrueba: 'Abrir Tablero de Tareas',
    nichoDefault: 'App para mi negocio',
    opcionesChip: Object.freeze(['App negocio', 'Herramienta interna', 'Producto SaaS', 'Automatizacion', 'Otra']),
    labelProyecto: 'Nombre de tu aplicacion o idea',
    placeholderProyecto: 'Ej. Gestor de Pedidos Express',
    labelDetalle: 'Que problema resuelve tu app',
    placeholderDetalle: 'Ej. Controlar pedidos diarios desde el celular',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: App a tu Medida', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Definir alcance y usuarios', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Organizar plan inicial con tu agente IA', modulo: 'edt' }),
      Object.freeze({ id: 'prueba_producto', titulo: 'Revisar tablero y vista previa', modulo: 'edt' }),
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
  const waEncRaw = d.waEncuesta && typeof d.waEncuesta === 'object' ? d.waEncuesta : {};
  const diasValid = new Set(DIAS_SEMANA_WA.map((x) => x.id));
  const dias = Array.isArray(waEncRaw.dias)
    ? waEncRaw.dias.filter((x) => diasValid.has(x))
    : ['L', 'M', 'X', 'J', 'V', 'S'];
  const mediosPago = Array.isArray(waEncRaw.mediosPago)
    ? waEncRaw.mediosPago.filter((x) => MEDIOS_PAGO_WA.includes(x))
    : typeof waEncRaw.mediosPago === 'string' && waEncRaw.mediosPago.trim()
      ? [waEncRaw.mediosPago.trim()]
      : ['Efectivo', 'Nequi'];
  const modalidades = Array.isArray(waEncRaw.modalidades)
    ? waEncRaw.modalidades.filter((x) => MODALIDADES_ATENCION_WA.includes(x))
    : ['Domicilio', 'Recoger en tienda'];

  const waEncuesta = {
    tipoAtencion: waEncRaw.tipoAtencion === 'citas_soporte' ? 'citas_soporte' : 'comercio_ventas',
    dias,
    horaAbre: /^\d{2}:\d{2}$/.test(String(waEncRaw.horaAbre || '')) ? String(waEncRaw.horaAbre) : '08:00',
    horaCierra: /^\d{2}:\d{2}$/.test(String(waEncRaw.horaCierra || '')) ? String(waEncRaw.horaCierra) : '19:00',
    horario24h: Boolean(waEncRaw.horario24h),
    mediosPago,
    modalidades,
    tonoVoz: TONOS_VOZ_WA.some((t) => t.id === waEncRaw.tonoVoz) ? waEncRaw.tonoVoz : 'cercano',
    fuenteTab: ['archivo', 'enlace', 'pegar'].includes(waEncRaw.fuenteTab) ? waEncRaw.fuenteTab : 'archivo',
    catalogoUrl: String(waEncRaw.catalogoUrl || '').trim().slice(0, 260),
    catalogoServicios: String(waEncRaw.catalogoServicios || '').trim().slice(0, 1200),
  };

  const waArchivos = Array.isArray(d.waArchivos)
    ? d.waArchivos.slice(0, 12).map((a) => ({
        id: String(a?.id || 'f_' + Math.random().toString(36).slice(2, 7)),
        nombre: String(a?.nombre || 'archivo').slice(0, 80),
        tipo: ['pdf', 'imagen', 'audio'].includes(a?.tipo) ? a.tipo : 'pdf',
        tamanoKb: Math.max(1, Number(a?.tamanoKb || 1) || 1),
      }))
    : [];
  const waRespuestas = Array.isArray(d.waRespuestas)
    ? d.waRespuestas.slice(0, 24).map((r, i) => ({
        id: String(r?.id || 'resp_' + (i + 1)),
        contexto: String(r?.contexto || 'Atencion').slice(0, 48),
        preguntaCliente: String(r?.preguntaCliente || '').slice(0, 220),
        respuestaAgente: String(r?.respuestaAgente || '').slice(0, 600),
        estado: ['aprobada', 'descartada', 'pendiente'].includes(r?.estado) ? r.estado : 'pendiente',
      }))
    : [];
  const waSimulacion = Array.isArray(d.waSimulacion)
    ? d.waSimulacion.slice(-24).map((m) => ({
        rol: m?.rol === 'cliente' ? 'cliente' : 'agente',
        texto: String(m?.texto || '').slice(0, 600),
      }))
    : [];

  return {
    version: 3,
    blueprintId: bpId,
    paso: String(d.paso || 'elegir'),
    pasoMaximoIdx: Math.max(0, Number(d.pasoMaximoIdx || 0) || 0),
    haUsadoAgente: d.haUsadoAgente === 'si' || d.haUsadoAgente === 'no' ? d.haUsadoAgente : '',
    usaAgenteHoy: d.usaAgenteHoy === 'si' || d.usaAgenteHoy === 'no' ? d.usaAgenteHoy : '',
    modoConfig: d.modoConfig === 'agente' || d.modoConfig === 'manual' ? d.modoConfig : '',
    agenteExternoId: AGENTES_EXTERNOS.some((a) => a.id === d.agenteExternoId) ? d.agenteExternoId : 'gemini',
    usuarioNombre: String(d.usuarioNombre || '').trim().slice(0, 60),
    usuarioCiudad: String(d.usuarioCiudad || '').trim().slice(0, 120),
    proyectoNombre: String(d.proyectoNombre || '').trim().slice(0, 80),
    proyectoDireccion: String(d.proyectoDireccion || '').trim().slice(0, 160),
    proyectoCategoria: String(d.proyectoCategoria || '').trim().slice(0, 80),
    proyectoCategoriaOtra: Boolean(d.proyectoCategoriaOtra),
    proyectoDetalle: String(d.proyectoDetalle || '').trim().slice(0, 180),
    proyectoWhatsapp: String(d.proyectoWhatsapp || '').replace(/\D+/g, '').slice(0, 15),
    waEncuesta,
    waArchivos,
    waRespuestas,
    waRevisionIdx: Math.max(0, Number(d.waRevisionIdx || 0) || 0),
    waSimulacion,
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
 * Valida URL de catalogo web (rechaza redes sociales como Instagram, Facebook, TikTok, X).
 */
export function validarUrlCatalogoWeb(rawUrl = '') {
  const s = String(rawUrl || '').trim();
  if (!s) return { ok: false, error: 'Escribe el enlace de tu catalogo o pagina web.' };
  const conProto = /^https?:\/\//i.test(s) ? s : 'https://' + s;
  try {
    const u = new URL(conProto);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!host.includes('.')) return { ok: false, error: 'El enlace no parece una direccion web valida.' };
    const sociales = ['instagram.com', 'facebook.com', 'fb.com', 'm.facebook.com', 'tiktok.com', 'twitter.com', 'x.com', 'threads.net'];
    if (sociales.some((dom) => host === dom || host.endsWith('.' + dom))) {
      return { ok: false, error: 'No uses enlaces de redes sociales. Sube un enlace a tu catalogo web o adjunta capturas/PDF.' };
    }
    return { ok: true, url: u.href, error: '' };
  } catch {
    return { ok: false, error: 'Formato de enlace invalido. Ej: https://mitienda.com/catalogo' };
  }
}

/**
 * Detecta texto basura sin sentido (ej. "jj 60 lll", "jxjdx", "ffff").
 */
export function esTextoRealMinimo(texto = '', minPalabras = 2, minChars = 10) {
  const limpio = String(texto || '').trim();
  if (limpio.length < minChars) return false;
  const palabras = limpio.split(/\s+/).filter((w) => /[a-zA-Z0-9áéíóúÁÉÍÓÚñÑ]{2,}/.test(w));
  if (palabras.length < minPalabras) return false;
  // Rechazar si la mayoria son letras sin vocales (teclazo aleatorio como "jxjdx")
  const conVocal = palabras.filter((w) => /[aeiouáéíóú0-9]/i.test(w));
  return conVocal.length >= Math.max(1, Math.ceil(palabras.length * 0.6));
}

/**
 * Validacion estricta por tarjeta (SA-12):
 * - Tarjeta 1 (wa_negocio): nombre, direccion exacta, actividad y WhatsApp obligatorio.
 * - Tarjeta 2 (wa_reglas): al menos 1 dia, horario valido, al menos 1 medio de pago y 1 modalidad.
 * - Tarjeta 3 (wa_catalogo): al menos 1 fuente real (archivo, enlace web valido no-social, o lista pegada real).
 */
export function validarPasoOnboarding(paso, estado = {}) {
  const st = crearEstadoOnboarding(estado);
  if (paso === 'wa_negocio' || paso === 'datos_proyecto') {
    if (st.proyectoNombre.length < 2) return { ok: false, error: 'Escribe el nombre de tu negocio o proyecto.' };
    if (st.blueprintId === 'whatsapp' && st.proyectoDireccion.length < 5) {
      return { ok: false, error: 'La direccion exacta del negocio es obligatoria (puedes usar el boton GPS).' };
    }
    if (st.proyectoCategoria.length < 2 || st.proyectoCategoria.toLowerCase() === 'otra') {
      return { ok: false, error: 'Elige o escribe a que se dedica tu negocio.' };
    }
    if ((st.blueprintId === 'whatsapp' || st.blueprintId === 'pos_catalogo') && st.proyectoWhatsapp.length < 10) {
      return { ok: false, error: 'El WhatsApp del negocio es obligatorio (incluye indicativo, ej. 573001234567).' };
    }
    return { ok: true, error: '' };
  }
  if (paso === 'wa_reglas') {
    if (!st.waEncuesta.dias.length) return { ok: false, error: 'Selecciona al menos un dia de atencion.' };
    if (!st.waEncuesta.mediosPago.length) return { ok: false, error: 'Selecciona al menos un medio de pago.' };
    if (!st.waEncuesta.modalidades.length) return { ok: false, error: 'Selecciona al menos una modalidad de entrega o atencion.' };
    return { ok: true, error: '' };
  }
  if (paso === 'wa_catalogo') {
    const tieneArchivos = st.waArchivos.length > 0;
    const urlCheck = st.waEncuesta.catalogoUrl ? validarUrlCatalogoWeb(st.waEncuesta.catalogoUrl) : { ok: false };
    const tieneLista = esTextoRealMinimo(st.waEncuesta.catalogoServicios, 2, 12);
    if (st.waEncuesta.catalogoUrl && !urlCheck.ok) {
      return { ok: false, error: urlCheck.error };
    }
    if (!tieneArchivos && !urlCheck.ok && !tieneLista) {
      return { ok: false, error: 'Entrega tu catalogo por al menos una via: sube un archivo, pega tu enlace web o pega tu lista.' };
    }
    return { ok: true, error: '' };
  }
  if (paso === 'wa_revision') {
    const res = calcularProgresoRevisionWa(st.waRespuestas);
    if (!res.completa) {
      return { ok: false, error: `Te faltan ${res.pendientes} respuestas por aprobar o descartar para llegar al 100%.` };
    }
    return { ok: true, error: '' };
  }
  return { ok: true, error: '' };
}

export function clasificarArchivoEntrenamiento(file = {}) {
  const nombre = String(file.name || 'archivo').trim();
  const mime = String(file.type || '').toLowerCase();
  const ext = nombre.split('.').pop()?.toLowerCase() || '';
  const kb = Math.max(1, Math.round(Number(file.size || 1024) / 1024));
  // Validar audio primero (Chrome Android graba voz en audio/webm)
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'opus', 'aac', 'amr', '3gp'].includes(ext)) {
    return { valido: true, tipo: 'audio', nombre, tamanoKb: kb };
  }
  if (mime.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return { valido: false, error: 'No se admiten videos. Sube solo PDFs, imagenes, audios, TXT o paquetes ZIP.' };
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return { valido: true, tipo: 'pdf', nombre, tamanoKb: kb };
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return { valido: true, tipo: 'imagen', nombre, tamanoKb: kb };
  }
  if (mime.includes('zip') || ext === 'zip') {
    return { valido: true, tipo: 'zip', nombre, tamanoKb: kb };
  }
  if (mime.startsWith('text/') || ['txt', 'csv', 'md'].includes(ext)) {
    return { valido: true, tipo: 'texto', nombre, tamanoKb: kb };
  }
  return { valido: false, error: `Formato no soportado (${nombre}). Usa PDF, imagen, audio, TXT o ZIP.` };
}

export function construirPayloadEstructuradoCmv(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const enc = st.waEncuesta;
  const diasTexto = enc.dias
    .map((id) => DIAS_SEMANA_WA.find((d) => d.id === id)?.nombre || id)
    .join(', ');
  const horarioTexto = enc.horario24h
    ? 'Atencion 24 horas'
    : `${diasTexto} de ${enc.horaAbre} a ${enc.horaCierra}`;

  return {
    identidad: {
      nombre_negocio: st.proyectoNombre,
      actividad: st.proyectoCategoria,
      tipo_atencion: enc.tipoAtencion,
      whatsapp: st.proyectoWhatsapp,
      tono: enc.tonoVoz,
    },
    ubicacion: {
      direccion_exacta: st.proyectoDireccion,
    },
    horario: {
      dias: enc.dias,
      abre: enc.horaAbre,
      cierra: enc.horaCierra,
      horario_24h: enc.horario24h,
      resumen: horarioTexto,
    },
    pagos: [...enc.mediosPago],
    modalidad: [...enc.modalidades],
    catalogo_fuente: {
      archivos: st.waArchivos,
      enlace_web: enc.catalogoUrl,
      lista_texto: enc.catalogoServicios,
    },
  };
}

export function generarBancoRespuestasDesdeEncuesta(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const data = construirPayloadEstructuradoCmv(st);
  const neg = data.identidad.nombre_negocio || 'Mi Negocio';
  const act = data.identidad.actividad || 'Atencion al cliente';
  const dirRaw = String(data.ubicacion.direccion_exacta || 'nuestra sede').trim();
  const dir = dirRaw.replace(/(\(-?\d+\.\d+,\s*-?\d+\.\d+\))$/i, (m) => /Ubicacion GPS:/i.test(dirRaw) ? '' : m).trim();
  const esCitas = data.identidad.tipo_atencion === 'citas_soporte';
  const pagosTxt = data.pagos.join(', ') || 'efectivo y transferencia';
  const modTxt = data.modalidad.join(', ') || 'atencion directa';

  const saludo =
    data.identidad.tono === 'formal'
      ? `Cordial saludo. Bienvenido a ${neg} (${act}).`
      : data.identidad.tono === 'directo'
        ? `Hola. Te habla el asistente de ${neg}.`
        : `Hola, que gusto saludarte. Soy el asistente de ${neg}.`;

  const enlaceLimpio = (() => {
    const raw = String(data.catalogo_fuente.enlace_web || '').trim();
    if (!raw) return '';
    try {
      const u = new URL(/^https?:\/\//i.test(raw) ? raw : 'https://' + raw);
      for (const k of Array.from(u.searchParams.keys())) {
        if (/^(utm_|gad_|gclid|fbclid|gbraid|wbraid|srsltid)/i.test(k)) u.searchParams.delete(k);
      }
      return u.toString();
    } catch { return raw; }
  })();
  let detalleCatalogo = String(data.catalogo_fuente.lista_texto || '')
    .replace(/Carrito\s*0[\s\S]{0,120}?Iniciar\s*Sesi[oó]n/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!detalleCatalogo && enlaceLimpio) {
    detalleCatalogo = `Puedes ver nuestro catalogo actualizado aqui: ${enlaceLimpio}`;
  } else if (!detalleCatalogo && data.catalogo_fuente.archivos.length) {
    detalleCatalogo = `Tenemos listo nuestro catalogo cargado (${data.catalogo_fuente.archivos.length} archivo(s) de referencia) para cotizarte al instante.`;
  } else if (!detalleCatalogo) {
    detalleCatalogo = `Atendemos ${act} con opciones a tu medida.`;
  }

  return [
    {
      id: 'wa_pb_1',
      contexto: 'Bienvenida',
      preguntaCliente: 'Hola, buenas tardes. Que ofrecen?',
      respuestaAgente: `${saludo} Nos dedicamos a ${act}. Trabajamos por ${modTxt}. Como te puedo ayudar hoy?`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_2',
      contexto: 'Catalogo y Precios',
      preguntaCliente: 'Me puedes dar precios y opciones disponibles?',
      respuestaAgente: `Claro. En ${neg}: ${detalleCatalogo.slice(0, 260)} Cual opcion te interesa?`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_3',
      contexto: 'Ubicacion y Horario',
      preguntaCliente: 'Donde estan ubicados y en que horario atienden?',
      respuestaAgente: `Estamos ubicados en ${dir}. Nuestro horario es: ${data.horario.resumen}.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_4',
      contexto: 'Medios de Pago',
      preguntaCliente: 'Como puedo pagar?',
      respuestaAgente: `Aceptamos ${pagosTxt}. Te comparto los datos apenas confirmes tu ${esCitas ? 'cita' : 'pedido'}.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_5',
      contexto: 'Entregas / Modalidad',
      preguntaCliente: esCitas ? 'La atencion es presencial o virtual?' : 'Hacen domicilios o se recoge en tienda?',
      respuestaAgente: `En ${neg} manejamos: ${modTxt}. Indicanos cual prefieres y coordinamos de una vez.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_6',
      contexto: esCitas ? 'Cierre @Confirma' : 'Cierre @Pedido',
      preguntaCliente: esCitas ? 'Listo, quiero agendar una cita' : 'Listo, quiero hacer un pedido',
      respuestaAgente: esCitas
        ? `Perfecto. Indicanos tu nombre y la hora que prefieres dentro de nuestro horario (${data.horario.resumen}) para confirmar tu cita. @Confirma`
        : `Excelente. Indicanos que deseas llevar, tu direccion si es domicilio y tu medio de pago (${pagosTxt}) para tomar tu pedido. @Pedido`,
      estado: 'pendiente',
    },
  ];
}

export function calcularProgresoRevisionWa(respuestas = []) {
  const list = Array.isArray(respuestas) ? respuestas : [];
  const total = list.length;
  const revisadas = list.filter((r) => r.estado === 'aprobada' || r.estado === 'descartada').length;
  const aprobadas = list.filter((r) => r.estado === 'aprobada').length;
  const pendientes = Math.max(0, total - revisadas);
  const porcentaje = total > 0 ? Math.round((revisadas / total) * 100) : 0;
  return { total, revisadas, aprobadas, pendientes, porcentaje, completa: total > 0 && pendientes === 0 };
}

export function simularRespuestaGemeloDigital(mensaje = '', estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const q = String(mensaje || '').trim();
  const norm = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (norm === '/reiniciar' || norm === 'reiniciar') {
    return {
      reiniciado: true,
      respuesta: `Conversacion reiniciada. Prueba otro tipo de cliente con el agente de ${st.proyectoNombre || 'tu negocio'}.`,
    };
  }

  const aprobadas = st.waRespuestas.filter((r) => r.estado === 'aprobada');
  const pool = aprobadas.length ? aprobadas : st.waRespuestas;

  const reglas = [
    { rx: /precio|cuanto|vale|costo|catalogo|menu|servicio|venden|ofrecen/, ctx: 'Catalogo' },
    { rx: /hora|abierto|ubicad|direccion|donde/, ctx: 'Ubicacion' },
    { rx: /domicilio|envio|entrega|recoger|presencial|virtual/, ctx: 'Modalidad' },
    { rx: /pago|nequi|daviplata|tarjeta|efectivo|transferencia|cuenta/, ctx: 'Pago' },
    { rx: /pedir|comprar|quiero|agendar|cita|reservar|orden|listo|confirmo/, ctx: 'Cierre' },
    { rx: /hola|buenas|buenos dias|buenas tardes|saludos/, ctx: 'Bienvenida' },
  ];

  for (const r of reglas) {
    if (r.rx.test(norm)) {
      const hit = pool.find((p) => p.contexto.toLowerCase().includes(r.ctx.toLowerCase()));
      if (hit) return { reiniciado: false, respuesta: hit.respuestaAgente, contexto: hit.contexto };
    }
  }

  const fallback = pool[0]?.respuestaAgente || `Hola, soy el asistente de ${st.proyectoNombre || 'tu negocio'}. Como te puedo ayudar?`;
  return { reiniciado: false, respuesta: fallback, contexto: 'General' };
}

export function construirPromptParaAgenteExterno(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const agente = AGENTES_EXTERNOS.find((a) => a.id === st.agenteExternoId) || AGENTES_EXTERNOS[0];
  const proyecto = st.proyectoNombre || bp.titulo;
  const act = st.proyectoCategoria || bp.nichoDefault;
  const dir = st.proyectoDireccion || st.usuarioCiudad || 'Sin especificar';

  const bloquePorRuta = {
    whatsapp: [
      'Genera un JSON valido para GEOKATU WhatsApp CMV con "variables_negocio" y 12 "playbooks" ({ contexto, ejemplo_cliente, respuesta_agente }, cierre con @Pedido o @Confirma).',
    ],
    pos_catalogo: [
      'Genera un CSV y JSON con 12 productos iniciales (sku, nombre, categoria, precio, stock_minimo) para cargar en GEOKATU WMS y Caja POS.',
    ],
    finanzas: [
      'Disena categorias de ingresos y gastos deducibles en CSV para entregar ordenado a mi contador (no sustituye asesoria tributaria).',
    ],
    animacion: [
      'Entrega la biblia corta de la serie (3 personajes, 5 expresiones para 2D cut-out) y guion piloto de 45s en 4 escenas para PYRORIG.',
    ],
    finca: [
      'Propone un plan operativo por lotes, labores semanales, jornales e insumos para tablas offline de GEOKATU.',
    ],
    app_medida: [
      'Divide esta idea en 4 modulos y 8 tareas verificables en formato JSON para importar en el tablero EDT de GEOKATU.',
    ],
  };

  return [
    '[OBLIGATORIO ANTES DE EMPEZAR]: Lee y cumple las reglas de https://www.geokatu.com/edt/MANUAL_AGENTE.md (concurrencia sin pisarse, Buzon Drive, Inspector Visual y cero CDN/emojis/dialogos nativos).',
    `Hola ${agente.nombre}, estructuremos mi proyecto en GEOKATU (${bp.titulo}).`,
    `Negocio / Proyecto: ${proyecto}`,
    `Actividad: ${act}`,
    `Ubicacion: ${dir}`,
    st.proyectoWhatsapp ? `WhatsApp: ${st.proyectoWhatsapp}` : '',
    '',
    ...(bloquePorRuta[bp.id] || bloquePorRuta.app_medida),
  ]
    .filter(Boolean)
    .join('\n');
}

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

export function sincronizarMisionesEnTableroLocal(estado, storage = globalThis.localStorage) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const prog = calcularProgresoOnboarding(st);
  const registro = {
    version: 3,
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
      mensaje: `Llevas ${prog.porcentaje}% en ${bp.titulo}. Siguiente paso: ${prog.siguiente.titulo}.`,
      accionesRapidas: [
        {
          texto: prog.siguiente.id === 'activar_plan' ? 'Activar plan ($180.000)' : 'Completar paso ahora',
          modulo: prog.siguiente.modulo || bp.moduloPrueba,
          accion: prog.siguiente.id === 'activar_plan' ? 'abrir_pago' : 'abrir_modulo',
        },
        {
          texto: 'Usar mi agente IA',
          modulo: 'config',
          accion: 'abrir_agente_externo',
        },
      ],
    };
  }

  const guiaPostPago = {
    whatsapp: {
      mensaje: `Tu Agente WhatsApp de ${st.proyectoNombre || bp.titulo} esta listo. Revisa tu actividad o ajusta respuestas en 1 toque.`,
      accionesRapidas: [
        { texto: 'Abrir Agente WhatsApp', modulo: 'whatsapp', accion: 'abrir_modulo' },
        { texto: 'Ver billetera y garantia', modulo: 'tablas', accion: 'abrir_modulo' },
      ],
    },
    pos_catalogo: {
      mensaje:
        totalSkusWms <= 1
          ? 'Tu tienda esta activa. Carga tus primeros productos en Bodega WMS para vender desde Caja POS y Catalogo.'
          : `Tienes ${totalSkusWms} SKUs activos en WMS. Abre Caja POS para cobrar o revisa tu Catalogo virtual.`,
      accionesRapidas: [
        { texto: 'Abrir Bodega WMS', modulo: 'wms', accion: 'abrir_modulo' },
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
      mensaje: `Tu proyecto ${st.proyectoNombre || ''} tiene el tablero listo. Avanza tus tareas o coordina con tu agente IA.`,
      accionesRapidas: [
        { texto: 'Abrir Tablero', modulo: 'edt', accion: 'abrir_modulo' },
        { texto: 'Instruccion para mi agente', modulo: 'config', accion: 'abrir_agente_externo' },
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
