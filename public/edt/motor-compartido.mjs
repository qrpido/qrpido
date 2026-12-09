import {runTransaction,Timestamp,onSnapshot} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {referenciaEdt} from './adaptador.mjs';
import {shaEdt} from './migrar.mjs';
const fail=(ok,m)=>{if(!ok)throw Error(m)};
const acciones=['claim','submit','nota','cambiar','aprobar'];
const serial=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const uidOk=x=>typeof x==='string'&&/^[\w.-]{1,64}$/.test(x);
export function solicitudEdt(kind,space,ticket,args={},opId=crypto.randomUUID()){
 fail(acciones.includes(kind)&&[space,ticket,opId].every(uidOk),'OPERACION_INVALIDA');
 return {kind,space,ticket,opId,args:structuredClone(args)};
}
export async function aplicarOperacionEdt(db,uid,q){
 q=solicitudEdt(q.kind,q.space,q.ticket,q.args,q.opId);
 const {space,ticket,opId,args}=q;
 const firma=await shaEdt(serial(q));
 const t=referenciaEdt(db,space,'tickets',ticket),o=referenciaEdt(db,space,'operaciones',opId),e=referenciaEdt(db,space,'eventos',opId);
 const p=referenciaEdt(db,space);
 return runTransaction(db,async tx=>{
  const [receipt,root,ticketSnap]=await Promise.all([tx.get(o),tx.get(p),tx.get(t)]);
  if(receipt.exists()){
   const d=receipt.data();fail(d.actorUid===uid&&d.fingerprint===firma,'OPERACION_ID_YA_USADO');
   return {estado:d.kind==='historico'?'historico':'confirmado',duplicado:true,revision:d.revision};
  }
  fail(root.exists()&&ticketSnap.exists()&&root.data().migration?.status!=='preparando','TICKET_NO_DISPONIBLE');
  const b=ticketSnap.data(),owner=root.data().ownerUid===uid,epoch=b.execRev??0,now=Date.now();
  let kind=q.kind,detail={},patch=null;
  if(kind==='claim'){
   fail(b.state==='pendiente'||b.state==='activo'&&(!b.lease||b.lease.until.toMillis()<=now),'RESERVA_OCUPADA');
   fail(b.deps.length<=4,'DEPENDENCIAS_EXCEDEN_LIMITE');
   const ds=await Promise.all(b.deps.map(id=>tx.get(referenciaEdt(db,space,'tickets',id))));
   fail(ds.every(x=>x.data()?.state==='aprobado'),'DEPENDENCIA_PENDIENTE');
   patch={state:'activo',execRev:epoch+1,lease:{uid,until:Timestamp.fromMillis(now+5*60*1000)}};
  }else if(kind==='submit'){
   fail(Number.isSafeInteger(args.execRev)&&typeof args.notes==='string'&&args.notes.length<=10000&&typeof args.proof==='string'&&args.proof.trim()&&args.proof.length<=10000,'RESULTADO_INVALIDO');
   detail={execRev:args.execRev,notes:args.notes,proof:args.proof};
   if(b.state!=='activo'||epoch!==args.execRev||b.lease?.uid!==uid||b.lease?.until?.toMillis()<=now)kind='historico';
   else patch={state:'revision',lease:null};
  }else{
   fail(owner&&args.rev===b.rev,'REVISION_OBSOLETA_O_NO_AUTORIZADO');
   if(kind==='nota'){
    fail(typeof args.notes==='string'&&args.notes.length<=48000,'NOTA_INVALIDA');
    patch={notes:args.notes};
   }else if(kind==='cambiar'){
    fail(typeof args.goal==='string'&&args.goal.trim()&&args.goal.length<=24000&&b.state!=='aprobado','OBJETIVO_INVALIDO');
    patch={goal:args.goal,state:'pendiente',execRev:epoch+1,lease:null};
   }else{
    fail(b.state==='revision'&&Array.isArray(args.checks)&&b.criteria.every((_,i)=>args.checks[i]===true)&&typeof args.proof==='string'&&args.proof.trim()&&args.proof.length<=48000,'REVISION_INCOMPLETA');
    patch={state:'aprobado',proof:args.proof,checks:args.checks};
   }
  }
  const revision=b.rev+(patch?1:0),at=new Date(now).toISOString();
  if(patch)tx.update(t,{...patch,rev:revision,by:uid,opId});
  tx.set(o,{actorUid:uid,ticket,kind,at,fingerprint:firma,revision});
  tx.set(e,{actorUid:uid,ticket,event:kind,at,opId,detail});
  return {estado:kind==='historico'?'historico':'confirmado',duplicado:false,revision};
 });
}
export function suscribirEspacioEdt(db,id,listener,error){
 let stops=[];for(const k of ['tickets','eventos'])stops.push(onSnapshot(referenciaEdt(db,id,k),{includeMetadataChanges:true},s=>listener(k,s.docs.map(d=>({docId:d.id,...d.data()})),!s.metadata.fromCache&&!s.metadata.hasPendingWrites),error));return()=>stops.forEach(f=>f());
}
export function colaEdt(storage,uid,space,{online=()=>typeof navigator==='undefined'||navigator.onLine!==false}={}){
 fail(uidOk(uid)&&uidOk(space),'COLA_SIN_AMBITO');
 const k='edt.studio.queue.v1.'+uid+'.'+space;
 const load=()=>JSON.parse(storage.getItem(k)||'[]');
 const mutate=f=>{const x=load(),y=f(x);storage.setItem(k,JSON.stringify(y));return y;};
 return {
  pendientes:load,
  anexar:q=>{fail(q.space===space,'ESPACIO_NO_COINCIDE');mutate(x=>x.some(t=>t.q.opId===q.opId)?x:[...x,{q:structuredClone(q),estado:'pendiente_local'}]);},
  async sincronizar(enviar){const r=[];if(!online())return r;for(const x of load().filter(y=>y.estado==='pendiente_local')){
   try{const y=await enviar(x.q);mutate(q=>q.map(w=>w.q.opId!==x.q.opId?w:{...w,estado:y.estado,recibo:y}));r.push(y);}catch(e){if(['unavailable','deadline-exceeded','cancelled'].includes(e.code))break;mutate(q=>q.map(w=>w.q.opId!==x.q.opId?w:{...w,estado:'requiere_revision',motivo:e.code||e.message}));}
  }return r;}
 };
}
