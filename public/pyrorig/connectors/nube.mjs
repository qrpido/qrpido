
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
    const [authMod,fsMod]=await Promise.all([
      import(FB+'auth.js'),
      import(FB+'firestore.js')
    ]);
    const cfg=await import('/firebase-config.js');
    const app=cfg?.app||cfg?.db?.app;
    if(!app||!cfg?.db)throw Error('Configuración de Firebase no disponible.');
    const auth=authMod.getAuth(app);
    if(typeof auth.authStateReady==='function')await auth.authStateReady();
    return {app,db:cfg.db,auth,authMod,fsMod};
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
      for(const p of d.personajes){const imgs=[];extraerUrlsImagen(p,imgs,new Set());personajes.push({...p,_docId:doc.id,_imgs:imgs});}
    }else if(d.nombre||d.encuesta_60_campos||d.encuesta_v2||d.blueprint_v2){
      const imgs=[];extraerUrlsImagen(d,imgs,new Set());personajes.push({...d,nombre:d.nombre||d.encuesta_60_campos?.nombre_personaje||doc.id,_docId:doc.id,_imgs:imgs});
    }
  }
  return {uid:user.uid,email:user.email||'',totalDocs:snap.size,personajes};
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
