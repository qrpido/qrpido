import {registrar,encuadre,pintarRegistro} from '../factory/registro.mjs';
import {$} from './dom.mjs';

import {reemplazar} from '../storage/local.mjs';
export function montarRegistro({contexto,mostrarPiezas}){
  const retirar=$('#retirar');
  const etiqueta='Conservar solo la edición';
  const dialog=$('#registro'),canvas=$('#registroVista'),texto=$('#registroInfo');
  const opciones=[...document.querySelectorAll('[data-capa]')],zoom=$('#detalle');
  let sesion;
  function pintar(){
    if(!sesion?.lista)return;
    sesion.confirmar=false;
    retirar.textContent=etiqueta;
    const {base,pieza,c,modo,detalle,fuente}=sesion;
    const vista=encuadre(fuente,c,detalle);
    const escala=Math.min(1280/vista.w,1000/vista.h);
    canvas.width=Math.max(1,Math.round(vista.w*escala));
    canvas.height=Math.max(1,Math.round(vista.h*escala));
    pintarRegistro(canvas.getContext('2d'),base,pieza,c,vista,modo);
    for(const b of opciones)b.setAttribute('aria-pressed',String(b.dataset.capa===modo));
    zoom.textContent=detalle?'Ver todo':'Acercar';
    texto.textContent=c.w+' × '+c.h+' px · Pivote en el original ('+c.pivote.x+', '+c.pivote.y+')';
  }
  for(const b of opciones)b.onclick=()=>{if(sesion?.lista){sesion.modo=b.dataset.capa;pintar()}};
  zoom.onclick=()=>{if(sesion?.lista){sesion.detalle=!sesion.detalle;pintar()}};
  $('#finRegistro').onclick=()=>dialog.close();
  dialog.onclose=()=>{sesion=null;canvas.width=canvas.height=1};
  return function configurar(p,fotos){
    const boton=$('#comparar');
    const id=contexto().actual.id;
    const fuente=p.rig&&fotos.find(x=>x!==p&&x.sha===p.rig.fuente);
    boton.hidden=!fuente;
    boton.onclick=async()=>{
      retirar.hidden=true;
      retirar.disabled=false;
      const s=sesion={fuente,pieza:$('#full'),modo:'mezcla',detalle:false,base:new Image()};
      texto.textContent='Abriendo original…';
      dialog.showModal();
      canvas.hidden=$('#capas').hidden=zoom.hidden=true;
      let url;
      try{
        s.c=registrar(p,fuente);
        s.base.src=url=URL.createObjectURL(fuente.original);
        await Promise.all([s.base.decode(),s.pieza.decode()]);
        if(sesion!==s||!dialog.open)return;
        s.lista=true;
        pintar();
        canvas.hidden=$('#capas').hidden=zoom.hidden=false;
        retirar.hidden=!!fuente.rig||fotos.filter(x=>x.rig?.fuente===fuente.sha).length!==1;
        retirar.onclick=async()=>{
          if(sesion!==s||contexto().actual?.id!==id)return;
          if(!s.confirmar){
            s.confirmar=true;
            texto.textContent='Se eliminará de esta obra '+fuente.nombre+'. El recorte se conserva.';
            retirar.textContent='Confirmar eliminación del original';
            return;
          }
          retirar.disabled=true;
          try{
            await reemplazar(contexto().db,id,fuente,p,{consolidar:true});
          }catch(e){texto.textContent=e.message;retirar.disabled=false;return}
          if(sesion===s){dialog.close();$('#photo').close()}
          try{await mostrarPiezas();$('#progress').textContent='Se conservó la edición.'}
          catch{$('#progress').textContent='Cambio guardado. Vuelve a abrir la obra.'}
        };
      }catch(e){if(sesion===s)texto.textContent=e.message}
      finally{if(url)URL.revokeObjectURL(url)}
    };
  };
}
