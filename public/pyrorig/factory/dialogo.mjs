import {validarIntenciones} from './intenciones.mjs';
import {exigir} from '../core/base.mjs';

export const bocas=['mbp','aa','ee','oh','oo','fv','sh'];
export const LIMITE_VOZ_OBRA=12*1024*1024;
export function validarMarcas(xs){
  return Array.isArray(xs)&&xs.length<=5400&&xs.every((v,i)=>Number.isInteger(v?.f)&&v.f>=0&&v.f<5400&&
    (!i||xs[i-1].f<v.f)&&bocas.includes(v.boca));
}
export function validarVocesObra(voces){
  if(voces===undefined)return [];
  exigir(Array.isArray(voces)&&voces.length<=120,'Máximo 120 pistas de voz por obra.');
  const ids=new Set();
  for(const v of voces){
    exigir(v&&typeof v.id==='string'&&/^[0-9a-f]{32}$/.test(v.id)&&!ids.has(v.id),'Identificador de pista de voz inválido.');
    ids.add(v.id);
    exigir(typeof v.nombre==='string'&&v.nombre.trim()&&v.nombre.length<=80,'Nombre de pista de voz inválido.');
    exigir(v.texto===undefined||(typeof v.texto==='string'&&v.texto.length<=1200),'Texto de pista de voz inválido.');
    if(v.acentoVoz!==undefined)exigir(typeof v.acentoVoz==='boolean','Acento vocal inválido en pista.');
    if(v.visemas!==undefined)exigir(validarMarcas(v.visemas),'Correcciones labiales inválidas en pista.');
    if(v.intenciones!==undefined)exigir(validarIntenciones(v.intenciones),'Expresiones inválidas en pista.');
    exigir(v.blob instanceof Blob&&v.blob.size>0&&v.blob.size<=LIMITE_VOZ_OBRA,'Audio inválido en pista de voz.');
  }
  return voces;
}
// Correcciones del artista en intervalos de 40 ms, compartidas por ensayo y salida.
export function dirigir(pista,marcas=[]){
  if(!pista||!marcas.length)return pista;
  const cuadros=pista.cuadros.slice();
  for(const {f,boca} of marcas)if(f<cuadros.length)cuadros[f]='boca_'+boca;
  return {...pista,cuadros};
}
export function distribuir(filas,pausa){
  let fin=0;
  for(const f of filas){
    f.inicio=Math.round(fin*1000)/1000;
    fin=f.inicio+f.duracion+pausa;
  }
}
export function advertencias(filas,duracion){
  const activas=filas.filter(f=>(f.nivel??1)>0);
  if(activas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90))return ['Entrada inválida. Usa entre 0 y 90 segundos.'];
  const avisos=[];let fin=0;
  for(const f of [...activas].sort((a,b)=>a.inicio-b.inicio)){
    if(f.inicio<fin-.001)avisos.push(f.nombre+' se superpone con otra voz.');
    fin=Math.max(fin,f.inicio+f.duracion);
    if(f.inicio+f.duracion>duracion+.001)avisos.push(f.nombre+' supera el final de la toma.');
  }
  return avisos;
}
// Acento de voz relativo al entorno local. El ataque precede al pico unos 40 ms.
export function acentoVocal(p,t){
  if(!p?.energia?.length||t<0||t>=p.energia.length*p.dt)return 0;
  const f=t/p.dt,i=Math.floor(f),n=p.energia.length;
  const energia=j=>j<0||j>=n?0:Math.min(1,p.energia[j]/Math.max(.004,p.alto||0));
  function ataque(j){
    const pico=(energia(j-1)+2*energia(j)+energia(j+1))/4;
    const base=(energia(j-3)+energia(j-4)+energia(j-5))/3;
    return Math.max(0,pico-base-.08);
  }
  const suavizar=j=>(ataque(j+1)+2*ataque(j)+2*ataque(j-1)+ataque(j-2))/6;
  return suavizar(i)*(1-f+i)+suavizar(i+1)*(f-i);
}

export function subirTurno(filas,i){
  if(!filas[i-1]||!filas[i]||filas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90))return false;
  const a=filas[i-1],b=filas[i];
  const primero=Math.min(a.inicio,b.inicio);
  const pausa=Math.max(0,b.inicio-a.inicio-a.duracion);
  a.inicio=Math.round((primero+b.duracion+pausa)*1000)/1000;
  b.inicio=primero;filas.splice(i-1,2,b,a);
  return true;
}
