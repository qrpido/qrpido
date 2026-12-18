import {firma} from '../core/base.mjs';
import {analizar} from './actuacion.mjs';
import {componerEscena} from './escenas.mjs';
import {exportarMasterPiro} from './master.mjs';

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

export async function prepararVocesEscena(e,elenco){
  const pistas=new Map(),blobs=new Map(),clips=[],buffers=[],avisos=[];
  const durMaxMs=Math.max(1000,Math.round((Number(e?.duracion)||6)*1000));
  let idx=0;
  for(const c of (e?.capas||[])){
    if(!c?.visible||!c.actor)continue;
    const f=(elenco||[]).find(x=>x.id===c.actor);
    const v=f?.vistas?.find(x=>x.k===c.vista);
    const voz=v?.rostro?.voz;
    if(!(voz instanceof Blob)||!voz.size)continue;
    const id='voz_'+(idx++);
    blobs.set(id,voz);
    try{
      const buf=await decodificarBlob(voz);
      if(!buf)continue;
      const texto=v.rostro?.actuacion?.texto||'';
      pistas.set(c,analizar(buf,texto));
      buffers.push({id,buffer:buf,inicio:0});
      const durMs=Math.min(durMaxMs,Math.max(1,Math.round(buf.duration*1000)));
      clips.push({pista:'dialogo',recurso_id:id,inicio_ms:0,duracion_ms:durMs,ganancia:1,mute:false,offset_ms:0});
    }catch{
      avisos.push('No se pudo decodificar la voz de '+(f?.nombre||c.actor)+'.');
    }
  }
  return {pistas,blobs,clips,buffers,avisos};
}

export function reproducirVoces(buffers,offsetSec=0){
  const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Array.isArray(buffers)||!buffers.length||typeof AC!=='function')return()=>{};
  let ctx,fuentes=[],parado=false;
  try{
    ctx=new AC();
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    for(const item of buffers){
      if(!item?.buffer||offsetSec>=item.buffer.duration)continue;
      const src=ctx.createBufferSource();
      src.buffer=item.buffer;
      src.connect(ctx.destination);
      src.start(0,Math.max(0,offsetSec));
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
    componerEscena(ctx,escena,recursos,frame.tiempo_ms/1000);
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

export function exportarVideoWebm({canvas,escena,recursos,buffers=[],fps=24,onProgreso,signal}){
  if(typeof globalThis.MediaRecorder!=='function'||typeof canvas?.captureStream!=='function'){
    return Promise.reject(Error('Este navegador no soporta grabación WebM. Usa Máster TAR.'));
  }
  const mimes=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
  const mime=mimes.find(m=>MediaRecorder.isTypeSupported?.(m))||'';
  return new Promise((resolve,reject)=>{
    const ctx=canvas.getContext('2d');
    const vStream=canvas.captureStream(fps);
    const tracks=[...vStream.getVideoTracks()];
    let aCtx=null,fuentes=[];
    const AC=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(buffers.length&&typeof AC==='function'){
      try{
        aCtx=new AC();
        const dest=aCtx.createMediaStreamDestination();
        for(const item of buffers){
          if(!item?.buffer)continue;
          const src=aCtx.createBufferSource();
          src.buffer=item.buffer;
          src.connect(dest);
          fuentes.push(src);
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
      for(const s of fuentes){try{s.stop();s.disconnect();}catch{}}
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
    rec.onstop=()=>{
      if(fin)return;fin=true;
      limpiar();
      const blob=new Blob(trozos,{type:rec.mimeType||mime||'video/webm'});
      if(!blob.size)reject(Error('El archivo WebM resultó vacío.'));
      else resolve({blob,mime:blob.type});
    };
    componerEscena(ctx,escena,recursos,0);
    rec.start(250);
    for(const s of fuentes){try{s.start(0);}catch{}}
    const t0=performance.now(),dur=Number(escena.duracion)||6;
    const paso=now=>{
      if(fin)return;
      const t=Math.min(dur,(now-t0)/1000);
      componerEscena(ctx,escena,recursos,t);
      onProgreso?.(t,dur);
      if(t>=dur){try{rec.stop();}catch{}}
      else raf=requestAnimationFrame(paso);
    };
    raf=requestAnimationFrame(paso);
  });
}
