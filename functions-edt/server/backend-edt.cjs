'use strict';
const NAME='edt-r10';
/** The deployment entry point supplies the installed Firebase Admin modules. */
function crearBackendEdt({iniciar,getFirestore,getAuth,getAppCheck,serverTimestamp,toTimestamp}){
 let singleton;
 return function getBackend({projectId}){
  if(!['geo-katu','demo-edt-r10'].includes(projectId)||singleton&&singleton.projectId!==projectId)
   throw Error('PROYECTO_NO_VERIFICADO');
  if(!singleton){
   const app=iniciar({projectId},NAME);
   if(app?.name!==NAME||app?.options?.projectId!==projectId)throw Error('PROYECTO_NO_VERIFICADO');
   singleton=Object.freeze({projectId,db:getFirestore(app),serverTimestamp,toTimestamp,
    verifyToken:(token,check)=>getAuth(app).verifyIdToken(token,check),
    ...(projectId==='geo-katu'?{verifyAppCheck:(token)=>getAppCheck(app).verifyToken(token)}:{})});
  }
  return singleton;
 };
}
module.exports={crearBackendEdt};
