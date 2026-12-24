import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {uid} from '../../public/pyrorig/core/base.mjs';
import {nuevaEscena,validarEscenas} from '../../public/pyrorig/core/escenas.mjs';
import {cambios,continuar} from '../../public/pyrorig/core/produccion.mjs';
import {advertencias,validarVocesObra} from '../../public/pyrorig/factory/dialogo.mjs';
import {crearMontaje,validarMontaje} from '../../public/pyrorig/factory/articulado.mjs';
import {crearCine} from '../../public/pyrorig/factory/cine.mjs';
import {evaluarPersonaje,evaluarCompuertaSalida} from '../../public/pyrorig/factory/progreso.mjs';
import {resolverInteraccionesEscena} from '../../public/pyrorig/factory/interacciones.mjs';
import {supervisarEscena} from '../../public/pyrorig/factory/supervisor.mjs';
import {encuadrar} from '../../public/pyrorig/render/fotografia.mjs';
import {componer} from '../../public/pyrorig/render/rostro.mjs';
import {pintarMontaje} from '../../public/pyrorig/render/articulado.mjs';
import {prepararVocesEscena} from '../../public/pyrorig/render/salida.mjs';

test('Diálogos omite avisos de superposición y desborde cuando nivel es 0',()=>{
  const filas=[
    {nombre:'Diva',inicio:6,duracion:2.5,nivel:0},
    {nombre:'Amiga',inicio:1,duracion:2,nivel:1}
  ];
  assert.deepEqual(advertencias(filas,6),[]);
  assert.ok(advertencias([{nombre:'Diva',inicio:NaN,duracion:2,nivel:1}],6)[0].includes('inválida'));
});

test('Producción detecta cambio de profundidad luminosa y foco direccional',()=>{
  const a={...nuevaEscena(1),cine:crearCine({profundidad:'estudio',foco:'izquierda'})};
  const b={...nuevaEscena(2),cine:crearCine({profundidad:'sol',foco:'derecha'})};
  const av=cambios(a,b);
  assert.ok(av.includes('Cambio de profundidad luminosa'));
  assert.ok(av.includes('Cambio de foco direccional'));
  assert.deepEqual(cambios(a,continuar(a)),[]);
});

test('Progreso paso a paso evalúa 0–100 % y compuerta detecta despiece incompleto',()=>{
  const sha='a'.repeat(64);
  const incompleto={id:uid(),nombre:'Diva',rasgos:'',boca:'hocico',vistas:[{k:'frente',pieza:sha,w:800,h:800,puntos:[]}]};
  const ev0=evaluarPersonaje(incompleto);
  assert.equal(ev0.porcentaje,15);assert.equal(ev0.listo,false);
  const comp=evaluarCompuertaSalida([{nombre:'T1',capas:[{actor:incompleto.id,vista:'frente',visible:true}]}],[incompleto]);
  assert.equal(comp.bloqueado,true);

  const m=crearMontaje('humano');
  for(const b of m.huesos)b.pieza=sha;
  const full={
    id:uid(),nombre:'Diva',rasgos:'',boca:'hocico',
    vistas:[
      {
        k:'frente',pieza:sha,w:800,h:800,
        puntos:['cabeza_pivote','hombroDel','codoDel','cadera','tobilloDel','mandibula_bisagra'].map((k,i)=>({k,x:10+i,y:10+i})),
        montaje:m,
        rostro:{
          zonas:{trufa_fija:{x:10,y:10,w:20,h:20},mandibula_mascara:{x:10,y:40,w:40,h:30}},
          anclas:{ojos:{x:40,y:40,s:1},boca:{x:40,y:60,s:1},cejas:{x:40,y:30,s:1}},
          capas:{ojos_abiertos:{pieza:sha,sha},ojos_cerrados:{pieza:sha,sha},boca_mbp:{pieza:sha,sha},boca_aa:{pieza:sha,sha},boca_ee:{pieza:sha,sha},boca_oh:{pieza:sha,sha},cejas:{pieza:sha,sha}}
        }
      },
      {k:'tres_cuartos',pieza:sha,w:800,h:800,puntos:[]}
    ]
  };
  const ev1=evaluarPersonaje(full);
  assert.equal(ev1.porcentaje,100);assert.equal(ev1.listo,true);
});

