import { exigir, huella } from '../core/base.mjs';

const tipos=['image/png','image/jpeg','image/webp'];
async function preparar(blob,nombre){
  exigir(blob.size>0&&blob.size<=24*1024*1024,'Usa imágenes de hasta 24 MB.');
  const bytes=new Uint8Array(await blob.slice(0,12).arrayBuffer());
  const tipo=bytes[0]===137&&bytes[1]===80?tipos[0]:bytes[0]===255&&bytes[1]===216?tipos[1]:
    String.fromCharCode(...bytes.slice(8))==='WEBP'?tipos[2]:null;
  exigir(tipo,'Selecciona un PNG, JPEG o WebP.');
  const original=blob.slice(0,blob.size,tipo),url=URL.createObjectURL(original);
  const im=new Image();
  try{
    await new Promise((ok,no)=>{im.onload=ok;im.onerror=()=>no(Error('Imagen ilegible'));im.src=url});
    const w=im.naturalWidth,h=im.naturalHeight,sc=Math.min(1,240/Math.max(w,h));
    const cv=document.createElement('canvas');
    cv.width=Math.max(1,Math.round(w*sc));cv.height=Math.max(1,Math.round(h*sc));
    cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
    const mini=await new Promise(ok=>cv.toBlob(ok,'image/png'));
    exigir(mini,'No se pudo generar la miniatura.');
    return {nombre:nombre.slice(0,180),w,h,original,mini,sha:await huella(original)};
  }finally{URL.revokeObjectURL(url)}
}

export { preparar };
