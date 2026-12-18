import {destino,grupo,solapa} from '../factory/rostro.mjs';
import {palabraAVisemasPiro} from './visemas.mjs';
export function secuencia(texto,capas){
  const pedidos=texto.trim().split(/\s+/).flatMap(palabraAVisemasPiro);
  return {pasos:pedidos.filter(k=>capas[k]),faltan:[...new Set(pedidos.filter(k=>!capas[k]))]};
}
export function componer(ctx,v,r,imagenes,boca,ojos,hocico,cejas='cejas',base=true){
  const {trufa_fija:t,mandibula_mascara:m}=r.zonas;
  const avisos=[];
  const rect=b=>ctx.rect(b.x,b.y,b.w,b.h);
  if(base)ctx.drawImage(imagenes.get(v.pieza).img,0,0,v.w,v.h);
  for(const k of [ojos,cejas,boca]){
    const ref=r.capas[k];if(!ref)continue;
    const capa=imagenes.get(ref.pieza);
    if(!capa||capa.p.sha!==ref.sha){avisos.push('Imagen ausente');continue}
    const b=destino(r,k,capa.p);
    if(grupo(k)==='boca'&&((hocico&&(!t||!m))||solapa(m,t))){avisos.push('Define la trufa y la mandíbula sin cruzarlas.');continue}
    ctx.save();
    try{
      if(t){ctx.beginPath();rect({x:0,y:0,w:v.w,h:v.h});rect(t);ctx.clip('evenodd')}
      if(m&&grupo(k)==='boca'){
        ctx.beginPath();rect(m);ctx.clip();
        if(b.x<m.x||b.y<m.y||b.x+b.w>m.x+m.w||b.y+b.h>m.y+m.h)avisos.push('La máscara limita la boca. Revisa sus bordes.');
      }
      ctx.drawImage(capa.img,b.x,b.y,b.w,b.h);
    }finally{ctx.restore()}
  }
  return avisos.join(' ');
}
