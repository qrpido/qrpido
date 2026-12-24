import {uid} from '../core/base.mjs';
import {distribuir,advertencias,subirTurno,LIMITE_VOZ_OBRA} from '../factory/dialogo.mjs';

export function dirigirDialogo(host,e,elenco,voces,aplicar,vocesObra=[],onCambioVoces=null){
  const dlg=document.createElement('dialog');host.append(dlg);dlg.className='dialogo53';
  const add=(p,t,s='')=>{const n=document.createElement(t);n.textContent=s;p.append(n);return n};
  function boton(p,s,fn){const b=add(p,'button',s);b.type='button';b.onclick=fn;return b}
  add(dlg,'h2','Diálogos');dlg.setAttribute('aria-label','Diálogos');
  const capasVis=(e?.capas||[]).filter(c=>c.visible&&c.actor);
  const filas=[...(voces?.duraciones||[])].map(([c,duracion])=>({
    c,duracion,nombre:elenco.find(x=>x.id===c.actor)?.nombre||'Actor',
    inicio:c.vozInicio??0,nivel:c.vozNivel??1
  })).sort((a,b)=>a.inicio-b.inicio);
  const lista=add(dlg,'section'),aviso=add(dlg,'output');
  function revisar(){
    const activas=filas.filter(f=>(f.nivel??1)>0);
    const invalida=activas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90);
    for(const b of dlg.querySelectorAll('button'))if(b.textContent!=='Cancelar')b.disabled=invalida;
    aviso.textContent=advertencias(filas,e.duracion).join(' ')||'Voces activas dentro de la toma · '+e.duracion+' s';
  }
  function asignarVozCapa(c,nombreActor){
    const sub=document.createElement('dialog');sub.className='opciones foto-selector';
    sub.setAttribute('aria-label','Voz de toma · '+nombreActor);
    add(sub,'h2','Voz en esta toma · '+nombreActor);
    const txtIn=add(add(sub,'label','Texto de la línea (lip-sync)'),'input');
    const actualPista=c.vozId?vocesObra.find(v=>v.id===c.vozId):null;
    txtIn.type='text';txtIn.maxLength=1200;txtIn.value=actualPista?.texto||'';
    txtIn.placeholder='Escribe la frase para ajustar la boca';
    const inp=document.createElement('input');inp.type='file';inp.accept='audio/*';inp.hidden=true;
    sub.append(inp);
    boton(sub,'+ Importar audio nuevo para esta toma',()=>inp.click()).className='primary';
    inp.onchange=()=>{
      const file=inp.files?.[0];inp.value='';
      if(!file)return;
      if(!file.size||file.size>LIMITE_VOZ_OBRA){aviso.textContent='Elige un audio de hasta 12 MB.';return}
      const nueva={id:uid(),nombre:(nombreActor+' · '+file.name).slice(0,80),texto:txtIn.value.trim(),blob:file.slice()};
      vocesObra.push(nueva);
      c.vozId=nueva.id;
      if((c.vozNivel??1)===0)c.vozNivel=1;
      if(c.vozInicio>=e.duracion)c.vozInicio=0;
      sub.close();dlg.close();onCambioVoces?.();
    };
    if(actualPista){
      boton(sub,'Guardar texto en pista actual',()=>{
        actualPista.texto=txtIn.value.trim();
        sub.close();dlg.close();onCambioVoces?.();
      });
    }
    for(const vo of vocesObra){
      boton(sub,(c.vozId===vo.id?'✓ ':'')+'Usar: '+vo.nombre,()=>{
        c.vozId=vo.id;
        if((c.vozNivel??1)===0)c.vozNivel=1;
        sub.close();dlg.close();onCambioVoces?.();
      });
    }
    if(c.vozId){
      boton(sub,'Volver a voz de la ficha',()=>{
        delete c.vozId;sub.close();dlg.close();onCambioVoces?.();
      });
    }
    boton(sub,'Cancelar',()=>sub.close());
    sub.onclose=()=>sub.remove();
    dlg.append(sub);sub.showModal();
  }
  function dibujar(){
    lista.replaceChildren();
    filas.forEach((f,i)=>{
      const fila=add(lista,'article');
      const pistaObra=f.c.vozId?vocesObra.find(v=>v.id===f.c.vozId):null;
      add(fila,'strong',f.nombre+' · '+f.duracion.toFixed(2)+' s'+(pistaObra?' · Toma: '+pistaObra.nombre:' · Voz de ficha'));
      if(i)boton(fila,'Subir turno',()=>{if(subirTurno(filas,i))dibujar();else revisar()});
      if(onCambioVoces)boton(fila,'Cambiar voz de esta toma',()=>asignarVozCapa(f.c,f.nombre));
      const inicio=add(add(fila,'label','Entrada (s)'),'input');
      Object.assign(inicio,{type:'number',step:'any',min:0,max:90,value:f.inicio});
      inicio.oninput=()=>{f.inicio=inicio.valueAsNumber;inicio.setAttribute('aria-invalid',String(!Number.isFinite(f.inicio)||!inicio.checkValidity()));revisar()};
      const l=add(fila,'label'),texto=add(l,'span'),nivel=add(l,'input');
      Object.assign(nivel,{type:'range',min:0,max:150,value:Math.round(100*f.nivel)});
      nivel.oninput=()=>{f.nivel=nivel.valueAsNumber/100;texto.textContent='Volumen · '+nivel.value+' %'+(f.nivel===0?' (silenciada)':'');revisar()};
      texto.textContent='Volumen · '+nivel.value+' %'+(f.nivel===0?' (silenciada)':'');
    });
    if(onCambioVoces){
      for(const c of capasVis){
        if(filas.some(f=>f.c===c))continue;
        const nom=elenco.find(x=>x.id===c.actor)?.nombre||'Actor';
        const art=add(lista,'article');
        add(art,'strong',nom+' · Sin voz asignada');
        boton(art,'+ Asignar voz solo a esta toma',()=>asignarVozCapa(c,nom));
      }
    }
    revisar();
  }
  if(filas.length||capasVis.length){
    dibujar();
    if(filas.length){
      for(const pausa of [0,.2,.5])boton(dlg,'Encadenar · '+pausa+' s',()=>{distribuir(filas,pausa);dibujar()});
      boton(dlg,'Aplicar',()=>{
        const activas=filas.filter(f=>(f.nivel??1)>0);
        if(activas.some(f=>!Number.isFinite(f.inicio)||f.inicio<0||f.inicio>90)){aviso.textContent='Revisa las entradas (0–90 s).';return}
        aplicar(filas);dlg.close();
      }).className='primary';
    }
  }else aviso.textContent='Añade un actor visible al escenario para dirigir sus diálogos.';
  boton(dlg,'Cancelar',()=>dlg.close());dlg.onclose=()=>dlg.remove();dlg.showModal();
}
