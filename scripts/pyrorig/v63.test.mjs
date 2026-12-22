import test from 'node:test';
import assert from 'node:assert/strict';
import {interpretar} from '../../public/pyrorig/render/actuacion.mjs';
import {componer} from '../../public/pyrorig/render/rostro.mjs';
import {inicial,validarActuacion} from '../../public/pyrorig/factory/actuacion.mjs';
import {dirigir,advertencias,distribuir} from '../../public/pyrorig/factory/dialogo.mjs';
import {crearMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {aplicarIntencionMontaje} from '../../public/pyrorig/factory/intenciones.mjs';
test('M/B/P bloquea interior, mezcla anticipada y bisagra',()=>{
 const ks=['boca_interior','boca_lengua','boca_dientes','boca_mbp','boca_aa'];
 const capas=Object.fromEntries(ks.map(pieza=>[pieza,{pieza,sha:'s'}]));
 const imgs=new Map(ks.map(img=>[img,{img,p:{sha:'s',w:20,h:10,rig:{pivote:{x:10,y:5}}}}]));
 const pintadas=[],ctx={save(){},restore(){},drawImage(k){pintadas.push(k)}};
 const pintar=(k,extras)=>componer(ctx,{puntos:[{k:'mandibula_bisagra'}]},{zonas:{},anclas:{boca:{x:30,y:30,s:1}},capas},imgs,k,null,false,null,false,null,k==='boca_mbp'?30:0,extras);
 pintar('boca_mbp',{coarticulacion:{apertura:.5,pesoSiguiente:.8,siguiente:'boca_aa'}});
 assert.deepEqual(pintadas,['boca_mbp']);
 pintadas.length=0;pintar('boca_aa');assert.deepEqual(pintadas,[...ks.slice(0,3),'boca_aa']);
});
test('Parpadeos repetibles y diferenciados',()=>{
 const serie=pieza=>Array.from({length:168},(_,i)=>interpretar({...inicial(),parpadeo:true},{ojos_abiertos:{pieza},ojos_cerrados:{}},i/24,null).ojos);
 assert.deepEqual(serie('uno'),serie('uno'));assert.notDeepEqual(serie('uno'),serie('otra'));
});
for(const id of ['afirmar','preguntar','detener'])test(id+' conserva apoyos y temporiza muñecas',()=>{
 const m=crearMontaje('humano'),a=aplicarIntencionMontaje(m,id,0,24).montaje;
 const pista=k=>a.huesos.find(x=>x.id==='brazo_1_'+k).claves;
 assert.ok(pista('muneca')[2].f>pista('codo')[2].f);
 const piernas=x=>x.huesos.filter(b=>b.id.startsWith('pierna'));
 assert.deepEqual(piernas(a),piernas(m));
});
