import {shaEdt} from './migrar.mjs';
const a=(v,m)=>{if(!v)throw Error(m)};
export async function crearEnvioInformeEdt({espacio,revision,proximo,resumen,controles,fecha=new Date().toISOString()}){
 a(/^[\w.-]{1,64}$/.test(espacio)&&Number.isSafeInteger(revision)&&revision>=0&&typeof proximo==='string'&&proximo.length<=64&&Number.isFinite(Date.parse(fecha))&&typeof resumen==='string'&&resumen.length<=22000&&Array.isArray(controles)&&controles.length<=30&&controles.every(x=>typeof x==='string'&&x.length<=1800),'DATOS_INFORME_INVALIDOS');
 const contenido=[`<!-- EDT_F2_REV ${revision} -->`,'# EDT · estado confirmado',`Proyecto: ${espacio}`,`Revisión: ${revision}`,`Fecha: ${fecha}`,`Próximo: ${proximo}`,resumen,...controles.map(x=>'- '+x)].join('\n')+'\n';
 return {accion:'edt_actualizar_informe',espacio,revision,proximo,fecha,contenido,sha256:await shaEdt(contenido)};
}
export async function enviarInformeEdt({endpoint,token,envio,fetcher=fetch}){
 a(/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(endpoint)&&typeof token==='string'&&token.length>=40&&token.length<=160,'BUZON_INFORME_NO_CONFIGURADO');
 const r=await fetcher(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({...envio,token}),referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error('INFORME_HTTP_'+r.status);const d=await r.json();
 a(d.ok&&d.revision===envio.revision&&d.sha256===envio.sha256&&typeof d.id==='string','RECIBO_INFORME_INVALIDO');
 return d;
}
// Invocar al recibir un estado confirmado; reintentar este recibo, no la operación de tablero.
export function colaInformesEdt(storage,espacio){
 const key='edt.informe.pendiente.v1.'+espacio;
 return { guardar:x=>{a(x.espacio===espacio,'ESPACIO_NO_COINCIDE');const p=JSON.parse(storage.getItem(key)||'null');if(!p||x.revision>=p.revision)storage.setItem(key,JSON.stringify(x));},
 async reintentar(send){const x=JSON.parse(storage.getItem(key)||'null');if(!x)return null;const r=await send(x);if(r.revision===x.revision&&r.sha256===x.sha256){const n=JSON.parse(storage.getItem(key)||'null');if(n?.sha256===x.sha256) storage.removeItem(key);}return r;}
 };
}
