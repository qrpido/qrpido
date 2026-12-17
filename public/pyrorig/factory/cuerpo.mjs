import {extras,revisarGestos} from "./gestos.mjs";
import {exigir} from '../core/base.mjs';
const lateral=(n,l)=>n+(l==='Del'?' delantero':' trasero');
const piernas=l=>[
  ['muslo'+l,'cadera'+l,'rodilla'+l,lateral('Muslo',l)],
  ['pierna'+l,'rodilla'+l,'tobillo'+l,lateral('Pantorrilla',l)],
  ['pie'+l,'tobillo'+l,null,lateral('Pie',l)]];
const brazos=l=>[
  ['brazo'+l,'hombro'+l,'codo'+l,lateral('Brazo',l)],
  ['antebrazo'+l,'codo'+l,'muneca'+l,lateral('Antebrazo',l)],
  ['mano'+l,'muneca'+l,null,lateral('Mano',l)]];
export const partes=[...brazos('Tras'),...piernas('Tras'),...piernas('Del'),
  ['pelvis','pelvis',null,'Pelvis'],['torso','pelvis','cuello_base','Tronco'],
  ['cabeza','cabeza_pivote',null,'Cabeza'],...brazos('Del')];
export const crearCuerpo=()=>({accion:'caminar',ritmo:1,paso:1,direccion:1,capas:{}});
export const puntos=v=>Object.fromEntries(v.puntos.map(p=>[p.k,p]));
export const distancia=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function faltantes(v){
  const mapa=puntos(v);
  return ['pelvis','caderaDel','rodillaDel','tobilloDel','caderaTras','rodillaTras','tobilloTras'].filter(k=>!mapa[k]);
}
export function comprobarCuerpo(v,index){
  const r=v.cuerpo;
  if(!r)return;
  exigir(["caminar","correr","quieto"].includes(r.accion)&&[.75,1,1.25].includes(r.ritmo)&&[.65,1,1.2].includes(r.paso)
    &&[1,-1].includes(r.direccion)&&r.capas&&typeof r.capas==='object'&&!Array.isArray(r.capas),'Movimiento incompatible.');
  for(const [id,c] of Object.entries(r.capas)){
    exigir((extras.includes(id)||partes.some(([k])=>k===id))&&typeof c.pieza==='string'&&/^[0-9a-f]{64}$/.test(c.pieza)
      &&c.pieza!==v.pieza&&Number.isFinite(c.s)&&c.s>=.01&&c.s<=20&&(!['pieDel','pieTras'].includes(id)||c.giro===0)&&Number.isFinite(c.giro)&&Math.abs(c.giro)<=180,'Capa de cuerpo inválida.');
    if(index)exigir(index.get(c.pieza)?.rig,'Falta una pieza del cuerpo.');
  }
  revisarGestos(v,index);
}
// Mismo umbral alfa del compositor de suelo. Ignorar el relleno transparente.
export function bordeSuela(bytes,w,h){
  for(let y=h-1;y>=0;y--)for(let x=0;x<w;x++)if(bytes[(y*w+x)*4+3]>=128)return y+1;
  return null;
}
export function medirSuela(img,p){
  const cv=document.createElement('canvas');
  cv.width=p.w;cv.height=Math.min(64,p.h);
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  for(let fin=p.h;fin>0;fin-=cv.height){
    const h=Math.min(cv.height,fin);
    ctx.clearRect(0,0,p.w,h);ctx.drawImage(img,0,fin-h,p.w,h,0,0,p.w,h);
    const limite=bordeSuela(ctx.getImageData(0,0,p.w,h).data,p.w,h);
    if(limite!==null)return fin-h+limite-p.rig.pivote.y;
  }
  throw Error('El calzado no tiene una suela visible.');
}
