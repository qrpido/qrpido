import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {compilarExposicionesHibridasPiro as compilar,evaluarExposicionesHibridasPiro as evaluar,
  duracionSalidaHibridaPiro,cuadroAutorParaSalidaHibridaPiro,marcaSalidaUsHibridaPiro,
  ventanaExposicionEnSalidaHibridaPiro,evaluarVentanaHibridaPiro}
  from '../../public/piro-hibrido-exposiciones-v1.js';
const f = JSON.parse(readFileSync(new URL('./fixture-hibrido-exposiciones-v1.json',import.meta.url),'utf8'));
const inv = new Set(f.recursos);
const base = () => structuredClone(f.contrato);
const comp = () => compilar(base());
const traza = (c,orden) => orden.map(i => {
  const d = evaluar(c,i,{recursosDisponibles:inv,estadoRig:f.estadoRig});
  return d.capas[0]?.recurso ?? d.modo;
});
const error=(fn,codigo)=>assert.throws(fn,{codigo});
test('fixture de doce cuadros y búsqueda inversa sobre el mismo contrato', () => {
  const c=comp(), indices=f.esperados.map((_,i)=>i);
  assert.deepEqual(traza(c,indices),f.esperados);
  assert.deepEqual(traza(c,indices.slice().reverse()),f.esperados.slice().reverse());
  const seek=[10,5,11,6,7,1,9,4,10,6];
  assert.deepEqual(traza(c,seek),seek.map(i=>f.esperados[i]));
});
test('vuelta idéntica al valor de entrada del rig, voz intacta', () => {
  const c=comp(), rig=Object.freeze({...f.estadoRig});
  for(const i of [0,3,4,9,10,11]){
    const d=evaluar(c,i,{estadoRig:rig,recursosDisponibles:inv});
    assert.strictEqual(d.estadoRig,rig);
    assert.equal(d.estadoRig.voz,'linea_unica');
    if(i>=10) {
      assert.equal(d.estadoRig.tazaAlRegresar,'mano_der');
      assert.equal(d.modo,'rig');
      assert.deepEqual(d.capas,[]);
    }
  }
});
test('hueco explícito conserva rig; transparente oculta solo la región declarada', () => {
  const c=base(); c.pistas[0].exposiciones[1]={recurso:null,duracion:1};
  let s=evaluar(compilar(c),6,{recursosDisponibles:inv});
  assert.deepEqual([s.modo,s.causa,s.errores.length],['rig','hueco',0]);
  c.pistas[0].politicaHueco='transparente';
  s=evaluar(compilar(c),6,{recursosDisponibles:inv});
  assert.deepEqual([s.modo,s.capas[0].operacion,s.capas[0].regiones],['hibrido','ocultar',['mano_der','taza_01']]);
});
test('recurso perdido no es un hueco; resulta bloqueado, sin composición parcial', () => {
  const c=base(); c.pistas.push({...c.pistas[0],id:'otra',instancia:'otro'});
  const t=compilar(c);
  for(const i of [4,5]) assert.equal(evaluar(t,i,{recursosDisponibles:new Set(['a'])}).capas.length,2);
  const d=evaluar(t,6,{recursosDisponibles:new Set(['a','c'])});
  assert.equal(d.modo,'bloqueado');
  assert.deepEqual(d.capas,[]);
  assert.deepEqual(d.errores.map(x=>[x.codigo,x.recurso,x.cuadro]),[
    ['recurso_no_disponible','b',6],['recurso_no_disponible','b',6]]);
});
test('conflicto por región y comodín; un intervalo adyacente o una instancia distinta no chocan', () => {
  const c=base(); const p=c.pistas[0];
  c.pistas.push({...p,id:'otra',pasada:'base'});
  error(()=>compilar(c),'conflicto_de_region');
  c.pistas[1].regiones=['*']; error(()=>compilar(c),'conflicto_de_region');
  c.pistas[1].instancia='otra_instancia'; assert.doesNotThrow(()=>compilar(c));
  Object.assign(c.pistas[1],{instancia:p.instancia,inicio:10,finExclusivo:12,
    exposiciones:[{recurso:'a',duracion:2}]});
  assert.equal(evaluar(compilar(c),10).capas[0].id,'otra');
});
test('límites semiabiertos, cobertura exacta y rechazo de entradas no canónicas', () => {
  const c=comp();
  for(const i of [-1,-.5,12,Infinity,NaN,'4']) error(()=>evaluar(c,i),'cuadro_fuera_de_clip');
  error(()=>evaluar(structuredClone(c),4),'contrato_no_compilado');
  const x=base(); x.pistas[0].exposiciones.pop(); error(()=>compilar(x),'cobertura_inexacta');
  const a=base(); a.pistas[0].finExclusivo=13; error(()=>compilar(a),'limites_invalidos');
  const e=base(); e.pistas[0].exposiciones[0].duracion=0; error(()=>compilar(e),'exposicion_invalida');
  const d=base(); d.pistas[0].ancla=''; error(()=>compilar(d),'ancla_invalida');
  const u=base(); u.pistas[0].exposiciones=Array(1); error(()=>compilar(u),'exposiciones_invalidas');
  const p=base(); p.pistas.push(structuredClone(p.pistas[0])); error(()=>compilar(p),'id_duplicado_o_invalido');
  const k=base(); k.pistas[0].tecnica='dibujo_sostenido'; error(()=>compilar(k),'dibujo_sostenido_una_exposicion');
});
test('bucle explícito con recorte final; dibujo fijo único',()=>{
  const c=base(); c.pistas[0].bucle=true; c.pistas[0].exposiciones.pop();
  assert.deepEqual(traza(compilar(c),[4,5,6,7,8,9,10]),['a','a','b','a','a','b','rig']);
  c.pistas[0].exposiciones=[{recurso:'a',duracion:4},{recurso:'b',duracion:1}];
  assert.deepEqual(traza(compilar(c),[4,5,6,7,8,9,10]),['a','a','a','a','b','a','rig']);
  c.pistas[0].bucle=false; c.pistas[0].tecnica='dibujo_sostenido';
  c.pistas[0].exposiciones=[{recurso:'a',duracion:6}];
  assert.deepEqual(traza(compilar(c),[3,4,8,9,10]),['rig','a','a','a','rig']);
});
test('evaluar una ventana tras el corte conserva el cuadro de autoría y el rig original',()=>{
  const c=comp(), w={inicioFuente:5,duracion:6};
  const evalVentana=i=>evaluarVentanaHibridaPiro(c,w,i,{estadoRig:f.estadoRig});
  const d=evalVentana(0); assert.equal(d.cuadro,5);
  assert.deepEqual([0,1,2,3,4,5].map(i=>evalVentana(i).capas[0]?.recurso??'rig'),['a','b','c','c','c','rig']);
  assert.strictEqual(evalVentana(5).estadoRig,f.estadoRig);
  error(()=>evalVentana(6),'cuadro_fuera_de_ventana');
  error(()=>evaluarVentanaHibridaPiro(c,{inicioFuente:8,duracion:5},0),'ventana_invalida');
});
test('remuestreo conserva tiempo y revela una clave que no recibe ninguna muestra',()=>{
  const c=comp(), fps30={num:30,den:1}, fps12={num:12,den:1};
  assert.equal(duracionSalidaHibridaPiro(c,fps30),15);
  assert.deepEqual(Array.from({length:15},(_,i)=>cuadroAutorParaSalidaHibridaPiro(c,i,fps30)),[0,0,1,2,3,4,4,5,6,7,8,8,9,10,11]);
  assert.equal(marcaSalidaUsHibridaPiro(c,15,fps30),500000);
  assert.equal(marcaSalidaUsHibridaPiro(c,1,fps30),33333);
  assert.equal(marcaSalidaUsHibridaPiro(c,2,fps30),66666);
  assert.deepEqual(ventanaExposicionEnSalidaHibridaPiro(c,7,8,fps12),{desde:4,hasta:4,sinMuestra:true});
  assert.deepEqual(ventanaExposicionEnSalidaHibridaPiro(c,6,7,fps12),{desde:3,hasta:4,sinMuestra:false});
  error(()=>cuadroAutorParaSalidaHibridaPiro(c,15,fps30),'cuadro_salida_fuera_de_clip');
  const x=base(); x.duracion=11;
  assert.equal(duracionSalidaHibridaPiro(compilar(x),fps12),6);
  assert.equal(marcaSalidaUsHibridaPiro(compilar(x),6,fps12),458333);
  const r=base(); r.fps={num:24000,den:1001};
  const rc=compilar(r);
  assert.equal(marcaSalidaUsHibridaPiro(rc,duracionSalidaHibridaPiro(rc,fps30),fps30),500500);
});
test('contrato inmutable; cambios a entradas no alteran una evaluación compilada',()=>{
  const x=base(), c=compilar(x);
  x.pistas[0].exposiciones[0].recurso='otro'; x.fps.num=7;
  assert.equal(evaluar(c,4).capas[0].recurso,'a'); assert.equal(c.fps.num,24);
  assert.throws(()=>c.pistas[0].regiones.push('otra'),TypeError);
});
