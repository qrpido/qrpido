import {
  obtenerMetaProyectoNube,publicarProyectoNube,abrirProyectoCompartidoNube,
  listarProyectosCompartidosNube,gestionarMiembroProyectoNube,gestionarAgenteProyectoNube,
  inspeccionarBorradoProyectoNube,eliminarProyectoNube
} from '../connectors/compartido.mjs';
import {entrarConGoogle,usuarioActualNube} from '../connectors/nube.mjs';

export function abrirModalCompartir(d,{obtenerContexto,onSincronizado,onTraerRemoto,aviso}={}){
  if(!d)return;
  let metaRemota=null,rolInv='editor',agScopes=new Set(['guion','piezas']),credencialNueva=null,revArmado='',revTimer=0,cerrado=false;

  d.replaceChildren();
  const el=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const btn=(p,txt,fn,cls)=>{const b=el(p,'button',txt,cls);b.type='button';b.onclick=fn;return b;};

  const cab=el(d,'div','','row');
  const tw=el(cab,'div','');
  el(tw,'h2','Compartir y Colaborar');
  el(tw,'small','Multi-cuenta Google · Control anti-pisado por revisión','bv-sub');
  btn(cab,'Cerrar',()=>d.close());

  const body=el(d,'div','','bv-body');
  const stat=el(d,'output','','bv-stat');
  const setStat=(m,tipo='')=>{stat.textContent=m;stat.dataset.tipo=tipo;};

  const armar=(id,fn)=>{
    if(revArmado===id){clearTimeout(revTimer);revArmado='';fn();return;}
    revArmado=id;clearTimeout(revTimer);
    setStat('Toca de nuevo en 4 s para confirmar la revocación.','warn');
    revTimer=setTimeout(()=>{revArmado='';},4000);
  };

  function pintar(){
    if(cerrado)return;
    const {obraActual,items}=obtenerContexto();
    body.replaceChildren();
    if(!obraActual){
      el(body,'small','Abre una obra primero para compartirla.');
      return;
    }

    const nube=obraActual.nube||null;
    const box=el(body,'div','','acct-box');
    el(box,'strong',obraActual.nombre);
    if(nube?.id){
      const revLoc=nube.rev||1,revRem=metaRemota?.rev||revLoc;
      const desfasado=metaRemota&&revRem>revLoc;
      el(box,'small','Nube ID: '+nube.id+' · Rol: '+(metaRemota?.rol||nube.rol||'editor')+' · Local rev '+revLoc+(metaRemota?' / Nube rev '+revRem:''));
      if(metaRemota?.actualizadoPor)el(box,'small','Último cambio: '+metaRemota.actualizadoPor+(desfasado?' (hay versión más nueva)':''));
    }else{
      el(box,'small','Solo local en este dispositivo. Súbelo para compartirlo con otras cuentas o agentes.');
    }

    const rowSync=el(body,'div','','row bv-act');
    const esLector=(metaRemota?.rol||nube?.rol)==='lector';
    if(!esLector){
      const bSubir=btn(rowSync,nube?.id?'Subir cambios a nube':'Subir proyecto a nube',async()=>{
        if(!navigator?.onLine){setStat('Sin conexión a internet.','warn');return;}
        bSubir.disabled=true;setStat('Conectando con Google…');
        try{
          const u=await entrarConGoogle();
          if(!u){setStat('Redirigiendo a Google…','warn');return;}
          const ctxNow=obtenerContexto();
          const res=await publicarProyectoNube({
            obraActual:ctxNow.obraActual,
            items:ctxNow.items,
            onEstado:m=>setStat(m)
          });
          await onSincronizado(res.nube);
          await cargarRemoto();
          setStat(res.creado?'Proyecto publicado en la nube (rev '+res.nube.rev+'). Ya puedes invitar cuentas.':'Cambios subidos · rev '+res.nube.rev+'.','ok');
          aviso?.('Proyecto sincronizado en nube · rev '+res.nube.rev);
        }catch(e){
          setStat(e?.message||String(e),e?.code==='CONFLICTO_REV'?'warn':'err');
          if(e?.code==='CONFLICTO_REV')await cargarRemoto();
        }finally{bSubir.disabled=false;}
      },'primary');
    }
    if(nube?.id){
      const bBajar=btn(rowSync,'Traer última versión',async()=>{
        if(!navigator?.onLine){setStat('Sin conexión a internet.','warn');return;}
        bBajar.disabled=true;setStat('Descargando última revisión…');
        try{
          const u=await entrarConGoogle();
          if(!u){setStat('Redirigiendo a Google…','warn');return;}
          const res=await abrirProyectoCompartidoNube(nube.id,{localId:obraActual.id,onEstado:m=>setStat(m)});
          await onTraerRemoto(res);
          await cargarRemoto();
          setStat('Actualizado desde nube · rev '+res.nube.rev+' ('+res.items.length+' piezas).','ok');
          aviso?.('Proyecto actualizado · rev '+res.nube.rev);
        }catch(e){setStat('Error al traer: '+(e?.message||e),'err');}
        finally{bBajar.disabled=false;}
      });
    }

    if(!nube?.id)return;
    const esDueno=(metaRemota?.rol||nube?.rol)==='owner';

    // Sección Colaboradores humanos
    el(body,'small','COLABORADORES (CUENTAS GOOGLE)','bv-lbl');
    if(esDueno){
      const rInv=el(body,'div','','row bv-krow');
      const mailInp=el(rInv,'input');mailInp.type='email';mailInp.placeholder='correo@gmail.com';
      const bAdd=btn(rInv,'Invitar',async()=>{
        bAdd.disabled=true;setStat('Agregando colaborador…');
        try{
          const r=await gestionarMiembroProyectoNube({cloudId:nube.id,correo:mailInp.value,rol:rolInv,accion:'agregar'});
          await onSincronizado({...nube,rev:r.rev});
          mailInp.value='';
          await cargarRemoto();
          setStat('Colaborador agregado ('+rolInv+'). Dile que abra PYRORIG → Nube compartida.','ok');
        }catch(e){setStat('Error: '+(e?.message||e),'err');}
        finally{bAdd.disabled=false;}
      },'primary');
      const rRol=el(body,'div','','bv-chips');
      for(const [rid,rlbl] of [['editor','Editor (puede guardar)'],['lector','Lector (solo ver)']]){
        const br=btn(rRol,rlbl,()=>{rolInv=rid;pintar();},'bv-chip');
        br.setAttribute('aria-pressed',String(rolInv===rid));
      }
    }

    const miem=metaRemota?.miembros||{};
    const mails=Object.keys(miem);
    if(!mails.length){
      el(body,'small','Aún no hay cuentas invitadas en este proyecto.');
    }else{
      for(const m of mails){
        const rowM=el(body,'div','','row acct-box');
        const info=el(rowM,'div','');
        el(info,'strong',m);
        el(info,'small','Rol: '+(miem[m]?.rol||'editor'));
        if(esDueno){
          btn(rowM,'Quitar',()=>armar('m_'+m,async()=>{
            try{
              const r=await gestionarMiembroProyectoNube({cloudId:nube.id,correo:m,accion:'revocar'});
              await onSincronizado({...nube,rev:r.rev});
              await cargarRemoto();
              setStat('Acceso revocado para '+m+'.','warn');
            }catch(e){setStat('Error: '+(e?.message||e),'err');}
          }),'acct-danger');
        }
      }
    }

    // Sección Agentes IA del proyecto
    el(body,'small','AGENTES IA AUTORIZADOS EN ESTE PROYECTO','bv-lbl');
    if(esDueno){
      const rAg=el(body,'div','','row bv-krow');
      const agInp=el(rAg,'input');agInp.placeholder='Nombre agente (Ini, Dot, Astra)';
      const bAg=btn(rAg,'Autorizar',async()=>{
        bAg.disabled=true;setStat('Registrando agente en el proyecto…');
        try{
          const r=await gestionarAgenteProyectoNube({cloudId:nube.id,nombre:agInp.value,scopes:[...agScopes],accion:'agregar'});
          await onSincronizado({...nube,rev:r.rev});
          agInp.value='';
          credencialNueva=r.secret?{endpoint:r.endpoint||'https://www.geokatu.com/pyrorig-api/agente',proyectoId:nube.id,agenteId:r.agenteId,secret:r.secret,nombre:r.nombre,scopes:r.scopes}:null;
          await cargarRemoto();
          setStat('Agente autorizado. Copia el secreto ahora: solo se muestra una vez.','ok');
        }catch(e){setStat('Error: '+(e?.message||e),'err');}
        finally{bAg.disabled=false;}
      });
      const rSc=el(body,'div','','bv-chips');
      for(const [sid,slbl] of [['guion','Guion'],['piezas','Piezas'],['personajes','Personajes'],['escenas','Escenas']]){
        const bs=btn(rSc,slbl,()=>{if(agScopes.has(sid))agScopes.delete(sid);else agScopes.add(sid);pintar();},'bv-chip');
        bs.setAttribute('aria-pressed',String(agScopes.has(sid)));
      }
    }
    if(credencialNueva){
      const cBox=el(body,'div','','acct-box');
      el(cBox,'strong','Credencial de un solo uso · '+credencialNueva.nombre);
      const bloque=JSON.stringify(credencialNueva,null,2);
      const pre=el(cBox,'small',bloque);pre.style.whiteSpace='pre-wrap';pre.style.wordBreak='break-all';
      const rCp=el(cBox,'div','','row bv-act');
      btn(rCp,'Copiar bloque para agente',()=>{
        navigator.clipboard?.writeText(bloque).then(()=>setStat('Credencial copiada al portapapeles.','ok')).catch(()=>setStat('Copia manualmente el texto mostrado.','warn'));
      },'primary');
      btn(rCp,'Ocultar',()=>{credencialNueva=null;pintar();});
    }
    const resAct=Object.entries(metaRemota?.reservas||{}).filter(([,v])=>v&&Number(v.expiraEn)>Date.now());
    if(resAct.length){
      el(body,'small','RESERVAS ACTIVAS DE AGENTES ('+resAct.length+')','bv-lbl');
      for(const [rk,rv] of resAct){
        const rBox=el(body,'div','','acct-box');
        el(rBox,'strong',rk+' · '+(rv.nombre||rv.agenteId));
        el(rBox,'small','Expira en '+Math.max(1,Math.ceil((Number(rv.expiraEn)-Date.now())/60000))+' min');
      }
    }
    const ags=metaRemota?.agentes||{};
    const agIds=Object.keys(ags);
    if(!agIds.length){
      el(body,'small','Sin agentes vinculados aún.');
    }else{
      for(const aid of agIds){
        const ag=ags[aid]||{};
        const rowA=el(body,'div','','row acct-box');
        const info=el(rowA,'div','');
        el(info,'strong',(ag.nombre||aid)+' ('+aid+')');
        el(info,'small','Permisos: '+((ag.scopes||[]).join(', ')||'ninguno'));
        if(esDueno){
          btn(rowA,'Revocar',()=>armar('a_'+aid,async()=>{
            try{
              const r=await gestionarAgenteProyectoNube({cloudId:nube.id,agenteId:aid,accion:'revocar'});
              await onSincronizado({...nube,rev:r.rev});
              await cargarRemoto();
              setStat('Agente revocado.','warn');
            }catch(e){setStat('Error: '+(e?.message||e),'err');}
          }),'acct-danger');
        }
      }
    }
    if(esDueno){
      el(body,'small','BORRADO EN NUBE (SOLO PROPIETARIO)','bv-lbl');
      const dBox=el(body,'div','','acct-box');
      el(dBox,'small','Elimina únicamente esta obra de la nube PYRORIG (piezas propias, voces y accesos). Conserva tu copia local y no toca otros módulos.');
      const bDel=btn(dBox,'Revisar borrado en nube…',async()=>{
        bDel.disabled=true;setStat('Inspeccionando impacto del borrado…');
        try{
          const plan=await inspeccionarBorradoProyectoNube(nube.id);
          dBox.replaceChildren();
          el(dBox,'strong','Confirmar borrado · '+plan.nombre);
          el(dBox,'small','ID exacto: '+plan.cloudId+' · rev '+plan.rev);
          el(dBox,'small','Impacto: '+plan.rutasEliminar.length+' archivo(s) propios ('+plan.totalPiezas+' piezas, '+plan.totalVoces+' voces), '+plan.totalEscenas+' escenas, '+plan.colaboradores.length+' colaboradores y '+plan.agentes.length+' agentes.');
          if(plan.protegidasCompartidas.length)el(dBox,'small','Protegidos (usados en otra obra): '+plan.protegidasCompartidas.length);
          const rowC=el(dBox,'div','','row bv-act');
          const bOk=btn(rowC,'Confirmar borrado definitivo',async()=>{
            bOk.disabled=true;
            try{
              const rec=await eliminarProyectoNube(plan.cloudId,{onEstado:m=>setStat(m)});
              window.dispatchEvent(new CustomEvent('pyrorig:nube-eliminada',{detail:{cloudId:plan.cloudId}}));
              metaRemota=null;
              setStat('Recibo: "'+rec.nombre+'" ('+rec.cloudId+') eliminado · '+rec.archivosEliminados+' archivo(s) borrados · '+(rec.verificadoAusente?'verificado ausente tras re-listar.':'pendiente re-listar.'),'ok');
              aviso?.('Proyecto eliminado de nube · '+rec.cloudId);
              pintar();
            }catch(e){setStat(e?.message||String(e),'err');bOk.disabled=false;}
          },'acct-danger');
          btn(rowC,'Cancelar',()=>pintar());
          setStat('Revisa el impacto antes de confirmar.','warn');
        }catch(e){setStat('Error: '+(e?.message||e),'err');bDel.disabled=false;}
      },'acct-danger');
    }
  }

  async function cargarRemoto(){
    const {obraActual}=obtenerContexto();
    if(!obraActual?.nube?.id||!navigator?.onLine){pintar();return;}
    try{
      metaRemota=await obtenerMetaProyectoNube(obraActual.nube.id);
    }catch(e){
      setStat('No se pudo consultar estado remoto: '+(e?.message||e),'warn');
    }
    pintar();
  }

  d.onclose=()=>{cerrado=true;credencialNueva=null;clearTimeout(revTimer);d.replaceChildren();d.onclose=null;};
  pintar();
  d.showModal();
  cargarRemoto();
}

