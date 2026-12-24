import {variantes,validarActuacion} from './actuacion.mjs';
import {exigir} from '../core/base.mjs';
import {sellarOjoPiro,proyectarOjoPiro} from './ojos.mjs';
export const formas=['mbp','aa','ee','oh','oo','fv','sh'];
export const canales=['ojos_abiertos','ojos_cerrados','cejas',...formas.map(x=>'boca_'+x),...variantes];
export const canalesAvanzados=['boca_interior','boca_lengua','boca_dientes','parpado_izq','parpado_der','pupila_izq','pupila_der','ceja_izq','ceja_der'];
export const canalValido=k=>canales.includes(k)||canalesAvanzados.includes(k);
export const grupo=k=>k.startsWith('parpado_')||k.startsWith('pupila_')?'ojos':k.startsWith('ceja_')?'cejas':k.split('_')[0];
export const clave=p=>p.clave||p.sha;
export const nuevaCara=()=>({capas:{},anclas:{},zonas:{}});
export function caja(a,b){
  return {x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:1+Math.abs(a.x-b.x),h:1+Math.abs(a.y-b.y)};
}
export function solapa(a,b){
  return !!(a&&b&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h);
}
export function situar(v,r,k,p){
  exigir(canalValido(k)&&p.rig?.pivote&&clave(p)!==v.pieza,'Selecciona una pieza preparada con pivote.');
  const g=grupo(k),q=p.rig.pivote;
  const origen=p.rig.fuente===v.pieza;
  const bisagra=g==='boca'&&v.puntos.find(t=>t.k==='mandibula_bisagra');
  r.anclas[g]??={x:origen?p.rig.corte.x+q.x:bisagra?bisagra.x:Math.floor(v.w/2),
    y:origen?p.rig.corte.y+q.y:bisagra?bisagra.y:Math.floor(v.h/2),s:1};
  r.capas[k]={pieza:clave(p),sha:p.sha};
  if(k.startsWith('ojos_'))r.capas[k].sello=sellarOjoPiro(k,p.sha,[]);
}
export function destino(r,k,p){
  const {x,y,s}=r.anclas[grupo(k)],q=p.rig.pivote;
  return {x:x-q.x*s,y:y-q.y*s,w:p.w*s,h:p.h*s};
}
export function revisarCara(v,r,hocico,index){
  validarActuacion(r);
  const {zonas:z,capas:c,anclas:a}=r;
  exigir(c&&a&&z&&[z,a,c].every(o=>typeof o==='object'&&!Array.isArray(o)),'Molde incompleto');
  for(const [k,t] of Object.entries(z)){
    exigir(['trufa_fija','mandibula_mascara'].includes(k)&&[t.x,t.y,t.w,t.h].every(Number.isSafeInteger)
      &&t.w>0&&t.h>0&&t.x>=0&&t.y>=0&&t.x+t.w<=v.w&&t.y+t.h<=v.h,'Zona fuera de la vista.');
  }
  exigir(!solapa(z.trufa_fija,z.mandibula_mascara),'La mandíbula invade la trufa fija.');
  for(const [g,t] of Object.entries(a))exigir(['boca','ojos','cejas'].includes(g)&&[t.x,t.y,t.s].every(Number.isFinite)
    &&t.x>=0&&t.x<v.w&&t.y>=0&&t.y<v.h&&t.s>=.01&&t.s<=20,'Anclaje fuera del molde.');
  for(const [k,l] of Object.entries(c)){
    exigir(canalValido(k)&&a[grupo(k)]&&l.pieza!==v.pieza&&/^[a-f0-9]{64}$/.test(l.pieza)&&/^[a-f0-9]{64}$/.test(l.sha),'Capa facial inválida.');
    if(k.startsWith('ojos_'))exigir(proyectarOjoPiro(k,l.sello).sha256===l.sha,'Cambió la imagen de ojos.');
    if(hocico&&grupo(k)==='boca')exigir(z.trufa_fija&&z.mandibula_mascara,'Dibuja la trufa y la mandíbula antes de guardar el hocico.');
    if(index){
      const p=index.get(l.pieza);
      exigir(p?.rig&&p.sha===l.sha,'Falta una pieza facial vinculada.');
      const b=destino(r,k,p);
      exigir(solapa(b,{x:0,y:0,w:v.w,h:v.h}),'Pieza fuera de la vista.');
      if(grupo(k)==='boca'&&z.mandibula_mascara)exigir(solapa(b,z.mandibula_mascara),'Ajusta la boca al área de mandíbula.');
    }
  }
}

