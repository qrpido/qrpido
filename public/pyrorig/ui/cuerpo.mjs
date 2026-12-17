import {$} from './dom.mjs';
import {crearCuerpo,partes,medirSuela,comprobarCuerpo,puntos} from '../factory/cuerpo.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {dibujarCuerpo} from '../render/cuerpo.mjs';

export function editarCuerpo(v,fotos,aplicado){
  const d=$('#cuerpo'),r=structuredClone(v.cuerpo||crearCuerpo()),p=puntos(v);
  const urls=[],imagenes=new Map(),index=new Map(fotos.map(f=>[f.clave||f.sha,f]));
  let parte=p.cuello_base?'torso':'musloDel',guia=true,animar=true,tiempo=0,antes=0,raf,motor,turno=0;
  d.replaceChildren();
  function nodo(padre,t,txt=''){
    const n=document.createElement(t);n.textContent=txt;padre.append(n);return n;
  }
  function boton(f,t,fn,activo){
    const b=nodo(f,'button',t);b.onclick=fn;
    if(activo!=null)b.setAttribute('aria-pressed',String(activo));
    return b;
  }
  function url(b){const u=URL.createObjectURL(b);urls.push(u);return u}
  const cab=nodo(d,'div');
  nodo(cab,'h2','Movimiento');boton(cab,'Cerrar',()=>d.close());
  const cv=nodo(d,'canvas');cv.width=720;cv.height=540;
  const ctx=cv.getContext('2d'),barra=nodo(d,'div'),op=nodo(d,'div'),aviso=nodo(d,'output');
  const slots=nodo(d,'div'),piezas=nodo(d,'div'),aj=nodo(d,'div'),pie=nodo(d,'div');
  const aplicar=boton(pie,'Aplicar movimiento',()=>{
    v.cuerpo=r;aplicado();d.close();
  });aplicar.className='primary';
  function cuadro(ms){
    if(!d.open||!motor)return;
    try{if(animar&&antes)tiempo+=Math.min(80,ms-antes)/1000;
    antes=ms;
    dibujarCuerpo(ctx,v,r,motor,tiempo,imagenes,guia);
    if(animar)raf=requestAnimationFrame(cuadro);
    }catch(e){aviso.textContent=e.message;aplicar.disabled=true}
  }
  async function actualizar(){
    const n=++turno;
    cancelAnimationFrame(raf);antes=0;motor=null;aplicar.disabled=true;
    ctx.clearRect(0,0,cv.width,cv.height);
    aviso.textContent='Preparando movimiento…';
    try{
      comprobarCuerpo({...v,cuerpo:r},index);
      const suelas={};
      for(const [k,c] of Object.entries(r.capas)){
        const f=index.get(c.pieza);
        if(!imagenes.has(c.pieza)){
          const img=new Image();img.src=url(f.original);await img.decode();
          if(n!==turno)return;
          imagenes.set(c.pieza,{img,piv:f.rig.pivote});
        }
        if(['pieDel','pieTras'].includes(k)){
          const a=imagenes.get(c.pieza);
          a.suela??=medirSuela(a.img,f);suelas[k.slice(3)]=a.suela*c.s;
        }
      }
      const plan=prepararMarcha(v,r,suelas);
      for(let i=0;i<120;i++)plan.evaluar(i*plan.duracion/120);
      motor=plan;aplicar.disabled=false;
      aviso.textContent=Object.keys(r.capas).length+' de '+partes.length+' piezas · '+(piezas.childElementCount?'Elige una parte y su imagen.':'Prepara imágenes con pivote en Piezas.');
      raf=requestAnimationFrame(cuadro);
    }catch(e){if(n===turno)aviso.textContent=e.message}
  }
  function opciones(){
    barra.replaceChildren();op.replaceChildren();
    for(const a of ['caminar','correr'])boton(barra,a==='caminar'?'Caminar':'Correr',()=>{r.accion=a;tiempo=0;opciones()},a===r.accion);
    boton(barra,animar?'Pausa':'Reproducir',()=>{animar=!animar;opciones()});
    boton(barra,'Guía',()=>{guia=!guia;opciones()},guia);
    for(const [k,t,val] of [['paso','Paso',[.65,1,1.2]],['ritmo','Ritmo',[.75,1,1.25]]])
      boton(op,t+' '+Math.round(r[k]*100)+'%',()=>{r[k]=val[(val.indexOf(r[k])+1)%val.length];opciones()});
    boton(op,r.direccion===1?'Hacia →':'Hacia ←',()=>{r.direccion*=-1;opciones()});
    actualizar();
  }
  function asignar(inicial=false){
    for(const b of slots.children)b.setAttribute('aria-pressed',String(b.value===parte));
    const c=r.capas[parte];
    for(const b of piezas.children)b.setAttribute('aria-pressed',String(b.value===c?.pieza));
    aj.replaceChildren();
    if(c){
      const cambia=(s,g)=>{c.s=Math.min(20,Math.max(.01,c.s*s));c.giro=Math.max(-180,Math.min(180,c.giro+g));asignar()};
      boton(aj,'−',()=>cambia(1/1.05,0));nodo(aj,'small',Math.round(c.s*100)+'%');boton(aj,'+',()=>cambia(1.05,0));
      if(!['pieDel','pieTras'].includes(parte)){
        boton(aj,'↶',()=>cambia(1,-5));nodo(aj,'small',c.giro+'°');boton(aj,'↷',()=>cambia(1,5));
      }
      boton(aj,'Quitar',()=>{delete r.capas[parte];asignar()});
    }
    if(!inicial)actualizar();
  }
  for(const [k,a,b,t] of [...partes].reverse()){
    const btn=boton(slots,t,()=>{parte=k;asignar()});btn.value=k;
    btn.disabled=(!p[a]||!!b&&!p[b])&&!r.capas[k];
  }
  for(const [key,f] of index)if(f.rig&&key!==v.pieza){
    const b=boton(piezas,'',()=>{r.capas[parte]={pieza:key,s:1,giro:0};asignar()});
    b.value=key;b.title=f.nombre;const img=nodo(b,'img');img.alt=f.nombre;img.src=url(f.mini);
  }
  d.onclose=()=>{turno++;cancelAnimationFrame(raf);urls.forEach(u=>URL.revokeObjectURL(u));imagenes.clear();d.replaceChildren()};
  d.showModal();asignar(true);opciones();
}
