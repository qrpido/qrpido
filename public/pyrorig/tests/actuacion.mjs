import {analizar,interpretar} from '../render/actuacion.mjs';
import {inicial,validarActuacion} from '../factory/actuacion.mjs';
export function probarVoz(ok){
  const b={numberOfChannels:2,length:6,sampleRate:25,getChannelData:i=>Float32Array.from([0,.2,.5,0,.9,0],x=>i?-x:x)};
  const pista=analizar(b,'ma o');
  ok(pista.dt===.04&&pista.cuadros.length===6);
  ok(pista.cuadros.join('|')==='|boca_mbp|boca_aa||boca_oh|');
  ok(analizar(b,'').cuadros.join('|')==='|boca_ee|boca_oh||boca_aa|');
  const a={...inicial(),emocion:'alegre'},c={ojos_cerrados:1,ojos_izquierda:1,cejas_alegre:1,boca_alegre:1,boca_mbp:1,boca_aa:1};
  const en=t=>interpretar(a,c,t,pista);
  ok(en(2.25).ojos==='ojos_cerrados');
  ok(en(2).ojos==='ojos_izquierda');
  ok(en(0).cejas==='cejas_alegre'&&en(0).boca==='boca_alegre');
  ok(en(.05).boca==='boca_mbp'&&en(.09).boca==='boca_aa');
  ok(en(.17).boca==='boca_aa');
  a.parpadeo=false;ok(en(2.25).ojos==='ojos_izquierda');
  a.mirada='arriba';ok(en(1).ojos==='ojos_abiertos');
  let fallo=false;try{validarActuacion({actuacion:{...a,mirada:'x'}})}catch{fallo=true}ok(fallo);
  fallo=false;try{validarActuacion({voz:new Blob([])})}catch{fallo=true}ok(fallo);
}
