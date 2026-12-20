import {listarCalibresPersonalizados,importarCalibresPersonalizados} from '../factory/calibres.mjs';
import {asegurarFirebase} from './nube.mjs';
import {preparar} from '../factory/imagen.mjs';

const FB='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
const COL='pyrorig_proyectos';
let stMod=null,fnMod=null;

async function getCallableAgente(){
  const {app,auth}=await asegurarFirebase();
  if(!auth.currentUser)throw Error('Inicia sesión con Google primero.');
  if(!fnMod)fnMod=await import(FB+'functions.js');
  return fnMod.httpsCallable(fnMod.getFunctions(app),'gestionarAgentePyrorig');
}

async function getStorageMod(){
  const fb=await asegurarFirebase();
  if(!stMod)stMod=await import(FB+'storage.js');
  return {...fb,stMod,storage:stMod.getStorage(fb.app)};
}

export function normalizarCorreo(c){
  const s=String(c||'').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)?s:'';
}

async function sha256Blob(blob){
  const buf=await blob.arrayBuffer();
  const hash=await crypto.subtle.digest('SHA-256',buf);
  return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');
}

function clonarJson(x){
  return JSON.parse(JSON.stringify(x??null));
}

async function prepararElencoNube(cloudId,elenco,stCtx){
  const out=[];
  for(const act of (Array.isArray(elenco)?elenco:[])){
    const a=clonarJson({...act,vistas:[]});
    for(const v of (Array.isArray(act.vistas)?act.vistas:[])){
      const vc=clonarJson({...v,rostro:v.rostro?{...v.rostro,voz:undefined}:undefined});
      const voz=v?.rostro?.voz;
      if(voz&&typeof voz==='object'&&typeof voz.arrayBuffer==='function'&&voz.size>0){
        const sha=await sha256Blob(voz);
        const mime=voz.type||'audio/wav';
        const path='pyrorig/'+cloudId+'/voces/'+sha;
        const r=stCtx.stMod.ref(stCtx.storage,path);
        let url='';
        try{url=await stCtx.stMod.getDownloadURL(r);}
        catch{
          await stCtx.stMod.uploadBytes(r,voz,{contentType:mime});
          url=await stCtx.stMod.getDownloadURL(r);
        }
        if(!vc.rostro)vc.rostro={};
        vc.rostro.vozRef={sha,path,url,mime};
      }else if(v?.rostro?.vozRef){
        if(!vc.rostro)vc.rostro={};
        vc.rostro.vozRef=clonarJson(v.rostro.vozRef);
      }
      a.vistas.push(vc);
    }
    out.push(a);
  }
  return out;
}

async function subirPiezasNube(cloudId,items,prevRefs,stCtx){
  const mapaPrev=new Map((Array.isArray(prevRefs)?prevRefs:[]).map(r=>[r.sha,r]));
  const refs=[];
  for(const p of (Array.isArray(items)?items:[])){
    if(!p?.sha)continue;
    const exist=mapaPrev.get(p.sha);
    let url=exist?.url||'';
    const path='pyrorig/'+cloudId+'/piezas/'+p.sha;
    const mime=p.original?.type||'image/png';
    if(!url){
      const r=stCtx.stMod.ref(stCtx.storage,path);
      try{url=await stCtx.stMod.getDownloadURL(r);}
      catch{
        if(!p.original)continue;
        await stCtx.stMod.uploadBytes(r,p.original,{contentType:mime});
        url=await stCtx.stMod.getDownloadURL(r);
      }
    }
    refs.push({
      sha:p.sha,
      clave:p.clave||p.sha,
      nombre:p.nombre||'pieza.png',
      w:p.w||0,
      h:p.h||0,
      mime,
      path,
      url,
      ...(p.rig?{rig:clonarJson(p.rig)}:{})
    });
  }
  return refs;
}

