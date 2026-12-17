import {modo,mano,lados} from '../factory/gestos.mjs';
const rad=Math.PI/180;
const largo=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
function extremo(a,n,grados,d){
  return {x:a.x+d*n*Math.cos(grados*rad),y:a.y+n*Math.sin(grados*rad)};
}
// Ángulos absolutos en el plano de dibujo. No escalar ni deformar las piezas.
export function actuar(p,q,r,t){
  const giros={};
  const onda=Math.sin(t*2*Math.PI*r.ritmo/1.6);
  for(const l of lados){
    const g=modo(r,l);
    if(g==='libre')continue;
    const s='hombro'+l,e='codo'+l,w='muneca'+l;
    if(!p[s]||!p[e]||!p[w])throw Error('Marca hombro, codo y muñeca del brazo '+(l==='Del'?'delantero':'trasero')+'.');
    const a=largo(p[s],p[e]),b=largo(p[e],p[w]);
    if(Math.min(a,b)<1)throw Error('Separa los pivotes del brazo.');
    const [brazo,ante,m]={
      saludo:[-14+3*onda,-83+13*onda,16*onda],
      indice:[6+onda,-9+onda,0],
      palma:[55+8*onda,-32-15*onda,-18+6*onda],
      agarre:[62,-26,0]
    }[g];
    q[e]=extremo(q[s],a,brazo,r.direccion);
    q[w]=extremo(q[e],b,ante,r.direccion);
    giros[l]=r.direccion*m*rad;
  }
  return giros;
}
export function acoplar(r,l,imagenes,muneca,rotacion){
  const c=r.capas[mano(r,l)]||r.capas['mano'+l],f=imagenes.get(c?.pieza);
  if(!f)return null;
  const giro=rotacion+c.giro*rad;
  const manoLista={f,x:muneca.x,y:muneca.y,giro,s:c.s};
  const o=modo(r,l)==='agarre'&&r.capas['objeto'+l];
  if(!o)return [manoLista];
  const x=(o.x*f.img.naturalWidth-f.piv.x)*c.s,y=(o.y*f.img.naturalHeight-f.piv.y)*c.s;
  const objeto={f:imagenes.get(o.pieza),x:muneca.x+x*Math.cos(giro)-y*Math.sin(giro),
    y:muneca.y+x*Math.sin(giro)+y*Math.cos(giro),giro:giro+o.giro*rad,s:o.s};
  return o.encima?[manoLista,objeto]:[objeto,manoLista];
}
