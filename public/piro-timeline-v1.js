// P4-07: modelo de datos puro. No abre IndexedDB ni carga arte, audio o red.
export const PISTAS_AUDIO_PIRO = Object.freeze(['dialogo','ambiente','musica','fx']);
export const TIPO_TIMELINE_PIRO = 'piro_timeline_v1';
export const DURACION_MAX_TIMELINE_PIRO = 600_000;
const MAX_JSON = 1_000_000, MAX_EVENTOS = 512;
const root = ['tipo','universo_id','fps','duracion_ms','escenas','actores','audio'];
const intervalo = ['inicio_ms','duracion_ms'];
const camposEscena = [...intervalo,'escenario_id','camara','plano'];
const camposActor = [...intervalo,'personaje_id','posicion','mirada','parpadeo','visema','expresion','mano','peso','pose','prop_id'];
const camposAudio = [...intervalo,'ganancia','mute','asset_id','sha256'];
export const CAMARAS_TIMELINE_PIRO = Object.freeze(['centro','plano_general','zoom_actor','izq','der']);
export const PLANOS_TIMELINE_PIRO = Object.freeze(['general','medio','primer_plano']);
const posiciones = ['izq','centro','der'];
const canonicos = new WeakSet();
const hashOK = /^[0-9a-f]{64}$/;
const token = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const prohibido = /(?:gh[pousr]_[a-z0-9_]{12,}|github_pat_[a-z0-9_]{12,}|sk[-_][a-z0-9_-]{12,}|AIza[a-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[a-z0-9-]{12,}|(?:^|[_-])(?:password|contrase(?:na|nya)|client[_-]?secret|access[_-]?token|refresh[_-]?token|api[_-]?key)(?:[_-]|$))/i;
const idOK = x => typeof x === 'string' && token.test(x) && !prohibido.test(x) && !['__proto__','constructor','prototype'].includes(x);
const controlOK = x => x === '' || idOK(x);
const entero = (n,min,max) => Number.isSafeInteger(n) && n >= min && n <= max;
const dentro = (n,min,max) => Number.isFinite(n) && n >= min && n <= max;
const cmp = (a,b) => a === b ? 0 : a < b ? -1 : 1;
const final = x => x.inicio_ms + x.duracion_ms;
const error = x => { throw new TypeError(x); };

// Obtiene primero los descriptores. Nunca se evalúan getters, toJSON ni campos heredados.
function objetoRaw(valor, llaves, etiqueta) {
  if (valor === null || typeof valor !== 'object' || ![Object.prototype,null].includes(Object.getPrototypeOf(valor))) error(etiqueta+'_forma');
  const d = Object.getOwnPropertyDescriptors(valor);
  const keys = Reflect.ownKeys(d);
  if (keys.length !== llaves.length || keys.some(k=>!llaves.includes(k)) ||
      llaves.some(k=>!Object.hasOwn(d,k)||!Object.hasOwn(d[k],'value')||!d[k].enumerable)) error(etiqueta+'_forma');
  return Object.fromEntries(llaves.map(k=>[k,d[k].value]));
}
function listaRaw(lista,max,etiqueta) {
  if (!Array.isArray(lista) || Object.getPrototypeOf(lista)!==Array.prototype) error(etiqueta+'_lista');
  const d = Object.getOwnPropertyDescriptors(lista);
  const len = d.length?.value;
  if (!entero(len,0,max) || Reflect.ownKeys(d).length !== len+1) error(etiqueta+'_lista');
  const copia = [];
  for (let i=0;i<len;i++) {
    if (!Object.hasOwn(d,i)||!Object.hasOwn(d[i],'value')||!d[i].enumerable) error(etiqueta+'_lista');
    copia.push(d[i].value);
  }
  return copia;
}
function verificarIntervalo(v,duracion,tipo) {
  if (!entero(v.inicio_ms,0,duracion-1)||!entero(v.duracion_ms,1,duracion)||final(v)>duracion) error(tipo+'_intervalo');
}
function gruposValidos(lista,grupo,tipo) {
  const finales = new Map();
  for (const v of lista) {
    const g=grupo(v);
    if ((finales.get(g)??0)>v.inicio_ms) error(tipo+'_solapado');
    finales.set(g,final(v));
  }
}
function refHay(cat,id){
  if (cat instanceof Set) return Set.prototype.has.call(cat,id);
  if (cat instanceof Map) return Map.prototype.has.call(cat,id);
  if (Array.isArray(cat)) return listaRaw(cat,4096,'referencias').includes(id);
  return false;
}
function refSha(cat,id) {
  if(cat instanceof Map) return Map.prototype.get.call(cat,id);
  if(cat===null||typeof cat!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(cat)))return;
  const d=Object.getOwnPropertyDescriptor(cat,id);
  if(d&&Object.hasOwn(d,'value')) return d.value;
}
function verificarReferencias(p,refs,obligatorias=false) {
  if (refs == null) {
    if(obligatorias)error('referencias_requeridas');
    return;
  }
  if (typeof refs!=='object') error('referencias_forma');
  // Las fuentes están bajo control del anfitrión, pero se leen como datos, no como código.
  const r = Object.getOwnPropertyDescriptors(refs);
  const get = k => r[k] && Object.hasOwn(r[k],'value') ? r[k].value : undefined;
  const universe = get('universo_id'), escenarios=get('escenarios'), personajes=get('personajes'), props=get('props'), audio=get('audio');
  if (universe!==undefined && universe!==p.universo_id) error('referencia_universo');
  for (const e of p.escenas) if (!refHay(escenarios,e.escenario_id)) error('referencia_escenario');
  for (const a of p.actores) {
    if(!refHay(personajes,a.personaje_id))error('referencia_personaje');
    if(a.prop_id!==null&&!refHay(props,a.prop_id))error('referencia_utileria');
  }
  for (const pista of PISTAS_AUDIO_PIRO) for (const a of p.audio[pista]) if (refSha(audio,a.asset_id)!==a.sha256) error('referencia_audio');
}
function normalizar(datos, incluyeSHA) {
  const p=objetoRaw(datos,incluyeSHA?[...root,'sha256_canonico']:root,'timeline');
  if (p.tipo!==TIPO_TIMELINE_PIRO||!idOK(p.universo_id)||![24,30].includes(p.fps)||
      !entero(p.duracion_ms,1,DURACION_MAX_TIMELINE_PIRO)) error('timeline_cabecera');
  const duracion=p.duracion_ms;
  const escenas=listaRaw(p.escenas,MAX_EVENTOS,'escenas').map(e=>{
    const s=objetoRaw(e,camposEscena,'escena');
    verificarIntervalo(s,duracion,'escena');
    if(!idOK(s.escenario_id)||!CAMARAS_TIMELINE_PIRO.includes(s.camara)||!PLANOS_TIMELINE_PIRO.includes(s.plano))error('escena_datos');
    return s;
  }).sort((a,b)=>a.inicio_ms-b.inicio_ms);
  let libre=0;
  for (const s of escenas) {
    if (s.inicio_ms!==libre) error(s.inicio_ms<libre?'escena_solapada':'escena_hueco');
    libre=final(s);
  }
  if(libre!==duracion)error('escena_hueco');

  const actores=listaRaw(p.actores,MAX_EVENTOS,'actores').map(a=>{
    const x=objetoRaw(a,camposActor,'actor');
    verificarIntervalo(x,duracion,'actor');
    if (!idOK(x.personaje_id)||!posiciones.includes(x.posicion)||
      !['mirada','visema','expresion','mano','pose'].every(k=>controlOK(x[k]))||
      typeof x.parpadeo!=='boolean'||!dentro(x.peso,-1,1)||(x.prop_id!==null&&!idOK(x.prop_id))) error('actor_datos');
    return x;
  }).sort((a,b)=>a.inicio_ms-b.inicio_ms||cmp(a.personaje_id,b.personaje_id));
  gruposValidos(actores,a=>a.personaje_id,'actor');
  const audio=objetoRaw(p.audio,PISTAS_AUDIO_PIRO,'audio');
  for (const pista of PISTAS_AUDIO_PIRO) {
    const items=listaRaw(audio[pista],MAX_EVENTOS,'audio').map(a=>{
      const x=objetoRaw(a,camposAudio,'clip');
      verificarIntervalo(x,duracion,'audio');
      if(!idOK(x.asset_id)||typeof x.sha256!=='string'||!hashOK.test(x.sha256)||!dentro(x.ganancia,0,1.5)||typeof x.mute!=='boolean')error('audio_datos');
      return x;
    }).sort((a,b)=>a.inicio_ms-b.inicio_ms);
    gruposValidos(items,()=>pista,'audio');
    audio[pista]=items;
  }
  if(incluyeSHA&&(typeof p.sha256_canonico!=='string'||!hashOK.test(p.sha256_canonico)))error('timeline_sha');
  return {...p,escenas,actores,audio};
}
async function sha(texto) {
  if(!globalThis.crypto?.subtle)error('sha256_no_disponible');
  const b=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(texto));
  return Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
}
function sellar(datos,hash) {
  const p={...datos,sha256_canonico:hash};
  const freeze = x => {
    if (x===null||typeof x!=='object')return x;
    for (const v of Object.values(x)) freeze(v);
    return Object.freeze(x);
  };
  canonicos.add(p);
  return freeze(p);
}
export async function construirTimelinePiro(datos,refs) {
  const p=normalizar(datos,false);
  verificarReferencias(p,refs);
  return sellar(p,await sha(JSON.stringify(p)));
}
export async function validarTimelinePiro(proyecto,refs) {
  try {
    const {sha256_canonico:hash,...p}=normalizar(proyecto,true);
    verificarReferencias(p,refs);
    if(await sha(JSON.stringify(p))!==hash)error('timeline_sha_no_coincide');
    return {ok:true,proyecto:sellar(p,hash)};
  } catch(e) { return {ok:false,error:e?.message??'timeline_invalido'}; }
}
export function evaluarTimelineEnMsPiro(proyecto,tiempoMs) {
  if(!canonicos.has(proyecto))error('timeline_no_verificado');
  if(!dentro(tiempoMs,0,proyecto.duracion_ms))error('timeline_tiempo');
  const activa = x=>x.inicio_ms<=tiempoMs&&tiempoMs<final(x);
  const escena=proyecto.escenas.find(activa)??null;
  const actores=proyecto.actores.filter(activa).sort((a,b)=>posiciones.indexOf(a.posicion)-posiciones.indexOf(b.posicion)||cmp(a.personaje_id,b.personaje_id));
  const audio=Object.fromEntries(PISTAS_AUDIO_PIRO.map(k=>[k,proyecto.audio[k].find(activa)??null]));
  return {tiempo_ms:tiempoMs,escena,actores,audio};
}
export async function exportarTimelineJsonPiro(proyecto,refs) {
  const r=await validarTimelinePiro(proyecto,refs);
  if(!r.ok)error(r.error);
  return JSON.stringify(r.proyecto,null,2)+'\n';
}

