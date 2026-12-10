import {randomUUID} from 'node:crypto';
import {demand,EdtError,id,planFrom,receiptKey,manifestHash} from './validate.mjs';
const visible=d=>d?.schema===1&&d.migration?.status!=='preparando';
const own=(d,uid)=>visible(d)&&d.ownerUid===uid;
const row=x=>x?.exists?x.data():null;
const TYPE='EDT/1:plan';
const provenance=ref=>ref.collection('importaciones').doc('_origen');
export function makeImporter({db,verifyToken,serverTimestamp,newId=randomUUID,clock=()=>new Date(),guard}){
 const roots=db.collection('edt_espacios');
 return async function importPlan({token,scopeId,bytes,decision,originalId}){
  demand(typeof token==='string'&&token.length>0&&token.length<=8192,'NO_AUTENTICADO',401);
  let uid;try{uid=(await verifyToken(token,true))?.uid}catch{throw new EdtError('NO_AUTENTICADO',401)}
  demand(typeof uid==='string'&&uid.length>0,'NO_AUTENTICADO',401);
  demand(id(scopeId),'IDENTIDAD_IMPORTACION_INVALIDA');
  demand(['vista','crear','vincular','version'].includes(decision),'DECISION_REQUERIDA');
  if(decision==='vincular')demand(id(originalId)&&originalId!==scopeId,'ORIGINAL_INVALIDO');
  const p=planFrom(bytes);const key=receiptKey(scopeId,p.shaOriginal);
  const scope=roots.doc(scopeId),receipts=scope.collection('importaciones'),rec=receipts.doc(key);
  const candidate=newId(),createdAt=clock().toISOString(); // Once outside automatic retry.
  demand(id(candidate)&&candidate!==scopeId,'COLISION_PROYECTO',409);
  return await db.runTransaction(async tx=>{
   // Mandatory and first read: do not leak receipt or destination to unauthorized callers.
   demand(own(row(await tx.get(scope)),uid),'ACCESO_DENEGADO',403);
   // Optional trusted factory hook: reads only, within every transaction retry.
   if(guard)await guard({tx,uid,scopeId,scope,shaOriginal:p.shaOriginal});
   const current=row(await tx.get(rec));
   if(current){
    demand(current.version===1&&current.scopeId===scopeId&&current.type===TYPE&&
      current.shaOriginal===p.shaOriginal&&current.manifestSha===p.manifestSha&&
      current.uid===uid&&id(current.projectId)&&current.projectId!==scopeId&&current.count===p.tickets.length&&
      Number.isInteger(current.importRevision)&&current.importRevision>=1,'RECIBO_INCONSISTENTE',409);
    if(current.status==='preparando')return {status:'recuperacion_pendiente'};
    demand(current.status==='confirmado','RECIBO_INCONSISTENTE',409);
    const destination=row(await tx.get(roots.doc(current.projectId)));
    if(!destination)return {status:'recuperacion_pendiente'};
    // Deliberately no collaborator fallback: creation and reopening currently owner-only.
    demand(own(destination,uid),'ACCESO_DENEGADO',403);
    return {status:'reabierto',projectId:current.projectId,receiptKey:key};
   }

   // Same semantic plan but bytes differ: flag rather than merge. Private server-only receipt collection.
   const variants=await tx.get(receipts.where('manifestSha','==',p.manifestSha).limit(1));
   const semanticVariant=variants.docs.length>0;
   // Catalog only owner-authorized same-name roots. This bounded scan is conservative on overflow.
   // Goal is compared in JS (avoid Firestore indexing/truncation limits for long goal).
   const sameName=await tx.get(roots.where('ownerUid','==',uid).where('name','==',p.name).limit(21));
   demand(sameName.docs.length<=20,'REVISION_ORIGINALES_REQUERIDA',409);
   const candidates=[],undetermined=[];
   for(const s of sameName.docs){
    const d=row(s);
    if(s.id===scopeId||!own(d,uid)||d.goal!==p.goal)continue;
    // Private provenance distinguishes identical plans imported from independent scopes.
    if((await tx.get(provenance(s.ref))).exists)continue;
    const stored=await tx.get(s.ref.collection('tickets').limit(p.tickets.length+1));
    if(stored.docs.length!==p.tickets.length){undetermined.push(s.id);continue;}
    const entries=stored.docs.map(x=>row(x));
    if(manifestHash(d.name,d.goal,entries)===p.manifestSha)candidates.push(s.id);
    else undetermined.push(s.id);
   }
   if(decision==='vista')return {status:'vista',ticketCount:p.tickets.length,originales:candidates,originalesSinIdentidadDemostrada:undetermined,advertenciaEquivalencia:semanticVariant};
   if(decision==='vincular'){
    demand(candidates.includes(originalId),'ORIGINAL_NO_VERIFICADO',409);
    // A semantically equivalent different file requires a separate version or cancellation.
    demand(!semanticVariant,'NUEVA_VERSION_REQUIERE_DECISION',409);
    tx.create(provenance(roots.doc(originalId)),{version:1,scopeId,receiptKey:key,uid});
    tx.create(rec,{version:1,scopeId,type:TYPE,shaOriginal:p.shaOriginal,projectId:originalId,status:'confirmado',
      uid,at:serverTimestamp(),count:p.tickets.length,manifestSha:p.manifestSha,importRevision:1});
    return {status:'vinculado',projectId:originalId,receiptKey:key};
   }
   demand(!semanticVariant||decision==='version','NUEVA_VERSION_REQUIERE_DECISION',409);
   demand(candidates.length===0||decision==='version'&&semanticVariant,'ORIGINAL_EXISTENTE_REQUIERE_DECISION',409);
   demand(undetermined.length===0||decision==='version','REVISION_ORIGINALES_REQUERIDA',409);
   const target=roots.doc(candidate);
   demand(!(await tx.get(target)).exists,'COLISION_PROYECTO',409);
   tx.create(target,{ownerUid:uid,memberUids:[],name:p.name,goal:p.goal,schema:1,revision:1});
   for(const t of p.tickets)tx.create(target.collection('tickets').doc(t.id),{...t,state:'pendiente',rev:0,checks:[],notes:'',proof:''});
   tx.create(target.collection('eventos').doc('importacion-inicial'),{actorUid:uid,event:'Proyecto creado desde un plan EDT/1',ticket:'—',at:createdAt});
   tx.create(provenance(target),{version:1,scopeId,receiptKey:key,uid});
   tx.create(rec,{version:1,scopeId,type:TYPE,shaOriginal:p.shaOriginal,projectId:candidate,status:'confirmado',
     uid,at:serverTimestamp(),count:p.tickets.length,manifestSha:p.manifestSha,importRevision:1});
   return {status:'creado',projectId:candidate,receiptKey:key};
  });
 };
}
