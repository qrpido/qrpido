import {enlazar,fichaValida} from '../factory/personajes.mjs';
import { firma, exigir } from '../core/base.mjs';
import { obra, revisar } from '../core/obras.mjs';
import { preparar } from '../factory/imagen.mjs';
import { vincular } from '../factory/geometria.mjs';

async function empaquetar(o){
  revisar(o);
  const datos={version:1,nombre:o.nombre,idea:o.idea,...(o.elenco?.length?{elenco:fichaValida(o.elenco)}:{})};
  return JSON.stringify({formato:'PYRORIG/obra/1',datos,sha256:await firma(datos)});
}
async function importar(raw){
  const c=JSON.parse(raw);
  if(c?.formato!=='PYRORIG/obra/1'||c.sha256!==await firma(c.datos))throw Error('Copia dañada o incompatible');
  const d=revisar(c.datos);
  return {...obra(d.nombre,d.idea),elenco:fichaValida(d.elenco??[])};
}
// Cabecera JSON precedida por su longitud en bytes. Los originales se copian sin recodificar.
async function paquete(o,lista){
  enlazar(o.elenco??[],lista);
  const datos={obra:JSON.parse(await empaquetar(o)),archivos:lista.map(p=>({nombre:p.nombre,sha:p.sha,n:p.original.size,...(p.rig?{rig:p.rig}:{})}))};
  const cab=new TextEncoder().encode(JSON.stringify({formato:o.elenco?.some(f=>f.vistas.some(v=>v.cuerpo?.gestos||v.cuerpo?.accion==='quieto'))?'PYRORIG/7':o.elenco?.some(f=>f.vistas.some(v=>v.cuerpo))?'PYRORIG/6':o.elenco?.some(f=>f.vistas.some(v=>v.rostro))?'PYRORIG/5':o.elenco?.length?'PYRORIG/4':lista.some(p=>p.rig)?'PYRORIG/3':'PYRORIG/2',datos,sha:await firma(datos)}));
  exigir(cab.length<=4194304,'Índice de archivos demasiado grande.');
  const inicio=new DataView(new ArrayBuffer(4));inicio.setUint32(0,cab.length);
  return new Blob([inicio,cab,...lista.map(p=>p.original)],{type:'application/octet-stream'});
}
async function desempaquetar(f){
  const n=new DataView(await f.slice(0,4).arrayBuffer()).getUint32(0);
  exigir(n<=4194304&&n+4<=f.size);
  const {formato,datos,sha}=JSON.parse(await f.slice(4,n+4).text());
  exigir(['PYRORIG/2','PYRORIG/3','PYRORIG/4','PYRORIG/5','PYRORIG/6','PYRORIG/7'].includes(formato)&&sha===await firma(datos)&&Array.isArray(datos.archivos));
  const o=await importar(JSON.stringify(datos.obra)),items=[];
  let pos=4+n;
  for(const a of datos.archivos){
    exigir(Number.isSafeInteger(a.n)&&a.n>0&&pos+a.n<=f.size&&typeof a.nombre==='string');
    const p=await preparar(f.slice(pos,pos+a.n),a.nombre);
    exigir(a.sha===p.sha);
    if(a.rig)await vincular(p,a.rig);items.push(p);pos+=a.n;
  }
  exigir(pos===f.size);enlazar(o.elenco,items);
  return {o,items};
}
async function leerCopia(f){
  exigir(f.size>0,'El archivo está vacío.');
  const head=new Uint8Array(await f.slice(0,12).arrayBuffer());
  if(head[0]===137||head[0]===255||String.fromCharCode(...head.slice(8))==='WEBP'||f.type?.startsWith('image/'))
    throw Error('Es una imagen. Abre una obra y pulsa + Imágenes.');
  if(f.size<=1200000&&(await f.slice(0,64).text()).trimStart().startsWith('{'))
    {const o=await importar(await f.text());enlazar(o.elenco,[]);return {o,items:[]}}
  exigir(f.size>=4&&head[0]===0,'Este archivo no es una copia de PYRORIG.');
  return desempaquetar(f);
}

export { empaquetar, importar, paquete, desempaquetar, leerCopia };
