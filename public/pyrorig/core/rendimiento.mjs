// PYRORIG · Rendimiento móvil offline: Caché LRU con límite de memoria, LOD adaptativo y Checkpoints de exportación

export class CacheLRU {
  constructor({ maxEntradas = 24, maxBytes = 48 * 1024 * 1024, onEvict = null } = {}) {
    this.maxEntradas = Math.max(1, Math.trunc(maxEntradas));
    this.maxBytes = Math.max(1024, Math.trunc(maxBytes));
    this.onEvict = typeof onEvict === 'function' ? onEvict : null;
    this.mapa = new Map();
    this.bytes = 0;
  }
  get(clave) {
    const item = this.mapa.get(clave);
    if (!item) return undefined;
    this.mapa.delete(clave);
    this.mapa.set(clave, item);
    return item.valor;
  }
  set(clave, valor, tamanoBytes = 1024) {
    const tam = Math.max(1, Math.trunc(Number(tamanoBytes) || 1024));
    if (this.mapa.has(clave)) {
      const prev = this.mapa.get(clave);
      this.bytes -= prev.tam;
      this.mapa.delete(clave);
    }
    this.mapa.set(clave, { valor, tam });
    this.bytes += tam;
    this.podar();
  }
  podar() {
    while (this.mapa.size > this.maxEntradas || (this.bytes > this.maxBytes && this.mapa.size > 1)) {
      const [k, item] = this.mapa.entries().next().value;
      this.mapa.delete(k);
      this.bytes -= item.tam;
      try { this.onEvict?.(item.valor, k); } catch {}
    }
  }
  limpiar() {
    if (this.onEvict) {
      for (const [k, item] of this.mapa) {
        try { this.onEvict(item.valor, k); } catch {}
      }
    }
    this.mapa.clear();
    this.bytes = 0;
  }
  get size() { return this.mapa.size; }
}

export function calcularEscalaLOD(w, h, { modo = 'edicion', memoriaGB = 4 } = {}) {
  if (modo === 'salida') return 1;
  const pixeles = Math.max(1, (Number(w) || 1) * (Number(h) || 1));
  const mem = Number(memoriaGB) || 4;
  if (mem <= 4 && pixeles > 1280 * 720) return 0.6;
  if (mem <= 8 && pixeles > 1600 * 900) return 0.75;
  return 1;
}

export class GestorCheckpointsExport {
  constructor(storage = null, prefijo = 'pyrorig_ckpt_v1_') {
    this.storage = storage || (typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null);
    this.prefijo = prefijo;
  }
  clave(trabajoId) {
    return this.prefijo + String(trabajoId || 'default').replace(/[^a-zA-Z0-9_-]/g, '_');
  }
  guardar(trabajoId, estado) {
    if (!this.storage) return false;
    const payload = { ...estado, actualizadoEn: Date.now() };
    this.storage.setItem(this.clave(trabajoId), JSON.stringify(payload));
    return true;
  }
  leer(trabajoId) {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(this.clave(trabajoId));
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  }
  limpiar(trabajoId) {
    if (!this.storage) return;
    this.storage.removeItem(this.clave(trabajoId));
  }
}
