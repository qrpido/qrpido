import {abrirDespiece} from "./despiece.mjs";
import {INTENCIONES,aplicarIntencionMontaje} from '../factory/intenciones.mjs';
import {cadena,resolverIK,fijarIK,sugerirExtremo,espejarFlexionTramo,analizarTrayectoriaExtremo} from '../factory/anatomia.mjs';
import {poseEn,retimarGrupo,TIPOS_MARCA,GESTOS_MANO} from '../factory/articulado.mjs';
import {interpretar} from '../render/actuacion.mjs';
import {inicial} from '../factory/actuacion.mjs';
import {componer} from '../render/rostro.mjs';
import {guardarMovimiento,aplicarMovimiento,crearMontaje,validarMontaje,giroEn} from '../factory/articulado.mjs';
import {pintarMontaje} from '../render/articulado.mjs';
import {inspeccionarMontaje} from '../factory/integridad.mjs';
import {crearOrganico,ritmoMontaje} from '../factory/organico.mjs';
import {ETIQUETAS_CURVA,capturarPoseCuadro,aplicarPoseCuadro,espejarActuacionCompleta} from '../factory/curvas.mjs';

const LABEL_FLEX = { 0: 'Auto', 1: 'Hacia delante', '-1': 'Hacia atrás' };
const COLOR_MARCA = { impulso: '#f97316', contacto: '#34d399', asentado: '#38bdf8', saludo: '#c084fc', nota: '#fbbf24' };

