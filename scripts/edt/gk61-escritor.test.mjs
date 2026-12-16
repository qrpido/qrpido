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
    create:(k,v)=>{assert(!docs.has(k));docs.set(k,v)},
    update:(k,v)=>{assert(docs.has(k));docs.set(k,{...docs.get(k),...v})},
    set:(k,v)=>docs.set(k,v)
   }))
   q=job.catch(()=>{})
   return job
  }
 }
 let ms=1000
 const open=(projectId='P',uid='U')=>escritor61({
  clock:()=>ms,db,roots:{doc:x=>'/'+x},projectId,uid
 })
 return {e:open(),open,link,tick:n=>{ms+=n}}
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

caso('7B envio bloquea migracion y duplicado',async({e,open})=>{
 await e.legacy(async s=>{
  await s.envio('demo')
  await assert.rejects(open().legacy(()=>assert.fail()),/EN_CURSO/)
  await assert.rejects(open().cambiar(0,'pausa'),/EN_CURSO/)
  s.confirmado()
 })
 assert.equal(await e.cambiar(0,'pausa'),1)
})
caso('7B timeout bloquea',async({e})=>{
 await assert.rejects(e.legacy(async s=>{await s.envio('demo');throw Error('timeout')}),/timeout/)
 await assert.rejects(e.cambiar(0,'pausa'),/EN_CURSO/)
 await assert.rejects(e.legacy(()=>assert.fail()),/EN_CURSO/)
})
caso('7B sin recibo no migrar',async({e})=>{
 await e.legacy(async s=>{await s.envio('demo');s.respuesta()})
 await e.legacy(()=>{})
 await assert.rejects(e.cambiar(0,'pausa'),/VERIFICAR_ENTREGA/)
 await e.legacy(async s=>{await s.envio('demo');s.confirmado()})
 assert.equal(await e.cambiar(0,'pausa'),1)
})
caso('7B local y Drive excluyen Apps Script',async({e})=>{
 await e.cambiar(0,'pausa')
 await e.cambiar(1,'local')
 await assert.rejects(e.legacy(()=>assert.fail()),/ESCRITOR_INVALIDO/)
 await e.cambiar(2,'pausa')
 await e.cambiar(3,'drive61','A')
 await assert.rejects(e.legacy(()=>assert.fail()),/ESCRITOR_INVALIDO/)
})
caso('7B fallo previo libera',async({e})=>{
 await assert.rejects(e.legacy(()=>{throw Error('previo')}),/previo/)
 assert.equal(await e.cambiar(0,'pausa'),1)
})

caso('7C reserva abandonada y cierre tardio',async({e,open,tick})=>{
 let calls=0
 await assert.rejects(e.legacy(async first=>{
  tick(119999)
  await assert.rejects(open().legacy(()=>{}),/EN_CURSO/)
  tick(1)
  await open().legacy(async next=>{
   await assert.rejects(first.envio('viejo'),/RESERVA_INVALIDA/)
   await next.envio('nuevo')
   calls++
   next.confirmado()
  })
 }),/RESERVA_INVALIDA/)
 assert.equal(calls,1)
 await e.cambiar(0,'pausa')
})
async function corte(e){
 await assert.rejects(e.legacy(async s=>{
  await s.envio('payload-'+s.deliveryId)
  throw Error('timeout')
 }),/timeout/)
}
const recibo=x=>({...x,ok:true,written:true})
caso('7C tiempo solo nunca libera un envio',async({e,tick})=>{
 await corte(e)
 await assert.rejects(e.recuperar(recibo),/NO_RECUPERABLE/)
 tick(86400000)
 await assert.rejects(e.legacy(()=>{}),/EN_CURSO/)
 await assert.rejects(e.cambiar(0,'pausa'),/EN_CURSO/)
})
caso('7C rechaza recibos incompletos o ajenos',async({e,tick})=>{
 await corte(e)
 tick(120000)
 for(const patch of [{projectId:'otro'},{requestHash:'a'.repeat(64)},{written:false},{ok:false}]){
  await assert.rejects(e.recuperar(x=>({...recibo(x),...patch})),/VERIFICAR_ENTREGA/)
 }
 await assert.rejects(e.cambiar(0,'pausa'),/EN_CURSO/)
})
caso('7C recibo confirmado una vez',async({e,tick})=>{
 await corte(e)
 tick(120000)
 assert.equal(await e.recuperar(recibo),true)
 await assert.rejects(e.recuperar(recibo),/NO_RECUPERABLE/)
 await e.cambiar(0,'pausa')
})
caso('7C respuesta antigua no libera envio posterior',async({e,tick})=>{
 await corte(e)
 tick(120000)
 await assert.rejects(e.recuperar(async old=>{
  await e.recuperar(recibo)
  await corte(e)
  tick(120000)
  return recibo(old)
 }),/RESERVA_INVALIDA/)
 await assert.rejects(e.cambiar(0,'pausa'),/EN_CURSO/)
})
caso('7C error del lector conserva reserva',async({e,tick})=>{
 await corte(e)
 tick(120000)
 await assert.rejects(e.recuperar(()=>{throw Error('RED')}),/RED/)
 await assert.rejects(e.legacy(()=>{}),/EN_CURSO/)
})

