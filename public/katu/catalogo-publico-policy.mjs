// GEOKATU · Política pura compartida de catálogo público, caché versionada y disponibilidad (GK45.2)
export const FORMATO_CACHE_PUBLICA = 'gk45_2_v1';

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

  // Rechazar tipos no booleanos (ej. "false" o "true") o estado desconocido
  if (p.disponible !== undefined && !tieneDisp) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  if (p.agotado !== undefined && !tieneAgot) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;
  if (p.estado_disponibilidad !== undefined && !tieneEstValido) return ESTADOS_DISPONIBILIDAD.POR_CONFIRMAR;

  // Contradicción explícita entre disponible y agotado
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

  // No inferir disponibilidad únicamente por ausencia de agotado o agotado === false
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

/**
 * Fusiona precio y disponibilidad por separado.
 * - Un precio nuevo por sí solo no modifica existencias ni estado de disponibilidad.
 * - Deriva disponible y agotado del mismo estado confirmado (jamás ambos true).
 * - Por defecto (soloPublico: true) devuelve objetos nuevos estrictamente saneados.
 */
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

export function escribirCachePublica(storage, idNegocio, productos, meta = {}) {
  const limpios = sanitizarListaPublica(productos, {
    desconectado: Boolean(meta.desconectado),
    vigenciaDesconocida: Boolean(meta.vigenciaDesconocida),
  });
  const sobre = {
    formato: FORMATO_CACHE_PUBLICA,
    comercioId: String(idNegocio),
    catalogo_version: meta.catalogoVersion ? String(meta.catalogoVersion) : null,
    disponibilidad_rev: Number.isFinite(Number(meta.disponibilidadRev)) ? Number(meta.disponibilidadRev) : 0,
    guardado_en_ms: Number.isFinite(Number(meta.ahoraMs)) ? Number(meta.ahoraMs) : Date.now(),
    productos: limpios,
  };
  let guardado = false;
  if (storage) {
    try {
      storage.setItem(claveCacheProds(idNegocio), JSON.stringify(sobre));
      if (sobre.catalogo_version) {
        storage.setItem(claveCacheVer(idNegocio), sobre.catalogo_version);
      } else {
        storage.removeItem(claveCacheVer(idNegocio));
      }
      guardado = true;
    } catch {
      invalidarCachePublica(storage, idNegocio);
    }
  }
  return { guardado, productos: limpios, sobre };
}

/**
 * Lee y valida la caché pública versionada.
 * - Si detecta formato heredado (array o formato antiguo) o comercio distinto,
 *   descarta el marcador de versión y migra/sanitiza o invalida la copia antes de devolver.
 */