// JSON.parse descarta silenciosamente claves duplicadas. Se revisan tokens con
// cuidado de no confundir escapes, llaves en strings o comas de objetos anidados.
function rechazarClavesDuplicadas(texto) {
  const partes=texto.matchAll(/"(?:[^"\\]|\\.)*"|[{}\[\]:,]|-?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?|true|false|null/gs);
  const pila=[];
  for (const p of partes) {
    const x=p[0], top=pila.at(-1);
    if(x==='{' || x==='['){
      if(pila.length>=8)error('timeline_json_profundo');
      pila.push({claves:x==='{'?new Set():null, esperaClave:true});
    } else if(x==='}'||x===']') {
      pila.pop();
    } else if(x===',' && top?.claves) top.esperaClave=true;
    else if(x.startsWith('"')&&top?.claves&&top.esperaClave) {
      const clave=JSON.parse(x);
      if(top.claves.has(clave))error('timeline_json_clave_duplicada');
      top.claves.add(clave); top.esperaClave=false;
    }
  }
}
export async function restaurarTimelineJsonPiro(texto,refs) {
  if(typeof texto!=='string'||texto.length>MAX_JSON)error('timeline_json_tamano');
  let p;
  // Limitar profundidad antes de cualquier validación estructural.
  rechazarClavesDuplicadas(texto);
  try { p=JSON.parse(texto); } catch { error('timeline_json_invalido'); }
  verificarReferencias(normalizar(p,true),refs,true);
  const r=await validarTimelinePiro(p,refs);
  if(!r.ok)error(r.error);
  return r.proyecto;
}
