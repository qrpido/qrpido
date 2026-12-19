import {segmentosRigUniversal} from './rig-universal.mjs';
const cadenas=[
  ['pelvis','torso','cuello_base','cabeza_pivote','mandibula_bisagra'],
  ...['Del','Tras'].flatMap(lado=>[
    ['torso','hombro'+lado,'codo'+lado,'muneca'+lado],
    ['pelvis','cadera'+lado,'rodilla'+lado,'tobillo'+lado]
  ])
];
// Conservar coordenadas en píxeles del original. Un punto ausente corta la cadena.
export function segmentos(v){
  const puntos=new Map(v.puntos.map(p=>[p.k,p]));
  const resultado=[];
  for(const cadena of cadenas)for(let i=1;i<cadena.length;i++){
    const a=puntos.get(cadena[i-1]),b=puntos.get(cadena[i]);
    if(a&&b)resultado.push({a,b,longitud:Math.hypot(b.x-a.x,b.y-a.y)});
  }
  if(v?.rigUniversal?.huesos)resultado.push(...segmentosRigUniversal(v.rigUniversal,v.w||1,v.h||1));
  return resultado;
}
