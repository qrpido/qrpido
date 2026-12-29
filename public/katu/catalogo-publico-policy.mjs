// GEOKATU · Política pura compartida de catálogo público, caché versionada y disponibilidad (GK45.2.2)
export const FORMATO_CACHE_PUBLICA = 'gk45_2_v2';
export const MAX_REFERENCIAS_PEDIDO = 30;

export const ESTADOS_DISPONIBILIDAD = Object.freeze({
  DISPONIBLE: 'disponible',
  AGOTADO: 'agotado',
  POR_CONFIRMAR: 'por_confirmar',
});

export const CLAVES_PUBLICAS_PERMITIDAS = Object.freeze([
  'id_prod',
  'nombre',
  'precio',
  'categoria',
  'disponible',
  'agotado',
  'estado_disponibilidad',
  'en_piso_venta',
  'es_pesable',
  'orden',
  'comercioId',
  'imagen',
  'cuerpo_texto',
  'cuerpo_articulo',
  'unidad_medida',
  'layout',
  'hero_tamano_fuente',
  'hero_alineacion',
  'posicion_imagen',
  'etiqueta_retail',
  'badge_retail',
  'geohash',
  'tipo_modelo',
  'moneda',
  'galeria',
  'codigo_barras',
  'precio_anterior',
  'descuento_pct',
  'lat',
  'lng',
  'actualizado_en_ms',
  'disponibilidad_rev',
]);

const CAMPOS_STR = [
  ['comercioId', 128],
  ['imagen', 2048],
  ['cuerpo_texto', 2000],
  ['cuerpo_articulo', 500],
  ['unidad_medida', 24],
  ['layout', 32],
  ['hero_tamano_fuente', 16],
  ['hero_alineacion', 24],
  ['posicion_imagen', 24],
  ['etiqueta_retail', 40],
  ['badge_retail', 40],
  ['geohash', 32],
  ['tipo_modelo', 32],
  ['moneda', 8],
];

const CAMPOS_NUM = ['precio_anterior', 'descuento_pct', 'lat', 'lng', 'actualizado_en_ms', 'disponibilidad_rev'];

export function derivarBanderasDisponibilidad(estado) {
  if (estado === ESTADOS_DISPONIBILIDAD.DISPONIBLE) {
    return { estado_disponibilidad: ESTADOS_DISPONIBILIDAD.DISPONIBLE, disponible: true, agotado: false };
  }
  if (estado === ESTADOS_DISPONIBILIDAD.AGOTADO) {
    return { estado_disponibilidad: ESTADOS_DISPONIBILIDAD.AGOTADO, disponible: false, agotado: true };
  }
  return { estado_disponibilidad: ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR, disponible: false, agotado: false };
}

function calcularDisponibilidadDesdeStockDueno(p) {
  if (!p || p.agotado === true || p.agotado_manual === true || p.eliminado === true || p.activo === false) {
    return ESTADOS_DISPONIBILIDAD.AGOTADO;
  }
  const piso = p.stock_piso ?? p.stock_piso_venta ?? p.stockPiso;
  const b = Number(p.stock_bodega ?? p.stockBodega ?? 0) || 0;
  const tieneStock =
    p.stock_actual != null ||
    p.stock_total != null ||
    p.stockTotal != null ||
    p.stock != null ||
    piso != null;
  if (!tieneStock) {
    return resolverEstadoDisponibilidadPublica(p);
  }
  const total = Number(p.stock_actual ?? p.stock_total ?? p.stockTotal ?? p.stock ?? ((Number(piso) || 0) + b));
  const venta = p.vender_bodega === true || piso == null ? total : Math.min(Number(piso), total - b);
  const libre = Number.isFinite(venta) ? venta - (Number(p.stock_reservado) || 0) : 0;
  return libre > 0 ? ESTADOS_DISPONIBILIDAD.DISPONIBLE : ESTADOS_DISPONIBILIDAD.AGOTADO;
}

export function resolverEstadoDisponibilidadPublica(p, { desconectado = false, vigenciaDesconocida = false } = {}) {
  if (!p || typeof p !== 'object') return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  if (desconectado || vigenciaDesconocida) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;

  const tieneDisp = typeof p.disponible === 'boolean';
  const tieneAgot = typeof p.agotado === 'boolean';
  const tieneEstValido =
    p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.DISPONIBLE ||
    p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.AGOTADO ||
    p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;

  if (p.disponible !== undefined && !tieneDisp) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  if (p.agotado !== undefined && !tieneAgot) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  if (p.estado_disponibilidad !== undefined && !tieneEstValido) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;

  if (tieneDisp && tieneAgot && p.disponible === p.agotado) {
    return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  }

  if (tieneEstValido) {
    if (p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR) {
      return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    }
    if (tieneDisp && (p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.DISPONIBLE) !== p.disponible) {
      return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    }
    if (tieneAgot && (p.estado_disponibilidad === ESTADOS_DISPONIBILIDAD.AGOTADO) !== p.agotado) {
      return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    }
    return p.estado_disponibilidad;
  }

  if (p.agotado_manual === true) {
    if (tieneDisp && p.disponible === true) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    return ESTADOS_DISPONIBILIDAD.AGOTADO;
  }

  if (tieneDisp) {
    return p.disponible ? ESTADOS_DISPONIBILIDAD.DISPONIBLE : ESTADOS_DISPONIBILIDAD.AGOTADO;
  }

  if (tieneAgot && p.agotado === true) {
    return ESTADOS_DISPONIBILIDAD.AGOTADO;
  }

  return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
}

export function sanitizarProductoPublico(p, opciones = {}) {
  if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
  if (p.eliminado === true || p.activo === false) return null;

  const nombre = String(p.nombre || p.titulo || '').trim().slice(0, 150);
  if (!nombre) return null;
  const idProd = String(p.id_prod || p.id || '').trim().slice(0, 128);
  if (!idProd) return null;

  const { origenPrivadoDueno = false, desconectado = false, vigenciaDesconocida = false } = opciones;
  const estado = origenPrivadoDueno
    ? calcularDisponibilidadDesdeStockDueno(p)
    : resolverEstadoDisponibilidadPublica(p, { desconectado, vigenciaDesconocida });
  const banderas = derivarBanderasDisponibilidad(estado);

  const precioNum = Number(p.precio);
  const precio = Number.isFinite(precioNum) && precioNum >= 0 ? Math.round(precioNum) : 0;

  let enPiso = false;
  if (banderas.disponible) {
    if (origenPrivadoDueno) {
      const pisoRaw = p.stock_piso ?? p.stock_piso_venta ?? p.stockPiso;
      enPiso = pisoRaw == null ? p.en_piso_venta !== false : Number(pisoRaw) > 0;
    } else {
      enPiso = p.en_piso_venta !== false;
    }
  }

  const out = {
    id_prod: idProd,
    nombre,
    precio,
    categoria: String(p.categoria || 'General').trim().slice(0, 64) || 'General',
    disponible: banderas.disponible,
    agotado: banderas.agotado,
    estado_disponibilidad: banderas.estado_disponibilidad,
    en_piso_venta: Boolean(enPiso),
    es_pesable: p.es_pesable === true,
    orden: Number.isFinite(Number(p.orden)) ? Number(p.orden) : 0,
  };

  for (const [k, max] of CAMPOS_STR) {
    if (typeof p[k] === 'string' && p[k].trim()) {
      out[k] = p[k].trim().slice(0, max);
    }
  }

  if (Array.isArray(p.galeria) && p.galeria.length > 0) {
    const gal = p.galeria
      .filter((u) => typeof u === 'string' && u.trim())
      .map((u) => u.trim().slice(0, 2048))
      .slice(0, 4);
    if (gal.length > 0) out.galeria = gal;
  }

  if (p.codigo_barras !== undefined && p.codigo_barras !== null && String(p.codigo_barras).trim()) {
    out.codigo_barras = String(p.codigo_barras).trim().slice(0, 64);
  }

  for (const k of CAMPOS_NUM) {
    if (p[k] !== undefined && p[k] !== null && p[k] !== '' && Number.isFinite(Number(p[k]))) {
      out[k] = Number(p[k]);
    }
  }

  return out;
}

export function sanitizarListaPublica(lista, opciones = {}) {
  if (!Array.isArray(lista)) return [];
  const out = [];
  for (const item of lista) {
    const limpio = sanitizarProductoPublico(item, opciones);
    if (limpio) out.push(limpio);
  }
  return out;
}

export function marcarListaPorConfirmar(lista) {
  return sanitizarListaPublica(lista, { vigenciaDesconocida: true });
}

