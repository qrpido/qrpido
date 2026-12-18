import {componer} from './rostro.mjs';
import {acoplar} from './gestos.mjs';
import {partes} from '../factory/cuerpo.mjs';
import {segmentos} from '../factory/esqueleto.mjs';
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
export function dibujarCuerpo(ctx,v,r,m,t,imagenes,guia,cara,escena=false){
  const {q,dx,piso,cabeza,giros}=m.evaluar(t),p=m.p;
  const {width:w,height:h}=ctx.canvas;
  const margen=Object.values(r.gestos||{}).some(g=>g!=="libre")?m.L*1.4:m.L*.6;
  const sc=Math.min(w/(v.w+margen),h/(Math.max(v.h,piso)+margen*.65));
  if(!escena){
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w/2-(v.w/2+dx)*sc,h*.88-piso*sc);
  ctx.scale(sc,sc);
  ctx.fillStyle='#577798';
  const ini=v.w/2+dx-w/(2*sc),salto=m.L/4;
  ctx.fillRect(ini,piso,w/sc,2/sc);
  for(let i=Math.floor(ini/salto);i*salto<ini+w/sc;i++)ctx.fillRect(i*salto,piso,2/sc,8/sc);
  }
  function capa({x,y,s,giro,f}){
    ctx.save();ctx.translate(x,y);ctx.rotate(giro);ctx.scale(s,s);
    ctx.drawImage(f.img,-f.piv.x,-f.piv.y);ctx.restore();
  }
  let visibles=0;
  for(const [id,a,b] of partes){
    if(id.startsWith('mano')&&q[a]){
      const l=id.slice(4),k='codo'+l;
      const rot=q[k]?ang(q[k],q[a])-ang(p[k],p[a]):0;
      const grupo=acoplar(r,l,imagenes,q[a],rot+(giros?.[l]||0));
      if(grupo){grupo.forEach(capa);visibles++}
      continue;
    }
    const c=r.capas[id],f=imagenes.get(c?.pieza);
    if(!f||!q[a])continue;
    let giro=c.giro*Math.PI/180;
    if(b&&q[b])giro+=ang(q[a],q[b])-ang(p[a],p[b]);
    if(id==='cabeza')giro+=cabeza*Math.PI/180;
    capa({...q[a],s:c.s,giro,f});visibles++;
    if(id==='cabeza'&&cara){
      ctx.save();ctx.translate(q[a].x,q[a].y);ctx.rotate(giro);ctx.translate(-p[a].x,-p[a].y);
      componer(ctx,v,v.rostro,imagenes,cara.boca,cara.ojos,cara.hocico,cara.cejas,false);
      ctx.restore();
    }
  }
  if(guia||(!escena&&!visibles)){
    ctx.lineWidth=3/sc;
    for(const {a,b} of segmentos(v)){
      const u=q[a.k],z=q[b.k];
      ctx.strokeStyle=b.k.endsWith('Tras')?'#688ec3':'#56baff';
      ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(z.x,z.y);ctx.stroke();
    }
    for(const a of Object.values(q)){
      ctx.fillStyle='#d3f5ff';ctx.beginPath();ctx.arc(a.x,a.y,4/sc,0,2*Math.PI);ctx.fill();
    }
  }
  if(!escena)ctx.restore();
}