export function abrirMontaje(v,rig,fotos,hecho,elenco=[],hocico=false,adn=null,guardarPieza=null){
  const m=structuredClone(v.montaje??crearMontaje(rig?.receta??rig??'humano'));
  const panel=document.createElement('dialog');
  panel.id='montaje2d';
  panel.setAttribute('aria-label','Articulación por piezas');
  const crear=(padre,t,texto='')=>{
    const el=document.createElement(t);el.textContent=texto;padre.append(el);return el;
  };
  function accion(p,t,fn){
    const b=crear(p,'button',t);b.type='button';b.onclick=fn;return b;
  }
  const fila=()=>crear(panel,'div');
  const top=fila();crear(top,'strong','2D articulado');
  const svgHist=d=>'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+d+'</svg>';
  const bUndo=accion(top,'',()=>{if(!pilaDeshacer.length)return;pilaRehacer.push(snapEstado());restaurarEstado(pilaDeshacer.pop());actualizar();aviso.textContent='Cambio deshecho.';});
  bUndo.className='hist-btn';bUndo.title='Deshacer';bUndo.setAttribute('aria-label','Deshacer');
  bUndo.innerHTML=svgHist('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>');
  const bRedo=accion(top,'',()=>{if(!pilaRehacer.length)return;pilaDeshacer.push(snapEstado());restaurarEstado(pilaRehacer.pop());actualizar();aviso.textContent='Cambio rehecho.';});
  bRedo.className='hist-btn';bRedo.title='Rehacer';bRedo.setAttribute('aria-label','Rehacer');
  bRedo.innerHTML=svgHist('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>');
  accion(top,'Revisar',()=>{
    const informe=inspeccionarMontaje(m,imagenes,v.w,v.h);
    const hall=[...informe.problemas];
    if(!m.huesos.some(b=>b.claves.some(k=>k.a!==b.claves[0].a)))hall.push('Sin variación de claves. Movimiento manual no verificable.');
    for(const b of m.huesos){
      if(!/^brazo_\d+_muneca$/i.test(b.id)||!cadena(m,b.id))continue;
      const tr=analizarTrayectoriaExtremo(m,v.w,v.h,b.id,{umbralPx:25});
      const pk=tr.picos.find(p=>p.superaUmbral);
      if(pk)hall.push('Pico '+nombre(b)+': '+pk.deltaRelativoPx+' px/c en c'+pk.cuadro);
    }
    for(const [extId,sent] of Object.entries(m.flexiones||{})){
      if(!sent||!cadena(m,extId))continue;
      const trio=cadena(m,extId);
      for(let f=0;f<m.frames;f++){
        const p=poseEn(m,v.w,v.h,f/24);
        const pA=p.get(trio[0].id),pB=p.get(trio[1].id),pC=p.get(trio[2].id);
        const s=Math.sin(Math.atan2(pC.y-pB.y,pC.x-pB.x)-Math.atan2(pB.y-pA.y,pB.x-pA.x));
        if(Math.abs(s)>=0.08&&sent*s<0){hall.push('Rama invertida en '+extId.replaceAll('_',' ')+' (c'+f+')');break;}
      }
    }
    aviso.textContent=hall.length?('Supervisor 2D: '+hall.join(' · ')):'Pistas revisadas · '+informe.visibles.length+' piezas visibles. Comprueba el resultado en Escenarios.';
  });
  accion(top,'Cancelar',()=>panel.close());
  const lienzo=crear(panel,'canvas'),ctx=lienzo.getContext('2d');
  const escala=Math.min(1024/v.w,900/v.h);
  lienzo.width=Math.max(1,Math.round(v.w*escala));lienzo.height=Math.max(1,Math.round(v.h*escala));
  const indice=new Map(fotos.map(p=>[p.clave||p.sha,p])),imagenes=new Map();
  let hueso=m.huesos[0],frame=0,modo='Montar',raf=0,arrastre=null;
  let sentido=m.flexiones?.[hueso.id]??0,anterior=null,previaFlex=null;
  let cebolla=false,verArco=false,respaldoRetime=null;
  const pilaDeshacer=[],pilaRehacer=[];
  const snapEstado=()=>({organico:structuredClone(m.organico),relojFijo:m.relojFijo,contrapeso:m.contrapeso,frames:m.frames,huesos:structuredClone(m.huesos),flexiones:m.flexiones?structuredClone(m.flexiones):undefined,marcas:m.marcas?structuredClone(m.marcas):undefined});
  const restaurarEstado=st=>{
    for(const campo of ['organico','relojFijo','contrapeso']){
      if(st[campo]===undefined)delete m[campo];else m[campo]=structuredClone(st[campo]);
    }
    m.frames=st.frames;m.huesos=structuredClone(st.huesos);
    if(st.flexiones)m.flexiones=structuredClone(st.flexiones);else delete m.flexiones;
    if(st.marcas)m.marcas=structuredClone(st.marcas);else delete m.marcas;
    hueso=m.huesos.find(b=>b.id===hueso.id)||m.huesos[0];
    sentido=m.flexiones?.[hueso.id]??0;frame=Math.min(m.frames-1,frame);
  };
  function guardarHistorial(){pilaDeshacer.push(snapEstado());if(pilaDeshacer.length>30)pilaDeshacer.shift();pilaRehacer.length=0;}
  const barra=fila();
  for(const nombre of ['Montar','Animar','IK','Vida','Clips','Ver'])accion(barra,nombre,()=>cambiar(nombre));
  const aviso=crear(panel,'small');aviso.role='status';
  const lista=crear(panel,'section'),prop=crear(panel,'section');
  const pie=fila();
  accion(pie,'Desactivar',()=>{if(v.montaje)v.montaje.activo=false;panel.close();hecho()});
  const aplicar=accion(pie,'Aplicar',()=>{
    try{
      previaFlex=null;
      m.activo=m.huesos.some(b=>b.pieza);m.borrador=!m.activo;validarMontaje(m,indice);
      if(m.huesos.some(b=>b.pieza&&!imagenes.has(b.pieza)))throw Error('Espera a que carguen las piezas.');
      v.montaje=m;panel.close();hecho();
    }catch(e){aviso.textContent=e.message}
  });
  aplicar.className='primary';
  const nombre=b=>b.id.replaceAll('_',' ').replace('muneca','muñeca');
  let estadoClip;
  function elegir(t,opciones,fn){
    lista.hidden=false;lista.replaceChildren();
    accion(lista,'‹ '+t,()=>lista.hidden=true);
    for(const [k,n] of opciones)accion(lista,n,()=>{lista.hidden=true;fn(k);actualizar();if(estadoClip){aviso.textContent=estadoClip;estadoClip=null}});
    lista.scrollTop=0;
  }
  async function cargar(id){
    if(!id||imagenes.has(id))return;
    let url;
    try{
      const p=indice.get(id),img=new Image();
      url=URL.createObjectURL(p.original);img.src=url;await img.decode();
      imagenes.set(id,{img,p,piv:p.rig?.pivote});pintar();
    }catch{aviso.textContent='No se pudo cargar una pieza. Revisa la biblioteca.'}
    finally{if(url)URL.revokeObjectURL(url)}
  }
  function dibujarFlechaBisagra(pose,extId,sentVal,radio){
    const trio=cadena(m,extId);
    if(!trio)return;
    const pA=pose.get(trio[0].id),pB=pose.get(trio[1].id),pC=pose.get(trio[2].id);
    if(!pA||!pB||!pC)return;
    const a1=Math.atan2(pB.y-pA.y,pB.x-pA.x),a2=Math.atan2(pC.y-pB.y,pC.x-pB.x);
    const sActual=Math.sin(a2-a1)>=0?1:-1;
    const s=sentVal||sActual;
    const nx=-Math.sin(a1)*s,ny=Math.cos(a1)*s;
    const len=radio*3.2;
    const x2=pB.x+nx*len,y2=pB.y+ny*len;
    ctx.save();
    ctx.strokeStyle=sentVal?'#fbbf24':'#94a3b8';
    ctx.lineWidth=Math.max(2,radio*.45);
    ctx.beginPath();ctx.moveTo(pB.x,pB.y);ctx.lineTo(x2,y2);ctx.stroke();
    const ah=Math.atan2(ny,nx);
    ctx.beginPath();
    ctx.moveTo(x2,y2);
    ctx.lineTo(x2-Math.cos(ah-0.55)*radio*1.2,y2-Math.sin(ah-0.55)*radio*1.2);
    ctx.moveTo(x2,y2);
    ctx.lineTo(x2-Math.cos(ah+0.55)*radio*1.2,y2-Math.sin(ah+0.55)*radio*1.2);
    ctx.stroke();
    ctx.restore();
  }
  function pintar(){
    ctx.setTransform(lienzo.width/v.w,0,0,lienzo.height/v.h,0,0);
    ctx.clearRect(0,0,v.w,v.h);
    const montar=modo==='Montar';
    const fuente=previaFlex?.montajePreview||m;
    const guia=!fuente.huesos.some(b=>b.pieza);
    if((guia||montar)&&imagenes.has(v.pieza)){
      ctx.globalAlpha=guia?.48:.22;ctx.drawImage(imagenes.get(v.pieza).img,0,0,v.w,v.h);ctx.globalAlpha=1;
    }
    const base=montar?{...fuente,huesos:fuente.huesos.map(b=>({...b,claves:[]}))}:fuente;
    if(base.huesos.some(b=>b.pieza&&!imagenes.has(b.pieza)))return;
    const crudo=montar||modo==='IK';
    const r=v.rostro,t=frame/(24*(crudo?1:ritmoMontaje(fuente,adn)));
    const cara=r&&interpretar(r.actuacion||inicial(),r.capas,t,null);
    // Piel de cebolla (cuadro anterior en edición Animar / IK)
    if(cebolla&&(modo==='Animar'||modo==='IK')){
      const fAnt=(Math.floor(frame)-1+fuente.frames)%fuente.frames;
      ctx.save();ctx.globalAlpha=0.26;
      pintarMontaje(ctx,fuente,v.w,v.h,fAnt/24,imagenes,null,{crudo:true});
      ctx.restore();
    }
    let metricas=null;
    const pose=pintarMontaje(ctx,base,v.w,v.h,t,imagenes,cara?dest=>
      componer(dest,v,r,imagenes,cara.boca,cara.ojos,hocico,cara.cejas,false,cara.pose||null,fuente.mandibula,{coarticulacion:cara.coarticulacion}):null,{adn,crudo,onMetricas:x=>{metricas=x;}});
    if(modo==='Ver'&&!guia)return;
    const radio=v.w/67;
    if(modo==='Vida'&&metricas){
      const cg=metricas.centroGravedad;
      if(cg){
        ctx.fillStyle='#fbbf24';ctx.beginPath();ctx.arc(cg.x,cg.y,radio*1.2,0,7);ctx.fill();
      }
      for(const ap of (metricas.apoyos||[])){
        ctx.strokeStyle='#34d399';ctx.lineWidth=radio*.55;
        ctx.beginPath();ctx.arc(ap.ancla.x,ap.ancla.y,radio*2,0,7);ctx.stroke();
      }
    }
    // Arco de trayectoria del extremo con picos > 25 px/cuadro en rojo (FA-03)
    if(verArco&&(modo==='Animar'||modo==='IK')&&cadena(fuente,hueso.id)){
      const tr=analizarTrayectoriaExtremo(fuente,v.w,v.h,hueso.id);
      if(tr.puntos.length>1){
        ctx.save();
        ctx.strokeStyle='rgba(56,189,248,0.68)';ctx.lineWidth=Math.max(1.5,radio*.38);
        ctx.beginPath();
        tr.puntos.forEach((pt,i)=>{if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);});
        ctx.stroke();
        for(const pt of tr.puntos){
          if(!pt.pico)continue;
          ctx.fillStyle='#f87171';ctx.beginPath();ctx.arc(pt.x,pt.y,radio*.85,0,7);ctx.fill();
        }
        ctx.restore();
      }
    }
    for(const [id,p] of pose){
      const a=pose.get(p.base.padre);
      if(a&&(guia||montar||modo==='IK')){
        ctx.strokeStyle='#93d8ff99';ctx.lineWidth=radio*.45;
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(p.x,p.y);ctx.stroke();
      }
      if(guia||montar||id===hueso.id||(modo==='IK'&&cadena(fuente,id))){
        ctx.fillStyle=id===hueso.id?'#ffbf55':'#68e1ff';
        ctx.beginPath();ctx.arc(p.x,p.y,radio*(id===hueso.id?1.6:1),0,7);ctx.fill();
      }
    }
    if((modo==='IK'||montar)&&cadena(fuente,hueso.id)){
      dibujarFlechaBisagra(pose,hueso.id,fuente.flexiones?.[hueso.id]??sentido,radio);
    }
  }
  function numero(t,valor,min,max,paso,fn){
    const l=crear(prop,'label',t),i=crear(l,'input');
    Object.assign(i,{type:'number',min,max,step:paso,value:valor});
    i.onchange=()=>{if(i.value!==''&&i.checkValidity())fn(i.valueAsNumber);actualizar()};
  }
  function curvaEnCuadro(){
    return [...hueso.claves].reverse().find(k=>k.f<=frame)?.curva??'suave';
  }
  function clave(a,curvaNueva){
    const heredada=curvaEnCuadro();
    guardarHistorial();
    const prevK=hueso.claves.find(k=>k.f===frame);
    hueso.claves=hueso.claves.filter(k=>k.f!==frame);
    if(a!==null){
      const nk={f:frame,a};
      const cVal=curvaNueva!==undefined?curvaNueva:prevK?.curva??heredada;
      if(cVal&&cVal!=='suave')nk.curva=cVal;
      hueso.claves.push(nk);
    }
    hueso.claves.sort((a,b)=>a.f-b.f);
  }
  function seleccionarHueso(b){
    hueso=b;
    sentido=m.flexiones?.[b.id]??0;
    previaFlex=null;
  }
  function actualizar(){
    bUndo.disabled=!pilaDeshacer.length;bRedo.disabled=!pilaRehacer.length;
    aplicar.textContent=m.huesos.some(b=>b.pieza)?'Aplicar':'Aplicar borrador';
    prop.replaceChildren();pintar();
    for(const b of barra.children)b.setAttribute('aria-pressed',String(b.textContent===modo));
    if(modo==='Ver'){aviso.textContent='Ciclo de '+(m.frames/(24*ritmoMontaje(m,adn))).toFixed(2)+' s · 24 fps';return}
    if(modo==='IK'){
      sentido=m.flexiones?.[hueso.id]??sentido;
      const trInfo=verArco&&cadena(m,hueso.id)?analizarTrayectoriaExtremo(m,v.w,v.h,hueso.id):null;
      const ptCur=trInfo?.puntos?.[Math.floor(frame)];
      aviso.textContent=previaFlex
        ?(previaFlex.incompatibles.length
          ?('Incompatibilidad de límites en cuadro '+previaFlex.incompatibles[0].cuadro+' (error '+previaFlex.incompatibles[0].error+' px): '+previaFlex.incompatibles[0].motivo+'. Guardado bloqueado.')
          :('Vista previa espejo ('+previaFlex.cuadrosModificados.length+' cuadro(s), error máx '+previaFlex.maxErrorPx+' px).'))
        :(ptCur?('Rel hombro ('+Math.round(ptCur.relX)+', '+Math.round(ptCur.relY)+' px) · Δ '+ptCur.deltaRelativoPx.toFixed(1)+' px/c · picos: '+trInfo.picos.length)
          :'Arrastra una muñeca o tobillo. La flecha amarilla indica la flexión guardada.');
      numero('Cuadro',frame,0,m.frames-1,1,x=>frame=x);
      accion(prop,nombre(hueso)+' ▾',()=>elegir('Extremos',m.huesos.filter(b=>cadena(m,b.id)).map(b=>[b,nombre(b)]),seleccionarHueso));
      accion(prop,'Flexión · '+(LABEL_FLEX[sentido]||'Auto'),()=>{
        sentido=sentido===0?1:sentido===1?-1:0;
        m.flexiones={...(m.flexiones||{}),[hueso.id]:sentido};
        previaFlex=null;actualizar();
      });
      accion(prop,'Espejar flexión ▾',()=>{
        let objetivoSent=sentido?-sentido:0;
        if(!objetivoSent){
          const trC=cadena(m,hueso.id),pRef=poseEn(m,v.w,v.h,frame/24);
          const pA=pRef.get(trC[0].id),pB=pRef.get(trC[1].id),pC=pRef.get(trC[2].id);
          objetivoSent=Math.sin(Math.atan2(pC.y-pB.y,pC.x-pB.x)-Math.atan2(pB.y-pA.y,pB.x-pA.x))>=0?-1:1;
        }
        elegir('Espejar flexión ('+LABEL_FLEX[objetivoSent]+')',[
          ['prev_cuadro','Previsualizar solo cuadro '+frame],
          ['prev_tramo','Previsualizar tramo (±6 cuadros)'],
          ['prev_clip','Previsualizar todo el clip'],
          ['ap_cuadro','Aplicar solo cuadro '+frame],
          ['ap_tramo','Aplicar tramo (±6 cuadros)'],
          ['ap_clip','Aplicar a todo el clip']
        ],op=>{
          const [acc,alc]=op.split('_');
          const ini=Math.max(0,frame-6),fin=Math.min(m.frames-1,frame+6);
          if(acc==='prev'){
            previaFlex={
              sentido:objetivoSent,alcance:alc,inicio:ini,fin,
              ...espejarFlexionTramo(m,v.w,v.h,hueso.id,{sentido:objetivoSent,alcance:alc,cuadro:frame,inicio:ini,fin,soloPrevia:true})
            };
          }else{
            const res=espejarFlexionTramo(m,v.w,v.h,hueso.id,{sentido:objetivoSent,alcance:alc,cuadro:frame,inicio:ini,fin,soloPrevia:false});
            previaFlex=null;
            if(!res.ok){
              estadoClip='Incompatibilidad en cuadro '+res.incompatibles[0].cuadro+' ('+res.incompatibles[0].motivo+', error '+res.incompatibles[0].error+' px). No se guardó.';
            }else{
              anterior={claves:res.respaldo,flexiones:res.respaldoFlex};
              sentido=res.sentidoAplicado;
              estadoClip='Espejo aplicado ('+res.cuadrosModificados.length+' cuadro(s), error '+res.maxErrorPx+' px).';
            }
          }
        });
      });
      if(previaFlex){
        if(previaFlex.ok){
          const bOk=accion(prop,'Confirmar espejo',()=>{
            const res=espejarFlexionTramo(m,v.w,v.h,hueso.id,{sentido:previaFlex.sentido,alcance:previaFlex.alcance,cuadro:frame,inicio:previaFlex.inicio,fin:previaFlex.fin,soloPrevia:false});
            previaFlex=null;
            if(!res.ok){actualizar();aviso.textContent='Incompatibilidad detectada. No se guardó.';return;}
            anterior={claves:res.respaldo,flexiones:res.respaldoFlex};
            sentido=res.sentidoAplicado;
            actualizar();
            aviso.textContent='Espejo guardado ('+res.cuadrosModificados.length+' cuadro(s)).';
          });
          bOk.className='primary';
        }
        accion(prop,'Descartar previa',()=>{previaFlex=null;actualizar();});
      }
      const bCeb=accion(prop,'Cebolla',()=>{cebolla=!cebolla;actualizar()});bCeb.setAttribute('aria-pressed',String(cebolla));
      const bArc=accion(prop,'Arco',()=>{verArco=!verArco;actualizar()});bArc.setAttribute('aria-pressed',String(verArco));
      if(anterior)accion(prop,'Deshacer IK',()=>{
        const listaCl=Array.isArray(anterior)?anterior:(anterior.claves||[]);
        for(const [id,claves] of listaCl)m.huesos.find(b=>b.id===id).claves=claves;
        if(!Array.isArray(anterior)){
          if(anterior.flexiones)m.flexiones=structuredClone(anterior.flexiones);
          else delete m.flexiones;
        }
        sentido=m.flexiones?.[hueso.id]??0;
        anterior=null;actualizar();
      });
      return;
    }
    if(modo==='Vida'){
      const org=m.organico??(m.organico=crearOrganico({activo:false}));
      aviso.textContent='Interruptores independientes para comparar biomecánica, apoyos IK y física secundaria (24 fps).';
      accion(prop,(m.relojFijo?'Tiempo fijo':'Ritmo ADN')+' · '+(m.frames/(24*ritmoMontaje(m,adn))).toFixed(2)+' s',()=>{
        guardarHistorial();m.relojFijo=!m.relojFijo;actualizar();
      });
      if(org.activo&&org.usarBiomecanica!==false){
        const l=crear(prop,'label'),texto=crear(l,'span'),r=crear(l,'input');
        Object.assign(r,{type:'range',min:0,max:100,step:1,value:m.contrapeso??0});
        r.setAttribute('aria-label','Contrapeso %');
        r.style.width='100%';r.style.accentColor='#479bff';
        let gesto=false;
        const mostrar=()=>texto.textContent='Contrapeso '+r.value+' %';
        mostrar();
        r.oninput=()=>{if(!gesto)guardarHistorial();gesto=true;m.contrapeso=Number(r.value);mostrar();pintar()};
        r.onchange=()=>{gesto=false};
      }
      const bAct=accion(prop,org.activo?'Orgánico · Activo':'Orgánico · Apagado',()=>{org.activo=!org.activo;actualizar()});
      bAct.setAttribute('aria-pressed',String(org.activo));
      const bBio=accion(prop,org.usarBiomecanica!==false?'Biomecánica · Sí':'Biomecánica · No',()=>{org.usarBiomecanica=!(org.usarBiomecanica!==false);actualizar()});
      bBio.setAttribute('aria-pressed',String(org.usarBiomecanica!==false));
      const bAp=accion(prop,org.usarApoyos!==false?'Apoyos IK · Sí':'Apoyos IK · No',()=>{org.usarApoyos=!(org.usarApoyos!==false);actualizar()});
      bAp.setAttribute('aria-pressed',String(org.usarApoyos!==false));
      const bSecG=accion(prop,org.usarSecundario!==false?'Secundario · Sí':'Secundario · No',()=>{org.usarSecundario=!(org.usarSecundario!==false);actualizar()});
      bSecG.setAttribute('aria-pressed',String(org.usarSecundario!==false));
      numero('Cuadro',frame,0,m.frames-1,1,x=>frame=x);
      numero('Gravedad %',org.gravedad??50,0,100,5,x=>org.gravedad=x);
      numero('Anticipación %',org.anticipacion??45,0,100,5,x=>org.anticipacion=x);
      numero('Inercia %',org.inercia??55,0,100,5,x=>org.inercia=x);
      numero('Squash %',org.squash??40,0,100,5,x=>org.squash=x);
      numero('Micro %',org.micro??50,0,100,5,x=>org.micro=x);
      accion(prop,nombre(hueso)+' ▾',()=>elegir('Articulación secundaria',m.huesos.filter(b=>b.padre!==null).map(b=>[b,nombre(b)+(b.secundario?' · física':'')]),seleccionarHueso));
      if(hueso.padre!==null){
        const bSec=accion(prop,hueso.secundario?'Hueso secundario · Sí':'Hueso secundario · No',()=>{
          if(hueso.secundario)delete hueso.secundario;
          else hueso.secundario={rigidez:45,amortiguacion:55,arrastre:65};
          actualizar();
        });
        bSec.setAttribute('aria-pressed',String(Boolean(hueso.secundario)));
        if(hueso.secundario){
          numero('Arrastre %',hueso.secundario.arrastre,0,100,5,x=>hueso.secundario.arrastre=x);
          numero('Rigidez %',hueso.secundario.rigidez,0,100,5,x=>hueso.secundario.rigidez=x);
          numero('Amortig. %',hueso.secundario.amortiguacion,0,100,5,x=>hueso.secundario.amortiguacion=x);
        }
      }
      const extremos=m.huesos.filter(b=>cadena(m,b.id));
      if(extremos.length){
        accion(prop,'+ Apoyo de pie (IK)',()=>elegir('Clavar extremo desde cuadro '+frame,extremos.map(b=>[b,nombre(b)]),b=>{
          guardarHistorial();org.activo=true;
          org.apoyos=org.apoyos||[];
          const fin=Math.min(m.frames-1,frame+Math.max(4,Math.floor(m.frames/3)));
          org.apoyos.push({id:b.id,inicio:frame,fin,sentido:m.flexiones?.[b.id]??0});
        }));
      }
      if(org.apoyos?.length){
        const railAp=crear(prop,'div');
        org.apoyos.forEach((ap,idxAp)=>{
          accion(railAp,'Ajustar '+ap.id+' · '+ap.inicio+'–'+ap.fin,()=>{
            prop.replaceChildren();
            aviso.textContent='Si el fin precede al inicio, el apoyo cruza el final del ciclo.';
            const campos=['inicio','fin'].map(k=>{
              const l=crear(prop,'label',k==='inicio'?'Inicio':'Fin'),i=crear(l,'input');
              Object.assign(i,{type:'number',min:0,max:m.frames-1,step:1,required:true,value:ap[k]});return i;
            });
            accion(prop,'Fijar intervalo',()=>{
              if(!campos.every(i=>i.checkValidity())){aviso.textContent='Usa cuadros enteros dentro del ciclo.';return}
              guardarHistorial();[ap.inicio,ap.fin]=campos.map(i=>i.valueAsNumber);actualizar();
            });
            accion(prop,'Volver',actualizar);
          });
          accion(railAp,'⚓ '+ap.id.replaceAll('_',' ')+' ('+ap.inicio+'–'+ap.fin+') ×',()=>{
            guardarHistorial();org.apoyos.splice(idxAp,1);actualizar();
          });
        });
      }
      return;
    }
    if(modo==='Clips'){
      aviso.textContent='Guarda el ciclo actual o carga otro por nombre. Al cargar se reemplazan las claves de trabajo.';
      const campo=crear(prop,'input');campo.placeholder='Nombre del ciclo';campo.maxLength=48;
      campo.setAttribute('aria-label','Nombre del ciclo');
      accion(prop,'Guardar ciclo',()=>{
        try{guardarMovimiento(m,campo.value);actualizar();aviso.textContent='Ciclo añadido. Aplica y guarda el personaje.'}
        catch(e){aviso.textContent=e.message}
      });
      const fuentes=(m.movimientos??[]).map(c=>[c,c.nombre]);
      for(const actor of elenco)for(const vista of actor.vistas){
        if(vista===v)continue;
        for(const clip of vista.montaje?.movimientos??[])fuentes.push([clip,actor.nombre+' · '+vista.k+' · '+clip.nombre]);
      }
      if(fuentes.length)accion(prop,'Cargar ciclo ▾',()=>elegir('Ciclos',fuentes,c=>{
        try{
          const n=aplicarMovimiento(m,c);anterior=null;previaFlex=null;frame=0;cambiar('Animar');
          estadoClip=n?'Pistas incompatibles omitidas · '+n:'Ciclo cargado · '+c.nombre;
        }catch(e){estadoClip=e.message}
      }));
      return;
    }
    accion(prop,nombre(hueso)+' ▾',()=>elegir('Articulaciones',m.huesos.map(b=>[b,nombre(b)]),seleccionarHueso));
    if(modo==='Montar'){
      aviso.textContent='Arrastra cada punto sobre la guía. Solo se exportan las piezas asignadas.';
      accion(prop,(indice.get(hueso.pieza)?.nombre||'Pieza')+' ▾',()=>elegir('Biblioteca',
        [['','Sin pieza'],...fotos.map(p=>[p.clave||p.sha,p.nombre])],id=>{hueso.pieza=id;if(!id)delete hueso.piel;cargar(id)}));
      if(guardarPieza&&indice.has(v.pieza))accion(prop,'Separar de la vista',()=>{
        const ref=indice.get(v.pieza),im=imagenes.get(v.pieza)?.img;
        if(!im){aviso.textContent='Espera a que cargue la referencia.';return}
        const objetivo=hueso;
        abrirDespiece(panel,ref,im,objetivo,async(p,piv)=>{
          await guardarPieza(p);
          const id=p.clave||p.sha;
          if(!indice.has(id)){fotos.push(p);indice.set(id,p)}
          await cargar(id);
          if(!imagenes.has(id))throw Error('No se pudo cargar el recorte.');
          guardarHistorial();
          objetivo.pieza=id;objetivo.x=piv.x/ref.w;objetivo.y=piv.y/ref.h;
          objetivo.s=1;objetivo.giro=0;delete objetivo.piel;
          actualizar();aviso.textContent='Pieza separada. Guarda el montaje y el personaje.';
        });
      });
      numero('Escala %',Math.round(hueso.s*100),1,2000,1,x=>hueso.s=x/100);
      numero('Giro °',hueso.giro,-360,360,1,x=>hueso.giro=x);
      numero('Mínimo °',hueso.min??-360,-360,hueso.max??360,1,x=>hueso.min=x);
      numero('Máximo °',hueso.max??360,hueso.min??-360,360,1,x=>hueso.max=x);
      numero('Orden',hueso.z,-999,999,1,x=>hueso.z=x);
      const hijos=m.huesos.filter(x=>x.padre===hueso.id);
      if(hueso.pieza&&hijos.length){
        accion(prop,hueso.piel?'Piel · '+nombre(hijos.find(b=>b.id===hueso.piel.hijo)):'Piel rígida ▾',()=>{
          elegir('Flexionar el PNG en…',[[null,'Mantener rígido'],...hijos.map(b=>[b,nombre(b)])],b=>{
            if(b)hueso.piel={hijo:b.id,radio:55,volumen:40};else delete hueso.piel;
          });
        });
        if(hueso.piel){
          numero('Zona %',hueso.piel.radio,5,100,1,x=>hueso.piel.radio=x);
          numero('Volumen %',hueso.piel.volumen,0,100,1,x=>hueso.piel.volumen=x);
          aviso.textContent='Usa una pieza que cubra ambos segmentos. Deja la bisagra sin PNG si la imagen ya incluye ese tramo.';
        }
        const foto=indice.get(hueso.pieza);
        if(hijos.length===1&&foto?.rig?.silueta&&!hueso.piel)accion(prop,'Sugerir extremo',()=>{
          const h=hijos[0],p=sugerirExtremo(foto.rig.silueta,hueso,h,v.w,v.h,foto.rig.pivote,foto.w,foto.h);
          if(!p){aviso.textContent='No hay suficiente contorno en esa dirección.';return}
          const {x,y}=h;Object.assign(h,p);pintar();
          accion(prop,'Revertir sugerencia',()=>{Object.assign(h,{x,y});actualizar()});
        });
      }
      if(/^brazo_\d+_muneca$/.test(hueso.id)){
        const nombresMano={abierta:'Abierta',agarre:'Agarre (prop)',puno:'Puño',senalar:'Señalar'};
        const nManos=Object.values(hueso.manos||{}).filter(Boolean).length;
        accion(prop,'Manos ('+nManos+'/4) ▾',()=>elegir('Biblioteca de manos · '+nombre(hueso),
          GESTOS_MANO.map(g=>[g,nombresMano[g]+' · '+(indice.get(hueso.manos?.[g])?.nombre||'Sin pieza')]),g=>{
            elegir('Pieza para mano · '+nombresMano[g],[['','Quitar gesto'],...fotos.map(p=>[p.clave||p.sha,p.nombre])],id=>{
              guardarHistorial();
              hueso.manos=hueso.manos||{};
              if(id){hueso.manos[g]=id;cargar(id);}else delete hueso.manos[g];
              if(!Object.keys(hueso.manos).length)delete hueso.manos;
            });
          }));
      }
      if(/^cabeza_/.test(hueso.id)){
        accion(prop,(m.cabezaFacial??'cabeza_1')===hueso.id?'Rostro activo':'Usar para rostro',()=>{m.cabezaFacial=hueso.id;actualizar()});
        if(v.puntos.some(p=>p.k==='mandibula_bisagra'))numero('Mandíbula °',m.mandibula??0,-35,35,1,x=>m.mandibula=x);
        else aviso.textContent='Marca la bisagra mandibular en Vistas y pivotes para regular la apertura por visema.';
      }
      accion(prop,'Adaptar anatomía',()=>{
        const nuevo=crearMontaje(rig?.receta??rig??'humano');
        const ids=new Set(nuevo.huesos.map(b=>b.id));
        if((m.cabezaFacial&&!ids.has(m.cabezaFacial))||m.organico?.apoyos?.some(a=>!ids.has(a.id))||Object.keys(m.flexiones||{}).some(k=>!ids.has(k))||m.huesos.some(b=>b.piel&&!ids.has(b.piel.hijo))||m.huesos.some(b=>!ids.has(b.id)&&(b.pieza||b.claves.length))||m.movimientos?.some(c=>c.pistas.some(p=>!ids.has(p.id)))){
          aviso.textContent='La nueva anatomía eliminaría piezas o claves. Conservamos el montaje.';return;
        }
        m.huesos=nuevo.huesos.map(b=>m.huesos.find(h=>h.id===b.id)??b);
        seleccionarHueso(m.huesos[0]);actualizar();
      });
    }else{
      const trInfo=verArco&&cadena(m,hueso.id)?analizarTrayectoriaExtremo(m,v.w,v.h,hueso.id):null;
      const ptCur=trInfo?.puntos?.[Math.floor(frame)];
      aviso.textContent=ptCur
        ?('Rel raíz ('+Math.round(ptCur.relX)+', '+Math.round(ptCur.relY)+' px) · Δ '+ptCur.deltaRelativoPx.toFixed(1)+' px/c · máx '+trInfo.maxRelPx+' px/c')
        :'Cambia el ángulo para guardar una clave o añade marcas de fase (Impulso/Contacto/Asentado).';
      numero('Duración en cuadros',m.frames,2,720,1,x=>{
        if(m.huesos.some(b=>b.claves.some(k=>k.f>=x))||m.organico?.apoyos?.some(a=>a.inicio>=x||a.fin>=x)||m.marcas?.some(mk=>mk.f>=x)){
          queueMicrotask(()=>aviso.textContent='Hay claves o marcas después del corte. Quítalas antes de acortar.');return;
        }
        m.frames=x;frame=Math.min(x-1,frame);
      });
      numero('Cuadro',frame,0,m.frames-1,1,x=>frame=x);
      const angulo=Math.max(hueso.min??-360,Math.min(hueso.max??360,Math.round(giroEn(hueso.claves,frame,m.frames))));
      numero('Ángulo °',angulo,hueso.min??-360,hueso.max??360,1,clave);
      accion(prop,'Fijar clave',()=>{clave(angulo);actualizar()});
      accion(prop,'Quitar clave',()=>{clave(null);actualizar()});
      const kAct=hueso.claves.find(k=>k.f===frame);
      const curCurva=curvaEnCuadro();
      accion(prop,'Curva · '+(ETIQUETAS_CURVA[curCurva]||'Suave')+' ▾',()=>elegir('Curva Bézier desde c'+frame,Object.entries(ETIQUETAS_CURVA),cid=>{
        clave(angulo,cid);
      }));
      if(hueso.manos&&Object.keys(hueso.manos).length){
        const nombresMano={abierta:'Abierta',agarre:'Agarre',puno:'Puño',senalar:'Señalar'};
        const manoAct=kAct?.mano||'';
        accion(prop,'Mano · '+(nombresMano[manoAct]||'Base')+' ▾',()=>elegir('Gesto de mano en c'+frame,
          [['','Base del hueso'],...Object.keys(hueso.manos).map(g=>[g,nombresMano[g]||g])],gid=>{
            clave(angulo);
            const kNew=hueso.claves.find(k=>k.f===frame);
            if(kNew){if(gid)kNew.mano=gid;else delete kNew.mano;}
          }));
      }
      accion(prop,'+ Intención ▾',()=>elegir('Actuación desde c'+frame,Object.entries(INTENCIONES).map(([id,p])=>[id,p.nombre]),id=>{
        elegir('Intensidad y duración (hasta el final)',[ [25,'Sutil · 1 s'],[60,'Natural · 1 s'],[90,'Enérgica · 1,5 s'] ],pct=>{
          try{
            const res=aplicarIntencionMontaje(m,id,frame,Math.min(m.frames-1,frame+(pct===90?36:24)),pct/100);
            guardarHistorial();restaurarEstado({...snapEstado(),huesos:res.montaje.huesos});
            estadoClip=!res.claves?'Tramo con claves protegidas. Elige otro instante.':res.claves+' claves editables · '+res.pistas+' pistas. Apoyos intactos; revisa el movimiento.';
          }catch(e){estadoClip=e.message}
        });
      }));
      accion(prop,'Copiar pose',()=>{
        globalThis.__pyrorigPosePortapapeles=capturarPoseCuadro(m,frame,giroEn);
        actualizar();
        aviso.textContent='Pose del cuadro '+frame+' copiada (compatible entre actores).';
      });
      if(globalThis.__pyrorigPosePortapapeles)accion(prop,'Pegar pose',()=>{
        guardarHistorial();
        const n=aplicarPoseCuadro(m,frame,globalThis.__pyrorigPosePortapapeles);
        actualizar();aviso.textContent='Pose pegada en '+n+' articulaciones (c'+frame+').';
      });
      accion(prop,'Espejar brazos',()=>{
        guardarHistorial();espejarActuacionCompleta(m,true);actualizar();
        aviso.textContent='Brazos espejados. Se conservaron las piernas y los apoyos.';
      });
      accion(prop,'Espejar clip',()=>{
        guardarHistorial();
        espejarActuacionCompleta(m);
        actualizar();aviso.textContent='Actuación espejada en todo el clip (puedes deshacer con ↶).';
      });
      const bCeb=accion(prop,'Cebolla',()=>{cebolla=!cebolla;actualizar()});bCeb.setAttribute('aria-pressed',String(cebolla));
      const bArc=accion(prop,'Arco',()=>{verArco=!verArco;actualizar()});bArc.setAttribute('aria-pressed',String(verArco));
      accion(prop,'+ Marca',()=>elegir('Marca en cuadro '+frame,TIPOS_MARCA.map(t=>[t,t.toUpperCase()]),tipo=>{
        m.marcas=(m.marcas||[]).filter(x=>x.f!==frame);
        m.marcas.push({f:frame,tipo});
        m.marcas.sort((a,b)=>a.f-b.f);
      }));
      accion(prop,'Brazos −1c',()=>{
        const rT=retimarGrupo(m,'brazo_',-1);
        if(rT.modificados){respaldoRetime=rT.respaldo;actualizar();aviso.textContent='Brazos adelantados 1 cuadro (piernas y salto intactos).';}
      });
      accion(prop,'Brazos +1c',()=>{
        const rT=retimarGrupo(m,'brazo_',1);
        if(rT.modificados){respaldoRetime=rT.respaldo;actualizar();aviso.textContent='Brazos retrasados 1 cuadro (piernas y salto intactos).';}
      });
      if(respaldoRetime)accion(prop,'Deshacer retiming',()=>{
        for(const [id,cl] of respaldoRetime)m.huesos.find(b=>b.id===id).claves=cl;
        respaldoRetime=null;actualizar();
      });
      const rail=crear(prop,'div');
      for(const k of hueso.claves)accion(rail,'◆ '+k.f,()=>{frame=k.f;actualizar()});
      for(const mk of (m.marcas||[])){
        const bm=accion(rail,'⚑ '+mk.tipo+' c'+mk.f,()=>{frame=mk.f;actualizar()});
        bm.style.borderColor=COLOR_MARCA[mk.tipo]||'#fbbf24';
      }
      const pistasActivas=m.huesos.filter(b=>b.claves.length&&b.id!==hueso.id);
      if(pistasActivas.length){
        const multi=crear(prop,'div');
        for(const bP of pistasActivas.slice(0,8)){
          accion(multi,nombre(bP)+' ('+bP.claves.length+')',()=>{seleccionarHueso(bP);frame=bP.claves[0].f;actualizar()});
        }
      }
    }
  }
  function cambiar(valor){
    if(valor==='IK'&&!cadena(m,hueso.id)){
      const b=m.huesos.find(b=>cadena(m,b.id));if(!b){aviso.textContent='Añade una cadena de tres puntos.';return}seleccionarHueso(b);
    }
    if(valor!=='IK'){anterior=null;previaFlex=null;}
    cancelAnimationFrame(raf);lista.hidden=true;modo=valor;frame=Math.floor(frame);actualizar();
    if(modo==='Ver'){
      const inicio=performance.now();
      const ciclo=t=>{frame=(Math.max(0,t-inicio)*.024*ritmoMontaje(m,adn))%m.frames;pintar();raf=requestAnimationFrame(ciclo)};
      raf=requestAnimationFrame(ciclo);
    }
  }
  function xy(e){
    const r=lienzo.getBoundingClientRect(),lim=x=>Math.max(0,Math.min(1,x));
    return [lim((e.clientX-r.left)/r.width),lim((e.clientY-r.top)/r.height),r];
  }
  lienzo.onpointerdown=e=>{
    if(!e.isPrimary)return;
    if(modo==='IK'){
      const [x,y,r]=xy(e),pose=poseEn(m,v.w,v.h,frame/24);
      const distancia=b=>{const p=pose.get(b.id);return Math.hypot((x-p.x/v.w)*r.width,(y-p.y/v.h)*r.height)};
      const candidatos=m.huesos.filter(b=>cadena(m,b.id)).sort((a,b)=>distancia(a)-distancia(b));
      if(distancia(hueso)>12&&distancia(candidatos[0])<=24)seleccionarHueso(candidatos[0]);
      if(distancia(hueso)>26)return;
      anterior={claves:cadena(m,hueso.id).slice(0,2).map(b=>[b.id,structuredClone(b.claves)]),flexiones:m.flexiones?structuredClone(m.flexiones):undefined};
      arrastre=e.pointerId;lienzo.setPointerCapture(arrastre);actualizar();return;
    }
    if(modo!=='Montar')return;
    const [x,y,r]=xy(e),dist=b=>Math.hypot((x-b.x)*r.width,(y-b.y)*r.height);
    const elegido=dist(hueso)<13?hueso:[...m.huesos].sort((a,b)=>dist(a)-dist(b))[0];
    if(dist(elegido)>22)return;
    seleccionarHueso(elegido);arrastre=e.pointerId;lienzo.setPointerCapture(arrastre);actualizar();
  };
  lienzo.onpointermove=e=>{
    if(arrastre!==e.pointerId)return;
    const [x,y]=xy(e);
    if(modo==='IK'){
      const sol=resolverIK(m,v.w,v.h,frame,hueso.id,{x:x*v.w,y:y*v.h},sentido,{estricto:sentido!==0});
      if(sol?.incompatible){
        aviso.textContent='Rama incompatible con límites en cuadro '+frame+' (conservamos pose anterior).';
      }else{
        fijarIK(m,frame,sol);
        aviso.textContent=!sol?'Separa los pivotes en Montar.':sol.error>1?'Límite de alcance · '+sol.error.toFixed(1)+' px':'Objetivo alcanzado';
      }
    }else if(modo==='Montar'){hueso.x=x;hueso.y=y}
    pintar();
  };
  lienzo.onlostpointercapture=()=>arrastre=null;
  const elencoDlg=document.querySelector('#elenco');
  if(elencoDlg?.open)elencoDlg.classList.add('oculto-submodal');
  panel.onclose=()=>{cancelAnimationFrame(raf);if(elencoDlg)elencoDlg.classList.remove('oculto-submodal');panel.remove()};
  document.body.append(panel);panel.showModal();cambiar(modo);
  for(const id of new Set([v.pieza,...m.huesos.map(b=>b.pieza),...m.huesos.flatMap(b=>Object.values(b.manos||{})),...Object.values(v.rostro?.capas??{}).map(x=>x.pieza)]))cargar(id);
}