export function abrirExploradorCompartidos(d,{onAbrirProyecto,aviso}={}){
  if(!d)return;
  let cerrado=false;
  d.replaceChildren();
  const el=(p,t,txt,cls)=>{const n=document.createElement(t);if(txt)n.textContent=txt;if(cls)n.className=cls;p.append(n);return n;};
  const btn=(p,txt,fn,cls)=>{const b=el(p,'button',txt,cls);b.type='button';b.onclick=fn;return b;};

  const cab=el(d,'div','','row');
  const tw=el(cab,'div','');
  el(tw,'h2','Proyectos en la Nube');
  el(tw,'small','Propios y compartidos con tu cuenta Google','bv-sub');
  btn(cab,'Cerrar',()=>d.close());

  const stat=el(d,'output','','bv-stat');
  const lista=el(d,'div','','bv-body');
  const setStat=(m,tipo='')=>{stat.textContent=m;stat.dataset.tipo=tipo;};

  const conTiempo=(p,ms,msg)=>Promise.race([p,new Promise((_,no)=>setTimeout(()=>no(Error(msg)),ms))]);
  async function cargar(forzarLogin=false){
    lista.replaceChildren();
    if(!navigator?.onLine){
      setStat('Sin conexión a internet (Modo local activo).','warn');
      btn(lista,'Volver a modo local',()=>d.close());
      return;
    }
    setStat(forzarLogin?'Iniciando sesión con Google…':'Comprobando sesión Google…');
    try{
      let u=await conTiempo(usuarioActualNube().catch(()=>null),5000,'Tiempo de espera agotado al comprobar sesión.');
      if(!u&&forzarLogin){
        u=await conTiempo(entrarConGoogle(),8000,'La ventana de Google no respondió. Permite ventanas emergentes o continúa en modo local.');
        if(!u){setStat('Redirigiendo a Google…','warn');return;}
      }
      if(!u){
        setStat('Modo local activo · Inicia sesión con Google para ver o borrar proyectos en la nube.','warn');
        const rowLog=el(lista,'div','','row bv-act');
        btn(rowLog,'Iniciar sesión con Google',()=>cargar(true),'primary');
        btn(rowLog,'Seguir en modo local',()=>d.close());
        return;
      }
      setStat('Listando proyectos de '+(u.email||'tu cuenta')+'…');
      const res=await conTiempo(listarProyectosCompartidosNube(),8000,'No se pudo consultar la nube (tiempo agotado).');
      if(cerrado)return;
      if(!res.proyectos.length){
        setStat('No tienes proyectos en la nube aún ('+res.email+'). Abre una obra y toca Compartir → Subir.','warn');
        return;
      }
      setStat(res.proyectos.length+' proyecto(s) disponibles para '+res.email+'.','ok');
      for(const p of res.proyectos){
        const card=el(lista,'div','','acct-box');
        el(card,'strong',p.nombre);
        el(card,'small','Rol: '+p.rol+' · rev '+p.rev+' · '+p.totalPiezas+' piezas · '+p.totalEscenas+' escenas'+(p.ownerEmail?' · Dueño: '+p.ownerEmail:''));
        const rowAcc=el(card,'div','','row bv-act');
        const b=btn(rowAcc,'Abrir en este dispositivo',async()=>{
          b.disabled=true;
          try{
            const pack=await abrirProyectoCompartidoNube(p.id,{onEstado:m=>setStat(m)});
            await onAbrirProyecto(pack);
            aviso?.('Proyecto compartido abierto · rev '+pack.nube.rev);
            d.close();
          }catch(e){setStat('Error abriendo: '+(e?.message||e),'err');}
          finally{b.disabled=false;}
        },'primary');
        if(p.rol==='owner'){
          const bDel=btn(rowAcc,'Borrar de nube…',async()=>{
            bDel.disabled=true;setStat('Analizando impacto de '+p.id+'…');
            try{
              const plan=await inspeccionarBorradoProyectoNube(p.id);
              const prevBox=el(card,'div','','acct-box');
              el(prevBox,'strong','Vista previa de borrado · '+plan.cloudId);
              el(prevBox,'small','Eliminará: '+plan.rutasEliminar.length+' archivo(s) en Storage ('+plan.totalPiezas+' piezas, '+plan.totalVoces+' voces), '+plan.colaboradores.length+' colaboradores y '+plan.agentes.length+' agentes. No toca otros módulos ni obras.');
              if(plan.protegidasCompartidas.length)el(prevBox,'small','Se conservarán '+plan.protegidasCompartidas.length+' archivo(s) compartidos con otra obra.');
              const rConf=el(prevBox,'div','','row bv-act');
              const bConf=btn(rConf,'Confirmar borrado definitivo',async()=>{
                bConf.disabled=true;
                try{
                  const rec=await eliminarProyectoNube(plan.cloudId,{onEstado:m=>setStat(m)});
                  window.dispatchEvent(new CustomEvent('pyrorig:nube-eliminada',{detail:{cloudId:plan.cloudId}}));
                  const msgRec='Recibo: "'+rec.nombre+'" ('+rec.cloudId+') eliminado · '+rec.archivosEliminados+' archivo(s) borrados · '+(rec.verificadoAusente?'verificado ausente tras re-listar ('+rec.restantes+' restantes).':'revisa la lista.');
                  aviso?.(msgRec);
                  await cargar();
                  setStat(msgRec,'ok');
                }catch(e){setStat(e?.message||String(e),'err');bConf.disabled=false;}
              },'acct-danger');
              btn(rConf,'Cancelar',()=>{prevBox.remove();bDel.disabled=false;setStat('Borrado cancelado.');});
              setStat('Confirma el borrado definitivo de '+plan.nombre+' ('+plan.cloudId+').','warn');
            }catch(e){setStat('No se pudo inspeccionar: '+(e?.message||e),'err');bDel.disabled=false;}
          },'acct-danger');
        }
      }
    }catch(e){
      setStat('Error nube compartida: '+(e?.message||e),'err');
    }
  }

  d.onclose=()=>{cerrado=true;d.replaceChildren();d.onclose=null;};
  d.showModal();
  cargar();
}
