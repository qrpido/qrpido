import { catalogoEDT } from './almacenamiento.mjs';

const nombres=Object.freeze({
 sqlite:'SQLite',
 indexeddb:'IndexedDB',
 usb:'USB',
 sd:'SD',
 drive:'Google Drive',
 onedrive:'Microsoft OneDrive',
 dropbox:'Dropbox',
 box:'Box',
 s3:'Amazon S3',
 r2:'Cloudflare R2',
 b2:'Backblaze B2',
 webdav:'WebDAV',
 nextcloud:'Nextcloud',
 nas:'NAS',
 firestore:'GEOKATU · Firestore'
});

function fecha(value){
 if(typeof value!=='string'&&
    typeof value!=='number')return null;

 const d=new Date(value);

 return Number.isFinite(d.getTime())
  ?d.toISOString():null;
}

export function estadoBuzon(mailbox={}){
 const mb=mailbox||{};
 const error=mb.lastSyncError||'';

 const ultimo=fecha(mb.lastSyncAt);
 const intento=fecha(mb.lastAttemptAt);

 let estado='sin_verificar';

 if(error==='CONFLICTO_EDICION_DRIVE'){
  estado='conflicto';
 }else if(error==='BOVEDA_SIN_WEBHOOK'){
  estado='sin_configurar';
 }else if(error==='FIRMA_INVALIDA'){
  estado='credenciales_invalidas';
 }else if(error){
  estado='error';
 }else if(mb.dirty===true){
  estado='pendiente';
 }else if(
  mb.dirty===false&&
  ultimo&&intento&&
  ultimo===intento&&
  mb.lastSyncError===''
 ){
  estado='confirmado';
 }

 return Object.freeze({
  estado,
  ultimaSincronizacion:ultimo,
  ultimoIntento:intento,
  pendiente:mb.dirty===true
 });
}

export function centroInformacion({
 proj=null,
 online=null,
 bridgeKeys=[],
 modo='conectado',
 katuOn=true
}={}){

 if(!['local','conectado'].includes(modo))
  throw Error('MODO_INVALIDO');

 const proyecto=proj?.project||{};
 const mb=proyecto.mailbox||{};
 const local=modo==='local';

 const llaves=Array.isArray(bridgeKeys)
  ?bridgeKeys.filter(k=>k?.active===true).length
  :0;

 const buzon=estadoBuzon(mb);

 const destinos=catalogoEDT.map(item=>{
  let estado='en_desarrollo';

  if(local&&item.tipo==='red'){
   estado='red_bloqueada';
  }else if(item.provider==='drive'){
   estado=mb.provider==='drive'
    ?buzon.estado:'sin_configurar';
  }else if(item.provider==='firestore'){
   estado=proyecto.id
    ?'principal_actual':'sin_verificar';
  }

  return Object.freeze({
   id:item.provider,
   nombre:nombres[item.provider]||item.provider,
   grupo:item.grupo,
   tipo:item.tipo,
   estado
  });
 });

 return Object.freeze({
  projectId:proyecto.id||null,
  modo,
  conectividad:online===true
   ?'online':online===false?'offline':'desconocida',
  llavesActivas:llaves,
  tareas:Array.isArray(proj?.tickets)
   ?proj.tickets.length:0,
  katuActivo:katuOn===true,
  buzon,
  destinos:Object.freeze(destinos),
  almacenamientoLocalConfirmado:false,
  espacioUsadoBytes:null,
  creditos:null
 });
}