export async function listarProyectosCompartidosNube(){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  await user.getIdToken();
  const email=normalizarCorreo(user.email);
  const mapa=new Map();

  const consultas=[fsMod.getDocs(fsMod.query(fsMod.collection(db,COL),fsMod.where('ownerUid','==',user.uid),fsMod.limit(40)))];
  if(email){
    consultas.push(fsMod.getDocs(fsMod.query(fsMod.collection(db,COL),fsMod.where('correosAcceso','array-contains',email),fsMod.limit(40))));
  }
  const snaps=await Promise.allSettled(consultas);
  for(const r of snaps){
    if(r.status!=='fulfilled')continue;
    r.value.forEach(doc=>{
      const d=doc.data()||{};
      const esDueno=d.ownerUid===user.uid;
      const rol=esDueno?'owner':(d.miembros?.[email]?.rol||'lector');
      mapa.set(doc.id,{
        id:doc.id,
        nombre:d.nombre||'Sin título',
        meta:d.meta||null,
        rev:Number(d.rev)||1,
        ownerUid:d.ownerUid||'',
        ownerEmail:d.ownerEmail||'',
        rol,
        miembros:d.miembros||{},
        agentes:d.agentes||{},reservas:d.reservas||{},
        totalPiezas:Array.isArray(d.piezasRef)?d.piezasRef.length:0,
        totalEscenas:Array.isArray(d.escenas)?d.escenas.length:0,
        actualizadoEn:Number(d.actualizadoEn)||0,
        actualizadoPor:d.actualizadoPor||''
      });
    });
  }
  const proyectos=[...mapa.values()].sort((a,b)=>(b.actualizadoEn||0)-(a.actualizadoEn||0));
  return {uid:user.uid,email,proyectos};
}

export function planearSincronizacionCuenta({remotos=[],locales=[]}={}){
  const porCloud=new Map();
  for(const l of (Array.isArray(locales)?locales:[])){
    if(l?.nube?.id)porCloud.set(l.nube.id,l);
  }
  const acciones=[];
  const vistos=new Set();
  for(const r of (Array.isArray(remotos)?remotos:[])){
    if(!r?.id||vistos.has(r.id))continue;
    vistos.add(r.id);
    const loc=porCloud.get(r.id)||null;
    if(!loc){
      acciones.push({accion:'crear',remoto:r,local:null,localId:'nube_'+r.id,revLocal:0});
      continue;
    }
    const revR=Number(r.rev)||1,revL=Number(loc.nube?.rev)||0;
    const tsR=Number(r.actualizadoEn)||0,tsL=Number(loc.nube?.actualizadoEn)||0;
    if(revR>revL||(revR===revL&&tsR>tsL)){
      acciones.push({accion:'actualizar',remoto:r,local:loc,localId:loc.id,revLocal:(Number(loc.rev)||0)+1});
    }else{
      acciones.push({accion:'igual',remoto:r,local:loc,localId:loc.id,revLocal:Number(loc.rev)||0});
    }
  }
  return acciones;
}

export async function observarProyectosCuentaNube({onProyectos,onError}={}){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  await user.getIdToken();
  const email=normalizarCorreo(user.email);
  const porDueno=new Map(),porCorreo=new Map();
  let cerrado=false;

  const mapDoc=doc=>{
    const d=doc.data()||{};
    const esDueno=d.ownerUid===user.uid;
    const rol=esDueno?'owner':(d.miembros?.[email]?.rol||'lector');
    return {
      id:doc.id,
      nombre:d.nombre||'Sin título',
      meta:d.meta||null,
      rev:Number(d.rev)||1,
      ownerUid:d.ownerUid||'',
      ownerEmail:d.ownerEmail||'',
      rol,
      miembros:d.miembros||{},
      agentes:d.agentes||{},
      reservas:d.reservas||{},
      totalPiezas:Array.isArray(d.piezasRef)?d.piezasRef.length:0,
      totalEscenas:Array.isArray(d.escenas)?d.escenas.length:0,
      actualizadoEn:Number(d.actualizadoEn)||0,
      actualizadoPor:d.actualizadoPor||'',
      _data:d
    };
  };

  const emitir=()=>{
    if(cerrado)return;
    const mapa=new Map();
    for(const [k,v] of porCorreo)mapa.set(k,v);
    for(const [k,v] of porDueno)mapa.set(k,v);
    const proyectos=[...mapa.values()].sort((a,b)=>(b.actualizadoEn||0)-(a.actualizadoEn||0));
    onProyectos?.({uid:user.uid,email,proyectos});
  };

  const offs=[];
  const q1=fsMod.query(fsMod.collection(db,COL),fsMod.where('ownerUid','==',user.uid),fsMod.limit(40));
  offs.push(fsMod.onSnapshot(q1,snap=>{
    porDueno.clear();
    snap.forEach(doc=>porDueno.set(doc.id,mapDoc(doc)));
    emitir();
  },err=>{if(!cerrado)onError?.(err);}));

  if(email){
    const q2=fsMod.query(fsMod.collection(db,COL),fsMod.where('correosAcceso','array-contains',email),fsMod.limit(40));
    offs.push(fsMod.onSnapshot(q2,snap=>{
      porCorreo.clear();
      snap.forEach(doc=>porCorreo.set(doc.id,mapDoc(doc)));
      emitir();
    },err=>{if(!cerrado)onError?.(err);}));
  }

  return ()=>{
    cerrado=true;
    for(const off of offs){try{off();}catch{}}
  };
}

