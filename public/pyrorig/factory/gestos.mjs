import {exigir} from '../core/base.mjs';
export const gestos={libre:'Natural',saludo:'Saludar',indice:'Señalar',palma:'Explicar',agarre:'Sostener'};
export const lados=['Del','Tras'];
export const extras=lados.flatMap(l=>['objeto'+l,...Object.keys(gestos).slice(1).map(g=>g+l)]);
export const modo=(r,l)=>r.gestos?.[l]??'libre';
export const mano=(r,l)=>modo(r,l)==='libre'?'mano'+l:modo(r,l)+l;
export function revisarGestos(v,index){
  const r=v.cuerpo;
  if(r.gestos!==undefined)exigir(r.gestos&&typeof r.gestos==='object'&&!Array.isArray(r.gestos)&&
    Object.entries(r.gestos).every(([l,g])=>lados.includes(l)&&Object.hasOwn(gestos,g)),'Gesto desconocido.');
  for(const l of lados){
    const obj=r.capas['objeto'+l];
    if(obj){
      exigir(r.capas['agarre'+l]||r.capas['mano'+l],'Asigna una mano antes de sujetar un objeto.');
      exigir([obj.x,obj.y].every(a=>Number.isFinite(a)&&a>=0&&a<=1)&&typeof obj.encima==='boolean','Revisa el punto de agarre.');
    }
  }
}
