import {giroEn} from './articulado.mjs';
import {EXPRESIONES_MEME} from './expresiones-meme.mjs';
export const INTENCIONES=Object.freeze({
  afirmar:{nombre:'Asentir',cara:'neutra',torso:2,cabeza:11,hombro:1,codo:3},
  preguntar:{nombre:'Preguntar con la mano',cara:'ceja_incredula',torso:-2,cabeza:6,hombro:13,codo:28},
  detener:{nombre:'Pedir una pausa',cara:'ojos_plato',torso:-4,cabeza:-4,hombro:19,codo:24},
  escucha:{nombre:'Escucha atenta',cara:'neutra',torso:2,cabeza:-5,hombro:3,codo:6},
  duda:{nombre:'Duda contenida',cara:'ceja_incredula',torso:-3,cabeza:8,hombro:7,codo:12},
  alerta:{nombre:'Alerta',cara:'ojos_plato',torso:-5,cabeza:-7,hombro:12,codo:18},
  explicar:{nombre:'Explicar',cara:'sarcasmo',torso:3,cabeza:4,hombro:16,codo:22},
  calma:{nombre:'Calma',cara:'deadpan',torso:1,cabeza:2,hombro:-3,codo:-4}
});
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const suave=x=>{x=clamp(x,0,1);return x*x*(3-2*x)};
export function validarIntenciones(xs){
  const finales={voz:0,escena:0};
  function libre(x){const k=x.reloj??'voz';if(!['voz','escena'].includes(k)||finales[k]>x.inicio)return false;finales[k]=x.fin;return true}
  return Array.isArray(xs)&&xs.length<=120&&xs.every((x,i)=>x&&
    Object.hasOwn(EXPRESIONES_MEME,x.expresion)&&Number.isFinite(x.inicio)&&x.inicio>=0&&
    Number.isFinite(x.fin)&&x.fin>x.inicio&&x.fin<=3600&&Number.isFinite(x.intensidad)&&
    x.intensidad>=0&&x.intensidad<=1&&libre(x));
}
export function expresionEn(xs,t,reloj='voz'){
  const x=xs?.find(x=>(x.reloj??'voz')===reloj&&x.inicio<=t&&t<x.fin);
  if(!x)return null;
  const r=Math.min(.2,(x.fin-x.inicio)/2);
  return {...x,peso:x.intensidad*suave((t-x.inicio)/r)*suave((x.fin-t)/r)};
}
// Crea claves de intención aditivas, sin reemplazar las claves manuales existentes.
export function aplicarIntencionMontaje(m,id,inicio,fin,intensidad=.65){
  const p=INTENCIONES[id];
  if(!p||!Number.isInteger(inicio)||!Number.isInteger(fin)||inicio<0||fin>=m.frames||fin-inicio<6||
    !Number.isFinite(intensidad)||intensidad<0||intensidad>1)throw Error('Elige un tramo de al menos siete cuadros.');
  const n=structuredClone(m);let pistas=0,claves=0;
  for(const b of n.huesos){
    const padre=n.huesos.find(x=>x.id===b.padre);
    const lado=Math.sign(b.x-.5)||Math.sign((padre?.x??.5)-.5)||1;
    const a=b.id==='torso'?p.torso:/^cabeza_/.test(b.id)?p.cabeza:
      /^brazo_\d+_hombro$/.test(b.id)?-lado*p.hombro:
      /^brazo_\d+_codo$/.test(b.id)?-lado*p.codo:
      /^brazo_\d+_muneca$/.test(b.id)?lado*p.codo*.38:0;
    if(!a)continue;
    const originales=structuredClone(b.claves);
    // Evita invadir intervalos ya animados por el autor.
    if(originales.some(k=>k.f>inicio&&k.f<fin))continue;
    const total=fin-inicio;
    const brazo=b.id.startsWith('brazo_');
    const mano=b.id.endsWith('_muneca');
    const principal=lado===(id==='preguntar'?-1:1);
    const fuerza=brazo&&!principal?({detener:.18,preguntar:.22,explicar:.47,duda:.36}[id]??.82):1;
    const patron={
      afirmar:[-.14,1,-.26],preguntar:[-.13,1,.88],detener:[-.08,1,.92],
      alerta:[-.12,1,.64],escucha:[.22,.89,1],calma:[.3,.8,.95],duda:[-.08,1,.82],explicar:[-.15,1,.58]
    }[id];
    // Anticipación, ataque y asentamiento con arrastre distal.
    for(const [u,peso] of [[0,0],[.2,patron[0]],[.48,patron[1]],[.72,patron[2]],[1,0]]){

      const desfase=brazo&&total>=16?Number(lado>0)+(mano?2:Number(b.id.endsWith('_codo'))):0;
      const f=inicio+Math.round(total*u)+(u>0&&u<1?desfase:0);
      if(b.claves.some(k=>k.f===f))continue;
      b.claves.push({f,curva:u===.2&&(id==='alerta'||id==='detener')?'golpe':u===.2?'frenar':'suave',a:clamp(giroEn(originales,f,m.frames)+a*intensidad*fuerza*(mano&&u===.72?Math.min(1,peso+.16):peso),b.min??-360,b.max??360)});
      claves++;
    }
    b.claves.sort((a,b)=>a.f-b.f);pistas++;
  }
  return {montaje:n,pistas,claves};
}
