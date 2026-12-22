import {uid} from './base.mjs';
export const episodio=e=>e.episodio||'Episodio 1';
export const serie=e=>e.secuenciaNombre||'Secuencia 1';
export const duracion=xs=>xs.reduce((a,e)=>a+Math.round(e.duracion*1000),0);
// Los cortes ocurren exclusivamente entre tomas. Nunca truncar voz, rótulos o claves.
export function bloques(xs,tope=20){
  const grupos=[];
  for(const e of xs){
    const ultimo=grupos.at(-1),prev=ultimo?.at(-1);
    if(!prev||episodio(prev)!==episodio(e)||serie(prev)!==serie(e)||prev.formato!==e.formato||
      e.corteBloque||duracion(ultimo)+duracion([e])>tope*1000)grupos.push([e]);
    else ultimo.push(e);
  }
  return grupos;
}
export function continuar(e){
  const n=structuredClone(e);
  n.id=uid();n.nombre=(e.nombre.slice(0,55)+' · Continuación');
  n.inicio=structuredClone(e.fin);
  delete n.rotulos;delete n.subtitulo;delete n.interacciones;
  delete n.fundirEntrada;delete n.fundirSalida;delete n.corteBloque;
  for(const c of n.capas)if(c.actor){c.vozNivel=0;c.vozInicio=n.duracion}
  return n;
}
export function cambios(a,b){
  if(!a)return [];
  const r=[];
  if(a.formato!==b.formato)r.push('Cambio de formato');
  if(['x','y','z'].some(k=>a.fin[k]!==b.inicio[k]))r.push('Corte de cámara manual');
  for(const c of a.capas.filter(x=>x.actor&&x.visible)){
    const d=b.capas.find(x=>x.visible&&x.actor===c.actor);
    if(d&&Math.abs(d.s/c.s-1)>.2)r.push('Escala de actor cambia más del 20 %');
    if(d&&d.vista!==c.vista)r.push('Cambio de vista');
  }
  return [...new Set(r)];
}
