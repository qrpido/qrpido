import {verificarIntersticialSesion} from './ui/anuncio.mjs';
import {PLANTILLAS_PROYECTO} from './storage/proyecto.mjs';
import {editarEscenas} from "./ui/escenas.mjs";
import {guardarEscenas} from "./storage/local.mjs";
import {montarElenco} from './ui/personajes.mjs';
import {guardarElenco} from './storage/local.mjs';
import { montarRegistro } from './ui/registro.mjs';
import { obra, filtrar } from './core/obras.mjs';
import { conectar, abrir, guardar, listar, listarObras, agregar, agregarOReemplazarPorNombre, guardarObraNube, eliminarObraLocal } from './storage/local.mjs';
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
  if(!actual&&!['home','copies'].includes(v)){
    aviso('Primero crea o abre una obra.');
    $('#creation').showModal();
    v='home';
  }
  vista=v;
  for(const panel of document.querySelectorAll('main > section'))panel.hidden=panel.id!==v;
  for(const label of document.querySelectorAll('[data-obra]'))label.textContent=actual?.nombre||'';
  const tab=['story','copies'].includes(v)?'home':v;
  for(const b of botones)b.setAttribute('aria-current',String(b.dataset.v===tab));
  $('main').scrollTop=0;
  if(typeof window!=='undefined'){
    const st={modulo:vista,obra:actual?.nombre||'',escena:'',frame:0,personaje:''};
    window.PYRORIG_STATE=st;window.GEOKATU_APP_CONTEXT=()=>st;
  }
}
botones.forEach(b=>b.onclick=()=>ver(b.dataset.v));
const toolsPanel=$('#toolsPanel');
$('#studioMenu').onclick=()=>toolsPanel.showModal();
toolsPanel.addEventListener('click',e=>{
  if(e.target.closest('button')&& !e.target.closest('#langBtn'))toolsPanel.close();
},true);
for(const b of document.querySelectorAll('[data-open]'))b.onclick=()=>$('#'+b.dataset.open).click();
for(const b of document.querySelectorAll('[data-format]'))b.onclick=()=>abrirEditor(b.dataset.format);
const buscarPieza=$('#findPiece');
buscarPieza.oninput=()=>{
  let n=0;
  for(const b of $('#gallery').children){
    b.hidden=!b.textContent.toLowerCase().includes(buscarPieza.value.trim().toLowerCase());
    if(!b.hidden)n++;
  }
  $('#matches').hidden=!buscarPieza.value.trim();
  $('#matches').textContent=n+' coincidencias';
};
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
  asegurarBtnBorrarLocal();
}
function asegurarBtnBorrarLocal(){
  const homeSec=$('#home');
  if(!homeSec||typeof homeSec.querySelector!=='function'||typeof document.createElement!=='function')return;
  let bDel=homeSec.querySelector('#borrarLocalBtn');
  if(!bDel){
    bDel=document.createElement('button');
    bDel.id='borrarLocalBtn';bDel.type='button';
    bDel.className='wide';
    bDel.textContent='Eliminar copia local…';
    bDel.onclick=()=>abrirModalBorrarLocal();
    homeSec.append(bDel);
  }
  bDel.hidden=!obras.length;
}
function abrirModalBorrarLocal(){
  if(!db||!obras.length)return;
  const dlg=document.createElement('dialog');
  dlg.id='borrarLocalDlg';
  dlg.setAttribute('aria-label','Eliminar copia local');
  const mk=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const head=mk(dlg,'div','','row');
  mk(head,'h2','Eliminar copia local');
  const bC=mk(head,'button','Cerrar');bC.type='button';bC.onclick=()=>dlg.close();
  const stat=mk(dlg,'output','Elige la obra local a eliminar. Las obras en la nube no se ven afectadas.','bv-stat');
  const body=mk(dlg,'div','','bv-body');
  let armada='';
  function render(){
    body.replaceChildren();
    if(!obras.length){mk(body,'small','No quedan obras locales.');return;}
    for(const ob of obras){
      const box=mk(body,'div','','row acct-box');
      const info=mk(box,'div','');info.style.display='grid';info.style.gap='2px';
      mk(info,'strong',ob.nombre);
      mk(info,'small',(ob.id===actual?.id?'Abierta actualmente · ':'')+(ob.nube?.id?'También en nube ('+ob.nube.id+')':'Solo en este dispositivo'));
      const b=mk(box,'button',armada===ob.id?'Confirmar borrado':'Eliminar','acct-danger');
      b.type='button';
      b.onclick=async()=>{
        if(armada!==ob.id){
          armada=ob.id;
          stat.textContent='Toca "Confirmar borrado" para eliminar "'+ob.nombre+'" de este dispositivo.';
          render();return;
        }
        b.disabled=true;
        try{
          const res=await eliminarObraLocal(db,ob.id);
          obras=res.lista.sort((a,b2)=>b2.creada-a.creada);
          if(res.borradaActiva||actual?.id===ob.id){
            actual=null;prev=null;nota.value='';
            $('#title').textContent='Mis obras';
            $('#saveCard').hidden=true;
            ver('home');
          }
          armada='';pintar();render();
          stat.textContent='Copia local "'+ob.nombre+'" eliminada del dispositivo.';
          aviso('Copia local eliminada: '+ob.nombre);
        }catch(e){stat.textContent='Error: '+(e?.message||e);b.disabled=false;}
      };
    }
  }
  dlg.onclose=()=>dlg.remove();
  document.body.append(dlg);render();dlg.showModal();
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
      if($('#proyMetaTag'))$('#proyMetaTag').textContent=actual?.meta?((PLANTILLAS_PROYECTO.find(x=>x.id===actual.meta.tipo)?.nombre||actual.meta.tipo)+' · '+actual.meta.formato+(actual.meta.bilingue?' · ES/EN':'')):'';
      if($('#traerCambiosBtn'))$('#traerCambiosBtn').hidden=!actual?.nube?.id;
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
      ($('#crearObraBtn')||$('#creation button.primary')).disabled=$('#file').disabled=false;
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
  if(nombre){const o=obra(nombre,metaBrief.trim());o.meta=leerMetaCreacion();metaBrief='';pintarOpcionesProyecto();navegar(o.id,o);}
};
$('#close').onclick=()=>$('#photo').close();
const configurarRegistro=montarRegistro({contexto:()=>({db,actual}),mostrarPiezas});
const urls=[];
let generacion=0;
async function mostrarPiezas(){
  const turno=++generacion;
  $('#gallery').replaceChildren();buscarPieza.value='';buscarPieza.hidden=$('#matches').hidden=true;
  for(const url of urls.splice(0))URL.revokeObjectURL(url);
  if(!actual)return;
  const fotos=await listar(db,actual.id);
  if(turno!==generacion)return;
  buscarPieza.hidden=fotos.length<2;$('#count').textContent=fotos.length;$('#empty').hidden=!!fotos.length;
  for(const p of fotos){
    const b=document.createElement('button'),img=new Image(),info=document.createElement('small');
    img.alt='';img.src=URL.createObjectURL(p.mini);urls.push(img.src);
    info.textContent=p.w+' × '+p.h+(p.rig?' · Pivote '+p.rig.pivote.x+', '+p.rig.pivote.y:'');
    const lblP=String(p.nombre||'').replace(/\.(png|jpe?g|webp)$/i,'')||p.nombre;
    b.title=p.nombre;
    b.append(img,lblP,info);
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
  let nuevas=0,reemplazadas=0,repetidas=0,fallos=0,ultimo='';
  try{
    for(const f of archivos){
      $('#progress').textContent='Importando '+f.name;
      try{
        const r=await agregarOReemplazarPorNombre(db,actual.id,await preparar(f,f.name),{reemplazarPorNombre:true});
        if(r.estado==='reemplazada'){reemplazadas++;if(r.obra)actual=r.obra;}
        else if(r.estado==='nueva')nuevas++;
        else repetidas++;
      }catch(err){fallos++;ultimo=err.message}
    }
    await mostrarPiezas();
    $('#progress').textContent=nuevas+' nuevas · '+reemplazadas+' reemplazadas · '+repetidas+' repetidas · '+fallos+' errores. '+ultimo;
  }catch(e){error(e)}finally{bloqueado=false;$('#camera').disabled=$('#images').disabled=false}
};
$('#test').onclick=async()=>{
  $('#test').disabled=true;$('#log').textContent='Probando…';
  try{$('#log').textContent=await (await import('./tests/diagnostico.mjs')).prueba()}catch(e){$('#log').textContent='LOTE07_ERROR '+e.message}
  finally{$('#test').disabled=false}
};

const contexto=()=>({db,actual,bloqueado,vista});
const iniciarFab=montarFabrica({contexto,mostrarPiezas});
montarCopias({nota,contexto,ocupar:v=>{bloqueado=v},navegar,ver,error});
montarTareas({nota,contexto});
let listoDbResolve;
const dbListo=new Promise(r=>{listoDbResolve=r;});
conectar('pyrorig-local').then(d=>{db=d;listoDbResolve(d);navegar()}).catch(error);

montarElenco({
  guardarPieza:(id,p)=>encolar(async()=>{
    if(bloqueado||actual?.id!==id)throw Error('La obra cambió.');
    await agregar(db,id,p);await mostrarPiezas();
  }),
  reemplazarPieza:(id,p)=>encolar(async()=>{
    if(bloqueado||actual?.id!==id)throw Error('La obra cambió.');
    const r=await agregarOReemplazarPorNombre(db,id,p,{reemplazarPorNombre:true});
    if(r.obra)actual=r.obra;
    await mostrarPiezas();
    return r;
  }),
  leer:()=>encolar(async()=>{
    if(bloqueado||!actual||actual.idea!==nota.value)throw Error('Espera a que se guarde la obra.');
    const {id,rev=0,elenco=[]}=actual;
    return {id,rev,lista:elenco,fotos:await listar(db,id)};
  }),
  guardar:(id,rev,lista)=>encolar(async()=>{
    if(bloqueado||actual?.id!==id||(actual.rev??0)!==rev)throw Error('La obra cambió. Vuelve a abrir la ficha.');
    actual=await guardarElenco(db,actual,lista);
    aviso('Personaje guardado · revisión '+actual.rev);return actual.rev;
  })
});

$('#abrirEscena').onclick=()=>abrirEditor();
function abrirEditor(formato){return encolar(async()=>{
  if(bloqueado||!actual||actual.idea!==nota.value)throw Error('Espera a que se guarde la obra.');
  const base=actual,fotos=await listar(db,base.id);
  if(bloqueado||actual!==base)return;
  editarEscenas(base,fotos,(lista,elencoReparado,vocesObra)=>encolar(async()=>{
    if(bloqueado||actual!==base)throw Error('La obra cambió. Vuelve a abrir el escenario.');
    actual=await guardarEscenas(db,base,lista,elencoReparado,vocesObra);
    aviso('Escenarios guardados · revisión '+actual.rev);
  }),formato);
});}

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
      iniciarSincronizacionViva(u).catch(()=>{});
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
    const proys=Array.isArray(res.proyectos)&&res.proyectos.length
      ? res.proyectos
      : (res.personajes.length?[{docId:'nube',nombre:'PIRO Nube ('+res.personajes.length+')',resumen:'',personajes:res.personajes,escenas:[]}]:[]);
    if(!proys.length){
      if(nubeInfo)nubeInfo.textContent='Conectado ('+res.email+'), sin proyectos en Pirobonianos_EDT.';
      return;
    }
    const {cargarBlobRecurso}=await import('./storage/proyecto.mjs');
    let totalPers=0,totalImgs=0;
    for(let k=0;k<proys.length;k++){
      const pr=proys[k];
      if(nubeInfo)nubeInfo.textContent='Importando obra '+(k+1)+'/'+proys.length+': '+pr.nombre+'…';
      const o=importarLegadoPiro({tipo_doc:'biblioteca',meta_proyecto:{nombre:pr.nombre},personajes:pr.personajes});
      if(pr.resumen)o.historia=pr.resumen+'\n\n'+(o.historia||'');
      if(Array.isArray(pr.escenas)&&pr.escenas.length)o.escenas=pr.escenas;
      const items=[];
      for(let i=0;i<Math.min(pr.personajes.length,o.elenco.length);i++){
        const urls=pr.personajes[i]._imgs||[];
        for(let j=0;j<Math.min(urls.length,6)&&items.length<40;j++){
          if(nubeInfo)nubeInfo.textContent='Obra '+(k+1)+'/'+proys.length+' · PNG '+(totalImgs+1)+' ('+o.elenco[i].nombre+')…';
          try{
            const b=await cargarBlobRecurso(urls[j],'image/png');
            if(!b||!b.size)continue;
            const p=await preparar(b,o.elenco[i].nombre+'_'+(j+1)+'.png');
            if(!items.some(x=>x.sha===p.sha))items.push(p);
            if(!o.elenco[i].vistas.length)o.elenco[i].vistas.push({k:'tres_cuartos',pieza:p.clave||p.sha,w:p.w,h:p.h,puntos:[]});
            totalImgs++;
          }catch{}
        }
      }
      totalPers+=o.elenco.length;
      await navegar(o.id,o,items);
    }
    ver('home');
    if(nubeInfo)nubeInfo.textContent='Importadas '+proys.length+' obra(s), '+totalPers+' personaje(s) y '+totalImgs+' PNG desde Pirobonianos_EDT ('+res.email+').';
    aviso('Nube PIRO: '+proys.length+' obras · '+totalPers+' personajes · '+totalImgs+' PNG');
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
        iniciarSincronizacionViva(u).catch(()=>{});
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
    if(est.conectado)iniciarSincronizacionViva(est).catch(()=>{});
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
    if(cuentaBtn?.dataset?.activo==='1'){detenerSincronizacionViva();await cerrarSesionGoogle().catch(()=>{});}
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
    detenerSincronizacionViva();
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

const abrirBoveda=()=>{
  const dlg=$('#boveda');
  if(!dlg)return;
  if(cuentaDlg?.open)cuentaDlg.close();
  import('./ui/boveda.mjs').then(m=>m.abrirBovedaIA(dlg,{aviso})).catch(e=>aviso('Error Bóveda IA: '+(e?.message||e),true));
};
if($('#cuentaApisBtn'))$('#cuentaApisBtn').onclick=abrirBoveda;
if($('#homeApis'))$('#homeApis').onclick=abrirBoveda;

let metaTipo='prueba',metaFmt='9:16',metaBil=false,metaEstilo=PLANTILLAS_PROYECTO[0].estilo,metaBrief='';
function pintarOpcionesProyecto(){
  const cont=$('#proyOpciones');
  if(!cont)return;
  cont.replaceChildren();
  const mk=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  mk(cont,'small','TIPO DE PROYECTO AUDIOVISUAL','bv-lbl');
  const rT=mk(cont,'div','','bv-chips');
  for(const pl of PLANTILLAS_PROYECTO){
    const b=mk(rT,'button',pl.nombre,'bv-chip');b.type='button';
    b.setAttribute('aria-pressed',String(metaTipo===pl.id));
    b.onclick=()=>{metaTipo=pl.id;metaFmt=pl.formato;metaBil=pl.bilingue;metaEstilo=pl.estilo;pintarOpcionesProyecto();};
  }
  mk(cont,'small','FORMATO Y SALIDA','bv-lbl');
  const rF=mk(cont,'div','','bv-chips');
  for(const f of ['9:16','16:9','1:1']){
    const b=mk(rF,'button',f,'bv-chip');b.type='button';
    b.setAttribute('aria-pressed',String(metaFmt===f));
    b.onclick=()=>{metaFmt=f;pintarOpcionesProyecto();};
  }
  const bBil=mk(rF,'button','Bilingüe ES/EN','bv-chip');bBil.type='button';
  bBil.setAttribute('aria-pressed',String(metaBil));
  bBil.onclick=()=>{metaBil=!metaBil;pintarOpcionesProyecto();};
  mk(cont,'small','ESTILO VISUAL MAESTRO (PARA IA)','bv-lbl');
  const ta=mk(cont,'textarea');ta.value=metaEstilo;ta.placeholder='Describe el estilo visual para mantener coherencia…';
  ta.oninput=()=>{metaEstilo=ta.value;};
  mk(cont,'small','¿QUÉ QUIERES CONSTRUIR? (IDEA, PERSONAJES Y ESCENARIOS)','bv-lbl');
  const tb=mk(cont,'textarea');tb.value=metaBrief;tb.placeholder='Ej: Una serie de comedia con 3 personajes y 2 escenarios, primer corto de 15 segundos…';
  tb.oninput=()=>{metaBrief=tb.value;};
}
function leerMetaCreacion(){
  return {tipo:metaTipo,formato:metaFmt,bilingue:metaBil,estilo:String(metaEstilo||'').trim().slice(0,800)};
}
pintarOpcionesProyecto();

const genGuionBtn=$('#genGuionIa');
if(genGuionBtn)genGuionBtn.onclick=async()=>{
  if(!actual)return;
  if(!navigator?.onLine){aviso('Sin conexión para generar guion IA.',true);return;}
  genGuionBtn.disabled=true;
  aviso('Generando guion IA en servidor…');
  try{
    const {generarGuionIA}=await import('./connectors/boveda-ia.mjs');
    const r=await generarGuionIA({titulo:actual.nombre,meta:actual.meta,idea:nota.value,elenco:actual.elenco||[]});
    nota.value=(nota.value.trim()?nota.value.trim()+'\n\n--- GUION IA ('+r.proveedor+') ---\n':'')+r.texto;
    nota.oninput();
    aviso('Guion IA generado ('+r.proveedor+').');
  }catch(e){aviso('Guion IA: '+(e?.message||e),true);}
  finally{genGuionBtn.disabled=false;}
};

const abrirBuzon=async()=>{
  if(!actual){aviso('Primero crea o abre un proyecto para hidratar PNGs.');$('#creation')?.showModal();return;}
  const dlg=$('#buzon');
  if(!dlg)return;
  if(cuentaDlg?.open)cuentaDlg.close();
  try{
    const {abrirBuzonDrive}=await import('./ui/buzon.mjs');
    if(typeof window!=='undefined'){
      const st={modulo:'buzon_drive',obra:actual?.nombre||'',escena:'',frame:0,personaje:''};
      window.PYRORIG_STATE=st;window.GEOKATU_APP_CONTEXT=()=>st;
    }
    abrirBuzonDrive(dlg,{
      obraActual:actual,aviso,
      irAPersonajes:()=>abrirModulo('#abrirElenco'),
      importarBlob:async(blob,nombre,{reemplazarPorNombre=true}={})=>{
        const p=await preparar(blob,nombre);
        const r=await agregarOReemplazarPorNombre(db,actual.id,p,{reemplazarPorNombre});
        if(r.obra)actual=r.obra;
        await mostrarPiezas();
        return r;
      }
    });
  }catch(e){aviso('Error Buzón Drive: '+(e?.message||e),true);}
};
if($('#abrirBuzonBtn'))$('#abrirBuzonBtn').onclick=abrirBuzon;
if($('#cuentaBuzonBtn'))$('#cuentaBuzonBtn').onclick=abrirBuzon;
if($('#homeBuzon'))$('#homeBuzon').onclick=abrirBuzon;

const genImgBtn=$('#genImgIa');
if(genImgBtn)genImgBtn.onclick=()=>{
  if(!actual)return;
  const dlg=$('#imgIaDlg');
  if(!dlg)return;
  dlg.replaceChildren();
  const mk=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const cab=mk(dlg,'div','','row');
  mk(cab,'h2','Generar Imagen IA');
  const xB=mk(cab,'button','Cerrar');xB.type='button';xB.onclick=()=>dlg.close();
  const body=mk(dlg,'div','','bv-body');
  mk(body,'small','DESCRIPCIÓN DE LA PIEZA O FONDO','bv-lbl');
  const pInp=mk(body,'textarea');pInp.placeholder='Ej: Fondo de oficina futurista de noche, plano general…';
  const nInp=mk(body,'input');nInp.placeholder='Nombre de la pieza (ej. fondo_oficina.png)';
  let usarEst=Boolean(actual.meta?.estilo);
  const bEst=mk(body,'button','Aplicar Estilo Visual del proyecto','bv-chip');bEst.type='button';
  bEst.setAttribute('aria-pressed',String(usarEst));
  bEst.onclick=()=>{usarEst=!usarEst;bEst.setAttribute('aria-pressed',String(usarEst));};
  const st=mk(body,'output','','bv-stat');
  const go=mk(body,'button','Generar y guardar en Piezas','primary wide');go.type='button';
  go.onclick=async()=>{
    if(!navigator?.onLine){st.textContent='Sin conexión a internet.';return;}
    go.disabled=true;st.textContent='Generando imagen IA en servidor…';
    try{
      const {generarImagenIA}=await import('./connectors/boveda-ia.mjs');
      const r=await generarImagenIA({prompt:pInp.value,formato:actual.meta?.formato||'9:16',estilo:usarEst?(actual.meta?.estilo||''):''});
      const nomArc=(nInp.value.trim()||'ia_'+Date.now().toString(36)).replace(/\.png$/i,'')+'.png';
      const p=await preparar(r.blob,nomArc);
      await agregar(db,actual.id,p);
      await mostrarPiezas();
      aviso('Imagen IA guardada en Piezas ('+r.proveedor+').');
      dlg.close();
    }catch(e){st.textContent='Error imagen IA: '+(e?.message||e);}
    finally{go.disabled=false;}
  };
  dlg.showModal();
};

const abrirCompartir=async()=>{
  if(!actual){aviso('Abre o crea una obra para compartirla.');$('#creation')?.showModal();return;}
  const dlg=$('#compartir');
  if(!dlg)return;
  let itemsAct=await listar(db,actual.id);
  try{
    const {abrirModalCompartir}=await import('./ui/compartir.mjs');
    abrirModalCompartir(dlg,{
      obtenerContexto:()=>({obraActual:actual,items:itemsAct}),
      onSincronizado:async(nube)=>{
        actual={...actual,nube};
        await guardarObraNube(db,actual,[]);
        itemsAct=await listar(db,actual.id);
        obras=obras.map(x=>x.id===actual.id?actual:x);
        pintar();
      },
      onTraerRemoto:async(pack)=>{
        await guardarObraNube(db,pack.o,pack.items);
        if(actual)nota.value=actual.idea;
        await navegar(pack.o.id);
        itemsAct=await listar(db,actual.id);
      },
      aviso
    });
  }catch(e){aviso('Error Compartir: '+(e?.message||e),true);}
};
if($('#compartirBtn'))$('#compartirBtn').onclick=abrirCompartir;

const abrirNubeCompartida=async()=>{
  const dlg=$('#nubeListaDlg');
  if(!dlg)return;
  if(cuentaDlg?.open)cuentaDlg.close();
  try{
    const {abrirExploradorCompartidos}=await import('./ui/compartir.mjs');
    abrirExploradorCompartidos(dlg,{
      onAbrirProyecto:async(pack)=>{
        await guardarObraNube(db,pack.o,pack.items);
        if(actual)nota.value=actual.idea;
        await navegar(pack.o.id);
      },
      aviso
    });
  }catch(e){aviso('Error Nube compartida: '+(e?.message||e),true);}
};
if($('#homeCompartidos'))$('#homeCompartidos').onclick=abrirNubeCompartida;
if($('#cuentaCompartidosBtn'))$('#cuentaCompartidosBtn').onclick=abrirNubeCompartida;

const abrirPromptIa=async()=>{
  if(!actual){aviso('Primero crea o abre un proyecto.');$('#creation')?.showModal();return;}
  const dlg=$('#promptMaestroDlg');
  if(!dlg)return;
  let itemsAct=await listar(db,actual.id);
  try{
    const {abrirPromptMaestro}=await import('./ui/prompt-maestro.mjs');
    abrirPromptMaestro(dlg,{
      obtenerContexto:()=>({obraActual:actual,items:itemsAct}),
      onSincronizado:async(nube)=>{
        actual={...actual,nube};
        await guardarObraNube(db,actual,[]);
        if($('#traerCambiosBtn'))$('#traerCambiosBtn').hidden=!actual?.nube?.id;
        obras=obras.map(x=>x.id===actual.id?actual:x);
        pintar();
      },
      aviso
    });
  }catch(e){aviso('Error Prompt IA: '+(e?.message||e),true);}
};
if($('#promptIaBtn'))$('#promptIaBtn').onclick=abrirPromptIa;

const traerBtn=$('#traerCambiosBtn');
if(traerBtn)traerBtn.onclick=async()=>{
  if(!actual?.nube?.id)return;
  if(!navigator?.onLine){aviso('Sin conexión a internet.',true);return;}
  traerBtn.disabled=true;aviso('Trayendo cambios de tu agente IA…');
  try{
    const {abrirProyectoCompartidoNube}=await import('./connectors/compartido.mjs');
    const pack=await abrirProyectoCompartidoNube(actual.nube.id,{localId:actual.id,revLocal:(actual.rev??0)+1,onEstado:m=>aviso(m)});
    await guardarObraNube(db,pack.o,pack.items);
    nota.value=actual.idea;
    await navegar(pack.o.id);
    aviso('Actualizado desde nube · rev '+pack.nube.rev+' ('+pack.items.length+' piezas).');
  }catch(e){aviso('Error trayendo cambios: '+(e?.message||e),true);}
  finally{traerBtn.disabled=false;}
};

let syncOff=null,syncUid='',syncCola=Promise.resolve(),obraPendienteLive=null;
const DIALOGOS_EDICION=['#elenco','#escena','#fab','#rostro','#cuerpo','#actuar','#escultor3d','#calibrador'];
function dialogoEdicionAbierto(){
  const directo=DIALOGOS_EDICION.map(s=>$(s)).find(d=>d&&d.open);
  if(directo)return directo;
  return typeof document!=='undefined'&&typeof document.querySelector==='function'?document.querySelector('dialog[open]'):null;
}
function extraerMapaVoces(elenco){
  const m=new Map();
  for(const act of (Array.isArray(elenco)?elenco:[])){
    for(const v of (Array.isArray(act.vistas)?act.vistas:[])){
      const sha=v?.rostro?.vozRef?.sha,voz=v?.rostro?.voz;
      if(sha&&voz&&typeof voz.arrayBuffer==='function')m.set(sha,voz);
    }
  }
  return m;
}
async function hidratarActualEnVivo(guardada,origenTxt='nube'){
  const sinGuardar=Boolean(actual&&actual.idea!==nota.value);
  const dlg=dialogoEdicionAbierto();
  if(sinGuardar||dlg){
    obraPendienteLive=guardada;
    if(dlg&&!dlg.dataset.liveHook){
      dlg.dataset.liveHook='1';
      dlg.addEventListener('close',()=>{
        delete dlg.dataset.liveHook;
        const p=obraPendienteLive;obraPendienteLive=null;
        if(p&&actual?.id===p.id)hidratarActualEnVivo(p,'nube').catch(()=>{});
      },{once:true});
    }
    aviso('Cambios en la nube (rev '+(guardada.nube?.rev||1)+') · cierra el editor para reflejarlos.');
    return;
  }
  actual=guardada;
  $('#title').textContent=actual.nombre||'Mis obras';
  if($('#proyMetaTag'))$('#proyMetaTag').textContent=actual.meta?((PLANTILLAS_PROYECTO.find(x=>x.id===actual.meta.tipo)?.nombre||actual.meta.tipo)+' · '+actual.meta.formato+(actual.meta.bilingue?' · ES/EN':'')):'';
  if($('#traerCambiosBtn'))$('#traerCambiosBtn').hidden=!actual.nube?.id;
  $('#saveCard').hidden=false;
  $('#saveName').textContent=$('#work').textContent=actual.nombre||'';
  for(const label of document.querySelectorAll('[data-obra]'))label.textContent=actual.nombre||'';
  nota.value=actual.idea||'';
  await mostrarPiezas();
  aviso('Sincronizado en vivo ('+origenTxt+') · rev '+(actual.nube?.rev||1));
}
function detenerSincronizacionViva(){
  if(syncOff){try{syncOff();}catch{}}
  syncOff=null;syncUid='';obraPendienteLive=null;
}
async function iniciarSincronizacionViva(u){
  if(!navigator?.onLine||typeof document==='undefined')return;
  const uid=u?.uid||'';
  if(uid&&syncUid===uid&&syncOff)return;
  detenerSincronizacionViva();
  const dbLocal=db||await dbListo;
  if(!dbLocal)return;
  try{
    const {observarProyectosCuentaNube,planearSincronizacionCuenta,abrirProyectoCompartidoNube}=await import('./connectors/compartido.mjs');
    syncUid=uid||'activo';
    syncOff=await observarProyectosCuentaNube({
      onProyectos:({uid:uidReal,proyectos})=>{
        if(uidReal)syncUid=uidReal;
        syncCola=syncCola.then(async()=>{
          const locales=await listarObras(dbLocal);
          const plan=planearSincronizacionCuenta({remotos:proyectos,locales});
          const pendientes=plan.filter(x=>x.accion==='crear'||x.accion==='actualizar');
          if(!pendientes.length)return;
          let nuevos=0,actu=0;
          for(let i=0;i<pendientes.length;i++){
            const item=pendientes[i];
            try{
              aviso('Sincronizando cuenta ('+(i+1)+'/'+pendientes.length+'): '+item.remoto.nombre+'…');
              const piezasLoc=item.local?await listar(dbLocal,item.localId):[];
              const vocesLoc=item.local?extraerMapaVoces(item.local.elenco):null;
              const pack=await abrirProyectoCompartidoNube(item.remoto.id,{
                localId:item.localId,
                revLocal:item.revLocal,
                piezasLocales:piezasLoc,
                vocesLocales:vocesLoc,
                docData:item.remoto._data,
                onEstado:m=>aviso('Sincronizando '+item.remoto.nombre+' · '+m)
              });
              const guardada=await guardarObraNube(dbLocal,pack.o,pack.items);
              if(item.accion==='crear')nuevos++;else actu++;
              const listaAct=await listarObras(dbLocal);
              obras=listaAct.sort((a,b)=>Number(b.id===actual?.id)-Number(a.id===actual?.id)||(b.nube?.actualizadoEn||b.creada||0)-(a.nube?.actualizadoEn||a.creada||0));
              pintar();
              if(actual?.id===guardada.id){
                await hidratarActualEnVivo(guardada,pack.nube?.actualizadoPor||'nube');
              }
            }catch(err){
              aviso('Aviso sync ('+item.remoto.nombre+'): '+(err?.message||err),true);
            }
          }
          if(!actual&&(nuevos||actu)){
            aviso('Cuenta sincronizada · '+obras.length+' obra(s) disponibles.');
          }
        }).catch(err=>aviso('Error sincronización en vivo: '+(err?.message||err),true));
      },
      onError:err=>aviso('Error escuchando nube: '+(err?.message||err),true)
    });
  }catch(e){
    syncOff=null;syncUid='';
  }
}

function programarIntersticialSeguro(){
  if(typeof window==='undefined'||typeof document==='undefined')return;
  const intentar=()=>{
    const abierto=typeof document.querySelector==='function'?document.querySelector('dialog[open]'):null;
    const gateVisible=Boolean($('#acceso')&&!$('#acceso').hidden);
    if(abierto){
      abierto.addEventListener('close',()=>setTimeout(intentar,900),{once:true});
      return;
    }
    if(gateVisible){setTimeout(intentar,2500);return;}
    verificarIntersticialSesion().catch(()=>{});
  };
  setTimeout(intentar,2200);
}
if(typeof window!=='undefined'&&typeof document!=='undefined'){
  window.addEventListener('pyrorig:nube-eliminada',async ev=>{
    const cid=ev?.detail?.cloudId;
    if(!cid||!db)return;
    const afectadas=obras.filter(o=>o?.nube?.id===cid);
    for(const ob of afectadas){
      const limpia={...ob};delete limpia.nube;
      await guardarObraNube(db,limpia,[]).catch(()=>{});
      if(actual?.id===ob.id){
        actual=limpia;
        if($('#traerCambiosBtn'))$('#traerCambiosBtn').hidden=true;
      }
    }
    obras=await listarObras(db);pintar();
  });
  programarIntersticialSeguro();
}

// __PYRORIG_AGENT_ADAPTER_V1__ · Control JSON directo de PYRORIG (0 DOM, 0 clics)
if (typeof window !== 'undefined') {
  const registrarPyrorigEnBus = (bus) => {
    if (!bus || typeof bus.registerModule !== 'function') return;
    bus.registerModule('pyrorig', {
      version: '1.1',
      descripcion: 'Control JSON vivo de obras, piezas PNG, escenas y auditoria geometrica en PYRORIG.',
      flagsRecomendados: ['PYRO', 'CREAR', 'ACTUALIZAR', 'CAPA_AJUSTE', 'LUZ_CAMARA', 'CHROMA_OK', 'AUDITAR', 'VERIFICADO'],
      opsMeta: {
        'obras.listar': { datos: 'ninguno', salida: 'Lista compacta de obras locales' },
        'obra.crear': { datos: '{ nombre, idea?, meta? }', salida: 'Crea y abre una obra local' },
        'obra.abrir': { datos: '{ id }', salida: 'Abre una obra local por id' },
        'obra.nota': { datos: '{ idea }', salida: 'Actualiza el guion/nota de la obra abierta con diff' },
        'vista.cambiar': { datos: '{ vista }', salida: 'Cambia vista (home, story, assets, copies)' },
        'piezas.listar': { datos: 'ninguno', salida: 'Lista metadatos de piezas PNG sin blobs pesados' },
        'escena.estado': { datos: 'ninguno', salida: 'Estado compacto de obra, escenas, elenco y contexto' },
        'escena.guardar': { datos: '{ escenas: Array }', salida: 'Guarda escenas estructuradas de la obra actual' },
        'escena.geometria': { datos: 'ninguno', salida: 'Metricas deterministas de canvas en vivo' }
      },
      state: () => ({
        conectado: Boolean(db),
        vista,
        totalObras: Array.isArray(obras) ? obras.length : 0,
        obraActual: actual ? {
          id: actual.id,
          nombre: actual.nombre,
          rev: actual.rev ?? 0,
          meta: actual.meta || null,
          escenas: Array.isArray(actual.escenas) ? actual.escenas.length : 0,
          elenco: Array.isArray(actual.elenco) ? actual.elenco.length : 0,
          nubeId: actual.nube?.id || null
        } : null,
        contexto: window.PYRORIG_STATE || {}
      }),
      handlers: {
        'obras.listar': async () => {
          const lista = db ? await listarObras(db) : obras;
          return {
            ok: true,
            resumen: (lista || []).map((o) => ({
              id: o.id,
              nombre: o.nombre,
              rev: o.rev ?? 0,
              meta: o.meta || null,
              abierta: Boolean(actual && actual.id === o.id)
            })),
            flags: ['PYRO', 'AUDITAR', 'VERIFICADO']
          };
        },
        'obra.crear': async (datos) => {
          const nombre = String(datos?.nombre || '').trim().slice(0, 120);
          if (!nombre) return { ok: false, resumen: { error: 'NOMBRE_REQUERIDO' } };
          const nuevaObra = obra(nombre, String(datos?.idea || '').trim());
          if (datos?.meta && typeof datos.meta === 'object') nuevaObra.meta = datos.meta;
          await navegar(nuevaObra.id, nuevaObra);
          return {
            ok: true,
            antes: { obraId: null },
            despues: { obraId: actual?.id || nuevaObra.id, nombre },
            resumen: { id: actual?.id || nuevaObra.id, nombre, rev: actual?.rev ?? 0 },
            flags: ['PYRO', 'CREAR', 'OFFLINE', 'VERIFICADO']
          };
        },
        'obra.abrir': async (datos) => {
          const id = String(datos?.id || '').trim();
          if (!id) return { ok: false, resumen: { error: 'ID_REQUERIDO' } };
          const previa = actual?.id || null;
          await navegar(id);
          return {
            ok: Boolean(actual && actual.id === id),
            antes: { obraId: previa },
            despues: { obraId: actual?.id || null },
            resumen: actual ? { id: actual.id, nombre: actual.nombre, rev: actual.rev ?? 0 } : { error: 'OBRA_NO_ENCONTRADA' },
            flags: ['PYRO', 'ACTUALIZAR', 'VERIFICADO']
          };
        },
        'obra.nota': async (datos) => {
          if (!actual || !db) return { ok: false, resumen: { error: 'SIN_OBRA_ABIERTA' } };
          const texto = String(datos?.idea ?? '');
          const antes = { ideaLen: (actual.idea || '').length, rev: actual.rev ?? 0 };
          if (actual.idea !== texto) {
            ({ actual, prev } = await guardar(db, actual, texto));
            if (nota) nota.value = actual.idea || '';
            if ($('#undo')) $('#undo').disabled = !prev;
            aviso('Guardado via JSON · revision ' + (actual.rev ?? 0));
          }
          const despues = { ideaLen: (actual.idea || '').length, rev: actual.rev ?? 0 };
          return {
            ok: true,
            antes,
            despues,
            resumen: { id: actual.id, rev: actual.rev ?? 0, ideaLen: despues.ideaLen },
            flags: ['PYRO', 'ACTUALIZAR', 'OFFLINE', 'AUTO_AGENTE']
          };
        },
        'vista.cambiar': (datos) => {
          const destino = String(datos?.vista || 'home').trim();
          const previa = vista;
          ver(destino);
          return {
            ok: true,
            antes: { vista: previa },
            despues: { vista },
            resumen: { vista },
            flags: ['PYRO', 'ACTUALIZAR', 'AUTO_AGENTE']
          };
        },
        'piezas.listar': async () => {
          if (!actual || !db) return { ok: false, resumen: { error: 'SIN_OBRA_ABIERTA' } };
          const fotos = await listar(db, actual.id);
          return {
            ok: true,
            resumen: {
              obraId: actual.id,
              total: fotos.length,
              piezas: fotos.map((f) => ({
                id: f.id,
                nombre: f.nombre || f.name || '',
                tipo: f.tipo || f.mime || (f.blob && f.blob.type) || '',
                bytes: f.bytes || (f.blob && f.blob.size) || 0,
                ancho: f.ancho || f.w || null,
                alto: f.alto || f.h || null
              }))
            },
            flags: ['PYRO', 'AUDITAR', 'VERIFICADO']
          };
        },
        'escena.estado': () => ({
          ok: true,
          resumen: {
            vista,
            obraId: actual?.id || null,
            obraNombre: actual?.nombre || '',
            escenas: Array.isArray(actual?.escenas) ? actual.escenas : [],
            elenco: Array.isArray(actual?.elenco) ? actual.elenco : [],
            contexto: window.PYRORIG_STATE || {}
          },
          flags: ['PYRO', 'AUDITAR', 'VERIFICADO']
        }),
        'escena.guardar': async (datos) => {
          if (!actual || !db) return { ok: false, resumen: { error: 'SIN_OBRA_ABIERTA' } };
          if (!Array.isArray(datos?.escenas)) return { ok: false, resumen: { error: 'ESCENAS_ARRAY_REQUERIDO' } };
          const antes = { totalEscenas: Array.isArray(actual.escenas) ? actual.escenas.length : 0 };
          await guardarEscenas(db, actual.id, datos.escenas);
          actual.escenas = datos.escenas;
          const despues = { totalEscenas: datos.escenas.length };
          return {
            ok: true,
            antes,
            despues,
            resumen: { obraId: actual.id, totalEscenas: despues.totalEscenas },
            flags: ['PYRO', 'CAPA_AJUSTE', 'OFFLINE', 'VERIFICADO']
          };
        },
        'escena.geometria': () => {
          const canvases = [...document.querySelectorAll('canvas')].map((c, idx) => {
            const r = c.getBoundingClientRect();
            return {
              indice: idx,
              id: c.id || null,
              anchoPx: c.width,
              altoPx: c.height,
              viewport: { w: Math.round(r.width), h: Math.round(r.height) }
            };
          });
          return {
            ok: true,
            resumen: { vista, totalCanvas: canvases.length, canvases },
            flags: ['PYRO', 'AUDITAR', 'VERIFICADO']
          };
        }
      }
    });
  };
  if (window.GEOKATU_AGENT) registrarPyrorigEnBus(window.GEOKATU_AGENT);
  else {
    window.__GEOKATU_AGENT_QUEUE__ = window.__GEOKATU_AGENT_QUEUE__ || [];
    window.__GEOKATU_AGENT_QUEUE__.push(registrarPyrorigEnBus);
  }
}
