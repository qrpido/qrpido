// GEOKATU · Blueprints de Proyectos, Encuesta Profunda WhatsApp, Revisión Tinder y Gemelo Digital (SA-11)
// 100% puro, Offline-First, cero CDN, cero dialogos nativos, cero emojis UI.

import { POLITICA_COMERCIAL } from '../edt/v-edt-vivo-1/superapp-billetera.mjs?v=sa11';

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

export const CIUDADES_SUGERIDAS = Object.freeze([
  'Pereira, Colombia',
  'Bogota, Colombia',
  'Medellin, Colombia',
  'Ciudad de Mexico, Mexico',
  'Madrid, Espana',
  'Buenos Aires, Argentina',
]);

export const TONOS_VOZ_WA = Object.freeze([
  Object.freeze({ id: 'cercano', titulo: 'Cercano y amable' }),
  Object.freeze({ id: 'formal', titulo: 'Profesional y formal' }),
  Object.freeze({ id: 'directo', titulo: 'Rapido y directo' }),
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
    promesa: 'Disena tu asistente automatico de WhatsApp con los datos reales de tu negocio y pruebalo chateando antes de pagar.',
    beneficios: Object.freeze([
      'Encuesta guiada y carga de tu catalogo, PDFs, capturas o audios.',
      'Revisas y apruebas cada respuesta en contexto antes de encenderlo.',
      'Pruebas tu gemelo digital conversando como un cliente real.',
    ]),
    precioResumen: 'Instalacion $180.000 COP (3 meses garantia · devolucion 60 dias) · Recargas $50.000 COP',
    perfilBase: 'comercio',
    modulos: Object.freeze(['hub', 'whatsapp', 'tablas', 'config', 'edt']),
    moduloPrueba: 'whatsapp',
    etiquetaPrueba: 'Probar mi Agente WhatsApp',
    nichoDefault: 'Tienda / Comercio',
    opcionesChip: Object.freeze(['Tienda / Comercio', 'Restaurante / Cafe', 'Clinica / Salud', 'Servicios / Taller', 'Mascotas / Guarderia', 'Educacion / Cuidado']),
    labelProyecto: 'Nombre de tu negocio',
    placeholderProyecto: 'Ej. Guarderia Huellas Felices',
    labelDetalle: 'Que vendes o atiendes principalmente',
    placeholderDetalle: 'Ej. Guarderia canina por dias y bano a domicilio',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Agente WhatsApp 24/7', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Datos basicos y WhatsApp del negocio', modulo: 'config' }),
      Object.freeze({ id: 'entorno_listo', titulo: 'Encuesta especifica y material del negocio', modulo: 'whatsapp' }),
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
    nichoDefault: 'Tienda / Comercio',
    opcionesChip: Object.freeze(['Tienda / Minimercado', 'Ferreteria / Repuestos', 'Ropa / Calzado', 'Restaurante / Cafe']),
    labelProyecto: 'Nombre de tu tienda o local',
    placeholderProyecto: 'Ej. Ferreteria El Punto',
    labelDetalle: 'Producto principal para empezar',
    placeholderDetalle: 'Ej. Cafe especial 500g',
    misionesBase: Object.freeze([
      Object.freeze({ id: 'elegir_ruta', titulo: 'Elegir proyecto: Ventas y Tienda', modulo: 'hub' }),
      Object.freeze({ id: 'cuenta_perfil', titulo: 'Registrar tienda, sede y branding', modulo: 'config' }),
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
    opcionesChip: Object.freeze(['Persona natural', 'Comerciante', 'Empresa SAS', 'Profesional independiente']),
    labelProyecto: 'Nombre del negocio o perfil fiscal',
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
    promesa: 'Produce episodios cortos y personajes 2D desde tu celular con PYRORIG Studio y tablero de capitulos.',
    beneficios: Object.freeze([
      'Estudio 2D PYRORIG integrado para armar y animar personajes.',
      'Tablero de episodios, guiones y calendario de publicacion.',
      'Listo para coordinar guiones y escenas con tus agentes.',
    ]),
    precioResumen: 'Estudio creativo PYRORIG + Tablero KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'pyrorig', 'tablas', 'config', 'edt']),
    moduloPrueba: 'pyrorig',
    etiquetaPrueba: 'Abrir Estudio PYRORIG',
    nichoDefault: 'Comedia cotidiana',
    opcionesChip: Object.freeze(['Comedia cotidiana', 'Noticias / Satira', 'Historia seriada', 'Contenido de marca']),
    labelProyecto: 'Nombre de tu serie o canal',
    placeholderProyecto: 'Ej. Mi Serie Animada',
    labelDetalle: 'Personaje principal o tematica',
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
    opcionesChip: Object.freeze(['Cafe', 'Platano / Aguacate', 'Ganaderia', 'Cultivos mixtos']),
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
      'Vista movil y PC dedicada a los modulos de tu aplicacion.',
    ]),
    precioResumen: 'Espacio para organizar proyectos con tus agentes + Tablero KATU',
    perfilBase: 'personal',
    modulos: Object.freeze(['hub', 'edt', 'tablas', 'config']),
    moduloPrueba: 'edt',
    etiquetaPrueba: 'Abrir Tablero de Tareas',
    nichoDefault: 'App para mi negocio',
    opcionesChip: Object.freeze(['App para mi negocio', 'Herramienta interna', 'Producto SaaS', 'Automatizacion']),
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
  const waEncuesta = {
    tipoAtencion: waEncRaw.tipoAtencion === 'citas_soporte' ? 'citas_soporte' : 'comercio_ventas',
    catalogoServicios: String(waEncRaw.catalogoServicios || '').trim().slice(0, 500),
    horariosEntregas: String(waEncRaw.horariosEntregas || '').trim().slice(0, 300),
    mediosPago: String(waEncRaw.mediosPago || '').trim().slice(0, 220),
    reglasGarantia: String(waEncRaw.reglasGarantia || '').trim().slice(0, 320),
    preguntasClientes: String(waEncRaw.preguntasClientes || '').trim().slice(0, 500),
    tonoVoz: TONOS_VOZ_WA.some((t) => t.id === waEncRaw.tonoVoz) ? waEncRaw.tonoVoz : 'cercano',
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
    version: 2,
    blueprintId: bpId,
    paso: String(d.paso || 'elegir'),
    pasoMaximoIdx: Math.max(0, Number(d.pasoMaximoIdx || 0) || 0),
    haUsadoAgente: d.haUsadoAgente === 'si' || d.haUsadoAgente === 'no' ? d.haUsadoAgente : '',
    usaAgenteHoy: d.usaAgenteHoy === 'si' || d.usaAgenteHoy === 'no' ? d.usaAgenteHoy : '',
    modoConfig: d.modoConfig === 'agente' || d.modoConfig === 'manual' ? d.modoConfig : '',
    agenteExternoId: AGENTES_EXTERNOS.some((a) => a.id === d.agenteExternoId) ? d.agenteExternoId : 'gemini',
    usuarioNombre: String(d.usuarioNombre || '').trim().slice(0, 60),
    usuarioCiudad: String(d.usuarioCiudad || '').trim().slice(0, 80),
    proyectoNombre: String(d.proyectoNombre || '').trim().slice(0, 80),
    proyectoCategoria: String(d.proyectoCategoria || '').trim().slice(0, 80),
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
 * Validacion estricta por paso: impide avanzar sin datos reales.
 */
export function validarPasoOnboarding(paso, estado = {}) {
  const st = crearEstadoOnboarding(estado);
  if (paso === 'datos_personales') {
    if (st.usuarioNombre.length < 2) return { ok: false, error: 'Escribe tu nombre completo o como prefieres que te llamemos.' };
    if (st.usuarioCiudad.length < 2) return { ok: false, error: 'Escribe tu ciudad y pais (cualquier lugar del mundo).' };
    return { ok: true, error: '' };
  }
  if (paso === 'datos_proyecto') {
    if (st.proyectoNombre.length < 2) return { ok: false, error: 'Escribe el nombre de tu negocio o proyecto.' };
    if (st.proyectoCategoria.length < 2) return { ok: false, error: 'Indica a que se dedica tu negocio o actividad.' };
    if (st.proyectoDetalle.length < 4) return { ok: false, error: 'Describe brevemente que vendes o atiendes.' };
    if ((st.blueprintId === 'whatsapp' || st.blueprintId === 'pos_catalogo') && st.proyectoWhatsapp.length < 10) {
      return { ok: false, error: 'El numero de WhatsApp del negocio es obligatorio (incluye indicativo, ej. 573001234567).' };
    }
    return { ok: true, error: '' };
  }
  if (paso === 'wa_encuesta_1') {
    if (st.waEncuesta.catalogoServicios.length < 8) {
      return { ok: false, error: 'Cuéntanos al menos 2 productos o servicios con sus precios aproximados.' };
    }
    return { ok: true, error: '' };
  }
  if (paso === 'wa_encuesta_2') {
    if (st.waEncuesta.horariosEntregas.length < 5) return { ok: false, error: 'Indica tu horario de atencion y si haces entregas o citas.' };
    if (st.waEncuesta.mediosPago.length < 3) return { ok: false, error: 'Indica que medios de pago aceptas (ej. Nequi, tarjeta, efectivo).' };
    return { ok: true, error: '' };
  }
  if (paso === 'wa_encuesta_3') {
    if (st.waEncuesta.preguntasClientes.length < 6) {
      return { ok: false, error: 'Escribe al menos 2 preguntas que te hacen todos los dias tus clientes.' };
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

/**
 * Valida archivos subidos para entrenar al agente: permite PDF, imagenes/capturas y audios; rechaza videos.
 */
export function clasificarArchivoEntrenamiento(file = {}) {
  const nombre = String(file.name || 'archivo').trim();
  const mime = String(file.type || '').toLowerCase();
  const ext = nombre.split('.').pop()?.toLowerCase() || '';
  if (mime.startsWith('video/') || ['mp4', 'mov', 'avi', 'mkv', 'webm'].includes(ext)) {
    return { valido: false, error: 'No se admiten videos. Sube solo PDFs, capturas de pantalla o audios.' };
  }
  if (mime === 'application/pdf' || ext === 'pdf') {
    return { valido: true, tipo: 'pdf', nombre, tamanoKb: Math.max(1, Math.round(Number(file.size || 1024) / 1024)) };
  }
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
    return { valido: true, tipo: 'imagen', nombre, tamanoKb: Math.max(1, Math.round(Number(file.size || 1024) / 1024)) };
  }
  if (mime.startsWith('audio/') || ['mp3', 'wav', 'm4a', 'ogg', 'opus', 'aac'].includes(ext)) {
    return { valido: true, tipo: 'audio', nombre, tamanoKb: Math.max(1, Math.round(Number(file.size || 1024) / 1024)) };
  }
  return { valido: false, error: `Formato no soportado (${nombre}). Usa PDF, imagen o audio.` };
}

/**
 * Construye el banco contextualizado de respuestas automaticas a partir de la encuesta y material real.
 */
export function generarBancoRespuestasDesdeEncuesta(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const neg = st.proyectoNombre || 'Mi Negocio';
  const act = st.proyectoCategoria || 'Atencion al cliente';
  const ciudad = st.usuarioCiudad || 'tu ciudad';
  const enc = st.waEncuesta;
  const esCitas = enc.tipoAtencion === 'citas_soporte';
  const saludo =
    enc.tonoVoz === 'formal'
      ? `Cordial saludo. Bienvenido a ${neg} (${act}).`
      : enc.tonoVoz === 'directo'
        ? `Hola. Te habla el asistente de ${neg}.`
        : `Hola, que gusto saludarte. Soy el asistente de ${neg}.`;
  const notaArchivos =
    st.waArchivos.length > 0
      ? ` (Basado en tus ${st.waArchivos.length} archivos de referencia cargados).`
      : '';

  return [
    {
      id: 'wa_pb_1',
      contexto: 'Bienvenida',
      preguntaCliente: 'Hola, buenas tardes. Que ofrecen?',
      respuestaAgente: `${saludo} Nos especializamos en ${act}: ${st.proyectoDetalle || enc.catalogoServicios}. Como te puedo ayudar hoy?`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_2',
      contexto: 'Precios y Catalogo',
      preguntaCliente: 'Me puedes dar precios y opciones disponibles?',
      respuestaAgente: `Claro. Estas son nuestras opciones principales en ${neg}: ${enc.catalogoServicios || st.proyectoDetalle}.${notaArchivos} Cual te interesa?`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_3',
      contexto: 'Horarios y Ubicacion',
      preguntaCliente: 'A que hora atienden y donde estan ubicados?',
      respuestaAgente: `Estamos en ${ciudad}. Nuestro horario y entregas/citas: ${enc.horariosEntregas || 'Lunes a sabado en horario comercial'}.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_4',
      contexto: 'Medios de Pago',
      preguntaCliente: 'Como puedo pagar?',
      respuestaAgente: `Aceptamos: ${enc.mediosPago || 'transferencia, Nequi y efectivo'}. Te envio los datos apenas confirmes tu ${esCitas ? 'cita' : 'pedido'}.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_5',
      contexto: 'Preguntas Frecuentes',
      preguntaCliente: (enc.preguntasClientes || 'Tienen disponibilidad hoy?').split(/[?\n]/)[0].trim().slice(0, 140) + '?',
      respuestaAgente: `Con gusto te confirmo: en ${neg} manejamos ${enc.reglasGarantia || 'atencion verificada y respaldo directo'}. Escribeme si quieres reservar ahora.`,
      estado: 'pendiente',
    },
    {
      id: 'wa_pb_6',
      contexto: esCitas ? 'Cierre @Confirma' : 'Cierre @Pedido',
      preguntaCliente: esCitas ? 'Listo, quiero agendar una cita para manana' : 'Listo, quiero pedir uno por favor',
      respuestaAgente: esCitas
        ? `Perfecto. Indícame tu nombre y la hora que prefieres dentro de nuestro horario (${enc.horariosEntregas || 'horario habitual'}) para dejar tu cita agendada. @Confirma`
        : `Excelente. Indícame tu direccion en ${ciudad} y tu medio de pago (${enc.mediosPago || 'transferencia o efectivo'}) para despachar tu orden. @Pedido`,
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

/**
 * Simulador del Gemelo Digital de WhatsApp (soporta /reiniciar para probar distintos clientes).
 */
export function simularRespuestaGemeloDigital(mensaje = '', estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const q = String(mensaje || '').trim();
  const norm = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  if (norm === '/reiniciar' || norm === 'reiniciar') {
    return {
      reiniciado: true,
      respuesta: `Conversacion reiniciada. Ahora puedes probar otro cliente con el agente de ${st.proyectoNombre || 'tu negocio'}.`,
    };
  }

  const aprobadas = st.waRespuestas.filter((r) => r.estado === 'aprobada');
  const pool = aprobadas.length ? aprobadas : st.waRespuestas;

  const reglas = [
    { rx: /precio|cuanto|vale|costo|catalogo|menu|servicio|venden|ofrecen/, ctx: 'Precios y Catalogo' },
    { rx: /hora|abierto|ubicad|direccion|donde|domicilio|envio|entrega/, ctx: 'Horarios y Ubicacion' },
    { rx: /pago|nequi|daviplata|tarjeta|efectivo|transferencia|cuenta/, ctx: 'Medios de Pago' },
    { rx: /pedir|comprar|quiero|agendar|cita|reservar|orden|listo|confirmo/, ctx: 'Cierre' },
    { rx: /garantia|cambio|cancelar|politica|devolucion|regla/, ctx: 'Preguntas Frecuentes' },
    { rx: /hola|buenas|buenos dias|buenas tardes|saludos/, ctx: 'Bienvenida' },
  ];

  for (const r of reglas) {
    if (r.rx.test(norm)) {
      const hit = pool.find((p) => p.contexto.toLowerCase().includes(r.ctx.toLowerCase()));
      if (hit) return { reiniciado: false, respuesta: hit.respuestaAgente, contexto: hit.contexto };
    }
  }

  // Coincidencia por palabras clave sobre pregunta/respuesta aprobadas
  const tokens = norm.split(/\s+/).filter((t) => t.length >= 4);
  let mejor = null;
  let maxHits = 0;
  for (const item of pool) {
    const base = (item.preguntaCliente + ' ' + item.respuestaAgente).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const hits = tokens.filter((t) => base.includes(t)).length;
    if (hits > maxHits) {
      maxHits = hits;
      mejor = item;
    }
  }
  if (mejor && maxHits > 0) {
    return { reiniciado: false, respuesta: mejor.respuestaAgente, contexto: mejor.contexto };
  }

  const fallback = pool[0]?.respuestaAgente || `Hola, soy el asistente de ${st.proyectoNombre || 'tu negocio'}. Cuentame que necesitas y te ayudo ahora mismo.`;
  return { reiniciado: false, respuesta: fallback, contexto: 'General' };
}

/**
 * Construye una instruccion tecnica estructurada para copiar al agente IA personal del usuario.
 */
export function construirPromptParaAgenteExterno(estado = {}) {
  const st = crearEstadoOnboarding(estado);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const agente = AGENTES_EXTERNOS.find((a) => a.id === st.agenteExternoId) || AGENTES_EXTERNOS[0];
  const nombreU = st.usuarioNombre || 'Emprendedor';
  const ciudad = st.usuarioCiudad || 'Sin especificar';
  const proyecto = st.proyectoNombre || bp.titulo;
  const act = st.proyectoCategoria || bp.nichoDefault;
  const detalle = st.proyectoDetalle || bp.gancho;

  const bloquePorRuta = {
    whatsapp: [
      'Genera un JSON valido para importar en GEOKATU WhatsApp CMV con:',
      '- "variables_negocio": horario, ubicacion, medios de pago, tono de voz y reglas clave.',
      '- "playbooks": arreglo de 12 objetos { "contexto", "ejemplo_cliente", "respuesta_agente" } (maximo 3 lineas por respuesta, cierre con @Pedido o @Confirma).',
      'Hazme primero las 3 preguntas criticas que te falten sobre precios y politicas antes de cerrar el JSON.',
    ],
    pos_catalogo: [
      'Genera una tabla CSV y un JSON con 12 productos iniciales (sku, nombre, categoria, precio, stock_minimo) adaptados a este negocio para cargar en GEOKATU WMS y Caja POS.',
    ],
    finanzas: [
      'Disena categorias claras de ingresos y gastos deducibles en formato tabla CSV para llevar orden contable listo para entregar a mi contador (sin reemplazar asesoria tributaria).',
    ],
    animacion: [
      'Entrega la biblia corta de la serie (premisa, tono y 3 personajes con 5 expresiones para 2D cut-out) y el guion piloto de 45 segundos en 4 escenas para PYRORIG.',
    ],
    finca: [
      'Propone un plan operativo por lotes, labores semanales, jornales e insumos listo para cargar en tablas offline de GEOKATU.',
    ],
    app_medida: [
      'Divide esta idea en 4 modulos concretos y 8 tareas pequenas con criterios verificables en formato JSON para importar en el tablero de GEOKATU.',
    ],
  };

  return [
    `Hola ${agente.nombre}, vamos a estructurar mi proyecto en GEOKATU (${bp.titulo}).`,
    `Titular: ${nombreU} | Ubicacion: ${ciudad}`,
    `Negocio / Proyecto: ${proyecto}`,
    `Actividad exacta: ${act}`,
    `Oferta principal: ${detalle}`,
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
    version: 2,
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
      mensaje: `Llevas ${prog.porcentaje}% de tu inicio en ${bp.titulo}. Siguiente paso: ${prog.siguiente.titulo}.`,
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