test('Voz independiente por capa con fallback a ficha y validación',async t=>{
  const old=globalThis.OfflineAudioContext;t.after(()=>globalThis.OfflineAudioContext=old);
  let n=0;
  globalThis.OfflineAudioContext=class{async decodeAudioData(){n++;return {duration:1.5,sampleRate:1000,length:1500,numberOfChannels:1,getChannelData:()=>new Float32Array(1500).fill(.3)}}};
  const vid=uid(),aid=uid(),bFicha=new Blob(['ficha']),bToma=new Blob(['toma']);
  const vocesObra=validarVocesObra([{id:vid,nombre:'Diva T2',texto:'Toma mi bolso',blob:bToma,acentoVoz:true}]);
  const elenco=[{id:aid,nombre:'Diva',vistas:[{k:'frente',rostro:{voz:bFicha,actuacion:{texto:'Base'}}}]}];
  const cToma={actor:aid,vista:'frente',visible:true,vozId:vid,vozInicio:.5};
  const cFicha={actor:aid,vista:'frente',visible:true,vozInicio:0};
  const r=await prepararVocesEscena({duracion:4,capas:[cToma,cFicha]},elenco,new WeakMap(),vocesObra);
  assert.equal(n,2);
  assert.equal(r.pistas.get(cToma).desdeCapa,true);
  assert.equal(r.pistas.get(cToma).texto,'Toma mi bolso');
  assert.equal(r.pistas.get(cFicha).desdeCapa,false);
  assert.throws(()=>validarVocesObra([{id:'malo',nombre:'x',blob:bToma}]));
});

test('Agarre 3 nodos A→prop→B, cambio automático de mano y persistencia en continuar',()=>{
  const shaA='a'.repeat(64),shaG='b'.repeat(64),shaProp='c'.repeat(64);
  const mA=crearMontaje('humano'),mB=crearMontaje('humano');
  for(const m of [mA,mB]){
    for(const b of m.huesos)b.pieza=shaA;
    const mun=m.huesos.find(x=>x.id==='brazo_1_muneca');
    mun.manos={abierta:shaA,agarre:shaG};
    validarMontaje(m);
  }
  const idA=uid(),idB=uid();
  const cA={actor:idA,vista:'frente',visible:true,x:-.2,y:0,s:1,plano:3};
  const cB={actor:idB,vista:'frente',visible:true,x:.2,y:0,s:1,plano:3};
  const cP={pieza:shaProp,visible:true,x:0,y:0,s:1,plano:3,agarre:{x:.5,y:.15}};
  const esc={
    ...nuevaEscena(1),duracion:4,capas:[cA,cB,cP],
    interacciones:[{tipo:'entregar_objeto',a:idA,b:idB,prop:shaProp,inicio:0.5,fin:2.5,retener:true}]
  };
  validarEscenas([esc],[{id:idA,vistas:[{k:'frente'}]},{id:idB,vistas:[{k:'frente'}]}]);
  const transforms=new Map([
    [cA,{im:{w:400,h:600,montaje:mA},pt:{x:460,y:360,z:1},s:.8}],
    [cB,{im:{w:400,h:600,montaje:mB},pt:{x:820,y:360,z:1},s:.8}],
    [cP,{im:{w:100,h:100},pt:{x:640,y:360,z:1},s:.8}]
  ]);
  const f1=resolverInteraccionesEscena(esc,new Map(),transforms,.8);
  assert.equal(f1.get(cP).agarreMeta.fase,'posesion_a');
  const f2=resolverInteraccionesEscena(esc,new Map(),transforms,1.5);
  assert.equal(f2.get(cP).agarreMeta.fase,'transferencia');
  const f3=resolverInteraccionesEscena(esc,new Map(),transforms,3.2);
  assert.equal(f3.get(cP).agarreMeta.fase,'posesion_b');
  assert.ok(Object.values(f3.get(cB).restricciones.manos).includes('agarre'));

  const dibujadas=[];
  const ctx={save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(im){dibujadas.push(im.id)}};
  const imgs=new Map([[shaA,{img:{id:'base',width:10,height:10}}],[shaG,{img:{id:'agarre',width:10,height:10}}]]);
  pintarMontaje(ctx,mA,400,600,0,imgs,null,{restricciones:{manos:{brazo_1_muneca:'agarre'}}});
  assert.ok(dibujadas.includes('agarre'));

  const cont=continuar(esc);
  assert.deepEqual(cont.capas.find(x=>x.pieza===shaProp).poseedor,{actor:idB});
});

