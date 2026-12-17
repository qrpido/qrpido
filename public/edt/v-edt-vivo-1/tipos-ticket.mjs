const SECRET_RE = /(?:gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|sk[-_][A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|Bearer\s+\S{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;
const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const KEY_RE = /^[a-zA-Z0-9_.-]{1,64}$/;
const CANON_STATES = new Set(['canon_cerrado', 'paralaje_l1', 'paralaje', 'avance_l2', 'avance', 'borrador']);
const UTF8 = new TextEncoder();

const def = (id, es, en, fields, privacyDefault = 'normal') => Object.freeze({
  id, label: Object.freeze({ es, en }), privacyDefault,
  fields: Object.freeze(fields)
});

export const TICKET_TYPE_CATALOG = Object.freeze({
  general: def('general', 'General', 'General', [
    'etiquetas', 'prioridad', 'fecha_objetivo', 'contexto_breve'
  ]),
  codigo: def('codigo', 'Código / Software', 'Code / Software', [
    'repo', 'rama', 'commit_base', 'entorno', 'capa', 'archivos_permitidos',
    'archivos_excluidos', 'pruebas', 'criterio_rendimiento', 'riesgo_regresion',
    'plan_rollback', 'version_objetivo'
  ]),
  narrativo: def('narrativo', 'Narrativo / Libro', 'Narrative / Book', [
    'reloj_utc', 'reloj_local', 'orden_cronologico', 'hilo_narrativo', 'geografia',
    'pov', 'personajes', 'personajes_presentes', 'personajes_mencionados',
    'canon_refs', 'capa_narrativa', 'tension', 'estado_canon',
    'arco_emocional', 'palabras_meta', 'reglas_continuidad'
  ]),
  audiovisual: def('audiovisual', 'Audiovisual / Cine', 'Audiovisual / Film', [
    'proyecto_serie', 'episodio', 'escena_plano', 'duracion_seg', 'formato_aspecto',
    'fps', 'resolucion', 'elenco_rigs', 'locacion_escenario', 'iluminacion_paleta',
    'camara_movimiento', 'audio', 'props_continuidad', 'etapa_pipeline', 'archivo_master_sha'
  ]),
  redes: def('redes', 'Redes / Marketing', 'Social / Marketing', [
    'plataformas', 'formato', 'pilar_contenido', 'audiencia_objetivo', 'etapa_embudo',
    'gancho_3s', 'copy_guion', 'cta', 'palabras_clave_seo', 'fecha_publicacion',
    'activos_requeridos', 'variante_ab', 'metrica_objetivo', 'resultado_real'
  ]),
  comercial: def('comercial', 'Comercial / Ventas', 'Commerce / Sales', [
    'negocio_sede', 'canal', 'producto_sku', 'categoria', 'segmento_cliente',
    'oferta_propuesta', 'precio_venta', 'costo_unitario', 'margen_pct',
    'stock_actual', 'stock_minimo', 'proveedor', 'objeciones_frecuentes',
    'etapa_venta', 'sla_respuesta'
  ]),
  financiero: def('financiero', 'Financiero / Costos', 'Finance / Costs', [
    'tipo_movimiento', 'categoria_contable', 'centro_costo', 'moneda',
    'monto_estimado', 'monto_real', 'contraparte', 'medio_pago',
    'fecha_vencimiento', 'impuestos_retenciones', 'soporte_factura',
    'estado_conciliacion', 'tope_aprobacion'
  ], 'local_preferido'),
  producto_diseno: def('producto_diseno', 'Producto / UX-UI', 'Product / UX-UI', [
    'superficie_ruta', 'dispositivos_objetivo', 'problema_usuario', 'hipotesis_diseno',
    'sistema_tokens', 'estados_ui', 'accesibilidad', 'flujo_entrada_salida',
    'metrica_exito', 'hallazgos_prueba_usuario', 'referencia_visual'
  ]),
  academico: def('academico', 'Académico / Docencia', 'Academic / Teaching', [
    'institucion_curso', 'modulo_unidad', 'nivel_publico', 'objetivos_aprendizaje',
    'prerrequisitos', 'metodologia', 'duracion_min', 'hipotesis_investigacion',
    'variables', 'fuentes_citas', 'rubrica_evaluacion', 'entregable', 'adaptaciones_accesibilidad'
  ]),
  legal_tramite: def('legal_tramite', 'Legal / Trámite', 'Legal / Filing', [
    'jurisdiccion_pais', 'entidad_autoridad', 'tipo_tramite_contrato', 'partes',
    'numero_expediente', 'fecha_limite_legal', 'documentos_requeridos',
    'documentos_listos', 'clausulas_criticas', 'nivel_riesgo', 'estado_procesal', 'soportes_radicado'
  ], 'local_preferido'),
  agro_produccion: def('agro_produccion', 'Agro / Producción', 'Agro / Production', [
    'ubicacion_lote', 'cultivo_especie_linea', 'fase_ciclo', 'fecha_inicio_ciclo',
    'fecha_cosecha_entrega', 'insumos_dosis', 'condicion_clima_entorno',
    'maquinaria_herramientas', 'mano_obra', 'rendimiento_esperado',
    'rendimiento_real', 'alertas_sanitarias_calidad', 'costo_directo', 'lote_trazabilidad'
  ]),
  evento_logistica: def('evento_logistica', 'Evento / Logística', 'Event / Logistics', [
    'fecha_hora_inicio', 'fecha_hora_fin', 'huso_horario', 'ubicacion_sede',
    'aforo_participantes', 'responsables_proveedores', 'checklist_previo',
    'checklist_en_sitio', 'checklist_cierre', 'presupuesto_asignado',
    'permisos_accesos', 'plan_contingencia', 'estado_confirmacion'
  ]),
  salud_bienestar: def('salud_bienestar', 'Salud / Bienestar', 'Health / Wellness', [
    'area', 'meta_medible', 'frecuencia', 'horario_ventana', 'duracion_intensidad',
    'indicador_base', 'indicador_actual', 'restricciones_alertas',
    'adherencia_pct', 'observaciones_sesion', 'referencia_profesional'
  ], 'local_preferido'),
  personalizado: def('personalizado', 'Personalizado', 'Custom', [
    'nombre_tipo_personalizado', 'definicion_campos', 'valores'
  ])
});

export const TICKET_TYPE_IDS = Object.freeze(Object.keys(TICKET_TYPE_CATALOG));

export function normalizeTicketType(raw, { strict = false, fallback = 'general' } = {}) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const id = String(raw).trim().toLowerCase();
  if (Object.hasOwn(TICKET_TYPE_CATALOG, id)) return id;
  if (strict) throw new Error('TIPO_TICKET_INVALIDO');
  return fallback;
}

export function getTicketTypeSchema(id) {
  return TICKET_TYPE_CATALOG[normalizeTicketType(id)] || TICKET_TYPE_CATALOG.general;
}

export function listTicketTypes(lang = 'es') {
  const l = lang === 'en' ? 'en' : 'es';
  return TICKET_TYPE_IDS.map(id => {
    const t = TICKET_TYPE_CATALOG[id];
    return { id: t.id, label: t.label[l], privacyDefault: t.privacyDefault, fields: t.fields };
  });
}

function cleanVal(v, depth, st) {
  if (depth > 3) throw new Error('META_PROFUNDIDAD_EXCEDIDA');
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error('META_NUMERO_INVALIDO');
    return v;
  }
  if (typeof v === 'string') {
    const s = v.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
    if (!s) return undefined;
    if (SECRET_RE.test(s)) throw new Error('META_SECRETO_PROHIBIDO');
    return s.slice(0, 2000);
  }
  if (Array.isArray(v)) {
    const arr = [];
    for (const item of v.slice(0, 40)) {
      const c = cleanVal(item, depth + 1, st);
      if (c !== undefined) arr.push(c);
    }
    return arr.length ? arr : undefined;
  }
  if (typeof v === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(v)) {
      if (BAD_KEYS.has(k) || !KEY_RE.test(k)) throw new Error('META_CLAVE_INVALIDA');
      st.keys += 1;
      if (st.keys > 80) throw new Error('META_DEMASIADAS_CLAVES');
      const c = cleanVal(val, depth + 1, st);
      if (c !== undefined) out[k] = c;
    }
    return Object.keys(out).length ? out : undefined;
  }
  throw new Error('META_TIPO_INVALIDO');
}

