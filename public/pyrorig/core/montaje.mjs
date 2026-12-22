// Un solo reloj en milisegundos para edición, subtítulos y salida.
export function secuencia(escenas){
  if(!escenas?.length)throw Error('Añade una toma.');
  let fin=0;
  return escenas.map((e,i)=>{
    if(e.formato!==escenas[0].formato)throw Error('Unifica el formato de la toma '+(i+1)+' con '+escenas[0].formato+' para conservar el encuadre.');
    const inicio=fin;
    fin+=Math.round(e.duracion*1000);
    return {inicio,fin,e};
  });
}
export function validarMontaje(e){
  for(const x of [e.fundirEntrada,e.fundirSalida])
    if(x!==undefined&&![0,6,12,24].includes(x))throw Error('Fundido inválido.');
  if(((e.fundirEntrada||0)+(e.fundirSalida||0))*1000>Math.round(e.duracion*1000)*24)
    throw Error('Los fundidos superan la duración de la toma.');
  const a=e.rotulos;
  if(a===undefined)return;
  if(!Array.isArray(a)||a.length>120)throw Error('Máximo 120 subtítulos por toma.');
  let fin=0;
  for(const r of a){
    if(!r||!Number.isInteger(r.desde)||!Number.isInteger(r.hasta)||r.desde<fin||
      r.hasta<=r.desde||r.hasta>Math.round(e.duracion*1000)||typeof r.texto!=='string'||
      !r.texto.trim()||r.texto.length>160)throw Error('Revisa texto, orden y tiempos de subtítulos. Evita cruces y recortes.');
    fin=r.hasta;
  }
}
export function opacidadNegro(e,t){
  const a=e.fundirEntrada||0,b=e.fundirSalida||0;
  return Math.min(1,Math.max(0,a?1-t*24/a:0,b?1-Math.max(0,(e.duracion-t)*24-1)/b:0));
}
export function textoEn(e,t){
  const ms=Math.round(t*1000);
  return e.rotulos?.length?e.rotulos.find(r=>ms>=r.desde&&ms<r.hasta)?.texto||'':e.subtitulo||'';
}
export function indiceToma(tramos,ms){
  const i=tramos.findIndex(x=>ms<x.finMs);
  return i<0?tramos.length-1:i;
}
export function marca(ms){
  const dos=n=>String(Math.floor(n)).padStart(2,'0');
  return dos(ms/3600000)+':'+dos(ms/60000%60)+':'+dos(ms/1000%60)+','+String(ms%1000).padStart(3,'0');
}
export function srt(escenas){
  const lineas=[];
  for(const {e,inicio,fin} of secuencia(escenas)){
    validarMontaje(e);
    const items=e.rotulos?.length?e.rotulos:e.subtitulo?[{desde:0,hasta:fin-inicio,texto:e.subtitulo}]:[];
    for(const r of items)lineas.push([lineas.length+1,marca(inicio+r.desde)+' --> '+marca(inicio+r.hasta),r.texto.trim().replace(/\s+/g,' ')].join('\r\n'));
  }
  return lineas.length?lineas.join('\r\n\r\n')+'\r\n':'';
}
