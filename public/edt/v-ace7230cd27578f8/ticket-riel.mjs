const EST={pendiente:['Pendiente','○'],activo:['En curso','◷'],revision:['Por revisar','◈'],aprobado:['Aprobada','✓'],bloqueado:['Bloqueada','!']};
const ENTREGA={aprobada:'Entrega aprobada',recibida:'Entrega recibida',en_revision_sin_acuse:'En revisión · sin acuse verificado',pendiente_de_entrega:'Pendiente de entrega'};
const arr=x=>Array.isArray(x)?x:[];
const str=x=>typeof x==='string'?x.trim():'';
const el=(tag,value,clase)=>{const e=document.createElement(tag);e.textContent=str(value);if(clase)e.className=clase;return e;};
const btn=(value,fn,clase)=>{const e=el('button',value,clase);e.type='button';e.onclick=fn;return e;};
export function siguienteTicket(tickets){
 const lista=arr(tickets), indice=new Map(lista.map(t=>[t.id,t]));
 return lista.find(t=>t.state==='pendiente'&&!t.asignado&&Array.isArray(t.deps)&&t.deps.every(id=>indice.get(id)?.state==='aprobado'));
}
export function montarRiel({riel,detalle,actividad,progreso},proyecto,registro){
 const lista=arr(proyecto.tickets), eventos=arr(proyecto.events), id=proyecto.project.id;
 const saved=registro.get(id)??{ticket:null,cara:0,x:0};registro.set(id,saved);
 let actual=lista.find(t=>t.id===saved.ticket), panel,tabs,cabecera;
 if(!actual){saved.ticket=null;saved.cara=0;}
 const fichas=new Map(), sig=proyecto.truncated?undefined:siguienteTicket(lista);
 function seleccionar(t){
  actual=t;saved.ticket=t.id;saved.cara=0;
  for(const [id,b] of fichas)b.setAttribute('aria-pressed',String(id===t.id));
  dibujar();
 }
 function par(titulo,valor){panel.append(el('h3',titulo),el('p',valor,'prose'));}
 function items(titulo,lista){
  if(!lista.length)return false;
  const ul=el('ul','');for(const e of lista)ul.append(el('li',e));panel.append(el('h3',titulo),ul);return true;
 }
 function dibujar(){
  detalle.hidden=!actual;if(!actual)return;
  if(!panel){
   cabecera=el('h2','');const n=el('nav','','ticket-caras');n.setAttribute('aria-label','Detalle del ticket');
   tabs=['Objetivo','Elementos','Bitácora'].map((label,i)=>btn(label,()=>{saved.cara=i;dibujar();},'secondary'));
   n.append(...tabs);panel=el('div','');detalle.replaceChildren(cabecera,n,panel);
  }
  cabecera.textContent=actual.title||actual.id;
  const cara=saved.cara;tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===cara)));panel.replaceChildren();
  if(cara===0){
   if(Object.hasOwn(ENTREGA,actual.deliveryState))par('Entrega',ENTREGA[actual.deliveryState]);
   par('Meta',str(actual.goal)||'Aún no hay una meta para este ticket.');
   let paso='Todavía no hay un siguiente paso registrado.';
   if(actual.state==='bloqueado')paso=sig?'Revisa el bloqueo en Bitácora o continúa con '+(sig.title||sig.id)+'.':'Revisa el bloqueo en Bitácora.';
   if(actual.state==='revision')paso='Revisa la entrega en Bitácora antes de decidir.';
   if(actual.state==='pendiente'&&sig?.id===actual.id)paso='Esta tarea puede empezar: no tiene requisitos pendientes.';
   if(actual.state==='pendiente'&&arr(actual.deps).some(id=>lista.find(t=>t.id===id)?.state!=='aprobado'))paso='Revisa los requisitos pendientes o no verificados.';
   if(actual.state==='aprobado')paso='No quedan acciones para este ticket aprobado.';
   par('Próximo paso',str(actual.nextStep)||paso);
   if(!items('Criterios de cierre',arr(actual.criteria).map(str).filter(Boolean)))par('Criterios de cierre','Sin criterios registrados.');
   if(actual.state==='bloqueado'&&sig)panel.append(btn('Abrir siguiente disponible',()=>{seleccionar(sig);fichas.get(sig.id)?.focus();},'secondary'));
  }else if(cara===1){
   let alguno=false;
   for(const [titulo,key] of [['Archivos','files'],['Piezas','pieces'],['Cambios','changes'],['Recibos','receipts']]){
    if(items(titulo,arr(actual[key]).map(e=>str(e)||str(e?.title)||str(e?.name)).filter(Boolean)))alguno=true;
   }
   if(!alguno)panel.append(el('p','No hay elementos registrados para este ticket.'));
  }else{
   for(const [titulo,key] of [['Comentarios y notas','notes'],['Ajustes solicitados','reviewFeedback'],['Evidencia','proof']])if(str(actual[key]))par(titulo,actual[key]);
   for(const e of eventos.filter(e=>e.ticket===actual.id||e.ticketId===actual.id)){
    const registro=[e.actorLabel,e.at,e.event,e.detail].map(str).filter(Boolean);
    if(registro.length)panel.append(el('p',registro.join(' · '),'prose'));
   }
   if(!panel.childElementCount)panel.append(el('p','No hay bitácora verificada para este ticket.'));
  }
 }
 riel.replaceChildren();
 if(!lista.length)riel.append(el('p','No hay tareas en este proyecto.','notice'));
 for(const t of lista){
  const [estado,icono]=EST[t.state]??['Estado sin confirmar','?'];
  const resp=t.asignado?(str(t.responsable)||'Asignada · responsable no informado'):'';
  const b=btn('',()=>seleccionar(t),'secondary ticket-ficha');b.setAttribute('aria-pressed',String(t.id===saved.ticket));
  b.setAttribute('aria-label',[t.title||t.id,estado,resp].filter(Boolean).join(' · '));
  const pict=el('span',icono);pict.setAttribute('aria-hidden','true');
  const pill=el('span',estado,'pill');pill.dataset.state=t.state;
  const arriba=el('span','','ticket-ficha-meta');arriba.append(pict,pill);
  b.append(arriba,el('span',t.title||t.id,'ticket-ficha-titulo'));
  if(resp)b.append(el('span',resp,'ticket-ficha-resp'));
  fichas.set(t.id,b);riel.append(b);
 }
 progreso.textContent=lista.filter(t=>t.state==='aprobado').length+' de '+lista.length+' tareas aprobadas'+(proyecto.truncated?' (vista parcial)':'');
 const ult=eventos.find(e=>str(e.event));
 actividad.textContent=ult?'Último registro del proyecto: '+[str(ult.at),str(ult.event)].filter(Boolean).join(' · '):'No hay actividad verificada del proyecto.';
 dibujar();
 riel.onscroll=()=>{if(riel.getClientRects().length)saved.x=riel.scrollLeft;};
 return ()=>{if(riel.getClientRects().length)riel.scrollTo({left:saved.x,behavior:'instant'});};
}
