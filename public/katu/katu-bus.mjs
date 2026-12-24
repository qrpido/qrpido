// GEOKATU · Bus Soberano de Identidad y Comunicacion entre Modulos KATU (SA-10)
// Cero dependencias externas, 0 CDN, 0 PII de clientes finales.

export const KATU_BUS_CHANNEL = 'geokatu.katu.bus.v1';
export const KATU_CONTEXT_KEY = 'geokatu.katu.contexto.v1';

export const EVENTOS_KATU = Object.freeze({
  CONTEXTO_NEGOCIO: 'geokatu:katu:contexto_negocio',
  CATALOGO_ACTUALIZADO: 'geokatu:katu:catalogo_actualizado',
  STOCK_MOVIDO: 'geokatu:katu:stock_movido',
  NAVEGAR_MODULO: 'geokatu:superapp:navigate',
  AVISO: 'geokatu:superapp:toast',
  SINCRONIZAR_WA: 'geokatu:superapp:sync-stats',
});

export const TEMAS_BRANDING = Object.freeze([
  Object.freeze({ id: 'carbon', titulo: 'Carbon', acento: '#ff8a35', fondo: '#07090e' }),
  Object.freeze({ id: 'cuarzo', titulo: 'Cuarzo', acento: '#38bdf8', fondo: '#080c14' }),
  Object.freeze({ id: 'esmeralda', titulo: 'Esmeralda', acento: '#34d399', fondo: '#06110e' }),
  Object.freeze({ id: 'ambar', titulo: 'Ambar', acento: '#f59e0b', fondo: '#100c07' }),
]);

export const NICHOS_COMERCIALES = Object.freeze([
  'Tienda / Minimercado',
  'Restaurante / Cafe',
  'Clinica / Salud',
  'Ferreteria / Repuestos',
  'Ropa / Calzado',
  'Belleza / Barberia',
  'Servicios / Taller',
  'Finca / Agro',
]);

export function normalizarContextoNegocio(raw = {}) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const temaValido = TEMAS_BRANDING.some((t) => t.id === d.tema) ? d.tema : 'carbon';
  const colorRaw = String(d.colorPrimario || '').trim();
  const colorPrimario = /^#[0-9a-fA-F]{6}$/.test(colorRaw)
    ? colorRaw.toLowerCase()
    : (TEMAS_BRANDING.find((t) => t.id === temaValido)?.acento || '#ff8a35');

  return {
    version: 1,
    comercioId: String(d.comercioId || '').trim().slice(0, 64),
    nombre: String(d.nombre || 'Mi Negocio').trim().slice(0, 80) || 'Mi Negocio',
    slogan: String(d.slogan || '').trim().slice(0, 120),
    nicho: String(d.nicho || NICHOS_COMERCIALES[0]).trim().slice(0, 60),
    whatsapp: String(d.whatsapp || '').replace(/\D+/g, '').slice(0, 15),
    direccion: String(d.direccion || '').trim().slice(0, 140),
    plusCode: String(d.plusCode || '').trim().slice(0, 24),
    instagram: String(d.instagram || '').replace(/^@+/, '').trim().slice(0, 40),
    horario24h: Boolean(d.horario24h),
    horaInicio: /^\d{2}:\d{2}$/.test(String(d.horaInicio || '')) ? String(d.horaInicio) : '08:00',
    horaFin: /^\d{2}:\d{2}$/.test(String(d.horaFin || '')) ? String(d.horaFin) : '19:00',
    tema: temaValido,
    colorPrimario,
    sedeActivaId: String(d.sedeActivaId || 'principal').trim().slice(0, 48) || 'principal',
    sedeActivaNombre: String(d.sedeActivaNombre || 'Sede Principal').trim().slice(0, 60) || 'Sede Principal',
    catalogoVersion: Number(d.catalogoVersion || 1) || 1,
    actualizadoEnMs: Number(d.actualizadoEnMs || Date.now()) || Date.now(),
  };
}

export function cargarContextoNegocioLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(KATU_CONTEXT_KEY);
    if (raw) return normalizarContextoNegocio(JSON.parse(raw));
  } catch {
    // Usar defaults limpios
  }
  return normalizarContextoNegocio({});
}

export function guardarContextoNegocioLocal(ctx, storage = globalThis.localStorage) {
  const limpio = normalizarContextoNegocio({ ...ctx, actualizadoEnMs: Date.now() });
  try {
    storage?.setItem(KATU_CONTEXT_KEY, JSON.stringify(limpio));
  } catch {
    // Ignorar cuota llena
  }
  return limpio;
}

/**
 * Construye bloque variables_negocio listo para sincronizar con el Agente WhatsApp CMV (geokatu_wa_perfil_v2_3).
 */
export function construirVariablesAgenteDesdeContexto(ctx = {}) {
  const c = normalizarContextoNegocio(ctx);
  const horarioTexto = c.horario24h
    ? 'Atencion 24 horas'
    : `Lunes a sabado de ${c.horaInicio} a ${c.horaFin}`;
  return {
    nombre_negocio: c.nombre,
    slogan: c.slogan,
    rubro: c.nicho,
    whatsapp_contacto: c.whatsapp,
    direccion: c.direccion,
    plus_code: c.plusCode,
    instagram: c.instagram ? '@' + c.instagram : '',
    horario_atencion: horarioTexto,
    sede_principal: c.sedeActivaNombre,
  };
}

export function crearBusKatu({
  onMensaje = null,
  channelName = KATU_BUS_CHANNEL,
  win = typeof window !== 'undefined' ? window : null,
} = {}) {
  let bc = null;
  const listeners = new Set();
  if (typeof onMensaje === 'function') listeners.add(onMensaje);

  const despachar = (msg) => {
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') return;
    for (const fn of listeners) {
      try {
        fn(msg);
      } catch {
        // No romper otros suscriptores
      }
    }
  };

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      bc = new BroadcastChannel(channelName);
      bc.onmessage = (ev) => despachar(ev?.data);
    } catch {
      bc = null;
    }
  }

  const onWindowMessage = (ev) => {
    if (!win || ev.origin !== win.location.origin) return;
    despachar(ev.data);
  };

  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('message', onWindowMessage);
  }

  return {
    emitir(type, data = {}, { aPadre = true, frames = [] } = {}) {
      const paquete = {
        type,
        ...data,
        _ts: Date.now(),
      };
      if (bc) {
        try {
          bc.postMessage(paquete);
        } catch {
          // Canal cerrado
        }
      }
      if (win && aPadre && win.parent && win.parent !== win) {
        try {
          win.parent.postMessage(paquete, win.location.origin);
        } catch {
          // Sin padre accesible
        }
      }
      for (const fr of frames) {
        try {
          fr?.contentWindow?.postMessage(paquete, win.location.origin);
        } catch {
          // Iframe cargando
        }
      }
      return paquete;
    },
    suscribir(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return () => listeners.delete(fn);
    },
    cerrar() {
      listeners.clear();
      if (bc) {
        try {
          bc.close();
        } catch {
          // Ignorar
        }
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('message', onWindowMessage);
      }
    },
  };
}
