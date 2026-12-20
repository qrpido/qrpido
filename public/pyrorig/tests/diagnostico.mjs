import {probarSalida} from "./salida.mjs";
import {probarEscenas} from "./escenas.mjs";
import {probarVoz} from "./actuacion.mjs";
import {probarGestos} from "./gestos.mjs";
import {probarMarcha} from "./marcha.mjs";
import {probarCara} from './rostro.mjs';
import {probarElenco} from './personajes.mjs';
import {probarReemplazo} from './reemplazo.mjs';
import { probarRegistro } from './registro.mjs';
import { uid, huella } from '../core/base.mjs';
import { obra, filtrar } from '../core/obras.mjs';
import { conectar, abrir, guardar, listar, agregar } from '../storage/local.mjs';
import { empaquetar, importar, paquete, desempaquetar, leerCopia } from '../storage/copias.mjs';
import { preparar } from '../factory/imagen.mjs';
import { caja, dentro, relativo, limpiar, vincular, ajustar, detectar } from '../factory/geometria.mjs';
import { admite, enlace, protocolo } from '../connectors/katu.mjs';

async function probarPiezas(db,o,otra,comprobar){
  const cv=document.createElement('canvas');cv.width=7;cv.height=5;
  cv.getContext('2d').fillRect(2,1,3,2);
  const blob=await new Promise(ok=>cv.toBlob(ok,'image/png'));
  const p=await preparar(blob,'Prueba.png');
  comprobar(p.w===7&&p.h===5);
  let abortada=false;
  try{await agregar(db,o.id,p,true)}catch(e){abortada=e.message==='ABORTADA'||e.name==='AbortError'}
  comprobar(abortada&&(await listar(db,o.id)).length===0);
  comprobar(await agregar(db,o.id,p));
  comprobar(!await agregar(db,o.id,p));
  comprobar((await listar(db,otra.id)).length===0);
  const lista=await listar(db,o.id);
  comprobar(lista.length===1&&await huella(lista[0].original)===await huella(blob));
  const archivo=await paquete(o,lista),{o:nueva,items}=await desempaquetar(archivo);
  await abrir(db,nueva.id,nueva,items);
  const recuperadas=await listar(db,nueva.id);
  comprobar(nueva.id!==o.id&&recuperadas.length===1&&await huella(recuperadas[0].original)===p.sha);
  let rechazo=false;
  try{await desempaquetar(archivo.slice(0,-1))}catch{rechazo=true}
  comprobar(rechazo);
}
async function comprobarEnlace(check){
  const padre={},o='https://katu.invalid',e={source:padre,origin:o,ports:[{}],data:{protocol:protocolo,type:'connect'}};
  check(admite(e,padre,o));
  check(!admite({...e,source:{}},padre,o));
  check(!admite({...e,origin:'null'},padre,'null'));
  check(!admite({...e,origin:'https://otro.invalid'},padre,o));
  const {port1,port2}=new MessageChannel(),lista=[];
  let ok,fallo;
  const fin=new Promise((res,rej)=>{ok=res;fallo=rej});
  const timer=setTimeout(()=>fallo(Error('No hubo respuesta del canal local')),3000);
  port2.onmessage=({data:m})=>{
    if(m.type!=='tasks.open')return;
    lista.push(Object.keys(m).sort().join(','));
    for(const r of [{type:'tasks.closed',id:'ajeno'},{type:'tasks.opened'},{type:'tasks.closed'}])
      port2.postMessage({...m,...r});
  };
  const conexion=enlace(port1,s=>{lista.push(s);if(s==='vuelta')ok()});
  try{
    check(conexion.abrir()&&!conexion.abrir());
    await fin;
    check(lista.join('|')==='id,protocol,type|abierta|vuelta');
    conexion.cerrar();check(!conexion.abrir());
  }finally{clearTimeout(timer);conexion.cerrar();port2.close()}
}
async function pruebasFab(check){
  const c=caja({x:8,y:9},{x:2,y:5});
  check(c.w===7&&c.h===5&&c.x===2&&c.y===5);
  check(!dentro(c,{x:9,y:9})&&dentro(c,{x:8,y:9}));
  const v=relativo(c,{x:5,y:7});check(v.x===3&&v.y===2);
  const d=new Uint8ClampedArray(36).fill(255);
  for(const j of [1,4,7])d[j*4]=0;
  check(limpiar(d,3,3,{x:0,y:0},15)===3);
  check(d[11]===255&&d[19]===255&&d[3]===0);
  const cv=document.createElement('canvas');cv.width=7;cv.height=5;
  cv.getContext('2d').fillRect(1,1,4,3);
  const p=await preparar(await new Promise(ok=>cv.toBlob(ok,'image/png')),'Brazo.png');
  const meta={corte:c,pivote:v,fuente:p.sha};
  await vincular(p,meta);
  const otro=await vincular({...p},{...meta,pivote:{x:1,y:2}});
  check(p.clave!==otro.clave);
  const {items}=await desempaquetar(await paquete(obra('Test'),[p,otro]));
  check(items[0].rig.corte.y===5&&items[1].rig.pivote.x===1&&items[0].clave===p.clave);
  let rechazo=false;try{await vincular(p,{...meta,pivote:{x:7,y:0}})}catch{rechazo=true}
  check(rechazo);
}
function pruebasMarco(ok){
  const c={x:10,y:20,w:60,h:50},p={w:100,h:100};
  for(const lado of ['nw','ne','sw','se']){
    const a=ajustar(c,p,lado,5,7);
    ok((lado[1]==='w'?a.x===15&&a.x+a.w===70:a.x===10&&a.w===65)&&
       (lado[0]==='n'?a.y===27&&a.y+a.h===70:a.y===20&&a.h===57));
  }
  const m=ajustar(c,p,'m',200,-200);
  ok(m.x===40&&m.y===0&&m.w===60&&m.h===50);
  const q=ajustar(c,p,'nw',90,90);
  ok(q.w===1&&q.h===1);
  ok(detectar(c,p,300,300,31,61)==='nw'&&detectar(c,p,300,300,120,130)==='m');
  ok(ajustar(c,p,'e',-8,16).h===50&&c.w===60);
}
async function prueba(){
  const nombre='pry09-test-'+uid();
  let db,cuenta=0;
  function comprobar(v){if(!v)throw Error('Fallo en paso '+(cuenta+1));cuenta++}
  try{
    db=await conectar(nombre);
    const a=obra('Vera','Inicio');
    await abrir(db,a.id,a);
    const v=await guardar(db,a,'Escena 1');
    comprobar(v.actual.rev===1);
    let rechazo=false;
    try{await guardar(db,a,'Obsoleta')}catch(e){rechazo=e.message.includes('Otra pestaña')}
    comprobar(rechazo);
    let corte=false;
    try{await guardar(db,v.actual,'Incompleta',true)}catch(e){corte=e.message==='ABORTADA'||e.name==='AbortError'}
    comprobar(corte);
    db.close();db=await conectar(nombre);
    const r=await abrir(db);
    comprobar(r.actual.idea==='Escena 1'&&r.prev.idea==='Inicio');
    const copia=await empaquetar(r.actual),otra=await importar(copia);
    comprobar(otra.id!==a.id&&otra.idea==='Escena 1');
    let dano=false;
    try{await importar(copia.replace('Escena 1','Escena 2'))}catch{dano=true}
    comprobar(dano);
    await abrir(db,otra.id,otra);
    const vuelta=await abrir(db,a.id);
    comprobar(vuelta.lista.length===2&&vuelta.actual.id===a.id);
    const restaurada=await guardar(db,vuelta.actual,vuelta.prev.idea);
    comprobar(restaurada.actual.idea==='Inicio'&&restaurada.prev.idea==='Escena 1');
    await probarPiezas(db,restaurada.actual,otra,comprobar);
    const copiaTexto=await leerCopia(new Blob([copia]));
    comprobar(copiaTexto.o.idea===r.actual.idea);
    const sinExtension=await leerCopia(await paquete(r.actual,[]));
    comprobar(sinExtension.o.nombre===r.actual.nombre);
    let imagen=false;
    try{await leerCopia(new Blob([Uint8Array.of(137,80,78,71)]))}catch(e){imagen=e.message.includes('+ Imágenes')}
    comprobar(imagen);
    await comprobarEnlace(comprobar);const casos=['Café','Hol','Lina','Amanecer','Bruma'].map(nombre=>({nombre}));
    comprobar(filtrar(casos,'CAFE',0).items.length===1);
    comprobar(filtrar(casos,'',1).items[0].nombre==='Bruma');
    comprobar(filtrar(casos,'Hol',1).pagina===0);
    comprobar(filtrar(casos,'ausente',0).items.length===0);
    await pruebasFab(comprobar);pruebasMarco(comprobar);const {calcularSincroniaMasterPiro:reloj}=await import('../render/master.mjs');
    comprobar(reloj(24,1000).muestras_por_frame===2000);
    comprobar(reloj(30,1500).total_frames===45);
    comprobar(reloj(24,1010).muestras_ultimo_frame===480);
    comprobar(reloj(30,333).deriva_sync_ms===0);
    probarRegistro(comprobar);await probarReemplazo(db,comprobar);await probarElenco(db,comprobar);await probarCara(comprobar);probarMarcha(comprobar);probarGestos(comprobar);probarVoz(comprobar);await probarEscenas(db,comprobar);await probarSalida(comprobar);return 'LOTE07_OK '+cuenta+'/190';
  }finally{db?.close();indexedDB.deleteDatabase(nombre)}
}

export { prueba };
