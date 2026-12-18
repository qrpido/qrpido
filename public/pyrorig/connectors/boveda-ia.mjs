import {asegurarFirebase} from './nube.mjs';

const FB='https://www.gstatic.com/firebasejs/10.8.0/firebase-';
const CLAVE_PREFS='piro_ia_cloud_prefs_v2';
let fnMod=null;

export const PRESETS_IA={
  gemini:{nombre:'Google Gemini',prot:'google_gemini',url:'https://generativelanguage.googleapis.com/v1beta',mod:'gemini-2.5-flash',img:'gemini-2.5-flash-image'},
  openai:{nombre:'OpenAI',prot:'openai_compat',url:'https://api.openai.com/v1',mod:'gpt-4o-mini',img:'gpt-image-1.5'},
  deepseek:{nombre:'DeepSeek',prot:'openai_compat',url:'https://api.deepseek.com/v1',mod:'deepseek-chat',img:''},
  openrouter:{nombre:'OpenRouter',prot:'openai_compat',url:'https://openrouter.ai/api/v1',mod:'openai/gpt-4o-mini',img:''},
  groq:{nombre:'Groq',prot:'openai_compat',url:'https://api.groq.com/openai/v1',mod:'llama-3.3-70b-versatile',img:''},
  xai:{nombre:'xAI Grok',prot:'openai_compat',url:'https://api.x.ai/v1',mod:'grok-2-latest',img:''},
  elevenlabs:{nombre:'ElevenLabs TTS',prot:'audio_tts',url:'https://api.elevenlabs.io/v1',mod:'eleven_multilingual_v2',img:''}
};

export const MODOS_PAGO=[
  {id:'auto',label:'Auto (API → Créditos)'},
  {id:'byok',label:'Solo Mis APIs'},
  {id:'creditos',label:'Créditos Piro'}
];

export const MOTORES_VOZ=[
  {id:'edge_tts',label:'Edge Gratis $0',defVoice:'es-CO-GonzaloNeural'},
  {id:'polly_free',label:'Polly Gratis $0',defVoice:'Miguel'},
  {id:'google_tts_free',label:'Google Gratis $0',defVoice:'es'},
  {id:'gemini',label:'Gemini TTS',defVoice:'Puck'},
  {id:'openai',label:'OpenAI TTS',defVoice:'alloy'},
  {id:'elevenlabs',label:'ElevenLabs',defVoice:''}
];

export function leerPrefsIA(){
  const def={modoPago:'auto',provImagen:'gemini',provLlm:'gemini',provVoz:'edge_tts'};
  try{const raw=localStorage.getItem(CLAVE_PREFS);if(raw)Object.assign(def,JSON.parse(raw));}catch{}
  return def;
}

export function guardarPrefsIA(patch,estado){
  const p=Object.assign(leerPrefsIA(),patch||{});
  if(estado){
    p.resumen={
      proveedores:estado.proveedores||{},
      billetera:estado.billetera||{saldo_creditos:0},
      reventaDisponible:estado.reventaDisponible||[],
      tarifas:estado.tarifas||{}
    };
  }
  try{localStorage.setItem(CLAVE_PREFS,JSON.stringify(p));localStorage.removeItem('piro_api_vault_v1');}catch{}
  return p;
}

function base64ABlob(b64,mime){
  const bin=atob(String(b64||'').replace(/\s+/g,''));
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  return new Blob([bytes],{type:mime||'application/octet-stream'});
}

async function getCallable(nombre,opts){
  const {app,auth}=await asegurarFirebase();
  if(!auth.currentUser)throw Error('Inicia sesión con Google primero.');
  if(!fnMod)fnMod=await import(FB+'functions.js');
  const fns=fnMod.getFunctions(app);
  return opts?fnMod.httpsCallable(fns,nombre,opts):fnMod.httpsCallable(fns,nombre);
}

export async function obtenerEstadoBoveda(){
  const fn=await getCallable('estadoBovedaCliente');
  const res=await fn({});
  return res.data||{success:false,error:'Respuesta vacía'};
}

export async function guardarApiKeyBoveda(payload){
  const fn=await getCallable('guardarApiKeyCliente');
  const res=await fn(payload||{});
  return res.data||{success:true};
}

export async function llamarProxyIA(payload){
  const fn=await getCallable('proxyIACliente',{timeout:185000});
  const res=await fn(payload||{});
  return res.data||{success:false,error:'Respuesta vacía del proxy IA'};
}

