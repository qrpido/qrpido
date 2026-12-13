import {createHmac,timingSafeEqual} from 'node:crypto';
import {bytesFrom,demand,EdtError,validText} from './validate.mjs';

const PROTOCOL='EDT-BRIDGE/1';
const WINDOW_MS=5*60*1000;
const uuidRe=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const projectRe=/^[A-Za-z0-9_-]{4,128}$/;
const ticketRe=/^[A-Za-z0-9_-]{2,48}$/;
const hex64Re=/^[a-f0-9]{64}$/;
const STATES=new Set(['pendiente','en_curso','en_revision','bloqueado']);
const OPS=new Set(['leer_tablero','crear_ticket','mover_estado','registrar_entrega']);
const read=s=>s?.exists?s.data():null;

function verifyHmac(secret,ts,nonce,rawText,sigHex){
 const expected=createHmac('sha256',secret).update(`${ts}.${nonce}.${rawText}`).digest();
 const got=Buffer.from(sigHex,'hex');
 return got.length===expected.length&&timingSafeEqual(got,expected);
}

export function makePuenteOrden({db,secret,enabled=false,clock=Date.now}){
 const projects=db.collection('edt_espacios');
 const nonces=db.collection('edt_puente_nonces');

 async function readBoard(projectId){
  const pRef=projects.doc(projectId);
  const [pSnap,tSnap]=await Promise.all([pRef.get(),pRef.collection('tickets').limit(50).get()]);
  const p=read(pSnap);
  demand(p&&p.schema===1,'PROYECTO_NO_ENCONTRADO',404);
  const tickets=tSnap.docs.map(d=>{const x=d.data()||{};return {id:d.id,title:x.title||'',state:x.state||'pendiente',goal:x.goal||''};});
  return {project:{id:projectId,name:p.name||'',goal:p.goal||''},tickets};
 }

 async function execute(p,now){
  const keys=Object.keys(p||{}).sort().join(',');
  demand(keys==='op,orderId,payload,projectId'||keys==='op,orderId,projectId','SOLICITUD_INVALIDA');
  demand(typeof p.orderId==='string'&&uuidRe.test(p.orderId),'ORDER_ID_INVALIDO');
  demand(typeof p.projectId==='string'&&projectRe.test(p.projectId),'PROJECT_ID_INVALIDO');
  demand(typeof p.op==='string'&&OPS.has(p.op),'OPERACION_NO_PERMITIDA');

  const pRef=projects.doc(p.projectId);
  const pDoc=read(await pRef.get());
  demand(pDoc&&pDoc.schema===1,'PROYECTO_NO_ENCONTRADO',404);

  let result={};
  const pay=p.payload&&typeof p.payload==='object'&&!Array.isArray(p.payload)?p.payload:{};

  if(p.op==='leer_tablero'){
   result={ok:true};
  }else if(p.op==='crear_ticket'){
   demand(validText(pay.title,140),'TITULO_INVALIDO');
   const state=pay.state??'pendiente';
   demand(typeof state==='string'&&STATES.has(state),'ESTADO_INVALIDO');
   const goal=typeof pay.goal==='string'?pay.goal.trim().slice(0,1000):'';
   const id=typeof pay.id==='string'&&ticketRe.test(pay.id)?pay.id:`TK-${String(now).slice(-6)}`;
   const tRef=pRef.collection('tickets').doc(id);
   await db.runTransaction(async tx=>{
    demand(!read(await tx.get(tRef)),'TICKET_YA_EXISTE',409);
    tx.create(tRef,{id,title:pay.title.trim(),goal,state,createdAt:now,updatedAt:now,source:'puente-drive'});
   });
   result={ticketId:id,state};
  }else if(p.op==='mover_estado'){
   demand(typeof pay.ticketId==='string'&&ticketRe.test(pay.ticketId),'TICKET_ID_INVALIDO');
   demand(typeof pay.state==='string'&&STATES.has(pay.state),'ESTADO_INVALIDO');
   const tRef=pRef.collection('tickets').doc(pay.ticketId);
   await db.runTransaction(async tx=>{
    demand(read(await tx.get(tRef)),'TICKET_NO_ENCONTRADO',404);
    tx.update(tRef,{state:pay.state,updatedAt:now});
   });
   result={ticketId:pay.ticketId,state:pay.state};
  }else if(p.op==='registrar_entrega'){
   demand(typeof pay.ticketId==='string'&&ticketRe.test(pay.ticketId),'TICKET_ID_INVALIDO');
   demand(validText(pay.notes,4000),'NOTAS_INVALIDAS');
   const proof=typeof pay.proof==='string'?pay.proof.trim().slice(0,1000):'';
   const tRef=pRef.collection('tickets').doc(pay.ticketId);
   await db.runTransaction(async tx=>{
    demand(read(await tx.get(tRef)),'TICKET_NO_ENCONTRADO',404);
    tx.update(tRef,{state:'en_revision',updatedAt:now,lastDelivery:{notes:pay.notes.trim(),proof,at:now,via:'puente-drive'}});
   });
   result={ticketId:pay.ticketId,state:'en_revision'};
  }

  const board=await readBoard(p.projectId);
  return {protocol:PROTOCOL,orderId:p.orderId,ok:true,status:200,appliedAt:now,result,board};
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
   const ts=Number(tsRaw);
   const now=clock();

   demand(Number.isFinite(ts)&&Math.abs(now-ts)<=WINDOW_MS,'VENTANA_EXPIRADA',401);
   demand(uuidRe.test(nonce),'NONCE_INVALIDO',401);
   demand(hex64Re.test(sig),'FIRMA_INVALIDA',401);

   const raw=bytesFrom(req.rawBody,32768);
   const rawText=new TextDecoder('utf-8',{fatal:true}).decode(raw);
   demand(verifyHmac(secret,tsRaw,nonce,rawText,sig),'FIRMA_INVALIDA',401);

   let p;
   try{p=JSON.parse(rawText);}catch{throw new EdtError('SOLICITUD_INVALIDA');}
   demand(p?.protocol===PROTOCOL,'PROTOCOLO_INVALIDO');
   const {protocol,...rest}=p;

   // Anti-replay atómico
   const nRef=nonces.doc(nonce);
   await db.runTransaction(async tx=>{
    demand(!read(await tx.get(nRef)),'NONCE_REUTILIZADO',409);
    tx.create(nRef,{usedAt:now,orderId:rest.orderId||''});
   });

   return res.status(200).json(await execute(rest,now));
  }catch(e){
   if(!(e instanceof EdtError))console.error('EDT_PUENTE_503',e);
   const status=e instanceof EdtError?e.status:503;
   const code=e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO';
   return res.status(status).json({ok:false,error:code});
  }
 };
}
