import {secuencia,indiceToma,validarMontaje} from '../core/montaje.mjs';
import {busVocal,conectarVoz} from './mezcla.mjs';
import {dirigir} from '../factory/dialogo.mjs';
import {firma} from '../core/base.mjs';
import {formatos} from '../core/escenas.mjs';
import {analizar} from './actuacion.mjs';
import {prepararEscena,componerEscena} from './escenas.mjs';
import {exportarMasterPiro} from './master.mjs';
import {exportarWebmDeterminista} from './webm-muxer.mjs';

async function decodificarBlob(blob){
  const ab=await blob.arrayBuffer();
  const Off=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
  if(typeof Off==='function'){
    const ctx=new Off(1,1,24000);
    return await ctx.decodeAudioData(ab.slice(0));
  }
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(typeof AC!=='function')return null;
  const ctx=new AC({sampleRate:24000});
  try{return await ctx.decodeAudioData(ab.slice(0));}
  finally{try{await ctx.close();}catch{}}
}

export async function prepararVocesEscena(e,elenco,audio=new WeakMap(),vocesObra=[]){
  const duraciones=new Map(),pistas=new Map(),blobs=new Map(),clips=[],buffers=[],avisos=[];
  const durMaxMs=Math.max(1000,Math.round((Number(e?.duracion)||6)*1000));
  const mapaVoces=new Map((Array.isArray(vocesObra)?vocesObra:[]).map(x=>[x.id,x]));
  let idx=0;
  for(const c of (e?.capas||[])){
    if(!c?.visible||!c.actor)continue;
    const f=(elenco||[]).find(x=>x.id===c.actor);
    const v=f?.vistas?.find(x=>x.k===c.vista);
    const pistaObra=c.vozId?mapaVoces.get(c.vozId):null;
    const voz=pistaObra?.blob||v?.rostro?.voz;
    if(!(voz instanceof Blob)||!voz.size)continue;
    const id='voz_'+(idx++);
    blobs.set(id,voz);
    try{
      if(!audio.has(voz))audio.set(voz,decodificarBlob(voz));
      const buf=await audio.get(voz);
      if(!buf)continue;
      const texto=pistaObra?(pistaObra.texto||''):(v?.rostro?.actuacion?.texto||'');
      const marcas=pistaObra?pistaObra.visemas:v?.rostro?.actuacion?.visemas;
      const inicioMs=Math.round(Math.max(0,Math.min(durMaxMs,(Number(c.vozInicio)||0)*1000)));
      const inicioSec=inicioMs/1000;
      duraciones.set(c,buf.duration);
      pistas.set(c,{...dirigir(analizar(buf,texto),marcas),inicio:Number(c.vozInicio)||0,desdeCapa:Boolean(pistaObra),...(pistaObra?{texto,acentoVoz:pistaObra.acentoVoz,intenciones:pistaObra.intenciones}:{})});
      const ganancia=c.vozNivel??1;
      if(inicioMs<durMaxMs&&ganancia>0){
        const durMs=Math.min(durMaxMs-inicioMs,Math.max(1,Math.round(buf.duration*1000)));
        buffers.push({id,ganancia,buffer:buf,inicio:inicioSec,durSec:durMs/1000});
        clips.push({pista:'dialogo',recurso_id:id,inicio_ms:inicioMs,duracion_ms:durMs,ganancia,mute:false,offset_ms:0});
      }
    }catch{
      avisos.push('No se pudo decodificar la voz de '+(f?.nombre||c.actor)+'.');
    }
  }
  return {duraciones,pistas,blobs,clips,buffers,avisos};
}

export function reproducirVoces(buffers,offsetSec=0){
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Array.isArray(buffers)||!buffers.length||typeof AC!=='function')return()=>{};
  let ctx,fuentes=[],parado=false;
  try{
    ctx=new AC();
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    const bus=busVocal(ctx,ctx.destination),base=ctx.currentTime;
    for(const item of buffers){
      if(!item?.buffer)continue;
      const ini=Number(item.inicio)||0;
      const dur=Math.min(item.buffer.duration,Number(item.durSec)||item.buffer.duration);
      const off=Math.max(0,offsetSec);
      if(off>=ini+dur)continue;
      const src=ctx.createBufferSource();
      src.buffer=item.buffer;
      conectarVoz(ctx,src,bus,item.ganancia);
      if(off<=ini)src.start(base+(ini-off),0,Math.max(0.01,dur));
      else src.start(base,off-ini,Math.max(0.01,dur-(off-ini)));
      fuentes.push(src);
    }
  }catch{return()=>{};}
  return()=>{
    if(parado)return;parado=true;
    for(const s of fuentes){try{s.stop();s.disconnect();}catch{}}
    fuentes=[];
    try{ctx?.close();}catch{}
  };
}

