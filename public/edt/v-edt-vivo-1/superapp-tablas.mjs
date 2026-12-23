// GEOKATU Super App · Motor Offline de Perfiles de Proyecto, Sub-ventanas y Tablas/Analytics (SA-01)

export const STORAGE_PREFIX = 'geokatu.superapp.v1.';

export const CATALOGO_MODULOS = Object.freeze([
  Object.freeze({
    id: 'edt',
    titulo: 'Memoria y Tickets',
    subtitulo: 'Tablero EDT, tareas y equipo',
    tipo: 'nativo',
    fijo: true,
    ruta: '',
    grupo: 'nucleo',
  }),
  Object.freeze({
    id: 'tablas',
    titulo: 'Tablas y Analytics',
    subtitulo: 'Hojas operativas, totales y graficas',
    tipo: 'nativo',
    fijo: true,
    ruta: '',
    grupo: 'nucleo',
  }),
  Object.freeze({
    id: 'whatsapp',
    titulo: 'Agente WhatsApp CMV',
    subtitulo: 'Respuestas, bandeja y logros',
    tipo: 'iframe',
    fijo: false,
    ruta: '/geokatu-whatsapp-cmv.html',
    grupo: 'comercio',
  }),
  Object.freeze({
    id: 'catalogo',
    titulo: 'Catalogo y Carrito',
    subtitulo: 'Vitrina virtual online y offline',
    tipo: 'iframe',
    fijo: false,
    ruta: '/negocio.html',
    grupo: 'comercio',
  }),
  Object.freeze({
    id: 'pos',
    titulo: 'Caja POS',
    subtitulo: 'Ventas rapidas y cierre de caja',
    tipo: 'iframe',
    fijo: false,
    ruta: '/pos.html',
    grupo: 'comercio',
  }),
  Object.freeze({
    id: 'wms',
    titulo: 'WMS Simple',
    subtitulo: 'Bodega y piso de venta',
    tipo: 'iframe',
    fijo: false,
    ruta: '/stock.html',
    grupo: 'comercio',
  }),
  Object.freeze({
    id: 'oficina',
    titulo: 'Empleados y Oficina',
    subtitulo: 'Turnos, accesos y administracion',
    tipo: 'iframe',
    fijo: false,
    ruta: '/oficina.html',
    grupo: 'operacion',
  }),
  Object.freeze({
    id: 'agenda',
    titulo: 'Agenda y Citas',
    subtitulo: 'Bloques horarios y reservas',
    tipo: 'iframe',
    fijo: false,
    ruta: '/agenda.html',
    grupo: 'operacion',
  }),
  Object.freeze({
    id: 'mapa',
    titulo: 'Mapa GEOKATU',
    subtitulo: 'Exhibidor local conectado',
    tipo: 'iframe',
    fijo: false,
    ruta: '/index.html',
    grupo: 'territorio',
  }),
  Object.freeze({
    id: 'topografia',
    titulo: 'Topografia y Lotes',
    subtitulo: 'Medicion de predios y fincas',
    tipo: 'iframe',
    fijo: false,
    ruta: '/topografia.html',
    grupo: 'territorio',
  }),
  Object.freeze({
    id: 'metricas',
    titulo: 'Metricas Globales',
    subtitulo: 'Indicadores historicos de negocio',
    tipo: 'iframe',
    fijo: false,
    ruta: '/metricas.html',
    grupo: 'operacion',
  }),
]);

