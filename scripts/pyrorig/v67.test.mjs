import test from 'node:test';
import assert from 'node:assert/strict';
import {bloques,duracion,continuar,cambios} from '../../public/pyrorig/core/produccion.mjs';
import {nuevaEscena,validarEscenas} from '../../public/pyrorig/core/escenas.mjs';
const lista=[4,5,3,6,4,4].map((duracion,i)=>({...nuevaEscena(i),duracion}));
test('PiroNoticias mantiene todas las tomas enteras',()=>{
 for(const [t,d] of [[20,[18000,8000]],[15,[12000,14000]]]){
  const b=bloques(lista,t);assert.deepEqual(b.map(duracion),d);assert.deepEqual(b.flat(),lista);
 }
});
test('Una toma larga nunca se recorta',()=>assert.deepEqual(bloques([{duracion:90}]).map(duracion),[90000]));
test('Respetar formato, episodio, secuencia y corte',()=>{
 for(const x of [{formato:'1:1'},{episodio:'Dos'},{secuenciaNombre:'Dos'},{corteBloque:true}])
  assert.equal(bloques([lista[0],{...lista[1],...x}]).length,2);
});
test('Continuar sin duplicar diálogo y conservar cámara final',()=>{
 const e={...lista[0],fin:{x:.2,y:.1,z:2},capas:[{actor:'a',vozNivel:1}],rotulos:[{}],interacciones:[{}]};
 const n=continuar(e);assert.notEqual(n.id,e.id);assert.deepEqual(n.inicio,e.fin);assert.notEqual(n.inicio,e.fin);
 assert.equal(n.capas[0].vozNivel,0);assert.equal(e.capas[0].vozNivel,1);assert.ok(!n.rotulos&&!n.interacciones);
 assert.deepEqual(cambios(e,n),[]);
});
test('Los nombres y los cortes se validan al importar',()=>{
 for(const x of [{episodio:' '},{secuenciaNombre:'x'.repeat(61)},{corteBloque:1}])assert.throws(()=>validarEscenas([{...lista[0],...x}]));
 validarEscenas(lista);
});
