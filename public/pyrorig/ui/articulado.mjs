import {interpretar} from '../render/actuacion.mjs';
import {inicial} from '../factory/actuacion.mjs';
import {componer} from '../render/rostro.mjs';
import {guardarMovimiento,aplicarMovimiento,crearMontaje,validarMontaje,giroEn} from '../factory/articulado.mjs';
import {pintarMontaje} from '../render/articulado.mjs';

export function abrirMontaje(v,rig,fotos,hecho,elenco=[],hocico=false){
  const m=structuredClone(v.montaje??crearMontaje(rig?.receta??rig??'humano'));
  const panel=document.createElement('dialog');
  panel.id='montaje2d';
  panel.setAttribute('aria-label','Articulación por piezas');
  const crear=(padre,t,texto='')=>{
    const el=document.createElement(t);el.textContent=texto;padre.append(el);return el;
  };
  function accion(p,t,fn){
    const b=crear(p,'button',t);b.type='button';b.onclick=fn;return b;
  }
  const fila=()=>crear(panel,'div');
  const top=fila();crear(top,'strong','2D articulado');accion(top,'Cancelar',()=>panel.close());
  const lienzo=crear(panel,'canvas'),ctx=lienzo.getContext('2d');
  const escala=Math.min(1024/v.w,900/v.h);
  lienzo.width=Math.max(1,Math.round(v.w*escala));lienzo.height=Math.max(1,Math.round(v.h*escala));
  const indice=new Map(fotos.map(p=>[p.clave||p.sha,p])),imagenes=new Map();
  let hueso=m.huesos[0],frame=0,modo='Montar',raf=0,arrastre=null;
  const barra=fila();
  for(const nombre of ['Montar','Animar','Clips','Ver'])accion(barra,nombre,()=>cambiar(nombre));
  const aviso=crear(panel,'small');aviso.role='status';
  const lista=crear(panel,'section'),prop=crear(panel,'section');
  const pie=fila();
  accion(pie,'Desactivar',()=>{if(v.montaje)v.montaje.activo=false;panel.close();hecho()});
  const aplicar=accion(pie,'Aplicar',()=>{
    try{
      m.activo=true;validarMontaje(m,indice);
      if(m.huesos.some(b=>b.pieza&&!imagenes.has(b.pieza)))throw Error('Espera a que carguen las piezas.');
      v.montaje=m;panel.close();hecho();
    }catch(e){aviso.textContent=e.message}
  });
  aplicar.className='primary';
  const nombre=b=>b.id.replaceAll('_',' ').replace('muneca','muñeca');
  let estadoClip;
  function elegir(t,opciones,fn){
    lista.hidden=false;lista.replaceChildren();
    accion(lista,'‹ '+t,()=>lista.hidden=true);
    for(const [k,n] of opciones)accion(lista,n,()=>{lista.hidden=true;fn(k);actualizar();if(estadoClip){aviso.textContent=estadoClip;estadoClip=null}});
    lista.scrollTop=0;
  }
  async function cargar(id){
    if(!id||imagenes.has(id))return;
    let url;
    try{
      const p=indice.get(id),img=new Image();
      url=URL.createObjectURL(p.original);img.src=url;await img.decode();
      imagenes.set(id,{img,p,piv:p.rig?.pivote});pintar();
    }catch{aviso.textContent='No se pudo cargar una pieza. Revisa la biblioteca.'}
    finally{if(url)URL.revokeObjectURL(url)}
  }
  function pintar(){
    ctx.setTransform(lienzo.width/v.w,0,0,lienzo.height/v.h,0,0);
    ctx.clearRect(0,0,v.w,v.h);
    const montar=modo==='Montar';
    if(montar&&imagenes.has(v.pieza)){
      ctx.globalAlpha=.22;ctx.drawImage(imagenes.get(v.pieza).img,0,0,v.w,v.h);ctx.globalAlpha=1;
    }
    const base=montar?{...m,huesos:m.huesos.map(b=>({...b,claves:[]}))}:m;
    if(base.huesos.some(b=>b.pieza&&!imagenes.has(b.pieza)))return;
    const r=v.rostro,t=frame/24;
    const cara=r&&interpretar(r.actuacion||inicial(),r.capas,t,null);
    const pose=pintarMontaje(ctx,base,v.w,v.h,t,imagenes,cara?dest=>
      componer(dest,v,r,imagenes,cara.boca,cara.ojos,hocico,cara.cejas,false,cara.pose||null):null);
    if(modo==='Ver')return;
    const radio=v.w/67;
    for(const [id,p] of pose){
      const a=pose.get(p.base.padre);
      if(a&&montar){
        ctx.strokeStyle='#93d8ff99';ctx.lineWidth=radio*.45;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(p.x,p.y);ctx.stroke();
      }
      if(montar||id===hueso.id){
        ctx.fillStyle=id===hueso.id?'#ffbf55':'#68e1ff';
        ctx.beginPath();ctx.arc(p.x,p.y,radio*(id===hueso.id?1.6:1),0,7);ctx.fill();
      }
    }
  }
  function numero(t,valor,min,max,paso,fn){
    const l=crear(prop,'label',t),i=crear(l,'input');
    Object.assign(i,{type:'number',min,max,step:paso,value:valor});
    i.onchange=()=>{if(i.value!==''&&i.checkValidity())fn(i.valueAsNumber);actualizar()};
  }
  function clave(a){
    hueso.claves=hueso.claves.filter(k=>k.f!==frame);
    if(a!==null)hueso.claves.push({f:frame,a});
    hueso.claves.sort((a,b)=>a.f-b.f);
  }
  function actualizar(){
    prop.replaceChildren();pintar();
    for(const b of barra.children)b.setAttribute('aria-pressed',String(b.textContent===modo));
    if(modo==='Ver'){aviso.textContent='Ciclo de '+(m.frames/24).toFixed(2)+' s · 24 fps';return}
    if(modo==='Clips'){
      aviso.textContent='Guarda el ciclo actual o carga otro por nombre. Al cargar se reemplazan las claves de trabajo.';
      const campo=crear(prop,'input');campo.placeholder='Nombre del ciclo';campo.maxLength=48;
      campo.setAttribute('aria-label','Nombre del ciclo');
      accion(prop,'Guardar ciclo',()=>{
        try{guardarMovimiento(m,campo.value);actualizar();aviso.textContent='Ciclo añadido. Aplica y guarda el personaje.'}
        catch(e){aviso.textContent=e.message}
      });
      const fuentes=(m.movimientos??[]).map(c=>[c,c.nombre]);
      for(const actor of elenco)for(const vista of actor.vistas){
        if(vista===v)continue;
        for(const clip of vista.montaje?.movimientos??[])fuentes.push([clip,actor.nombre+' · '+vista.k+' · '+clip.nombre]);
      }
      if(fuentes.length)accion(prop,'Cargar ciclo ▾',()=>elegir('Ciclos',fuentes,c=>{
        try{
          const n=aplicarMovimiento(m,c);frame=0;cambiar('Animar');
          estadoClip=n?'Pistas incompatibles omitidas · '+n:'Ciclo cargado · '+c.nombre;
        }catch(e){estadoClip=e.message}
      }));
      return;
    }
    accion(prop,nombre(hueso)+' ▾',()=>elegir('Articulaciones',m.huesos.map(b=>[b,nombre(b)]),b=>hueso=b));
    if(modo==='Montar'){
      aviso.textContent='Arrastra cada punto sobre la guía. Solo se exportan las piezas asignadas.';
      accion(prop,(indice.get(hueso.pieza)?.nombre||'Pieza')+' ▾',()=>elegir('Biblioteca',
        [['','Sin pieza'],...fotos.map(p=>[p.clave||p.sha,p.nombre])],id=>{hueso.pieza=id;cargar(id)}));
      numero('Escala %',Math.round(hueso.s*100),1,2000,1,x=>hueso.s=x/100);
      numero('Giro °',hueso.giro,-360,360,1,x=>hueso.giro=x);
      numero('Mínimo °',hueso.min??-360,-360,hueso.max??360,1,x=>hueso.min=x);
      numero('Máximo °',hueso.max??360,hueso.min??-360,360,1,x=>hueso.max=x);
      numero('Orden',hueso.z,-999,999,1,x=>hueso.z=x);
      accion(prop,'Adaptar anatomía',()=>{
        const nuevo=crearMontaje(rig?.receta??rig??'humano');
        const ids=new Set(nuevo.huesos.map(b=>b.id));
        if(m.huesos.some(b=>!ids.has(b.id)&&(b.pieza||b.claves.length))||m.movimientos?.some(c=>c.pistas.some(p=>!ids.has(p.id)))){
          aviso.textContent='La nueva anatomía eliminaría piezas o claves. Conservamos el montaje.';return;
        }
        m.huesos=nuevo.huesos.map(b=>m.huesos.find(h=>h.id===b.id)??b);
        hueso=m.huesos[0];actualizar();
      });
    }else{
      aviso.textContent='Cambia el ángulo para guardar una clave en el cuadro actual.';
      numero('Duración en cuadros',m.frames,2,720,1,x=>{
        if(m.huesos.some(b=>b.claves.some(k=>k.f>=x))){
          queueMicrotask(()=>aviso.textContent='Hay claves después del corte. Quita esas claves antes de acortar.');return;
        }
        m.frames=x;frame=Math.min(x-1,frame);
      });
      numero('Cuadro',frame,0,m.frames-1,1,x=>frame=x);
      const angulo=Math.max(hueso.min??-360,Math.min(hueso.max??360,Math.round(giroEn(hueso.claves,frame,m.frames))));
      numero('Ángulo °',angulo,hueso.min??-360,hueso.max??360,1,clave);
      accion(prop,'Fijar clave',()=>{clave(angulo);actualizar()});
      accion(prop,'Quitar clave',()=>{clave(null);actualizar()});
      const rail=crear(prop,'div');
      for(const k of hueso.claves)accion(rail,'◆ '+k.f,()=>{frame=k.f;actualizar()});
    }
  }
  function cambiar(valor){
    cancelAnimationFrame(raf);lista.hidden=true;modo=valor;frame=Math.floor(frame);actualizar();
    if(modo==='Ver'){
      const inicio=performance.now();
      const ciclo=t=>{frame=(Math.max(0,t-inicio)*.024)%m.frames;pintar();raf=requestAnimationFrame(ciclo)};
      raf=requestAnimationFrame(ciclo);
    }
  }
  function xy(e){
    const r=lienzo.getBoundingClientRect(),lim=x=>Math.max(0,Math.min(1,x));
    return [lim((e.clientX-r.left)/r.width),lim((e.clientY-r.top)/r.height),r];
  }
  lienzo.onpointerdown=e=>{
    if(modo!=='Montar'||!e.isPrimary)return;
    const [x,y,r]=xy(e),dist=b=>Math.hypot((x-b.x)*r.width,(y-b.y)*r.height);
    const elegido=dist(hueso)<13?hueso:[...m.huesos].sort((a,b)=>dist(a)-dist(b))[0];
    if(dist(elegido)>22)return;
    hueso=elegido;arrastre=e.pointerId;lienzo.setPointerCapture(arrastre);actualizar();
  };
  lienzo.onpointermove=e=>{if(arrastre===e.pointerId){[hueso.x,hueso.y]=xy(e);pintar()}};
  lienzo.onlostpointercapture=()=>arrastre=null;
  panel.onclose=()=>{cancelAnimationFrame(raf);panel.remove()};
  document.body.append(panel);panel.showModal();cambiar(modo);
  for(const id of new Set([v.pieza,...m.huesos.map(b=>b.pieza),...Object.values(v.rostro?.capas??{}).map(x=>x.pieza)]))cargar(id);
}
