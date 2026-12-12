import {makeVinculacion} from './invitaciones.mjs';
import {makeEjecucion} from './ejecucion-ticket.mjs';
import {makeTicketSkills} from './skills-ticket.mjs';
import {demand} from './validate.mjs';

const bearer=/^Bearer ([\w.-]{1,8192})$/;
const checkToken=/^[\w.-]{1,8192}$/;
const manualPolicy=Object.freeze({allowedActions:Object.freeze(['leer','reclamar','entregar']),maxOperations:0,allowCharge:false});

/** Browser-authenticated EDT workflow only. No provider, no Drive, no service token. */
export function makeAgenteEdt({db,projectId,appId,toTimestamp,verifyToken,verifyAppCheck}){
 const protect=(wire)=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  const fail=(status,error)=>res.status(status).json({error});
  if(req.method!=='POST')return fail(405,'METODO_NO_PERMITIDO');
  const token=bearer.exec(req.headers.authorization??'')?.[1];
  if(!token)return fail(401,'NO_AUTENTICADO');
  if(typeof verifyToken!=='function'||typeof verifyAppCheck!=='function'||typeof toTimestamp!=='function'||
     projectId!=='geo-katu'||typeof appId!=='string'||!appId)
   return fail(503,'AGENTE_NO_CONFIGURADO');
  let user;try{user=await verifyToken(token,true);}catch{}
  if(!user?.uid)return fail(401,'NO_AUTENTICADO');
  if(user.aud!==projectId||user.email_verified!==true)return fail(403,'ACCESO_NO_CONFIRMADO');
  const appToken=req.headers['x-firebase-appcheck'];
  if(typeof appToken!=='string'||!checkToken.test(appToken))return fail(403,'APP_CHECK_NO_CONFIRMADO');
  let check;try{check=await verifyAppCheck(appToken);}catch{}
  if(check?.appId!==appId)return fail(403,'APP_CHECK_NO_CONFIRMADO');
  // Reuse authorization and transactional handlers. They re-derive role from Firestore.
  return wire(async (candidate,revoked)=>candidate===token&&revoked===true?user:null)(req,res);
 };
 const vincular=protect(verifyToken=>makeVinculacion({db,verifyToken,enabled:true,manualAssignments:true,referenciaCanonica:true}));
 const ejecutar=protect(verifyToken=>{
  const skills=makeTicketSkills({db});
  return makeEjecucion({db,verifyToken,toTimestamp,manualOnly:true,recibosCanonicos:true,ticketGate:async({tx,spaceId,ticketId,ownerUid,op})=>{
   const plan=await skills.vincularPlan({tx,uid:ownerUid,projectId:spaceId,ticketId,policy:manualPolicy});
   demand(plan.effective.allowedActions.includes(op==='entregar'?'entregar':'reclamar'),'SKILL_NO_PERMITE_ACCION',409);
   return plan;
  }});
 });
 return {vincular,ejecutar};
}
