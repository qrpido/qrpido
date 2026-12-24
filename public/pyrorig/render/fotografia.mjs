// Medición en la preparación del actor. El render no lee píxeles por cuadro.
import {evaluarPoseOrganica} from '../factory/organico.mjs';
const limitar=(x,a,b)=>Math.max(a,Math.min(x,b));
export function medirCabeza(v,m,imagenes){
  const b=m?.huesos.find(h=>h.id===(m.cabezaFacial||'cabeza_1'));
  const ref=b&&imagenes.get(b.pieza);
  if(ref&&typeof document!=='undefined'){
    const {img,piv}=ref,cv=document.createElement('canvas');
    const k=Math.min(1,256/Math.max(img.width,img.height));
    const w=cv.width=Math.max(1,Math.round(img.width*k)),h=cv.height=Math.max(1,Math.round(img.height*k));
    const ctx=cv.getContext('2d');ctx.drawImage(img,0,0,w,h);
    const datos=ctx.getImageData(0,0,w,h).data;
    let l=w,r=-1,u=h,d=-1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(datos[(y*w+x)*4+3]>32){
      l=Math.min(l,x);r=Math.max(r,x);u=Math.min(u,y);d=Math.max(d,y);
    }
    if(r>=l&&d>=u)return {id:b.id,dx:((l+r+1)/2/k-(piv?.x??img.width/2))*b.s,
      dy:((u+d+1)/2/k-(piv?.y??img.height/2))*b.s,
      alto:(d-u+1)/k*b.s,ancho:(r-l+1)/k*b.s};
  }
  const p=v.puntos?.find(q=>q.k==='cabeza_pivote');
  return {x:p?.x??v.w/2,y:p?.y??v.h*.19,alto:v.h*.22,ancho:v.w*.42,estimada:true};
}
function centro(im,t){
  const a=im.cabeza;
  if(!a.id)return a;
  const p=evaluarPoseOrganica(im.montaje,im.w,im.h,t,{adn:im.adn}).pose.get(a.id);
  const ang=p.rot+p.base.giro*Math.PI/180;
  return {x:p.x+a.dx*Math.cos(ang)-a.dy*Math.sin(ang),y:p.y+a.dx*Math.sin(ang)+a.dy*Math.cos(ang)};
}
export function encuadrar(e,transforms,w,h,t){
  const cine=e.cine;
  if(!cine?.anatomica||!['medio','primer_plano','conversacion','contraplano'].includes(cine.plano))return;
  let actores=[...transforms].filter(([c,tr])=>c.actor&&tr.im.cabeza);
  if(!actores.length)return;
  const foco=actores.find(([c])=>c.actor===cine.sujeto);
  if(cine.plano!=='conversacion'){
    const primero=foco||actores[0],otro=actores.find(x=>x[0].actor!==primero[0].actor);
    actores=[cine.plano==='contraplano'&&t>=e.duracion/2&&otro?otro:primero];
  }
  const puntos=actores.map(([, {im,pt,s}])=>{
    const a=im.cabeza;
    const muestras=[-.08,0,.08].map(dt=>centro(im,limitar(t+dt,0,Math.max(0,e.duracion-1/24))));
    const media=k=>(muestras[0][k]+2*muestras[1][k]+muestras[2][k])/4;
    return {x:pt.x+(media('x')-im.w/2)*s,y:pt.y+(media('y')-im.h/2)*s,alto:a.alto*s,ancho:a.ancho*s};
  });
  const alto=Math.max(...puntos.map(p=>p.alto)),izq=Math.min(...puntos.map(p=>p.x-p.ancho/2)),der=Math.max(...puntos.map(p=>p.x+p.ancho/2));
  const arriba=Math.min(...puntos.map(p=>p.y-p.alto/2)),abajo=Math.max(...puntos.map(p=>p.y+p.alto/2));
  const tablaEscala={
    estandar:{primer_plano:.62,contraplano:.46,medio:.23,conversacion:.31,top:.11},
    amplio:{primer_plano:.54,contraplano:.40,medio:.20,conversacion:.24,top:.10},
    cerrado:{primer_plano:.68,contraplano:.52,medio:.29,conversacion:.36,top:.11},
    manos:{primer_plano:.58,contraplano:.42,medio:.25,conversacion:.26,top:.07}
  }[cine.escalaPlano||'estandar']||{primer_plano:.62,contraplano:.46,medio:.23,conversacion:.31,top:.11};
  const fraccion=tablaEscala[cine.plano]??.31;
  const z=limitar(Math.min(h*fraccion/alto,w*.84/Math.max(1,der-izq),h*.76/Math.max(1,abajo-arriba)),.02,16);
  const aire=puntos.length===1&&cine.tercios?-cine.tercios*Math.min(w/6,Math.max(0,(w-(der-izq)*z)/2-w*.06)):puntos.length===1?limitar(Number(cine.aire)||0,-1,1)*Math.min(w*.13,(w-(der-izq)*z)/2):0;
  for(const [c,tr] of transforms){
    const {pt,im}=tr;
    tr.s*=z;pt.z*=z;
    pt.x=w/2-aire+(pt.x-(izq+der)/2)*z;
    pt.y=h*tablaEscala.top+(pt.y-arriba)*z;
    if(!c.actor&&c.plano<=1){
      tr.s=Math.max(tr.s,w/im.w,h/im.h);
      pt.x=limitar(pt.x,w-im.w*tr.s/2,im.w*tr.s/2);
      pt.y=limitar(pt.y,h-im.h*tr.s/2,im.h*tr.s/2);
    }
  }
}
const buffers=new WeakMap();
function superficie(ctx,w,h){
  let cv=buffers.get(ctx);
  if(!cv){cv=document.createElement('canvas');buffers.set(ctx,cv)}
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const g=cv.getContext('2d');g.clearRect(0,0,w,h);return g;
}
export function fuente(cine,w,h,t){
  const barrido=cine.foco==='alarma';
  return {x:w*(barrido?.5+.54*Math.sin(t*Math.PI):cine.foco==='derecha'?.87:.13),
    y:h*.15,color:barrido?'#ff3428':cine.foco==='derecha'?'#ffbb67':'#65d6ff',
    fuerza:limitar(Number(cine.potencia??55)/100,0,1)};
}
// Dos pasadas sobre la silueta ya dibujada. Un solo búfer reutilizado por destino.
export function iluminar(ctx,w,h,t,cine,contacto,dibujar,amb=null){
  const g=superficie(ctx,w,h),l=fuente(cine,w,h,t);
  g.save();try{dibujar(g)}finally{g.restore()}
  if(amb){
    contraluz(g,w,h,amb,cine.foco==='izquierda'||(!cine.foco||cine.foco==='apagado')&&cine.profundidad==='sol');
    if(!cine.foco||cine.foco==='apagado'){ctx.drawImage(g.canvas,0,0);return}
  }
  if(contacto){
    const {sx,sy,escalaVuelo}=contacto;
    ctx.save();
    ctx.translate(sx,sy);ctx.transform(1,0,(l.x-sx)/w*.72,-.23,0,0);
    ctx.globalAlpha=.42*l.fuerza*escalaVuelo;
    if('filter' in ctx)ctx.filter='brightness(0) blur(3px)';
    else ctx.globalAlpha=0;
    ctx.drawImage(g.canvas,-sx,-sy);ctx.restore();
  }
  g.save();g.globalCompositeOperation='source-atop';
  const grad=g.createRadialGradient(l.x,l.y,0,l.x,l.y,Math.max(w,h)*.87);
  grad.addColorStop(0,l.color);grad.addColorStop(.58,l.color+'42');grad.addColorStop(1,'#06122eac');
  g.globalAlpha=l.fuerza;g.fillStyle=grad;g.fillRect(0,0,w,h);g.restore();
  ctx.drawImage(g.canvas,0,0);
}

