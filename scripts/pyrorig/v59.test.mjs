import test from 'node:test';
import assert from 'node:assert/strict';
import {prepararCorto,prepararVocesEscena} from '../../public/pyrorig/render/salida.mjs';
import {conectarVoz} from '../../public/pyrorig/render/mezcla.mjs';
import puente from '../../functions/pyrorig-puente.cjs';
import {crearOrganico,validarOrganico} from '../../public/pyrorig/factory/organico.mjs';

test('Seis tomas comparten la imagen dentro del corto y la liberan entre sesiones',async t=>{
 let n=0;
 const old=globalThis.Image;
 t.after(()=>globalThis.Image=old);
 globalThis.Image=class{async decode(){n++}};
 const fotos=[{sha:'ref',original:new Blob(['x']),w:10,h:10}];
 const escenas=Array.from({length:6},()=>({formato:'16:9',duracion:1,capas:[{visible:true,pieza:'ref'}]}));
 const c=await prepararCorto(escenas,[],fotos);
 assert.equal(n,1);assert.equal(c.tramos.length,6);
 for(const tr of c.tramos)assert.ok(tr.recursos.has(tr.escena.capas[0]));
 await prepararCorto(escenas,[],fotos);assert.equal(n,2);
});
test('Una voz compartida conserva muestras y ganancias independientes',async t=>{
 const old=globalThis.OfflineAudioContext;t.after(()=>globalThis.OfflineAudioContext=old);
 const pcm=new Float32Array(1000).fill(.5);let n=0;
 globalThis.OfflineAudioContext=class{async decodeAudioData(){n++;return {duration:1,sampleRate:1000,length:1000,numberOfChannels:1,getChannelData:()=>pcm}}};
 const elenco=[{id:'a',vistas:[{k:'frente',rostro:{voz:new Blob(['voz'])}}]}];
 const capas=[.5,1.5,0].map(vozNivel=>({actor:'a',vista:'frente',visible:true,vozNivel}));
 const r=await prepararVocesEscena({capas,duracion:2},elenco);
 assert.equal(n,1);assert.equal(r.pistas.size,3);assert.equal(r.buffers.length,2);
 assert.equal(r.buffers[0].buffer,r.buffers[1].buffer);assert.equal(pcm[0],.5);
 const niveles=[];
 for(const it of r.buffers)conectarVoz({createGain:()=>({gain:{},connect(){}})},{connect:g=>niveles.push(g.gain.value)},null,it.ganancia);
 assert.deepEqual(niveles,[.5,1.5]);
});
test('Puente local acepta firma correcta y rechaza otro cuerpo',()=>{
 const firmar=x=>puente.firmarSolicitud('prueba',123,'prueba123',x);
 assert.ok(puente.verificarFirmaSegura(firmar('A'),firmar('A')));
 assert.ok(!puente.verificarFirmaSegura(firmar('A'),firmar('B')));
});
test('Orgánico conserva cero y rechaza apoyo sin hueso',()=>{
 const cfg=crearOrganico({gravedad:0});validarOrganico(cfg,{});assert.equal(cfg.gravedad,0);
 assert.throws(()=>validarOrganico({...cfg,apoyos:[{id:'ausente'}]},{}));
});
