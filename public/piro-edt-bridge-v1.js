// P4-02. Transporte opt-in; importar este módulo no instala listeners ni accede al almacenamiento.
const TIPOS = Object.freeze({
  chincheta: 'PIRO_EDT_ENVIAR_CHINCHETA',
  progreso: 'PIRO_EDT_PROGRESO_AGENTE',
  activo: 'PIRO_EDT_ACTIVO_ACTUALIZADO'
});
const vistas = new Set(['frente','3_4','perfil','espalda_3_4','espalda']);
const categorias = new Set(['pieza_png','pivote_rig','mano_3x2','boca_3_4','cadera_v12','suelo_v16','encuadre_escenario','pose_timeline']);
const sinPng = new Set(['encuadre_escenario','pose_timeline']);
const reemplazo = new Set(['pieza_png','mano_3x2','boca_3_4']);
const motores = ['suelo_v16_activo','manos_3x2_activo','boca_34_activo','cadera_v12_activo'];
const idTicket = /^[a-zA-Z0-9_.-]{1,64}$/;
const slot = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const sha = /^[0-9a-f]{64}$/;
const secreto = /(?:\b(?:gh[pousr]_[a-z0-9_]{12,}|github_pat_[a-z0-9_]{12,}|sk[-_][a-z0-9_-]{12,}|AIza[a-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[a-z0-9-]{12,}|eyJ[a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+|Bearer\s+[^\s]{8,})|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[ _-]?key|token|access[ _-]?token|refresh[ _-]?token|authorization|client[ _-]?secret|password|contraseña)\s*["']?\s*[:=]\s*["']?[^\s"'<>;,]{6,})/iu;
const texto = v => typeof v === 'string' && v.trim().length > 0;
const patron = (v, re) => typeof v === 'string' && re.test(v);
const llano = v => v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));
const rango = (v,a,b) => Number.isFinite(v) && v >= a && v <= b;
const entero = (v,a,b) => Number.isSafeInteger(v) && v >= a && v <= b;
const seguro = v => texto(v) && !secreto.test(v);
const normal = v => typeof v === 'string' && !secreto.test(v) && !/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(v);
function fecha(v) {
  if (!patron(v,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,12})?Z$/)) return false;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,19) === v.slice(0,19);
}
// Solo objetos JSON con campos explícitos: no getters, símbolos ni campos extra.
function forma(v, requeridos, opcionales = []) {
  if (!llano(v)) return false;
  const permitidos = new Set([...requeridos,...opcionales]);
  return Reflect.ownKeys(v).every(k => permitidos.has(k) && Object.hasOwn(Object.getOwnPropertyDescriptor(v,k),'value')) &&
    requeridos.every(k => Object.hasOwn(v,k));
}
const camposTicket = ['protocol','tipo','ticket_id','creado_en','origen','contexto','objetivo','evidencia','criterio_aceptacion_agente'];
const camposContexto = ['proyecto_id','universo_id','personaje_id','tiempo_ms','fps','vista'];
const camposObjetivo = ['categoria','slot_pieza','sha256_actual','coordenada_1000x1600','radio_zona_px'];
const camposCriterio = ['espera_nuevo_sha','verificar_en_canvas_1000x1600','notificar_pulso_en_vivo'];
const fallo = error => ({ok:false,error});
export function validarTicketChinchetaV1Piro(p) {
  if (!forma(p,camposTicket)) return fallo('ticket_forma');
  if (p.protocol !== 'EDT/1' || p.tipo !== 'piro_chincheta_v1' || !patron(p.ticket_id,idTicket) ||
      !seguro(p.ticket_id) || !fecha(p.creado_en) || !['personaje_vivo','timeline_fotograma'].includes(p.origen)) return fallo('ticket_cabecera');
  const c = p.contexto, o = p.objetivo, e = p.evidencia, a = p.criterio_aceptacion_agente;
  if (!forma(c,camposContexto,['escenario_id','toma_id']) ||
      ![c.proyecto_id,c.universo_id,c.personaje_id].every(seguro) ||
      !['escenario_id','toma_id'].every(k => !Object.hasOwn(c,k) || seguro(c[k])) ||
      !entero(c.fps,12,60) || !vistas.has(c.vista) ||
      (p.origen === 'timeline_fotograma' ? !seguro(c.escenario_id) || !seguro(c.toma_id) ||
      !entero(c.tiempo_ms,0,Number.MAX_SAFE_INTEGER) : c.tiempo_ms !== 0)) return fallo('contexto');
  if (!forma(o,camposObjetivo,['clave_idb_borrador']) || !categorias.has(o.categoria) ||
      !patron(o.slot_pieza,slot) || !seguro(o.slot_pieza) ||
      (!patron(o.sha256_actual,sha) && !(o.sha256_actual === null && sinPng.has(o.categoria))) ||
      (Object.hasOwn(o,'clave_idb_borrador') &&
      (!patron(o.clave_idb_borrador,/^borrador_cal\/[^/]+\/[^/]+\/[^/]+$/) || !seguro(o.clave_idb_borrador))) ||
      !forma(o.coordenada_1000x1600,['x','y']) || !rango(o.coordenada_1000x1600.x,0,1000) ||
      !rango(o.coordenada_1000x1600.y,0,1600) || !rango(o.radio_zona_px,8,300)) return fallo('objetivo');
  if (!forma(e,['nota_usuario','estado_motores'],['recorte_ref_idb','recorte_sha256']) ||
      !normal(e.nota_usuario) || [...e.nota_usuario.trim()].length < 3 || [...e.nota_usuario].length > 400 ||
      !forma(e.estado_motores,motores) || !motores.every(k => typeof e.estado_motores[k] === 'boolean') ||
      (Object.hasOwn(e,'recorte_ref_idb') ? e.recorte_ref_idb !== 'piro-idb://chinchetas/'+p.ticket_id+'.png' ||
      !patron(e.recorte_sha256,sha) : Object.hasOwn(e,'recorte_sha256'))) return fallo('evidencia');
  if (!forma(a,camposCriterio) || typeof a.espera_nuevo_sha !== 'boolean' ||
      (reemplazo.has(o.categoria) && !a.espera_nuevo_sha) ||
      (sinPng.has(o.categoria) && a.espera_nuevo_sha) || a.verificar_en_canvas_1000x1600 !== true ||
      a.notificar_pulso_en_vivo !== true) return fallo('criterio');
  return {ok:true};
}
// La entrada usa el mismo esquema, con constantes y valores por defecto omitibles.
// No genera fecha ni identificador: con la misma entrada produce los mismos bytes JSON.
export function construirTicketChinchetaV1Piro(entrada) {
  if (!forma(entrada,['ticket_id','creado_en','origen','contexto','objetivo','evidencia'],
       ['protocol','tipo','criterio_aceptacion_agente'])) throw new TypeError('ticket_forma');
  if (!forma(entrada.contexto,['proyecto_id','universo_id','personaje_id','vista'],
      ['escenario_id','toma_id','tiempo_ms','fps']) || !forma(entrada.objetivo,camposObjetivo,['clave_idb_borrador']))
    throw new TypeError('contexto_u_objetivo');
  const p = {
    protocol:'EDT/1',tipo:'piro_chincheta_v1',...entrada,
    contexto:{fps:24,...(entrada.origen === 'personaje_vivo' ? {tiempo_ms:0} : {}),...entrada.contexto},
    criterio_aceptacion_agente:Object.hasOwn(entrada,'criterio_aceptacion_agente') ?
      entrada.criterio_aceptacion_agente : {
        espera_nuevo_sha:reemplazo.has(entrada.objetivo.categoria),
        verificar_en_canvas_1000x1600:true,notificar_pulso_en_vivo:true
      }
  };
  const v = validarTicketChinchetaV1Piro(p);
  if (!v.ok) throw new TypeError(v.error);
  return JSON.parse(JSON.stringify(p));
}

