import {demand,id as idSeguro} from './validate.mjs';
export const edt1Uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const states=['pendiente','activo','revision','bloqueado','aprobado'];
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const ok=x=>demand(x,'RESPALDO_LEGADO_INVALIDO');
const campo=(x,l,min=0)=>{ok(typeof x==='string'&&x.length<=l&&x.trim().length>=min);return x;};
const lista=(x,l)=>{ok(Array.isArray(x)&&x.length<=l);return x;};
const numero=x=>{ok(Number.isSafeInteger(x)&&x>=0);return x;};
const fecha=x=>{ok(typeof x==='string'&&x.length<=35&&Number.isFinite(Date.parse(x)));return x;};
function ticket(x){
 ok(exact(x,['id','title','goal','mission','state','notes','proof','checks','rev','criteria','deps'])&&idSeguro(x.id)&&states.includes(x.state));
 const criteria=lista(x.criteria,30).map(v=>campo(v,4000,1));
 const deps=lista(x.deps,30).map(v=>{ok(idSeguro(v));return v;});
 const checks=lista(x.checks,30).map(v=>{ok(typeof v==='boolean');return v;});
 ok(criteria.length>0&&checks.length<=criteria.length&&deps.length===new Set(deps).size);
 return {id:x.id,title:campo(x.title,300,1),goal:campo(x.goal,24000,1),mission:campo(x.mission,300,1),
  notes:campo(x.notes,48000),proof:campo(x.proof,48000),state:x.state,checks,rev:numero(x.rev),criteria,deps};
}
// El historial previo es evidencia local, no fuente de permisos ni aprobaciones autenticadas.
export function normalizarLegado(b){
 ok(exact(b,['protocol','type','project'])&&b.protocol==='EDT/1'&&b.type==='backup');
 const p=b.project;
 ok(exact(p,['id','name','goal','tickets','log'])&&typeof p.id==='string'&&edt1Uuid.test(p.id));
 const orig=lista(p.tickets,160).map(ticket), by=new Map(orig.map(t=>[t.id,t]));
 ok(by.size===orig.length);
 const visitados=new Set(),pila=new Set();
 function comprobar(t){
  ok(t&&!pila.has(t.id));if(visitados.has(t.id))return;
  pila.add(t.id);
  for(const d of t.deps) comprobar(by.get(d));
  pila.delete(t.id);visitados.add(t.id);
 }
 orig.forEach(comprobar);
 const events=lista(p.log,280).map(e=>{
  const tiene=obj(e)&&Object.hasOwn(e,'detail');
  ok(exact(e,tiene?['at','id','event','detail']:['at','id','event'])&&(e.id==='—'||idSeguro(e.id)));
  const detail=tiene&&e.detail!==null?ticket(e.detail):null;
  ok(!detail||detail.id===e.id);
  return {event:campo(e.event,200,1),ticket:e.id,at:fecha(e.at),detail,legacy:true};
 });
 const tickets=orig.map(t=>{
  if(t.state==='pendiente'||t.state==='bloqueado')return t;
  return {...t,state:t.state==='aprobado'?'revision':t.state==='activo'?'pendiente':'revision',
   checks:[],legacyState:{state:t.state,checks:t.checks}};
 });
 return {root:{localId:p.id.toLowerCase(),name:campo(p.name,300,1),goal:campo(p.goal,24000,1)},tickets,events};
}
