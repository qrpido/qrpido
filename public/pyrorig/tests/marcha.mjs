import {crearCuerpo,distancia,bordeSuela,comprobarCuerpo,puntos as mapaPuntos,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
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

  // Regresión 1: Anclaje homologado de Tronco en Quieto (evita caída de 355 px cuando el pivote local está en pecho)
  const vTorso={pieza:'sha_maestra',k:'tres_cuartos',puntos:[{k:'pelvis',x:465,y:1062},{k:'torso',x:455,y:707},{k:'cuello_base',x:460,y:620}]};
  const fTorso={piv:{x:115,y:107},rig:{fuente:'sha_maestra',corte:{x:340,y:600,w:250,h:480},pivote:{x:115,y:107}}};
  const ancTorso=resolverAnclajeCapa(vTorso,mapaPuntos(vTorso),'torso','pelvis',{pieza:'a'.repeat(64),s:1,giro:0},fTorso);
  ok(ancTorso.homologado&&ancTorso.piv.x===125&&ancTorso.piv.y===462);

  // Regresión 2: Flexión anatómica invariante al cambiar Hacia →/← (dos personajes de proporciones distintas + espejado)
  const perp=(h,k,a)=>((a.y-h.y)*(k.x-h.x)-(a.x-h.x)*(k.y-h.y))/Math.max(1,distancia(h,a));
  const rigIzq=[
    {k:'pelvis',x:465,y:1062},{k:'torso',x:455,y:707},{k:'cuello_base',x:460,y:620},
    {k:'caderaDel',x:455,y:1070},{k:'rodillaDel',x:432,y:1260},{k:'tobilloDel',x:450,y:1450},
    {k:'caderaTras',x:485,y:1070},{k:'rodillaTras',x:468,y:1260},{k:'tobilloTras',x:482,y:1450}
  ];
  const rigAlto=[
    {k:'pelvis',x:200,y:180},
    {k:'caderaDel',x:204,y:185},{k:'rodillaDel',x:204,y:285},{k:'tobilloDel',x:204,y:385},
    {k:'caderaTras',x:196,y:185},{k:'rodillaTras',x:196,y:285},{k:'tobilloTras',x:196,y:385}
  ];
  for(const [pts,extra] of [[rigIzq,{}],[rigAlto,{flexion:{Del:-1,Tras:-1}}]]){
    for(const direccion of [-1,1])for(const espejar of [false,true]){
      const plan=prepararMarcha({puntos:pts,k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion,espejar,...extra},{Del:12,Tras:12});
      let ladosOk=true,pieAire=false,pieSueloOk=true,prev=null,deriva=0;
      for(let i=0;i<=48;i++){
        const a=plan.evaluar(i/24);
        for(const l of ['Del','Tras']){
          if(perp(a.q['cadera'+l],a.q['rodilla'+l],a.q['tobillo'+l])>1e-6)ladosOk=false;
          if(a.contactos[l]){if(a.pies[l]!==0)pieSueloOk=false;}else if(Math.abs(a.pies[l])>0.1)pieAire=true;
          if(a.contactos[l]&&prev?.contactos[l])deriva=Math.max(deriva,Math.abs(a.q['tobillo'+l].x-prev.q['tobillo'+l].x));
        }
        prev=a;
      }
      ok(ladosOk&&pieSueloOk&&pieAire&&deriva<1e-7);
    }
  }
}
