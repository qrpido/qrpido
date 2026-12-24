import { normalizeTicketType } from './tipos-ticket.mjs';
const text=(x,max)=>typeof x==='string'&&x.trim()?x.trim().slice(0,max):undefined;
const hash64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const fecha=x=>typeof x==='string'&&x.length<=40&&Number.isFinite(Date.parse(x))?x:undefined;
const tipos=Object.freeze({reclamar:'Reserva tomada',liberar:'Reserva liberada',asignar:'Tarea asignada',entregar:'Entrega recibida',aprobar:'Entrega aprobada',pedirAjustes:'Ajustes solicitados'});
function elementos(e){return Array.isArray(e)?e.slice(0,12).map(x=>text(typeof x==='string'?x:x?.title??x?.name,160)).filter(Boolean):[];}
// La llamada se hace solo dentro de la transacción que confirmó identidad y propiedad.
export function proyectarRiel(tickets,events,ownerUid,projectVersions=null){
 const seen=new Set(tickets.map(t=>t.id));
 const vigente=new Map(tickets.map(t=>[t.id,t.execRev]));
 const entregasVigentes=new Set();
 const receipts=new Map(),receiptsSeen=new Set(),receiptTotal=100,compHist={};
 const salida=events.map(({docId,event:e})=>{
  const ticketId=seen.has(e.ticket)?e.ticket:undefined;
  const actorLabel=e.legacy===true?'Importación local':e.actorUid===ownerUid?'Propietario':typeof e.actorUid==='string'?'Ejecutor autorizado':undefined;
  const code=typeof e.event==='string'&&Object.hasOwn(tipos,e.event)?e.event:null;
  const event=code?tipos[code]:text(e.event,8000)??'Actividad';
  const detail=ticketId&&e.legacy!==true&&code==='pedirAjustes'?text(e.detail?.notes,400):undefined;
  const delivered=!!(ticketId&&e.legacy!==true&&code==='entregar'&&hash64(docId)&&e.detail?.receiptId===docId);
  if(delivered&&Number.isSafeInteger(e.detail.execRev)&&e.detail.execRev===vigente.get(ticketId))entregasVigentes.add(ticketId);
  if(delivered&&!receiptsSeen.has(docId)&&receiptsSeen.size<receiptTotal&&(receipts.get(ticketId)?.length??0)<8){
   receiptsSeen.add(docId);receipts.set(ticketId,[...(receipts.get(ticketId)??[]),{title:'Recibo de entrega '+docId}]);
  }
  if(ticketId&&Array.isArray(e.detail?.delivery?.changes)){for(const c of e.detail.delivery.changes){if(!c?.componentId)continue;(compHist[c.componentId]??=[]).push({ticketId,version:e.detail.delivery.version,previewId:e.detail.delivery.previewId,action:c.action,route:c.route,selector:c.selector,summary:c.summary,actorLabel,at:fecha(e.at)});}}return {event,...fecha(e.at)?{at:e.at}:{},...ticketId?{ticketId}:{},...ticketId&&actorLabel?{actorLabel}:{},...detail?{detail}:{}};
 });
 return {tickets:tickets.map(t=>({
  id:t.id,title:t.title,goal:t.goal??'',criteria:t.criteria??[],deps:t.deps??[],state:t.state,
  mission:text(t.mission,160)??'General',
  ...t.ticketType&&t.ticketType!=='general'?{ticketType:normalizeTicketType(t.ticketType)}:{},
  ...t.meta&&typeof t.meta==='object'&&!Array.isArray(t.meta)&&Object.keys(t.meta).length?{meta:t.meta}:{},
  ...Array.isArray(t.evidences)&&t.evidences.length?{evidences:t.evidences.slice(0,8)}:{},
  ...t.handoff?{handoff:t.handoff}:{},
  ...Array.isArray(t.analysis)&&t.analysis.length?{analysis:t.analysis.slice(-6)}:{},
  ...Array.isArray(t.refs)&&t.refs.length?{refs:t.refs.filter(x=>typeof x==='string').slice(0,20)}:{},
  ...Array.isArray(t.visualLinks)&&t.visualLinks.length?{visualLinks:t.visualLinks.slice(0,30)}:{} ,
  lienzoEligible:t.origin?.kind==='visor'&&t.origin?.accredited===true,
  proof:t.proof??'',notes:t.notes??'',revision:t.rev,asignado:!!t.assigned||(Array.isArray(t.assignees)&&t.assignees.length>0),
  ...Array.isArray(t.assignees)&&t.assignees.length?{assignees:t.assignees.slice(0,12)}:{},
  ...t.assigned?{responsable:typeof t.assigned.uid==='string'?'Ejecutor asignado':'Responsable no informado'}:(Array.isArray(t.assignees)&&t.assignees.length?{responsable:t.assignees.map(a=>a?.label||a?.id).filter(Boolean).join(', ')}:{}),
  ...Number.isSafeInteger(t.execRev)?{execRev:t.execRev}:{},
  ...text(t.reviewFeedback,800)?{reviewFeedback:text(t.reviewFeedback,800)}:{},
  files:elementos(t.files),pieces:elementos(t.pieces),changes:elementos(t.changes),receipts:receipts.get(t.id)??[],
  deliveryState:t.state==='aprobado'?'aprobada':t.state==='revision'?(entregasVigentes.has(t.id)?'recibida':'en_revision_sin_acuse'):t.assigned?'pendiente_de_entrega':null,...t.lastDelivery?{lastDelivery:t.lastDelivery}:{}})),events:salida,componentHistory:compHist,...projectVersions?{versions:projectVersions}:{}};
}
