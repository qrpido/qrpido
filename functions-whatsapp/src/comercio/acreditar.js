'use strict';
// Uso administrativo exclusivo tras verificar el pago en el proveedor.
const {validar,idValido}=require('./pedidos');
const planes=require('./planes.json');
const {createHash}=require('node:crypto');
async function aplicar(db,[uid,plan,fecha,ref,importe,confirmar]){
  validar(idValido(uid)&&Object.hasOwn(planes,plan)&&idValido(ref)&&ref.length>=6);
  const hasta=Date.parse(fecha);
  validar(hasta>Date.now()&&hasta<=Date.now()+366*86400000&&Number(importe)===planes[plan].cop);
  const pago=db.doc('gk_cobros/'+createHash('sha256').update(ref).digest('hex'));
  return db.runTransaction(async tx=>{
    const [prev,sus,sol,ten,dir]=await Promise.all(['gk_cobros/'+pago.id,'gk_suscripciones/'+uid,'gk_solicitudes/'+uid,'wa_tenants/'+uid,'Directorio/'+uid].map(p=>tx.get(db.doc(p))));
    if(prev.exists){
      validar(prev.data().uid===uid&&prev.data().plan===plan&&prev.data().hasta===hasta,'REFERENCIA_USADA');
      validar(sus.data()?.hasta===hasta && sus.data()?.estado==='activa','PAGO_HISTORICO');
    }
    validar(prev.exists||!sus.exists||sus.data().hasta<hasta,'VIGENCIA_NO_AVANZA');
    validar(sol.data()?.plan===plan&&dir.exists,'SOLICITUD_NO_COINCIDE');
    validar(!ten.exists||!ten.data().comercioId||ten.data().comercioId===uid);
    const {publico,canal}=require('./canal').estado(uid,{plan,hasta,estado:'activa'},sol.data(),ten.data(),dir.data());
    const registro={uid,plan,hasta,cop:Number(importe),fecha:Date.now(),estado:'activa'};
    if(confirmar!=='--confirmar') return {simulacion:true,publico,...registro};
    if(!prev.exists){
      tx.create(pago,registro);
      tx.set(sus.ref,registro);
    }
    tx.update(dir.ref,{gk_canal:canal,gk_hasta:hasta,gk_cupo:planes[plan].productos});
    const geo=db.doc('gk_radar/'+uid);
    if(publico)tx.set(geo,{hasta});else tx.delete(geo);
    return {publico,...registro};
  });
}
if(require.main===module){
  const admin=require('firebase-admin');
  admin.initializeApp({projectId:'geo-katu'});
  aplicar(admin.firestore(),process.argv.slice(2)).then(console.log).catch(e=>{console.error(e.message);process.exitCode=1;});
}
module.exports={aplicar};
