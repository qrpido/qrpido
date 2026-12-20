// Los tres puntos se miden en píxeles de la vista. La raíz de cada cadena
// conserva la transformación mundial que le dieron sus antecesores.
import {poseEn} from './articulado.mjs';
const rad=Math.PI/180;
const rango=(t,a,b)=>Math.min(b,Math.max(a,t));
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const distancia=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);

export function cadena(m,id){
  const fin=m.huesos.find(x=>x.id===id);
  const medio=m.huesos.find(x=>x.id===fin?.padre);
  const raiz=m.huesos.find(x=>x.id===medio?.padre);
  if(!raiz)return null;
  if(fin.grupo!==undefined&&fin.grupo!==medio.grupo)return null;
  // Evita mover el tronco al tocar un hombro o una cadera.
  const rama=id.match(/^(brazo|pierna|ala|cola|tentaculo)_\d+_/i)?.[0];
  return rama&&raiz.id.startsWith(rama)&&medio.id.startsWith(rama)?[raiz,medio,fin]:null;
}
function candidatas(a,b,actual){
  const lo=b.min??-360,hi=b.max??360;
  const d=a/rad+360*Math.round((actual-a/rad)/360);
  return [...new Set([d-360,d,d+360,lo,hi,actual].map(x=>rango(x,lo,hi)))];
}
export function resolverIKDesdePose(m,pose,w,h,id,objetivo,sentido=0){
  const trio=cadena(m,id);
  if(!trio||!pose||![objetivo?.x,objetivo?.y].every(Number.isFinite))return null;
  const [a,b,c]=trio;
  const origen=pose.get(a.id),hereda=pose.get(a.padre)?.rot??0;
  if(!origen)return null;
  const reposo=x=>({x:x.x*w,y:x.y*h});
  const A=reposo(a),B=reposo(b),C=reposo(c);
  const l=distancia(A,B),r=distancia(B,C);
  if(Math.min(l,r)<1e-5)return null;
  const u=ang(A,B)+hereda,v=ang(B,C)-ang(A,B);
  const alfa=(origen.rot-hereda)/rad,beta=(pose.get(b.id).rot-origen.rot)/rad;
  const x=objetivo.x-origen.x,y=objetivo.y-origen.y;
  const flex=Math.acos(rango((x*x+y*y-l*l-r*r)/(2*l*r),-1,1));
  let mejor=null;
  function probar(i,j){
    const p=u+i*rad,q=p+v+j*rad;
    const error=Math.hypot(l*Math.cos(p)+r*Math.cos(q)-x,l*Math.sin(p)+r*Math.sin(q)-y);
    const salto=Math.hypot(i-alfa,j-beta);
    const penal=sentido&&sentido*Math.sin(q-p)<-1e-7?1:0;
    if(!mejor||penal<mejor.penal||(penal===mejor.penal&&(error<mejor.error-1e-6||
       (Math.abs(error-mejor.error)<=1e-6&&salto<mejor.salto))))
      mejor={error,salto,penal,giros:[[a.id,i],[b.id,j]]};
  }
  // Soluciones exactas, límites y puntos estacionarios de las cuatro fronteras.
  for(const doble of [flex,-flex,0,Math.PI]){
    for(const j of candidatas(doble-v,b,beta)){
      const k=v+j*rad;
      const giro=Math.atan2(y,x)-Math.atan2(r*Math.sin(k),l+r*Math.cos(k))-u;
      for(const i of candidatas(giro,a,alfa))probar(i,j);
    }
  }
  for(const i of [a.min??-360,a.max??360,alfa]){
    const p=u+i*rad;
    for(const j of candidatas(Math.atan2(y-l*Math.sin(p),x-l*Math.cos(p))-p-v,b,beta))probar(i,j);
  }
  return mejor;
}
export function resolverIK(m,w,h,f,id,objetivo,sentido=0){
  return resolverIKDesdePose(m,poseEn(m,w,h,f/24),w,h,id,objetivo,sentido);
}
export function fijarIK(m,f,resultado){
  if(!resultado)return;
  for(const [id,a] of resultado.giros){
    const b=m.huesos.find(x=>x.id===id);
    b.claves=b.claves.filter(k=>k.f!==f);
    b.claves.push({f,a:Math.round(a*1e5)/1e5});
    b.claves.sort((p,q)=>p.f-q.f);
  }
}

// Proyección del segundo pivote sobre la textura en reposo.
export function enlacePiel(b,hijo,w,h,piv){
  const dx=(hijo.x-b.x)*w/b.s,dy=(hijo.y-b.y)*h/b.s;
  const c=Math.cos(b.giro*rad),s=Math.sin(b.giro*rad);
  const x=dx*c+dy*s,y=dy*c-dx*s,l=Math.hypot(x,y);
  if(l<.01)return null;
  return {x:piv.x+x,y:piv.y+y,nx:x/l,ny:y/l,radio:l*b.piel.radio/100};
}

// Mezcla angular alrededor de la bisagra. En el eje de giro el radio se
// conserva, incluso cuando el promedio lineal de dos matrices colapsaría.
export function deformar(p,e,angulo,volumen){
  const x=p.x-e.x,y=p.y-e.y;
  const d=(x*e.nx+y*e.ny)/e.radio;
  const t=rango(.5+.5*d,0,1),peso=t*t*(3-2*t);
  const a=angulo*peso,cos=Math.cos(a),sin=Math.sin(a);
  const bulbo=1+volumen*.0018*Math.sin(angulo/2)**2*4*peso*(1-peso);
  const offset=(x*e.ny-y*e.nx)*(bulbo-1);
  const X=x+offset*e.ny,Y=y-offset*e.nx;
  return {x:e.x+X*cos-Y*sin,y:e.y+X*sin+Y*cos,peso};
}

// Estima extremos en la dirección indicada por el artista. Los percentiles
// descartan píxeles de contorno aislados y los márgenes transparentes.
export function sugerirExtremo(puntos,b,hijo,w,h,piv,iw,ih){
  const e=enlacePiel({...b,piel:{radio:40}},hijo,w,h,piv);
  if(!e||!puntos?.length)return null;
  const lista=puntos.map(p=>{
    const x=p.x*iw-piv.x,y=p.y*ih-piv.y;
    return {d:x*e.nx+y*e.ny,l:x*e.ny-y*e.nx};
  }).filter(p=>p.d>0).sort((a,b)=>a.d-b.d);
  if(lista.length<4)return null;
  const largo=lista[Math.floor(.95*(lista.length-1))].d;
  const borde=lista.filter(p=>p.d>.72*largo);
  const laterales=borde.map(p=>p.l);
  const radio=(Math.max(...laterales)-Math.min(...laterales))/2;
  const avance=Math.max(largo*.65,largo-radio);
  const angulo=Math.atan2(e.ny,e.nx)+b.giro*rad;
  return {x:rango(b.x+avance*b.s*Math.cos(angulo)/w,0,1),y:rango(b.y+avance*b.s*Math.sin(angulo)/h,0,1)};
}
