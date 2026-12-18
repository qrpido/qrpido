import { uid } from '../core/base.mjs';

// El portal conserva el tablero. PYRORIG solo solicita abrirlo.
const protocolo='KATU/1';
function admite(e,padre,origen){
  return origen!=='null'&&e.origin===origen&&e.source===padre&&
    e.data?.protocol===protocolo&&e.data?.type==='connect'&&
    e.ports?.length===1;
}
function enlace(port,alCambiar,limite=3500){
  let pendiente=null,cerrado=false;
  function fin(estado){
    clearTimeout(pendiente?.timer);
    pendiente=null;
    alCambiar(estado);
  }
  port.onmessage=({data:m})=>{
    if(cerrado||!pendiente||m?.protocol!==protocolo||m.id!==pendiente.id)return;
    if(m.type==='tasks.opened'&&!pendiente.abierta){
      clearTimeout(pendiente.timer);
      pendiente.abierta=true;
      alCambiar('abierta');
    }else if(m.type==='tasks.closed')fin('vuelta');
    else if(m.type==='tasks.error')fin('error');
  };
  port.onmessageerror=()=>{if(!cerrado)fin('error')};
  port.postMessage({protocol:protocolo,type:'ready',app:'pyrorig'});
  return {
    abrir(){
      if(cerrado||pendiente)return false;
      const id=uid();
      pendiente={id,timer:setTimeout(()=>fin('error'),limite)};
      try{port.postMessage({protocol:protocolo,type:'tasks.open',id})}
      catch{fin('error');return false}
      return true;
    },
    cerrar(){cerrado=true;clearTimeout(pendiente?.timer);pendiente=null;port.close()}
  };
}

export { admite, enlace, protocolo };
