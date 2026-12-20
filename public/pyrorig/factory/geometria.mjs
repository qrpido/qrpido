import { firma, exigir } from '../core/base.mjs';

function caja(a,b){
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x)+1,h:Math.abs(a.y-b.y)+1};
}
function dentro(c,p){return p&&p.x>=c.x&&p.y>=c.y&&p.x<c.x+c.w&&p.y<c.y+c.h}
function relativo(c,p){return {x:p.x-c.x,y:p.y-c.y}}
function limpiar(data,w,h,p,t){
  const i=p.y*w+p.x,k=i*4,r=data[k],g=data[k+1],b=data[k+2];
  const cola=new Uint32Array(w*h);
  let n=0;
  function toma(j){
    const s=j*4;
    if(data[s+3]&&Math.max(Math.abs(data[s]-r),Math.abs(data[s+1]-g),Math.abs(data[s+2]-b))<=t){
      data[s+3]=0;cola[n++]=j;
    }
  }
  toma(i);
  for(let a=0;a<n;a++){
    const j=cola[a];
    if(j%w)toma(j-1);
    if(j%w<w-1)toma(j+1);
    if(j>=w)toma(j-w);
    if(j<w*(h-1))toma(j+w);
  }
  return n;
}
async function vincular(p,m){
  const c=m?.corte,v=m?.pivote;
  exigir(c&&v&&[c.x,c.y,c.w,c.h,v.x,v.y].every(Number.isSafeInteger)&&c.x>=0&&c.y>=0&&
    c.w===p.w&&c.h===p.h&&dentro({x:0,y:0,w:p.w,h:p.h},v)&&/^[a-f0-9]{64}$/.test(m.fuente),'Registro de pieza inválido');
  p.rig={fuente:m.fuente,corte:{x:c.x,y:c.y,w:c.w,h:c.h},pivote:{x:v.x,y:v.y}};
  p.clave=await firma([p.sha,p.nombre,p.rig]);
  // Metadato derivado, fuera de la clave para conservar referencias anteriores.
  if(Array.isArray(m.silueta)&&m.silueta.length>=3&&m.silueta.length<=256&&
    m.silueta.every(q=>[q?.x,q?.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)))
    p.rig.silueta=m.silueta.map(({x,y})=>({x,y}));
  return p;
}
const limitar=(v,a,b)=>Math.min(b,Math.max(a,v));
function ajustar(c,p,lado,dx,dy){
  if(lado==='m')return {...c,x:limitar(c.x+dx,0,p.w-c.w),y:limitar(c.y+dy,0,p.h-c.h)};
  let {x,y}=c,r=x+c.w,b=y+c.h;
  if(lado.includes('w'))x=limitar(x+dx,0,r-1);
  if(lado.includes('e'))r=limitar(r+dx,x+1,p.w);
  if(lado.includes('n'))y=limitar(y+dy,0,b-1);
  if(lado.includes('s'))b=limitar(b+dy,y+1,p.h);
  return {x,y,w:r-x,h:b-y};
}
function detectar(c,p,w,h,u,v){
  const x=c.x*w/p.w,y=c.y*h/p.h,r=(c.x+c.w)*w/p.w,b=(c.y+c.h)*h/p.h;
  if(u<x-22||u>r+22||v<y-22||v>b+22)return '';
  const dx=Math.min(Math.abs(u-x),Math.abs(u-r)),dy=Math.min(Math.abs(v-y),Math.abs(v-b));
  const horizontal=u<(x+r)/2?'w':'e',vertical=v<(y+b)/2?'n':'s';
  if(dx<=22&&dy<=22&&!(u>x+(r-x)*.32&&u<r-(r-x)*.32&&v>y+(b-y)*.32&&v<b-(b-y)*.32))return vertical+horizontal;
  if(dx<=Math.min(13,(r-x)*.25))return horizontal;
  if(dy<=Math.min(13,(b-y)*.25))return vertical;
  return u>=x&&u<=r&&v>=y&&v<=b?'m':'';
}

export { caja, dentro, relativo, limpiar, vincular, limitar, ajustar, detectar };
