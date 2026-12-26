'use strict';
const {buildButtons}=require('../v11/interactive');
const atajos=[{id:'cat:list',title:'Ver catálogo'},{id:'gk:horario',title:'Horario'},{id:'sys:humano',title:'Asesor'}];
function horario(t,now){
 const h=t.variables_negocio?.horarios||t.config?.horarios||t.perfil_encuesta?.respuestas?.p05_horarios;
 if(typeof h!=='string'||!h.trim())return null;
 const rango=h.trim().slice(0,250);
 const m=/^(?:todos los d[ií]as|lunes a domingo|diario)\s*:?\s*(?:de\s+)?([01]?\d|2[0-3]):([0-5]\d)\s*(?:-|a)\s*([01]?\d|2[0-3]):([0-5]\d)$/i.exec(rango);
 let prefijo='Nuestro horario habitual es';
 if(m){
   const ini=60*Number(m[1])+Number(m[2]),fin=60*Number(m[3])+Number(m[4]);
   const d=new Date(now-5*3600000),minutos=d.getUTCHours()*60+d.getUTCMinutes();
   if(ini!==fin)prefijo=(ini<fin?minutos>=ini&&minutos<fin:minutos>=ini||minutos<fin)?'Según el horario habitual, estamos abiertos.':'Según el horario habitual, estamos cerrados.';
 }
 const text=prefijo+' '+rango+'. ¿Quieres ver el catálogo o hablar con un asesor?';
 return {text,interactive:buildButtons(text,[atajos[0],atajos[2]]),human:false,layer:'CATALOGO_TX',ids:['gk_horario'],tags:['@Consulta'],draft:null};
}
function falta(productos,anterior,now,nombre){
 const disp=productos.filter(p=>p.disponible).slice(0,4);
 const intento=(anterior?.fallosGK||0)+1;
 const opciones=disp.map((p,i)=>(i+1)+'. '+p.nombre+' · $'+p.precio.toLocaleString('es-CO')+' '+p.moneda).join('\n');
 const pregunta=['¿Alguna te sirve?','¿Cuál te gustaría probar?','¿Te acomoda alguna?'][Math.floor(now/60000)%3];
 const text=(nombre?'Por ahora no tenemos '+nombre+'.':'No encontramos ese producto en el catálogo.')+
  (disp.length?'\nDisponibles ahora\n'+opciones+'\n':' ')+(intento>1||!disp.length?'¿Prefieres ver el catálogo, consultar el horario o hablar con un asesor?':pregunta);
 return {text,interactive:buildButtons(text,atajos),human:false,layer:'CATALOGO_TX',ids:['tx_catalogo_no_encontrado'],tags:['@Consulta'],
 draft:{kind:'catalogo_items',fallosGK:intento,items:disp.map(({productoId,nombre})=>({productoId,nombre})),until:now+900000}};
}
module.exports={horario,falta};
