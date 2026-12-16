import test from 'node:test';
import assert from 'node:assert/strict';

import {
 prepararOperacion as preparar,
 verificarEscritura as verificar
} from '../../public/edt/v-edt-vivo-1/almacenamiento.mjs';

const c={
 accountId:'local_A',
 projectId:'p1',
 mode:'local'
};

const d={
 ...c,
 provider:'sqlite',
 tipo:'dispositivo',
 bindingId:'b1',
 enabled:true,
 rev:'v1',
 capacidades:['leer','crear','actualizar']
};

const o={
 accion:'actualizar',
 operationId:'op1',
 expectedRev:'v1'
};

const p=(dest={},op={},ctx={})=>
 preparar({...c,...ctx},{...d,...dest},{...o,...op});

test('GK58: operación local sin secretos',()=>{
 const s=p({secret:'privado'});
 assert.ok(Object.isFrozen(s));
 assert.ok(!('secret' in s));
 assert.equal(p({},{accion:'leer'}).expectedRev,null);
});

test('GK58: aislamiento offline',()=>{
 for(const provider of [
  'drive','webdav','onedrive','dropbox'
 ]){
  const red={provider,tipo:'red'};

  assert.throws(()=>p(red),/RED_PROHIBIDA/);

  assert.equal(
   p(red,{},{mode:'conectado'}).provider,
   provider
  );
 }

 assert.throws(
  ()=>p({},{},{mode:undefined}),
  /MODO_INVALIDO/
 );
});

test('GK58: separación de cuentas y proyectos',()=>{
 assert.throws(()=>p({accountId:'B'}),/CUENTA_INVALIDA/);
 assert.throws(()=>p({projectId:'p2'}),/PROYECTO_INVALIDO/);
 assert.throws(()=>p({enabled:false}),/DESCONECTADO/);
 assert.throws(
  ()=>p({capacidades:['leer']}),
  /OPERACION_NO_ADMITIDA/
 );
});

test('GK58: protección contra sobrescritura',()=>{
 for(const expectedRev of ['v0',undefined,null]){
  assert.throws(()=>p({},{expectedRev}),/CONFLICTO/);
 }

 const create={accion:'crear',expectedRev:null};

 assert.throws(()=>p({},create),/CONFLICTO/);
 assert.equal(p({rev:null},create).accion,'crear');
});

test('GK58: recibos universales de escritura',()=>{
 const s=p();
 const r={...s,written:true,rev:'v2'};

 assert.equal(verificar(s,r).rev,'v2');

 for(const k of [
  'accountId','projectId','provider',
  'bindingId','operationId'
 ]){
  assert.throws(
   ()=>verificar(s,{...r,[k]:'otro'}),
   /RECIBO_AJENO/
  );
 }

 assert.throws(
  ()=>verificar(s,{...r,written:false}),
  /SIN_CONFIRMACION/
 );

 assert.throws(
  ()=>verificar(s,{...r,rev:''}),
  /REVISION_INVALIDA/
 );
});


import {
 catalogoEDT as lista
} from '../../public/edt/v-edt-vivo-1/almacenamiento.mjs';

test('GK58-C2 catálogo único e inmutable',()=>{
 assert.equal(
  new Set(lista.map(x=>x.provider)).size,
  lista.length
 );
 assert.ok(
  Object.isFrozen(lista)&&
  lista.every(Object.isFrozen)
 );
});

test('GK58-C2 red disfrazada de dispositivo',()=>{
 for(const provider of [
  'drive','webdav','firestore','nas','s3'
 ]){
  assert.throws(
   ()=>p({provider,tipo:'dispositivo'}),
   /TIPO_INCOMPATIBLE/
  );
 }
});

test('GK58-C2 proveedor desconocido',()=>{
 for(const provider of [
  'otro','__proto__','constructor'
 ]){
  assert.throws(
   ()=>p({provider}),
   /PROVEEDOR_DESCONOCIDO/
  );
 }
});

test('GK58-C2 todos los destinos en modo local',()=>{
 for(const {provider,tipo} of lista){
  const request=()=>p({provider,tipo});

  if(tipo==='red'){
   assert.throws(request,/RED_PROHIBIDA/);
  }else{
   assert.equal(request().provider,provider);
  }
 }
});
