import {limitarPCM} from './mezcla.mjs';
// P4-07. Máster local reproducible: PNG secuenciales + WAV PCM estéreo + manifiesto USTAR.
// No abre IndexedDB ni toca el compositor; la vista provee un render de su compositor real.
const FPS_VALIDOS = new Set([24,30]);
const PISTAS = ['dialogo','ambiente','musica','fx'];
const SHA = /^[a-f0-9]{64}$/;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,119}$/;
const PNG = [137,80,78,71,13,10,26,10];
const RATE = 48_000, BLOQUE = 512, DURACION_MAX_MS = 60_000;
const PRESUPUESTO = 160 * 1024 * 1024;
const MAX_AUDIO_BYTES = 16 * 1024 * 1024;
const MAX_AUDIO_CLIPS = 64;
const MAX_PIXELES = 1920 * 1080;
const encoder = new TextEncoder();
const esEntero = Number.isSafeInteger;
const fallo = code => new Error(code);
const ord = (a,b)=>a===b?0:a<b?-1:1;
const sha256 = async b => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),a=>a.toString(16).padStart(2,'0')).join('');
function alerta(signal) {
  if(signal?.aborted) throw new DOMException('Exportación cancelada','AbortError');
}
function assert(d, code) {if(!d)throw fallo(code);}

export function calcularSincroniaMasterPiro(fps,duracion_ms,sample_rate=RATE) {
  assert(FPS_VALIDOS.has(fps),'master_fps');
  assert(esEntero(duracion_ms)&&duracion_ms>0&&duracion_ms<=DURACION_MAX_MS,'master_duracion');
  // La cuadrícula debe ser íntegra tanto por milisegundo como por fotograma.
  assert(esEntero(sample_rate)&&sample_rate>=8_000&&sample_rate<=96_000&&sample_rate%1000===0&&sample_rate%fps===0,'master_sample_rate');
  const muestras_audio_totales=duracion_ms*(sample_rate/1000);
  const muestras_por_frame=sample_rate/fps;
  const total_frames=Math.ceil(muestras_audio_totales/muestras_por_frame);
  const inicio_ultimo=(total_frames-1)*muestras_por_frame;
  const muestras_ultimo_frame=muestras_audio_totales-inicio_ultimo;
  const deriva_sync_ms=(muestras_audio_totales-(inicio_ultimo+muestras_ultimo_frame))*1000/sample_rate;
  return Object.freeze({fps,total_frames,duracion_ms,sample_rate,muestras_audio_totales,
    muestras_por_frame,muestras_ultimo_frame,deriva_sync_ms,tolerancia_sync_ms:1000/sample_rate});
}

function pistasValidas(entrada,duracion) {
  assert(Array.isArray(entrada)&&entrada.length<=MAX_AUDIO_CLIPS,'master_pistas');
  return entrada.map(x=>{
    const {pista,recurso_id,inicio_ms,duracion_ms,ganancia,mute,offset_ms=0}=x??{};
    assert(PISTAS.includes(pista)&&typeof recurso_id==='string'&&ID.test(recurso_id),'master_recurso_audio');
    assert(esEntero(inicio_ms)&&inicio_ms>=0&&esEntero(duracion_ms)&&duracion_ms>0&&
      inicio_ms+duracion_ms<=duracion&&esEntero(offset_ms)&&offset_ms>=0&&offset_ms<DURACION_MAX_MS,'master_intervalo_audio');
    assert(typeof mute==='boolean'&&Number.isFinite(ganancia)&&ganancia>=0&&ganancia<=1.5,'master_ganancia_audio');
    return Object.freeze({pista,recurso_id,inicio_ms,duracion_ms,ganancia,mute,offset_ms});
  }).sort((a,b)=>PISTAS.indexOf(a.pista)-PISTAS.indexOf(b.pista)||a.inicio_ms-b.inicio_ms||
    ord(a.recurso_id,b.recurso_id)||a.offset_ms-b.offset_ms||a.duracion_ms-b.duracion_ms||
    a.ganancia-b.ganancia||Number(a.mute)-Number(b.mute));
}

function audioWavPCM(buffer, reloj) {
  const frames=reloj.muestras_audio_totales, canales=2, bytes=frames*canales*2;
  const wav=new Uint8Array(44+bytes), d=new DataView(wav.buffer);
  const txt=(p,s)=>wav.set(encoder.encode(s),p);
  const d16=(p,n)=>d.setUint16(p,n,true), d32=(p,n)=>d.setUint32(p,n,true);
  txt(0,'RIFF');d32(4,36+bytes);txt(8,'WAVE');txt(12,'fmt ');d32(16,16);
  d16(20,1);d16(22,canales);d32(24,reloj.sample_rate);d32(28,reloj.sample_rate*canales*2);
  d16(32,canales*2);d16(34,16);txt(36,'data');d32(40,bytes);
  const pistas=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const pcm=x=>{const a=limitarPCM(x);return Math.round(a*(a<0?32768:32767));};
  for(let n=0,p=44;n<frames;n++,p+=4){
    let l=0,r=0;
    for(let i=0;i<pistas.length;i+=2){l+=pistas[i][n];r+=pistas[i+1][n];}
    d.setInt16(p,pcm(l),true);d.setInt16(p+2,pcm(r),true);
  }
  return wav;
}

