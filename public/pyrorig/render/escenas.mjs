import {ambienteCine,separarFondo,acabadoOptico,medirCabeza,encuadrar,iluminar} from './fotografia.mjs';
import {inspeccionarMontaje} from '../factory/integridad.mjs';
import {validarMontaje,conMovimiento} from '../factory/articulado.mjs';
import {pintarMontaje} from './articulado.mjs';
import {resolverInteraccionesEscena} from '../factory/interacciones.mjs';
import {estimarSueloMontaje,referenciaSombraMontaje} from '../factory/organico.mjs';
import {resolverCamaraCine,tiempoCuantizado,dibujarSombraContacto,aplicarIluminacionEscena} from '../factory/cine.mjs';
import {opacidadNegro,textoEn} from '../core/montaje.mjs';
import {formatos,limitar} from '../core/escenas.mjs';
import {prepararMarcha} from './marcha.mjs';
import {medirSuela,puntos,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {interpretar} from './actuacion.mjs';
import {inicial} from '../factory/actuacion.mjs';
import {dibujarCuerpo,dibujarRigUniversal} from './cuerpo.mjs';
import {componer} from './rostro.mjs';
import {renderizarMalla3D} from './malla3d.mjs';
import {mezclarCalibres3D,evaluarSecuenciaCalibres3D,obtenerCalibrePorId} from '../factory/calibres.mjs';
import {solapa} from '../factory/rostro.mjs';

export function camara(e,t){
  const u=limitar(t/e.duracion,0,1),f=u*u*(3-2*u);
  const valor=k=>e.inicio[k]+(e.fin[k]-e.inicio[k])*f;
  return {x:valor('x'),y:valor('y'),z:valor('z')};
}
export function proyectar(c,p,w,h){
  const d=[.08,.32,.65,1,1.35][c.plano],z=p.z**d;
  return {x:w*(.5+(c.x-p.x*d)*z),y:h*(.5+(c.y-p.y*d)*z),z};
}
export function escala(c,w,h,im){
  return c.s*(c.actor?h*.68/im.h:c.plano<=1?Math.max(w/im.w,h/im.h):.62*Math.min(w/im.w,h/im.h));
}
export async function prepararEscena(e,elenco,fotos,vigente=()=>true,pistasVoz=null,decodificadas=new Map()){
  const idx=new Map(fotos.map(f=>[f.clave||f.sha,f])),imgs=new Map(),recursos=new Map();
  async function cargar(id){
    if(!vigente())throw Error('Cambio de escena');
    if(imgs.has(id))return imgs.get(id);
    if(decodificadas.has(id)){
      const f=decodificadas.get(id);imgs.set(id,f);return f;
    }
    const p=idx.get(id);
    if(!p)throw Error('Falta una pieza. Abre + Actor para revisar las referencias.');
    const img=new Image(),url=URL.createObjectURL(p.original);
    try{img.src=url;await img.decode()}finally{URL.revokeObjectURL(url)}
    const f={p,img,piv:p.rig?.pivote,rig:p.rig};imgs.set(id,f);decodificadas.set(id,f);return f;
  }
  for(const c of e.capas){
    if(!c.visible)continue;
    if(!c.actor){
      const {p,img}=await cargar(c.pieza);
      recursos.set(c,{w:p.w,h:p.h,dibujar:ctx=>ctx.drawImage(img,0,0,p.w,p.h)});continue;
    }
    const f=elenco.find(x=>x.id===c.actor),v=f?.vistas.find(x=>x.k===c.vista);
    if(!v)throw Error('Falta el actor o la vista '+c.vista+'. Revisa el elenco.');
    const r=v.rostro;
    if(v.montaje?.activo){
      validarMontaje(v.montaje,idx);
      const clip=v.montaje.movimientos?.find(x=>x.nombre===c.movimiento2d);
      if(c.movimiento2d&&!clip)throw Error('Falta el movimiento '+c.movimiento2d+' de '+f.nombre);
      const m=conMovimiento(v.montaje,clip);
      for(const b of m.huesos){
        if(b.pieza)await cargar(b.pieza);
        if(b.manos)for(const pid of Object.values(b.manos))if(pid)await cargar(pid);
      }
      const activos=new Set();
      for(const b of [...m.huesos].reverse())if(b.pieza||activos.has(b.id)){
        activos.add(b.id);activos.add(b.padre);
      }
      const movimiento=m.huesos.some(b=>activos.has(b.id)&&b.claves.some(k=>k.a!==b.claves[0].a))||Boolean(m.organico?.activo&&(m.organico.micro??0)>0);
      const avisosCara=[];
      if(!movimiento)avisosCara.push(f.nombre+' · Montaje sin variación de pose.');
      const facial=r&&Object.keys(r.capas||{}).length>0;
      if(facial){
        if(!m.huesos.some(b=>b.id===(m.cabezaFacial??'cabeza_1')&&b.pieza))avisosCara.push(f.nombre+' · Falta la cabeza elegida para el rostro.');
        const {trufa_fija:tr,mandibula_mascara:ma}=r.zonas||{};
        if(f.boca==='hocico'&&(!tr||!ma||solapa(tr,ma)))avisosCara.push(f.nombre+' · Revisa trufa y mandíbula.');
        for(const ref of Object.values(r.capas)){
          const item=await cargar(ref.pieza);
          if(item.p.sha!==ref.sha)throw Error('Pieza facial desactualizada en '+f.nombre);
        }
      }
      const sueloLocalY=estimarSueloMontaje(m,v.w,v.h,f.adn);
      const integridad=inspeccionarMontaje(m,imgs,v.w,v.h);
      avisosCara.push(...integridad.problemas.map(x=>f.nombre+" · "+x));
      const pistaC=pistasVoz?.get(c)||null;
      const tieneVozC=Boolean(pistaC||r?.voz);
      const textoC=pistaC?.desdeCapa?(pistaC.texto||''):(r?.actuacion?.texto||'');
      recursos.set(c,{w:v.w,h:v.h,cabeza:medirCabeza(v,m,imgs),montaje:m,integridad,adn:f.adn||null,sueloLocalY,auditoria:{actor:f.nombre,avisosCara,tieneVoz:tieneVozC,
        textoSinVoz:Boolean(textoC.trim()&&!tieneVozC)},
        dibujar(ctx,t,opts={}){
          const tVoz=opts?.tVoz??t;
          const pV=pistasVoz?.get(c)||null;
          const actC=pV?.desdeCapa?{...(r?.actuacion||inicial()),texto:pV.texto??'',acentoVoz:pV.acentoVoz??r?.actuacion?.acentoVoz,intenciones:pV.intenciones??r?.actuacion?.intenciones}:(r?.actuacion||inicial());
          const cara=facial&&interpretar(actC,r.capas,tVoz,pV);
          const inter=opts?.interaccion||null;
          const extrasCara=cara?{coarticulacion:cara.coarticulacion,miradaObjetivo:inter?.miradaObjetivo||null}:null;
          pintarMontaje(ctx,m,v.w,v.h,t,imgs,cara?dest=>componer(dest,v,r,imgs,cara.boca,cara.ojos,f.boca==='hocico',cara.cejas,false,cara.pose||null,m.mandibula,extrasCara):null,{adn:f.adn,restricciones:inter?.restricciones||null});
        }});
      continue;
    }
    const {img}=await cargar(v.pieza);
    for(const a of Object.values(r?.capas||{}))await cargar(a.pieza);
    let motor;
    if(v.cuerpo&&Object.keys(v.cuerpo.capas).length){
      const suelas={};
      for(const [k,a] of Object.entries(v.cuerpo.capas)){
        const pieza=await cargar(a.pieza);
        if(['pieDel','pieTras'].includes(k)){const anc=resolverAnclajeCapa(v,puntos(v),k,'tobillo'+k.slice(3),a,pieza);suelas[k.slice(3)]=medirSuela(pieza.img,pieza.p,anc.piv.y)*a.s;}
      }
      motor=prepararMarcha(v,v.cuerpo,suelas);
    }
    const rigU=v.rigUniversal||f.rigUniversal;
    const recU=rigU?.receta||{};
    const esCriatura=Boolean(rigU?.huesos&&(recU.plantilla!=='humano'||recU.cabezas>1||recU.colas>0||recU.alas>0||recU.tentaculos>0||recU.brazos!==2||recU.piernas!==2));
    const rigFaltantes=(esCriatura&&!motor)
      ?rigU.huesos.filter(b=>{const cp=v.cuerpo?.capas?.[b.id];return !cp||!imgs.has(cp.pieza);}).map(b=>b.id)
      :[];
    const avisosCara=[];
    if(r){
      const {trufa_fija:tz,mandibula_mascara:mz}=r.zonas||{};
      if(f.boca==='hocico'&&(!tz||!mz))avisosCara.push(f.nombre+': define trufa y mandíbula para hocico.');
      else if(solapa(mz,tz))avisosCara.push(f.nombre+': trufa y mandíbula se solapan.');
      for(const [kC,refC] of Object.entries(r.capas||{})){
        const imC=imgs.get(refC.pieza);
        if(!imC||imC.p.sha!==refC.sha)avisosCara.push(f.nombre+': capa facial ausente ('+kC+').');
      }
    }
    const vistasImg3d=new Map();
    if(f.malla3d?.activo){
      for(const vv of (f.vistas||[])){try{const ld=await cargar(vv.pieza);vistasImg3d.set(vv.k,ld.img);}catch{}}
    }
    const pistaCl=pistasVoz?.get(c)||null;
    const tieneVozCl=Boolean(pistaCl||r?.voz);
    const textoCl=pistaCl?.desdeCapa?(pistaCl.texto||''):(r?.actuacion?.texto||'');
    const auditoria={actor:f.nombre,rigFaltantes,avisosCara,tieneVoz:tieneVozCl,textoSinVoz:Boolean(textoCl.trim()&&!tieneVozCl)};
    recursos.set(c,{w:v.w,h:v.h,cabeza:medirCabeza(v),auditoria,dibujar(ctx,t,opts={}){
      const usarMotor3d=Boolean(f.malla3d?.activo&&c.usar3d!==false);
      if(usarMotor3d){
        let mallaFrame=f.malla3d;
        const act3d=f.actuacion3d;
        if(c.secuencia?.length){
          mallaFrame=evaluarSecuenciaCalibres3D(f.malla3d,c.secuencia,t);
        }else if(c.calibreId){
          const capas=[];
          if(act3d?.capaBaseId){const cb=obtenerCalibrePorId(act3d.capaBaseId);if(cb)capas.push({calibre:cb,peso:1});}
          const cEsc=obtenerCalibrePorId(c.calibreId);
          if(cEsc)capas.push({calibre:cEsc,peso:1});
          if(capas.length)mallaFrame=mezclarCalibres3D(f.malla3d,capas,t);
        }else if(act3d?.secuencia?.length){
          mallaFrame=evaluarSecuenciaCalibres3D(f.malla3d,act3d.secuencia,t);
        }else if(act3d?.calibreInline||act3d?.calibreId){
          const capas=[];
          if(act3d.capaBaseId){const cb=obtenerCalibrePorId(act3d.capaBaseId);if(cb)capas.push({calibre:cb,peso:1});}
          const cPrin=act3d.calibreInline||obtenerCalibrePorId(act3d.calibreId);
          if(cPrin)capas.push({calibre:cPrin,peso:1});
          if(capas.length)mallaFrame=mezclarCalibres3D(f.malla3d,capas,t);
        }
        const uG=limitar(t/Math.max(0.1,Number(e.duracion)||6),0,1);
        const fG=uG*uG*(3-2*uG);
        const gIni=c.giroInicio!==undefined?Number(c.giroInicio):(Number(f.malla3d.anguloY)||0);
        const gFin=c.giroFin!==undefined?Number(c.giroFin):gIni;
        const yawT=gIni+(gFin-gIni)*fG;
        const pV3=pistasVoz?.get(c)||null;
        const act3=pV3?.desdeCapa?{...(r?.actuacion||inicial()),texto:pV3.texto??'',acentoVoz:pV3.acentoVoz??r?.actuacion?.acentoVoz,intenciones:pV3.intenciones??r?.actuacion?.intenciones}:(r?.actuacion||inicial());
        const cara=r&&{...interpretar(act3,r.capas,opts?.tVoz??t,pV3),hocico:f.boca==='hocico',miradaObjetivo:opts?.interaccion?.miradaObjetivo};
        const onCabeza=cara?(ctx3,cab)=>{
          if(!cab?.rostroVisible)return;
          const pCab=v.puntos?.find(q=>q.k==='cabeza_pivote')||{x:v.w*.5,y:v.h*.22};
          ctx3.save();
          ctx3.translate(cab.x,cab.y);
          if(cab.espejo)ctx3.scale(-1,1);
          const scR=Math.max(0.35,Math.min(1.6,cab.s||1));
          ctx3.scale(scR,scR);
          ctx3.translate(-pCab.x,-pCab.y);
          componer(ctx3,v,r,imgs,cara.boca,cara.ojos,cara.hocico,cara.cejas,false,cara.pose||null,0,cara);
          ctx3.restore();
        }:null;
        renderizarMalla3D(ctx,mallaFrame,v.w,v.h,{yawDeg:yawT,vistasImg:vistasImg3d,modo:f.malla3d.modoRender,mostrarMalla:false,mostrarNodos:false,salida:Boolean(opts?.salida),onCabeza});
        return;
      }
      const soloSalida=Boolean(opts?.salida);
      const pV2=pistasVoz?.get(c)||null;
      const act2=pV2?.desdeCapa?{...(r?.actuacion||inicial()),texto:pV2.texto??'',acentoVoz:pV2.acentoVoz??r?.actuacion?.acentoVoz,intenciones:pV2.intenciones??r?.actuacion?.intenciones}:(r?.actuacion||inicial());
      const cara=r&&{...interpretar(act2,r.capas,opts?.tVoz??t,pV2),hocico:f.boca==='hocico',miradaObjetivo:opts?.interaccion?.miradaObjetivo};
      if(motor)dibujarCuerpo(ctx,v,v.cuerpo,motor,t,imgs,false,cara,true);
      else if(cara)componer(ctx,v,r,imgs,cara.boca,cara.ojos,cara.hocico,cara.cejas,true,cara.pose||null,0,cara);
      else ctx.drawImage(img,0,0,v.w,v.h);
      if(esCriatura&&!motor){
        dibujarRigUniversal(ctx,rigU,v.w,v.h,t,{accion:v.cuerpo?.accion||'caminar',ritmo:v.cuerpo?.ritmo||1,capas:v.cuerpo?.capas,imagenes:imgs,guia:!soloSalida,salida:soloSalida});
      }
    }});
  }
  return recursos;
}
export function auditarEscenaSalida(e,recursos,voces=null){
  const avisos=[],rigFaltantes=[],avisosCara=[];
  let tieneVoz=Boolean(voces?.buffers?.length||voces?.clips?.length);
  for(const c of (e?.capas||[])){
    if(!c.visible)continue;
    const aud=recursos?.get?.(c)?.auditoria;
    if(!aud)continue;
    if(aud.tieneVoz)tieneVoz=true;
    if(aud.rigFaltantes?.length){
      rigFaltantes.push({actor:aud.actor,huesos:aud.rigFaltantes});
      avisos.push(aud.actor+': faltan piezas de esqueleto universal ('+aud.rigFaltantes.slice(0,4).join(', ')+(aud.rigFaltantes.length>4?'…':'')+').');
    }
    for(const a of (aud.avisosCara||[])){avisosCara.push(a);avisos.push(a);}
    if(aud.textoSinVoz)avisos.push(aud.actor+': tiene diálogo escrito sin pista de voz.');
  }
  return {ok:avisos.length===0,avisos,rigFaltantes,avisosCara,tieneVoz};
}
export function prepararInstante(e,recursos,t){
  const [w,h]=formatos[e.formato],p=resolverCamaraCine(e,t,camara(e,t));
  const tAct=tiempoCuantizado(t,e.cine?.fpsActuacion||24);

  const orden=[...e.capas].filter(c=>c.visible&&recursos.has(c)).sort((a,b)=>a.plano-b.plano);
  const transforms=new Map();
  for(const c of orden){
    const im=recursos.get(c);
    const pt=proyectar(c,p,w,h),s=escala(c,w,h,im)*pt.z;
    transforms.set(c,{im,pt,s});
  }
  encuadrar(e,transforms,w,h,tAct);
  const hayPos=orden.some(c=>!c.actor&&c.poseedor?.actor);
  const porCapa=(e.interacciones?.length||hayPos)?resolverInteraccionesEscena(e,recursos,transforms,tAct):null;
  return {w,h,orden,transforms,porCapa,tAct};
}
export function componerEscena(ctx,e,recursos,t,opts={}){
  const {w,h,orden,transforms,porCapa,tAct}=prepararInstante(e,recursos,t);
  ctx.fillStyle='#0a1426';ctx.fillRect(0,0,w,h);
  const amb=ambienteCine(e.cine);
  let fondo=false;
  for(const c of orden){
    if(amb&&!fondo&&(c.actor||c.plano>=2)){separarFondo(ctx,w,h,amb);fondo=true}
    const {im,pt,s}=transforms.get(c);
    const inter=porCapa?.get(c)||null;
    const dx=inter?.propOffset?.dx||0,dy=inter?.propOffset?.dy||0;
    let contacto=null;
    if(c.actor&&c.sombra!==false&&e.cine?.sombras!==false&&im.w&&im.h){
      const refS=im.montaje?referenciaSombraMontaje(im.montaje,im.w,im.h,tAct,{adn:im.adn,restricciones:inter?.restricciones||null,sueloLocalY:im.sueloLocalY}):null;
      contacto=dibujarSombraContacto(ctx,{x:pt.x+dx,y:pt.y+dy},w,h,s,im,refS);
    }
    const dibujar=ctx=>{
      const blur=!c.actor&&c.plano<=1?Number(e.cine?.desenfoque)||0:0;
      if(blur>0&&'filter' in ctx)ctx.filter='blur('+blur+'px)';
      ctx.translate(pt.x+dx,pt.y+dy);ctx.scale(s,s);ctx.translate(-im.w/2,-im.h/2);
      im.dibujar(ctx,c.actor?tAct:t,inter?{...opts,tVoz:t,interaccion:inter}:{...opts,tVoz:t});
    };
    ctx.save();
    try{
      if(((amb&&c.actor)||((c.actor||c.plano>=2)&&e.cine?.foco&&e.cine.foco!=='apagado'))&&typeof document!=='undefined')
        iluminar(ctx,w,h,t,e.cine,contacto,dibujar,c.actor?amb:null);
      else dibujar(ctx);
    }finally{ctx.restore()}
  }
  aplicarIluminacionEscena(ctx,e,w,h);
  if(amb)acabadoOptico(ctx,w,h,amb);
  const texto=textoEn(e,t);
  if(texto)dibujarSubtitulo(ctx,texto,w,h);
  const alfa=opacidadNegro(e,t);
  if(alfa){ctx.save();ctx.globalAlpha=alfa;ctx.fillStyle='#000';ctx.fillRect(0,0,w,h);ctx.restore()}
}

function dibujarSubtitulo(ctx,texto,w,h){
  const t=String(texto||'').trim();
  if(!t||typeof ctx.fillText!=='function'||typeof ctx.measureText!=='function')return;
  ctx.save();
  try{
    const sz=Math.round(Math.max(22,Math.min(34,w*.038)));
    ctx.font='700 '+sz+'px EDTInter,system-ui,sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const maxW=w*.86,palabras=t.split(/\s+/),lineas=[];
    let act='';
    for(const pal of palabras){
      const cand=act?act+' '+pal:pal;
      if(ctx.measureText(cand).width>maxW&&act){lineas.push(act);act=pal;}
      else act=cand;
    }
    if(act)lineas.push(act);
    const vis=lineas,aj=Math.max(14,Math.min(sz,Math.floor(h*.24/(1.28*vis.length))));
    ctx.font='700 '+aj+'px EDTInter,system-ui,sans-serif';
    const lh=Math.round(aj*1.28);
    let maxL=0;
    for(const l of vis)maxL=Math.max(maxL,ctx.measureText(l).width);
    const px=Math.round(aj*.65),py=Math.round(aj*.38);
    const bw=Math.min(w-24,Math.round(maxL+px*2)),bh=vis.length*lh+py*2;
    const cy=Math.round(Math.min(h*(h>w?.84:.88),h*.96-bh/2)),bx=Math.round((w-bw)/2),by=Math.round(cy-bh/2);
    ctx.fillStyle='rgba(7,9,14,.78)';
    if(typeof ctx.roundRect==='function'){ctx.beginPath();ctx.roundRect(bx,by,bw,bh,12);ctx.fill();}
    else ctx.fillRect(bx,by,bw,bh);
    ctx.fillStyle='#f8fafc';
    ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=Math.max(2,Math.round(aj*.16));ctx.lineJoin='round';
    const y0=cy-((vis.length-1)*lh)/2;
    vis.forEach((l,i)=>{const ly=Math.round(y0+i*lh);ctx.strokeText(l,w/2,ly,maxW);ctx.fillText(l,w/2,ly,maxW);});
  }finally{ctx.restore();}
}
