import {asegurarFirebase} from './nube.mjs';
import {preparar} from '../factory/imagen.mjs';

const FB='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
const COL='pyrorig_proyectos';
let stMod=null;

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
        agentes:d.agentes||{},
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

export async function abrirProyectoCompartidoNube(cloudId,{localId,onEstado}={}){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const snap=await fsMod.getDoc(fsMod.doc(db,COL,cloudId));
  if(!snap.exists())throw Error('Proyecto compartido no encontrado.');
  const d=snap.data()||{};
  const email=normalizarCorreo(user.email);
  const rol=d.ownerUid===user.uid?'owner':(d.miembros?.[email]?.rol||'lector');

  const items=[];
  const refs=Array.isArray(d.piezasRef)?d.piezasRef:[];
  for(let i=0;i<refs.length;i++){
    const ref=refs[i];
    if(!ref?.url)continue;
    onEstado?.('Descargando pieza '+(i+1)+'/'+refs.length+'…');
    try{
      const r=await fetch(ref.url);
      if(!r.ok)continue;
      const blob=await r.blob();
      const p=await preparar(blob,ref.nombre||'pieza.png');
      if(ref.rig)p.rig=clonarJson(ref.rig);
      if(ref.clave)p.clave=ref.clave;
      items.push(p);
    }catch{}
  }

  const elenco=clonarJson(d.elenco||[]);
  for(const act of elenco){
    for(const v of (Array.isArray(act.vistas)?act.vistas:[])){
      const vr=v?.rostro?.vozRef;
      if(vr?.url){
        try{
          const r=await fetch(vr.url);
          if(r.ok)v.rostro.voz=await r.blob();
        }catch{}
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
    rev:0,
    ...(d.meta?{meta:clonarJson(d.meta)}:{}),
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
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const refDoc=fsMod.doc(db,COL,cloudId);
  const validos=['guion','piezas','personajes','escenas'];

  return await fsMod.runTransaction(db,async tx=>{
    const s=await tx.get(refDoc);
    if(!s.exists())throw Error('Proyecto no encontrado.');
    const cur=s.data()||{};
    if(cur.ownerUid!==user.uid)throw Error('Solo el dueño puede administrar agentes IA.');
    const agentes={...(cur.agentes||{})};
    if(accion==='revocar'){
      if(!agenteId||!agentes[agenteId])throw Error('Agente no encontrado.');
      delete agentes[agenteId];
    }else{
      const nom=String(nombre||'').trim().slice(0,40);
      if(!nom)throw Error('Escribe el nombre del agente (ej. Ini, Dot, Astra).');
      const sc=[...new Set((Array.isArray(scopes)?scopes:[]).filter(x=>validos.includes(x)))];
      if(!sc.length)throw Error('Selecciona al menos un permiso para el agente.');
      const id='ag_'+nom.toLowerCase().replace(/[^a-z0-9]+/g,'_').slice(0,18)+'_'+Date.now().toString(36).slice(-4);
      agentes[id]={nombre:nom,scopes:sc,activo:true,creadoEn:Date.now()};
    }
    const nextRev=(Number(cur.rev)||1)+1;
    tx.update(refDoc,{
      agentes,
      rev:nextRev,
      actualizadoEn:Date.now(),
      actualizadoPor:normalizarCorreo(cur.ownerEmail)||user.uid
    });
    return {agentes,rev:nextRev};
  });
}
