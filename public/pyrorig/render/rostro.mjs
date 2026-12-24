import {destino,grupo,solapa} from '../factory/rostro.mjs';
import {palabraAVisemasPiro} from './visemas.mjs';
export function secuencia(texto,capas){
  const pedidos=texto.trim().split(/\s+/).flatMap(palabraAVisemasPiro);
  return {pasos:pedidos.filter(k=>capas[k]),faltan:[...new Set(pedidos.filter(k=>!capas[k]))]};
}
const buferOjo=new WeakMap();
function lienzoOjo(ctx,w,h){
  let cv=buferOjo.get(ctx);
  if(!cv){cv=document.createElement('canvas');buferOjo.set(ctx,cv)}
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const g=cv.getContext('2d');g.clearRect(0,0,w,h);return g;
}
export function componer(ctx,v,r,imagenes,boca,ojos,hocico,cejas='cejas',base=true,pose=null,mandibula=0,extras=null){
  const {trufa_fija:t,mandibula_mascara:m}=r.zonas;
  const avisos=[];
  const rect=b=>ctx.rect(b.x,b.y,b.w,b.h);
  const sellada=boca==="boca_mbp"||pose?.selloLabial;
  const coart=sellada?null:extras?.coarticulacion||null;
  const miradaObj=extras?.miradaObjetivo||null;
  if(base)ctx.drawImage(imagenes.get(v.pieza).img,0,0,v.w,v.h);

  const canalesBocaInterna=sellada?[]:['boca_interior','boca_lengua','boca_dientes'].filter(k=>r.capas[k]);
  const canalesParpado=['parpado_izq','parpado_der'].filter(k=>r.capas[k]);
  const canalesPupila=['pupila_izq','pupila_der'].filter(k=>r.capas[k]);
  const canalesCejasInd=['ceja_izq','ceja_der'].filter(k=>r.capas[k]);
  const tienePupilas=canalesPupila.length>0;
  if(miradaObj&&!pose?.miradaForzada&&ojos!=='ojos_cerrados'&&r.capas.ojos_abiertos)ojos='ojos_abiertos';
  const listaCejas=canalesCejasInd.length?canalesCejasInd:[cejas];
  const lista=[ojos,...(ojos==='ojos_cerrados'?[]:canalesPupila),...canalesParpado,...listaCejas,...canalesBocaInterna,boca];

  const refOjoBase=r.capas[ojos]||r.capas.ojos_abiertos;
  const capaOjoBase=refOjoBase?imagenes.get(refOjoBase.pieza):null;
  const boxOjoBase=capaOjoBase&&capaOjoBase.p.sha===refOjoBase.sha?destino(r,ojos,capaOjoBase.p):null;

  for(const k of lista){
    const ref=r.capas[k];if(!ref)continue;
    const capa=imagenes.get(ref.pieza);
    if(!capa||capa.p.sha!==ref.sha){avisos.push('Imagen ausente');continue}
    const b=destino(r,k,capa.p);
    const esBoca=grupo(k)==='boca';
    if(esBoca&&((hocico&&(!t||!m))||solapa(m,t))){avisos.push('Define la trufa y la mandíbula sin cruzarlas.');continue}
    ctx.save();
    try{
      if(t){ctx.beginPath();rect({x:0,y:0,w:v.w,h:v.h});rect(t);ctx.clip('evenodd')}
      if(m&&esBoca){
        ctx.beginPath();rect(m);ctx.clip();
        if(k===boca&&(b.x<m.x||b.y<m.y||b.x+b.w>m.x+m.w||b.y+b.h>m.y+m.h))avisos.push('La máscara limita la boca. Revisa sus bordes.');
      }
      if(!sellada&&mandibula&&esBoca){
        const bisagra=v.puntos?.find(p=>p.k==='mandibula_bisagra');
        const aperturaBase={boca_aa:1,boca_oh:.8,boca_oo:.52,boca_ee:.38,boca_fv:.18,boca_sh:.25}[boca]??0;
        const apertura=coart?coart.apertura:aperturaBase;
        if(bisagra&&apertura>1e-4){
          const mult=k==='boca_dientes'?0.35:k==='boca_lengua'?0.72:1;
          ctx.translate(bisagra.x,bisagra.y);
          ctx.rotate(mandibula*apertura*mult*Math.PI/180);
          ctx.translate(-bisagra.x,-bisagra.y);
        }
      }
      const cx=b.x+b.w/2,cy=b.y+b.h/2;
      if(k==='pupila_izq'||k==='pupila_der'){
        const px=miradaObj?.x??pose?.pupila?.x??0;
        const py=miradaObj?.y??pose?.pupila?.y??0;
        const dx=Math.max(-1,Math.min(1,px))*b.w*0.14;
        const dy=Math.max(-1,Math.min(1,py))*b.h*0.14;
        const esc=Math.max(0.7,Math.min(1.25,pose?.pupila?.escala??1));
        if(boxOjoBase&&typeof document!=='undefined'&&capaOjoBase?.img?.width){
          const bw=Math.max(1,Math.ceil(boxOjoBase.w)),bh=Math.max(1,Math.ceil(boxOjoBase.h));
          const g=lienzoOjo(ctx,bw,bh);
          g.save();
          try{
            g.drawImage(capaOjoBase.img,0,0,bw,bh);
            g.globalCompositeOperation='source-in';
            g.translate(cx-boxOjoBase.x+dx,cy-boxOjoBase.y+dy);
            g.scale(esc,esc);
            g.drawImage(capa.img,-b.w/2,-b.h/2,b.w,b.h);
          }finally{g.restore()}
          ctx.drawImage(g.canvas,boxOjoBase.x,boxOjoBase.y,boxOjoBase.w,boxOjoBase.h);
        }else{
          if(boxOjoBase&&typeof ctx.clip==='function'){ctx.beginPath();rect(boxOjoBase);ctx.clip();}
          ctx.translate(cx+dx,cy+dy);
          if(typeof ctx.scale==='function')ctx.scale(esc,esc);
          ctx.drawImage(capa.img,-b.w/2,-b.h/2,b.w,b.h);
        }
      }else if(k==='parpado_izq'||k==='parpado_der'){
        const cierre=k==='parpado_izq'?(pose?.parpadoL??0):(pose?.parpadoR??0);
        if(cierre>0.01){
          ctx.translate(cx,b.y);
          ctx.scale(1,Math.max(0.15,Math.min(1.25,cierre)));
          ctx.drawImage(capa.img,-b.w/2,0,b.w,b.h);
        }
      }else if(esBoca&&k===boca&&coart&&(coart.mejillas>0.02||coart.pesoSiguiente>0.02)){
        const mj=coart.mejillas||0;
        const sx=1-mj*0.06,sy=1+mj*0.07;
        ctx.translate(cx,cy);
        ctx.scale(sx,sy);
        ctx.drawImage(capa.img,-b.w/2,-b.h/2,b.w,b.h);
        if(coart.siguiente&&coart.pesoSiguiente>0.02&&r.capas[coart.siguiente]){
          const refSig=r.capas[coart.siguiente],capSig=imagenes.get(refSig.pieza);
          if(capSig&&capSig.p.sha===refSig.sha){
            const prevA=ctx.globalAlpha??1;
            ctx.globalAlpha=prevA*coart.pesoSiguiente;
            ctx.drawImage(capSig.img,-b.w/2,-b.h/2,b.w,b.h);
            ctx.globalAlpha=prevA;
          }
        }
      }else if((pose&&(pose.clave!=='neutra'||(pose.acentoVocal&&grupo(k)==='cejas')))||miradaObj){
        ctx.translate(cx,cy);
        if(k==='ceja_izq'||k==='ceja_der'){
          const yC=k==='ceja_izq'?(pose?.ceja?.yL??0):(pose?.ceja?.yR??0);
          const rC=k==='ceja_izq'?(pose?.ceja?.rotL??0):(pose?.ceja?.rotR??0);
          ctx.translate(0,-yC*b.h*0.28);
          ctx.rotate(rC*0.22);
        }else if(grupo(k)==='cejas'&&pose){
          const yL=pose.ceja?.yL??0,yR=pose.ceja?.yR??0;
          const rL=pose.ceja?.rotL??0,rR=pose.ceja?.rotR??0;
          const dy=-((yL+yR)/2)*b.h*0.28;
          const ang=((rL-rR)/2+(yL-yR)*0.25)*0.18;
          ctx.translate(0,dy);ctx.rotate(ang);
        }else if(k===ojos&&!tienePupilas&&ojos!=='ojos_cerrados'&&(!pose?.miradaRegistrada||(miradaObj&&!pose.miradaForzada&&ojos==='ojos_abiertos'))){
          const px=miradaObj?.x??pose?.pupila?.x??0;
          const py=miradaObj?.y??pose?.pupila?.y??0;
          const dx=Math.max(-1,Math.min(1,px))*b.w*0.07;
          const dy=Math.max(-1,Math.min(1,py))*b.h*0.07;
          ctx.translate(dx,dy);
        }
        ctx.drawImage(capa.img,-b.w/2,-b.h/2,b.w,b.h);
      }else{
        ctx.drawImage(capa.img,b.x,b.y,b.w,b.h);
      }
    }finally{ctx.restore()}
  }
  return avisos.join(' ');
}
