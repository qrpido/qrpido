import {proyectarRiel} from './riel-privado.mjs';
import {ejecutarAccionOwnerEdt} from './acciones-edt.mjs';
import {createFor} from './portal-piloto-r11.mjs';
import {edt1Uuid,normalizarLegado} from './traslado-legado.mjs';
import {makeTicketSkills} from './skills-ticket.mjs';
import {demand,EdtError,digest,validText} from './validate.mjs';
import {readAllCollectionDocs} from './contexto-ticket.mjs';
const own=(x,uid)=>x?.schema===1&&x.ownerUid===uid&&x.migration?.status!=='preparando';
const record=s=>s?.exists?s.data():null;
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).sort().join('|')===[...keys].sort().join('|');
const text=(s,n,min=0)=>{demand(typeof s==='string'&&s.length<=n&&s.trim().length>=min,'RESPALDO_INVALIDO');return s;};
const bounded=(a,n)=>{demand(Array.isArray(a)&&a.length<=n,'RESPALDO_INVALIDO');return a;};
const identity=/^[a-zA-Z0-9_-]{1,128}$/;
const projectId=/^[A-Za-z0-9_-]{4,128}$/;
const legacyId=x=>typeof x==='string'&&edt1Uuid.test(x);
const trasladoId=(uid,original,legacy)=>'alta-'+digest(stable([legacy?'traslado-edt1-v1':'traslado-local-v1',uid,original])).slice(0,48);
const itemId=/^[a-zA-Z0-9_.-]{1,64}$/;
const states=new Set(['pendiente','activo','revision','bloqueado','aprobado']);
const goodDate=s=>{demand(typeof s==='string'&&s.length<=35&&Number.isFinite(Date.parse(s)),'RESPALDO_INVALIDO');return s;};
const num=x=>{demand(Number.isSafeInteger(x)&&x>=0,'RESPALDO_INVALIDO');return x;};
const eventState=x=>{demand(states.has(x),'RESPALDO_INVALIDO');return x;};
function normalizeBackup(p){
 demand(plain(p)&&projectId.test(p.id)&&p.ownerUid==='preview-local','RESPALDO_INVALIDO');
 const root={localId:p.id,name:text(p.name,100,1),goal:text(p.goal,1800,1),createdAt:goodDate(p.createdAt)};
 const tickets=bounded(p.tickets,160).map(t=>{
  demand(plain(t)&&typeof t.id==='string'&&itemId.test(t.id)&&t.id!=='.'&&t.id!=='..'&&t.id!=='__proto__','RESPALDO_INVALIDO');
  const criteria=bounded(t.criteria,30).map(c=>text(c,1000,1));demand(criteria.length>0,'RESPALDO_INVALIDO');
  const deps=bounded(t.deps,30).map(x=>{demand(typeof x==='string'&&itemId.test(x),'RESPALDO_INVALIDO');return x;});
  const proof=text(t.proof,2000);const state=eventState(t.state);
  let checks=Array.isArray(t.checks)&&t.checks.length===criteria.length&&t.checks.every(c=>c===true)?[...t.checks]:[];
  // Legacy approvals with no recorded criteria are restored for review, never treated as authenticated approval.
  const legacyReview=state==='aprobado';
  if(legacyReview)checks=[];
  return {id:t.id,title:text(t.title,160,1),goal:text(t.goal,1800),criteria,deps,state:legacyReview?'revision':state,rev:num(t.rev),proof,checks,mission:'Traslado local',notes:legacyReview?'Aprobación local histórica; confirmar nuevamente en la cuenta.':''};
 });
 const ids=new Set(tickets.map(x=>x.id));demand(ids.size===tickets.length,'RESPALDO_INVALIDO');
 for(const t of tickets)demand(!t.deps.includes(t.id)&&t.deps.every(d=>ids.has(d)),'RESPALDO_INVALIDO');
 const events=bounded(p.events,280).map(e=>{
  demand(plain(e)&&ids.has(e.ticket),'RESPALDO_INVALIDO');
  const detail={};
  for(const k of ['state','previous'])if(e[k]!==undefined)detail[k]=eventState(e[k]);
  if(e.rev!==undefined)detail.rev=num(e.rev);
  if(e.evidence!==undefined)detail.evidence=text(e.evidence,2000);
  return {event:text(e.event,200,1),ticket:e.ticket,at:goodDate(e.at),detail,legacy:true};
 });
 return {root,tickets,events};
}
const prefs=x=>exact(x,['appearance'])&&['clara','oscura'].includes(x.appearance);
const publicDoc=x=>{const {ownerUid,memberUids,migration,...rest}=x;return rest;};
export function makeCuentaSync({db,verifyToken,enabled=false,entradaEdt=null,readOwnerPolicy,serverTimestamp,now=()=>new Date().toISOString(),env=process.env,fetchImpl=globalThis.fetch}){
 const roots=db.collection('edt_espacios'), users=db.collection('edt_portal_perfiles');
 const skills=makeTicketSkills({db,readOwnerPolicy,now});
 const tokenRE=/^Bearer ([\w.-]{1,8192})$/;
 const privateRef=(uid)=>users.doc(digest('cuenta-sync-v1:'+uid));
 const history=ref=>ref.collection('revisiones').orderBy('revision','desc').limit(1);
 const readPrefs=snap=>record(snap.docs[0])??{revision:0,preferences:{appearance:'clara'}};
 const replyPrefs=x=>({revision:x.revision,preferences:x.preferences});
 return async function cuentaSync(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  try{
   demand(enabled,'NO_HABILITADO',404);
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   const token=tokenRE.exec(req.headers.authorization||'')?.[1];demand(!!token,'NO_AUTENTICADO',401);
   let caller;try{caller=await verifyToken(token,true)}catch{}
   const uid=caller?.uid;
   demand(typeof uid==='string'&&identity.test(uid),'NO_AUTENTICADO',401);
   demand((req.headers['content-type']||'').split(';',1)[0]==='application/json','TIPO_NO_PERMITIDO',415);
   demand(req.rawBody instanceof Uint8Array&&req.rawBody.length<=8*1024*1024,'LIMITE_BYTES',413);
   let input;try{input=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(req.rawBody));}catch{}
   demand(plain(input)&&typeof input.action==='string','SOLICITUD_INVALIDA');
   if(!(input.action==='drive62'&&input.op==='subir_activo'))demand(req.rawBody.length<=512*1024,'LIMITE_BYTES',413);
   const user=privateRef(uid);
   const secured=['drive61','drive62','abrirEntradaEdt','abrirProyectoEdt','crearProyectoEdt','crearTicketEdt','actualizarTicketEdt','importarPlanEdt','publicarRamaEdt','desplegarVivoEdt','leerVersionEdt','publicarVersionEdt','recuperarVersionEdt','importarLoteEdt','exportarProyectoEdt','configurarBuzonEdt','sincronizarBuzonEdt','estadoBovedaEdt','configurarBovedaEdt','leerCambio12hEdt','restaurarCambio12hEdt','historialComponenteEdt','contextoTicketEdt','leerEvidenciaEdt','guardarRelevoEdt','crearReferenciaSeleccionEdt','guardarCapturaLienzoEdt','leerLienzoTicketEdt','leerImagenLienzoEdt'].includes(input.action);
   if(secured){
    demand(entradaEdt?.projectId==='geo-katu'&&typeof entradaEdt.appId==='string'&&entradaEdt.appId&&typeof entradaEdt.verifyAppCheck==='function','NO_HABILITADO',404);
    const key=req.headers['x-firebase-appcheck'];
    demand(caller.aud===entradaEdt.projectId&&caller.email_verified===true&&typeof key==='string'&&/^[\w.-]{1,8192}$/.test(key),'ACCESO_NO_CONFIRMADO',403);
    let claim;try{claim=await entradaEdt.verifyAppCheck(key)}catch{}
   const isWebApp=claim?.appId===entradaEdt.appId;
   const isAndroidApp=!isWebApp&&Array.isArray(entradaEdt.androidAppIds)&&entradaEdt.androidAppIds.includes(claim?.appId);
   demand(isWebApp||isAndroidApp,'ACCESO_NO_CONFIRMADO',403);
   const clientPlatform=isAndroidApp?'android':'web';
    if(input.action==='drive61'){
     const profile=record(
      await user.collection('identidad').doc('edt').get()
     )

     demand(
      profile?.uid===uid&&
      profile.producto==='edt'&&
      profile.schema===1,
      'ACCESO_NO_CONFIRMADO',403
     )

     const {cuenta61}=await import('./drive61-cuenta.mjs')

     const out=await cuenta61({
      db,uid,input,env,
      origin:req.headers.origin,
      clientPlatform,
      http:fetchImpl
     })

     return res.status(out.ok?200:400).json(out)
    }
    if(input.action==='drive62'){
     const profile=record(
      await user.collection('identidad').doc('edt').get()
     )
     demand(
      profile?.uid===uid&&
      profile.producto==='edt'&&
      profile.schema===1,
      'ACCESO_NO_CONFIRMADO',403
     )
     const {syncDrive61}=await import('./drive61-sync.mjs')
     const out=await syncDrive61({
      db,roots,uid,input,env,now,
      origin:req.headers.origin,
      clientPlatform,
      http:fetchImpl
     })
     return res.status(out.ok?200:(out.status||400)).json(out)
    }
    if(['crearTicketEdt','actualizarTicketEdt','importarPlanEdt','publicarRamaEdt','desplegarVivoEdt','leerVersionEdt','publicarVersionEdt','recuperarVersionEdt','importarLoteEdt','exportarProyectoEdt','configurarBuzonEdt','sincronizarBuzonEdt','estadoBovedaEdt','configurarBovedaEdt','leerCambio12hEdt','restaurarCambio12hEdt','historialComponenteEdt','contextoTicketEdt','leerEvidenciaEdt','guardarRelevoEdt','crearReferenciaSeleccionEdt','guardarCapturaLienzoEdt','leerLienzoTicketEdt','leerImagenLienzoEdt'].includes(input.action)){const profile=record(await user.collection('identidad').doc('edt').get());demand(profile?.uid===uid&&profile.producto==='edt'&&profile.schema===1,'ACCESO_NO_CONFIRMADO',403);return res.status(200).json(await ejecutarAccionOwnerEdt({db,roots,uid,input,now,digest,stable,env,fetchImpl}));}
    if(input.action==='crearProyectoEdt'){
     demand(exact(input,['action','draft'])&&typeof serverTimestamp==='function','SOLICITUD_INVALIDA');
     const profile=record(await user.collection('identidad').doc('edt').get());
     demand(profile?.uid===uid&&profile.producto==='edt'&&profile.schema===1,'ACCESO_NO_CONFIRMADO',403);
     return res.status(200).json(await createFor({db,serverTimestamp},uid,input.draft));
    }
    if(input.action==='abrirEntradaEdt'){
     demand(exact(input,['action']),'SOLICITUD_INVALIDA');
     const profile=user.collection('identidad').doc('edt');
     const result=await db.runTransaction(async tx=>{
      const prev=record(await tx.get(profile));
      if(prev){demand(prev.uid===uid&&prev.producto==='edt'&&prev.schema===1,'ACCESO_NO_CONFIRMADO',403);return prev;}
      const fresh={uid,producto:'edt',schema:1};
      tx.create(profile,fresh);return fresh;
     });
     const docs=(await roots.where('ownerUid','==',uid).limit(51).get()).docs;
     const proyectos=docs.filter(x=>own(x.data(),uid)).slice(0,50).map(x=>({id:x.data().edt1Id??x.id,nombre:x.data().name}));
     return res.status(200).json({perfil:{uid:result.uid,producto:result.producto},proyectos});
    }
   }
   if(input.action==='skillsLeer'||input.action==='skillsGuardar'){
    const basic=['action','projectId','ticketId'], write=input.action==='skillsGuardar';
    demand(exact(input,write?[...basic,'rev','opId','selection']:basic),'SOLICITUD_INVALIDA');
    return res.status(200).json(await skills[write?'guardar':'leer']({...input,uid}));
   }
   if(input.action==='preferenciasLeer'){
    demand(exact(input,['action']),'SOLICITUD_INVALIDA');return res.status(200).json(replyPrefs(readPrefs(await history(user).get())));
   }
   if(input.action==='preferenciasGuardar'){
    demand(exact(input,['action','base','opId','preferences'])&&prefs(input.preferences)&&Number.isSafeInteger(input.base)&&input.base>=0&&typeof input.opId==='string'&&/^[a-f0-9-]{36}$/i.test(input.opId),'SOLICITUD_INVALIDA');
    const op=user.collection('operaciones').doc(input.opId);
    const finger=digest(stable([input.base,input.preferences]));
    const result=await db.runTransaction(async tx=>{
     const prev=record(await tx.get(op)), latest=readPrefs(await tx.get(history(user)));
     if(prev){demand(prev.finger===finger,'OPERACION_DISTINTA',409);return replyPrefs(latest);}
     demand(latest.revision===input.base,'REVISION_CAMBIO',409);
     const rev=latest.revision+(latest.preferences.appearance===input.preferences.appearance?0:1);
     if(rev>latest.revision)tx.create(user.collection('revisiones').doc(String(rev)),{revision:rev,preferences:input.preferences,at:now()});
     tx.create(op,{finger,revision:rev,at:now()});
     return {revision:rev,preferences:input.preferences};
    });
    return res.status(200).json(result);
   }
   if(input.action==='abrir'||input.action==='abrirProyectoEdt'){
    const legacy=legacyId(input.projectId)?input.projectId.toLowerCase():null;
    demand(exact(input,['action','projectId'])&&(legacy||typeof input.projectId==='string'&&projectId.test(input.projectId)),'SOLICITUD_INVALIDA');
    const directRef=roots.doc(input.projectId),legacyRef=legacy?roots.doc(trasladoId(uid,legacy,true)):null;
    const opened=await db.runTransaction(async tx=>{
     if(secured){
      const profile=record(await tx.get(user.collection('identidad').doc('edt')));
      demand(profile?.uid===uid&&profile.producto==='edt'&&profile.schema===1,'ACCESO_NO_CONFIRMADO',403);
     }
     let root=directRef,main=record(await tx.get(directRef)),viaLegacy=false;
     if(!main&&legacyRef){root=legacyRef;main=record(await tx.get(legacyRef));viaLegacy=true;}
     demand(own(main,uid),'ACCESO_DENEGADO',403);
     const receipt=viaLegacy||!main.edt1Id?record(await tx.get(user.collection('traslados').doc(root.id))):null;
     if(viaLegacy)demand(receipt?.projectId===root.id&&(!main.edt1Id||main.edt1Id===legacy),'ACCESO_DENEGADO',403);
     const ticketDocs=await readAllCollectionDocs(root.collection('tickets'),250,20,tx);
     const tickets=ticketDocs.map(x=>({...x.data(),id:x.id}));
     const eventsRef=root.collection('eventos');
     const latest=(await tx.get(eventsRef.orderBy('at','desc').limit(101))).docs;
     // La ventana reciente no debe expulsar la bitácora importada al crecer el historial.
     const carried=(main.edt1Id||receipt?.projectId===root.id)?(await tx.get(eventsRef.where('legacy','==',true).limit(281))).docs:[];
     const combined=new Map([...latest.slice(0,100),...carried.slice(0,280)].map(x=>[x.id,x.data()]));
     const entries=[...combined.entries()].sort(([,a],[,b])=>Date.parse(b.at)-Date.parse(a.at));
     const events=entries.map(([,e])=>e);
     const changes12h={};
     if(secured){
      const nowMs=Date.parse(now())||Date.now();
      const chDocs=(await tx.get(root.collection('cambios_12h').limit(100))).docs||[];
      for(const d of chDocs){
       const c=d.data()||{};
       if(!c.ticketId||Number(c.expiresAtMs||0)<=nowMs){if(typeof tx.delete==='function')tx.delete(root.collection('cambios_12h').doc(d.id));continue;}
       const prevC=changes12h[c.ticketId];
       if(!prevC||Number(c.at||0)>Number(prevC.at||0)){
        changes12h[c.ticketId]={id:d.id,ticketId:c.ticketId,author:c.author||'DriveSync',editedAt:c.editedAt||'',at:c.at||0,expiresAtMs:c.expiresAtMs,fields:Array.isArray(c.fields)?c.fields:[]};
       }
      }
     }
     if(secured)return {
      changes12h,
      project:{id:input.projectId,spaceId:root.id,name:main.name,goal:main.goal,mailbox:main.mailbox||{ provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', autoSync: true, cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 }, dirty: false, lastSyncAt: null }},
      ...proyectarRiel(tickets,entries.map(([docId,event])=>({docId,event})),main.ownerUid,main.versions??null),
      eventsTruncated:latest.length>100||carried.length>280,truncated:tickets.length>=5000};
     return {project:{id:root.id,...publicDoc(main),...(legacy?{edt1Id:legacy}:{})},tickets,events,
      eventsTruncated:latest.length>100||carried.length>280,truncated:tickets.length>=5000};
    });
    return res.status(200).json(opened);
   }
   demand((input.action==='trasladoVista'&&exact(input,['action','backup']))||
    (input.action==='trasladoConfirmar'&&exact(input,['action','backup','fingerprint'])&&/^[a-f0-9]{64}$/.test(input.fingerprint)),'SOLICITUD_INVALIDA');
   const legado=input.backup?.protocol==='EDT/1';
   const p=legado?normalizarLegado(input.backup):normalizeBackup(input.backup), finger=digest(stable(p));
   const id=trasladoId(uid,p.root.localId,legado), root=roots.doc(id);
   const receipt=user.collection('traslados').doc(id);
   const base={fingerprint:finger,count:p.tickets.length,events:p.events.length,...(legado?{edt1Id:p.root.localId}:{})};
   if(input.action==='trasladoConfirmar')demand(input.fingerprint===finger,'VISTA_CAMBIO',409);
   const result=await db.runTransaction(async tx=>{
    const r=record(await tx.get(receipt)), d=record(await tx.get(root));
    if(r||d){demand(own(d,uid)&&r?.finger===finger&&(!d.edt1Id||legado&&d.edt1Id===p.root.localId),'TRASLADO_CONFLICTO',409);return {...base,projectId:id,status:'reabierto',revision:d.revision};}
    if(input.action==='trasladoVista')return {...base,status:'vista'};
    tx.create(root,{name:p.root.name,goal:p.root.goal,ownerUid:uid,memberUids:[],schema:1,revision:1,...(legado?{edt1Id:p.root.localId}:{})});
    for(const t of p.tickets)tx.create(root.collection('tickets').doc(t.id),t);
    for(const [i,e] of p.events.entries())tx.create(root.collection('eventos').doc('traslado-'+i),{...e,actorUid:uid});
    tx.create(receipt,{finger,revision:1,projectId:id,at:now()});
    return {...base,projectId:id,status:'creado',revision:1};
   });
   return res.status(200).json(result);
  }catch(e){return res.status(e instanceof EdtError?e.status:503).json({error:e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO'});}
 };
}