export async function obtenerMetaProyectoNube(cloudId){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const snap=await fsMod.getDoc(fsMod.doc(db,COL,cloudId));
  if(!snap.exists())return null;
  const d=snap.data()||{};
  const email=normalizarCorreo(user.email);
  const rol=d.ownerUid===user.uid?'owner':(d.miembros?.[email]?.rol||'lector');
  return {
    id:snap.id,
    nombre:d.nombre||'',
    rev:Number(d.rev)||1,
    ownerUid:d.ownerUid||'',
    ownerEmail:d.ownerEmail||'',
    rol,
    miembros:d.miembros||{},
    correosAcceso:Array.isArray(d.correosAcceso)?d.correosAcceso:[],
    agentes:d.agentes||{},
    actualizadoEn:Number(d.actualizadoEn)||0,
    actualizadoPor:d.actualizadoPor||''
  };
}

export async function publicarProyectoNube({obraActual,items=[],onEstado}={}){
  if(!obraActual)throw Error('Abre una obra antes de sincronizar.');
  const stCtx=await getStorageMod();
  const {db,auth,fsMod}=stCtx;
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const email=normalizarCorreo(user.email);
  const ahora=Date.now();
  const existenteId=obraActual.nube?.id||'';

  if(!existenteId){
    const cloudId='pry_'+ahora.toString(36)+'_'+Math.random().toString(36).slice(2,7);
    const refDoc=fsMod.doc(db,COL,cloudId);
    onEstado?.('Creando espacio compartido en Firestore…');
    const correos=email?[email]:[];
    await fsMod.setDoc(refDoc,{
      version:1,
      ownerUid:user.uid,
      ownerEmail:email,
      nombre:String(obraActual.nombre||'Proyecto').slice(0,100),
      idea:String(obraActual.idea||'').slice(0,150000),
      meta:obraActual.meta?clonarJson(obraActual.meta):null,
      elenco:[],
      escenas:clonarJson(obraActual.escenas||[]),
      calibres:clonarJson(obraActual.calibres?.length?obraActual.calibres:listarCalibresPersonalizados()),
      piezasRef:[],
      miembros:{},
      correosAcceso:correos,
      agentes:{},
      rev:1,
      creadoEn:ahora,
      actualizadoEn:ahora,
      actualizadoPor:email||user.uid
    });
    let revFinal=1;
    const tieneActivos=items.length>0||(Array.isArray(obraActual.elenco)&&obraActual.elenco.length>0);
    if(tieneActivos){
      onEstado?.('Subiendo '+items.length+' pieza(s) a Storage…');
      const piezasRef=await subirPiezasNube(cloudId,items,[],stCtx);
      const elencoNube=await prepararElencoNube(cloudId,obraActual.elenco||[],stCtx);
      await fsMod.updateDoc(refDoc,{
        piezasRef,
        elenco:elencoNube,
        escenas:clonarJson(obraActual.escenas||[]),
        rev:2,
        actualizadoEn:Date.now(),
        actualizadoPor:email||user.uid
      });
      revFinal=2;
    }
    return {
      nube:{id:cloudId,ownerUid:user.uid,ownerEmail:email,rol:'owner',rev:revFinal,actualizadoEn:Date.now(),actualizadoPor:email||user.uid},
      creado:true
    };
  }

  const refDoc=fsMod.doc(db,COL,existenteId);
  const snapPrev=await fsMod.getDoc(refDoc);
  if(!snapPrev.exists())throw Error('El proyecto compartido ya no existe en la nube.');
  const prevData=snapPrev.data()||{};
  const revEsperada=Number(obraActual.nube?.rev)||0;
  const revRemota=Number(prevData.rev)||1;
  if(revEsperada&&revRemota!==revEsperada){
    const err=Error('Conflicto: '+((prevData.actualizadoPor||'otro usuario')+' subió la rev '+revRemota+'. Trae la última versión antes de subir.'));
    err.code='CONFLICTO_REV';err.revRemota=revRemota;err.actualizadoPor=prevData.actualizadoPor||'';
    throw err;
  }

  onEstado?.('Sincronizando activos nuevos en Storage…');
  const piezasRef=await subirPiezasNube(existenteId,items,prevData.piezasRef||[],stCtx);
  const elencoNube=await prepararElencoNube(existenteId,obraActual.elenco||[],stCtx);

  onEstado?.('Guardando revisión '+(revRemota+1)+' con candado anti-pisado…');
  const revNueva=await fsMod.runTransaction(db,async tx=>{
    const s=await tx.get(refDoc);
    if(!s.exists())throw Error('El proyecto compartido fue eliminado.');
    const cur=s.data()||{};
    const rCur=Number(cur.rev)||1;
    if(rCur!==revRemota){
      const err=Error('Conflicto simultáneo: rev '+rCur+' subida por '+(cur.actualizadoPor||'otro colaborador')+'.');
      err.code='CONFLICTO_REV';err.revRemota=rCur;err.actualizadoPor=cur.actualizadoPor||'';
      throw err;
    }
    const nextRev=rCur+1;
    tx.update(refDoc,{
      nombre:String(obraActual.nombre||'Proyecto').slice(0,100),
      idea:String(obraActual.idea||'').slice(0,150000),
      meta:obraActual.meta?clonarJson(obraActual.meta):null,
      elenco:elencoNube,
      escenas:clonarJson(obraActual.escenas||[]),
      calibres:clonarJson(obraActual.calibres?.length?obraActual.calibres:listarCalibresPersonalizados()),
      piezasRef,
      rev:nextRev,
      actualizadoEn:Date.now(),
      actualizadoPor:email||user.uid
    });
    return nextRev;
  });

  const rol=prevData.ownerUid===user.uid?'owner':(prevData.miembros?.[email]?.rol||'editor');
  return {
    nube:{id:existenteId,ownerUid:prevData.ownerUid||'',ownerEmail:prevData.ownerEmail||'',rol,rev:revNueva,actualizadoEn:Date.now(),actualizadoPor:email||user.uid},
    creado:false
  };
}