export function leerCachePublica(storage, idNegocio, opciones = {}) {
  const idStr = String(idNegocio);
  if (!storage) {
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, razon: 'sin_storage' };
  }
  const claveP = claveCacheProds(idStr);
  const claveV = claveCacheVer(idStr);
  let cruda = null;
  try { cruda = storage.getItem(claveP); } catch { cruda = null; }
  if (!cruda) {
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, razon: 'ausente' };
  }

  let parsed;
  try {
    parsed = JSON.parse(cruda);
  } catch {
    invalidarCachePublica(storage, idStr);
    return { valida: false, migrada: false, productos: [], catalogo_version: null, disponibilidad_rev: 0, razon: 'corrupta' };
  }

  const esSobreActual =
    parsed &&
    typeof parsed === 'object' &&
    !Array.isArray(parsed) &&
    parsed.formato === FORMATO_CACHE_PUBLICA &&
    String(parsed.comercioId || '') === idStr &&
    Array.isArray(parsed.productos);

  if (!esSobreActual) {
    // Copia heredada o de otro comercio: eliminar marcador de versión y purgar campos privados
    try { storage.removeItem(claveV); } catch {}
    const origenLista = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.productos) ? parsed.productos : []);
    const saneados = sanitizarListaPublica(origenLista, { vigenciaDesconocida: true });
    if (saneados.length > 0 && (Array.isArray(parsed) || String(parsed?.comercioId || idStr) === idStr)) {
      escribirCachePublica(storage, idStr, saneados, {
        catalogoVersion: null,
        disponibilidadRev: 0,
        vigenciaDesconocida: true,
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
    razon: 'ok',
  };
}

export function crearControladorSincronizacion(idComercioInicial = '') {
  let comercioActivo = String(idComercioInicial || '');
  let secuenciaEmitida = 0;
  let secuenciaAplicada = 0;
  let revAplicada = 0;

  return {
    cambiarComercio(nuevoId) {
      comercioActivo = String(nuevoId || '');
      secuenciaEmitida += 1;
      secuenciaAplicada = secuenciaEmitida;
      revAplicada = 0;
      return comercioActivo;
    },
    iniciar(idComercio) {
      const id = String(idComercio || '');
      if (id !== comercioActivo) return null;
      secuenciaEmitida += 1;
      return { comercioId: id, seq: secuenciaEmitida };
    },
    puedeAplicar(ticket, rev = 0) {
      if (!ticket || ticket.comercioId !== comercioActivo) return false;
      if (ticket.seq < secuenciaAplicada) return false;
      const revNum = Number.isFinite(Number(rev)) ? Number(rev) : 0;
      if (revNum > 0 && revAplicada > 0 && revNum < revAplicada) return false;
      secuenciaAplicada = ticket.seq;
      if (revNum > revAplicada) revAplicada = revNum;
      return true;
    },
    estado() {
      return { comercioActivo, secuenciaEmitida, secuenciaAplicada, revAplicada };
    },
  };
}

/**
 * Orquestador puro de lectura pública de productos (D2 + E).
 * Usado por RadarService.obtenerProductosPublicos y verificado directamente en pruebas.
 */
export async function resolverCatalogoPublico({
  idNegocio,
  filtros = {},
  storage,
  online = true,
  getDetails,
  fetchJson,
  leerProyeccionFirestore,
  ahoraMs = Date.now(),
}) {
  const idStr = String(idNegocio || '');
  const forzarNube = Boolean(filtros && (filtros.forzarNube || filtros.reconexion || filtros.consultarProyeccion));
  const tienePaginacion = Boolean(filtros && filtros.startAfterDoc);

  // Migrar o validar caché heredada antes de cualquier uso
  const estadoCache = leerCachePublica(storage, idStr, { desconectado: !online });

  try {
    const infoLocal = await getDetails(idStr, { forzarRed: forzarNube && online });
    if (!infoLocal || !infoLocal.success) {
      throw new Error(infoLocal?.error || 'No se pudo rutear el catalogo.');
    }

    const dataNeg = infoLocal.data || {};
    const mapaPreciosRaiz = dataNeg.mapa_precios && typeof dataNeg.mapa_precios === 'object' ? dataNeg.mapa_precios : null;
    const versionRemota = dataNeg.catalogo_version ? String(dataNeg.catalogo_version) : null;
    const dispRevRemota = Number.isFinite(Number(dataNeg.disponibilidad_version)) ? Number(dataNeg.disponibilidad_version) : 0;
    const urlJsonCatalogo = typeof dataNeg.catalogo_json_url === 'string' && dataNeg.catalogo_json_url.trim()
      ? dataNeg.catalogo_json_url.trim()
      : null;

    // CAPA 1: Caché pública en formato actual, versión editorial coincidente y sin forzar proyección
    if (estadoCache.valida && !tienePaginacion && !forzarNube) {
      const versionCoincide = Boolean(versionRemota && estadoCache.catalogo_version === versionRemota);
      const dispCubierta = dispRevRemota <= estadoCache.disponibilidad_rev || Boolean(mapaPreciosRaiz);
      if (!online || (versionCoincide && dispCubierta)) {
        const hidratados = fusionarMapaPreciosYDisponibilidad(estadoCache.productos, mapaPreciosRaiz, {
          soloPublico: true,
          desconectado: !online,
        });
        if (hidratados.length > 0 || (online && versionCoincide)) {
          const { productos } = escribirCachePublica(storage, idStr, hidratados, {
            catalogoVersion: versionRemota || estadoCache.catalogo_version,
            disponibilidadRev: Math.max(estadoCache.disponibilidad_rev, dispRevRemota),
            desconectado: !online,
            ahoraMs,
          });
          return {
            success: true,
            data: productos,
            ultimoDoc: null,
            desdeCache: true,
            offline: !online,
            origen: 'cache',
            disponibilidad_rev: Math.max(estadoCache.disponibilidad_rev, dispRevRemota),
          };
        }
      }
    }

    // CAPA 2: JSON estático en Storage CDN (solo cuando NO se fuerza proyección autoritativa ni hay paginación)
    if (urlJsonCatalogo && online && !tienePaginacion && !forzarNube && typeof fetchJson === 'function') {
      try {
        const sep = urlJsonCatalogo.indexOf('?') !== -1 ? '&' : '?';
        const paqueteJson = await fetchJson(urlJsonCatalogo + sep + 'v=' + encodeURIComponent(versionRemota || String(ahoraMs)));
        if (paqueteJson && typeof paqueteJson === 'object' && !paqueteJson.n) {
          const arrayBase = Array.isArray(paqueteJson) ? paqueteJson : (Array.isArray(paqueteJson.p) ? paqueteJson.p : null);
          if (arrayBase) {
            const jsonRev = Number.isFinite(Number(paqueteJson.v)) ? Number(paqueteJson.v) : 0;
            const jsonDesactualizado = dispRevRemota > jsonRev && !mapaPreciosRaiz;
            if (!jsonDesactualizado) {
              const limpiosJson = fusionarMapaPreciosYDisponibilidad(arrayBase, mapaPreciosRaiz, { soloPublico: true });
              if (limpiosJson.length > 0) {
                const { productos } = escribirCachePublica(storage, idStr, limpiosJson, {
                  catalogoVersion: versionRemota,
                  disponibilidadRev: Math.max(jsonRev, dispRevRemota),
                  ahoraMs,
                });
                return {
                  success: true,
                  data: productos,
                  ultimoDoc: null,
                  desdeJsonCDN: true,
                  origen: 'cdn_json',
                  disponibilidad_rev: Math.max(jsonRev, dispRevRemota),
                };
              }
            }
          }
        }
      } catch {}
    }

    // CAPA 3: Proyección autoritativa en Firestore (catalogo_publico o franquicia)
    const resFs = await leerProyeccionFirestore(dataNeg, filtros);
    const crudosFs = Array.isArray(resFs?.docs) ? resFs.docs : [];
    const resultados = sanitizarListaPublica(crudosFs);

    if (!tienePaginacion) {
      // Catálogo vacío confirmado también sobrescribe la caché para retirar artículos anteriores
      const maxRevDocs = resultados.reduce((acc, it) => Math.max(acc, Number(it.disponibilidad_rev || 0)), dispRevRemota);
      const { productos } = escribirCachePublica(storage, idStr, resultados, {
        catalogoVersion: versionRemota,
        disponibilidadRev: maxRevDocs,
        ahoraMs,
      });
      return {
        success: true,
        data: productos,
        ultimoDoc: resFs?.ultimoDoc || null,
        desdeCache: false,
        origen: 'proyeccion_firestore',
        disponibilidad_rev: maxRevDocs,
      };
    }

    return {
      success: true,
      data: resultados,
      ultimoDoc: resFs?.ultimoDoc || null,
      desdeCache: false,
      origen: 'proyeccion_firestore',
      disponibilidad_rev: dispRevRemota,
    };
  } catch (e) {
    // Respaldo por error (D2.3): siempre saneado y marcado Por confirmar, jamás crudo
    const respaldo = leerCachePublica(storage, idStr, { vigenciaDesconocida: true });
    if (respaldo.productos.length > 0) {
      return {
        success: true,
        data: respaldo.productos,
        ultimoDoc: null,
        desdeCache: true,
        offline: true,
        porConfirmar: true,
        origen: 'respaldo_error',
      };
    }
    return {
      success: false,
      data: [],
      error: 'Error obteniendo productos',
      details: e?.message || String(e),
    };
  }
}
