import test from 'node:test';
import assert from 'node:assert/strict';
import {encuadrar,fuente,medirCabeza} from '../../public/pyrorig/render/fotografia.mjs';
import {crearCine} from '../../public/pyrorig/factory/cine.mjs';
import {crearMontaje,validarMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {formatos,nuevaEscena,validarEscenas} from '../../public/pyrorig/core/escenas.mjs';
const tr=(x=240,y=300,s=.6)=>({pt:{x,y,z:1},s,im:{w:500,h:900,cabeza:{x:250,y:450,alto:200,ancho:185}}});
for(const [formato,[w,h]] of Object.entries(formatos))test('Composición protegida '+formato,()=>{
 for(const tercios of [-1,0,1]){
  const a=tr(),cine=crearCine({anatomica:true,plano:'medio',tercios});
  encuadrar({duracion:4,cine},new Map([[{actor:'A'},a]]),w,h,1);
  assert.ok(Math.abs(a.pt.x-w*(.5+tercios/6))<.01);
  assert.ok(a.pt.x-92.5*a.s>=.05*w&&a.pt.x+92.5*a.s<=.95*w);
 }
});
test('La composición no desplaza el diálogo de dos actores',()=>{
 const centros=tercios=>{
  const a=tr(),b=tr(900),cine=crearCine({anatomica:true,plano:'conversacion',tercios});
  encuadrar({duracion:4,cine},new Map([[{actor:'A'},a],[{actor:'B'},b]]),1280,720,1);
  return [a.pt,b.pt];
 };
 assert.deepEqual(centros(-1),centros(1));
});
test('Importación compatible y valores limitados',()=>{
 const e=nuevaEscena(1);e.cine={};validarEscenas([e]);
 for(const profundidad of ['natural','sol','luna','estudio']){
  e.cine=crearCine({profundidad});validarEscenas([e]);assert.equal(e.cine.profundidad,profundidad);
 }
 e.cine.tercios=2;assert.throws(()=>validarEscenas([e]),/Composición/);
 e.cine={profundidad:'x'};assert.throws(()=>validarEscenas([e]),/Profundidad/);
});
