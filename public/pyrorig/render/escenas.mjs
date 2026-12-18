import {formatos,limitar} from '../core/escenas.mjs';
import {prepararMarcha} from './marcha.mjs';
import {medirSuela} from '../factory/cuerpo.mjs';
import {interpretar} from './actuacion.mjs';
import {inicial} from '../factory/actuacion.mjs';
import {dibujarCuerpo} from './cuerpo.mjs';
import {componer} from './rostro.mjs';

export function camara(e,t){
  const u=limitar(t/e.duracion,0,1),f=u*u*(3-2*u);
  const valor=k=>e.inicio[k]+(e.fin[k]-e.inicio[k])*f;
  return {x:valor('x'),y:valor('y'),z:valor('z')};
}
export function proyectar(c,p,w,h){
  const d=[.08,.32,.65,1,1.35][c.plano],z=p.z**d;
  return {x:w*(.5+(c.x-p.x*d)*z),y:h*(.5+(c.y-p.y*d)*z),z};
}
export function escala(c,w,h,im){
  return c.s*(c.actor?h*.75/im.h:c.plano<=1?Math.max(w/im.w,h/im.h):.62*Math.min(w/im.w,h/im.h));
}
export async function prepararEscena(e,elenco,fotos,vigente=()=>true,pistasVoz=null){
  const idx=new Map(fotos.map(f=>[f.clave||f.sha,f])),imgs=new Map(),recursos=new Map();
  async function cargar(id){
    if(!vigente())throw Error('Cambio de escena');
    if(imgs.has(id))return imgs.get(id);
    const p=idx.get(id),img=new Image(),url=URL.createObjectURL(p.original);
    try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
    const f={p,img,piv:p.rig?.pivote};imgs.set(id,f);return f;
  }
  for(const c of e.capas){
    if(!c.visible)continue;
    if(!c.actor){
      const {p,img}=await cargar(c.pieza);
      recursos.set(c,{w:p.w,h:p.h,dibujar:ctx=>ctx.drawImage(img,0,0,p.w,p.h)});continue;
    }
    const f=elenco.find(x=>x.id===c.actor),v=f.vistas.find(x=>x.k===c.vista),r=v.rostro;
    const {img}=await cargar(v.pieza);
    for(const a of Object.values(r?.capas||{}))await cargar(a.pieza);
    let motor;
    if(v.cuerpo&&Object.keys(v.cuerpo.capas).length){
      const suelas={};
      for(const [k,a] of Object.entries(v.cuerpo.capas)){
        const pieza=await cargar(a.pieza);
        if(['pieDel','pieTras'].includes(k))suelas[k.slice(3)]=medirSuela(pieza.img,pieza.p)*a.s;
      }
      motor=prepararMarcha(v,v.cuerpo,suelas);
    }
    recursos.set(c,{w:v.w,h:v.h,dibujar(ctx,t){
      const cara=r&&{...interpretar(r.actuacion||inicial(),r.capas,t,pistasVoz?.get(c)||null),hocico:f.boca==='hocico'};
      if(motor)dibujarCuerpo(ctx,v,v.cuerpo,motor,t,imgs,false,cara,true);
      else if(cara)componer(ctx,v,r,imgs,cara.boca,cara.ojos,cara.hocico,cara.cejas);
      else ctx.drawImage(img,0,0,v.w,v.h);
    }});
  }
  return recursos;
}
export function componerEscena(ctx,e,recursos,t){
  const [w,h]=formatos[e.formato],p=camara(e,t);
  ctx.fillStyle='#0a1426';ctx.fillRect(0,0,w,h);
  for(const c of [...e.capas].sort((a,b)=>a.plano-b.plano)){
    if(!c.visible)continue;
    const im=recursos.get(c);if(!im)continue;
    const pt=proyectar(c,p,w,h),s=escala(c,w,h,im)*pt.z;
    ctx.save();
    try{
      ctx.translate(pt.x,pt.y);ctx.scale(s,s);ctx.translate(-im.w/2,-im.h/2);
      im.dibujar(ctx,t);
    }finally{ctx.restore()}
  }
}
