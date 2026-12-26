// GEOKATU · Motor de Sincronizacion Firestore + AppCheck + Cola Offline para KATU (SA-12)
// Cero CDN extra, 0 PII de clientes finales, updateMask estricto en Directorio/{uid}.

import {
  FIRESTORE_BASE,
  esOrigenAutorizado,
  construirHeadersFirestore,
  decodificarDocumentoFirestore,
  suscribirSesionFirebase,
} from '../edt/v-edt-vivo-1/superapp-sync.mjs?v=sa12';

import {
  normalizarContextoNegocio,
  construirVariablesAgenteDesdeContexto,
} from './katu-bus.mjs?v=sa12';

import {
  WMS_COLA_KEY, claveWms, ambitoWms,
  normalizarProductoWms,
} from './katu-wms.mjs?v=sa12';

export const WA_PERFIL_STORAGE_KEY = 'geokatu_wa_perfil_v2_3';

// Campos seguros permitidos al actualizar Directorio/{uid} (NUNCA toca kyc_verificado, premium, estado_moderacion)
export const CAMPOS_SEGUROS_DIRECTORIO = Object.freeze([
  'nombre',
  'slogan',
  'nicho',
  'whatsapp',
  'direccion',
  'plus_code',
  'instagram',
  'horario_24h',
  'hora_inicio',
  'hora_fin',
  'tema',
  'color_primario',
  'sede_activa_id',
  'sede_activa_nombre',
  'actualizado_katu_ms',
]);

export function construirUrlPatchConMask(rutaRelativa, campos = []) {
  const qs = (Array.isArray(campos) ? campos : [])
    .filter((c) => typeof c === 'string' && c.trim())
    .map((c) => 'updateMask.fieldPaths=' + encodeURIComponent(c.trim()))
    .join('&');
  return qs ? `${FIRESTORE_BASE}/${rutaRelativa}?${qs}` : `${FIRESTORE_BASE}/${rutaRelativa}`;
}

export function serializarContextoADirectorio(ctxRaw = {}) {
  const c = normalizarContextoNegocio(ctxRaw);
  return {
    fields: {
      nombre: { stringValue: c.nombre },
      slogan: { stringValue: c.slogan },
      nicho: { stringValue: c.nicho },
      whatsapp: { stringValue: c.whatsapp },
      direccion: { stringValue: c.direccion },
      plus_code: { stringValue: c.plusCode },
      instagram: { stringValue: c.instagram },
      horario_24h: { booleanValue: Boolean(c.horario24h) },
      hora_inicio: { stringValue: c.horaInicio },
      hora_fin: { stringValue: c.horaFin },
      tema: { stringValue: c.tema },
      color_primario: { stringValue: c.colorPrimario },
      sede_activa_id: { stringValue: c.sedeActivaId },
      sede_activa_nombre: { stringValue: c.sedeActivaNombre },
      actualizado_katu_ms: { integerValue: String(Math.max(1, Math.round(Number(c.actualizadoEnMs || Date.now())))) },
    },
  };
}

export function deserializarDirectorioAContexto(docData, fallback = {}) {
  if (!docData || typeof docData !== 'object') return null;
  return normalizarContextoNegocio({
    ...fallback,
    nombre: docData.nombre ?? fallback.nombre,
    slogan: docData.slogan ?? fallback.slogan,
    nicho: docData.nicho ?? fallback.nicho,
    whatsapp: docData.whatsapp ?? fallback.whatsapp,
    direccion: docData.direccion ?? fallback.direccion,
    plusCode: docData.plus_code ?? docData.plusCode ?? fallback.plusCode,
    instagram: docData.instagram ?? fallback.instagram,
    horario24h: docData.horario_24h ?? fallback.horario24h,
    horaInicio: docData.hora_inicio ?? fallback.horaInicio,
    horaFin: docData.hora_fin ?? fallback.horaFin,
    tema: docData.tema ?? fallback.tema,
    colorPrimario: docData.color_primario ?? fallback.colorPrimario,
    sedeActivaId: docData.sede_activa_id ?? fallback.sedeActivaId,
    sedeActivaNombre: docData.sede_activa_nombre ?? fallback.sedeActivaNombre,
    actualizadoEnMs: Number(docData.actualizado_katu_ms || fallback.actualizadoEnMs || 0),
  });
}

