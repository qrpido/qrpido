import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
import {bytesFrom,demand,EdtError,validText} from './validate.mjs';

const bridgeRe=/^br_[a-f0-9]{16}$/;
const read=s=>s?.exists?s.data():null;
const aesKey=master=>createHash('sha256').update(String(master)).digest();

export function sealSecret(plainHex,master){
 const iv=randomBytes(12);
 const c=createCipheriv('aes-256-gcm',aesKey(master),iv);
 const data=Buffer.concat([c.update(plainHex,'utf8'),c.final()]);
 return {iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),data:data.toString('base64')};
}

export function openSecret(box,master){
 const d=createDecipheriv('aes-256-gcm',aesKey(master),Buffer.from(box.iv,'base64'));
 d.setAuthTag(Buffer.from(box.tag,'base64'));
 return Buffer.concat([d.update(Buffer.from(box.data,'base64')),d.final()]).toString('utf8');
}

async function resolveUid(req,d){
 const h=String(req.headers?.authorization||'');
 demand(h.startsWith('Bearer '),'NO_AUTENTICADO',401);
 const token=h.slice(7).trim();
 demand(token.length>20,'NO_AUTENTICADO',401);
 const fn=d.verifyIdToken||d.verifyToken||(d.auth?.verifyIdToken?t=>d.auth.verifyIdToken(t):null);
 demand(typeof fn==='function','AUTH_NO_DISPONIBLE',503);
 try{
  const dec=await fn(token);
  demand(typeof dec?.uid==='string'&&dec.uid,'NO_AUTENTICADO',401);
  return dec.uid;
 }catch(e){
  if(e instanceof EdtError)throw e;
  throw new EdtError('NO_AUTENTICADO',401);
 }
}

export function makePuenteLlaves({db,masterSecret,enabled=false,clock=Date.now,...d}){
 const col=db.collection('edt_puente_llaves');

 return async (req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try{
   demand(enabled&&typeof masterSecret==='string'&&masterSecret.length>=32,'PUENTE_NO_HABILITADO',404);
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   demand(req.headers['content-type']==='application/json','TIPO_NO_PERMITIDO',415);

   const uid=await resolveUid(req,d);
   const raw=bytesFrom(req.rawBody,8192);
   let p;
   try{p=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw));}catch{throw new EdtError('SOLICITUD_INVALIDA');}
   const now=clock();

   if(p?.op==='crear'){
    const label=typeof p.label==='string'&&p.label.trim()?p.label.trim().slice(0,60):'Mi puente Drive';
    demand(validText(label,60),'ETIQUETA_INVALIDA');
    const bridgeId='br_'+randomBytes(8).toString('hex');
    const secret=randomBytes(32).toString('hex');
    await col.doc(bridgeId).set({uid,label,active:true,createdAt:now,enc:sealSecret(secret,masterSecret)});
    return res.status(200).json({ok:true,bridgeId,secret,label,createdAt:now});
   }

   if(p?.op==='listar'){
    const snap=await col.where('uid','==',uid).limit(20).get();
    const llaves=snap.docs.map(doc=>{
     const x=doc.data()||{};
     return {bridgeId:doc.id,label:x.label||'',active:Boolean(x.active),createdAt:x.createdAt||0,revokedAt:x.revokedAt||null};
    });
    return res.status(200).json({ok:true,llaves});
   }

   if(p?.op==='revocar'){
    demand(typeof p.bridgeId==='string'&&bridgeRe.test(p.bridgeId),'BRIDGE_ID_INVALIDO');
    const ref=col.doc(p.bridgeId);
    const doc=read(await ref.get());
    demand(doc,'LLAVE_NO_ENCONTRADA',404);
    demand(doc.uid===uid,'SIN_PERMISO',403);
    await ref.update({active:false,revokedAt:now});
    return res.status(200).json({ok:true,bridgeId:p.bridgeId,active:false,revokedAt:now});
   }

   throw new EdtError('OPERACION_NO_PERMITIDA');
  }catch(e){
   if(!(e instanceof EdtError))console.error('EDT_PUENTE_LLAVES_503',e);
   const status=e instanceof EdtError?e.status:503;
   const code=e instanceof EdtError?e.code:'RESULTADO_NO_CONFIRMADO';
   return res.status(status).json({ok:false,error:code});
  }
 };
}
