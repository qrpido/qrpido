import {crearCuerpo,distancia,bordeSuela,comprobarCuerpo} from '../factory/cuerpo.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {vistas} from '../factory/catalogo.mjs';
export function probarMarcha(ok){
  const puntos=[{k:'pelvis',x:100,y:90}];
  for(const l of ['Del','Tras']){
    for(const [k,y] of Object.entries({cadera:90,rodilla:145,tobillo:190,hombro:45,codo:70,muneca:97}))
      puntos.push({k:k+l,x:l==='Del'?105:95,y});
  }
  const antes=JSON.stringify(puntos);
  for(const accion of ['caminar','correr'])for(const direccion of [-1,1]){
    let error=0,apoyos=0;
    for(const k of vistas)for(const paso of [.65,1,1.2]){
      const plan=prepararMarcha({puntos,k},{...crearCuerpo(),accion,direccion,paso},{Del:9,Tras:10});
      let prev;
      for(let i=0;i<=6*24*plan.duracion;i++){
        const a=plan.evaluar(i/24);
        for(const l of ['Del','Tras']){
          const pie=a.q['tobillo'+l],rod=a.q['rodilla'+l];
          error=Math.max(error,Math.abs(distancia(rod,pie)-45),Math.abs(distancia(rod,a.q['cadera'+l])-55));
          if(a.contactos[l]&&prev?.contactos[l]){
            apoyos++;
            error=Math.max(error,Math.abs(pie.x-prev.q['tobillo'+l].x),Math.abs(pie.y+(l==='Del'?9:10)-plan.piso));
          }
        }
        prev=a;
      }
    }
    ok(apoyos>0&&error<1e-7);
  }
  ok(JSON.stringify(puntos)===antes);
  ok(bordeSuela([0,0,0,255,0,0,0,127],1,2)===1);
  ok(bordeSuela([0,0,0,0],1,1)===null);
  let fallo=false;
  try{prepararMarcha({puntos:[]},crearCuerpo())}catch{fallo=true}ok(fallo);
  fallo=false;
  try{comprobarCuerpo({cuerpo:{...crearCuerpo(),paso:9}})}catch{fallo=true}ok(fallo);
  fallo=false;
  try{comprobarCuerpo({cuerpo:{...crearCuerpo(),capas:{pieDel:{pieza:'a'.repeat(64),s:1,giro:0}}}},new Map())}catch{fallo=true}ok(fallo);
}
