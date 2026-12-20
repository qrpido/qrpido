import {pintarPiel} from './piel.mjs';
import {poseEn} from '../factory/articulado.mjs';

export function pintarMontaje(ctx,m,w,h,t,imagenes,rostro=null){
  const pose=poseEn(m,w,h,t);
  for(const b of [...m.huesos].sort((a,b)=>a.z-b.z)){
    if(!b.pieza)continue;
    const {img,piv}=imagenes.get(b.pieza),p=pose.get(b.id);
    ctx.save();
    try{
      ctx.translate(p.x,p.y);
      ctx.rotate(p.rot+b.giro*Math.PI/180);
      ctx.scale(b.s,b.s);
      const ancla=piv??{x:img.width/2,y:img.height/2};
      if(!b.piel||!pintarPiel(ctx,img,ancla,b,pose,w,h))ctx.drawImage(img,-ancla.x,-ancla.y);
    }finally{ctx.restore()}
    // Las anclas faciales están registradas en la vista neutra completa.
    if(rostro&&b.id===(m.cabezaFacial??'cabeza_1')){
      ctx.save();
      try{
        ctx.translate(p.x,p.y);ctx.rotate(p.rot);
        ctx.translate(-b.x*w,-b.y*h);
        rostro(ctx);
      }finally{ctx.restore()}
    }
  }
  return pose;
}
