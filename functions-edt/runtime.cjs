'use strict';

const PROD='geo-katu',LAB='demo-edt-r10';
const LOOPBACK=/^(?:localhost|127\.0\.0\.1|\[::1\]):[1-9][0-9]{0,4}$/;
const fail=()=>({ok:false,error:'PROYECTO_NO_VERIFICADO'});
function identity(env){
 const emulator=env.FUNCTIONS_EMULATOR==='true';
 try{
  let firebaseProject=null;
  if(env.FIREBASE_CONFIG){
   if(!env.FIREBASE_CONFIG.trim().startsWith('{'))return fail();
   firebaseProject=JSON.parse(env.FIREBASE_CONFIG)?.projectId;
   if(typeof firebaseProject!=='string'||!firebaseProject)return fail();
  }
  const declared=[env.GCLOUD_PROJECT,env.GOOGLE_CLOUD_PROJECT,env.GCP_PROJECT,firebaseProject].filter(x=>x!==undefined&&x!==null&&x!=='');
  const expected=emulator?LAB:PROD;
  if(!declared.length||declared.some(x=>x!==expected))return fail();
  if(emulator){
   if(!LOOPBACK.test(env.FIRESTORE_EMULATOR_HOST??'')||!LOOPBACK.test(env.FIREBASE_AUTH_EMULATOR_HOST??''))return fail();
  }else if(env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST)return fail();
  return {ok:true,projectId:expected,emulator};
 }catch{return fail();}
}
const wire={
 edtImportarR7:'importarEdt',edtReservaMigracionR7:'reservaMigracionEdt',
 edtInspeccionarBuzonR7:'inspeccionar',edtConfirmarBuzonR7:'confirmar',
 edtInicioList:'list',edtInicioCreate:'create'
};
function response(res,code,error){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(code).json({error});
}
/** Pure execution gate. Backend is instantiated after positively verifying runtime project AND route flag. */
function mount({env=process.env,onRequest,getBackend,getDrive,driveSecret}){
 const opts={cors:false,region:'us-central1',serviceAccount:'edt-runtime@geo-katu.iam.gserviceaccount.com',timeoutSeconds:30,maxInstances:5};
 return Object.fromEntries(Object.entries(wire).map(([name,method])=>{
  const drive=method==='inspeccionar'||method==='confirmar';
  const portal=method==='list'||method==='create';
  return [name,onRequest(drive&&driveSecret?{...opts,secrets:[driveSecret]}:opts,async(req,res)=>{
   const p=identity(env);
   if(!p.ok)return response(res,503,p.error);
   if(portal&&env.EDT_INICIO_ON!=='true')return response(res,404,'NO_HABILITADO');
   if(!portal&&(env.EDT_R7_ENABLE_WRITER!=='true'||drive&&env.EDT_R7_ENABLE_DRIVE!=='true'))
    return response(res,503,drive?'BUZON_DESACTIVADO':'EDT_DESACTIVADO');
   try{
    const d=await getBackend(p);
    if(d.projectId!==p.projectId)return response(res,503,'PROYECTO_NO_VERIFICADO');
    if(portal){const {makePortalEdt}=await import('./server/portal.mjs');return await makePortalEdt({...d,enabled:true})[method](req,res);}
    if(!drive){
     const {makeHandlers}=await import('./server/http.mjs');
     return await makeHandlers(d)[method](req,res);
    }
    const cfg=await getDrive?.(p);
    if(!cfg||typeof cfg.tokenForDrive!=='function'||!(cfg.key instanceof Uint8Array)||cfg.key.byteLength<32)
     return response(res,503,'BUZON_NO_CONFIGURADO');
    const {crearBuzonHttpEdt}=await import('./server/buzon-http.mjs');
    return await crearBuzonHttpEdt({...d,...cfg,enabled:true})[method](req,res);
   }catch{return response(res,503,'RESULTADO_NO_CONFIRMADO');}
  })];
 }));
}
exports.identity=identity;exports.mount=mount;
