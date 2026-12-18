import {obtenerConfigBuzon,guardarConfigBuzon,listarEntregasBuzon,descargarEntregaBuzon} from '../connectors/buzon-drive.mjs';

export function abrirBuzonDrive(d,{obraActual,importarBlob,aviso}={}){
  if(!d)return;
  let entregas=[],ocupado=false,cerrado=false;
  const cfg=obtenerConfigBuzon();

  d.replaceChildren();
  const el=(p,tag,txt,cls)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const btn=(p,txt,fn,cls)=>{const b=el(p,'button',txt,cls);b.type='button';b.onclick=fn;return b;};

  const cab=el(d,'div','','row');
  const tw=el(cab,'div','');
  el(tw,'h2','Buzón Drive · Hidratar PNGs');
  el(tw,'small','Trae activos depositados por Ini directo a Piezas','bv-sub');
  btn(cab,'Cerrar',()=>d.close());

  const body=el(d,'div','','bv-body');
  el(body,'small','URL WEB APP DEL BUZÓN (/exec)','bv-lbl');
  const urlInp=el(body,'input');urlInp.type='url';urlInp.value=cfg.urlExec;urlInp.placeholder='https://script.google.com/macros/s/.../exec';

  el(body,'small','TOKEN SECRETO (POST EN CUERPO JSON)','bv-lbl');
  const tRow=el(body,'div','','row bv-krow');
  const tokInp=el(tRow,'input');tokInp.type='password';tokInp.value=cfg.token;tokInp.placeholder='Token del Buzón Drive';
  btn(tRow,'Ver',()=>{tokInp.type=tokInp.type==='password'?'text':'password';});

  const act=el(body,'div','','row bv-act');
  btn(act,'Guardar',()=>{
    guardarConfigBuzon({urlExec:urlInp.value.trim(),token:tokInp.value.trim()});
    setStat('Configuración del Buzón Drive guardada.','ok');
  });
  const listBtn=btn(act,'Consultar Drive',()=>consultar(),'primary');
  const allBtn=btn(act,'Hidratar todo',()=>hidratarLote());
  allBtn.disabled=true;

  const stat=el(d,'output','','bv-stat');
  const listaEl=el(d,'div','','bv-body');
  const setStat=(m,tipo='')=>{stat.textContent=m;stat.dataset.tipo=tipo;};

  function pintarLista(){
    listaEl.replaceChildren();
    allBtn.disabled=!entregas.length||ocupado;
    if(!entregas.length)return;
    el(listaEl,'small','ENTREGAS EN DRIVE ('+entregas.length+')','bv-lbl');
    for(const it of entregas.slice(0,25)){
      const row=el(listaEl,'div','','acct-box');
      const titulo=(it.entidad||it.personajeId||it.escenarioId||'activo')+' · '+(it.slot||it.ranura||it.nombre||'png');
      el(row,'strong',titulo);
      el(row,'small',[it.proyecto,it.vista,it.estado].filter(Boolean).join(' · ')||'Listo para hidratar');
      const b=btn(row,'Traer a Piezas',async()=>{
        if(ocupado)return;
        ocupado=true;b.disabled=true;
        try{
          setStat('Descargando '+titulo+'…');
          const {blob,nombre}=await descargarEntregaBuzon(it,obraActual?.nombre||'');
          await importarBlob(blob,nombre);
          setStat('Importado en Piezas: '+nombre,'ok');
          aviso?.('Pieza hidratada: '+nombre);
        }catch(e){setStat('Error: '+(e?.message||e),'err');}
        finally{ocupado=false;b.disabled=false;allBtn.disabled=!entregas.length;}
      });
    }
  }

  async function consultar(){
    guardarConfigBuzon({urlExec:urlInp.value.trim(),token:tokInp.value.trim()});
    listBtn.disabled=true;setStat('Consultando entregas en Drive…');
    try{
      const r=await listarEntregasBuzon(obraActual?.nombre||'');
      if(cerrado)return;
      entregas=r.lista.filter(x=>x&&!['descartado','archivado','error'].includes(String(x.estado||'').toLowerCase()));
      pintarLista();
      setStat(entregas.length?('Detectadas '+entregas.length+' entrega(s) en Drive.'):'No hay entregas pendientes en Drive.',entregas.length?'ok':'warn');
    }catch(e){setStat('Error Drive: '+(e?.message||e),'err');}
    finally{listBtn.disabled=false;}
  }

  async function hidratarLote(){
    if(!entregas.length||ocupado)return;
    ocupado=true;allBtn.disabled=true;
    let okN=0,errN=0;
    try{
      for(const it of entregas.slice(0,20)){
        if(cerrado)break;
        setStat('Hidratando '+(okN+errN+1)+'/'+Math.min(entregas.length,20)+'…');
        try{
          const {blob,nombre}=await descargarEntregaBuzon(it,obraActual?.nombre||'');
          await importarBlob(blob,nombre);
          okN++;
        }catch{errN++;}
      }
      setStat('Hidratación completa: '+okN+' pieza(s) nuevas'+(errN?' · '+errN+' con error':'')+'.',errN?'warn':'ok');
      aviso?.('Buzón Drive: '+okN+' PNG(s) añadidos a Piezas.');
    }finally{ocupado=false;allBtn.disabled=!entregas.length;}
  }

  d.onclose=()=>{cerrado=true;d.replaceChildren();d.onclose=null;};
  setStat(cfg.urlExec&&cfg.token?'Buzón configurado. Pulsa Consultar Drive.':'Pega tu URL Web App (/exec) y Token de Buzón Drive.');
  d.showModal();
}