function resolverEntradaMapa(entrada) {
  let precio;
  let estado;

  if (typeof entrada === 'number' && Number.isFinite(entrada) && entrada >= 0) {
    precio = Math.round(entrada);
    return { precio, estado: undefined };
  }

  if (Array.isArray(entrada)) {
    if (entrada.length >= 1 && entrada[0] !== undefined && entrada[0] !== null && Number.isFinite(Number(entrada[0]))) {
      precio = Math.max(0, Math.round(Number(entrada[0])));
    }
    if (entrada.length >= 2 && entrada[1] !== undefined && entrada[1] !== null) {
      const bit = entrada[1];
      if (bit === 1 || bit === true) estado = ESTADOS_DISPONIBILIDAD.AGOTADO;
      else if (bit === 0 || bit === false) estado = ESTADOS_DISPONIBILIDAD.DISPONIBLE;
      else estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    }
    return { precio, estado };
  }

  if (entrada && typeof entrada === 'object') {
    if (entrada.p !== undefined && entrada.p !== null && Number.isFinite(Number(entrada.p))) {
      precio = Math.max(0, Math.round(Number(entrada.p)));
    }
    const tieneE =
      entrada.e === ESTADOS_DISPONIBILIDAD.DISPONIBLE ||
      entrada.e === ESTADOS_DISPONIBILIDAD.AGOTADO ||
      entrada.e === ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    const tieneD = typeof entrada.d === 'boolean';
    const tieneA = typeof entrada.a === 'boolean';

    if (entrada.e !== undefined && !tieneE) {
      estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    } else if (entrada.d !== undefined && !tieneD) {
      estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    } else if (entrada.a !== undefined && !tieneA) {
      estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    } else if (tieneD && tieneA && entrada.d === entrada.a) {
      estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
    } else if (tieneE) {
      if ((tieneD && (entrada.e === ESTADOS_DISPONIBILIDAD.DISPONIBLE) !== entrada.d) ||
          (tieneA && (entrada.e === ESTADOS_DISPONIBILIDAD.AGOTADO) !== entrada.a)) {
        estado = ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
      } else {
        estado = entrada.e;
      }
    } else if (tieneD) {
      estado = entrada.d ? ESTADOS_DISPONIBILIDAD.DISPONIBLE : ESTADOS_DISPONIBILIDAD.AGOTADO;
    } else if (tieneA) {
      estado = entrada.a ? ESTADOS_DISPONIBILIDAD.AGOTADO : ESTADOS_DISPONIBILIDAD.DISPONIBLE;
    }
  }

  return { precio, estado };
}

export function fusionarMapaPreciosYDisponibilidad(listaProductos, mapaPrecios, opciones = {}) {
  if (!Array.isArray(listaProductos)) return [];
  const { soloPublico = true, desconectado = false, vigenciaDesconocida = false } = opciones;
  const tieneMapa = Boolean(mapaPrecios && typeof mapaPrecios === 'object' && !Array.isArray(mapaPrecios));

  const out = [];
  for (const raw of listaProductos) {
    const base = soloPublico
      ? sanitizarProductoPublico(raw, { desconectado, vigenciaDesconocida })
      : (raw && typeof raw === 'object' ? { ...raw } : null);
    if (!base) continue;

    const idP = base.id_prod || base.id;
    const entrada = tieneMapa && idP ? mapaPrecios[idP] : undefined;
    if (entrada !== undefined && entrada !== null) {
      const { precio, estado } = resolverEntradaMapa(entrada);
      if (precio !== undefined) base.precio = precio;
      if (estado !== undefined) {
        const estadoFinal = (desconectado || vigenciaDesconocida) ? ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR : estado;
        const banderas = derivarBanderasDisponibilidad(estadoFinal);
        base.disponible = banderas.disponible;
        base.agotado = banderas.agotado;
        base.estado_disponibilidad = banderas.estado_disponibilidad;
        if (!banderas.disponible) base.en_piso_venta = false;
      }
    } else if (!soloPublico && base.estado_disponibilidad === undefined) {
      const st = calcularDisponibilidadDesdeStockDueno(base);
      const b = derivarBanderasDisponibilidad(st);
      base.disponible = b.disponible;
      base.agotado = b.agotado;
      base.estado_disponibilidad = b.estado_disponibilidad;
    }

    if (soloPublico) {
      const revalidado = sanitizarProductoPublico(base, { desconectado, vigenciaDesconocida });
      if (revalidado) out.push(revalidado);
    } else {
      out.push(base);
    }
  }
  return out;
}

export function claveCacheProds(idNegocio) {
  return 'geokatu_cache_prods_' + String(idNegocio);
}

export function claveCacheVer(idNegocio) {
  return 'geokatu_cache_ver_' + String(idNegocio);
}

export function invalidarCachePublica(storage, idNegocio) {
  if (!storage) return;
  try { storage.removeItem(claveCacheProds(idNegocio)); } catch {}
  try { storage.removeItem(claveCacheVer(idNegocio)); } catch {}
}

function leerSobreActualSinEfectos(storage, idStr) {
  if (!storage) return null;
  try {
    const raw = storage.getItem(claveCacheProds(idStr));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      parsed.formato === FORMATO_CACHE_PUBLICA &&
      String(parsed.comercioId || '') === idStr &&
      Array.isArray(parsed.productos)
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

export function escribirCachePublica(storage, idNegocio, productos, meta = {}) {
  const idStr = String(idNegocio);
  const nextRev = Number.isFinite(Number(meta.disponibilidadRev)) ? Number(meta.disponibilidadRev) : 0;
  const nextEst = Number.isFinite(Number(meta.estructuraRev)) ? Number(meta.estructuraRev) : 0;
  const forzarSobrescritura = Boolean(meta.forzarSobrescritura);

  if (!forzarSobrescritura) {
    const previo = leerSobreActualSinEfectos(storage, idStr);
    if (previo) {
      const prevRev = Number.isFinite(Number(previo.disponibilidad_rev)) ? Number(previo.disponibilidad_rev) : 0;
      const prevEst = Number.isFinite(Number(previo.estructura_rev)) ? Number(previo.estructura_rev) : 0;
      if (prevRev > 0 && nextRev < prevRev) {
        return {
          guardado: false,
          descartada: true,
          razon: 'revision_obsoleta',
          productos: sanitizarListaPublica(previo.productos),
          sobre: previo,
        };
      }
      if (prevEst > 0 && nextEst > 0 && nextEst < prevEst) {
        return {
          guardado: false,
          descartada: true,
          razon: 'estructura_obsoleta',
          productos: sanitizarListaPublica(previo.productos),
          sobre: previo,
        };
      }
    }
  }

  const limpios = sanitizarListaPublica(productos, {
    desconectado: Boolean(meta.desconectado),
    vigenciaDesconocida: Boolean(meta.vigenciaDesconocida),
  });

  if (meta.controlador && meta.ticket) {
    const aceptada = meta.controlador.puedeAplicar(meta.ticket, nextRev, nextEst, limpios);
    if (!aceptada) {
      return {
        guardado: false,
        descartada: true,
        razon: 'controlador_descarto',
        productos: [],
        sobre: null,
      };
    }
  }

  const sobre = {
    formato: FORMATO_CACHE_PUBLICA,
    comercioId: idStr,
    catalogo_version: meta.catalogoVersion ? String(meta.catalogoVersion) : null,
    disponibilidad_rev: nextRev,
    estructura_rev: nextEst,
    precios_rev: Number.isFinite(Number(meta.preciosRev)) ? Number(meta.preciosRev) : 0,
    guardado_en_ms: Number.isFinite(Number(meta.ahoraMs)) ? Number(meta.ahoraMs) : Date.now(),
    productos: limpios,
  };
  let guardado = false;
  if (storage) {
    try {
      storage.setItem(claveCacheProds(idStr), JSON.stringify(sobre));
      if (sobre.catalogo_version) {
        storage.setItem(claveCacheVer(idStr), sobre.catalogo_version);
      } else {
        storage.removeItem(claveCacheVer(idStr));
      }
      guardado = true;
    } catch {
      invalidarCachePublica(storage, idStr);
    }
  }
  return { guardado, descartada: false, productos: limpios, sobre };
}

export function leerCachePublica(storage, idNegocio, opciones = {}) {
  const idStr = String(idNegocio);
  if (!storage) {
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, estructura_rev: 0, razon: 'sin_storage' };
  }
  const claveP = claveCacheProds(idStr);
  const claveV = claveCacheVer(idStr);
  let cruda = null;
  try { cruda = storage.getItem(claveP); } catch { cruda = null; }
  if (!cruda) {
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, estructura_rev: 0, razon: 'ausente' };
  }

  let parsed;
  try {
    parsed = JSON.parse(cruda);
  } catch {
    invalidarCachePublica(storage, idStr);
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, estructura_rev: 0, razon: 'corrupta' };
  }

  const esSobreActual =
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    parsed.formato === FORMATO_CACHE_PUBLICA &&
    String(parsed.comercioId || '') === idStr &&
    Array.isArray(parsed.productos);

  if (!esSobreActual) {
    try { storage.removeItem(claveV); } catch {}
    const origenLista = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.productos) ? parsed.productos : []);
    const saneados = sanitizarListaPublica(origenLista, { vigenciaDesconocida: true });
    if (saneados.length > 0 && (Array.isArray(parsed) || String(parsed?.comercioId || idStr) === idStr)) {
      escribirCachePublica(storage, idStr, saneados, {
        catalogoVersion: null,
        disponibilidadRev: 0,
        estructuraRev: 0,
        vigenciaDesconocida: true,
        forzarSobrescritura: true,
      });
    } else {
      invalidarCachePublica(storage, idStr);
    }
    return {
      valida: false,
      migrada: true,
      productos: saneados,
      catalogo_version: null,
      disponibilidad_rev: 0,
      estructura_rev: 0,
      razon: 'formato_heredado',
    };
  }

  const limpios = sanitizarListaPublica(parsed.productos, {
    desconectado: Boolean(opciones.desconectado),
    vigenciaDesconocida: Boolean(opciones.vigenciaDesconocida),
  });
  return {
    valida: true,
    migrada: false,
    productos: limpios,
    catalogo_version: parsed.catalogo_version ? String(parsed.catalogo_version) : null,
    disponibilidad_rev: Number.isFinite(Number(parsed.disponibilidad_rev)) ? Number(parsed.disponibilidad_rev) : 0,
    estructura_rev: Number.isFinite(Number(parsed.estructura_rev)) ? Number(parsed.estructura_rev) : 0,
    precios_rev: Number.isFinite(Number(parsed.precios_rev)) ? Number(parsed.precios_rev) : 0,
    razon: 'ok',
  };
}

