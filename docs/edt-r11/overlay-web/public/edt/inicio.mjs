import {prepararMensajeDot} from './handoff-dot.mjs';
const get=id=>document.getElementById(id);
const endpoint='/edt-api/inicio/';
const demo='Dot, este es un mensaje de prueba de EDT Studio. Confirma que llegó. No solicites acceso ni ejecutes acciones.';
const technical='/edt/compartido';
const validarId=s=>typeof s==='string'&&/^[A-Za-z0-9_.-]{1,64}$/.test(s);
const fresh=()=>({draftId:crypto.randomUUID(),activity:'',goal:'',success:''});
const summarize=d=>'Actividad: '+d.activity+'\nObjetivo: '+d.goal+'\nResultado: '+(d.success||'por acordar con el propietario');
let lastSeq=0;
export function montarInicio({observe,login,logout,request=fetch,navigate=u=>location.assign(u)}){
 let user=null,draft=null,busy=false,mode='demo',copySeq=0;
 const status=s=>get('status').textContent=s;
 const key=u=>'edt.inicio.borrador.v1.'+u.uid;
 function getDraft(u){const raw=localStorage.getItem(key(u));return raw?JSON.parse(raw):null;}
 function putDraft(u,d){localStorage.setItem(key(u),JSON.stringify(d));}
 const values=()=>({draftId:draft.draftId,activity:get('activity').value,goal:get('goal').value,success:get('success').value});
 function projectLink(a,u,item){
   a.href=technical;a.textContent=item.name;
   a.onclick=()=>{try{localStorage.setItem('edt.compartido.seleccion.v1.'+u.uid,item.id);}catch{status('No se pudo recordar la selección en esta sesión.');return false;}};
 }
 function resetHandoff(){
   get('handoff').hidden=true;get('handoff-intent').value='';get('handoff-text').value='';
   get('handoff-copy').disabled=true;get('handoff-status').textContent='';
 }
 function hidePrivate(){
   copySeq++;resetHandoff();get('handoff-open').hidden=true;
   get('formarea').hidden=true;get('next').hidden=true;get('copy-box').hidden=true;
   get('projects').replaceChildren();get('questions').reset();get('summary').textContent='';
   get('next-state').textContent='';get('message').value='';get('project-link').removeAttribute('href');
   get('project-link').onclick=null;get('project-link').hidden=true;get('advanced').hidden=true;get('dot').hidden=true;
 }
 function review(){
   get('formarea').hidden=false;get('questions').hidden=true;get('review').hidden=false;
   get('summary').textContent=summarize(draft);
   get('edit').disabled=!!draft.sending;get('save').disabled=busy;
   get('save').textContent=draft.sending?'Consultar el mismo proyecto':'Confirmar proyecto';
 }
 function edit(){
   get('formarea').hidden=false;get('review').hidden=true;get('questions').hidden=false;
   for(const k of ['activity','goal','success'])get(k).value=draft[k];
 }
 function next(u,d){
   get('formarea').hidden=true;get('next').hidden=false;get('copy-box').hidden=true;resetHandoff();get('next-title').textContent='Proyecto listo';
   const a=get('project-link');projectLink(a,u,{id:d.projectId,name:'Abrir proyecto en la vista compartida'});a.hidden=false;
   get('advanced').hidden=false;get('dot').hidden=false;get('handoff-open').hidden=false;get('next-state').textContent='En la vista compartida, pulsa Abrir. Todavía no has vinculado ningún agente.';
 }
 async function api(u,path,payload){
   const headers={authorization:'Bearer '+await u.getIdToken()};
   const opts={method:'POST',headers,credentials:'same-origin',cache:'no-store'};
   if(payload){headers['content-type']='application/json';opts.body=JSON.stringify(payload);}
   const res=await request(endpoint+path,opts);
   const data=await res.json().catch(()=>null);
   if(!res.ok||!data)throw Error(data?.error||'RESULTADO_NO_CONFIRMADO');
   return data;
 }
 async function list(u,seq){
   try{
     const r=await api(u,'mis-proyectos');if(seq!==lastSeq||user?.uid!==u.uid)return;
     const rows=r.projects.filter(x=>validarId(x?.id)&&typeof x?.name==='string').map(x=>{
       const li=document.createElement('li'),a=document.createElement('a');projectLink(a,u,x);li.append(a);return li;
     });
     get('projects').replaceChildren(...rows);
     status(r.limit?'Se muestran hasta 50 proyectos propios.':rows.length?'':'No tienes proyectos propios todavía.');
   }catch{if(seq===lastSeq)status('No pude consultar tus proyectos. Tus datos no se borraron.');}
 }
 observe(async u=>{
   const seq=++lastSeq;user=u;draft=null;busy=false;hidePrivate();
   get('owner').hidden=!u;get('login').hidden=!!u;
   if(!u){status('Entra con Google para ver tus proyectos.');return;}
   status('Buscando tus proyectos…');
   try{draft=getDraft(u);if(draft?.projectId&&validarId(draft.projectId))next(u,draft);else if(draft?.sending)review();else if(draft)edit();}
   catch{status('No pude recuperar el borrador de este navegador.');}
   await list(u,seq);
 });
 get('login').onclick=()=>login().catch(()=>status('No se pudo iniciar sesión.'));
 get('logout').onclick=()=>logout();
 get('new').onclick=async()=>{
   if(!user)return;
   if(!navigator.locks){status('Este navegador no puede proteger un borrador entre pestañas. Usa un navegador compatible.');return;}
   const u=user,seq=lastSeq;
   try{
      await navigator.locks.request(key(u),()=>{
        if(seq!==lastSeq)return;
        const saved=getDraft(u);
        draft=saved&&!saved.projectId?saved:fresh();putDraft(u,draft);
        if(draft.sending)review();else edit();
      });
   }catch{status('No pude guardar un borrador. No se ha creado ningún proyecto.');}
 };
 get('questions').addEventListener('input',()=>{if(!user||!draft||draft.sending)return;try{draft=values();putDraft(user,draft);}catch{status('El navegador no guardó el borrador.');}});
 get('questions').onsubmit=e=>{
   e.preventDefault();
   if(!user||!draft)return;
   draft=values();if(!draft.goal.trim()){status('Escribe tu objetivo antes de continuar.');get('goal').focus();return;}
   try{putDraft(user,draft);review();}catch{status('No se guardó el borrador. No se ha creado ningún proyecto.');}
 };
 get('edit').onclick=edit;
 get('save').onclick=async()=>{
   if(!user||!draft||busy)return;
   const u=user,seq=lastSeq;
   busy=true;get('save').disabled=true;status('Confirmando el proyecto…');
   const submitted={draftId:draft.draftId,activity:draft.activity,goal:draft.goal,success:draft.success};
   try{
     draft={...submitted,sending:true};putDraft(u,draft);
     const r=await api(u,'crear',submitted);
     if(!validarId(r.projectId)||!['creado','reabierto'].includes(r.status))throw Error();
     if(seq!==lastSeq)return;
     draft={...submitted,projectId:r.projectId};putDraft(u,draft);next(u,draft);
     await list(u,seq);
   }catch(e){if(seq===lastSeq){review();status(e.message==='BORRADOR_YA_CONFIRMADO'?'Otra pestaña confirmó una versión de este borrador. Abre el proyecto desde Mis proyectos.':'No pude confirmar el resultado. Consulta el mismo borrador; no crees otra copia.');}}
   finally{if(seq===lastSeq){busy=false;get('save').disabled=false;}}
 };
 function startCopy(which){
   if(!user)return;
   const advanced=which==='advanced';
   if(advanced&&!draft?.projectId)return;
   mode=which;copySeq++;resetHandoff();
   get('next').hidden=false;get('copy-box').hidden=false;get('fallback').hidden=true;
   get('copy-label').textContent=advanced?'Expediente para revisar antes de compartir':'Mensaje de prueba (sin datos de tu proyecto)';
   get('message').value=advanced?summarize(draft)+'\n\nPrimer paso: aclarar el alcance y proponer una forma de comprobar el resultado.':demo;
   get('copy').textContent=advanced?'Copiar expediente':'Copiar y abrir ChatGPT';get('message').focus();
 }
 get('dot').onclick=get('dot-home').onclick=()=>startCopy('demo');
 get('advanced').onclick=()=>startCopy('advanced');
 get('copy').onclick=async()=>{
   if(!user)return;
   const seq=lastSeq,attempt=++copySeq,requestedMode=mode,message=get('message').value;
   const current=()=>seq===lastSeq&&attempt===copySeq;
   try{
     await navigator.clipboard.writeText(message);
     if(!current())return;
     if(requestedMode==='demo')navigate('https://chatgpt.com/dots');
     else get('next-state').textContent='Expediente copiado. Tú eliges dónde compartirlo.';
   }catch{if(current()){get('message').focus();get('message').select();get('fallback').hidden=requestedMode!=='demo';get('next-state').textContent='No pude copiar. Selecciona el mensaje y cópialo manualmente.';}}
 };
 get('handoff-open').onclick=()=>{
   if(!user||!draft?.projectId)return;
   copySeq++;get('copy-box').hidden=true;get('handoff').hidden=false;
   get('handoff-intent').focus();
 };
 get('handoff-intent').onchange=()=>{
   copySeq++;
   const message=prepararMensajeDot(draft?.activity,get('handoff-intent').value);
   get('handoff-text').value=message||'';get('handoff-copy').disabled=!message;
   get('handoff-status').textContent='';
 };
 get('handoff-copy').onclick=async()=>{
   if(!user||!draft?.projectId||get('handoff').hidden)return;
   const choice=get('handoff-intent').value;
   const message=prepararMensajeDot(draft.activity,choice);
   if(!message)return;
   const seq=lastSeq,attempt=++copySeq;
   const current=()=>seq===lastSeq&&attempt===copySeq;
   try{
     await navigator.clipboard.writeText(message);
     if(current())get('handoff-status').textContent='Mensaje copiado. Pégalo y revísalo en tu conversación con Dot. No se ha enviado.';
   }catch{
     if(current()){
       get('handoff-text').focus();get('handoff-text').select();
       get('handoff-status').textContent='No pude copiar. El mensaje está seleccionado: cópialo manualmente.';
     }
   }
 };

}
