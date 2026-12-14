import {digest,demand,EdtError,validText,bytesFrom} from './validate.mjs';
const classes=new Set(['Negocio','Crear web','Contenido','Organización','Otro']);
const read=x=>x?.exists?x.data():null;
const bodyBytes=(raw)=>{
 const bytes=bytesFrom(raw,16384);
 try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}
 catch{throw new EdtError('SOLICITUD_INVALIDA')}
};
export function makePortalEdt({db,verifyToken,serverTimestamp,enabled=false}){
 const roots=db.collection('edt_espacios');
 async function identify(req){
   demand(enabled,'NO_HABILITADO',404);
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   const auth=req.headers.authorization;
   demand(typeof auth==='string'&&/^Bearer [\w.-]{1,8192}$/.test(auth),'NO_AUTENTICADO',401);
   let uid;try{uid=(await verifyToken(auth.slice(7),true))?.uid}catch{}
   demand(validText(uid,128),'NO_AUTENTICADO',401);
   return uid;
 }
 const wrap=fn=>async(req,res)=>{
   res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
   try{const uid=await identify(req);return res.status(200).json(await fn(uid,req));}
   catch(e){return res.status(e instanceof EdtError?e.status:503).json({error:e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO'});}
 };
 const openFor=(d,uid)=>d?.schema===1&&d.ownerUid===uid&&d.migration?.status!=='preparando';
 return {
  list:wrap(async(uid)=>{
   const q=await roots.where('ownerUid','==',uid).limit(51).get();
   return {projects:q.docs.filter(s=>openFor(s.data(),uid)).slice(0,50).map(s=>({id:s.id,name:s.data().name})),limit:q.docs.length>50};
  }),
  create:wrap(async(uid,req)=>{
   demand(req.headers['content-type']==='application/json','TIPO_NO_PERMITIDO',415);
   return createFor({db,serverTimestamp},uid,bodyBytes(req.rawBody));
  })
 };
}
export async function createFor({db,serverTimestamp},uid,p){
   const roots=db.collection('edt_espacios');
   const openFor=(d,owner)=>d?.schema===1&&d.ownerUid===owner&&d.migration?.status!=='preparando';
   demand(p&&typeof p==='object'&&!Array.isArray(p)&&Object.keys(p).sort().join(',')==='activity,draftId,goal,success','SOLICITUD_INVALIDA');
   demand(typeof p.draftId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(p.draftId),'BORRADOR_INVALIDO');
   demand(classes.has(p.activity)&&validText(p.goal,1800)&&typeof p.success==='string'&&p.success.length<=1000,'RESPUESTAS_INVALIDAS');
   const name=p.goal.trim().slice(0,100);
   const id='alta-'+digest(JSON.stringify(['edt-alta-v1',uid,p.draftId])).slice(0,48);
   const fingerprint=digest(JSON.stringify([p.activity,p.goal,p.success]));
   const ref=roots.doc(id),receipt=ref.collection('importaciones').doc('_altaPortal');
   return await db.runTransaction(async tx=>{
     const current=read(await tx.get(ref)), journal=read(await tx.get(receipt));
     if(current||journal){
       demand(openFor(current,uid)&&journal?.uid===uid,'RESULTADO_NO_CONFIRMADO',409);
       demand(journal.fingerprint===fingerprint,'BORRADOR_YA_CONFIRMADO',409);
       return {projectId:id,status:'reabierto'};
     }
     const criteria=p.success.trim()?[p.success]:['Acordar con el propietario cómo verificar el resultado.'];
     const goal='Actividad: '+p.activity+'\nObjetivo: '+p.goal+'\n'+(p.success.trim()?'Se considera logrado cuando: '+p.success:'Resultado verificable: por acordar con el propietario.');
     tx.create(ref, {
   mailbox: { provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', autoSync: true, cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 }, dirty: false, lastSyncAt: null },ownerUid:uid,memberUids:[],name,goal,schema:1,revision:1});
     tx.create(ref.collection('tickets').doc('diagnostico'),{id:'diagnostico',title:'Aclarar alcance y primer paso',goal,mission:'Diagnóstico inicial',state:'pendiente',rev:0,criteria,deps:[],checks:[],notes:'',proof:''});
     tx.create(ref.collection('eventos').doc('alta-inicial'),{actorUid:uid,ticket:'diagnostico',event:'Proyecto nuevo desde Inicio de EDT',at:new Date().toISOString()});
     tx.create(receipt,{version:1,uid,fingerprint,at:serverTimestamp()});
     return {projectId:id,status:'creado'};
   });
}
