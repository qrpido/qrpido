const FB='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
let carga=null;

export async function asegurarFirebase(){
  if(!carga)carga=(async()=>{
    const [cfg,authMod,fsMod]=await Promise.all([
      import('/firebase-config.js'),
      import(FB+'auth.js'),
      import(FB+'firestore.js')
    ]);
    if(!cfg?.app||!cfg?.db)throw Error('Configuración de Firebase no disponible.');
    const auth=authMod.getAuth(cfg.app);
    return {app:cfg.app,db:cfg.db,auth,authMod,fsMod};
  })().catch(e=>{carga=null;throw e;});
  return carga;
}

export async function entrarConGoogle(){
  const {auth,authMod}=await asegurarFirebase();
  if(auth.currentUser)return auth.currentUser;
  const prov=new authMod.GoogleAuthProvider();
  prov.setCustomParameters({prompt:'select_account'});
  try{
    const res=await authMod.signInWithPopup(auth,prov);
    return res.user;
  }catch(err){
    const code=err?.code||'';
    if(code==='auth/popup-blocked'||code==='auth/operation-not-supported-in-this-environment'){
      try{localStorage.setItem('pyrorig_auth_pending','1');}catch{}
      await authMod.signInWithRedirect(auth,prov);
      return null;
    }
    throw err;
  }
}

export async function recuperarSesionGoogle(){
  if(!globalThis.navigator?.onLine)return null;
  try{
    const {auth,authMod}=await asegurarFirebase();
    const redir=await authMod.getRedirectResult(auth);
    if(redir?.user)return redir.user;
    if(auth.currentUser)return auth.currentUser;
    return await new Promise(ok=>{
      let listo=false,off=()=>{};
      const fin=u=>{if(!listo){listo=true;try{off();}catch{}ok(u||null);}};
      off=authMod.onAuthStateChanged(auth,u=>fin(u));
      setTimeout(()=>fin(auth.currentUser),2500);
    });
  }catch(e){if(e?.code)throw e;return null;}
}

export async function leerBibliotecaPiroNube(){
  const {db,auth,fsMod}=await asegurarFirebase();
  const user=auth.currentUser;
  if(!user)throw Error('Inicia sesión con Google primero.');
  const snap=await fsMod.getDocs(fsMod.query(fsMod.collection(db,'Pirobonianos_EDT'),fsMod.limit(60)));
  const personajes=[];
  for(const doc of snap.docs){
    let d=doc.data()||{};
    if(d._storage_overflow&&d._storage_url){const res=await fetch(d._storage_url);if(res.ok)d=await res.json();}
    if(Array.isArray(d.personajes)){
      for(const p of d.personajes)personajes.push({...p,_docId:doc.id});
    }else if(d.nombre||d.encuesta_60_campos||d.encuesta_v2||d.blueprint_v2){
      personajes.push({...d,nombre:d.nombre||d.encuesta_60_campos?.nombre_personaje||doc.id,_docId:doc.id});
    }
  }
  return {uid:user.uid,email:user.email||'',totalDocs:snap.size,personajes};
}
