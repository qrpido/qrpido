import {formatos,limitar} from '../core/escenas.mjs';
import {prepararMarcha} from './marcha.mjs';
import {medirSuela,puntos,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {interpretar} from './actuacion.mjs';
import {inicial} from '../factory/actuacion.mjs';
import {dibujarCuerpo,dibujarRigUniversal} from './cuerpo.mjs';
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
    const f={p,img,piv:p.rig?.pivote,rig:p.rig};imgs.set(id,f);return f;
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
        if(['pieDel','pieTras'].includes(k)){const anc=resolverAnclajeCapa(v,puntos(v),k,'tobillo'+k.slice(3),a,pieza);suelas[k.slice(3)]=medirSuela(pieza.img,pieza.p,anc.piv.y)*a.s;}
      }
      motor=prepararMarcha(v,v.cuerpo,suelas);
    }
    recursos.set(c,{w:v.w,h:v.h,dibujar(ctx,t){
      const cara=r&&{...interpretar(r.actuacion||inicial(),r.capas,t,pistasVoz?.get(c)||null),hocico:f.boca==='hocico'};
      if(motor)dibujarCuerpo(ctx,v,v.cuerpo,motor,t,imgs,false,cara,true);
      else if(cara)componer(ctx,v,r,imgs,cara.boca,cara.ojos,cara.hocico,cara.cejas,true,cara.pose||null);
      else ctx.drawImage(img,0,0,v.w,v.h);
      const rigU=v.rigUniversal||f.rigUniversal;
      if(rigU?.huesos&&!motor){
        const rec=rigU.receta||{};
        const esCriatura=rec.plantilla!=='humano'||rec.cabezas>1||rec.colas>0||rec.alas>0||rec.tentaculos>0||rec.brazos!==2||rec.piernas!==2;
        if(esCriatura)dibujarRigUniversal(ctx,rigU,v.w,v.h,t,{accion:v.cuerpo?.accion||'caminar',ritmo:v.cuerpo?.ritmo||1,capas:v.cuerpo?.capas,imagenes:imgs,guia:true});
      }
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
  if(e.subtitulo)dibujarSubtitulo(ctx,e.subtitulo,w,h);
}

function dibujarSubtitulo(ctx,texto,w,h){
  const t=String(texto||'').trim();
  if(!t||typeof ctx.fillText!=='function'||typeof ctx.measureText!=='function')return;
  ctx.save();
  try{
    const sz=Math.round(Math.max(22,Math.min(34,w*.038)));
    ctx.font='700 '+sz+'px EDTInter,system-ui,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const maxW=w*.86,palabras=t.split(/\s+/),lineas=[];
    let act='';
    for(const pal of palabras){
      const cand=act?act+' '+pal:pal;
      if(ctx.measureText(cand).width>maxW&&act){lineas.push(act);act=pal;}
      else act=cand;
    }
    if(act)lineas.push(act);
    const vis=lineas.slice(0,2),lh=Math.round(sz*1.28);
    let maxL=0;
    for(const l of vis)maxL=Math.max(maxL,ctx.measureText(l).width);
    const px=Math.round(sz*.65),py=Math.round(sz*.38);
    const bw=Math.min(w-24,Math.round(maxL+px*2)),bh=vis.length*lh+py*2;
    const cy=Math.round(h*(h>w?.84:.88)),bx=Math.round((w-bw)/2),by=Math.round(cy-bh/2);
    ctx.fillStyle='rgba(7,9,14,.78)';
    if(typeof ctx.roundRect==='function'){ctx.beginPath();ctx.roundRect(bx,by,bw,bh,12);ctx.fill();}
    else ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle='#f8fafc';
    ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=Math.max(3,Math.round(sz*.16));ctx.lineJoin='round';
    const y0=cy-((vis.length-1)*lh)/2;
    vis.forEach((l,i)=>{const ly=Math.round(y0+i*lh);ctx.strokeText(l,w/2,ly);ctx.fillText(l,w/2,ly);});
  }finally{ctx.restore();}
}