export async function abrirProyectoCompartidoNube(cloudId,{localId,revLocal=0,piezasLocales=[],vocesLocales=null,docData=null,onEstado}={}){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  let d=docData;
  if(!d){
    const snap=await fsMod.getDoc(fsMod.doc(db,COL,cloudId));
    if(!snap.exists())throw Error('Proyecto compartido no encontrado.');
    d=snap.data()||{};
  }
  if(Array.isArray(d.calibres)&&d.calibres.length)importarCalibresPersonalizados(d.calibres);
  const email=normalizarCorreo(user.email);
  const rol=d.ownerUid===user.uid?'owner':(d.miembros?.[email]?.rol||'lector');

  const cachePiezas=new Map();
  for(const pl of (Array.isArray(piezasLocales)?piezasLocales:[])){
    if(pl?.sha&&pl?.original&&pl?.mini)cachePiezas.set(pl.sha,pl);
  }
  const items=[];
  const refs=Array.isArray(d.piezasRef)?d.piezasRef:[];
  for(let i=0;i<refs.length;i++){
    const ref=refs[i];
    if(!ref?.url)continue;
    const hit=ref.sha?cachePiezas.get(ref.sha):null;
    if(hit){
      const clon={...hit,nombre:ref.nombre||hit.nombre,clave:ref.clave||hit.clave||hit.sha};
      if(ref.rig)clon.rig=clonarJson(ref.rig);
      else delete clon.rig;
      items.push(clon);
      continue;
    }
    onEstado?.('Descargando pieza '+(i+1)+'/'+refs.length+'…');
    const r=await fetch(ref.url);
    if(!r.ok)throw Error('No se pudo descargar la pieza '+(ref.nombre||i+1)+' (HTTP '+r.status+').');
    const blob=await r.blob();
    const p=await preparar(blob,ref.nombre||'pieza.png');
    if(ref.rig)p.rig=clonarJson(ref.rig);
    if(ref.clave)p.clave=ref.clave;
    items.push(p);
  }

  const elenco=clonarJson(d.elenco||[]);
  for(const act of elenco){
    for(const v of (Array.isArray(act.vistas)?act.vistas:[])){
      const vr=v?.rostro?.vozRef;
      if(vr?.url){
        const hitV=vr.sha&&vocesLocales?.get?.(vr.sha);
        if(hitV){v.rostro.voz=hitV;continue;}
        const r=await fetch(vr.url);
        if(!r.ok)throw Error('No se pudo descargar la voz de '+(act.nombre||'personaje')+' (HTTP '+r.status+').');
        v.rostro.voz=await r.blob();
      }
    }
  }

  const nube={
    id:cloudId,
    ownerUid:d.ownerUid||'',
    ownerEmail:d.ownerEmail||'',
    rol,
    rev:Number(d.rev)||1,
    actualizadoEn:Number(d.actualizadoEn)||Date.now(),
    actualizadoPor:d.actualizadoPor||''
  };
  const o={
    id:localId||('nube_'+cloudId),
    nombre:String(d.nombre||'Proyecto compartido').slice(0,100),
    idea:String(d.idea||''),
    version:1,
    creada:Number(d.creadoEn)||Date.now(),
    rev:Math.max(0,Number(revLocal)||0),
    ...(d.meta?{meta:clonarJson(d.meta)}:{}),
    ...(Array.isArray(d.calibres)&&d.calibres.length?{calibres:clonarJson(d.calibres)}:{}),
    elenco,
    escenas:clonarJson(d.escenas||[]),
    nube
  };
  return {o,items,nube};
}

