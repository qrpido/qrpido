import test from 'node:test';
import assert from 'node:assert/strict';
import {limitarPCM} from '../../public/pyrorig/render/mezcla.mjs';
import {interpretar} from '../../public/pyrorig/render/actuacion.mjs';
import {validarIntenciones} from '../../public/pyrorig/factory/intenciones.mjs';
import {inicial} from '../../public/pyrorig/factory/actuacion.mjs';
import {advertencias,subirTurno} from '../../public/pyrorig/factory/dialogo.mjs';
const p={inicio:4,dt:.04,cuadros:['boca_aa','boca_ee','boca_oh'],energia:[1,.8,.6],alto:1};
const escena={inicio:.5,fin:2,expresion:'ceja_incredula',intensidad:1,reloj:'escena'};
const voz={inicio:.5,fin:2,expresion:'side_eye',intensidad:1};
test('Escucha antes del turno y expresión de voz desplazada',()=>{
 const a={...inicial(),intenciones:[escena,voz]};
 assert.ok(validarIntenciones(a.intenciones));
 assert.equal(interpretar(a,{},1,p).pose.clave,escena.expresion);
 assert.equal(interpretar(a,{},5,p).pose.clave,voz.expresion);
 assert.equal(interpretar(a,{},3,p).pose.clave,'neutra');
 assert.ok(!validarIntenciones([voz,voz]));assert.ok(!validarIntenciones([{...voz,reloj:'otro'}]));
});
test('Coarticulación no adelanta mejillas, apertura ni visema siguiente',()=>{
 for(const t of [1,3.92,3.95,3.9999]){
 const c=interpretar(inicial(),{},t,p).coarticulacion;
 assert.equal(c.apertura,0);assert.equal(c.mejillas,0);assert.equal(c.pesoSiguiente,0);
 }
 for(const t of [0,.03,.04,.07]){
 const c=interpretar(inicial(),{},4+t,p).coarticulacion;
 assert.deepEqual(c,interpretar(inicial(),{},t,{...p,inicio:0}).coarticulacion);
 assert.ok(c.apertura>0&&c.mejillas>0);
 }
});
test('Mezcla mantiene niveles bajos y comprime picos de ambos signos',()=>{
 for(const x of [-.75,-.1,0,.1,.75])assert.equal(limitarPCM(x),x);
 for(const x of [.76,1,1.5,3,36]){assert.ok(limitarPCM(x)<=.921);assert.equal(limitarPCM(-x),-limitarPCM(x))}
 assert.ok(limitarPCM(1.5)>limitarPCM(.8));
});
test('Subir turno cambia entradas y conserva la pausa',()=>{
 const a={inicio:.5,duracion:1},b={inicio:2,duracion:2},xs=[a,b];
 assert.ok(subirTurno(xs,1));assert.equal(b.inicio,.5);assert.equal(a.inicio,3);assert.equal(xs[0],b);
});
test('Entrada vacía no declara éxito',()=>{
 const xs=[{inicio:NaN,duracion:1},{inicio:2,duracion:1}];
 assert.ok(advertencias(xs,5)[0].includes('inválida'));assert.equal(subirTurno(xs,1),false);
});