export async function exportarMasterEscena({obra,escena,recursos,voces,canvas,fps=24,onProgreso,signal}){
  const durMs=Math.round((Number(escena?.duracion)||0)*1000);
  if(!durMs||durMs>60000)throw Error('El máster TAR admite hasta 60 s por escena (usa Video WebM para 90 s).');
  const ctx=canvas.getContext('2d');
  const sha256_canonico=await firma({obra:obra?.id||'',escena});
  const renderFrame=async frame=>{
    componerEscena(ctx,escena,recursos,frame.tiempo_ms/1000,{salida:true});
    return await new Promise((ok,no)=>{
      canvas.toBlob(b=>b?ok(b):no(Error('No se pudo codificar el cuadro PNG.')),'image/png');
    });
  };
  return await exportarMasterPiro({
    proyecto:{sha256_canonico,fps,duracion_ms:durMs},
    audio:voces?.clips||[],
    leerAudio:clip=>voces?.blobs?.get(clip.recurso_id),
    renderFrame,onProgreso,signal
  });
}

export function construirReciboSalida({ruta='webcodecs_determinista',motivoFallback=null,duracionSec=0,fpsObjetivo=24,fpsMedidos=fpsObjetivo,cuadros=0,conAudio=false,clipsAudio=0,avisos=[]}={}){
  const etqRuta=ruta==='webcodecs_determinista'?'WebCodecs 24 FPS':'MediaRecorder tiempo real';
  const partes=[etqRuta,Number(duracionSec||0).toFixed(1)+' s',Number(fpsMedidos||0).toFixed(1)+' fps',conAudio?('con voz ('+clipsAudio+')'):'sin voz'];
  if(motivoFallback)partes.push('fallback: '+motivoFallback);
  return {ruta,motivoFallback,duracionSec:Number(duracionSec||0),fpsObjetivo,fpsMedidos:Number(fpsMedidos||0),cuadros,conAudio:Boolean(conAudio),clipsAudio,avisos:[...avisos],resumen:partes.join(' · ')};
}

