import {crearIdentidadEdt,crearTransporteEdt,crearTransporteAgenteEdt} from './adaptador-firebase.mjs';

const origenEdt='https://www.geokatu.com';
const appIdEdt='1:637616445634:web:43c9b87e159acfb39ac35b';
// Identificador público del sitio, mismo proveedor V3 que GEOKATU (no es una credencial).
const sitioAppCheck='6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18';
const checks=new WeakMap();

export function prepararArranqueEdt({origin,app,authSdk,checkSdk}){
 if(origin!==origenEdt||app?.options?.projectId!=='geo-katu'||
    app.options.authDomain!=='geo-katu.firebaseapp.com'||app.options.appId!==appIdEdt)
  throw Error('ENTORNO_NO_AUTORIZADO');
 let check=checks.get(app);
 if(!check){
  check=checkSdk.initializeAppCheck(app,{provider:new checkSdk.ReCaptchaV3Provider(sitioAppCheck),isTokenAutoRefreshEnabled:true});
  checks.set(app,check);
 }
 const auth=authSdk.getAuth(app);
 if(auth.app!==app)throw Error('INSTANCIA_EDT_REQUERIDA');
 const appToken=async()=>{
  try{return (await checkSdk.getToken(check,false))?.token;}
  catch{throw Error('APP_CHECK_NO_CONFIRMADO');}
 };
 return {identidad:crearIdentidadEdt({sdk:authSdk,auth,comprobarAplicacion:appToken}),
  cargarEspacio:crearTransporteEdt({origen:origin,tokenAppCheck:appToken}),
  operarAgente:crearTransporteAgenteEdt({origen:origin,tokenAppCheck:appToken})};
}

export async function cargarArranqueEdt(origin){
 if(origin!==origenEdt)throw Error('ENTORNO_NO_AUTORIZADO');
 const [{app},authSdk,checkSdk]=await Promise.all([
  import('/firebase-config.js'),
  import('https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'),
  import('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js')
 ]);
 return prepararArranqueEdt({origin,app,authSdk,checkSdk});
}