/**
 * G1: Separa estrictamente la revisión global del catálogo de la revisión individual
 * de cada producto. Las consultas puntuales validan cada artículo contra su propia revisión
 * y secuencia, sin modificar nunca la revisión global del catálogo.
 */
export function crearControladorSincronizacion(idComercioInicial = '') {
  let comercioActivo = String(idComercioInicial || '');
  let secuenciaEmitida = 0;
  let seqGlobalAplicada = 0;
  let revGlobalAplicada = 0;
  let estGlobalAplicada = 0;
  const revPorProducto = new Map();
  const seqPorProducto = new Map();

  function validarGlobalSinMutar(ticket, rev = 0, est = 0) {
    if (!ticket || ticket.comercioId !== comercioActivo) return false;
    const revNum = Number.isFinite(Number(rev)) ? Number(rev) : 0;
    const estNum = Number.isFinite(Number(est)) ? Number(est) : 0;
    if (revGlobalAplicada > 0 && revNum < revGlobalAplicada) return false;
    if (estGlobalAplicada > 0 && estNum > 0 && estNum < estGlobalAplicada) return false;
    if (revNum === revGlobalAplicada && ticket.seq < seqGlobalAplicada) return false;
    return true;
  }

  function validarPuntualSinMutar(ticket, itemsMap = {}) {
    if (!ticket || ticket.comercioId !== comercioActivo) return false;
    // Una solicitud lanzada ANTES de que terminara una sincronización global más reciente se descarta
    if (seqGlobalAplicada > 0 && ticket.seq < seqGlobalAplicada) return false;
    const entradas = Object.entries(itemsMap || {});
    for (const [idProd, item] of entradas) {
      const id = String(idProd || '');
      if (!id) continue;
      const revPrev = revPorProducto.get(id) || 0;
      const seqPrev = seqPorProducto.get(id) || 0;
      const revItem = Number.isFinite(Number(item?.disponibilidad_rev)) ? Number(item.disponibilidad_rev) : 0;
      if (revPrev > 0 && revItem > 0 && revItem < revPrev) return false;
      if (seqPrev > 0 && ticket.seq < seqPrev && (revItem === 0 || revItem <= revPrev)) return false;
    }
    return true;
  }

  return {
    cambiarComercio(nuevoId) {
      comercioActivo = String(nuevoId || '');
      secuenciaEmitida += 1;
      seqGlobalAplicada = secuenciaEmitida;
      revGlobalAplicada = 0;
      estGlobalAplicada = 0;
      revPorProducto.clear();
      seqPorProducto.clear();
      return comercioActivo;
    },
    iniciar(idComercio, tipo = 'global') {
      const id = String(idComercio || '');
      if (id !== comercioActivo) return null;
      secuenciaEmitida += 1;
      return { comercioId: id, seq: secuenciaEmitida, tipo };
    },
    iniciarPuntual(idComercio) {
      return this.iniciar(idComercio, 'puntual');
    },
    verificar(ticket, rev = 0, est = 0) {
      return validarGlobalSinMutar(ticket, rev, est);
    },
    puedeAplicar(ticket, rev = 0, est = 0, productos = null) {
      if (!validarGlobalSinMutar(ticket, rev, est)) return false;
      const revNum = Number.isFinite(Number(rev)) ? Number(rev) : 0;
      const estNum = Number.isFinite(Number(est)) ? Number(est) : 0;
      if (ticket.seq > seqGlobalAplicada) seqGlobalAplicada = ticket.seq;
      if (revNum > revGlobalAplicada) revGlobalAplicada = revNum;
      if (estNum > estGlobalAplicada) estGlobalAplicada = estNum;
      if (Array.isArray(productos)) {
        for (const p of productos) {
          const id = String(p?.id_prod || p?.id || '');
          if (!id) continue;
          const rItem = Number.isFinite(Number(p?.disponibilidad_rev)) ? Number(p.disponibilidad_rev) : 0;
          if (rItem > (revPorProducto.get(id) || 0)) revPorProducto.set(id, rItem);
        }
      }
      return true;
    },
    puedeAplicarPuntual(ticket, itemsMap = {}) {
      if (!validarPuntualSinMutar(ticket, itemsMap)) return false;
      for (const [idProd, item] of Object.entries(itemsMap || {})) {
        const id = String(idProd || '');
        if (!id) continue;
        const rItem = Number.isFinite(Number(item?.disponibilidad_rev)) ? Number(item.disponibilidad_rev) : 0;
        if (rItem > (revPorProducto.get(id) || 0)) revPorProducto.set(id, rItem);
        if (ticket.seq > (seqPorProducto.get(id) || 0)) seqPorProducto.set(id, ticket.seq);
      }
      // Nunca altera revGlobalAplicada, estGlobalAplicada ni seqGlobalAplicada
      return true;
    },
    revisionProducto(idProd) {
      return revPorProducto.get(String(idProd || '')) || 0;
    },
    estado() {
      return {
        comercioActivo,
        secuenciaEmitida,
        secuenciaAplicada: seqGlobalAplicada,
        revAplicada: revGlobalAplicada,
        estAplicada: estGlobalAplicada,
        productosRastreados: revPorProducto.size,
      };
    },
  };
}

export function coberturaMapaDemostrable(productosCache, mapaPreciosRaiz, estRevRemota = 0, estRevCache = 0) {
  if (estRevRemota > estRevCache) return false;
  if (!mapaPreciosRaiz || typeof mapaPreciosRaiz !== 'object' || Array.isArray(mapaPreciosRaiz)) return false;
  const clavesMapa = Object.keys(mapaPreciosRaiz);
  if (clavesMapa.length === 0) return false;
  if (!Array.isArray(productosCache) || productosCache.length === 0) return false;
  if (clavesMapa.length !== productosCache.length) return false;
  const setMapa = new Set(clavesMapa);
  for (const p of productosCache) {
    const idP = String(p?.id_prod || p?.id || '');
    if (!idP || !setMapa.has(idP)) return false;
  }
  return true;
}

