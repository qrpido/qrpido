const fases=new Set(['preparar','ejecutar','verificar','publicar']);
const saltables=new Set(['RESERVA_OCUPADA','RECURSO_OCUPADO','REVISION_CAMBIO','DEPENDENCIA_PENDIENTE']);
/** acciones y recursos proceden del plan autorizado, nunca de un request público. */
export function proyectarCola({tickets,acciones,actorId,ahora,pausados=[],reservas=[]}){
 const porId=new Map(tickets.map(t=>[t.id,t])), pendientes=[], lista=[];
 const vigentes=reservas.filter(r=>Number.isFinite(r.hasta)&&r.hasta>ahora);
 for(const a of acciones){
  const t=porId.get(a.ticketId);
  if(!t||!fases.has(a.fase)||a.estado==='confirmado'||t.state==='aprobado')continue;
  const aislada=a.aislada===true&&(a.fase==='preparar'||a.fase==='verificar');
  let motivo;
  if(pausados.includes(a.ticketId)||pausados.includes(a.frente))motivo='PAUSADO';
  else if(a.autorizada!==true||a.estado==='espera_aprobacion')motivo='AUTORIZACION_PENDIENTE';
  else if(a.estado!=='lista'||(!aislada&&(t.state==='bloqueado'||t.state==='revision')))motivo='PASO_NO_LISTO';
  else if(!aislada&&(!Array.isArray(t.deps)||t.deps.some(d=>porId.get(d)?.state!=='aprobado')))motivo='DEPENDENCIA_PENDIENTE';
  else if(vigentes.some(r=>r.actorId!==actorId&&(r.ticketId===a.ticketId||(Array.isArray(a.recursos)&&Array.isArray(r.recursos)&&a.recursos.some(x=>r.recursos.includes(x))))))motivo='RESERVA_AJENA';
  if(motivo)pendientes.push({ticketId:a.ticketId,fase:a.fase,motivo});else lista.push(a);
 }
 return {lista,pendientes};
}
export async function reclamarSiguiente({lista},intentar){
 const descartadas=[];
 for(const a of lista){
  if(a.fase!=='ejecutar'||a.aislada===true)continue;
  let r;try{r=await intentar(a);}catch{return {accion:null,incierta:a,descartadas};}
  if((r?.status==='aplicada'||r?.status==='reabierta')&&r.op==='reclamar'&&typeof r.receiptId==='string'&&r.receiptId&&r.ticket?.id===a.ticketId&&r.ticket.state==='activo')return {accion:a,recibo:r,descartadas};
  if(saltables.has(r?.error)){descartadas.push({ticketId:a.ticketId,error:r.error});continue;}
  return {accion:null,incierta:a,descartadas};
 }
 return {accion:null,descartadas};
}
