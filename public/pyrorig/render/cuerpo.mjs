import {partes} from '../factory/cuerpo.mjs';
import {segmentos} from '../factory/esqueleto.mjs';
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
export function dibujarCuerpo(ctx,v,r,m,t,imagenes,guia){
  const {q,dx,piso,cabeza}=m.evaluar(t),p=m.p;
  const {width:w,height:h}=ctx.canvas;
  const sc=Math.min(w/(v.w+m.L*.6),h/(Math.max(v.h,piso)+m.L*.35));
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(w/2-(v.w/2+dx)*sc,h*.88-piso*sc);
  ctx.scale(sc,sc);
  ctx.fillStyle='#577798';
  const ini=v.w/2+dx-w/(2*sc),salto=m.L/4;
  ctx.fillRect(ini,piso,w/sc,2/sc);
  for(let i=Math.floor(ini/salto);i*salto<ini+w/sc;i++)ctx.fillRect(i*salto,piso,2/sc,8/sc);
  for(const [id,a,b] of partes){
    const c=r.capas[id],f=imagenes.get(c?.pieza);
    if(!f||!q[a])continue;
    let giro=c.giro*Math.PI/180;
    if(b&&q[b])giro+=ang(q[a],q[b])-ang(p[a],p[b]);
    if(id==='cabeza')giro+=cabeza*Math.PI/180;
    if(id.startsWith('mano')){
      const k='codo'+id.slice(4);
      if(q[k])giro+=ang(q[k],q[a])-ang(p[k],p[a]);
    }
    ctx.save();ctx.translate(q[a].x,q[a].y);ctx.rotate(giro);ctx.scale(c.s,c.s);
    ctx.drawImage(f.img,-f.piv.x,-f.piv.y);ctx.restore();
  }
  if(guia||!Object.keys(r.capas).length){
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
  ctx.restore();
}