export function sanitizeTicketMeta(raw, ticketType = 'general') {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw new Error('META_INVALIDA');
  const type = normalizeTicketType(ticketType, { strict: false });
  const cleaned = cleanVal(raw, 0, { keys: 0 }) || {};
  if (type === 'narrativo') {
    if (cleaned.tension !== undefined) {
      const n = Number(cleaned.tension);
      if (!Number.isFinite(n) || n < 1 || n > 10) throw new Error('META_TENSION_INVALIDA');
      cleaned.tension = Math.round(n * 10) / 10;
    }
    if (cleaned.estado_canon !== undefined) {
      const ec = String(cleaned.estado_canon).toLowerCase();
      if (!CANON_STATES.has(ec)) throw new Error('META_ESTADO_CANON_INVALIDO');
      cleaned.estado_canon = ec;
    }
  }
  if (UTF8.encode(JSON.stringify(cleaned)).length > 12288) {
    throw new Error('META_EXCEDE_TAMANO');
  }
  return cleaned;
}

export function extractMetaCrossRefs(ticketType = 'general', meta = {}) {
  if (!meta || typeof meta !== 'object') return [];
  const refs = new Set();
  const add = (prefix, v) => {
    if (typeof v === 'string' && v.trim()) refs.add(prefix + ':' + v.trim().toLowerCase().slice(0, 80));
    else if (Array.isArray(v)) v.forEach(x => add(prefix, x));
  };
  add('tipo', normalizeTicketType(ticketType));
  for (const k of ['hilo_narrativo', 'pov', 'estado_canon', 'geografia', 'personajes', 'personajes_presentes', 'personajes_mencionados', 'rama', 'repo', 'proyecto_serie', 'episodio', 'producto_sku', 'numero_expediente', 'etiquetas']) {
    if (meta[k] !== undefined) add(k, meta[k]);
  }
  if (meta.canon_refs && typeof meta.canon_refs === 'object') {
    for (const [k, v] of Object.entries(meta.canon_refs)) add('ref_' + k, v);
  }
  return [...refs].slice(0, 48);
}

export function summarizeMetaForAI(ticketType = 'general', meta = {}, lang = 'es') {
  const schema = getTicketTypeSchema(ticketType);
  const lines = [];
  if (!meta || typeof meta !== 'object' || !Object.keys(meta).length) return lines;
  const lbl = schema.label[lang === 'en' ? 'en' : 'es'];
  lines.push((lang === 'en' ? 'Ticket type: ' : 'Tipo de ticket: ') + lbl + ' (' + schema.id + ')');
  for (const [k, v] of Object.entries(meta)) {
    if (Array.isArray(v)) lines.push(`- ${k}: ${v.join(', ')}`);
    else if (v && typeof v === 'object') {
      for (const [sk, sv] of Object.entries(v)) {
        lines.push(`- ${k}.${sk}: ${Array.isArray(sv) ? sv.join(', ') : String(sv)}`);
      }
    } else lines.push(`- ${k}: ${String(v)}`);
  }
  return lines;
}
