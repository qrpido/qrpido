import {validarMontaje} from './montaje.mjs';
import {uid,exigir} from './base.mjs';
export const formatos={'16:9':[1280,720],'9:16':[720,1280],'1:1':[1080,1080]};
export const planos=['Horizonte','Fondo','Medio','Acción','Primer plano'];
export const centro=()=>({x:0,y:0,z:1});
export const nuevaEscena=n=>({id:uid(),nombre:'Escenario '+n,formato:'16:9',duracion:6,inicio:centro(),fin:centro(),capas:[]});
export const capa=(ref,plano)=>({...ref,x:0,y:0,s:1,plano,visible:true});
export const limitar=(x,a,b)=>Math.max(a,Math.min(b,x));
const rango=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b;
export function validarEscenas(lista,elenco=[],fotos){
  exigir(Array.isArray(lista)&&lista.length<=40,'Máximo 40 escenarios por obra.');
  const ids=new Set(),piezas=fotos&&new Set(fotos.map(p=>p.clave||p.sha));
  for(const e of lista){
    exigir(e&&typeof e.id==='string'&&/^[0-9a-f]{32}$/.test(e.id)&&!ids.has(e.id)&&typeof e.nombre==='string'&&e.nombre.trim()&&e.nombre.length<=70,'Revisa el nombre del escenario.');
    ids.add(e.id);
    for(const k of ["episodio","secuenciaNombre"])if(e[k]!==undefined)exigir(typeof e[k]==="string"&&e[k].trim()&&e[k].length<=60,"Nombre de producción inválido.");
    if(e.corteBloque!==undefined)exigir(typeof e.corteBloque==="boolean","Corte de bloque inválido.");
    exigir(Object.hasOwn(formatos,e.formato)&&rango(e.duracion,1,90)&&Array.isArray(e.capas)&&e.capas.length<=24,'Formato, duración o capas inválidos.');
    validarMontaje(e);
    if(e.subtitulo!==undefined)exigir(typeof e.subtitulo==='string'&&e.subtitulo.length<=160,'Subtítulo demasiado largo (máx. 160).');
    if(e.cine!==undefined){
      exigir(e.cine&&typeof e.cine==='object'&&!Array.isArray(e.cine),'Dirección de cámara inválida.');
      if(e.cine.escalaPlano!==undefined)exigir(['estandar','amplio','cerrado','manos'].includes(e.cine.escalaPlano),'Escala de plano inválida.');
      if(e.cine.profundidad!==undefined)exigir(['natural','estudio','sol','luna'].includes(e.cine.profundidad),'Profundidad inválida.');
      if(e.cine.tercios!==undefined)exigir([-1,0,1].includes(e.cine.tercios),'Composición inválida.');
      if(e.cine.anatomica!==undefined)exigir(typeof e.cine.anatomica==='boolean','Encuadre inválido.');
      if(e.cine.foco!==undefined)exigir(['apagado','izquierda','derecha','alarma'].includes(e.cine.foco),'Foco inválido.');
      if(e.cine.potencia!==undefined)exigir(rango(e.cine.potencia,0,100),'Intensidad inválida.');
      if(e.cine.aire!==undefined)exigir([-1,0,1].includes(e.cine.aire),'Aire inválido.');
      if(e.cine.sujeto!==undefined)exigir(typeof e.cine.sujeto==='string','Sujeto inválido.');
      if(e.cine.fpsActuacion!==undefined)exigir([12,24].includes(e.cine.fpsActuacion),'FPS de actuación debe ser 12 o 24.');
      if(e.cine.desenfoque!==undefined)exigir(rango(e.cine.desenfoque,0,10),'Desenfoque fuera de rango.');
      if(e.cine.sombras!==undefined)exigir(typeof e.cine.sombras==='boolean','Sombras inválidas.');
    }
    if(e.interacciones!==undefined){
      exigir(Array.isArray(e.interacciones)&&e.interacciones.length<=24,'Máximo 24 interacciones por escena.');
      const tiposInt=['mirarse','dar_mano','abrazarse','entregar_objeto','empujar','sentarse','beber_vaso','levantar_objeto'];
      for(const it of e.interacciones){
        exigir(it&&tiposInt.includes(it.tipo)&&typeof it.a==='string'&&/^[0-9a-f]{32}$/.test(it.a)
          &&typeof it.b==='string'&&(/^[0-9a-f]{32}$/.test(it.b)||/^[a-f0-9]{64}$/.test(it.b))
          &&rango(it.inicio,0,e.duracion)&&rango(it.fin,it.inicio,e.duracion),'Interacción física inválida en '+e.nombre+'.');
        if(it.intensidad!==undefined)exigir(rango(it.intensidad,0,1),'Intensidad de interacción fuera de rango.');
        if(it.prop!==undefined)exigir(typeof it.prop==='string'&&/^[a-f0-9]{64}$/.test(it.prop),'Prop inválido en interacción.');
        if(it.brazoA!==undefined)exigir(typeof it.brazoA==='string'&&it.brazoA.length<=32,'Brazo A inválido en interacción.');
        if(it.brazoB!==undefined)exigir(typeof it.brazoB==='string'&&it.brazoB.length<=32,'Brazo B inválido en interacción.');
        if(it.retener!==undefined)exigir(typeof it.retener==='boolean','Retención de prop inválida.');
      }
    }
    for(const p of [e.inicio,e.fin])exigir(p&&rango(p.x,-3,3)&&rango(p.y,-3,3)&&rango(p.z,.5,4),'Cámara fuera de rango.');
    for(const c of e.capas){
      exigir(c&&rango(c.x,-5,5)&&rango(c.y,-5,5)&&rango(c.s,.05,8)&&Number.isInteger(c.plano)&&rango(c.plano,0,4)&&typeof c.visible==='boolean','Revisa la posición de las capas.');
      if(c.vozId!==undefined)exigir(c.actor!==undefined&&typeof c.vozId==='string'&&/^[0-9a-f]{32}$/.test(c.vozId),'Pista de voz inválida en capa.');
      if(c.vozNivel!==undefined)exigir(c.actor&&rango(c.vozNivel,0,1.5),'Nivel de voz inválido.');
      if(c.agarre!==undefined)exigir(c.actor===undefined&&c.agarre&&rango(c.agarre.x,0,1)&&rango(c.agarre.y,0,1),'Pivote de agarre inválido en objeto.');
      if(c.poseedor!==undefined)exigir(c.actor===undefined&&c.poseedor&&typeof c.poseedor.actor==='string'&&/^[0-9a-f]{32}$/.test(c.poseedor.actor)&&(c.poseedor.brazo===undefined||(typeof c.poseedor.brazo==='string'&&c.poseedor.brazo.length<=32)),'Poseedor de objeto inválido.');
      if(c.vozInicio!==undefined)exigir(c.actor!==undefined&&rango(c.vozInicio,0,90),'Inicio de voz fuera de rango.');
      if(c.giroInicio!==undefined)exigir(c.actor!==undefined&&rango(c.giroInicio,-360,720),'Giro inicial fuera de rango.');
      if(c.giroFin!==undefined)exigir(c.actor!==undefined&&rango(c.giroFin,-360,720),'Giro final fuera de rango.');
      if(c.movimiento2d!==undefined)exigir(c.actor!==undefined&&typeof c.movimiento2d==='string'&&c.movimiento2d.length<=48,'Movimiento 2D inválido.');
      if(c.calibreId!==undefined)exigir(c.actor!==undefined&&typeof c.calibreId==='string'&&c.calibreId.length<=64,'Calibre inválido en capa.');
      if(c.secuencia!==undefined)exigir(c.actor!==undefined&&Array.isArray(c.secuencia)&&c.secuencia.length<=16,'Secuencia de calibres inválida.');
      if(c.usar3d!==undefined)exigir(c.actor!==undefined&&typeof c.usar3d==='boolean','Selector 3D inválido.');
      if(c.sombra!==undefined)exigir(c.actor!==undefined&&typeof c.sombra==='boolean','Selector de sombra inválido.');
      if(c.actor!==undefined){
        exigir(c.pieza===undefined&&elenco.find(f=>f.id===c.actor)?.vistas.some(v=>v.k===c.vista),'Una vista está en uso en '+e.nombre+'. Retira su capa antes de eliminarla.');
      }else exigir(typeof c.pieza==='string'&&/^[a-f0-9]{64}$/.test(c.pieza)&&(!piezas||piezas.has(c.pieza)),'Falta una imagen de '+e.nombre+'.');
    }
  }
  return lista;
}
