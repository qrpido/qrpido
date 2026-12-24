import {produccion} from './produccion.mjs';
import {editarToma,ensayo} from './montaje.mjs';
import {dirigirDialogo} from './dialogo.mjs';
import {mostrarAnuncioRecompensado} from './anuncio.mjs';
import {$,descargar} from './dom.mjs';
import {nuevaEscena,planos,formatos,capa,centro,limitar} from '../core/escenas.mjs';
import {camara,proyectar,prepararEscena,componerEscena,auditarEscenaSalida,escala} from '../render/escenas.mjs';
import {estadoVista} from '../factory/integridad.mjs';
import {clave} from '../factory/rostro.mjs';
import {listarBibliotecaCalibres} from '../factory/calibres.mjs';
import {ETIQUETAS_INTERACCION} from '../factory/interacciones.mjs';
import {PLANOS_CINE,ESCALAS_PLANO,PRESETS_LUZ,crearCine} from '../factory/cine.mjs';
import {evaluarCompuertaSalida} from '../factory/progreso.mjs';
import {supervisarEscena} from '../factory/supervisor.mjs';
import {prepararVocesEscena,reproducirVoces,exportarMasterEscena,exportarVideoWebm,exportarMasterCorto,exportarCortoWebm} from '../render/salida.mjs';

