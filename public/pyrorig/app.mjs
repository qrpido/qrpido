import {editarEscenas} from "./ui/escenas.mjs";
import {guardarEscenas} from "./storage/local.mjs";
import {montarElenco} from './ui/personajes.mjs';
import {guardarElenco} from './storage/local.mjs';
import { montarRegistro } from './ui/registro.mjs';
import { obra, filtrar } from './core/obras.mjs';
import { conectar, abrir, guardar, listar, agregar } from './storage/local.mjs';
import { preparar } from './factory/imagen.mjs';
import { $, icono, descargar } from './ui/dom.mjs';
import { montarFabrica } from './ui/fabrica.mjs';
import { montarTareas } from './ui/tareas.mjs';
import { montarCopias } from './ui/copias.mjs';

const nota=$('textarea'),estado=$('#status');
let db,actual,prev,cola=Promise.resolve(),bloqueado=false;
document.querySelectorAll('[data-i]').forEach(b=>b.prepend(icono(b.dataset.i)));
const botones=[...document.querySelectorAll('[data-v]')];
let vista='home',obras=[],pagina=0;
function ver(v){
  if(!actual&&(v==='story'||v==='assets')){aviso('Crea o abre una obra para entrar a '+(v==='story'?'Historia':'Piezas')+'.');$('#creation').showModal();v='home';}
  vista=v;
  for(const b of botones){
    const x=b.dataset.v;
    $('#'+x).hidden=x!==v;
    b.setAttribute('aria-current',String(x===v));
    b.disabled=false;
  }
  $('main').scrollTop=0;
}
botones.forEach(b=>b.onclick=()=>ver(b.dataset.v));
$('#health').onclick=()=>$('#checks').showModal();
$('#done').onclick=()=>$('#checks').close();
$('#new').onclick=()=>$('#creation').showModal();
$('#cancel').onclick=()=>$('#creation').close();
$('#goAssets').onclick=()=>ver('assets');
function pintar(){
  const r=filtrar(obras,$('#query').value,pagina);
  pagina=r.pagina;
  $('#total').textContent=obras.length;
  $('nav').replaceChildren(...r.items.map(o=>{
    const b=document.createElement('button'),titulo=document.createElement('b'),sub=document.createElement('small');
    titulo.textContent=o.nombre;sub.textContent=o.id===actual?.id?'Abierta en este dispositivo':'Abrir obra';
    titulo.append(sub);b.append(icono('folder'),titulo,icono('right'));b.className='entry';
    b.setAttribute('aria-current',String(o.id===actual?.id));
    b.onclick=()=>navegar(o.id);
    return b;
  }));
  if(!r.items.length)$('nav').textContent=obras.length?'Ninguna obra coincide con tu búsqueda.':'Crea una obra o importa una desde Copias.';
  $('.pager').hidden=r.paginas<=1;
  $('#page').textContent=(pagina+1)+' de '+r.paginas;
  $('#back').disabled=pagina===0;$('#next').disabled=pagina+1>=r.paginas;
}
$('#query').oninput=()=>{pagina=0;pintar()};
$('#back').onclick=()=>{pagina--;pintar()};
$('#next').onclick=()=>{pagina++;pintar()};
ver('home');
function aviso(msg,error=false){estado.dataset.error=String(error);estado.textContent=msg}
function error(e){aviso(e.name==='QuotaExceededError'?'Sin espacio. Guarda una copia.':e.message||'No se guardó. Guarda una copia.',true)}
function encolar(fn){const tarea=cola.then(fn);cola=tarea.catch(error);return tarea}
function navegar(id,nueva,items=[]){
  if(bloqueado)return;
  bloqueado=nota.disabled=true;
  return encolar(async()=>{
    try{
      if(actual&&actual.idea!==nota.value)throw Error('Hay texto sin guardar. Guarda una copia antes de salir.');
      const r=await abrir(db,id,nueva,items);
      actual=r.actual;prev=r.prev;
      $('#title').textContent=actual?.nombre||'Mis obras';
      $('#saveCard').hidden=!actual;
      $('#saveName').textContent=$('#work').textContent=actual?.nombre||'';
      nota.value=actual?.idea||'';
      $('#undo').disabled=!prev;
      obras=r.lista.sort((a,b)=>Number(b===actual)-Number(a===actual)||b.creada-a.creada);
      pagina=0;$('#query').value='';pintar();
      if(nueva&&$('#creation').open)$('#creation').close();
      ver(id?'story':'home');
      $('#progress').textContent='PNG, JPEG o WebP · Hasta 24 MB por imagen';
      await mostrarPiezas();
      if(nueva)$('form input').value='';
      $('form button').disabled=$('#file').disabled=false;
      aviso(actual?'Obra abierta · revisión '+(actual.rev??0):'Crea tu primera obra');
    }finally{bloqueado=nota.disabled=false}
  });
}
nota.oninput=()=>{
  const texto=nota.value;
  aviso('Guardando…');
  encolar(async()=>{
    if(actual.idea!==texto)({actual,prev}=await guardar(db,actual,texto));
    $('#undo').disabled=!prev;
    if(texto===nota.value)aviso('Guardado en el dispositivo · revisión '+(actual.rev??0));
  });
};
$('#undo').onclick=()=>{
  if(bloqueado||!prev||nota.value!==actual.idea)return;
  nota.value=prev.idea;nota.oninput();
};
$('form').onsubmit=e=>{
  e.preventDefault();const nombre=$('form input').value.trim();
  if(nombre){const o=obra(nombre);navegar(o.id,o)}
};
$('#close').onclick=()=>$('#photo').close();
const configurarRegistro=montarRegistro({contexto:()=>({db,actual}),mostrarPiezas});
const urls=[];
let generacion=0;
async function mostrarPiezas(){
  const turno=++generacion;
  $('#gallery').replaceChildren();
  for(const url of urls.splice(0))URL.revokeObjectURL(url);
  if(!actual)return;
  const fotos=await listar(db,actual.id);
  if(turno!==generacion)return;
  $('#count').textContent=fotos.length;$('#empty').hidden=!!fotos.length;
  for(const p of fotos){
    const b=document.createElement('button'),img=new Image(),info=document.createElement('small');
    img.alt='';img.src=URL.createObjectURL(p.mini);urls.push(img.src);
    info.textContent=p.w+' × '+p.h+(p.rig?' · Pivote '+p.rig.pivote.x+', '+p.rig.pivote.y:'');
    b.append(img,p.nombre,info);
    b.onclick=()=>{
      const d=$('#photo'),url=URL.createObjectURL(p.original);
      configurarRegistro(p,fotos);
      $('#edit').disabled=true;
      $('#full').onload=()=>{$('#edit').disabled=false};
      $('#edit').onclick=()=>iniciarFab(p);
      $('#full').src=url;$('#caption').textContent=p.nombre+' · '+info.textContent;
      $('#original').onclick=()=>descargar(p.original,p.nombre);
      d.onclose=()=>{$('#full').removeAttribute('src');URL.revokeObjectURL(url)};
      d.showModal();
    };
    $('#gallery').append(b);
  }
}

