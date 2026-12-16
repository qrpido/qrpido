// Cargar Google Identity Services únicamente en la vista conectada.
export function conectarDrive61({clientId,mode,send,oauth=globalThis.google?.accounts?.oauth2}){
 if(mode!=='conectado'||!clientId||!oauth||typeof send!=='function')throw Error('DRIVE_NO_DISPONIBLE')
 return new Promise((resolve,reject)=>{
  let settled=false
  const fail=()=>{if(!settled){settled=true;reject(Error('AUTORIZACION_CANCELADA'))}}
  const client=oauth.initCodeClient({
   client_id:clientId,scope:'https://www.googleapis.com/auth/drive.file',
   ux_mode:'popup',include_granted_scopes:false,select_account:true,
   callback:r=>{
    if(settled)return
    if(!r?.code||r.error)return fail()
    settled=true
    Promise.resolve().then(()=>send({op:'conectar',code:r.code})).then(resolve,reject)
   },error_callback:fail
  })
  client.requestCode()
 })
}

let cargaGIS61
function cargarGIS61(){
 const sdk=()=>globalThis.google?.accounts?.oauth2
 if(sdk()?.initCodeClient)return Promise.resolve(sdk())
 if(!cargaGIS61)cargaGIS61=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  const fail=()=>{clearTimeout(timer);script.remove();reject(Error('GIS'))}
  const timer=setTimeout(fail,15000)
  script.src='https://accounts.google.com/gsi/client'
  script.async=true
  script.onerror=fail
  script.onload=()=>{
   clearTimeout(timer)
   if(!sdk()?.initCodeClient)return fail()
   resolve(sdk())
  }
  document.head.append(script)
 }).catch(e=>{cargaGIS61=null;throw e})
 return cargaGIS61
}

export function panelDrive61({lang,uid,currentUid,permitido,api,load=cargarGIS61,doc=document}){
 const tr=(es,en)=>lang==='en'?en:es
 const box=doc.createElement('details')
 box.className='stack'
 const title=doc.createElement('summary')
 title.textContent=tr('Google Drive · Vincular cuenta','Google Drive · Link account')
 const note=doc.createElement('p')
 note.className='muted'
 note.textContent=tr('Solo archivos creados o seleccionados con EDT. Vincular la cuenta no cambia el destino del tablero.',
  'Only files created or selected with EDT. Linking your account leaves board storage unchanged.')
 const msg=doc.createElement('p')
 msg.setAttribute('role','status')
 const btn=doc.createElement('button')
 btn.type='button'
 btn.className='btn ghost sm'
 const query=tr('Consultar conexión','Check connection')
 btn.textContent=query
 box.append(title,note,msg,btn)
 let ready=null,busy=false
 const valid=()=>box.isConnected&&uid&&uid===currentUid()&&permitido()
 const reset=()=>{ready=null;btn.textContent=query}
 const check=()=>{if(!valid())throw Error('SESION')}
 const unavailable=tr('Se necesita una sesión en línea y un tablero conectado.','An online session and a connected board are required.')
 btn.onclick=async()=>{
  if(busy)return
  if(!valid()){reset();msg.textContent=unavailable;return}
  busy=btn.disabled=true
  msg.textContent=tr('Consultando…','Checking…')
  let sent=false,open=true
  try{
   const prepared=ready
   reset()
   const r=prepared?await conectarDrive61({
    ...prepared,mode:'conectado',
    send:({code})=>{
     check()
     if(!open||sent||!busy||typeof code!=='string'||!code.trim()||code.length>8192)throw Error('CODIGO')
     sent=true
     return api({action:'drive61',op:'conectar',code})
    }
   }):await api({action:'drive61',op:'estado'})
   check()
   if(r?.ok!==true||r.connected!==(r.state==='active'))throw Error('ESTADO')
   if(r.state==='active'){
    msg.textContent=tr('Cuenta vinculada. La entrega del tablero se verifica por separado.','Account linked. Board delivery is verified separately.')
    return
   }
   if(prepared)throw Error('ESTADO')
   if(['linking','revoking'].includes(r.state)){
    msg.textContent=tr('Cambio en curso. Vuelve a consultar.','Change pending. Check again.')
    return
   }
   if(r.state!=='off'||typeof r.clientId!=='string'||!/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(r.clientId))throw Error('CONFIG')
   const oauth=await load()
   check()
   if(typeof oauth?.initCodeClient!=='function')throw Error('GIS')
   ready={clientId:r.clientId,oauth}
   btn.textContent=tr('Vincular con Google','Link with Google')
   msg.textContent=tr('Elige la cuenta de Drive que quieres vincular.','Choose the Drive account to link.')
  }catch(e){
   reset()
   msg.textContent=!valid()?unavailable:
    e?.message==='AUTORIZACION_CANCELADA'?tr('Autorización cancelada.','Authorization cancelled.'):
    ['NO_HABILITADO','CONFIG'].includes(e?.code||e?.message)?tr('Drive nativo aún no está habilitado.','Native Drive is not enabled yet.'):
    tr('Vínculo sin confirmar. Consulta de nuevo.','Link unconfirmed. Check again.')
  }finally{open=false;busy=btn.disabled=false}
 }
 return box
}
