import {crearCuerpo,distancia,bordeSuela,comprobarCuerpo,puntos as mapaPuntos,resolverAnclajeCapa} from '../factory/cuerpo.mjs';
import {prepararMarcha} from '../render/marcha.mjs';
import {defringeRgba,analizarUnionRgba} from '../render/uniones.mjs';
import {CLAVES_MARCHA} from '../render/marchas/index.mjs';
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

  // Regresión 3: Defringe elimina halo claro en borde semitransparente y analizarUnion muestrea relleno interior
  const W=24,H=24,buf=new Uint8ClampedArray(W*H*4);
  for(let y=2;y<=20;y++){
    for(let x=6;x<=18;x++){const i=(y*W+x)*4;buf[i]=46;buf[i+1]=56;buf[i+2]=68;buf[i+3]=255;}
    for(const x of [5,19]){const i=(y*W+x)*4;buf[i]=12;buf[i+1]=14;buf[i+2]=18;buf[i+3]=255;}
    const f=(y*W+4)*4;buf[f]=255;buf[f+1]=255;buf[f+2]=255;buf[f+3]=120;
  }
  defringeRgba(buf,W,H);
  const uTest=analizarUnionRgba(buf,W,H,{x:12,y:4},{x:0,y:1});
  ok(buf[(10*W+4)*4]<80&&buf[(10*W+4)*4+3]===120&&uTest&&uTest.radio>=6&&uTest.rgb[0]===46&&uTest.rgb[2]===68);

  // Regresión 4: Relajación anatómica abre codo muy doblado (>60°) en caminar sin alterar Quieto ni gesto manual
  const rigCodo=[
    ...rigIzq,
    {k:'hombroDel',x:520,y:680},{k:'codoDel',x:540,y:860},{k:'munecaDel',x:380,y:890},
    {k:'hombroTras',x:410,y:680},{k:'codoTras',x:405,y:860},{k:'munecaTras',x:405,y:1020}
  ];
  const bend=(q,l='Del')=>{
    const a1=Math.atan2(q['codo'+l].y-q['hombro'+l].y,q['codo'+l].x-q['hombro'+l].x);
    const a2=Math.atan2(q['muneca'+l].y-q['codo'+l].y,q['muneca'+l].x-q['codo'+l].x);
    let d=(a2-a1)*180/Math.PI;while(d>180)d-=360;while(d<-180)d+=360;return Math.abs(d);
  };
  const qQuieto=prepararMarcha({puntos:rigCodo,k:'tres_cuartos'},{...crearCuerpo(),accion:'quieto'},{Del:12,Tras:12}).evaluar(0).q;
  const qCamina=prepararMarcha({puntos:rigCodo,k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion:-1},{Del:12,Tras:12}).evaluar(0.25).q;
  const qSaludo=prepararMarcha({puntos:rigCodo,k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion:-1,gestos:{Del:'saludo'}},{Del:12,Tras:12}).evaluar(0.25).q;
  ok(bend(qQuieto,'Del')-bend(qCamina,'Del')>30&&Math.abs(bend(qCamina,'Tras')-bend(qQuieto,'Tras'))<20&&distancia(qSaludo.munecaDel,qCamina.munecaDel)>5);

  // Regresión 5: Normal alterna pasos 50/50 sobre línea media en 3/4 con caderas separadas; Cojeo tiene 0% vuelo y deriva nula
  const rig34Ancho=[
    {k:'pelvis',x:465,y:1062},
    {k:'caderaDel',x:505,y:1070},{k:'rodillaDel',x:480,y:1260},{k:'tobilloDel',x:495,y:1450},
    {k:'caderaTras',x:425,y:1070},{k:'rodillaTras',x:405,y:1260},{k:'tobilloTras',x:420,y:1450}
  ];
  const medirEstilo=(estilo,pts)=>{
    const pl=prepararMarcha({puntos:pts,k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion:-1,estilo},{Del:12,Tras:12});
    let apDel=0,apTras=0,vuelo=0,deriva=0,prev=null;
    const xDel0=pl.evaluar(0).q.tobilloDel.x;
    const xTras0=pl.evaluar(pl.duracion*0.5).q.tobilloTras.x;
    const xDel1=pl.evaluar(pl.duracion).q.tobilloDel.x;
    for(let i=0;i<96;i++){
      const a=pl.evaluar(i*pl.duracion/96);
      if(a.contactos.Del)apDel++;
      if(a.contactos.Tras)apTras++;
      if(!a.contactos.Del&&!a.contactos.Tras)vuelo++;
      for(const l of ['Del','Tras']){
        if(a.contactos[l]&&prev?.contactos[l])deriva=Math.max(deriva,Math.abs(a.q['tobillo'+l].x-prev.q['tobillo'+l].x));
      }
      prev=a;
    }
    return {apDel,apTras,vuelo,deriva,paso1:xTras0-xDel0,paso2:xDel1-xTras0};
  };
  const mNorm=medirEstilo('normal',rig34Ancho),mCoj=medirEstilo('cojeo',rig34Ancho);
  let falloEst=false;
  try{comprobarCuerpo({cuerpo:{...crearCuerpo(),estilo:'volar'}})}catch{falloEst=true}
  ok(CLAVES_MARCHA.includes('normal')&&CLAVES_MARCHA.includes('cojeo')
    &&Math.abs(mNorm.apDel-mNorm.apTras)<=1&&mNorm.vuelo===0&&mNorm.deriva<1e-7
    &&Math.abs(mNorm.paso1-mNorm.paso2)<1e-5&&Math.abs(mNorm.paso1)>40
    &&(mCoj.apTras-mCoj.apDel)>=12&&mCoj.vuelo===0&&mCoj.deriva<1e-7&&falloEst);

  // Regresión 6: Defringe elimina halo blanco opaco de 4 px contra jean oscuro pero conserva pieza blanca sin contorno
  const W2=60,H2=360,dark=new Uint8ClampedArray(W2*H2*4),white=new Uint8ClampedArray(W2*H2*4);
  for(let y=10;y<350;y++){
    for(let x=20;x<50;x++){const i=(y*W2+x)*4;dark[i]=46;dark[i+1]=56;dark[i+2]=68;dark[i+3]=255;}
    for(const x of [17,18,19]){const i=(y*W2+x)*4;dark[i]=12;dark[i+1]=14;dark[i+2]=18;dark[i+3]=255;}
    for(const x of [13,14,15,16]){const i=(y*W2+x)*4;dark[i]=238;dark[i+1]=240;dark[i+2]=242;dark[i+3]=255;}
    const sf=(y*W2+12)*4;dark[sf]=255;dark[sf+1]=255;dark[sf+2]=255;dark[sf+3]=140;
    for(let x=15;x<50;x++){const i=(y*W2+x)*4;white[i]=245;white[i+1]=245;white[i+2]=245;white[i+3]=255;}
  }
  defringeRgba(dark,W2,H2);
  defringeRgba(white,W2,H2);
  const rMid=180*W2;
  ok(dark[(rMid+12)*4+3]===0&&dark[(rMid+13)*4+3]===0&&dark[(rMid+16)*4+3]===0
    &&dark[(rMid+17)*4+3]===255&&white[(rMid+15)*4+3]===255&&white[(rMid+15)*4]===245);

  // Regresión 7: En Normal el torso inclina hacia adelante en el sentido del viaje y la pelvis baja en Down (0.11) más que en Passing (0.36)
  const plBio=prepararMarcha({puntos:rigIzq,k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion:-1,estilo:'normal'},{Del:12,Tras:12});
  const eDown=plBio.evaluar(plBio.duracion*0.11),ePass=plBio.evaluar(plBio.duracion*0.36);
  const leanFwd=(eDown.q.cuello_base.x-eDown.q.pelvis.x)<(rigIzq[2].x-rigIzq[0].x);
  ok(leanFwd&&eDown.dy>ePass.dy+8);

  // Regresión 8 (AUD-04): Sin tirones verticales asimétricos en 3 anatomías distintas (perfil, 3/4 y espejo) y Cojeo aislado a referencia v25
  const anatomias=[
    [
      {k:'pelvis',x:465,y:1062},
      {k:'caderaDel',x:505,y:1070},{k:'rodillaDel',x:480,y:1270},{k:'tobilloDel',x:495,y:1470},
      {k:'caderaTras',x:425,y:1070},{k:'rodillaTras',x:405,y:1252},{k:'tobilloTras',x:420,y:1435}
    ],
    [
      {k:'pelvis',x:465,y:1062},
      {k:'caderaDel',x:495,y:1080},{k:'rodillaDel',x:475,y:1265},{k:'tobilloDel',x:490,y:1450},
      {k:'caderaTras',x:435,y:1055},{k:'rodillaTras',x:415,y:1240},{k:'tobilloTras',x:430,y:1425}
    ],
    [
      {k:'pelvis',x:100,y:100},
      {k:'caderaDel',x:114,y:102},{k:'rodillaDel',x:110,y:162},{k:'tobilloDel',x:112,y:222},
      {k:'caderaTras',x:86,y:100},{k:'rodillaTras',x:84,y:156},{k:'tobilloTras',x:86,y:212}
    ]
  ];
  let bioOk=true;
  for(const pts of anatomias){
    for(const k of ['tres_cuartos','perfil'])for(const espejar of [false,true]){
      const pl=prepararMarcha({puntos:pts,k},{...crearCuerpo(),accion:'caminar',direccion:espejar?1:-1,espejar,estilo:'normal'},{Del:12,Tras:12});
      const dys=[];
      for(let i=0;i<96;i++){
        const a=pl.evaluar(i*pl.duracion/96);
        if(a.pelvis.acotada)bioOk=false;
        dys.push(a.dy);
      }
      for(let i=0;i<48;i++)if(Math.abs(dys[i]-dys[i+48])>1e-5)bioOk=false;
    }
  }
  const plCojRef=prepararMarcha({puntos:anatomias[0],k:'tres_cuartos'},{...crearCuerpo(),accion:'caminar',direccion:-1,estilo:'cojeo'},{Del:12,Tras:12});
  const avEsperado=-0.7*plCojRef.L*0.85*0.78;
  ok(bioOk&&Math.abs(plCojRef.avance-avEsperado)<1e-6);
}
