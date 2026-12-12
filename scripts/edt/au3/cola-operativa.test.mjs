import test from 'node:test';
import assert from 'node:assert/strict';
import {proyectarCola,reclamarSiguiente} from '../../../functions-edt/server/cola-operativa.mjs';
const ticket=(id,state,deps=[])=>({id,state,deps});
const accion=(ticketId,fase='ejecutar',extra={})=>({ticketId,fase,autorizada:true,estado:'lista',...extra});
test('101 aprobado y 102 bloqueado no frenan 103/104; 107 sí protege publicación y verificación real',()=>{
 const tickets=[ticket('101','aprobado'),ticket('102','bloqueado'),ticket('103','pendiente',['101']),ticket('104','pendiente',['101']),ticket('107','bloqueado'),ticket('108','pendiente',['107']),ticket('109','pendiente',['108']),ticket('204','pendiente',['109']),ticket('304','pendiente',['109']),ticket('DUO-01','pendiente')];
 const acciones=[...['102','103','104'].map(x=>accion(x)),accion('108','publicar',{aislada:true}),accion('109','verificar'),accion('204','preparar',{aislada:true}),accion('304','verificar',{aislada:true}),accion('DUO-01','ejecutar',{frente:'DUO'})];
 const r=proyectarCola({tickets,acciones,actorId:'a',ahora:1,pausados:['DUO']});assert.deepEqual(r.lista.map(x=>x.ticketId),['103','104','204','304']);
 assert.equal(r.pendientes.find(x=>x.ticketId==='108').motivo,'DEPENDENCIA_PENDIENTE');
 assert.equal(r.pendientes.find(x=>x.ticketId==='109').motivo,'DEPENDENCIA_PENDIENTE');
});
test('salta reserva ajena por recurso y espera de aprobación; no confunde revisión con aprobación',()=>{
 const tickets=[ticket('a','pendiente'),ticket('b','pendiente'),ticket('c','revision'),ticket('d','pendiente',['c']),ticket('ok','pendiente')];
 const acciones=[accion('a','ejecutar',{recursos:['mismo']}),accion('b','ejecutar',{estado:'espera_aprobacion'}),accion('c'),accion('d'),accion('ok')];
 const r=proyectarCola({tickets,acciones,actorId:'yo',ahora:10,reservas:[{ticketId:'otro',actorId:'otra',recursos:['mismo'],hasta:11}]});
 assert.deepEqual(r.lista.map(x=>x.ticketId),['ok']);
});
test('dos ejecutores compiten por el mismo ticket; el segundo pasa al siguiente con recibo confirmado',async()=>{
 const res=new Set(), lista=[accion('204','preparar',{aislada:true}),accion('103'),accion('104')];
 const reclamar=async a=>{ if(res.has(a.ticketId))return {error:'RESERVA_OCUPADA'};res.add(a.ticketId);return {status:'aplicada',op:'reclamar',receiptId:'r-'+a.ticketId,ticket:{id:a.ticketId,state:'activo'}}; };
 const [x,y]=await Promise.all([reclamarSiguiente({lista},reclamar),reclamarSiguiente({lista},reclamar)]);
 assert.deepEqual([x.accion.ticketId,y.accion.ticketId],['103','104']);
 assert.equal(y.descartadas.at(0).error,'RESERVA_OCUPADA');assert.equal(res.size,2);
});
test('acuse incierto no reintenta ni inventa éxito',async()=>{
 let calls=0;const r=await reclamarSiguiente({lista:[accion('103'),accion('104')]},async()=>{calls++;return {status:'aplicada',ticket:{id:'103',state:'activo'}}});
 assert.equal(calls,1);assert.equal(r.accion,null);assert.equal(r.incierta.ticketId,'103');
});