export function serializarOperarioFirestore(op = {}) {
  return {
    fields: {
      id: { stringValue: String(op.id || '') },
      nombre: { stringValue: String(op.nombre || '') },
      telefono: { stringValue: String(op.telefono || '') },
      rol: { stringValue: String(op.rol || 'cajero') },
      pin: { stringValue: String(op.pin || '') },
      sede_id: { stringValue: String(op.sedeId || 'principal') },
      horario: { stringValue: String(op.horario || '') },
      activo: { booleanValue: op.activo !== false },
      actualizado_en_ms: { integerValue: String(Math.max(1, Math.round(Number(op.actualizadoEnMs || Date.now())))) },
    },
  };
}

export function serializarSedeFirestore(sede = {}) {
  return {
    fields: {
      id: { stringValue: String(sede.id || '') },
      nombre: { stringValue: String(sede.nombre || '') },
      tipo: { stringValue: String(sede.tipo || 'piso_venta') },
      direccion: { stringValue: String(sede.direccion || '') },
      activa: { booleanValue: sede.activa !== false },
    },
  };
}

export function serializarProductoWmsFirestore(prodRaw = {}) {
  const p = normalizarProductoWms(prodRaw);
  return {
    fields: {
      id: { stringValue: p.id },
      sku: { stringValue: p.sku },
      nombre: { stringValue: p.nombre },
      categoria: { stringValue: p.categoria },
      precio: { integerValue: String(p.precio) },
      stock_piso: { doubleValue: p.stockPiso },
      stock_bodega: { doubleValue: p.stockBodega },
      stock_total: { doubleValue: p.stockTotal },
      stock_actual: { doubleValue: p.stockTotal },
      stock_piso_venta: { doubleValue: p.stockPiso },
      minimo: { doubleValue: p.minimo },
      ubicacion: { stringValue: p.ubicacion },
      sede_id: { stringValue: p.sedeId },
      actualizado_en_ms: { integerValue: String(Math.max(1, Math.round(Number(p.actualizadoEnMs || Date.now())))) },
    },
  };
}

export function serializarKardexFirestore(mov = {}) {
  return {
    fields: {
      id: { stringValue: String(mov.id || '') },
      producto_id: { stringValue: String(mov.productoId || '') },
      sku: { stringValue: String(mov.sku || '') },
      nombre: { stringValue: String(mov.nombre || '') },
      tipo: { stringValue: String(mov.tipo || '') },
      zona: { stringValue: String(mov.zona || '') },
      cantidad: { doubleValue: Number(mov.cantidad || 0) || 0 },
      causa: { stringValue: String(mov.causa || '') },
      nota: { stringValue: String(mov.nota || '') },
      saldo_piso: { doubleValue: Number(mov.saldoPiso || 0) || 0 },
      saldo_bodega: { doubleValue: Number(mov.saldoBodega || 0) || 0 },
      saldo_total: { doubleValue: Number(mov.saldoTotal || 0) || 0 },
      timestamp_ms: { integerValue: String(Math.max(1, Math.round(Number(mov.timestampMs || Date.now())))) },
    },
  };
}

/**
 * Empuja variables_negocio del contexto KATU al perfil local del Agente WhatsApp CMV
 * sin sobreescribir respuestas, tonos ni preguntas ya entrenadas.
 */
export function aplicarContextoAPerfilWhatsApp(ctxRaw = {}, storage = globalThis.localStorage) {
  const vars = construirVariablesAgenteDesdeContexto(ctxRaw);
  try {
    const raw = storage?.getItem(WA_PERFIL_STORAGE_KEY);
    const actual = raw ? JSON.parse(raw) : {};
    const base = actual && typeof actual === 'object' ? actual : {};
    const varsPrev = base.variables_negocio && typeof base.variables_negocio === 'object' ? base.variables_negocio : {};
    const fusion = {
      ...base,
      nombre_negocio: vars.nombre_negocio || base.nombre_negocio || '',
      variables_negocio: {
        ...varsPrev,
        ...vars,
      },
      actualizado_desde_katu_ms: Date.now(),
    };
    storage?.setItem(WA_PERFIL_STORAGE_KEY, JSON.stringify(fusion));
    return { ok: true, variables: fusion.variables_negocio };
  } catch {
    return { ok: false, variables: vars };
  }
}

// Cola offline WMS (Outbox)
export function cargarColaWmsLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(claveWms(WMS_COLA_KEY));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function guardarColaWmsLocal(cola, storage = globalThis.localStorage) {
  const clean = (Array.isArray(cola) ? cola : []);
  try {
    storage?.setItem(claveWms(WMS_COLA_KEY), JSON.stringify(clean));
  } catch {
    // Ignorar cuota
  }
  return clean;
}

