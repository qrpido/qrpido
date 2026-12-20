import {validarMontaje} from './articulado.mjs';
import {validarADN} from './adn.mjs';
import {comprobarCuerpo} from "./cuerpo.mjs";
import {revisarCara} from './rostro.mjs';
import {uid,exigir} from '../core/base.mjs';
import {pivotes,vistas} from './catalogo.mjs';

export function nuevo(){
  return {id:uid(),nombre:'',rasgos:'',boca:'plana',vistas:[]};
}
export function marcar(v,k,x,y){
  exigir(pivotes.includes(k)&&[x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1),'Punto fuera de la imagen.');
  const p={k,x:Math.min(v.w-1,Math.floor(x*v.w)),y:Math.min(v.h-1,Math.floor(y*v.h))};
  v.puntos=[...v.puntos.filter(q=>q.k!==k),p];
}
export function fichaValida(lista){
  exigir(Array.isArray(lista)&&lista.length<=100,'Revisa el elenco de la obra.');
  const ids=new Set();
  for(const f of lista){
    exigir(f&&typeof f.nombre==='string'&&f.nombre.trim()&&f.nombre.length<=80,'Escribe el nombre del personaje.');
    exigir(typeof f.id==='string'&&/^[0-9a-f]{32}$/.test(f.id)&&!ids.has(f.id)&&
      typeof f.rasgos==='string'&&f.rasgos.length<=800&&['plana','hocico'].includes(f.boca)&&Array.isArray(f.vistas),'Ficha inválida.');
    ids.add(f.id);
    if(f.adn!==undefined)validarADN(f.adn);
    const tomadas=new Set();
    for(const v of f.vistas){
      exigir(v&&vistas.includes(v.k)&&!tomadas.has(v.k)&&typeof v.pieza==='string'&&/^[a-f0-9]{64}$/.test(v.pieza)
        &&[v.w,v.h].every(n=>Number.isSafeInteger(n)&&n>0)&&Array.isArray(v.puntos),'Vista incompatible.');
      tomadas.add(v.k);
      if(v.rostro)revisarCara(v,v.rostro,f.boca==='hocico');
      if(v.montaje)validarMontaje(v.montaje);
      comprobarCuerpo(v);
      const puestos=new Set();
      for(const p of v.puntos){
        exigir(p&&pivotes.includes(p.k)&&!puestos.has(p.k)&&[p.x,p.y].every(Number.isSafeInteger)
          &&p.x>=0&&p.x<v.w&&p.y>=0&&p.y<v.h,'Pivote inválido.');
        puestos.add(p.k);
      }
    }
  }
  return lista;
}
export function enlazar(lista,fotos){
  const index=new Map(fotos.map(p=>[p.clave||p.sha,p]));
  for(const f of fichaValida(lista))for(const v of f.vistas){
    const p=index.get(v.pieza);
    if(v.rostro)revisarCara(v,v.rostro,f.boca==='hocico',index);
    if(v.montaje)validarMontaje(v.montaje,index);
    comprobarCuerpo(v,index);
    exigir(p&&p.w===v.w&&p.h===v.h,'Falta la referencia de '+f.nombre+'. Revisa la vista.');
  }
}
