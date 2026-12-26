'use strict';
const {test,after}=require('node:test'),assert=require('node:assert/strict');
const {reservar,caja,vencer,modificarChat,pedidoWeb}=require('../src/comercio/pedidos');
const {randomUUID}=require('crypto');
if(!process.env.FIRESTORE_EMULATOR_HOST)test('GK43 requiere emulador',{skip:true},()=>{});
else{
assert.match(process.env.FIRESTORE_EMULATOR_HOST,/^127\.0\.0\.1:\d+$/);
assert.match(process.env.GCLOUD_PROJECT,/^demo-/);
const app=require('firebase-admin').initializeApp({projectId:process.env.GCLOUD_PROJECT},'gk43');
const db=app.firestore();after(()=>app.delete());
async function tienda(n=2){
 const uid='t'+randomUUID(),prod=db.doc('Directorio/'+uid+'/productos/pan');
 await db.doc('Directorio/'+uid).set({nombre:'Pan'});
 await db.doc('gk_suscripciones/'+uid).set({estado:'activa',plan:'base',hasta:Date.now()+86400000});
 await prod.set({precio:1000,stock_actual:n,nombre:'Pan'});
 const compra=(nonce,q=1)=>reservar({db,uid,chat:'cliente',nonce,lineas:[['pan',q,1000]]});
 return {uid,prod,compra};
}
const venta={total:1000,metodos_pago_split:[{metodo:'EFECTIVO',monto:1000}],productos:[{id_prod:'pan',cantidad:1,subtotal:1000,precio:1000}]};
test('Stock 2, cinco compradores en paralelo y liberación por chat',async()=>{
 const {uid,prod,compra}=await tienda();
 const r=await Promise.allSettled([1,2,3,4,5].map(n=>compra('n'+n)));
 assert.equal(r.filter(x=>x.status==='fulfilled').length,2);
 for(const e of r.filter(x=>x.status==='rejected'))assert.equal(e.reason.publicCode,'SIN_EXISTENCIAS');
 const id=r.find(x=>x.value).value.preordenId;
 assert.equal((await prod.get()).data().stock_reservado,2);
 assert(!await modificarChat(db,uid,'ajeno',id,null));
 assert(await modificarChat(db,uid,'cliente',id,null));
 assert(!await modificarChat(db,uid,'cliente',id,null));
 assert.equal((await prod.get()).data().stock_reservado,1);
});
test('Dedupe, dos cajeros, permisos, reintento y ticket único',async()=>{
 const {uid,prod,compra}=await tienda();
 const [a,b]=await Promise.all([compra('r'),compra('r')]);
 assert.equal(a.preordenId,b.preordenId);
 assert.equal((await prod.get()).data().stock_reservado,1);
 const op={id:a.preordenId,clave:'abc123',accion:'tomar'};
 await assert.rejects(caja(db,uid,op,'emp01'),/SIN_PERMISO/);
 const emp=db.doc('Directorio/'+uid+'/Equipo/emp01');
 await emp.set({activo:true,permisos:{cajaWhatsApp:true}});
 assert.equal((await caja(db,uid,{accion:'listar'},'emp01')).pedidos.length,1);
 await caja(db,uid,op,'emp01');
 await assert.rejects(caja(db,uid,op),/EN_OTRA_CAJA/);
 const sell=(v=venta)=>caja(db,uid,{...op,accion:'cerrar',venta:v},'emp01');
 await assert.rejects(sell({...venta,total:10}),/TOTAL_DISTINTO/);
 await emp.update({activo:false});await assert.rejects(sell(),/SIN_PERMISO/);
 await emp.update({activo:true});
 const r=await Promise.all([sell(),sell(),sell()]);
 assert.equal(r.filter(x=>x.repetido).length,2);
 const x=(await prod.get()).data();
 assert.equal(x.stock_actual,1);assert.equal(x.stock_reservado,0);
 const tickets=await db.collection('Directorio/'+uid+'/Ventas_POS').get();
 assert.equal(tickets.size,1);assert.equal(tickets.docs[0].data().despacho_fiscal.payload_canonico.totales.total_pagar,1000);
});
test('Vencimiento en caja, sin venta posterior ni doble liberación',async()=>{
 const {uid,prod,compra}=await tienda();
 const id=(await compra('e')).preordenId;
 await caja(db,uid,{id,clave:'aa',accion:'tomar'});
 await db.doc('wa_preordenes/'+id).update({vence:1});
 await assert.rejects(caja(db,uid,{id,clave:'aa',accion:'cerrar',venta}),/RESERVA_VENCIDA/);
 assert.equal(await vencer(db),1);assert.equal(await vencer(db),0);
 assert((await caja(db,uid,{id,clave:'aa',accion:'estadoCaja'})).terminal);
 await assert.rejects(caja(db,uid,{id,clave:'bb',accion:'estadoCaja'}),/NO_ASIGNADO/);
 assert.equal((await prod.get()).data().stock_reservado,0);
});
test('Fallo en segunda línea no reserva la primera. Pesable y nota',async()=>{
 const {uid,prod}=await tienda();
 await assert.rejects(reservar({db,uid,chat:'cliente',nonce:'x',lineas:[['pan',1,1000],['otro',1,900]]}));
 assert.equal((await prod.get()).data().stock_reservado,undefined);
 await prod.update({es_pesable:true});
 const r=await pedidoWeb({db,tenant:{comercioId:uid,capacidades:{catalogo_stock:true}},chat:'abc',message:'Pedido GEOKATU 123456789abcdef012345678\npan:0.375:1000\nSin sal'});
 assert.match(r.text,/375/);assert.equal((await prod.get()).data().stock_reservado,0.375);
});
test('Reglas de producto, dueño, otra cuenta, saldo y bloqueo de reserva',async()=>{
 const {uid,prod,compra}=await tienda();await compra('r');
 const url='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+process.env.GCLOUD_PROJECT+'/databases/(default)/documents/'+prod.path;
 async function patch(user,key,n){
   const enc=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
   const token=enc({alg:'none',typ:'JWT'})+'.'+enc({sub:user,user_id:user,aud:process.env.GCLOUD_PROJECT,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+600,firebase:{sign_in_provider:'password'}})+'.';
   const r=await fetch(url+'?updateMask.fieldPaths='+key,{method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({fields:{[key]:{integerValue:String(n)}}})});return r.status;
 }
 assert.equal(await patch(uid,'stock_actual',1),200);
 assert.equal(await patch(uid,'stock_actual',0),403);
 assert.equal(await patch(uid,'stock_reservado',0),403);
 assert.equal(await patch('intruso','stock_actual',3),403);
});
}
