import {createHash,randomUUID} from 'node:crypto'

// Uso interno. El servidor obtiene uid y las confirmaciones.
export function escritor61({db,roots,uid,projectId}){
 const check=(ok,e)=>{if(!ok)throw Error(e)}
 for(const x of [uid,projectId])
  check(typeof x==='string'&&/^[\w-]{1,200}$/.test(x),'ID_INVALIDO')
 const hash=x=>createHash('sha256').update(x).digest('hex')
 const user=db.collection('edt_drive61_private').doc(hash(uid))
 const ref=user.collection('policies').doc('writer-'+hash(projectId))
 const engines=['legacy','pausa','drive61','local']
 const run=fn=>db.runTransaction(async tx=>{
  const p=(await tx.get(roots.doc(projectId))).data()
  check(p?.ownerUid===uid,'SIN_ACCESO')
  const snap=await tx.get(ref)
  const s=snap.exists?snap.data():{
   writer:'legacy',rev:0,account:null,busy:null
  }
  check(engines.includes(s?.writer)&&Number.isSafeInteger(s.rev)&&
   s.rev>=0&&s.rev<Number.MAX_SAFE_INTEGER&&
   (s.busy===null||typeof s.busy==='string'&&s.busy.length===36)&&
   (s.writer==='drive61'?!!s.account:s.account===null),'POLITICA_INVALIDA')
  return fn(tx,s)
 })
 async function cambiar(rev,writer,account=null){
  return run(async(tx,s)=>{
   check(!s.busy,'EN_CURSO')
   check(rev===s.rev,'REVISION_CAMBIO')
   check(engines.includes(writer)&&writer!==s.writer&&
    (writer==='pausa'||s.writer==='pausa'),'REQUIERE_PAUSA')
   if(writer==='drive61'){
    const link=(await tx.get(user)).data()
    check(link?.state==='active'&&link.box&&
     account&&link.account===account,'VINCULO_INVALIDO')
   }else check(account===null,'CUENTA_INVALIDA')
   tx.set(ref,{writer,account,rev:rev+1,busy:null})
   return rev+1
  })
 }
 function reservar(rev,writer,account=null){
  const tag=randomUUID()
  return run(async(tx,s)=>{
   check(rev===s.rev,'REVISION_CAMBIO')
   check(!s.busy,'EN_CURSO')
   check(['legacy','drive61'].includes(writer)&&
    writer===s.writer&&account===s.account,'ESCRITOR_INVALIDO')
   if(writer==='drive61'){
    const link=(await tx.get(user)).data()
    check(link?.state==='active'&&link.box&&
     link.account===account,'VINCULO_INVALIDO')
   }
   tx.set(ref,{...s,busy:tag})
   return tag
  })
 }
 function finalizar(tag,resultado){
  return run((tx,s)=>{
   check(s.busy&&s.busy===tag,'RESERVA_INVALIDA')
   check(['confirmado','sin_envio'].includes(resultado),'VERIFICAR_ENTREGA')
   tx.set(ref,{...s,busy:null})
  })
 }
 return {cambiar,reservar,finalizar}
}
