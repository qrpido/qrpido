'use strict';
const {test,after}=require('node:test'),assert=require('node:assert/strict');
const {comercio}=require('../src/comercio/portal');
const {estado,sincronizar}=require('../src/comercio/canal');
const {preparar,confirmar,autenticar}=require('../src/comercio/proteccion');
const {randomUUID}=require('node:crypto');
const t={comercioId:'localA',activo:true,phone_number_id:'111',playbooks:[{texto:'Hola',estado_auditoria:'aprobada'}],telefono_solicitado:'573001234567',verificacion_comercio:{estado:'verificado'},capacidades:{catalogo_stock:true}};
const s={plan:'base',estado:'activa',hasta:Date.now()+86400000};
const directorio={estado_moderacion:'aprobado'};
test('Radar requiere titular, plan, opt-in, verificación, línea y catálogo',()=>{
 const ok=(tenant,plan=s,publicar=true)=>estado('localA',plan,{publicar},tenant,directorio).publico;
 assert(ok(t));assert(!ok(t,s,false));assert(!ok(t,{...s,hasta:0}));
 for(const item of [{playbooks:[]},{playbooks:[...t.playbooks,{estado_auditoria:'pendiente'}]},{activo:false},{phone_number_id:''},{comercioId:'localB'},{servicio_suspendido:true},{bot_pausado_global:true},{capacidades:{}},{verificacion_comercio:{}}])assert(!ok({...t,...item}));
});
test('Horario en Colombia y rango sin interpretación dudosa',()=>{
 const {horario}=require('../src/comercio/mostrador');
 const h=hr=>horario({config:{horarios:'Diario 08:00 a 18:00'}},Date.parse('2026-12-01T'+hr+':00-05:00')).text;
 assert.match(h('08:00'),/abiertos/);assert.match(h('18:00'),/cerrados/);
 assert.doesNotMatch(horario({config:{horarios:'Lun a vie con cita'}},Date.now()).text,/abiertos|cerrados/);
});
test('Preferencia de plan sobrevive al guardado local',async()=>{
 const {guardarEstadoOnboarding}=await import('../../public/katu/katu-blueprints.mjs');
 assert.equal(guardarEstadoOnboarding({preferidoGK:'escala'}).preferidoGK,'escala');
 assert.equal(guardarEstadoOnboarding({preferidoGK:'otro'}).preferidoGK,'base');
});
if(!process.env.FIRESTORE_EMULATOR_HOST)test('Integración GK44',{skip:true},()=>{});
else{
 assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^127\.0\.0\.1:\d+$/);
 assert.match(process.env.GCLOUD_PROJECT,/^demo-/);
 const app=require('firebase-admin').initializeApp({projectId:process.env.GCLOUD_PROJECT},'gk44');
 const db=app.firestore();after(()=>app.delete());
 async function crear(){
  const uid='c'+randomUUID(),dir=db.doc('Directorio/'+uid),wa=db.doc('wa_tenants/'+uid);
  await Promise.all([dir.set(directorio),wa.set({...t,comercioId:uid}),db.doc('gk_suscripciones/'+uid).set(s)]);
  return {uid,dir,wa,api:b=>comercio(db,uid,b)};
 }
 test('Las reglas exigen el servicio de altas y mantienen privado el PIN',async()=>{
   const {uid}=await crear();
   const base='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+process.env.GCLOUD_PROJECT+'/databases/(default)/documents/';
   const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
   const token=enc({alg:'none',typ:'JWT'})+'.'+enc({sub:uid,user_id:uid,aud:process.env.GCLOUD_PROJECT,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+600,firebase:{sign_in_provider:'password'}})+'.';
   const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
   const r=await fetch(base+'Directorio/'+uid+'/productos/otro',{headers,method:'PATCH',body:JSON.stringify({fields:{nombre:{stringValue:'Pan'},precio:{integerValue:'1200'}}})});
   assert.equal(r.status,403);
   await db.doc('gk_claves/'+uid).set({privado:true});
   assert.equal((await fetch(base+'gk_claves/'+uid,{headers})).status,403);
 });
 test('Se pausa el canal al vencer el plan o faltar revisión',async()=>{
   const {uid,wa}=await crear(),pid=randomUUID();
   await wa.update({phone_number_id:pid});await sincronizar(db,uid);
   const resolve=()=>require('../src/security/tenantGate').resolverTenantActivo(db,pid);
   assert((await resolve()).ok);
   await wa.update({playbooks:[]});assert.equal((await resolve()).codigo,'REVISION_PENDIENTE');
   await wa.update({playbooks:t.playbooks});
   await db.doc('gk_suscripciones/'+uid).update({hasta:1});
   assert.equal((await resolve()).codigo,'PLAN_INACTIVO');
 });
 test('Cambio de permiso y suspensión retiran el pin y deshabilitan canal',async()=>{
  const {uid,wa,api,dir}=await crear();
  const req=publicar=>api({accion:'solicitar',plan:'base',publicar});
  assert((await req(true)).publico);assert(!(await req(false)).publico);
  assert((await api({accion:'visibilidad',publicar:true})).publico);
  assert(!(await api({accion:'visibilidad',publicar:false})).publico);
  await req(true);await wa.update({servicio_suspendido:true});await sincronizar(db,uid);
  assert(!(await db.doc('gk_radar/'+uid).get()).exists);assert.equal((await dir.get()).data().gk_canal,'');
 });
 test('Lote con PIN, aprobación por huella, uso único y copia anterior',async()=>{
  const {uid,dir,api}=await crear();
  const pin='876543';await db.doc('gk_claves/'+uid).set(await preparar(pin));
  for(const id of ['a','b'])await dir.collection('productos').doc(id).set({nombre:'Café',precio:10,stock_actual:2});
  const {filas}=await api({accion:'leer',ids:['a','b']});
  const req={accion:'editar',pin,cambios:filas.map(f=>({id:f[0],rev:f[4],set:{precio:11}}))};
  await assert.rejects(api({...req,pin:'123456'}),/PIN_INVALIDO/);
  const r=await api(req);req.autorizacion=r.pendiente;
  await assert.rejects(api(req),/APROBACION_PENDIENTE/);
  await assert.rejects(confirmar(db,uid,r.pendiente,'otra'),/HUELLA_DISTINTA/);
  await confirmar(db,uid,r.pendiente,r.huella);
  const otro=structuredClone(req);otro.cambios[0].set.precio=22;
  await assert.rejects(api(otro),/APROBACION_PENDIENTE/);
  const cierre=await api(req);assert.equal(cierre.actualizados,2);
  assert.equal((await db.doc('gk_auditoria/'+cierre.recibo).get()).data().antes[0].precio,10);
  await assert.rejects(api(req),/APROBACION_PENDIENTE/);
 });
 test('Bloqueo por cinco PIN incorrectos',async()=>{
  const {uid}=await crear();await db.doc('gk_claves/'+uid).set(await preparar('654321'));
  for(let i=0;i<5;i++)await assert.rejects(autenticar(db,uid,'111111'),/PIN_INVALIDO/);
  await assert.rejects(autenticar(db,uid,'654321'),/PIN_BLOQUEADO/);
 });
 test('Cupo base, alta idempotente y agotamiento de la última plaza',async()=>{
  const {dir,api}=await crear(),col=dir.collection('productos'),batch=db.batch();
  for(let i=0;i<99;i++)batch.set(col.doc('p'+i),{nombre:'Pan',precio:100});
  await batch.commit();
  const alta=id=>api({accion:'alta',id,producto:{nombre:'Pan',precio:100}});
  const res=await Promise.allSettled([alta('uno'),alta('dos')]);
  assert.equal(res.filter(x=>x.status==='fulfilled').length,1);
  assert.match(res.find(x=>x.status==='rejected').reason.message,/CUPO_PRODUCTOS/);
  assert((await alta(res[0].status==='fulfilled'?'uno':'dos')).updateTime);
  assert.equal((await col.get()).size,100);
 });
 test('Solo retorna el producto con stock modificado y detecta borrados',async()=>{
  const {dir,api}=await crear(),col=dir.collection('productos');
  const ids=['p1','p2','p3'];for(const id of ids)await col.doc(id).set({nombre:'Pan',precio:100,stock_actual:5});
  const consultar=versiones=>api({accion:'leer',ids,versiones});
  const versiones=(await consultar(['','',''])).filas.map(f=>f[5]);
  assert.equal((await consultar(versiones)).filas.length,0);
  await col.doc('p2').update({stock_actual:1});await col.doc('p3').delete();
  const r=await consultar(versiones);assert.deepEqual(r.filas.map(f=>f[0]),['p2']);assert.deepEqual(r.ausentes,['p3']);
 });
 test('Mostrador resuelve abreviatura y ofrece opciones reales sin reservar',async()=>{
  const {uid,dir}=await crear();
  await dir.collection('productos').doc('pan').set({nombre:'Pan',precio:2400,stock_actual:3});
  const route=require('../src/v11/router').router({db});
  const tenant={...t,comercioId:uid,reservasGK:true};
  const r=await route(tenant,'tienn torta',false,{chat:'1'});
  assert.match(r.text,/Pan/);assert.match(r.text,/No encontramos/);
  const r2=await route(tenant,'torta',false,{chat:'1',draft:r.draft});
  assert.match(r2.text,/asesor/);assert.equal(r2.interactive.action.buttons.length,3);
  assert.equal((await dir.collection('productos').doc('pan').get()).data().stock_reservado,undefined);
 });
}
test('WMS envía el alta del titular al servicio de cupos y guarda revisión',async()=>{
 const w=await import('../../public/katu/katu-nube.mjs');
 let raw='[]';const storage={getItem:()=>raw,setItem:(_,s)=>raw=s};
 w.encolarOperacionWms({tipo:'producto_upsert',id:'pan',payload:{id:'pan',nombre:'Pan',precio:1100,stockPiso:3}},storage);
 let alta;
 const r=await w.drenarColaWmsNube({storage,sesionOverride:{uid:'A',token:'demo'},fetchImpl:async(url,o)=>{
   if(url!=='/api/wa/v11/comercio')return {ok:false,status:403};
   alta=JSON.parse(o.body);return {ok:true,json:async()=>({updateTime:'revision'})};
 }});
 assert.equal(alta.accion,'alta');assert.equal(alta.producto.stock_actual,3);assert.equal(alta.producto.precio,1100);
 assert.equal(r.revisiones.get('pan'),'revision');assert.equal(r.pendientes,0);
});
