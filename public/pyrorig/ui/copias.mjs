import { obra } from '../core/obras.mjs';
import { listar } from '../storage/local.mjs';
import { paquete, leerCopia } from '../storage/copias.mjs';
import { $, descargar } from './dom.mjs';

function montarCopias({nota,contexto, ocupar, navegar, ver, error}){
  $('#export').onclick=async()=>{
    const {db,actual,bloqueado}=contexto();
    if(bloqueado||!actual)return;
    const o={...actual,idea:nota.value};
    try{descargar(await paquete(o,await listar(db,o.id)),'pyrorig-'+Date.now()+'.pyrorig')}
    catch(e){error(e)}
  };
  const selector=$('#file'), recibo=$('#receipt');
  let esperando=false;
  function sinArchivo(){
    if(!esperando)return;
    esperando=false;
    recibo.textContent='No se recibió ningún archivo. Elige una copia guardada o cancela para volver.';
  }
  selector.onclick=e=>{
    if(contexto().bloqueado){e.preventDefault();recibo.textContent='Espera a que termine la operación actual.';return}
    selector.value='';esperando=true;
    recibo.textContent='Esperando archivo de Android…';
  };
  selector.oncancel=sinArchivo;
  function regreso(){if(esperando)setTimeout(sinArchivo,1400)}
  window.addEventListener('focus',regreso);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)regreso()});
  selector.onchange=async()=>{
    const f=selector.files?.[0];
    if(!f){sinArchivo();return}
    esperando=false;
    if(contexto().bloqueado){recibo.textContent='Hay otra operación en curso. Vuelve a elegir la copia.';return}
    recibo.textContent='Recibido · '+f.name+' · '+f.size+' bytes. Verificando…';
    ocupar(true);
    try{
      const {o,items}=await leerCopia(f);
      ocupar(false);
      await navegar(o.id,o,items);ver('copies');
      recibo.textContent='Copia abierta · '+o.nombre+' · '+items.length+' piezas. Se creó una obra independiente.';
    }catch(e){
      ocupar(false);
      recibo.textContent=f.name+' · '+(e instanceof SyntaxError?'Archivo incompatible. Elige una copia de PYRORIG.':e.message);
    }finally{selector.value=''}
  };

}
export { montarCopias };
