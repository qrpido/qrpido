const CLAVE_CFG='piro_buzon_drive_cfg_v1';
const CLAVE_DEV='piro_buzon_device_id_v1';

export function obtenerConfigBuzon(){
  try{
    const raw=localStorage.getItem(CLAVE_CFG);
    const o=raw?JSON.parse(raw):{};
    return {urlExec:String(o.urlExec||'').trim(),token:String(o.token||'').trim(),pollingActivo:Boolean(o.pollingActivo),pollingSeg:Number(o.pollingSeg)||20};
  }catch{return {urlExec:'',token:'',pollingActivo:false,pollingSeg:20};}
}

export function guardarConfigBuzon(cfg){
  const cur=obtenerConfigBuzon();
  const next={...cur,...(cfg||{})};
  try{localStorage.setItem(CLAVE_CFG,JSON.stringify(next));}catch{}
  return next;
}

function devId(){
  try{
    let id=localStorage.getItem(CLAVE_DEV);
    if(!id){id='dev_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6);localStorage.setItem(CLAVE_DEV,id);}
    return id;
  }catch{return 'dev_local';}
}

function slug(s){
  return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,48);
}

async function postBuzon(payload){
  const cfg=obtenerConfigBuzon();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/i.test(cfg.urlExec)){
    throw Error('Configura una URL Web App válida terminada en /exec.');
  }
  if(!cfg.token)throw Error('Configura el Token del Buzón Drive.');
  if(!navigator?.onLine)throw Error('Sin conexión a internet.');
  const resp=await fetch(cfg.urlExec,{
    method:'POST',
    headers:{'Content-Type':'text/plain;charset=utf-8'},
    body:JSON.stringify({...payload,token:cfg.token})
  });
  const txt=await resp.text();
  let data;
  try{data=JSON.parse(txt);}catch{throw Error('Respuesta no JSON del Buzón Drive (HTTP '+resp.status+').');}
  if(!resp.ok||data?.ok===false||data?.error){
    throw Error(data?.error||data?.mensaje||('Error Buzón HTTP '+resp.status));
  }
  return data;
}

export async function listarEntregasBuzon(proyectoNombre=''){
  const pSlug=slug(proyectoNombre)||'pirobonianos';
  const res=await postBuzon({accion:'resumen',proyecto:pSlug,proyectoId:pSlug,incluir_hidratados:true,dispositivo_id:devId()});
  const lista=Array.isArray(res.vigentes)?res.vigentes
    :(Array.isArray(res.listasParaHtml)?res.listasParaHtml
    :(Array.isArray(res.entregas)?res.entregas
    :(Array.isArray(res.items)?res.items
    :(Array.isArray(res.archivos)?res.archivos
    :(Array.isArray(res.data)?res.data:[])))));
  return {lista,total:lista.length,proyecto:pSlug};
}

export async function descargarEntregaBuzon(item,proyectoNombre=''){
  const pSlug=slug(proyectoNombre)||'pirobonianos';
  const res=await postBuzon({
    accion:'traer_png',
    proyecto:item.proyecto||pSlug,
    entidad:item.entidad||item.personajeId||item.escenarioId||'',
    slot:item.slot||item.ranura||'',
    ranura:item.ranura||item.slot||'',
    loteId:item.loteId||item.lote_id||'lote_base',
    vista:item.vista||'',
    nombre:item.nombre||'',
    id:item.id||'',
    id_entrega:item.id_entrega||item.entrega_id||item.id||'',
    entrega_id:item.id_entrega||item.entrega_id||item.id||'',
    driveFileId:item.driveFileId||item.fileId||'',
    archivo_id:item.driveFileId||item.fileId||item.id||'',
    fileId:item.driveFileId||item.fileId||item.id||''
  });
  const b64=res.dataUrl||res.data_url||res.base64||res.b64||res.dataBase64||res.contenido_base64||'';
  if(!b64)throw Error('La entrega no devolvió datos base64.');
  const mime=res.mime||res.mimeType||'image/png';
  const bin=atob(String(b64).replace(/^data:[^,]+,/,'').replace(/\s+/g,''));
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  const nombre=String(res.nombre||item.nombre||((item.entidad||'pieza')+'_'+(item.slot||item.ranura||'img')+'.png')).slice(0,100);
  return {blob:new Blob([bytes],{type:mime}),nombre};
}