export async function resolverCatalogoPublico({
  idNegocio,
  filtros = {},
  storage,
  online = true,
  infoNegocio = null,
  getDetails,
  fetchJson,
  leerProyeccionFirestore,
  controlador = null,
  ticket = null,
  ahoraMs = Date.now(),
}) {
  const idStr = String(idNegocio || '');
  const revalidarPorVersiones = Boolean(filtros && filtros.revalidarPorVersiones);
  const forzarNube = Boolean(filtros && (filtros.forzarNube || filtros.reconexion || filtros.consultarProyeccion));
  const tienePaginacion = Boolean(filtros && filtros.startAfterDoc);

  const estadoCache = leerCachePublica(storage, idStr, { desconectado: !online });

  try {
    // R3: Evitar doble lectura del documento raíz cuando ya fue obtenido en la misma operación
    const infoLocal = (infoNegocio && infoNegocio.success && infoNegocio.vigente !== false)
      ? infoNegocio
      : await getDetails(idStr, { forzarRed: (forzarNube || revalidarPorVersiones) && online });
    if (!infoLocal || !infoLocal.success || infoLocal.vigente === false) {
      throw new Error(infoLocal?.error || 'No se pudo rutear el catalogo.');
    }

    const dataNeg = infoLocal.data || {};
    const mapaPreciosRaiz = dataNeg.mapa_precios && typeof dataNeg.mapa_precios === 'object' && !Array.isArray(dataNeg.mapa_precios)
      ? dataNeg.mapa_precios
      : null;
    const versionRemota = dataNeg.catalogo_version ? String(dataNeg.catalogo_version) : null;
    const dispRevRemota = Number.isFinite(Number(dataNeg.disponibilidad_version)) ? Number(dataNeg.disponibilidad_version) : 0;
    const estRevRemota = Number.isFinite(Number(dataNeg.catalogo_estructura_rev)) ? Number(dataNeg.catalogo_estructura_rev) : 0;
    const preciosRevRemota = Number.isFinite(Number(dataNeg.precios_version)) ? Number(dataNeg.precios_version) : 0;
    const urlJsonCatalogo = typeof dataNeg.catalogo_json_url === 'string' && dataNeg.catalogo_json_url.trim()
      ? dataNeg.catalogo_json_url.trim()
      : null;

    // CAPA 1: Caché pública en formato actual, con cobertura demostrable de estructura y disponibilidad
    if (estadoCache.valida && !tienePaginacion && !forzarNube) {
      const versionCoincide = Boolean(versionRemota && estadoCache.catalogo_version === versionRemota);
      const estructuraCoincide = estRevRemota <= estadoCache.estructura_rev;
      const sinCambioDisp = dispRevRemota <= estadoCache.disponibilidad_rev && estructuraCoincide;
      const sinCambioPrecios = preciosRevRemota <= (estadoCache.precios_rev || 0);
      const cubiertaPorMapa = estructuraCoincide && coberturaMapaDemostrable(
        estadoCache.productos,
        mapaPreciosRaiz,
        estRevRemota,
        estadoCache.estructura_rev,
      );
      const dispCubierta = (sinCambioDisp && sinCambioPrecios) || cubiertaPorMapa;

      if (!online || (versionCoincide && dispCubierta)) {
        const soloSinCambios = Boolean(online && versionCoincide && sinCambioDisp && sinCambioPrecios);
        const hidratados = soloSinCambios
          ? sanitizarListaPublica(estadoCache.productos)
          : fusionarMapaPreciosYDisponibilidad(estadoCache.productos, mapaPreciosRaiz, {
              soloPublico: true,
              desconectado: !online,
            });
        if (hidratados.length > 0 || (online && versionCoincide && sinCambioDisp)) {
          const revPersistir = online && dispCubierta
            ? Math.max(estadoCache.disponibilidad_rev, dispRevRemota)
            : estadoCache.disponibilidad_rev;
          const estPersistir = online && estructuraCoincide
            ? Math.max(estadoCache.estructura_rev, estRevRemota)
            : estadoCache.estructura_rev;
          const preciosPersistir = online && dispCubierta
            ? Math.max(estadoCache.precios_rev || 0, preciosRevRemota)
            : (estadoCache.precios_rev || 0);

          const resWrite = escribirCachePublica(storage, idStr, hidratados, {
            catalogoVersion: versionRemota || estadoCache.catalogo_version,
            disponibilidadRev: revPersistir,
            estructuraRev: estPersistir,
            preciosRev: preciosPersistir,
            desconectado: !online,
            controlador,
            ticket,
            ahoraMs,
          });
          if (resWrite.descartada) {
            return { success: false, descartada: true, vigente: false, data: [], razon: resWrite.razon };
          }
          const origenCache = revalidarPorVersiones
            ? (soloSinCambios ? 'cache_revalidado' : 'cache_delta_mapa')
            : 'cache';
          return {
            success: true,
            vigente: Boolean(online),
            data: resWrite.productos,
            ultimoDoc: null,
            desdeCache: true,
            offline: !online,
            porConfirmar: !online,
            origen: origenCache,
            lecturasProductos: 0,
            disponibilidad_rev: revPersistir,
            estructura_rev: estPersistir,
            precios_rev: preciosPersistir,
          };
        }
      }
    }

    // CAPA 2: JSON estático en Storage CDN
    if (urlJsonCatalogo && online && !tienePaginacion && !forzarNube && typeof fetchJson === 'function') {
      try {
        const sep = urlJsonCatalogo.indexOf('?') !== -1 ? '&' : '?';
        const paqueteJson = await fetchJson(urlJsonCatalogo + sep + 'v=' + encodeURIComponent(versionRemota || String(ahoraMs)));
        if (paqueteJson && typeof paqueteJson === 'object' && !paqueteJson.n) {
          const arrayBase = Array.isArray(paqueteJson) ? paqueteJson : (Array.isArray(paqueteJson.p) ? paqueteJson.p : null);
          if (arrayBase) {
            const jsonRev = Number.isFinite(Number(paqueteJson.v)) ? Number(paqueteJson.v) : 0;
            const limpiosBase = sanitizarListaPublica(arrayBase);
            const estCubierta = estRevRemota <= jsonRev;
            const dispCubiertaJson =
              (dispRevRemota <= jsonRev && estCubierta) ||
              (estCubierta && coberturaMapaDemostrable(limpiosBase, mapaPreciosRaiz, estRevRemota, jsonRev));

            if (dispCubiertaJson) {
              const limpiosJson = fusionarMapaPreciosYDisponibilidad(limpiosBase, mapaPreciosRaiz, { soloPublico: true });
              if (limpiosJson.length > 0) {
                const revFinal = Math.max(jsonRev, dispRevRemota);
                const estFinal = Math.max(jsonRev, estRevRemota);
                const resWrite = escribirCachePublica(storage, idStr, limpiosJson, {
                  catalogoVersion: versionRemota,
                  disponibilidadRev: revFinal,
                  estructuraRev: estFinal,
                  controlador,
                  ticket,
                  ahoraMs,
                });
                if (resWrite.descartada) {
                  return { success: false, descartada: true, vigente: false, data: [], razon: resWrite.razon };
                }
                return {
                  success: true,
                  vigente: true,
                  data: resWrite.productos,
                  ultimoDoc: null,
                  desdeJsonCDN: true,
                  origen: 'cdn_json',
                  disponibilidad_rev: revFinal,
                  estructura_rev: estFinal,
                };
              }
            }
          }
        }
      } catch {}
    }

    // CAPA 3: Proyección autoritativa en Firestore
    const resFs = await leerProyeccionFirestore(dataNeg, filtros);
    const crudosFs = Array.isArray(resFs?.docs) ? resFs.docs : [];

    if (resFs && resFs.vigente === false) {
      const respaldo = leerCachePublica(storage, idStr, { vigenciaDesconocida: true });
      const fallback = respaldo.productos.length > 0 ? respaldo.productos : marcarListaPorConfirmar(crudosFs);
      return {
        success: fallback.length > 0,
        vigente: false,
        porConfirmar: true,
        offline: true,
        desdeCache: true,
        data: fallback,
        ultimoDoc: null,
        origen: 'respaldo_no_vigente',
        error: resFs.error || 'No se pudo confirmar disponibilidad vigente en servidor.',
      };
    }

    const resultados = sanitizarListaPublica(crudosFs);
    const maxRevDocs = resultados.reduce((acc, it) => Math.max(acc, Number(it.disponibilidad_rev || 0)), dispRevRemota);

    if (!tienePaginacion) {
      const resWrite = escribirCachePublica(storage, idStr, resultados, {
        catalogoVersion: versionRemota,
        disponibilidadRev: maxRevDocs,
        estructuraRev: estRevRemota,
        preciosRev: preciosRevRemota,
        controlador,
        ticket,
        ahoraMs,
      });
      if (resWrite.descartada) {
        return { success: false, descartada: true, vigente: false, data: [], razon: resWrite.razon };
      }
      return {
        success: true,
        vigente: true,
        data: resWrite.productos,
        ultimoDoc: resFs?.ultimoDoc || null,
        desdeCache: false,
        origen: 'proyeccion_firestore',
        disponibilidad_rev: maxRevDocs,
        estructura_rev: estRevRemota,
      };
    }

    if (controlador && ticket && !controlador.puedeAplicar(ticket, maxRevDocs, estRevRemota, resultados)) {
      return { success: false, descartada: true, vigente: false, data: [], razon: 'controlador_descarto' };
    }

    return {
      success: true,
      vigente: true,
      data: resultados,
      ultimoDoc: resFs?.ultimoDoc || null,
      desdeCache: false,
      origen: 'proyeccion_firestore',
      disponibilidad_rev: maxRevDocs,
      estructura_rev: estRevRemota,
    };
  } catch (e) {
    const respaldo = leerCachePublica(storage, idStr, { vigenciaDesconocida: true });
    if (respaldo.productos.length > 0) {
      return {
        success: true,
        vigente: false,
        data: respaldo.productos,
        ultimoDoc: null,
        desdeCache: true,
        offline: true,
        porConfirmar: true,
        origen: 'respaldo_error',
        error: e?.message || String(e),
      };
    }
    return {
      success: false,
      vigente: false,
      data: [],
      error: 'Error obteniendo productos',
      details: e?.message || String(e),
    };
  }
}

