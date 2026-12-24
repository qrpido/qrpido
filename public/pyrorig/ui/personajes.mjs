import {evaluarPersonaje} from '../factory/progreso.mjs';
import {autoVincularPersonaje} from '../factory/autovincular.mjs';
import {vincular} from '../factory/geometria.mjs';
import {abrirMontaje} from './articulado.mjs';
import {actuar} from './actuacion.mjs';
import {editarCuerpo} from "./cuerpo.mjs";
import {abrirEscultor3D} from "./escultor3d.mjs";
import {abrirCalibrador} from "./calibrador.mjs";
import {editarRostro} from './rostro.mjs';
import {esqueleto} from './esqueleto.mjs';
import {$} from './dom.mjs';
import {nuevo,marcar} from '../factory/personajes.mjs';
import {pivotes,vistas} from '../factory/catalogo.mjs';
import {PLANTILLAS_RIG,crearRigUniversal} from '../factory/rig-universal.mjs';
import {crearMalla3D} from '../factory/malla3d.mjs';
import {crearADN,PRESETS_ADN} from '../factory/adn.mjs';

function boton(t,accion){
  const b=document.createElement('button');
  b.textContent=t;b.onclick=accion;
  return b;
}
function seleccionar(b,v){b.setAttribute('aria-pressed',String(v))}
function rotulo(s){return s.replace(/Del$/,' delantero').replace(/Tras$/,' trasero').replace('muneca','muñeca').replace('mandibula','mandíbula').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())}

