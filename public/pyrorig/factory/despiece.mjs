import {exigir} from '../core/base.mjs';
import {preparar} from './imagen.mjs';
import {vincular} from './geometria.mjs';
export function geometriaDespiece(vertices,pivote,w,h){
  exigir(Array.isArray(vertices)&&vertices.length>=3&&vertices.length<=100,'Marca entre 3 y 100 puntos.');
  const valido=p=>p&&Number.isInteger(p.x)&&Number.isInteger(p.y)&&p.x>=0&&p.x<w&&p.y>=0&&p.y<h;
  exigir(vertices.every(valido)&&valido(pivote),'Puntos fuera de la imagen.');
  const x=Math.min(...vertices.map(p=>p.x)),y=Math.min(...vertices.map(p=>p.y));
  const cw=Math.max(...vertices.map(p=>p.x))-x+1,ch=Math.max(...vertices.map(p=>p.y))-y+1;
  const area=Math.abs(vertices.reduce((s,p,i)=>{const q=vertices[(i+1)%vertices.length];return s+p.x*q.y-q.x*p.y},0))/2;
  exigir(cw>=2&&ch>=2&&area>=2,'El contorno no tiene área.');
  exigir(pivote.x>=x&&pivote.x<x+cw&&pivote.y>=y&&pivote.y<y+ch,'Coloca el pivote dentro del encuadre de la pieza.');
  return {corte:{x,y,w:cw,h:ch},pivote:{x:pivote.x-x,y:pivote.y-y}};
}
export async function recortarSegmento(img,fuente,vertices,pivote,nombre){
  const g=geometriaDespiece(vertices,pivote,img.naturalWidth,img.naturalHeight),c=g.corte;
  const cv=document.createElement('canvas');cv.width=c.w;cv.height=c.h;
  try{
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.beginPath();vertices.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](p.x-c.x,p.y-c.y));ctx.closePath();
    ctx.clip('evenodd');ctx.drawImage(img,-c.x,-c.y);
    exigir(ctx.getImageData(0,0,c.w,c.h).data.some((a,i)=>i%4===3&&a>0),'Pieza transparente.');
    const png=await new Promise(ok=>cv.toBlob(ok,'image/png'));exigir(png,'No se pudo recortar.');
    const p=await preparar(png,nombre+'.png');
    return vincular(p,{...g,fuente:fuente.sha});
  }finally{cv.width=cv.height=1}
}
