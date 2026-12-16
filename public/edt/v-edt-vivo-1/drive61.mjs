// Cargar Google Identity Services únicamente en la vista conectada.
export function conectarDrive61({clientId,mode,send,oauth=globalThis.google?.accounts?.oauth2}){
 if(mode!=='conectado'||!clientId||!oauth||typeof send!=='function')throw Error('DRIVE_NO_DISPONIBLE')
 return new Promise((resolve,reject)=>{
  const fail=()=>reject(Error('AUTORIZACION_CANCELADA'))
  const client=oauth.initCodeClient({
   client_id:clientId,scope:'https://www.googleapis.com/auth/drive.file',
   ux_mode:'popup',include_granted_scopes:false,select_account:true,
   callback:r=>{
    if(!r?.code||r.error)return fail()
    Promise.resolve().then(()=>send({op:'conectar',code:r.code})).then(resolve,reject)
   },error_callback:fail
  })
  client.requestCode()
 })
}
