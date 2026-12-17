import {entrada61} from './drive61-integridad.mjs';
// GK-57-C2 · Contrato del buzón
import { validarOrdenBuzon } from './contrato-buzon.mjs';
import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {bytesFrom,demand,EdtError,validText} from './validate.mjs';
import {openSecret} from './puente-llaves.mjs';
import {checkDepsInTx,getAssignedIdentity,isAssignedToOther} from './reglas-asignacion.mjs';
import {buildBoundedTicketContext,readAllCollectionDocs} from './contexto-ticket.mjs';
import {normalizeTicketType,sanitizeTicketMeta} from './tipos-ticket.mjs';
const sparseMeta=x=>{const o={};if(x?.ticketType&&x.ticketType!=='general')o.ticketType=normalizeTicketType(x.ticketType);if(x?.meta&&typeof x.meta==='object'&&!Array.isArray(x.meta)&&Object.keys(x.meta).length)o.meta=x.meta;return o;};

const PROTOCOL='EDT-BRIDGE/1';
const WINDOW_MS=5*60*1000;
const BACKUP_TTL_MS=12*60*60*1000;
const uuidRe=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const projectRe=/^[A-Za-z0-9_-]{4,128}$/;
const ticketRe=/^[A-Za-z0-9_.-]{2,64}$/;
const bridgeRe=/^br_[a-f0-9]{16}$/;
const hex64Re=/^[a-f0-9]{64}$/;
const STATES=new Set(['pendiente','en_curso','en_revision','bloqueado','hecho','activo','revision','aprobado']);
const CANON_MAP={en_curso:'activo',en_revision:'revision',hecho:'aprobado'};
const canonState=s=>CANON_MAP[s]||s||'pendiente';
const REOPEN_STATES=new Set(['pendiente','en_curso','activo']);
const OPS=new Set([
 'leer_tablero',
 'crear_proyecto',
 'crear_ticket',
 'mover_estado',
 'registrar_entrega',
 'aprobar_entrega',
 'reabrir_ticket',
 'comentar_ticket',
 'importar_lote',
 'exportar_proyecto',
 'siguiente_ticket',
 'reportar_bloqueo',
 'contexto_ticket'
]);
const read=s=>s?.exists?s.data():null;
const validTid=id=>typeof id==='string'&&ticketRe.test(id)&&id!=='..'&&id!=='__proto__';
const cleanAuthor=v=>typeof v==='string'&&v.trim()?v.trim().slice(0,64):'';
const evId=now=>'ev-'+now.toString(36)+'-'+randomBytes(3).toString('hex');
const sha256=s=>createHash('sha256').update(String(s)).digest('hex');
function stable(v){
 if(v===null||typeof v!=='object')return JSON.stringify(v);
 if(Array.isArray(v))return '['+v.map(stable).join(',')+']';
 return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';
}

function verifyHmac(secret,ts,nonce,rawText,sigHex){
 const expected=createHmac('sha256',secret).update(`${ts}.${nonce}.${rawText}`).digest();
 const got=Buffer.from(sigHex,'hex');
 return got.length===expected.length&&timingSafeEqual(got,expected);
}

function canAccessProject(pDoc,uid){
 if(!uid)return true;
 if(pDoc.ownerUid===uid)return true;
 if(Array.isArray(pDoc.memberUids)&&pDoc.memberUids.includes(uid))return true;
 if(pDoc.members&&typeof pDoc.members==='object'&&pDoc.members[uid])return true;
 return false;
}

function computeDepsInfo(rawTickets){
 const byId=new Map();
 for(const t of rawTickets)byId.set(t.id,t);
 const out=new Map();
 for(const t of rawTickets){
  const state=canonState(t.state);
  const deps=[...new Set((Array.isArray(t.deps)?t.deps:[]).map(d=>String(d||'').trim()).filter(d=>d&&d!==t.id))];
  const unmetDeps=deps.filter(d=>{
   const target=byId.get(d);
   return !target||canonState(target.state)!=='aprobado';
  });
  const available=state==='pendiente'&&unmetDeps.length===0;
  const depBlocked=state!=='aprobado'&&unmetDeps.length>0;
  out.set(t.id,{state,deps,unmetDeps,available,depBlocked});
 }
 return out;
}

function pickAvailableTickets(rawTickets,{missionFilter='',exclude=[],callerUid=''}={}){
 const infoMap=computeDepsInfo(rawTickets);
 const skip=new Set(Array.isArray(exclude)?exclude.map(x=>String(x||'').trim()):[]);
 const mf=String(missionFilter||'').trim().toLowerCase();
 const avail=[];
 let blockedCount=0;
 for(const t of rawTickets){
  const info=infoMap.get(t.id);
  if(info.depBlocked||info.state==='bloqueado')blockedCount++;
  if(!info.available)continue;
  if(isAssignedToOther(t,callerUid))continue;
  if(skip.has(t.id))continue;
  if(mf&&!String(t.mission||'').toLowerCase().includes(mf))continue;
  avail.push(t);
 }
 avail.sort((a,b)=>a.id.localeCompare(b.id));
 return {avail,blockedCount,infoMap};
}

