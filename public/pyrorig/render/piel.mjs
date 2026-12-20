import {enlacePiel,deformar} from '../factory/anatomia.mjs';
const cache=new WeakMap();
// Solo se leen los originales al cambiar de imagen. El límite de resolución
// se aplica a la textura temporal, nunca al PNG de la biblioteca.
function textura(img){
  if(cache.has(img))return cache.get(img);
  const cv=document.createElement('canvas'),s=Math.min(1,1024/Math.max(img.width,img.height));
  cv.width=Math.max(1,Math.round(img.width*s));cv.height=Math.max(1,Math.round(img.height*s));
  const g=cv.getContext('2d',{willReadFrequently:true});
  g.drawImage(img,0,0,cv.width,cv.height);
  const tex=g.getImageData(0,0,cv.width,cv.height);
  cache.set(img,tex);return tex;
}
function eje(n,centro,r){
  const valores=[0,n];
  for(let x=1;x<8;x++)valores.push(x*n/8);
  for(let i=-6;i<=6;i++){
    const v=centro+r*i/5;
    if(v>0&&v<n)valores.push(v);
  }
  return [...new Set(valores)].sort((a,b)=>a-b);
}
export function mallaPiel(w,h,e,a,volumen){
  const xx=eje(w,e.x,e.radio),yy=eje(h,e.y,e.radio);
  const filas=yy.map(y=>xx.map(x=>({...deformar({x,y},e,a,volumen),u:x,v:y})));
  const caras=[];
  for(let j=1;j<yy.length;j++)for(let i=1;i<xx.length;i++){
    const p=filas[j-1],q=filas[j];
    caras.push([p[i-1],p[i],q[i]],[p[i-1],q[i],q[i-1]]);
  }
  return {caras,puntos:filas.flat()};
}
// Una única superficie RGBA evita las costuras de recortes Canvas por triángulo.
function raster(dst,src,a,b,c,sx,sy){
  const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y;
  const det=bx*cy-by*cx;
  if(det<=1e-8)return;
  const l=Math.max(0,Math.floor(Math.min(a.x,b.x,c.x))),r=Math.min(dst.width,Math.ceil(Math.max(a.x,b.x,c.x)));
  const t=Math.max(0,Math.floor(Math.min(a.y,b.y,c.y))),d=Math.min(dst.height,Math.ceil(Math.max(a.y,b.y,c.y)));
  const pixels=src.data,out=dst.data;
  for(let y=t;y<d;y++)for(let x=l;x<r;x++){
    const dx=x+.5-a.x,dy=y+.5-a.y;
    const u=(dx*cy-dy*cx)/det,v=(dy*bx-dx*by)/det;
    if(u< -1e-7||v< -1e-7||u+v>1.0000001)continue;
    const X=Math.max(0,Math.min(src.width-1,(a.u+(b.u-a.u)*u+(c.u-a.u)*v)*sx-.5));
    const Y=Math.max(0,Math.min(src.height-1,(a.v+(b.v-a.v)*u+(c.v-a.v)*v)*sy-.5));
    const i=Math.floor(X),j=Math.floor(Y),fx=X-i,fy=Y-j;
    let alpha=0,R=0,G=0,B=0;
    for(let k=0;k<4;k++){
      const o=4*((j+(k>>1))*src.width+i+(k&1)),peso=(k&1?fx:1-fx)*(k&2?fy:1-fy);
      if(!peso)continue;
      const f=peso*pixels[o+3];alpha+=f;R+=pixels[o]*f;G+=pixels[o+1]*f;B+=pixels[o+2]*f;
    }
    const q=4*(y*dst.width+x);
    if(alpha<1||alpha<out[q+3])continue;
    out[q]=R/alpha;out[q+1]=G/alpha;out[q+2]=B/alpha;out[q+3]=alpha;
  }
}
let temporal;
export function pintarPiel(ctx,img,piv,b,pose,w,h){
  const hijo=pose.get(b.piel.hijo);
  if(!hijo)return false;
  const a=hijo.rot-pose.get(b.id).rot;
  if(Math.abs(a)<1e-7)return false;
  const e=enlacePiel(b,hijo.base,w,h,piv);
  if(!e)return false;
  const {caras,puntos}=mallaPiel(img.width,img.height,e,Math.atan2(Math.sin(a),Math.cos(a)),b.piel.volumen);
  const x=puntos.map(p=>p.x),y=puntos.map(p=>p.y);
  const x0=Math.floor(Math.min(...x)),y0=Math.floor(Math.min(...y));
  const W=Math.ceil(Math.max(...x))-x0,H=Math.ceil(Math.max(...y))-y0;
  const sc=Math.min(1,1024/Math.max(1,W,H));
  for(const p of puntos){p.x=(p.x-x0)*sc;p.y=(p.y-y0)*sc}
  const cv=temporal??=document.createElement('canvas');
  cv.width=Math.max(1,Math.ceil(W*sc));cv.height=Math.max(1,Math.ceil(H*sc));
  const g=cv.getContext('2d'),dst=g.createImageData(cv.width,cv.height),src=textura(img);
  for(const [a,b,c] of caras)raster(dst,src,a,b,c,src.width/img.width,src.height/img.height);
  g.putImageData(dst,0,0);
  ctx.drawImage(cv,x0-piv.x,y0-piv.y,cv.width/sc,cv.height/sc);
  return true;
}
