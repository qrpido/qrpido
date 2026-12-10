import { createHash } from 'node:crypto';
export const limits=Object.freeze({bytes:1_048_576,tickets:100,deps:4,criteria:30,writes:104,docBytes:450_000});
export const digest=b=>createHash('sha256').update(b).digest('hex');
export const HEX=/^[a-f0-9]{64}$/;
export const id=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(s)&&s!=='.'&&s!=='..'&&!/^__.*__$/.test(s);
export class EdtError extends Error {constructor(code, status=400){super(code);this.code=code;this.status=status;}}
export const demand=(p,code,status)=>{if(!p)throw new EdtError(code,status)};
export const validText=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.length<=n;
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const BYTES=new TextEncoder();
const fields=['id','title','goal','mission','criteria','deps'];
export function ticketManifest(t){
 return {id:t.id,title:t.title,goal:t.goal,mission:t.mission,criteria:t.criteria,deps:t.deps};
}
export function manifestHash(name,goal,tickets){
 const records=tickets.map(ticketManifest).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 return digest(BYTES.encode(JSON.stringify([name,goal,records])));
}
export function bytesFrom(x,max=limits.bytes){
 demand(x instanceof Uint8Array&&x.byteLength>0,'ARCHIVO_REQUERIDO');
 demand(x.byteLength<=max,'LIMITE_BYTES',413);
 return Buffer.from(x);
}
export function planFrom(source){
 const raw=bytesFrom(source);
 let text;
 try{text=new TextDecoder('utf-8',{fatal:true}).decode(raw)}catch{throw new EdtError('UTF8_INVALIDO')}
 let p;
 try{p=JSON.parse(text)}catch{throw new EdtError('JSON_INVALIDO')}
 demand(obj(p)&&p.protocol==='EDT/1'&&p.type==='plan','FORMATO_EDT_INVALIDO');
 demand(validText(p.name,300)&&validText(p.goal,24000),'PROYECTO_INVALIDO');
 demand(Array.isArray(p.tickets)&&p.tickets.length>=1,'TICKETS_INVALIDOS');
 demand(p.tickets.length<=limits.tickets&&p.tickets.length+4<=limits.writes,'LIMITE_ESCRITURAS',413);
 const by=new Map();
 for(const t of p.tickets){
  demand(obj(t)&&fields.every(k=>Object.hasOwn(t,k))&&id(t.id)&&validText(t.title,300)&&validText(t.goal,24000)&&validText(t.mission,300),'TICKET_INVALIDO');
  demand(!by.has(t.id),'TICKET_DUPLICADO');
  demand(Array.isArray(t.criteria)&&t.criteria.length>=1&&t.criteria.length<=limits.criteria&&t.criteria.every(x=>validText(x,4000)),'CRITERIOS_INVALIDOS');
  demand(Array.isArray(t.deps)&&t.deps.length<=limits.deps&&t.deps.every(id)&&new Set(t.deps).size===t.deps.length,'DEPENDENCIAS_INVALIDAS');
  const safe=ticketManifest(t);
  demand(BYTES.encode(JSON.stringify(safe)).byteLength<=limits.docBytes,'TICKET_EXCEDE_PRESUPUESTO',413);
  by.set(t.id,safe);
 }
 const seen=new Set(),stack=new Set();
 function visit(k){
  demand(!stack.has(k),'DEPENDENCIA_CIRCULAR'); if(seen.has(k))return;
  demand(by.has(k),'DEPENDENCIA_INEXISTENTE');stack.add(k);
  for(const d of by.get(k).deps)visit(d);
  stack.delete(k);seen.add(k);
 }
 for(const k of by.keys())visit(k);
 const tickets=[...by.values()];
 return {name:p.name,goal:p.goal,tickets,shaOriginal:digest(raw),manifestSha:manifestHash(p.name,p.goal,tickets)};
}
export function receiptKey(ambitoId,shaOriginal){
 demand(id(ambitoId)&&typeof shaOriginal==='string'&&HEX.test(shaOriginal),'IDENTIDAD_IMPORTACION_INVALIDA');
 return digest(JSON.stringify(['edt-import-v1',ambitoId,'EDT/1:plan',shaOriginal]));
}
