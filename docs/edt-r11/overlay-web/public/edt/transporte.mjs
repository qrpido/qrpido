/** Inject verified app session and same-origin route. This never sends anonymous or cross-origin data. */
export function crearTransporteEdt({obtenerToken,origen=location.origin,request=fetch}){
 const send=async(path,body,h={},type='application/octet-stream')=>{
  if(typeof obtenerToken!=='function')throw Error('SESION_NO_CONFIGURADA');
  const u=new URL(path,origen);
  if(u.origin!==origen)throw Error('DESTINO_NO_PERMITIDO');
  const token=await obtenerToken();
  if(typeof token!=='string'||!token)throw Error('NO_AUTENTICADO');
  const r=await request(u,{method:'POST',headers:{'content-type':type,authorization:'Bearer '+token,...h},body,cache:'no-store',credentials:'same-origin'});
  let x;try{x=await r.json()}catch{throw Error('RESULTADO_NO_CONFIRMADO')}
  if(!r.ok)throw Error(x?.error||'RESULTADO_NO_CONFIRMADO');
  return x;
 };
 const json=(path,d)=>send(path,JSON.stringify(d),{},'application/json');
 return {
  inspeccionarBuzon:scopeId=>json('/edt-api/buzon/inspeccionar',{scopeId}),
  confirmarBuzon:(scopeId,inspeccion,opcion)=>json('/edt-api/buzon/confirmar',{scopeId,inspeccion,opcion}),
  reservarMigracion:({raw,projectId,confirmarFirma})=>send('/edt-api/reserva-migracion',new TextEncoder().encode(raw),{'x-edt-proyecto':projectId,'x-edt-firma':confirmarFirma}),
  importar:({scopeId,decision,bytes,originalId})=>send('/edt-api/importar',bytes,{'x-edt-ambito':scopeId,'x-edt-decision':decision,...(originalId?{'x-edt-original':originalId}:{})})
 };
}
