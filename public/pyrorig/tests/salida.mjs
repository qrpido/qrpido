import {nuevaEscena,capa} from '../core/escenas.mjs';
import {nuevo} from '../factory/personajes.mjs';
import {prepararVocesEscena,exportarMasterEscena,exportarMasterCorto} from '../render/salida.mjs';

function crearWavPrueba(sr=8000,seg=1){
  const n=Math.round(sr*seg),bytes=n*2,b=new Uint8Array(44+bytes),d=new DataView(b.buffer);
  const txt=(p,s)=>{for(let i=0;i<s.length;i++)b[p+i]=s.charCodeAt(i);};
  txt(0,'RIFF');d.setUint32(4,36+bytes,true);txt(8,'WAVE');txt(12,'fmt ');
  d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);
  d.setUint32(24,sr,true);d.setUint32(28,sr*2,true);d.setUint16(32,2,true);d.setUint16(34,16,true);
  txt(36,'data');d.setUint32(40,bytes,true);
  for(let i=Math.floor(n*.2);i<Math.floor(n*.7);i++){
    const v=Math.round(Math.sin(i*440*2*Math.PI/sr)*12000);
    d.setInt16(44+i*2,v,true);
  }
  return new Blob([b],{type:'audio/wav'});
}

function crearPngMinimo(){
  const p=new Uint8Array(45),d=new DataView(p.buffer);
  p.set([137,80,78,71,13,10,26,10],0);
  d.setUint32(8,13);d.setUint32(12,0x49484452);d.setUint32(16,16);d.setUint32(20,16);
  p.set([8,6,0,0,0],24);
  d.setUint32(33,0);d.setUint32(37,0x49454e44);
  p.set([174,66,96,130],41);
  return p;
}

class MockOfflineAudioContext{
  constructor(ch,len,sr){this.ch=ch;this.len=len;this.sr=sr;this.destination={};}
  createChannelMerger(){return {connect(){}};}
  createChannelSplitter(){return {connect(){}};}
  createBufferSource(){return {buffer:null,connect(){},start(){}};}
  createBuffer(ch,len,sr){
    const data=Array.from({length:ch},()=>new Float32Array(len));
    return {numberOfChannels:ch,length:len,sampleRate:sr,duration:len/sr,
      getChannelData:i=>data[i],copyToChannel:(c,i)=>data[i].set(c)};
  }
  async decodeAudioData(){
    const sr=8000,n=8000,buf=this.createBuffer(1,n,sr),ch=buf.getChannelData(0);
    for(let i=1600;i<5600;i++)ch[i]=0.4;
    return buf;
  }
  async startRendering(){return this.createBuffer(this.ch,this.len,this.sr);}
}

export async function probarSalida(ok){
  const prevOff=globalThis.OfflineAudioContext;
  if(typeof prevOff!=='function')globalThis.OfflineAudioContext=MockOfflineAudioContext;
  try{
    const wav=crearWavPrueba();
    const actor={...nuevo(),nombre:'Iria',vistas:[{
      k:'tres_cuartos',pieza:'a'.repeat(64),w:16,h:16,puntos:[],
      rostro:{zonas:{},anclas:{},capas:{},actuacion:{emocion:'neutra',mirada:'auto',parpadeo:true,texto:'hola'},voz:wav}
    }]};
    const e={...nuevaEscena(1),duracion:1};
    const cActor=capa({actor:actor.id,vista:'tres_cuartos'},3);
    e.capas=[cActor];
    const v=await prepararVocesEscena(e,[actor]);
    ok(v.clips.length===1&&v.clips[0].pista==='dialogo'&&v.clips[0].duracion_ms===1000);
    ok(v.pistas.has(cActor)&&v.pistas.get(cActor).cuadros.some(Boolean));
    ok(v.blobs.get(v.clips[0].recurso_id) instanceof Blob);
    const mini=crearPngMinimo();
    const cv={width:16,height:16,
      getContext:()=>({fillStyle:'',fillRect(){},save(){},restore(){},translate(){},scale(){}}),
      toBlob:cb=>cb(new Blob([mini],{type:'image/png'}))
    };
    const mapa=new Map([[cActor,{w:16,h:16,dibujar(){}}]]);
    const res=await exportarMasterEscena({obra:{id:'local_1'},escena:e,recursos:mapa,voces:v,canvas:cv,fps:24});
    ok(res.manifiesto.formato==='piro_master_v1'&&res.manifiesto.total_frames===24&&/^[a-f0-9]{64}$/.test(res.sha256));
    ok(res.blob.type==='application/x-tar'&&res.blob.size>1024);
    let largoErr=false;
    try{await exportarMasterEscena({obra:{id:'local_1'},escena:{...e,duracion:90},recursos:mapa,voces:v,canvas:cv});}
    catch{largoErr=true;}
    ok(largoErr);
    const ac=new AbortController();ac.abort();
    let abortErr=false;
    try{await exportarMasterEscena({obra:{id:'local_1'},escena:e,recursos:mapa,voces:v,canvas:cv,signal:ac.signal});}
    catch(err){abortErr=err?.name==='AbortError';}
    ok(abortErr);
    const e2={...nuevaEscena(2),duracion:1,formato:'16:9'};
    const cActor2=capa({actor:actor.id,vista:'tres_cuartos'},3);
    e2.capas=[cActor2];
    const prepMock=async sc=>new Map(sc.capas.map(c=>[c,{w:16,h:16,dibujar(){}}]));
    const corto=await exportarMasterCorto({obra:{id:'local_1'},escenas:[e,e2],elenco:[actor],fotos:[],canvas:cv,fps:24,prepararFn:prepMock});
    ok(corto.tramos===2&&corto.clips===2&&corto.manifiesto.total_frames===48&&corto.manifiesto.duracion_ms===2000);
    ok(corto.manifiesto.formato==='piro_master_v1'&&/^[a-f0-9]{64}$/.test(corto.sha256));
    ok(corto.blob.type==='application/x-tar'&&corto.blob.size>2048);
    let cortoLargo=false;
    try{await exportarMasterCorto({obra:{id:'local_1'},escenas:[{...e,duracion:35},{...e2,duracion:35}],elenco:[actor],fotos:[],canvas:cv,prepararFn:prepMock});}
    catch{cortoLargo=true;}
    ok(cortoLargo);
  }finally{
    if(typeof prevOff!=='function')delete globalThis.OfflineAudioContext;
  }
}
