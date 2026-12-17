import { admite, enlace } from '../connectors/katu.mjs';
import { $ } from './dom.mjs';

function montarTareas({nota, contexto}){
  const tareas=$('#tasks'),mensaje=$('#linkState');
  let portal=null,guardado=null;
  function restaurar(){
    const pos=guardado;guardado=null;
    if(!pos||pos.id!==contexto().actual?.id)return;
    if(pos.campo?.isConnected&&pos.campo.value===pos.valor){
      if(pos.foco)pos.campo.focus({preventScroll:true});
      pos.campo.setSelectionRange(pos.inicio,pos.fin);
      pos.campo.scrollTop=pos.interno;
    }
    if(pos.vista===contexto().vista)$('main').scrollTop=pos.y;
  }
  function cambiar(estado){
    if(estado==='abierta'){mensaje.textContent='Tareas abiertas';return}
    tareas.disabled=false;
    mensaje.textContent=estado==='error'?'Sin respuesta. Puedes seguir trabajando.':'KATU Studio';
    restaurar();
  }
  function conectarPortal(p){
    portal?.cerrar();
    portal=enlace(p,cambiar);
    $('#dock').hidden=false;tareas.disabled=false;
  }
  let campoPrevio=null;
  tareas.addEventListener('pointerdown',()=>{campoPrevio=document.activeElement});
  tareas.onclick=()=>{
    if(!portal)return;
    const campo=campoPrevio===nota||campoPrevio===$('form input')?campoPrevio:nota;
    guardado={id:contexto().actual?.id,campo,valor:campo.value,foco:campoPrevio===campo,
      inicio:campo.selectionStart,fin:campo.selectionEnd,interno:campo.scrollTop,vista:contexto().vista,y:$('main').scrollTop};
    campoPrevio=null;
    tareas.disabled=true;mensaje.textContent='Abriendo…';
    if(!portal.abrir())cambiar('error');
  };
  if(window.parent!==window){
  
    window.addEventListener('message',e=>{
      if(!admite(e,window.parent,location.origin))return;
      conectarPortal(e.ports[0]);mensaje.textContent='KATU Studio';
    });
  }

}
export { montarTareas };
