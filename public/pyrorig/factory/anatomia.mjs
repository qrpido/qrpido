// Los tres puntos se miden en píxeles de la vista. La raíz de cada cadena
// conserva la transformación mundial que le dieron sus antecesores.
import {poseEn} from './articulado.mjs';
const rad=Math.PI/180;
const rango=(t,a,b)=>Math.min(b,Math.max(a,t));
const ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const distancia=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
const normDeg=d=>((d+180)%360+360)%360-180;
const UMBRAL_RECTA=0.035; // ~2° de histéresis para evitar cambios de rama por ruido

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
export function resolverIKDesdePose(m,pose,w,h,id,objetivo,sentido=0,opts={}){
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
    const sSin=Math.sin(q-p);
    const casiRecta=Math.abs(sSin)<UMBRAL_RECTA;
    const error=Math.hypot(l*Math.cos(p)+r*Math.cos(q)-x,l*Math.sin(p)+r*Math.sin(q)-y);
    const salto=Math.hypot(i-alfa,j-beta);
    const penal=sentido&&!(casiRecta&&!opts?.estricto)&&sentido*sSin<-1e-7?1:0;
    if(!mejor||penal<mejor.penal||(penal===mejor.penal&&(error<mejor.error-1e-6||
       (Math.abs(error-mejor.error)<=1e-6&&salto<mejor.salto))))
      mejor={error,salto,penal,casiRecta,sinFlexion:sSin,ramaCompatible:penal===0,incompatible:Boolean(opts?.estricto&&penal!==0),giros:[[a.id,i],[b.id,j]]};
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
export function resolverIK(m,w,h,f,id,objetivo,sentido=0,opts={}){
  return resolverIKDesdePose(m,poseEn(m,w,h,f/24),w,h,id,objetivo,sentido,opts);
}
export function fijarIK(m,f,resultado){
  if(!resultado||resultado.incompatible)return;
  for(const [id,a] of resultado.giros){
    const b=m.huesos.find(x=>x.id===id);
    b.claves=b.claves.filter(k=>k.f!==f);
    b.claves.push({f,a:Math.round(a*1e5)/1e5});
    b.claves.sort((p,q)=>p.f-q.f);
  }
}

// FA-02: Previsualizar o aplicar espejo de flexión en un cuadro, tramo o clip completo,
// preservando posición del extremo (<0.001 px si alcanzable) y compensando orientación de bota/mano.
export function espejarFlexionTramo(m,w,h,id,{sentido=0,alcance='cuadro',cuadro=0,inicio=0,fin=m.frames-1,compensarExtremo=true,soloPrevia=false}={}){
  const trio=cadena(m,id);
  if(!trio)return {ok:false,bloqueado:true,sentidoAplicado:0,cuadrosModificados:[],incompatibles:[],maxErrorPx:0,respaldo:[],montajePreview:null};
  const [a0,b0,c0]=trio;
  const fSet=new Set();
  if(alcance==='cuadro'){
    fSet.add(Math.max(0,Math.min(m.frames-1,Math.trunc(cuadro))));
  }else{
    const lo=alcance==='clip'?0:Math.max(0,Math.min(m.frames-1,Math.trunc(inicio)));
    const hi=alcance==='clip'?m.frames-1:Math.max(lo,Math.min(m.frames-1,Math.trunc(fin)));
    for(const hObj of [a0,b0,c0]){
      for(const k of (hObj.claves||[]))if(k.f>=lo&&k.f<=hi)fSet.add(k.f);
    }
    if(!fSet.size){fSet.add(lo);if(hi!==lo)fSet.add(hi);}
  }
  const cuadros=[...fSet].sort((x,y)=>x-y);
  // Si sentido === 0 (Auto), invertir respecto a la flexión geométrica actual del cuadro de referencia
  let sentidoObj=sentido;
  if(!sentidoObj){
    const pRef=poseEn(m,w,h,cuadros[0]/24);
    const pA=pRef.get(a0.id),pB=pRef.get(b0.id),pC=pRef.get(c0.id);
    const a1=Math.atan2(pB.y-pA.y,pB.x-pA.x),a2=Math.atan2(pC.y-pB.y,pC.x-pB.x);
    sentidoObj=Math.sin(a2-a1)>=0?-1:1;
  }
  const respaldo=[a0,b0,c0].map(x=>[x.id,structuredClone(x.claves)]);
  const respaldoFlex=m.flexiones?structuredClone(m.flexiones):undefined;
  const trabajo=structuredClone(m);
  const a=trabajo.huesos.find(x=>x.id===a0.id);
  const b=trabajo.huesos.find(x=>x.id===b0.id);
  const c=trabajo.huesos.find(x=>x.id===c0.id);
  const cuadrosModificados=[],incompatibles=[];
  let maxErrorPx=0;

  for(const f of cuadros){
    const poseOrig=poseEn(m,w,h,f/24);
    const pC=poseOrig.get(c0.id);
    const hereda=poseOrig.get(a0.padre)?.rot??0;
    const sol=resolverIKDesdePose(m,poseOrig,w,h,id,{x:pC.x,y:pC.y},sentidoObj,{estricto:true});
    if(!sol||sol.incompatible||sol.error>0.001){
      incompatibles.push({
        cuadro:f,
        error:sol?Math.round(sol.error*1e6)/1e6:Infinity,
        motivo:sol?.incompatible?'Rama bloqueada por límites angulares':'Límites impiden alcanzar el objetivo (< 0,001 px)'
      });
      continue;
    }
    fijarIK(trabajo,f,sol);
    if(compensarExtremo){
      const rotBNuevo=hereda+(sol.giros[0][1]+sol.giros[1][1])*rad;
      const angC=rango(normDeg((pC.rot-rotBNuevo)/rad),c.min??-360,c.max??360);
      c.claves=c.claves.filter(k=>k.f!==f);
      c.claves.push({f,a:Math.round(angC*1e5)/1e5});
      c.claves.sort((p,q)=>p.f-q.f);
    }
    maxErrorPx=Math.max(maxErrorPx,sol.error);
    cuadrosModificados.push(f);
  }
  const ok=incompatibles.length===0&&cuadrosModificados.length>0;
  if(ok){
    trabajo.flexiones={...(trabajo.flexiones||{}),[id]:sentidoObj};
    if(!soloPrevia){
      a0.claves=a.claves;b0.claves=b.claves;c0.claves=c.claves;
      m.flexiones=trabajo.flexiones;
    }
  }
  return {
    ok,
    bloqueado:!ok,
    sentidoAplicado:sentidoObj,
    cuadrosModificados,
    incompatibles,
    maxErrorPx:Math.round(maxErrorPx*1e6)/1e6,
    respaldo,
    respaldoFlex,
    montajePreview:soloPrevia&&ok?trabajo:null
  };
}

// FA-03: Curva de trayectoria y velocidad de un extremo relativa a su raíz (hombro/cadera)
export function analizarTrayectoriaExtremo(m,w,h,id,{umbralPx=25,factorMediana=1.8}={}){
  const trio=cadena(m,id);
  const raizId=trio?trio[0].id:m.huesos.find(b=>b.id===id)?.padre;
  const puntos=[];
  let prev=null;
  for(let f=0;f<m.frames;f++){
    const pose=poseEn(m,w,h,f/24);
    const p=pose.get(id);
    const r=raizId?pose.get(raizId):null;
    if(!p)continue;
    const rx=r?r.x:0,ry=r?r.y:0;
    const relX=p.x-rx,relY=p.y-ry;
    const deltaGlobalPx=prev?Math.hypot(p.x-prev.x,p.y-prev.y):0;
    const deltaRelativoPx=prev?Math.hypot(relX-prev.relX,relY-prev.relY):0;
    const item={f,x:p.x,y:p.y,raizX:rx,raizY:ry,relX,relY,deltaGlobalPx,deltaRelativoPx};
    puntos.push(item);
    prev=item;
  }
  const picos=[];
  for(let i=1;i<puntos.length;i++){
    const win=[];
    for(let j=Math.max(1,i-4);j<=Math.min(puntos.length-1,i+4);j++)win.push(puntos[j].deltaRelativoPx);
    win.sort((a,b)=>a-b);
    const med=win[Math.floor(win.length/2)]||0;
    const d=puntos[i].deltaRelativoPx;
    const superaUmbral=d>umbralPx;
    const superaMediana=d>10&&med>0.5&&d>med*factorMediana;
    if(superaUmbral||superaMediana){
      puntos[i].pico=true;
      picos.push({cuadro:puntos[i].f,deltaRelativoPx:Math.round(d*100)/100,medianaLocal:Math.round(med*100)/100,superaUmbral,superaMediana});
    }
  }
  const maxRelPx=puntos.reduce((mx,p)=>Math.max(mx,p.deltaRelativoPx),0);
  return {id,raizId,puntos,picos,maxRelPx:Math.round(maxRelPx*100)/100};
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
