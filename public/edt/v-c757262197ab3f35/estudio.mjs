const estados=Object.freeze({pendiente:'Pendiente',activo:'En curso',revision:'Por revisar',aprobado:'Aprobada',bloqueado:'Bloqueada'});
const tieneProyecto=new Set(['tareas','revision','historial']);
function nodo(tag,texto){const item=document.createElement(tag);item.textContent=typeof texto==='string'?texto:'';return item;}
export function montarEstudio({host,plantilla,proyectos,abrir,crear,salir,actualizar,agente}){
 host.replaceChildren(plantilla.content.cloneNode(true));
 const $=s=>host.querySelector('#'+s), root=$('app'), campo=$('idea-form');
 const list=new Map(proyectos.map(x=>[x.id,x]));
 let vista='inicio',p=null,a=0,stopped=false,borrador=null,guardando=false;
 const agenteUI=agente?montarAgentes({doc:document,root:$('agente-operaciones'),controller:()=>stopped?null:{agentEnabled:true,agentLink:b=>agente('agentLink',b),agentRun:b=>agente('agentRun',b)}}):null;
 if(agenteUI){$('agente-sin-servicio').hidden=true;agenteUI.listadoSinProyecto();}
 const estado=s=>{$('status').textContent=s;};
 function mostrar(s){
  if(tieneProyecto.has(s)&&!p)s='inicio';
  vista=s;root.dataset.view=s;
  for(const el of host.querySelectorAll('[data-pantalla]'))el.hidden=el.dataset.pantalla!==s;
  $('proyecto-tabs').hidden=!['tareas','agente','historial'].includes(s);
  $('volver').hidden=s==='inicio';
  for(const el of host.querySelectorAll('[data-nav],[data-view-link]')){
   const on=el.dataset.nav?.replace('proyectos','tareas')===s||el.dataset.viewLink===s;
   if(on)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');
  }
  $('panel-estudio').scrollTop=0;
 }
 function cambiar(s){a++;estado('');mostrar(s);}
 function accion(text,fn){const b=nodo('button',text);b.type='button';b.className='secondary';b.onclick=fn;return b;}
 function lista(){
  $('sin-proyectos').hidden=list.size>0;
  $('lista-proyectos').replaceChildren(...[...list.values()].map(x=>{
   const li=nodo('li','');li.append(accion(x.nombre,()=>cargar(x.id)));return li;
  }));
 }
 function revision(t){
  $('revision-titulo').textContent=t.title||'Tarea';
  $('revision-goal').textContent=t.goal||'Sin objetivo registrado.';
  $('revision-estado').textContent=estados[t.state]??'Estado sin confirmar';
  $('revision-criterios').replaceChildren(...(Array.isArray(t.criteria)?t.criteria:[]).map(x=>nodo('li',x)));
  $('revision-prueba').textContent=t.proof||'Sin evidencia registrada.';
  $('revision-notas').textContent=t.notes||'';
  cambiar('revision');
 }
 function cargar(id){
  if(!list.has(id))return;
  const intento=++a;
  void abrir(id,({estado:paso,v})=>{
   if(stopped||intento!==a)return;
   if(paso==='cargando'){estado('Abriendo proyecto…');return;}
   if(paso!=='listo'){estado('No pudimos abrir este proyecto con tu cuenta.');return;}
   p=v;agenteUI?.project(v);$('proyecto-nombre').textContent=v.project.name;$('proyecto-objetivo').textContent=v.project.goal;
   $('proyecto-progreso').textContent=v.tickets.filter(t=>t.state==='aprobado').length+' de '+v.tickets.length+' tareas aprobadas';
   $('lista-tareas').replaceChildren(...v.tickets.map(t=>{
    const li=nodo('li',''),b=accion(t.title,()=>revision(t));
    b.append(nodo('small',estados[t.state]??'Estado sin confirmar'));li.append(b);return li;
   }));
   $('lista-eventos').replaceChildren(...v.events.map(e=>nodo('li',e.event)));
   $('sin-eventos').hidden=v.events.length>0;mostrar('tareas');
   estado(v.truncated||v.eventsTruncated?'Esta vista contiene solo una parte de la actividad.':'');
  });
 }
 function formPaso(revision){
  $('idea-campos').hidden=revision;$('idea-resumen').hidden=!revision;
 }
 $('nuevo').onclick=()=>{formPaso(false);cambiar('nuevo');};
 $('volver').onclick=()=>cambiar(vista==='revision'?'tareas':'inicio');
 for(const e of host.querySelectorAll('[data-view-link]'))e.onclick=()=>cambiar(e.dataset.viewLink);
 for(const e of host.querySelectorAll('[data-nav]'))e.onclick=()=>cambiar(e.dataset.nav==='proyectos'?'tareas':e.dataset.nav);
 $('revisar-idea').onclick=()=>{
  if(!campo.reportValidity())return;
  const {activity,goal,success}=Object.fromEntries(new FormData(campo)), values=[activity,goal.trim(),success.trim()];
  if(!values[1]){estado('Escribe el objetivo del proyecto.');return;}
  if(!borrador||borrador.hash!==JSON.stringify(values))borrador={hash:JSON.stringify(values),
   datos:{draftId:crypto.randomUUID(),activity,goal:values[1],success:values[2]}};
  $('idea-tipo').textContent=activity;$('idea-objetivo').textContent=values[1];$('idea-exito').textContent=values[2];estado('');formPaso(true);
 };
 $('editar-idea').onclick=()=>formPaso(false);
 campo.onsubmit=async ev=>{
  ev.preventDefault();
  if(!borrador||guardando||$('idea-resumen').hidden||stopped)return;
  guardando=true;$('guardar-idea').disabled=true;
  const intento=++a;estado('Confirmando proyecto…');
  try{
   await crear(borrador.datos);
   if(stopped)return;
   borrador=null;campo.reset();formPaso(false);
   if(intento===a){estado('Proyecto guardado. Actualizando tu espacio…');await actualizar();}
  }catch{if(!stopped&&intento===a)estado('No pudimos confirmar el proyecto. Reintenta sin cambiar las respuestas.');}
  finally{guardando=false;if(!stopped)$('guardar-idea').disabled=false;}
 };
 $('tema').onchange=()=>root.dataset.appearance=$('tema').value;
 $('cerrar').onclick=()=>void salir();
 lista();mostrar('inicio');
 return ()=>{stopped=true;agenteUI?.clear();a++;p=null;borrador=null;list.clear();host.replaceChildren();};
}

