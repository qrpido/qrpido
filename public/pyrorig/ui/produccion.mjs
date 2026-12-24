import {evaluarCompuertaSalida} from '../factory/progreso.mjs';
import {paquete} from '../storage/copias.mjs';
import {episodio,serie,bloques,duracion,cambios,continuar} from '../core/produccion.mjs';
import {srt} from '../core/montaje.mjs';
import {ensayo} from './montaje.mjs';
import {descargar} from './dom.mjs';
import {exportarCortoWebm} from '../render/salida.mjs';
import {mostrarAnuncioRecompensado} from './anuncio.mjs';
export function produccion(padre,lista,actual,elenco,fotos,seleccionar,respaldo,obra,vocesObra=obra?.voces||[]){
  function nodo(p,tag,t=''){const el=document.createElement(tag);el.textContent=t;p.append(el);return el}
  const d=nodo(padre,'dialog');d.className='prod67';d.setAttribute('aria-label','Producción');
  let tope=20,seleccion=[actual],indice=0,ctrl=null;
  const btn=(p,t,fn)=>{const b=nodo(p,'button',t);b.onclick=fn;return b};
  const fila=p=>{const f=nodo(p,'div');f.className='acciones67';return f};
  const tiempo=xs=>duracion(xs)/1000+' s';
  const cab=fila(d);nodo(cab,'strong','Producción');btn(cab,'Volver',()=>d.close());
  const cuerpo=nodo(d,'section'),estado=nodo(d,'output');
  const cancelar=btn(d,'Cancelar exportación',()=>ctrl?.abort());cancelar.hidden=true;
  d.oncancel=ev=>{if(ctrl)ev.preventDefault()};
  d.onclose=()=>d.remove();
  function pintar(){
    cuerpo.replaceChildren();
    const grupos=bloques(lista,tope);
    const a=lista[indice],ep=lista.filter(x=>episodio(x)===episodio(a)),sec=ep.filter(x=>serie(x)===serie(a));
    const g=grupos.find(x=>x.includes(a));
    const top=fila(cuerpo);
    for(const n of [15,20])btn(top,'Hasta '+n+' s',()=>{tope=n;pintar()}).setAttribute('aria-pressed',String(n===tope));
    nodo(cuerpo,'small','Cortes sin dividir tomas. Un plano largo conserva su duración.');
    const banda=nodo(cuerpo,'div');banda.className='bloques67';
    grupos.forEach((xs,i)=>{
      const b=btn(banda,'B'+(i+1)+' · '+tiempo(xs),()=>{indice=lista.indexOf(xs[0]);pintar()});
      b.setAttribute('aria-pressed',String(xs===g));
      if(xs===g)requestAnimationFrame(()=>{banda.scrollLeft=b.offsetLeft-banda.offsetLeft});
    });
    nodo(cuerpo,'strong',episodio(a)+' / '+serie(a));
    for(const x of g){
      const i=lista.indexOf(x);
      const b=btn(cuerpo,x.nombre+' · '+tiempo([x]),()=>{indice=i;pintar()});
      b.setAttribute('aria-pressed',String(x===a));
      const avisos=cambios(lista[i-1],x);
      if(avisos.length)nodo(cuerpo,'small',avisos.join(' · '));
    }
    if(duracion(g)>tope*1000)nodo(cuerpo,'small','La toma supera el objetivo de duración.');
    const opciones=fila(cuerpo);
    const titulo=nodo(cuerpo,'strong'),acciones=fila(cuerpo);
    function elegir(xs,t){
      seleccion=xs;titulo.textContent=t+' · '+xs.length+' '+(xs.length===1?'toma':'tomas')+' · '+tiempo(xs);
      for(const b of opciones.children)b.setAttribute('aria-pressed',String(b.textContent===t));
      const mixto=xs.some(x=>x.formato!==xs[0].formato);
      for(const b of acciones.children)b.disabled=mixto;
      estado.textContent=mixto?'Formatos distintos. Exporta por bloques.':'';
    }
    for(const [t,xs] of [['Bloque',g],['Secuencia',sec],['Episodio',ep]])btn(opciones,t,()=>elegir(xs,t));
    const raiz=()=>('pyrorig-'+titulo.textContent.split(' ')[0]+'-T'+(lista.indexOf(seleccion[0])+1));
    btn(acciones,'Vista previa',()=>ensayo(d,seleccion,elenco,fotos,vocesObra));
    btn(acciones,'SRT',()=>{
      const texto=srt(seleccion);
      if(texto)descargar(new Blob([texto],{type:'text/plain;charset=utf-8'}),raiz()+'.srt');
      else estado.textContent='Sin subtítulos en la selección.';
    });
    btn(acciones,'Copia editable',async()=>{
      const archivo=raiz()+'.pyrorig';
      const datos={...obra,nombre:(obra.nombre.slice(0,65)+' · '+titulo.textContent.split(' · ')[0]+' T'+(lista.indexOf(seleccion[0])+1)),escenas:seleccion,elenco,...(vocesObra?.length?{voces:vocesObra}:{})};
      try{
        cuerpo.inert=cab.inert=true;
        const blob=await paquete(datos,fotos);
        descargar(blob,archivo);
        estado.textContent='Copia lista con todas las piezas, voces y personajes.';
      }catch(err){estado.textContent=err.message}
      finally{cuerpo.inert=cab.inert=false}
    });
    nodo(cuerpo,'small','La copia incluye el reparto completo, sus voces, todas las piezas y el texto de la obra. Solo se filtran las tomas.');
    btn(acciones,'Exportar WebM',async()=>{
      if(ctrl)return;
      const idxF=new Map((fotos||[]).map(x=>[x.clave||x.sha,x]));
      const gate=evaluarCompuertaSalida(seleccion,elenco,idxF);
      let esBorrador=false;
      if(gate.bloqueado){
        esBorrador=await new Promise(ok=>{
          const gDlg=nodo(d,'dialog');gDlg.className='opciones foto-selector';gDlg.setAttribute('aria-label','Revisión previa a exportar');
          nodo(gDlg,'h2','Revisión previa');
          nodo(gDlg,'small',gate.motivos.slice(0,5).join(' · '));
          const bVol=btn(gDlg,'Volver a corregir',()=>{gDlg.close();ok(false)});bVol.className='primary';
          btn(gDlg,'Exportar como borrador',()=>{gDlg.close();ok(true)});
          gDlg.oncancel=()=>ok(false);gDlg.onclose=()=>gDlg.remove();gDlg.showModal();
        });
        if(!esBorrador)return;
      }
      const canvas=document.createElement('canvas');
      ctrl=new AbortController();cab.inert=cuerpo.inert=true;cancelar.hidden=false;
      estado.textContent='Preparando '+tiempo(seleccion)+'…';
      try{
        const ad=await mostrarAnuncioRecompensado({motivo:'Exportar selección WebM'});
        if(!ad.ok||ctrl.signal.aborted){estado.textContent='Exportación cancelada.';return}
        const r=await exportarCortoWebm({escenas:seleccion,elenco,fotos,canvas,fps:24,signal:ctrl.signal,vocesObra,
          onAviso:m=>estado.textContent=m,
          onProgreso:(t,total,i,n)=>estado.textContent='Toma '+i+'/'+n+' · '+t.toFixed(1)+' s'});
        if(ctrl.signal.aborted)throw new DOMException('Cancelado','AbortError');
        descargar(r.blob,raiz()+'.webm');estado.textContent='WebM listo'+(esBorrador?' (borrador)':'')+' · '+r.recibo.resumen;
      }catch(e){estado.textContent=e.name==='AbortError'?'Exportación cancelada.':e.message}
      finally{canvas.width=canvas.height=1;ctrl=null;cab.inert=cuerpo.inert=false;cancelar.hidden=true}
    });
    elegir(g,'Bloque');
    const edit=nodo(cuerpo,'details');nodo(edit,'summary','Organizar toma · '+a.nombre);
    const campo=(t,v)=>{const i=nodo(nodo(edit,'label',t),'input');i.value=v;i.maxLength=60;return i};
    const nombre=campo('Episodio',episodio(a)),parte=campo('Secuencia',serie(a));
    const corte=nodo(nodo(edit,'label','Empezar bloque aquí '),'input');corte.type='checkbox';corte.checked=!!a.corteBloque;
    btn(edit,'Aplicar a esta toma',()=>{
      if(!nombre.value.trim()||!parte.value.trim()){estado.textContent='Completa los dos nombres.';return}
      Object.assign(a,{episodio:nombre.value.trim(),secuenciaNombre:parte.value.trim(),corteBloque:corte.checked});
      respaldo();pintar();estado.textContent='Aplicado. Pulsa Guardar en Escenarios.';
    });
    const bib=nodo(cuerpo,'details');nodo(bib,'summary','Reutilizar reparto y decorado');
    nodo(bib,'small','Nueva toma tras la seleccionada, con su cámara final, capas y actores. Voz silenciada y desplazada al final. Ajusta su entrada en Diálogos. La actuación reinicia con la vista.');
    btn(bib,'Crear continuación',()=>{
      if(lista.length>=40){estado.textContent='Máximo 40 tomas.';return}
      const n=continuar(a);lista.splice(indice+1,0,n);respaldo();d.close();seleccionar(n);
    });
    btn(cuerpo,'Editar esta toma',()=>{d.close();seleccionar(a)});
  }
  indice=lista.indexOf(actual);pintar();d.showModal();
}
