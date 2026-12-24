import {crearRigUniversal} from './rig-universal.mjs';
import {exigir} from '../core/base.mjs';
import {interpolarClaveBezier,esCurvaValida} from './curvas.mjs';

export const TIPOS_MARCA = Object.freeze(['impulso', 'contacto', 'asentado', 'saludo', 'nota']);
export const GESTOS_MANO = Object.freeze(['abierta', 'agarre', 'puno', 'senalar']);

export function crearMontaje(receta){
  const {huesos}=crearRigUniversal(receta);
  return {version:1,activo:true,relojFijo:true,frames:48,huesos:huesos.map(({id,padre,x,y,z})=>
    ({id,padre,x,y,z,s:1,giro:0,pieza:'',claves:[]}))};
}

export function validarMontaje(m,fotos){
  const rango=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
  exigir(m?.version===1&&typeof m.activo==='boolean'&&Number.isInteger(m.frames)&&rango(m.frames,2,720)
    &&Array.isArray(m.huesos)&&rango(m.huesos.length,1,256),'Montaje incompatible.');
  if(m.relojFijo!==undefined)exigir(typeof m.relojFijo==='boolean','Reloj inválido.');
  if(m.contrapeso!==undefined)exigir(rango(m.contrapeso,0,100),'Contrapeso inválido.');
  const ids=new Set();
  for(const b of m.huesos){
    exigir(b&&typeof b.id==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(b.id)&&!ids.has(b.id)
      &&(ids.size?ids.has(b.padre):b.padre===null),'Jerarquía inválida.');
    ids.add(b.id);
    exigir(rango(b.min??-360,-360,360)&&rango(b.max??360,-360,360)&&(b.min??-360)<=(b.max??360),'Revisa los límites de '+b.id);
    exigir(rango(b.x,0,1)&&rango(b.y,0,1)&&rango(b.z,-999,999)&&rango(b.giro,-360,360)
      &&rango(b.s,.01,20)&&Array.isArray(b.claves)&&b.claves.length<=m.frames,'Ajuste inválido en '+b.id);
    exigir(b.pieza===''||(typeof b.pieza==='string'&&/^[a-f0-9]{64}$/.test(b.pieza)&&(!fotos||fotos.has(b.pieza))),'Falta pieza de '+b.id);
    if(b.manos!==undefined){
      exigir(b.manos&&typeof b.manos==='object'&&!Array.isArray(b.manos),'Biblioteca de manos inválida en '+b.id);
      for(const [gk,gv] of Object.entries(b.manos)){
        exigir(GESTOS_MANO.includes(gk)&&(gv===''||(typeof gv==='string'&&/^[a-f0-9]{64}$/.test(gv)&&(!fotos||fotos.has(gv)))),'Mano inválida ('+gk+') en '+b.id);
      }
    }
    let anterior=-1;
    for(const k of b.claves){
      exigir(Number.isInteger(k?.f)&&k.f>anterior&&k.f<m.frames&&rango(k.a,-360,360)&&esCurvaValida(k.curva)&&(k.mano===undefined||GESTOS_MANO.includes(k.mano)),'Clave inválida en '+b.id);
      anterior=k.f;
    }
  }
  for(const b of m.huesos)if(b.piel!==undefined){
    const hijo=m.huesos.find(h=>h.id===b.piel?.hijo);
    exigir(b.pieza&&hijo?.padre===b.id&&rango(b.piel.radio,5,100)&&rango(b.piel.volumen,0,100)
      &&Math.hypot(b.x-hijo.x,b.y-hijo.y)>1e-6,'Revisa la piel de '+b.id);
  }
  if(m.cabezaFacial!==undefined)exigir(/^cabeza_[1-8]$/.test(m.cabezaFacial)&&ids.has(m.cabezaFacial),'Cabeza facial inválida.');
  if(m.mandibula!==undefined)exigir(rango(m.mandibula,-35,35),'Ángulo mandibular inválido.');
  if(m.flexiones!==undefined){
    exigir(m.flexiones&&typeof m.flexiones==='object'&&!Array.isArray(m.flexiones),'Flexiones anatómicas inválidas.');
    for(const [k,v] of Object.entries(m.flexiones)){
      exigir(ids.has(k)&&[-1,0,1].includes(v),'Flexión inválida en '+k);
    }
  }
  if(m.marcas!==undefined){
    exigir(Array.isArray(m.marcas)&&m.marcas.length<=64,'Máximo 64 marcas de fase por vista.');
    for(const mk of m.marcas){
      exigir(mk&&Number.isInteger(mk.f)&&mk.f>=0&&mk.f<m.frames&&TIPOS_MARCA.includes(mk.tipo),'Marca de fase inválida.');
      if(mk.etiqueta!==undefined)exigir(typeof mk.etiqueta==='string'&&mk.etiqueta.length<=32,'Etiqueta de marca demasiado larga.');
    }
  }
  for(const b of m.huesos)if(b.secundario!==undefined){
    exigir(b.padre!==null&&rango(b.secundario?.rigidez,0,100)&&rango(b.secundario?.amortiguacion,0,100)&&rango(b.secundario?.arrastre,0,100),'Revisa física secundaria de '+b.id);
  }
  if(m.organico!==undefined){
    const o=m.organico;
    exigir(o&&typeof o==='object'&&typeof o.activo==='boolean','Configuración orgánica inválida.');
    for(const k of ['usarBiomecanica','usarApoyos','usarSecundario']){
      if(o[k]!==undefined)exigir(typeof o[k]==='boolean','Interruptor orgánico inválido: '+k);
    }
    for(const k of ['gravedad','anticipacion','inercia','squash','micro'])if(o[k]!==undefined)exigir(rango(o[k],0,100),'Valor orgánico inválido: '+k);
    if(o.apoyos!==undefined){
      exigir(Array.isArray(o.apoyos)&&o.apoyos.length<=32,'Apoyos inválidos.');
      for(const ap of o.apoyos){
        exigir(ap&&ids.has(ap.id)&&Number.isInteger(ap.inicio)&&ap.inicio>=0&&ap.inicio<m.frames&&Number.isInteger(ap.fin)&&ap.fin>=0&&ap.fin<m.frames,'Apoyo fuera de rango.');
        if(ap.sentido!==undefined)exigir([-1,0,1].includes(ap.sentido),'Sentido de apoyo inválido.');
        if(ap.x!==undefined)exigir(rango(ap.x,-0.5,1.5),'X de apoyo inválida.');
        if(ap.y!==undefined)exigir(rango(ap.y,-0.5,1.5),'Y de apoyo inválida.');
      }
    }
  }
  if(m.movimientos!==undefined){
    exigir(Array.isArray(m.movimientos)&&m.movimientos.length<=32,'Biblioteca inválida.');
    const nombres=new Set();
    for(const c of m.movimientos){
      exigir(typeof c?.nombre==='string'&&c.nombre.trim()&&c.nombre.length<=48&&!nombres.has(c.nombre)
        &&Number.isInteger(c.frames)&&rango(c.frames,2,720)&&Array.isArray(c.pistas)&&rango(c.pistas.length,1,m.huesos.length),'Movimiento inválido.');
      nombres.add(c.nombre);
      const usadas=new Set();
      for(const p of c.pistas){
        exigir(ids.has(p?.id)&&!usadas.has(p.id)&&Array.isArray(p.claves)&&rango(p.claves.length,1,c.frames),'Pista incompatible.');
        usadas.add(p.id);
        let f=-1;
        for(const k of p.claves){
          exigir(Number.isInteger(k?.f)&&k.f>f&&k.f<c.frames&&rango(k.a,-360,360),'Clave incompatible.');f=k.f;
        }
      }
    }
  }
  exigir(!m.activo||m.huesos.some(b=>b.pieza),'Asigna al menos una pieza.');
}

