'use strict';
const {createHash}=require('node:crypto');
const planes=require('./planes.json');
function revisado(t){
 const p=Array.isArray(t?.playbooks)?t.playbooks:[];
 return p.some(x=>['aprobada','personalizada'].includes(x?.estado_auditoria)&&String(x.texto||'').trim())&&
   p.every(x=>['aprobada','personalizada','descartada'].includes(x?.estado_auditoria));
}
function estado(uid,s={},sol={},t={},d={},now=Date.now()){
 const pago=Boolean(s.estado==='activa'&&Object.hasOwn(planes,s.plan)&&Number.isSafeInteger(s.hasta)&&s.hasta>now&&(!s.uid||s.uid===uid));
 const numero=String(t.telefono_solicitado||'').replace(/\D/g,'');
 const vinculado=Boolean(t.comercioId===uid&&t.phone_number_id&&t.verificacion_comercio?.estado==='verificado'&&/^\d{8,15}$/.test(numero));
 const revision=revisado(t);
 const disponible=revision&&vinculado&&t.activo===true&&!t.servicio_suspendido&&!t.bot_pausado_global;
 const catalogo=disponible&&t.capacidades?.catalogo_stock===true&&t.capacidades?.preordenes!==false;
 const aprobado=['activo','verificado','aprobado'].includes(d.estado_moderacion);
 const canal=pago&&catalogo&&aprobado?createHash('sha256').update(numero).digest('hex'):'';
 return {canal,revision,vinculado,disponible,catalogo,aprobado,publico:Boolean(canal&&sol.publicar===true),activa:pago,
   plan:pago?s.plan:null,hasta:pago?s.hasta:null,solicitado:sol.plan||null,consentimiento:sol.publicar===true};
}
async function sincronizar(db,uid){
 return db.runTransaction(async tx=>{
  const [s,a,t,d,r]=await Promise.all(['gk_suscripciones','gk_solicitudes','wa_tenants','Directorio','gk_radar'].map(k=>tx.get(db.doc(k+'/'+uid))));
  const e=estado(uid,s.data(),a.data(),t.data(),d.data());
  if(e.publico){if(r.data()?.hasta!==e.hasta)tx.set(r.ref,{hasta:e.hasta})}
  else if(r.exists)tx.delete(r.ref);
  if(d.exists&&(s.exists||d.data().gk_hasta!=null)){
   const campos={gk_canal:e.canal,gk_hasta:e.hasta||0,gk_cupo:e.activa?planes[e.plan].productos:0};
   if(Object.keys(campos).some(k=>d.data()[k]!==campos[k]))tx.update(d.ref,campos);
  }
  const {canal,...vista}=e;
  return vista;
 });
}
module.exports={estado,sincronizar,revisado};