const ambientes={
  estudio:['#0b1d38','#8adaff','#071327',.21],
  sol:['#ec9139','#ffe8a3','#451d32',.15],
  luna:['#172756','#99eafa','#010720',.38]
};
export function ambienteCine(cine){
  return ambientes[cine?.profundidad]||null;
}
// Velo entre planos, una pasada. Respeta el orden manual de oclusión.
export function separarFondo(ctx,w,h,amb){
  ctx.save();
  ctx.fillStyle=amb[0];ctx.globalAlpha=amb[3];ctx.fillRect(0,0,w,h);
  ctx.restore();
}
export function acabadoOptico(ctx,w,h,amb){
  ctx.save();
  ctx.translate(w/2,h*.43);ctx.scale(w,h);
  const g=ctx.createRadialGradient(0,0,.25,0,0,.8);
  g.addColorStop(0,amb[2]+'00');g.addColorStop(1,amb[2]+'92');
  ctx.fillStyle=g;ctx.fillRect(-.5,-.43,1,1);ctx.restore();
}
// Recorta la luz al alfa del actor. Reutiliza la máscara entre actores.
function contraluz(g,w,h,amb,desdeDerecha){
  const m=superficie(g,w,h);
  m.save();
  try{
    m.drawImage(g.canvas,0,0);
    m.globalCompositeOperation='destination-out';
    const d=Math.max(1,Math.round(Math.min(w,h)/300));
    m.drawImage(g.canvas,desdeDerecha?-d:d,d);
    m.globalCompositeOperation='source-in';
    m.fillStyle=amb[1];m.fillRect(0,0,w,h);
    g.save();g.globalCompositeOperation='source-atop';g.globalAlpha=.52;
    g.drawImage(m.canvas,0,0);g.restore();
  }finally{m.restore()}
}
