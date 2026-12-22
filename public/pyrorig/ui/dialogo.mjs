import {distribuir,advertencias,subirTurno} from '../factory/dialogo.mjs';
export function dirigirDialogo(host,e,elenco,voces,aplicar){
  const dlg=document.createElement('dialog');host.append(dlg);dlg.className='dialogo53';
  const add=(p,t,s='')=>{const n=document.createElement(t);n.textContent=s;p.append(n);return n};
  function boton(p,s,fn){const b=add(p,'button',s);b.type='button';b.onclick=fn;return b}
  add(dlg,'h2','Diálogos');dlg.setAttribute('aria-label','Diálogos');
  const filas=[...(voces?.duraciones||[])].map(([c,duracion])=>({c,duracion,nombre:elenco.find(x=>x.id===c.actor)?.nombre||'Actor',inicio:c.vozInicio??0,nivel:c.vozNivel??1})).sort((a,b)=>a.inicio-b.inicio);
  const lista=add(dlg,'section'),aviso=add(dlg,'output');
  function revisar(){const invalida=filas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90);for(const b of dlg.querySelectorAll("button"))if(b.textContent!=="Cancelar")b.disabled=invalida;aviso.textContent=advertencias(filas,e.duracion).join(' ')||'Voces dentro de la toma · '+e.duracion+' s'}
  function dibujar(){
    lista.replaceChildren();
    filas.forEach((f,i)=>{
      const fila=add(lista,'article');add(fila,'strong',f.nombre+' · '+f.duracion.toFixed(2)+' s');
      if(i)boton(fila,'Subir turno',()=>{if(subirTurno(filas,i))dibujar();else revisar()});
      const inicio=add(add(fila,'label','Entrada (s)'),'input');
      Object.assign(inicio,{type:'number',step:'any',min:0,max:90,value:f.inicio});
      inicio.oninput=()=>{f.inicio=inicio.valueAsNumber;inicio.setAttribute('aria-invalid',String(!Number.isFinite(f.inicio)||!inicio.checkValidity()));revisar()};
      const l=add(fila,'label'),texto=add(l,'span'),nivel=add(l,'input');
      Object.assign(nivel,{type:'range',min:0,max:150,value:Math.round(100*f.nivel)});
      nivel.oninput=()=>{f.nivel=nivel.valueAsNumber/100;texto.textContent='Volumen · '+nivel.value+' %'};nivel.oninput();
    });revisar();
  }
  if(filas.length){
    dibujar();
    for(const pausa of [0,.2,.5])boton(dlg,'Encadenar · '+pausa+' s',()=>{distribuir(filas,pausa);dibujar()});
    boton(dlg,'Aplicar',()=>{
      if(filas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90)){aviso.textContent='Revisa las entradas (0–90 s).';return}
      aplicar(filas);dlg.close();
    }).className='primary';
  }else aviso.textContent='En Expresión y voz, graba o importa una voz para la vista de cada actor visible.';
  boton(dlg,'Cancelar',()=>dlg.close());dlg.onclose=()=>dlg.remove();dlg.showModal();
}
