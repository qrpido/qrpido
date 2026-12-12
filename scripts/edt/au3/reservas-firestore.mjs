import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {makeEjecucion} from '../../../functions-edt/server/ejecucion-ticket.mjs';
import {digest} from '../../../functions-edt/server/validate.mjs';
import {reclamarSiguiente} from '../../../functions-edt/server/cola-operativa.mjs';
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,'127.0.0.1:19085');
const dep=createRequire(resolve(process.env.EDT_AU3_TEST_DEPS||'functions-edt/package.json'));
const {initializeApp,deleteApp}=dep('firebase-admin/app'),{getFirestore,Timestamp}=dep('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-edt-datos'}), db=getFirestore(app);
try{
 const space='p-'+randomUUID(), root=db.collection('edt_espacios').doc(space);
 const gt={alfa:'a'.repeat(64),beta:'b'.repeat(64)};
 await root.set({schema:1,ownerUid:'dueño'});
 for(const [uid,g] of Object.entries(gt)){
  await db.collection('edt_vinculos_privados').doc(g).set({id:g,scope:'ejecutor',state:'aprobada',requesterUid:uid,projectId:space,ownerUid:'dueño'});
  await db.collection('edt_vinculos_usuarios').doc(digest(uid)).collection('permisos').doc(space).set({state:'aprobada',scope:'ejecutor',invitationId:g});
 }
 const rows=[['A','alfa',['mismo']],['B','beta',['mismo']],['C','alfa',['otro-a']],['D','beta',['otro-b']]];
 for(const [id,uid,resources] of rows)await root.collection('tickets').doc(id).set({id,title:id,goal:'Meta',criteria:['Criterio'],deps:[],state:'pendiente',rev:0,resources,assigned:{uid,generation:gt[uid],mode:'manual-sin-gasto',orderId:randomUUID()}});
 let api=makeEjecucion({db,verifyToken:async uid=>({uid}),toTimestamp:Timestamp.fromMillis,manualOnly:true,recibosCanonicos:true});
 const base=(uid,ticketId,op='reclamar')=>({op,spaceId:space,ticketId,generation:gt[uid],requestId:randomUUID()});
 async function run(uid,p){const r={set(){return this},status(c){this.statusCode=c;return this},json(b){this.body=b;return this}};await api({method:'POST',headers:{authorization:'Bearer '+uid,'content-type':'application/json'},rawBody:Buffer.from(JSON.stringify(p))},r);return r.body;}
 const plans={alfa:['A','C'],beta:['B','D']};
 const [x,y]=await Promise.all(Object.entries(plans).map(([uid,t])=>reclamarSiguiente({lista:t.map(ticketId=>({ticketId,fase:'ejecutar'}))},a=>run(uid,base(uid,a.ticketId)))));
 assert(x.recibo&&y.recibo);
 assert.equal([x.accion.ticketId,y.accion.ticketId].filter(k=>['A','B'].includes(k)).length,1);
 const [who,win,other,blocked]=x.accion.ticketId==='A'?['alfa',x,'beta','B']:['beta',y,'alfa','A'];
 assert.equal((who==='alfa'?y:x).descartadas[0].error,'RECURSO_OCUPADO');
 assert.equal((await run('intruso',{...base(who,win.accion.ticketId)})).error,'NO_DISPONIBLE');
 const p={...base(who,win.accion.ticketId,'entregar'),execRev:win.recibo.execRev,notes:'Nota',proof:'Prueba de entrega'};
 const query=base(who,win.accion.ticketId,'consultarEntrega');
 assert.equal((await run(who,query)).status,'sin_recibo');
 const sent=await run(who,p); // Se simula que el navegador nunca recibió esta respuesta.
 api=makeEjecucion({db,verifyToken:async uid=>({uid}),toTimestamp:Timestamp.fromMillis,manualOnly:true,recibosCanonicos:true});
 const recovered=await run(who,base(who,win.accion.ticketId,'consultarEntrega'));
 assert.equal(recovered.status,'confirmada');assert.equal(recovered.receiptId,sent.receiptId);
 assert(!('proof' in recovered));assert.equal((await run('intruso',query)).error,'NO_DISPONIBLE');
 const retry=await run(who,p);assert.equal(sent.state,'revision');assert.equal(retry.status,'reabierta');assert.equal(retry.receiptId,sent.receiptId);
 const ev=await root.collection('eventos').doc(sent.receiptId).get();assert.equal(ev.data().detail.receiptId,sent.receiptId);
 const count=await root.collection('eventos').where('ticket','==',win.accion.ticketId).get();
 assert.equal(count.docs.filter(d=>d.data().event==='entregar').length,1);
 const turn=await run(other,base(other,blocked));assert.equal(turn.state,'activo');
 const again=await run(other,{...base(other,blocked,'liberar'),execRev:turn.execRev});assert.equal(again.state,'pendiente');
 await db.collection('edt_vinculos_usuarios').doc(digest(other)).collection('permisos').doc(space).update({state:'revocada'});
 assert.equal((await run(other,base(other,blocked))).error,'NO_DISPONIBLE');
 await db.collection('edt_vinculos_usuarios').doc(digest(who)).collection('permisos').doc(space).update({state:'revocada'});
 assert.equal((await run(who,query)).error,'NO_DISPONIBLE');
 console.log('Tras recrear el cliente: acuse existente recuperado sin reenviar, lecturas ajenas y revocadas denegadas. Firestore emulado: reserva en dos tickets distintos, choque por recurso con salto, intruso/revocado denegados, recibo estable y liberación. Sin sesiones reales.');
}finally{await db.terminate();await deleteApp(app);}
