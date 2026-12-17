import {oauth61} from './drive61-oauth.mjs'
import {randomUUID,createHash} from 'node:crypto'

export async function cuenta61({
 db,uid,input,env,origin,clientPlatform='web',http
}){
 const fail=error=>({ok:false,error})

 if(env?.EDT_DRIVE61_ON!=='true')
  return fail('NO_HABILITADO')

 const isAndroid=clientPlatform==='android'
 if(isAndroid){
  if(env?.EDT_DRIVE70_ANDROID_ON!=='true')
   return fail('NO_HABILITADO')
  if(!uid||origin)
   return fail('ORIGEN_INVALIDO')
 }else if(!uid||!origin||origin!==env.EDT_DRIVE61_ORIGIN){
  return fail('ORIGEN_INVALIDO')
 }

 const {op,code}=input
 const keys=Object.keys(input).sort().join()

 if(input.action!=='drive61'||
    !['estado','conectar','revocar'].includes(op)||
    keys!==(op==='conectar'
     ?'action,code,op':'action,op'))
  return fail('SOLICITUD_INVALIDA')

 const id=createHash('sha256')
  .update(uid).digest('hex')

 const ref=db.collection('edt_drive61_private').doc(id)

 const tx=fn=>db.runTransaction(async t=>{
  const doc=await t.get(ref)
  return fn(t,doc.exists?doc.data():null)
 })

 const status=state=>({
  ok:true,state,connected:state==='active'
 })

 if(op==='estado')
  return tx((t,r)=>{
  const result=status(r?.state||'off')
  const clientId=env.EDT_DRIVE61_CLIENT_ID
  if(!r&&typeof clientId==='string'&&/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)&&
    /^[a-f0-9]{64}$/i.test(env.EDT_DRIVE61_MASTER||'')&&
    typeof env.EDT_DRIVE61_CLIENT_SECRET==='string'&&env.EDT_DRIVE61_CLIENT_SECRET.trim()&&
   (isAndroid||['https://www.geokatu.com','https://geokatu.com'].includes(origin)))
   return {...result,clientId}
  return result
 })

 const api=oauth61({
  master:env.EDT_DRIVE61_MASTER,
  clientId:env.EDT_DRIVE61_CLIENT_ID,
  secret:env.EDT_DRIVE61_CLIENT_SECRET,
  origin,clientPlatform,http
 })

 const tag=randomUUID()

 const old=await tx((t,r)=>{
  if(r?.until>Date.now())
   return fail('EN_CURSO')

  if(op==='conectar'){
   if(r&&r.state!=='linking')
    return fail('VINCULO_EXISTENTE')

   t.set(ref,{
    state:'linking',
    tag,
    until:Date.now()+60000
   })
  }else{
   if(!r)return status('off')
   if(!r.box)return fail('SIN_VINCULO')

   t.set(ref,{
    ...r,
    state:'revoking',
    tag,
    until:Date.now()+60000
   })
  }

  return {previous:r}
 })

 if('ok' in old)return old

 const finish=next=>tx((t,r)=>{
  if(r?.tag!==tag)
   throw Error('CONFLICTO')

  if(next)t.set(ref,next)
  else t.delete(ref)
 })

 try{
  if(op==='conectar'){
   const {account,box}=await api.conectar(uid,code)

   await finish({
    account,
    box,
    state:'active'
   })

   return status('active')
  }

  await api.revocar(uid,old.previous)
  await finish(null)

  return status('off')

 }catch(e){

  if(op==='revocar'){
   await finish({
    ...old.previous,
    state:'revoking',
    until:0
   })

   return fail('REVOCACION_PENDIENTE')
  }

  await finish(null)

  return fail([
   'REAUTORIZAR',
   'FALTA_CONSENTIMIENTO',
   'PERMISO_INVALIDO'
  ].includes(e.message)
   ?e.message:'CONEXION_NO_CONFIRMADA')
 }
}
