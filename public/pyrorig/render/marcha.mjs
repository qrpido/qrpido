import {actuar} from "./gestos.mjs";
import {ciclos} from './ciclos.mjs';
import {rotar,resolverIkPierna2HuesosPiro} from './cinematica.mjs';
import {faltantes,puntos,distancia,inferirFlexionPiernas} from '../factory/cuerpo.mjs';
import {obtenerMarcha} from './marchas/index.mjs';

const lados=['Del','Tras'];
const sumar=(p,x,y)=>({x:p.x+x,y:p.y+y});
const fase=n=>n-Math.floor(n);
function pose(c,t){
  const i=Math.min(3,Math.floor(4*t)),a=c.frames[i],b=c.frames[i+1];
  const u=(t-a.p)/(b.p-a.p),s=u*u*(3-2*u);
  return k=>a[k]+(b[k]-a[k])*s;
}
export function prepararMarcha(v,r,suelas={}){
  if(faltantes(v).length)throw Error('Marca primero '+faltantes(v).join(', '));
  const p=puntos(v),c=ciclos[r.accion]||ciclos.caminar,corre=r.accion==='correr';
  const perfil=corre?obtenerMarcha('normal'):obtenerMarcha(r.estilo);
  const flex=inferirFlexionPiernas(v,r),espejar=Boolean(r.espejar);
  const piernas=lados.map(l=>{
    const h=p['cadera'+l],k=p['rodilla'+l],a=p['tobillo'+l];
    const m=distancia(h,k),n=distancia(k,a);
    if(Math.min(m,n)<1||a.y<=h.y)throw Error('Revisa la cadera, rodilla y tobillo '+l+'.');
    return {l,h,k,a,largo:m+n,suela:suelas[l]??0};
  });
  const L=Math.min(...piernas.map(q=>q.largo)),duracion=(c.durCiclo*(corre?1:(perfil.multDuracion||1)))/r.ritmo;
  const piso=Math.max(...piernas.map(q=>q.a.y+q.suela));
  const frente=['frente','espalda'].includes(v.k);
  const xCentro=(p.caderaDel.x+p.caderaTras.x)/2;
  const dLocal=espejar?-r.direccion:r.direccion;
  const multAv=corre?1:(perfil.multAvance||1);
  const esc34=corre?0.8:(perfil.escalaTresCuartos??0.8);
  const escalaVista=(r.accion==="quieto"||frente)?0:(v.k==='perfil'?1:esc34);
  const avance=escalaVista*dLocal*L*r.paso*(corre?1.43:.85)*multAv;
  const yawAmp=(corre||frente)?0:((perfil.yawCadera||0)*L*Math.min(1,r.paso));
  const expVuelo=corre?1:(perfil.curvaVueloExp??1);
  const signoTronco=corre?1:(perfil.signoTronco??1);

  // Compensación de pelvis base (AUD-04): evita tirones verticales asimétricos cuando una pierna tiene menor alcance efectivo
  let dyBase=0;
  if(r.accion!=='quieto'&&!corre&&perfil.compensarPelvis){
    dyBase=L*(perfil.pelvisAlta??-0.008);
    for(let s=0;s<96;s++){
      const fs=s/96,ywDel=Math.cos(2*Math.PI*fs)*dLocal*yawAmp;
      for(const {h,a,suela,l,largo} of piernas){
        const yw=l==='Del'?ywDel:-ywDel,hx=h.x+yw;
        const desfase=perfil.desfase?.[l]??(l==='Del'?0:.5);
        const apoyo=perfil.apoyo?.[l]??0.58;
        const altMult=perfil.altura?.[l]??1;
        const centrar=!frente&&perfil.centrarCadera!==false;
        const sesgo=!frente?(perfil.sesgoX?.[l]||0)*L*(dLocal>=0?1:-1):0;
        const baseX=centrar?(xCentro+sesgo):a.x;
        const u=fase(fs+desfase),z=Math.max(0,(u-apoyo)/(1-apoyo));
        const zLift=(expVuelo!==1&&z>0)?Math.pow(z,expVuelo):z;
        const altura=L*.12*altMult*Math.sin(Math.PI*zLift)**2;
        const x=baseX+avance*(apoyo/2-u+z*z*(3-2*z));
        const y=piso-suela-altura;
        const radio=largo*.998;
        if(Math.abs(x-hx)<radio){
          const mn=y-h.y-Math.sqrt(radio**2-(x-hx)**2);
          if(mn>dyBase)dyBase=mn;
        }
      }
    }
  }

  function evaluar(seg){
    if(r.accion==="quieto"){
      const q=Object.fromEntries(Object.entries(p).map(([k,a])=>[k,{x:a.x,y:a.y}]));
      return {q,dx:0,dy:0,piso,cabeza:0,contactos:{Del:true,Tras:true},pies:{Del:0,Tras:0},espejar,flexion:flex,estilo:perfil.id,pelvis:{deseada:0,real:0,base:0,limiteDel:0,limiteTras:0,acotada:false},giros:actuar(p,q,r,seg)};
    }
    const t=seg/duracion,f=fase(t),dx=t*avance;
    const ang=pose(c,f),d=dLocal;
    const troncoBase=(!corre&&!frente)?((perfil.troncoBase||0)+(perfil.troncoAsim?.(f)||0)):0;
    const tronco=signoTronco*(ang('rotCuerpo')+troncoBase)*d*(frente?0:1);
    const yawDel=Math.cos(2*Math.PI*f)*d*yawAmp;
    const objetivos=piernas.map(({h,a,suela,l,largo})=>{
      const yw=l==='Del'?yawDel:-yawDel;
      const hx=h.x+yw;
      const desfase=corre?(l==='Del'?0:.5):(perfil.desfase?.[l]??(l==='Del'?0:.5));
      const apoyo=corre?0.36:(perfil.apoyo?.[l]??0.58);
      const altMult=corre?1:(perfil.altura?.[l]??1);
      const centrar=!corre&&!frente&&perfil.centrarCadera!==false;
      const sesgo=(!corre&&!frente)?(perfil.sesgoX?.[l]||0)*L*(d>=0?1:-1):0;
      const baseX=centrar?(xCentro+sesgo):a.x;
      const u=fase(t+desfase),z=Math.max(0,(u-apoyo)/(1-apoyo));
      const zLift=(!corre&&expVuelo!==1&&z>0)?Math.pow(z,expVuelo):z;
      const altura=L*(corre ? 0.235:.12)*altMult*Math.sin(Math.PI*zLift)**2;
      const x=baseX+avance*(apoyo/2-u+z*z*(3-2*z));
      const y=piso-suela-altura;
      const radio=largo*.998;
      if(Math.abs(x-hx)>=radio)throw Error('Acorta el paso o revisa la posición de los tobillos.');
      const orientPie=frente?0:(flex.orientacion||flex[l]||1);
      const giroPie=u<apoyo?0:Math.sin(Math.PI*2*z)*(corre?14:8)*orientPie;
      return {x,y,yw,apoyo:u<apoyo,giroPie,min:y-h.y-Math.sqrt(radio**2-(x-hx)**2)};
    });
    const faseBaja=corre?0:(perfil.faseBaja||0);
    const ondula=Math.sin(2*Math.PI*(f-faseBaja))**2;
    const pelvisBaja=perfil.pelvisBaja??0.062,pelvisAlta=perfil.pelvisAlta??0.014;
    const pelvisExtra=(!corre&&perfil.pelvisExtra)?perfil.pelvisExtra(f,L):0;
    let dyDeseada;
    if(corre){
      dyDeseada=L*(0.075-.17*Math.sin(2*Math.PI*(f+.08))**2);
    }else if(perfil.compensarPelvis){
      const amp=L*(perfil.ampPelvis??0.036);
      const alto=dyBase+L*(perfil.margenPelvis??0.002);
      dyDeseada=alto+amp*(1-ondula)+pelvisExtra;
    }else{
      dyDeseada=L*(pelvisBaja-(pelvisBaja-pelvisAlta)*ondula)+pelvisExtra;
    }
    const dy=Math.max(...objetivos.map(q=>q.min),dyDeseada);
    const pelvis={deseada:dyDeseada,real:dy,base:dyBase,limiteDel:objetivos[0].min,limiteTras:objetivos[1].min,acotada:dy>dyDeseada+1e-6};
    const q={},contactos={},pies={};
    for(const [k,pt] of Object.entries(p))q[k]=sumar(rotar(pt,p.pelvis,tronco),dx,dy);
    for(const [i,{l,h,k,a}] of piernas.entries()){
      const obj=objetivos[i],yw=obj.yw;
      const signo=flex[l];
      const sol=resolverIkPierna2HuesosPiro({pivotes:p,rodillaBendSign:signo},l==='Del'?'del':'tras',0,{x:obj.x-yw,y:obj.y-dy});
      if(!sol.alcanzable)throw Error('Paso fuera del alcance de la pierna '+l+'. Revisa sus proporciones.');
      q['cadera'+l]=sumar(h,dx+yw,dy);
      q['rodilla'+l]=sumar(rotar(k,h,sol.rotMusloLocalDeg),dx+yw,dy);
      q['tobillo'+l]=sumar(obj,dx,0);contactos[l]=obj.apoyo;pies[l]=obj.giroPie;
      const s='hombro'+l,b='codo'+l,w='muneca'+l,suf=i?'Tras':'';
      if(p[s]&&p[b]){
        const escB=(frente ? 0.26 : 1)*(corre?1:(perfil.brazoMult?.[l]??1));
        const brazo=ang('rotBrazo'+suf)*d*escB;
        const llevar=(pt,origen,dest,grados)=>sumar(rotar(pt,origen,grados),dest.x-origen.x,dest.y-origen.y);
        q[b]=llevar(p[b],p[s],q[s],brazo);
        if(p[w]){
          const a1=Math.atan2(p[b].y-p[s].y,p[b].x-p[s].x),a2=Math.atan2(p[w].y-p[b].y,p[w].x-p[b].x);
          let dif=(a2-a1)*180/Math.PI;
          while(dif>180)dif-=360;while(dif<-180)dif+=360;
          const crudo=ang('rotAntebrazo'+suf);
          const gestoLibre=(r.gestos?.[l]??'libre')==='libre';
          let relaja=0;
          if(gestoLibre){
            if(!corre&&Math.abs(dif)>28)relaja=-(dif-Math.sign(dif)*18)*0.72;
            else if(corre&&Math.abs(dif)>75)relaja=-(dif-Math.sign(dif)*60)*0.5;
          }
          const antBase=(!corre&&Math.abs(dif)>10)?(crudo+10)*0.65:crudo;
          const orientB=frente?d*0.26:(flex.orientacion||1);
          q[w]=llevar(p[w],p[b],q[b],brazo+relaja+antBase*orientB);
        }
      }
    }
    const cabeza=ang('rotCab')*d;
    if(q.cabeza_pivote&&q.mandibula_bisagra)q.mandibula_bisagra=rotar(q.mandibula_bisagra,q.cabeza_pivote,cabeza);
    return {q,dx,dy,contactos,pies,espejar,flexion:flex,estilo:perfil.id,piso,pelvis,giros:actuar(p,q,r,seg),cabeza:cabeza+tronco};
  }
  return {evaluar,duracion,avance,piso,L,p,espejar,flexion:flex,estilo:perfil.id,dyBase};
}
