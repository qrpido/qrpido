import test from 'node:test'
import assert from 'node:assert/strict'
import {carpeta61} from '../../functions-edt/server/drive61-folder.mjs'

function sim(){
 const docs=new Map()
 const files=new Map()

 const f={n:0,posts:0,seq:0}

 const u={
  account:'driveA',
  box:'boxA',
  state:'active'
 }

 const p={
  ownerUid:'A',
  mailbox:{
   mode:'conectado',
   writer:'drive61',
   legacyDisabled:true
  }
 }

 let queue=Promise.resolve()

 const db={
  collection:()=>({
   doc:k=>({
    collection:name=>({
     doc:x=>name==='policies'?p.mailbox:k+x
    })
   })
  }),

  runTransaction(fn){
   const job=queue.then(()=>fn({
    get:k=>{
     const v=k===p?p:
      k===p.mailbox?p.mailbox:
      typeof k==='object'?u:docs.get(k)

     return {
      exists:!!v,
      data:()=>v
     }
    },

    create:(k,v)=>{
     assert.ok(!docs.has(k))
     docs.set(k,v)
    },

    update:(k,v)=>Object.assign(docs.get(k),v)
   }))

   queue=job.catch(()=>{})
   return job
  }
 }

 async function http(url,o){
  f.n++

  const k=new URL(url).pathname.split('/').pop()

  if(k==='generateIds')
   return Response.json({
    ids:['f'+(++f.seq)]
   })

  if(o.method==='POST'){
   f.posts++

   const x=JSON.parse(o.body)

   if(files.has(x.id))
    return new Response(null,{status:409})

   files.set(x.id,{
    ...x,
    ownedByMe:true,
    shared:false,
    trashed:false,
    capabilities:{canAddChildren:true}
   })

   if(f.lost)throw Error('timeout')

   return new Response(null,{
    status:f.conflict?409:200
   })
  }

  return files.has(k)
   ?Response.json(files.get(k))
   :new Response(null,{status:404})
 }

 const run=(opts={})=>carpeta61({
  db,
  roots:{doc:()=>p},
  uid:'A',
  projectId:'P1',
  enabled:true,
  http,
  session:{
   record:{account:'driveA',box:'boxA'},
   access:'demo'
  },
  ...opts
 })

 return {run,p,u,f,files}
}

const caso=(name,fn)=>
 test('GK61 C5 '+name,()=>fn(sim()))

caso('dos tableros',async({run,files})=>{
 const a=await run()
 const b=await run({projectId:'P2'})

 assert.notEqual(a.folderId,b.folderId)
 assert.equal(files.size,2)
})

caso('reintento tras respuesta perdida',
 async({run,f,files})=>{
  f.lost=true

  await assert.rejects(run(),/RED_DRIVE/)

  f.lost=false
  await run()

  assert.equal(files.size,1)
  assert.equal(f.posts,1)
 }
)

caso('dos solicitudes simultáneas',
 async({run,files})=>{
  const [a,b]=await Promise.all([
   run(),run()
  ])

  assert.equal(a.folderId,b.folderId)
  assert.equal(files.size,1)
 }
)

caso('409 exige lectura',async({run,f,files})=>{
 f.conflict=true

 const a=await run()

 files.get(a.folderId).appProperties={}

 await assert.rejects(
  run(),/NO_VERIFICADA/
 )
})

caso('cuenta y propietario',async({run,f,u})=>{
 await assert.rejects(
  run({uid:'B'}),/SIN_ACCESO/
 )

 u.state='revoking'

 await assert.rejects(
  run(),/VINCULO_CAMBIO/
 )

 assert.equal(f.n,0)
})

caso('sin red en local o con Apps Script',
 async({run,p,f})=>{
  await assert.rejects(
   run({enabled:false}),/NO_HABILITADO/
  )

  p.mailbox.mode='local'

  await assert.rejects(
   run(),/EXCLUSIVO/
  )

  p.mailbox.mode='conectado'
  p.mailbox.legacyDisabled=false

  await assert.rejects(
   run(),/EXCLUSIVO/
  )

  assert.equal(f.n,0)
 }
)

caso('carpeta compartida o eliminada',
 async({run,files,f})=>{
  const a=await run()
  const x=files.get(a.folderId)

  x.shared=true

  await assert.rejects(
   run(),/NO_VERIFICADA/
  )

  x.shared=false
  x.trashed=true

  await assert.rejects(
   run(),/NO_VERIFICADA/
  )

  assert.equal(f.posts,1)
 }
)
