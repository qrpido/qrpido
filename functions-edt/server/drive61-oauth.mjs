import {vault61} from './drive61-vault.mjs'
import {createHash} from 'node:crypto'

const scope='https://www.googleapis.com/auth/drive.file'
const url='https://oauth2.googleapis.com/'
const about='https://www.googleapis.com/drive/v3/about?fields=user(permissionId)'

const valid=x=>typeof x==='string'&&
 x.trim().length>0&&x.length<=8192

const check=(ok,msg)=>{
 if(!ok)throw Error(msg)
}

// Solo servidor. uid proviene de Firebase verificado.
export function oauth61({
 master,clientId,secret,origin,clientPlatform='web',http=fetch
}){
 const vault=vault61(master)
 const isAndroid=clientPlatform==='android'

 check(valid(clientId)&&valid(secret)&&
  (isAndroid?!origin:[
   'https://www.geokatu.com',
   'https://geokatu.com'
  ].includes(origin)),
 'CONFIG_INVALIDA')

 async function request(path,opts){
  try{
   return await http(path,{
    ...opts,
    redirect:'error',
    signal:AbortSignal.timeout(8000)
   })
  }catch{
   throw Error('RED_GOOGLE')
  }
 }

 async function grant(fields){
  const body=new URLSearchParams({
   client_id:clientId,
   client_secret:secret,
   ...fields
  })

  const r=await request(url+'token',{
   method:'POST',body
  })

  const x=await r.json().catch(()=>null)

  check(
   r.ok&&valid(x?.access_token),
   x?.error==='invalid_grant'
    ?'REAUTORIZAR':'OAUTH_ERROR'
  )

  check(x.scope===scope,'PERMISO_INVALIDO')

  const info=await request(about,{
   headers:{
    Authorization:'Bearer '+x.access_token
   }
  })

  const data=await info.json().catch(()=>null)
  const id=data?.user?.permissionId

  check(info.ok&&valid(id),'IDENTIDAD_DRIVE_INVALIDA')

  const account=createHash('sha256')
   .update(id).digest('hex')

  return {account,x}
 }

 async function conectar(uid,code){
  check(valid(uid)&&valid(code),'DATOS_INVALIDOS')

  const {account,x}=await grant({
   grant_type:'authorization_code',
   code,
   ...(isAndroid?{}:{redirect_uri:origin})
  })

  check(
   valid(x.refresh_token),
   'FALTA_CONSENTIMIENTO'
  )

  return {
   account,
   box:vault.sellar(uid,account,x.refresh_token)
  }
 }

 async function renovar(uid,record){
  const {account,box}=record
  const token=vault.abrir(uid,account,box)

  const r=await grant({
   grant_type:'refresh_token',
   refresh_token:token
  })

  check(account===r.account,'CUENTA_CAMBIO')

  const next=r.x.refresh_token===undefined
   ?box
   :vault.sellar(uid,account,r.x.refresh_token)

  // Resultado interno. Nunca devolver por HTTP.
  return {
   access:r.x.access_token,
   record:{account,box:next}
  }
 }

 async function revocar(uid,{account,box}){
  const token=vault.abrir(uid,account,box)

  const r=await request(url+'revoke',{
   method:'POST',
   body:new URLSearchParams({token})
  })

  check(r.status===200,'REVOCACION_PENDIENTE')

  return {revoked:true}
 }

 return {conectar,renovar,revocar}
}
