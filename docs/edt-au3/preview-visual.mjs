import {montarEstudio} from './estudio.mjs';
const d=document, el=id=>d.getElementById(id);
let desmontar=()=>{};
const id='muestra-edt', projects=[{id,nombre:'Lanzamiento de mi proyecto'}];
const v={project:{id,name:projects[0].nombre,goal:'Preparar una primera entrega y revisarla desde el tablero.'},tickets:[{id:'MUESTRA-01',title:'Revisar la primera entrega',goal:'Comprobar que el material esté listo para compartir.',criteria:['La entrega contiene los elementos acordados.'],state:'revision',proof:'Evidencia sintética. No hay agente conectado.'}],events:[{event:'Se registró una entrega de ejemplo.'}]};
function entrada(){
 desmontar();
 el('acceso-shell').hidden=false;el('estilo-acceso').media='all';el('estilo-estudio').media='not all';el('panel').hidden=true;
 el('estado').textContent='Vista previa visual. No hay inicio de sesión ni se usan datos reales.';
 const button=d.createElement('button');button.type='button';button.className='principal';button.textContent='Ver tablero de ejemplo';button.onclick=show;
 el('estado').replaceChildren(d.createTextNode('Vista previa visual. No hay inicio de sesión ni se usan datos reales. '),button);
}
function show(){
 el('acceso-shell').hidden=true;el('estilo-acceso').media='not all';el('estilo-estudio').media='all';
 desmontar=montarEstudio({host:el('estudio-montaje'),plantilla:el('estudio-plantilla'),proyectos:projects,
 abrir:async(key,cb)=>{if(key===id)cb({estado:'listo',v});},
 crear:async data=>{projects[0]={id,nombre:data.goal.slice(0,120)};v.project.name=projects[0].nombre;},
 salir:entrada,actualizar:async()=>{desmontar();show();}});
 el('vista-nombre').textContent='EDT Studio · Vista previa';
}
entrada();
