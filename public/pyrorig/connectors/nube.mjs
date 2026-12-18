const FB_BASE='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
let carga=null;

function cargarScript(src){
  return new Promise((ok,no)=>{
    if(document.querySelector('script[src="'+src+'"]'))return ok();
    const s=document.createElement('script');
    s.src=src;s.async=false;s.onload=ok;s.onerror=()=>no(Error('No se pudo cargar '+src));
    document.head.append(s);
  });
}

export async function asegurarFirebase(){
  if(globalThis.firebase?.apps?.length)return globalThis.firebase;
  if(!carga)carga=(async()=>{
    await cargarScript(FB_BASE+'app-compat.js');
    await cargarScript(FB_BASE+'auth-compat.js');
    await cargarScript(FB_BASE+'firestore-compat.js');
    await cargarScript('/firebase-config.js');
    if(!globalThis.firebase?.apps?.length)throw Error('Configuración de Firebase no disponible.');
    return globalThis.firebase;
  })().catch(e=>{carga=null;throw e;});
  return carga;
}

export async function entrarConGoogle(){
  const fb=await asegurarFirebase();
  const auth=fb.auth();
  if(auth.currentUser)return auth.currentUser;
  const prov=new fb.auth.GoogleAuthProvider();
  prov.setCustomParameters({prompt:'select_account'});
  try{
    const res=await auth.signInWithPopup(prov);
    return res.user;
  }catch(err){
    if(err?.code==='auth/popup-blocked'||err?.code==='auth/operation-not-supported-in-this-environment'){
      await auth.signInWithRedirect(prov);
      return null;
    }
    throw err;
  }
}

export async function recuperarSesionGoogle(){
  if(!globalThis.navigator?.onLine)return null;
  try{
    const fb=await asegurarFirebase();
    const auth=fb.auth();
    const redir=await auth.getRedirectResult().catch(()=>null);
    if(redir?.user)return redir.user;
    return await new Promise(ok=>{
      const off=auth.onAuthStateChanged(u=>{off();ok(u||null);});
      setTimeout(()=>{try{off();}catch{}ok(auth.currentUser||null);},2500);
    });
  }catch{return null;}
}

export async function leerBibliotecaPiroNube(){
  const fb=await asegurarFirebase();
  const user=fb.auth().currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const db=fb.firestore();
  const snap=await db.collection('bib_pirobonianos').limit(60).get();
  const personajes=[];
  snap.forEach(doc=>{
    const d=doc.data()||{};
    if(Array.isArray(d.personajes)){
      for(const p of d.personajes)personajes.push({...p,_docId:doc.id});
    }else if(d.nombre||d.encuesta_60_campos||d.encuesta_v2||d.blueprint_v2){
      personajes.push({...d,nombre:d.nombre||d.encuesta_60_campos?.nombre_personaje||doc.id,_docId:doc.id});
    }
  });
  return {uid:user.uid,email:user.email||'',totalDocs:snap.size,personajes};
}
