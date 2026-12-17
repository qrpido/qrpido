import {obra} from '../core/obras.mjs';
import {abrir,agregar,listar,reemplazar} from '../storage/local.mjs';
import {vincular} from '../factory/geometria.mjs';
import {paquete,desempaquetar} from '../storage/copias.mjs';
import {preparar} from '../factory/imagen.mjs';

export async function probarReemplazo(db,ok){
  const o=obra('Prueba de sustitución'),id=o.id;
  const cv=document.createElement('canvas');cv.width=7;cv.height=5;
  const img=await preparar(await new Promise(r=>cv.toBlob(r,'image/png')),'editada.png');
  const foto={...img,sha:'a'.repeat(64),nombre:'foto.jpg'};
  const rig={fuente:foto.sha,corte:{x:0,y:0,w:7,h:5},pivote:{x:2,y:3}};
  await vincular(img,rig);
  await abrir(db,id,o,[foto]);
  const leer=()=>listar(db,id);
  let fallo=false;
  try{await reemplazar(db,id,foto,img,{corte:true})}catch{fallo=true}
  const inicial=await leer();
  ok(fallo&&inicial.length===1&&inicial[0].sha===foto.sha);
  await reemplazar(db,id,foto,img);
  const unica=await leer();
  ok(unica.length===1&&unica[0].clave===img.clave);
  const {items}=await desempaquetar(await paquete(o,unica));
  ok(items.length===1&&items[0].rig.pivote.y===3&&items[0].sha===img.sha);
  fallo=false;
  try{await reemplazar(db,id,foto,img)}catch{fallo=true}
  ok(fallo&&(await leer()).length===1);
  const segunda=await vincular({...img},{...rig,pivote:{x:3,y:1}});
  await reemplazar(db,id,img,segunda);
  const editadas=await leer();
  ok(editadas.length===1&&editadas[0].rig.pivote.x===3);
  await agregar(db,id,foto);
  await reemplazar(db,id,foto,segunda,{consolidar:true});
  ok((await leer()).length===1);
  await agregar(db,id,foto);await agregar(db,id,img);
  fallo=false;
  try{await reemplazar(db,id,foto,segunda,{consolidar:true})}catch{fallo=true}
  ok(fallo&&(await leer()).length===3);
}