export async function exportarVideoWebm({canvas,escena,recursos,buffers=[],fps=24,onProgreso,onAviso,signal}){
  const dur=Number(escena.duracion)||6;
  let motivoFallback=null;
  try{
    const ctxD=canvas.getContext('2d');
    const det=await exportarWebmDeterminista({
      canvas,durSec:dur,fps,buffers,signal,
      pintar:t=>componerEscena(ctxD,escena,recursos,t,{salida:true}),
      onProgreso:(t,tot)=>onProgreso?.(t,tot)
    });
    if(det?.blob?.size){
      const cuadros=Math.max(1,Math.round(dur*fps));
      return {...det,recibo:construirReciboSalida({ruta:'webcodecs_determinista',duracionSec:dur,fpsObjetivo:fps,fpsMedidos:fps,cuadros,conAudio:buffers.length>0,clipsAudio:buffers.length})};
    }
    motivoFallback='WebCodecs no devolvió datos';
  }catch(e){
    if(e?.name==='AbortError')throw e;
    motivoFallback=e?.message||'WebCodecs no disponible';
  }
  onAviso?.('Aviso: exportando en tiempo real (MediaRecorder) porque falló WebCodecs ('+motivoFallback+').');
  if(typeof globalThis.MediaRecorder!=='function'||typeof canvas?.captureStream!=='function'){
    throw Error('Este navegador no soporta grabación WebM ('+motivoFallback+'). Usa Máster TAR.');
  }
  const mimes=['video/webm;codecs=vp8,opus','video/webm;codecs=vp8','video/webm;codecs=vp9,opus','video/webm'];
  const mime=mimes.find(m=>MediaRecorder.isTypeSupported?.(m))||'';
  return await new Promise((resolve,reject)=>{
    const ctx=canvas.getContext('2d');
    const vStream=canvas.captureStream(fps);
    const tracks=[...vStream.getVideoTracks()];
    let aCtx=null,fuentes=[];
    const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(buffers.length&&typeof AC==='function'){
      try{
        aCtx=new AC();
        const dest=aCtx.createMediaStreamDestination(),bus=busVocal(aCtx,dest);
        for(const item of buffers){
          if(!item?.buffer)continue;
          const src=aCtx.createBufferSource();
          src.buffer=item.buffer;
          conectarVoz(aCtx,src,bus,item.ganancia);
          fuentes.push({src,inicio:Number(item.inicio)||0,durSec:Number(item.durSec)||item.buffer.duration});
        }
        tracks.push(...dest.stream.getAudioTracks());
      }catch{}
    }
    const stream=new MediaStream(tracks);
    const rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
    const trozos=[];
    let raf=0,fin=false;
    const limpiar=()=>{
      cancelAnimationFrame(raf);
      for(const f of fuentes){try{f.src.stop();f.src.disconnect();}catch{}}
      fuentes=[];
      for(const t of tracks){try{t.stop();}catch{}}
      try{aCtx?.close();}catch{}
    };
    const abortar=()=>{
      if(fin)return;fin=true;
      try{if(rec.state!=='inactive')rec.stop();}catch{}
      limpiar();
      reject(new DOMException('Exportación cancelada','AbortError'));
    };
    if(signal?.aborted)return abortar();
    signal?.addEventListener('abort',abortar,{once:true});
    rec.ondataavailable=ev=>{if(ev.data?.size)trozos.push(ev.data);};
    rec.onerror=()=>{if(!fin){fin=true;limpiar();reject(Error('Error grabando el video WebM.'));}};
    let cuadros=1;
    const t0=performance.now();
    rec.onstop=()=>{
      if(fin)return;fin=true;
      limpiar();
      const durReal=Math.max(0.1,(performance.now()-t0)/1000);
      const blob=new Blob(trozos,{type:rec.mimeType||mime||'video/webm'});
      if(!blob.size)reject(Error('El archivo WebM resultó vacío.'));
      else resolve({blob,mime:blob.type,recibo:construirReciboSalida({ruta:'mediarecorder_tiempo_real',motivoFallback,duracionSec:durReal,fpsObjetivo:fps,fpsMedidos:cuadros/durReal,cuadros,conAudio:fuentes.length>0,clipsAudio:fuentes.length})});
    };
    componerEscena(ctx,escena,recursos,0,{salida:true});
    rec.start(250);
    const aBase=aCtx?aCtx.currentTime:0;
    for(const f of fuentes){try{f.src.start(aBase+f.inicio,0,Math.max(0.01,f.durSec));}catch{}}
    const paso=now=>{
      if(fin)return;
      const t=Math.min(dur,(now-t0)/1000);
      componerEscena(ctx,escena,recursos,t,{salida:true});
      cuadros++;
      onProgreso?.(t,dur);
      if(t>=dur){try{rec.stop();}catch{}}
      else raf=requestAnimationFrame(paso);
    };
    raf=requestAnimationFrame(paso);
  });
}

export async function prepararCorto(escenas,elenco,fotos,prepararFn=prepararEscena,signal,vocesObra=[]){
  if(!Array.isArray(escenas)||!escenas.length)throw Error('Añade al menos un escenario para exportar el corto.');
  const tiempos=secuencia(escenas);
  escenas.forEach(validarMontaje);
  const formato=formatos[escenas[0].formato]?escenas[0].formato:'9:16';
  const [w,h]=formatos[formato];
  const avisos=[],tramos=[],clips=[],blobs=new Map(),buffers=[];
  // Cada toma retiene sus referencias. Expulsarlas por LRU volvería a decodificarlas.
  const imagenes=new Map(),audio=new WeakMap(),idsAudio=new WeakMap();
  let acumMs=0;
  for(let i=0;i<escenas.length;i++){
    if(signal?.aborted)throw new DOMException('Exportación cancelada','AbortError');
    const sc=escenas[i],durMs=tiempos[i].fin-tiempos[i].inicio;
    const vDatos=await prepararVocesEscena(sc,elenco,audio,vocesObra);
    for(const msg of vDatos.avisos)avisos.push(sc.nombre+' · '+msg);
    for(const [c,dur] of vDatos.duraciones)if((c.vozNivel??1)>0&&(c.vozInicio||0)+dur>sc.duracion+.001)avisos.push(sc.nombre+' · voz recortada al final');
    const rec=await prepararFn(sc,elenco,fotos,()=>!signal?.aborted,vDatos.pistas,imagenes);
    for(const cl of vDatos.clips){
      const durClip=Math.min(durMs-cl.inicio_ms,cl.duracion_ms);
      if(durClip<=0)continue;
      const b=vDatos.blobs.get(cl.recurso_id);
      if(!idsAudio.has(b))idsAudio.set(b,'sc'+i+'_'+cl.recurso_id);
      const uid=idsAudio.get(b);
      blobs.set(uid,b);
      clips.push({...cl,recurso_id:uid,inicio_ms:acumMs+cl.inicio_ms,duracion_ms:durClip});
    }
    for(const it of vDatos.buffers){
      const iniLoc=Number(it.inicio)||0;
      const disp=durMs/1000-iniLoc;
      if(disp<=0)continue;
      buffers.push({ganancia:it.ganancia,buffer:it.buffer,inicio:acumMs/1000+iniLoc,durSec:Math.min(disp,Number(it.durSec)||it.buffer.duration)});
    }
    tramos.push({escena:{...sc,formato},recursos:rec,inicioMs:acumMs,finMs:acumMs+durMs,durSec:durMs/1000});
    acumMs+=durMs;
  }
  return {avisos,formato,w,h,tramos,durTotalMs:acumMs,clips,blobs,buffers};
}

