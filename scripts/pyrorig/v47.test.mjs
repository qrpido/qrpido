import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {crearMontaje,retimarGrupo} from '../../public/pyrorig/factory/articulado.mjs';
import {espejarActuacionCompleta} from '../../public/pyrorig/factory/curvas.mjs';
import {crearADN} from '../../public/pyrorig/factory/adn.mjs';
import {crearOrganico,ritmoMontaje,evaluarPoseOrganica,estimarSueloMontaje,referenciaSombraMontaje} from '../../public/pyrorig/factory/organico.mjs';
import {estadoVista,inspeccionarMontaje} from '../../public/pyrorig/factory/integridad.mjs';
import {supervisarEscena} from '../../public/pyrorig/factory/supervisor.mjs';
import {muxerWebm} from '../../public/pyrorig/render/webm-muxer.mjs';

test('Escena con una foto o un actor oculto no aprueba movimiento',()=>{
 const foto={visible:true,pieza:'foto'},actor={visible:false,actor:'zorro'};
 const r=supervisarEscena({capas:[foto,actor]},new Map([[foto,{}]]));
 assert.equal(r.ok,false);assert.equal(r.verificable,false);
 assert.equal(r.problemas[0].tipo,'sin_actor');
});
test('Controles transparentes y zorro rígido',()=>{
 const m=crearMontaje('humano'),imgs=new Map();
 globalThis.document={createElement:()=>({getContext:()=>({
   drawImage(i){this.img=i},getImageData(){return {data:[0,0,0,this.img.alpha]}}
 })})};
 try{
   for(const [i,b] of m.huesos.entries()){
     b.pieza='p'+i;
     imgs.set(b.pieza,{img:{width:1,height:1,alpha:i===0?255:0}});
   }
   const r=inspeccionarMontaje(m,imgs,1,1);
   assert.deepEqual(r.visibles,['pelvis']);
   assert.ok(r.problemas.some(p=>p.includes('rígido')));
   const c={visible:true,actor:'zorro',x:0,y:0};
   const rep=supervisarEscena({capas:[c],duracion:1},new Map([[c,{montaje:m,w:400,h:800,integridad:r}]]));
   assert.equal(rep.verificable,false);assert.equal(rep.ok,false);
 }finally{delete globalThis.document}
});
test('Vista ausente, dimensiones incompatibles y referencia válida',()=>{
 const idx=new Map([['x',{w:100,h:200}]]);
 assert.ok(estadoVista(null,idx));
 assert.ok(estadoVista({pieza:'x',w:100,h:150},idx));
 assert.equal(estadoVista({pieza:'x',w:100,h:200},idx),'');
});
test('Reloj fijo y compatibilidad de clips ajustados a v46',()=>{
 const m=crearMontaje('humano'),adn=crearADN('seguro');
 assert.equal(ritmoMontaje(m,adn),1);
 delete m.relojFijo;assert.ok(Math.abs(ritmoMontaje(m,adn)-1.23)<1e-6);
});
test('Retardo cíclico conserva curvas y fotogramas en el borde',()=>{
 const m=crearMontaje('humano'),b=m.huesos.find(b=>b.id==='brazo_1_codo');
 b.claves=[{f:46,a:30,curva:'golpe'},{f:47,a:25,curva:'rebote'}];
 const ori=structuredClone(m);
 retimarGrupo(m,'brazo_',1);assert.equal(b.claves[0].curva,'rebote');assert.equal(b.claves[0].f,0);
 retimarGrupo(m,'brazo_',-1);assert.deepEqual(m,ori);
});
test('Espejo parcial protege rodillas y apoyos, espejo completo los intercambia',()=>{
 const m=crearMontaje('humano');
 m.flexiones={pierna_1_tobillo:1};m.organico=crearOrganico({apoyos:[{id:'pierna_1_tobillo',inicio:1,fin:10,x:.25,y:.8,sentido:1}]});
 const ori=structuredClone(m);
 espejarActuacionCompleta(m,true);assert.deepEqual(m,ori);
 espejarActuacionCompleta(m);assert.equal(m.organico.apoyos[0].x,.75);assert.equal(m.flexiones.pierna_2_tobillo,-1);
 espejarActuacionCompleta(m);assert.deepEqual(m,ori);
});
test('Suelo obtenido desde apoyos explícitos',()=>{
 const m=crearMontaje('humano');
 m.organico=crearOrganico({apoyos:[{id:'pierna_1_tobillo',inicio:0,fin:10,x:.38,y:.84}]});
 const sueloLocalY=estimarSueloMontaje(m,1000,1000);
 assert.equal(sueloLocalY,875);
 const r=referenciaSombraMontaje(m,1000,1000,.1,{sueloLocalY});
 assert.ok(r.contacto);assert.equal(r.alturaLocal,0);
});
test('Contrapeso reversible sin sobrescribir claves',()=>{
 const m=crearMontaje('humano');m.organico=crearOrganico();
 m.huesos[0].claves=[{f:0,a:12},{f:15,a:-12}];
 const rot=()=>evaluarPoseOrganica(m,1000,1000,.1).pose.get('torso').rot;
 const inicial=rot();m.contrapeso=75;assert.notEqual(rot(),inicial);m.contrapeso=0;assert.equal(rot(),inicial);
});
test('El relleno de Opus en el límite no alarga el contenedor',async()=>{
 const c={timeMs:0,data:new Uint8Array([1]),key:true};
 const file=({blob})=>blob.arrayBuffer().then(b=>new Uint8Array(b));
 const generar=chunks=>file(muxerWebm({width:1280,height:720,duracionMs:15000,videoChunks:[c],audio:{sampleRate:48000,channels:2,chunks}}));
 const audio=[c,{...c,timeMs:14980}];
 assert.deepEqual(await generar(audio),await generar([...audio,{...c,timeMs:15000}]));
});
test('Si falta un módulo no se activa la nueva caché',async()=>{
 const listeners={};let activa=false,tarea;
 const src=readFileSync(new URL('../../public/pyrorig/sw-pyrorig.js',import.meta.url),'utf8');
 runInNewContext(src,{self:{addEventListener:(k,fn)=>listeners[k]=fn,skipWaiting:()=>activa=true},
 Request:class{constructor(url){this.url=url}},caches:{open:async()=>({addAll:async arr=>{
   assert.ok(arr.some(r=>r.url.endsWith('integridad.mjs')));
   throw Error('corte');
 }})}});
 listeners.install({waitUntil:p=>tarea=p});
 await assert.rejects(tarea,/corte/);assert.equal(activa,false);
});
