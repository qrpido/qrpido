import test from 'node:test';
import assert from 'node:assert/strict';
import {encuadrar,fuente,medirCabeza} from '../../public/pyrorig/render/fotografia.mjs';
import {crearCine} from '../../public/pyrorig/factory/cine.mjs';
import {crearMontaje,validarMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {formatos,nuevaEscena,validarEscenas} from '../../public/pyrorig/core/escenas.mjs';
const tr=(x=240,y=300,s=.6)=>({pt:{x,y,z:1},s,im:{w:500,h:900,cabeza:{x:250,y:450,alto:200,ancho:185}}});
const escena={duracion:5,cine:{anatomica:true,plano:'primer_plano'}};
for(const [formato,[w,h]] of Object.entries(formatos))test('Cabeza y margen en '+formato,()=>{
 for(const escala of [.3,1,3]){
  const a=tr(120,90,escala);
  encuadrar(escena,new Map([[{actor:'A'},a]]),w,h,1);
  assert.ok(Math.abs(a.pt.y-100*a.s-.11*h)<.001);
  assert.ok(a.s*185<=w*.84+.001);assert.ok(Math.abs(a.pt.x-w/2)<.001);
 }
});
test('Respeta el encuadre anterior sin activación',()=>{
 const a=tr();encuadrar({cine:crearCine({plano:'medio'})},new Map([[{actor:'a'},a]]),1280,720,1);
 assert.deepEqual(a,tr());
});
test('Conversación mantiene ambos sujetos en campo',()=>{
 const a=tr(-600),b=tr(2100);
 encuadrar({cine:{plano:'conversacion',anatomica:true}},new Map([[{actor:'a'},a],[{actor:'b'},b]]),1280,720,1);
 assert.ok(a.pt.x>0&&b.pt.x<1280&&a.pt.x<b.pt.x);
});
test('El sujeto elegido y el aire guían el encuadre',()=>{
 const a=tr(),b=tr(1000);
 encuadrar({...escena,cine:{...escena.cine,sujeto:'b',aire:1}},new Map([[{actor:'a'},a],[{actor:'b'},b]]),1280,720,1);
 assert.ok(b.pt.x>400&&b.pt.x<640&&a.pt.x<b.pt.x);
});
test('Vista clásica con pivote',()=>{
 assert.equal(medirCabeza({w:800,h:600,puntos:[{k:'cabeza_pivote',x:61,y:73}]}).x,61);
});
test('Luz móvil reproducible',()=>{
 const f=t=>fuente({foco:'alarma',potencia:80},1200,900,t);
 assert.deepEqual(f(.5),f(.5));assert.ok(f(.5).x>f(1.5).x);assert.equal(f(0).fuerza,.8);
});
test('Borrador recuperable y activación sin piezas rechazada',()=>{
 const m=crearMontaje('humano');m.activo=false;m.borrador=true;m.contrapeso=35;
 validarMontaje(structuredClone(m));m.activo=true;assert.throws(()=>validarMontaje(m),/pieza/);
});
test('Rechaza iluminación inválida al importar',()=>{
 const e=nuevaEscena(1);e.cine=crearCine();validarEscenas([e]);e.cine.potencia=101;
 assert.throws(()=>validarEscenas([e]),/Intensidad/);
});