export async function exportarMasterCorto({obra,escenas,elenco,fotos,canvas,fps=24,onProgreso,signal,prepararFn,vocesObra}){
  const corto=await prepararCorto(escenas,elenco,fotos,prepararFn,signal,vocesObra??obra?.voces??[]);
  if(corto.durTotalMs>60000)throw Error('El Corto TAR admite hasta 60 s en total (usa Corto WebM para duraciones mayores).');
  canvas.width=corto.w;canvas.height=corto.h;
  const ctx=canvas.getContext('2d');
  const sha256_canonico=await firma({obra:obra?.id||'',escenas});
  const renderFrame=async frame=>{
    const tr=corto.tramos.find(x=>frame.tiempo_ms<x.finMs)||corto.tramos[corto.tramos.length-1];
    componerEscena(ctx,tr.escena,tr.recursos,Math.max(0,(frame.tiempo_ms-tr.inicioMs)/1000),{salida:true});
    return await new Promise((ok,no)=>{
      canvas.toBlob(b=>b?ok(b):no(Error('No se pudo codificar el cuadro PNG.')),'image/png');
    });
  };
  const out=await exportarMasterPiro({
    proyecto:{sha256_canonico,fps,duracion_ms:corto.durTotalMs},
    audio:corto.clips,
    leerAudio:clip=>corto.blobs.get(clip.recurso_id),
    renderFrame,onProgreso,signal
  });
  return {...out,tramos:corto.tramos.length,clips:corto.clips.length};
}

