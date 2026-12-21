// Evidencia visual en coordenadas de textura, compartida por el editor y la escena.
const cache = new WeakMap();
export function medirTinta(img) {
  if (!img || !img.width || !img.height) return null;
  if (cache.has(img)) return cache.get(img);
  try {
    const cv=document.createElement('canvas');
    const s=Math.min(1,512/Math.max(img.width,img.height));
    cv.width=Math.max(1,Math.round(img.width*s));
    cv.height=Math.max(1,Math.round(img.height*s));
    const ctx=cv.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(img,0,0,cv.width,cv.height);
    const rgba=ctx.getImageData(0,0,cv.width,cv.height).data;
    let n=0;
    const alfa=new Uint8Array(cv.width*cv.height);
    for(let i=0;i<alfa.length;i++)if(rgba[4*i+3]>=12){alfa[i]=1;n++}
    const info={n,cerca(x,y,r){
      const sx=cv.width/img.width,sy=cv.height/img.height;
      for(let j=Math.max(0,Math.floor((y-r)*sy));j<Math.min(cv.height,(y+r)*sy);j++)
        for(let i=Math.max(0,Math.floor((x-r)*sx));i<Math.min(cv.width,(x+r)*sx);i++)
          if(alfa[j*cv.width+i])return true;
      return false;
    }};
    cache.set(img,info);
    return info;
  } catch {return null}
}

export function inspeccionarMontaje(m,imgs,w,h){
  const visibles=new Set(),dudas=[],huecos=[],ramas=new Map(),tintas=new Map();
  const tabla=new Map(m.huesos.map(b=>[b.id,b]));
  for(const b of m.huesos){
    const grupo=b.id.match(/^(brazo|pierna|ala|cola|tentaculo)_\d+/)?.[0];
    if(grupo&&!ramas.has(grupo))ramas.set(grupo,[]);
    if(grupo)ramas.get(grupo).push(b);
    if(!b.pieza)continue;
    const t=medirTinta(imgs.get(b.pieza)?.img);
    if(!t){dudas.push(b.id);continue}
    if(t.n){visibles.add(b.id);tintas.set(b.id,t)}
  }
  function cubre(b,p){
    const {img,piv}=imgs.get(b.pieza),a=b.giro*Math.PI/180;
    const dx=(p.x-b.x)*w/b.s,dy=(p.y-b.y)*h/b.s;
    return tintas.get(b.id).cerca((piv?.x??img.width/2)+dx*Math.cos(a)+dy*Math.sin(a),
      (piv?.y??img.height/2)+dy*Math.cos(a)-dx*Math.sin(a),Math.max(3,Math.min(w,h)*.012/b.s));
  }
  const problemas=[];
  if(dudas.length)problemas.push('Sin lectura de imagen en '+dudas.join(', '));
  if(visibles.size<2)problemas.push('Montaje rígido o vacío. Asigna piezas visibles a las articulaciones.');
  for(const [grupo,lista] of ramas){
    const faltan=lista.filter(b=>!visibles.has(b.id)&&
      !(visibles.has(b.padre)&&tabla.get(b.padre).piel?.hijo===b.id&&cubre(tabla.get(b.padre),b)));
    if(faltan.length)problemas.push(grupo+' · sin cobertura propia o piel en '+faltan.map(b=>b.id.split('_').at(-1)).join(', '));
    for(const b of lista){
      const padre=tabla.get(b.padre);
      if(!visibles.has(b.id)||!visibles.has(b.padre)||!lista.includes(padre))continue;
      if(!cubre(b,b)||!cubre(padre,b))huecos.push(b.id);
    }
  }
  if(huecos.length)problemas.push('Comprueba la unión en reposo de '+huecos.join(', '));
  // Los controles transparentes pueden mover gráficos descendientes.
  const efectivos=new Set(visibles);
  for(const b of [...m.huesos].reverse()){
    if(efectivos.has(b.id)&&b.padre)efectivos.add(b.padre);
    if(visibles.has(b.id)&&b.piel)efectivos.add(b.piel.hijo);
  }
  const sinEfecto=m.huesos.filter(b=>!efectivos.has(b.id)&&b.claves.some(k=>k.a!==b.claves[0].a));
  if(sinEfecto.length)problemas.push('Claves sin efecto visible en '+sinEfecto.map(b=>b.id).join(', '));
  return {visibles:[...visibles],problemas};
}

export function estadoVista(v,indice){
  if(!v)return 'Falta crear la vista';
  const p=indice.get(v.pieza);
  if(!p||p.w!==v.w||p.h!==v.h)return 'Referencia ausente o de otro tamaño';
  if(v.montaje?.activo){
    const faltan=v.montaje.huesos.filter(b=>b.pieza&&!indice.has(b.pieza));
    if(faltan.length)return 'Faltan piezas de '+faltan.map(b=>b.id).join(', ');
  }
  return '';
}
