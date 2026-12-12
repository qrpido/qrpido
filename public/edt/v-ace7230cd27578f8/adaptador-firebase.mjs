// Funciones oficiales de Firebase inyectadas para que la prueba no toque el servicio real.
export function crearIdentidadEdt({sdk,auth,comprobarAplicacion}) {
 if(auth?.app?.options?.projectId!=='geo-katu')throw Error('INSTANCIA_EDT_REQUERIDA');
 if(typeof comprobarAplicacion!=='function')throw Error('VERIFICACION_EDT_REQUERIDA');
 const normalizar=e=>String(e).trim();
 return Object.freeze({
  observar:(fn,error)=>sdk.onAuthStateChanged(auth,fn,error),
  async registrar(correo,clave){
   if(!await comprobarAplicacion())throw Error('VERIFICACION_EDT_REQUERIDA');
   const {user}=await sdk.createUserWithEmailAndPassword(auth,normalizar(correo),clave);
   return user;
  },
  async entrar(correo,clave){return (await sdk.signInWithEmailAndPassword(auth,normalizar(correo),clave)).user;},
  enviarVerificacion:u=>sdk.sendEmailVerification(u),
  async recargar(u){await sdk.reload(u);if(u.emailVerified===true)await u.getIdToken(true);return u;},
  salir:()=>sdk.signOut(auth)
 });
}
// El backend debe verificar token, App Check y UID antes de crear el perfil EDT.
// Esta función no se conecta a producción por defecto; aún falta implementar/validar el contrato de destino.
function postEdt({origen,tokenAppCheck,fetcher=fetch},ruta) {
 const destino=new URL(ruta,origen);
 return async (u,body,signal)=>{
  signal?.throwIfAborted();
  const [token,appCheck]=await Promise.all([u.getIdToken(),tokenAppCheck()]);
  signal?.throwIfAborted();
  if(!token||!appCheck)throw Error('ACCESO_EDT_NO_CONFIRMADO');
  const r=await fetcher(destino,{
   method:'POST',headers:{'Authorization':'Bearer '+token,'X-Firebase-AppCheck':appCheck,'Content-Type':'application/json'},
   body:JSON.stringify(body),redirect:'error',cache:'no-store',credentials:'same-origin',signal
  });
  if(ruta.includes('/agente/')&&!r.ok){
   let error;try{error=(await r.json())?.error;}catch{}
   throw Object.assign(Error(/^[A-Z_]{1,64}$/.test(error??'')?error:'SERVICIO_AGENTE_NO_DISPONIBLE'),{status:r.status,code:error});
  }
  if(r.status===401)throw Error('SESION_NO_CONFIRMADA');
  if(r.status===403)throw Error('ACCESO_DENEGADO');
  if(r.status===404)throw Error('SERVICIO_EDT_NO_DISPONIBLE');
  if(!r.ok)throw Error('SERVICIO_EDT_TEMPORAL');
  if(!/^application\/json(?:;|$)/i.test(r.headers.get('content-type')??''))throw Error('RESPUESTA_NO_JSON');
  return r.json();
 };
}

export function crearTransporteEdt(config){
 const enviar=postEdt(config,'/edt-api/cuenta/sync');
 return (u,{signal,projectId,draft}={})=>enviar(u,draft?{action:'crearProyectoEdt',draft}:projectId?{action:'abrirProyectoEdt',projectId}:{action:'abrirEntradaEdt'},signal);
}
export function crearTransporteAgenteEdt(config){
 const rutas=Object.freeze({agentLink:postEdt(config,'/edt-api/agente/vinculos'),agentRun:postEdt(config,'/edt-api/agente/ejecucion')});
 return (u,metodo,body,signal)=>{
  if(!Object.hasOwn(rutas,metodo))throw Error('ACCION_NO_DISPONIBLE');
  return rutas[metodo](u,body,signal);
 };
}