export function giroEn(claves,f,n){
  if(!claves.length)return 0;
  if(claves.length===1)return claves[0].a;
  const i=claves.findIndex(k=>k.f>f);
  const a=i<=0?claves.at(-1):claves[i-1],b=i<0?claves[0]:claves[i];
  const u=(f-a.f+(i===0?n:0))/(b.f-a.f+(i<=0?n:0));
  return interpolarClaveBezier(a,b,u);
}

// Cinemática directa en píxeles. El ángulo de montaje solo orienta el PNG.
export function poseEn(m,w,h,t){
  const f=((t*24)%m.frames+m.frames)%m.frames,pose=new Map();
  for(const b of m.huesos){
    const p=pose.get(b.padre),a=p?.rot??0;
    const dx=(b.x-(p?.base.x??0))*w,dy=(b.y-(p?.base.y??0))*h;
    pose.set(b.id,{base:b,x:(p?.x??0)+dx*Math.cos(a)-dy*Math.sin(a),
      y:(p?.y??0)+dx*Math.sin(a)+dy*Math.cos(a),rot:a+Math.max(b.min??-360,Math.min(b.max??360,giroEn(b.claves,f,m.frames)))*Math.PI/180});
  }
  return pose;
}

// Retiming aislado de un grupo (ej. 'brazo_') sin tocar pelvis, piernas, torso ni cabeza.
export function retimarGrupo(m,prefijo,deltaCuadros,{inicio=0,fin=m.frames-1}={}){
  const delta=Math.trunc(Number(deltaCuadros)||0);
  if(!delta)return {modificados:0,respaldo:[]};
  const respaldo=[];
  let modificados=0;
  for(const b of m.huesos){
    if(!b.id.startsWith(prefijo)||!b.claves.length)continue;
    respaldo.push([b.id,structuredClone(b.claves)]);
    const mapa=new Map();
    const ciclo=inicio===0&&fin===m.frames-1;
    for(const k of b.claves){
      let nf=k.f;
      if(nf>=inicio&&nf<=fin){
        nf=ciclo?((nf+delta)%m.frames+m.frames)%m.frames:Math.max(0,Math.min(m.frames-1,nf+delta));
      }
      mapa.set(nf,{...k,f:nf});
    }
    b.claves=[...mapa.values()].sort((x,y)=>x.f-y.f);
    modificados++;
  }
  return {modificados,respaldo};
}

