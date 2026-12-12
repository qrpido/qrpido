/* HY02/HY03 experimental. Sólo prueba aislada de pasada única, sin reemplazo artístico. */
const MAX_PIXELES = 540 * 960 * 4;
const SHA = /^[a-f0-9]{64}$/;
const PNG = [137,80,78,71,13,10,26,10];
function exigir(cond, codigo) { if (!cond) throw Object.assign(new Error(codigo),{codigo}); }
export function matrizHibridaPiro(ctx) {
  const {a,b,c,d,e,f}=ctx.getTransform();
  return [a,b,c,d,e,f];
}
function mismo(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function matrizValida(m){return Array.isArray(m)&&m.length===6&&m.every(Number.isFinite);}
function rectValido(r,w,h){
  return Array.isArray(r)&&r.length===4&&r.every(Number.isInteger)&&r[0]>=0&&r[1]>=0&&
    r[2]>0&&r[3]>0&&r[0]+r[2]<=w&&r[1]+r[3]<=h;
}
export async function huellaHibridaPiro(datos) {
  exigir(Boolean(globalThis.crypto?.subtle),'hy_sin_sha256');
  const bytes=datos instanceof Blob ? await datos.arrayBuffer() : datos;
  const h=await globalThis.crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('');
}
export function comprobarRegistroHibridoPiro(o) {
  exigir(o&&['capturar','reinsertar'].includes(o.accion)&&SHA.test(o.fuenteSha256||''),
    'hy_registro_invalido');
}
function recorteAlfa(ctx,w,h) {
  const {data}=ctx.getImageData(0,0,w,h);
  let minx=w,miny=h,maxx=-1,maxy=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(data[(y*w+x)*4+3]){
    if(x<minx)minx=x;if(y<miny)miny=y;if(x>maxx)maxx=x;if(y>maxy)maxy=y;
  }
  exigir(maxx>=0&&maxy>=0,'hy_actor_sin_pixeles');
  return [minx,miny,maxx-minx+1,maxy-miny+1];
}
function canonRegistro(m) {
  return JSON.stringify([m.version,m.formato,m.espacio,m.pasada,m.fuenteSha256,m.w,m.h,m.matrizEscena,
    m.escenaId,m.actorId,m.tiempoLocal,m.camara,m.colocacion,m.boca,m.pose,m.modoExportacion,
    m.rect,m.matrizRaiz,m.sha256]);
}
function lienzo(w,h) {
  const c=document.createElement('canvas'); c.width=w;c.height=h;
  return c;
}
function contratoActual(ctx, fuenteSha256, datos){
  const w=ctx.canvas.width,h=ctx.canvas.height;
  exigir(w*h>0&&w*h<=MAX_PIXELES,'hy_lienzo_fuera_de_presupuesto');
  const matrizEscena=matrizHibridaPiro(ctx);
  exigir(matrizValida(matrizEscena),'hy_matriz_invalida');
  return {version:1, formato:'png_rgba_recortado', espacio:'salida_px',
    pasada:'actor_completo', fuenteSha256, w,h, matrizEscena, ...datos};
}
export async function captarPasadaHibridaPiro(ctx, o, datos, dibujar){
  const actual=contratoActual(ctx,o.fuenteSha256,datos);
  const cv=lienzo(actual.w,actual.h), ac=cv.getContext('2d');
  ac.imageSmoothingEnabled=ctx.imageSmoothingEnabled;
  ac.imageSmoothingQuality=ctx.imageSmoothingQuality;
  ac.setTransform(...actual.matrizEscena);
  const diagnostico=[];
  let matrizRaiz=null;
  const n=await dibujar(ac,m=>{matrizRaiz=m;},diagnostico);
  exigir(n>0&&matrizValida(matrizRaiz),'hy_actor_sin_matriz');
  const rect=recorteAlfa(ac,actual.w,actual.h);
  const crop=lienzo(rect[2],rect[3]);
  crop.getContext('2d').drawImage(cv,-rect[0],-rect[1]);
  const png=await new Promise(resolve=>crop.toBlob(resolve,'image/png'));
  exigir(Boolean(png),'hy_png_no_exportable');
  const sha256=await huellaHibridaPiro(png);
  const manifest={...actual,rect,matrizRaiz,sha256};
  manifest.registroSha256=await huellaHibridaPiro(new TextEncoder().encode(canonRegistro(manifest)));
  return {manifest,png,diagnostico};
}
export async function reinsertarPasadaHibridaPiro(ctx,o,datos){
  const actual=contratoActual(ctx,o.fuenteSha256,datos);
  const {manifest:m,png}=o.paquete||{};
  exigir(m&&Object.keys(actual).every(k=>mismo(actual[k],m[k]))&&rectValido(m.rect,actual.w,actual.h)&&
    matrizValida(m.matrizRaiz)&&SHA.test(m.sha256||''),'hy_reinsercion_no_coincide');
  exigir(png instanceof Blob&&png.type==='image/png'&&png.size>=33&&
    png.size<=Math.min(16*1024*1024,actual.w*actual.h*5+4096),'hy_png_invalido');
  const bytes=await png.arrayBuffer();
  const cabecera=new Uint8Array(bytes,0,16), hdr=new DataView(bytes);
  exigir(PNG.every((x,i)=>cabecera[i]===x)&&hdr.getUint32(8)===13&&
    cabecera[12]===73&&cabecera[13]===72&&cabecera[14]===68&&cabecera[15]===82,'hy_png_invalido');
  exigir(hdr.getUint32(16)===m.rect[2]&&hdr.getUint32(20)===m.rect[3],'hy_rect_no_coincide');
  exigir(await huellaHibridaPiro(bytes)===m.sha256,'hy_huella_png_no_coincide');
  exigir(SHA.test(m.registroSha256||'')&&await huellaHibridaPiro(new TextEncoder().encode(canonRegistro(m)))===
    m.registroSha256,'hy_huella_registro_no_coincide');
  const bmp=await createImageBitmap(png);
  try {
    exigir(bmp.width===m.rect[2]&&bmp.height===m.rect[3],'hy_rect_no_coincide');
    ctx.save();
    try {
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalAlpha=1;
      ctx.globalCompositeOperation='source-over';
      ctx.imageSmoothingEnabled=false;
      ctx.drawImage(bmp,m.rect[0],m.rect[1]);
    } finally {ctx.restore();}
  } finally {bmp.close();}
  return {manifest:m};
}
