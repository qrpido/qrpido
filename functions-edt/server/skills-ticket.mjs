import {fijarSkills,catalog,planSkills} from './skills-catalog.mjs';
import {demand,EdtError,digest} from './validate.mjs';
const read=x=>x?.exists?x.data():null;
const pid=/^[A-Za-z0-9_-]{4,128}$/;
const tid=/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,63}$/;
const scope=(uid,project,ticket)=>digest(JSON.stringify(['edt-ficha-skills-v1',uid,project,ticket]));
const order=x=>x.collection('revisiones').orderBy('revision','desc').limit(1);
const newest=q=>read(q.docs[0])||{revision:0,skills:[]};
const noPolicy=Object.freeze({allowedActions:[],maxOperations:0,allowCharge:false});
export function makeTicketSkills({db,readOwnerPolicy=async()=>noPolicy,now=()=>new Date().toISOString()}){
 const docs=db.collection('edt_espacios'), configs=db.collection('edt_fichas_skills');
 const guard=async(tx,uid,p,t)=>{
  demand(typeof p==='string'&&pid.test(p)&&typeof t==='string'&&tid.test(t),'SOLICITUD_INVALIDA');
  const root=docs.doc(p), project=read(await tx.get(root));
  demand(project?.schema===1&&project.ownerUid===uid,'ACCESO_DENEGADO',403);
  const ticket=read(await tx.get(root.collection('tickets').doc(t)));
  demand(!!ticket,'TAREA_NO_EXISTE',404);return ticket;
 };
 async function leer({uid,projectId,ticketId}){
  return db.runTransaction(async tx=>{
   await guard(tx,uid,projectId,ticketId);
   const cfg=newest(await tx.get(order(configs.doc(scope(uid,projectId,ticketId)))));
   const policy=await readOwnerPolicy({tx,uid,projectId,ticketId});
   return {revision:cfg.revision,selection:cfg.skills,plan:planSkills(cfg.skills,policy),catalog};
  });
 }
 async function guardar({uid,projectId,ticketId,rev,opId,selection}){
  demand(Number.isSafeInteger(rev)&&rev>=0&&typeof opId==='string'&&/^[a-f0-9-]{36}$/i.test(opId),'SOLICITUD_INVALIDA');
  let skills;try{skills=fijarSkills(selection);}catch(e){throw new EdtError(e.code||'SELECCION_INVALIDA',400);}
  const finger=digest(JSON.stringify([rev,skills]));
  return db.runTransaction(async tx=>{
   await guard(tx,uid,projectId,ticketId);
   const cfg=configs.doc(scope(uid,projectId,ticketId)), op=cfg.collection('operaciones').doc(opId);
   const prev=read(await tx.get(op)), latest=newest(await tx.get(order(cfg)));
   if(prev){demand(prev.finger===finger,'OPERACION_DISTINTA',409);return {revision:latest.revision,selection:latest.skills};}
   demand(latest.revision===rev,'REVISION_CAMBIO',409);
   const change=JSON.stringify(latest.skills)!==JSON.stringify(skills);
   const revision=rev+(change?1:0);
   if(change)tx.create(cfg.collection('revisiones').doc(String(revision)),{revision,skills,at:now()});
   tx.create(op,{finger,revision,at:now()});
   return {revision,selection:skills};
  });
 }
 async function vincularPlan({tx,uid,projectId,ticketId,policy}){
  await guard(tx,uid,projectId,ticketId);
  const cfg=newest(await tx.get(order(configs.doc(scope(uid,projectId,ticketId)))));
  let plan;
  try{plan=planSkills(cfg.skills,policy);}catch(e){throw new EdtError(e.code||'FICHA_INVALIDA',409);}
  return {...plan,revision:cfg.revision};
 }
 return {leer,guardar,vincularPlan};
}