// Los clips solo contienen ángulos locales. El dibujo y los límites pertenecen al actor.
export function guardarMovimiento(m,nombre){
  const nombreFinal=nombre.trim();
  exigir(nombreFinal&&nombreFinal.length<=48,'Escribe un nombre de hasta 48 caracteres.');
  const pistas=m.huesos.filter(b=>b.claves.length).map(b=>({id:b.id,claves:structuredClone(b.claves)}));
  exigir(pistas.length,'Fija una clave antes de guardar el movimiento.');
  m.movimientos??=[];
  exigir(m.movimientos.length<32,'Máximo de 32 movimientos por vista.');
  exigir(!m.movimientos.some(c=>c.nombre.toLowerCase()===nombreFinal.toLowerCase()),'Usa otro nombre para conservar el original.');
  const clip={nombre:nombreFinal,frames:m.frames,pistas};
  m.movimientos.push(clip);
  return clip;
}

export function conMovimiento(m,clip){
  if(!clip)return m;
  const tabla=new Map(clip.pistas.map(b=>[b.id,b.claves]));
  return {...m,frames:clip.frames,huesos:m.huesos.map(b=>({...b,claves:tabla.get(b.id)??[]}))};
}

export function aplicarMovimiento(m,clip){
  const ids=new Set(m.huesos.map(b=>b.id));
  const omitidas=clip.pistas.filter(p=>!ids.has(p.id));
  exigir(omitidas.length<clip.pistas.length,'No hay articulaciones compatibles.');
  const nuevo=conMovimiento(m,clip);
  m.frames=nuevo.frames;
  m.huesos.forEach((b,i)=>b.claves=structuredClone(nuevo.huesos[i].claves));
  return omitidas.length;
}