export const PERFILES_PROYECTO = Object.freeze({
  comercio: Object.freeze({
    id: 'comercio',
    titulo: 'Comercio',
    descripcion: 'Agente WhatsApp, POS, WMS bodega/piso, Catalogo, Empleados y Mapa.',
    modulosDefault: Object.freeze(['edt', 'tablas', 'whatsapp', 'catalogo', 'pos', 'wms', 'oficina', 'mapa']),
    tablasIniciales: () => [
      {
        id: 'tbl_gastos_comercio',
        nombre: 'Gastos fijos y proveedores',
        columnas: [
          { id: 'concepto', titulo: 'Concepto / Proveedor', tipo: 'texto' },
          { id: 'categoria', titulo: 'Categoria', tipo: 'texto' },
          { id: 'valor', titulo: 'Valor (COP)', tipo: 'numero' },
          { id: 'estado', titulo: 'Estado', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', concepto: 'Arriendo local', categoria: 'Fijo', valor: 1200000, estado: 'Pendiente' },
          { id: 'r2', concepto: 'Suscripcion KATU WhatsApp', categoria: 'Software', valor: 47000, estado: 'Activo' },
        ],
      },
      {
        id: 'tbl_metas_comercio',
        nombre: 'Metas semanales de venta',
        columnas: [
          { id: 'semana', titulo: 'Semana', tipo: 'texto' },
          { id: 'canal', titulo: 'Canal', tipo: 'texto' },
          { id: 'valor', titulo: 'Venta (COP)', tipo: 'numero' },
          { id: 'nota', titulo: 'Observacion', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', semana: 'Semana 1', canal: 'WhatsApp + POS', valor: 0, nota: 'Inicio de medicion' },
        ],
      },
    ],
  }),
  finca: Object.freeze({
    id: 'finca',
    titulo: 'Finca / Agro',
    descripcion: 'Memoria EDT, Tablas de lotes/jornales/insumos, Topografia y Mapa.',
    modulosDefault: Object.freeze(['edt', 'tablas', 'topografia', 'mapa']),
    tablasIniciales: () => [
      {
        id: 'tbl_lotes_finca',
        nombre: 'Lotes y cultivos',
        columnas: [
          { id: 'lote', titulo: 'Lote', tipo: 'texto' },
          { id: 'cultivo', titulo: 'Cultivo / Uso', tipo: 'texto' },
          { id: 'valor', titulo: 'Area (m2)', tipo: 'numero' },
          { id: 'estado', titulo: 'Estado', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', lote: 'Lote Norte', cultivo: 'Cafe / Platano', valor: 4500, estado: 'En produccion' },
        ],
      },
      {
        id: 'tbl_insumos_finca',
        nombre: 'Insumos, jornales y cosecha',
        columnas: [
          { id: 'concepto', titulo: 'Actividad / Insumo', tipo: 'texto' },
          { id: 'responsable', titulo: 'Responsable', tipo: 'texto' },
          { id: 'valor', titulo: 'Costo (COP)', tipo: 'numero' },
          { id: 'fecha', titulo: 'Fecha', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', concepto: 'Abono organico', responsable: 'Mayordomo', valor: 380000, fecha: '2026-12' },
        ],
      },
    ],
  }),
  servicios: Object.freeze({
    id: 'servicios',
    titulo: 'Clinica / Servicios',
    descripcion: 'Agente WhatsApp, Agenda de citas, Empleados, Tablas y Mapa.',
    modulosDefault: Object.freeze(['edt', 'tablas', 'whatsapp', 'agenda', 'oficina', 'mapa']),
    tablasIniciales: () => [
      {
        id: 'tbl_tarifario',
        nombre: 'Servicios y tarifario base',
        columnas: [
          { id: 'servicio', titulo: 'Servicio / Procedimiento', tipo: 'texto' },
          { id: 'duracion', titulo: 'Duracion', tipo: 'texto' },
          { id: 'valor', titulo: 'Tarifa (COP)', tipo: 'numero' },
          { id: 'estado', titulo: 'Disponible', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', servicio: 'Valoracion inicial', duracion: '30 min', valor: 45000, estado: 'Si' },
          { id: 'r2', servicio: 'Limpieza profunda', duracion: '40 min', valor: 95000, estado: 'Si' },
        ],
      },
    ],
  }),
  personal: Object.freeze({
    id: 'personal',
    titulo: 'Personal',
    descripcion: 'Espacio limpio con Memoria EDT y Tablas de presupuesto e hitos.',
    modulosDefault: Object.freeze(['edt', 'tablas']),
    tablasIniciales: () => [
      {
        id: 'tbl_presupuesto',
        nombre: 'Presupuesto y seguimiento',
        columnas: [
          { id: 'item', titulo: 'Item', tipo: 'texto' },
          { id: 'categoria', titulo: 'Categoria', tipo: 'texto' },
          { id: 'valor', titulo: 'Monto (COP)', tipo: 'numero' },
          { id: 'estado', titulo: 'Estado', tipo: 'texto' },
        ],
        filas: [
          { id: 'r1', item: 'Reserva inicial', categoria: 'Ahorro', valor: 0, estado: 'Planeado' },
        ],
      },
    ],
  }),
});

export function normalizarClaveProyecto(raw) {
  const clean = String(raw || 'proyecto_general')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return clean || 'proyecto_general';
}

export function crearProyectoConfig({
  projectKey = 'proyecto_general',
  nombre = 'Mi Proyecto',
  perfil = 'comercio',
  comercioId = '',
} = {}) {
  const p = Object.hasOwn(PERFILES_PROYECTO, perfil) ? PERFILES_PROYECTO[perfil] : PERFILES_PROYECTO.comercio;
  return {
    version: 1,
    projectKey: normalizarClaveProyecto(projectKey),
    nombre: String(nombre || 'Mi Proyecto').trim().slice(0, 80) || 'Mi Proyecto',
    perfil: p.id,
    comercioId: String(comercioId || '').trim().slice(0, 64),
    modulosActivos: [...p.modulosDefault],
    tablas: p.tablasIniciales(),
    actualizadoEnMs: Date.now(),
  };
}

export function alternarModuloConfig(config, moduloId) {
  const mod = CATALOGO_MODULOS.find((m) => m.id === moduloId);
  if (!mod || mod.fijo) return config;
  const actuales = new Set(Array.isArray(config.modulosActivos) ? config.modulosActivos : ['edt', 'tablas']);
  if (actuales.has(moduloId)) actuales.delete(moduloId);
  else actuales.add(moduloId);
  actuales.add('edt');
  actuales.add('tablas');
  return {
    ...config,
    modulosActivos: CATALOGO_MODULOS.filter((m) => actuales.has(m.id)).map((m) => m.id),
    actualizadoEnMs: Date.now(),
  };
}

export function cambiarPerfilProyecto(config, nuevoPerfil, reemplazarTablasSiVacias = true) {
  const p = Object.hasOwn(PERFILES_PROYECTO, nuevoPerfil) ? PERFILES_PROYECTO[nuevoPerfil] : PERFILES_PROYECTO.comercio;
  const sinFilas =
    !Array.isArray(config.tablas) ||
    config.tablas.length === 0 ||
    config.tablas.every((t) => !Array.isArray(t.filas) || t.filas.length === 0);
  return {
    ...config,
    perfil: p.id,
    modulosActivos: [...p.modulosDefault],
    tablas: reemplazarTablasSiVacias && sinFilas ? p.tablasIniciales() : config.tablas,
    actualizadoEnMs: Date.now(),
  };
}

export function construirUrlModulo(moduloId, { spaceId = '', comercioId = '' } = {}) {
  const mod = CATALOGO_MODULOS.find((m) => m.id === moduloId);
  if (!mod || mod.tipo !== 'iframe' || !mod.ruta) return '';
  const params = new URLSearchParams();
  const sid = String(spaceId || '').trim();
  const cid = String(comercioId || '').trim();
  if (moduloId === 'whatsapp') {
    if (sid) params.set('proyectoEdtId', sid);
    if (cid) params.set('comercioId', cid);
  } else if (moduloId === 'catalogo' && cid) {
    params.set('id', cid);
  } else if (sid) {
    params.set('proyectoEdtId', sid);
  }
  const qs = params.toString();
  return qs ? `${mod.ruta}?${qs}` : mod.ruta;
}

export function calcularResumenTabla(tabla) {
  const cols = Array.isArray(tabla?.columnas) ? tabla.columnas : [];
  const filas = Array.isArray(tabla?.filas) ? tabla.filas : [];
  const colNum = cols.find((c) => c.tipo === 'numero') || null;
  const colLabel = cols.find((c) => c.tipo !== 'numero') || cols[0] || null;
  let total = 0;
  let maxVal = 0;
  const barras = [];

  for (const f of filas) {
    const num = colNum ? Number(f?.[colNum.id]) : 0;
    const limpio = Number.isFinite(num) ? num : 0;
    total += limpio;
    if (limpio > maxVal) maxVal = limpio;
    if (colNum) {
      barras.push({
        etiqueta: String((colLabel && f?.[colLabel.id]) || 'Fila').slice(0, 28),
        valor: limpio,
      });
    }
  }

  return {
    totalFilas: filas.length,
    columnaNumerica: colNum ? colNum.titulo : '',
    sumaNumerica: Math.round(total * 100) / 100,
    promedio: filas.length > 0 ? Math.round((total / filas.length) * 100) / 100 : 0,
    maximo: maxVal,
    barras: barras.slice(0, 8),
  };
}

export function exportarTablaCsv(tabla) {
  const cols = Array.isArray(tabla?.columnas) ? tabla.columnas : [];
  const filas = Array.isArray(tabla?.filas) ? tabla.filas : [];
  const esc = (v) => {
    const s = String(v ?? '');
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const header = cols.map((c) => esc(c.titulo)).join(',');
  const body = filas.map((f) => cols.map((c) => esc(f?.[c.id] ?? '')).join(','));
  return [header, ...body].join('\n');
}

export function validarImportacionTablas(rawText) {
  const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tablas)) {
    throw new Error('JSON de tablas invalido');
  }
  const limpias = [];
  for (const t of parsed.tablas.slice(0, 20)) {
    if (!t || typeof t !== 'object' || !Array.isArray(t.columnas) || !t.columnas.length) continue;
    const cols = t.columnas.slice(0, 8).map((c, idx) => ({
      id: normalizarClaveProyecto(c.id || 'col_' + idx),
      titulo: String(c.titulo || 'Columna ' + (idx + 1)).trim().slice(0, 40),
      tipo: c.tipo === 'numero' ? 'numero' : 'texto',
    }));
    const filas = (Array.isArray(t.filas) ? t.filas : []).slice(0, 500).map((f, idx) => {
      const row = { id: String(f?.id || 'r_' + idx) };
      for (const c of cols) {
        row[c.id] = c.tipo === 'numero' ? Number(f?.[c.id] || 0) || 0 : String(f?.[c.id] ?? '').slice(0, 140);
      }
      return row;
    });
    limpias.push({
      id: normalizarClaveProyecto(t.id || t.nombre || 'tbl_' + limpias.length),
      nombre: String(t.nombre || 'Tabla').trim().slice(0, 60),
      columnas: cols,
      filas,
    });
  }
  if (!limpias.length) throw new Error('Sin tablas validas');
  return limpias;
}

export function cargarProyectoLocal(projectKey, defaults = {}, storage = globalThis.localStorage) {
  const k = STORAGE_PREFIX + normalizarClaveProyecto(projectKey);
  try {
    const raw = storage?.getItem(k);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.modulosActivos)) {
        return parsed;
      }
    }
  } catch {
    // Usar defaults limpios si storage no esta disponible
  }
  return crearProyectoConfig({ projectKey, ...defaults });
}

export function guardarProyectoLocal(config, storage = globalThis.localStorage) {
  const k = STORAGE_PREFIX + normalizarClaveProyecto(config?.projectKey);
  const data = { ...config, actualizadoEnMs: Date.now() };
  try {
    storage?.setItem(k, JSON.stringify(data));
  } catch {
    // Ignorar cuota llena en navegacion privada
  }
  return data;
}