/**
 * G1 + G3 + P1: Valida en servidor ÚNICAMENTE los IDs del carrito.
 * - Rechaza explícitamente > MAX_REFERENCIAS_PEDIDO (jamás hace slice silencioso).
 * - Valida cada producto contra su propia revisión individual (sin compararlo contra la revisión global).
 */
export async function validarItemsCarritoVigente({
  idNegocio,
  ids = [],
  online = true,
  leerProductoServidor,
  controlador = null,
  ticket = null,
}) {
  if (!online) {
    return { ok: false, vigente: false, offline: true, descartada: false, razon: 'sin_conexion', items: {}, lecturas: 0 };
  }
  const unicos = Array.from(new Set((Array.isArray(ids) ? ids : []).map((x) => String(x || '').trim()).filter(Boolean)));
  if (unicos.length === 0) {
    return { ok: false, vigente: false, offline: false, descartada: false, razon: 'carrito_vacio', items: {}, lecturas: 0 };
  }
  if (unicos.length > MAX_REFERENCIAS_PEDIDO) {
    return {
      ok: false,
      vigente: false,
      offline: false,
      descartada: false,
      razon: 'limite_referencias',
      limite: MAX_REFERENCIAS_PEDIDO,
      cantidad: unicos.length,
      items: {},
      lecturas: 0,
    };
  }
  if (typeof leerProductoServidor !== 'function') {
    return { ok: false, vigente: false, offline: false, descartada: false, razon: 'sin_lector', items: {}, lecturas: 0 };
  }

  try {
    const respuestas = await Promise.all(unicos.map(async (id) => ({ id, res: await leerProductoServidor(id) })));
    const items = {};
    for (const { id, res } of respuestas) {
      if (!res || res.vigente === false) {
        return {
          ok: false,
          vigente: false,
          offline: Boolean(res?.offline),
          descartada: false,
          razon: 'datos_no_vigentes',
          items: {},
          lecturas: unicos.length,
        };
      }
      if (!res.exists) {
        items[id] = {
          id_prod: id,
          eliminado: true,
          disponible: false,
          agotado: true,
          estado_disponibilidad: ESTADOS_DISPONIBILIDAD.AGOTADO,
        };
        continue;
      }
      const limpio = sanitizarProductoPublico({ id_prod: id, ...(res.data || {}) });
      if (!limpio) {
        items[id] = {
          id_prod: id,
          eliminado: true,
          disponible: false,
          agotado: true,
          estado_disponibilidad: ESTADOS_DISPONIBILIDAD.AGOTADO,
        };
        continue;
      }
      items[id] = limpio;
    }

    if (controlador && ticket) {
      const okCtrl = typeof controlador.puedeAplicarPuntual === 'function'
        ? controlador.puedeAplicarPuntual(ticket, items)
        : controlador.puedeAplicar(ticket, 0, 0);
      if (!okCtrl) {
        return {
          ok: false,
          vigente: false,
          offline: false,
          descartada: true,
          razon: 'respuesta_descartada',
          items: {},
          lecturas: unicos.length,
        };
      }
    }

    return {
      ok: true,
      vigente: true,
      offline: false,
      descartada: false,
      razon: 'ok',
      items,
      lecturas: unicos.length,
    };
  } catch (err) {
    return {
      ok: false,
      vigente: false,
      offline: false,
      descartada: false,
      razon: 'error_red',
      error: err?.message || String(err),
      items: {},
      lecturas: unicos.length,
    };
  }
}

/**
 * G2: Construye la huella determinista del presupuesto exacto (comercio, productos,
 * cantidades, precios unitarios, total y revisión por producto).
 */
export function construirHuellaPresupuesto({ comercioId = '', carrito = {}, items = {} }) {
  const ids = Object.keys(carrito || {})
    .filter((id) => Number(carrito[id]?.cant || 0) > 0)
    .sort();
  let total = 0;
  const lineas = [];
  for (const id of ids) {
    const cant = Math.round(Number(carrito[id].cant) * 1000) / 1000;
    const p = items[id] || {};
    const precio = Number.isFinite(Number(p.precio)) ? Math.max(0, Math.round(Number(p.precio))) : 0;
    const rev = Number.isFinite(Number(p.disponibilidad_rev)) ? Number(p.disponibilidad_rev) : 0;
    total += cant * precio;
    lineas.push([id, cant, precio, rev]);
  }
  total = Math.round(total * 100) / 100;
  const payload = {
    comercioId: String(comercioId || ''),
    total,
    lineas,
  };
  return {
    comercioId: payload.comercioId,
    total,
    lineas,
    huella: JSON.stringify(payload),
  };
}

/**
 * F3 + G2 + G3: Evaluación estricta de autorización antes de enviar un pedido formal.
 * - Exige <= MAX_REFERENCIAS_PEDIDO.
 * - Exige validación en servidor de TODOS los artículos del carrito (sin aprobar locales omitidos).
 * - Vincula cualquier aceptación de cambio de precio a la huella exacta del presupuesto.
 */
