'use strict';
const {scrypt,randomBytes,timingSafeEqual,createHash}=require('node:crypto');
const derivar=require('node:util').promisify(scrypt);
const {validar,idValido}=require('./pedidos');
function huella(lista){return createHash('sha256').update(JSON.stringify(lista)).digest('hex')}
async function preparar(pin){
 validar(typeof pin==='string'&&/^\d{6,12}$/.test(pin),'PIN_INVALIDO');
 const sal=randomBytes(16).toString('hex');
 return {sal,clave:(await derivar(pin,sal,32)).toString('hex'),fallos:0,bloqueo:0};
}
async function autenticar(db,uid,pin){
 const ref=db.doc('gk_claves/'+uid),d=(await ref.get()).data();
 validar(d?.clave,'CONFIGURAR_PIN');
 validar(!(d.bloqueo>Date.now()),'PIN_BLOQUEADO');
 validar(typeof pin==='string'&&/^\d{6,12}$/.test(pin),'PIN_INVALIDO');
 const ok=timingSafeEqual(await derivar(pin,d.sal,32),Buffer.from(d.clave,'hex'));
 const aprobado=await db.runTransaction(async tx=>{
  const actual=(await tx.get(ref)).data();
  validar(actual?.clave===d.clave&&!(actual.bloqueo>Date.now()),'PIN_BLOQUEADO');
  const fallos=ok?0:actual.fallos+1;
  tx.update(ref,{fallos:fallos>=5?0:fallos,bloqueo:fallos>=5?Date.now()+900000:0});
  return ok;
 });
 validar(aprobado,'PIN_INVALIDO');
 return d.sal;
}
async function confirmar(db,uid,id,hash){
 validar(idValido(id));
 const ref=db.doc('gk_autorizaciones/'+id);
 return db.runTransaction(async tx=>{
  const a=(await tx.get(ref)).data();
  validar(a&&a.uid===uid&&a.vence>Date.now()&&a.estado==='pendiente','SOLICITUD_INVALIDA');
  if(!hash)return {lote:a.lote,huella:a.huella,vence:a.vence};
  validar(hash===a.huella,'HUELLA_DISTINTA');
  tx.update(ref,{estado:'aprobada',fecha:Date.now()});return {aprobada:true};
 });
}
module.exports={autenticar,preparar,huella,confirmar};
if(require.main===module)(async()=>{
 const [uid,accion,id,hash]=process.argv.slice(2);
 validar(idValido(uid)&&['pin','revisar','aprobar'].includes(accion));
 const admin=require('firebase-admin');
 admin.initializeApp({projectId:process.env.GCLOUD_PROJECT||'geo-katu'});
 const db=admin.firestore();
 if(accion==='pin'){
  validar(!process.stdin.isTTY,'USAR_ENTRADA_SEGURA');
  let pin='';for await(const s of process.stdin)pin+=s;
  await db.doc('gk_claves/'+uid).set(await preparar(pin.trim()));
  console.log('PIN actualizado');
 }else console.log(JSON.stringify(await confirmar(db,uid,id,accion==='aprobar'?hash||'invalida':null)));
})().catch(e=>{console.error(e.publicCode||'ERROR_ADMIN');process.exitCode=1});
