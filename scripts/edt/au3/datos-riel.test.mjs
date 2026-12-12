import assert from 'node:assert/strict';
import test from 'node:test';
import {makeCuentaSync} from '../../../functions-edt/server/cuenta-sync.mjs';
import {digest} from '../../../functions-edt/server/validate.mjs';
const projectId='alta-'+'f'.repeat(48), owner='cuenta-a', third='cuenta-b';
const r='c'.repeat(64), otroRecibo='f'.repeat(64);
const t1={id:'alterado',title:'Revisar',state:'revision',proof:'Prueba A',notes:'Nota A',assigned:{uid:'privado-agente',generation:'secreto'},execRev:2,rev:4,files:[{title:'Archivo A',url:'dato-privado-que-no-se-proyecta'}]};
const t2={title:'Tarea B',state:'pendiente',assigned:{uid:'privado-agente'},execRev:1,rev:3};
const s=(data,id)=>({exists:data!==undefined,id,data:()=>data});
function fixture(){
 const base='edt_espacios/'+projectId;
 const rows=new Map([[base,s({ownerUid:owner,schema:1,name:'AU3',goal:'Prueba'})]]);
 for(const u of [owner,third])rows.set('edt_portal_perfiles/'+digest('cuenta-sync-v1:'+u)+'/identidad/edt',s({uid:u,producto:'edt',schema:1}));
 const docs={
  [base+'/tickets']:[s(t1,'T1'),s(t2,'T2')],
  [base+'/eventos']:[s({event:'entregar',ticket:'T1',at:'2026-12-12T17:00:00Z',actorUid:'privado-agente',detail:{receiptId:r,execRev:2,proof:'No duplicar',planHash:'privado-plan'}},r),
   s({event:'entregar',ticket:'T2',at:'2026-12-12T16:00:00Z',actorUid:'privado-agente',detail:{receiptId:otroRecibo,execRev:1}},otroRecibo),
   s({event:'entregar',ticket:'T999',actorUid:'no-exponer',detail:{receiptId:'a'.repeat(64)}},'a'.repeat(64)),
   s({event:'anterior',actorUid:owner},'legacy-global')]};
 const ref=path=>({path,doc:id=>ref(path+'/'+id),collection:id=>ref(path+'/'+id),limit:()=>ref(path),orderBy:()=>ref(path),where:()=>ref(path)});
 const db={collection:ref,runTransaction:fn=>fn({get:async x=>rows.get(x.path)??(docs[x.path]?{docs:docs[x.path]}:s(undefined))})};
 const handler=makeCuentaSync({db,verifyToken:async uid=>({uid,aud:'geo-katu',email_verified:true}),enabled:true,entradaEdt:{projectId:'geo-katu',appId:'app-edt',verifyAppCheck:async token=>({appId:token==='ok'?'app-edt':'otra'})}});
 return async (uid=owner,attest='ok')=>{const req={method:'POST',headers:{authorization:'Bearer '+uid,'content-type':'application/json','x-firebase-appcheck':attest},rawBody:Buffer.from(JSON.stringify({action:'abrirProyectoEdt',projectId}))};
 const res={setHeader(){},status(s){this.code=s;return this},json(b){this.body=b;return this}};await handler(req,res);return res;};
}
test('propietario autenticado reabre la misma evidencia y recibo persistido, sin campos privados',async()=>{
 const abrir=fixture();const a=await abrir(),b=await abrir();assert.equal(a.code,200);assert.deepEqual(a.body,b.body);
 assert.equal(a.body.tickets[0].id,'T1');assert.equal(a.body.tickets[0].deliveryState,'recibida');assert.equal(a.body.tickets[0].proof,'Prueba A');assert.match(a.body.tickets[0].receipts[0].title,new RegExp(r));
 assert.equal(a.body.tickets[1].deliveryState,'pendiente_de_entrega');
 assert.deepEqual(a.body.tickets[0].files,['Archivo A']);
 const json=JSON.stringify(a.body);
 for(const key of ['privado-agente','privado-plan','secreto','No duplicar','dato-privado-que-no-se-proyecta','T999'])assert(!json.includes(key),key);
});
test('cuenta ajena y App Check incorrecto no reciben proyecto ni evidencias',async()=>{
 const abrir=fixture(); for(const resp of [await abrir(third),await abrir(owner,'otro')]){
  assert.equal(resp.code,403);assert(!Object.hasOwn(resp.body,'tickets'));assert(!Object.hasOwn(resp.body,'events'));
 }
});
