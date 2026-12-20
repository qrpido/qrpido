import {elegirGesto,editarAgarre} from './gestos.mjs';
import {modo,mano,extras} from '../factory/gestos.mjs';
import {$} from './dom.mjs';
import {crearCuerpo,partes,medirSuela,comprobarCuerpo,puntos,inferirFlexionPiernas,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {MARCHAS,CLAVES_MARCHA} from '../render/marchas/index.mjs';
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
  const tabs=nodo(d,'div'),acciones=nodo(d,'div'),slots=nodo(d,'div'),piezas=nodo(d,'div'),aj=nodo(d,'div'),pie=nodo(d,'div');
  const minis=new Map();
  let lado='';
  tabs.className='grupo';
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
        const l=k.endsWith('Del')?'Del':'Tras';
        if(extras.includes(k)&&k!==mano(r,l)&&!(k==='objeto'+l&&modo(r,l)==='agarre'))continue;
        const f=index.get(c.pieza);
        if(!imagenes.has(c.pieza)){
          const img=new Image();img.src=url(f.original);await img.decode();
          if(n!==turno)return;
          imagenes.set(c.pieza,{img,p:f,piv:f.rig.pivote,rig:f.rig});
        }
        if(['pieDel','pieTras'].includes(k)){
          const a=imagenes.get(c.pieza);
          const ancPie=resolverAnclajeCapa(v,p,k,'tobillo'+k.slice(3),c,a);suelas[k.slice(3)]=medirSuela(a.img,f,ancPie.piv.y)*c.s;
        }
      }
      const plan=prepararMarcha(v,r,suelas);
      for(let i=0;i<120;i++)plan.evaluar(i*plan.duracion/120);
      motor=plan;aplicar.disabled=false;
      aviso.textContent=lado?(parte.startsWith('objeto')?'Elige el objeto. Toca la miniatura de la mano para situar el agarre.':'Elige la imagen de la mano para este gesto. Si falta, se usa la mano natural.'):Object.keys(r.capas).length+' capas · '+(piezas.childElementCount?'Elige una parte y su imagen.':'Prepara imágenes con pivote en Piezas.');
      raf=requestAnimationFrame(cuadro);
    }catch(e){if(n===turno)aviso.textContent=e.message}
  }
  function opciones(){
    barra.replaceChildren();op.replaceChildren();
    for(const a of ['quieto','caminar','correr'])boton(barra,{quieto:'Quieto',caminar:'Caminar',correr:'Correr'}[a],()=>{r.accion=a;tiempo=0;opciones()},a===r.accion);
    boton(barra,animar?'Pausa':'Reproducir',()=>{animar=!animar;opciones()});
    boton(barra,'Guía',()=>{guia=!guia;opciones()},guia);
    if(r.accion==='caminar'){
      const est=MARCHAS[r.estilo]?r.estilo:'normal';
      boton(op,'Estilo: '+MARCHAS[est].nombre,()=>{
        r.estilo=CLAVES_MARCHA[(CLAVES_MARCHA.indexOf(est)+1)%CLAVES_MARCHA.length];
        tiempo=0;opciones();
      },est!=='normal');
    }
    if(r.accion!=='quieto')for(const [k,t,val] of [['paso','Paso',[.65,1,1.2]],['ritmo','Ritmo',[.75,1,1.25]]])
      boton(op,t+' '+Math.round(r[k]*100)+'%',()=>{r[k]=val[(val.indexOf(r[k])+1)%val.length];opciones()});
    boton(op,r.direccion===1?'Hacia →':'Hacia ←',()=>{r.direccion*=-1;opciones()});
    const fl=inferirFlexionPiernas(v,r);
    if(!['frente','espalda'].includes(v.k)){
      const sRod=fl.Del<0?-1:1;
      boton(op,(sRod===1?'Rodillas →':'Rodillas ←')+(fl.inestables.length?'*':''),()=>{
        const nv=sRod*-1;r.flexion={Del:nv,Tras:nv};r.orientacion=nv;opciones();
      },Boolean(r.flexion));
      boton(op,'Espejar',()=>{r.espejar=!r.espejar;opciones()},Boolean(r.espejar));
    }
    actualizar();
  }
  function asignar(inicial=false){
    for(const b of slots.children)b.setAttribute('aria-pressed',String(b.value===parte));
    const c=r.capas[parte];
    const obj=parte.startsWith('objeto');
    for(const b of piezas.children)b.setAttribute('aria-pressed',String(b.value===c?.pieza));
    aj.replaceChildren();
    if(c){
      const cambia=(s,g)=>{c.s=Math.min(20,Math.max(.01,c.s*s));c.giro=Math.max(-180,Math.min(180,c.giro+g));asignar()};
      nodo(aj,'small','Escala');boton(aj,'−',()=>cambia(1/1.05,0));nodo(aj,'small',Math.round(c.s*100)+'%');boton(aj,'+',()=>cambia(1.05,0));
      if(!['pieDel','pieTras'].includes(parte)){
        nodo(aj,'small','Giro');boton(aj,'↶',()=>cambia(1,-5));nodo(aj,'small',c.giro+'°');boton(aj,'↷',()=>cambia(1,5));
      }
      if(obj){
        const h=r.capas['agarre'+lado]||r.capas['mano'+lado];
        if(h)editarAgarre(aj,c,minis.get(h.pieza),boton,actualizar);
      }
      boton(aj,'Quitar',()=>{
        if(lado&&!obj&&r.capas['objeto'+lado]&&['mano'+lado,'agarre'+lado].includes(parte)
          &&!r.capas[parte==='mano'+lado?'agarre'+lado:'mano'+lado]){
          aviso.textContent='Quita primero el objeto en Sostener.';return;
        }
        delete r.capas[parte];asignar()
      });
    }
    if(!inicial)actualizar();
  }
  function panel(l,inicial=false){
    lado=l;tabs.replaceChildren();slots.replaceChildren();acciones.replaceChildren();
    for(const [id,t] of [['','Cuerpo'],['Del','Mano del.'],['Tras','Mano tras.']])
      boton(tabs,t,()=>panel(id),id===l);
    if(!l){
      parte=p.cuello_base?'torso':'musloDel';
      for(const [k,a,b,t] of [...partes].reverse()){
        if(k.startsWith('mano'))continue;
        const btn=boton(slots,t,()=>{parte=k;asignar()});btn.value=k;
        btn.disabled=(!p[a]||!!b&&!p[b])&&!r.capas[k];
      }
      if(v.rigUniversal?.huesos){
        const extrasRig=v.rigUniversal.huesos.filter(h=>['cola','ala','tentaculo','cuerno'].includes(h.grupo)||(h.grupo==='cabeza'&&h.id!=='cabeza_1'&&h.id.startsWith('cabeza_')));
        for(const h of extrasRig){
          const btn=boton(slots,h.id.replace(/_/g,' '),()=>{parte=h.id;asignar()});btn.value=h.id;
        }
      }
    }else{
      parte=mano(r,l);
      elegirGesto(acciones,l,r,boton,()=>panel(l));
      if(modo(r,l)==='agarre'){
        for(const [id,t] of [[parte,'Mano'],['objeto'+l,'Objeto']])
          boton(slots,t,()=>{parte=id;asignar()}).value=id;
      }
    }
    asignar(inicial);
  }
  for(const [key,f] of index)if(f.rig&&key!==v.pieza){
    const b=boton(piezas,'',()=>{
      const obj=parte.startsWith('objeto');
      if(obj&&!r.capas['agarre'+lado]&&!r.capas['mano'+lado]){
        aviso.textContent='Asigna primero una imagen a la mano.';return;
      }
      r.capas[parte]={pieza:key,s:1,giro:0,...(obj?{x:.5,y:.5,encima:false}:{})};asignar();
    });
    b.value=key;b.title=f.nombre;const img=nodo(b,'img');img.alt=f.nombre;img.src=url(f.mini);
    minis.set(key,img.src);
  }
  d.onclose=()=>{turno++;cancelAnimationFrame(raf);urls.forEach(u=>URL.revokeObjectURL(u));imagenes.clear();d.replaceChildren()};
  d.showModal();panel("",true);opciones();
}