export function evaluarEnvioPedidoCheckout({
  comercioId = '',
  online = true,
  carrito = {},
  productosActuales = [],
  validacion = null,
  preciosAntes = {},
  presupuestoConfirmado = null,
}) {
  const idsCarrito = Object.keys(carrito || {}).filter((id) => Number(carrito[id]?.cant || 0) > 0);
  if (idsCarrito.length === 0) {
    return { permitido: false, motivo: 'carrito_vacio', puedeConsultarAsesor: false, agotados: [], porConfirmar: [], cambiosPrecio: [] };
  }
  if (idsCarrito.length > MAX_REFERENCIAS_PEDIDO) {
    return {
      permitido: false,
      motivo: 'limite_referencias',
      limite: MAX_REFERENCIAS_PEDIDO,
      cantidad: idsCarrito.length,
      puedeConsultarAsesor: false,
      agotados: [],
      porConfirmar: [],
      cambiosPrecio: [],
    };
  }
  if (!online) {
    return { permitido: false, motivo: 'sin_conexion', puedeConsultarAsesor: false, agotados: [], porConfirmar: idsCarrito, cambiosPrecio: [] };
  }
  if (!validacion || validacion.descartada === true) {
    return { permitido: false, motivo: 'respuesta_descartada', puedeConsultarAsesor: false, agotados: [], porConfirmar: idsCarrito, cambiosPrecio: [] };
  }
  if (validacion.razon === 'limite_referencias') {
    return {
      permitido: false,
      motivo: 'limite_referencias',
      limite: MAX_REFERENCIAS_PEDIDO,
      cantidad: idsCarrito.length,
      puedeConsultarAsesor: false,
      agotados: [],
      porConfirmar: [],
      cambiosPrecio: [],
    };
  }
  if (validacion.ok !== true || validacion.vigente !== true) {
    return { permitido: false, motivo: 'error_validacion', puedeConsultarAsesor: true, agotados: [], porConfirmar: idsCarrito, cambiosPrecio: [] };
  }

  const mapaActual = new Map();
  for (const p of Array.isArray(productosActuales) ? productosActuales : []) {
    if (p && p.id_prod) mapaActual.set(String(p.id_prod), p);
  }
  const tieneMapaVal = Boolean(validacion.items && typeof validacion.items === 'object');
  const mapaVal = tieneMapaVal ? validacion.items : null;

  const agotados = [];
  const porConfirmar = [];
  const cambiosPrecio = [];
  const itemsResueltos = {};

  for (const id of idsCarrito) {
    // G3: Si hubo validación por IDs, jamás aprobar un artículo que no fue consultado en servidor
    if (tieneMapaVal && !Object.hasOwn(mapaVal, id)) {
      porConfirmar.push(mapaActual.get(id)?.nombre || id);
      continue;
    }
    const p = (mapaVal && mapaVal[id]) || mapaActual.get(id) || null;
    if (!p || p.eliminado === true) {
      agotados.push(p?.nombre || mapaActual.get(id)?.nombre || id);
      continue;
    }
    const estado = resolverEstadoDisponibilidadPublica(p);
    itemsResueltos[id] = p;
    if (estado === ESTADOS_DISPONIBILIDAD.AGOTADO) {
      agotados.push(p.nombre || id);
    } else if (estado !== ESTADOS_DISPONIBILIDAD.DISPONIBLE) {
      porConfirmar.push(p.nombre || id);
    } else {
      const precioPrevio = carrito[id]?.precioAceptado !== undefined
        ? Number(carrito[id].precioAceptado)
        : (preciosAntes[id] !== undefined ? Number(preciosAntes[id]) : undefined);
      if (precioPrevio !== undefined && Number.isFinite(precioPrevio) && Number(p.precio) !== precioPrevio) {
        cambiosPrecio.push({
          id_prod: id,
          nombre: p.nombre || id,
          precioAnterior: precioPrevio,
          precioVigente: Number(p.precio),
        });
      }
    }
  }

  if (agotados.length > 0) {
    return { permitido: false, motivo: 'agotados', puedeConsultarAsesor: false, agotados, porConfirmar, cambiosPrecio };
  }
  if (porConfirmar.length > 0) {
    return { permitido: false, motivo: 'por_confirmar', puedeConsultarAsesor: true, agotados, porConfirmar, cambiosPrecio };
  }

  const presupuestoActual = construirHuellaPresupuesto({
    comercioId,
    carrito,
    items: itemsResueltos,
  });

  // G2: Aceptación únicamente válida si la huella exacta coincide (comercio, líneas, precios, total y rev)
  if (cambiosPrecio.length > 0) {
    const huellaConf = typeof presupuestoConfirmado === 'string'
      ? presupuestoConfirmado
      : (presupuestoConfirmado && typeof presupuestoConfirmado === 'object' ? presupuestoConfirmado.huella : null);
    const coincideHuella = Boolean(
      huellaConf &&
      huellaConf === presupuestoActual.huella &&
      (typeof presupuestoConfirmado === 'string' || (
        String(presupuestoConfirmado.comercioId || '') === presupuestoActual.comercioId &&
        Number(presupuestoConfirmado.total) === presupuestoActual.total
      ))
    );
    if (!coincideHuella) {
      return {
        permitido: false,
        requiereConfirmacionPrecio: true,
        motivo: 'cambio_precio',
        puedeConsultarAsesor: false,
        agotados: [],
        porConfirmar: [],
        cambiosPrecio,
        presupuestoPropuesto: presupuestoActual,
        itemsValidados: itemsResueltos,
      };
    }
  }

  return {
    permitido: true,
    motivo: 'ok',
    puedeConsultarAsesor: false,
    agotados: [],
    porConfirmar: [],
    cambiosPrecio: [],
    presupuestoConfirmado: presupuestoActual,
    itemsValidados: itemsResueltos,
  };
}

/**
 * H2: Crea una copia profunda e inmutable del presupuesto validado y confirmado.
 * Tanto el mensaje convencional como Pedido GEOKATU se construyen exclusivamente desde aquí.
 */
export function crearPresupuestoInmutable({
  comercioId = '',
  carrito = {},
  itemsValidados = {},
  nombreCliente = '',
  notas = '',
  userLat = null,
  userLng = null,
}) {
  const ids = Object.keys(carrito || {})
    .filter((id) => Number(carrito[id]?.cant || 0) > 0)
    .sort();
  let total = 0;
  const lineas = [];
  for (const id of ids) {
    const cant = Math.round(Number(carrito[id].cant) * 1000) / 1000;
    const prod = itemsValidados[id];
    if (!prod) throw new Error('ITEM_NO_VALIDADO:' + id);
    const precio = Number.isFinite(Number(prod.precio)) ? Math.max(0, Math.round(Number(prod.precio))) : 0;
    const rev = Number.isFinite(Number(prod.disponibilidad_rev)) ? Number(prod.disponibilidad_rev) : 0;
    const subtotal = Math.round(cant * precio * 100) / 100;
    total += subtotal;
    lineas.push(
      Object.freeze({
        id_prod: id,
        nombre: String(prod.nombre || 'Producto'),
        cant,
        precio,
        disponibilidad_rev: rev,
        subtotal,
      }),
    );
  }
  total = Math.round(total * 100) / 100;
  const { huella } = construirHuellaPresupuesto({ comercioId, carrito, items: itemsValidados });
  return Object.freeze({
    comercioId: String(comercioId || ''),
    huella,
    total,
    nombreCliente: String(nombreCliente || '').trim(),
    notas: String(notas || '').trim(),
    userLat: userLat != null && Number.isFinite(Number(userLat)) ? Number(userLat) : null,
    userLng: userLng != null && Number.isFinite(Number(userLng)) ? Number(userLng) : null,
    lineas: Object.freeze(lineas),
  });
}

/**
 * H2: Verifica justo antes de abrir WhatsApp que el comercio, los artículos, cantidades
 * y la huella sigan coincidiendo exactamente con el presupuesto inmutable confirmado.
 */
export function verificarPresupuestoVigenteParaEnvio({
  presupuestoInmutable,
  comercioIdActual = '',
  carritoActual = {},
}) {
  if (!presupuestoInmutable || !Array.isArray(presupuestoInmutable.lineas) || !presupuestoInmutable.lineas.length) {
    return { valido: false, motivo: 'presupuesto_invalido' };
  }
  if (String(comercioIdActual || '') !== presupuestoInmutable.comercioId) {
    return { valido: false, motivo: 'comercio_modificado' };
  }
  const idsAct = Object.keys(carritoActual || {})
    .filter((id) => Number(carritoActual[id]?.cant || 0) > 0)
    .sort();
  if (idsAct.length !== presupuestoInmutable.lineas.length) {
    return { valido: false, motivo: 'carrito_modificado_en_envio' };
  }
  const itemsDesdePresupuesto = {};
  for (let i = 0; i < presupuestoInmutable.lineas.length; i++) {
    const l = presupuestoInmutable.lineas[i];
    if (idsAct[i] !== l.id_prod) {
      return { valido: false, motivo: 'carrito_modificado_en_envio' };
    }
    const cantAct = Math.round(Number(carritoActual[l.id_prod].cant) * 1000) / 1000;
    if (cantAct !== l.cant) {
      return { valido: false, motivo: 'cantidad_modificada_en_envio' };
    }
    itemsDesdePresupuesto[l.id_prod] = { precio: l.precio, disponibilidad_rev: l.disponibilidad_rev };
  }
  const { huella, total } = construirHuellaPresupuesto({
    comercioId: comercioIdActual,
    carrito: carritoActual,
    items: itemsDesdePresupuesto,
  });
  if (huella !== presupuestoInmutable.huella || total !== presupuestoInmutable.total) {
    return { valido: false, motivo: 'huella_modificada_en_envio' };
  }
  return { valido: true, motivo: 'ok' };
}

/**
 * H2: Construye ambos mensajes (convencional y estructurado Pedido GEOKATU)
 * exclusivamente a partir del presupuesto inmutable sellado.
 */
export function construirMensajesDesdePresupuesto({
  presupuesto,
  nombreNegocio = 'Comercio',
  formatearMoneda = (n) => '$' + Math.round(Number(n) || 0).toLocaleString('es-CO'),
  usarFormatoEstructurado = false,
  nonce = '',
}) {
  let msg = 'Hola *' + (nombreNegocio || 'Comercio') + '*!  Quiero hacer este pedido desde Geokatu:\n\n';
  for (const l of presupuesto.lineas) {
    msg += '▪ ' + l.cant + 'x ' + l.nombre + ' (' + formatearMoneda(l.subtotal) + ')\n';
  }
  msg += '\n *TOTAL: ' + formatearMoneda(presupuesto.total) + '*\n';
  msg += ' Cliente: ' + presupuesto.nombreCliente + '\n';
  if (presupuesto.notas) msg += ' Nota: ' + presupuesto.notas + '\n';
  if (presupuesto.userLat != null && presupuesto.userLng != null) {
    msg += ' Ubicación: https://www.google.com/maps?q=' + presupuesto.userLat + ',' + presupuesto.userLng + '\n';
  }

  let estructurado = null;
  let lineasStr = '';
  let detalleStr = '';
  if (usarFormatoEstructurado) {
    const filas = presupuesto.lineas.map((l) => [l.id_prod, l.cant, l.precio]);
    detalleStr = [
      presupuesto.nombreCliente,
      presupuesto.notas,
      presupuesto.userLat != null && presupuesto.userLng != null ? ('GPS ' + presupuesto.userLat + ',' + presupuesto.userLng) : '',
    ]
      .filter(Boolean)
      .join(' · ')
      .replace(/[\r\n]+/g, ' ');
    if (
      filas.length &&
      filas.length <= MAX_REFERENCIAS_PEDIDO &&
      detalleStr.length <= 350 &&
      filas.every(([id, q, p]) => /^[a-zA-Z0-9_-]{1,96}$/.test(id) && q >= 0.001 && q <= 999 && Number.isSafeInteger(p) && p > 0)
    ) {
      lineasStr = filas.map((r) => r.join(':')).join(',');
      if (nonce) {
        const codigo = 'Pedido GEOKATU ' + nonce + '\n' + lineasStr + '\n' + detalleStr;
        if (codigo.length <= 1600) estructurado = codigo;
      }
    }
  }

  return {
    mensajeConvencional: msg,
    mensajeEstructurado: estructurado,
    mensajeFinal: estructurado || msg,
    lineasStr,
    detalleStr,
  };
}