function origenExacto(v) {
  if (typeof v !== 'string') return false;
  try { const u = new URL(v); return ['https:','http:'].includes(u.protocol) && u.origin === v; }
  catch { return false; }
}
const env = ['tipo','proyecto_id'];
const idsEvento = ['universo_id','ticket_id','entidad_id'];
const archivoEvento = ['slot_actualizado','nuevo_sha256'];
function validarEvento(d,proyectoId) {
  if (!llano(d) || !Object.hasOwn(d,'tipo') || !Object.hasOwn(d,'proyecto_id') ||
      !Object.hasOwn(Object.getOwnPropertyDescriptor(d,'tipo'),'value') ||
      !Object.hasOwn(Object.getOwnPropertyDescriptor(d,'proyecto_id'),'value') || d.proyecto_id !== proyectoId) return null;
  if (d.tipo === TIPOS.chincheta) {
    if (!forma(d,[...env,'payload']) || !validarTicketChinchetaV1Piro(d.payload).ok ||
        d.payload.contexto.proyecto_id !== proyectoId) return null;
    return [d.tipo,d.payload.contexto.universo_id,d.payload.ticket_id];
  }
  if (d.tipo !== TIPOS.progreso && d.tipo !== TIPOS.activo) return null;
  const progreso = d.tipo === TIPOS.progreso;
  if (!forma(d,[...env,...idsEvento,'actualizado_en',...(progreso ? ['estado','porcentaje','etiqueta_paso'] : archivoEvento)],
      progreso ? archivoEvento : []) || !idsEvento.every(k => seguro(d[k])) ||
      !patron(d.ticket_id,idTicket) || !fecha(d.actualizado_en)) return null;
  if (progreso && (!seguro(d.estado) || !rango(d.porcentaje,0,100) || !normal(d.etiqueta_paso))) return null;
  if (Object.hasOwn(d,'slot_actualizado') && d.slot_actualizado !== null &&
      (!patron(d.slot_actualizado,slot) || !seguro(d.slot_actualizado))) return null;
  if (Object.hasOwn(d,'nuevo_sha256') && d.nuevo_sha256 !== null &&
      (!patron(d.nuevo_sha256,sha) || !patron(d.slot_actualizado,slot))) return null;
  if (!progreso && (!patron(d.slot_actualizado,slot) || !patron(d.nuevo_sha256,sha))) return null;
  const clave = [d.tipo,d.universo_id,d.ticket_id,d.entidad_id,d.slot_actualizado??null,d.nuevo_sha256??null];
  return progreso ? [...clave,d.actualizado_en,d.estado,d.porcentaje,d.etiqueta_paso] : clave;
}
async function bytesVerificados(bytes,esperado) {
  if (!(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes))) throw new TypeError('activo_sin_bytes');
  const copia = bytes instanceof ArrayBuffer ? new Uint8Array(bytes).slice() :
    new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength).slice();
  if (!globalThis.crypto?.subtle) throw new Error('sha256_no_disponible');
  const digest = await globalThis.crypto.subtle.digest('SHA-256',copia);
  const actual = Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if (actual !== esperado) throw new Error('activo_sha_no_coincide');
  return copia;
}
/**
 * escuchar(receptor) registra opcionalmente en un EventTarget.
 * aplicarActivoAtomico(evento, bytes) es el punto de acople desp. de verificar SHA;
 * debe invalidar y recargar solo el slot dentro de su propia frontera de caché.
 * El puente nunca utiliza IndexedDB ni instala o invoca el motor de PIRO.
 */
