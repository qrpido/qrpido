import {randomBytes} from 'node:crypto';
import {bytesFrom,demand,digest,EdtError,validText} from './validate.mjs';

const version='EDT-LINK/1', ttl=10*60*1000, codePattern=/^[A-Za-z0-9_-]{43}$/;
const projectPattern=/^[A-Za-z0-9_-]{4,128}$/;
const uuidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const shape=(p,k)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).sort().join(',')===k;
const read=s=>s?.exists?s.data():null;
const readScope=d=>!d?null:!Object.hasOwn(d,'scope')?'lector':['lector','ejecutor'].includes(d.scope)?d.scope:null;
const owner=(d,uid)=>d?.schema===1&&d.ownerUid===uid&&d.migration?.status!=='preparando';
const denial=()=>new EdtError('VINCULO_NO_DISPONIBLE',404);
const publicView=(d,now)=>({id:d.id,scope:readScope(d),state:['pendiente','solicitada'].includes(d.state)&&d.expiresAt<=now?'expirada':d.state,expiresAt:d.expiresAt,...(d.requesterAlias?{requesterAlias:d.requesterAlias}:{}),...(d.provider!=='manual'?{provider:d.provider}:{})});

export function makeVinculacion({db,verifyToken,enabled=false,manualAssignments=false,referenciaCanonica=false,clock=Date.now,entropy=()=>randomBytes(32).toString('base64url')}){
 const links=db.collection('edt_vinculos_privados'), projects=db.collection('edt_espacios');
 const grants=uid=>db.collection('edt_vinculos_usuarios').doc(digest(uid)).collection('permisos');
 const iRef=id=>links.doc(id), pRef=id=>projects.doc(id);
 const requireOwner=(d,uid)=>demand(owner(d,uid),'VINCULO_NO_DISPONIBLE',404);
 const scoped=(x,uid,project)=>x?.ownerUid===uid&&x.projectId===project;
 const keyOf=code=>digest(JSON.stringify([version,code]));
 const grantRef=(uid,projectId)=>grants(uid).doc(projectId);
 const activeRefs=projectId=>pRef(projectId).collection('vinculos_activos');
 const maxActive=30;
 const redeemed=(d,uid)=>d?.state==='aprobada'&&d.requesterUid===uid;
 const active=(d,now)=>d.expiresAt>now;
 const writableId=(x,re)=>typeof x==='string'&&re.test(x);
 async function run(uid,p,claims){
  const now=clock();
  if(p?.op==='crear'){
   const scope=readScope(p);
   demand(scope&&(shape(p,'draftId,op,projectId,provider')||shape(p,'draftId,op,projectId,provider,scope'))&&writableId(p.projectId,projectPattern)&&writableId(p.draftId,uuidPattern)&&['manual','chatgpt','otro'].includes(p.provider),'SOLICITUD_INVALIDA');
   // El borrador idempotente almacena la huella, no el código. Si se pierde la
   // primera respuesta, se revoca la invitación desde la lista y se crea otra.
   const receipt=pRef(p.projectId).collection('vinculos_privados').doc(p.draftId);
   const code=entropy(), id=keyOf(code), ref=iRef(id);
   demand(codePattern.test(code),'VINCULO_NO_DISPONIBLE',503);
   return db.runTransaction(async tx=>{
    requireOwner(read(await tx.get(pRef(p.projectId))),uid);
    const previous=read(await tx.get(receipt));
    if(previous){
     demand(previous.provider===p.provider&&readScope(previous)===scope,'BORRADOR_YA_CONFIRMADO',409);
     const old=read(await tx.get(iRef(previous.id)));
     if(!scoped(old,uid,p.projectId))throw denial();
     return {...publicView(old,now),status:'reabierta'};
    }
    const d={id,projectId:p.projectId,ownerUid:uid,state:'pendiente',provider:p.provider,scope,createdAt:now,expiresAt:now+ttl};
    tx.create(ref,d);tx.create(receipt,{id,provider:p.provider,scope,createdAt:now});
    return {...publicView(d,now),code,status:'creada'};
   });
  }
  if(p?.op==='previsualizar'||p?.op==='solicitar'){
   demand((shape(p,'code,op')||(p.op==='solicitar'&&shape(p,'code,op,scope')))&&readScope(p)&&writableId(p.code,codePattern),'SOLICITUD_INVALIDA');
   const ref=iRef(keyOf(p.code));
   if(p.op==='previsualizar'){
    const d=read(await ref.get());
    if(!d||!readScope(d)||!active(d,clock())||d.state!=='pendiente'||d.ownerUid===uid)throw denial();
    // No persiste, no reserva, no devuelve nombre, identificador ni objetivo.
    return {protocol:version,status:'disponible',expiresAt:d.expiresAt,role:readScope(d)==='ejecutor'?'ejecutor':'lectura'};
   }
   const alias=typeof claims.email==='string'&&claims.email_verified===true&&validText(claims.email,254)?claims.email:'Cuenta EDT';
   return db.runTransaction(async tx=>{
    const d=read(await tx.get(ref));
    if(!d||!active(d,now)||d.ownerUid===uid||d.state!=='pendiente')throw denial();
    demand(readScope(d)&&readScope(d)===readScope(p),'ALCANCE_NO_CONFIRMADO',409);
    const project=read(await tx.get(pRef(d.projectId)));
    if(!owner(project,d.ownerUid)||!active(d,clock()))throw denial();
    tx.update(ref,{state:'solicitada',requesterUid:uid,requesterAlias:alias,requestedAt:now});
    return {protocol:version,status:'solicitada',requestId:d.id};
   });
  }
  if(p?.op==='listar'){
   demand(shape(p,'op,projectId')&&writableId(p.projectId,projectPattern),'SOLICITUD_INVALIDA');
   requireOwner(read(await pRef(p.projectId).get()),uid);
   // Documentos se leen por referencia del proyecto, sin consulta global.
   const [receipts,approved]=await Promise.all([
    pRef(p.projectId).collection('vinculos_privados').orderBy('createdAt','desc').limit(30).get(),
    activeRefs(p.projectId).limit(maxActive).get()
   ]);
   const inv=[...new Set([...receipts.docs.map(doc=>doc.data().id),...approved.docs.map(doc=>doc.id)])];
   const rows=inv.length?await db.getAll(...inv.map(iRef)):[];
   return {protocol:version,invitations:rows.map(read).filter(x=>scoped(x,uid,p.projectId)).map(x=>publicView(x,now))};
  }
  if(['aprobar','rechazar','revocar'].includes(p?.op)){
   demand((shape(p,'id,op,projectId')||(p.op==='aprobar'&&shape(p,'id,op,projectId,scope')))&&readScope(p)&&writableId(p.id,/^[a-f0-9]{64}$/)&&writableId(p.projectId,projectPattern),'SOLICITUD_INVALIDA');
   return db.runTransaction(async tx=>{
    const r=iRef(p.id),d=read(await tx.get(r)); requireOwner(read(await tx.get(pRef(p.projectId))),uid);
    if(!scoped(d,uid,p.projectId))throw denial();
    if(p.op==='revocar'){
     if(d.state==='revocada')return {...publicView(d,now),status:'ya_revocada'};
     if(!['pendiente','solicitada','aprobada'].includes(d.state))throw denial();
     if(d.state==='aprobada'){
      const g=grantRef(d.requesterUid,d.projectId), prior=read(await tx.get(g));
      if(prior?.invitationId!==d.id)throw denial();
      tx.update(g,{state:'revocada',changedAt:now});
      tx.delete(activeRefs(d.projectId).doc(d.id));
     }
     tx.update(r,{state:'revocada',resolvedAt:now});
     return {...publicView({...d,state:'revocada'},now),status:'revocada'};
    }
    const resolved=p.op==='aprobar'?'aprobada':'rechazada',scope=readScope(d);
    if(p.op==='aprobar')demand(scope&&scope===readScope(p),'ALCANCE_NO_CONFIRMADO',409);
    if(d.state===resolved)return {...publicView(d,now),status:resolved};
    if(d.state!=='solicitada'||!active(d,clock())||!validText(d.requesterUid,128))throw denial();
    if(p.op==='aprobar'){
     const g=grantRef(d.requesterUid,d.projectId), prior=read(await tx.get(g));
     demand(prior?.state!=='aprobada','ACCESO_YA_APROBADO',409);
     const approved=await tx.get(activeRefs(d.projectId).limit(maxActive));
     demand(approved.size<maxActive,'LIMITE_ACCESOS_APROBADOS',409);
     if(!active(d,clock()))throw denial();
     tx.set(g,{state:'aprobada',invitationId:d.id,scope,changedAt:now});
     tx.create(activeRefs(d.projectId).doc(d.id),{changedAt:now});
    }
    tx.update(r,{state:resolved,resolvedAt:now});
    return {...publicView({...d,state:resolved},now),status:resolved};
   });
  }
  if(p?.op==='recibir'){
   demand(shape(p,'op'),'SOLICITUD_INVALIDA');
   const rows=await grants(uid).where('state','==','aprobada').limit(30).get();
   const entries=rows.docs.map(r=>({projectId:r.id,...r.data()})).filter(g=>readScope(g)&&writableId(g.invitationId,/^[a-f0-9]{64}$/));
   const refs=entries.map(g=>iRef(g.invitationId));
   const docs=refs.length?await db.getAll(...refs):[];
   // Aun si no se han refrescado índices, nunca se toma un permiso solo de la proyección.
   const approvals=new Map(entries.map(g=>[g.invitationId,g]));
   return {protocol:version,grants:docs.map(read).filter(d=>redeemed(d,uid)&&approvals.has(d.id)&&d.projectId===approvals.get(d.id).projectId&&readScope(d)===readScope(approvals.get(d.id))).map(d=>({id:d.id,scope:readScope(d)}))};
  }
  if(p?.op==='acceso'){
   demand(shape(p,'id,op')&&writableId(p.id,/^[a-f0-9]{64}$/),'SOLICITUD_INVALIDA');
   return db.runTransaction(async tx=>{
    const d=read(await tx.get(iRef(p.id)));
    if(!redeemed(d,uid))throw denial();
    const grant=read(await tx.get(grantRef(uid,d.projectId))),project=read(await tx.get(pRef(d.projectId)));
    const scope=readScope(d);
    if(!scope||grant?.state!=='aprobada'||grant.invitationId!==d.id||readScope(grant)!==scope||!owner(project,d.ownerUid))throw denial();
    const assigned=manualAssignments&&scope==='ejecutor'?(await tx.get(pRef(d.projectId).collection('tickets').where('assigned.uid','==',uid).limit(25))).docs
      .filter(t=>t.data()?.assigned?.generation===d.id)
      .map(t=>({id:t.id,title:t.data().title,state:t.data().state,reviewFeedback:t.data().reviewFeedback||''})):[];
    return {protocol:version,scope,project:{name:project.name,goal:project.goal},...(scope==='ejecutor'?{projectId:referenciaCanonica?(project.edt1Id??d.projectId):d.projectId,...referenciaCanonica?{spaceId:d.projectId}:{},generation:d.id}:{}),...manualAssignments?{assigned}:{}};

   });
  }
  throw new EdtError('SOLICITUD_INVALIDA');
 }
 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  try{
   demand(enabled,'NO_HABILITADO',404);demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   const auth=req.headers.authorization;demand(typeof auth==='string'&&/^Bearer [\w.-]{1,8192}$/.test(auth),'NO_AUTENTICADO',401);
   let claims;try{claims=await verifyToken(auth.slice(7),true);}catch{}
   demand(validText(claims?.uid,128),'NO_AUTENTICADO',401);
   demand(req.headers['content-type']==='application/json','TIPO_NO_PERMITIDO',415);
   const raw=bytesFrom(req.rawBody,4096);let p;
   try{p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new EdtError('SOLICITUD_INVALIDA');}
   return res.status(200).json(await run(claims.uid,p,claims));
  }catch(e){return res.status(e instanceof EdtError?e.status:503).json({error:e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO'});}
 };
}
