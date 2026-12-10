import { crearHidratadorEdt,crearLeerDriveJson } from './hidratacion.mjs';
import { makeImporter } from '../server/import.mjs';
import { EdtError,id,planFrom } from '../server/validate.mjs';
/**
 * Trusted backend factory only, unregistered by default.
 * Private _driveBinding is written only by an independently authenticated setup flow.
 * Its OAuth grant must already have been granted to this app for the configured file.
 */
export function crearBuzonPrivadoR7({db,verifyToken,serverTimestamp,drive,tokenForDrive}){
 const readers=drive??crearLeerDriveJson({getPerFileToken:tokenForDrive});
 const bindingRef=root=>root.collection('importaciones').doc('_driveBinding');
 const authorized=(root,uid)=>root?.schema===1&&root.ownerUid===uid&&root.migration?.status!=='preparando';
 const field=(snap)=>snap?.exists?snap.data():null;
 const deny=()=>{throw new EdtError('NO_AUTORIZADO',403)};
 async function authorizeBinding(scope,context){
  if(!id(scope)||typeof context?.token!=='string'||context.token.length===0||context.token.length>8192)deny();
  let uid;try{uid=(await verifyToken(context.token,true))?.uid}catch{deny()}
  if(typeof uid!=='string'||!uid)deny();
  return db.runTransaction(async tx=>{
   const root=db.collection('edt_espacios').doc(scope);
   if(!authorized(field(await tx.get(root)),uid))deny();
   const config=field(await tx.get(bindingRef(root)));
   if(config?.ownerUid!==uid)deny();
   return config;
  });
 }
 async function transactImport({scope,context,bytes,decision,originalId,bindingGuard}){
  const guard=async({tx,uid,scopeId,scope:scopeRef})=>{
   const d=field(await tx.get(bindingRef(scopeRef)));
   if(d?.enabled!==true||d.scopeId!==scopeId||d.ownerUid!==uid||d.ownerUid!==bindingGuard.ownerUid||
     d.fileId!==bindingGuard.fileId||d.generation!==bindingGuard.generation)deny();
  };
  return makeImporter({db,verifyToken,serverTimestamp,guard})({token:context.token,scopeId:scope,bytes,decision,originalId});
 }
 return crearHidratadorEdt({authorizeBinding,metadata:readers.metadata,media:readers.media,validate:planFrom,transactImport});
}