export function encolarOperacionWms(operacion, storage = globalThis.localStorage) {
  if (!operacion || typeof operacion !== 'object' || !operacion.tipo) return cargarColaWmsLocal(storage);
  const cola = cargarColaWmsLocal(storage);
  // Deduplicar si es el mismo upsert de producto
  const filtrada =
    operacion.tipo === 'producto_upsert' && operacion.id
      ? cola.filter((op) => !(op.tipo === 'producto_upsert' && op.id === operacion.id))
      : cola;
  filtrada.push({
    ...operacion,
    operacionId: crypto.randomUUID(),
    soloStock: !!operacion.soloStock && !cola.some(o=>o.tipo==='producto_upsert'&&o.id===operacion.id&&!o.soloStock),
    encoladoMs: Date.now(),
  });
  return guardarColaWmsLocal(filtrada, storage);
}

export function fusionarInventariosWms(localList = [], remoteList = [], colaPendiente = []) {
  const dirtyIds = new Set(
    (Array.isArray(colaPendiente) ? colaPendiente : [])
      .filter((op) => op.tipo === 'producto_upsert' && op.id)
      .map((op) => op.id),
  );
  const mapa = new Map();
  for (const r of Array.isArray(remoteList) ? remoteList : []) {
    const p = normalizarProductoWms(r);
    mapa.set(p.id, p);
  }
  for (const l of Array.isArray(localList) ? localList : []) {
    const p = normalizarProductoWms(l);
    const rem = mapa.get(p.id);
    if (!rem || dirtyIds.has(p.id)) {
      mapa.set(p.id, p);
    }
  }
  return Array.from(mapa.values()).sort((a, b) => b.actualizadoEnMs - a.actualizadoEnMs);
}

// Sesion Firebase + AppCheck (reutiliza SDKs del hosting sin CDN extra)
const APP_CHECK_SITE_KEY = '6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18';
let cachedAuth = null;
let cachedAppCheck = null;
let cachedAppCheckMod = null;

