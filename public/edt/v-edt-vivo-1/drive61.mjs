const WEBVIEW_RE=/;\s*wv\)|WebView|\b(?:FBAN|FBAV|Instagram|Line\/|MicroMessenger)\b/i
export function esWebViewIncrustado(ua=globalThis.navigator?.userAgent||''){
 return typeof ua==='string'&&WEBVIEW_RE.test(ua)
}
// Cargar Google Identity Services únicamente en la vista conectada.
export function conectarDrive61({clientId,mode,send,oauth=globalThis.google?.accounts?.oauth2,userAgent=globalThis.navigator?.userAgent||''}){
 if(esWebViewIncrustado(userAgent))throw Error('WEBVIEW_PROHIBIDO')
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

export function panelDrive61({lang,uid,currentUid,permitido,api,projectId='',onRefresh=null,load=cargarGIS61,doc=document,userAgent}){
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
    ...prepared,mode:'conectado',userAgent,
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
    let extra=''
    if(projectId){
     try{
      const st=await api({action:'drive62',op:'estado_tablero',projectId})
      if(st?.ok)extra=' · '+tr('Escritor: ','Writer: ')+st.writer+(st.file?.headRevisionId?' ('+st.file.headRevisionId+')':'')
     }catch{}
    }
    msg.textContent=tr('Cuenta vinculada. La entrega del tablero se verifica por separado.','Account linked. Board delivery is verified separately.')+extra
    return
   }
   if(prepared)throw Error('ESTADO')
   if(['linking','revoking'].includes(r.state)){
    msg.textContent=tr('Cambio en curso. Vuelve a consultar.','Change pending. Check again.')
    return
   }
   if(r.state!=='off'||typeof r.clientId!=='string'||!/^\d+-[\w-]+\.apps\.googleusercontent\.com$/.test(r.clientId))throw Error('CONFIG')
   if(esWebViewIncrustado(userAgent))throw Error('WEBVIEW_PROHIBIDO')
   const oauth=await load()
   check()
   if(typeof oauth?.initCodeClient!=='function')throw Error('GIS')
   ready={clientId:r.clientId,oauth}
   btn.textContent=tr('Vincular con Google','Link with Google')
   msg.textContent=tr('Elige la cuenta de Drive que quieres vincular.','Choose the Drive account to link.')
  }catch(e){
   reset()
   msg.textContent=!valid()?unavailable:
    e?.message==='WEBVIEW_PROHIBIDO'?tr('No se permite vincular Google Drive dentro de un WebView incrustado. Abre EDT en Chrome o usa la app nativa.','Linking Google Drive is blocked inside an embedded WebView. Open EDT in Chrome or use the native app.'):
    e?.message==='AUTORIZACION_CANCELADA'?tr('Autorización cancelada.','Authorization cancelled.'):
    ['NO_HABILITADO','CONFIG'].includes(e?.code||e?.message)?tr('Drive nativo aún no está habilitado.','Native Drive is not enabled yet.'):
    tr('Vínculo sin confirmar. Consulta de nuevo.','Link unconfirmed. Check again.')
  }finally{open=false;setBusy(false)}
 }
 const syncBtns=[]
 const setBusy=v=>{busy=v;btn.disabled=v;for(const b of syncBtns)b.disabled=v}
 const errCode=e=>String(e?.code||e?.error||e?.message||'')
 if(projectId){
  let confirmRev=false
  const revIdle=tr('Revocar cuenta','Revoke account')
  const revConfirm=tr('Confirmar revocación','Confirm revoke')
  const mkBtn=(label,cls='btn ghost sm')=>{const b=doc.createElement('button');b.type='button';b.className=cls;b.textContent=label;syncBtns.push(b);return b}
  const actBtn=mkBtn(tr('Activar Drive OAuth','Enable Drive OAuth'))
  const pushBtn=mkBtn(tr('Subir a Drive','Sync to Drive'),'btn primary sm')
  const pullBtn=mkBtn(tr('Leer y conciliar','Read & reconcile'))
  const revBtn=mkBtn(revIdle)
  const resetRev=()=>{confirmRev=false;revBtn.textContent=revIdle}
  const runOp=async(working,fn)=>{
   if(busy)return
   if(!valid()){reset();resetRev();msg.textContent=unavailable;return}
   setBusy(true);msg.textContent=working
   try{await fn();check()}catch(e){
    const c=errCode(e)
    msg.textContent=!valid()?unavailable:
     c==='CONFLICTO_DRIVE'?tr('Hay cambios externos en Drive. Pulsa «Leer y conciliar» para revisar sin sobrescribir.','External changes in Drive. Tap “Read & reconcile” to review without overwriting.'):
     c==='SIN_VINCULO'?tr('Vincula tu cuenta de Google Drive antes de sincronizar.','Link your Google Drive account before syncing.'):
     c==='ESCRITOR_NO_EXCLUSIVO'?tr('Activa Drive OAuth en este tablero antes de subir cambios.','Enable Drive OAuth on this board before uploading.'):
     c==='RED_PROHIBIDA'?tr('Este tablero está en modo local exclusivo (sin red).','This board is in local-only mode (no network).'):
     c==='REAUTORIZAR'?tr('Permiso de Drive expirado o revocado. Vuelve a vincular tu cuenta.','Drive permission expired or revoked. Link your account again.'):
     c==='REVOCACION_PENDIENTE'?tr('Revocación pendiente en Google. Reintenta en unos segundos.','Revocation pending on Google. Retry in a few seconds.'):
     tr('Operación sin confirmar ('+(c||'error')+').','Unconfirmed operation ('+(c||'error')+').')
   }finally{setBusy(false)}
  }
  actBtn.onclick=()=>runOp(tr('Activando Drive OAuth…','Enabling Drive OAuth…'),async()=>{
   resetRev()
   const r=await api({action:'drive62',op:'activar_escritor',projectId,writer:'drive61'})
   if(!r?.ok)throw r||{message:'ERROR'}
   msg.textContent=tr('Drive OAuth activo en este tablero (rev '+r.policyRev+').','Drive OAuth enabled on this board (rev '+r.policyRev+').')
  })
  pushBtn.onclick=()=>runOp(tr('Subiendo tablero a Drive…','Uploading board to Drive…'),async()=>{
   resetRev()
   const r=await api({action:'drive62',op:'escribir_tablero',projectId})
   if(!r?.ok)throw r||{message:'ERROR'}
   msg.textContent=tr('Drive confirmó '+r.ticketsCount+' tareas ('+String(r.sha256||'').slice(0,8)+').','Drive confirmed '+r.ticketsCount+' tasks ('+String(r.sha256||'').slice(0,8)+').')
   if(typeof onRefresh==='function')await onRefresh()
  })
  pullBtn.onclick=()=>runOp(tr('Leyendo y conciliando Drive…','Reading & reconciling Drive…'),async()=>{
   resetRev()
   const r=await api({action:'drive62',op:'leer_y_conciliar',projectId,apply:true})
   if(!r?.ok)throw r||{message:'ERROR'}
   if(!r.found){msg.textContent=tr('Aún no hay archivo de este tablero en Drive.','No board file found in Drive yet.');return}
   const conf=(r.conflicts||[]).length
   msg.textContent=tr('Conciliado: '+r.created+' nuevas · '+r.updated+' actualizadas · '+conf+' conflictos protegidos.','Reconciled: '+r.created+' created · '+r.updated+' updated · '+conf+' conflicts preserved.')
   if((r.created||r.updated)&&typeof onRefresh==='function')await onRefresh()
  })
  revBtn.onclick=()=>{
   if(busy)return
   if(!valid()){reset();resetRev();msg.textContent=unavailable;return}
   if(!confirmRev){confirmRev=true;revBtn.textContent=revConfirm;msg.textContent=tr('Pulsa de nuevo para revocar el vínculo con Google Drive.','Tap again to revoke the Google Drive link.');return}
   return runOp(tr('Revocando vínculo…','Revoking link…'),async()=>{
    resetRev()
    const r=await api({action:'drive61',op:'revocar'})
    if(!r?.ok)throw r||{message:'REVOCACION_PENDIENTE'}
    reset()
    msg.textContent=tr('Vínculo de Google Drive revocado.','Google Drive link revoked.')
   })
  }
  const row=doc.createElement('div')
  row.className='row-gap'
  row.append(actBtn,pushBtn,pullBtn,revBtn)
  box.append(row)
 }
 return box
}
