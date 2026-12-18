import {
  PRESETS_IA,MODOS_PAGO,MOTORES_VOZ,leerPrefsIA,guardarPrefsIA,
  obtenerEstadoBoveda,guardarApiKeyBoveda,llamarProxyIA,recargarCreditosAdmin
} from '../connectors/boveda-ia.mjs';
import {entrarConGoogle} from '../connectors/nube.mjs';

export function abrirBovedaIA(d,{aviso}={}){
  if(!d)return;
  let tab='byok',provSel='gemini',cProt='openai_compat',mProv='gemini';
  let estado={proveedores:{},billetera:{saldo_creditos:0,total_comprados:0,total_consumidos:0},reventaDisponible:[],tarifas:{imagen:6,hoja_lote:12,texto:2,audio:4},esSuperadmin:false,proveedoresMaestro:{}};
  let detectados=[],revArmado='',revTimer=0,cerrado=false;

  d.replaceChildren();
  const el=(p,tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const btn=(p,txt,fn,cls)=>{const b=el(p,'button',txt,cls);b.type='button';b.onclick=fn;return b;};

  const cab=el(d,'div','','row');
  const titWrap=el(cab,'div','');
  el(titWrap,'h2','Bóveda IA Cifrada');
  el(titWrap,'small','AES-256-GCM en servidor · 0 claves en navegador','bv-sub');
  btn(cab,'Cerrar',()=>d.close());

  const tabsBar=el(d,'div','','bv-tabs');
  const body=el(d,'div','','bv-body');
  const stat=el(d,'output','','bv-stat');
  const foot=el(d,'div','','row bv-foot');
  const footTxt=el(foot,'small','Compartida con todos tus dispositivos');
  const syncBtn=btn(foot,'Sincronizar',()=>sincronizar(true));

  const setStat=(msg,tipo='')=>{stat.textContent=msg;stat.dataset.tipo=tipo;};
  const armarRevocar=(id,fn)=>{
    if(revArmado===id){clearTimeout(revTimer);revArmado='';fn();return;}
    revArmado=id;clearTimeout(revTimer);
    setStat('Toca Revocar de nuevo en 4 s para confirmar el borrado en servidor.','warn');
    revTimer=setTimeout(()=>{revArmado='';},4000);
  };

  function pintarTabs(){
    tabsBar.replaceChildren();
    const defs=[
      {id:'byok',lbl:'Mis APIs ('+Object.keys(estado.proveedores||{}).length+')'},
      {id:'creditos',lbl:'Créditos ('+(Number(estado.billetera?.saldo_creditos)||0)+')'}
    ];
    if(estado.esSuperadmin)defs.push({id:'reventa',lbl:'Reventa'});
    for(const t of defs){
      const b=btn(tabsBar,t.lbl,()=>{tab=t.id;detectados=[];pintar();},'bv-tab');
      b.setAttribute('aria-pressed',String(tab===t.id));
    }
  }

  function pintarByok(){
    const provs=estado.proveedores||{};
    const keys=Object.keys(PRESETS_IA);
    for(const k of Object.keys(provs))if(!keys.includes(k))keys.push(k);

    el(body,'small','PROVEEDOR IA','bv-lbl');
    const strip=el(body,'div','','bv-chips');
    for(const k of keys){
      const cur=provs[k];
      const lbl=(PRESETS_IA[k]?.nombre||cur?.nombre||k)+(cur?.activa?' · ••'+cur.ultimos4:'');
      const b=btn(strip,lbl,()=>{provSel=k;detectados=[];pintar();},'bv-chip'+(cur?.activa?' on':''));
      b.setAttribute('aria-pressed',String(provSel===k));
    }
    const bCust=btn(strip,'+ Propio',()=>{provSel='__custom__';detectados=[];pintar();},'bv-chip');
    bCust.setAttribute('aria-pressed',String(provSel==='__custom__'));

    const esCust=provSel==='__custom__';
    const cur=!esCust?provs[provSel]:null;
    const pre=PRESETS_IA[provSel]||{prot:'openai_compat',mod:'',img:''};

    let cidInp,curlInp;
    if(esCust){
      const gC=el(body,'div','','bv-grid2');
      const c1=el(gC,'label','ID único');cidInp=el(c1,'input');cidInp.placeholder='mi_ia';
      const c2=el(gC,'label','URL Base HTTPS');curlInp=el(c2,'input');curlInp.placeholder='https://api.openai.com/v1';
      el(body,'small','PROTOCOLO','bv-lbl');
      const pStrip=el(body,'div','','bv-chips');
      for(const [pid,plbl] of [['openai_compat','OpenAI Compat'],['google_gemini','Google Gemini'],['audio_tts','Audio TTS']]){
        const bp=btn(pStrip,plbl,()=>{cProt=pid;pintar();},'bv-chip');
        bp.setAttribute('aria-pressed',String(cProt===pid));
      }
    }

    const esAudio=(esCust?cProt:(cur?.protocolo||pre.prot))==='audio_tts';
    el(body,'small',cur?('API KEY ACTUAL: ••••'+cur.ultimos4+' (pega nueva o deja vacío para editar modelo)'):'PEGAR API KEY (SE CIFRA EN SERVIDOR Y SE BORRA DEL CAMPO)','bv-lbl');
    const kRow=el(body,'div','','row bv-krow');
    const keyInp=el(kRow,'input');keyInp.type='password';keyInp.autocomplete='off';keyInp.spellcheck=false;
    keyInp.placeholder='sk-... / AIza...';
    btn(kRow,'Ver',()=>{keyInp.type=keyInp.type==='password'?'text':'password';});

    const gM=el(body,'div','','bv-grid2');
    const m1=el(gM,'label','Modelo Texto / Principal');const modInp=el(m1,'input');modInp.value=cur?.modelo||pre.mod||'';
    const m2=el(gM,'label',esAudio?'Voice ID (opcional)':'Modelo Imagen');const imgInp=el(m2,'input');imgInp.value=esAudio?(cur?.voiceId||''):(cur?.modeloImagen||pre.img||'');

    const actRow=el(body,'div','','row bv-act');
    const saveB=btn(actRow,'Vincular y cifrar',async()=>{
      const pid=esCust?cidInp.value.trim():provSel;
      if(!pid){setStat('Escribe un ID para el proveedor.','err');return;}
      const payload={ambito:'cliente',accion:'guardar',proveedorId:pid,apiKey:keyInp.value.trim(),modelo:modInp.value.trim()};
      if(esCust){payload.protocolo=cProt;payload.baseUrl=curlInp.value.trim();payload.nombre=pid;}
      if(esAudio)payload.voiceId=imgInp.value.trim();else payload.modeloImagen=imgInp.value.trim();
      saveB.disabled=true;setStat('Cifrando en servidor…');
      try{
        const r=await guardarApiKeyBoveda(payload);
        if(!r.success)throw Error(r.error||'No se pudo guardar.');
        keyInp.value='';provSel=pid;
        await sincronizar(false);
        setStat('Guardada y cifrada en nube (••••'+(r.ultimos4||'')+').','ok');
        aviso?.('API '+pid+' cifrada en nube.');
      }catch(e){setStat('Error: '+(e?.message||e),'err');}
      finally{saveB.disabled=false;}
    },'primary');

    const testB=btn(actRow,'Probar / Modelos',async()=>{
      if(esCust){setStat('Guarda primero el proveedor personalizado.','warn');return;}
      testB.disabled=true;setStat('Probando conexión en servidor…');
      try{
        const acc=esAudio?'listar_voces':'listar_modelos';
        const r=await llamarProxyIA({proveedorId:provSel,accion:acc,modoPago:'byok'});
        if(!r.success)throw Error(r.error||'Fallo de conexión.');
        detectados=Array.isArray(r.items)?r.items.slice(0,24):[];
        pintar();
        setStat(r.mensaje||('Conexión verificada ('+detectados.length+' detectados).'),'ok');
      }catch(e){setStat('Error: '+(e?.message||e),'err');}
      finally{testB.disabled=false;}
    });

    if(cur?.activa){
      btn(actRow,'Revocar',()=>armarRevocar('cli_'+provSel,async()=>{
        setStat('Revocando clave…');
        try{
          const r=await guardarApiKeyBoveda({proveedorId:provSel,ambito:'cliente',accion:'revocar'});
          if(!r.success)throw Error(r.error||'No se pudo revocar.');
          await sincronizar(false);
          setStat('Clave revocada del servidor.','warn');
        }catch(e){setStat('Error: '+(e?.message||e),'err');}
      }),'acct-danger');
    }

    if(detectados.length){
      el(body,'small','DETECTADOS EN LA NUBE (TOCA PARA ASIGNAR)','bv-lbl');
      const dStrip=el(body,'div','','bv-chips');
      for(const it of detectados){
        const val=typeof it==='object'?it.id:String(it);
        const lbl=typeof it==='object'?(it.nombre+' ('+it.id+')'):val;
        btn(dStrip,lbl,()=>{
          if(esAudio||/image|imagen|dall-e/i.test(val))imgInp.value=val;else modInp.value=val;
          setStat('Asignado: '+val+' · pulsa Vincular y cifrar para guardar.','ok');
        },'bv-chip');
      }
    }
  }

  function pintarCreditos(){
    const prefs=leerPrefsIA();
    const bil=estado.billetera||{};
    const tar=estado.tarifas||{imagen:6,hoja_lote:12,texto:2,audio:4};
    const box=el(body,'div','','acct-box');
    el(box,'strong',(Number(bil.saldo_creditos)||0)+' créditos disponibles');
    el(box,'small','Comprados: '+(Number(bil.total_comprados)||0)+' · Consumidos: '+(Number(bil.total_consumidos)||0));
    el(box,'small','Tarifas: Imagen '+tar.imagen+' cr · Lote '+tar.hoja_lote+' cr · Guion '+tar.texto+' cr · Voz '+tar.audio+' cr');

    const setPref=patch=>{guardarPrefsIA(patch,estado);pintar();setStat('Preferencias IA guardadas.','ok');};

    el(body,'small','MODO DE FACTURACIÓN','bv-lbl');
    const mStrip=el(body,'div','','bv-chips');
    for(const m of MODOS_PAGO){
      const b=btn(mStrip,m.label,()=>setPref({modoPago:m.id}),'bv-chip');
      b.setAttribute('aria-pressed',String(prefs.modoPago===m.id));
    }

    const provs=estado.proveedores||{};
    const imgProvs=['gemini','openai',...Object.keys(provs).filter(k=>k!=='gemini'&&k!=='openai'&&provs[k]?.protocolo!=='audio_tts')];
    el(body,'small','PROVEEDOR PARA IMÁGENES','bv-lbl');
    const iStrip=el(body,'div','','bv-chips');
    for(const k of imgProvs){
      const b=btn(iStrip,k,()=>setPref({provImagen:k}),'bv-chip');
      b.setAttribute('aria-pressed',String(prefs.provImagen===k));
    }

    const llmProvs=[...new Set([...Object.keys(PRESETS_IA),...Object.keys(provs)])].filter(k=>k!=='elevenlabs');
    el(body,'small','PROVEEDOR PARA GUIONES (LLM)','bv-lbl');
    const lStrip=el(body,'div','','bv-chips');
    for(const k of llmProvs){
      const b=btn(lStrip,k,()=>setPref({provLlm:k}),'bv-chip');
      b.setAttribute('aria-pressed',String(prefs.provLlm===k));
    }

    el(body,'small','MOTOR DE VOZ (GRATIS $0 O API)','bv-lbl');
    const vStrip=el(body,'div','','bv-chips');
    for(const v of MOTORES_VOZ){
      const b=btn(vStrip,v.label,()=>setPref({provVoz:v.id}),'bv-chip');
      b.setAttribute('aria-pressed',String(prefs.provVoz===v.id));
    }
  }

  function pintarReventa(){
    const mae=estado.proveedoresMaestro||{};
    el(body,'small','CLAVE MAESTRA DE REVENTA (SUPERADMIN)','bv-lbl');
    const mStrip=el(body,'div','','bv-chips');
    for(const k of ['gemini','openai','deepseek','elevenlabs']){
      const cur=mae[k];
      const b=btn(mStrip,k+(cur?' · ••'+cur.ultimos4:''),()=>{mProv=k;pintar();},'bv-chip'+(cur?' on':''));
      b.setAttribute('aria-pressed',String(mProv===k));
    }
    const rK=el(body,'div','','row bv-krow');
    const mInp=el(rK,'input');mInp.type='password';mInp.placeholder='API Key maestra '+mProv;
    btn(rK,'Guardar',async()=>{
      if(!mInp.value.trim()){setStat('Pega la clave maestra.','err');return;}
      setStat('Guardando clave maestra…');
      try{
        const r=await guardarApiKeyBoveda({ambito:'maestro',accion:'guardar',proveedorId:mProv,apiKey:mInp.value.trim()});
        if(!r.success)throw Error(r.error||'Error guardando.');
        mInp.value='';await sincronizar(false);setStat('Clave maestra guardada.','ok');
      }catch(e){setStat('Error: '+(e?.message||e),'err');}
    },'primary');
    if(mae[mProv]){
      btn(rK,'Revocar',()=>armarRevocar('mae_'+mProv,async()=>{
        const r=await guardarApiKeyBoveda({ambito:'maestro',accion:'revocar',proveedorId:mProv});
        if(r.success){await sincronizar(false);setStat('Clave maestra revocada.','warn');}
        else setStat('Error: '+(r.error||'fallo'),'err');
      }),'acct-danger');
    }

    el(body,'small','ACREDITAR CRÉDITOS A CLIENTE','bv-lbl');
    const gR=el(body,'div','','bv-grid2');
    const r1=el(gR,'label','Correo cliente');const mailInp=el(r1,'input');mailInp.type='email';mailInp.placeholder='cliente@correo.com';
    const r2=el(gR,'label','Créditos');const cantInp=el(r2,'input');cantInp.type='number';cantInp.value='250';
    btn(body,'Acreditar créditos',async()=>{
      const email=mailInp.value.trim(),creditos=Number(cantInp.value)||0;
      if(!email||!creditos){setStat('Indica correo y cantidad.','err');return;}
      setStat('Acreditando créditos…');
      try{
        const r=await recargarCreditosAdmin({emailDestino:email,creditos,motivo:'Recarga manual PYRORIG'});
        if(!r.success)throw Error(r.error||'Fallo acreditando.');
        mailInp.value='';await sincronizar(false);
        setStat('OK · Saldo de '+email+': '+r.saldo_creditos+' cr.','ok');
      }catch(e){setStat('Error: '+(e?.message||e),'err');}
    },'wide');
  }

  function pintar(){
    if(cerrado)return;
    pintarTabs();
    body.replaceChildren();
    if(tab==='byok')pintarByok();
    else if(tab==='creditos')pintarCreditos();
    else if(tab==='reventa'&&estado.esSuperadmin)pintarReventa();
  }

  async function sincronizar(conAviso){
    if(!navigator?.onLine){setStat('Sin conexión a internet.','warn');return;}
    syncBtn.disabled=true;setStat('Sincronizando bóveda cifrada…');
    try{
      const r=await obtenerEstadoBoveda();
      if(!r?.success)throw Error(r?.error||'No se pudo leer la bóveda.');
      estado=r;guardarPrefsIA({},estado);
      pintar();
      footTxt.textContent=Object.keys(estado.proveedores||{}).length+' API(s) · '+(Number(estado.billetera?.saldo_creditos)||0)+' cr';
      setStat(conAviso?'Bóveda IA sincronizada desde el servidor.':'Bóveda conectada.', 'ok');
    }catch(e){
      const msg=String(e?.message||e);
      if(/Inicia sesi/i.test(msg)){
        setStat('Conecta tu cuenta Google para ver tus APIs cifradas.','warn');
        const bG=btn(body,'Conectar con Google',async()=>{
          try{const u=await entrarConGoogle();if(u)await sincronizar(true);}
          catch(err){setStat('Error Google: '+(err?.code||err?.message||err),'err');}
        },'primary wide');
        body.prepend(bG);
      }else setStat('Error bóveda: '+msg,'err');
    }finally{syncBtn.disabled=false;}
  }

  d.onclose=()=>{cerrado=true;clearTimeout(revTimer);d.replaceChildren();d.onclose=null;};
  pintar();
  d.showModal();
  sincronizar(false);
}