$('#camera').onchange=$('#images').onchange=async e=>{
  const archivos=Array.from(e.target.files);e.target.value='';
  if(!actual||bloqueado||!archivos.length)return;
  bloqueado=true;$('#camera').disabled=$('#images').disabled=true;
  let nuevas=0,repetidas=0,fallos=0,ultimo='';
  try{
    for(const f of archivos){
      $('#progress').textContent='Importando '+f.name;
      try{if(await agregar(db,actual.id,await preparar(f,f.name)))nuevas++;else repetidas++}
      catch(err){fallos++;ultimo=err.message}
    }
    await mostrarPiezas();
    $('#progress').textContent=nuevas+' nuevas · '+repetidas+' repetidas · '+fallos+' errores. '+ultimo;
  }catch(e){error(e)}finally{bloqueado=false;$('#camera').disabled=$('#images').disabled=false}
};
$('#test').onclick=async()=>{
  $('#test').disabled=true;$('#log').textContent='Probando…';
  try{$('#log').textContent=await (await import('./tests/diagnostico.mjs')).prueba()}catch(e){$('#log').textContent='LOTE06_ERROR '+e.message}
  finally{$('#test').disabled=false}
};

const contexto=()=>({db,actual,bloqueado,vista});
const iniciarFab=montarFabrica({contexto,mostrarPiezas});
montarCopias({nota,contexto,ocupar:v=>{bloqueado=v},navegar,ver,error});
montarTareas({nota,contexto});
conectar('pyrorig-local').then(d=>{db=d;navegar()}).catch(error);

