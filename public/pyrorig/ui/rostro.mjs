import {$} from './dom.mjs';
import {nuevaCara,clave,grupo,canales,canalesAvanzados,situar,revisarCara,caja} from '../factory/rostro.mjs';
const todosCanales=[...canales,...canalesAvanzados];
import {componer,secuencia} from '../render/rostro.mjs';
const nombres={boca:'Boca',ojos:'Ojos',cejas:'Cejas',trufa_fija:'Trufa fija',mandibula_mascara:'Mandíbula',ojos_abiertos:'Abiertos',ojos_cerrados:'Cerrados',boca_interior:'Interior',boca_lengua:'Lengua',boca_dientes:'Dientes',parpado_izq:'Párp. izq',parpado_der:'Párp. der',pupila_izq:'Pupila izq',pupila_der:'Pupila der',ceja_izq:'Ceja izq',ceja_der:'Ceja der'};
function boton(t,fn,activo){
  const b=document.createElement('button');b.textContent=t;b.onclick=fn;
  if(activo!==undefined)b.setAttribute('aria-pressed',String(activo));
  return b;
}
export function editarRostro(v,fotos,hocico,aplicar){
  const dialog=$('#rostro'),cv=$('#caraLienzo'),aviso=$('#caraAviso');
  const r=structuredClone(v.rostro||nuevaCara()),index=new Map(fotos.map(p=>[clave(p),p]));
  const imagenes=new Map(),urls=[];
  let k=hocico&&!r.zonas.trufa_fija?'trufa_fija':'boca_mbp';
  let boca=canales.find(x=>grupo(x)==='boca'&&r.capas[x])||'boca_mbp',ojos='ojos_abiertos',cejas='cejas';
  if(grupo(k)==='boca')k=boca;
  let inicio=null,timer=0,turno=0,seleccion=false;
  function url(blob){const u=URL.createObjectURL(blob);urls.push(u);return u}
  function parar(){clearInterval(timer);timer=0;$('#ensayoCara').textContent='Ensayar'}
  function cerrar(){parar();turno++;for(const u of urls)URL.revokeObjectURL(u);
    for(const obj of imagenes.values())URL.revokeObjectURL(obj.img.src);imagenes.clear();cv.width=cv.height=1;cv.onpointerdown=cv.onpointermove=cv.onpointerup=cv.onpointercancel=null;
    for(const id of ['caraCerrar','ensayoCara','soltarCara','asignarCara','menosCara','masCara','aplicarCara'])$('#'+id).onclick=null;
    for(const id of ['gruposCara','formasCara','recursosCara'])$('#'+id).replaceChildren();
    dialog.onclose=null;
  }
  dialog.onclose=cerrar;
  $('#caraCerrar').onclick=()=>dialog.close();
  const s=Math.min(1,1450/Math.max(v.w,v.h));
  cv.width=Math.max(1,Math.round(v.w*s));cv.height=Math.max(1,Math.round(v.h*s));
  const ctx=cv.getContext('2d');
  async function dibujar(mensaje=''){
    const n=++turno;
    const necesarios=new Set([v.pieza,...[ojos,boca,cejas,'boca_interior','boca_lengua','boca_dientes','parpado_izq','parpado_der','pupila_izq','pupila_der','ceja_izq','ceja_der'].map(x=>r.capas[x]?.pieza).filter(Boolean)]);
    try{
      for(const [id,obj] of imagenes)if(!necesarios.has(id)){URL.revokeObjectURL(obj.img.src);imagenes.delete(id)}
      for(const id of necesarios){
        if(!imagenes.has(id)){
          const p=index.get(id),img=new Image();img.src=URL.createObjectURL(p.original);
          imagenes.set(id,{img,p,listo:img.decode()});
        }
        await imagenes.get(id).listo;
        if(n!==turno)return;
      }
      ctx.setTransform(cv.width/v.w,0,0,cv.height/v.h,0,0);
      ctx.clearRect(0,0,v.w,v.h);
      const alerta=componer(ctx,v,r,imagenes,boca,ojos,hocico,cejas);
      if(!timer){
        for(const [key,b] of Object.entries(r.zonas)){
          ctx.strokeStyle=key==='trufa_fija'?'#64e9c3':'#5abaff';
          ctx.lineWidth=(k===key?3:1)/s;ctx.strokeRect(b.x,b.y,b.w,b.h);
        }
        const a=r.anclas[grupo(k)];
        if(a){ctx.strokeStyle='#bde6ff';ctx.lineWidth=2/s;ctx.beginPath();ctx.arc(a.x,a.y,6/s,0,Math.PI*2);ctx.stroke()}
      }
      aviso.textContent=mensaje||alerta||(todosCanales.includes(k)?'Usa una base limpia. Arrastra el pivote. La escala se comparte por grupo.':'Arrastra en la imagen para delimitar '+nombres[k].toLowerCase()+'.');
    }catch(e){if(n===turno)aviso.textContent='No se pudo mostrar la imagen. '+e.message}
  }
  function elegir(key){parar();k=key;seleccion=false;
    if(grupo(k)==='boca')boca=k;
    if(grupo(k)==='ojos')ojos=k;
    if(grupo(k)==='cejas')cejas=k;
    controles();
  }
  const recursos=$('#recursosCara');
  const candidatas=fotos.filter(p=>p.rig&&clave(p)!==v.pieza);
  recursos.replaceChildren(...candidatas.map(p=>{
    const b=boton(p.nombre,()=>{
      situar(v,r,k,p);seleccion=false;controles();
    });
    const img=new Image();img.alt='';img.src=url(p.mini);b.prepend(img);return b;
  }));
  if(!candidatas.length)recursos.textContent='Prepara una pieza con pivote en Piezas.';
  function controles(){
    const g=grupo(k),zona=!todosCanales.includes(k),a=r.anclas[g];
    $('#gruposCara').replaceChildren(...['boca','ojos','cejas','trufa_fija','mandibula_mascara'].map(x=>
      boton(nombres[x],()=>elegir(x==='boca'?boca:x==='ojos'?ojos:x==='cejas'?cejas:x),zona?x===k:x===g)));
    const formas=$('#formasCara');formas.hidden=zona;
    formas.replaceChildren(...todosCanales.filter(x=>grupo(x)===g).map(x=>boton(((x==='cejas'?'Neutras':nombres[x])||x.split('_')[1].toUpperCase())+(r.capas[x]?' •':''),()=>elegir(x),x===k)));
    recursos.hidden=zona||(!seleccion&&!!r.capas[k]);
    $('#asignarCara').hidden=zona||!r.capas[k];
    $('#vozCara').hidden=g!=='boca';
    $('#menosCara').hidden=$('#masCara').hidden=$('#escalaCara').hidden=!a;
    $('#escalaCara').textContent=a?Math.round(a.s*100)+'%':'';
    $('#soltarCara').disabled=!(r.capas[k]||r.zonas[k]);
    $('#cuentaCara').textContent=Object.keys(r.capas).length+' capas';
    dibujar();
  }
  $('#asignarCara').onclick=()=>{seleccion=!seleccion;controles()};
  $('#soltarCara').onclick=()=>{
    parar();delete r.capas[k];delete r.zonas[k];
    if(!Object.keys(r.capas).some(x=>grupo(x)===grupo(k)))delete r.anclas[grupo(k)];
    controles();
  };
  for(const [id,factor] of [['menosCara',1/1.1],['masCara',1.1]])$('#'+id).onclick=()=>{
    parar();const a=r.anclas[grupo(k)];a.s=Math.max(.01,Math.min(20,a.s*factor));controles();
  };
  function punto(e){
    const b=cv.getBoundingClientRect();
    return {x:Math.min(v.w-1,Math.max(0,Math.floor((e.clientX-b.left)*v.w/b.width))),
      y:Math.min(v.h-1,Math.max(0,Math.floor((e.clientY-b.top)*v.h/b.height)))};
  }
  function arrastrar(e){
    if(!inicio||inicio.id!==e.pointerId)return;
    const p=punto(e),a=r.anclas[grupo(k)];
    if(a)Object.assign(a,p);
    else if(!todosCanales.includes(k))r.zonas[k]=caja(inicio.p,p);
    dibujar();
  }
  cv.onpointerdown=e=>{if(!e.isPrimary)return;parar();cv.setPointerCapture(e.pointerId);inicio={id:e.pointerId,p:punto(e)};arrastrar(e)};
  cv.onpointermove=arrastrar;
  cv.onpointerup=e=>{arrastrar(e);inicio=null};
  cv.onpointercancel=()=>{inicio=null};
  $('#ensayoCara').onclick=()=>{
    if(timer){parar();elegir(k);return}
    const {pasos,faltan}=secuencia($('#textoCara').value,r.capas);
    if(!pasos.length){aviso.textContent='Asigna una boca de la frase antes de ensayar.';return}
    let i=0;$('#ensayoCara').textContent='Detener';
    timer=setInterval(()=>{
      if(i>=pasos.length){parar();elegir(k);dibujar(faltan.length?'Faltan '+faltan.map(x=>x.slice(5).toUpperCase()).join(', '):'Ensayo terminado.');return}
      boca=pasos[i++];dibujar('Ensayo visual · '+boca.slice(5).toUpperCase());
    },260);
  };
  $('#aplicarCara').onclick=()=>{
    try{revisarCara(v,r,hocico,index);v.rostro=r;dialog.close();aplicar()}
    catch(e){aviso.textContent=e.message}
  };
  dialog.showModal();controles();
}

