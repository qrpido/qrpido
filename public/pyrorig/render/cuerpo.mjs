import {evaluarRigUniversal} from '../factory/rig-universal.mjs';
import {componer} from './rostro.mjs';
import {acoplar} from './gestos.mjs';
import {partes,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {prepararCapaUniones} from './uniones.mjs';
import {segmentos} from '../factory/esqueleto.mjs';
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
export function dibujarCuerpo(ctx,v,r,m,t,imagenes,guia,cara,escena=false){
  const {q,dx,piso,cabeza,giros,pies}=m.evaluar(t),p=m.p;
  const esp=Boolean(r?.espejar),dxMundo=esp?-dx:dx;
  const {width:w,height:h}=ctx.canvas;
  const margen=Object.values(r.gestos||{}).some(g=>g!=="libre")?m.L*1.4:m.L*.6;
  const sc=Math.min(w/(v.w+margen),h/(Math.max(v.h,piso)+margen*.65));
  if(!escena){
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2-(v.w/2+dxMundo)*sc,h*.88-piso*sc);
    ctx.scale(sc,sc);
    ctx.fillStyle='#577798';
    const ini=v.w/2+dxMundo-w/(2*sc),salto=m.L/4;
    ctx.fillRect(ini,piso,w/sc,2/sc);
    for(let i=Math.floor(ini/salto);i*salto<ini+w/sc;i++)ctx.fillRect(i*salto,piso,2/sc,8/sc);
  }
  if(esp){ctx.save();ctx.translate(v.w,0);ctx.scale(-1,1);}
  function capa({x,y,s,giro,f,piv,img,puente}){
    const pv=piv||f.piv||{x:0,y:0};
    ctx.save();ctx.translate(x,y);ctx.rotate(giro);ctx.scale(s,s);
    if(puente&&typeof ctx.arc==='function'){
      ctx.fillStyle=puente.color;
      ctx.beginPath();ctx.arc(puente.cx,puente.cy,puente.r,0,Math.PI*2);ctx.fill();
    }
    ctx.drawImage(img||f.img,-pv.x,-pv.y);ctx.restore();
  }
  let visibles=0;
  const avisosCara=[];
  for(const [id,a,b] of partes){
    if(id.startsWith('mano')&&q[a]){
      const l=id.slice(4),k='codo'+l;
      const rot=q[k]?ang(q[k],q[a])-ang(p[k],p[a]):0;
      const grupo=acoplar(r,l,imagenes,q[a],rot+(giros?.[l]||0));
      if(grupo){grupo.forEach(capa);visibles++}
      continue;
    }
    const c=r.capas[id],f=imagenes.get(c?.pieza);
    if(!f)continue;
    const anc=resolverAnclajeCapa(v,p,id,a,c,f);
    const kA=q[anc.socket]?anc.socket:a;
    if(!q[kA])continue;
    let giro=c.giro*Math.PI/180;
    if(b&&q[b]&&p[kA]&&p[b])giro+=ang(q[kA],q[b])-ang(p[kA],p[b]);
    if(id==='cabeza')giro+=cabeza*Math.PI/180;
    if(id==='pieDel'||id==='pieTras')giro+=((pies?.[id.slice(3)]||0)*Math.PI/180);
    const dirRest=(b&&p[kA]&&p[b])?{x:p[b].x-p[kA].x,y:p[b].y-p[kA].y}:null;
    const prep=prepararCapaUniones(f,id,anc.piv,dirRest);
    const u=prep.union;
    if(u&&(id==='musloDel'||id==='musloTras')&&q.pelvis&&typeof ctx.lineTo==='function'){
      ctx.save();
      const ox=(u.cN*u.nx*Math.cos(giro)-u.cN*u.ny*Math.sin(giro))*c.s;
      const oy=(u.cN*u.nx*Math.sin(giro)+u.cN*u.ny*Math.cos(giro))*c.s;
      const hx=q[kA].x+ox,hy=q[kA].y+oy;
      const tx=hx+(q.pelvis.x-hx)*0.45,ty=hy-Math.max(u.radio*0.35*c.s,Math.max(0,hy-q.pelvis.y)*0.55);
      ctx.strokeStyle=u.color;ctx.lineCap='round';ctx.lineWidth=u.radio*1.86*c.s;
      ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(hx,hy);ctx.stroke();
      ctx.restore();
    }
    const puente=u&&['piernaDel','piernaTras','antebrazoDel','antebrazoTras'].includes(id)
      ?{cx:u.cN*u.nx,cy:u.cN*u.ny,r:u.radio*(id.startsWith('pierna')?0.91:0.88),color:u.color}:null;
    capa({...q[kA],s:c.s,giro,f,img:prep.img,piv:anc.piv,puente});visibles++;
    if(id==='cabeza'&&cara){
      ctx.save();ctx.translate(q[kA].x,q[kA].y);ctx.rotate(giro);ctx.translate(-p[kA].x,-p[kA].y);
      const av=componer(ctx,v,v.rostro,imagenes,cara.boca,cara.ojos,cara.hocico,cara.cejas,false,cara.pose||null,0,cara);
      if(av)avisosCara.push(av);
      ctx.restore();
    }
  }
  if(guia||(!escena&&!visibles)){
    ctx.lineWidth=3/sc;
    for(const {a,b} of segmentos(v)){
      const u=q[a.k],z=q[b.k];
      if(!u||!z)continue;
      ctx.strokeStyle=b.k.endsWith('Tras')?'#688ec3':'#56baff';
      ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(z.x,z.y);ctx.stroke();
    }
    for(const a of Object.values(q)){
      ctx.fillStyle='#d3f5ff';ctx.beginPath();ctx.arc(a.x,a.y,4/sc,0,2*Math.PI);ctx.fill();
    }
  }
  if(v?.rigUniversal?.huesos){
    dibujarRigUniversal(ctx,v.rigUniversal,v.w,v.h,t,{accion:r?.accion||'caminar',ritmo:r?.ritmo||1,capas:r?.capas,imagenes,guia:guia||!escena,salida:Boolean(escena)});
  }
  if(esp)ctx.restore();
  if(!escena)ctx.restore();
  return avisosCara.join(' ');
}

