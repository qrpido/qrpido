import {dirigir,bocas} from '../factory/dialogo.mjs';
import {$} from './dom.mjs';
import {emociones,miradas,inicial,limite} from '../factory/actuacion.mjs';
import {EXPRESIONES_MEME,CLAVES_EXPRESIONES_MEME} from '../factory/expresiones-meme.mjs';
import {clave,revisarCara} from '../factory/rostro.mjs';
import {analizar,interpretar,sincronizar} from '../render/actuacion.mjs';
import {componer} from '../render/rostro.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {medirSuela,puntos,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {dibujarCuerpo} from '../render/cuerpo.mjs';

export async function actuar(v,fotos,hocico,aplicar,aviso){
  const tieneRostro=Boolean(v.rostro&&(Object.keys(v.rostro.capas||{}).length||Object.keys(v.rostro.zonas||{}).length));
  if(!tieneRostro){
    aviso.textContent='Configura primero piezas o zonas (trufa/mandíbula) en Editar rostro.';return;
  }
  const d=$('#actuar'),r=structuredClone(v.rostro),a=r.actuacion??=inicial();
  const index=new Map(fotos.map(p=>[clave(p),p])),imagenes=new Map();
  const vista={...v,rostro:r};
  let audio,buffer,fuente,pista,inicio=0,t=0,raf,marcha,completo=false,cerrado=false,turno=0,recMic=null,streamMic=null,timerMic=0;
  d.replaceChildren();
  function crear(p,tag,texto=''){
    const n=document.createElement(tag);n.textContent=texto;p.append(n);return n;
  }
  function boton(p,texto,fn){
    const b=crear(p,'button',texto);b.onclick=fn;return b;
  }
  const fila=()=>crear(d,'div'),cab=fila();
  crear(cab,'h2','Expresión y voz');boton(cab,'Cerrar',()=>d.close());
  const cv=crear(d,'canvas'),ctx=cv.getContext('2d');
  const mensaje=crear(d,'output','Preparando imágenes…');
  const herramientas=fila(),emocion=fila(),mirada=fila(),memes=fila();memes.setAttribute('aria-label','Expresiones Meme');
  const texto=crear(d,'input');texto.type='text';texto.maxLength=1200;texto.value=a.texto;
  texto.placeholder='Diálogo opcional para ajustar la boca';texto.setAttribute('aria-label',texto.placeholder);
  const medios=fila(),archivo=crear(medios,'input');archivo.type='file';archivo.hidden=true;archivo.accept='audio/*';
  const cargar=boton(medios,'+ Audio',()=>archivo.click());
  function pararGrabacion(cancelar){
    clearTimeout(timerMic);timerMic=0;
    const rM=recMic,sM=streamMic;
    recMic=null;streamMic=null;
    if(grabarBtn){grabarBtn.textContent='Grabar';grabarBtn.setAttribute('aria-pressed','false');}
    if(rM){if(cancelar)rM.onstop=null;try{if(rM.state!=='inactive')rM.stop();}catch{}}
    if(sM)for(const tr of sM.getTracks()){try{tr.stop();}catch{}}
  }
  const grabarBtn=boton(medios,'Grabar',async()=>{
    if(recMic){pararGrabacion(false);return;}
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder!=='function'){
      pistaInfo.textContent='Micrófono no disponible aquí. Usa + Audio.';return;
    }
    detener();
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      if(cerrado){for(const tr of stream.getTracks())tr.stop();return;}
      streamMic=stream;
      const mimes=['audio/webm;codecs=opus','audio/webm','audio/mp4'];
      const mime=mimes.find(m=>MediaRecorder.isTypeSupported?.(m))||'';
      const rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
      recMic=rec;
      const chunks=[];
      rec.ondataavailable=ev=>{if(ev.data?.size)chunks.push(ev.data);};
      rec.onstop=()=>{
        const blob=new Blob(chunks,{type:rec.mimeType||mime||'audio/webm'});
        pararGrabacion(true);
        if(!cerrado&&blob.size)abrirVoz(blob);
      };
      rec.start();
      grabarBtn.textContent='Detener grab.';grabarBtn.setAttribute('aria-pressed','true');
      pistaInfo.textContent='Grabando micrófono (máx. 60 s)…';
      timerMic=setTimeout(()=>{if(recMic===rec)pararGrabacion(false);},60000);
    }catch{
      pararGrabacion(true);
      pistaInfo.textContent='Permiso de micrófono denegado o no disponible.';
    }
  });
  const vozIaBtn=boton(medios,'Voz IA',async()=>{
    const txtV=String(a.texto||'').trim();
    if(!txtV){pistaInfo.textContent='Escribe primero el diálogo arriba para sintetizar la voz IA.';return;}
    if(!navigator?.onLine){pistaInfo.textContent='Sin conexión. Usa Grabar o + Audio en modo local.';return;}
    detener();ocupado(true);pistaInfo.textContent='Sintetizando voz IA en servidor…';
    try{
      const {generarVozIA}=await import('../connectors/boveda-ia.mjs');
      const res=await generarVozIA({texto:txtV});
      if(!cerrado)await abrirVoz(res.blob);
    }catch(e){
      if(!cerrado)pistaInfo.textContent='Voz IA: '+(e?.message||e);
    }finally{if(!cerrado)ocupado(false);}
  });
  const quitar=boton(medios,'Quitar voz',()=>{
    detener();turno++;delete r.voz;delete a.visemas;buffer=pista=null;t=0;actualizar();
  });
  const pistaInfo=crear(d,'small');
  const linea=fila(),play=boton(linea,'Reproducir',reproducir);
  const cursor=crear(linea,'input');cursor.type='range';cursor.min=0;cursor.step=.01;cursor.value=0;
  cursor.setAttribute('aria-label','Posición del ensayo');
  const reloj=crear(linea,'small');
  const marco=crear(d,'section');marco.className='onda55';marco.hidden=true;
  const onda=crear(marco,'canvas');onda.width=600;onda.height=80;onda.className='onda53';onda.hidden=true;
  const cabezal=crear(marco,'span');cabezal.setAttribute('aria-hidden','true');
  const labios=fila();
  function ir(x){detener();t=Math.min(+cursor.max,Math.max(0,x));pintar();rotulo()}
  onda.onclick=e=>{const r=onda.getBoundingClientRect();ir((e.clientX-r.left)/r.width*buffer.duration)};
  function dibujarOnda(){
    marco.hidden=onda.hidden=!pista;labios.replaceChildren();if(!pista)return;
    const g=onda.getContext('2d'),n=pista.energia.length;
    g.clearRect(0,0,600,80);g.fillStyle='#6ab8ff';
    pista.energia.forEach((v,i)=>{const h=Math.min(70,v/pista.alto*70);g.fillRect(i*600/n,40-h/2,Math.max(1,600/n),h)});
    g.fillStyle='#ffbb66';for(const x of a.visemas||[])g.fillRect(x.f*600/n,0,Math.max(2,600/n),80);
    const acento=boton(labios,'Acento de cejas',()=>{
      a.acentoVoz=!a.acentoVoz;acento.setAttribute('aria-pressed',String(a.acentoVoz));pintar();
    });
    acento.setAttribute('aria-pressed',String(!!a.acentoVoz));
    boton(labios,'−40 ms',()=>ir(t-pista.dt));boton(labios,'+40 ms',()=>ir(t+pista.dt));
    boton(labios,'Corregir boca',()=>{
      detener();if(t>=buffer.duration){mensaje.textContent="Elige un instante dentro de la grabación.";return}const f=Math.min(n-1,Math.floor(t/pista.dt+1e-7));
      const m=modal('Boca · '+(f*pista.dt).toFixed(2)+' s');
      const largo=crear(crear(m,'label','Duración en pasos de 40 ms'),'input');
      Object.assign(largo,{type:'number',min:1,max:25,value:2});
      for(const boca of [...bocas,'auto']){
        const b=boton(m,boca==='auto'?'Restaurar cálculo':boca.toUpperCase(),()=>{
          if(!largo.value||!largo.reportValidity())return;
          const fin=Math.min(n,f+largo.valueAsNumber);
          const xs=(a.visemas||[]).filter(x=>x.f<f||x.f>=fin);
          if(boca!=='auto')for(let j=f;j<fin;j++)xs.push({f:j,boca});
          a.visemas=xs.sort((x,y)=>x.f-y.f);pista=dirigir(sincronizar(pista,a.texto),a.visemas);
          m.close();dibujarOnda();ir(f*pista.dt);
        });
        b.disabled=boca!=='auto'&&!r.capas['boca_'+boca];
      }
      boton(m,'Cancelar',()=>m.close());
    });
  }
  function modal(titulo){
    const m=crear(d,'dialog');m.className='editor53';m.setAttribute('aria-label',titulo);
    crear(m,'h3',titulo);m.onclose=()=>m.remove();m.showModal();return m;
  }
  const secuencia=fila();secuencia.className='pistas-cara';
  const rotulo=()=>{if(secuencia.firstChild)secuencia.firstChild.textContent='+ Expresión en '+t.toFixed(2)+' s'};
  function editar(x){
    detener();const inicio=x?.inicio??t;
    const m=modal('Dirección facial');
    let relojCue=x?.reloj??'voz';
    const opciones=crear(m,'div');
    const modos=['voz','escena'].map(k=>boton(opciones,k==='voz'?'Voz':'Escena',()=>{relojCue=k;marcar()}));
    function marcar(){modos.forEach((b,j)=>b.setAttribute('aria-pressed',String(relojCue===(j?'escena':'voz'))))}
    marcar();
    const desde=crear(crear(m,'label','Inicio (s)'),'input');
    Object.assign(desde,{type:'number',min:0,max:90,step:'any',value:inicio});
    if(x)boton(m,'Ir a este instante',()=>{m.close();ir(inicio)});
    const dur=crear(crear(m,'label','Duración en segundos'),'input');
    Object.assign(dur,{type:'number',min:.01,max:90,step:'any',value:x?+(x.fin-inicio).toFixed(6):1});
    const l=crear(m,'label'),txt=crear(l,'span'),i=crear(l,'input');
    Object.assign(i,{type:'range',min:0,max:100,value:Math.round((x?.intensidad??.7)*100)});
    i.oninput=()=>txt.textContent='Intensidad · '+i.value+' %';i.oninput();
    const err=crear(m,'output');
    const resto=(a.intenciones||[]).filter(y=>y!==x);
    function terminar(xs){a.intenciones=xs;m.close();mostrarCues();actualizar()}
    function guardarCue(expresion){
      const inicio=desde.valueAsNumber,fin=Number((inicio+dur.valueAsNumber).toFixed(6));
      if(!desde.checkValidity()||!Number.isFinite(inicio)||fin>90.000001){err.textContent='Usa un intervalo entre 0 y 90 segundos.';return}
      if(!dur.checkValidity()||!Number.isFinite(fin)||fin<=inicio||resto.length>=120){err.textContent='Tramo inválido o límite de pistas.';return}
      if(resto.some(y=>(y.reloj??'voz')===relojCue&&inicio<y.fin&&fin>y.inicio)){err.textContent='Ya hay una expresión en ese tramo.';return}
      terminar([...resto,{inicio,fin,expresion,reloj:relojCue,intensidad:i.valueAsNumber/100}].sort((a,b)=>a.inicio-b.inicio));
    }
    if(x)boton(m,'Guardar cambios',()=>guardarCue(x.expresion)).className='primary';
    for(const [id,p] of Object.entries(EXPRESIONES_MEME))
      boton(m,p.etiqueta,()=>guardarCue(id)).setAttribute('aria-pressed',String(x?.expresion===id));
    if(x){const borrar=boton(m,'Eliminar',()=>{borrar.textContent='Confirmar eliminación';borrar.onclick=()=>terminar(resto)})}
    boton(m,'Cancelar',()=>m.close());
  }
  function mostrarCues(){
    secuencia.replaceChildren();boton(secuencia,'',()=>editar());rotulo();
    for(const x of a.intenciones||[])boton(secuencia,(x.reloj==='escena'?'Escena · ':'Voz · ')+x.inicio.toFixed(2)+'–'+x.fin.toFixed(2)+' s · '+EXPRESIONES_MEME[x.expresion].etiqueta,()=>editar(x));
  }
  mostrarCues();
  const guardar=boton(fila(),'Aplicar a la ficha',()=>{
    try{revisarCara(v,r,hocico,index);v.rostro=r;aplicar();d.close()}
    catch(e){mensaje.textContent=e.message}
  });guardar.className='primary';
  function botones(f,lista,k){
    f.replaceChildren();
    for(const valor of lista){
      const b=boton(f,valor[0].toUpperCase()+valor.slice(1),()=>{a[k]=valor;botones(f,lista,k);pintar()});
      b.setAttribute('aria-pressed',String(a[k]===valor));
    }
  }
  function pintar(){
    if(cerrado)return;
    const cara=interpretar(a,r.capas,t,pista);
    if(pista){cabezal.hidden=t>buffer.duration;cabezal.style.left=Math.max(0,Math.min(100,t/buffer.duration*100))+'%'}
    cursor.value=t;reloj.textContent=t.toFixed(2)+' s';
    ctx.setTransform(1,0,0,1,0,0);
    if(completo)dibujarCuerpo(ctx,vista,v.cuerpo,marcha,t,imagenes,false,{...cara,hocico});
    else{
      ctx.clearRect(0,0,cv.width,cv.height);
      ctx.scale(cv.width/v.w,cv.height/v.h);
      componer(ctx,v,r,imagenes,cara.boca,cara.ojos,hocico,cara.cejas,true,cara.pose,0,{coarticulacion:cara.coarticulacion});
    }
    const faltan=[];
    if(!r.capas.ojos_cerrados&&a.parpadeo)faltan.push('ojos cerrados');
    if(a.mirada==='auto'&&(!r.capas.ojos_izquierda||!r.capas.ojos_derecha))faltan.push('miradas laterales');
    if(!['auto','centro'].includes(a.mirada)&&!r.capas['ojos_'+a.mirada])faltan.push('mirada '+a.mirada);
    if(a.emocion!=='neutra'&&!r.capas['cejas_'+a.emocion]&&!r.capas['boca_'+a.emocion])faltan.push('expresión '+a.emocion);
    if(!r.capas.boca_mbp)faltan.push('boca MBP');
    if(pista&&!['aa','ee','oh','oo','fv','sh'].some(k=>r.capas['boca_'+k]))faltan.push('boca abierta');
    mensaje.textContent=faltan.length?'En Editar rostro agrega '+faltan.join(', ')+'.':'Vista local · '+cara.boca.slice(5).toUpperCase();
  }
  function actualizar(){
    dibujarOnda();rotulo();cursor.max=Math.max(buffer?.duration||7,...(a.intenciones||[]).map(x=>x.fin));quitar.hidden=!r.voz;
    pistaInfo.textContent=buffer?buffer.duration.toFixed(1)+' s · '+(a.texto.trim()?'Voz y diálogo':'Por volumen y pausas'):'Audio local · máximo 12 MB y 90 segundos';
    pintar();
  }
  function detener(){
    rotulo();cancelAnimationFrame(raf);play.textContent='Reproducir';
    if(fuente){fuente.onended=null;fuente.stop();fuente.disconnect();fuente=null}
  }
  function cuadro(){
    t=(fuente?audio.currentTime:performance.now()/1000)-inicio;
    if(t>=Number(cursor.max)){t=0;detener()}
    else raf=requestAnimationFrame(cuadro);
    pintar();
  }
  async function reproducir(){
    if(play.textContent==='Pausa'){detener();return}
    try{
      if(t>=Number(cursor.max))t=0;
      if(buffer&&t<buffer.duration){
        await audio.resume();if(cerrado||fuente||!buffer)return;
        fuente=audio.createBufferSource();fuente.buffer=buffer;fuente.connect(audio.destination);
        inicio=audio.currentTime-t;fuente.start(0,t);
      }else inicio=performance.now()/1000-t;
      play.textContent='Pausa';cuadro();
    }catch{detener();mensaje.textContent='No se pudo reproducir el audio.'}
  }
  function ocupado(si){
    for(const n of [guardar,play,cargar,grabarBtn,vozIaBtn,quitar,cursor,texto])n.disabled=si;
  }
  async function abrirVoz(blob){
    detener();const id=++turno;ocupado(true);
    try{
      if(!blob.size||blob.size>limite)throw Error('Elige una grabación de hasta 12 MB.');
      audio??=new AudioContext({sampleRate:24000});
      const nuevo=await audio.decodeAudioData(await blob.arrayBuffer());
      if(id!==turno)return;
      if(nuevo.duration>90)throw Error('Usa una toma de hasta 90 segundos.');
      if(blob!==r.voz)delete a.visemas;
      pista=dirigir(analizar(nuevo,a.texto),a.visemas);buffer=nuevo;r.voz=blob.slice();t=0;actualizar();
    }catch(e){if(!cerrado)pistaInfo.textContent=e.name==='Error'?e.message:'No pude leer la toma. Prueba WAV o MP3.'}
    finally{if(id===turno){ocupado(false);quitar.hidden=!r.voz}}
  }
  cursor.oninput=()=>ir(Number(cursor.value));
  texto.oninput=()=>{a.texto=texto.value;if(buffer)pista=dirigir(sincronizar(pista,a.texto),a.visemas);actualizar()};
  archivo.onchange=()=>{const f=archivo.files[0];archivo.value='';if(f)abrirVoz(f)};
  d.onclose=()=>{cerrado=true;turno++;pararGrabacion(true);detener();audio?.close();imagenes.clear();d.replaceChildren();d.onclose=null};
  ocupado(true);d.showModal();
  async function imagen(id){
    if(imagenes.has(id))return;
    const p=index.get(id),img=new Image();img.src=URL.createObjectURL(p.original);
    try{await img.decode();imagenes.set(id,{img,p,piv:p.rig?.pivote})}
    finally{URL.revokeObjectURL(img.src)}
  }
  try{
    revisarCara(v,r,hocico,index);
    await imagen(v.pieza);
    for(const c of Object.values(r.capas)){if(cerrado)return;await imagen(c.pieza)}
    if(cerrado)return;
    const tam=()=>{const s=Math.min(1,1200/Math.max(v.w,v.h));cv.width=completo?800:Math.max(1,v.w*s);cv.height=completo?600:Math.max(1,v.h*s)};
    tam();
    const cuerpo=boton(herramientas,'Ver cuerpo',async()=>{
      try{
        cuerpo.disabled=true;
        if(!marcha){
          if(!v.cuerpo?.capas.cabeza||!v.puntos.some(p=>p.k==='cabeza_pivote'))throw Error('Asigna la cabeza limpia y su pivote en Cuerpo.');
          const suelas={};
          for(const [k,c] of Object.entries(v.cuerpo.capas)){
            if(cerrado)return;
            await imagen(c.pieza);
            if(['pieDel','pieTras'].includes(k)){
              const f=imagenes.get(c.pieza),anc=resolverAnclajeCapa(v,puntos(v),k,'tobillo'+k.slice(3),c,f);suelas[k.slice(3)]=medirSuela(f.img,f.p,anc.piv.y)*c.s;
            }
          }
          marcha=prepararMarcha(v,v.cuerpo,suelas);marcha.evaluar(t);
        }
        completo=!completo;cuerpo.textContent=completo?'Ver rostro':'Ver cuerpo';tam();pintar();
      }catch(e){pistaInfo.textContent=e.message}
      finally{cuerpo.disabled=false}
    });
    const blink=boton(herramientas,'Parpadear',()=>{a.parpadeo=!a.parpadeo;blink.setAttribute('aria-pressed',String(a.parpadeo));pintar()});
    blink.setAttribute('aria-pressed',String(a.parpadeo));
    function pintarMemes(){
      memes.replaceChildren();
      for(const k of CLAVES_EXPRESIONES_MEME){
        const b=boton(memes,EXPRESIONES_MEME[k].etiqueta,()=>{a.expresion=k;pintarMemes();pintar()});
        b.setAttribute('aria-pressed',String((a.expresion||'neutra')===k));
      }
    }
    botones(emocion,emociones,'emocion');botones(mirada,miradas,'mirada');pintarMemes();
    actualizar();if(r.voz)await abrirVoz(r.voz);else ocupado(false);
  }catch(e){mensaje.textContent=e.message}
}