function serializeAgentTicket(t,info){
 return {
  id:t.id,
  title:t.title||t.id,
  goal:t.goal||'',
  mission:t.mission||'General',
  state:t.state||'pendiente',
  canonicalState:info?.state||canonState(t.state),
  criteria:Array.isArray(t.criteria)?t.criteria:[],
  deps:info?.deps||(Array.isArray(t.deps)?t.deps:[]),
  unmetDeps:info?.unmetDeps||[],
  available:!!info?.available,
  files:Array.isArray(t.files)?t.files:[],
  notes:t.notes||'',
  proof:t.proof||'',
  assignedTo:getAssignedIdentity(t).label||getAssignedIdentity(t).uid,
  assignedUid:getAssignedIdentity(t).uid,
  assignedLabel:getAssignedIdentity(t).label,...sparseMeta(t)
 };
}

export function makePuenteOrden({db,secret,enabled=false,clock=Date.now}){
 const projects=db.collection('edt_espacios');
 const nonces=db.collection('edt_puente_nonces');
 const keysCol=db.collection('edt_puente_llaves');
 const orders=db.collection('edt_puente_ordenes');

 function logEvent(tx,pRef,{now,callerUid,author,ticketId,event,component='general',revision=1,supersedes=null,extra={}}){
  tx.create(pRef.collection('eventos').doc(evId(now)),{
   actorUid:callerUid||'master',
   actorLabel:author||callerUid||'Puente Drive',
   ticket:ticketId,
   component:String(component||'general').slice(0,80),
   revision:Number.isFinite(Number(revision))?Number(revision):1,
   event:String(event||'').slice(0,1200),
   at:new Date(now).toISOString(),
   via:'puente-drive',
   ...(supersedes?{supersedes}:{}),
   ...extra
  });
 }

 async function readFullPlan(projectId,nowMs){
  const pRef=projects.doc(projectId);
  const [pSnap,tDocs]=await Promise.all([pRef.get(),readAllCollectionDocs(pRef.collection('tickets'))]);
  const tSnap={docs:tDocs};
  const p=read(pSnap);
  demand(p&&p.schema===1,'PROYECTO_NO_ENCONTRADO',404);
  const tickets=tSnap.docs.map(d=>{
   const x=d.data()||{};
   return {id:d.id,title:x.title||d.id,goal:x.goal||'',mission:x.mission||'General',state:canonState(x.state||'pendiente'),criteria:Array.isArray(x.criteria)?x.criteria:[],deps:Array.isArray(x.deps)?x.deps:[],checks:Array.isArray(x.checks)?x.checks:[],notes:x.notes||'',proof:x.proof||'',files:Array.isArray(x.files)?x.files:[],...sparseMeta(x)};
  }).sort((a,b)=>a.id.localeCompare(b.id));
  return {protocol:'EDT/1',type:'plan',exportedAt:new Date(nowMs).toISOString(),projectId,name:p.name||'',goal:p.goal||'',tickets};
 }
 async function readBoard(projectId){
  const pRef=projects.doc(projectId);
  const [pSnap,tDocs]=await Promise.all([pRef.get(),readAllCollectionDocs(pRef.collection('tickets'))]);
  const tSnap={docs:tDocs};
  const p=read(pSnap);
  demand(p&&p.schema===1,'PROYECTO_NO_ENCONTRADO',404);
  const raw=tSnap.docs.map(d=>({...(d.data()||{}),id:d.id}));
  const infoMap=computeDepsInfo(raw);
  const tickets=raw.map(x=>{
   const info=infoMap.get(x.id);
   return {
    id:x.id,
    title:x.title||'',
    state:x.state||'pendiente',
    goal:x.goal||'',
    mission:x.mission||'General',
    deps:info.deps,
    available:info.available,
    unmetDeps:info.unmetDeps,
    assignedTo:x.assignedTo||x.responsable||'',...sparseMeta(x)
   };
  });
  return {project:{id:projectId,name:p.name||'',goal:p.goal||''},tickets};
 }

 async function execute(p,now,callerUid){
  const keys=Object.keys(p||{}).sort().join(',');
  demand(keys==='op,orderId,payload,projectId'||keys==='op,orderId,projectId'||keys==='op,orderId,payload','SOLICITUD_INVALIDA');
  demand(typeof p.orderId==='string'&&uuidRe.test(p.orderId),'ORDER_ID_INVALIDO');
  demand(typeof p.op==='string'&&OPS.has(p.op),'OPERACION_NO_PERMITIDA');

  const pay=p.payload&&typeof p.payload==='object'&&!Array.isArray(p.payload)?p.payload:{};
  const author=cleanAuthor(pay.author);
  const scopeUid=callerUid||'master';
  const fingerprint=sha256(stable({uid:scopeUid,projectId:p.projectId??'',op:p.op,payload:pay}));
  const oRef=orders.doc(sha256(scopeUid+':'+p.orderId));

  const replyReplay=async prevOrder=>{
   demand(prevOrder.fingerprint===fingerprint,'ORDEN_CONFLICTO',409);
   const replayProject=read(
    await projects.doc(prevOrder.projectId).get()
   );
   demand(replayProject&&replayProject.schema===1,
    'PROYECTO_NO_ENCONTRADO',404);
   demand(canAccessProject(replayProject,callerUid),
    'SIN_PERMISO',403);

   const compactReplay=
    p.op==='contexto_ticket'||pay.compact===true;

   const board=compactReplay
    ?null:await readBoard(prevOrder.projectId);

   const replayPlan=
    !compactReplay&&p.op==='importar_lote'
    ?await readFullPlan(prevOrder.projectId,now)
    :null;
   return {protocol:PROTOCOL,orderId:p.orderId,ok:true,status:200,appliedAt:prevOrder.appliedAt,idempotentReplay:true,
    result:prevOrder.result,
    ...(board?{board}:{}),
    ...(replayPlan?{plan:replayPlan}:{})
   };
  };

  const existingOrder=read(await oRef.get());
  if(existingOrder)return replyReplay(existingOrder);

  const checkTxOrder=async tx=>{
   const prev=read(await tx.get(oRef));
   if(!prev)return null;
   demand(prev.fingerprint===fingerprint,'ORDEN_CONFLICTO',409);
   return prev;
  };
  const saveTxOrder=(tx,projectId,resObj)=>{
   tx.create(oRef,{orderId:p.orderId,uid:scopeUid,projectId,op:p.op,fingerprint,appliedAt:now,result:resObj});
  };

  let targetProjectId=p.projectId;
  let result={};

  if(p.op==='crear_proyecto'){
   const ownerUid=callerUid||(typeof pay.ownerUid==='string'&&pay.ownerUid.trim()?pay.ownerUid.trim():'');
   demand(ownerUid,'OWNER_UID_REQUERIDO',400);
   demand(validText(pay.name,120),'NOMBRE_PROYECTO_INVALIDO');
   const goal=typeof pay.goal==='string'?pay.goal.trim().slice(0,2000):'';
   const customId=typeof targetProjectId==='string'&&projectRe.test(targetProjectId)?targetProjectId
    :(typeof pay.projectId==='string'&&projectRe.test(pay.projectId)?pay.projectId:'alta-'+randomBytes(12).toString('hex'));
   const pRef=projects.doc(customId);
   const out=await db.runTransaction(async tx=>{
    const prev=await checkTxOrder(tx);
    if(prev)return {replay:prev};
    demand(!read(await tx.get(pRef)),'PROYECTO_YA_EXISTE',409);
    tx.create(pRef,{schema:1,ownerUid,name:pay.name.trim(),goal,createdAt:now,updatedAt:now,source:'puente-drive'});
    const resObj={projectId:customId,name:pay.name.trim()};
    saveTxOrder(tx,customId,resObj);
    return {resObj};
   });
   if(out.replay)return replyReplay(out.replay);
   targetProjectId=customId;
   result=out.resObj;
  }else{
   demand(typeof targetProjectId==='string'&&projectRe.test(targetProjectId),'PROJECT_ID_INVALIDO');
   const pRef=projects.doc(targetProjectId);
   const pDoc=read(await pRef.get());
   demand(pDoc&&pDoc.schema===1,'PROYECTO_NO_ENCONTRADO',404);
   demand(canAccessProject(pDoc,callerUid),'SIN_PERMISO',403);

   if(p.op==='leer_tablero'){
    result={ok:true};
   }else if(p.op==='crear_ticket'){
    demand(validText(pay.title,140),'TITULO_INVALIDO');
    const state=pay.state??'pendiente';
    demand(typeof state==='string'&&STATES.has(state),'ESTADO_INVALIDO');
    const goal=typeof pay.goal==='string'?pay.goal.trim().slice(0,24000):'';
    const mission=typeof pay.mission==='string'&&pay.mission.trim()?pay.mission.trim().slice(0,160):'General';
    const criteria=Array.isArray(pay.criteria)?pay.criteria.slice(0,30).map(c=>String(c||'').trim().slice(0,1000)).filter(Boolean):[];
    const id=validTid(pay.id)?pay.id:`TK-${String(now).slice(-6)}`;
    const deps=Array.isArray(pay.deps)?[...new Set(pay.deps.slice(0,12).map(d=>String(d||'').trim()).filter(d=>validTid(d)&&d!==id))]:[];
     let ticketType,meta;if(pay.ticketType!==undefined){try{ticketType=normalizeTicketType(pay.ticketType,{strict:true});}catch(e){demand(false,e?.message||'TIPO_TICKET_INVALIDO',400);}}if(pay.meta!==undefined){try{meta=sanitizeTicketMeta(pay.meta,ticketType||'general');}catch(e){demand(false,e?.message||'META_INVALIDA',400);}}
    const tRef=pRef.collection('tickets').doc(id);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     demand(!read(await tx.get(tRef)),'TICKET_YA_EXISTE',409);
     tx.create(tRef,{id,title:pay.title.trim(),goal,mission,state,rev:1,criteria:criteria.length?criteria:['Verificar entrega.'],deps,checks:[],notes:'',proof:'',files:[],pieces:[],changes:[],...sparseMeta({ticketType,meta}),createdAt:now,updatedAt:now,source:'puente-drive',byUid:callerUid||'master',...(author?{createdByAuthor:author}:{})});
     logEvent(tx,pRef,{now,callerUid,author,ticketId:id,component:'ticket',revision:1,event:'Ticket creado: '+pay.title.trim()});
     const resObj={ticketId:id,state,...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='mover_estado'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    demand(typeof pay.state==='string'&&STATES.has(pay.state),'ESTADO_INVALIDO');
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     demand(read(await tx.get(tRef)),'TICKET_NO_ENCONTRADO',404);
     tx.update(tRef,{state:pay.state,updatedAt:now,...(author?{lastAuthor:author}:{})});
     logEvent(tx,pRef,{now,callerUid,author,ticketId:pay.ticketId,component:'estado',revision:1,event:'Estado: '+pay.state});
     const resObj={ticketId:pay.ticketId,state:pay.state,...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='registrar_entrega'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    demand(validText(pay.notes,4000),'NOTAS_INVALIDAS');
    const proof=typeof pay.proof==='string'?pay.proof.trim().slice(0,1000):'';
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     demand(read(await tx.get(tRef)),'TICKET_NO_ENCONTRADO',404);
     tx.update(tRef,{
      state:'en_revision',
      notes:pay.notes.trim(),
      ...(proof?{proof}:{}),
      updatedAt:now,
      lastDelivery:{notes:pay.notes.trim(),proof,at:now,via:'puente-drive',byUid:callerUid||'master',...(author?{author}:{})}
     });
     logEvent(tx,pRef,{now,callerUid,author,ticketId:pay.ticketId,component:'entrega',revision:1,event:'Entrega registrada: '+pay.notes.trim().slice(0,400)});
     const resObj={ticketId:pay.ticketId,state:'en_revision',...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='aprobar_entrega'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    const notes=typeof pay.notes==='string'?pay.notes.trim().slice(0,1000):'';
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     const tDoc=read(await tx.get(tRef));
     demand(tDoc,'TICKET_NO_ENCONTRADO',404);
     demand(tDoc.state==='en_revision'||tDoc.state==='revision','TICKET_NO_EN_REVISION',409);
     tx.update(tRef,{state:'hecho',updatedAt:now,approvedAt:now,approvedBy:author||callerUid||'master',approvalNotes:notes});
     logEvent(tx,pRef,{now,callerUid,author,ticketId:pay.ticketId,component:'aprobacion',revision:1,event:'Entrega aprobada'+(notes?' · '+notes:'')});
     const resObj={ticketId:pay.ticketId,state:'hecho',...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='reabrir_ticket'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    demand(validText(pay.reason,1000),'MOTIVO_REAPERTURA_INVALIDO');
    const nextState=pay.state??'pendiente';
    demand(typeof nextState==='string'&&REOPEN_STATES.has(nextState),'ESTADO_INVALIDO');
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     const curT=read(await tx.get(tRef));
     demand(curT,'TICKET_NO_ENCONTRADO',404);
     const nextRev=(Number.isInteger(curT.rev)?curT.rev:0)+1;
     const prevDecId=curT.lastDecisionEventId||null;
     const newEvId=evId(now);
     tx.update(tRef,{state:nextState,rev:nextRev,updatedAt:now,reopenedAt:now,reopenReason:pay.reason.trim(),reopenedBy:author||callerUid||'master',lastDecisionEventId:newEvId});
     tx.create(pRef.collection('eventos').doc(newEvId),{actorUid:callerUid||'master',actorLabel:author||callerUid||'Puente Drive',ticket:pay.ticketId,component:'reapertura',revision:nextRev,event:'Ticket reabierto: '+pay.reason.trim()+(prevDecId?' (reemplaza decisión '+prevDecId+')':''),at:new Date(now).toISOString(),via:'puente-drive',...(prevDecId?{supersedes:prevDecId}:{})});
     const resObj={ticketId:pay.ticketId,state:nextState,...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='comentar_ticket'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    demand(validText(pay.body,2000),'COMENTARIO_INVALIDO');
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const commentId='cm_'+randomBytes(6).toString('hex');
    const cRef=tRef.collection('comentarios').doc(commentId);
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     demand(read(await tx.get(tRef)),'TICKET_NO_ENCONTRADO',404);
     const entry={id:commentId,body:pay.body.trim(),at:now,byUid:callerUid||'master',via:'puente-drive',...(author?{author}:{})};
     tx.create(cRef,entry);
     tx.update(tRef,{updatedAt:now,lastComment:entry});
     logEvent(tx,pRef,{now,callerUid,author,ticketId:pay.ticketId,component:'comentario',revision:1,event:pay.body.trim()});
     const resObj={ticketId:pay.ticketId,commentId,...(author?{author}:{})};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='siguiente_ticket'){
    const tDocs=await readAllCollectionDocs(pRef.collection('tickets'),250,20);
    const raw=tDocs.map(d=>({...(d.data()||{}),id:d.id}));
    const {avail,blockedCount,infoMap}=pickAvailableTickets(raw,{missionFilter:pay.mission,exclude:pay.exclude,callerUid:scopeUid});
    const chosen=avail[0]||null;
    const chosenInfo=chosen?infoMap.get(chosen.id):null;
    if(chosen&&pay.claim===true){
     const tRef=pRef.collection('tickets').doc(chosen.id);
     const label=author||scopeUid;
     const resObj={
      ticket:serializeAgentTicket({...chosen,state:'activo',assignedUid:scopeUid,assignedLabel:label,assignedTo:label},{...chosenInfo,state:'activo',available:false}),
      claimed:true,
      availableCount:avail.length,
      availableIds:avail.map(t=>t.id),
      blockedCount,
      ...(author?{author}:{})
     };
     const out=await db.runTransaction(async tx=>{
      const prev=await checkTxOrder(tx);
      if(prev)return {replay:prev};
      const pTx=read(await tx.get(pRef));
      demand(pTx&&pTx.schema===1&&canAccessProject(pTx,callerUid),'SIN_PERMISO',403);
      const cur=read(await tx.get(tRef));
      demand(cur,'TICKET_NO_ENCONTRADO',404);
      demand(canonState(cur.state)==='pendiente','TICKET_YA_TOMADO',409);
      demand(!isAssignedToOther(cur,scopeUid),'TICKET_YA_ASIGNADO',409);
      if(Number.isSafeInteger(pay.baseRev))demand((Number.isInteger(cur.rev)?cur.rev:0)===pay.baseRev,'REVISION_CAMBIO',409);
      await checkDepsInTx(tx,pRef,chosen.id,cur.deps,read);
      tx.update(tRef,{state:'activo',asignado:true,assignedUid:scopeUid,assignedLabel:label,responsable:label,assignedTo:label,claimedAt:now,updatedAt:now,rev:(Number.isInteger(cur.rev)?cur.rev:0)+1});
      logEvent(tx,pRef,{now,callerUid,author:label,ticketId:chosen.id,component:'asignacion',revision:(Number.isInteger(cur.rev)?cur.rev:0)+1,event:'Tarea iniciada por '+label+(callerUid?' ['+callerUid+']':'')});
      saveTxOrder(tx,targetProjectId,resObj);
      return {resObj};
     });
     if(out.replay)return replyReplay(out.replay);
     result=out.resObj;
    }else{
     result={
      ticket:chosen?serializeAgentTicket(chosen,chosenInfo):null,
      claimed:false,
      availableCount:avail.length,
      availableIds:avail.map(t=>t.id),
      blockedCount,
      ...(author?{author}:{})
     };
    }
   }else if(p.op==='reportar_bloqueo'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    demand(validText(pay.reason,2000),'MOTIVO_BLOQUEO_INVALIDO');
    const blockedBy=Array.isArray(pay.blockedBy)?pay.blockedBy.slice(0,12).map(x=>String(x||'').trim().slice(0,120)).filter(Boolean):[];
    const reason=pay.reason.trim();
    const who=author||callerUid||'agente';
    const tRef=pRef.collection('tickets').doc(pay.ticketId);
    const tSnap={docs:await readAllCollectionDocs(pRef.collection('tickets'))};
    const raw=tSnap.docs.map(d=>({...(d.data()||{}),id:d.id,state:d.id===pay.ticketId?'bloqueado':(d.data()?.state||'pendiente')}));
    const {avail,infoMap}=pickAvailableTickets(raw,{exclude:[pay.ticketId],callerUid:scopeUid});
    const next=avail[0]||null;
    const resObj={
     ticketId:pay.ticketId,
     state:'bloqueado',
     reason,
     blockedBy,
     author:who,
     nextAvailable:next?serializeAgentTicket(next,infoMap.get(next.id)):null
    };
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     const cur=read(await tx.get(tRef));
     demand(cur,'TICKET_NO_ENCONTRADO',404);
     tx.update(tRef,{
      state:'bloqueado',
      updatedAt:now,
      rev:(Number.isInteger(cur.rev)?cur.rev:0)+1,
      blocker:{reason,blockedBy,author:who,byUid:callerUid||'master',at:now}
     });
     logEvent(tx,pRef,{now,callerUid,author:who,ticketId:pay.ticketId,component:'bloqueo',revision:(Number.isInteger(cur.rev)?cur.rev:0)+1,event:'[BLOQUEO] '+reason+(blockedBy.length?' (por: '+blockedBy.join(', ')+')':'')});
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
   }else if(p.op==='importar_lote'){
    const contrato=validarOrdenBuzon({
     protocol:PROTOCOL,
     orderId:p.orderId,
     projectId:p.projectId,
     op:p.op,
     payload:p.payload
    },targetProjectId);
    demand(contrato.ok,
     contrato.error||'LOTE_INVALIDO',400);
    const rawList=Array.isArray(pay.tickets)?pay.tickets:(Array.isArray(pay.plan?.tickets)?pay.plan.tickets:null);
    demand(Array.isArray(rawList)&&rawList.length>0&&rawList.length<=100,'LOTE_INVALIDO');
    const recovery=contrato.mode==='fill_missing_proof';
    const mode=contrato.mode;
    const strictDeps=pay.strictDeps===true;
    const seen=new Set();
    const items=rawList.map(x=>{
     demand(x&&typeof x==='object'&&!Array.isArray(x),'LOTE_INVALIDO');
     demand(validTid(x.id)&&!seen.has(x.id),'CODIGO_INVALIDO');
     seen.add(x.id);
     const hasTitle=x.title!==undefined;
     const title=hasTitle?String(x.title).trim().slice(0,160):'';
     if(hasTitle)demand(validText(title,160),'TITULO_INVALIDO');
     const hasGoal=x.goal!==undefined;
     const goal=hasGoal?String(x.goal).trim().slice(0,24000):'';
     const hasMission=x.mission!==undefined;
     const mission=hasMission&&validText(String(x.mission),160)?String(x.mission).trim():'General';
     const hasCriteria=Array.isArray(x.criteria);
     const criteria=hasCriteria?x.criteria.slice(0,30).map(c=>String(c||'').trim().slice(0,1000)).filter(Boolean):[];
     const hasDeps=Array.isArray(x.deps);
     const deps=hasDeps?x.deps.slice(0,12).map(d=>String(d||'').trim()).filter(d=>validTid(d)&&d!==x.id):[];
     const hasState=x.state!==undefined;
     const stateRaw=hasState?String(x.state):'pendiente';
     demand(STATES.has(stateRaw),'ESTADO_INVALIDO');
     const state=canonState(stateRaw);
     const itemAuthor=cleanAuthor(x.editedBy||x.author);
     const itemEditedAt=typeof x.editedAt==='string'?x.editedAt.trim().slice(0,40):'';
      if(recovery){
       demand(Object.keys(x).every(k=>['id','proof'].includes(k)),
         'RECUPERACION_CAMPOS_INVALIDOS');
       demand(typeof x.proof==='string'&&x.proof.trim().length>0&&
         x.proof.length<=12000,'EVIDENCIA_INVALIDA');
      }
      const hasProof=x.proof!==undefined;
      const proof=hasProof?String(x.proof||'').trim().slice(0,12000):'';
      const hasNotes=x.notes!==undefined;
      const notes=hasNotes?String(x.notes||'').trim().slice(0,12000):'';
      const hasFiles=Array.isArray(x.files);
      const files=hasFiles?[...new Set(x.files.slice(0,50).map(f=>{
       if(typeof f==='string')return f.trim().slice(0,500);
       if(f&&typeof f==='object')return String(f.url||f.path||f.title||f.name||'').trim().slice(0,500);
       return '';
      }).filter(Boolean))]:[];
      const rawComments=[
       ...(typeof x.comment==='string'&&x.comment.trim()?[x.comment]:[]),
       ...(Array.isArray(x.comments)?x.comments:[])
      ];
      const comments=rawComments.slice(0,10).map(c=>{
       if(typeof c==='string')return c.trim().slice(0,4000);
       if(c&&typeof c==='object'&&typeof c.text==='string')return c.text.trim().slice(0,4000);
       return '';
      }).filter(Boolean);
     const hasTicketType=x.ticketType!==undefined;let ticketType='general';if(hasTicketType){try{ticketType=normalizeTicketType(x.ticketType,{strict:true});}catch(e){demand(false,e?.message||'TIPO_TICKET_INVALIDO',400);}}const hasMeta=x.meta!==undefined;let meta={};if(hasMeta){try{meta=sanitizeTicketMeta(x.meta,ticketType);}catch(e){demand(false,e?.message||'META_INVALIDA',400);}}
      return {id:x.id,hasTitle,title,hasGoal,goal,hasMission,mission,hasCriteria,criteria,hasDeps,deps,hasState,state,hasProof,proof,hasNotes,notes,hasFiles,files,hasTicketType,ticketType,hasMeta,meta,comments,itemAuthor,itemEditedAt};
    });
    const exSnap={docs:await readAllCollectionDocs(pRef.collection('tickets'))};
    const known=new Set([...exSnap.docs.map(d=>d.id),...items.map(it=>it.id)]);
    const missingDeps=[];
    for(const it of items)for(const d of it.deps)if(!known.has(d))missingDeps.push({ticketId:it.id,missing:d});
    if(strictDeps)demand(missingDeps.length===0,'DEPENDENCIA_INEXISTENTE');
    const out=await db.runTransaction(async tx=>{
     const prev=await checkTxOrder(tx);
     if(prev)return {replay:prev};
     const refs=items.map(it=>pRef.collection('tickets').doc(it.id));
     const snaps=await Promise.all(refs.map(r=>tx.get(r)));
     let created=0,updated=0,skipped=0;
     for(let i=0;i<items.length;i++){
      const it=items[i],cur=read(snaps[i]),tRef=refs[i];
      if(recovery&&(!cur||
        (cur.proof!==undefined&&cur.proof!==null&&cur.proof!==''))){
       skipped++;
       continue;
      }
      if(!cur){
       demand(it.title.length>=1,'TITULO_INVALIDO');
       tx.create(tRef,{id:it.id,title:it.title,goal:it.goal,mission:it.mission,state:it.state,rev:1,criteria:it.criteria.length?it.criteria:['Verificar entrega.'],deps:it.deps,checks:[],notes:it.notes||'',proof:it.proof||'',files:it.files||[],pieces:[],changes:[],...sparseMeta({ticketType:it.hasTicketType?it.ticketType:undefined,meta:it.hasMeta?it.meta:undefined}),createdAt:now,updatedAt:now,source:'puente-drive',byUid:callerUid||'master'});
       const whoNew=it.itemAuthor||author||callerUid||'DriveSync';
       for(const cText of (it.comments||[])){
        logEvent(tx,pRef,{now,callerUid,author:whoNew,ticketId:it.id,component:'comentario',revision:1,event:cText});
       }
       created++;
      }else if(mode==='skip'){skipped++;}
      else{
       const diffFields=[];
       const replacedFields=[];
       const prevF={};
       const upd={};
       const hasContent=v=>Array.isArray(v)?v.length>0:(typeof v==='string'?v.trim().length>0:Boolean(v));
       const recordField=(field,prevVal,nextVal)=>{
        diffFields.push(field);
        upd[field]=nextVal;
        if(hasContent(prevVal)){replacedFields.push(field);prevF[field]=prevVal;}
       };
       if(it.hasTitle&&it.title!==(cur.title||''))recordField('title',cur.title||'',it.title);
       if(it.hasGoal&&it.goal!==(cur.goal||''))recordField('goal',cur.goal||'',it.goal);
       if(it.hasMission&&it.mission!==(cur.mission||'General'))recordField('mission',cur.mission||'General',it.mission);
       if(it.hasCriteria&&it.criteria.length&&JSON.stringify(it.criteria)!==JSON.stringify(Array.isArray(cur.criteria)?cur.criteria:[]))recordField('criteria',Array.isArray(cur.criteria)?cur.criteria:[],it.criteria);
       if(it.hasDeps&&JSON.stringify(it.deps)!==JSON.stringify(Array.isArray(cur.deps)?cur.deps:[]))recordField('deps',Array.isArray(cur.deps)?cur.deps:[],it.deps);
       if(it.hasState&&it.state!==canonState(cur.state))recordField('state',canonState(cur.state),it.state);
       if(it.hasProof&&it.proof!==(cur.proof||''))recordField('proof',cur.proof||'',it.proof);
       if(it.hasNotes&&it.notes!==(cur.notes||''))recordField('notes',cur.notes||'',it.notes);
        if(it.hasTicketType&&it.ticketType!==(cur.ticketType||'general'))recordField('ticketType',cur.ticketType||'',it.ticketType);
        if(it.hasMeta){let nm;try{nm=sanitizeTicketMeta(it.meta,upd.ticketType||cur.ticketType||'general');}catch(e){demand(false,e?.message||'META_INVALIDA',400);}const pm=cur.meta&&Object.keys(cur.meta).length?cur.meta:null;if(JSON.stringify(nm)!==JSON.stringify(pm||{}))recordField('meta',pm,nm);}
       if(it.hasFiles&&it.files.length){
        const curFiles=Array.isArray(cur.files)?cur.files:[];
        const curKeys=new Set(curFiles.map(f=>typeof f==='string'?f.trim():String(f?.url||f?.path||f?.title||f?.name||'').trim()));
        const added=it.files.filter(f=>!curKeys.has(f));
        if(added.length){diffFields.push('files');upd.files=[...curFiles,...added];}
       }
       const hasNewComments=Array.isArray(it.comments)&&it.comments.length>0;
       if(!diffFields.length&&!hasNewComments){skipped++;continue;}
       const who=it.itemAuthor||author||callerUid||'DriveSync';
       const editedAt=it.itemEditedAt||(typeof pay.editedAt==='string'&&pay.editedAt.trim()?pay.editedAt.trim().slice(0,40):new Date(now).toISOString());
       const nextRev=(Number.isInteger(cur.rev)?cur.rev:0)+1;
       if(diffFields.length){
        upd.updatedAt=now;
        upd.rev=nextRev;
        upd.lastEditedBy=who;
        upd.lastEditedAt=editedAt;
        tx.update(tRef,upd);
       }
       if(replacedFields.length){
        const changeId='ch_'+now.toString(36)+'_'+randomBytes(3).toString('hex');
        const expiresAtMs=now+BACKUP_TTL_MS;
        tx.create(pRef.collection('cambios_12h').doc(changeId),{
         id:changeId,ticketId:it.id,author:who,editedAt,at:now,
         expiresAt:new Date(expiresAtMs),expiresAtMs,fields:replacedFields,prev:prevF
        });
       }
       if(diffFields.length){
        logEvent(tx,pRef,{now,callerUid,author:who,ticketId:it.id,component:diffFields.includes('mission')?'estructura':'ticket',revision:nextRev,event:'Editado por '+who+' ('+diffFields.join(', ')+') · '+editedAt.slice(0,16).replace('T',' '),supersedes:cur.lastDecisionEventId||null,extra:{fields:diffFields}});
       }
       for(const cText of (it.comments||[])){
        logEvent(tx,pRef,{now,callerUid,author:who,ticketId:it.id,component:'comentario',revision:nextRev,event:cText});
       }
       updated++;
      }
     }
     if(created||updated){
      logEvent(tx,pRef,{now,callerUid,author,ticketId:items[0].id,component:'lote',revision:1,event:`Lote importado: ${created} creadas, ${updated} actualizadas, ${skipped} omitidas`,extra:{batchCount:items.length,created,updated,skipped}});
     }
     const resObj={created,updated,skipped,missingDeps,total:items.length};
     saveTxOrder(tx,targetProjectId,resObj);
     return {resObj};
    });
    if(out.replay)return replyReplay(out.replay);
    result=out.resObj;
    try{const cSnap=await pRef.collection('cambios_12h').limit(100).get();await Promise.all(cSnap.docs.filter(d=>Number(d.data()?.expiresAtMs||0)<=now).map(d=>pRef.collection('cambios_12h').doc(d.id).delete?.()));}catch{}
   }else if(p.op==='contexto_ticket'){
    demand(validTid(pay.ticketId),'TICKET_ID_INVALIDO');
    const ctx=await buildBoundedTicketContext(pRef,pay.ticketId,{maxEvents:Number.isSafeInteger(pay.maxEvents)?Math.min(30,Math.max(1,pay.maxEvents)):12,availableResources:Array.isArray(pay.availableResources)?pay.availableResources.slice(0,200):[],currentVersion:pDoc.versions?.publicada||'',expectedRev:Number.isInteger(pay.expectedRev)?pay.expectedRev:null});
    demand(ctx,'TICKET_NO_ENCONTRADO',404);
    result=ctx;
   }else if(p.op==='exportar_proyecto'){
    const tSnap={docs:await readAllCollectionDocs(pRef.collection('tickets'))};
    const tickets=tSnap.docs.map(d=>{
     const x=d.data()||{};
     return {id:d.id,title:x.title||d.id,goal:x.goal||'',mission:x.mission||'General',state:canonState(x.state||'pendiente'),criteria:Array.isArray(x.criteria)?x.criteria:[],deps:Array.isArray(x.deps)?x.deps:[],notes:x.notes||'',proof:x.proof||'',files:Array.isArray(x.files)?x.files:[],...sparseMeta(x)};
    }).sort((a,b)=>a.id.localeCompare(b.id));
    result={plan:{protocol:'EDT/1',type:'plan',exportedAt:new Date(now).toISOString(),projectId:targetProjectId,name:pDoc.name||'',goal:pDoc.goal||'',tickets}};
   }
  }

  const isWriteOp=!['leer_tablero','exportar_proyecto','contexto_ticket'].includes(p.op);
  if(isWriteOp&&targetProjectId){
   const syncIso=new Date(now).toISOString();
   const syncRef=projects.doc(targetProjectId);
   await db.runTransaction(async tx=>{
    const curProj=read(await tx.get(syncRef));
    if(!curProj)return;
    const prevMb=curProj.mailbox&&typeof curProj.mailbox==='object'?curProj.mailbox:{};
    tx.update(syncRef,{
     updatedAt:now,
     mailbox:{
      ...prevMb,
      provider:prevMb.provider||'drive',
      folderName:prevMb.folderName||'GEOKATU_Buzon_Gemini',
      cadence:prevMb.cadence||{activeSec:90,idleMin:15,sleepHours:2},
      ...entrada61(prevMb,syncIso)
     }
    });
   });
  }

  if(p.op==='siguiente_ticket'&&result?.ticket?.id&&pay.includeContext===true){
   result.context=await buildBoundedTicketContext(projects.doc(targetProjectId),result.ticket.id);
  }
  const skipBoard=p.op==='contexto_ticket'||pay.compact===true;
  const board=skipBoard?null:await readBoard(targetProjectId);
   const plan=(!skipBoard&&p.op==='importar_lote')?await readFullPlan(targetProjectId,now):null;
   return {protocol:PROTOCOL,orderId:p.orderId,ok:true,status:200,appliedAt:now,result,...(board?{board}:{}),...(plan?{plan}:{})};
 }
 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try{
   demand(enabled&&typeof secret==='string'&&secret.length>=32,'PUENTE_NO_HABILITADO',404);
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   demand(req.headers['content-type']==='application/json','TIPO_NO_PERMITIDO',415);

   const tsRaw=String(req.headers['x-edt-ts']||'');
   const nonce=String(req.headers['x-edt-nonce']||'');
   const sig=String(req.headers['x-edt-sig']||'').toLowerCase();
   const bridgeId=String(req.headers['x-edt-bridge-id']||'').trim();
   const ts=Number(tsRaw);
   const now=clock();

   demand(Number.isFinite(ts)&&Math.abs(now-ts)<=WINDOW_MS,'VENTANA_EXPIRADA',401);
   demand(uuidRe.test(nonce),'NONCE_INVALIDO',401);
   demand(hex64Re.test(sig),'FIRMA_INVALIDA',401);

   let signingSecret=secret;
   let callerUid=null;
   if(bridgeId){
    demand(bridgeRe.test(bridgeId),'BRIDGE_ID_INVALIDO',401);
    const kDoc=read(await keysCol.doc(bridgeId).get());
    demand(kDoc,'LLAVE_NO_ENCONTRADA',401);
    demand(kDoc.active===true,'LLAVE_REVOCADA',401);
    signingSecret=openSecret(kDoc.enc,secret);
    callerUid=kDoc.uid;
   }

   const raw=bytesFrom(req.rawBody,262144);
   const rawText=new TextDecoder('utf-8',{fatal:true}).decode(raw);
   demand(verifyHmac(signingSecret,tsRaw,nonce,rawText,sig),'FIRMA_INVALIDA',401);

   let p;
   try{p=JSON.parse(rawText);}catch{throw new EdtError('SOLICITUD_INVALIDA');}
   demand(p?.protocol===PROTOCOL,'PROTOCOLO_INVALIDO');
   const {protocol,...rest}=p;

   const nRef=nonces.doc(nonce);
   await db.runTransaction(async tx=>{
    demand(!read(await tx.get(nRef)),'NONCE_REUTILIZADO',409);
    tx.create(nRef,{usedAt:now,orderId:rest.orderId||'',bridgeId:bridgeId||'master'});
   });

   return res.status(200).json(await execute(rest,now,callerUid));
  }catch(e){
   if(!(e instanceof EdtError))console.error('EDT_PUENTE_503',e);
   const status=e instanceof EdtError?e.status:503;
   const code=e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO';
   return res.status(status).json({ok:false,error:code});
  }
 };
}
