// P4-05: disposición y controles. No dibuja, no se conecta a EDT ni toca IndexedDB.
export const ENCUADRES = ['centro','plano_general','zoom_actor','izq','der'];
export const LUCES = ['original','ambiente'];
export const DURACION_TOMA_MS = 60_000;
export const AJUSTES_TOMA = Object.freeze({encuadre:'centro',luz:'original',exposicion:100});

export function montarVistaHorizontalPiro(raiz,api) {
  const e=id=>raiz.getElementById(id), w=raiz.defaultView;
  const m=w.matchMedia('(orientation: landscape)'), play=e('play'), toggle=e('orientacion');
  const tabs=[...e('rpg').querySelectorAll('[role=tab]')];
  const vSelect=e('selectores-verticales'), vAcc=e('acciones-verticales'), controles=e('controles-verticales');
  const vPulso=e('pulso').parentElement;
  const selectores=['campo-universo','campo-escenario','campo-personaje'];
  const selec=new Map([['campo-universo','rpg-universo-campo'],['campo-escenario','rpg-escenario-campos'],['campo-personaje','rpg-personaje-campos']]);
  let forzada=null, horizontal=null, tab=0, firmaRig='', firmaTomas='';
  const arranca=raiz.createElement('span');
  vPulso.insertBefore(arranca,e('pulso'));arranca.hidden=true;
  function mover(h) {
    if(h){
      for(const id of selectores){
        const lugar=e(selec.get(id));lugar.prepend(e(id));
      }
      e('rpg-personaje-campos').append(e('campo-mano'),e('campo-boca'));
      e('rpg-acciones').append(e('universos'),e('cargar-arte'));
      e('rpg-pulso').append(e('pulso'));
    }else{
      for(const id of selectores)vSelect.append(e(id));
      controles.prepend(e('campo-mano'),e('campo-boca'));
      vAcc.append(e('universos'),e('cargar-arte'));
      arranca.after(e('pulso'));
    }
  }
  function orientar(){
    const h=forzada??m.matches;
    if(h===horizontal)return;
    horizontal=h;
    play.dataset.vista=h?'horizontal':m.matches?'vertical-forzada':'vertical';
    e('rpg').hidden=!h;e('panel-vertical').hidden=h;vSelect.hidden=h;
    toggle.textContent=h?'Vista vertical':'Vista horizontal';toggle.setAttribute('aria-pressed',String(h));
    if(h)e('ancla-chincheta').dataset.preparado='true';
    else delete e('ancla-chincheta').dataset.preparado;
    modoChincheta();
    mover(h);
    api.orientar(h);
    refrescar();
  }
  function modoChincheta(){
    api.chincheta?.(horizontal&&(tab===1||tab===3),tab===3?'timeline_fotograma':'personaje_vivo');
  }
  function elegir(i,focus=false){
    tab=i;modoChincheta();
    tabs.forEach((b,idx)=>{
      const a=idx===i;b.setAttribute('aria-selected',String(a));b.tabIndex=a?0:-1;e(b.getAttribute('aria-controls')).hidden=!a;
    });
    if(focus)tabs[i].focus();
    refrescar();
  }
  for(const [i,b] of tabs.entries()){
    b.onclick=()=>elegir(i);
    b.onkeydown=ev=>{
      let a=null;
      if(ev.key==='ArrowLeft')a=(tab+tabs.length-1)%tabs.length;
      if(ev.key==='ArrowRight')a=(tab+1)%tabs.length;
      if(ev.key==='Home')a=0;if(ev.key==='End')a=tabs.length-1;
      if(a!==null){ev.preventDefault();elegir(a,true);}
    };
  }
  function cambioOrientacion(){forzada=null;orientar();}
  m.addEventListener('change',cambioOrientacion);
  toggle.onclick=()=>{forzada=!horizontal;orientar();};
  e('encuadre').onchange=()=>api.editarEscena('encuadre',e('encuadre').value);
  e('luz').onchange=()=>api.editarEscena('luz',e('luz').value);
  e('exposicion').oninput=()=>api.editarEscena('exposicion',Number(e('exposicion').value));
  e('nueva-toma').onclick=()=>api.nuevaToma();
  e('reproducir').onclick=()=>api.alternarReproduccion();
  e('fotograma').oninput=()=>api.buscarFotograma(Number(e('fotograma').value));
  const btn=(txt,fn)=>{
    const b=raiz.createElement('button');b.type='button';b.textContent=txt;b.onclick=fn;return b;
  };
  function refrescarRigs(){
    const {vistas,piezas,angulo}=api.rig();
    const firma=JSON.stringify({vistas,piezas});
    if(firma!==firmaRig||!e('rpg-piezas').hasChildNodes()){
      firmaRig=firma;
      const lista=e('rpg-piezas');
      lista.replaceChildren(...piezas.map(({slot,url})=>{
        const row=raiz.createElement('li'), img=raiz.createElement('img');
        img.alt='';img.loading='lazy';img.src=url;row.title=slot;
        const texto=raiz.createElement('span');texto.textContent=slot.replaceAll('_',' ');
        row.append(img,texto);return row;
      }));
      if(!piezas.length){const p=raiz.createElement('li');p.textContent='Sin piezas cargadas';lista.append(p);}
      e('rpg-vistas').replaceChildren(...vistas.map(([id,nombre])=>{
        const b=btn(nombre,()=>api.elegirVista(id));b.dataset.angulo=id;return b;
      }));
    }
    for(const x of e('rpg-vistas').children)x.setAttribute('aria-pressed',String(x.dataset.angulo===angulo));
  }
  function refrescarTimeline(t){
    e('rpg-tiempo').dataset.modo=t.dirigido?'dirigido':'simple';
    const firma=t.tomas.join('|');
    if(firma!==firmaTomas||!e('tira').hasChildNodes()){
      firmaTomas=firma;e('tira').replaceChildren(...t.tomas.map((id,i)=>{
        const b=btn('Toma '+(i+1),()=>api.elegirToma(id));b.dataset.toma=id;return b;
      }));
    }
    for(const x of e('tira').children)x.setAttribute('aria-pressed',String(x.dataset.toma===t.toma));
    e('nueva-toma').disabled=!t.disponible||t.tomas.length>=24;
    e('reproducir').disabled=!t.disponible;e('reproducir').textContent=t.reproduciendo?'Pausar':'Reproducir';
    e('fotograma').disabled=!t.disponible;
    e('fotograma').max=String(t.totalFotogramas-1);
    e('fotograma').value=String(t.fotograma);
    const sec=(t.tiempo_ms/1000).toFixed(2).replace('.',',')+' s';
    e('tiempo-actual').value=sec;e('cuadro-actual').value=String(t.fotograma+1);
    e('fotograma').setAttribute('aria-valuetext','Fotograma '+(t.fotograma+1)+' · '+sec);
  }
  function refrescar(){
    if(!horizontal)return;
    if(tab===1)refrescarRigs();
    if(tab===2){
      const {encuadre,luz,exposicion}=api.escena();
      e('encuadre').value=encuadre;e('luz').value=luz;
      e('exposicion').value=String(exposicion);e('valor-exposicion').value=exposicion+' %';
    }
    if(tab===3)refrescarTimeline(api.timeline());
  }
  elegir(0);orientar();
  return {refrescar,desmontar(){
    m.removeEventListener('change',cambioOrientacion);toggle.onclick=null;
    for(const b of tabs){b.onclick=null;b.onkeydown=null;}
    for(const k of ['encuadre','luz','exposicion','nueva-toma','reproducir','fotograma']){e(k).onchange=null;e(k).oninput=null;e(k).onclick=null;}
  }};
}