export async function exportarCortoWebm({escenas,elenco,fotos,canvas,fps=24,onProgreso,onAviso,signal,vocesObra=[]}){
  const corto=await prepararCorto(escenas,elenco,fotos,prepararEscena,signal,vocesObra);
  canvas.width=corto.w;canvas.height=corto.h;
  const ctxC=canvas.getContext('2d');
  const pintarCorto=tSec=>{
    const ms=tSec*1000;
    const idx=indiceToma(corto.tramos,ms);
    const tr=idx>=0?corto.tramos[idx]:corto.tramos[corto.tramos.length-1];
    componerEscena(ctxC,tr.escena,tr.recursos,Math.max(0,(ms-tr.inicioMs)/1000),{salida:true});
    return idx>=0?idx+1:corto.tramos.length;
  };
  let motivoFallback=null;
  try{
    const durTot=corto.durTotalMs/1000;
    const det=await exportarWebmDeterminista({
      canvas,durSec:durTot,fps,buffers:corto.buffers,signal,
      pintar:pintarCorto,
      onProgreso:(t,tot,nEsc)=>onProgreso?.(t,tot,nEsc,corto.tramos.length)
    });
    if(det?.blob?.size){
      const cuadros=Math.max(1,Math.round(durTot*fps));
      return {...det,tramos:corto.tramos.length,recibo:construirReciboSalida({ruta:'webcodecs_determinista',duracionSec:durTot,fpsObjetivo:fps,fpsMedidos:fps,cuadros,conAudio:corto.buffers.length>0,clipsAudio:corto.buffers.length})};
    }
    motivoFallback='WebCodecs no devolvió datos';
  }catch(e){
    if(e?.name==='AbortError')throw e;
    motivoFallback=e?.message||'WebCodecs no disponible';
  }
  onAviso?.('Aviso: grabando corto en tiempo real (MediaRecorder) porque falló WebCodecs ('+motivoFallback+').');
  if(typeof globalThis.MediaRecorder!=='function'||typeof canvas?.captureStream!=='function'){
    throw Error('Este navegador no soporta grabación WebM ('+motivoFallback+'). Usa Corto TAR.');
  }
  const mimes=['video/webm;codecs=vp8,opus','video/webm;codecs=vp8','video/webm;codecs=vp9,opus','video/webm'];
  const mime=mimes.find(m=>MediaRecorder.isTypeSupported?.(m))||'';
  return await new Promise((resolve,reject)=>{
    const ctx=canvas.getContext('2d');
    const vStream=canvas.captureStream(fps);
    const tracks=[...vStream.getVideoTracks()];
    let aCtx=null,fuentes=[];
    const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(corto.buffers.length&&typeof AC==='function'){
      try{
        aCtx=new AC();
        const dest=aCtx.createMediaStreamDestination(),bus=busVocal(aCtx,dest);
        for(const item of corto.buffers){
          if(!item?.buffer)continue;
          const src=aCtx.createBufferSource();
          src.buffer=item.buffer;
          conectarVoz(aCtx,src,bus,item.ganancia);
          fuentes.push({src,inicio:item.inicio,durSec:item.durSec});
        }
        tracks.push(...dest.stream.getAudioTracks());
      }catch{}
    }
    const stream=new MediaStream(tracks);
    const rec=mime?new MediaRecorder(stream,{mimeType:mime}):new MediaRecorder(stream);
    const trozos=[];
    let raf=0,fin=false;
    const limpiar=()=>{
      cancelAnimationFrame(raf);
      for(const f of fuentes){try{f.src.stop();f.src.disconnect();}catch{}}
      fuentes=[];
      for(const t of tracks){try{t.stop();}catch{}}
      try{aCtx?.close();}catch{}
    };
    const abortar=()=>{
      if(fin)return;fin=true;
      try{if(rec.state!=='inactive')rec.stop();}catch{}
      limpiar();
      reject(new DOMException('Exportación cancelada','AbortError'));
    };
    if(signal?.aborted)return abortar();
    signal?.addEventListener('abort',abortar,{once:true});
    rec.ondataavailable=ev=>{if(ev.data?.size)trozos.push(ev.data);};
    rec.onerror=()=>{if(!fin){fin=true;limpiar();reject(Error('Error grabando el corto WebM.'));}};
    let cuadros=1;
    const t0=performance.now(),dur=corto.durTotalMs/1000;
    rec.onstop=()=>{
      if(fin)return;fin=true;
      limpiar();
      const durReal=Math.max(0.1,(performance.now()-t0)/1000);
      const blob=new Blob(trozos,{type:rec.mimeType||mime||'video/webm'});
      if(!blob.size)reject(Error('El corto WebM resultó vacío.'));
      else resolve({blob,mime:blob.type,tramos:corto.tramos.length,recibo:construirReciboSalida({ruta:'mediarecorder_tiempo_real',motivoFallback,duracionSec:durReal,fpsObjetivo:fps,fpsMedidos:cuadros/durReal,cuadros,conAudio:fuentes.length>0,clipsAudio:fuentes.length})});
    };
    const pintarEn=tSec=>{
      const ms=tSec*1000;
      const idx=indiceToma(corto.tramos,ms);
      const tr=idx>=0?corto.tramos[idx]:corto.tramos[corto.tramos.length-1];
      componerEscena(ctx,tr.escena,tr.recursos,Math.max(0,(ms-tr.inicioMs)/1000),{salida:true});
      return idx>=0?idx+1:corto.tramos.length;
    };
    pintarEn(0);
    rec.start(250);
    const aBase=aCtx?aCtx.currentTime:0;
    for(const f of fuentes){try{f.src.start(aBase+f.inicio,0,Math.max(0.01,f.durSec));}catch{}}
    const paso=now=>{
      if(fin)return;
      const t=Math.min(dur,(now-t0)/1000);
      const nEsc=pintarEn(t);
      cuadros++;
      onProgreso?.(t,dur,nEsc,corto.tramos.length);
      if(t>=dur){try{rec.stop();}catch{}}
      else raf=requestAnimationFrame(paso);
    };
    raf=requestAnimationFrame(paso);
  });
}
