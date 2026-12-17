import {gestos,modo,mano} from '../factory/gestos.mjs';
export function elegirGesto(fila,l,r,boton,cambiar){
  fila.replaceChildren();
  for(const [k,t] of Object.entries(gestos)){
    boton(fila,t,()=>{
      r.gestos??={};r.gestos[l]=k;cambiar(mano(r,l));
    },modo(r,l)===k);
  }
}
export function editarAgarre(aj,o,url,boton,actualizar){
  const plano=document.createElement('figure'),img=new Image(),marca=document.createElement('i');
  plano.className='agarre';img.src=url;img.alt='Toca el punto de agarre';img.draggable=false;
  plano.append(img,marca);aj.prepend(plano);
  const situar=()=>{
    marca.style.left=o.x*100+'%';marca.style.top=o.y*100+'%';
  };
  situar();
  function mover(e){
    const rect=plano.getBoundingClientRect();
    o.x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
    o.y=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));situar();
  }
  plano.onpointerdown=e=>{plano.setPointerCapture(e.pointerId);mover(e)};
  plano.onpointermove=e=>{if(plano.hasPointerCapture(e.pointerId))mover(e)};
  plano.onlostpointercapture=actualizar;
  const b=boton(aj,o.encima?'Delante':'Detrás',()=>{
    o.encima=!o.encima;b.textContent=o.encima?'Delante':'Detrás';actualizar();
  });
  b.title='Orden del objeto respecto a la mano';
}
