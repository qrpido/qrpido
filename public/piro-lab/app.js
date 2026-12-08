const byId=id=>document.getElementById(id);
const play=byId('play'), prev=byId('prev'), next=byId('next'), seek=byId('frame');
const counter=byId('counter'), status=byId('status'), end=119, fps=24;
const manifest=[
  ['Suelo','piro-anclaje-suelo-tobillos-v1.6.js','PIRO_ANCLAJE_SUELO_VERSION',true],
  ['Manos','piro-manos-expresivas-v1.3.js','PIRO_MANOS_EXPRESIVAS_VERSION',true],
  ['Cadera','piro-union-cadera-piernas-v1.2.js','PIRO_UNION_CADERA_PIERNAS_VERSION',false],
  ['Primer plano','piro-primer-plano-manos-v1.4.js','PIRO_FASE3_VERSION',false],
  ['Auditor de ritmo','piro-auditor-ritmo-variedad-v1.5.1.js','PIRO_AUDITOR_RITMO_VERSION',false],
  ['Arquitectura de producción','piro-produccion-arquitectura-v1.5.1.js','PIRO_ARQUITECTURA_PROD_VERSION',false]
];
let scene, frame=0, running=false, start=0, base=0, request=0;
function show(n){
  frame=Math.max(0,Math.min(end,Math.round(n)));
  scene.dibujarCuadro(frame);
  counter.textContent=String(frame).padStart(3,'0')+' / '+end;
  seek.value=String(frame);
  seek.setAttribute('aria-valuetext','Cuadro '+frame+' de '+end);
}
function pause(){
  running=false;cancelAnimationFrame(request);play.textContent='Reproducir';
}
function tick(now){
  if(!running)return;
  const target=base+Math.floor((now-start)*fps/1000);
  if(target!==frame)show(target);
  if(target>=end){pause();return}
  request=requestAnimationFrame(tick);
}
function toggle(){
  if(running){pause();return}
  if(frame===end)show(0);
  running=true;base=frame;start=performance.now();
  play.textContent='Pausar';request=requestAnimationFrame(tick);
}
function jump(n){pause();show(n)}
play.addEventListener('click',toggle);
prev.addEventListener('click',()=>jump(frame-1));
next.addEventListener('click',()=>jump(frame+1));
seek.addEventListener('input',()=>jump(Number(seek.value)));
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
async function loadInventory(){
  const list=byId('inventory');
  for(const [name,file,versionKey,active] of manifest){
    const li=document.createElement('li');list.append(li);
    try{
      const mod=await import('./modules/'+file);
      const ver=mod[versionKey];
      if(typeof ver!=='string')throw new Error('Versión no exportada');
      li.textContent=name+' · '+ver+' · '+(active?'activo':'disponible, no usado en esta escena');
    }catch(error){li.textContent=name+' · no se pudo verificar la carga';console.error(error)}
  }
}
loadInventory();
try{
  scene=await import('./rig.js');
  show(0);
  for(const control of [play,prev,next,seek])control.disabled=false;
  status.textContent='Listo para reproducir. La prueba se ejecuta en este navegador.';
  const result=scene.auditoriaCorte;
  byId('checks').textContent=result.ok?'Hoja de mano Bruno: '+result.totalExtraidos+' recortes verificados; variación de muñeca '+result.varianzaMunecaMaxPct.toFixed(2).replace('.',',')+' %.':'La hoja de mano no pasó el control de recorte.';
}catch(error){
  status.textContent='No se pudo cargar la prueba. Recarga la página para volver a intentarlo.';
  console.error(error);
}
