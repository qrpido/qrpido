'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {activa,cambios,comercio,producto}=require('../src/comercio/portal');
const {aplicar}=require('../src/comercio/acreditar');
const {router}=require('../src/v11/router');
const {cerrarVentaIdempotente}=require('../src/v12/commercialEngine');
const {disponible,paginaProductos}=require('../src/comercio/inventario');
const {caja}=require('../src/comercio/pedidos');
const {Transaction,Firestore}=require('firebase-admin/firestore');
const tienda='tienda01', path='Directorio/'+tienda;
function mock(){
  const data=new Map([[path,{estado_moderacion:'aprobado'}],[path+'/productos/cafe',{nombre:'Café',stock_piso:6,stock_total:24,precio:4000}],
    ['gk_suscripciones/'+tienda,{estado:'activa',plan:'base',hasta:Date.now()+500000}]]);
  const doc=p=>({path:p,set:async o=>data.set(p,o),id:p.split('/').pop(),collection:c=>col(p+'/'+c),get:async()=>({exists:data.has(p),ref:doc(p),id:doc(p).id,data:()=>data.get(p)})});
  const col=p=>({doc:(id='auto')=>doc(p+'/'+id)});
  const db={doc,collection:col,data,runTransaction:async fn=>{
    const writes=[];
    const update=(d,o)=>writes.push(()=>data.set(d.path,{...data.get(d.path),...o}));
    const out=await fn({get:d=>{assert.equal(writes.length,0);return d.get()},update,set:update,create:(d,o)=>{assert(!data.has(d.path));update(d,o)},delete:d=>writes.push(()=>data.delete(d.path))});
    writes.forEach(f=>f());return out;
  }};
  return db;
}
const mensaje='Pedido GEOKATU 123456789abcdef012345678\ncafe:2:4000';
const enviar=(db,texto=mensaje,sim=false)=>router({db,key:()=>''})({comercioId:tienda,capacidades:{catalogo_stock:true}},texto,sim,{chat:'chat01'});
const orden=db=>[...db.data.keys()].find(k=>k.startsWith('wa_preordenes/'));
test('WMS y POS: piso, bodega, reserva, baja y agotado manual',async()=>{
  const {serializarProductoWmsFirestore}=await import('../../public/katu/katu-nube.mjs');
  const datos=serializarProductoWmsFirestore({id:'cafe',stockPiso:6,stockBodega:18}).fields;
  const p=Object.fromEntries(Object.entries(datos).map(([k,v])=>[k,Object.values(v)[0]]));
  assert.equal(p.stock_actual,24);
  assert.equal(disponible(p),6);assert.equal(disponible({...p,stock_reservado:2}),4);
  assert.equal(disponible({...p,vender_bodega:true}),24);
  for(const k of ['agotado','eliminado','agotado_manual'])assert.equal(disponible({...p,[k]:true}),0);
  assert.equal(disponible({stock_actual:5,agotado:true}),0);
  assert.equal(disponible({}),0);
});
test('La lista de planes coincide con el servidor y expira en el límite',async()=>{
  assert.deepEqual((await import('../../public/katu/planes.mjs')).planes,require('../src/comercio/planes.json'));
  assert(!activa({plan:'base',estado:'activa',hasta:5},5));
  assert(!activa({plan:'gratis',estado:'activa',hasta:100},5));
});
test('Solicitud y simulación de cobro no activan. Acreditación idempotente y radar con permiso',async()=>{
  const db=mock();db.data.delete('gk_suscripciones/'+tienda);
  db.data.set('wa_tenants/'+tienda,{activo:true,comercioId:tienda,phone_number_id:'123456789',playbooks:[{texto:'Hola',estado_auditoria:'aprobada'}],verificacion_comercio:{estado:'verificado'},capacidades:{catalogo_stock:true},telefono_solicitado:'573001234567'});
  const args=[tienda,'base',new Date(Date.now()+86400000).toISOString(),'pago01','80000'];
  assert.equal((await comercio(db,tienda,{accion:'solicitar',plan:'base',publicar:true})).activa,false);
  await aplicar(db,args);assert(!db.data.has('gk_radar/'+tienda));
  await aplicar(db,[...args,'--confirmar']);await aplicar(db,[...args,'--confirmar']);
  assert(db.data.has('gk_radar/'+tienda));assert.equal(db.data.get(path).gk_canal.length,64);
  assert.equal([...db.data.keys()].filter(k=>k.startsWith('gk_cobros/')).length,1);
});
test('Carrito por router, reenvío, titular correcto, dos cajas y rechazo de ticket sin venta',async()=>{
  const db=mock();const r=await enviar(db);assert.match(r.text,/8.000/);
  await enviar(db);assert.equal([...db.data.keys()].filter(k=>k.startsWith('wa_preordenes/')).length,1);
  const id=orden(db).split('/')[1],pedido={id,accion:'tomar',clave:'caja01'};
  await assert.rejects(caja(db,'otra',pedido));
  const t=await caja(db,tienda,pedido);assert.equal(t.items[0].cantidad,2);
  await assert.rejects(caja(db,tienda,{...pedido,clave:'caja02'}));
  await assert.rejects(caja(db,tienda,{...pedido,accion:'registrar',ticket:'t001'}),/CIERRE_INVALIDO/);
  await caja(db,tienda,{...pedido,accion:'liberar'});
  assert.equal(db.data.get(orden(db)).estado,'pendiente_confirmacion');
});
test('No se acepta precio alterado, falta de stock, repetición de ID o simulación persistente',async()=>{
  for(const m of ['cafe:2:1','cafe:7:4000','cafe:2:4000,cafe:1:4000']){
    const db=mock();await enviar(db,mensaje.replace('cafe:2:4000',m));assert(!orden(db));
  }
  const db=mock();await enviar(db,mensaje,true);assert(!orden(db));
});
test('Edición optimista, auditoría y rechazo de rebajas críticas',async()=>{
  const db=mock(),ref=db.doc(path+'/productos/cafe');
  const rev=producto(await ref.get())[4];
  db.data.set('gk_claves/'+tienda,await require('../src/comercio/proteccion').preparar('123456'));
  const aplicar=precio=>comercio(db,tienda,{accion:'editar',pin:'123456',cambios:[{id:'cafe',rev,set:{precio}}]});
  await assert.rejects(aplicar(1000));await aplicar(5000);await assert.rejects(aplicar(4800));
  assert(db.data.has('gk_auditoria/auto'));assert.equal(db.data.get(ref.path).precio,5000);
  for(const set of [{stock:1},{imagen:'http://localhost'},{precio:0}])assert.throws(()=>cambios({id:'cafe',rev,set}));
});
test('Cierre con pedido y cita usa Transaction real, lecturas simuladas y sin commit',async()=>{
  const db=new Firestore({projectId:'demo-gk'});
  const tx=new Transaction(db,'prueba');
  let lecturas=0;
  tx.get=async ref=>{assert.equal(tx._writeBatch._ops.length,0);lecturas++;return {exists:lecturas>1,data:()=>({comercioId:tienda})}};
  db.runTransaction=fn=>fn(tx);
  await cerrarVentaIdempotente({db,comercioId:tienda,orderId:'ordenA',referenceCode:'refA',montoPesos:8000,slotKey:'slot1'});
  assert.equal(lecturas,4);assert(tx._writeBatch._ops.length>=4);
});
test('Consulta directa de producto evita descargar el catálogo',async()=>{
  const db=mock();const r=await paginaProductos(db.doc(path),'cafe');assert.equal(r.docs[0].data().precio,4000);
});
test('WMS sólo toca existencias en movimiento y conserva precio e imagen',async()=>{
  const w=await import('../../public/katu/katu-nube.mjs');
  let raw='[]';const storage={getItem:()=>raw,setItem:(_,v)=>raw=v};
  w.encolarOperacionWms({tipo:'producto_upsert',id:'cafe',soloStock:true,payload:{id:'cafe',revisionNube:'rev1',precio:4000,stockPiso:3}},storage);
  let actual;
  const res=await w.drenarColaWmsNube({storage,sesionOverride:{uid:tienda,token:'test'},fetchImpl:async(url,o)=>{actual={url,campos:JSON.parse(o.body).fields};return {ok:true,json:async()=>({updateTime:'rev2'})}}});
  assert(res.ok);assert(!actual.campos.precio&&!actual.campos.imagen);
  assert.equal(actual.campos.stock_actual.doubleValue,3);
  assert.match(actual.url,/currentDocument.updateTime=rev1/);
});
test('Catálogo compacto con IDs y revisión sin filas idénticas',async()=>{
  const db=mock();db.getAll=(...refs)=>Promise.all(refs.map(d=>d.get()));
  const q={accion:'leer',ids:['cafe']};
  const pagina=await comercio(db,tienda,q);
  assert.equal(pagina.filas.length,1);
  assert.deepEqual((await comercio(db,tienda,{...q,rev:pagina.rev})).filas,[]);
  await assert.rejects(comercio(db,'cliente02',q));
});
test('Cierre de otra tienda aborta antes de escribir',async()=>{
  const db=mock();db.data.set('wa_preordenes/prueba',{comercioId:'ajeno'});
  await assert.rejects(cerrarVentaIdempotente({db,comercioId:tienda,orderId:'prueba',referenceCode:'pagoA',montoPesos:8000}),/PEDIDO_AJENO/);
  assert.equal(db.data.size,4);
});
test('WMS aísla cuentas y conserva una edición durante el envío',async()=>{
 const w=await import('../../public/katu/katu-nube.mjs');
 const m=await import('../../public/katu/katu-wms.mjs?v=sa12');
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const poner=n=>w.encolarOperacionWms({tipo:'producto_upsert',id:'pan',payload:{id:'pan',stockPiso:n}},storage);
 m.fijarAmbitoWms('A');poner(3);
 m.guardarInventarioWmsLocal([{id:'pan',nombre:'Pan'}],storage);
 m.fijarAmbitoWms('B');assert.equal(w.cargarColaWmsLocal(storage).length,0);assert.equal(m.cargarInventarioWmsLocal(storage).length,0);
 poner(8);m.fijarAmbitoWms('A');
 const drain=fetchImpl=>w.drenarColaWmsNube({storage,sesionOverride:{uid:'A',token:'test'},fetchImpl});
 await drain(async()=>{poner(4);return {ok:true,json:async()=>({updateTime:'rev2'})}});
 assert.equal(w.cargarColaWmsLocal(storage)[0].payload.stockPiso,4);
 assert.equal(w.cargarColaWmsLocal(storage)[0].payload.revisionNube,'rev2');
 assert((await drain(async()=>({ok:false,status:412}))).conflicto);
 assert.equal(w.cargarColaWmsLocal(storage).length,1);
 await drain(async()=>{m.fijarAmbitoWms('B');return {ok:true}});
 assert.equal(w.cargarColaWmsLocal(storage)[0].payload.stockPiso,8);
 m.fijarAmbitoWms('');
});
test('Un pesable conserva milésimas desde WMS hasta el saldo de venta',async()=>{
 const {aplicarMovimientoWms}=await import('../../public/katu/katu-wms.mjs?v=sa12');
 const {producto,movimiento}=aplicarMovimientoWms({id:'cafe',stockPiso:1},{tipo:'salida',zona:'piso',cantidad:0.375});
 assert.equal(movimiento.cantidad,0.375);assert.equal(producto.stockTotal,0.625);
 const {serializarProductoWmsFirestore}=await import('../../public/katu/katu-nube.mjs');
 assert.equal(serializarProductoWmsFirestore(producto).fields.stock_actual.doubleValue,0.625);
});
