import { uid } from './base.mjs';

function obra(nombre,idea=''){
  return {id:'local_'+uid(),nombre,idea,version:1,creada:Date.now(),rev:0};
}
function revisar(o){
  if(!o||o.version!==1||typeof o.nombre!=='string'||!o.nombre.trim()||o.nombre.length>100||
    typeof o.idea!=='string'||o.idea.length>150000)throw Error('Formato de obra inválido');
  return o;
}
function editar(anterior,rev,idea){
  if(!anterior||(anterior.rev??0)!==rev)throw Error('Otra pestaña cambió la obra. Guarda una copia de tu texto.');
  return revisar({...anterior,rev:rev+1,idea});
}
function filtrar(lista,q,p){
  const canon=x=>x.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const filas=lista.filter(x=>canon(x.nombre).includes(canon(q)));
  const paginas=Math.max(1,Math.ceil(filas.length/4)),pagina=Math.min(paginas-1,Math.max(0,p));
  return {pagina,paginas,items:filas.slice(pagina*4,pagina*4+4)};
}

export { obra, revisar, editar, filtrar };
