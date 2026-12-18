import {nuevo,marcar,fichaValida} from '../factory/personajes.mjs';
import {pivotes,vistas} from '../factory/catalogo.mjs';
import {obra} from '../core/obras.mjs';
import {guardarElenco,abrir,guardar,reemplazar} from '../storage/local.mjs';
import {preparar} from '../factory/imagen.mjs';
import {paquete,desempaquetar} from '../storage/copias.mjs';

export async function probarElenco(db,ok){
  const cv=document.createElement('canvas');cv.width=7;cv.height=5;
  const p=await preparar(await new Promise(r=>cv.toBlob(r,'image/png')),'vista.png');
  const o=obra('Elenco');await abrir(db,o.id,o,[p]);
  const v={k:vistas[0],pieza:p.sha,w:p.w,h:p.h,puntos:[],cuerpo:{accion:"correr",gestos:{Del:"saludo"},ritmo:1,paso:1,direccion:1,capas:{}}};
  v.rostro={anclas:{},zonas:{},capas:{},voz:new Blob(["voz local"])};
  const f={...nuevo(),nombre:'Iria',boca:'hocico',vistas:[v]};
  ok(pivotes.length===17&&new Set(vistas).size>=4);
  marcar(v,pivotes[0],1,1);ok(v.puntos[0].x===6&&v.puntos[0].y===4);
  marcar(v,pivotes[0],0,0);ok(v.puntos.length===1&&v.puntos[0].x===0);
  let fallo=false;
  try{fichaValida([f,f])}catch{fallo=true}ok(fallo);
  const otra={...nuevo(),nombre:'Bruma'};
  const r=await guardarElenco(db,o,[f,otra]);
  ok(r.rev===1&&r.elenco.length===2);
  fallo=false;try{await guardarElenco(db,o,[])}catch{fallo=true}ok(fallo);
  fallo=false;try{await reemplazar(db,o.id,p,p)}catch{fallo=true}ok(fallo);
  const texto=await guardar(db,r,'Escena');
  ok(texto.actual.elenco[0].nombre==='Iria');
  const bytes=await paquete(texto.actual,[p]),copia=await desempaquetar(bytes);
  ok(await copia.o.elenco[0].vistas[0].rostro.voz.text()==="voz local");
  fallo=false;try{await desempaquetar(new Blob([bytes.slice(0,-1),"x"]))}catch{fallo=true}ok(fallo);
  ok(copia.o.elenco[0].vistas[0].cuerpo.gestos.Del==="saludo"&&copia.o.elenco[0].vistas[0].cuerpo.accion==="correr"&&copia.o.id!==o.id&&copia.o.elenco[0].vistas[0].puntos[0].k===pivotes[0]);
  await abrir(db,copia.o.id,copia.o,copia.items);
  ok((await abrir(db)).actual.elenco[0].boca==='hocico');
  fallo=false;try{await paquete(r,[])}catch{fallo=true}ok(fallo);
  fallo=false;try{marcar(v,pivotes[1],-1,0)}catch{fallo=true}ok(fallo);
  ok((await abrir(db,o.id)).actual.elenco.length===2);
}
