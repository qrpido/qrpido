import {esProyectoIni,importarProyectoIni} from './proyecto.mjs';
import {esLegadoPiro,importarLegadoPiro} from './legado.mjs';
import {validarEscenas} from "../core/escenas.mjs";
import {variantes,limite} from '../factory/actuacion.mjs';
import {enlazar,fichaValida} from '../factory/personajes.mjs';
import { firma, exigir, huella } from '../core/base.mjs';
import { obra, revisar } from '../core/obras.mjs';
import { preparar } from '../factory/imagen.mjs';
import { vincular } from '../factory/geometria.mjs';
import { listarCalibresPersonalizados, importarCalibresPersonalizados } from '../factory/calibres.mjs';

async function empaquetar(o){
  revisar(o);
  const calibres=Array.isArray(o.calibres)&&o.calibres.length?o.calibres:listarCalibresPersonalizados();
  const datos={version:1,nombre:o.nombre,idea:o.idea,...(o.meta?{meta:o.meta}:{}),...(calibres.length?{calibres}:{}),...(o.escenas?.length?{escenas:validarEscenas(o.escenas,o.elenco)}:{}),...(o.elenco?.length?{elenco:fichaValida(o.elenco)}:{})};
  return JSON.stringify({formato:'PYRORIG/obra/1',datos,sha256:await firma(datos)});
}
async function importar(raw){
  const c=JSON.parse(raw);
  if(c?.formato!=='PYRORIG/obra/1'||c.sha256!==await firma(c.datos))throw Error('Copia dañada o incompatible');
  const d=revisar(c.datos);
  if(Array.isArray(d.calibres)&&d.calibres.length)importarCalibresPersonalizados(d.calibres);
  return {...obra(d.nombre,d.idea),...(d.meta?{meta:d.meta}:{}),...(d.calibres?.length?{calibres:d.calibres}:{}),elenco:fichaValida(d.elenco??[]),escenas:validarEscenas(d.escenas??[],d.elenco)};
}
// Cabecera JSON precedida por su longitud en bytes. Los originales se copian sin recodificar.
async function paquete(o,lista){
  enlazar(o.elenco??[],lista);
  validarEscenas(o.escenas??[],o.elenco,lista);
  const copia=structuredClone(o),voces=[],blobs=[];
  for(const f of copia.elenco||[])for(const v of f.vistas)if(v.rostro?.voz){
    const blob=v.rostro.voz;
    voces.push({id:f.id,k:v.k,n:blob.size,sha:await huella(blob)});
    blobs.push(blob);delete v.rostro.voz;
  }
  const datos={obra:JSON.parse(await empaquetar(copia)),voces,archivos:lista.map(p=>({nombre:p.nombre,sha:p.sha,n:p.original.size,...(p.rig?{rig:p.rig}:{})}))};
  const cab=new TextEncoder().encode(JSON.stringify({formato:o.escenas?.length?"PYRORIG/9":voces.length||o.elenco?.some(f=>f.vistas.some(v=>v.rostro?.actuacion||Object.keys(v.rostro?.capas||{}).some(k=>variantes.includes(k))))?'PYRORIG/8':o.elenco?.some(f=>f.vistas.some(v=>v.cuerpo?.gestos||v.cuerpo?.accion==='quieto'))?'PYRORIG/7':o.elenco?.some(f=>f.vistas.some(v=>v.cuerpo))?'PYRORIG/6':o.elenco?.some(f=>f.vistas.some(v=>v.rostro))?'PYRORIG/5':o.elenco?.length?'PYRORIG/4':lista.some(p=>p.rig)?'PYRORIG/3':'PYRORIG/2',datos,sha:await firma(datos)}));
  exigir(cab.length<=4194304,'Índice de archivos demasiado grande.');
  const inicio=new DataView(new ArrayBuffer(4));inicio.setUint32(0,cab.length);
  return new Blob([inicio,cab,...lista.map(p=>p.original),...blobs],{type:'application/octet-stream'});
}
async function desempaquetar(f){
  const n=new DataView(await f.slice(0,4).arrayBuffer()).getUint32(0);
  exigir(n<=4194304&&n+4<=f.size);
  const {formato,datos,sha}=JSON.parse(await f.slice(4,n+4).text());
  exigir(['PYRORIG/2','PYRORIG/3','PYRORIG/4','PYRORIG/5','PYRORIG/6','PYRORIG/7',"PYRORIG/8","PYRORIG/9"].includes(formato)&&sha===await firma(datos)&&Array.isArray(datos.archivos));
  const o=await importar(JSON.stringify(datos.obra)),items=[];
  let pos=4+n;
  for(const a of datos.archivos){
    exigir(Number.isSafeInteger(a.n)&&a.n>0&&pos+a.n<=f.size&&typeof a.nombre==='string');
    const p=await preparar(f.slice(pos,pos+a.n),a.nombre);
    exigir(a.sha===p.sha);
    if(a.rig)await vincular(p,a.rig);items.push(p);pos+=a.n;
  }
  if(["PYRORIG/8","PYRORIG/9"].includes(formato)){
    exigir(Array.isArray(datos.voces));
    for(const a of datos.voces){
      const r=o.elenco.find(f=>f.id===a.id)?.vistas.find(v=>v.k===a.k)?.rostro;
      exigir(r&&!r.voz&&Number.isSafeInteger(a.n)&&a.n>0&&a.n<=limite&&pos+a.n<=f.size);
      const b=f.slice(pos,pos+a.n);
      exigir(await huella(b)===a.sha,'La pista de voz está dañada.');
      r.voz=b;pos+=a.n;
    }
  }
  exigir(pos===f.size);enlazar(o.elenco,items);validarEscenas(o.escenas,o.elenco,items);
  return {o,items,avisos:[],origen:'copia_binaria'};
}
async function leerCopia(f){
  exigir(f.size>0,'El archivo está vacío.');
  const head=new Uint8Array(await f.slice(0,12).arrayBuffer());
  if(head[0]===137||head[0]===255||String.fromCharCode(...head.slice(8))==='WEBP'||f.type?.startsWith('image/'))
    throw Error('Es una imagen. Abre una obra y pulsa + Imágenes.');
  if(f.size<=25000000&&(await f.slice(0,64).text()).trimStart().startsWith('{')){
    const txt=await f.text();
    const parsed=JSON.parse(txt);
    if(esProyectoIni(parsed))return await importarProyectoIni(parsed);
    const o=esLegadoPiro(parsed)?importarLegadoPiro(parsed):await importar(txt);
    enlazar(o.elenco,[]);validarEscenas(o.escenas,o.elenco,[]);return {o,items:[],avisos:[],origen:'copia_json'};
  }
  exigir(f.size>=4&&head[0]===0,'Este archivo no es una copia de PYRORIG.');
  return desempaquetar(f);
}

export { empaquetar, importar, paquete, desempaquetar, leerCopia };
