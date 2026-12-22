import {acentoVocal} from '../factory/dialogo.mjs';
import {expresionEn} from '../factory/intenciones.mjs';
import {extraerEtiquetasExpr,evaluarExpresionMeme} from '../factory/expresiones-meme.mjs';
import {palabraAVisemasPiro} from './visemas.mjs';
import {evaluarCoarticulacion} from '../factory/coarticulacion.mjs';
// Ventanas de 40 ms. La frase se distribuye solo sobre las ventanas con voz.
export function analizar(buffer,texto=''){
  const paso=Math.max(1,Math.round(buffer.sampleRate*.04));
  const pistas=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const energia=[],zcr=[];
  for(let i=0;i<buffer.length;i+=paso){
    const fin=Math.min(buffer.length,i+paso);
    let suma=0,cruces=0;
    for(const p of pistas){
      for(let j=i;j<fin;j++){
        suma+=p[j]*p[j];
        if(j>i&&((p[j]>=0&&p[j-1]<0)||(p[j]<0&&p[j-1]>=0)))cruces++;
      }
    }
    const len=Math.max(1,(fin-i)*pistas.length);
    energia.push(Math.sqrt(suma/len));
    zcr.push(cruces/len);
  }
  const orden=energia.slice().sort((a,b)=>a-b),alto=Math.max(.004,orden[Math.floor(.95*orden.length)]||0);
  const umbral=Math.max(.003,alto*.075);
  return sincronizar({energia,zcr,alto,umbral,dt:paso/buffer.sampleRate},texto);
}
export function sincronizar({energia,zcr=[],alto,umbral,dt},texto){
  const activos=energia.filter(e=>e>umbral).length;
  const sec=extraerEtiquetasExpr(texto).textoLimpio.split(/\s+/).filter(Boolean).flatMap(palabraAVisemasPiro);
  let i=0;
  const cuadros=energia.map((e,idx)=>{
    if(e<=umbral)return null;
    if(sec.length)return sec[Math.floor(i++*sec.length/activos)];
    const z=zcr[idx]||0;
    if(z>0.28&&e<=alto*.55)return z>0.40?'boca_sh':'boca_fv';
    return e>alto*.72?'boca_aa':e>alto*.38?'boca_oh':'boca_ee';
  });
  return {cuadros,dt,energia,zcr,alto,umbral};
}
export function interpretar(a,c,t,pista){
  // Mismo reloj en el editor y en salida. La pieza ocular identifica el dibujo.
  let semilla=17;
  for(const ch of String(c.ojos_abiertos?.pieza||''))semilla=(Math.imul(31,semilla)+ch.charCodeAt(0))>>>0;
  const vida=t+(semilla%4093)/1024;
  const fase=vida%7;
  const cerrar=a.parpadeo&&((fase>=2.2&&fase<2.34)||(fase>=5.85&&fase<6));
  const direccion=a.mirada==='auto'?['centro','izquierda','centro','derecha'][Math.floor(vida/1.65)%4]:a.mirada;
  let ojos=cerrar&&c.ojos_cerrados?'ojos_cerrados':c['ojos_'+direccion]?'ojos_'+direccion:'ojos_abiertos';
  let cejas=c['cejas_'+a.emocion]?'cejas_'+a.emocion:'cejas';
  let reposo=c['boca_'+a.emocion]?'boca_'+a.emocion:'boca_mbp';
  const tP=t-(pista?.inicio||0);
  const pedido=(pista&&tP>=0)?pista.cuadros[Math.floor(tP/pista.dt+1e-7)]:null;
  let boca=!pedido?reposo:pedido==='boca_mbp'?(c.boca_mbp?pedido:reposo):c[pedido]?pedido:
    ['boca_ee','boca_aa','boca_oh','boca_oo','boca_fv','boca_sh'].find(k=>c[k])||reposo;
  const {eventos}=extraerEtiquetasExpr(a.texto||'');
  const claveExpr=eventos.length?eventos[eventos.length-1].clave:(a.expresion||'neutra');
  const intensidadExpr=eventos.length?eventos[eventos.length-1].intensidad:1;
  let pose=evaluarExpresionMeme(claveExpr,t,{intensidad:intensidadExpr,semilla,parpadeo:false});
  const reaccion=expresionEn(a.intenciones,t,'escena');
  const voz=expresionEn(a.intenciones,tP);
  const cue=reaccion?.peso>0?reaccion:voz;
  if(cue&&cue.peso>0){
    const objetivo=evaluarExpresionMeme(cue.expresion,t,{semilla,parpadeo:false});
    pose.clave=cue.expresion==='neutra'?claveExpr:cue.expresion;
    
    // Use authored sprites for expression and gaze; never fabricate mouth geometry.
    if(cue.peso>=.45){
      const em=objetivo.boca.emocion;
      if(c['cejas_'+em])cejas='cejas_'+em;
      if(!pedido&&c['boca_'+em])boca=reposo='boca_'+em;
      const dir=Math.abs(objetivo.pupila.x)>.4?(objetivo.pupila.x>0?'derecha':'izquierda'):
        objetivo.pupila.y<-.4?'arriba':objetivo.pupila.y>.4?'abajo':'centro';
      if(!cerrar&&a.mirada==='auto'&&dir!=='centro'&&c['ojos_'+dir])ojos='ojos_'+dir;
    }
    for(const grupo of ['pupila','parpado','ceja','boca','cabeza'])
      for(const k of Object.keys(pose[grupo]))if(typeof pose[grupo][k]==='number')
        pose[grupo][k]+=(objetivo[grupo][k]-pose[grupo][k])*cue.peso;
  }
  // Evita un segundo parpadeo independiente en las capas de párpado.
  if(a.parpadeo&&!c.ojos_cerrados){
    const pulso=x=>Math.max(0,Math.min(1,1.45-Math.abs(fase-x)/.09));
    const cierre=Math.max(pulso(2.27),pulso(5.92));
    pose.parpado.supL=Math.max(pose.parpado.supL,cierre);
    pose.parpado.supR=Math.max(pose.parpado.supR,cierre);
  }
  pose.selloLabial=pedido==='boca_mbp';
  pose.miradaRegistrada=['ojos_izquierda','ojos_derecha','ojos_arriba','ojos_abajo'].includes(ojos);
  pose.miradaForzada=pose.miradaRegistrada&&a.mirada!=='auto';
  if(cue&&cue.peso>0&&!pose.miradaRegistrada&&pose.clave==='neutra')pose.clave=cue.expresion;
  if(a.acentoVoz){
    const acento=acentoVocal(pista,tP)*(1-(cue?.peso||0));
    if(acento>.001){
      pose.ceja.yL+=.45*acento;pose.ceja.yR+=.36*acento;
      pose.acentoVocal=acento;
    }
  }
  pose.parpadoL=Math.max(0,Math.min(1,pose.parpado.supL+pose.parpado.infL));
  pose.parpadoR=Math.max(0,Math.min(1,pose.parpado.supR+pose.parpado.infR));
  const coarticulacion=evaluarCoarticulacion(pista,t,{reposo});
  return {boca,ojos,cejas,pose,coarticulacion};
}
