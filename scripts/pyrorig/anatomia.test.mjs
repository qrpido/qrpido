import test from 'node:test';
import assert from 'node:assert/strict';
import {crearMontaje,poseEn,validarMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {cadena,resolverIK,fijarIK,enlacePiel,deformar,sugerirExtremo} from '../../public/pyrorig/factory/anatomia.mjs';
import {mallaPiel} from '../../public/pyrorig/render/piel.mjs';
import {componer} from '../../public/pyrorig/render/rostro.mjs';

const id='brazo_4_muneca';
function actor(){
  const m=crearMontaje({brazos:4,alas:2,tentaculos:1});
  const [a,b,c]=cadena(m,id);
  a.pieza='a'.repeat(64);
  for(const [i,h] of [a,b,c].entries())Object.assign(h,{x:.4+i*.1,y:.4});
  return m;
}
test('Extremos de diferentes ramas sin invadir el tronco',()=>{
  const m=actor();
  for(const k of [id,'ala_1_punta','pierna_1_tobillo','tentaculo_1_4'])assert.equal(cadena(m,k).length,3);
  for(const k of ['brazo_1_codo','pelvis','torso','cabeza_1'])assert.equal(cadena(m,k),null);
});
test('IK en vista rectangular con torso girado, aislada y reversible por claves',()=>{
  const m=actor();
  m.huesos.find(b=>b.id==='torso').claves=[{f:0,a:33}];
  const antes=poseEn(m,1000,450,0),a=antes.get('brazo_4_hombro');
  for(const signo of [1,-1]){
    const obj={x:a.x+100,y:a.y+100};
    const r=resolverIK(m,1000,450,8,id,obj,signo);
    assert.ok(r.error<1e-6);
    fijarIK(m,8,r);
    const pose=poseEn(m,1000,450,8/24),p=pose.get(id);
    assert.ok(Math.hypot(p.x-obj.x,p.y-obj.y)<.001);
    assert.deepEqual(pose.get('brazo_1_muneca'),antes.get('brazo_1_muneca'));
    assert.equal(Math.sign(Math.sin(r.giros[1][1]*Math.PI/180)),signo);
    validarMontaje(m);
  }
  assert.equal(cadena(m,id)[0].claves.length,1);
});
test('Alcance y bloqueo de la bisagra',()=>{
  const m=actor();
  assert.ok(Math.abs(resolverIK(m,1000,450,0,id,{x:900,y:180}).error-300)<1e-6);
  const [a,b]=cadena(m,id);
  a.min=a.max=b.min=b.max=0;
  const r=resolverIK(m,1000,450,0,id,{x:400,y:380});
  assert.ok(r.error>280&&r.giros.every(([,g])=>g===0));
  b.x=a.x;assert.equal(resolverIK(m,1000,450,0,id,{x:400,y:380}),null);
});
function piel(){
  const m=actor(),[a,b]=cadena(m,id);
  Object.assign(a,{pieza:'f'.repeat(64),giro:-90,s:2,piel:{hijo:b.id,radio:50,volumen:70}});
  return {m,a,b,e:enlacePiel(a,b,1000,450,{x:20,y:10})};
}
test('Registro de pieza escalada y rotada, pesos y eje de la bisagra',()=>{
  const {e}=piel();
  assert.ok(Math.abs(e.y-60)<1e-6);
  const p=deformar({x:20,y:100},e,Math.PI/2,100);
  assert.ok(Math.abs(p.x+20)<1e-6&&Math.abs(p.y-60)<1e-6&&p.peso===1);
  assert.deepEqual(deformar({x:20,y:10},e,1,90),{x:20,y:10,peso:0});
  assert.ok(Math.abs(deformar({x:20,y:60},e,1,90).peso-.5)<1e-6);
});
test('Volumen local y malla neutra',()=>{
  const {e}=piel();
  const q=deformar({x:30,y:60},e,Math.PI/2,100);
  assert.ok(Math.hypot(q.x-e.x,q.y-e.y)>10);
  const {caras,puntos}=mallaPiel(50,120,e,0,100);
  assert.ok(caras.length>128&&puntos.every(p=>Math.hypot(p.x-p.u,p.y-p.v)<1e-6));
});
test('La silueta orienta el extremo de una pieza rotada',()=>{
  const {a,b}=piel();
  const p=sugerirExtremo(Array.from({length:20},(_,i)=>({x:.5,y:(i+10)/30})),a,b,1000,450,{x:20,y:10},40,120);
  assert.ok(p.x>.55&&Math.abs(p.y-a.y)<.001);
});
test('Rechaza piel cruzada, volumen excesivo y mandíbula inválida',()=>{
  const {m,a}=piel();validarMontaje(m);
  a.piel.volumen=105;assert.throws(()=>validarMontaje(m));
  a.piel.volumen=50;a.piel.hijo='brazo_3_codo';assert.throws(()=>validarMontaje(m));
  delete a.piel;m.mandibula=36;assert.throws(()=>validarMontaje(m));
});
test('AA gira alrededor de la bisagra, MBP se mantiene y la trufa se excluye antes de girar',()=>{
  const eventos=[],ctx=new Proxy({},{get:(_,k)=>(...args)=>eventos.push([k,...args])});
  const v={w:100,h:100,puntos:[{k:'mandibula_bisagra',x:25,y:46}]};
  const ref={pieza:'x',sha:'a'};
  const r={zonas:{trufa_fija:{x:10,y:10,w:10,h:10},mandibula_mascara:{x:0,y:35,w:90,h:55}},
    anclas:{boca:{x:30,y:55,s:1}},capas:{boca_aa:ref,boca_mbp:ref}};
  const imgs=new Map([['x',{p:{sha:'a',rig:{pivote:{x:0,y:0}},w:10,h:10},img:{}}]]);
  for(const k of Object.keys(r.capas))componer(ctx,v,r,imgs,k,null,true,null,false,null,18);
  assert.deepEqual(eventos.filter(([k])=>k==='rotate'),[['rotate',Math.PI/10]]);
  assert.deepEqual(eventos.find(([k])=>k==='translate'),['translate',25,46]);
  assert.deepEqual(eventos.find(([k])=>k==='clip'),['clip','evenodd']);
  assert.equal(eventos.filter(([k])=>k==='drawImage').length,2);
});
