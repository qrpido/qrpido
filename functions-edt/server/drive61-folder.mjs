import {createHash} from 'node:crypto'

const hash=s=>createHash('sha256')
 .update(s).digest('hex')

const api='https://www.googleapis.com/drive/v3/files'
const mime='application/vnd.google-apps.folder'

const id=x=>typeof x==='string'&&
 /^[A-Za-z0-9_-]{1,200}$/.test(x)

function check(x,e){
 if(!x)throw Error(e)
}

// GK61 C5 · Uso exclusivo del servidor.
export async function carpeta61({
 db,roots,uid,projectId,session,
 http=fetch,enabled=false
}){
 const account=session?.record?.account
 const access=session?.access

 check(enabled===true,'NO_HABILITADO')

 check(
  id(uid)&&id(projectId)&&id(account)&&
  typeof access==='string'&&access.trim(),
  'DATOS_INVALIDOS'
 )

 const key=hash(
  JSON.stringify([uid,account,projectId])
 )

 const user=db.collection('edt_drive61_private')
  .doc(hash(uid))

 const ref=user.collection('folders').doc(key)
 const root=roots.doc(projectId)

 async function reserva(candidate,verified=false){
  return db.runTransaction(async tx=>{
   const u=(await tx.get(user)).data()
   const p=(await tx.get(root)).data()

   check(
    u?.state==='active'&&
    u.account===account&&
    u.box&&u.box===session.record.box,
    'VINCULO_CAMBIO'
   )

   check(p?.ownerUid===uid,'SIN_ACCESO')

   const policy=user.collection('policies').doc('writer-'+hash(projectId))
   const m=(await tx.get(policy)).data()
   check(m?.writer==='drive61'&&m.account===account&&
    Number.isSafeInteger(m.rev)&&m.rev>=0&&m.busy===null&&
    !m.uncertain&&(!m.folderPending||id(m.folderPending)),
    'ESCRITOR_NO_EXCLUSIVO')

   const snap=await tx.get(ref)

   if(snap.exists){
    const f=snap.data()

    check(
     id(f.folderId)&&f.key===key,
     'RESERVA_INVALIDA'
    )

    check(!m.folderPending||m.folderPending===f.folderId,'RESERVA_CAMBIO')
    if(verified){
     if(m.folderPending)tx.update(policy,{folderPending:null})
     check(
      candidate===f.folderId,
      'RESERVA_CAMBIO'
     )

     tx.update(ref,{
      verifiedAt:Date.now()
     })
    }

    if(!verified&&candidate===f.folderId)
     tx.update(policy,{folderPending:f.folderId})
    return f.folderId
   }

   check(!verified&&!m.folderPending,'RESERVA_CAMBIO')

   if(!candidate)return null

   tx.create(ref,{
    key,
    folderId:candidate
   })

   return candidate
  })
 }

 async function call(path,body){
  try{
   return await http(api+path,{
    method:body?'POST':'GET',
    headers:{
     Authorization:'Bearer '+access,
     'Content-Type':'application/json'
    },
    body:body?JSON.stringify(body):undefined,
    redirect:'error',
    signal:AbortSignal.timeout(4500)
   })
  }catch{
   throw Error('RED_DRIVE')
  }
 }

 let folderId=await reserva()

 if(!folderId){
  const r=await call(
   '/generateIds?count=1&space=drive'
  )

  const x=await r.json().catch(()=>null)

  check(
   r.ok&&id(x?.ids?.[0]),
   'SIN_ID_DRIVE'
  )

  folderId=await reserva(x.ids[0])
 }

 const path='/'+folderId+
  '?fields=id,mimeType,trashed,appProperties,'+
  'ownedByMe,shared,capabilities(canAddChildren)'

 let r=await call(path)

 if(r.status===404){
  check(
   await reserva(folderId)===folderId,
   'RESERVA_CAMBIO'
  )

  const result=await call('',{
   id:folderId,
   name:'EDT · '+projectId,
   mimeType:mime,
   appProperties:{edt61:key}
  })

  check(
   result.ok||result.status===409,
   'CREACION_RECHAZADA'
  )

  r=await call(path)
 }

 const f=await r.json().catch(()=>null)

 check(
  r.ok&&
  f?.id===folderId&&
  f.mimeType===mime&&
  f.trashed===false&&
  f.ownedByMe===true&&
  f.shared===false&&
  f.capabilities?.canAddChildren===true&&
  f.appProperties?.edt61===key,
  'CARPETA_NO_VERIFICADA'
 )

 await reserva(folderId,true)

 return {
  ok:true,
  folderId,
  projectId
 }
}
