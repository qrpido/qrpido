import {getDocsFromServer,runTransaction} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import {referenciaEdt,abrirEspacioEdt} from './adaptador.mjs';
const id=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(s);
const validStates=['pendiente','activo','revision','bloqueado','aprobado'];
const campos=['id','title','goal','mission','state','rev','criteria','deps','checks','notes','proof'];
const compact=t=>Object.fromEntries(campos.map(k=>[k,t[k]]));
export const shaEdt=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(x=>x.toString(16).padStart(2,'0')).join('');
const ensure=(ok,why)=>{if(!ok)throw Error(why)};
const verTexto=(s,max)=>typeof s==='string'&&s.trim()&&s.length<=max;
const serial=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
export async function previsualizarMigracionEdt(raw,projectId){
 let s;try{s=JSON.parse(raw)}catch{throw Error('COPIA_LOCAL_INVALIDA')}
 const ps=Array.isArray(s?.data)?s.data:[];const found=ps.filter(x=>x.id===projectId);
 ensure(found.length===1&&id(projectId),'PROYECTO_LOCAL_INVALIDO');
 const p=found[0];ensure(verTexto(p.name,300)&&verTexto(p.goal,24000),'PROYECTO_LOCAL_INVALIDO');
 ensure(Array.isArray(p.tickets)&&Array.isArray(p.log)&&p.tickets.length+p.log.length<=180,'COPIA_EXCEDE_LOTE_SEGURO');
 const t=p.tickets.map(compact), by=new Map(t.map(x=>[x.id,x]));
 ensure(by.size===t.length,'TICKET_DUPLICADO');
 for(const x of t){
  ensure(id(x.id)&&verTexto(x.title,300)&&verTexto(x.goal,24000)&&verTexto(x.mission,300)&& Number.isSafeInteger(x.rev)&&x.rev>=0&&
    validStates.includes(x.state)&&Array.isArray(x.criteria)&&x.criteria.length>0&&x.criteria.length<=30&&x.criteria.every(y=>verTexto(y,4000))&&
    Array.isArray(x.deps)&&x.deps.length<=30&&x.deps.every(y=>by.has(y))&&Array.isArray(x.checks)&&x.checks.length<=30&&x.checks.every(y=>typeof y==='boolean')&&
    [x.notes,x.proof].every(y=>typeof y==='string'&&y.length<=48000),'TICKET_LOCAL_INVALIDO');
  if(x.state==='aprobado')ensure(x.proof.trim()&&x.criteria.every((_,i)=>x.checks[i]===true)&&p.log.some(e=>e?.id===x.id&&e.detail?.state==='aprobado'&&e.detail?.rev===x.rev&&e.detail?.proof===x.proof),'APROBACION_NO_TRAZABLE');
  if(['activo','revision','aprobado'].includes(x.state))ensure(x.deps.every(y=>by.get(y).state==='aprobado'),'DEPENDENCIA_NO_APROBADA');
 }
 const seen=new Set();function visit(k,stack){ensure(!stack.has(k),'DEPENDENCIA_CIRCULAR');if(seen.has(k))return;const n=new Set(stack).add(k);by.get(k).deps.forEach(d=>visit(d,n));seen.add(k)}t.forEach(x=>visit(x.id,new Set()));
 ensure(p.log.every(e=>e&&typeof e.at==='string'&&Number.isFinite(Date.parse(e.at))&&typeof e.id==='string'&&verTexto(e.event,2000)),'EVENTO_LOCAL_INVALIDO');
 let logs=p.log.map(e=>({at:e.at,id:e.id,event:e.event,...(e.detail?{detail:e.detail}:{})}));
 const porMigrar={id:projectId,name:p.name,goal:p.goal,tickets:t,log:logs};
 const firma=await shaEdt(serial(porMigrar));return {project:porMigrar,firma,sourceRevision:s.rev??null};
}
export async function migrarEdt(db,{uid,raw,projectId,confirmarFirma,reservarEnServidor,simularAntesDeAnexar=false}){
 const m=await previsualizarMigracionEdt(raw,projectId);
 ensure(m.firma===confirmarFirma,'CONFIRMACION_EXPLICITA_REQUERIDA');
 const p=m.project,root=referenciaEdt(db,p.id);
 let prev;
 try{prev=await abrirEspacioEdt(db,p.id)}catch(e){
  if(!['permission-denied','EDT_NO_EXISTE'].includes(e.code||e.message))throw e;
  // Neither error proves nonexistence. No client write on ambiguity.
  ensure(typeof reservarEnServidor==='function','RESERVA_AUTENTICADA_NO_CONFIGURADA');
  await reservarEnServidor({raw,projectId,confirmarFirma});
 }
 const read=prev||await abrirEspacioEdt(db,p.id);
 ensure(read.ownerUid===uid&&read.migration?.firma===m.firma,'PROPIETARIO_O_COPIA_NO_COINCIDEN');
 if(simularAntesDeAnexar)throw Error('INTERRUPCION_QA');
 try{return await runTransaction(db,async tx=>{
  const cur=(await tx.get(root)).data();
  ensure(cur?.ownerUid===uid&&cur.migration?.firma===m.firma,'PROPIETARIO_O_COPIA_NO_COINCIDEN');
  if(cur.migration?.status==='completada')return {duplicado:true,id:p.id,firma:m.firma};
  ensure(cur.migration?.status==='preparando'&&cur.revision===0,'MIGRACION_CON_CONFLICTO');
  p.tickets.forEach(x=>tx.set(referenciaEdt(db,p.id,'tickets',x.id),x));
  p.log.forEach((x,i)=>tx.set(referenciaEdt(db,p.id,'eventos','legacy-'+String(i).padStart(5,'0')),{actorUid:uid,ticket:x.id,event:x.event,at:x.at,legacy:true,...(x.detail?{detail:x.detail}:{})}));
  tx.update(root,{revision:1,migration:{...cur.migration,status:'completada',tickets:p.tickets.length,eventos:p.log.length}});
  return {duplicado:false,id:p.id,firma:m.firma};
 });}catch(e){
  // Una escritura competidora puede verse como permission-denied por reglas,
  // antes de que el SDK reintente la transacción. Solo confirma por relectura propia.
  if(e?.code!=='permission-denied')throw e;
  const winner=await abrirEspacioEdt(db,p.id);
  ensure(winner.ownerUid===uid&&winner.migration?.firma===m.firma,'PROPIETARIO_O_COPIA_NO_COINCIDEN');
  if(winner.migration?.status==='completada')return {duplicado:true,id:p.id,firma:m.firma};
  throw Error('MIGRACION_NO_CONFIRMADA');
 }
}
export async function reabrirMigradoEdt(db,spaceId){
 const root=await abrirEspacioEdt(db,spaceId);ensure(root.migration?.status!=='preparando','MIGRACION_PENDIENTE');
 const fetch=async k=>(await getDocsFromServer(referenciaEdt(db,spaceId,k))).docs.map(d=>({docId:d.id,...d.data()}));
 const [tickets,events]=await Promise.all([fetch('tickets'),fetch('eventos')]);
 return {root,tickets,events:events.sort((a,b)=>a.at.localeCompare(b.at)||a.docId.localeCompare(b.docId))};
}
// Operación local deliberadamente reversible: un registro independiente, nunca reemplaza la biblioteca.
export function marcarMigracionLocalEdt(storage,uid,id,m){
 if(!m)return storage.removeItem('edt.studio.migration.v1.'+uid+'.'+id);
 storage.setItem('edt.studio.migration.v1.'+uid+'.'+id,JSON.stringify(m));
}