montarElenco({
  leer:()=>encolar(async()=>{
    if(bloqueado||!actual||actual.idea!==nota.value)throw Error('Espera a que se guarde la obra.');
    const {id,rev=0,elenco=[]}=actual;
    return {id,rev,lista:elenco,fotos:await listar(db,id)};
  }),
  guardar:(id,rev,lista)=>encolar(async()=>{
    if(bloqueado||actual?.id!==id||(actual.rev??0)!==rev)throw Error('La obra cambió. Vuelve a abrir la ficha.');
    actual=await guardarElenco(db,actual,lista);
    aviso('Personaje guardado · revisión '+actual.rev);
  })
});

$('#abrirEscena').onclick=()=>encolar(async()=>{
  if(bloqueado||!actual||actual.idea!==nota.value)throw Error('Espera a que se guarde la obra.');
  const base=actual,fotos=await listar(db,base.id);
  if(bloqueado||actual!==base)return;
  editarEscenas(base,fotos,lista=>encolar(async()=>{
    if(bloqueado||actual!==base)throw Error('La obra cambió. Vuelve a abrir el escenario.');
    actual=await guardarEscenas(db,base,lista);
    aviso('Escenarios guardados · revisión '+actual.rev);
  }));
});

const acceso=$('#acceso'),entrarLocal=$('#entrarLocal'),irEdt=$('#irEdt'),inicioBtn=$('#inicioBtn');
const langBtn=$('#langBtn'),langBtnGate=$('#langBtnGate');
let idioma='es';
function aplicarIdioma(l){
  idioma=l==='en'?'en':'es';
  const en=idioma==='en';
  if(langBtn)langBtn.textContent=en?'ES':'EN';
  if(langBtnGate)langBtnGate.textContent=en?'ES':'EN';
  if(inicioBtn)inicioBtn.textContent=en?'Home':'Inicio';
  if($('#gateEyebrow'))$('#gateEyebrow').textContent=en?'2D Animation Studio':'Estudio de animación 2D';
  if($('#gateTitle'))$('#gateTitle').textContent=en?'From idea to character.':'De la idea al personaje.';
  if($('#gateIntro'))$('#gateIntro').textContent=en?'Build works, rig characters, test voice and direct 2.5D scenes from your phone.':'Crea obras, arma personajes articulados, ensaya voz y dirige escenas 2.5D desde el teléfono.';
  if(entrarLocal)entrarLocal.textContent=en?'Enter 100% offline (Local)':'Entrar 100 % sin internet (Local)';
  if(irEdt)irEdt.textContent=en?'Continue with Google':'Continuar con Google';
  if($('#gateNote'))$('#gateNote').textContent=en?'Includes Factory, Characters, Face, Body, Voice & 2.5D Scenes locally.':'Incluye Fábrica, Personajes, Rostro, Cuerpo, Voz y Escenarios 2.5D en local.';
}
const toggleIdioma=()=>aplicarIdioma(idioma==='es'?'en':'es');
if(langBtn)langBtn.onclick=toggleIdioma;
if(langBtnGate)langBtnGate.onclick=toggleIdioma;
if(inicioBtn)inicioBtn.onclick=()=>{if(acceso)acceso.hidden=false;if(navigator?.onLine)import('./connectors/nube.mjs').then(m=>m.asegurarFirebase()).catch(()=>{});};
if(entrarLocal)entrarLocal.onclick=()=>{try{localStorage.setItem('pyrorig_modo','local');}catch{}if(acceso)acceso.hidden=true;};
const notaGate=msg=>{if($('#gateNote'))$('#gateNote').textContent=msg;aviso(msg);};
if(irEdt)irEdt.onclick=async()=>{
  if(!navigator?.onLine){notaGate('Sin conexión. Usa Entrar 100 % sin internet (Local).');return;}
  irEdt.disabled=true;
  const txtPrev=irEdt.textContent;
  irEdt.textContent='Conectando con Google…';
  notaGate('Abriendo acceso con Google…');
  try{
    const {entrarConGoogle}=await import('./connectors/nube.mjs');
    const u=await entrarConGoogle();
    if(u){
      try{localStorage.setItem('pyrorig_modo','google');localStorage.removeItem('pyrorig_auth_pending');}catch{}
      if(acceso)acceso.hidden=true;
      aviso('Sesión Google activa · '+(u.email||u.displayName||'Conectado'));
    }else{
      notaGate('Redirigiendo a Google…');
    }
  }catch(e){
    const msg='Error Google: '+([e?.code,e?.message].filter(Boolean).join(' · ')||e);
    if($('#gateNote'))$('#gateNote').textContent=msg;
    aviso(msg,true);
  }finally{irEdt.disabled=false;irEdt.textContent=txtPrev;}
};
if(typeof localStorage!=='undefined'&&acceso&&!localStorage.getItem('pyrorig_modo'))acceso.hidden=false;
const abrirModulo=idBtn=>{
  if(!actual){aviso('Primero crea una obra para abrir el estudio.');$('#creation').showModal();return;}
  ver('assets');
  const b=$(idBtn);
  if(b&&typeof b.onclick==='function')b.onclick();
};
if($('#atajoPersonajes'))$('#atajoPersonajes').onclick=()=>abrirModulo('#abrirElenco');
if($('#atajoEscenas'))$('#atajoEscenas').onclick=()=>abrirModulo('#abrirEscena');

