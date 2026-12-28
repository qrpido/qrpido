'use strict';
const {createHash}=require('node:crypto');
const {disponible}=require('./inventario');
const hash=s=>createHash('sha256').update(s).digest('hex');
function validar(ok,code='DATOS_INVALIDOS'){
  if(!ok) throw Object.assign(new Error(code),{publicCode:code});
}
const idValido=s=>typeof s==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(s) && !/^__.*__$/.test(s);
const refPara=(db,uid,id)=>db.doc('Directorio/'+uid+'/productos/'+id);
const {FieldValue}=require('firebase-admin/firestore');
const TTL=15*60*1000;
const r3=x=>Math.round(x*1000)/1000;
const total=p=>Number(p.stock_actual??p.stock_total??p.stock??(Number(p.stock_piso||0)+Number(p.stock_bodega||0)));
const vigente=p=>p?.version===43&&['pendiente_confirmacion','en_caja'].includes(p.estado);
async function productos(tx,db,uid,items,onRead=null){
  const rows=[];
  for(const i of items){
    const ref=refPara(db,uid,i.productoId);
    if(onRead)onRead('lectura');
    const snap=await tx.get(ref);
    const p=snap&&typeof snap.data==='function'?snap.data():undefined;
    if(p&&onRead)onRead('doc');
    validar(p,'PRODUCTO_AUSENTE');
    rows.push({ref,p,i,res:Number(p.stock_reservado||0)});
  }
  return rows;
}
function verificar(row,propia=false){
  const {p,i,res}=row;
  validar(!propia||res>=i.cantidad,'RESERVA_INCONSISTENTE');
  validar(disponible({...p,stock_reservado:propia?r3(res-i.cantidad):res})>=i.cantidad,'SIN_EXISTENCIAS');
  validar(Number(p.precio)===i.precio_unitario_oficial&&(!p.moneda||p.moneda==='COP'),'PRECIO_CAMBIO');
  validar(p.es_pesable===true||Number.isInteger(i.cantidad),'CANTIDAD_INVALIDA');
}
async function reservar({db,uid,chat,nonce,lineas,sim=false,nowMs=Date.now(),detalle='',metricas=null}){
  validar(idValido(uid)&&chat&&nonce&&lineas.length>0&&lineas.length<=30);
  const id='GK-'+hash(JSON.stringify([uid,chat,nonce])).slice(0,24);
  const ref=db.doc('wa_preordenes/'+id);
  const huella=hash(JSON.stringify([lineas,detalle]));
  const vistos=new Set();
  const items=lineas.map(([productoId,cantidad,precio])=>{
    validar(idValido(productoId)&&!vistos.has(productoId)&&cantidad>0&&cantidad<=999&&r3(cantidad)===cantidad);
    vistos.add(productoId);
    validar(Number.isSafeInteger(precio)&&precio>0&&precio<=1e9&&Math.round(precio*cantidad)>0);
    return {productoId,cantidad,precio_unitario_oficial:precio,subtotal_oficial:Math.round(precio*cantidad),moneda:'COP'};
  });
  // I2-A: acumula lecturas y documentos recuperados en TODOS los intentos (descartados y fallidos)
  let intentos=0,lecturasAcum=0,docsAcum=0,utilUltimo=0;
  try{
    const res=await db.runTransaction(async tx=>{
      intentos++;
      utilUltimo=0;
      if(!sim){
        lecturasAcum++;
        const susSnap=await tx.get(db.doc('gk_suscripciones/'+uid));
        if(susSnap&&susSnap.data())docsAcum++;
        validar(require('./portal').activa(susSnap.data()),'PLAN_INACTIVO');
      }
      lecturasAcum++;
      const oldSnap=await tx.get(ref);
      const old=oldSnap.data();
      if(old){
        docsAcum++;utilUltimo++;
        validar(old.huella===huella,'CAMBIO');
        return vigente(old)&&old.vence<=nowMs?{...old,estado:'vencida'}:old;
      }
      const rows=await productos(tx,db,uid,items,tipo=>{
        if(tipo==='lectura')lecturasAcum++;
        else if(tipo==='doc')docsAcum++;
      });
      utilUltimo+=rows.length;
      for(const row of rows){verificar(row);row.i.nombre=String(row.p.nombre||row.i.productoId).slice(0,120)}
      const suma=items.reduce((n,i)=>n+i.subtotal_oficial,0);
      const data={version:43,preordenId:id,comercioId:uid,cliente_chat_hash:hash(chat),huella,origen:'web',estado:'pendiente_confirmacion',
        items,detalle,desconto_stock:false,total_oficial:suma,subtotal_oficial:suma,moneda:'COP',creado_en_ms:nowMs,actualizado_en_ms:nowMs,vence:nowMs+TTL};
      if(!sim){
        for(const {ref:r,res,i} of rows)tx.update(r,{stock_reservado:r3(res+i.cantidad)});
        tx.create(ref,data);
      }
      return data;
    });
    if(metricas){
      metricas.lecturas_validacion_pedido=(metricas.lecturas_validacion_pedido||0)+lecturasAcum;
      metricas.documentos_recuperados=(metricas.documentos_recuperados||0)+docsAcum;
      metricas.documentos_utilizados=(metricas.documentos_utilizados||0)+utilUltimo;
      if(intentos>1)metricas.reintentos_transaccion=(metricas.reintentos_transaccion||0)+(intentos-1);
    }
    return res;
  }catch(err){
    if(metricas){
      metricas.lecturas_validacion_pedido=(metricas.lecturas_validacion_pedido||0)+lecturasAcum;
      metricas.documentos_recuperados=(metricas.documentos_recuperados||0)+docsAcum;
      if(intentos>1)metricas.reintentos_transaccion=(metricas.reintentos_transaccion||0)+(intentos-1);
    }
    throw err;
  }
}
async function pedidoWeb({db,tenant,chat,message,sim,nowMs,metricas=null}){
  const reply=text=>({text,ids:['carrito_web'],tags:['@Pedido'],layer:'CATALOGO_TX',human:false,draft:null});
  try{
    validar(tenant.capacidades?.catalogo_stock===true&&tenant.capacidades?.preordenes!==false,'PLAN_INACTIVO');
    const m=/^Pedido GEOKATU ([a-f0-9]{24})\r?\n([\w.,:-]+)(?:\r?\n([\s\S]{0,350}))?$/.exec(message);
    validar(m);
    const lineas=m[2].split(',').map(x=>{
      validar(/^[\w-]+:\d{1,3}(?:\.\d{1,3})?:\d{1,10}$/.test(x));
      const [id,q,p]=x.split(':');return [id,Number(q),Number(p)];
    });
    const o=await reservar({db,uid:tenant.comercioId,chat,nonce:m[1],lineas,sim,nowMs,detalle:m[3]||'',metricas});
    const txt=(sim?'Simulación · ':'')+'Pedido '+o.preordenId.slice(-8).toUpperCase()+' · '+o.estado.replaceAll('_',' ')+'\n'+
      o.items.map(i=>i.cantidad+' × '+i.nombre).join('\n').slice(0,530)+'\nSubtotal $'+o.total_oficial.toLocaleString('es-CO')+' COP, sin envío.';
    if(!vigente(o))return reply(txt);
    const text=txt+' Reserva hasta '+new Date(o.vence).toLocaleTimeString('es-CO',{timeZone:'America/Bogota'})+' (Colombia).';
    return {...reply(text),interactive:require('../v11/interactive').buildButtons(text,[{id:'po:cancel:'+o.preordenId,title:'Cancelar pedido'}])};
  }catch(e){
    if(!e.publicCode)throw e;
    if(e.publicCode==='PLAN_INACTIVO')return {...reply('Un asesor revisará tu pedido.'),human:true};
    return reply('No se registró el pedido. Revisa precios y disponibilidad en el catálogo y vuelve a enviar el carrito.');
  }
}
async function liberar(tx,db,ref,p,estado,onRead=null){
  const rows=await productos(tx,db,p.comercioId,p.items,onRead);
  for(const {ref:r,res,i} of rows){
    validar(res>=i.cantidad,'RESERVA_INCONSISTENTE');
    tx.update(r,{stock_reservado:r3(res-i.cantidad)});
  }
  tx.update(ref,{estado,vence:FieldValue.delete(),actualizado_en_ms:Date.now(),detalle:''});
}
async function modificarChat(db,uid,chat,id,entrega){
  return db.runTransaction(async tx=>{
    const ref=db.doc('wa_preordenes/'+id),p=(await tx.get(ref)).data();
    if(!p||p.comercioId!==uid||p.estado!=='pendiente_confirmacion'||p.estado_pago)return false;
    if(p.version===43){
      if(!chat||p.cliente_chat_hash!==hash(chat)||p.vence<=Date.now())return false;
      if(!entrega){await liberar(tx,db,ref,p,'cancelada');return true}
    }else if(!chat||p.conversacionId!==chat)return false;
    tx.update(ref,{...(entrega?{entrega}:{estado:'cancelada'}),actualizado_en_ms:Date.now()});
    return true;
  });
}
async function vencerConResumen(db,ahora=Date.now()){
  const snap=await db.collection('wa_preordenes').where('vence','<=',ahora).limit(200).get();
  let n=0;
  let lecturasGlobalesInfra=snap.docs.length===0?1:0;
  const lecturasPorComercio={};
  const reintentosPorComercio={};
  const sumar=(mapa,uid,v)=>{if(!uid||v<=0)return;mapa[uid]=(mapa[uid]||0)+v;};
  for(const d of snap.docs){
    const raw=d.data()||{};
    const cid=raw.comercioId||null;
    if(cid)sumar(lecturasPorComercio,cid,1);else lecturasGlobalesInfra+=1;
    let intentos=0,lecturasTxAcum=0;
    try{if(await db.runTransaction(async tx=>{
      intentos++;lecturasTxAcum+=1;
      const p=(await tx.get(d.ref)).data();
      if(!vigente(p)||p.vence>ahora||p.estado_pago)return false;
      await liberar(tx,db,d.ref,p,'vencida',tipo=>{if(tipo==='lectura')lecturasTxAcum+=1;});
      return true;
    }))n++;
    if(cid){
      sumar(lecturasPorComercio,cid,lecturasTxAcum);
      if(intentos>1)sumar(reintentosPorComercio,cid,intentos-1);
    }else{
      lecturasGlobalesInfra+=lecturasTxAcum;
    }
    }catch(e){
      if(cid){
        sumar(lecturasPorComercio,cid,lecturasTxAcum);
        if(intentos>1)sumar(reintentosPorComercio,cid,intentos-1);
      }else{
        lecturasGlobalesInfra+=lecturasTxAcum;
      }
      console.error('GK43_REVISION',d.id,e.code||e.publicCode);
    }
  }
  const lecturasProgramadas=lecturasGlobalesInfra+Object.values(lecturasPorComercio).reduce((a,b)=>a+b,0);
  return {vencidas:n,lecturasProgramadas,lecturasGlobalesInfra,lecturasPorComercio,reintentosPorComercio};
}
async function vencer(db,ahora=Date.now()){
  const r=await vencerConResumen(db,ahora);
  return r.vencidas;
}
async function autorizar(db,uid,actor,tx){
  if(uid===actor)return;
  validar(idValido(actor)&&idValido(uid),'SIN_PERMISO');
  const ref=db.doc('Directorio/'+uid+'/Equipo/'+actor);
  const d=(await (tx?tx.get(ref):ref.get())).data();
  validar(d?.activo===true&&d?.permisos?.cajaWhatsApp===true,'SIN_PERMISO');
}
async function caja(db,uid,b,actor=uid){
  if(b.accion==='listar'){
    await autorizar(db,uid,actor);
    validar(require('./portal').activa((await db.doc('gk_suscripciones/'+uid).get()).data()),'PLAN_INACTIVO');
    const snap=await db.collection('wa_preordenes').where('comercioId','==',uid).where('estado','==','pendiente_confirmacion').where('version','==',43).limit(100).get();
    return {pedidos:snap.docs.map(d=>d.data()).filter(p=>p.vence>Date.now()).sort((a,b)=>a.vence-b.vence)
      .map(p=>({id:p.preordenId,total:p.total_oficial,items:p.items,vence:p.vence,detalle:p.detalle||p.entrega?.direccion||p.entrega?.modalidad||''}))};
  }
  validar(/^GK-[a-f0-9]{24}$/.test(b.id)&&idValido(b.clave));
  const marca=hash(b.clave);
  return db.runTransaction(async tx=>{
    await autorizar(db,uid,actor,tx);
    const ref=db.doc('wa_preordenes/'+b.id),p=(await tx.get(ref)).data();
    validar(p?.comercioId===uid&&p.version===43,'NO_DISPONIBLE');
    if(p.estado==='registrado_pos'&&p.caja===marca&&p.operador===actor)return {registrado:true,ticket:p.ticket_pos,repetido:true};
    if(b.accion==='estadoCaja'){
      validar(p.operador===actor&&p.caja===marca,'NO_ASIGNADO');
      return {registrado:false,terminal:['vencida','cancelada'].includes(p.estado)};
    }
    if(b.accion==='tomar')validar(require('./portal').activa((await tx.get(db.doc('gk_suscripciones/'+uid))).data()),'PLAN_INACTIVO');
    validar(vigente(p)&&!p.estado_pago,'NO_DISPONIBLE');
    validar(p.vence>Date.now(),'RESERVA_VENCIDA');
    if(b.accion==='tomar'){
      validar(p.estado==='pendiente_confirmacion'||(p.caja===marca&&p.operador===actor),'EN_OTRA_CAJA');
      const rows=await productos(tx,db,uid,p.items);
      rows.forEach(r=>verificar(r,true));
      tx.update(ref,{estado:'en_caja',caja:marca,operador:actor,actualizado_en_ms:Date.now()});
      return {items:p.items,vence:p.vence};
    }
    validar(p.caja===marca&&p.operador===actor&&p.estado==='en_caja','NO_ASIGNADO');
    if(b.accion==='liberar'){
      tx.update(ref,{estado:'pendiente_confirmacion',caja:null,operador:null,actualizado_en_ms:Date.now()});return {registrado:false};
    }
    validar(b.accion==='cerrar','CIERRE_INVALIDO');
    return cerrar(tx,db,uid,ref,p,b.venta,actor);
  });
}
async function cerrar(tx,db,uid,ref,p,v,actor){
  validar(v&&v.total===p.total_oficial&&Array.isArray(v.productos)&&v.productos.length===p.items.length,'TOTAL_DISTINTO');
  const pagos=v.metodos_pago_split;
  validar(Array.isArray(pagos)&&pagos.length&&pagos.length<=20&&pagos.every(x=>typeof x.metodo==='string'&&x.metodo.length<50&&Number.isSafeInteger(x.monto)&&x.monto>0)&&pagos.reduce((a,x)=>a+x.monto,0)===v.total,'PAGO_INCOMPLETO');
  const ticket='WA-'+p.preordenId;
  const ticketRef=db.doc('Directorio/'+uid+'/Ventas_POS/'+ticket);
  validar(!(await tx.get(ticketRef)).exists,'TICKET_EXISTENTE');
  const rows=await productos(tx,db,uid,p.items);
  const fecha=new Date().toISOString(),bins=[];
  const items=rows.map(r=>{
    verificar(r,true);
    const {i}=r,a=v.productos.find(a=>a.id_prod===i.productoId);
    validar(a?.cantidad===i.cantidad&&a.precio===i.precio_unitario_oficial&&a.subtotal===i.subtotal_oficial,'LINEA_DISTINTA');
    const dis=a.desglose_ubicaciones||[];
    validar(Array.isArray(dis)&&dis.length<=10&&dis.every(x=>idValido(x.id_compartimiento)&&Number.isFinite(x.cantidad)&&x.cantidad>0)&&(!dis.length||r3(dis.reduce((n,x)=>n+x.cantidad,0))===i.cantidad),'UBICACION_INVALIDA');
    for(const x of dis)bins.push({ref:r.ref.collection('stock_ubicaciones').doc(x.id_compartimiento),q:x.cantidad});
    return {...a,nombre:i.nombre,precio_fijado_balanza:false,impuesto:String(r.p.impuesto??'19'),codigo_barras:String(r.p.codigo_barras||''),plu:String(r.p.plu||''),unidad_medida:String(r.p.unidad_medida||'und')};
  });
  for(const b of bins)b.doc=await tx.get(b.ref);
  for(const {ref:r,p:prod,i,res} of rows){
    const actual=r3(total(prod)-i.cantidad);
    const bodega=Math.min(actual,Number(prod.stock_bodega||0)),piso=r3(actual-bodega);
    tx.update(r,{stock_actual:actual,stock_total:actual,stock_piso:piso,stock_piso_venta:piso,stock_bodega:bodega,stock_reservado:r3(res-i.cantidad),fecha_actualizacion:fecha});
  }
  const porBin=new Map();
  for(const b of bins)if(b.doc.exists){
    const previo=porBin.get(b.ref.path)??Number(b.doc.data().cantidad);
    const saldo=r3(previo-b.q);validar(saldo>=0,'REVISAR_UBICACION');porBin.set(b.ref.path,saldo);
    tx.update(b.ref,{cantidad:saldo,ultima_modificacion:fecha});
  }
  const {id_sesion='',caja_numero='',codigo_cajero='',cliente={},factura_electronica=false}=v;
  const canon=require('./fiscal')({...v,productos:items,ticketIdLocal:ticket});
  tx.create(ticketRef,{id_sesion,caja_numero,codigo_cajero,cliente,factura_electronica,operador:actor,metodos_pago_split:pagos,metodo_pago:pagos.length>1?'MIXTO':pagos[0].metodo,
    pedido:p.preordenId,ticketIdLocal:ticket,productos:items,total:p.total_oficial,timestamp_caja:fecha,origen:'PWA_POS',anulado:false,estado_sincronizacion:'sincronizado',
    despacho_fiscal:{estado:'PENDIENTE',payload_canonico:canon,proveedor_utilizado:null,respuesta_proveedor:null}});
  tx.update(db.doc('Directorio/'+uid),{'facturacion_control.facturas_emitidas_mes':FieldValue.increment(1),'facturacion_control.ultima_venta_id':ticket});
  tx.set(db.doc('sistema/metricas_red'),{volumen_ventas_pos:FieldValue.increment(p.total_oficial),tickets_emitidos:FieldValue.increment(1)},{merge:true});
  tx.update(ref,{estado:'registrado_pos',ticket_pos:ticket,desconto_stock:true,vence:FieldValue.delete(),detalle:'',actualizado_en_ms:Date.now()});
  return {registrado:true,ticket,saldos:rows.map(r=>[r.i.productoId,r3(total(r.p)-r.i.cantidad)])};
}
module.exports={pedidoWeb,caja,validar,idValido,reservar,vencer,vencerConResumen,modificarChat};
