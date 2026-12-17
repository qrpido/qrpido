import {segmentos} from '../factory/esqueleto.mjs';
const ns='http://www.w3.org/2000/svg';
export function esqueleto(v){
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox',[0,0,v.w,v.h].join(' '));
  svg.setAttribute('preserveAspectRatio','none');
  svg.setAttribute('aria-hidden','true');
  for(const {a,b} of segmentos(v)){
    const l=document.createElementNS(ns,'line');
    for(const [k,n] of Object.entries({x1:a.x,y1:a.y,x2:b.x,y2:b.y}))l.setAttribute(k,n+.5);
    l.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(l);
  }
  return svg;
}
