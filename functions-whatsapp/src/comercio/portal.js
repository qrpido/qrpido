'use strict';
const planes=require('./planes.json');
const {validar,idValido,caja}=require('./pedidos');
const {disponible}=require('./inventario');
const {createHash}=require('node:crypto');
const hash=s=>createHash('sha256').update(s).digest('hex');
const activa=(s,ahora=Date.now())=>!!(s && Object.hasOwn(planes,s.plan) && s.estado==='activa' && Number.isSafeInteger(s.hasta) && s.hasta>ahora);
const producto=d=>{
  const p=d.data();
  return [d.id,p.nombre,Number(p.precio),disponible(p),hash(JSON.stringify([p.nombre,p.precio,p.imagen||'',p.activo,p.agotado,p.eliminado])).slice(0,20)];
};
function cambios(c){
  validar(c && idValido(c.id) && typeof c.rev==='string' && c.set && typeof c.set==='object');
  const keys=Object.keys(c.set);
  validar(keys.length && keys.every(k=>['nombre','precio','imagen'].includes(k)));
  const {nombre,precio,imagen}=c.set;
  if('nombre' in c.set || c.rev==='nuevo') validar(typeof nombre==='string' && nombre.trim().length>=2 && nombre.length<=120 && !/[<>\x00-\x1f]/.test(nombre));
  if('precio' in c.set || c.rev==='nuevo') validar(Number.isSafeInteger(precio)&&precio>0&&precio<=1e9);
  if('imagen' in c.set){
    validar(typeof imagen==='string' && /^https:\/\//.test(imagen) && imagen.length<=1800 && !/[<>"'\s]/.test(imagen));
    const url=new URL(imagen);
    validar(!url.username&&!url.password&&!url.port&&['www.geokatu.com','geokatu.com','geo-katu.web.app','firebasestorage.googleapis.com','storage.googleapis.com'].includes(url.hostname),'IMAGEN_NO_ADMITIDA');
  }
}
async function comercio(db,uid,b,ctx={}){
  if(b.accion==='compilar_catalogo'){
    const sede=b.sede||uid;
    validar(idValido(sede));
    const esDueno=uid===sede;
    const esOperador=ctx?.session?.id_negocio_padre===sede;
    let esAdmin=ctx?.session?.rol==='superadmin';
    if(!esDueno&&!esOperador&&!esAdmin){
      const admSnap=await db.doc('Usuarios_Admin/'+uid).get();
      esAdmin=Boolean(admSnap.exists&&admSnap.data()?.rol==='superadmin');
    }
    validar(esDueno||esOperador||esAdmin,'PERMISO_DENEGADO');
    const {compilarYPublicarCatalogoServidor}=require('./compiladorServidor');
    const bucket=typeof ctx?.getBucket==='function'?ctx.getBucket():(ctx?.bucket||null);
    return compilarYPublicarCatalogoServidor({
      db,
      bucket,
      uid:sede,
      conservarVersiones:b.conservarVersiones,
      maxIntentos:b.maxIntentos,
      tamanoPagina:b.tamanoPagina,
      subirJsonOverride:ctx?.subirJsonOverride||null,
      eliminarObjetoOverride:ctx?.eliminarObjetoOverride||null,
    });
  }
  if(['listar','estadoCaja','tomar','cerrar','liberar'].includes(b.accion)){
    const sede=b.sede||uid;
    validar(idValido(sede));
    return caja(db,sede,b,uid);
  }
  const sus=db.doc('gk_suscripciones/'+uid);
  const raiz=db.doc('Directorio/'+uid);
  const col=raiz.collection('productos');
  const ahora=Date.now();
  if(b.accion==='visibilidad'){
    validar(typeof b.publicar==='boolean');
    const ref=db.doc('gk_solicitudes/'+uid);
    await db.runTransaction(async tx=>{
      validar((await tx.get(ref)).exists,'SIN_SOLICITUD');
      tx.update(ref,{publicar:b.publicar,consentimientoMs:Date.now()});
    });
    return require('./canal').sincronizar(db,uid);
  }
  if(b.accion==='canal')return require('./canal').sincronizar(db,uid);
  if(b.accion==='solicitar'){
    validar(Object.hasOwn(planes,b.plan));
    await db.doc('gk_solicitudes/'+uid).set({plan:b.plan,fecha:ahora,publicar:b.publicar===true});
    return require('./canal').sincronizar(db,uid);
  }
  const s=(await sus.get()).data();
  const vigente=activa(s,ahora);
  if(['estado','solicitar'].includes(b.accion))return {activa:vigente,plan:vigente?s.plan:null,hasta:vigente?s.hasta:null};
  validar(vigente,'PLAN_INACTIVO');

  if(b.accion==='alta'){
    const x=b.producto;
    validar((!b.sede||b.sede===uid)&&idValido(b.id)&&x&&typeof x.nombre==='string'&&x.nombre.trim()&&x.nombre.length<=150);
    validar(Number.isSafeInteger(x.precio)&&x.precio>=0&&x.precio<=1e9&&Number.isFinite(x.stock_actual??0)&&(x.stock_actual??0)>=0);
    validar(!('stock_reservado' in x)&&JSON.stringify(x).length<=64000&&(!x.imagen||(typeof x.imagen==='string'&&x.imagen.length<=2048)));
    const ref=col.doc(b.id),firma=hash(JSON.stringify([x,b.ubicacion||null]));
    await db.runTransaction(async tx=>{
      const plan=(await tx.get(sus)).data();
      const raizSnap=await tx.get(raiz);
      validar(activa(plan)&&raizSnap.exists,'PLAN_INACTIVO');
      const prevCatVer=Number(raizSnap.data()?.catalogo_version||0)||0;
      const anterior=await tx.get(ref);
      if(anterior.exists){validar(anterior.data().gkAlta===firma,'CONFLICTO_RECARGA');return}
      const max=planes[plan.plan].productos;
      const snap=await tx.get(col.select().limit(max));
      validar(snap.size<max,'CUPO_PRODUCTOS');
      if(b.ubicacion){
        const u=b.ubicacion;
        validar(idValido(u.id_compartimiento)&&u.cantidad===x.stock_actual&&u.id_negocio===uid);
        tx.create(ref.collection('stock_ubicaciones').doc(u.id_compartimiento),u);
      }
      tx.create(ref,{...x,gkAlta:firma});
      tx.update(raiz,{catalogo_version:Math.max(Date.now(),prevCatVer+1),catalogo_json_url:''});
    });
    const d=await ref.get();
    validar(d.data()?.gkAlta===firma&&d.createTime.isEqual(d.updateTime),'CONFLICTO_RECARGA');
    return {updateTime:d.updateTime.toDate().toISOString().slice(0,19)+'.'+String(d.updateTime.nanoseconds).padStart(9,'0')+'Z'};
  }
  if(b.accion==='leer'){
    if(b.ids){
      validar(Array.isArray(b.ids)&&b.ids.length>=1&&b.ids.length<=25&&b.ids.every(idValido));
      const docs=await db.getAll(...[...new Set(b.ids)].map(id=>col.doc(id)));
      const filas=docs.filter(d=>d.exists).map(producto);
      const rev=hash(JSON.stringify(filas)).slice(0,20);
      if(b.versiones!==undefined){
        validar(Array.isArray(b.versiones)&&b.versiones.length===b.ids.length&&b.versiones.every(x=>typeof x==='string'&&x.length<=32));
        const prev=new Map(b.ids.map((id,i)=>[id,b.versiones[i]]));
        const firma=f=>hash(JSON.stringify(f)).slice(0,16);
        return {rev,filas:filas.filter(f=>prev.get(f[0])!==firma(f)).map(f=>[...f,firma(f)]),
          ausentes:docs.filter(d=>!d.exists).map(d=>d.id),siguiente:null};
      }
      return {rev,filas:b.rev===rev?[]:filas,siguiente:null};
    }
    const n=Math.min(25,Math.max(1,Math.floor(Number(b.n)||12)));
    let q=col.orderBy('__name__');
    if(b.desde){validar(idValido(b.desde));q=q.startAfter(b.desde);}
    const snap=await q.limit(n+1).get();
    const filas=snap.docs.slice(0,n).map(producto);
    const rev=hash(JSON.stringify(filas)).slice(0,20);
    return {rev,filas:b.rev===rev?[]:filas,siguiente:snap.docs.length>n?filas.at(-1)[0]:null};
  }
  validar(b.accion==='editar'&&Array.isArray(b.cambios)&&b.cambios.length>=1&&b.cambios.length<=20);
  const lista=b.cambios; lista.forEach(cambios);
  validar(new Set(lista.map(c=>c.id)).size===lista.length);
  const seg=require('./proteccion');
  const sal=await seg.autenticar(db,uid,b.pin);
  const externo=lista.length>1||lista.some(x=>x.set.imagen!==undefined);
  const huellaLote=seg.huella(lista);
  if(externo&&!b.autorizacion){
    const ref=db.collection('gk_autorizaciones').doc();
    await ref.create({uid,huella:huellaLote,lote:lista,estado:'pendiente',vence:Date.now()+900000,sal});
    return {pendiente:ref.id,huella:huellaLote};
  }
  const audit=db.collection('gk_auditoria').doc();
  return db.runTransaction(async tx=>{
    validar((await tx.get(db.doc('gk_claves/'+uid))).data()?.sal===sal,'PIN_CAMBIO');
    let permiso;
    if(externo){
      validar(idValido(b.autorizacion),'AUTORIZACION_INVALIDA');
      permiso=db.doc('gk_autorizaciones/'+b.autorizacion);
      const a=(await tx.get(permiso)).data();
      validar(a?.uid===uid&&a.sal===sal&&a.huella===huellaLote&&a.vence>Date.now()&&a.estado==='aprobada','APROBACION_PENDIENTE');
    }
    const plan=(await tx.get(sus)).data();
    validar(activa(plan),'PLAN_INACTIVO');
    const dir=await tx.get(raiz);
    validar(dir.exists,'FALTA_COMERCIO');
    const nuevos=lista.filter(c=>c.rev==='nuevo').length;
    if(nuevos){
      const max=planes[plan.plan].productos;
      const docs=await tx.get(col.select().limit(max+1));
      validar(docs.size+nuevos<=max,'CUPO_PRODUCTOS');
    }
    const antes=[];
    for(const c of lista){
      const d=await tx.get(col.doc(c.id));
      validar(c.rev==='nuevo'?!d.exists:d.exists&&producto(d)[4]===c.rev&&!d.data().eliminado,'CONFLICTO_RECARGA');
      if(d.exists && c.set.precio!==undefined) validar(c.set.precio>=Number(d.data().precio)*0.8,'REBAJA_REQUIERE_REVISION');
      const p=d.data()||{};
      validar(!p.stock_reservado||c.set.precio===undefined||p.precio===c.set.precio,'RESERVA_ACTIVA');
      antes.push({id:c.id,nombre:p.nombre??null,precio:p.precio??null,imagen:p.imagen??null});
    }
    for(const c of lista){
      const extra=c.rev==='nuevo'?{stock_actual:0,agotado:true,activo:true,id_prod:c.id,codigo_barras:c.id,categoria:'General'}:{};
      tx.set(col.doc(c.id),{...extra,...c.set,fecha_actualizacion:new Date(ahora).toISOString()},{merge:true});
    }
    // Invalida la matriz antigua sin reconstruirla desde una página incompleta ni retroceder versiones.
    const dirData=dir.data()||{};
    const nextCatVer=Math.max(ahora,(Number(dirData.catalogo_version||0)||0)+1);
    const nextPreVer=Math.max(ahora,(Number(dirData.precios_version||0)||0)+1);
    tx.update(raiz,{catalogo_json_url:'',catalogo_version:nextCatVer,precios_version:nextPreVer,mapa_precios:{}});
    if(permiso)tx.update(permiso,{estado:'usada',recibo:audit.id});
    tx.create(audit,{uid,antes,huella:huellaLote,autorizacion:permiso?.id||null,cambios:lista.map(c=>({id:c.id,set:c.set})),fecha:ahora});
    return {actualizados:lista.length,recibo:audit.id};
  });
}
module.exports={activa,comercio,producto,cambios};