test('Rostro avanzado recorta pupilas independientes y separa cejas sin romper sprites clásicos',()=>{
  const foto={pieza:'p',sha:'s'},fPup={pieza:'pu',sha:'sp'},fCej={pieza:'cj',sha:'sc'};
  const capas={ojos_abiertos:foto,pupila_izq:fPup,ceja_izq:fCej,ceja_der:fCej};
  const imgs=new Map([
    ['p',{img:{id:'ojo'},p:{sha:'s',w:100,h:40,rig:{pivote:{x:50,y:20}}}}],
    ['pu',{img:{id:'pup'},p:{sha:'sp',w:20,h:20,rig:{pivote:{x:10,y:10}}}}],
    ['cj',{img:{id:'cej'},p:{sha:'sc',w:30,h:10,rig:{pivote:{x:15,y:5}}}}]
  ]);
  let clips=0;const drawn=[];
  const ctx={save(){},restore(){},beginPath(){},rect(){},clip(){clips++},translate(){},rotate(){},scale(){},drawImage(i){drawn.push(i.id)}};
  componer(ctx,{},{zonas:{},anclas:{ojos:{x:100,y:100,s:1},cejas:{x:100,y:80,s:1}},capas},imgs,'boca_mbp','ojos_abiertos',false,'cejas',false,{clave:'ojos_plato',pupila:{x:.8,y:0,escala:1},ceja:{yL:.5,yR:-.2,rotL:.3,rotR:-.1}},0);
  assert.ok(drawn.includes('ojo')&&drawn.includes('pup')&&drawn.filter(x=>x==='cej').length===2);
  assert.ok(clips>=1);
});

test('Cine soporta escalaPlano (amplio/cerrado/manos) y preserva fixes CSS y borrador f03735b',()=>{
  const tr=()=>({pt:{x:240,y:300,z:1},s:1,im:{w:500,h:900,cabeza:{x:250,y:450,alto:200,ancho:185}}});
  const a=tr(),b=tr();
  encuadrar({duracion:4,cine:crearCine({anatomica:true,plano:'medio',escalaPlano:'estandar'})},new Map([[{actor:'A'},a]]),1280,720,0);
  encuadrar({duracion:4,cine:crearCine({anatomica:true,plano:'medio',escalaPlano:'cerrado'})},new Map([[{actor:'A'},b]]),1280,720,0);
  assert.ok(b.s>a.s);

  const ue=fs.readFileSync(new URL('../../public/pyrorig/ui/escenas.mjs',import.meta.url),'utf8');
  assert.ok(ue.includes('origV instanceof Blob'));
  assert.ok(ue.includes("panel.className='opciones foto-selector'"));
  assert.doesNotMatch(ue,/'select'/);

  const ecss=fs.readFileSync(new URL('../../public/pyrorig/ui/escenas.css',import.meta.url),'utf8');
  assert.ok(ecss.includes('grid-column:1/-1'));
});

test('Supervisor mantiene 12 FPS estable sin falsos picos dobles',()=>{
  const sha='d'.repeat(64),m=crearMontaje('humano');
  for(const b of m.huesos)b.pieza=sha;
  const h=m.huesos.find(x=>x.id==='brazo_1_hombro');
  h.claves=[{f:0,a:0},{f:24,a:35},{f:47,a:0}];
  const c={actor:uid(),vista:'frente',visible:true,x:0,y:0,s:1,plano:3};
  const rec=new Map([[c,{w:400,h:600,montaje:m,integridad:{visibles:m.huesos.map(x=>x.id),problemas:[]},auditoria:{actor:'Diva'}}]]);
  const rep=supervisarEscena({...nuevaEscena(1),duracion:2,cine:crearCine({fpsActuacion:12}),capas:[c]},rec);
  assert.equal(rep.criticos,0);
  assert.ok(rep.picos.every(p=>p.delta<25));
});
