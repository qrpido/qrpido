import {bytesFrom,demand,digest,EdtError,HEX,id,validText} from './validate.mjs';
import {checkDepsInTx,isAssignedToOther} from './reglas-asignacion.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const ttl=5*60_000;
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const control={
 reclamar:'generation,op,requestId,spaceId,ticketId',
 renovar:'execRev,generation,op,requestId,spaceId,ticketId',
 consultarEntrega:'generation,op,requestId,spaceId,ticketId',
 liberar:'execRev,generation,op,requestId,spaceId,ticketId',
 entregar:'execRev,generation,notes,op,proof,requestId,spaceId,ticketId',
 aprobar:'checks,execRev,op,requestId,spaceId,ticketId',
 asignar:'generation,op,requestId,spaceId,ticketId',
 pedirAjustes:'execRev,notes,op,requestId,spaceId,ticketId'
};
const read=s=>s?.exists?s.data():null;
const hash=x=>digest(JSON.stringify(x));
const validGeneration=x=>typeof x==='string'&&HEX.test(x);
const V2_T=new Set(['webapp','audiovisual','document','graphic']),V2_A=new Set(['created','modified','removed']);
const COMP_ID=/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/,SHA64=/^[a-f0-9]{64}$/i;
function parseDeliveryV2(d){
 demand(d&&typeof d==='object'&&!Array.isArray(d)&&d.schemaVersion===2,'ENTREGA_V2_INVALIDA');
 const a=d.artifact;
 demand(a&&typeof a==='object'&&!Array.isArray(a)&&V2_T.has(a.type)&&integer(a.version)&&a.version>0&&integer(a.baseVersion)&&a.baseVersion>=0&&typeof a.sha256==='string'&&SHA64.test(a.sha256)&&id(a.previewId),'ENTREGA_V2_INVALIDA');
 if(a.commit!==undefined)demand(typeof a.commit==='string'&&/^[a-f0-9]{7,40}$/i.test(a.commit),'ENTREGA_V2_INVALIDA');
 if(a.bundleHtml!==undefined)demand(typeof a.bundleHtml==='string'&&a.bundleHtml.length>0&&a.bundleHtml.length<=180_000,'ENTREGA_V2_INVALIDA');
 demand(Array.isArray(d.changes)&&d.changes.length<=40,'ENTREGA_V2_INVALIDA');
 const changes=d.changes.map(c=>{demand(c&&typeof c==='object'&&!Array.isArray(c)&&typeof c.componentId==='string'&&COMP_ID.test(c.componentId)&&validText(c.route,160)&&validText(c.selector,160)&&V2_A.has(c.action),'ENTREGA_V2_INVALIDA');return {componentId:c.componentId,route:c.route.trim(),selector:c.selector.trim(),action:c.action,...validText(c.summary,240)?{summary:c.summary.trim()}:{}};});
 const ev=d.evidence||{testsPassed:0,testsFailed:0};
 demand(ev&&typeof ev==='object'&&integer(ev.testsPassed)&&integer(ev.testsFailed),'ENTREGA_V2_INVALIDA');
 return {schemaVersion:2,artifact:{type:a.type,version:a.version,baseVersion:a.baseVersion,sha256:a.sha256.toLowerCase(),previewId:a.previewId,...a.commit?{commit:a.commit}:{},...a.bundleHtml?{bundleHtml:a.bundleHtml}:{}},changes,evidence:{testsPassed:ev.testsPassed,testsFailed:ev.testsFailed}};
}
const expectedKeys=(p,rc)=>rc&&p.op==='asignar'?'baseRev,'+control[p.op]:(p.op==='entregar'&&Object.hasOwn(p,'delivery')?'delivery,'+control.entregar:control[p.op]);
const ticketView=t=>{
 demand(validText(t.title,300)&&validText(t.goal,24_000)&&Array.isArray(t.criteria)&&
   t.criteria.length>0&&t.criteria.length<=30&&t.criteria.every(x=>validText(x,4000))&&
   Array.isArray(t.deps)&&t.deps.length<=4&&t.deps.every(id),'CONTEXTO_NO_DISPONIBLE',409);
 return {id:t.id,title:t.title,goal:t.goal,criteria:t.criteria,deps:t.deps,state:t.state,rev:t.rev,...validText(t.reviewFeedback,8000)?{reviewFeedback:t.reviewFeedback}:{}};
};
export function makeEjecucion({db,verifyToken,toTimestamp,clock=Date.now,ticketGate,manualOnly=false,recibosCanonicos=false}){
 const projects=db.collection('edt_espacios'), invitations=db.collection('edt_vinculos_privados');
 const grants=db.collection('edt_vinculos_usuarios');
 async function grantIsCurrent(tx,actor,spaceId,generation,project){
  if(!validText(actor,128)||!validGeneration(generation))return false;
  const g=read(await tx.get(grants.doc(digest(actor)).collection('permisos').doc(spaceId)));
  if(g?.state!=='aprobada'||g.scope!=='ejecutor'||g.invitationId!==generation)return false;
  const i=read(await tx.get(invitations.doc(generation)));
  return i?.id===generation&&i.state==='aprobada'&&i.scope==='ejecutor'&&
    i.requesterUid===actor&&i.projectId===spaceId&&i.ownerUid===project.ownerUid;
 }
 async function operation(p,uid){
  demand(p&&typeof p==='object'&&!Array.isArray(p)&&typeof p.op==='string'&&Object.hasOwn(control,p.op)&&
    Object.keys(p).sort().join(',')===expectedKeys(p,recibosCanonicos)&&id(p.spaceId)&&id(p.ticketId)&&
    typeof p.requestId==='string'&&uuid.test(p.requestId),'SOLICITUD_INVALIDA');
  const {op,spaceId,ticketId,execRev}=p, release=op==='liberar', consulta=op==='consultarEntrega', approval=op==='aprobar',assignment=op==='asignar',revision=op==='pedirAjustes',ownerAction=approval||assignment||revision;
  if(release||consulta)demand(recibosCanonicos&&manualOnly,'SOLICITUD_INVALIDA');
  if(recibosCanonicos&&assignment)demand(integer(p.baseRev),'REVISION_INVALIDA');
  if(!ownerAction||assignment)demand(validGeneration(p.generation),'SOLICITUD_INVALIDA');
  if(op!=='reclamar'&&!assignment&&!consulta)demand(integer(execRev)&&execRev>0,'SOLICITUD_INVALIDA');
  let delivery=null;if(op==='entregar'){demand(typeof p.notes==='string'&&p.notes.length<=8000&&validText(p.proof,8000),'ENTREGA_INVALIDA');if(Object.hasOwn(p,'delivery'))delivery=parseDeliveryV2(p.delivery);}
  if(revision)demand(validText(p.notes,8000),'AJUSTE_INVALIDO');
  if(approval)demand(Array.isArray(p.checks)&&p.checks.length>0&&p.checks.length<=30&&p.checks.every(x=>x===true),'APROBACION_INCOMPLETA');
  const generation=(approval||revision)?'titular':p.generation;
  const projectRef=projects.doc(spaceId), ref=projectRef.collection('tickets').doc(ticketId);
  const rId=hash(['edt-ejecucion-v1',spaceId,ticketId,uid,generation,p.requestId]);
  const receiptRef=ref.collection('ejecuciones').doc(rId);
  const fpB=recibosCanonicos?[op,spaceId,ticketId,generation,execRev,p.notes,p.proof,p.checks,p.baseRev]:[op,spaceId,ticketId,generation,execRev,p.notes,p.proof,p.checks];const fingerprint=hash(delivery?[...fpB,delivery]:fpB);
  return db.runTransaction(async tx=>{
   const project=read(await tx.get(projectRef));
   demand(project?.schema===1&&validText(project.ownerUid,128)&&project.migration?.status!=='preparando','NO_DISPONIBLE',404);
   const allowed=ownerAction?project.ownerUid===uid:
    uid!==project.ownerUid&&await grantIsCurrent(tx,uid,spaceId,generation,project);
   demand(allowed,'NO_DISPONIBLE',404);
   const t=read(await tx.get(ref));
   demand(t?.id===ticketId&&integer(t.rev)&&t.rev<Number.MAX_SAFE_INTEGER,'NO_DISPONIBLE',404);
   const plan=!ownerAction&&!release&&!consulta&&ticketGate?await ticketGate({tx,uid,spaceId,ticketId,t,ownerUid:project.ownerUid,op}):null;
   if(!ownerAction&&manualOnly)demand(t.assigned?.uid===uid&&t.assigned?.generation===generation&&t.assigned.mode==='manual-sin-gasto','TAREA_NO_ASIGNADA',404);
   const oldEpoch=t.execRev===undefined?0:t.execRev;
   demand(integer(oldEpoch)&&oldEpoch<Number.MAX_SAFE_INTEGER,'ESTADO_NO_DISPONIBLE',409);
   if(consulta){
    const common={op,projectId:project.edt1Id??spaceId,ticketId,state:t.state};
    if(!['revision','aprobado'].includes(t.state)||!validGeneration(t.lastDeliveryReceiptId))
     return {...common,status:'sin_recibo'};
    const known=read(await tx.get(ref.collection('ejecuciones').doc(t.lastDeliveryReceiptId)))?.result;
    if(known?.op!=='entregar'||known.ticketId!==ticketId||known.projectId!==common.projectId
        ||known.orderId!==t.assigned?.orderId||known.execRev!==oldEpoch||known.receiptId!==t.lastDeliveryReceiptId)
     return {...common,status:'sin_recibo'};
    return {...common,status:'confirmada',receiptId:known.receiptId,orderId:known.orderId};
   }
   const prior=read(await tx.get(receiptRef));
   const currentLease=()=>t.state==='activo'&&t.lease?.uid===uid&&t.lease?.generation===generation&&
    t.lease?.until?.toMillis?.()>clock();
   if(prior){
    if(op==='renovar')demand(currentLease()&&oldEpoch===execRev,'RESERVA_NO_VIGENTE',409);
    demand(prior.fingerprint===fingerprint,'SOLICITUD_YA_USADA',409);
    if(!ownerAction&&prior.planHash!==undefined)demand(prior.planHash===(plan?.hash??null),'FICHA_CAMBIO_RECLAMAR_DE_NUEVO',409);
    const view=op==='reclamar'&&currentLease()&&oldEpoch===prior.result.execRev?{ticket:ticketView(t),...plan?{plan}: {}}:{};
    return {...prior.result,...view,...(op==='renovar'?{hasta:t.lease.until.toMillis()}:{}),status:'reabierta'};
   }
   let result,patch,view,resourceWrite=()=>{};
   const lockProject=recibosCanonicos&&manualOnly&&!ownerAction;
   const keysFor=()=>{
    const items=t.resources??[];
    demand(Array.isArray(items)&&items.length<=8&&items.every(id)&&new Set(items).size===items.length,'RECURSOS_INVALIDOS',409);
    return [...items].sort().map(x=>hash(['edt-r14-recurso-v1',x]));
   };
   const locks=keys=>keys.map(k=>projectRef.collection('arbitraje_locks').doc('recurso-'+k));
   const loadLocks=async refs=>Promise.all(refs.map(async k=>read(await tx.get(k))));
   const held=x=>typeof x?.until==='number'&&x.until>clock();
   const ours=x=>held(x)&&x.actor===uid&&x.generation===generation&&x.ticketId===ticketId&&x.execRev===execRev;
   const currentResources=async({releasing=false}={})=>{
    const keys=t.lease?.resourceKeys??[];
    demand(Array.isArray(keys)&&keys.length<=8&&new Set(keys).size===keys.length&&keys.every(validGeneration),'RECURSOS_INVALIDOS',409);
    if(!releasing)demand(JSON.stringify(keys)===JSON.stringify(keysFor()),'RECURSOS_CAMBIARON',409);
    const refs=locks(keys), values=await loadLocks(refs);
    demand(values.every(ours),'RESERVA_RECURSO_NO_VIGENTE',409);
    return refs;
   };
   if(assignment){
    if(recibosCanonicos)demand(t.rev===p.baseRev,'REVISION_CAMBIO',409);
    demand(manualOnly&&t.state==='pendiente'&&!t.assigned&&!isAssignedToOther(t,''),'TICKET_NO_ASIGNABLE',409);
     await checkDepsInTx(tx,projectRef,ticketId,t.deps,read);
    const invitation=read(await tx.get(invitations.doc(generation)));
    const actor=invitation?.requesterUid;
    demand(typeof actor==='string'&&actor!==uid&&await grantIsCurrent(tx,actor,spaceId,generation,project),'NO_DISPONIBLE',404);
    patch={assigned:{uid:actor,generation,mode:'manual-sin-gasto',...recibosCanonicos?{orderId:p.requestId}:{}},rev:t.rev+1};
    result={op,rev:patch.rev,provider:invitation.provider||'manual'};
   }else if(op==='reclamar'){
    const deadline=t.lease?.until?.toMillis?.();
    if(t.state==='activo'&&deadline>clock()){
     const actor=t.lease?.uid, g=t.lease?.generation;
     // An old owner reservation from R12 occupies its original lease only until expiry.
     const stillAssigned=g?await grantIsCurrent(tx,actor,spaceId,g,project):actor===project.ownerUid;
     demand(!stillAssigned,'RESERVA_OCUPADA',409);
    }
    demand(t.state==='pendiente'||t.state==='activo','TICKET_NO_RECLAMABLE',409);
    view=ticketView(t);
    for(const d of view.deps){
     demand(d!==ticketId&&read(await tx.get(projectRef.collection('tickets').doc(d)))?.state==='aprobado',
      'DEPENDENCIA_PENDIENTE',409);
    }
    const resourceKeys=lockProject?keysFor():[];
    const rr=locks(resourceKeys), locked=await loadLocks(rr);
    demand(!locked.some(held),'RECURSO_OCUPADO',409);
    const hasta=clock()+ttl;
    resourceWrite=()=>rr.forEach(k=>tx.set(k,{actor:uid,generation,ticketId,execRev:oldEpoch+1,until:hasta}));
    patch={state:'activo',execRev:oldEpoch+1,rev:t.rev+1,lease:{uid,generation,until:toTimestamp(hasta),...lockProject?{resourceKeys}:{},...plan?{planHash:plan.hash}:{}}};
    result={op,execRev:patch.execRev,rev:patch.rev,hasta};
    view={...view,state:patch.state,rev:patch.rev};
   }else if(revision){
    demand(manualOnly&&t.state==='revision'&&oldEpoch===execRev&&validText(t.proof,8000),'AJUSTE_OBSOLETO',409);
    patch={state:'pendiente',lease:null,reviewFeedback:p.notes,rev:t.rev+1};
    result={op,execRev,rev:patch.rev};
   }else if(approval){
    demand(t.state==='revision'&&oldEpoch===execRev&&validText(t.proof,8000)&&
     ticketView(t).criteria.length===p.checks.length,'APROBACION_OBSOLETA_O_INCOMPLETA',409);
    patch={state:'aprobado',checks:p.checks,rev:t.rev+1};if(t.lastDelivery?.artifact?.previewId){const pw=resourceWrite;resourceWrite=()=>{pw();tx.update(projectRef,{'versions.aprobada':t.lastDelivery.artifact.previewId});};}result={op,execRev,rev:patch.rev,...t.lastDelivery?.artifact?.previewId?{approvedPreviewId:t.lastDelivery.artifact.previewId}:{}};
   }else if(release){
    demand(currentLease()&&oldEpoch===execRev,'RESERVA_NO_VIGENTE',409);
    const rr=await currentResources({releasing:true});resourceWrite=()=>rr.forEach(k=>tx.delete(k));
    patch={state:'pendiente',lease:null,rev:t.rev+1};
    result={op,execRev,rev:patch.rev};
   }else{
    demand(currentLease()&&oldEpoch===execRev,'RESERVA_NO_VIGENTE',409);
    if(ticketGate)demand((t.lease?.planHash??null)===(plan?.hash??null),'FICHA_CAMBIO_RECLAMAR_DE_NUEVO',409);
    const rr=lockProject?await currentResources():[];
    if(op==='renovar'){
     const now=clock(),until=t.lease.until.toMillis();
     if(until-now>ttl/2)return {op,execRev,rev:t.rev,hasta:until,status:'vigente'};
     const hasta=now+ttl;
     resourceWrite=()=>rr.forEach(k=>tx.set(k,{actor:uid,generation,ticketId,execRev,until:hasta}));
     patch={'lease.until':toTimestamp(hasta)};
     result={op,execRev,rev:t.rev,hasta};
    }else{
     const sd=delivery?{schemaVersion:2,artifact:{type:delivery.artifact.type,version:delivery.artifact.version,baseVersion:delivery.artifact.baseVersion,sha256:delivery.artifact.sha256,previewId:delivery.artifact.previewId,...delivery.artifact.commit?{commit:delivery.artifact.commit}:{}},changes:delivery.changes,evidence:delivery.evidence}:null;resourceWrite=()=>{rr.forEach(k=>tx.delete(k));if(delivery){tx.set(projectRef.collection('versiones').doc(delivery.artifact.previewId),{...delivery,ticketId,actorUid:uid,execRev,at:new Date(clock()).toISOString()});tx.update(projectRef,{'versions.enRevision':delivery.artifact.previewId});}};patch={state:'revision',notes:p.notes,proof:p.proof,lease:null,rev:t.rev+1,...recibosCanonicos?{lastDeliveryReceiptId:rId}:{},...sd?{lastDelivery:sd}:{}};result={op,execRev,rev:patch.rev,...delivery?{previewId:delivery.artifact.previewId,version:delivery.artifact.version}:{}};
    }
   }
   if(recibosCanonicos){
    const orderId=assignment?p.requestId:t.assigned?.orderId;
    demand(typeof orderId==='string'&&uuid.test(orderId),'ORDEN_NO_CONFIRMADA',409);
    result={...result,projectId:project.edt1Id??spaceId,ticketId,orderId,receiptId:rId,
     state:patch.state??t.state};
   }
   resourceWrite();
   tx.update(ref,patch);
   tx.create(receiptRef,{fingerprint,result,...ticketGate&&!ownerAction&&!release?{planHash:plan?.hash??null}:{}});
   if(op!=='renovar')tx.create(projectRef.collection('eventos').doc(rId),
     {actorUid:uid,ticket:ticketId,event:op,at:new Date(clock()).toISOString(),
      ...manualOnly&&op==='entregar'?{detail:{notes:p.notes,proof:p.proof,execRev,planHash:plan?.hash??null,...recibosCanonicos?{receiptId:rId}:{},...delivery?{delivery:{version:delivery.artifact.version,previewId:delivery.artifact.previewId,changes:delivery.changes}}:{}}}:
         manualOnly&&revision?{detail:{notes:p.notes,execRev}}:
         manualOnly&&op==='reclamar'?{detail:{execRev:result.execRev,planHash:plan?.hash??null}}:{}});

   return {...result,...(view?{ticket:view,...plan?{plan}: {}}:{}),status:'aplicada'};
  });
 }
 return async (req,res)=>{
  res.set('Cache-Control','no-store').set('X-Content-Type-Options','nosniff');
  try{
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   const header=req.headers.authorization;
   demand(typeof header==='string'&&/^Bearer [\w.-]{1,8192}$/.test(header),'NO_AUTENTICADO',401);
   let uid;try{uid=(await verifyToken(header.slice(7),true))?.uid}catch{}
   demand(validText(uid,128),'NO_AUTENTICADO',401);
   demand(req.headers['content-type']==='application/json','TIPO_NO_PERMITIDO',415);
   const raw=bytesFrom(req.rawBody,262_144);let p;
   try{p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}
   catch{throw new EdtError('SOLICITUD_INVALIDA');}
   return res.status(200).json(await operation(p,uid));
  }catch(e){return res.status(e instanceof EdtError?e.status:503)
   .json({error:e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO'});}
 };
}
