import {actuar} from './actuacion.mjs';
import {editarCuerpo} from "./cuerpo.mjs";
import {editarRostro} from './rostro.mjs';
import {esqueleto} from './esqueleto.mjs';
import {$} from './dom.mjs';
import {nuevo,marcar} from '../factory/personajes.mjs';
import {pivotes,vistas} from '../factory/catalogo.mjs';

function boton(t,accion){
  const b=document.createElement('button');
  b.textContent=t;b.onclick=accion;
  return b;
}
function seleccionar(b,v){b.setAttribute('aria-pressed',String(v))}
function rotulo(s){return s.replace(/Del$/,' delantero').replace(/Tras$/,' trasero').replace('muneca','muñeca').replace('mandibula','mandíbula').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())}

export function montarElenco({leer,guardar}){
  const d=$('#elenco'),aviso=$('#avisoActor'),plano=$('#plano');
  let datos,f,angulo,indice,urls=[],ocupado=false;
  const vista=()=>f.vistas.find(v=>v.k===angulo);
  $('#caraAbrir').onclick=()=>editarRostro(vista(),datos.fotos,f.boca==='hocico',()=>{aviso.textContent='Rostro aplicado. Guarda el personaje.'});
  $('#actuarAbrir').onclick=()=>actuar(vista(),datos.fotos,f.boca==='hocico',()=>{aviso.textContent='Actuación aplicada. Guarda el personaje.'},aviso);
  $("#cuerpoAbrir").onclick=()=>editarCuerpo(vista(),datos.fotos,()=>{aviso.textContent="Movimiento aplicado. Guarda el personaje."});
  function liberar(){for(const url of urls)URL.revokeObjectURL(url);urls=[]}
  function imagen(blob){const u=URL.createObjectURL(blob);urls.push(u);return u}
  d.onclose=()=>{liberar();datos=f=null};
  d.oncancel=e=>{if(ocupado)e.preventDefault()};
  $('#salFicha').onclick=()=>{if(!ocupado)d.close()};
  $('#abrirElenco').onclick=async()=>{
    if(ocupado)return;
    ocupado=true;
    try{
      datos=await leer();
      aviso.textContent='';$('#reparto').hidden=false;$('#ficha').hidden=true;
      $('#reparto').replaceChildren(boton('+ Crear personaje',()=>editar(nuevo())),
        ...datos.lista.map(p=>boton(p.nombre+' · '+p.vistas.length+' vistas',()=>editar(structuredClone(p)))));
      d.showModal();
    }catch(e){$('#progress').textContent=e.message}finally{ocupado=false}
  };
  function boca(k){
    f.boca=k;
    for(const t of ['plana','hocico'])seleccionar($('#'+t),k===t);
    $('#guiaBoca').textContent=k==='hocico'?'Conserva la trufa fija y separa la mandíbula móvil.':'Usa la misma referencia para todas las formas de la boca.';
  }
  for(const t of ['plana','hocico'])$('#'+t).onclick=()=>boca(t);
  function pestana(mapa){
    $('#identidad').hidden=mapa;$('#vistasActor').hidden=!mapa;
    seleccionar($('#datosFicha'),!mapa);seleccionar($('#mapaFicha'),mapa);
    if(mapa)dibujar();
  }
  $('#datosFicha').onclick=()=>pestana(false);
  $('#mapaFicha').onclick=()=>pestana(true);
  function editar(p){
    f=p;angulo=f.vistas[0]?.k||vistas[0];indice=0;
    $('#actorNombre').value=f.nombre;$('#rasgos').value=f.rasgos;
    $('#reparto').hidden=true;$('#ficha').hidden=false;
    boca(f.boca);pestana(false);
  }
  function dibujar(){
    liberar();
    $('#angulos').replaceChildren(...vistas.map(k=>{
      const b=boton(rotulo(k)+(f.vistas.some(v=>v.k===k)?' •':''),()=>{angulo=k;dibujar()});
      seleccionar(b,k===angulo);return b;
    }));
    const activo=$('#angulos').querySelector('[aria-pressed=true]');
    if(activo)$('#angulos').scrollLeft=activo.offsetLeft-$('#angulos').offsetLeft-12;
    const v=vista(),lista=$('#elegirFoto');
    lista.hidden=!!v;$('#colocar').hidden=!v;$('#opcionesP').hidden=true;
    lista.replaceChildren();
    if(!v){
      if(!datos.fotos.length)lista.textContent='Guarda tu ficha y añade una imagen en Piezas.';
      else for(const p of datos.fotos){
        const b=boton(p.nombre,()=>{
          f.vistas.push({k:angulo,pieza:p.clave||p.sha,w:p.w,h:p.h,puntos:[]});dibujar();
        });
        const img=new Image();img.alt='';img.src=imagen(p.mini);b.prepend(img);lista.append(b);
      }
      return;
    }
    const foto=datos.fotos.find(p=>(p.clave||p.sha)===v.pieza);
    $('#modelo').src=imagen(foto.original);
    pintar();
  }
  function pintar(){
    const v=vista(),k=pivotes[indice];
    $('#articulacion').textContent=rotulo(k)+' ▾';
    $('#leyenda').textContent=v.puntos.length+' / '+pivotes.length+' · Toca la imagen o arrastra para ajustar.';
    $('#quitarP').disabled=!v.puntos.some(p=>p.k===k);
    $('#puntos').replaceChildren(esqueleto(v),...v.puntos.map(p=>{
      const i=document.createElement('i');i.className=p.k===k?'activo':'';
      i.style.left=(p.x+.5)*100/v.w+'%';i.style.top=(p.y+.5)*100/v.h+'%';return i;
    }));
  }
  function elegir(i){indice=(i+pivotes.length)%pivotes.length;$('#opcionesP').hidden=true;pintar()}
  $('#pAnterior').onclick=()=>elegir(indice-1);
  $('#pProximo').onclick=()=>elegir(indice+1);
  $('#articulacion').onclick=()=>{
    const l=$('#opcionesP');l.hidden=!l.hidden;
    l.replaceChildren(...pivotes.map((k,i)=>boton((vista().puntos.some(p=>p.k===k)?'✓ ':'')+rotulo(k),()=>elegir(i))));
  };
  function mover(e){
    const r=plano.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const lim=n=>Math.max(0,Math.min(1,n));
    marcar(vista(),pivotes[indice],lim((e.clientX-r.left)/r.width),lim((e.clientY-r.top)/r.height));pintar();
  }
  plano.onpointerdown=e=>{if(e.isPrimary&&e.button===0){plano.setPointerCapture(e.pointerId);mover(e)}};
  plano.onpointermove=e=>{if(plano.hasPointerCapture(e.pointerId))mover(e)};
  $('#quitarP').onclick=()=>{const v=vista();v.puntos=v.puntos.filter(p=>p.k!==pivotes[indice]);pintar()};
  $('#soltar').onclick=()=>{f.vistas=f.vistas.filter(v=>v.k!==angulo);dibujar()};
  $('#guardarActor').onclick=async()=>{
    if(ocupado)return;
    f.nombre=$('#actorNombre').value.trim();f.rasgos=$('#rasgos').value.trim();
    ocupado=true;$('#ficha').inert=true;
    try{
      const lista=datos.lista.filter(x=>x.id!==f.id);
      await guardar(datos.id,datos.rev,[...lista,structuredClone(f)]);
      d.close();
    }catch(e){aviso.textContent=e.message}
    finally{ocupado=false;$('#ficha').inert=false}
  };
}