async function bytesEntrada(obj,max,code) {
  let data;
  if(obj instanceof Blob){assert(obj.size<=max,code);data=new Uint8Array(await obj.arrayBuffer());}
  else if(obj instanceof ArrayBuffer){assert(obj.byteLength<=max,code);data=new Uint8Array(obj);}
  else if(obj instanceof Uint8Array){assert(obj.byteLength<=max,code);data=obj;}
  else throw fallo(code);
  assert(data.length>0,code);
  return data;
}

async function mezclar(reloj,clips,leerAudio,signal) {
  const offline=globalThis.OfflineAudioContext;
  assert(typeof offline==='function','master_offline_audio_context_no_disponible');
  // Render de los cuatro buses en paralelo y plegado PCM en orden fijo.
  // La colocación se hace por índice de muestra; no por tiempos fraccionarios
  // de AudioBufferSource, cuyo redondeo de borde no es estable entre renders.
  const canales=PISTAS.length*2, total=reloj.muestras_audio_totales, rate=reloj.sample_rate;
  const ctx=new offline(canales,total,rate), buffers=new Map(), buses=new Map();
  const unir=ctx.createChannelMerger(canales);unir.connect(ctx.destination);
  let muestrasCargadas=0;
  for(const [i,pista] of PISTAS.entries()){
    const bus=ctx.createBuffer(2,total,rate);
    const src=ctx.createBufferSource(), separar=ctx.createChannelSplitter(2);
    src.buffer=bus;src.connect(separar);separar.connect(unir,0,2*i);separar.connect(unir,1,2*i+1);
    buses.set(pista,{bus,src});
  }
  for(const item of clips) {
    alerta(signal);
    if(item.mute||item.ganancia===0)continue;
    assert(typeof leerAudio==='function','master_lector_audio_no_disponible');
    let buffer=buffers.get(item.recurso_id);
    if(!buffer){
      const entrada=await leerAudio(Object.freeze({...item}));
      alerta(signal);
      if(entrada?.channels){
        const {sampleRate,channels}=entrada;
        assert(esEntero(sampleRate)&&sampleRate>=8000&&sampleRate<=96000&&Array.isArray(channels)&&[1,2].includes(channels.length),'master_pcm_formato');
        const n=channels[0]?.length;
        assert(esEntero(n)&&n>0&&n<=sampleRate*DURACION_MAX_MS/1000&&
          channels.every(c=>c instanceof Float32Array&&c.length===n&&c.every(x=>Number.isFinite(x))),'master_pcm_longitud');
        buffer=ctx.createBuffer(channels.length,n,sampleRate);
        channels.forEach((c,i)=>buffer.copyToChannel(c,i));
      }else{
        const bytes=await bytesEntrada(entrada,MAX_AUDIO_BYTES,'master_archivo_audio');
        alerta(signal);
        try{buffer=await ctx.decodeAudioData(bytes.slice().buffer);}
        catch{throw fallo('master_audio_no_decodificable');}
      }
      assert([1,2].includes(buffer.numberOfChannels)&&buffer.duration<=DURACION_MAX_MS/1000,'master_audio_limite');
      muestrasCargadas+=buffer.length*buffer.numberOfChannels;
      assert(muestrasCargadas<=14_400_000,'master_memoria_audio');
      buffers.set(item.recurso_id,buffer);
    }
    const inicio=item.inicio_ms*(rate/1000), largo=item.duracion_ms*(rate/1000);
    const offset=item.offset_ms*(rate/1000), target=buses.get(item.pista).bus;
    for(let c=0;c<2;c++){
      const entrada=buffer.getChannelData(Math.min(c,buffer.numberOfChannels-1)), out=target.getChannelData(c);
      for(let n=0;n<largo;n++){
        const k=(offset+n)*buffer.sampleRate/rate, j=Math.floor(k);
        if(j>=entrada.length)break;
        const f=k-j, x=entrada[j]+((entrada[j+1]??0)-entrada[j])*f;
        out[inicio+n]+=x*item.ganancia;
      }
    }
  }
  alerta(signal);
  for(const {src} of buses.values())src.start(0);
  const mezcla=await ctx.startRendering();
  alerta(signal);
  return audioWavPCM(mezcla,reloj);
}

function dimsPNG(png){
  const d=new DataView(png.buffer,png.byteOffset,png.byteLength);
  assert(png.length>=45&&PNG.every((b,i)=>png[i]===b)&&d.getUint32(8)===13&&d.getUint32(12)===0x49484452&&
     d.getUint32(png.length-12)===0&&d.getUint32(png.length-8)===0x49454e44,'master_frame_no_png');
  const width=d.getUint32(16), height=d.getUint32(20);
  assert(width>0&&height>0&&width*height<=MAX_PIXELES,'master_frame_dimensiones');
  return [width,height];
}

