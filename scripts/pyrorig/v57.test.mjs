import test from 'node:test';
import assert from 'node:assert/strict';
import {nuevaEscena,validarEscenas} from '../../public/pyrorig/core/escenas.mjs';
import {secuencia,srt,textoEn,opacidadNegro,indiceToma} from '../../public/pyrorig/core/montaje.mjs';
import {prepararCorto} from '../../public/pyrorig/render/salida.mjs';
const a={...nuevaEscena(1),subtitulo:'Base',fundirSalida:12};
const b={...nuevaEscena(2),fundirEntrada:6,rotulos:[{desde:500,hasta:2000,texto:'Sí.'},{desde:2000,hasta:5500,texto:'Adiós.'}]};
test('Corte exacto y reloj de exportación',async()=>{
 const c=await prepararCorto([a,b],[],[],async()=>new Map());
 assert.equal(c.durTotalMs,12000);assert.equal(indiceToma(c.tramos,5999),0);assert.equal(indiceToma(c.tramos,6000),1);
});
test('SRT acumulativo y reordenación',()=>{
 assert.match(srt([a,b]),/00:00:06,500 --> 00:00:08,000/);
 assert.match(srt([b,a]),/00:00:00,500 --> 00:00:02,000/);
});
test('Texto de escena y segmentos contiguos',()=>{
 assert.equal(textoEn(a,1),'Base');assert.equal(textoEn(b,.4),'');assert.equal(textoEn(b,2),'Adiós.');assert.equal(textoEn(b,5.5),'');
});
test('Cruces y extralimitaciones',()=>{
 assert.throws(()=>validarEscenas([{...b,rotulos:b.rotulos.slice().reverse()}]));
 assert.throws(()=>validarEscenas([{...b,duracion:3}]));
 assert.throws(()=>validarEscenas([{...b,fundirEntrada:NaN}]));
});
test('Los fundidos cubren los fotogramas extremos',()=>{
 assert.equal(opacidadNegro(b,0),1);assert.equal(opacidadNegro(b,.125),.5);
 assert.equal(opacidadNegro(b,1),0);assert.ok(opacidadNegro(a,143/24)>.999);
});
test('Evita reencuadre implícito',()=>assert.throws(()=>secuencia([a,{...b,formato:'9:16'}]),/toma 2/));
test('Compatibilidad con escenas anteriores',()=>{const e=nuevaEscena(3);assert.equal(opacidadNegro(e,0),0);assert.equal(srt([e]),'')});