export async function gestionarMiembroProyectoNube({cloudId,correo,rol='editor',accion='agregar'}){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const mail=normalizarCorreo(correo);
  if(!mail)throw Error('Escribe un correo válido.');
  if(accion==='agregar'&&rol!=='editor'&&rol!=='lector')throw Error('Rol inválido.');
  const refDoc=fsMod.doc(db,COL,cloudId);

  return await fsMod.runTransaction(db,async tx=>{
    const s=await tx.get(refDoc);
    if(!s.exists())throw Error('Proyecto no encontrado.');
    const cur=s.data()||{};
    if(cur.ownerUid!==user.uid)throw Error('Solo el dueño puede administrar colaboradores.');
    if(mail===normalizarCorreo(cur.ownerEmail))throw Error('Ese correo ya es el dueño del proyecto.');
    const miembros={...(cur.miembros||{})};
    if(accion==='revocar')delete miembros[mail];
    else miembros[mail]={rol,agregadoEn:Date.now()};
    const ownerM=normalizarCorreo(cur.ownerEmail);
    const correosAcceso=[...new Set([...(ownerM?[ownerM]:[]),...Object.keys(miembros)])];
    const nextRev=(Number(cur.rev)||1)+1;
    tx.update(refDoc,{
      miembros,
      correosAcceso,
      rev:nextRev,
      actualizadoEn:Date.now(),
      actualizadoPor:ownerM||user.uid
    });
    return {miembros,correosAcceso,rev:nextRev};
  });
}

export async function gestionarAgenteProyectoNube({cloudId,nombre,scopes=['piezas'],accion='agregar',agenteId}={}){
  const fn=await getCallableAgente();
  const op=accion==='revocar'?'revocar':'crear';
  const res=await fn({proyectoId:cloudId,accion:op,nombre,scopes,agenteId});
  const d=res?.data||{};
  if(!d.success)throw Error(d.error||'No se pudo actualizar el agente.');
  return d;
}