const COLOR_GRUPO={tronco:'#93c5fd',cabeza:'#fde68a',brazo:'#56baff',pierna:'#688ec3',cola:'#f472b6',tentaculo:'#a78bfa',ala:'#34d399',cuerno:'#fbbf24'};
export function dibujarRigUniversal(ctx,rig,w,h,t=0,{accion='caminar',ritmo=1,capas=null,imagenes=null,guia=true,salida=false}={}){
  if(!rig?.huesos?.length)return 0;
  const pose=evaluarRigUniversal(rig,t,{accion,ritmo});
  const orden=[...rig.huesos].sort((a,b)=>(a.z||0)-(b.z||0));
  let dibujadas=0;
  for(const b of orden){
    const pt=pose[b.id];if(!pt)continue;
    const c=capas?.[b.id],f=c&&imagenes?.get?.(c.pieza);
    if(f){
      ctx.save();
      ctx.translate(pt.x*w,pt.y*h);
      ctx.rotate((pt.rot||0)+((c.giro||0)*Math.PI/180));
      const sc=c.s||1;ctx.scale(sc,sc);
      ctx.drawImage(f.img,-(f.piv?.x||f.img.width/2),-(f.piv?.y||f.img.height/2));
      ctx.restore();
      dibujadas++;
    }
  }
  if(!salida&&(guia||!dibujadas)){
    ctx.save();
    ctx.lineCap='round';ctx.lineWidth=Math.max(2,Math.min(w,h)*0.008);
    for(const b of orden){
      if(!b.padre)continue;
      const a=pose[b.padre],z=pose[b.id];
      if(!a||!z)continue;
      ctx.strokeStyle=COLOR_GRUPO[b.grupo]||'#56baff';
      ctx.beginPath();ctx.moveTo(a.x*w,a.y*h);ctx.lineTo(z.x*w,z.y*h);ctx.stroke();
    }
    const rad=Math.max(3,Math.min(w,h)*0.011);
    for(const b of orden){
      const z=pose[b.id];if(!z)continue;
      ctx.fillStyle=b.tipo==='cabeza'?'#fef08a':'#d3f5ff';
      ctx.beginPath();ctx.arc(z.x*w,z.y*h,rad,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  return dibujadas;
}