if(typeof navigator!=='undefined'&&navigator.serviceWorker&&typeof location!=='undefined'&&/^https?:$/.test(location.protocol)){
  navigator.serviceWorker.register('./pyrorig/sw-pyrorig.js',{scope:'/pyrorig'}).catch(()=>{});
}

const syncNube=$('#syncNube'),nubeInfo=$('#nubeInfo');
if(syncNube)syncNube.onclick=async()=>{
  syncNube.disabled=true;
  if(nubeInfo)nubeInfo.textContent='Conectando con Google y leyendo Firestore…';
  try{
    const [{entrarConGoogle,leerBibliotecaPiroNube},{importarLegadoPiro}]=await Promise.all([
      import('./connectors/nube.mjs'),
      import('./storage/legado.mjs')
    ]);
    const u=await entrarConGoogle();
    if(!u){if(nubeInfo)nubeInfo.textContent='Redirigiendo a Google…';return;}
    const res=await leerBibliotecaPiroNube();
    if(!res.personajes.length){
      if(nubeInfo)nubeInfo.textContent='Conectado ('+res.email+'), sin fichas en Pirobonianos_EDT.';
      return;
    }
    const o=importarLegadoPiro({tipo_doc:'biblioteca',meta_proyecto:{nombre:'PIRO Nube ('+res.personajes.length+')'},personajes:res.personajes});
    await navegar(o.id,o,[]);
    ver('copies');
    if(nubeInfo)nubeInfo.textContent='Importados '+o.elenco.length+' personaje(s) desde la nube ('+res.email+').';
    aviso('Nube PIRO sincronizada · '+o.elenco.length+' personaje(s)');
  }catch(e){
    if(nubeInfo)nubeInfo.textContent='Error nube: '+(e?.message||e);
  }finally{syncNube.disabled=false;}
};
if(typeof localStorage!=='undefined'&&navigator?.onLine){
  const pendiente=localStorage.getItem('pyrorig_auth_pending')==='1';
  const modoG=localStorage.getItem('pyrorig_modo')==='google';
  import('./connectors/nube.mjs').then(async m=>{
    if(acceso&&!acceso.hidden)m.asegurarFirebase().catch(()=>{});
    if(modoG||pendiente){
      let errR='';const u=await m.recuperarSesionGoogle().catch(e=>{errR=e?.code||e?.message||String(e);return null;});
      if(u){
        try{localStorage.setItem('pyrorig_modo','google');localStorage.removeItem('pyrorig_auth_pending');}catch{}
        if(acceso)acceso.hidden=true;
        aviso('Sesión Google activa · '+(u.email||'Conectado'));
      }else if(pendiente){
        try{localStorage.removeItem('pyrorig_auth_pending');}catch{}
        if($('#gateNote'))$('#gateNote').textContent=errR?'Error redirect: '+errR:'Vuelve a tocar Continuar con Google para completar el acceso.';
      }
    }
  }).catch(()=>{});
}