export function editarEscenas(obra,fotos,guardar,formatoInicial){
  const d=$('#escena'),lista=structuredClone(obra.escenas||[]),elenco=structuredClone(obra.elenco||[]),vocesObra=(obra.voces||[]).map(v=>({...structuredClone({...v,blob:undefined}),blob:v.blob}));
  let reparado=false;
  const indice=new Map(fotos.map(p=>[clave(p),p])),urls=new Map();
  if(!lista.length)lista.push(nuevaEscena(1));
  let e=lista[0],c=e.capas.at(-1),modo='Capas',extremo='inicio',tiempo=0,raf=0,origen=0;
  let turno=0,recursos,voces=null,audioStop=null,exportCtrl=null,drag,ocupado=false,fuente='',historial=[];
  d.replaceChildren();
  function crear(p,k,t=''){const n=document.createElement(k);n.textContent=t;p.append(n);return n}
  const fila=(cls='')=>{const n=crear(d,'div');n.className=cls;return n};
  function btn(p,t,fn,activo){
    const b=crear(p,'button',t);b.onclick=()=>{if(!ocupado)fn()};
    if(activo!==undefined)b.setAttribute('aria-pressed',String(activo));
    return b;
  }
  const cab=fila('sceneHead');crear(cab,'h2','Escenarios');
  function abrirMenuInteracciones(actorPreferido=''){
    const actoresCap=e.capas.filter(x=>x.visible&&x.actor);
    const ints=e.interacciones||[];
    const ops=[];
    for(const [kT,lblT] of Object.entries(ETIQUETAS_INTERACCION))ops.push(['add:'+kT,'+ '+lblT]);
    ints.forEach((it,gi)=>{
      const nA=elenco.find(z=>z.id===it.a)?.nombre||'Actor A';
      const nB=elenco.find(z=>z.id===it.b)?.nombre||indice.get(it.b)?.nombre||'Objetivo';
      ops.push(['del:'+gi,'Quitar: '+(ETIQUETAS_INTERACCION[it.tipo]||it.tipo)+' ('+nA+' ↔ '+nB+' · '+Number(it.inicio||0).toFixed(1)+'–'+Number(it.fin||e.duracion).toFixed(1)+'s)']);
    });
    elegir('Interacciones físicas ('+ints.length+')',ops,'',sel=>{
      if(sel.startsWith('del:')){
        const gi=Number(sel.slice(4));
        if(e.interacciones&&gi>=0){e.interacciones.splice(gi,1);if(!e.interacciones.length)delete e.interacciones;}
        actualizarCabecera();controles();pintar();return;
      }
      const tipo=sel.slice(4);
      if(!actoresCap.length){aviso.textContent='Añade al menos un personaje a la escena primero.';return;}
      const elegirDestino=actorA=>{
        const objetivos=e.capas.filter(x=>x.visible&&(x.actor?x.actor!==actorA:Boolean(x.pieza))).map(x=>{
          if(x.actor){const a2=elenco.find(z=>z.id===x.actor);return [x.actor,'Personaje · '+(a2?.nombre||'Actor')];}
          return [x.pieza,'Objeto · '+(indice.get(x.pieza)?.nombre||'Pieza')];
        });
        if(!objetivos.length){aviso.textContent='Añade otro personaje u objeto al escenario para interactuar.';return;}
        elegir('¿Con quién o qué objeto?',objetivos,'',destId=>{
          const dur=Number(e.duracion)||6;
          elegir('Rango de tiempo',[
            ['0_'+dur,'Todo el plano (0.0–'+dur.toFixed(1)+' s)'],
            ['0_'+(dur/2).toFixed(1),'Primera mitad (0.0–'+(dur/2).toFixed(1)+' s)'],
            [(dur/2).toFixed(1)+'_'+dur,'Segunda mitad ('+(dur/2).toFixed(1)+'–'+dur.toFixed(1)+' s)'],
            [tiempo.toFixed(1)+'_'+dur,'Desde cabezal ('+tiempo.toFixed(1)+'–'+dur.toFixed(1)+' s)']
          ],'0_'+dur,rng=>{
            const [iniR,finR]=rng.split('_').map(Number);
            const guardarInt=propId=>{
              e.interacciones=e.interacciones||[];
              e.interacciones.push({tipo,a:actorA,b:destId,...(propId?{prop:propId,retener:true}:{}),inicio:Math.max(0,iniR),fin:Math.max(iniR+0.1,Math.min(dur,finR)),intensidad:1});
              actualizarCabecera();controles();pintar();
              aviso.textContent='Interacción añadida: '+(ETIQUETAS_INTERACCION[tipo]||tipo)+(propId?' (con agarre persistente).':'.');
            };
            const propsDisp=e.capas.filter(x=>x.visible&&!x.actor&&x.pieza);
            if(tipo==='entregar_objeto'&&e.capas.some(x=>x.actor===destId)&&propsDisp.length){
              elegir('Objeto a entregar (3 nodos)',[['','Sin objeto vinculado'],...propsDisp.map(x=>[x.pieza,indice.get(x.pieza)?.nombre||'Objeto'])],'',guardarInt);
            }else guardarInt('');
          });
        });
      };
      if(actorPreferido&&actoresCap.some(x=>x.actor===actorPreferido)){elegirDestino(actorPreferido);return;}
      if(actoresCap.length===1){elegirDestino(actoresCap[0].actor);return;}
      elegir('Personaje que inicia la acción',actoresCap.map(x=>[x.actor,elenco.find(z=>z.id===x.actor)?.nombre||'Actor']),'',elegirDestino);
    });
  }
  const interBtnCab=btn(cab,'Interacciones',()=>abrirMenuInteracciones(c?.actor||''));
  const dialogosBtn=btn(cab,'Diálogos',()=>{
    detener();if(!voces){aviso.textContent='Espera a que carguen las voces.';return}
    dirigirDialogo(d,e,elenco,voces,filas=>{
      recordar();for(const f of filas){f.c.vozInicio=f.inicio;f.c.vozNivel=f.nivel}
      controles();cargar();
    },vocesObra,()=>{controles();cargar();});
  });
  btn(cab,'Cine',()=>{
    detener();
    const cur=crearCine(e.cine||{}),menu=crear(d,'dialog');
    menu.className='foto49';menu.setAttribute('aria-label','Dirección cinematográfica');
    crear(menu,'h2','Cine');
    const mini=crear(menu,'canvas');
    mini.width=cv.width;mini.height=cv.height;
    let guias=false;
    function ver(){
      if(recursos)componerEscena(mini.getContext('2d'),{...e,cine:cur},recursos,tiempo);
      if(guias&&recursos){
        const q=mini.getContext('2d'),w=mini.width,h=mini.height;
        q.save();q.lineWidth=2;q.strokeStyle='#ffffffaa';q.beginPath();
        for(const f of [1/3,2/3]){
          q.moveTo(w*f,0);q.lineTo(w*f,h);q.moveTo(0,h*f);q.lineTo(w,h*f);
        }
        q.stroke();q.setLineDash([10,8]);q.strokeRect(.05*w,.05*h,.9*w,.9*h);q.restore();
      }
    }
    const grid=crear(menu,'div');
    function selector(nombre,campo,opciones){
      const l=crear(grid,'label',nombre);
      const etiqueta=()=>opciones.find(([id])=>id===cur[campo])?.[1]||'Automático';
      const b=btn(l,etiqueta()+' ▾',()=>{
        const opcionesDlg=crear(menu,'dialog');opcionesDlg.className='opciones foto-selector';
        opcionesDlg.setAttribute('aria-label',nombre);
        crear(opcionesDlg,'h2',nombre);
        for(const [id,txt] of opciones)btn(opcionesDlg,txt,()=>{
          cur[campo]=id;b.textContent=etiqueta()+' ▾';opcionesDlg.close();ver();
        },id===cur[campo]);
        btn(opcionesDlg,'Cancelar',()=>opcionesDlg.close());
        opcionesDlg.onclose=()=>{opcionesDlg.remove();b.focus()};opcionesDlg.showModal();
      });b.setAttribute('aria-label',nombre);
    }
    selector('Plano','plano',PLANOS_CINE.map(p=>[p.id,p.nombre]));
    selector('Encuadre','anatomica',[[false,'Clásico'],[true,'Anatómico']]);
    selector('Escala de plano','escalaPlano',ESCALAS_PLANO.map(p=>[p.id,p.nombre]));
    selector('Sujeto (inicio del contraplano)','sujeto',[['','Automático'],...e.capas.filter(x=>x.actor&&x.visible).map(x=>[x.actor,etiqueta(x)])]);
    selector('Aire de mirada','aire',[[-1,'Izquierda'],[0,'Centro'],[1,'Derecha']]);
    selector('Ambiente','luz',Object.values(PRESETS_LUZ).map(p=>[p.id,p.nombre]));
    selector('Foco','foco',[['apagado','Apagado'],['izquierda','Azul izquierdo'],['derecha','Ámbar derecho'],['alarma','Alarma móvil']]);
    selector('Profundidad','profundidad',[['natural','Original'],['estudio','Estudio frío'],['sol','Sol bajo'],['luna','Luna azul']]);
    selector('Composición','tercios',[[0,'Usar aire de mirada'],[-1,'Tercio izquierdo'],[1,'Tercio derecho']]);
    const guia=btn(grid,'Guías · ⅓ y margen 5 %',()=>{guias=!guias;guia.setAttribute('aria-pressed',String(guias));ver()},false);
    crear(grid,'small','Tercios para encuadre anatómico individual. Las guías solo aparecen aquí.');
    selector('Actuación','fpsActuacion',[[12,'12 FPS'],[24,'24 FPS']]);
    selector('Sombras','sombras',[[true,'Sí'],[false,'No']]);
    for(const [campo,nombre,max] of [['potencia','Intensidad',100],['desenfoque','Fondo · px',10]]){
      const l=crear(grid,'label'),texto=crear(l,'span'),r=crear(l,'input');
      Object.assign(r,{type:'range',min:0,max,value:cur[campo]});
      const leyenda=()=>texto.textContent=nombre+' · '+cur[campo];
      r.oninput=()=>{cur[campo]=r.valueAsNumber;leyenda();ver()};leyenda();
    }
    const pie=crear(menu,'footer');
    btn(pie,'Cancelar',()=>menu.close());
    btn(pie,'Aplicar',()=>{recordar();e.cine=cur;menu.close();actualizarCabecera();pintar()}).className='primary';
    menu.onclose=()=>{mini.width=mini.height=1;menu.remove()};menu.showModal();ver();
  });
  btn(cab,'Revisar',()=>{
    if(!recursos){aviso.textContent='Espera a que cargue la escena.';return;}
    const rep=supervisarEscena(e,recursos);
    if(!rep.problemas.length){
      const pico=Math.max(0,...rep.picos.map(p=>p.delta));
      aviso.textContent='Movimiento revisado · '+rep.actores+' actor(es)'+(rep.picos.length?' · muñecas hasta '+pico.toFixed(2)+' px/c':'')+'. Revisa el acabado visual.';
      return;
    }
    aviso.textContent='Supervisor: '+rep.criticos+' crítico(s), '+rep.avisos+' aviso(s).';
    elegir('Informe del Supervisor',rep.problemas.map((pr,i)=>[String(i),'(c'+pr.cuadro+') '+pr.mensaje]),'',idx=>{
      const pr=rep.problemas[Number(idx)];
      if(pr){tiempo=pr.t;pintar();}
    });
  });
  const deshacer=btn(cab,'Deshacer',()=>{
    const previo=historial.pop();if(!previo)return;
    if(previo.restaurar)previo.restaurar();
    lista[lista.indexOf(e)]=e=previo.escena;c=e.capas.at(-1);seleccionar(e,false);
  });
  btn(cab,'Cerrar',pedirSalida);
  const biblioteca=fila('sceneList'),titulo=fila(),nombre=crear(titulo,'input');
  nombre.maxLength=70;nombre.setAttribute('aria-label','Nombre del escenario');
  nombre.oninput=()=>{e.nombre=nombre.value;biblioteca.children[lista.indexOf(e)].textContent=e.nombre};
  const direccion=fila();
  btn(direccion,'Acabado',()=>{detener();editarToma(d,e,tiempo,tmp=>{recordar();Object.assign(e,tmp);sincronizarTexto();pintar()})});
  btn(direccion,'Ver montaje',()=>{detener();ensayo(d,lista,elenco,fotos,vocesObra)});
  btn(direccion,'Producción',()=>{detener();produccion(d,lista,e,elenco,fotos,seleccionar,respaldo,obra,vocesObra)});direccion.classList.add("barra67");
  const subFila=fila(),subtituloInput=crear(subFila,'input');
  function sincronizarTexto(){
    const segmentos=Boolean(e.rotulos?.length);
    subtituloInput.disabled=segmentos;
    subtituloInput.value=segmentos?'':e.subtitulo||'';
    subtituloInput.placeholder=segmentos?'Subtítulos activos en Acabado':'Subtítulo opcional de la escena…';
    subtituloInput.setAttribute('aria-label',subtituloInput.placeholder);
  }
  subtituloInput.maxLength=160;
  subtituloInput.placeholder='Subtítulo opcional de la escena…';
  subtituloInput.setAttribute('aria-label','Subtítulo de la escena');
  subtituloInput.oninput=()=>{const v=subtituloInput.value.trim();if(v)e.subtitulo=v;else delete e.subtitulo;pintar();};
  function elegir(titulo,opciones,actual,aplicar){
    detener();
    const menu=crear(d,'dialog');
    menu.className='opciones';
    menu.setAttribute('aria-label',titulo);
    crear(menu,'h2',titulo);
    const activos=actual instanceof Set?actual:Array.isArray(actual)?new Set(actual):new Set([actual]);
    for(const [id,texto] of opciones){
      const esAct=activos.has(id);
      const opcion=btn(menu,(esAct&&activos.size>1?'✓ ':'')+texto,()=>{
        menu.close();
        if(activos.size>1||id!==actual){recordar();aplicar(id)}
      },esAct);
      const foto=indice.get(id);
      if(foto?.mini){
        if(!urls.has(id))urls.set(id,URL.createObjectURL(foto.mini));
        const img=new Image();img.alt='';img.src=urls.get(id);opcion.prepend(img);
      }
    }
    btn(menu,'Cancelar',()=>menu.close());
    menu.onclose=()=>menu.remove();
    menu.showModal();
  }
  const formato=btn(titulo,'',()=>elegir('Formato de escena',
    Object.keys(formatos).map(k=>[k,k+' · '+formatos[k].join(' × ')]),
    e.formato,k=>{e.formato=k;tamano();pintar()}));
  formato.setAttribute('aria-haspopup','dialog');
  const cv=crear(d,'canvas'),ctx=cv.getContext('2d');
  cv.setAttribute('aria-label','Arrastra la capa o la cámara');
  const player=fila('scenePlayer'),play=btn(player,'▷ Ver',()=>{
    if(raf)return detener();
    if(!recursos)return;
    if(tiempo>=e.duracion)tiempo=0;
    audioStop=reproducirVoces(voces?.buffers||[],tiempo);
    origen=performance.now()-tiempo*1000;play.textContent='Pausa';
    function paso(ms){
      tiempo=limitar((ms-origen)/1000,0,e.duracion);pintar();
      if(tiempo<e.duracion)raf=requestAnimationFrame(paso);else detener();
    }
    raf=requestAnimationFrame(paso);
  });
  const cursor=crear(player,'input');cursor.type='range';cursor.min=0;cursor.step=.01;cursor.setAttribute('aria-label','Tiempo de escena');
  cursor.oninput=()=>{detener();tiempo=Number(cursor.value);pintar()};
  const reloj=crear(player,'small'),fpsBadge=crear(player,'small','24 FPS');
  fpsBadge.className='fps-badge';
  function actualizarCabecera(){
    const fpsNow=e?.cine?.fpsActuacion===12?12:24;
    fpsBadge.textContent=fpsNow+' FPS';
    const nInt=(e?.interacciones||[]).length;
    interBtnCab.textContent=nInt?'Interacciones ('+nInt+')':'Interacciones';
    interBtnCab.setAttribute('aria-pressed',String(nInt>0));
  }
  const tabs=fila('modos'),tira=fila(),ajuste=fila(),fuentes=fila('fuentes');
  const filtro=crear(d,'input');
  filtro.type='search';filtro.placeholder='Buscar imagen o personaje';
  filtro.setAttribute('aria-label',filtro.placeholder);
  d.insertBefore(filtro,fuentes);
  filtro.oninput=()=>{
    const buscar=filtro.value.trim().toLowerCase();
    for(const b of fuentes.children)b.hidden=!b.textContent.toLowerCase().includes(buscar);
  };
  const aviso=crear(d,'output'),acciones=fila('sceneActions'),pie=fila('outputs');
  const mostrar=btn(acciones,'Exportar',()=>alternar(pie.hidden));
  mostrar.setAttribute('aria-controls','sceneOutputs');
  pie.id='sceneOutputs';
  function alternar(abierto){
    pie.hidden=!abierto;
    d.classList.toggle('exportando',abierto);
    d.scrollTop=0;
    for(const n of [titulo,subFila,direccion,tabs,tira,ajuste,fuentes,deshacer])n.hidden=abierto;
    filtro.hidden=abierto||!fuente||fuentes.childElementCount<4;
    mostrar.setAttribute('aria-expanded',String(abierto));
    mostrar.textContent=abierto?'Editar escena':'Exportar';
    
  }
  const png=btn(pie,'Foto PNG',()=>{
    if(!recursos)return;
    detener();
    const aud=auditarEscenaSalida(e,recursos,voces);
    componerEscena(cv.getContext('2d'),e,recursos,tiempo,{salida:true});
    cv.toBlob(b=>{
      pintar();
      if(!b){aviso.textContent='No se pudo guardar el cuadro.';return;}
      descargar(b,'pyrorig-'+e.id+'.png');
      aviso.textContent='Foto PNG lista.'+(aud.avisos.length?' Avisos: '+aud.avisos.join(' '):'');
    });
  });
  const bloquearSalida=si=>{ocupado=si;for(const b of [...direccion.children,play,png,webmBtn,tarBtn,cortoWebmBtn,cortoTarBtn,salvar])b.disabled=si;};
  function confirmarSalida(escenasObj,recActual){
    const reps=recActual?[supervisarEscena(escenasObj[0],recActual)]:[];
    const gate=evaluarCompuertaSalida(escenasObj,elenco,indice,reps);
    if(!gate.bloqueado)return Promise.resolve({ok:true,borrador:false});
    return new Promise(ok=>{
      const panel=crear(d,'dialog');panel.className='opciones foto-selector';
      panel.setAttribute('aria-label','Compuerta de calidad');
      crear(panel,'h2','Pendientes antes de exportar');
      crear(panel,'small',gate.motivos.slice(0,6).join(' · '));
      const bVol=btn(panel,'Volver a corregir',()=>{panel.close();ok({ok:false,borrador:false})});
      bVol.className='primary';
      btn(panel,'Exportar como borrador',()=>{panel.close();ok({ok:true,borrador:true})});
      panel.oncancel=()=>ok({ok:false,borrador:false});
      panel.onclose=()=>panel.remove();
      panel.showModal();
    });
  }
  const webmBtn=btn(pie,'Video WebM',async()=>{
    if(!recursos||ocupado)return;
    detener();
    const comp=await confirmarSalida([e],recursos);if(!comp.ok)return;
    bloquearSalida(true);exportCtrl=new AbortController();
    aviso.textContent='Grabando Video WebM…';
    try{
      const ad=await mostrarAnuncioRecompensado({motivo:"Exportar escena en WebM"});if(!ad.ok)return;
    const aud=auditarEscenaSalida(e,recursos,voces);
    if(aud.avisos.length)aviso.textContent='Pre-chequeo: '+aud.avisos.join(' ');
    const r=await exportarVideoWebm({
        canvas:cv,escena:e,recursos,buffers:voces?.buffers||[],signal:exportCtrl.signal,
        onAviso:m=>{aviso.textContent=m;},
        onProgreso:(t,d)=>{aviso.textContent='Grabando WebM · '+t.toFixed(1)+' / '+d+' s';}
      });
      descargar(r.blob,'pyrorig-'+e.id+'.webm');
      aviso.textContent='Video WebM listo'+(comp.borrador?' [borrador]':'')+' ('+Math.max(1,Math.round(r.blob.size/1024))+' KB · '+(r.recibo?.resumen||'')+')'+(aud.avisos.length?' · Avisos: '+aud.avisos.join(' '):'.');
    }catch(err){if(err?.name!=='AbortError')aviso.textContent=err.message;}
    finally{exportCtrl=null;bloquearSalida(false);pintar();}
  });
  const cortoWebmBtn=btn(pie,'Corto WebM',async()=>{
    if(!lista.length||ocupado)return;
    detener();
    const comp=await confirmarSalida(lista,recursos&&lista.length===1?recursos:null);if(!comp.ok)return;
    bloquearSalida(true);exportCtrl=new AbortController();
    aviso.textContent='Preparando corto ('+lista.length+' escenas)…';
    try{
      const ad=await mostrarAnuncioRecompensado({motivo:"Exportar corto completo en WebM"});if(!ad.ok)return;
    const r=await exportarCortoWebm({
        escenas:lista,elenco,fotos,canvas:cv,fps:24,signal:exportCtrl.signal,vocesObra,
        onAviso:m=>{aviso.textContent=m;},
        onProgreso:(t,d,i,n)=>{aviso.textContent='Corto WebM · toma '+i+'/'+n+' · '+t.toFixed(1)+'/'+d.toFixed(1)+' s';}
      });
      descargar(r.blob,'pyrorig-corto-'+(obra?.id||'obra')+'.webm');
      aviso.textContent='Corto WebM listo'+(comp.borrador?' [borrador]':'')+' ('+r.tramos+' tomas · '+Math.max(1,Math.round(r.blob.size/1024))+' KB · '+(r.recibo?.resumen||'')+').';
    }catch(err){if(err?.name!=='AbortError')aviso.textContent=err.message;}
    finally{exportCtrl=null;tamano();bloquearSalida(false);pintar();}
  });
  const cortoTarBtn=btn(pie,'Corto TAR',async()=>{
    if(!lista.length||ocupado)return;
    detener();
    const comp=await confirmarSalida(lista,recursos&&lista.length===1?recursos:null);if(!comp.ok)return;
    bloquearSalida(true);exportCtrl=new AbortController();
    aviso.textContent='Preparando Corto TAR ('+lista.length+' escenas)…';
    try{
      const r=await exportarMasterCorto({
        obra,escenas:lista,elenco,fotos,canvas:cv,fps:24,signal:exportCtrl.signal,vocesObra,
        onProgreso:p=>{
          if(p.fase==='audio')aviso.textContent='Corto TAR · mezclando audio WAV…';
          else if(p.fase==='video')aviso.textContent='Corto TAR · cuadro '+p.cuadros+'/'+p.total;
          else if(p.fase==='verificar')aviso.textContent='Corto TAR · verificando SHA-256…';
        }
      });
      descargar(r.blob,'pyrorig-corto-'+(obra?.id||'obra')+'.tar');
      aviso.textContent='Corto TAR listo ('+r.tramos+' tomas · '+r.manifiesto.total_frames+' f · '+r.sha256.slice(0,8)+').';
    }catch(err){if(err?.name!=='AbortError')aviso.textContent=err.message;}
    finally{exportCtrl=null;tamano();bloquearSalida(false);pintar();}
  });
  const tarBtn=btn(pie,'Máster TAR',async()=>{
    if(!recursos||ocupado)return;
    detener();
    const comp=await confirmarSalida([e],recursos);if(!comp.ok)return;
    bloquearSalida(true);exportCtrl=new AbortController();
    aviso.textContent='Preparando Máster TAR (24 fps + WAV)…';
    try{
      const r=await exportarMasterEscena({
        obra,escena:e,recursos,voces,canvas:cv,fps:24,signal:exportCtrl.signal,
        onProgreso:p=>{
          if(p.fase==='audio')aviso.textContent='Máster TAR · mezclando audio WAV…';
          else if(p.fase==='video')aviso.textContent='Máster TAR · cuadro '+p.cuadros+'/'+p.total;
          else if(p.fase==='verificar')aviso.textContent='Máster TAR · verificando SHA-256…';
        }
      });
      descargar(r.blob,'pyrorig-master-'+e.id+'.tar');
      aviso.textContent='Máster TAR listo ('+r.manifiesto.total_frames+' f · '+r.sha256.slice(0,8)+').';
    }catch(err){if(err?.name!=='AbortError')aviso.textContent=err.message;}
    finally{exportCtrl=null;bloquearSalida(false);pintar();}
  });
  const salvar=btn(acciones,'Guardar',async()=>{
    ocupado=true;salvar.disabled=true;
    try{await guardar(structuredClone(lista),reparado?structuredClone(elenco):undefined,vocesObra.length||obra.voces?.length?vocesObra:undefined);terminar();d.close()}
    catch(error){aviso.textContent=error.message;salvar.disabled=false}
    finally{ocupado=false}
  });salvar.className='primary';
  function recordar(){
    detener();historial.push({escena:structuredClone(e)});if(historial.length>25)historial.shift();deshacer.disabled=false;
  }
  function detener(){cancelAnimationFrame(raf);raf=0;audioStop?.();audioStop=null;play.textContent='▷ Ver'}
  function tamano(){
    [cv.width,cv.height]=formatos[e.formato];formato.textContent=e.formato;cursor.max=e.duracion;
  }
  function pintar(){
    cursor.value=tiempo;reloj.textContent=tiempo.toFixed(1)+' / '+e.duracion+' s';
    if(typeof window!=='undefined'){
      const st={modulo:'escenas',obra:obra?.nombre||'',escena:e?.nombre||'',escenaId:e?.id||'',frame:Math.round(tiempo*24),tiempoSec:Number(tiempo.toFixed(2)),personaje:c?.actor?(elenco.find(x=>x.id===c.actor)?.nombre||''):''};
      window.PYRORIG_STATE=st;window.GEOKATU_APP_CONTEXT=()=>st;
    }
    if(recursos)componerEscena(ctx,e,recursos,tiempo);
  }
  async function cargar(){
    detener();const n=++turno;recursos=null;voces=null;dialogosBtn.disabled=png.disabled=play.disabled=webmBtn.disabled=tarBtn.disabled=cortoWebmBtn.disabled=cortoTarBtn.disabled=true;
    ctx.clearRect(0,0,cv.width,cv.height);aviso.textContent='Preparando capas…';
    try{
      const vDatos=await prepararVocesEscena(e,elenco,new WeakMap(),vocesObra);
      if(n!==turno)return;
      const datos=await prepararEscena(e,elenco,fotos,()=>n===turno,vDatos.pistas);
      if(n!==turno)return;
      voces=vDatos;recursos=datos;pintar();dialogosBtn.disabled=play.disabled=png.disabled=webmBtn.disabled=tarBtn.disabled=cortoWebmBtn.disabled=cortoTarBtn.disabled=false;
      if(vDatos.avisos.length)aviso.textContent=vDatos.avisos.join(' ');else ayuda();
    }catch(error){if(n===turno)aviso.textContent=error.message}
  }
  function ayuda(){
    aviso.textContent=modo==='Cámara'?'Elige Inicio o Fin. Arrastra el encuadre y ajusta el zoom.':
      c?'Arrastra la capa seleccionada · '+planos[c.plano]+' · '+Math.round(c.s*100)+'%':'Añade una imagen o una vista del elenco.';
  }
  function etiqueta(x){return x.actor?elenco.find(f=>f.id===x.actor)?.nombre+' · '+x.vista:indice.get(x.pieza)?.nombre}
  function agregar(x){
    if(e.capas.length>=24){aviso.textContent='Máximo 24 capas por escenario.';return}
    recordar();e.capas.push(x);c=x;modo='Capas';fuente='';controles();cargar();
  }
  function reparar(f,v){
    const ref=v&&indice.get(v.pieza);
    const hueso=ref&&ref.w===v.w&&ref.h===v.h?v.montaje?.huesos.find(b=>b.pieza&&!indice.has(b.pieza)):null;
    const opciones=fotos.filter(p=>hueso?p.rig?.pivote:!v||(p.w===v.w&&p.h===v.h));
    if(!opciones.length){
      aviso.textContent=hueso?'Prepara una pieza con pivote en Piezas.':v?'Importa la referencia de '+v.w+' × '+v.h+' px en Piezas.':'Importa una imagen en Piezas.';
      return;
    }
    const objetivo=hueso?hueso.id:v?'referencia de '+v.k:'nueva vista frontal';
    elegir('Reparar personaje · '+f.nombre+' · '+objetivo,
      opciones.map(p=>[clave(p),p.nombre+' · '+p.w+' × '+p.h+' · '+clave(p).slice(0,7)]),'',id=>{
        const p=indice.get(id);
        const prev=reparado,valor=hueso?.pieza??v?.pieza;
        historial.at(-1).restaurar=()=>{
          if(hueso)hueso.pieza=valor;
          else if(v)v.pieza=valor;
          else f.vistas=[];
          reparado=prev;
        };
        if(hueso)hueso.pieza=id;
        else if(v)v.pieza=id;
        else f.vistas=[{k:'frente',w:p.w,h:p.h,pieza:id,puntos:[]}];
        reparado=true;controles();cargar();
        aviso.textContent='Cambio provisional. Selecciona la vista y pulsa Guardar. Cerrar descarta la reparación.';
      });
  }
  function catalogo(){
    const opcion=(ref,id)=>{
      const p=indice.get(id);if(!p)return;
      const b=btn(fuentes,etiqueta(ref),()=>agregar(capa(ref,ref.actor?3:e.capas.length?2:1)));
      if(!urls.has(id))urls.set(id,URL.createObjectURL(p.mini));
      const img=new Image();img.alt='';img.src=urls.get(id);b.prepend(img);
    };
    if(fuente==='Imagen')for(const p of fotos)opcion({pieza:clave(p)},clave(p));
    if(fuente==='Actor')for(const f of elenco){
      if(!f.vistas?.length){
        btn(fuentes,f.nombre+' · Crear vista',()=>reparar(f,null)).classList.add('reparar');
        continue;
      }
      for(const v of f.vistas){
        const motivo=estadoVista(v,indice);
        if(motivo)btn(fuentes,f.nombre+' · '+v.k+' · Reparar personaje · '+motivo,()=>reparar(f,v)).classList.add('reparar');
        else opcion({actor:f.id,vista:v.k},v.pieza);
      }
    }
    filtro.hidden=!pie.hidden||fuentes.childElementCount<4;
    if(fuente&&!fuentes.childElementCount)fuentes.textContent=fuente==='Actor'?'El elenco está vacío. Crea y guarda una ficha en Personajes.':'Importa una imagen en Piezas.';
  }
  function controles(){
    filtro.value="";filtro.hidden=true;
    for(const n of [tabs,tira,ajuste,fuentes])n.replaceChildren();
    for(const t of ['Capas','Cámara','Imagen','Actor'])btn(tabs,['Imagen','Actor'].includes(t)?'+ '+t:t,()=>{
      detener();modo=t;fuente=['Imagen','Actor'].includes(t)?t:'';
      if(t==='Cámara')tiempo=extremo==='inicio'?0:e.duracion;
      controles();pintar();
    },modo===t);
    if(modo==='Cámara'){
      for(const k of ['inicio','fin'])btn(tira,k==='inicio'?'Inicio':'Fin',()=>{
        detener();extremo=k;tiempo=k==='inicio'?0:e.duracion;controles();pintar();
      },extremo===k);
      btn(tira,'Duración '+e.duracion+' s',()=>elegir('Duración',
        [1,2,3,4,5,6,8,10,12,15,20,30,45,60,90].map(n=>[n,n+' s']),e.duracion,n=>{
          if(e.rotulos?.some(r=>r.hasta>n*1000)||(e.fundirEntrada||0)+(e.fundirSalida||0)>24*n){aviso.textContent="Acorta los subtítulos o fundidos antes de reducir la toma.";return}
          e.duracion=n;cursor.max=n;tiempo=extremo==='fin'?n:0;controles();cargar();
        }));
      for(const f of [-1,1])btn(ajuste,f===1?'Zoom +':'Zoom −',()=>{
        recordar();const p=e[extremo];p.z=limitar(p.z*1.12**f,.5,4);tiempo=extremo==='fin'?e.duracion:0;controles();pintar();
      });
      crear(ajuste,'small',Math.round(e[extremo].z*100)+'%');
      btn(ajuste,'Centrar',()=>{recordar();e[extremo]=centro();tiempo=extremo==='fin'?e.duracion:0;controles();pintar()});
    }else if(fuente)catalogo();
    else{
      for(const x of [...e.capas].sort((a,b)=>b.plano-a.plano)){
        const b=btn(tira,(x.visible?'':'○ ')+etiqueta(x),()=>{c=x;controles()},x===c);
        if(x===c)requestAnimationFrame(()=>{if(b.isConnected)tira.scrollLeft=b.offsetLeft-tira.offsetLeft});
      }
      if(c){
        btn(ajuste,planos[c.plano],()=>{
          recordar();const im=recursos?.get(c),dims=formatos[e.formato],s=im&&escala(c,...dims,im);
          c.plano=(c.plano+1)%planos.length;
          if(im)c.s=limitar(s/escala({...c,s:1},...dims,im),.05,8);
          controles();pintar();
        });
        for(const f of [-1,1])btn(ajuste,f===1?'＋':'−',()=>{recordar();c.s=limitar(c.s*1.1**f,.05,8);ayuda();pintar()});
        btn(ajuste,c.visible?'Ocultar':'Mostrar',()=>{recordar();c.visible=!c.visible;controles();cargar()});
        btn(ajuste,'Adelantar en plano',()=>{recordar();e.capas.splice(e.capas.indexOf(c),1);e.capas.push(c);controles();pintar()});
        btn(ajuste,'Centrar',()=>{recordar();c.x=c.y=0;pintar()});
        if(!c.actor&&c.pieza){
          const agTxt=c.agarre?(Math.round(c.agarre.x*100)+'%,'+Math.round(c.agarre.y*100)+'%'):'Centro';
          btn(ajuste,'Agarre · '+agTxt,()=>elegir('Pivote de agarre del objeto',[
            ['0.5_0.15','Asa superior (50 %, 15 %)'],
            ['0.5_0.5','Centro (50 %, 50 %)'],
            ['0.5_0.85','Base / mango inferior (50 %, 85 %)'],
            ['0.18_0.5','Borde izquierdo (18 %, 50 %)'],
            ['0.82_0.5','Borde derecho (82 %, 50 %)']
          ],'',val=>{
            const [ax,ay]=val.split('_').map(Number);
            c.agarre={x:ax,y:ay};controles();pintar();
          }));
          if(c.poseedor)btn(ajuste,'Soltar poseedor',()=>{recordar();delete c.poseedor;controles();pintar()});
        }
        if(c.actor){
          const pasoVoz=delta=>{
            recordar();
            const v=Math.round(limitar((Number(c.vozInicio)||0)+delta,0,Math.max(0,(Number(e.duracion)||6)-.5))*10)/10;
            if(v>0)c.vozInicio=v;else delete c.vozInicio;
            controles();cargar();
          };
          btn(ajuste,'Voz −',()=>pasoVoz(-.5));
          crear(ajuste,'small','Voz '+(Number(c.vozInicio)||0).toFixed(1)+'s');
          btn(ajuste,'Voz +',()=>pasoVoz(.5));
          const conSom=c.sombra!==false;
          btn(ajuste,'Sombra: '+(conSom?'Sí':'No'),()=>{recordar();if(conSom)c.sombra=false;else delete c.sombra;controles();pintar();},conSom);
          const actObj=elenco.find(x=>x.id===c.actor);
          const montaje=actObj?.vistas?.find(v=>v.k===c.vista)?.montaje;
          if(montaje?.activo){
            btn(ajuste,'2D · '+(c.movimiento2d||'Pose de la ficha'),()=>elegir('Movimiento',
              [['','Pose de la ficha'],...(montaje.movimientos??[]).map(x=>[x.nombre,x.nombre])],
              c.movimiento2d||'',id=>{
                recordar();if(id)c.movimiento2d=id;else delete c.movimiento2d;
                controles();cargar();
              }));
            const intsA=(e.interacciones||[]).filter(it=>it.a===c.actor||it.b===c.actor);
            btn(ajuste,'Interacciones ('+intsA.length+')',()=>{
              const objetivos=e.capas.filter(x=>x!==c&&x.visible).map(x=>{
                if(x.actor){const a2=elenco.find(z=>z.id===x.actor);return [x.actor,'Personaje · '+(a2?.nombre||'Actor')];}
                return [x.pieza,'Objeto · '+(indice.get(x.pieza)?.nombre||'Pieza')];
              });
              const ops=[];
              for(const [kT,lblT] of Object.entries(ETIQUETAS_INTERACCION))ops.push(['add:'+kT,'+ '+lblT]);
              intsA.forEach(it=>{
                const idxGlobal=(e.interacciones||[]).indexOf(it);
                ops.push(['del:'+idxGlobal,'Quitar: '+(ETIQUETAS_INTERACCION[it.tipo]||it.tipo)]);
              });
              elegir('Interacciones físicas',ops,'',sel=>{
                if(sel.startsWith('del:')){
                  const gi=Number(sel.slice(4));
                  if(e.interacciones&&gi>=0){e.interacciones.splice(gi,1);if(!e.interacciones.length)delete e.interacciones;}
                  controles();pintar();return;
                }
                const tipo=sel.slice(4);
                if(!objetivos.length){aviso.textContent='Añade otro personaje u objeto al escenario primero.';return;}
                elegir('¿Con quién / qué?',objetivos,'',destId=>{
                  e.interacciones=e.interacciones||[];
                  e.interacciones.push({tipo,a:c.actor,b:destId,inicio:0,fin:Number(e.duracion)||6,intensidad:1});
                  controles();pintar();
                });
              });
            });
          }else if(actObj?.malla3d?.activo){
            const en3d=c.usar3d!==false;
            btn(ajuste,en3d?'Motor: 3D':'Motor: 2D',()=>{recordar();c.usar3d=!en3d;controles();pintar();},en3d);
            if(en3d){
              const bib=listarBibliotecaCalibres();
              const nomCal=c.calibreId?(bib.find(x=>x.id===c.calibreId)?.nombre||c.calibreId):'Ficha';
              btn(ajuste,'Calibre: '+nomCal,()=>elegir('Calibre de movimiento',
                [['','Por defecto (ficha)'],...bib.map(x=>[x.id,x.nombre])],
                c.calibreId||'',id=>{if(id)c.calibreId=id;else delete c.calibreId;controles();pintar();}));
              const gTxt=(c.giroInicio!==undefined||c.giroFin!==undefined)?((c.giroInicio||0)+'°→'+(c.giroFin??c.giroInicio??0)+'°'):'Giro 360°';
              btn(ajuste,gTxt,()=>elegir('Giro 360° (Inicio → Fin)',[
                ['fijo','Fijo (0°)'],
                ['0_45','Frente → 3/4 (0°→45°)'],
                ['0_90','Frente → Perfil (0°→90°)'],
                ['0_180','Media vuelta (0°→180°)'],
                ['0_360','Giro completo (0°→360°)'],
                ['90_0','Perfil → Frente (90°→0°)']
              ],'',val=>{
                if(val==='fijo'){delete c.giroInicio;delete c.giroFin;}
                else{const [a,b]=val.split('_').map(Number);c.giroInicio=a;c.giroFin=b;}
                controles();pintar();
              }));
            }
          }
        }
        btn(ajuste,'Quitar',()=>{recordar();e.capas.splice(e.capas.indexOf(c),1);c=e.capas.at(-1);controles();cargar()});
      }
    }
    ayuda();
  }
  function seleccionar(x,limpiar=true){
    e=x;c=e.capas.at(-1);modo='Capas';fuente='';extremo='inicio';tiempo=0;
    if(limpiar)historial=[];deshacer.disabled=!historial.length;
    biblioteca.replaceChildren();
    for(const item of lista)btn(biblioteca,item.nombre,()=>seleccionar(item),e===item).classList.add('shot');
    btn(biblioteca,'+ Nuevo',()=>{
      if(lista.length>=40){aviso.textContent='Máximo 40 escenarios.';return}
      lista.push(nuevaEscena(lista.length+1));seleccionar(lista.at(-1));
    });
    const idxE=lista.indexOf(e);
    if(idxE>0)btn(biblioteca,'◀',()=>{[lista[idxE-1],lista[idxE]]=[lista[idxE],lista[idxE-1]];seleccionar(e,false);});
    if(idxE<lista.length-1)btn(biblioteca,'▶',()=>{[lista[idxE],lista[idxE+1]]=[lista[idxE+1],lista[idxE]];seleccionar(e,false);});
    btn(biblioteca,'Duplicar',()=>{
      if(lista.length>=40){aviso.textContent='Máximo 40 escenarios.';return}
      const cl={...structuredClone(e),id:nuevaEscena(lista.length+1).id,nombre:(e.nombre+' copia').slice(0,70)};
      lista.splice(idxE+1,0,cl);seleccionar(cl);
    });
    if(lista.length>1)btn(biblioteca,'Quitar',()=>{
      lista.splice(idxE,1);seleccionar(lista[Math.max(0,idxE-1)]);
    });
    cursor.max=Number(e.duracion)||6;cursor.value='0';reloj.textContent='0.0 / '+(Number(e.duracion)||6)+' s';actualizarCabecera();
    nombre.value=e.nombre;sincronizarTexto();tamano();controles();cargar();
  }
  cv.onpointerdown=ev=>{
    if(!pie.hidden||ocupado||!ev.isPrimary||!recursos||fuente||modo==='Capas'&&!c?.visible)return;
    recordar();cv.setPointerCapture(ev.pointerId);
    const cam=modo==='Cámara';
    if(cam)tiempo=extremo==='inicio'?0:e.duracion;
    const a=cam?e[extremo]:c;
    drag={id:ev.pointerId,a,x:a.x,y:a.y,u:ev.clientX,v:ev.clientY,f:cam?-1/a.z:1/proyectar(c,camara(e,tiempo),1,1).z,max:cam?3:5};
    pintar();
  };
  cv.onpointermove=ev=>{
    if(drag?.id!==ev.pointerId)return;
    const {a,x,y,u,v,f,max}=drag,b=cv.getBoundingClientRect();
    a.x=limitar(x+(ev.clientX-u)*f/b.width,-max,max);
    a.y=limitar(y+(ev.clientY-v)*f/b.height,-max,max);pintar();
  };
  cv.onlostpointercapture=()=>{drag=null};
  const claveTemporal='pyrorig:escenas:'+obra.id+':'+(obra.rev??0);
  const serializar=()=>JSON.stringify({lista,elenco:reparado?elenco:null});
  const inicial=serializar();
  let anterior=null,finalizado=false,temporizador;
  const indicador=crear(d,'small');
  function respaldo(){
    if(finalizado)return;
    try{
      const datos=serializar();
      if(datos===inicial&&anterior===null)return;
      if(localStorage.getItem(claveTemporal)!==anterior)throw Error('Conflicto');
      if(datos===anterior)return;
      if(datos===inicial){localStorage.removeItem(claveTemporal);anterior=null;indicador.textContent='';return}
      localStorage.setItem(claveTemporal,datos);anterior=datos;
      indicador.textContent='Borrador local · Pulsa Guardar para incluirlo en la obra';
    }catch{indicador.textContent='Sin respaldo automático. Guarda la obra antes de salir.'}
  }
  function programar(){
    clearTimeout(temporizador);
    temporizador=setTimeout(respaldo,350);
  }
  function terminar(){
    finalizado=true;
    try{if(anterior&&localStorage.getItem(claveTemporal)===anterior)localStorage.removeItem(claveTemporal)}catch{}
  }
  function opciones(titulo,acciones){
    const panel=crear(d,'dialog');panel.className='opciones foto-selector';
    crear(panel,'h2',titulo);
    for(const [texto,accion] of acciones)btn(panel,texto,()=>{panel.close();accion()});
    panel.onclose=()=>panel.remove();panel.showModal();
    return panel;
  }
  function pedirSalida(){
    if(ocupado)return;
    if(serializar()===inicial){terminar();d.close();return}
    respaldo();detener();
    opciones('Cambios sin guardar',[
      ['Seguir editando',()=>{}],['Guardar y cerrar',()=>salvar.click()],
      ['Descartar cambios',()=>{terminar();d.close()}]
    ]);
  }
  const eventos=['input','change','click','pointerup','keydown'];
  eventos.forEach(k=>d.addEventListener(k,programar,true));
  window.addEventListener('pagehide',respaldo);
  document.addEventListener('visibilitychange',respaldo);
  d.oncancel=ev=>{ev.preventDefault();pedirSalida()};
  d.onclose=()=>{
    clearTimeout(temporizador);
    eventos.forEach(k=>d.removeEventListener(k,programar,true));
    window.removeEventListener('pagehide',respaldo);
    document.removeEventListener('visibilitychange',respaldo);
    turno++;exportCtrl?.abort();exportCtrl=null;detener();for(const u of urls.values())URL.revokeObjectURL(u);recursos=null;voces=null;d.replaceChildren();d.onclose=d.oncancel=null};
  d.showModal();seleccionar(e);
  const elegido={png,webm:webmBtn,short:cortoWebmBtn,tar:tarBtn,archive:cortoTarBtn}[formatoInicial];
  if(elegido)elegido.classList.add('preferred');
  alternar(Boolean(elegido));
  try{
    const raw=localStorage.getItem(claveTemporal);
    if(raw){
      const copia=JSON.parse(raw);
      if(!Array.isArray(copia.lista)||!copia.lista.length)throw Error();
      anterior=raw;
      const panel=opciones('Hay una edición interrumpida',[
        ['Recuperar borrador',()=>{
          lista.splice(0,lista.length,...copia.lista);
          if(copia.elenco){
            for(const a of copia.elenco){
              const origA=(obra.elenco||[]).find(x=>x.id===a.id);
              for(const v of a.vistas||[]){
                if(v.rostro&&'voz' in v.rostro&&!(v.rostro.voz instanceof Blob)){
                  const origV=origA?.vistas?.find(x=>x.k===v.k)?.rostro?.voz;
                  if(origV instanceof Blob)v.rostro.voz=origV; else delete v.rostro.voz;
                }
              }
            }
            elenco.splice(0,elenco.length,...copia.elenco);reparado=true;
          }
          seleccionar(lista[0]);indicador.textContent='Borrador recuperado · Pulsa Guardar';
        }],
        ['Descartar borrador',()=>{localStorage.removeItem(claveTemporal);anterior=null}]
      ]);
      panel.oncancel=ev=>ev.preventDefault();
    }
  }catch{indicador.textContent='No se pudo leer el respaldo local.'}
}