export function construirMensajeConsultaAsesor({ nombreNegocio = 'Comercio', items = [], nombreCliente = '', notas = '' }) {
  let msg = `Hola *${nombreNegocio}*! Quiero *CONSULTAR disponibilidad* (sin pedido ni reserva confirmada) para:\n\n`;
  for (const it of Array.isArray(items) ? items : []) {
    msg += `▪ ${it.cant}x ${it.nombre || it.id_prod}\n`;
  }
  if (nombreCliente) msg += `\nCliente: ${nombreCliente}\n`;
  if (notas) msg += `Nota: ${notas}\n`;
  msg += '\n¿Me confirmas por favor si tienen existencias y precio vigente?';
  return msg;
}


// ============================================================================
// GK45.3.3-A (J1): Compilación autoritativa desde servidor con control de concurrencia
// ============================================================================
export function claveCatalogoPendiente(idNegocio) {
  return 'geokatu_catalogo_pendiente_' + String(idNegocio);
}

function normalizarRevEstructural(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  return String(valor);
}

function marcarPendienteCompilacion(storage, idStr, detalle) {
  if (!storage) return;
  try {
    storage.setItem(
      claveCatalogoPendiente(idStr),
      JSON.stringify({
        pendiente: true,
        comercioId: idStr,
        motivo: detalle?.motivo || 'pendiente',
        actualizado_en_ms: Number(detalle?.ahoraMs) || Date.now(),
      }),
    );
  } catch {}
}

function limpiarPendienteCompilacion(storage, idStr) {
  if (!storage) return;
  try {
    storage.removeItem(claveCatalogoPendiente(idStr));
  } catch {}
}

/**
 * Compila y publica catalogo_base.json usando exclusivamente el servidor como fuente de autoridad.
 * Prohibido acreditar una lista de localStorage con una catalogo_estructura_rev remota.
 * Si hay desconexión, lectura incompleta, conflicto concurrente o reintentos agotados,
 * conserva el último catálogo válido y marca actualización pendiente.
 */
function normalizarRevNumerica(v) {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function extraerRevisionesCatalogo(data = {}) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    catalogo_version: normalizarRevNumerica(d.catalogo_version),
    catalogo_estructura_rev: normalizarRevEstructural(d.catalogo_estructura_rev),
    disponibilidad_version: normalizarRevNumerica(d.disponibilidad_version),
    precios_version: normalizarRevNumerica(d.precios_version),
  };
}

function detectarCambioRevisiones(inicial, actual) {
  if (actual.catalogo_version !== inicial.catalogo_version) return 'catalogo_version_cambio';
  if (actual.catalogo_estructura_rev !== inicial.catalogo_estructura_rev) return 'revision_estructural_cambio';
  if (actual.disponibilidad_version !== inicial.disponibilidad_version) return 'disponibilidad_version_cambio';
  if (actual.precios_version !== inicial.precios_version) return 'precios_version_cambio';
  return null;
}

function maxRevisionNumerica(revs) {
  const estNum = revs.catalogo_estructura_rev !== null && Number.isFinite(Number(revs.catalogo_estructura_rev))
    ? Number(revs.catalogo_estructura_rev)
    : 0;
  return Math.max(
    revs.catalogo_version || 0,
    revs.disponibilidad_version || 0,
    revs.precios_version || 0,
    estNum,
  );
}

export function calcularRetencionVersionesJson(historialPrevio, rutaPrevia, rutaNueva, conservarVersiones = 3) {
  const tope = Math.max(1, Math.min(Number(conservarVersiones) || 3, 10));
  const ordenadas = [];
  const vistas = new Set();
  const agregar = (r) => {
    const s = typeof r === 'string' ? r.trim() : '';
    if (!s || vistas.has(s)) return;
    vistas.add(s);
    ordenadas.push(s);
  };
  agregar(rutaNueva);
  agregar(rutaPrevia);
  if (Array.isArray(historialPrevio)) {
    for (const item of historialPrevio) agregar(item);
  }
  return {
    conservadas: ordenadas.slice(0, tope),
    obsoletas: ordenadas.slice(tope),
  };
}

