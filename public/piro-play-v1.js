// P4-04: este módulo sirve también como worker de la vista, de alcance explícito.
// Export local consumido solo por el compositor, en lugar de su cliente Firebase.
export default Object.freeze({});

const APP_CACHE = 'piro-play-v1-shell-4';
const SHELL = [
  './piro-play.html','./piro-play.css','./piro-play-v1.js','./piro-universo-ui-v1.js',
  './piro-play-horizontal-v1.js','./piro-chincheta-v1.js','./piro-timeline-v1.js','./piro-export-master-v1.js','./piro-universo-v1.js','./piro-edt-bridge-v1.js','./piro-compositor.js',
  './piro-manos.js?v=355','./piro-certificador-v3.js?v=392','./piro-suelo-compositor-v1.js?v=401e',
  './piro-manos-boca-compositor-v1.js?v=l3a3','./piro-cadera-compositor-v1.js?v=l3b3'
];
if (typeof ServiceWorkerGlobalScope !== 'undefined' && self instanceof ServiceWorkerGlobalScope) {
  const urls = SHELL.map(path => new URL(path, self.location.href).href);
  self.addEventListener('install', e => e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(urls))));
  self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
  self.addEventListener('fetch', e => {
    if (e.request.method !== 'GET' || !urls.includes(e.request.url) ||
        (e.request.mode === 'navigate' && e.request.url !== urls[0])) return;
    e.respondWith(caches.open(APP_CACHE).then(async c => (await c.match(e.request)) || fetch(e.request)));
  });
}

const ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const HASH = /^[a-f0-9]{64}$/;
const PNG = [137,80,78,71,13,10,26,10];
const MAX_PNG = 16 * 1024 * 1024;
const MAX_TOTAL = 96 * 1024 * 1024;
const CAPAS = new Set(['fondo','medio_opcional','primer_plano_opcional']);
const valid = (s,r=ID) => typeof s === 'string' && r.test(s);
const propia = (o,k) => Object.hasOwn(o,k);
const urlsHasSlot=(urls,slot)=>[...urls.values()].includes(slot);
const llave = (entidad,slot) => entidad + '/' + slot;
const hash = async bytes => [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))]
  .map(n=>n.toString(16).padStart(2,'0')).join('');
const HANDS = {relajada:'Relajada',abierta:'Abierta',puno:'Puño',senalando:'Señalar',pinza:'Pinza',prop:'Agarre'};
const META = [
  'rig_estandar','pivotes','moldes','ajustes_capas','modo_manos','perfil_caminata',
  'malla_deformable','soldar_codos','modo_boca','angulo_cabeza_base','paralaje_25d','manos_3x2','boca_34_descriptor','segmentos_rig_v3'
];
const META_PIEZA = ['ajuste','ajuste_tras','codo_w_px','lado','es_mano_trasera','modo_boca','pupila_dinamica','escleroticas'];
const esObjeto = o => o !== null && typeof o === 'object' && [null,Object.prototype].includes(Object.getPrototypeOf(o));
function metadatos(o,claves,prof=0) {
  if (!esObjeto(o) || Object.keys(o).some(k=>!claves.includes(k))) throw Error('metadatos_no_admitidos');
  function limpiar(v,n) {
    if(n>18) throw Error('metadatos_extensos');
    if(v === null || typeof v==='boolean' || Number.isFinite(v)) return v;
    if(typeof v==='string' && v.length<=512 && !/(?:[:/\\]|\.\.)/.test(v)) return v;
    if(Array.isArray(v) && v.length<=120) return v.map(x=>limpiar(x,n+1));
    if(esObjeto(v) && Object.keys(v).length<=150) {
      const out = {};
      for(const [k,x] of Object.entries(v)) {
        if(!/^[_a-z0-9|.-]{1,96}$/i.test(k) || ['__proto__','prototype','constructor'].includes(k) ||
           /(?:url|src|href|path|uri)$/i.test(k)) throw Error('ruta_en_metadatos');
        out[k]=limpiar(x,n+1);
      }
      return out;
    }
    throw Error('metadatos_no_admitidos');
  }
  return limpiar(o,prof);
}
async function imagenVerificada(bytes,sha,verificar=true) {
  if (!(bytes instanceof Uint8Array) || bytes.byteLength < 33 || bytes.byteLength > MAX_PNG ||
      !PNG.every((b,i)=>bytes[i]===b)) throw Error('png_invalido');
  const dv=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(dv.getUint32(8)!==13 || dv.getUint32(12)!==0x49484452) throw Error('png_cabecera_invalida');
  const w=dv.getUint32(16),h=dv.getUint32(20);
  if(!w || !h || w>6000 || h>6000 || w*h>20_000_000) throw Error('png_dimensiones');
  if(verificar && await hash(bytes)!==sha) throw Error('activo_sha_no_coincide');
  const blob=new Blob([bytes],{type:'image/png'});
  const im=await createImageBitmap(blob); im.close();
  return {url:URL.createObjectURL(blob),sha256:sha,size:bytes.byteLength};
}
function opciones(el,items,sel,vacio) {
  el.replaceChildren(...(items.length?items:[['',vacio]]).map(([v,t])=>new Option(t,v)));
  if(items.some(([v])=>v===sel)) el.value=sel;
  el.disabled=!items.length;
}