const cuentaBtn=$('#cuentaBtn'),cuentaDlg=$('#cuenta'),cuentaCerrar=$('#cuentaCerrar');
const cuentaEmail=$('#cuentaEmail'),cuentaMeta=$('#cuentaMeta'),cuentaNota=$('#cuentaNota');
const cuentaLoginBtn=$('#cuentaLoginBtn'),cuentaSyncBtn=$('#cuentaSyncBtn'),cuentaShellBtn=$('#cuentaShellBtn'),cuentaLogoutBtn=$('#cuentaLogoutBtn');
function pintarCuentaEstado(est){
  if(est&&est.conectado){
    if(cuentaBtn){cuentaBtn.dataset.activo='1';cuentaBtn.textContent=(est.email||'Google').split('@')[0].slice(0,12);}
    if(cuentaEmail)cuentaEmail.textContent=est.email||'Cuenta Google activa';
    if(cuentaMeta)cuentaMeta.textContent='Rol: '+(est.rol||'usuario')+' · UID: '+String(est.uid||'').slice(0,10)+'…';
    if(cuentaLogoutBtn)cuentaLogoutBtn.hidden=false;
  }else{
    if(cuentaBtn){cuentaBtn.dataset.activo='0';cuentaBtn.textContent=idioma==='en'?'Account':'Cuenta';}
    if(cuentaEmail)cuentaEmail.textContent=est?.offline?'Modo sin conexión (Local)':'Modo local (sin sesión Google)';
    if(cuentaMeta)cuentaMeta.textContent='Tus obras locales siguen seguras en IndexedDB. Conecta Google para sincronizar.';
    if(cuentaLogoutBtn)cuentaLogoutBtn.hidden=true;
  }
}
async function refrescarCuentaNube(){
  if(!navigator?.onLine){pintarCuentaEstado({conectado:false,offline:true});return;}
  if(cuentaNota)cuentaNota.textContent='Consultando sesión…';
  try{
    const {obtenerEstadoCuentaNube}=await import('./connectors/nube.mjs');
    const est=await obtenerEstadoCuentaNube();
    pintarCuentaEstado(est);
    if(cuentaNota)cuentaNota.textContent=est.conectado?'Conectado a geo-katu.':'Sin sesión Google activa.';
  }catch(e){
    pintarCuentaEstado({conectado:false,offline:false});
    if(cuentaNota)cuentaNota.textContent='Error cuenta: '+(e?.code||e?.message||e);
  }
}
if(cuentaBtn&&cuentaDlg)cuentaBtn.onclick=()=>{cuentaDlg.showModal();refrescarCuentaNube();};
if(cuentaCerrar&&cuentaDlg)cuentaCerrar.onclick=()=>cuentaDlg.close();
if(cuentaLoginBtn)cuentaLoginBtn.onclick=async()=>{
  if(!navigator?.onLine){if(cuentaNota)cuentaNota.textContent='Sin conexión a internet.';return;}
  cuentaLoginBtn.disabled=true;
  if(cuentaNota)cuentaNota.textContent='Abriendo selector de Google…';
  try{
    const {entrarConGoogle,cerrarSesionGoogle}=await import('./connectors/nube.mjs');
    if(cuentaBtn?.dataset?.activo==='1'){await cerrarSesionGoogle().catch(()=>{});}
    const u=await entrarConGoogle();
    if(u){
      try{localStorage.setItem('pyrorig_modo','google');localStorage.removeItem('pyrorig_auth_pending');}catch{}
      if(acceso)acceso.hidden=true;
      await refrescarCuentaNube();
      aviso('Sesión Google activa · '+(u.email||'Conectado'));
    }else if(cuentaNota){cuentaNota.textContent='Redirigiendo a Google…';}
  }catch(e){
    if(cuentaNota)cuentaNota.textContent='Error Google: '+([e?.code,e?.message].filter(Boolean).join(' · ')||e);
  }finally{cuentaLoginBtn.disabled=false;}
};
if(cuentaSyncBtn)cuentaSyncBtn.onclick=()=>{if(cuentaDlg)cuentaDlg.close();ver('copies');if(syncNube)syncNube.click();};
if(cuentaShellBtn)cuentaShellBtn.onclick=()=>{
  if(typeof window==='undefined')return;
  const w=typeof window.open==='function'?window.open('/piro-shell','_blank','noopener'):null;
  if(!w&&typeof location!=='undefined')location.href='/piro-shell';
};
if(cuentaLogoutBtn)cuentaLogoutBtn.onclick=async()=>{
  cuentaLogoutBtn.disabled=true;
  if(cuentaNota)cuentaNota.textContent='Cerrando sesión…';
  try{
    const {cerrarSesionGoogle}=await import('./connectors/nube.mjs');
    await cerrarSesionGoogle();
    pintarCuentaEstado({conectado:false,offline:false});
    if(cuentaNota)cuentaNota.textContent='Sesión cerrada.';
    if(cuentaDlg)cuentaDlg.close();
    if(acceso)acceso.hidden=false;
    aviso('Sesión Google cerrada.');
  }catch(e){
    if(cuentaNota)cuentaNota.textContent='Error al cerrar: '+(e?.message||e);
  }finally{cuentaLogoutBtn.disabled=false;}
};
if(typeof localStorage!=='undefined'&&localStorage.getItem('pyrorig_modo')==='google'&&navigator?.onLine){
  refrescarCuentaNube().catch(()=>{});
}
