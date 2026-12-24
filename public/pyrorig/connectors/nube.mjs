
function extraerUrlsImagen(obj,out,vistos){
  if(!obj||out.length>=12)return;
  if(typeof obj==='string'){
    const s=obj.trim();
    if((s.startsWith('https://firebasestorage.googleapis.com/')||s.startsWith('data:image/'))&&!vistos.has(s)){
      vistos.add(s);out.push(s);
    }
    return;
  }
  if(Array.isArray(obj)){for(const x of obj)extraerUrlsImagen(x,out,vistos);return;}
  if(typeof obj==='object'){
    for(const [k,v] of Object.entries(obj)){
      if(k==='_storage_url')continue;
      extraerUrlsImagen(v,out,vistos);
    }
  }
}
const FB='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
let carga=null;

export async function asegurarFirebase(){
  if(!carga)carga=(async()=>{
    const [authMod,fsMod,checkMod]=await Promise.all([
      import(FB+'auth.js'),
      import(FB+'firestore.js'),
      import(FB+'app-check.js').catch(()=>null)
    ]);
    const cfg=await import('/firebase-config.js');
    const app=cfg?.app||cfg?.db?.app;
    if(!app||!cfg?.db)throw Error('Configuración de Firebase no disponible.');
    if(checkMod&&!globalThis.__PYRO_APPCHECK__){
      try{
        globalThis.__PYRO_APPCHECK__=checkMod.initializeAppCheck(app,{
          provider:new checkMod.ReCaptchaV3Provider('6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18'),
          isTokenAutoRefreshEnabled:true
        });
      }catch{}
    }
    const auth=authMod.getAuth(app);
    if(typeof auth.authStateReady==='function')await auth.authStateReady();
    return {app,db:cfg.db,auth,authMod,fsMod,checkMod};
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
  const proyectos=[];
  const sueltos=[];
  for(const doc of snap.docs){
    let d=doc.data()||{};
    if(d._storage_overflow&&d._storage_url){const res=await fetch(d._storage_url);if(res.ok)d=await res.json();}
    if(Array.isArray(d.personajes)){
      const lista=[];
      for(const p of d.personajes){
        const imgs=[];extraerUrlsImagen(p,imgs,new Set());
        const item={...p,_docId:doc.id,_imgs:imgs};
        lista.push(item);personajes.push(item);
      }
      const nom=String(d.meta_proyecto?.nombre||d.titulo||d.nombre_proyecto||d.nombre||doc.id).trim().slice(0,100);
      const resumen=String(d.resumen||d.sinopsis||d.descripcion||d.meta_proyecto?.descripcion||'').trim();
      if(lista.length||nom){
        proyectos.push({docId:doc.id,nombre:nom,resumen,personajes:lista,escenas:Array.isArray(d.escenas)?d.escenas:[]});
      }
    }else if(d.nombre||d.encuesta_60_campos||d.encuesta_v2||d.blueprint_v2){
      const imgs=[];extraerUrlsImagen(d,imgs,new Set());
      const item={...d,nombre:d.nombre||d.encuesta_60_campos?.nombre_personaje||doc.id,_docId:doc.id,_imgs:imgs};
      personajes.push(item);
      sueltos.push(item);
    }
  }
  if(sueltos.length){
    proyectos.push({docId:'sueltos',nombre:'PIRO Nube · Fichas ('+sueltos.length+')',resumen:'',personajes:sueltos,escenas:[]});
  }
  return {uid:user.uid,email:user.email||'',totalDocs:snap.size,personajes,proyectos};
}

export async function cerrarSesionGoogle(){
  const {auth,authMod}=await asegurarFirebase();
  await authMod.signOut(auth);
  try{localStorage.removeItem('pyrorig_modo');localStorage.removeItem('pyrorig_auth_pending');}catch{}
}

export async function obtenerEstadoCuentaNube(){
  if(!globalThis.navigator?.onLine)return {conectado:false,offline:true,email:'',nombre:'',uid:'',rol:''};
  const {auth,db,fsMod}=await asegurarFirebase();
  const u=auth.currentUser||(await recuperarSesionGoogle().catch(()=>null));
  if(!u)return {conectado:false,offline:false,email:'',nombre:'',uid:'',rol:''};
  let rol='usuario';
  try{
    const s=await fsMod.getDoc(fsMod.doc(db,'Usuarios_Admin',u.uid));
    if(s.exists()&&s.data()?.rol)rol=String(s.data().rol);
  }catch{}
  return {conectado:true,offline:false,email:u.email||'',nombre:u.displayName||'',uid:u.uid,rol};
}

export async function usuarioActualNube(){
  const {auth}=await asegurarFirebase();
  return auth.currentUser||null;
}

export async function llamarEdtSync(body){
  if(!globalThis.navigator?.onLine)throw Error('Sin conexión a internet.');
  const {auth,checkMod}=await asegurarFirebase();
  const user=auth.currentUser||(await recuperarSesionGoogle().catch(()=>null));
  if(!user)throw Object.assign(Error('Inicia sesión con Google primero.'),{code:'NO_AUTENTICADO',status:401});
  const idTok=await user.getIdToken();
  let acTok='';
  if(checkMod&&globalThis.__PYRO_APPCHECK__){
    const ac=await checkMod.getToken(globalThis.__PYRO_APPCHECK__,false).catch(e=>{throw Error('App Check no disponible: '+(e?.code||e?.message||'error'));});
    acTok=ac?.token||'';
  }
  const resp=await fetch(new URL('/edt-api/cuenta/sync',location.origin),{
    method:'POST',
    cache:'no-store',
    credentials:'same-origin',
    headers:{
      'Content-Type':'application/json',
      Authorization:'Bearer '+idTok,
      ...(acTok?{'X-Firebase-AppCheck':acTok}:{})
    },
    body:JSON.stringify(body||{})
  });
  const data=await resp.json().catch(()=>({}));
  if(!resp.ok||data?.ok===false){
    throw Object.assign(Error(data?.message||data?.error||('HTTP_'+resp.status)),{status:resp.status,code:data?.error||''});
  }
  return data;
}
