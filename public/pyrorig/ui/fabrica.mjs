import { exigir } from '../core/base.mjs';
import { agregar, reemplazar } from '../storage/local.mjs';
import { preparar } from '../factory/imagen.mjs';
import { dentro, relativo, limpiar, vincular, limitar, ajustar, detectar } from '../factory/geometria.mjs';
import { limpiarChromaVerde, extraerContorno, detectarFondoVerde } from '../factory/chroma.mjs';
import { $ } from './dom.mjs';

function montarFabrica({contexto, mostrarPiezas}){
  const fab=$('#fab'),art=$('#art'),hint=$('#hint'),msg=$('#msg'),tol=$('#tol');
  let ed=null;
  function modo(k){
    if(gesto)return;ed.modo=k;
    for(const b of ['crop','paper','axis'])$('#'+b).setAttribute('aria-pressed',String(k===b));
    $('#rango').hidden=k!=='paper';
    hint.textContent={crop:'Arrastra esquinas o bordes. Mueve el marco desde el centro.',paper:ed.chroma?'Chroma verde activo: elimina todo el #00FF00 (incluidos huecos internos).':'Toca el fondo o activa Chroma verde para quitar huecos internos.',axis:'Toca o arrastra el punto de giro.'}[k];
    pintarFab();
  }
  function reiniciar(){
    const p=ed.p;
    ed.c={x:0,y:0,w:p.w,h:p.h};
    ed.v=p.rig?{...p.rig.pivote}:null;ed.f=null;ed.chroma=false;ed.bordePlano=true;ed.verSilueta=false;tol.value='36';msg.textContent='';
    modo('crop');
  }
  const separada=$('#separada');
  function elegirCopia(valor){
    ed.copia=valor;
    separada.setAttribute('aria-pressed',String(valor));
    separada.textContent=valor?'✓ Conservar original':'Conservar original';
    $('#make').textContent=valor?'Crear copia':'Reemplazar';
  }
  separada.onclick=()=>elegirCopia(!ed.copia);
  function iniciarFab(p){
    const {actual,bloqueado}=contexto();
    if(!actual||bloqueado||!$('#full').naturalWidth)return;
    ed={prev:[],next:[],p,id:actual.id,img:$('#full')};
    const sc=Math.min(1,1100/Math.max(p.w,p.h));
    art.width=Math.max(1,Math.round(p.w*sc));art.height=Math.max(1,Math.round(p.h*sc));
    $('#pieza').value=p.nombre.replace(/\.[^.]+$/,'').slice(0,100);
    elegirCopia(false);fab.showModal();reiniciar();
    try{const tCtx=art.getContext('2d',{willReadFrequently:true});const det=detectarFondoVerde(tCtx.getImageData(0,0,art.width,art.height).data,art.width,art.height);if(det.esVerde)msg.textContent='Fondo verde detectado: ve a Fondo y activa Chroma verde.';}catch{}
  }
  function pintarFab(){
    const {p,c,img,f,v}=ed,W=art.width,H=art.height,sx=W/p.w,sy=H/p.h;
    const ctx=art.getContext('2d',{willReadFrequently:true});
    ctx.clearRect(0,0,W,H);ctx.drawImage(img,0,0,W,H);
    const x=Math.floor(c.x*sx),y=Math.floor(c.y*sy),w=Math.min(W-x,Math.max(1,Math.round(c.w*sx))),h=Math.min(H-y,Math.max(1,Math.round(c.h*sy)));
    ed.t=+tol.value;
    $('#prevEd').disabled=!ed.prev.length;$('#nextEd').disabled=!ed.next.length;
    for(const b of document.querySelectorAll('[data-tol]'))b.setAttribute('aria-pressed',String(+b.dataset.tol===ed.t));
    if($('#chromaVerde'))$('#chromaVerde').setAttribute('aria-pressed',String(Boolean(ed.chroma)));
    if($('#bordePlano'))$('#bordePlano').setAttribute('aria-pressed',String(Boolean(ed.bordePlano)));
    if($('#verSilueta'))$('#verSilueta').setAttribute('aria-pressed',String(Boolean(ed.verSilueta)));
    colocar();
    let siluetaPrev=null;
    if(!gesto?.lado&&(ed.chroma||dentro(c,f)||ed.verSilueta)){
      const d=ctx.getImageData(x,y,w,h);
      if(ed.chroma){
        limpiarChromaVerde(d.data,w,h,{tolerancia:+tol.value,bordePlano:ed.bordePlano});
        ctx.putImageData(d,x,y);
      }else if(dentro(c,f)){
        limpiar(d.data,w,h,{x:Math.min(w-1,Math.floor(f.x*sx)-x),y:Math.min(h-1,Math.floor(f.y*sy)-y)},+tol.value);
        ctx.putImageData(d,x,y);
      }
      if(ed.verSilueta)siluetaPrev=extraerContorno(d.data,w,h,{maxPuntos:48});
    }
    ctx.fillStyle='#020819ab';ctx.beginPath();ctx.rect(0,0,W,H);ctx.rect(x,y,w,h);ctx.fill('evenodd');
    const r=Math.max(0.5,Math.max(W,H)/130);
    ctx.lineWidth=r*.8;ctx.strokeStyle='#4cbcff';ctx.strokeRect(x,y,w,h);
    if(siluetaPrev?.length>=3){ctx.save();ctx.beginPath();for(let i=0;i<siluetaPrev.length;i++){const px=x+siluetaPrev[i].x*w,py=y+siluetaPrev[i].y*h;if(!i)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();ctx.strokeStyle='#53cbff';ctx.lineWidth=Math.max(1.2,r*.7);ctx.stroke();ctx.restore();}
    for(const q of [v])if(dentro(c,q)){
      const u=(q.x+.5)*sx,z=(q.y+.5)*sy;
      ctx.beginPath();ctx.arc(u,z,2.8*r,0,2*Math.PI);ctx.moveTo(u-4*r,z);ctx.lineTo(u+4*r,z);ctx.moveTo(u,z-4*r);ctx.lineTo(u,z+4*r);
      ctx.strokeStyle='#081122';ctx.lineWidth=1.6*r;ctx.stroke();ctx.strokeStyle=q===v?'#ffb24b':'white';ctx.lineWidth=.8*r;ctx.stroke();
    }
  }
  for(const k of ['crop','paper','axis'])$('#'+k).onclick=()=>modo(k);
  const pad=$('#pad'),marco=$('#marco');
  let gesto=null,frameFab=0;
  function estadoEd(){return {c:ed.c,v:ed.v,f:ed.f,t:+tol.value,chroma:Boolean(ed.chroma),bordePlano:Boolean(ed.bordePlano),verSilueta:Boolean(ed.verSilueta)}}
  function aplicarEd(s){ed.c=s.c;ed.v=s.v;ed.f=s.f;tol.value=s.t;ed.chroma=Boolean(s.chroma);ed.bordePlano=s.bordePlano!==false;ed.verSilueta=Boolean(s.verSilueta);msg.textContent='';pintarFab()}
  function registrar(s){
    if(JSON.stringify(estadoEd())!==JSON.stringify(s)){
      ed.prev.push(s);if(ed.prev.length>32)ed.prev.shift();ed.next=[];
    }
    pintarFab();
  }
  function historial(a,b){
    if(gesto||!ed[a].length)return;
    ed[b].push(estadoEd());aplicarEd(ed[a].pop());
  }
  $('#prevEd').onclick=()=>historial('prev','next');
  $('#nextEd').onclick=()=>historial('next','prev');
  $('#reset').onclick=()=>{if(gesto)return;const s=estadoEd();reiniciar();registrar(s)};
  function cambiarTol(n){
    if(gesto)return;
    const s=estadoEd();tol.value=limitar(Math.round(n||0),0,130);registrar(s);
  }
  $('#less').onclick=()=>cambiarTol(+tol.value-1);
  $('#more').onclick=()=>cambiarTol(+tol.value+1);
  tol.onchange=()=>cambiarTolDesdeCampo();
  function cambiarTolDesdeCampo(){
    const n=+tol.value;tol.value=ed.t;cambiarTol(n);
  }
  tol.onkeydown=e=>{if(e.key==='Enter')tol.blur()};
  for(const b of document.querySelectorAll('[data-tol]'))b.onclick=()=>cambiarTol(+b.dataset.tol);
  if($('#chromaVerde'))$('#chromaVerde').onclick=()=>{if(!ed||gesto)return;const s=estadoEd();ed.chroma=!ed.chroma;if(ed.chroma)ed.f=null;registrar(s);modo('paper');};
  if($('#bordePlano'))$('#bordePlano').onclick=()=>{if(!ed||gesto)return;const s=estadoEd();ed.bordePlano=!ed.bordePlano;registrar(s);};
  if($('#verSilueta'))$('#verSilueta').onclick=()=>{if(!ed||gesto)return;const s=estadoEd();ed.verSilueta=!ed.verSilueta;registrar(s);};
  function colocar(){
    const {p,c,v,f}=ed;
    const b=art.getBoundingClientRect(),r=pad.getBoundingClientRect();
    const x=b.left-r.left+c.x*b.width/p.w,y=b.top-r.top+c.y*b.height/p.h;
    Object.assign(marco.style,{left:x+'px',top:y+'px',width:c.w*b.width/p.w+'px',height:c.h*b.height/p.h+'px'});
    marco.hidden=ed.modo!=='crop';
    $('#medidas').textContent=c.w+' × '+c.h+' px · '+(dentro(c,v)?'Pivote ('+(v.x-c.x)+', '+(v.y-c.y)+')':v?'Pivote fuera del marco':'Falta el pivote')+(f&&!dentro(c,f)?' · Fondo fuera':'');
  }
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(ed&&fab.open)colocar()}).observe(art);
  function arrastrar(e){
    const {b,ini,x,y,lado}=gesto,{p}=ed;
    const X=p.w/b.width,Y=p.h/b.height;
    if(lado)ed.c=ajustar(ini.c,p,lado,Math.round((e.clientX-x)*X),Math.round((e.clientY-y)*Y));
    else{
      const c=ed.c;
      const q={x:limitar(Math.floor((e.clientX-b.left)*X),c.x,c.x+c.w-1),y:limitar(Math.floor((e.clientY-b.top)*Y),c.y,c.y+c.h-1)};
      if(ed.modo==='axis')ed.v=q;else ed.f=q;
    }
    if(!frameFab)frameFab=requestAnimationFrame(()=>{frameFab=0;if(ed)pintarFab()});
  }
  pad.onpointerdown=e=>{
    if(!ed||ed.busy||gesto||e.button!==0)return;
    const b=art.getBoundingClientRect(),x=e.clientX,y=e.clientY;
    const lado=ed.modo==='crop'?detectar(ed.c,ed.p,b.width,b.height,x-b.left,y-b.top):'';
    if(ed.modo==='crop'&&!lado)return;
    if(!lado&&!dentro(ed.c,{x:Math.floor((x-b.left)*ed.p.w/b.width),y:Math.floor((y-b.top)*ed.p.h/b.height)})){
      msg.textContent='Toca dentro del marco.';return;
    }
    e.preventDefault();pad.setPointerCapture(e.pointerId);
    gesto={id:e.pointerId,x,y,b,lado,ini:estadoEd()};
    marco.classList.add('activo');msg.textContent='';arrastrar(e);
  };
  pad.onpointermove=e=>{if(gesto?.id===e.pointerId)arrastrar(e)};
  function terminar(e,cancelar){
    if(!gesto||gesto.id!==e.pointerId)return;
    const s=gesto.ini;
    if(!cancelar)arrastrar(e);
    gesto=null;marco.classList.remove('activo');
    if(cancelar)aplicarEd(s);else registrar(s);
  }
  pad.onpointerup=e=>terminar(e,false);
  pad.onpointercancel=pad.onlostpointercapture=e=>terminar(e,true);
  $('#salir').onclick=()=>fab.close();
  fab.oncancel=e=>{if(ed?.busy)e.preventDefault()};
  fab.onclose=()=>{gesto=null;marco.classList.remove('activo');ed=null;art.width=art.height=1};
  $('#make').onclick=async()=>{
    if(!ed||ed.busy)return;
    const {id,p,c,v,f,img,copia}=ed,nombre=$('#pieza').value.trim();
    if(gesto)return;
    if(!nombre||!dentro(c,v)){msg.textContent='Completa el nombre y coloca el pivote dentro del marco.';return}
    if(f&&!dentro(c,f)){msg.textContent='El fondo elegido quedó fuera. Vuelve a tocar el fondo dentro del marco.';return}
    if(c.w*c.h>12000000||Math.max(c.w,c.h)>8192){msg.textContent='Encuadra una zona menor de 12 megapíxeles y 8192 px por lado.';return}
    ed.busy=true;fab.querySelectorAll('input,button').forEach(b=>b.disabled=true);
    const cv=document.createElement('canvas');let guardada=false;
    try{
      msg.textContent='Preparando PNG…';cv.width=c.w;cv.height=c.h;
      const ctx=cv.getContext('2d',{willReadFrequently:true});
      ctx.drawImage(img,c.x,c.y,c.w,c.h,0,0,c.w,c.h);
      const d=ctx.getImageData(0,0,c.w,c.h);
      if(ed.chroma){limpiarChromaVerde(d.data,c.w,c.h,{tolerancia:+tol.value,bordePlano:ed.bordePlano});ctx.putImageData(d,0,0)}
      else if(f){limpiar(d.data,c.w,c.h,relativo(c,f),+tol.value);ctx.putImageData(d,0,0)}
      const silueta=extraerContorno(d.data,c.w,c.h,{maxPuntos:48});
      exigir(d.data.some((n,i)=>i%4===3&&n>0),'Recorte vacío. Reduce la tolerancia o cambia la selección.');
      const png=await new Promise(ok=>cv.toBlob(ok,'image/png'));
      exigir(png,'No se pudo codificar el PNG.');
      const pieza=await preparar(png,nombre+'.png');
      const anterior=copia?null:p.rig;
      const corte=anterior?{...c,x:c.x+anterior.corte.x,y:c.y+anterior.corte.y}:c;
      await vincular(pieza,{fuente:anterior?.fuente||p.sha,corte,pivote:relativo(c,v)});
      if(silueta.length>=3&&pieza.rig)pieza.rig.silueta=silueta;
      if(copia)exigir(await agregar(contexto().db,id,pieza),'Ya existe una pieza idéntica.');
      else await reemplazar(contexto().db,id,p,pieza);
      guardada=true;
    }catch(e){msg.textContent=e.message}
    finally{cv.width=cv.height=1;ed.busy=false;fab.querySelectorAll('input,button').forEach(b=>b.disabled=false);pintarFab()}
    if(guardada){
      fab.close();$('#photo').close();await mostrarPiezas();
      $('#progress').textContent=copia?'Copia creada · Original conservado':'Pieza actualizada · '+pieza.w+' × '+pieza.h+' px';
    }
  };
  return iniciarFab;
}
export { montarFabrica };
