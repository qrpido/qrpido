import test from 'node:test';
import assert from 'node:assert/strict';
import {crearMontaje,validarMontaje,poseEn} from '../../public/pyrorig/factory/articulado.mjs';
import {pintarMontaje} from '../../public/pyrorig/render/articulado.mjs';
import {crearMalla3D,construirTriangulos3D,elegirVistaPorAngulo} from '../../public/pyrorig/factory/malla3d.mjs';
import {aplicarDeltasMalla3D} from '../../public/pyrorig/factory/calibres.mjs';
import {vincular} from '../../public/pyrorig/factory/geometria.mjs';
const sha='a'.repeat(64);
const nuevo=()=>{
 const m=crearMontaje({brazos:4,alas:2,cuernos:2,tentaculos:3,colas:1,cabezas:2});
 m.huesos[0].pieza=sha;
 return m;
};
test('Independencia y longitud en lienzos no cuadrados',()=>{
 const m=nuevo();validarMontaje(m);
 const reposo=poseEn(m,480,800,0);
 for(const b of m.huesos){
   b.claves=[{f:0,a:0},{f:24,a:90}];
   const p=poseEn(m,480,800,1),final=poseEn(m,480,800,2);
   for(const h of m.huesos){
     const q=p.get(h.id),r=reposo.get(h.id);
     assert.equal(final.get(h.id).rot,0);
     let k=h;
     while(k&&k!==b)k=reposo.get(k.padre)?.base;
     assert.equal(q.rot,k?Math.PI/2:0);
     if(!k){assert.equal(q.x,r.x);assert.equal(q.y,r.y)}
     if(h.padre){
       const a=p.get(h.padre),d=reposo.get(h.padre);
       assert.ok(Math.abs(Math.hypot(q.x-a.x,q.y-a.y)-Math.hypot(r.x-d.x,r.y-d.y))<1e-8);
     }
   }
   b.claves=[];
 }
});
test('Orden inválido, pieza perdida y claves duplicadas',()=>{
 const m=nuevo();assert.throws(()=>validarMontaje(m,new Map()));
 m.huesos[1].padre=m.huesos[1].id;assert.throws(()=>validarMontaje(m));
 const n=nuevo();n.huesos[1].claves=[{f:0,a:1},{f:0,a:2}];assert.throws(()=>validarMontaje(n));
});
test('Pivote en origen y piezas opcionales sin guías',()=>{
 const trazos=[],ctx={save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(_,x,y){trazos.push([x,y])}};
 pintarMontaje(ctx,nuevo(),400,800,0,new Map([[sha,{img:{width:60,height:70},piv:{x:0,y:0}}]]));
 assert.equal(trazos.length,1);assert.ok(trazos[0].every(x=>x===0));
});
test('Contorno y clave de pieza sobreviven a la revinculación',async()=>{
 const p={w:40,h:30,sha,nombre:'ala'};
 await vincular(p,{fuente:sha,corte:{x:0,y:0,w:40,h:30},pivote:{x:0,y:0}});
 const key=p.clave,silueta=[{x:0,y:0},{x:.5,y:.5},{x:1,y:1}];
 await vincular(p,{...p.rig,silueta});assert.equal(p.clave,key);assert.deepEqual(p.rig.silueta,silueta);
});
test('Forma en reposo y ambos tres cuartos posteriores',()=>{
 const s=Array.from({length:8},(_,i)=>({x:i/9,y:i/10}));
 const m=construirTriangulos3D(crearMalla3D(),{siluetaFrente:s,siluetaLateral:s});
 assert.deepEqual(aplicarDeltasMalla3D(m,{}).vertices,m.vertices);
 for(const ang of [135,225])assert.equal(elegirVistaPorAngulo(ang).k,'espalda_tres_cuartos');
});
import {guardarMovimiento,aplicarMovimiento,conMovimiento} from '../../public/pyrorig/factory/articulado.mjs';
test('Los límites pertenecen a la articulación del actor y no alteran las claves',()=>{
 const m=nuevo(),b=m.huesos[0];
 Object.assign(b,{min:-12,max:24,claves:[{f:0,a:-90},{f:24,a:90}]});
 validarMontaje(m);
 assert.equal(poseEn(m,320,640,0).get(b.id).rot,-12*Math.PI/180);
 assert.equal(poseEn(m,320,640,1).get(b.id).rot,24*Math.PI/180);
 assert.equal(b.claves[0].a,-90);
 b.min=30;assert.throws(()=>validarMontaje(m));
});
test('Clips independientes, transferencia parcial y rechazo de nombres repetidos',()=>{
 const m=nuevo(),b=m.huesos.find(b=>b.id==='brazo_4_codo');
 b.claves=[{f:0,a:45}];m.huesos[0].claves=[{f:0,a:6}];
 const clip=guardarMovimiento(m,'Saludo');validarMontaje(m);
 assert.throws(()=>guardarMovimiento(m,'saludo'));
 b.claves[0].a=0;
 const toma=conMovimiento(m,clip);
 assert.equal(toma.huesos.find(x=>x.id===b.id).claves[0].a,45);
 const otro=crearMontaje('humano');
 assert.equal(aplicarMovimiento(otro,clip),1);
 otro.huesos[0].claves[0].a=22;
 assert.equal(clip.pistas[0].claves[0].a,6);
 clip.pistas[0].claves[0].f=9999;assert.throws(()=>validarMontaje(m));
});
test('El rostro acompaña solo a la primera cabeza en el orden de capas',()=>{
 const m=nuevo(),r=[];
 for(const b of m.huesos)if(b.id.startsWith('cabeza_'))b.pieza=sha;
 const ctx={save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(){r.push('pieza')}};
 pintarMontaje(ctx,m,480,800,0,new Map([[sha,{img:{width:90,height:80}}]]),()=>r.push('cara'));
 assert.deepEqual(r,['pieza','pieza','cara','pieza']);
});