export function crearPuenteEdtPiro({
  proyectoId,targetOrigin,targetWindow,allowedOrigins,expectedSource,maxEventosDedupe=256,
  onChincheta,onProgreso,onActivo,leerBytesActivo,aplicarActivoAtomico
}={}) {
  if (!seguro(proyectoId) || !origenExacto(targetOrigin) || typeof targetWindow?.postMessage !== 'function' ||
      !expectedSource || !Array.isArray(allowedOrigins) || allowedOrigins.length === 0 ||
      !allowedOrigins.every(origenExacto) || !entero(maxEventosDedupe,1,10000) ||
      [onChincheta,onProgreso,onActivo,leerBytesActivo,aplicarActivoAtomico].some(v=>v!==undefined && typeof v!=='function') ||
      Boolean(leerBytesActivo) !== Boolean(aplicarActivoAtomico)) throw new TypeError('configuracion_puente');
  const origenes = new Set(allowedOrigins), vistos = new Set(), pendientes = new Set();
  let receptor = null, activo = true;
  function enviarChincheta(payload) {
    const mensaje = {tipo:TIPOS.chincheta,proyecto_id:proyectoId,payload};
    if (!activo || !validarEvento(mensaje,proyectoId)) return false;
    targetWindow.postMessage(JSON.parse(JSON.stringify(mensaje)),targetOrigin);
    return true;
  }
  async function recibirMensaje(evento) {
    if (!activo || !origenes.has(evento?.origin) || evento.source !== expectedSource) return false;
    const d = evento.data;
    const campos = validarEvento(d,proyectoId);
    if (!campos) return false;
    const clave = JSON.stringify(campos);
    if (vistos.has(clave) || pendientes.has(clave) || pendientes.size >= maxEventosDedupe) return false;
    pendientes.add(clave);
    try {
      const datos = JSON.parse(JSON.stringify(d));
      if (d.tipo === TIPOS.activo && leerBytesActivo) {
        // La notificación de otro proceso no es prueba de integridad del PNG.
        const control = Object.freeze(datos);
        const bytes = await bytesVerificados(await leerBytesActivo(control),control.nuevo_sha256);
        if (!activo) return false;
        await aplicarActivoAtomico(control,bytes);
      }
      if (!activo) return false;
      // Registrar antes de notificar: un fallo de UI no repite una recarga ya aplicada.
      vistos.add(clave);
      if (vistos.size > maxEventosDedupe) vistos.delete(vistos.values().next().value);
      const cb = d.tipo === TIPOS.chincheta ? onChincheta : d.tipo === TIPOS.progreso ? onProgreso : onActivo;
      if (cb) await cb(datos);
      return true;
    } finally { pendientes.delete(clave); }
  }
  function listener(evento) {
    void recibirMensaje(evento).catch(() => {});
  }
  function escuchar(destino=globalThis) {
    if (!activo || receptor || typeof destino?.addEventListener !== 'function' ||
        typeof destino?.removeEventListener !== 'function') return false;
    destino.addEventListener('message',listener);
    receptor = destino;
    return true;
  }
  function cerrar() {
    activo = false;
    receptor?.removeEventListener('message',listener);
    receptor = null;
    vistos.clear();
  }
  return Object.freeze({enviarChincheta,recibirMensaje,escuchar,cerrar});
}

export function adaptarTableroLegacySoloLecturaPiro(tableroLegacy) {
  const t = llano(tableroLegacy) ? tableroLegacy : {};
  const tickets = (Array.isArray(t.tickets) ? t.tickets : []).filter(llano).map(v => ({
    ticket_id:seguro(v.id) ? v.id : null,
    codigo:seguro(v.codigo) ? v.codigo : '',
    mision:seguro(v.mision) ? v.mision : '',
    titulo:seguro(v.titulo) ? v.titulo : '',
    estado:v.completado === true ? 'completado' : 'pendiente',
    porcentaje:v.completado === true ? 100 : 0
  }));
  const completados = tickets.filter(v=>v.estado==='completado').length;
  return {
    tablero_id:seguro(t.id) ? t.id : null,
    total:tickets.length,completados,
    porcentaje:tickets.length ? Math.round(completados*100/tickets.length) : 0,
    tickets
  };
}
