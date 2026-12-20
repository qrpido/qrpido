import {nuevaEscena,capa,validarEscenas} from '../core/escenas.mjs';
import {leerCopia,paquete,desempaquetar} from '../storage/copias.mjs';
import {nuevo} from '../factory/personajes.mjs';
import {interpretar} from '../render/actuacion.mjs';
import {componerEscena,auditarEscenaSalida} from '../render/escenas.mjs';
import {dibujarRigUniversal} from '../render/cuerpo.mjs';
import {limpiarChromaVerde,extraerContorno,detectarFondoVerde} from '../factory/chroma.mjs';
import {construirPromptMaestro} from '../ui/prompt-maestro.mjs';
import {crearMalla3D,elegirVistaPorAngulo} from '../factory/malla3d.mjs';
import {renderizarMalla3D} from '../render/malla3d.mjs';
import {CALIBRES_BASE,crearCalibre,espejarPose3D,mezclarCalibres3D,evaluarSecuenciaCalibres3D,eliminarCalibrePersonalizado} from '../factory/calibres.mjs';
import {ciclos as ciclosV34} from '../render/ciclos.mjs';
import {planearSincronizacionCuenta} from '../connectors/compartido.mjs';
import {conectar as conectarV35,guardarObraNube as guardarObraNubeV35,listar as listarV35,listarObras as listarObrasV35} from '../storage/local.mjs';
import {validarEscenas as validarEscenasV34,nuevaEscena as nuevaEscenaV34,capa as capaV34} from '../core/escenas.mjs';
import {ciclos} from '../render/ciclos.mjs';
import {empaquetar,importar} from '../storage/copias.mjs';
import {prepararVocesEscena,exportarMasterEscena,exportarMasterCorto,construirReciboSalida} from '../render/salida.mjs';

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

