import {extras,revisarGestos} from "./gestos.mjs";
import {exigir} from '../core/base.mjs';
const lateral=(n,l)=>n+(l==='Del'?' delantero':' trasero');
const piernas=l=>[
  ['muslo'+l,'cadera'+l,'rodilla'+l,lateral('Muslo',l)],
  ['pierna'+l,'rodilla'+l,'tobillo'+l,lateral('Pantorrilla',l)],
  ['pie'+l,'tobillo'+l,null,lateral('Pie',l)]];
const brazos=l=>[
  ['brazo'+l,'hombro'+l,'codo'+l,lateral('Brazo',l)],
  ['antebrazo'+l,'codo'+l,'muneca'+l,lateral('Antebrazo',l)],
  ['mano'+l,'muneca'+l,null,lateral('Mano',l)]];
export const partes=[...brazos('Tras'),...piernas('Tras'),...piernas('Del'),
  ['pelvis','pelvis',null,'Pelvis'],['torso','pelvis','cuello_base','Tronco'],
  ['cabeza','cabeza_pivote',null,'Cabeza'],...brazos('Del')];
const RE_HUESO_RIG=/^(cola|tentaculo|ala|cuerno|cabeza|brazo|pierna)_\d+(_[a-z0-9]+)?$/;
export const crearCuerpo=()=>({accion:'caminar',ritmo:1,paso:1,direccion:1,capas:{}});
export const puntos=v=>Object.fromEntries((v?.puntos||[]).map(p=>[p.k,p]));
export const distancia=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function faltantes(v){
  const mapa=puntos(v);
  return ['pelvis','caderaDel','rodillaDel','tobilloDel','caderaTras','rodillaTras','tobilloTras'].filter(k=>!mapa[k]);
}
// Determina el lado anatómico de flexión (+1 derecha, -1 izquierda) en vista sin espejar, desacoplado de r.direccion.
export function inferirFlexionPiernas(v,r={}){
  const p=puntos(v),frente=['frente','espalda'].includes(v?.k);
  const res={Del:1,Tras:-1,orientacion:1,inestables:[]};
  if(frente){
    res.Del=r?.flexion?.Del??v?.flexion?.Del??1;
    res.Tras=r?.flexion?.Tras??v?.flexion?.Tras??-1;
    res.orientacion=r?.orientacion??v?.orientacion??1;
    return res;
  }
  const geom={};
  for(const l of ['Del','Tras']){
    const h=p['cadera'+l],k=p['rodilla'+l],a=p['tobillo'+l];
    if(!h||!k||!a){geom[l]={recta:true,signo:null};continue;}
    const largo=distancia(h,k)+distancia(k,a),base=Math.max(1,distancia(h,a));
    const perp=((a.y-h.y)*(k.x-h.x)-(a.x-h.x)*(k.y-h.y))/base;
    const recta=Math.abs(perp)<largo*0.03;
    geom[l]={recta,signo:recta?null:(perp>0?1:-1)};
  }
  const jaw=(p.cabeza_pivote&&p.mandibula_bisagra&&Math.abs(p.mandibula_bisagra.x-p.cabeza_pivote.x)>4)
    ?Math.sign(p.mandibula_bisagra.x-p.cabeza_pivote.x):null;
  const geomComun=geom.Del.signo??geom.Tras.signo??null;
  const orientBase=r?.orientacion??v?.orientacion??r?.flexion?.Del??r?.flexion?.Tras??v?.flexion?.Del??v?.flexion?.Tras??geomComun??jaw??1;
  res.orientacion=orientBase<0?-1:1;
  for(const l of ['Del','Tras']){
    const exp=r?.flexion?.[l]??v?.flexion?.[l]??null;
    if(exp===1||exp===-1){res[l]=exp;continue;}
    if(!geom[l].recta&&geom[l].signo){res[l]=geom[l].signo;continue;}
    res[l]=geomComun??res.orientacion;
    if(geom[l].recta)res.inestables.push(l);
  }
  return res;
}
// Resuelve el anclaje local de una capa en el espacio de su PNG y verifica coincidencia con la vista maestra.
export function resolverAnclajeCapa(v,p,id,a,c,f){
  const socket=(c?.anclaje&&p?.[c.anclaje])?c.anclaje:a;
  const rig=f?.rig||f?.p?.rig||null;
  if(c?.pivoteLocal&&Number.isFinite(c.pivoteLocal.x)&&Number.isFinite(c.pivoteLocal.y)){
    return {socket,piv:c.pivoteLocal,origen:'manual',homologado:true,aviso:''};
  }
  if(rig?.anclajes?.[socket]&&Number.isFinite(rig.anclajes[socket].x)&&Number.isFinite(rig.anclajes[socket].y)){
    return {socket,piv:rig.anclajes[socket],origen:'semantico',homologado:true,aviso:''};
  }
  if(rig?.fuente&&v?.pieza&&rig.fuente===v.pieza&&rig.corte&&p?.[socket]){
    return {
      socket,
      piv:{x:p[socket].x-rig.corte.x,y:p[socket].y-rig.corte.y},
      origen:'homologado',
      homologado:true,
      aviso:''
    };
  }
  const otraVista=Boolean(rig?.fuente&&v?.pieza&&rig.fuente!==v.pieza);
  return {
    socket,
    piv:f?.piv||rig?.pivote||{x:0,y:0},
    origen:'legado',
    homologado:!otraVista,
    aviso:otraVista?'Pieza de otra vista: recalibra su anclaje.':''
  };
}
export function comprobarCuerpo(v,index){
  const r=v.cuerpo;
  if(!r)return;
  exigir(["caminar","correr","quieto"].includes(r.accion)&&[.75,1,1.25].includes(r.ritmo)&&[.65,1,1.2].includes(r.paso)
    &&[1,-1].includes(r.direccion)&&r.capas&&typeof r.capas==='object'&&!Array.isArray(r.capas),'Movimiento incompatible.');
  if(r.orientacion!==undefined)exigir([1,-1].includes(r.orientacion),'Orientación inválida.');
  if(r.espejar!==undefined)exigir(typeof r.espejar==='boolean','Espejado inválido.');
  if(r.estilo!==undefined)exigir(['normal','cojeo'].includes(r.estilo),'Estilo de marcha inválido.');
  if(r.flexion!==undefined){
    exigir(r.flexion&&typeof r.flexion==='object'&&!Array.isArray(r.flexion)&&
      Object.entries(r.flexion).every(([k,val])=>['Del','Tras'].includes(k)&&[1,-1].includes(val)),'Flexión de rodilla inválida.');
  }
  for(const [id,c] of Object.entries(r.capas)){
    const esRig=RE_HUESO_RIG.test(id)||Boolean(v?.rigUniversal?.huesos?.some(h=>h.id===id));
    exigir((extras.includes(id)||partes.some(([k])=>k===id)||esRig)&&typeof c.pieza==='string'&&/^[0-9a-f]{64}$/.test(c.pieza)
      &&c.pieza!==v.pieza&&Number.isFinite(c.s)&&c.s>=.01&&c.s<=20&&(!['pieDel','pieTras'].includes(id)||c.giro===0)&&Number.isFinite(c.giro)&&Math.abs(c.giro)<=180,'Capa de cuerpo inválida.');
    if(c.pivoteLocal!==undefined)exigir(c.pivoteLocal&&Number.isFinite(c.pivoteLocal.x)&&Number.isFinite(c.pivoteLocal.y),'Anclaje local inválido.');
    if(index)exigir(index.get(c.pieza)?.rig,'Falta una pieza del cuerpo.');
  }
  revisarGestos(v,index);
}
// Mismo umbral alfa del compositor de suelo. Ignorar el relleno transparente.
export function bordeSuela(bytes,w,h){
  for(let y=h-1;y>=0;y--)for(let x=0;x<w;x++)if(bytes[(y*w+x)*4+3]>=128)return y+1;
  return null;
}
export function medirSuela(img,p,pivY=null){
  const cv=document.createElement('canvas');
  cv.width=p.w;cv.height=Math.min(64,p.h);
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const py=Number.isFinite(pivY)?pivY:p.rig.pivote.y;
  for(let fin=p.h;fin>0;fin-=cv.height){
    const h=Math.min(cv.height,fin);
    ctx.clearRect(0,0,p.w,h);ctx.drawImage(img,0,fin-h,p.w,h,0,0,p.w,h);
    const limite=bordeSuela(ctx.getImageData(0,0,p.w,h).data,p.w,h);
    if(limite!==null)return fin-h+limite-py;
  }
  throw Error('El calzado no tiene una suela visible.');
}
