import {pintarPiel} from './piel.mjs';
import {poseEn} from '../factory/articulado.mjs';
import {evaluarPoseOrganica} from '../factory/organico.mjs';
import {esADNNeutro} from '../factory/adn.mjs';

function resolverPiezaHueso(b,m,t,imagenes,opts){
  const manoReq=opts?.restricciones?.manos?.[b.id];
  if(manoReq&&b.manos?.[manoReq]&&imagenes.has(b.manos[manoReq]))return b.manos[manoReq];
  if(b.manos&&b.claves?.length){
    const f=((t*24)%m.frames+m.frames)%m.frames;
    let activa=null;
    for(const k of b.claves)if(k.f<=f&&k.mano)activa=k.mano;
    if(!activa)for(let i=b.claves.length-1;i>=0;i--)if(b.claves[i].mano){activa=b.claves[i].mano;break}
    if(activa&&b.manos[activa]&&imagenes.has(b.manos[activa]))return b.manos[activa];
  }
  return b.pieza;
}

export function pintarMontaje(ctx,m,w,h,t,imagenes,rostro=null,opts=null){
  const usarOrg=!opts?.crudo&&(Boolean(opts?.restricciones)||Boolean(m.organico?.activo)||Boolean(opts?.adn&&!esADNNeutro(opts.adn))||Boolean(m.adn&&!esADNNeutro(m.adn))||m.huesos.some(b=>b.secundario&&b.padre!==null));
  const ev=usarOrg?evaluarPoseOrganica(m,w,h,t,opts):null;
  const pose=ev?ev.pose:poseEn(m,w,h,t);
  for(const b of [...m.huesos].sort((a,b)=>a.z-b.z)){
    const piezaId=resolverPiezaHueso(b,m,t,imagenes,opts);
    if(!piezaId||!imagenes.has(piezaId))continue;
    const {img,piv}=imagenes.get(piezaId),p=pose.get(b.id);
    ctx.save();
    try{
      ctx.translate(p.x,p.y);
      ctx.rotate(p.rot+b.giro*Math.PI/180);
      ctx.scale(b.s*(p.sx??1),b.s*(p.sy??1));
      const ancla=piv??{x:img.width/2,y:img.height/2};
      if(!b.piel||!pintarPiel(ctx,img,ancla,b,pose,w,h))ctx.drawImage(img,-ancla.x,-ancla.y);
    }finally{ctx.restore()}
    // Las anclas faciales están registradas en la vista neutra completa.
    if(rostro&&b.id===(m.cabezaFacial??'cabeza_1')){
      ctx.save();
      try{
        ctx.translate(p.x,p.y);ctx.rotate(p.rot);
        ctx.scale(p.sx??1,p.sy??1);
        ctx.translate(-b.x*w,-b.y*h);
        rostro(ctx);
      }finally{ctx.restore()}
    }
  }
  if(ev&&opts?.onMetricas)opts.onMetricas(ev.metricas);
  return pose;
}
