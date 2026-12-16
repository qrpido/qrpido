// GK-58 · Contrato universal de almacenamiento

function exigir(ok,code){
 if(!ok)throw new Error(code);
}

const id=x=>
 typeof x==='string'&&
 /^[a-zA-Z0-9_-]{1,128}$/.test(x);

const revision=x=>
 typeof x==='string'&&
 x.trim().length>0&&x.length<=512;


// GK58-C2 · Registro universal de proveedores
export const catalogoEDT=Object.freeze([
 ['dispositivo','sqlite','indexeddb','usb','sd'],
 ['nube','drive','onedrive','dropbox','box','s3','r2','b2'],
 ['propio','webdav','nextcloud','nas'],
 ['geokatu','firestore']
].flatMap(([grupo,...ids])=>
 ids.map(provider=>Object.freeze({
  provider,
  grupo,
  tipo:grupo==='dispositivo'?'dispositivo':'red'
 }))
))

export function prepararOperacion(ctx,destino,op){
 const ficha=catalogoEDT.find(
  x=>x.provider===destino?.provider
 );

 exigir(ficha,'PROVEEDOR_DESCONOCIDO');

 exigir(
  ficha.tipo===destino.tipo,
  'TIPO_INCOMPATIBLE'
 );


 exigir(ctx&&destino&&op,'DATOS_INVALIDOS');

 exigir(
  id(ctx.accountId)&&
  ctx.accountId===destino.accountId,
  'CUENTA_INVALIDA'
 );

 exigir(
  id(ctx.projectId)&&
  ctx.projectId===destino.projectId,
  'PROYECTO_INVALIDO'
 );

 exigir(
  ['local','conectado'].includes(ctx.mode),
  'MODO_INVALIDO'
 );

 exigir(
  ['dispositivo','red'].includes(destino.tipo)&&
  id(destino.provider)&&
  id(destino.bindingId),
  'DESTINO_INVALIDO'
 );

 exigir(
  ctx.mode!=='local'||destino.tipo==='dispositivo',
  'RED_PROHIBIDA'
 );

 exigir(destino.enabled===true,'DESCONECTADO');

 exigir(
  ['leer','crear','actualizar'].includes(op.accion)&&
  Array.isArray(destino.capacidades)&&
  destino.capacidades.includes(op.accion),
  'OPERACION_NO_ADMITIDA'
 );

 exigir(id(op.operationId),'OPERACION_INVALIDA');

 if(op.accion==='crear'){
  exigir(
   destino.rev===null&&op.expectedRev===null,
   'CONFLICTO'
  );
 }

 if(op.accion==='actualizar'){
  exigir(
   revision(op.expectedRev)&&
   op.expectedRev===destino.rev,
   'CONFLICTO'
  );
 }

 const {
  accountId,projectId,provider,bindingId
 }=destino;

 return Object.freeze({
  accountId,
  projectId,
  provider,
  bindingId,
  accion:op.accion,
  operationId:op.operationId,
  expectedRev:op.accion==='leer'
   ?null:op.expectedRev
 });
}

export function verificarEscritura(solicitud,recibo){

 exigir(
  ['crear','actualizar'].includes(solicitud?.accion)&&
  recibo?.written===true,
  'SIN_CONFIRMACION'
 );

 for(const k of [
  'accountId','projectId','provider',
  'bindingId','operationId'
 ]){
  exigir(
   id(solicitud[k])&&solicitud[k]===recibo[k],
   'RECIBO_AJENO'
  );
 }

 exigir(revision(recibo.rev),'REVISION_INVALIDA');

 return Object.freeze({
  confirmed:true,
  rev:recibo.rev,
  operationId:solicitud.operationId
 });
}