function montarAgentes({doc,root,controller}){
 const make=(tag,text='')=>{const el=doc.createElement(tag);el.textContent=text;return el;};
 const b=(text,fn)=>{const e=make('button',text);e.type='button';e.className='secondary';e.onclick=fn;return e;};
 const field=(label,input)=>{const el=make('label',label);el.append(input);return el;};
 const info=make('p');info.setAttribute('role','status');
 const owner=make('details'),guest=make('details'), run=make('div'), pending=make('ul'), links=make('ul'), response=make('div');
 let seq=0,guestRead=0,p=null,selected=null,lease=null,waiting=null,enCurso=false;
 const reset=()=>{seq++;guestRead++;p=null;selected=null;lease=null;waiting=null;enCurso=false;pending.replaceChildren();links.replaceChildren();run.replaceChildren();response.replaceChildren();info.textContent='';};
 root.append(make('h2','Agentes'),info,owner,guest);
 function clear(){reset();if(code)code.value='';owner.replaceChildren();root.hidden=true;owner.hidden=true;}
 function show(){root.hidden=!controller()?.agentEnabled;}
 const call=async(method,payload,ok)=>{
  const s=seq,c=controller();if(!c?.agentEnabled)return;
  try{const v=await c[method](payload);if(s===seq)await ok(v,()=>seq===s);}
  catch(e){if(s===seq&&Number.isInteger(e.status)&&e.status>=400&&e.status<500)waiting=null;if(s===seq)info.textContent=e.code==='TAREA_NO_ASIGNADA'?'Esta tarea no está asignada a tu cuenta.':'No se confirmó la operación. No incluyas datos nuevos al reintentar.';}
 };
 const op=(p,done)=>{
  if(enCurso)return;
  const fingerprint=JSON.stringify(p);
  if(waiting&&waiting.fingerprint!==fingerprint){info.textContent='Primero verifica el resultado de la última operación.';return;}
  waiting??={fingerprint,requestId:crypto.randomUUID()};
  const gen=seq;enCurso=true;try{return call('agentRun',{...p,requestId:waiting.requestId},async(res,live)=>{await done(res,live);if(gen===seq)waiting=null;}).finally(()=>{if(gen===seq)enCurso=false;});}catch(e){if(gen===seq)enCurso=false;throw e;}
 };
 function project(data){
  if(!controller()?.agentEnabled)return;
  reset();root.hidden=false;owner.hidden=true;owner.open=false;
  p=data;const id=p.project.spaceId, task=make('select'), adj=make('select'), code=make('textarea');
  if(!/^alta-[a-f0-9]{48}$/.test(id??''))return;
  owner.hidden=false;
  code.readOnly=true;code.hidden=true;adj.setAttribute('aria-label','Ejecutor');task.setAttribute('aria-label','Tarea');
  for(const t of p.tickets){const o=make('option',t.title);o.value=t.id;task.append(o);}
  const ownerNotice=make('p','Busca un ejecutor autorizado en «Ver solicitudes».');
  let asignar, asignando=false;
  const recalcular=()=>{
   const t=p?.tickets.find(x=>x.id===task.value);
   const ok=t&&t.state==='pendiente'&&!t.asignado&&Number.isSafeInteger(t.revision);
   asignar.disabled=!(ok&&adj.value&&!asignando);
   ownerNotice.textContent=asignando?'Confirmando la orden…':!ok?'Selecciona una tarea pendiente que no esté asignada.':!adj.value?'Busca un ejecutor autorizado en «Ver solicitudes».':'Tarea y ejecutor disponibles. Sin gastos.';
  };
  async function refresh(){
   adj.replaceChildren();recalcular();
   return call('agentLink',{op:'listar',projectId:id},(res)=>{
    pending.replaceChildren();adj.replaceChildren();
    for(const [i,entry] of res.invitations.entries()){
     if(entry.scope!=='ejecutor')continue;
     const alias=(entry.requesterAlias||('Ejecutor '+(i+1))).slice(0,254);
     const item=make('li',alias+' · '+entry.state);
     if(entry.state==='solicitada')item.append(b('Aprobar acceso',()=>call('agentLink',{op:'aprobar',scope:'ejecutor',projectId:id,id:entry.id},()=>refresh())));
     if(['pendiente','aprobada','solicitada'].includes(entry.state))item.append(b('Revocar',()=>call('agentLink',{op:'revocar',projectId:id,id:entry.id},()=>refresh())));
     if(entry.state==='aprobada'){const opt=make('option',alias);opt.value=entry.id;adj.append(opt);}
     pending.append(item);
    }
    recalcular();
   });
  }
  function decisions(){
   response.replaceChildren();
   const t=p.tickets.find(x=>x.id===task.value);
   if(t?.state!=='revision'||!t.execRev||!t.proof)return;
   response.append(make('p',t.proof));
   const notes=make('textarea'), checks=t.criteria.map(text=>{const c=make('input');c.type='checkbox';return {c,wrap:field(text,c)};});
   response.append(...checks.map(x=>x.wrap),field('Ajustes solicitados',notes),
    b('Pedir ajustes',()=>op({op:'pedirAjustes',spaceId:id,ticketId:t.id,execRev:t.execRev,notes:notes.value},(out)=>{info.textContent='Ajustes registrados. Vuelve a abrir el proyecto para ver el historial.';response.replaceChildren();})),
    b('Aprobar entrega',()=>{if(!checks.every(x=>x.c.checked)){info.textContent='Marca todos los criterios.';return;}
     return op({op:'aprobar',spaceId:id,ticketId:t.id,execRev:t.execRev,checks:checks.map(()=>true)},()=>{info.textContent='Entrega aprobada.';response.replaceChildren();});}));
  }
  task.onchange=()=>{decisions();recalcular();};adj.onchange=recalcular;
  asignar=b('Asignar tarea',async()=>{
   if(asignar.disabled)return;
   const t=p.tickets.find(x=>x.id===task.value),gen=seq;
   asignando=true;recalcular();
   try{
    await op({op:'asignar',spaceId:id,ticketId:t.id,generation:adj.value,baseRev:t.revision},(out)=>{
     if(out.ticketId!==t.id||out.projectId!==p.project.id||!out.orderId||!out.receiptId)throw Error('RECIBO_NO_CONFIRMADO');
     t.asignado=true;t.revision=out.rev;info.textContent='Tarea preparada. El ejecutor aún no la ha recibido.';
    });
   }finally{if(gen===seq){asignando=false;recalcular();}}
  });asignar.disabled=true;
  owner.replaceChildren(make('summary','Invitar y asignar'),ownerNotice,b('Generar invitación',()=>call('agentLink',
   {op:'crear',projectId:id,scope:'ejecutor',provider:'chatgpt',draftId:crypto.randomUUID()},v=>{
    code.value=v.code||'';code.hidden=!v.code;info.textContent='Comparte el código solo con el ejecutor. No concede acceso hasta que lo apruebes.';return refresh();
   })),field('Código temporal de invitación',code),b('Ver solicitudes',refresh),pending,field('Tarea',task),field('Ejecutor',adj),
   asignar,response);
  decisions();recalcular();
 }
 const code=make('input');code.autocomplete='off';code.maxLength=43;
 function guestList(){
  const read=++guestRead;lease=null;run.replaceChildren();links.replaceChildren();
  return call('agentLink',{op:'recibir'},res=>{
   if(read!==guestRead)return;
   for(const [i,g] of res.grants.entries()){
    if(g.scope!=='ejecutor')continue;
    const row=make('li');
    row.append(b('Abrir acceso '+(i+1),()=>{
     const access=++guestRead;
     lease=null;run.replaceChildren();
     return call('agentLink',{op:'acceso',id:g.id},v=>{if(access===guestRead)showTasks(v);});
    }));
    links.append(row);
   }
  });
 }
 function showTasks(v){
  const token=v.generation, spaceId=v.spaceId;
  if(!v.assigned?.length){run.replaceChildren(make('p','La persona propietaria aún no te asignó una tarea.'));return;}
  const sel=make('select'),desc=make('div'),notes=make('textarea'),proof=make('textarea');
  for(const t of v.assigned){const o=make('option',t.title);o.value=t.id;sel.append(o);}
  sel.onchange=()=>{lease=null;desc.replaceChildren();};
  run.replaceChildren(make('h3',v.project.name),field('Tarea asignada',sel),b('Recibir tarea',()=>op({op:'reclamar',spaceId,ticketId:sel.value,generation:token},res=>{
   if(!res.ticket||res.projectId!==v.projectId||!res.receiptId||!res.orderId)return;
   if(res.ticket.id!==sel.value)return;lease={ticketId:res.ticket.id,execRev:res.execRev,orderId:res.orderId};
   const assigned=v.assigned.find(x=>x.id===sel.value);
   desc.replaceChildren(make('h4',res.ticket.title),make('p',res.ticket.goal),
    ...res.ticket.criteria.map(x=>make('p',x)),...res.plan.instructions.map(x=>make('p',x.text)),make('p',res.ticket.reviewFeedback||assigned?.reviewFeedback||''));
   info.textContent='Recepción registrada. La entrega no se aprueba sola.';
  })),desc,field('Resultado',notes),field('Referencia de evidencia',proof),b('Devolver para revisión',()=>{
   if(!lease||lease.ticketId!==sel.value)return;
   return op({op:'entregar',spaceId,ticketId:lease.ticketId,execRev:lease.execRev,generation:token,notes:notes.value,proof:proof.value},out=>{
    if(out.projectId!==v.projectId||out.ticketId!==lease.ticketId||out.orderId!==lease.orderId||out.state!=='revision'||!out.receiptId)throw Error('RECIBO_NO_CONFIRMADO');
    lease=null;notes.value=proof.value='';desc.replaceChildren();info.textContent='Entrega registrada en la tarea.';
   });
  }));
 }
 guest.append(make('summary','Acceder como ejecutor'),field('Código recibido',code),
  b('Solicitar acceso',()=>call('agentLink',{op:'solicitar',code:code.value.trim(),scope:'ejecutor'},()=>{code.value='';info.textContent='Solicitud enviada. Espera la confirmación de la persona propietaria.';})),
  b('Mis accesos',guestList),links,run);
 clear();
 return {clear,project,listadoSinProyecto:()=>{reset();root.hidden=false;owner.hidden=true;}};
}
