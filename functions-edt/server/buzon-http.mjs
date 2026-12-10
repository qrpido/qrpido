import {createHmac,timingSafeEqual} from 'node:crypto';
import {id,demand,EdtError} from './validate.mjs';
import {crearBuzonPrivadoR7} from '../drive/integrar.mjs';

const CASES={
 NO_AUTORIZADO:[403,'ACCESO_DENEGADO'],ACCESO_DENEGADO:[403,'ACCESO_DENEGADO'],
 NO_AUTENTICADO:[401,'NO_AUTENTICADO'],VERSION_CAMBIO:[409,'FUENTE_CAMBIO'],
 TAMANO_O_VERSION_CAMBIO:[409,'FUENTE_CAMBIO'],HUELLA_DRIVE_NO_COINCIDE:[409,'FUENTE_CAMBIO'],
 ORIGEN_NO_DISPONIBLE:[409,'FUENTE_NO_DISPONIBLE'],VERSION_NO_VERIFICABLE:[409,'FUENTE_NO_DISPONIBLE'],
 HUELLA_DRIVE_INVALIDA:[409,'FUENTE_NO_DISPONIBLE'],CREDENCIAL_NO_DISPONIBLE:[503,'BUZON_NO_CONFIGURADO'],
 CREDENCIAL_EXPIRADA:[503,'BUZON_NO_CONFIGURADO'],PLAN_EXCEDE_LIMITE:[413,'PLAN_EXCEDE_LIMITE'],
 TIPO_DE_ARCHIVO_NO_ADMITIDO:[422,'PLAN_INVALIDO'],JSON_INVALIDO:[422,'PLAN_INVALIDO'],
 UTF8_INVALIDO:[422,'PLAN_INVALIDO'],FORMATO_EDT_INVALIDO:[422,'PLAN_INVALIDO'],
 CRITERIOS_INVALIDOS:[422,'PLAN_INVALIDO'],DEPENDENCIAS_INVALIDAS:[422,'PLAN_INVALIDO'],
 DEPENDENCIA_CIRCULAR:[422,'PLAN_INVALIDO'],DEPENDENCIA_INEXISTENTE:[422,'PLAN_INVALIDO'],
 TICKET_INVALIDO:[422,'PLAN_INVALIDO'],TICKET_DUPLICADO:[422,'PLAN_INVALIDO'],
 TICKETS_INVALIDOS:[422,'PLAN_INVALIDO'],PROYECTO_INVALIDO:[422,'PLAN_INVALIDO'],
 LIMITE_BYTES:[413,'PLAN_EXCEDE_LIMITE'],LIMITE_ESCRITURAS:[413,'PLAN_EXCEDE_LIMITE'],
 TICKET_EXCEDE_PRESUPUESTO:[413,'PLAN_EXCEDE_LIMITE'],
 NUEVA_VERSION_REQUIERE_DECISION:[409,'REVISAR_ORIGINAL'],ORIGINAL_EXISTENTE_REQUIERE_DECISION:[409,'REVISAR_ORIGINAL'],
 REVISION_ORIGINALES_REQUERIDA:[409,'REVISAR_ORIGINAL'],ORIGINAL_NO_VERIFICADO:[409,'REVISAR_ORIGINAL'],
 RECIBO_INCONSISTENTE:[409,'RECIBO_REQUIERE_REVISION']
};
const optionsFor=v=>{
 if(v.status!=='vista')return [];
 const out=[];
 if(v.advertenciaEquivalencia||(!v.originales?.length&&v.originalesSinIdentidadDemostrada?.length))out.push({decision:'version',label:'Crear otra versión sin reemplazar el original'});
 else if(v.originales?.length===0)out.push({decision:'crear',label:'Crear proyecto con este plan'});
 if(!v.advertenciaEquivalencia)for(const originalId of v.originales??[]){
  if(id(originalId))out.push({decision:'vincular',originalId,label:'Vincular al proyecto existente '+originalId});
 }
 return out;
};
const sign=(key,x)=>createHmac('sha256',key).update(x).digest();
function seal(key,p){const payload=Buffer.from(JSON.stringify(p)).toString('base64url');return payload+'.'+sign(key,payload).toString('base64url');}
function open(key,value,scopeId,uid,time){
 demand(typeof value==='string'&&value.length<8192&&/^[\w-]+\.[\w-]+$/.test(value),'INSPECCION_INVALIDA',409);
 const [payload,rawMac]=value.split('.'),mac=Buffer.from(rawMac,'base64url'),correct=sign(key,payload);
 demand(mac.length===correct.length&&timingSafeEqual(mac,correct),'INSPECCION_INVALIDA',409);
 let d;try{d=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'))}catch{throw new EdtError('INSPECCION_INVALIDA',409)}
 demand(d.kind==='edt-drive-preview-v1'&&d.scopeId===scopeId&&d.uid===uid&&Number.isSafeInteger(d.expires)&&d.expires>=time,'INSPECCION_INVALIDA',409);
 return d;
}
const sourceResult=(x)=>{
 demand(x&&['creado','vinculado','reabierto','recuperacion_pendiente'].includes(x.status),'RESULTADO_NO_CONFIRMADO',503);
 if(x.status==='recuperacion_pendiente')return {estado:'recuperacion_pendiente'};
 demand(id(x.projectId),'RESULTADO_NO_CONFIRMADO',503);
 return {estado:x.status,projectId:x.projectId};
};
const read=(buf,allowed)=>{
 demand(buf instanceof Uint8Array&&buf.byteLength>0&&buf.byteLength<=16_384,'SOLICITUD_INVALIDA');
 let d;try{d=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(buf))}catch{throw new EdtError('SOLICITUD_INVALIDA')}
 demand(d&&typeof d==='object'&&!Array.isArray(d)&&Object.keys(d).every(k=>allowed.includes(k))&&id(d.scopeId),'SOLICITUD_INVALIDA');
 return d;
};
/** Nothing is activated by default. Configuration/creation and Drive OAuth writes are deliberately not part of this endpoint. */
export function crearBuzonHttpEdt({enabled=false,key,clock=Date.now,...deps}={}){
 let inbox;
 const isOn=enabled===true;
 if(isOn&&key instanceof Uint8Array&&key.byteLength>=32&&typeof deps.verifyToken==='function'&&deps.db&&typeof deps.serverTimestamp==='function'&&(deps.drive||typeof deps.tokenForDrive==='function'))inbox=crearBuzonPrivadoR7(deps);
 const wrap=(fn,allowed)=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');
  try{
   demand(isOn,'BUZON_DESACTIVADO',503);
   demand(inbox,'BUZON_NO_CONFIGURADO',503);
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   demand(/^application\/json(?:;\s*charset=utf-8)?$/i.test(req.headers['content-type']??''),'TIPO_NO_PERMITIDO',415);
   const authorization=req.headers.authorization;
   demand(typeof authorization==='string'&&authorization.length<=8199&&/^Bearer [A-Za-z0-9_.-]+$/.test(authorization),'NO_AUTENTICADO',401);
   const token=authorization.slice(7);
   let uid;try{uid=(await deps.verifyToken(token,true))?.uid}catch{throw new EdtError('NO_AUTENTICADO',401)}
   demand(typeof uid==='string'&&uid.length>0,'NO_AUTENTICADO',401);
   const d=read(req.rawBody,allowed);
   const x=await fn(d,{token,uid});
   return res.status(200).json(x);
  }catch(e){
   const match=Object.hasOwn(CASES,e?.code)?CASES[e.code]:null;
   if(match)return res.status(match[0]).json({error:match[1]});
   const self=e instanceof EdtError;
   return res.status(self?e.status:503).json({error:self?e.code:'RESULTADO_NO_CONFIRMADO'});
  }
 };
 return {
  inspeccionar:wrap(async({scopeId},context)=>{
   const v=await inbox.preview({scope:scopeId,context});
   if(v.planView.status!=='vista')return sourceResult(v.planView); // read-only, verified receipt.
   const options=optionsFor(v.planView);
   const expires=clock()+5*60*1000;
   const inspeccion=seal(key,{kind:'edt-drive-preview-v1',uid:context.uid,scopeId,expires,sourceVersion:v.sourceVersion,
      sourceSha:v.sourceSha,sourceGeneration:v.sourceGeneration,sourceBindingSha:v.sourceBindingSha,opciones:options.map(({label,...op})=>op)});
   return {estado:'inspeccionado',nombre:v.name,totalTickets:v.count,inspeccion,
    opciones:options.map(({label},i)=>({opcion:i,label})),requiereRevision:Boolean(v.planView.originalesSinIdentidadDemostrada?.length)};
  },['scopeId']),
  confirmar:wrap(async({scopeId,inspeccion,opcion},context)=>{
   const intent=open(key,inspeccion,scopeId,context.uid,clock());
   demand(Number.isSafeInteger(opcion)&&opcion>=0&&opcion<intent.opciones.length,'OPCION_INVALIDA');
   const o=intent.opciones[opcion];
   return sourceResult(await inbox.importConfirmed({scope:scopeId,context,sourceVersion:intent.sourceVersion,
     sourceSha:intent.sourceSha,sourceGeneration:intent.sourceGeneration,sourceBindingSha:intent.sourceBindingSha,decision:o.decision,originalId:o.originalId}));
  },['scopeId','inspeccion','opcion'])
 };
}
