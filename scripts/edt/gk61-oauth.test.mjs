import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {oauth61} from '../../functions-edt/server/drive61-oauth.mjs'

function sim(){
 const f={id:'uno',calls:0}
 const origin='https://www.geokatu.com'

 async function http(url,o){
  f.calls++

  assert.equal(o.redirect,'error')

  if(url.endsWith('/revoke'))
   return new Response(null,{
    status:f.fail?503:200
   })

  if(url.includes('/about?'))
   return Response.json({
    user:{permissionId:f.id}
   })

  const first=o.body.get('grant_type')===
   'authorization_code'

  if(first)
   assert.equal(o.body.get('redirect_uri'),origin)
  else
   f.last=o.body.get('refresh_token')

  if(f.revoked)
   return Response.json({
    error:'invalid_grant'
   },{status:400})

  return Response.json({
   scope:f.scope||
    'https://www.googleapis.com/auth/drive.file',
   access_token:'temporal',
   refresh_token:first&&!f.missing
    ?'privado':f.next
  })
 }

 return {
  f,
  ...oauth61({
   origin,http,
   clientId:'demo',
   secret:'demo',
   master:randomBytes(32).toString('hex')
  })
 }
}

const caso=(name,fn)=>
 test('GK61 C3 '+name,()=>fn(sim()))

caso('conexión y renovación',async s=>{
 const r=await s.conectar('A','codigo')

 assert.deepEqual(
  Object.keys(r).sort(),['account','box']
 )

 assert.ok(!JSON.stringify(r).includes('privado'))

 const n=await s.renovar('A',r)

 assert.equal(n.access,'temporal')
 assert.equal(n.record.box,r.box)
 assert.equal(s.f.last,'privado')
})

caso('aislamiento sin red',async s=>{
 const r=await s.conectar('A','codigo')
 const n=s.f.calls

 await assert.rejects(
  s.renovar('B',r),/BOVEDA_INVALIDA/
 )

 await assert.rejects(
  s.revocar('B',r),/BOVEDA_INVALIDA/
 )

 assert.equal(s.f.calls,n)
})

caso('rotación',async s=>{
 const r=await s.conectar('A','codigo')
 s.f.next='nuevo'

 const n=await s.renovar('A',r)
 s.f.next=undefined

 await s.renovar('A',n.record)

 assert.equal(s.f.last,'nuevo')
})

caso('cuenta diferente',async s=>{
 const r=await s.conectar('A','codigo')
 s.f.id='dos'

 await assert.rejects(
  s.renovar('A',r),/CUENTA_CAMBIO/
 )
})

caso('permiso excesivo',async s=>{
 s.f.scope='https://www.googleapis.com/auth/drive'

 await assert.rejects(
  s.conectar('A','codigo'),/PERMISO_INVALIDO/
 )
})

caso('sin autorización duradera',async s=>{
 s.f.missing=true

 await assert.rejects(
  s.conectar('A','codigo'),
  /FALTA_CONSENTIMIENTO/
 )
})

caso('permiso retirado',async s=>{
 const r=await s.conectar('A','codigo')
 s.f.revoked=true

 await assert.rejects(
  s.renovar('A',r),/REAUTORIZAR/
 )
})

caso('revocación confirmada',async s=>{
 const r=await s.conectar('A','codigo')
 s.f.fail=true

 await assert.rejects(
  s.revocar('A',r),/PENDIENTE/
 )

 s.f.fail=false

 assert.equal((await s.revocar('A',r)).revoked,true)
})