export function montarElenco({leer,guardar,guardarPieza,reemplazarPieza}){
  const d=$('#elenco'),aviso=$('#avisoActor'),plano=$('#plano');
  let datos,f,angulo,indice,urls=[],ocupado=false;
  const vista=()=>f.vistas.find(v=>v.k===angulo);
  $('#montarN').onclick=()=>abrirMontaje(vista(),f.rigUniversal??vista().rigUniversal,datos.fotos,()=>{
    aviso.textContent=vista().montaje?.borrador?'Borrador aplicado sin piezas. Guarda el personaje para conservarlo.':'Montaje actualizado. Guarda el personaje.';pintarProgreso();
  },datos.lista.filter(x=>x.id!==f.id).concat(f),f.boca==='hocico',f.adn||null,guardarPieza?p=>guardarPieza(datos.id,p):null);
  $('#caraAbrir').onclick=()=>editarRostro(vista(),datos.fotos,f.boca==='hocico',()=>{aviso.textContent='Rostro aplicado. Guarda el personaje.';pintarProgreso()});
  $('#actuarAbrir').onclick=()=>actuar(vista(),datos.fotos,f.boca==='hocico',()=>{aviso.textContent='Actuación aplicada. Guarda el personaje.'},aviso);
  $("#cuerpoAbrir").onclick=()=>{const v=vista();if(v&&f?.rigUniversal)v.rigUniversal=f.rigUniversal;editarCuerpo(v,datos.fotos,()=>{aviso.textContent="Movimiento aplicado. Guarda el personaje."});};
  if($("#escultor3dAbrir"))$("#escultor3dAbrir").onclick=()=>abrirEscultor3D(f,datos.fotos,m=>{aviso.textContent="Malla 2.5D/3D aplicada ("+(m.modoRender==="ps1_3d"?"Modo B PS1 3D":"Modo A 2D limpio")+"). Guarda el personaje.";});
  if($("#calibradorAbrir"))$("#calibradorAbrir").onclick=()=>abrirCalibrador(f,datos.fotos,(act,cal)=>{aviso.textContent="Calibre \""+cal.nombre+"\" aplicado"+(act.capaBaseId?" (mezclado)":"")+". Guarda el personaje.";});
  function liberar(){for(const url of urls)URL.revokeObjectURL(url);urls=[]}
  function imagen(blob){const u=URL.createObjectURL(blob);urls.push(u);return u}
  d.onclose=()=>{liberar();datos=f=null};
  d.oncancel=e=>{if(ocupado)e.preventDefault()};
  $('#salFicha').onclick=()=>{if(!ocupado)d.close()};
  $('#abrirElenco').onclick=async()=>{
    if(ocupado)return;
    ocupado=true;
    try{
      datos=await leer();
      aviso.textContent='';$('#reparto').hidden=false;$('#ficha').hidden=true;
      const idxFotos=new Map((datos.fotos||[]).map(x=>[x.clave||x.sha,x]));
      const rotuloRep=p=>{const ev=evaluarPersonaje(p,idxFotos);return p.nombre+' · '+p.vistas.length+' vistas · '+ev.porcentaje+'%';};
      $('#reparto').replaceChildren(boton('+ Crear personaje',()=>editar(nuevo())),
        ...datos.lista.map(p=>boton(rotuloRep(p),()=>editar(structuredClone(p)))));
      d.showModal();
    }catch(e){$('#progress').textContent=e.message}finally{ocupado=false}
  };
  function boca(k){
    f.boca=k;
    for(const t of ['plana','hocico'])seleccionar($('#'+t),k===t);
    $('#guiaBoca').textContent=k==='hocico'?'Conserva la trufa fija y separa la mandíbula móvil.':'Usa la misma referencia para todas las formas de la boca.';pintarProgreso();
  }
  for(const t of ['plana','hocico'])$('#'+t).onclick=()=>boca(t);
  function pestana(mapa){
    $('#identidad').hidden=mapa;$('#vistasActor').hidden=!mapa;
    seleccionar($('#datosFicha'),!mapa);seleccionar($('#mapaFicha'),mapa);
    if(mapa)dibujar();
  }
  $('#datosFicha').onclick=()=>pestana(false);
  $('#mapaFicha').onclick=()=>pestana(true);
  const camposRig=[['cabezas','Cabezas',1,8],['brazos','Brazos',0,12],['piernas','Piernas',0,12],['colas','Colas',0,8],['tentaculos','Tentáculos',0,12],['alas','Alas',0,8],['cuernos','Cuernos',0,8]];
  const nombresPlantilla={humano:'Humano',antropomorfico:'Antropomórfico',cuadrupedo:'Cuadrúpedo',angel_demonio:'Ángel / Demonio'};
  let rigBox=null;
  const sty=(el,s)=>{if(el&&el.style)el.style.cssText=s;};
  function pintarConstructorRig(){
    const idHost=$('#identidad');if(!idHost||!f||typeof idHost.append!=='function')return;
    let box=rigBox||(typeof idHost.querySelector==='function'?idHost.querySelector('#rigUniversalBox'):null);
    if(!box){
      box=document.createElement('section');box.id='rigUniversalBox';
      sty(box,'margin-top:10px;padding:10px;border:1px solid rgba(255,255,255,.12);border-radius:12px;display:grid;gap:8px');
      idHost.append(box);rigBox=box;
    }
    const rig=f.rigUniversal||crearRigUniversal('humano');
    const r=rig.receta;
    const head=document.createElement('div');
    sty(head,'display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap');
    const tit=document.createElement('strong');tit.textContent='Esqueleto Universal';
    const res=document.createElement('small');
    res.textContent=rig.huesos.length+' huesos · '+Object.keys(rig.cabezasFaciales).length+' cabeza(s)';
    head.append(tit,res);

    const filaPl=document.createElement('div');
    sty(filaPl,'display:flex;gap:6px;flex-wrap:wrap');
    for(const [k,lbl] of Object.entries(nombresPlantilla)){
      const b=boton(lbl,()=>{f.rigUniversal=crearRigUniversal(k);pintarConstructorRig()});
      seleccionar(b,r.plantilla===k);filaPl.append(b);
    }

    const grid=document.createElement('div');
    sty(grid,'display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:6px');
    for(const [k,lbl,min,max] of camposRig){
      const row=document.createElement('div');
      sty(row,'display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.04)');
      const s=document.createElement('span');s.textContent=lbl+': '+r[k];sty(s,'white-space:nowrap;overflow-wrap:normal');
      const ctl=document.createElement('span');sty(ctl,'display:flex;gap:4px');
      const bM=boton('−',()=>{const n=Math.max(min,r[k]-1);f.rigUniversal=crearRigUniversal({...r,plantilla:'personalizado',[k]:n});pintarConstructorRig()});
      const bP=boton('+',()=>{const n=Math.min(max,r[k]+1);f.rigUniversal=crearRigUniversal({...r,plantilla:'personalizado',[k]:n});pintarConstructorRig()});
      bM.disabled=r[k]<=min;bP.disabled=r[k]>=max;
      ctl.append(bM,bP);row.append(s,ctl);grid.append(row);
    }
    const adnBox=document.createElement('div');
    sty(adnBox,'display:grid;gap:6px;margin-top:4px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08)');
    const adnHead=document.createElement('div');
    sty(adnHead,'display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap');
    const adnTit=document.createElement('strong');adnTit.textContent='ADN de Movimiento (2D articulado)';
    const adnSub=document.createElement('small');adnSub.textContent=f.adn?.preset?('Perfil: '+f.adn.preset):'Perfil: neutro';
    adnHead.append(adnTit,adnSub);
    const adnCur=f.adn?crearADN(f.adn):crearADN('neutro');
    const filaPresets=document.createElement('div');
    sty(filaPresets,'display:flex;gap:5px;flex-wrap:wrap');
    for(const [pk,plbl] of [['neutro','Neutro'],['seguro','Seguro (Fernando)'],['nervioso','Nervioso'],['cansado','Cansado'],['dramatico','Dramático']]){
      const bp=boton(plbl,()=>{f.adn=crearADN(pk);pintarConstructorRig();});
      seleccionar(bp,(f.adn?.preset||'neutro')===pk);
      filaPresets.append(bp);
    }
    const gridAdn=document.createElement('div');
    sty(gridAdn,'display:grid;grid-template-columns:repeat(auto-fill,minmax(165px,1fr));gap:6px');
    for(const [ak,albl] of [['energia','Energía'],['seguridad','Seguridad'],['expresividad','Expresividad'],['rigidez','Rigidez'],['gesticulacion','Gestos'],['amplitudPaso','Paso']]){
      const row=document.createElement('div');
      sty(row,'display:flex;align-items:center;justify-content:space-between;gap:4px;padding:4px 8px;border-radius:8px;background:rgba(255,255,255,.04)');
      const s=document.createElement('span');s.textContent=albl+': '+adnCur[ak];sty(s,'white-space:nowrap;overflow-wrap:normal');
      const ctl=document.createElement('span');sty(ctl,'display:flex;gap:4px');
      const bM=boton('−',()=>{f.adn=crearADN({...adnCur,preset:'personalizado',[ak]:Math.max(0,adnCur[ak]-5)});pintarConstructorRig();});
      const bP=boton('+',()=>{f.adn=crearADN({...adnCur,preset:'personalizado',[ak]:Math.min(100,adnCur[ak]+5)});pintarConstructorRig();});
      bM.disabled=adnCur[ak]<=0;bP.disabled=adnCur[ak]>=100;
      ctl.append(bM,bP);row.append(s,ctl);gridAdn.append(row);
    }
    adnBox.append(adnHead,filaPresets,gridAdn);

    const filaMotor=document.createElement('div');
    sty(filaMotor,'display:flex;gap:6px;flex-wrap:wrap;margin-top:4px;padding-top:6px;border-top:1px solid rgba(255,255,255,.08)');
    const es3d=Boolean(f.malla3d?.activo);
    const b2d=boton('Principal: 2D articulado / 2.5D',()=>{if(f.malla3d)f.malla3d.activo=false;pintarConstructorRig();});
    const b3d=boton('Complementario: 3D PS1',()=>{if(!f.malla3d)f.malla3d=crearMalla3D({activo:true,modoRender:'ps1_3d'});else f.malla3d.activo=true;pintarConstructorRig();});
    seleccionar(b2d,!es3d);seleccionar(b3d,es3d);
    filaMotor.append(b2d,b3d);
    box.replaceChildren(head,filaPl,grid,adnBox,filaMotor);
  }
  let progBox=null;
  function pintarProgreso(){
    const host=$('#ficha');
    if(!host||!f||typeof host.prepend!=='function')return;
    let box=progBox||(typeof host.querySelector==='function'?host.querySelector('#progresoActor'):null);
    if(!box){
      box=document.createElement('section');box.id='progresoActor';
      host.prepend(box);progBox=box;
    }
    const idxFotos=datos?.fotos?new Map(datos.fotos.map(x=>[x.clave||x.sha,x])):null;
    const ev=evaluarPersonaje(f,idxFotos);
    const cab=document.createElement('div');cab.className='prog-cab';
    const tit=document.createElement('strong');tit.textContent='Avance del personaje';
    const pct=document.createElement('span');pct.textContent=ev.etiqueta;
    cab.append(tit,pct);
    const barra=document.createElement('div');barra.className='prog-barra';
    const relleno=document.createElement('i');if(relleno.style)relleno.style.width=ev.porcentaje+'%';
    barra.append(relleno);
    const pasos=document.createElement('div');pasos.className='prog-pasos';
    for(const p of ev.pasos){
      const chip=document.createElement('span');chip.className='prog-chip';
      chip.setAttribute('data-ok',String(p.completo));
      chip.textContent=(p.completo?'✓ ':'')+p.nombre+' · '+p.pct+'/'+p.max+'%';
      pasos.append(chip);
    }
    const nota=document.createElement('small');nota.className='prog-falta';
    nota.textContent=ev.listo?'Personaje completo al 100 % para producción.':('Pendiente: '+ev.faltantes[0]);
    const barAcc=document.createElement('div');barAcc.className='prog-acc';
    const bAuto=boton('Auto-vincular por nombre',async()=>{
      if(ocupado||!f||!datos)return;
      ocupado=true;bAuto.disabled=true;
      try{
        let r=autoVincularPersonaje(f,datos.fotos,{vistaObjetivo:angulo||'frente'});
        if(r.faltanRigFacial.length&&typeof reemplazarPieza==='function'){
          for(const pSinRig of r.faltanRigFacial){
            const copia={...pSinRig};
            await vincular(copia,{fuente:pSinRig.sha,corte:{x:0,y:0,w:pSinRig.w,h:pSinRig.h},pivote:{x:Math.floor(pSinRig.w/2),y:Math.floor(pSinRig.h/2)}});
            await reemplazarPieza(datos.id,copia);
            const idxArr=datos.fotos.indexOf(pSinRig);
            if(idxArr>=0)datos.fotos[idxArr]=copia;
          }
          r=autoVincularPersonaje(f,datos.fotos,{vistaObjetivo:angulo||'frente'});
        }
        aviso.textContent='Auto-vinculado: '+r.resumen+'. Pulsa Guardar personaje.';
        pintarProgreso();
        if(!$('#vistasActor').hidden)dibujar();
      }catch(e){aviso.textContent='Auto-vincular: '+(e?.message||e);}
      finally{ocupado=false;bAuto.disabled=false;}
    });
    bAuto.id='autoVincularBtn';
    const bLista=boton('← Lista de personajes',()=>{if(!ocupado){$('#reparto').hidden=false;$('#ficha').hidden=true;}});
    barAcc.append(bAuto,bLista);
    box.replaceChildren(cab,barra,pasos,nota,barAcc);
    if(typeof window!=='undefined'){
      const st={modulo:'personajes',personaje:f?.nombre||'',vista:angulo||'',progresoPct:ev.porcentaje,frame:0,escena:''};
      window.PYRORIG_STATE=st;window.GEOKATU_APP_CONTEXT=()=>st;
    }
  }
  function editar(p){
    f=p;angulo=f.vistas[0]?.k||vistas[0];indice=0;
    $('#actorNombre').value=f.nombre;$('#rasgos').value=f.rasgos;
    $('#reparto').hidden=true;$('#ficha').hidden=false;
    boca(f.boca);pintarConstructorRig();pintarProgreso();pestana(false);
  }
  function dibujar(){
    const modelo=$('#modelo');
    modelo.style.visibility='hidden';modelo.removeAttribute('src');
    $('#puntos').replaceChildren();
    liberar();
    $('#angulos').replaceChildren(...vistas.map(k=>{
      const b=boton(rotulo(k)+(f.vistas.some(v=>v.k===k)?' •':''),()=>{angulo=k;dibujar()});
      seleccionar(b,k===angulo);return b;
    }));
    const activo=$('#angulos').querySelector('[aria-pressed=true]');
    if(activo)$('#angulos').scrollLeft=activo.offsetLeft-$('#angulos').offsetLeft-12;
    const v=vista(),lista=$('#elegirFoto');
    lista.hidden=!!v;$('#colocar').hidden=!v;$('#opcionesP').hidden=true;
    lista.replaceChildren();
    if(!v){
      if(!datos.fotos.length)lista.textContent='Guarda tu ficha y añade una imagen en Piezas.';
      else for(const p of datos.fotos){
        const etiquetaLimpia=String(p.nombre||'').replace(/\.(png|jpe?g|webp)$/i,'')||p.nombre;
        const b=boton(etiquetaLimpia,()=>{
          f.vistas.push({k:angulo,pieza:p.clave||p.sha,w:p.w,h:p.h,puntos:[]});pintarProgreso();dibujar();
        });
        b.title=p.nombre;
        const img=new Image();img.alt='';img.onerror=()=>{img.onerror=null;img.src=imagen(p.original)};
        img.src=imagen(p.mini?.size?p.mini:p.original);b.prepend(img);lista.append(b);
      }
      return;
    }
    const foto=datos.fotos.find(p=>(p.clave||p.sha)===v.pieza);
    if(!foto){aviso.textContent='Referencia ausente. Desvincula la vista y elige otra imagen.';return}
    const url=imagen(foto.original);
    modelo.src=url;
    modelo.decode().then(()=>{if(modelo.src===url)modelo.style.visibility='visible'})
      .catch(()=>{if(modelo.src===url)aviso.textContent='Imagen ilegible.'});
    pintar();
  }
  function pintar(){
    const v=vista(),k=pivotes[indice];
    $('#articulacion').textContent=rotulo(k)+' ▾';
    $('#leyenda').textContent=v.puntos.length+' / '+pivotes.length+' · Toca la imagen o arrastra para ajustar.';
    $('#quitarP').disabled=!v.puntos.some(p=>p.k===k);
    $('#puntos').replaceChildren(esqueleto(v),...v.puntos.map(p=>{
      const i=document.createElement('i');i.className=p.k===k?'activo':'';
      i.style.left=(p.x+.5)*100/v.w+'%';i.style.top=(p.y+.5)*100/v.h+'%';return i;
    }));
  }
  function elegir(i){indice=(i+pivotes.length)%pivotes.length;$('#opcionesP').hidden=true;pintar()}
  $('#pAnterior').onclick=()=>elegir(indice-1);
  $('#pProximo').onclick=()=>elegir(indice+1);
  $('#articulacion').onclick=()=>{
    const l=$('#opcionesP');l.hidden=!l.hidden;
    l.replaceChildren(...pivotes.map((k,i)=>boton((vista().puntos.some(p=>p.k===k)?'✓ ':'')+rotulo(k),()=>elegir(i))));
  };
  function mover(e){
    const r=plano.getBoundingClientRect();
    if(!r.width||!r.height)return;
    const lim=n=>Math.max(0,Math.min(1,n));
    marcar(vista(),pivotes[indice],lim((e.clientX-r.left)/r.width),lim((e.clientY-r.top)/r.height));pintar();pintarProgreso();
  }
  plano.onpointerdown=e=>{if(e.isPrimary&&e.button===0){plano.setPointerCapture(e.pointerId);mover(e)}};
  plano.onpointermove=e=>{if(plano.hasPointerCapture(e.pointerId))mover(e)};
  $('#quitarP').onclick=()=>{const v=vista();v.puntos=v.puntos.filter(p=>p.k!==pivotes[indice]);pintar();pintarProgreso()};
  $('#soltar').onclick=()=>{f.vistas=f.vistas.filter(v=>v.k!==angulo);pintarProgreso();dibujar()};
  $('#guardarActor').onclick=async()=>{
    if(ocupado)return;
    f.nombre=$('#actorNombre').value.trim();f.rasgos=$('#rasgos').value.trim();
    ocupado=true;$('#ficha').inert=true;
    try{
      const lista=datos.lista.filter(x=>x.id!==f.id);
      const siguiente=[...lista,structuredClone(f)];
      datos.rev=await guardar(datos.id,datos.rev,siguiente);
      datos.lista=siguiente;
      aviso.textContent='Personaje guardado · '+f.nombre;
      const idxF=new Map((datos.fotos||[]).map(x=>[x.clave||x.sha,x]));
      $('#reparto').replaceChildren(boton('+ Crear personaje',()=>editar(nuevo())),
        ...siguiente.map(p=>boton(p.nombre+' · '+p.vistas.length+' vistas · '+evaluarPersonaje(p,idxF).porcentaje+'%',()=>editar(structuredClone(p)))));
      pintarProgreso();
      $('#reparto').hidden=false;
    }catch(e){aviso.textContent=e.message}
    finally{ocupado=false;$('#ficha').inert=false}
  };
}