function extraerRutasStorageDoc(d){
  const rutas=[];
  for(const r of (Array.isArray(d?.piezasRef)?d.piezasRef:[])){
    if(typeof r?.path==='string'&&r.path.trim())rutas.push(r.path.trim());
  }
  for(const act of (Array.isArray(d?.elenco)?d.elenco:[])){
    for(const v of (Array.isArray(act?.vistas)?act.vistas:[])){
      const p=v?.rostro?.vozRef?.path;
      if(typeof p==='string'&&p.trim())rutas.push(p.trim());
    }
  }
  return [...new Set(rutas)];
}

export function planearBorradoProyectoNube({cloudId,docObjetivo,uidActual,otrosDocs=[],rutasStorageExtra=[]}={}){
  const id=String(cloudId||'').trim();
  if(!id||!/^[A-Za-z0-9_-]{4,80}$/.test(id))throw Error('ID de proyecto inválido.');
  if(!docObjetivo||typeof docObjetivo!=='object')throw Error('Proyecto no encontrado en la nube.');
  if(!uidActual||docObjetivo.ownerUid!==uidActual){
    throw Error('Solo el propietario puede eliminar este proyecto de la nube.');
  }
  const prefijo='pyrorig/'+id+'/';
  const usadasPorOtros=new Set();
  for(const otro of (Array.isArray(otrosDocs)?otrosDocs:[])){
    if(!otro||otro.id===id)continue;
    for(const r of extraerRutasStorageDoc(otro.data||otro))usadasPorOtros.add(r);
  }
  const candidatas=[...new Set([...extraerRutasStorageDoc(docObjetivo),...(Array.isArray(rutasStorageExtra)?rutasStorageExtra:[])])];
  const rutasEliminar=[],protegidasCompartidas=[],excluidasOtroModulo=[];
  for(const ruta of candidatas){
    if(!ruta.startsWith(prefijo)){
      excluidasOtroModulo.push(ruta);
      continue;
    }
    if(usadasPorOtros.has(ruta)){
      protegidasCompartidas.push(ruta);
      continue;
    }
    rutasEliminar.push(ruta);
  }
  const miembros=Object.keys(docObjetivo.miembros||{});
  const agentes=Object.keys(docObjetivo.agentes||{});
  const totalVoces=extraerRutasStorageDoc(docObjetivo).filter(r=>r.includes('/voces/')).length;
  return {
    cloudId:id,
    nombre:String(docObjetivo.nombre||'Sin título'),
    rev:Number(docObjetivo.rev)||1,
    ownerEmail:String(docObjetivo.ownerEmail||''),
    totalPiezas:Array.isArray(docObjetivo.piezasRef)?docObjetivo.piezasRef.length:0,
    totalVoces,
    totalEscenas:Array.isArray(docObjetivo.escenas)?docObjetivo.escenas.length:0,
    colaboradores:miembros,
    agentes,
    rutasEliminar,
    protegidasCompartidas,
    excluidasOtroModulo
  };
}

async function listarRutasCarpetaProyecto(stCtx,cloudId){
  const out=[];
  if(typeof stCtx?.stMod?.listAll!=='function')return out;
  for(const sub of ['piezas','voces']){
    try{
      const r=stCtx.stMod.ref(stCtx.storage,'pyrorig/'+cloudId+'/'+sub);
      const res=await stCtx.stMod.listAll(r);
      for(const item of (res?.items||[])){
        if(item?.fullPath)out.push(item.fullPath);
      }
    }catch{}
  }
  return out;
}

export async function inspeccionarBorradoProyectoNube(cloudId,{deps}={}){
  const stCtx=deps?.stCtx||(await getStorageMod());
  const {db,auth,fsMod}=stCtx;
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const snap=await fsMod.getDoc(fsMod.doc(db,COL,cloudId));
  if(!snap.exists())throw Error('Proyecto no encontrado en la nube ('+cloudId+').');
  const d=snap.data()||{};
  const otrosSnap=await fsMod.getDocs(fsMod.query(fsMod.collection(db,COL),fsMod.where('ownerUid','==',user.uid),fsMod.limit(40)));
  const otrosDocs=[];
  otrosSnap.forEach(doc=>{if(doc.id!==cloudId)otrosDocs.push({id:doc.id,data:doc.data()||{}});});
  const rutasExtra=deps?.listarRutas?(await deps.listarRutas(cloudId)):(await listarRutasCarpetaProyecto(stCtx,cloudId));
  return planearBorradoProyectoNube({cloudId,docObjetivo:d,uidActual:user.uid,otrosDocs,rutasStorageExtra:rutasExtra});
}

