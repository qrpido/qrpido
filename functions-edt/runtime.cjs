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
 edtInicioList:'list',edtInicioCreate:'create',edtCuentaSync:'cuentaSync',
 edtAgenteVinculos:'vincular',edtAgenteEjecucion:'ejecutar',
 edtPuenteOrden:'puenteOrden',edtPuenteLlaves:'puenteLlaves'
};
function response(res,code,error){
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 return res.status(code).json({error});
}
/** Pure execution gate. Backend is instantiated after positively verifying runtime project AND route flag. */
function mount({env=process.env,onRequest,getBackend,getDrive,driveSecret}){
 const opts={cors:false,region:'us-central1',serviceAccount:'edt-runtime@geo-katu.iam.gserviceaccount.com',memory:'256MiB',concurrency:10,timeoutSeconds:20,maxInstances:5};
 return Object.fromEntries(Object.entries(wire).map(([name,method])=>{
  const drive=method==='inspeccionar'||method==='confirmar';
  const portal=method==='list'||method==='create';
  const sync=method==='cuentaSync';
  const agent=method==='vincular'||method==='ejecutar';
  const puente=method==='puenteOrden'||method==='puenteLlaves';
  const nuevo=sync||agent||puente;
  // Explicit instead of Firebase CLI's public-invoker default. Do not grant IAM by implication.
  const opciones=nuevo?{...opts,invoker:'public'}:drive&&driveSecret?{...opts,secrets:[driveSecret]}:opts;
  // GK61 8C · Solo nombres. Los valores se inyectan al ejecutar la función.
  if(sync && name==='edtCuentaSync' && env.EDT_DRIVE61_ON==='true'){
   opciones.secrets=[...new Set([...(opciones.secrets||[]),
    'EDT_DRIVE61_MASTER','EDT_DRIVE61_CLIENT_SECRET'
   ])]
  }
  return [name,onRequest(opciones,async(req,res)=>{
   const p=identity(env);
   if(!p.ok)return response(res,503,p.error);
   if(portal&&env.EDT_INICIO_ON!=='true')return response(res,404,'NO_HABILITADO');
   const modoPiloto=nuevo&&env.EDT_PILOTO_AU3_ON==='true';
   if(sync&&!modoPiloto&&env.EDT_CUENTA_SYNC_ON!=='true')return response(res,404,'NO_HABILITADO');
   if(agent&&!modoPiloto&&env.EDT_AGENTE_ON!=='true')return response(res,404,'NO_HABILITADO');
   if(puente&&env.EDT_PUENTE_ON!=='true')return response(res,404,'NO_HABILITADO');
   if(!portal&&!sync&&!agent&&!puente&&(env.EDT_R7_ENABLE_WRITER!=='true'||drive&&env.EDT_R7_ENABLE_DRIVE!=='true'))
    return response(res,503,drive?'BUZON_DESACTIVADO':'EDT_DESACTIVADO');
   try{
    let configPiloto, piloto;
    if(modoPiloto){
     piloto=await import('./server/piloto-au3.mjs');
     configPiloto=piloto.leerPiloto(env);
     if(!configPiloto||p.emulator)return response(res,404,'NO_HABILITADO');
    }
    let d=await getBackend(p);
    if(d.projectId!==p.projectId)return response(res,503,'PROYECTO_NO_VERIFICADO');
    if(configPiloto){
     const auth=await piloto.autorizarPiloto(req,configPiloto,d,method);
     if(!auth.ok)return response(res,auth.status,auth.error);
     d={...d,...auth,db:piloto.aislarDbPiloto(d.db)};
    }
    if(method==='puenteOrden'){
     const {makePuenteOrden}=await import('./server/puente-orden.mjs');
     return await makePuenteOrden({db:d.db,secret:env.EDT_PUENTE_SECRET||'',enabled:true})(req,res);
    }
    if(method==='puenteLlaves'){
     const {makePuenteLlaves}=await import('./server/puente-llaves.mjs');
     return await makePuenteLlaves({...d,masterSecret:env.EDT_PUENTE_SECRET||'',enabled:true})(req,res);
    }
    if(agent){
     const {makeAgenteEdt}=await import('./server/agente-edt-http.mjs');
     return await makeAgenteEdt({...d,appId:env.EDT_ENTRADA_APP_ID})[method](req,res);
    }
    if(portal){const {makePortalEdt}=await import('./server/portal.mjs');return await makePortalEdt({...d,enabled:true})[method](req,res);}
    if(sync){
     const {makeCuentaSync}=await import('./server/cuenta-sync.mjs');
     const androidAppIds=[...new Set(String(env.EDT_ANDROID_APP_IDS||env.EDT_ANDROID_APP_ID||'').split(',').map(x=>x.trim()).filter(Boolean))];
   const entradaEdt=!p.emulator&&(modoPiloto||env.EDT_ENTRADA_ON==='true')&&env.EDT_ENTRADA_APP_ID&&typeof d.verifyAppCheck==='function'
    ?{projectId:p.projectId,appId:env.EDT_ENTRADA_APP_ID,...(androidAppIds.length?{androidAppIds}:{}),verifyAppCheck:d.verifyAppCheck}:null;
     return await makeCuentaSync({...d,enabled:true,entradaEdt})(req,res);
    }
    if(!drive){
     const {makeHandlers}=await import('./server/http.mjs');
     return await makeHandlers(d)[method](req,res);
    }
    const cfg=await getDrive?.(p);
    if(!cfg||typeof cfg.tokenForDrive!=='function'||!(cfg.key instanceof Uint8Array)||cfg.key.byteLength<32)
     return response(res,503,'BUZON_NO_CONFIGURADO');
    const {crearBuzonHttpEdt}=await import('./server/buzon-http.mjs');
    return await crearBuzonHttpEdt({...d,...cfg,enabled:true})[method](req,res);
   }catch(e){console.error('EDT_RT_503',name,e);res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');return res.status(503).json({error:'RESULTADO_NO_CONFIRMADO',message:'Error runtime ('+(e?.code||e?.name||'err')+'): '+String(e?.message||'').slice(0,120)});}
  })];
 }));
}
exports.identity=identity;exports.mount=mount;
