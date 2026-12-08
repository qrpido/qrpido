
import * as H from './modules/piro-manos-expresivas-v1.3.js';import * as S from './modules/piro-anclaje-suelo-tobillos-v1.6.js';
const names='cabeza torso pelvis brazo_der_sup brazo_der_ant brazo_izq_sup brazo_izq_ant muslo_der pant_der muslo_izq pant_izq zapato_der zapato_izq expresion'.split(' ');
const load=src=>new Promise((res,rej)=>{const i=new Image;i.onload=()=>res(i);i.onerror=rej;i.src=src});
const A=Object.fromEntries(await Promise.all(names.map(async n=>[n,await load('./assets/'+n+'.png')])));
const cut=H.cortarHojaGestosMano2x2Piro(await load('./assets/manos-2x2.png'),{slotIds:['saludo_abierta','puno_transicion','dedo_medio','rock_cuernos'],ladoAncla:'abajo',ladoBrazo:'derecho',palmaHaciaVisor:true,paddingPx:8});
const C=document.querySelector('canvas'),c=C.getContext('2d',{willReadFrequently:true}), rad=Math.PI/180;
const P=(x,y)=>({x,y}), pt={pelvis:P(557,904),caderaDel:P(475,921),rodillaDel:P(490,1110),tobilloDel:P(452,1289),caderaTras:P(625,920),rodillaTras:P(644,1104),tobilloTras:P(619,1289)};
const D=S.normalizarDescriptorSueloPiro({pivotes:pt,ySueloPx:1365,rodillaBendSign:1});
const rp=(a,o,r)=>P(o.x+(a.x-o.x)*Math.cos(r*rad)-(a.y-o.y)*Math.sin(r*rad),o.y+(a.x-o.x)*Math.sin(r*rad)+(a.y-o.y)*Math.cos(r*rad));
const img=(n,x,y,w,h)=>c.drawImage(A[n],x,y,w,h);
const joint=(p,r,fn)=>{c.save();c.translate(p.x,p.y);c.rotate(r*rad);c.translate(-p.x,-p.y);fn();c.restore()};
const smooth=(a,b,f)=>{const t=Math.max(0,Math.min(1,(f-a)/(b-a)));return t*t*(3-2*t)};
const bump=(a,b,d,e,f)=>smooth(a,b,f)*(1-smooth(d,e,f));
function stage(f){
 let g=c.createLinearGradient(0,0,0,720);g.addColorStop(0,'#182d39');g.addColorStop(.73,'#253d47');g.addColorStop(1,'#10242c');c.fillStyle=g;c.fillRect(0,0,1280,720);
 let g2=c.createRadialGradient(781,309,40,781,309,440);g2.addColorStop(0,'#9ea08547');g2.addColorStop(1,'#b3a78300');c.fillStyle=g2;c.fillRect(330,0,950,720);
 c.strokeStyle='#b9be9a27';c.lineWidth=2;c.strokeRect(465,62,741,579);c.strokeStyle='#b9be9a16';c.strokeRect(475,72,721,559);c.fillStyle='#101e2b77';c.fillRect(0,647,1280,74);
 c.beginPath();c.ellipse(787,647,201,26,0,0,7);const s=c.createRadialGradient(787,647,26,787,647,197);s.addColorStop(0,'#070b15bd');s.addColorStop(1,'#10192300');c.fillStyle=s;c.fill();
 c.fillStyle='#d3ab70';c.fillRect(80,285,38,3);c.font='600 15px sans-serif';c.fillText('PIRO STUDIO  /  PRUEBA DE RIG',80,263);c.fillStyle='#fff1d9';c.font='700 64px Georgia';c.fillText('Don Bruno',76,354);c.fillStyle='#a3bbc0';c.font='18px sans-serif';c.fillText('PERSONAJE 03 · VISTA ¾',82,394);
 c.fillStyle='#c0a77e';c.font='600 13px sans-serif';c.fillText('LABORATORIO DE ANIMACIÓN',80,668);
}
function leg(which,drop){
 const near=which==='del',s=near?'der':'izq',k=near?'Del':'Tras',hip=pt['cadera'+k],knee=pt['rodilla'+k],ank=pt['tobillo'+k];
 const z=S.resolverIkPierna2HuesosPiro(D,which,0,P(ank.x,ank.y-drop));
 c.save();c.translate(0,drop);
 joint(hip,z.rotMusloLocalDeg,()=>{
   img('muslo_'+s,hip.x-77,hip.y-45,154,254);
   joint(knee,z.rotRodillaDeg,()=>img('pant_'+s,ank.x-58,knee.y-24,133,222));
 });
 c.restore();
 const calc=rp(rp(ank,knee,z.rotRodillaDeg),hip,z.rotMusloLocalDeg);
 return {reachable:z.alcanzable,pinError:Math.hypot(calc.x-ank.x,calc.y+drop-ank.y)};
}
function shoe(s,a){img('zapato_'+s,a.x-51,1285,162,80)}
function arm(s,shoulder,a,b,gesture,near){
 const el=P(shoulder.x+(near?-37:27),shoulder.y+156),w=P(el.x+(near?-15:21),el.y+147);
 const W=rp(rp(w,el,b),shoulder,a),E=rp(el,shoulder,a);
 const dir=Math.atan2(W.x-E.x,E.y-W.y),axis=dir/rad;
 let hand={};
 const pos={x:W.x-Math.sin(dir)*5,y:W.y+Math.cos(dir)*5,rotMundoDeg:axis,ejeAntebrazoVerticalDeg:axis,ladoBrazoEsperado:near?'derecho':'izquierdo',autoEspejarManoOpuesta:true,anchoPunoMangaPx:54,altoCabezaPx:378,autoEscalarPorPuno:true,solapeMangaPx:8};
 if(cut.sprites?.[gesture]) hand=H.componerManoExpresivaPiro(c,cut.sprites[gesture],pos);
 joint(shoulder,a,()=>{
  joint(el,b,()=>img('brazo_'+s+'_ant',el.x-58,el.y-21,116,175));
  img('brazo_'+s+'_sup',near?shoulder.x-92:shoulder.x-55,shoulder.y-39,132,211);
 });return {ok:hand.ok,audit:hand.auditoria,axis,wrist:W};
}
export const versionesActivas=[S.PIRO_ANCLAJE_SUELO_VERSION,H.PIRO_MANOS_EXPRESIVAS_VERSION];
export const auditoriaCorte=cut.auditoria;
export function dibujarCuadro(f){
 stage(f);const drop=79*bump(15,41,47,67,f);const wave=bump(60,79,102,119,f);const nod=bump(90,102,106,119,f), body=6*(drop/79);
 c.save();c.translate(543,7);c.scale(.468,.468);
 shoe('izq',pt.tobilloTras);
 const aa=leg('tras',drop);
 shoe('der',pt.tobilloDel);
 const ab=leg('del',drop);
 c.translate(0,drop);
 img('pelvis',382,811,329,196);
 let far,near;
 joint(P(551,865),body,()=>{
 far=arm('izq',P(697,544),-9-9*(drop/79),-8+22*(drop/79),'puno_transicion',false);
 img('torso',336,431,421,468);
 near=arm('der',P(409,544),7+37*wave+5*(drop/79),10+95*wave+11*Math.sin(f*.54)*wave,wave>.27?'saludo_abierta':'puno_transicion',true);
 joint(P(554,476),-5*(drop/79)+4*nod,()=>{
 img('cabeza',367,116,358,378);
 if(nod>.55) img('expresion',367,116,358,378);
 });
 });
 c.restore();
 return {f,drop,aa,ab,far,near};
}
