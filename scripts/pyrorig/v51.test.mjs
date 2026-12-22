import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {encuadrar} from '../../public/pyrorig/render/fotografia.mjs';
import {crearMontaje,validarMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {aplicarIntencionMontaje,expresionEn,validarIntenciones} from '../../public/pyrorig/factory/intenciones.mjs';
import {interpretar} from '../../public/pyrorig/render/actuacion.mjs';
import {inicial,validarActuacion} from '../../public/pyrorig/factory/actuacion.mjs';
import {geometriaDespiece} from '../../public/pyrorig/factory/despiece.mjs';
const tr=x=>({pt:{x,y:300,z:1},s:1,im:{w:500,h:900,cabeza:{x:250,y:450,alto:200,ancho:185}}});
test('Plano medio ocupa el 23% de la altura',()=>{
 const a=tr(100);encuadrar({duracion:5,cine:{anatomica:true,plano:'medio'}},new Map([[{actor:'A'},a]]),1280,720,0);
 assert.ok(Math.abs(a.s*200-720*.23)<.01);
});
test('Contraplano comienza por el sujeto y cambia al otro',()=>{
 for(const [t,centro] of [[0,'B'],[3,'A']]){
  const a=tr(100),b=tr(800);encuadrar({duracion:5,cine:{anatomica:true,plano:'contraplano',sujeto:'B'}},new Map([[{actor:'A'},a],[{actor:'B'},b]]),1280,720,t);
  assert.equal((centro==='A'?a:b).pt.x,640);
 }
});
test('Cine no usa selects y evita iluminar los fondos',()=>{
 const src=p=>fs.readFileSync(new URL('../../public/pyrorig/'+p,import.meta.url),'utf8');
 assert.doesNotMatch(src('ui/escenas.mjs').split("btn(cab,'Cine'")[1].split("btn(cab,'Revisar'")[0],/'select'/);
 assert.match(src('render/escenas.mjs'),/\(c\.actor\|\|c\.plano>=2\)/);
});
test('Intenciones N extremidades, no modifican piernas ni claves manuales',()=>{
 const m=crearMontaje({cabezas:2,brazos:4,piernas:4});m.activo=false;m.borrador=true;
 const b=m.huesos.find(x=>x.id==='brazo_1_codo');b.claves=[{f:10,a:15}];
 const orig=structuredClone(m),r=aplicarIntencionMontaje(m,'explicar',1,40,.6);
 assert.ok(r.claves>20);assert.deepEqual(m,orig);
 assert.deepEqual(r.montaje.huesos.find(x=>x.id===b.id),b);
 assert.deepEqual(r.montaje.huesos.filter(x=>x.id.startsWith('pierna_')),m.huesos.filter(x=>x.id.startsWith('pierna_')));
 validarMontaje(r.montaje);
});
test('Respeta límites articulares y rechaza tramo inválido',()=>{
 const m=crearMontaje('humano'),b=m.huesos.find(x=>x.id==='torso');b.min=-1;b.max=1;
 const r=aplicarIntencionMontaje(m,'alerta',0,30,1);
 assert.ok(r.montaje.huesos.find(x=>x.id==='torso').claves.every(k=>k.a>=-1&&k.a<=1));
 assert.throws(()=>aplicarIntencionMontaje(m,'duda',47,48,1));
});
test('Expresión temporal con entrada y salida suaves',()=>{
 const xs=[{inicio:1,fin:2,expresion:'ojos_plato',intensidad:.8}];
 assert.ok(validarIntenciones(xs));assert.equal(expresionEn(xs,0),null);assert.equal(expresionEn(xs,1).peso,0);
 assert.equal(expresionEn(xs,1.5).peso,.8);assert.equal(expresionEn(xs,2),null);
 const a={...inicial(),intenciones:xs},c={};
 assert.ok(interpretar(a,c,1.5).pose.pupila.escala<interpretar(inicial(),c,1.5).pose.pupila.escala);
 assert.equal(interpretar(a,c,1).pose.pupila.escala,interpretar(inicial(),c,1).pose.pupila.escala);
 validarActuacion({actuacion:a});assert.throws(()=>validarActuacion({actuacion:{...a,intenciones:[...xs,...xs]}}));
});
test('Recorte anclado sin reescalado; rechaza pivote fuera y área vacía',()=>{
 const pts=[{x:20,y:50},{x:80,y:50},{x:80,y:140},{x:20,y:140}];
 assert.deepEqual(geometriaDespiece(pts,{x:30,y:60},100,200),{corte:{x:20,y:50,w:61,h:91},pivote:{x:10,y:10}});
 assert.throws(()=>geometriaDespiece(pts,{x:90,y:60},100,200));
 assert.throws(()=>geometriaDespiece(pts.slice(0,2),{x:30,y:60},100,200));
});
