import test from 'node:test';
import assert from 'node:assert/strict';

import {
 centroInformacion,
 estadoBuzon
} from '../../public/edt/v-edt-vivo-1/centro-informacion.mjs';

const fecha='2026-12-16T12:00:00.000Z';

const proyecto=mailbox=>({
 project:{id:'proj-demo',mailbox},
 tickets:[{id:'A'},{id:'B'}]
});

test('GK59: catálogo completo de destinos',()=>{
 const c=centroInformacion();

 assert.equal(c.destinos.length,15);
 assert.ok(Object.isFrozen(c.destinos));
 assert.equal(c.creditos,null);
 assert.equal(c.espacioUsadoBytes,null);
});

test('GK59: llave activa no acredita sincronización',()=>{
 const c=centroInformacion({
  proj:proyecto({provider:'drive'}),
  bridgeKeys:[{active:true,secret:'privado'}]
 });

 assert.equal(c.llavesActivas,1);
 assert.equal(c.buzon.estado,'sin_verificar');
 assert.ok(!JSON.stringify(c).includes('privado'));
});

test('GK59: historial antiguo no confirma escritura',()=>{
 const r=estadoBuzon({
  dirty:false,
  lastSyncAt:fecha
 });

 assert.equal(r.estado,'sin_verificar');
});

test('GK59: escritura confirmada',()=>{
 const r=estadoBuzon({
  provider:'drive',
  dirty:false,
  lastSyncAt:fecha,
  lastAttemptAt:fecha,
  lastSyncError:''
 });

 assert.equal(r.estado,'confirmado');
});

test('GK59: conflicto prevalece sobre pendiente',()=>{
 const r=estadoBuzon({
  dirty:true,
  lastSyncAt:fecha,
  lastSyncError:'CONFLICTO_EDICION_DRIVE'
 });

 assert.equal(r.estado,'conflicto');
 assert.equal(r.ultimaSincronizacion,fecha);
});

test('GK59: conexión pendiente de configuración',()=>{
 assert.equal(
  estadoBuzon({
   lastSyncError:'BOVEDA_SIN_WEBHOOK'
  }).estado,
  'sin_configurar'
 );

 assert.equal(
  estadoBuzon({dirty:true}).estado,
  'pendiente'
 );
});

test('GK59: pérdida de internet no implica modo local',()=>{
 const c=centroInformacion({
  online:false,
  proj:proyecto({})
 });

 assert.equal(c.conectividad,'offline');
 assert.equal(c.modo,'conectado');
 assert.equal(c.almacenamientoLocalConfirmado,false);
 assert.equal(c.tareas,2);
});

test('GK59: modo local bloquea destinos remotos',()=>{
 const c=centroInformacion({
  modo:'local',
  online:true,
  proj:proyecto({provider:'drive'})
 });

 for(const d of c.destinos){
  if(d.tipo==='red')
   assert.equal(d.estado,'red_bloqueada');
 }

 assert.throws(
  ()=>centroInformacion({modo:'otro'}),
  /MODO_INVALIDO/
 );
});