export async function eliminarProyectoNube(cloudId,{onEstado,deps}={}){
  const stCtx=deps?.stCtx||(await getStorageMod());
  const {db,auth,fsMod,stMod,storage}=stCtx;
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  onEstado?.('Verificando propietario y referencias…');
  const refDoc=fsMod.doc(db,COL,cloudId);
  const snap=await fsMod.getDoc(refDoc);
  if(!snap.exists()){
    const post=deps?.listarPost?(await deps.listarPost()):(await listarProyectosCompartidosNube());
    return {
      eliminado:true,yaNoExistia:true,
      verificadoAusente:!post.proyectos.some(p=>p.id===cloudId),
      cloudId,nombre:'',archivosEliminados:0,archivosOmitidos:0,agentesRevocados:0,
      restantes:post.proyectos.length
    };
  }
  const d=snap.data()||{};
  const otrosSnap=await fsMod.getDocs(fsMod.query(fsMod.collection(db,COL),fsMod.where('ownerUid','==',user.uid),fsMod.limit(40)));
  const otrosDocs=[];
  otrosSnap.forEach(doc=>{if(doc.id!==cloudId)otrosDocs.push({id:doc.id,data:doc.data()||{}});});
  const rutasExtra=deps?.listarRutas?(await deps.listarRutas(cloudId)):(await listarRutasCarpetaProyecto(stCtx,cloudId));
  const plan=planearBorradoProyectoNube({cloudId,docObjetivo:d,uidActual:user.uid,otrosDocs,rutasStorageExtra:rutasExtra});

  // 1. Revocar agentes vinculados (reanudable)
  let agentesRevocados=0;
  const revocarAg=deps?.revocarAgente||(aid=>gestionarAgenteProyectoNube({cloudId,agenteId:aid,accion:'revocar'}));
  for(const aid of plan.agentes){
    onEstado?.('Revocando agente '+aid+'…');
    try{await revocarAg(aid);agentesRevocados++;}catch{}
  }

  // 2. Limpiar piezas y voces estrictamente bajo pyrorig/{cloudId}/ mientras el doc existe (pyroExiste() en storage.rules)
  let archivosEliminados=0,archivosYaAusentes=0;
  for(let i=0;i<plan.rutasEliminar.length;i++){
    const ruta=plan.rutasEliminar[i];
    onEstado?.('Eliminando archivo '+(i+1)+'/'+plan.rutasEliminar.length+'…');
    try{
      await stMod.deleteObject(stMod.ref(storage,ruta));
      archivosEliminados++;
    }catch(e){
      const code=String(e?.code||'');
      if(code==='storage/object-not-found'||code==='object-not-found'){
        archivosYaAusentes++;
      }else{
        const err=Error('Limpieza interrumpida en archivo '+(i+1)+'/'+plan.rutasEliminar.length+' ('+(e?.message||code||'red')+'). Vuelve a confirmar para reanudar sin perder progreso.');
        err.code='BORRADO_PARCIAL';
        err.progreso={archivosEliminados,archivosYaAusentes,restantes:plan.rutasEliminar.length-i};
        throw err;
      }
    }
  }

  // 3. Eliminar el documento maestro en Firestore solo tras completar Storage
  onEstado?.('Eliminando registro del proyecto en Firestore…');
  await fsMod.deleteDoc(refDoc);

  // 4. Re-listar nube para recibo verificable
  onEstado?.('Comprobando desaparición en la nube…');
  const post=deps?.listarPost?(await deps.listarPost()):(await listarProyectosCompartidosNube());
  const verificadoAusente=!post.proyectos.some(p=>p.id===cloudId);
  return {
    eliminado:true,
    yaNoExistia:false,
    verificadoAusente,
    cloudId,
    nombre:plan.nombre,
    archivosEliminados,
    archivosYaAusentes,
    archivosOmitidos:plan.protegidasCompartidas.length+plan.excluidasOtroModulo.length,
    agentesRevocados,
    restantes:post.proyectos.length
  };
}