export async function compilarYPublicarCatalogoAutoritativo({
  idNegocio,
  estaEnLinea = () => true,
  leerRaizServidor,
  leerProductosServidor,
  subirJson,
  eliminarJsonHuerfano = async () => {},
  eliminarVersionesAntiguas = null,
  publicarEnTransaccion,
  storageLocal = null,
  esProductoValido = () => true,
  maxIntentos = 3,
  tamanoPagina = 500,
  conservarVersiones = 3,
  ahoraMs = () => Date.now(),
  generarNonce = () => Math.random().toString(36).slice(2, 10),
} = {}) {
  const idStr = String(idNegocio || '').trim();
  const lecturasEditorial = {
    estimadas: 0,
    raiz: 0,
    productos: 0,
    transaccion: 0,
    paginas: 0,
  };
  const totalLecturas = () => lecturasEditorial.raiz + lecturasEditorial.productos + lecturasEditorial.transaccion;

  const abortarConservando = (motivo, extra = {}) => {
    const ts = Number(ahoraMs()) || Date.now();
    if (extra.marcarPendiente !== false) {
      marcarPendienteCompilacion(storageLocal, idStr, { motivo, ahoraMs: ts });
    }
    lecturasEditorial.estimadas = totalLecturas();
    return {
      success: false,
      publicado: false,
      pendiente: extra.marcarPendiente !== false,
      conservoUltimoValido: true,
      motivo,
      intentos: extra.intentos || 0,
      reintentos: Math.max(0, (extra.intentos || 1) - 1),
      lecturasEditorial: { ...lecturasEditorial },
      ...(extra.error ? { error: extra.error } : {}),
    };
  };

  if (!idStr) return abortarConservando('comercio_invalido', { marcarPendiente: false });
  if (!estaEnLinea()) return abortarConservando('sin_conexion', { intentos: 0 });

  const topeIntentos = Math.max(1, Math.min(Number(maxIntentos) || 3, 5));

  for (let intento = 1; intento <= topeIntentos; intento++) {
    if (!estaEnLinea()) {
      return abortarConservando('sin_conexion', { intentos: intento });
    }

    // 1. Captura inicial de las 4 revisiones desde servidor (antes de paginar)
    let raizInicial;
    try {
      lecturasEditorial.raiz += 1;
      raizInicial = await leerRaizServidor();
    } catch (err) {
      return abortarConservando('error_lectura_raiz_inicial', { intentos: intento, error: err?.message });
    }
    if (!raizInicial || raizInicial.exists === false) {
      return abortarConservando('comercio_inexistente', { intentos: intento, marcarPendiente: false });
    }
    const dataInicial = raizInicial.data || {};
    const revsInicial = extraerRevisionesCatalogo(dataInicial);
    const revInicial = revsInicial.catalogo_estructura_rev;

    // 2. Lectura completa del catálogo desde servidor (jamás localStorage)
    let resProds;
    try {
      resProds = await leerProductosServidor({ tamanoPagina });
    } catch (err) {
      return abortarConservando('error_lectura_servidor', { intentos: intento, error: err?.message });
    }
    const docsSrv = Array.isArray(resProds?.docs) ? resProds.docs : null;
    const lecturasEsta = Number.isFinite(Number(resProds?.lecturas))
      ? Number(resProds.lecturas)
      : (docsSrv ? Math.max(1, docsSrv.length) : 0);
    lecturasEditorial.productos += lecturasEsta;
    lecturasEditorial.paginas += Number(resProds?.paginas || 1);

    // 3. Comprobar que la lectura se completó correctamente
    if (!resProds || resProds.completo !== true || !docsSrv) {
      return abortarConservando('lectura_incompleta', { intentos: intento });
    }

    // 4. Verificación post-paginación de las 4 revisiones desde servidor
    let raizFinal;
    try {
      lecturasEditorial.raiz += 1;
      raizFinal = await leerRaizServidor();
    } catch (err) {
      return abortarConservando('error_lectura_raiz_final', { intentos: intento, error: err?.message });
    }
    if (!raizFinal || raizFinal.exists === false) {
      return abortarConservando('comercio_inexistente', { intentos: intento, marcarPendiente: false });
    }
    const revsFinal = extraerRevisionesCatalogo(raizFinal.data || {});

    // 5. Si cualquiera de las 4 revisiones avanzó durante la paginación, descartar y reintentar
    const cambioPostPaginacion = detectarCambioRevisiones(revsInicial, revsFinal);
    if (cambioPostPaginacion) {
      if (intento < topeIntentos) continue;
      return abortarConservando('reintentos_agotados_cambio_concurrente', {
        intentos: intento,
        error: cambioPostPaginacion,
      });
    }

    // 6. Construir catálogo sanitizado y mapa_precios (sin campos privados)
    const activos = [];
    for (const item of docsSrv) {
      const raw = item && typeof item.data === 'function' ? item.data() : (item?.data || item);
      if (!raw || typeof raw !== 'object') continue;
      if (raw.eliminado === true || raw.activo === false) continue;
      const conId = { ...raw, id_prod: String(item?.id || raw.id_prod || '') };
      if (!conId.id_prod) continue;
      if (!esProductoValido(conId)) continue;
      const limpio = sanitizarProductoPublico(conId, { origenPrivadoDueno: true });
      if (limpio) activos.push(limpio);
    }

    const mapaPrecios = {};
    const limiteMapa = Math.min(activos.length, 1000);
    for (let i = 0; i < limiteMapa; i++) {
      const p = activos[i];
      mapaPrecios[p.id_prod] = [Number(p.precio) || 0, p.agotado ? 1 : 0];
    }

    const maxRevPrev = maxRevisionNumerica(revsInicial);
    const sello = Math.max(Number(ahoraMs()) || Date.now(), maxRevPrev + 1);
    const versionIndice = JSON.stringify([String(sello), revInicial]);
    const nonce = String(generarNonce() || '').replace(/[^a-zA-Z0-9_-]/g, '') || 'n0';
    const rutaVersionada = 'productos/' + idStr + '/catalogo_base_' + sello + '_' + nonce + '.json';

    const paqueteJson = {
      v: sello,
      id: idStr,
      catalogo_version: sello,
      catalogo_estructura_rev: revInicial !== null && /^\d+$/.test(revInicial) ? Number(revInicial) : revInicial,
      disponibilidad_version: sello,
      precios_version: sello,
      version_indice: versionIndice,
      fuente: 'servidor_autoritativo',
      total: activos.length,
      p: activos,
    };
    const jsonString = JSON.stringify(paqueteJson);

    // 7. Subir JSON versionado (jamás sobrescribe el objeto de una publicación más reciente)
    let subido;
    try {
      subido = await subirJson({
        ruta: rutaVersionada,
        contenido: jsonString,
        sello,
        nonce,
      });
    } catch (err) {
      const msgErr = String(err?.code || err?.message || '');
      const esPermiso = /unauthorized|permission|forbidden|403/i.test(msgErr);
      return abortarConservando(esPermiso ? 'error_permisos_storage' : 'error_subida_storage', {
        intentos: intento,
        error: err?.message || msgErr,
      });
    }
    const urlJson = subido?.url;
    const rutaSubida = subido?.ruta || rutaVersionada;
    if (!urlJson) {
      return abortarConservando('error_url_storage', { intentos: intento });
    }

    // 8. Publicar con control de concurrencia transaccional sobre las 4 revisiones (sin retrocesos)
    let resTx;
    try {
      resTx = await publicarEnTransaccion(async (tx) => {
        lecturasEditorial.transaccion += 1;
        const snapTx = await tx.leerRaiz();
        if (!snapTx || snapTx.exists === false) {
          return { ok: false, conflicto: 'comercio_inexistente' };
        }
        const dTx = snapTx.data || {};
        const revsTx = extraerRevisionesCatalogo(dTx);
        const verTx = revsTx.catalogo_version || 0;

        if (verTx >= sello || (revsInicial.catalogo_version !== null && revsTx.catalogo_version !== null && revsTx.catalogo_version > revsInicial.catalogo_version)) {
          return { ok: false, conflicto: 'publicacion_mas_reciente_existente', verTx };
        }
        const cambioTx = detectarCambioRevisiones(revsInicial, revsTx);
        if (cambioTx) {
          return { ok: false, conflicto: cambioTx, revsTx };
        }
        const maxRevTx = maxRevisionNumerica(revsTx);
        if (sello <= maxRevTx) {
          return { ok: false, conflicto: 'retroceso_version_bloqueado', maxRevTx };
        }

        const retencion = calcularRetencionVersionesJson(
          dTx.catalogo_json_historial,
          dTx.catalogo_json_ruta,
          rutaSubida,
          conservarVersiones,
        );

        await tx.escribirRaiz({
          catalogo_json_url: urlJson,
          catalogo_json_ruta: rutaSubida,
          catalogo_json_historial: retencion.conservadas,
          catalogo_version: sello,
          precios_version: Math.max(sello, revsTx.precios_version || 0),
          disponibilidad_version: Math.max(sello, revsTx.disponibilidad_version || 0),
          mapa_precios: mapaPrecios,
          fecha_actualizacion: new Date(sello).toISOString(),
        });
        return { ok: true, retencion };
      });
    } catch (err) {
      try { await eliminarJsonHuerfano(rutaSubida); } catch {}
      return abortarConservando('error_transaccion_publicacion', { intentos: intento, error: err?.message });
    }

    if (!resTx || !resTx.ok) {
      try { await eliminarJsonHuerfano(rutaSubida); } catch {}
      const reintentables = [
        'revision_estructural_cambio',
        'disponibilidad_version_cambio',
        'precios_version_cambio',
        'retroceso_version_bloqueado',
      ];
      if (reintentables.includes(resTx?.conflicto)) {
        if (intento < topeIntentos) continue;
        return abortarConservando('reintentos_agotados_conflicto_publicacion', {
          intentos: intento,
          error: resTx.conflicto,
        });
      }
      if (resTx?.conflicto === 'publicacion_mas_reciente_existente' || resTx?.conflicto === 'catalogo_version_cambio') {
        return abortarConservando('publicacion_obsoleta_descartada', {
          intentos: intento,
          marcarPendiente: false,
        });
      }
      return abortarConservando(resTx?.conflicto || 'conflicto_publicacion', { intentos: intento });
    }

    // 9. Limpieza selectiva de versiones históricas obsoletas (solo tras commit exitoso)
    const retencion = resTx.retencion || { conservadas: [rutaSubida], obsoletas: [] };
    const versionesLimpiadas = [];
    if (retencion.obsoletas.length > 0) {
      if (typeof eliminarVersionesAntiguas === 'function') {
        try {
          await eliminarVersionesAntiguas(retencion.obsoletas);
          versionesLimpiadas.push(...retencion.obsoletas);
        } catch {}
      } else {
        for (const rutaVieja of retencion.obsoletas) {
          try {
            await eliminarJsonHuerfano(rutaVieja);
            versionesLimpiadas.push(rutaVieja);
          } catch {}
        }
      }
    }

    // 10. Publicación coherente confirmada
    limpiarPendienteCompilacion(storageLocal, idStr);
    const estNum = revInicial !== null && Number.isFinite(Number(revInicial)) ? Number(revInicial) : 0;
    if (storageLocal) {
      try { storageLocal.setItem(claveCacheVer(idStr), String(sello)); } catch {}
      escribirCachePublica(storageLocal, idStr, activos, {
        catalogoVersion: sello,
        disponibilidadRev: sello,
        estructuraRev: estNum,
        preciosRev: sello,
        ahoraMs: sello,
      });
    }
    lecturasEditorial.estimadas = totalLecturas();
    return {
      success: true,
      publicado: true,
      pendiente: false,
      conservoUltimoValido: false,
      version: sello,
      catalogo_version: sello,
      catalogo_estructura_rev: paqueteJson.catalogo_estructura_rev,
      disponibilidad_version: sello,
      precios_version: sello,
      version_indice: versionIndice,
      url: urlJson,
      ruta: rutaSubida,
      total: activos.length,
      intentos: intento,
      reintentos: intento - 1,
      versionesConservadas: retencion.conservadas,
      versionesLimpiadas,
      lecturasEditorial: { ...lecturasEditorial },
    };
  }

  return abortarConservando('reintentos_agotados', { intentos: topeIntentos });
}
