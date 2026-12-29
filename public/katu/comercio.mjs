import {obtenerSesionNube} from './katu-nube.mjs?v=sa12';
export async function api(datos,uid){
  let sesion=await obtenerSesionNube();
  if(!sesion) throw Error('Inicia sesión y comprueba tu conexión.');
  if(uid && uid!==sesion.uid && !['listar','estadoCaja','tomar','liberar','cerrar','compilar_catalogo'].includes(datos.accion)) throw Error('Se requiere la cuenta titular de esta sede.');
  const enviar=async s=>{
    const headers={Authorization:'Bearer '+s.token,'Content-Type':'application/json'};
    if(s.appCheckToken)headers['X-Firebase-AppCheck']=s.appCheckToken;
    return fetch('/api/wa/v11/comercio',{method:'POST',cache:'no-store',headers,body:JSON.stringify({...datos,sede:uid}),signal:AbortSignal.timeout(15000)});
  };
  let res=await enviar(sesion);
  if(res.status===401){
    const fresca=await obtenerSesionNube({forzarRefresco:true});
    if(fresca&&fresca.uid===sesion.uid){sesion=fresca;res=await enviar(sesion);}
  }
  const data=await res.json();
  if(!res.ok||!data.ok)throw Error(data.error||'Servicio no disponible');
  return data;
}
export function nodo(t,texto,clase){
  const el=document.createElement(t);el.textContent=texto;if(clase)el.className=clase;return el;
}
export function panel(titulo){
  const d=nodo('dialog','');
  d.style.cssText='margin:auto;z-index:99999;position:fixed;inset:0;overflow:auto;border:1px solid #475569;border-radius:20px;background:#101620;color:#fff;width:min(420px,92vw);max-height:82dvh;padding:18px;font:15px/1.45 system-ui';
  const h=nodo('h2',titulo);h.style.cssText='font-size:19px;color:white;margin:0 0 12px';
  const salir=boton('Cerrar',()=>d.close());salir.style.float='right';
  d.append(salir,h);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d;
}
export function boton(texto,fn){
  const btn=nodo('button',texto);btn.type='button';
  btn.style.cssText='border:0;background:#ff913e;color:#16100b;font-weight:700;border-radius:11px;padding:10px 12px;margin:4px;cursor:pointer;min-height:42px';
  btn.onclick=async ev=>{btn.disabled=true;try{await fn(ev)}catch(e){btn.after(nodo('p',e.message))}finally{btn.disabled=false}};
  return btn;
}