// GK61-7D · Ejecuta el lector real y las funciones de la plantilla con servicios simulados.
import * as crypto61 from 'node:crypto'
import {readFileSync as read61} from 'node:fs'
import {runInNewContext as vm61} from 'node:vm'
function mockReceipt61(){
 const source=p=>read61(new URL('../../'+p,import.meta.url),'utf8')
 const gas=source('public/edt/v-edt-vivo-1/app.mjs').split('\n')
  .map(l=>l.trim().replace(/,$/,'')).filter(l=>l.startsWith('"')&&l.endsWith('"'))
  .map(l=>{try{return JSON.parse(l)}catch{return ''}}).join('\n')
 const part=s=>s.slice(s.indexOf('// GK61-7D'),s.indexOf('// FIN GK61-7D'))
 const key='demo-'.repeat(8)
 const props=new Map([['EDT_PUENTE_SECRET',key]])
 const sha=s=>crypto61.createHash('sha256').update(s).digest('hex')
 const ctx={
  sha256Hex_:sha,jsonOut_:x=>x,
  Utilities:{Charset:{UTF_8:'utf8'},computeHmacSha256Signature:(s,k)=>Array.from(crypto61.createHmac('sha256',k).update(s).digest())},
  PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k),setProperty:(k,v)=>props.set(k,v)})}
 }
 vm61(part(gas),ctx)
 const read=vm61(part(source('functions-edt/server/acciones-edt.mjs'))+'\nconsulta61',
  {createHmac:crypto61.createHmac,randomBytes61:crypto61.randomBytes,equal61:crypto61.timingSafeEqual,URL,Buffer,AbortSignal})
 const data={uid:'U',projectId:'P',deliveryId:'prueba',plan:{tickets:['PRIVADO']}}
 const raw=JSON.stringify(data)
 const keep=()=>ctx.keep61_(data,raw)
 const calls=[]
 const query=(args={},edit=x=>x)=>read({
  ...data,requestHash:sha(raw),hookSecret:key,hookUrl:'https://script.google.com/macros/s/demo/exec',
  fetchImpl:async(url,opts)=>{
   calls.push(opts.body)
   const e={parameter:Object.fromEntries(new URL(url).searchParams),postData:{contents:opts.body}}
   return Response.json(edit(ctx.query61_(e)))
  },...args})
 return {keep,query,props,calls,ctx}
}
const check61=(name,fn)=>test('GK61 7D '+name,()=>fn(mockReceipt61()))
check61('recibo sin transferir tareas',async({keep,query,calls,props})=>{
 keep()
 assert.equal((await query()).written,true)
 assert.equal(calls.length,1)
 assert.equal(calls[0].includes('PRIVADO'),false)
 assert.equal(JSON.stringify([...props]).includes('PRIVADO'),false)
})
check61('no inventar recibo',async({query})=>{
 await assert.rejects(query(),/RECIBO_NO_CONFIRMADO/)
})
check61('separacion de titular y tablero',async({keep,query})=>{
 keep()
 for(const x of [{uid:'B'},{projectId:'Q'},{hookSecret:'otra'.repeat(9)}])
  await assert.rejects(query(x),/RECIBO_NO_CONFIRMADO/)
})
check61('hash y firma alterados',async({keep,query})=>{
 keep()
 await assert.rejects(query({requestHash:'0'.repeat(64)}),/RECIBO_NO_CONFIRMADO/)
 await assert.rejects(query({},x=>({...x,proof:'0'.repeat(64)})),/RECIBO_NO_CONFIRMADO/)
})
check61('respuesta repetida',async({keep,query})=>{
 keep()
 let previous
 await query({},x=>previous=x)
 await assert.rejects(query({},()=>previous),/RECIBO_NO_CONFIRMADO/)
})
check61('destino no permitido',async({query,calls})=>{
 await assert.rejects(query({hookUrl:'https://example.org/macros/s/demo/exec'}))
 assert.equal(calls.length,0)
})
check61('sin entrega no almacena',async({ctx,props})=>{
 ctx.keep61_({uid:'U',projectId:'P'},'anterior')
 assert.equal(props.size,1)
})
check61('reserva recuperada con respuesta firmada',async({keep,query})=>{
 const {e,tick}=sim()
 const raw=JSON.stringify({uid:'U',projectId:'P',deliveryId:'prueba',plan:{tickets:['PRIVADO']}})
 await assert.rejects(e.legacy(async signal=>{await signal.envio(raw);throw Error('timeout')}),/timeout/)
 tick(120000)
 await assert.rejects(e.recuperar(p=>query(p)),/RECIBO_NO_CONFIRMADO/)
 keep()
 assert.equal(await e.recuperar(p=>query(p)),true)
 assert.equal(await e.cambiar(0,'pausa'),1)
})
