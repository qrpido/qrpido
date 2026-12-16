import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {cuenta61} from '../../functions-edt/server/drive61-cuenta.mjs'

function sim(){
 const m=new Map()
 const origin='https://www.geokatu.com'

 const env={
  EDT_DRIVE61_ON:'true',
  EDT_DRIVE61_ORIGIN:origin,
  EDT_DRIVE61_MASTER:randomBytes(32).toString('hex'),
  EDT_DRIVE61_CLIENT_ID:'demo',
  EDT_DRIVE61_CLIENT_SECRET:'demo'
 }

 const db={
  collection:()=>({doc:id=>id}),
  runTransaction:fn=>fn({
   get:k=>({
    exists:m.has(k),
    data:()=>m.get(k)
   }),
   set:(k,v)=>m.set(k,v),
   delete:k=>m.delete(k)
  })
 }

 const f={n:0}

 async function http(url){
  f.n++

  if(url.endsWith('/revoke'))
   return new Response(null,{
    status:f.fail?503:200
   })

  if(url.includes('/about?'))
   return Response.json({
    user:{permissionId:'uno'}
   })

  return Response.json({
   access_token:'temporal',
   refresh_token:'privado',
   scope:'https://www.googleapis.com/auth/drive.file'
  })
 }

 const run=(op,uid='A',extra={})=>cuenta61({
  db,uid,env,origin,http,
  input:{
   action:'drive61',op,
   ...(op==='conectar'?{code:'demo'}:{})
  },
  ...extra
 })

 return {run,m,f}
}

test('GK61 C4 cerrado por defecto',async()=>{
 const {run,f}=sim()

 assert.equal(
  (await run('conectar','A',{env:{}})).ok,
  false
 )

 assert.equal(
  (await run('conectar','A',{origin:'otro'})).ok,
  false
 )

 assert.equal(f.n,0)
})

test('GK61 C4 rechaza identidad del cliente',async()=>{
 const {run}=sim()

 const input={
  action:'drive61',op:'estado',uid:'B'
 }

 assert.equal(
  (await run('estado','A',{input})).ok,
  false
 )
})

test('GK61 C4 separación y respuesta pública',async()=>{
 const {run,m}=sim()

 assert.deepEqual(await run('conectar'),{
  ok:true,state:'active',connected:true
 })

 assert.equal(
  (await run('estado','B')).connected,false
 )

 assert.equal(
  (await run('estado')).connected,true
 )

 assert.ok(!JSON.stringify([...m]).includes('privado'))
})

test('GK61 C4 evita reemplazo',async()=>{
 const {run,f}=sim()

 await run('conectar')
 const n=f.n

 assert.equal(
  (await run('conectar')).error,
  'VINCULO_EXISTENTE'
 )

 assert.equal(f.n,n)
})

test('GK61 C4 revocación pendiente y reintento',async()=>{
 const {run,f,m}=sim()

 await run('conectar')
 f.fail=true

 assert.equal(
  (await run('revocar')).error,
  'REVOCACION_PENDIENTE'
 )

 assert.equal(
  (await run('estado')).connected,false
 )

 f.fail=false

 assert.equal((await run('revocar')).state,'off')
 assert.equal(m.size,0)
})
