import test from 'node:test'
import assert from 'node:assert/strict'
import {escritor61} from '../../functions-edt/server/drive61-escritor.mjs'

function sim(){
 const docs=new Map()
 const link={account:'A',state:'active',box:'demo'}
 let q=Promise.resolve()
 const db={
  collection:()=>({doc:k=>({collection:()=>({doc:x=>k+x})})}),
  runTransaction(fn){
   const job=q.then(()=>fn({
    get:k=>{
     const v=typeof k==='object'?link:
      k.startsWith('/')?{ownerUid:'U'}:docs.get(k)
     return {exists:!!v,data:()=>v}
    },
    set:(k,v)=>docs.set(k,v)
   }))
   q=job.catch(()=>{})
   return job
  }
 }
 const open=(projectId='P',uid='U')=>escritor61({
  db,roots:{doc:x=>'/'+x},projectId,uid
 })
 return {e:open(),open,link}
}
const caso=(n,f)=>test('GK61 7A '+n,()=>f(sim()))
caso('dos solicitudes',async({e,open})=>{
 const r=await Promise.allSettled([e,open()].map(x=>x.reservar(0,'legacy')))
 assert.equal(r.filter(x=>x.status==='fulfilled').length,1)
 assert.equal(r[1].reason.message,'EN_CURSO')
})
caso('incierto mantiene bloqueo',async({e})=>{
 const tag=await e.reservar(0,'legacy')
 await assert.rejects(e.finalizar(tag,'timeout'),/VERIFICAR/)
 await assert.rejects(e.cambiar(0,'pausa'),/EN_CURSO/)
 await e.finalizar(tag,'confirmado')
 assert.equal(await e.cambiar(0,'pausa'),1)
})
caso('recibo atrasado',async({e})=>{
 const tag=await e.reservar(0,'legacy')
 await e.finalizar(tag,'sin_envio')
 await e.reservar(0,'legacy')
 await assert.rejects(e.finalizar(tag,'confirmado'),/RESERVA/)
})
caso('aislamiento',async({e,open})=>{
 await e.reservar(0,'legacy')
 await open('P2').reservar(0,'legacy')
 await assert.rejects(open('P','B').reservar(0,'legacy'),/SIN_ACCESO/)
})
caso('migracion',async({e,link})=>{
 await assert.rejects(e.cambiar(0,'drive61','A'),/PAUSA/)
 await e.cambiar(0,'pausa')
 await assert.rejects(e.cambiar(1,'drive61','B'),/VINCULO/)
 await e.cambiar(1,'drive61','A')
 await assert.rejects(e.reservar(0,'legacy'),/REVISION/)
 await assert.rejects(e.reservar(2,'legacy'),/ESCRITOR/)
 const tag=await e.reservar(2,'drive61','A')
 await e.finalizar(tag,'confirmado')
 link.state='revoking'
 await assert.rejects(e.reservar(2,'drive61','A'),/VINCULO/)
})
caso('modo local',async({e})=>{
 await e.cambiar(0,'pausa')
 await e.cambiar(1,'local')
 for(const w of ['legacy','drive61','local'])
  await assert.rejects(e.reservar(2,w),/ESCRITOR/)
})
