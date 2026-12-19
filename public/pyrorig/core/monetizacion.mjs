// Política de monetización Offline-First (lógica pura, sin DOM)
export const CONFIG_MONETIZACION = Object.freeze({
  claveStorage: 'pyrorig_monet_v1',
  sesionesPorIntersticial: 4,
  cooldownMs: 20 * 60 * 1000,
  duracionRecompensadoSeg: 5,
  duracionIntersticialSeg: 5,
  timeoutProveedorMs: 4000
});

const estadoBase = () => ({
  sesiones: 0,
  ultimoAnuncioEn: 0,
  pro: false,
  vistos: { recompensado: 0, intersticial: 0 }
});

export function leerEstadoMonetizacion(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(CONFIG_MONETIZACION.claveStorage);
    if (!raw) return estadoBase();
    const d = JSON.parse(raw);
    return {
      sesiones: Math.max(0, Number(d?.sesiones) || 0),
      ultimoAnuncioEn: Math.max(0, Number(d?.ultimoAnuncioEn) || 0),
      pro: Boolean(d?.pro),
      vistos: {
        recompensado: Math.max(0, Number(d?.vistos?.recompensado) || 0),
        intersticial: Math.max(0, Number(d?.vistos?.intersticial) || 0)
      }
    };
  } catch {
    return estadoBase();
  }
}

export function guardarEstadoMonetizacion(estado, storage = globalThis.localStorage) {
  try {
    storage?.setItem?.(CONFIG_MONETIZACION.claveStorage, JSON.stringify(estado));
  } catch {}
  return estado;
}

export function debeMostrarRecompensado({ online = true, pro = false } = {}) {
  return Boolean(online && !pro);
}

export function registrarSesionMonetizacion({ ahora = Date.now(), online = true, storage = globalThis.localStorage } = {}) {
  const estado = leerEstadoMonetizacion(storage);
  estado.sesiones += 1;
  guardarEstadoMonetizacion(estado, storage);
  const cumpleCiclo = estado.sesiones > 0 && (estado.sesiones % CONFIG_MONETIZACION.sesionesPorIntersticial === 0);
  const cumpleCooldown = (ahora - estado.ultimoAnuncioEn) >= CONFIG_MONETIZACION.cooldownMs;
  const mostrar = Boolean(online && !estado.pro && cumpleCiclo && cumpleCooldown);
  return { estado, mostrar };
}

export function marcarAnuncioVisto(tipo = 'recompensado', { ahora = Date.now(), storage = globalThis.localStorage } = {}) {
  const estado = leerEstadoMonetizacion(storage);
  estado.ultimoAnuncioEn = ahora;
  if (tipo === 'intersticial') estado.vistos.intersticial += 1;
  else estado.vistos.recompensado += 1;
  return guardarEstadoMonetizacion(estado, storage);
}