const PNG1_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==';
const PNG2_B64='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgaPj/HwAEggJ/59habAAAAABJRU5ErkJggg==';
function crearPngMinimo(b64=PNG1_B64){
  const bin=atob(b64),u=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
  return u;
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
    const actor2={...nuevo(),nombre:'Bruma',vistas:[{
      k:'tres_cuartos',pieza:'a'.repeat(64),w:16,h:16,puntos:[],
      rostro:{zonas:{},anclas:{},capas:{},actuacion:{emocion:'neutra',mirada:'auto',parpadeo:true,texto:'hola'},voz:wav}
    }]};
    const cActorB={...capa({actor:actor2.id,vista:'tres_cuartos'},3),vozInicio:0.5};
    const eDialogo={...nuevaEscena(3),duracion:1,subtitulo:'Hola mundo',capas:[cActor,cActorB]};
    const v2=await prepararVocesEscena(eDialogo,[actor,actor2]);
    ok(v2.clips.length===2&&v2.clips[0].inicio_ms===0&&v2.clips[1].inicio_ms===500&&v2.clips[1].duracion_ms===500);
    const p2=v2.pistas.get(cActorB),capas2={ojos_abiertos:1,cejas:1,boca_mbp:1,boca_aa:1,boca_ee:1,boca_oh:1};
    const act2={emocion:'neutra',mirada:'centro',parpadeo:false,texto:'hola'};
    ok(interpretar(act2,capas2,0.2,p2).boca==='boca_mbp'&&interpretar(act2,capas2,0.75,p2).boca!=='boca_mbp');
    ok(validarEscenas([eDialogo],[actor,actor2]).length===1);
    let subErr=false,vozErr=false;
    try{validarEscenas([{...eDialogo,subtitulo:'x'.repeat(161)}],[actor,actor2]);}catch{subErr=true;}
    try{validarEscenas([{...eDialogo,capas:[{...cActorB,vozInicio:-1}]}],[actor,actor2]);}catch{vozErr=true;}
    ok(subErr&&vozErr);
    const textos=[];
    const ctxSub={fillStyle:'',strokeStyle:'',lineWidth:0,lineJoin:'',font:'',textAlign:'',textBaseline:'',
      fillRect(){},save(){},restore(){},translate(){},scale(){},beginPath(){},roundRect(){},fill(){},
      measureText:s=>({width:s.length*10}),strokeText(){},fillText:s=>textos.push(s)
    };
    componerEscena(ctxSub,eDialogo,new Map(),0);
    ok(textos.includes('Hola mundo'));
    const encLeg={tipo:'piro_encuesta_arquitecto_v2',encuesta_60_campos:{nombre_personaje:'Vera Ríos',especie:'Perro antropomorfo',prenda_superior:'Camiseta corta'}};
    const imp1=await leerCopia(new Blob([JSON.stringify(encLeg)],{type:'application/json'}));
    ok(imp1.o.nombre==='Vera Ríos'&&imp1.o.elenco.length===1&&imp1.o.elenco[0].boca==='hocico');
    const bibLeg={tipo_doc:'biblioteca',meta_proyecto:{nombre:'Pirobonianos'},personajes:[{nombre:'Iria',modo_boca:'hocico',raza:'Zorro'},{nombre:'Lina',modo_boca:'calcomania',raza:'Humana'}]};
    const imp2=await leerCopia(new Blob([JSON.stringify(bibLeg)],{type:'application/json'}));
    ok(imp2.o.nombre==='Pirobonianos'&&imp2.o.elenco.length===2&&imp2.o.elenco[0].boca==='hocico'&&imp2.o.elenco[1].boca==='plana');
    ok(imp2.items.length===0&&Array.isArray(imp2.o.escenas));
    const b64=u8=>{let s='';for(const x of u8)s+=String.fromCharCode(x);return btoa(s);};
    const wavB64='data:audio/wav;base64,'+b64(new Uint8Array(await wav.arrayBuffer()));
    const png1='data:image/png;base64,'+PNG1_B64;
    const png2='data:image/png;base64,'+PNG2_B64;
    const epIni={
      formato:'PYRORIG/proyecto/1',tipo:'prueba',nombre:'Proyecto Prueba Ini',idea:'Escena de prueba',formato_video:'9:16',bilingue:true,estilo_visual:'Estilo 2D limpio',
      piezas:[{alias:'fondo',nombre:'fondo.png',dataUrl:png1},{alias:'iria_img',nombre:'iria.png',dataUrl:png2}],
      personajes:[{alias:'iria',nombre:'Iria',boca:'hocico',rasgos:'Perro antropomorfo',vistas:[{k:'tres_cuartos',pieza:'iria_img',emocion:'alegre',texto:'Hola desde Ini',voz_dataUrl:wavB64}]}],
      escenas:[{nombre:'Toma 1',duracion:4,subtitulo:'Hola desde Ini',capas:[{pieza:'fondo',plano:0},{actor:'iria',vista:'tres_cuartos',plano:3,vozInicio:0.5}]}]
    };
    const impEp=await leerCopia(new Blob([JSON.stringify(epIni)],{type:'application/json'}));
    ok(impEp.o.nombre==='Proyecto Prueba Ini'&&impEp.o.meta?.tipo==='prueba'&&impEp.o.meta?.bilingue===true&&impEp.items.length===2&&impEp.o.elenco.length===1);
    ok(impEp.o.elenco[0].vistas.length===1&&impEp.o.elenco[0].vistas[0].rostro?.voz instanceof Blob);
    ok(impEp.o.escenas.length===1&&impEp.o.escenas[0].subtitulo==='Hola desde Ini'&&impEp.o.escenas[0].capas.length===2&&impEp.o.escenas[0].capas[1].vozInicio===0.5);
    const rePack=await desempaquetar(await paquete(impEp.o,impEp.items));
    ok(rePack.o.escenas.length===1&&rePack.items.length===2&&rePack.o.meta?.tipo==='prueba');

    // Regresión AUD-05: dibujarRigUniversal nunca dibuja guías en salida (sin vestir ni vestida), pero sí en edición
    const rigPrueba={huesos:[{id:'raiz',padre:null,grupo:'tronco',tipo:'tronco',x:.5,y:.5,z:0},{id:'cola1',padre:'raiz',grupo:'cola',tipo:'cola',x:.7,y:.6,z:1}]};
    let trazos=0,imgsDib=0;
    const ctxSpy={save(){},restore(){},translate(){},rotate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},arc(){},stroke(){trazos++},fill(){trazos++},drawImage(){imgsDib++}};
    dibujarRigUniversal(ctxSpy,rigPrueba,200,200,0,{salida:true});
    const sinGuiasSalida=trazos===0&&imgsDib===0;
    dibujarRigUniversal(ctxSpy,rigPrueba,200,200,0,{salida:false,guia:false});
    const conGuiasEdicion=trazos>0;
    trazos=0;imgsDib=0;
    const fakeImgs=new Map([['p1',{img:{width:20,height:20},piv:{x:10,y:10}}]]);
    dibujarRigUniversal(ctxSpy,rigPrueba,200,200,0,{capas:{raiz:{pieza:'p1',s:1,giro:0}},imagenes:fakeImgs,salida:true});
    ok(sinGuiasSalida&&conGuiasEdicion&&imgsDib===1&&trazos===0);

    // Regresión AUD-06: importar 61 piezas y una voz inválida reporta omisiones y distingue proyecto_json de copia_binaria
    const ep61={
      formato:'PYRORIG/proyecto/1',nombre:'Lote 61',
      piezas:Array.from({length:61},(_,i)=>({alias:'p'+i,nombre:'p'+i+'.png',dataUrl:i%2?png2:png1})),
      personajes:[{alias:'a1',nombre:'Lobo',boca:'hocico',vistas:[{k:'tres_cuartos',pieza:'p0',texto:'Prueba',voz_dataUrl:'data:audio/wav;base64,@@@invalido'}]}]
    };
    const imp61=await leerCopia(new Blob([JSON.stringify(ep61)],{type:'application/json'}));
    ok(imp61.origen==='proyecto_json'&&rePack.origen==='copia_binaria'&&imp61.esperadas?.piezas===61
      &&imp61.avisos.some(a=>a.includes('60 piezas'))&&imp61.avisos.some(a=>a.includes('Voz omitida')));

    // Regresión AUD-07: auditarEscenaSalida detecta faltantes universales/faciales y construirReciboSalida expone fallback explícito
    const cTest={visible:true};
    const recTest=new Map([[cTest,{auditoria:{actor:'Bestia',rigFaltantes:['cola1'],avisosCara:['Bestia: define trufa y mandíbula para hocico.'],tieneVoz:false,textoSinVoz:true}}]]);
    const audRes=auditarEscenaSalida({capas:[cTest]},recTest,null);
    const recFb=construirReciboSalida({ruta:'mediarecorder_tiempo_real',motivoFallback:'sin WebCodecs',duracionSec:6,fpsObjetivo:24,fpsMedidos:23.8,cuadros:143,conAudio:true,clipsAudio:1});
    ok(!audRes.ok&&audRes.rigFaltantes.length===1&&audRes.avisosCara.length===1&&audRes.avisos.length===3
      &&recFb.ruta==='mediarecorder_tiempo_real'&&recFb.resumen.includes('fallback: sin WebCodecs')&&recFb.resumen.includes('con voz (1)'));

    // Regresión v31: Chroma verde global borra fondo exterior e isla verde interna, aplica despill, extrae silueta y el Prompt Maestro prohíbe #00FF00 en el personaje
    const cw=40,ch=40,cd=new Uint8ClampedArray(cw*ch*4);
    for(let i=0;i<cw*ch;i++){cd[i*4]=0;cd[i*4+1]=255;cd[i*4+2]=0;cd[i*4+3]=255;}
    for(let y=8;y<32;y++)for(let x=10;x<30;x++){const k=(y*cw+x)*4;cd[k]=210;cd[k+1]=110;cd[k+2]=150;cd[k+3]=255;}
    for(let y=15;y<25;y++)for(let x=16;x<22;x++){const k=(y*cw+x)*4;cd[k]=10;cd[k+1]=248;cd[k+2]=14;cd[k+3]=255;}
    const detV=detectarFondoVerde(cd,cw,ch);
    limpiarChromaVerde(cd,cw,ch,{tolerancia:36,bordePlano:true});
    const contV=extraerContorno(cd,cw,ch,{maxPuntos:32});
    const txtPm=construirPromptMaestro({obra:{nombre:'Test'},credencial:{proyectoId:'p',agenteId:'a',secret:'s'}});
    ok(detV.esVerde&&cd[3]===0&&cd[(20*cw+18)*4+3]===0&&cd[(20*cw+26)*4+3]===255
      &&contV.length>=12&&txtPm.includes('#00FF00')&&txtPm.includes('PROHIBIDO usar verde'));

    // Regresión v32: Malla 3D con cintura/dedos/giro facial, selector 360° (Modo A) y render PS1 3D (Modo B) sin guías al exportar
    const m3d=crearMalla3D({activo:true,modoRender:'ps1_3d'});
    const ids3d=new Set(m3d.nodos.map(n=>n.id));
    let trisDib=0,guiasDib=0;
    const ctx3d={save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},clip(){},arc(){guiasDib++},stroke(){guiasDib++},fill(){trisDib++},drawImage(){}};
    const rB=renderizarMalla3D(ctx3d,m3d,320,320,{yawDeg:45,modo:'ps1_3d',mostrarMalla:true,mostrarNodos:true,salida:true});
    const v0=elegirVistaPorAngulo(0),v90=elegirVistaPorAngulo(90),v180=elegirVistaPorAngulo(180),v270=elegirVistaPorAngulo(270);
    ok(ids3d.has('cintura')&&ids3d.has('dedosDel')&&ids3d.has('rostro_giro')&&m3d.triangulos.length>=100
      &&rB.modoUsado==='ps1_3d'&&trisDib>0&&guiasDib===0
      &&v0.k==='frente'&&v90.k==='perfil'&&!v90.espejar&&v180.k==='espalda'&&v270.k==='perfil'&&v270.espejar);

    // Regresión v33: Calibrador Universal (espejado involutivo, mezcla por zonas caminar+saludar, secuencia con crossfade y retargeting proporcional)
    const cCam=CALIBRES_BASE.find(c=>c.id==='caminar_seguro');
    const cSal=CALIBRES_BASE.find(c=>c.id==='saludar_mano');
    const cFre=CALIBRES_BASE.find(c=>c.id==='frenar_resorte');
    const esp1=espejarPose3D({pieDel:{dx:0.05,dy:-0.04,dz:0.12}});
    const esp2=espejarPose3D(esp1);
    const mMix=mezclarCalibres3D(m3d,[{calibre:cCam,peso:1},{calibre:cSal,peso:1}],0.1);
    const nPie=mMix.nodos.find(n=>n.id==='pieDel'),nMano=mMix.nodos.find(n=>n.id==='munecaDel');
    const bPie=m3d.nodos.find(n=>n.id==='pieDel'),bMano=m3d.nodos.find(n=>n.id==='munecaDel');
    const mSec=evaluarSecuenciaCalibres3D(m3d,[{calibre:cCam,inicio:0,fin:1},{calibre:cFre,inicio:1,fin:1.6}],1.1);
    const mChibi=crearMalla3D({activo:true});
    mChibi.nodos=mChibi.nodos.map(n=>({...n,y:n.y*0.6}));
    const mChibiAnim=mezclarCalibres3D(mChibi,[{calibre:cSal,peso:1}],0);
    const dAlto=Math.abs(mMix.nodos.find(n=>n.id==='dedosDel').y-m3d.nodos.find(n=>n.id==='dedosDel').y);
    const dChibi=Math.abs(mChibiAnim.nodos.find(n=>n.id==='dedosDel').y-mChibi.nodos.find(n=>n.id==='dedosDel').y);
    const cCustom=crearCalibre({nombre:'Saludo chulo',tipo:'ciclo',curva:'resorte',zonas:['brazoDel','dedos']});
    ok(esp1.pieTras?.dx===-0.05&&esp2.pieDel?.dx===0.05
      &&Math.abs(nPie.z-bPie.z)>0.05&&nMano.y<bMano.y-0.25
      &&mSec.triangulos.length>=100&&dChibi>0.1&&dChibi<dAlto
      &&cCustom.formato==='PYRORIG/calibre/1'&&cCustom.id==='saludo_chulo');

    // Regresión v34: Correr 2D compensa cabeza, Escenas valida giro 360/calibre, rostro 3D se oculta de espalda y .pyrorig preserva calibres
    const corOk=ciclosV34.correr.frames.every(fr=>fr.rotCuerpo+fr.rotCab===0&&Math.abs(fr.rotBrazo)<=30);
    let visFrente=null,visEspalda=null;
    renderizarMalla3D(ctx3d,m3d,320,320,{yawDeg:0,modo:'ps1_3d',salida:true,onCabeza:(_,cab)=>{visFrente=cab.rostroVisible;}});
    renderizarMalla3D(ctx3d,m3d,320,320,{yawDeg:180,modo:'ps1_3d',salida:true,onCabeza:(_,cab)=>{visEspalda=cab.rostroVisible;}});
    const sc3d=nuevaEscenaV34(1);
    const idAct='0123456789abcdef0123456789abcdef';
    const shaF='aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const cap3d={...capaV34({actor:idAct,vista:'frente'},3),giroInicio:0,giroFin:360,calibreId:'caminar_seguro',usar3d:true};
    sc3d.capas=[cap3d];
    const elFake=[{id:idAct,nombre:'Test',rasgos:'',boca:'plana',vistas:[{k:'frente',pieza:shaF,w:100,h:100,puntos:[]}]}];
    const val3d=validarEscenasV34([sc3d],elFake);
    const obCal={...impEp.o,calibres:[cCustom]};
    const obRe=(await desempaquetar(await paquete({...impEp.o,calibres:[cCustom]},impEp.items))).o;
    ok(corOk&&visFrente===true&&visEspalda===false&&val3d[0].capas[0].giroFin===360
      &&obRe.calibres?.length===1&&obRe.calibres[0].id==='saludo_chulo');

    // Regresión v35: guardarObraNube crea obra nueva con piezas en 1 transacción sin "Obra inexistente" y planearSincronizacionCuenta detecta altas/cambios en vivo
    const dbSync=await conectarV35('pyrorig-v35-sync-'+Date.now());
    try{
      const oNueva={id:'nube_pry_live1',nombre:'Proyecto Vivo',idea:'v1',version:1,creada:1000,rev:0,elenco:[],escenas:[],nube:{id:'pry_live1',rev:1,actualizadoEn:1000}};
      const g1=await guardarObraNubeV35(dbSync,oNueva,impEp.items);
      const p1=await listarV35(dbSync,g1.id);
      const oAct={...g1,idea:'v2 agente',nube:{id:'pry_live1',rev:2,actualizadoEn:2000}};
      const g2=await guardarObraNubeV35(dbSync,oAct,impEp.items);
      const todas=await listarObrasV35(dbSync);
      const plan=planearSincronizacionCuenta({
        remotos:[
          {id:'pry_live1',nombre:'Proyecto Vivo',rev:3,actualizadoEn:3000},
          {id:'pry_live2',nombre:'Proyecto Nuevo',rev:1,actualizadoEn:2500},
          {id:'pry_igual',nombre:'Al día',rev:2,actualizadoEn:1500}
        ],
        locales:[
          g2,
          {id:'nube_pry_igual',nombre:'Al día',rev:1,nube:{id:'pry_igual',rev:2,actualizadoEn:1500}}
        ]
      });
      ok(p1.length===impEp.items.length&&g2.rev===g1.rev+1&&todas.some(x=>x.id===g1.id)
        &&plan.find(x=>x.remoto.id==='pry_live1')?.accion==='actualizar'
        &&plan.find(x=>x.remoto.id==='pry_live2')?.accion==='crear'
        &&plan.find(x=>x.remoto.id==='pry_igual')?.accion==='igual');
    }finally{dbSync.close();}
  }finally{
    if(typeof prevOff!=='function')delete globalThis.OfflineAudioContext;
  }
}
