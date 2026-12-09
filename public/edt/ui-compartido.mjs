import {abrirEspacioEdt,crearEspacioEdt,cambiarMiembrosEdt,crearTicketEdt} from './adaptador.mjs';
import {previsualizarMigracionEdt,migrarEdt,marcarMigracionLocalEdt} from './migrar.mjs';
import {aplicarOperacionEdt,solicitudEdt,colaEdt,suscribirEspacioEdt} from './motor-compartido.mjs';
import {crearEnvioInformeEdt,enviarInformeEdt,colaInformesEdt} from './informe.mjs';
export function montarEdtCompartido({db,observar,entrar,salir}){
 const el=id=>document.getElementById(id),V=id=>el(id).value.trim(),status=s=>el('shared-status').textContent=s;
 let sesion=null,space=null,current=null,rows=[],events=[],off=null,generation=0,preview=null,confirmed={tickets:false,eventos:false};
 const put=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e;};
 function clear(){generation++;off?.();off=null;space=null;current=null;preview=null;confirmed={tickets:false,eventos:false};rows=[];events=[];el('shared-body').hidden=true;el('ticket-list').replaceChildren();el('event-list').replaceChildren();el('report-token').value='';}
 const pref=()=> 'edt.compartido.seleccion.v1.'+sesion.uid;
 function owner(){return sesion&&space?.ownerUid===sesion.uid}
 function pintar(){
  el('owner-tools').hidden=!owner();el('report-tools').hidden=!owner();el('auth-uid').textContent=sesion?.uid||'';
  if(!space)return;
  el('shared-name').textContent=space.name;
  el('workspace').value=space.id;
  el('confirmed').textContent=confirmed.tickets&&confirmed.eventos?'Estado confirmado por Firebase':'Datos aún sin confirmación';
  const list=el('ticket-list');list.replaceChildren(...rows.map(t=>{
   const li=put('li',''), b=put('button',t.id+' · '+t.title+' · '+t.state);b.type='button';b.className='e-ticket';b.dataset.id=t.id;
   b.addEventListener('click',()=>{current=t.id;pintar();});li.append(b);return li;
  }));
  el('event-list').replaceChildren(...[...events].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,40).map(e=>put('li',[e.ticket,e.event,e.detail?.notes,e.detail?.proof].filter(Boolean).join(' · '))));
  const t=rows.find(x=>x.id===current);el('ticket-active').textContent=t?t.id+' · '+t.state+' · r'+t.rev:'Selecciona un ticket';
  el('ticket-goal').textContent=t?.goal||'';el('ticket-criteria').textContent=t?t.criteria.join(' · '):'';
  el('approve').disabled=!owner()||!t||t.state!=='revision'||!confirmed.tickets||!confirmed.eventos;
  el('claim').disabled=!t||!confirmed.tickets;el('submit-proof').disabled=!t||t.lease?.uid!==sesion.uid;
  const q=colaEdt(localStorage,sesion.uid,space.id);
  el('queue-size').textContent=q.pendientes().filter(x=>x.estado==='pendiente_local').length+' operaciones pendientes locales';
 }
 async function abrir(id){
  const old=sessionId(),next=await abrirEspacioEdt(db,id);
  if(old!==sessionId())throw Error('SESION_CAMBIO');
  if(next.migration?.status==='preparando')throw Error('MIGRACION_PENDIENTE');
  clear();space=next;el('shared-body').hidden=false;
  localStorage.setItem(pref(),space.id);const gen=generation;
  off=suscribirEspacioEdt(db,id,(k,data,ok)=>{
   if(gen!==generation)return;
   if(k==='tickets')rows=data;else events=data;
   confirmed[k]=ok;pintar();
  },()=>{if(gen===generation){clear();status('El acceso se revocó o no pudo verificarse.');}});
  status('Espacio abierto');pintar();
 }
 const sessionId=()=>sesion?.uid||'';
 function necesita(){if(!sesion||!space)throw Error('Abre un espacio con sesión');}
 function selected(){necesita();const x=rows.find(t=>t.id===current);if(!x)throw Error('Selecciona el ticket primero');return x;}
 function bind(id,fn){const e=el(id);e.addEventListener('click',async()=>{if(e.disabled)return;e.disabled=true;try{await fn();}catch(x){status(x.code==='permission-denied'?'No tienes acceso a este espacio o acción.':(x.message||'No se completó').slice(0,180));}finally{e.disabled=false;pintar();}});}
 observar(u=>{clear();sesion=u;el('login').hidden=!!u;el('logout').hidden=!u;el('workspace-controls').hidden=!u;el('auth-uid').textContent=u?.uid||'';if(u){el('workspace').value=localStorage.getItem(pref())||'';status('Selecciona el ID del espacio que quieres abrir.');}else status('Inicia sesión con GEOKATU.');});
 bind('login',entrar);bind('logout',salir);
 bind('open-workspace',()=>abrir(V('workspace')));
 bind('new-workspace',async()=>{const id=V('workspace')||crypto.randomUUID();await crearEspacioEdt(db,sesion.uid,id,{name:V('space-name'),goal:V('space-goal')});await abrir(id);});
 bind('invite',async()=>{necesita();const latest=await abrirEspacioEdt(db,space.id);
  const newId=V('member-id');if(!newId)throw Error('Ingresa el ID de acceso de la otra cuenta.');
  await cambiarMiembrosEdt(db,space.id,[...new Set([...latest.memberUids,newId])],latest.revision);await abrir(space.id);status('Miembro autorizado.');});
 bind('review-migration',async()=>{const raw=localStorage.getItem('edt.studio.local.1');preview=await previsualizarMigracionEdt(raw,V('workspace'));el('migration-info').textContent=preview.project.name+' · '+preview.project.tickets.length+' tickets · '+preview.project.log.length+' eventos. Se conserva el original.';el('confirm-migration').hidden=false;});
 bind('confirm-migration',async()=>{if(!preview||!sesion)throw Error('Revisa primero la migración');const m=await migrarEdt(db,{uid:sesion.uid,raw:localStorage.getItem('edt.studio.local.1'),projectId:preview.project.id,confirmarFirma:preview.firma});marcarMigracionLocalEdt(localStorage,sesion.uid,m.id,m);el('confirm-migration').hidden=true;await abrir(m.id);});
 bind('add-ticket',async()=>{necesita();const t={id:V('new-id'),title:V('new-title'),goal:V('new-goal'),mission:'Trabajo compartido',state:'pendiente',rev:0,criteria:V('new-criteria').split('\n').map(x=>x.trim()).filter(Boolean),deps:V('new-deps').split(',').map(x=>x.trim()).filter(Boolean),checks:[],notes:'',proof:''};if(t.deps.length>4||!t.deps.every(d=>rows.some(x=>x.id===d)))throw Error('Dependencias inválidas o más de cuatro.');await crearTicketEdt(db,space.id,t);status('Ticket creado.');});
 async function op(kind,args){const t=selected(),u=sesion.uid,where=space.id,q=solicitudEdt(kind,where,t.id,args);
  if(kind==='submit'){
   const pending=colaEdt(localStorage,u,where);pending.anexar(q);status('Resultado guardado localmente; esperando confirmación.');
   const response=await pending.sincronizar(x=>aplicarOperacionEdt(db,u,x));if(sessionId()===u&&space?.id===where)status(response[0]?.estado==='historico'?'Resultado anterior conservado en histórico.':response.length?'Resultado confirmado.':'Resultado no confirmado; revisa la cola.');
  }else{await aplicarOperacionEdt(db,u,q);if(sessionId()===u&&space?.id===where)status('Operación confirmada.');}
 }
 bind('claim',()=>op('claim',{}));bind('submit-proof',()=>op('submit',{execRev:selected().execRev,notes:V('submission-notes'),proof:V('submission-proof')}));
 bind('review-note',()=>op('nota',{rev:selected().rev,notes:V('owner-note')}));
 bind('revise-goal',()=>op('cambiar',{rev:selected().rev,goal:V('owner-goal')}));
 bind('approve',()=>{if(!el('accept-criteria').checked)throw Error('Verifica los criterios antes de aprobar.');return op('aprobar',{rev:selected().rev,checks:selected().criteria.map(()=>true),proof:V('owner-proof')||events.find(e=>e.ticket===current&&e.event==='submit'&&e.opId===selected().opId)?.detail?.proof||''});});
 bind('retry-queue',async()=>{necesita();const u=sesion.uid,k=space.id;await colaEdt(localStorage,u,k).sincronizar(q=>aplicarOperacionEdt(db,u,q));pintar();});
 bind('publish-report',async()=>{
  necesita();if(!owner()||!confirmed.tickets||!confirmed.eventos)throw Error('Informe requiere propietario y estado confirmado');
  const oldest=rows.find(x=>x.state!=='aprobado'&&x.deps.every(d=>rows.some(t=>t.id===d&&t.state==='aprobado')));
  const revision=Number(V('report-rev'));if(!Number.isSafeInteger(revision)||revision<1)throw Error('Indica una revisión del informe mayor que la anterior');
  const data=await crearEnvioInformeEdt({espacio:space.id,revision,proximo:oldest?.id||'ninguno',resumen:space.name,controles:rows.slice(0,30).map(x=>x.id+' · '+x.state+' · r'+x.rev)});
  const sla=colaInformesEdt(localStorage,space.id);sla.guardar(data);
  const token=V('report-token');el('report-token').value='';
  await sla.reintentar(envio=>enviarInformeEdt({endpoint:V('report-endpoint'),token,envio}));status('Drive y Sheets confirmados.');
 });
}
