import {indiceToma,marca,srt,validarMontaje} from '../core/montaje.mjs';
import {prepararCorto,reproducirVoces} from '../render/salida.mjs';
import {componerEscena} from '../render/escenas.mjs';
import {descargar} from './dom.mjs';

function nodo(p,tag,texto=''){
  const n=document.createElement(tag);n.textContent=texto;p.append(n);return n;
}
function boton(p,texto,fn){
  const b=nodo(p,'button',texto);b.type='button';b.onclick=fn;return b;
}
function panel(p,titulo){
  const d=nodo(p,'dialog');d.className='montaje57';d.setAttribute('aria-label',titulo);
  const fila=nodo(d,'div');nodo(fila,'h2',titulo);boton(fila,'Cerrar',()=>d.close());
  d.onclose=()=>d.remove();return d;
}
export function editarToma(p,e,t,aplicar){
  const d=panel(p,'Acabado de toma'),tmp={...e,rotulos:structuredClone(e.rotulos||[])};
  const msg=nodo(d,'output');msg.setAttribute('role','status');
  for(const [k,label] of [['fundirEntrada','Desde negro'],['fundirSalida','A negro']]){
    nodo(d,'small',label+' · cuadros a 24 FPS');
    const fila=nodo(d,'div');
    for(const n of [0,6,12,24]){
      const b=boton(fila,n?n+' c':'Corte',()=>{
        tmp[k]=n;for(const x of fila.children)x.setAttribute('aria-pressed',String(x===b));
      });
      b.setAttribute('aria-pressed',String((tmp[k]||0)===n));
    }
  }
  nodo(d,'h3','Subtítulos · '+e.duracion+' s');
  nodo(d,'small','Con segmentos activos se oculta el subtítulo fijo. Toca uno para editarlo.');
  const lista=nodo(d,'section'),fila=nodo(d,'div');
  function campo(label){
    const l=nodo(fila,'label',label),n=nodo(l,'input');
    n.type='number';n.min=0;n.max=e.duracion;n.step=.001;return n;
  }
  const ini=campo('Desde (s)'),fin=campo('Hasta (s)'),texto=nodo(d,'textarea');
  texto.maxLength=160;texto.placeholder='Texto del subtítulo';texto.setAttribute('aria-label',texto.placeholder);
  let activo=null;
  function editar(r,desde=0){
    activo=r;ini.value=r?r.desde/1000:desde;fin.value=r?r.hasta/1000:Math.min(e.duracion,desde+2);
    texto.value=r?.texto||'';borrar.hidden=!r;borrar.textContent='Quitar';
    lista.replaceChildren();
    for(const a of tmp.rotulos){
      const b=boton(lista,a.desde/1000+'–'+a.hasta/1000+' s · '+a.texto,()=>editar(a));
      b.setAttribute('aria-pressed',String(a===activo));
    }
    msg.textContent='';
  }
  function insertar(){
    const r={desde:Math.round(ini.valueAsNumber*1000),hasta:Math.round(fin.valueAsNumber*1000),texto:texto.value.trim()};
    const rotulos=tmp.rotulos.filter(x=>x!==activo).concat(r).sort((a,b)=>a.desde-b.desde);
    validarMontaje({...tmp,rotulos});tmp.rotulos=rotulos;editar(null,r.hasta/1000);
  }
  const acciones=nodo(d,'div');
  boton(acciones,'Fijar texto',()=>{try{insertar()}catch(err){msg.textContent=err.message}});
  const borrar=boton(acciones,'Quitar',()=>{
    if(borrar.textContent==='Quitar'){borrar.textContent='Confirmar';return}
    tmp.rotulos=tmp.rotulos.filter(x=>x!==activo);editar(null);
  });
  boton(acciones,'Aplicar',()=>{
    try{
      if(activo||texto.value.trim())insertar();
      validarMontaje(tmp);aplicar(tmp);d.close();
    }catch(err){msg.textContent=err.message}
  }).className='primary';
  editar(null,Math.min(Math.round(t*1000)/1000,e.duracion-1));d.showModal();
}
export async function ensayo(p,escenas,elenco,fotos,vocesObra=[]){
  const d=panel(p,'Montaje'),ctrl=new AbortController();
  const estado=nodo(d,'output','Preparando tomas…');
  let cv,raf=0,pararAudio=null,pos=0;
  const cerrar=d.onclose;
  function pausa(){cancelAnimationFrame(raf);raf=0;pararAudio?.();pararAudio=null}
  d.onclose=()=>{ctrl.abort();pausa();if(cv)cv.width=cv.height=1;cerrar()};
  d.showModal();
  try{
    const c=await prepararCorto(escenas,elenco,fotos,undefined,ctrl.signal,vocesObra);
    if(!d.open)return;
    cv=nodo(d,'canvas');const ctx=cv.getContext('2d');
    cv.width=c.w;cv.height=c.h;
    const reloj=nodo(d,'output'),barra=nodo(d,'input');
    barra.type='range';barra.min=0;barra.max=Math.max(0,c.durTotalMs-1);barra.step=1;
    barra.setAttribute('aria-label','Tiempo del corto');
    const fila=nodo(d,'div'),tomas=nodo(d,'div');
    let ultimo=-1;
    function cuadro(ms){
      pos=Math.max(0,Math.min(ms,c.durTotalMs-1));
      const i=indiceToma(c.tramos,pos),tr=c.tramos[i];
      componerEscena(ctx,tr.escena,tr.recursos,(pos-tr.inicioMs)/1000,{salida:true});
      barra.value=pos;
      reloj.textContent=marca(Math.floor(pos))+' / '+marca(c.durTotalMs)+' · '+(i+1)+' · '+tr.escena.nombre;
      if(ultimo!==i){
        ultimo=i;
        for(const b of tomas.children)b.setAttribute('aria-pressed',String(b===tomas.children[i]));
        const b=tomas.children[i];tomas.scrollLeft=b.offsetLeft-tomas.offsetLeft;
      }
    }
    function detener(){pausa();play.textContent='Reproducir'}
    function ir(ms){detener();cuadro(ms)}
    const play=boton(fila,'Reproducir',()=>{
      if(raf)return detener();
      if(pos>=c.durTotalMs-1)pos=0;
      pararAudio=reproducirVoces(c.buffers,pos/1000);
      const base=performance.now()-pos;play.textContent='Pausa';
      function paso(now){
        if(!d.open)return detener();
        try{cuadro(now-base)}catch(err){estado.textContent=err.message;return detener()}
        if(now-base>=c.durTotalMs)return detener();
        raf=requestAnimationFrame(paso);
      }
      raf=requestAnimationFrame(paso);
    });play.className='primary';
    barra.oninput=()=>ir(barra.valueAsNumber);
    for(const delta of [-1,1])boton(fila,delta<0?'−1 c':'+1 c',()=>ir((Math.round(pos*24/1000)+delta)*1000/24));
    c.tramos.forEach((tr,i)=>boton(tomas,(i+1)+' · '+tr.escena.nombre,()=>ir(tr.inicioMs)));
    const archivo=srt(escenas);
    if(archivo)boton(d,'Guardar SRT',()=>descargar(new Blob([archivo],{type:'text/plain;charset=utf-8'}),'pyrorig.srt'));
    estado.textContent=c.avisos.join(' · ')||c.tramos.length+(c.tramos.length===1?' toma · ':' tomas · ')+c.formato+' · 24 FPS';
    cuadro(0);
  }catch(err){if(d.open)estado.textContent=err.message}
}
