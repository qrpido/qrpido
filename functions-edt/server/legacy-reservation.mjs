import {previsualizarMigracionEdt} from './legacy-plan.mjs';
import {bytesFrom,demand,EdtError,id,HEX} from './validate.mjs';
export function makeLegacyReserver({db,verifyToken}){
 return async function reserve({token,bytes,projectId,confirmarFirma}){
  demand(typeof token==='string'&&token.length>0&&token.length<=8192,'NO_AUTENTICADO',401);
  let uid;try{uid=(await verifyToken(token,true))?.uid}catch{throw new EdtError('NO_AUTENTICADO',401)}
  demand(typeof uid==='string'&&uid.length>0,'NO_AUTENTICADO',401);
  demand(id(projectId)&&typeof confirmarFirma==='string'&&HEX.test(confirmarFirma),'CONFIRMACION_EXPLICITA_REQUERIDA');
  let m;
  try{m=await previsualizarMigracionEdt(new TextDecoder('utf-8',{fatal:true}).decode(bytesFrom(bytes,8_000_000)),projectId)}
  catch(e){throw e instanceof EdtError?e:new EdtError('COPIA_LOCAL_INVALIDA')}
  demand(m.firma===confirmarFirma,'CONFIRMACION_EXPLICITA_REQUERIDA');
  demand(m.sourceRevision===null||Number.isSafeInteger(m.sourceRevision)&&m.sourceRevision>=0,'COPIA_LOCAL_INVALIDA');
  const r=db.collection('edt_espacios').doc(projectId);
  return await db.runTransaction(async tx=>{
   const s=await tx.get(r);
   if(s.exists){
    const d=s.data();demand(d.ownerUid===uid&&d.migration?.firma===m.firma,'RESERVA_NO_DISPONIBLE',409);
    demand(['preparando','completada'].includes(d.migration?.status),'RESERVA_NO_DISPONIBLE',409);
    return {status:d.migration.status};
   }
   tx.create(r,{ownerUid:uid,memberUids:[],name:m.project.name,goal:m.project.goal,schema:1,revision:0,
    migration:{firma:m.firma,status:'preparando',sourceRevision:m.sourceRevision}});
   return {status:'preparando'};
  });
 };
}
