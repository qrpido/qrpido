import {montarEstudio} from './estudio.mjs';
import {montarAccesoEdt} from './acceso-core.mjs';
const $=id=>document.getElementById(id);
let registro=false,ocupado=false,control,arrancando=false;
function forma(){
 $('acceso-titulo').textContent=registro?'Crea tu cuenta EDT':'Entra a tu estudio';
 $('accion').firstChild.textContent=registro?'Crear mi cuenta EDT ':'Iniciar sesión ';
 $('alternar').textContent=registro?'Ya tengo cuenta':'Crear cuenta EDT';
 $('clave').autocomplete=registro?'new-password':'current-password';
}
function estado(mensaje){$('estado').textContent=mensaje;}
function estilo(enEstudio){
 $('acceso-shell').hidden=enEstudio;
 $('estilo-acceso').media=enEstudio?'not all':'all';
 $('estilo-estudio').media=enEstudio?'all':'not all';
}
export function iniciar(deps){
 let desmontar;
 const registros=new Map();
 const ctl=montarAccesoEdt({...deps,pintar({fase,mensaje,proyectos}){
  desmontar?.();desmontar=null;
  $('panel').hidden=fase!=='sin-sesion';$('validacion').hidden=fase!=='verificar';
  $('salir').hidden=!['verificar','error'].includes(fase);
  $('reintentar').hidden=fase!=='error';
  if(fase!=='espacio'&&fase!=='cargando')registros.clear();
  estilo(fase==='espacio');
  if(fase==='espacio')desmontar=montarEstudio({registros,
    host:$('estudio-montaje'),plantilla:$('estudio-plantilla'),proyectos,
    abrir:(id,cb)=>ctl.abrirProyecto(id,cb),crear:d=>ctl.crearProyecto(d),
    salir:cerrar,actualizar:()=>ctl.refrescar(),agente:deps.operarAgente?(m,b)=>ctl.agente(m,b):null
  });
  estado(mensaje);
 }});
 async function ejecutar(fn){
  if(ocupado)return;ocupado=true;
  for(const el of $('acceso-app').querySelectorAll('button'))el.disabled=true;
  try{await fn();}catch{estado('No pudimos completar el paso. Revisa los datos e inténtalo de nuevo.');}
  finally{ocupado=false;for(const el of $('acceso-app').querySelectorAll('button'))el.disabled=false;}
 }
 $('alternar').addEventListener('click',()=>{registro=!registro;forma();$('correo').focus();});
 $('acceso').addEventListener('submit',e=>{e.preventDefault();
  const correo=$('correo').value,clave=$('clave').value;$('clave').value='';
  void ejecutar(async()=>{
   if(registro){const r=await ctl.registrar(correo,clave);if(r?.enviado===false)estado('Cuenta creada. No se pudo enviar el mensaje; puedes reenviarlo.');}
   else await ctl.entrar(correo,clave);
  });
 });
 $('reenviar').addEventListener('click',()=>void ejecutar(async()=>{await ctl.reenviar();estado('Verificación solicitada nuevamente.');}));
 $('verificar').addEventListener('click',()=>void ejecutar(()=>ctl.refrescar()));
 function cerrar(){registro=false;forma();$('acceso').reset();return ejecutar(()=>ctl.salir());}
 $('salir').addEventListener('click',()=>void cerrar());
 return ctl;
}
async function arrancar(){
 if(arrancando)return;
 if(control){location.reload();return;}
 arrancando=true;
 $('reintentar').hidden=true;
 estado('Comprobando sesión…');
 try{
  const {cargarArranqueEdt}=await import('./arranque-firebase.mjs');
  control=iniciar(await cargarArranqueEdt(location.origin));
 }catch(e){
  $('reintentar').hidden=false;
  estado(e?.message==='ENTORNO_NO_AUTORIZADO'?'Este origen no está autorizado para el acceso a EDT.':'No se pudo iniciar el acceso a EDT. Reintenta.');
 }finally{arrancando=false;}
}
$('reintentar').addEventListener('click',()=>void arrancar());
void arrancar();