async function obtenerSesionNube() {
  if (typeof window === 'undefined' || !esOrigenAutorizado(window.location.origin)) return null;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  try {
    if (!cachedAuth) {
      const [{ app }, authMod, checkMod] = await Promise.all([
        import('/firebase-config.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
        import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js').catch(() => null),
      ]);
      cachedAuth = authMod.getAuth(app);
      if (checkMod) {
        cachedAppCheckMod = checkMod;
        try {
          cachedAppCheck = checkMod.initializeAppCheck(app, {
            provider: new checkMod.ReCaptchaV3Provider(APP_CHECK_SITE_KEY),
            isTokenAutoRefreshEnabled: true,
          });
        } catch {
          // Ya inicializado previamente
        }
      }
    }
    const user = cachedAuth?.currentUser;
    if (!user || !user.uid) return null;
    const token = await user.getIdToken(Boolean(forzarRefresco));
    let appCheckToken = '';
    if (cachedAppCheckMod && cachedAppCheck && typeof cachedAppCheckMod.getToken === 'function') {
      const ac = await cachedAppCheckMod.getToken(cachedAppCheck, Boolean(forzarRefresco)).catch(() => null);
      appCheckToken = String(ac?.token || '');
    }
    return { uid: user.uid, token, appCheckToken };
  } catch {
    return null;
  }
}

export async function sincronizarConfigNube(
  { ctx, equipo = [], sedes = [] } = {},
  { sesionOverride = null, fetchImpl = globalThis.fetch } = {},
) {
  const sesion = sesionOverride || (await obtenerSesionNube());
  if (!sesion) return { ok: false, estado: 'offline' };
  const uidEnc = encodeURIComponent(sesion.uid);
  const headers = construirHeadersFirestore({
    token: sesion.token,
    appCheckToken: sesion.appCheckToken,
    json: true,
  });

  try {
    // 1. Patch estricto con updateMask sobre Directorio/{uid} (nunca toca campos KYC/admin)
    const dirUrl = construirUrlPatchConMask(`Directorio/${uidEnc}`, CAMPOS_SEGUROS_DIRECTORIO);
    const resDir = await fetchImpl(dirUrl, {
      method: 'PATCH',
      cache: 'no-store',
      headers,
      body: JSON.stringify(serializarContextoADirectorio(ctx)),
    });
    if (!resDir.ok) return { ok: false, estado: resDir.status === 403 ? 'permiso_restringido' : 'error_' + resDir.status };

    // 2. Respaldar operarios (Equipo) y sedes (Sedes_Almacenes) en paralelo acotado
    const opsProms = (Array.isArray(equipo) ? equipo : []).slice(0, 30).map((op) =>
      fetchImpl(`${FIRESTORE_BASE}/Directorio/${uidEnc}/Equipo/${encodeURIComponent(op.id)}`, {
        method: 'PATCH',
        cache: 'no-store',
        headers,
        body: JSON.stringify(serializarOperarioFirestore(op)),
      }).catch(() => null),
    );
    const sedesProms = (Array.isArray(sedes) ? sedes : []).slice(0, 15).map((s) =>
      fetchImpl(`${FIRESTORE_BASE}/Directorio/${uidEnc}/Sedes_Almacenes/${encodeURIComponent(s.id)}`, {
        method: 'PATCH',
        cache: 'no-store',
        headers,
        body: JSON.stringify(serializarSedeFirestore(s)),
      }).catch(() => null),
    );
    await Promise.all([...opsProms, ...sedesProms]);
    return { ok: true, estado: 'nube' };
  } catch {
    return { ok: false, estado: 'pendiente' };
  }
}

export async function cargarConfigNube(
  localFallback = {},
  { sesionOverride = null, fetchImpl = globalThis.fetch } = {},
) {
  const sesion = sesionOverride || (await obtenerSesionNube());
  if (!sesion) return { ok: false, estado: 'offline', contexto: null };
  const uidEnc = encodeURIComponent(sesion.uid);
  const headers = construirHeadersFirestore({
    token: sesion.token,
    appCheckToken: sesion.appCheckToken,
  });
  try {
    const res = await fetchImpl(`${FIRESTORE_BASE}/Directorio/${uidEnc}`, {
      method: 'GET',
      cache: 'no-store',
      headers,
    });
    if (res.status === 404 || res.status === 403) return { ok: false, estado: 'sin_doc', contexto: null };
    if (!res.ok) return { ok: false, estado: 'error_' + res.status, contexto: null };
    const decoded = decodificarDocumentoFirestore(await res.json());
    const contexto = deserializarDirectorioAContexto(decoded, { ...localFallback, comercioId: sesion.uid });
    return { ok: true, estado: 'nube', contexto };
  } catch {
    return { ok: false, estado: 'offline', contexto: null };
  }
}

export async function drenarColaWmsNube({
  sesionOverride = null,
  fetchImpl = globalThis.fetch,
  storage = globalThis.localStorage,
} = {}) {
  const cola = cargarColaWmsLocal(storage);
  if (!cola.length) return { ok: true, procesadas: 0, pendientes: 0, estado: 'nube' };

  const cuenta=ambitoWms();
  const sesion = sesionOverride || (await obtenerSesionNube());
  if (!sesion || cuenta!==ambitoWms() || (!sesionOverride && (!cuenta || cuenta!==sesion.uid))) return { ok: false, procesadas: 0, pendientes: cola.length, estado: 'offline' };

  const uidEnc = encodeURIComponent(sesion.uid);
  const headers = construirHeadersFirestore({
    token: sesion.token,
    appCheckToken: sesion.appCheckToken,
    json: true,
  });

  const confirmadas=new Set(),revisiones=new Map();let conflicto=false;
  let procesadas = 0;

  for (const op of cola) {
    if(cuenta!==ambitoWms()||!op.operacionId)break;
    try {
      let url = '';
      let body = null;
      if (op.tipo === 'producto_upsert' && op.payload) {
        const pid = encodeURIComponent(op.payload.id || op.id);
        url = `${FIRESTORE_BASE}/Directorio/${uidEnc}/productos/${pid}`;
        body = serializarProductoWmsFirestore(op.payload);
        if(op.soloStock){
          for(const k of Object.keys(body.fields))if(!k.startsWith('stock_')&&k!=='actualizado_en_ms')delete body.fields[k];
        }
        url += '?' + Object.keys(body.fields) .map(k=>'updateMask.fieldPaths='+k).join('&');
        if(op.payload.revisionNube)url+='&currentDocument.updateTime='+encodeURIComponent(op.payload.revisionNube);
        else url+='&currentDocument.exists=false';
      } else if (op.tipo === 'kardex_create' && op.payload) {
        const mid = encodeURIComponent(op.payload.id || op.id);
        url = `${FIRESTORE_BASE}/Directorio/${uidEnc}/Movimientos_Kardex/${mid}`;
        body = serializarKardexFirestore(op.payload);
      } else {
        break;
      }

      let res = await fetchImpl(url, {
        method: 'PATCH',
        cache: 'no-store',
        headers,
        body: JSON.stringify(body),
      });
      if(res.status===403&&op.tipo==='producto_upsert'&&!op.payload.revisionNube&&!op.soloStock){
        res=await fetchImpl('/api/wa/v11/comercio',{method:'POST',cache:'no-store',
          headers:{'Content-Type':'application/json',Authorization:'Bearer '+sesion.token,...(sesion.appCheckToken?{'X-Firebase-AppCheck':sesion.appCheckToken}:{})},
          body:JSON.stringify({accion:'alta',id:op.id,sede:sesion.uid,producto:decodificarDocumentoFirestore(body)})});
      }
      if(!res.ok){conflicto=[400,409,412].includes(res.status);break}
      if(op.tipo==='producto_upsert'){
        const r=await res.json();
        if(!r.updateTime)break;
        revisiones.set(op.id,r.updateTime);
      }
      confirmadas.add(op.operacionId);
      procesadas++;
    } catch { break; }
  }
  if(cuenta!==ambitoWms())return {ok:false,estado:'sesion'};
  const restantes=cargarColaWmsLocal(storage).filter(o=>!confirmadas.has(o.operacionId));
  for(const op of restantes)if(op.tipo==='producto_upsert'&&revisiones.has(op.id))op.payload.revisionNube=revisiones.get(op.id);
  guardarColaWmsLocal(restantes, storage);
  return {
    ok: restantes.length === 0, revisiones, conflicto,
    procesadas,
    pendientes: restantes.length,
    estado: restantes.length === 0 ? 'nube' : 'pendiente',
  };
}

export async function cargarInventarioWmsNube({
  sesionOverride = null,
  fetchImpl = globalThis.fetch,
} = {}) {
  const cuenta=ambitoWms();
  const sesion = sesionOverride || (await obtenerSesionNube());
  if (!sesion || cuenta!==ambitoWms() || (!sesionOverride && (!cuenta || cuenta!==sesion.uid))) return { ok: false, estado: 'offline', productos: [] };
  const uidEnc = encodeURIComponent(sesion.uid);
  const headers = construirHeadersFirestore({
    token: sesion.token,
    appCheckToken: sesion.appCheckToken,
  });
  try {
    const docs=[];
    let cursor='';
    do {
      const url=FIRESTORE_BASE+'/Directorio/'+uidEnc+'/productos?pageSize=200'+(cursor?'&pageToken='+encodeURIComponent(cursor):'');
      const res=await fetchImpl(url,{method:'GET',cache:'no-store',headers});
      if(!res.ok)return {ok:false,estado:'error_'+res.status,productos:[]};
      const pagina=await res.json();
      docs.push(...(pagina.documents||[]));
      if(!pagina.nextPageToken||pagina.nextPageToken===cursor)break;
      cursor=pagina.nextPageToken;
    }while(docs.length<2000);
    const productos = docs
      .map((d) => {
        const dec = decodificarDocumentoFirestore(d);
        if (!dec) return null;
        const docId = String(d.name || '').split('/').pop() || dec.id;
        return normalizarProductoWms({
          ...dec,
          id: docId, revisionNube:d.updateTime||'',
          stockPiso: dec.stock_actual != null ? Math.max(0,dec.stock_actual - Number(dec.stock_bodega || 0)) : dec.stock_piso ?? dec.stock_piso_venta ?? dec.stockPiso ?? dec.stock ?? 0,
          stockBodega: Math.min(dec.stock_actual ?? Infinity, dec.stock_bodega ?? dec.stockBodega ?? 0),
          sedeId: dec.sede_id ?? dec.sedeId ?? 'principal',
          actualizadoEnMs: dec.actualizado_en_ms ?? dec.actualizadoEnMs ?? Date.now(),
        });
      })
      .filter(Boolean);
    return { ok: true, estado: 'nube', productos };
  } catch {
    return { ok: false, estado: 'offline', productos: [] };
  }
}

export { suscribirSesionFirebase, obtenerSesionNube };
