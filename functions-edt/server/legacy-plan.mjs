const id=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(s)&&!['.','..'].includes(s)&&!/^__.*__$/.test(s);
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