function cabeceraTar(nombre,size) {
  const b=new Uint8Array(BLOQUE);
  const txt=(i,s)=>b.set(encoder.encode(s),i);
  const oct=(i,n,width)=>txt(i,n.toString(8).padStart(width-1,'0')+'\0');
  txt(0,nombre);oct(100,0o644,8);oct(108,0,8);oct(116,0,8);oct(124,size,12);oct(136,0,12);
  b.fill(32,148,156);b[156]=48;
  txt(257,'ustar\0');txt(263,'00');
  const sum=b.reduce((a,v)=>a+v,0);
  txt(148,sum.toString(8).padStart(6,'0')+'\0 ');
  return b;
}

function archivoTar(partes,nombre,b) {
  partes.push(cabeceraTar(nombre,b.byteLength),b);
  const resto=(BLOQUE-b.byteLength%BLOQUE)%BLOQUE;
  if(resto)partes.push(new Uint8Array(resto));
  return BLOQUE+b.byteLength+resto;
}

function cuadroClave(indice,n) {
  return indice===0 || indice===n-1 || indice===Math.floor((n-1)/2) ||
    indice===Math.floor((n-1)/4) || indice===Math.floor((3*(n-1))/4);
}

export async function exportarMasterPiro({proyecto,audio=[],renderFrame,leerAudio,onProgreso,signal,sha256Activos}={}) {
  assert(proyecto&&typeof proyecto.sha256_canonico==='string'&&SHA.test(proyecto.sha256_canonico),'master_sha_proyecto');
  assert(sha256Activos===undefined||typeof sha256Activos==='string'&&SHA.test(sha256Activos),'master_sha_activos');
  assert(typeof renderFrame==='function','master_render_no_disponible');
  const sha256_proyecto=proyecto.sha256_canonico, reloj=calcularSincroniaMasterPiro(proyecto.fps,proyecto.duracion_ms);
  const clips=pistasValidas(audio,reloj.duracion_ms);
  alerta(signal);
  onProgreso?.({fase:'audio'});
  const wav=await mezclar(reloj,clips,leerAudio,signal);
  const sha256_audio=await sha256(wav);
  const fotogramas_clave=[], partes=[];
  let bytes=BLOQUE*2, ancho=0,alto=0;
  bytes+=archivoTar(partes,'audio.wav',wav);
  for(let indice=0;indice<reloj.total_frames;indice++) {
    alerta(signal);
    const muestra_inicio=indice*reloj.muestras_por_frame;
    const muestras = indice===reloj.total_frames-1?reloj.muestras_ultimo_frame:reloj.muestras_por_frame;
    const tiempo_ms=muestra_inicio*1000/reloj.sample_rate;
    const frame=Object.freeze({indice,tiempo_ms,muestra_inicio,muestras});
    const salida=await renderFrame(frame);
    alerta(signal);
    const png=(await bytesEntrada(salida,8*1024*1024,'master_frame_tamano')).slice();
    const [w,h]=dimsPNG(png);
    if(indice===0){ancho=w;alto=h;}
    assert(w===ancho&&h===alto,'master_frame_dimensiones_distintas');
    const archivo='video-'+String(indice).padStart(6,'0')+'.png';
    bytes+=archivoTar(partes,archivo,png);
    assert(bytes<=PRESUPUESTO,'master_paquete_demasiado_grande');
    if(cuadroClave(indice,reloj.total_frames))
      fotogramas_clave.push(Object.freeze({indice,tiempo_ms,muestra_inicio,archivo,sha256:await sha256(png)}));
    onProgreso?.({fase:'video',cuadros:indice+1,total:reloj.total_frames});
  }
  alerta(signal);
  const manifiesto=Object.freeze({formato:'piro_master_v1',formato_video:'secuencia_png_ustar',
    sha256_proyecto,...(sha256Activos?{sha256_activos:sha256Activos}:{}),...reloj,ancho,alto,
    reloj_master:'PCM 48 kHz; cada PNG se mantiene muestras_por_frame, salvo el último que se trunca a muestras_ultimo_frame.',
    fotogramas_clave:Object.freeze(fotogramas_clave),
    sha256_audio,archivo_audio:'audio.wav',codec_audio:'PCM s16le estéreo'});
  bytes+=archivoTar(partes,'manifest.json',encoder.encode(JSON.stringify(manifiesto,null,2)+'\n'));
  assert(bytes<=PRESUPUESTO,'master_paquete_demasiado_grande');
  partes.push(new Uint8Array(BLOQUE*2));
  const blob=new Blob(partes,{type:'application/x-tar'});
  onProgreso?.({fase:'verificar'});
  const sha=await sha256(await blob.arrayBuffer());
  alerta(signal);
  onProgreso?.({fase:'listo'});
  return Object.freeze({blob,manifiesto,sha256:sha});
}