const DB_EDICION='GeokatuPiroUniversosDB';
const STORE_TIMELINE='timelines_v1';
function abrirAlmacenTimeline(idb){
  const listo=new Promise((res,rej)=>{
    const r=idb.open(DB_EDICION,3);
    r.onupgradeneeded=()=>{
      const db=r.result;
      if(!db.objectStoreNames.contains('universos_v1'))db.createObjectStore('universos_v1',{keyPath:'universo_id'});
      if(!db.objectStoreNames.contains('chinchetas_v1'))db.createObjectStore('chinchetas_v1');
      if(!db.objectStoreNames.contains(STORE_TIMELINE))db.createObjectStore(STORE_TIMELINE);
    };
    r.onblocked=()=>rej(Error('Cierra otras pestañas del piloto y recarga.'));
    r.onerror=()=>rej(r.error);r.onsuccess=()=>{r.result.close();res();};
  });
  async function operacion(modo,fn){
    await listo;
    return new Promise((res,rej)=>{
      const o=idb.open(DB_EDICION);
      o.onerror=()=>rej(o.error);
      o.onsuccess=()=>{
        const db=o.result;db.onversionchange=()=>db.close();
        const tx=db.transaction(STORE_TIMELINE,modo), store=tx.objectStore(STORE_TIMELINE);
        let resultado,error;
        tx.oncomplete=()=>{db.close();res(resultado);};
        tx.onabort=()=>{db.close();rej(error??tx.error??Error('timeline_guardado_abortado'));};
        fn(store,v=>{resultado=v;},e=>{error=e;tx.abort();});
      };
    });
  }
  return {listo, compatible:{open:n=>idb.open(n)}, leer:id=>operacion('readonly',(s,ok)=>{
    const r=s.get(id);r.onsuccess=()=>ok(r.result);
  }), guardar:(id,d,esperado)=>operacion('readwrite',(s,ok,error)=>{
    const prev=s.get(id);
    prev.onsuccess=()=>{
      if((prev.result?.revision??null)!==esperado){error(Error('El timeline cambió en otra pestaña. Reabre antes de guardar.'));return;}
      const w=s.put(d,id);s.put(id,':ultimo');w.onsuccess=()=>ok(d.revision);
    };
  })};
}
function contextoObservado(pin,g,urls,indice){
  if(indice<0)return null;
  const ob=pin.observarActor(g,urls);
  if(!indice)return ob;
  let i=-1;
  // La llamada raíz al ancla del compositor es exacta y se mantiene para dibujar.
  // Las de los actores previos usan su equivalente afín para no capturarlas.
  return {resultado:ob.resultado,ctx:new Proxy(ob.ctx,{get(t,k){
    if(k!=='translate')return t[k];
    return (x,y)=>x===-500&&y===-800&&++i!==indice?t.transform(1,0,0,1,x,y):t.translate(x,y);
  }})};
}
export async function montarPiroPlayV1(raiz=document, {almacen}={}) {
  const [motor,u,puenteLib,layout,pin,timelineLib,masterLib] = await Promise.all([
    import('./piro-compositor.js'), import('./piro-universo-ui-v1.js'), import('./piro-edt-bridge-v1.js'), import('./piro-play-horizontal-v1.js'), import('./piro-chincheta-v1.js'),
    import('./piro-timeline-v1.js'),import('./piro-export-master-v1.js')
  ]);
  const {leerDescriptoresManosBocaCompositorPiro}=await import('./piro-manos-boca-compositor-v1.js?v=l3a3');
  const {AJUSTES_TOMA,ENCUADRES,LUCES,DURACION_TOMA_MS}=layout;
  const validar=(await import('./piro-universo-v1.js')).validarUniversoV1Piro;
  const {componerEscenaPiro,evaluarEpisodioEnTiempoPiro,dibujarMarionetaPiro,invalidarImagenCachePiro,
    obtenerUltimoDiagnosticoFramePiro,ANGULOS_360_PIRO,ACTUACIONES_PIRO,MIRADAS_PIRO,CEJAS_PIRO}=motor;
  const timelineDB=abrirAlmacenTimeline(raiz.defaultView.indexedDB);
  await timelineDB.listo;
  const bitacora=pin.crearAlmacenChinchetas(timelineDB.compatible);
  await bitacora.listo;
  const base=almacen??u.crearAlmacenUniversosPiro(bitacora.idbUniversos);
  const el=id=>raiz.getElementById(id);
  const canvas=el('lienzo'), destino=canvas.getContext('2d');
  const buffer=raiz.createElement('canvas'); buffer.width=canvas.width; buffer.height=canvas.height;
  let esHorizontal=false,reproduciendo=false,vista=null, direccion=null, borrador=null, cuesAudio=new Map(), revisionTimeline=null,
    timelineUI=null, activoTimeline=false, focoTimeline=null, exportando=false, audioLive=null, generacionAudio=0;
  const pistasAudio=['dialogo','ambiente','musica','fx'];
  const duracion=()=>activoTimeline&&direccion?direccion.duracion_ms:DURACION_TOMA_MS;
  const sesiones=new Map();
  const geometria=raiz.createElement('canvas');
  const gg=geometria.getContext('2d');
  const g=buffer.getContext('2d'), aviso=t=>{el('estado').textContent=t;};
  const state={universo:null,personaje:null,escenario:null,toma:'toma-local',tiempo_ms:0,
    pose:{mano:'',boca:'',actuacion:'ninguna',angulo:'3_4_der'}};
  let cuadro=null, huellasLocales=[], abrirLocal=0, pinUI=null, proyectoLocal=null;
  const secuenciaPin=new Map();
  let universo=null, pack=null, legacy=null, enlace=null, version=0, ocupado=false, sucio=false,
    raf=0, ultimoTiempo=0, diagnostico=null, auxiliar=null, cerrado=false, cambioArtes=0;
  const retirar=new Set(), progreso=new Map(), activos=new Map(), aplicados=new Map(), enCurso=new Set();
  const modal=el('modal');
  const plegar=p=>({...p,pose:{...p.pose}});
  const fps=()=>activoTimeline&&direccion?direccion.fps:universo?.estetica_global.formato_salida.fps||24;
  const fotogramas=()=>Math.max(1,Math.ceil(duracion()*fps()/1000));
  const fotogramaActual=()=>Math.min(fotogramas()-1,Math.round(state.tiempo_ms*fps()/1000));
  const nuevaSesion=()=>({actual:'toma-local',tomas:new Map([['toma-local',{ajustes:{...AJUSTES_TOMA},tiempo:0}]])});
  const sesion=()=>sesiones.get(state.universo);
  const toma=()=>sesion()?.tomas.get(state.toma);
  const escena=()=>({...((toma()?.ajustes)??AJUSTES_TOMA)});
  function guardarToma(){
    const t=toma();if(!t)return;
    Object.assign(t,{tiempo:state.tiempo_ms,personaje:state.personaje,escenario:state.escenario,pose:{...state.pose}});
  }
  function recuperarToma(){
    const t=toma();if(!t)return;
    state.tiempo_ms=t.tiempo;
    if(universo?.personajes.some(x=>x.personaje_id===t.personaje))state.personaje=t.personaje;
    if(universo?.escenarios.some(x=>x.escenario_id===t.escenario))state.escenario=t.escenario;
    if(t.pose)state.pose={...t.pose};
    el('caminar').setAttribute('aria-pressed',String(state.pose.actuacion==='caminar'));
  }
  function reproducir(v){
    if(v&&!state.escenario&&!(activoTimeline&&direccion))return;
    reproduciendo=v;
    if(v){
      if(el('rig').getAttribute('aria-pressed')==='true')el('rig').click();
      if(!raf)raf=requestAnimationFrame(paso);
      if(activoTimeline)void arrancarAudioTimeline();
    }else {pausa();detenerAudioTimeline();}
    vista?.refrescar();
  }
  function elegirToma(id){
    const ses=sesion(), siguiente=ses?.tomas.get(id);
    if(!siguiente||id===state.toma)return;
    guardarToma();reproducir(false);ses.actual=state.toma=id;recuperarToma();pintarSelectores();pedirFrame();
  }
  function nuevaToma(){
    const ses=sesion();if(!ses||ses.tomas.size>=24)return;
    const id='toma-'+String(ses.tomas.size+1).padStart(2,'0');
    ses.tomas.set(id,{ajustes:escena(),tiempo:0,personaje:state.personaje,escenario:state.escenario,pose:{...state.pose}});elegirToma(id);
  }
  function buscarFotograma(n){
    if(!Number.isInteger(n)||n<0||n>=fotogramas()||!state.escenario)return;
    reproducir(false);state.tiempo_ms=activoTimeline?Math.min(duracion()-1/1000,n*1000/fps()):Math.round(n*1000/fps());
    pedirFrame();
  }
  function editarEscena(k,v){
    if((k==='encuadre'&&ENCUADRES.includes(v))||(k==='luz'&&LUCES.includes(v))||
       (k==='exposicion'&&Number.isInteger(v)&&v>=70&&v<=135)){
      if(toma())toma().ajustes[k]=v;pedirFrame();
    }
  }

  function retirarMisUrls() {
    if(!pack)return;
    for(const p of pack.assets.values()) retirar.add(p.url);
  }
  function limpiarUrls() {
    for(const s of retirar){invalidarImagenCachePiro(s);URL.revokeObjectURL(s);}
    retirar.clear();
  }
  function registrar(m,k,d) {
    m.delete(k);m.set(k,d);
    if(m.size>80)m.delete(m.keys().next().value);
  }
  function mensajePulso() {
    const avances=[...progreso.values()].filter(d=>d.universo_id===state.universo);
    const filas=avances.reverse().map(d=>item(d.ticket_id+' · '+d.entidad_id+' · '+d.porcentaje+'% · '+d.estado+
      (d.etiqueta_paso?' · '+d.etiqueta_paso:'')));
    if(!filas.length)for(const t of legacy?.tickets??[])filas.push(item((t.ticket_id||t.codigo||'Ticket')+' · '+t.titulo+' · '+t.porcentaje+'% (histórico)'));
    el('progreso').replaceChildren(...(filas.length?filas:[item('Aún no hay eventos en este universo.')]));
    const cambios=[...activos.values()].reverse().filter(d=>d.universo_id===state.universo).map(d=>{
      const k=llave(d.entidad_id,d.slot_actualizado), hecho=aplicados.get(k)===d.nuevo_sha256;
      const row=item(d.entidad_id+' · '+d.slot_actualizado+' · '+(hecho?'Verificado y cargado':'Pendiente de verificar'));
      if(!hecho){
        const b=raiz.createElement('button'); b.type='button'; b.textContent='Verificar y recargar';
        b.onclick=async()=>{
          b.disabled=true;
          try { await enlace.recargar(d); }
          catch(e){ aviso('No se recargó: '+e.message+'. Se conservó el activo anterior.'); }
          finally{b.disabled=false;}
        };
        row.append(b);
      }
      return row;
    });
    el('activos').replaceChildren(...(cambios.length?cambios:[item('No se recibieron cambios de activos.')]));
    const pins=huellasLocales.filter(x=>x.ticket.contexto.proyecto_id===(enlace?.proyectoId??proyectoLocal));
    el('pulso-chinchetas').replaceChildren(...(pins.length?pins.slice().reverse().map(x=>{
      const li=item(x.ticket.ticket_id+' · '+x.ticket.objetivo.slot_pieza+' · '+(x.nuevoSha?'Resuelta · SHA verificado':x.enviada?'Enviada · abierta':'Guardada · abierta'));
      li.dataset.ticket=x.ticket.ticket_id;return li;
    }):[item('Aún no hay chinchetas.')]));

  }
  function item(t){const l=raiz.createElement('li');l.textContent=t;return l;}
  function personajeListo(){
    return !!pack?.personajes.get(state.personaje) &&
      ['cabeza_base','torso_base','cuerpo_base'].some(k=>pack.assets.has(llave(state.personaje,k)));
  }
  function opcionesPersonaje() {
    const keys=[...pack?.assets.values()??[]].filter(p=>p.entidad===state.personaje).map(p=>p.slot);
    const manos=keys.filter(k=>k.startsWith('mano_')&&!/^mano_tras(?:_|era|$)/.test(k))
      .map(k=>[k,propia(HANDS,k.slice(5))?HANDS[k.slice(5)]:k.slice(5).replaceAll('_',' ')]);
    const bocas=keys.filter(k=>k.startsWith('boca_')&&!/bigote/.test(k)).map(k=>[k,k.slice(5).replaceAll('_',' ')]);
    opciones(el('mano'),manos.length?[['','Base'],...manos]:[],state.pose.mano,'Sin piezas');
    opciones(el('boca'),bocas.length?[['','Base'],...bocas]:[],state.pose.boca,'Sin piezas');
    const listo=personajeListo();
    opciones(el('pose'),listo?['ninguna','saludar','pensar','asentir','reir','sorprenderse','rom_cuclillas'].map(k=>[k,ACTUACIONES_PIRO[k].nombre]):[],
      state.pose.actuacion,'Sin rig');
    el('caminar').disabled=el('rig').disabled=!listo;
    el('giro').disabled=!listo||angulos().length<2;
    const fondo=pack?.assets.has(llave(state.escenario||'', 'fondo'));
    el('arte').textContent=listo&&fondo?'Escenario y rig cargados':listo?'Rig cargado · fondo pendiente':fondo?'Fondo cargado · rig pendiente':'Sin arte para esta selección';
  }
  function angulos(){
    return Object.values(ANGULOS_360_PIRO).filter(a=>pack?.assets.has(llave(state.personaje,a.cabeza))).map(a=>a.id);
  }
  function fijarUniverso(x){
    const antes=state.universo;
    guardarToma();
    universo=x;
    state.universo=x?.universo_id??null;
    if(antes!==state.universo){
      cambioArtes++;
      retirarMisUrls(); pack=null; cuadro=null; huellasLocales=[]; proyectoLocal=null; aplicados.clear();
      direccion=null;borrador=null;cuesAudio=new Map();revisionTimeline=null;activoTimeline=false;focoTimeline=null;
      state.personaje=state.escenario=null;
      resetPose();
      if(state.universo&&!sesion())sesiones.set(state.universo,nuevaSesion());
      state.toma=sesion()?.actual??'toma-local';
      recuperarToma();
    }
    pintarSelectores();timelineUI?.cargar();mensajePulso();pedirFrame();
  }
  function pintarSelectores(){
    opciones(el('escenario'),universo?.escenarios.map(d=>[d.escenario_id,d.nombre])??[],state.escenario,'Sin escenarios');
    opciones(el('personaje'),universo?.personajes.map(d=>[d.personaje_id,d.nombre])??[],state.personaje,'Sin personajes');
    state.escenario=el('escenario').value||null;state.personaje=el('personaje').value||null;
    opcionesPersonaje();
  }
  let lectura=0;
  async function leerUniversos(preferido=state.universo) {
    const token=++lectura;
    const items=[];
    for(const x of await base.listar())if((await validar(x)).ok)items.push(x);
    if(cerrado||token!==lectura)return;
    opciones(el('universo'),items.map(e=>[e.universo_id,e.nombre]),preferido,'Sin universos');
    fijarUniverso(items.find(x=>x.universo_id===el('universo').value)??null);
    await recuperarChinchetas(token);
    await recuperarTimeline(token);
    if(!enlace)aviso(items.length?'Modo local. Conecta un origen EDT autorizado para recibir el pulso.':'Crea o importa un universo para comenzar.');
  }
  function pausa(){
    cancelAnimationFrame(raf);raf=0;ultimoTiempo=0;
  }
  function resetPose(){
    reproducir(false);state.pose={mano:'',boca:'',actuacion:'ninguna',angulo:'3_4_der'};
    state.tiempo_ms=0;el('caminar').setAttribute('aria-pressed','false');
    el('rig').setAttribute('aria-pressed','false');
  }
  function setActuacion(v){
    state.pose.actuacion=v; state.tiempo_ms=0; ultimoTiempo=0;
    el('caminar').setAttribute('aria-pressed',String(v==='caminar'));
    el('pose').value=v==='caminar'?'ninguna':v;
    reproducir(v!=='ninguna');pedirFrame();
  }
  function paso(t){
    raf=0;
    if(cerrado||!reproduciendo||raiz.hidden)return;
    if(!ultimoTiempo||t-ultimoTiempo>=1000/fps()){
      const siguiente=state.tiempo_ms+(ultimoTiempo?Math.min(t-ultimoTiempo,90):0);
      if(activoTimeline&&siguiente>=duracion()){
        state.tiempo_ms=Math.max(0,(fotogramas()-1)*1000/fps());reproducir(false);pedirFrame();return;
      }
      state.tiempo_ms=siguiente%duracion();
      ultimoTiempo=t;
      if(!ocupado)pedirFrame();
    }
    raf=requestAnimationFrame(paso);
  }
  function activosProps(){
    const res=new Map();
    for(const p of pack?.assets.values()??[]){
      if(/^prop_/.test(p.slot)&&p.entidad.length+p.slot.length+2<=64)res.set(p.entidad+'--'+p.slot,p);
    }
    return res;
  }
  function bibliotecaDir(dic,proyecto,banco){
    const ids=new Set(dic.actores.map(a=>a.personaje_id)), objetos=new Set(dic.actores.map(a=>a.prop_id).filter(Boolean));
    const props=[];
    const personajes=[...ids].map(id=>perDir(id,banco)).filter(Boolean);
    for(const [k,a] of activosPropsBanco(banco))if(objetos.has(k))props.push({id:k,archivo:{url:a.url}});
    const zona=zonaDir(banco,dic.escena.escenario_id);
    return {personajes,escenarios:[{id:dic.escena.escenario_id,zonas:[zona]}],props};
  }
  function activosPropsBanco(banco){
    return [...banco.assets.values()].filter(p=>/^prop_/.test(p.slot)).map(p=>[p.entidad+'--'+p.slot,p]);
  }
  function perDir(id,banco){
    const meta=banco?.personajes.get(id);if(!meta)return null;
    const piezas={};for(const p of banco.assets.values())if(p.entidad===id)piezas[p.slot]={...p.meta,url:p.url,sha256:p.sha256};
    return {...meta,id,piezas};
  }
  function zonaDir(banco,id){
    const a=s=>{const x=banco.assets.get(llave(id,s));return x?{url:x.url}:null;};
    const medio=a('medio_opcional');return {id:'zona_01',...(medio?{z1_lejano:a('fondo'),z2_medio:medio}:{fondo:a('fondo')}),z4_frente:a('primer_plano_opcional')};
  }
  function entradaDir(proyecto,ms,banco,W,H){
    const d=timelineLib.evaluarTimelineEnMsPiro(proyecto,ms);
    if(!d?.escena)return {entrada:{escena:null,ancho:W,alto:H,esHorizontal:W>H},actores:[]};
    const base=d.escena, tiempo=(ms-base.inicio_ms)/1000;
    const actores=d.actores.map(a=>({
      id:a.personaje_id,posicion:a.posicion,modoManos:'sprites',brazo:'auto',brazoTras:'auto',
      mirada:a.mirada||'frente',ojos:a.parpadeo?'ojos_cerrados':'neutro',
      boca:a.visema||'boca_cerrada',cejas:a.expresion||'neutro',mano:a.mano,
      prop:a.prop_id||'',rotCuerpo:6*a.peso,offsetX:12*a.peso,actuacion:'ninguna',
      escala:base.camara==='centro'?1:base.plano==='primer_plano'?1.12:base.plano==='general'?.94:1
    }));
    const eventos_actuacion=d.actores.map(a=>({actorId:a.personaje_id,t:Math.max(0,(a.inicio_ms-base.inicio_ms)/1000),
      ...(a.pose?{actuacion:a.pose,dur:a.duracion_ms/1000}:{}),mano:a.mano})).sort((a,b)=>a.t-b.t);
    const camara=base.camara==='centro'?(base.plano==='general'?'plano_general':base.plano==='primer_plano'?'zoom_actor':'centro'):base.camara;
    const escena={id:'direccion-'+base.inicio_ms,escenario:base.escenario_id,zona:'zona_01',camara,
      duracion:base.duracion_ms/1000,actores,eventos_actuacion,vida_auto:false,on2s:false,hablante:'ninguno'};
    return {entrada:{escena,episodio:{cine_fx:false,on2s:false,subtitulos:false},
      biblioteca:bibliotecaDir(d,proyecto,banco),tiempoLocal:tiempo,hablanteActivoId:'ninguno',
      ancho:W,alto:H,esHorizontal:W>H},actores:d.actores};
  }
  function biblioteca(s){
    const perMeta=pack?.personajes.get(s.personaje), piezas={};
    const capas={};
    for(const p of pack?.assets.values()??[]){
      const {url,sha256,meta}=p;
      if(p.entidad===s.personaje && perMeta) piezas[p.slot]={...meta,url,sha256};
      if(p.entidad===s.escenario && CAPAS.has(p.slot)) capas[p.slot]={url};
    }
    const per=perMeta?{...perMeta,id:s.personaje,piezas}:null;
    const zona={id:'zona_01',...(capas.medio_opcional
      ?{z1_lejano:capas.fondo,z2_medio:capas.medio_opcional}
      :{fondo:capas.fondo}),z4_frente:capas.primer_plano_opcional};
    return {personajes:per?[per]:[],escenarios:s.escenario?[{id:s.escenario,zonas:[zona]}]:[]};
  }
  function pedirFrame(){version++;sucio=true;vista?.refrescar();if(!ocupado&&!exportando)void pintar();}
  async function pintar(){
    ocupado=true;
    try {
      while(sucio&&!cerrado&&!exportando){
        sucio=false;
        const v=version,s=plegar(state),bib=biblioteca(s),luz=escena(),h=esHorizontal;
        const dirigido=activoTimeline&&direccion&&pack?direccion:null;
        let per=bib.personajes[0];
        const W=h?960:540,H=h?540:960, arte=pack, rig=el('rig').getAttribute('aria-pressed')==='true';
        let dirEntrada=null,indice=0;
        if(dirigido&&!rig){
          dirEntrada=entradaDir(dirigido,s.tiempo_ms,arte,W,H);
          indice=dirEntrada.actores.findIndex(a=>a.personaje_id===focoTimeline);
          s.escenario=dirEntrada.entrada.escena?.escenario??null;
          if(indice>=0){s.personaje=focoTimeline;per=perDir(s.personaje,arte);}
          else per=null;
        }
        const urls=new Map(Object.entries(per?.piezas??{}).map(([k,p])=>[p.url,k]));
        let traza=h&&per?contextoObservado(pin,g,urls,indice):null;
        const ctx=traza?.ctx??g;
        let diagRig=[];

        if(buffer.width!==W||buffer.height!==H){buffer.width=W;buffer.height=H;}
        g.reset();
        if(dirEntrada){
          await componerEscenaPiro(ctx,dirEntrada.entrada);
          diagnostico=obtenerUltimoDiagnosticoFramePiro();
        }else if(per && rig){
          g.fillStyle='#0d1117';g.fillRect(0,0,W,H);
          await dibujarMarionetaPiro(ctx,per,{_diagBucket:diagRig,x:W/2,y:h?315:530,scale:h?.31:.44,angulo360:s.pose.angulo,
            boca:s.pose.boca||'boca_cerrada',mano:s.pose.mano,modoManos:'sprites',brazoDel:'auto',brazoTras:'auto'});
          diagnostico=null;
        }else{
          const sc={id:s.toma,escenario:s.escenario,zona:'zona_01',camara:luz.encuadre,duracion:61,hablante:'ninguno',vida_auto:false,
            actores:per?[{id:per.id,posicion:'centro',brazo:'auto',modoManos:'sprites',
              angulo:s.pose.angulo,actuacion:s.pose.actuacion,boca:s.pose.boca||'boca_cerrada',mano:s.pose.mano}]:[]};
          const ep={escenas:s.escenario?[sc]:[],subtitulos:false,cine_fx:luz.luz==='ambiente'};
          const ev=evaluarEpisodioEnTiempoPiro(ep,bib,s.tiempo_ms/1000);
          const entrada={escena:ev?.clipVisual??null,episodio:ep,biblioteca:bib,
            tiempoLocal:ev?.tLocalVisual??0,hablanteActivoId:ev?.hablanteId,bocaHablante:ev?.bocaHablante,
            ancho:W,alto:H,esHorizontal:h};
          await componerEscenaPiro(ctx,entrada);
          diagnostico=obtenerUltimoDiagnosticoFramePiro();
          if(h&&per&&luz.luz==='ambiente'&&!traza.resultado().matriz){
            if(geometria.width!==W||geometria.height!==H){geometria.width=W;geometria.height=H;}
            gg.reset();traza=pin.observarActor(gg,urls);
            await componerEscenaPiro(traza.ctx,{...entrada,episodio:{...ep,cine_fx:false}});
          }
        }
        if(!cerrado && v===version && s.universo===state.universo && (dirEntrada?s.personaje===focoTimeline||indice<0:s.escenario===state.escenario && s.personaje===state.personaje)){
          if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H;}
          destino.save();destino.filter=luz.exposicion===100?'none':'brightness('+luz.exposicion+'%)';
          destino.drawImage(buffer,0,0);destino.restore();
          canvas.dataset.frame=String(Number(canvas.dataset.frame||0)+1);
          const tr=traza?.resultado();
          const d=(rig?diagRig:diagnostico?.actores)?.find(a=>a.id===s.personaje);
          if(tr?.matriz&&d&&arte){
            const orden=d.ordenCapas??[], v360=d.anguloSolicitado||s.pose.angulo;
            const descriptores=leerDescriptoresManosBocaCompositorPiro(per);
            const vistaRig=v360==='frente'?'frente':v360.startsWith('perfil')?'perfil':v360.startsWith('espalda_3_4')?'espalda_3_4':v360.startsWith('espalda')?'espalda':'3_4';
            const motores={
              suelo_v16_activo:d.suelo?.sueloV16?.ok===true, cadera_v12_activo:d.piernas?.caderaV12?.dibujado===true,
              manos_3x2_activo:orden.some(x=>x.startsWith('puno_manga_')&&x.endsWith(':v142')),
              boca_34_activo:!!descriptores.boca34&&urlsHasSlot(urls,d.bocaEfectiva)&&!v360.startsWith('espalda')
            };
            cuadro={...tr,s,arte,version:v,rig,vista:vistaRig,motores,ajustes:luz,fps:fps(),dirigido,slots:[...urls.values()]};
          }else cuadro=null;

        }
        limpiarUrls();
      }
    }catch(e){limpiarUrls();aviso('No se dibujó el cuadro: '+e.message);g.reset();}
    finally{ocupado=false;if(sucio&&!cerrado)pedirFrame();}
  }
  async function abrirArte(files){
    const miCarga=++cambioArtes;
    if(!universo)throw Error('abre_un_universo_primero');
    const actual=universo, fuentes=new Map(), generadas=new Map();
    let total=0;
    for(const f of files){
      if(!valid(f.name,/^[A-Za-z0-9_.-]{1,96}\.(png|json)$/i)||fuentes.has(f.name))throw Error('archivo_invalido_o_duplicado');
      total+=f.size;if(total>MAX_TOTAL)throw Error('paquete_demasiado_grande');
      fuentes.set(f.name,f);
    }
    const json=[...fuentes.values()].filter(f=>/\.json$/i.test(f.name));
    if(json.length!==1||json[0].size>1024*1024)throw Error('se_necesita_un_manifiesto');
    const d=JSON.parse(await json[0].text());
    if(d?.tipo!=='piro_play_arte_v1' || d.universo_id!==actual.universo_id ||
      !Array.isArray(d.activos) || !d.activos.length || d.activos.length>200 ||
      !esObjeto(d.personajes))throw Error('manifiesto_o_universo_incorrecto');
    const personas=new Map();
    const escenarios=new Map(actual.escenarios.map(e=>[e.escenario_id,e]));
    for(const [k,v] of Object.entries(d.personajes)){
      if(!actual.personajes.some(p=>p.personaje_id===k)||escenarios.has(k))throw Error('personaje_fuera_del_universo');
      personas.set(k,metadatos(v,META));
    }
    try{
      for(const a of d.activos){
        const {entidad,slot,archivo,sha256}=a;
        const escena=escenarios.get(entidad);
        if(!(personas.has(entidad)||(escena&&CAPAS.has(slot)))||!valid(slot)||!valid(sha256,HASH)||
          ['constructor','prototype','__proto__'].includes(slot)||!fuentes.has(archivo)||!/\.png$/i.test(archivo)||
          generadas.has(llave(entidad,slot)))throw Error('slot_o_recurso_invalido');
        if(escena&&slot==='fondo'&&escena.fondo_sha256&&escena.fondo_sha256!==sha256)throw Error('sha_fondo_fuera_del_universo');
        const meta=metadatos(a.meta??{},META_PIEZA);
        const f=fuentes.get(archivo);
        if(f.size>MAX_PNG)throw Error('png_demasiado_grande');
        const im=await imagenVerificada(new Uint8Array(await f.arrayBuffer()),sha256);
        generadas.set(llave(entidad,slot),{...im,entidad,slot,meta,blob:f});
      }
      if(cerrado||miCarga!==cambioArtes||universo!==actual)throw Error('seleccion_cambiada');
    }catch(e){for(const p of generadas.values())URL.revokeObjectURL(p.url);throw e;}
    retirarMisUrls();pack={assets:generadas,personajes:personas};version++;
    aplicados.clear();opcionesPersonaje();mensajePulso();pedirFrame();
    timelineUI?.cargar(false);
    aviso(generadas.size+' piezas y fondos verificados. El arte queda en esta sesión.');
  }
  const keyLocal=id=>'universo/'+id;
  function mismoCuadro(f,id){
    return !cerrado&&esHorizontal&&f&&f.version===version&&f.arte===pack&&
      (!enlace&&!proyectoLocal||id===(enlace?.proyectoId??proyectoLocal))&&f.s.universo===state.universo&&f.s.toma===state.toma;
  }
  function congelar(f){
    reproducir(false);
    state.tiempo_ms=f.s.tiempo_ms;guardarToma();
    version++;f.version=version;
    sucio=false;
    vista?.refrescar();
  }
  async function hashPieza(f,slot){
    const p=f.arte.assets.get(llave(f.s.personaje,slot));
    if(!p)throw Error('Selecciona una pieza PNG vigente.');
    const h=await pin.huella(await p.blob.arrayBuffer());
    if(h!==p.sha256)throw Error('La huella de la pieza no coincide.');
    return h;
  }
  function serializarArte(p){
    return {personajes:[...p.personajes],activos:[...p.assets].map(([k,v])=>{
      const {entidad,slot,sha256,meta,blob}=v;return [k,{entidad,slot,sha256,meta,blob}];
    })};
  }
  async function guardarChincheta(ticket,png,f){
    const id=ticket.contexto.proyecto_id, key=keyLocal(f.s.universo);
    const data=await bitacora.mutar(key,anterior=>{
      if(!mismoCuadro(f,id))throw Error('Se cambió la selección antes de guardar.');
      if(anterior&&anterior.proyecto!==id)throw Error('Este universo local está ligado a otro proyecto.');
      const viejas=anterior?.tickets??[];
      const anteriorTicket=viejas.find(x=>x.ticket.ticket_id===ticket.ticket_id);
      if(anteriorTicket?.enviada&&JSON.stringify(anteriorTicket.ticket)!==JSON.stringify(ticket))throw Error('La chincheta ya fue enviada. Crea otra para modificarla.');
      const tickets=[...viejas.filter(x=>x.ticket.ticket_id!==ticket.ticket_id),{
        ticket,png,nuevoSha:anteriorTicket?.nuevoSha??null,enviada:anteriorTicket?.enviada??false
      }].slice(-40);
      const bytesRecortes=tickets.reduce((n,x)=>n+(x.png?.size??0),0);
      if(bytesRecortes>12*1024*1024)throw Error('Se alcanzó el límite local de recortes.');
      return {proyecto:id,tickets,arte:serializarArte(f.arte),estado:f.s,ajustes:f.ajustes};
    },f.s.universo);
    if(mismoCuadro(f,id)){huellasLocales=data.tickets;proyectoLocal=id;mensajePulso();}
  }
  async function recuperarChinchetas(token){
    const id=state.universo;
    if(!id||pack)return;
    const turno=++abrirLocal;
    const d=await bitacora.cargar(keyLocal(id));
    const vigente=()=>!cerrado&&turno===abrirLocal&&token===lectura&&state.universo===id&&(!enlace||enlace.proyectoId===d?.proyecto);
    if(!d||!vigente())return;
    huellasLocales=d.tickets.filter(x=>puenteLib.validarTicketChinchetaV1Piro(x.ticket).ok);
    proyectoLocal=d.proyecto;mensajePulso();
    const tmp=new Map(), carga=cambioArtes;
    try{
      for(const [k,a] of d.arte.activos){
        const im=await imagenVerificada(new Uint8Array(await a.blob.arrayBuffer()),a.sha256);
        tmp.set(k,{...a,...im});
      }
      if(!vigente()||pack||carga!==cambioArtes)throw Error('seleccion_cambiada');
    }catch(e){for(const a of tmp.values())URL.revokeObjectURL(a.url);if(e.message!=='seleccion_cambiada')aviso('Arte local rechazado: '+e.message+'.');return;}
    pack={assets:tmp,personajes:new Map(d.arte.personajes)};
    Object.assign(state,d.estado,{pose:{...d.estado.pose}});
    const ses=sesion();ses.actual=state.toma;
    ses.tomas.set(state.toma,{ajustes:d.ajustes,tiempo:state.tiempo_ms,personaje:state.personaje,escenario:state.escenario,pose:{...state.pose}});
    pintarSelectores();pedirFrame();
  }
  function objetivoPendiente(d,id,sha){
    return huellasLocales.find(x=>!x.nuevoSha&&x.ticket.ticket_id===d.ticket_id&&
      x.ticket.contexto.proyecto_id===id&&x.ticket.contexto.universo_id===d.universo_id&&
      x.ticket.contexto.personaje_id===d.entidad_id&&x.ticket.objetivo.slot_pieza===d.slot_actualizado&&
      typeof x.ticket.objetivo.sha256_actual==='string'&&
      (sha===undefined||x.ticket.objetivo.sha256_actual===sha));
  }
  function marcarEnviada(p){
    const u=p.contexto.universo_id,id=p.contexto.proyecto_id;
    return bitacora.mutar(keyLocal(u),d=>{
      if(d?.proyecto!==id)throw Error('Proyecto local cambió.');
      return {...d,tickets:d.tickets.map(x=>x.ticket.ticket_id===p.ticket_id?{...x,enviada:true}:x)};
    }).then(d=>{if(state.universo===u&&(enlace?.proyectoId??proyectoLocal)===id){huellasLocales=d.tickets;mensajePulso();}});
  }
  function conectarAgente({proyectoId,origen,ventana,leerBytesActivo,tableroLegacy}={}) {
    if(proyectoLocal&&proyectoLocal!==proyectoId)throw Error('universo_ligado_a_otro_proyecto');
    if(ventana===globalThis||typeof leerBytesActivo!=='function')throw Error('se_requiere_un_emisor_y_lector_autorizados');
    const config={proyectoId,targetOrigin:origen,targetWindow:ventana,allowedOrigins:[origen],expectedSource:ventana};
    const esDeUniverso=d=>d.universo_id===state.universo&&!!universo&&
      (universo.personajes.some(p=>p.personaje_id===d.entidad_id)||universo.escenarios.some(s=>s.escenario_id===d.entidad_id));
    const recibido=puenteLib.crearPuenteEdtPiro({...config,
      onProgreso:d=>{
        if(!esDeUniverso(d))return;
        const k=llave(d.ticket_id,d.entidad_id);
        if(Date.parse(d.actualizado_en)<Date.parse(progreso.get(k)?.actualizado_en))return;
        registrar(progreso,k,d);mensajePulso();
      },
      onActivo:d=>{
        if(!esDeUniverso(d))return;
        const k=llave(d.entidad_id,d.slot_actualizado);
        if(Date.parse(d.actualizado_en)<Date.parse(activos.get(k)?.actualizado_en))return;
        registrar(activos,k,d);mensajePulso();
        if(objetivoPendiente(d,proyectoId)){
          const previo=secuenciaPin.get(k)??Promise.resolve();
          const siguiente=previo.catch(()=>{}).then(()=>enlace?.proyectoId===proyectoId&&enlace.recargar(d))
            .catch(e=>aviso('No se recargó: '+e.message+'. Se conservó el activo anterior.'));
          secuenciaPin.set(k,siguiente);
          void siguiente.finally(()=>{if(secuenciaPin.get(k)===siguiente)secuenciaPin.delete(k);});
        }
      }
    });
    let conectado=true;
    const fuentesRecarga=new Map();
    const recarga=puenteLib.crearPuenteEdtPiro({...config,
      leerBytesActivo:async d=>{
        const k=llave(d.entidad_id,d.slot_actualizado);
        const origenSlot=fuentesRecarga.get(k);
        if(!origenSlot?.pieza||origenSlot.pack!==pack||!esDeUniverso(d))throw Error('slot_sin_arte_cargado');
        const bytes=await leerBytesActivo(d);
        if(bytes?.byteLength>MAX_PNG)throw Error('png_demasiado_grande');
        return bytes;
      },
      aplicarActivoAtomico:async(d,bytes)=>{
        const k=llave(d.entidad_id,d.slot_actualizado), fuente=fuentesRecarga.get(k);
        const original=fuente?.pack, viejo=fuente?.pieza;
        if(!viejo)throw Error('slot_sin_arte_cargado');
        const nuevo={...(await imagenVerificada(bytes,d.nuevo_sha256,false)),blob:new Blob([bytes],{type:'image/png'})};
        const candidata=objetivoPendiente(d,proyectoId);
        if(candidata&&(!objetivoPendiente(d,proyectoId,viejo.sha256)||viejo.sha256===nuevo.sha256)){
          URL.revokeObjectURL(nuevo.url);throw Error('sha_anterior_no_coincide_o_sin_cambio');
        }
        let tam=nuevo.size-viejo.size;
        for(const p of original.assets.values())tam+=p.size;
        if(!conectado||!esDeUniverso(d)||pack!==original||pack.assets.get(k)!==viejo||
          activos.get(k)?.nuevo_sha256!==d.nuevo_sha256||tam>MAX_TOTAL){
          URL.revokeObjectURL(nuevo.url);throw Error('cambio_de_slot_o_presupuesto');
        }
        if(candidata){
          let actualizado;
          try{actualizado=await bitacora.mutar(keyLocal(d.universo_id),snap=>{
            if(!conectado||snap?.proyecto!==proyectoId||snap.arte.activos.find(([x])=>x===k)?.[1]?.sha256!==viejo.sha256||
              !snap.tickets.some(x=>x.ticket.ticket_id===d.ticket_id&&!x.nuevoSha&&
                x.ticket.objetivo.sha256_actual===viejo.sha256))throw Error('conflicto_de_revision_de_chincheta');
            return {...snap,arte:{...snap.arte,activos:snap.arte.activos.map(([x,a])=>[x,x===k?{...a,sha256:nuevo.sha256,blob:nuevo.blob}:a])},
              tickets:snap.tickets.map(x=>x.ticket.ticket_id===d.ticket_id?{...x,nuevoSha:nuevo.sha256}:x)};
          });}
          catch(e){URL.revokeObjectURL(nuevo.url);throw e;}
          if(!conectado||pack!==original||!esDeUniverso(d)||pack.assets.get(k)!==viejo){
            URL.revokeObjectURL(nuevo.url);throw Error('seleccion_cambiada_tras_guardado');
          }
          huellasLocales=actualizado.tickets;
        }
        // Publicar la misma copia comprobada, nunca releer la URL anterior.
        pack.assets.set(k,{...viejo,...nuevo});
        retirar.add(viejo.url);version++;pedirFrame();
        aplicados.set(k,d.nuevo_sha256);mensajePulso();
        aviso('Verificado y recargado: '+d.slot_actualizado+'.');
      }
    });
    desconectar();
    legacy=tableroLegacy?puenteLib.adaptarTableroLegacySoloLecturaPiro(tableroLegacy):null;
    recibido.escuchar(globalThis);
    enlace={
      proyectoId,
      enviar:p=>recibido.enviarChincheta(p),
      cerrar(){conectado=false;recibido.cerrar();recarga.cerrar();},
      async recargar(d){
        const k=llave(d.entidad_id,d.slot_actualizado);
        if(!conectado||enCurso.has(k)||activos.get(k)!==d)return false;
        enCurso.add(k);
        fuentesRecarga.set(k,{pack,pieza:pack?.assets.get(k)});
        try{return await recarga.recibirMensaje({origin:origen,source:ventana,data:d});}
        finally{enCurso.delete(k);fuentesRecarga.delete(k);}
      }
    };
    aviso('Pulso activo para el proyecto autorizado.');mensajePulso();
    const mio=enlace;return ()=>{if(enlace===mio)desconectar();};
  }
  function desconectar(){
    enlace?.cerrar();enlace=null;legacy=null;progreso.clear();activos.clear();aplicados.clear();mensajePulso();
  }
  el('universo').onchange=()=>{void leerUniversos(el('universo').value).catch(e=>aviso(e.message));};
  el('escenario').onchange=()=>{state.escenario=el('escenario').value;opcionesPersonaje();pedirFrame();};
  el('personaje').onchange=()=>{state.personaje=el('personaje').value;resetPose();opcionesPersonaje();pedirFrame();};
  el('mano').onchange=()=>{state.pose.mano=el('mano').value;pedirFrame();};
  el('boca').onchange=()=>{state.pose.boca=el('boca').value;pedirFrame();};
  el('pose').onchange=()=>{if(el('rig').getAttribute('aria-pressed')==='true')el('rig').click();setActuacion(el('pose').value);};
  el('caminar').onclick=()=>{if(el('rig').getAttribute('aria-pressed')==='true')el('rig').click();setActuacion(state.pose.actuacion==='caminar'?'ninguna':'caminar');};
  el('giro').onclick=()=>{const a=angulos();state.pose.angulo=a[(a.indexOf(state.pose.angulo)+1)%a.length];pedirFrame();};
  el('rig').onclick=()=>{
    const activo=el('rig').getAttribute('aria-pressed')!=='true';
    if(activo){reproducir(false);state.pose.actuacion='ninguna';opcionesPersonaje();el('caminar').setAttribute('aria-pressed','false');}
    el('rig').setAttribute('aria-pressed',String(activo));pedirFrame();
  };
  function arteParaTimeline(){
    if(!pack)throw Error('Carga el arte del universo antes de dirigir.');
    return pack;
  }
  function refsDir(banco=pack,audios=cuesAudio){
    return {universo_id:state.universo,
      escenarios:new Set(universo?.escenarios.map(x=>x.escenario_id)??[]),
      personajes:new Set(universo?.personajes.map(x=>x.personaje_id)??[]),
      props:new Set(banco?activosPropsBanco(banco).map(([id])=>id):[]),
      audio:new Map([...audios].map(([k,a])=>[k,a.sha256]))};
  }
  function confirmarArteDir(p,banco){
    for(const s of p.escenas)if(!banco.assets.has(llave(s.escenario_id,'fondo')))throw Error('Falta el fondo del escenario '+s.escenario_id+'.');
    for(const a of p.actores){
      if(!banco.personajes.has(a.personaje_id)||
        !['cuerpo_base','torso_base','cabeza_base'].some(k=>banco.assets.has(llave(a.personaje_id,k))))
        throw Error('Falta el rig de '+a.personaje_id+'.');
      for(const [k,v] of [['visema',a.visema],['mano',a.mano]]){
        if(v&&!banco.assets.has(llave(a.personaje_id,v)))throw Error('Falta la pieza '+k+' '+v+' de '+a.personaje_id+'.');
      }
      if(a.parpadeo&&!banco.assets.has(llave(a.personaje_id,'ojos_cerrados'))&&
        ![...banco.assets.values()].some(p=>p.entidad===a.personaje_id&&p.slot.startsWith('ojos_cerrados_')))throw Error('Faltan ojos cerrados para '+a.personaje_id+'.');
      if(a.expresion&&(!Object.hasOwn(CEJAS_PIRO,a.expresion)||
        ![...banco.assets.values()].some(p=>p.entidad===a.personaje_id&&(p.slot==='cejas_'+a.expresion||p.slot.startsWith('cejas_'+a.expresion+'_')))))
        throw Error('Falta la pieza de expresión '+a.expresion+' de '+a.personaje_id+'.');
      if(a.mirada&&!Object.hasOwn(MIRADAS_PIRO,a.mirada))throw Error('La mirada no es compatible.');
      if(a.pose&&!Object.hasOwn(ACTUACIONES_PIRO,a.pose))throw Error('La actuación no es compatible.');
    }
  }
  function datosDir(p){const c=structuredClone(p);delete c.sha256_canonico;return c;}
  function nuevoBorrador(){
    if(!state.universo)return null;
    return {tipo:'piro_timeline_v1',universo_id:state.universo,fps:24,duracion_ms:1000,
      escenas:state.escenario?[{inicio_ms:0,duracion_ms:1000,escenario_id:state.escenario,camara:'centro',plano:'medio'}]:[],
      actores:[],audio:Object.fromEntries(pistasAudio.map(n=>[n,[]]))};
  }
  function reiniciarPlayDir(){
    reproducir(false);
    if(state.tiempo_ms>=duracion())state.tiempo_ms=0;
    el('timeline-activar').setAttribute('aria-pressed',String(activoTimeline));
    el('timeline-activar').textContent=activoTimeline?'Volver a vista simple':'Usar dirección';
    pedirFrame();
  }
  function detenerAudioTimeline(){
    generacionAudio++;
    if(audioLive){void audioLive.close().catch(()=>{});audioLive=null;}
  }
  async function arrancarAudioTimeline(){
    detenerAudioTimeline();
    const p=direccion, pos=state.tiempo_ms, serial=generacionAudio;
    if(!p||!pistasAudio.some(k=>p.audio[k].some(a=>!a.mute)))return;
    const Audio=raiz.defaultView.AudioContext??raiz.defaultView.webkitAudioContext;
    if(!Audio)return;
    let ctx;
    try{
      ctx=new Audio();audioLive=ctx;
      await ctx.resume();
      const clips=pistasAudio.flatMap(k=>p.audio[k]).filter(a=>!a.mute&&a.inicio_ms+a.duracion_ms>pos);
      const decod=await Promise.all(clips.map(async a=>[a,await ctx.decodeAudioData(await cuesAudio.get(a.asset_id).blob.arrayBuffer())]));
      if(serial!==generacionAudio||!reproduciendo||p!==direccion){if(ctx.state!=='closed')await ctx.close();return;}
      const actual=state.tiempo_ms, cursor=ctx.currentTime+.015;
      for(const [a,b] of decod){
        const offset=Math.max(0,actual-a.inicio_ms)/1000;
        const length=Math.min(a.duracion_ms/1000,b.duration)-offset;
        if(length<=0)continue;
        const source=ctx.createBufferSource(), gain=ctx.createGain();
        source.buffer=b;gain.gain.value=a.ganancia;source.connect(gain).connect(ctx.destination);
        source.start(cursor+Math.max(0,a.inicio_ms-actual)/1000,offset,length);
      }
    }catch(e){if(serial===generacionAudio)aviso('Audio de previsualización no disponible. El máster se mezcla sin conexión.');if(ctx?.state!=='closed')await ctx?.close().catch(()=>{});}
  }
  async function restaurarBanco(data){
    const assets=new Map();
    try{
      for(const [k,p] of data.activos){
        const im=await imagenVerificada(new Uint8Array(await p.blob.arrayBuffer()),p.sha256);
        assets.set(k,{...p,...im});
      }
      return {assets,personajes:new Map(data.personajes)};
    }catch(e){for(const p of assets.values())URL.revokeObjectURL(p.url);throw e;}
  }
  async function recuperarTimeline(token){
    const id=state.universo;
    if(!id||direccion)return;
    const d=await timelineDB.leer(id);
    if(!d||token!==lectura||state.universo!==id||cerrado)return;
    const audios=new Map();
    let banco=null;
    try{
      for(const [k,a] of d.audio){
        if(await pin.huella(await a.blob.arrayBuffer())!==a.sha256)throw Error('Huella del WAV local no coincide.');
        audios.set(k,a);
      }
      // Base exacta que se guardó con el timeline. No cargar un paquete antiguo
      // de chinchetas; superponer solo PNG corregidos que encadenan sus huellas.
      const correcciones=pack, carga=cambioArtes;
      banco=await restaurarBanco(d.arte);
      if(correcciones){
        const cadenas=new Map();
        for(const c of huellasLocales){
          if(!c.nuevoSha)continue;
          const k=llave(c.ticket.contexto.personaje_id,c.ticket.objetivo.slot_pieza);
          const antes=cadenas.get(k)??banco.assets.get(k)?.sha256;
          if(antes===c.ticket.objetivo.sha256_actual)cadenas.set(k,c.nuevoSha);
        }
        for(const [k,sha] of cadenas){
          const antes=banco.assets.get(k), nueva=correcciones.assets.get(k);
          if(nueva?.sha256===sha&&nueva.blob instanceof Blob){
            URL.revokeObjectURL(antes.url);
            banco.assets.set(k,{...antes,...nueva,url:URL.createObjectURL(nueva.blob)});
          }
        }
      }
      const p=await timelineLib.restaurarTimelineJsonPiro(d.json,refsDir(banco,audios));
      confirmarArteDir(p,banco);
      if(token!==lectura||state.universo!==id||cerrado||carga!==cambioArtes||pack!==correcciones)throw Error('seleccion_cambiada');
      retirarMisUrls();pack=banco;
      direccion=p;borrador=datosDir(p);cuesAudio=audios;revisionTimeline=d.revision;
      focoTimeline=d.foco&&p.actores.some(x=>x.personaje_id===d.foco)?d.foco:p.actores[0]?.personaje_id??null;
      activoTimeline=d.activo===true;
      state.tiempo_ms=Math.min(duracion()-1/1000,Math.max(0,d.pos??0));pintarSelectores();
      timelineUI?.cargar();
      reiniciarPlayDir();
      if(timelineUI)timelineUI.estado('Dirección recuperada sin conexión.');
    }catch(e){
      if(banco&&pack!==banco)for(const p of banco.assets.values())URL.revokeObjectURL(p.url);
      if(e.message!=='seleccion_cambiada')timelineUI?.estado('No se recuperó la dirección: '+e.message);
    }
  }
  async function confirmarDir(){
    const banco=arteParaTimeline(), b=borrador;
    if(!b)throw Error('Abre un universo primero.');
    const p=await timelineLib.construirTimelinePiro(structuredClone(b),refsDir(banco));
    confirmarArteDir(p,banco);
    if(b!==borrador||banco!==pack||p.universo_id!==state.universo)throw Error('Cambió el universo mientras se verificaba.');
    return p;
  }
  function descargaLocal(nombre,contenido,tipo){
    const blob=contenido instanceof Blob?contenido:new Blob([contenido],{type:tipo});
    const url=URL.createObjectURL(blob), a=raiz.createElement('a');
    a.href=url;a.download=nombre;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function montarEdicionTimeline(){
    const estado=t=>{el('timeline-estado').textContent=t;};
    let editando=null, ocupadoUI=false;
    const val=n=>el('timeline-'+n).value, num=n=>Number(val(n)), check=n=>el('timeline-'+n).checked;
    const campo=(n,x)=>{el('timeline-'+n).value=x??'';};
    const pl=n=>n.replaceAll('_',' ');
    function llenar(n,lista,vacio='Sin opciones'){
      const select=el('timeline-'+n);
      opciones(select,lista,select.value,vacio);
    }
    function listaActor(){
      const id=val('actor');
      const piezas=[...pack?.assets.values()??[]].filter(p=>p.entidad===id).map(a=>a.slot);
      llenar('visema',[['','Boca base'],...piezas.filter(k=>k.startsWith('boca_')).map(k=>[k,pl(k)])]);
      llenar('mano',[['','Mano base'],...piezas.filter(k=>k.startsWith('mano_')).map(k=>[k,pl(k)])]);
      llenar('expresion',[['','Expresión base'],...Object.entries(CEJAS_PIRO).filter(([k])=>piezas.some(s=>s==='cejas_'+k||s.startsWith('cejas_'+k+'_'))).map(([k,a])=>[k,a.nombre])]);
      llenar('prop',[['','Sin utilería'],...Array.from(activosProps()).map(([id,a])=>[id,pl(a.slot)])]);
    }
    function recursos(){
      llenar('escenario',universo?.escenarios.map(a=>[a.escenario_id,a.nombre])??[]);
      llenar('actor',universo?.personajes.map(a=>[a.personaje_id,a.nombre])??[]);
      const ids=[...new Set((direccion?.actores??borrador?.actores??[]).map(a=>a.personaje_id))];
      llenar('foco',(universo?.personajes??[]).filter(a=>ids.includes(a.personaje_id)).map(a=>[a.personaje_id,a.nombre]));
      if(focoTimeline&&ids.includes(focoTimeline))campo('foco',focoTimeline);
      llenar('mirada',[['','Mirada base'],...Object.entries(MIRADAS_PIRO).map(([k,a])=>[k,a.nombre])]);
      llenar('pose',[['','Sin actuación'],...Object.entries(ACTUACIONES_PIRO).map(([k,a])=>[k,a.nombre])]);
      llenar('audio',Array.from(cuesAudio).map(([k])=>[k,'WAV '+k.slice(4,12)]),'Carga un WAV');
      listaActor();
    }
    function pista(){
      if(!borrador)return [];
      const k=val('pista');
      if(k==='escena')return borrador.escenas;
      if(k==='actor')return borrador.actores;
      return borrador.audio[val('pista-audio')];
    }
    function marcar(i){
      editando=i;
      const a=i===null?null:pista()[i];
      campo('inicio',a?.inicio_ms??0);campo('largo',a?.duracion_ms??num('duracion'));
      const k=val('pista');
      if(k==='escena'){
        campo('escenario',a?.escenario_id??state.escenario);campo('camara',a?.camara??'centro');campo('plano',a?.plano??'medio');
      }else if(k==='actor'){
        if(a)campo('actor',a.personaje_id);
        listaActor();campo('posicion',a?.posicion??'centro');campo('mirada',a?.mirada);el('timeline-parpadeo').checked=!!a?.parpadeo;
        campo('visema',a?.visema);campo('expresion',a?.expresion);campo('mano',a?.mano);campo('peso',a?.peso??0);
        campo('pose',a?.pose);campo('prop',a?.prop_id);
      }else if(k==='audio'){
        if(a)campo('audio',a.asset_id);
        campo('ganancia',a?.ganancia??1);el('timeline-mute').checked=!!a?.mute;
      }
      lista();
    }
    function lista(){
      const k=val('pista');
      for(const x of ['escena','actor','audio'])el('timeline-campos-'+x).hidden=x!==k;
      el('timeline-lista').replaceChildren(...pista().map((a,i)=>{
        const b=raiz.createElement('button');b.type='button';b.dataset.indice=String(i);
        b.textContent=(a.personaje_id??a.escenario_id??val('pista-audio'))+' · '+a.inicio_ms+'–'+(a.inicio_ms+a.duracion_ms)+' ms';
        b.setAttribute('aria-pressed',String(i===editando));b.onclick=()=>marcar(i);return b;
      }));
      el('timeline-quitar').disabled=editando===null;
    }
    function cargar(reinicio=true){
      if(!borrador)borrador=nuevoBorrador();
      recursos();
      if(reinicio){
        campo('fps',borrador?.fps??24);campo('duracion',borrador?.duracion_ms??1000);marcar(null);
      }else lista();
      el('timeline-activar').disabled=!state.universo;
    }
    async function tarea(fn){
      if(ocupadoUI)return;
      ocupadoUI=true;el('direccion').setAttribute('aria-busy','true');
      try{await fn();}
      catch(err){estado(String(err.message||err));}
      finally{ocupadoUI=false;el('direccion').setAttribute('aria-busy','false');}
    }
    const click=(id,fn)=>{el('timeline-'+id).onclick=()=>void tarea(fn);};
    function rango(){
      const inicio_ms=num('inicio'),duracion_ms=num('largo');
      if(!Number.isSafeInteger(inicio_ms)||!Number.isSafeInteger(duracion_ms)||inicio_ms<0||duracion_ms<=0||
        inicio_ms+duracion_ms>num('duracion'))throw Error('Introduce un intervalo dentro de la duración del proyecto.');
      return {inicio_ms,duracion_ms};
    }
    el('timeline-pista').onchange=()=>marcar(null);
    el('timeline-pista-audio').onchange=()=>marcar(null);
    el('timeline-actor').onchange=listaActor;
    el('timeline-foco').onchange=()=>{focoTimeline=val('foco');pedirFrame();};
    el('timeline-fps').onchange=()=>{if(borrador)borrador.fps=num('fps');};
    el('timeline-duracion').onchange=()=>{
      if(!borrador)return;
      const n=num('duracion');
      if(!Number.isSafeInteger(n)||n<42||n>10000){campo('duracion',borrador.duracion_ms);estado('Usa una duración entre 42 y 10.000 ms para este piloto.');return;}
      if(borrador.escenas.length===1&&borrador.escenas[0].inicio_ms===0&&borrador.escenas[0].duracion_ms===borrador.duracion_ms)borrador.escenas[0].duracion_ms=n;
      borrador.duracion_ms=n;marcar(null);
    };
    el('timeline-archivo-audio').onchange=()=>void tarea(async()=>{
      const input=el('timeline-archivo-audio'), f=input.files[0], u=state.universo;input.value='';
      if(!u||!f||f.size<44||f.size>12*1024*1024)throw Error('Selecciona un WAV local de hasta 12 MiB.');
      const bytes=new Uint8Array(await f.arrayBuffer()), tag=(i,n)=>String.fromCharCode(...bytes.slice(i,i+n));
      if(tag(0,4)!=='RIFF'||tag(8,4)!=='WAVE')throw Error('El archivo no es WAV RIFF.');
      if(u!==state.universo)throw Error('Cambió el universo.');
      const digest=await pin.huella(bytes), asset='wav-'+digest.slice(0,48);
      if(!cuesAudio.has(asset)&&Array.from(cuesAudio.values()).reduce((t,a)=>t+a.blob.size,0)+f.size>40*1024*1024)throw Error('Se alcanzó el límite local de audio.');
      cuesAudio.set(asset,{blob:new Blob([bytes],{type:'audio/wav'}),sha256:digest});recursos();campo('audio',asset);estado('WAV local verificado.');
    });
    click('aplicar',()=>{
      if(!borrador)throw Error('Abre un universo primero.');
      const k=val('pista'), a=rango();let d;
      if(k==='escena'){
        const escenario_id=val('escenario');if(!escenario_id)throw Error('Selecciona un escenario.');
        d={...a,escenario_id,camara:val('camara'),plano:val('plano')};
      }else if(k==='actor'){
        const personaje_id=val('actor');if(!personaje_id)throw Error('Selecciona un actor.');
        d={...a,personaje_id,posicion:val('posicion'),mirada:val('mirada'),parpadeo:check('parpadeo'),
          visema:val('visema'),expresion:val('expresion'),mano:val('mano'),peso:num('peso'),pose:val('pose'),prop_id:val('prop')||null};
      }else{
        const asset_id=val('audio'), ganancia=num('ganancia');
        if(!cuesAudio.has(asset_id)||!Number.isFinite(ganancia)||ganancia<0||ganancia>1.5)throw Error('Selecciona WAV y una ganancia de 0 a 1,5.');
        d={...a,asset_id,sha256:cuesAudio.get(asset_id).sha256,ganancia,mute:check('mute')};
      }
      const array=pista();
      if(editando===null)array.push(d);else array[editando]=d;
      array.sort((a,b)=>a.inicio_ms-b.inicio_ms);
      marcar(array.indexOf(d));estado('Intervalo aplicado al borrador.');
    });
    click('nuevo',()=>marcar(null));
    click('quitar',()=>{if(editando!==null){pista().splice(editando,1);marcar(null);estado('Intervalo quitado del borrador.');}});
    click('activar',async()=>{
      if(activoTimeline){activoTimeline=false;reiniciarPlayDir();estado('Vista simple activa.');return;}
      direccion=await confirmarDir();
      focoTimeline=direccion.actores.some(a=>a.personaje_id===focoTimeline)?focoTimeline:direccion.actores[0]?.personaje_id??null;
      if(el('rig').getAttribute('aria-pressed')==='true')el('rig').setAttribute('aria-pressed','false');
      activoTimeline=true;recursos();reiniciarPlayDir();estado('Previsualización dirigida activa.');
    });
    click('guardar',async()=>{
      const p=await confirmarDir(), id=state.universo,b=arteParaTimeline(), json=await timelineLib.exportarTimelineJsonPiro(p,refsDir());
      const refs=new Set(pistasAudio.flatMap(k=>p.audio[k].map(x=>x.asset_id)));
      const audios=[...cuesAudio].filter(([k])=>refs.has(k));
      if(state.universo!==id||b!==pack)throw Error('Cambió el universo antes de guardar.');
      const revision=crypto.randomUUID();
      await timelineDB.guardar(id,{revision,json,arte:serializarArte(b),audio:audios,foco:focoTimeline,activo:activoTimeline,pos:state.tiempo_ms},revisionTimeline);
      if(state.universo!==id)return;
      revisionTimeline=revision;direccion=p;recursos();reiniciarPlayDir();estado('Dirección guardada en este navegador.');
    });
    click('respaldo',async()=>{
      const p=await confirmarDir();descargaLocal('PIRO_'+p.universo_id+'_timeline.json',await timelineLib.exportarTimelineJsonPiro(p,refsDir()),'application/json');
      estado('Respaldo JSON verificado.');
    });
    el('timeline-restaurar').onchange=()=>void tarea(async()=>{
      const input=el('timeline-restaurar'), f=input.files[0], banco=arteParaTimeline(), id=state.universo;input.value='';
      if(!f||f.size>1024*1024)throw Error('Respaldo JSON ausente o demasiado grande.');
      const p=await timelineLib.restaurarTimelineJsonPiro(await f.text(),refsDir(banco));confirmarArteDir(p,banco);
      if(state.universo!==id||pack!==banco)throw Error('Ya no es el universo abierto.');
      direccion=p;borrador=datosDir(p);cargar();reiniciarPlayDir();estado('Respaldo restaurado y verificado; guarda para persistir.');
    });
    click('exportar',async()=>{
      const p=await confirmarDir(), banco=arteParaTimeline(), audios=new Map(cuesAudio);
      reproducir(false);
      exportando=true;
      try{
        while(ocupado)await new Promise(r=>setTimeout(r,5));
        const plano=raiz.createElement('canvas');plano.width=960;plano.height=540;
        const ctx=plano.getContext('2d');
        const audio=pistasAudio.flatMap(k=>p.audio[k].map(a=>({pista:k,recurso_id:a.asset_id,inicio_ms:a.inicio_ms,duracion_ms:a.duracion_ms,ganancia:a.ganancia,mute:a.mute})));
        const fuentes=[...banco.assets].map(([k,a])=>[k,a.sha256]).sort((a,b)=>a[0].localeCompare(b[0]));
        const sha256Activos=await pin.huella(new TextEncoder().encode(JSON.stringify(fuentes)));
        const master=await masterLib.exportarMasterPiro({proyecto:p,audio,sha256Activos,
          async renderFrame({tiempo_ms}){
            if(pack!==banco||state.universo!==p.universo_id||cerrado)throw Error('Cambió el universo durante la exportación.');
            ctx.reset();await componerEscenaPiro(ctx,entradaDir(p,tiempo_ms,banco,960,540).entrada);
            return new Promise((res,rej)=>plano.toBlob(b=>b?res(b):rej(Error('No se generó el PNG.')),'image/png'));
          },
          async leerAudio({recurso_id}){
            const a=audios.get(recurso_id), b=await a?.blob.arrayBuffer();
            if(!b||await pin.huella(b)!==a.sha256)throw Error('El audio local cambió.');
            return b;
          },
          onProgreso:()=>{estado('Renderizando y mezclando el máster sin conexión…');}
        });
        descargaLocal('PIRO_'+p.universo_id+'_master.tar',master.blob,'application/x-tar');
        estado('Máster listo: '+master.manifiesto.total_frames+' cuadros · deriva '+master.manifiesto.deriva_sync_ms+' ms.');
      }finally{exportando=false;pedirFrame();}
    });
    return {cargar,estado};
  }
  const almacPanel={...base,guardar:async(v,h)=>{
    const guardado=await base.guardar(v,h);await leerUniversos(v.universo_id);return guardado;
  }};
  el('universos').onclick=()=>{
    if(modal.open)return;
    auxiliar=u.montarUniversoV1Piro(el('asistente'),{almacen:almacPanel});
    modal.showModal();
  };
  modal.onclose=()=>{auxiliar?.desmontar();auxiliar=null;};
  el('archivos').onchange=async e=>{
    const input=e.currentTarget;
    try{await abrirArte([...input.files]);}
    catch(err){aviso('No se cargó el arte: '+err.message+'.');}
    finally{input.value='';}
  };
  const vis=()=>{if(raiz.hidden){pausa();detenerAudioTimeline();}else if(reproduciendo&&!raf){raf=requestAnimationFrame(paso);if(activoTimeline)void arrancarAudioTimeline();}};
  raiz.addEventListener('visibilitychange',vis);
  pinUI=pin.montarChincheta(raiz,{
    aviso,proyecto:()=>enlace?.proyectoId??proyectoLocal,conectado:()=>!!enlace,
    fotograma:()=>cuadro&&cuadro.arte===pack&&esHorizontal&&cuadro.s.universo===state.universo&&
      cuadro.rig===(el('rig').getAttribute('aria-pressed')==='true')&&cuadro.s.toma===state.toma&&
      (cuadro.dirigido?cuadro.dirigido===direccion&&activoTimeline&&cuadro.s.personaje===focoTimeline:
        cuadro.s.escenario===state.escenario&&cuadro.s.personaje===state.personaje)&&
      JSON.stringify(cuadro.s.pose)===JSON.stringify(state.pose)&&JSON.stringify(cuadro.ajustes)===JSON.stringify(escena())?
      {...cuadro,trazos:cuadro.trazos.slice()}:null,
    congelar,vigente:mismoCuadro,huellaPieza:hashPieza,guardar:guardarChincheta,
    enviar:p=>{
      if(!enlace?.enviar(p))return false;
      void marcarEnviada(p).catch(e=>aviso('Enviado, pero no se anotó el estado local: '+e.message));
      return true;
    }
  });
  vista=layout.montarVistaHorizontalPiro(raiz,{
    chincheta:(h,o)=>pinUI.configurar(h,o),
    orientar(h){esHorizontal=h;pedirFrame();},
    rig(){
      const v=angulos().map(id=>[id,ANGULOS_360_PIRO[id].nombre]);
      const piezas=[...pack?.assets.values()??[]].filter(p=>p.entidad===state.personaje)
        .map(({slot,url})=>({slot,url}));
      return {vistas:v,piezas,angulo:state.pose.angulo};
    },
    elegirVista(id){if(angulos().includes(id)){state.pose.angulo=id;pedirFrame();}},
    escena,editarEscena,nuevaToma,elegirToma,buscarFotograma,
    alternarReproduccion:()=>reproducir(!reproduciendo),
    timeline:()=>({dirigido:!!direccion&&activoTimeline,toma:state.toma,tomas:[...sesion()?.tomas.keys()??[]],tiempo_ms:state.tiempo_ms,
      fotograma:fotogramaActual(),totalFotogramas:fotogramas(),reproduciendo,disponible:!!state.escenario||!!direccion&&activoTimeline})
  });
  timelineUI=montarEdicionTimeline();
  const ult=await timelineDB.leer(':ultimo');
  await leerUniversos(ult??await bitacora.cargar('ultimo-universo'));
  return Object.freeze({conectarAgente,abrirArte,estado:()=>plegar(state),
    diagnostico:()=>structuredClone(diagnostico),desmontar(){
      cerrado=true;vista?.desmontar();pinUI?.desmontar();desconectar();detenerAudioTimeline();pausa();retirarMisUrls();if(!ocupado)limpiarUrls();
      if(modal.open)modal.close();raiz.removeEventListener('visibilitychange',vis);
    }});
}

if(typeof document!=='undefined' && document.getElementById('lienzo')){
  const controlador=montarPiroPlayV1();
  // Punto de acople explícito del anfitrión del piloto. Sin emisor de confianza por defecto.
  Object.defineProperty(window,'piroPlayV1',{value:controlador,writable:false,configurable:false});
  controlador.catch(e=>{document.getElementById('estado').textContent='No se inició PIRO: '+e.message;});
  const scope=new URL('./piro-play.html',location.href);
  if(location.href===scope.href&&navigator.serviceWorker)
    navigator.serviceWorker.register('./piro-play-v1.js',{scope:scope.href,type:'module'}).catch(()=>{
      document.getElementById('arte').title='El navegador no habilitó la reapertura sin conexión.';
    });
}
