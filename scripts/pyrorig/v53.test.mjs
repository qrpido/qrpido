import test from 'node:test';
import assert from 'node:assert/strict';
import {interpretar} from '../../public/pyrorig/render/actuacion.mjs';
import {componer} from '../../public/pyrorig/render/rostro.mjs';
import {inicial,validarActuacion} from '../../public/pyrorig/factory/actuacion.mjs';
import {dirigir,advertencias,distribuir} from '../../public/pyrorig/factory/dialogo.mjs';
import {crearMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {aplicarIntencionMontaje} from '../../public/pyrorig/factory/intenciones.mjs';
const a={...inicial(),intenciones:[{inicio:.5,fin:2,expresion:'side_eye',intensidad:1}]};
const pista={inicio:4,dt:.04,cuadros:Array(60).fill('boca_aa')};
test('Inicio 4 s. Sin adelanto de expresión ni de visema',()=>{
 const antes=interpretar(a,{},1,pista),durante=interpretar(a,{boca_aa:{}},5,pista);
 assert.equal(antes.pose.clave,'neutra');assert.equal(antes.boca,'boca_mbp');
 assert.equal(durante.pose.clave,'side_eye');assert.equal(durante.boca,'boca_aa');
 assert.equal(interpretar(a,{},6,pista).pose.clave,'neutra');
});
test('Reojo no bloquea al interlocutor y respeta la selección manual',()=>{
 const foto={pieza:'p',sha:'s'},capas={ojos_abiertos:foto,ojos_derecha:foto};
 const imgs=new Map([['p',{img:{},p:{sha:'s',w:100,h:50,rig:{pivote:{x:50,y:25}}}}]]);
 function desplazar(c,mirada){
 const arr=[],ctx={save(){},restore(){},translate(x){arr.push(x)},drawImage(){}};
 const {pose,ojos}=interpretar({...a,mirada},c,5,pista);
 componer(ctx,{}, {zonas:{},anclas:{ojos:{x:100,y:100,s:1}},capas:c},imgs,'boca_mbp',ojos,false,'cejas',false,pose,0,{miradaObjetivo:{x:-1,y:0}});
 return arr;
 }
 assert.deepEqual(desplazar({ojos_abiertos:foto},'auto'),[100,-7.000000000000001]);
 assert.deepEqual(desplazar(capas,'auto'),desplazar({ojos_abiertos:foto},'auto'));
 assert.deepEqual(desplazar(capas,'derecha'),[100]);
});
test('Correcciones de boca conservan el análisis original',()=>{
 const p=dirigir(pista,[{f:25,boca:'mbp'}]);assert.equal(interpretar(a,{boca_mbp:{}},5,p).boca,'boca_mbp');
 assert.equal(pista.cuadros[25],'boca_aa');
 assert.throws(()=>validarActuacion({actuacion:{...a,visemas:[{f:1,boca:'otro'}]}}));
});
test('Diálogos detectan cortes y voces simultáneas',()=>{
 const xs=[{inicio:0,duracion:2},{inicio:1,duracion:3}];assert.equal(advertencias(xs,3).length,2);
 distribuir(xs,.2);assert.equal(xs[1].inicio,2.2);assert.deepEqual(advertencias(xs,6),[]);
});
test('Muñecas y desfases con curva en alerta',()=>{
 const {montaje:m}=aplicarIntencionMontaje(crearMontaje('humano'),'alerta',0,24);
 const brazos=m.huesos.filter(b=>b.id.endsWith('_muneca'));
 assert.equal(brazos.length,2);assert.notEqual(brazos[0].claves[1].f,brazos[1].claves[1].f);
 assert.equal(brazos[0].claves[1].curva,'golpe');
});
test('Acento opcional de cejas responde al ataque de la voz desplazada',()=>{
 const p={...pista,energia:[0,0,0,0,1,1,1,0],alto:1};
 const medir=t=>interpretar({...inicial(),acentoVoz:true},{},t,p).pose.ceja.yL;
 assert.equal(medir(1),0);assert.ok(medir(4.2)>0);assert.equal(medir(5),0);
});