export async function recargarCreditosAdmin(payload){
  const fn=await getCallable('recargarCreditosAdmin');
  const res=await fn(payload||{});
  return res.data||{success:false};
}

export async function generarGuionIA({titulo,meta,idea,elenco=[]}){
  const prefs=leerPrefsIA();
  const prov=prefs.provLlm||'gemini';
  const cur=prefs.resumen?.proveedores?.[prov];
  const modelo=cur?.modelo||PRESETS_IA[prov]?.mod||'gemini-2.5-flash';
  const actores=elenco.map(x=>x.nombre).filter(Boolean).join(', ');
  const sys='Eres guionista audiovisual para PYRORIG. Escribe guiones breves, concretos y filmables en escenas numeradas con diálogos cortos y subtítulos claros.'+(meta?.bilingue?' Entrega cada línea en español e inglés.':'');
  const usr='Proyecto: '+(titulo||'Sin título')+'\nTipo: '+(meta?.tipo||'libre')+' | Formato: '+(meta?.formato||'9:16')+(actores?'\nPersonajes: '+actores:'')+(meta?.estilo?'\nEstilo visual: '+meta.estilo:'')+'\nIdea base:\n'+(idea||'Crea una escena piloto de 3 tomas (15 segundos) con gancho inicial y remate.');
  const res=await llamarProxyIA({
    proveedorId:prov,accion:'texto',tipoCobro:'texto',modoPago:prefs.modoPago||'auto',modelo,
    payload:{
      prompt:usr,
      systemInstruction:{parts:[{text:sys}]},
      generationConfig:{temperature:0.8},
      messages:[{role:'system',content:sys},{role:'user',content:usr}],
      temperature:0.8
    }
  });
  if(!res?.success)throw Error(res?.error||'Error generando guion IA.');
  const texto=res.texto||res.text||res.contenido||res.output||res.reply||'';
  if(!String(texto).trim())throw Error('La IA devolvió una respuesta vacía.');
  return {texto:String(texto).trim(),proveedor:prov,saldoRestante:res.saldoRestante};
}

export async function generarVozIA({texto,voiceId}){
  const clean=String(texto||'').trim();
  if(!clean)throw Error('Escribe un diálogo antes de sintetizar la voz.');
  const prefs=leerPrefsIA();
  const motor=prefs.provVoz||'edge_tts';
  const defM=MOTORES_VOZ.find(x=>x.id===motor)||MOTORES_VOZ[0];
  const cur=prefs.resumen?.proveedores?.[motor];
  const vId=String(voiceId||cur?.voiceId||defM.defVoice||'').trim();
  const mod=cur?.modelo||PRESETS_IA[motor]?.mod||'';
  const res=await llamarProxyIA({
    proveedorId:motor,accion:'audio',tipoCobro:'audio',modoPago:prefs.modoPago||'auto',modelo:mod,
    payload:{text:clean,voiceId:vId,pitch:'+0Hz',rate:'+0%',voice_settings:{stability:0.45,similarity_boost:0.78}}
  });
  if(!res?.success||!res.b64)throw Error(res?.error||'No se pudo sintetizar la voz.');
  const mime=res.mime||'audio/mpeg';
  return {blob:base64ABlob(res.b64,mime),mime,motor,saldoRestante:res.saldoRestante};
}

export async function generarImagenIA({prompt,formato='9:16',estilo=''}){
  const pTxt=String(prompt||'').trim();
  if(!pTxt)throw Error('Describe la imagen que quieres generar.');
  const prefs=leerPrefsIA();
  const prov=prefs.provImagen||'gemini';
  const cur=prefs.resumen?.proveedores?.[prov];
  const mod=cur?.modeloImagen||PRESETS_IA[prov]?.img||'gemini-2.5-flash-image';
  const asp=formato==='16:9'?'16:9':formato==='1:1'?'1:1':'9:16';
  const sz=formato==='16:9'?'1536x1024':formato==='1:1'?'1024x1024':'1024x1536';
  const promptFinal=estilo?(pTxt+'. '+estilo):pTxt;
  const res=await llamarProxyIA({
    proveedorId:prov,accion:'imagen',tipoCobro:'imagen',modoPago:prefs.modoPago||'auto',modelo:mod,
    payload:{prompt:promptFinal,aspectRatio:asp,size:sz}
  });
  if(!res?.success||!res.b64)throw Error(res?.error||'No se generó imagen.');
  const mime=res.mime||'image/png';
  return {blob:base64ABlob(res.b64,mime),mime,proveedor:prov,saldoRestante:res.saldoRestante};
}
