import {
 randomBytes,
 createCipheriv,
 createDecipheriv
} from 'node:crypto'

export function vault61(master){
 if(typeof master!=='string'||
    !/^[a-f0-9]{64}$/i.test(master))
  throw Error('CLAVE_INVALIDA')

 const key=Buffer.from(master,'hex')

 function aad(uid,account){
  for(const x of [uid,account])
   if(typeof x!=='string'||!x.trim()||x.length>256)
    throw Error('IDENTIDAD_INVALIDA')

  return Buffer.from(
   JSON.stringify(['EDT-DRIVE/1',uid,account])
  )
 }

 function sellar(uid,account,token){
  if(typeof token!=='string'||
     !token.trim()||token.length>8192)
   throw Error('TOKEN_INVALIDO')

  const iv=randomBytes(12)
  const c=createCipheriv('aes-256-gcm',key,iv)

  c.setAAD(aad(uid,account))

  return Buffer.concat([
   iv,
   c.update(token,'utf8'),
   c.final(),
   c.getAuthTag()
  ]).toString('base64url')
 }

 function abrir(uid,account,box){
  try{
   if(typeof box!=='string'||box.length>45000)
    throw Error()

   const raw=Buffer.from(box,'base64url')

   if(raw.length<29||
      raw.toString('base64url')!==box)
    throw Error()

   const c=createDecipheriv(
    'aes-256-gcm',
    key,
    raw.subarray(0,12)
   )

   c.setAAD(aad(uid,account))
   c.setAuthTag(raw.subarray(-16))

   return Buffer.concat([
    c.update(raw.subarray(12,-16)),
    c.final()
   ]).toString('utf8')

  }catch{
   throw Error('BOVEDA_INVALIDA')
  }
 }

 return {sellar,abrir}
}
