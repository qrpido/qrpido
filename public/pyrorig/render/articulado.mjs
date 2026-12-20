import {pintarPiel} from './piel.mjs';
import {poseEn} from '../factory/articulado.mjs';
import {evaluarPoseOrganica} from '../factory/organico.mjs';
import {esADNNeutro} from '../factory/adn.mjs';

export function pintarMontaje(ctx,m,w,h,t,imagenes,rostro=null,opts=null){
  const usarOrg=!opts?.crudo&&(Boolean(opts?.restricciones)||Boolean(m.organico?.activo)||Boolean(opts?.adn&&!esADNNeutro(opts.adn))||Boolean(m.adn&&!esADNNeutro(m.adn))||m.huesos.some(b=>b.secundario&&b.padre!==null));
  const ev=usarOrg?evaluarPoseOrganica(m,w,h,t,opts):null;
  const pose=ev?ev.pose:poseEn(m,w,h,t);
  for(const b of [...m.huesos].sort((a,b)=>a.z-b.z)){
    if(!b.pieza)continue;
    const {img,piv}=imagenes.get(b.pieza),p=pose.get(b.id);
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
