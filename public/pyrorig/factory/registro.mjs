import { exigir } from '../core/base.mjs';

// Las coordenadas se expresan en píxeles de la fuente inmediata.
// El encuadre de pantalla se aplica una sola vez al conjunto.
export function registrar(p, fuente) {
  const {corte:c, pivote:v, fuente:sha}=p?.rig||{};
  exigir(fuente && sha && fuente.sha===sha,'Falta el original de esta pieza.');
  exigir(c && v && [fuente.w,fuente.h,c.x,c.y,c.w,c.h,v.x,v.y].every(Number.isSafeInteger)
    && c.w===p.w && c.h===p.h && c.x>=0 && c.y>=0
    && c.x+c.w<=fuente.w && c.y+c.h<=fuente.h
    && v.x>=0 && v.x<c.w && v.y>=0 && v.y<c.h,'El recorte o su pivote salen de la imagen.');
  return {...c,pivote:{x:c.x+v.x,y:c.y+v.y}};
}

export function encuadre(fuente,c,detalle){
  if(!detalle)return {x:0,y:0,w:fuente.w,h:fuente.h};
  const margen=Math.ceil(Math.max(c.w,c.h)*.18);
  const x=Math.max(0,c.x-margen),y=Math.max(0,c.y-margen);
  return {x,y,w:Math.min(fuente.w,c.x+c.w+margen)-x,h:Math.min(fuente.h,c.y+c.h+margen)-y};
}

export function pintarRegistro(ctx,base,pieza,c,vista,modo){
  const {width:w,height:h}=ctx.canvas;
  const s=Math.min(w/vista.w,h/vista.h);
  ctx.clearRect(0,0,w,h);
  ctx.save();
  try{
    ctx.translate((w-s*vista.w)/2-s*vista.x,(h-s*vista.h)/2-s*vista.y);
    ctx.scale(s,s);
    if(modo!=='pieza'){
      ctx.globalAlpha=modo==='mezcla' ? 0.4 : 1;
      ctx.drawImage(base,0,0);
    }
    ctx.globalAlpha=1;
    if(modo!=='original')ctx.drawImage(pieza,c.x,c.y);
    ctx.strokeStyle='#60baff';ctx.lineWidth=1.5/s;
    ctx.strokeRect(c.x,c.y,c.w,c.h);
    ctx.translate(c.pivote.x+.5,c.pivote.y+.5);
    ctx.scale(1/s,1/s);
    ctx.beginPath();ctx.arc(0,0,7,0,Math.PI*2);
    ctx.moveTo(-11,0);ctx.lineTo(11,0);ctx.moveTo(0,-11);ctx.lineTo(0,11);
    ctx.lineWidth=4;ctx.strokeStyle='#07172d';ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#f2fcff';ctx.stroke();
  }finally{ctx.restore()}
}
