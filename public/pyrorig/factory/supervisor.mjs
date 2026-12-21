import {tiempoCuantizado} from './cine.mjs';
// PYRORIG · Supervisor Automático de Calidad (audita fotograma a fotograma antes de exportar)
import { prepararInstante } from '../render/escenas.mjs';
import { evaluarPoseOrganica } from './organico.mjs';
import { cadena } from './anatomia.mjs';

export function supervisarEscena(e, recursos, { pasoCuadros = 1, umbralVelocidadPx = 25 } = {}) {
  const problemas = [];
  const interacciones=new Map();
  const dur = Math.max(1, Number(e?.duracion) || 6);
  const totalFrames = Math.max(1, Math.round(dur * 24));
  const paso = Math.max(1, Math.min(24, Math.floor(pasoCuadros)));

  const capas = (e?.capas || []).filter(c => c.visible && recursos?.has?.(c));
  let actores=0;
  const picos=[];
  for(const c of e.capas.filter(c=>c.visible&&c.actor)){
    const rec=recursos.get(c);
    if(!rec?.montaje||!rec.integridad||rec.integridad.visibles.length<2){
      problemas.push({tipo:'sin_evidencia',severidad:'aviso',actor:rec?.auditoria?.actor,cuadro:0,t:0,
        mensaje:(rec?.auditoria?.actor||'Actor')+' · movimiento 2D no verificable. Revisa las piezas visibles.'});
    }else actores++;
  }
  if(!e.capas.some(c=>c.visible&&c.actor))problemas.push({tipo:'sin_actor',severidad:'aviso',cuadro:0,t:0,
    mensaje:'Movimiento no verificable. Añade un actor visible con + Actor.'});
  for (const c of capas) {
    const rec = recursos.get(c);
    const aud = rec?.auditoria || {};
    const actorNom = aud.actor || 'Actor';

    if (aud.textoSinVoz) {
      problemas.push({ tipo: 'audio_sin_voz', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0, mensaje: actorNom + ': tiene diálogo escrito sin pista de voz.' });
    }
    for (const a of (aud.avisosCara || [])) {
      problemas.push({ tipo: 'rostro', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0, mensaje: a });
    }
    if (!c.actor || !rec?.montaje) continue;

    if (Math.abs(c.x) > 0.92 || Math.abs(c.y) > 0.92) {
      problemas.push({
        tipo: 'fuera_encuadre', severidad: 'critico', actor: actorNom, cuadro: 0, t: 0,
        mensaje: actorNom + ': posicionado cerca o fuera del encuadre (' + c.x.toFixed(2) + ', ' + c.y.toFixed(2) + ').'
      });
    }

    const m = rec.montaje;
    let movTotal = 0;
    const anteriores=new Map(),maximos=new Map();
    const visibles=new Set(rec.integridad?.visibles||[]);
    const brazos=m.huesos.filter(b=>/^brazo_\d+_muneca$/.test(b.id)&&cadena(m,b.id));
    const ramas=Object.entries(m.flexiones||{}).filter(([,sent])=>sent).map(([id,sent])=>[id,sent,cadena(m,id)]);
    const notificados=new Set();
    for (let f = 0; f < totalFrames; f += paso) {
      const t = f / 24;
      if(e.interacciones?.length&&!interacciones.has(f))interacciones.set(f,prepararInstante(e,recursos,t).porCapa);
      const restricciones=interacciones.get(f)?.get(c)?.restricciones;
      const ev = evaluarPoseOrganica(m, rec.w, rec.h, tiempoCuantizado(t,e.cine?.fpsActuacion), { adn: rec.adn,restricciones });
      const met = ev.metricas;

      if (met.maxDeslizamientoPx > 1.5&&!notificados.has('pie')) {
        notificados.add('pie');
        problemas.push({
          tipo: 'pie_deslizando', severidad: 'critico', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': pie deslizándose ' + met.maxDeslizamientoPx.toFixed(1) + ' px en cuadro ' + f + '.'
        });
      }

      const sy = met.squashRoot?.sy ?? 1;
      if ((sy < 0.85 || sy > 1.18)&&!notificados.has('volumen')) {
        notificados.add('volumen');
        problemas.push({
          tipo: 'volumen_extremo', severidad: 'aviso', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': cambio de volumen pronunciado (' + Math.round(sy * 100) + '%) en cuadro ' + f + '.'
        });
      }

      if (m.flexiones) {
        for (const [extId,sent,trio] of ramas) {
          if(notificados.has(extId))continue;
          if (!trio) continue;
          const pA = ev.pose.get(trio[0].id), pB = ev.pose.get(trio[1].id), pC = ev.pose.get(trio[2].id);
          if (!pA || !pB || !pC) continue;
          const a1 = Math.atan2(pB.y - pA.y, pB.x - pA.x);
          const a2 = Math.atan2(pC.y - pB.y, pC.x - pB.x);
          const sFlex = Math.sin(a2 - a1);
          if (Math.abs(sFlex) >= 0.08 && sent * sFlex < 0) {
            notificados.add(extId);
            problemas.push({
              tipo: 'rama_invertida', severidad: 'critico', actor: actorNom, cuadro: f, t,
              mensaje: actorNom + ': flexión invertida en ' + extId.replaceAll('_', ' ') + ' (cuadro ' + f + ').'
            });
          }
        }
      }

      for(const id of visibles){
        const p=ev.pose.get(id),prev=anteriores.get(id);
        if(!p)continue;
        if(prev)movTotal+=Math.hypot(p.x-prev.x,p.y-prev.y)+Math.abs(p.rot-prev.rot)*10;
        anteriores.set(id,p);
      }
      for(const b of brazos){
        const q=ev.pose.get(b.id),a=ev.pose.get(cadena(m,b.id)[0].id);
        const key='rel:'+b.id,prev=anteriores.get(key),x=q.x-a.x,y=q.y-a.y;
        const delta=prev?Math.hypot(x-prev.x,y-prev.y)/paso:0;
        if(!maximos.has(b.id)||delta>maximos.get(b.id).delta)maximos.set(b.id,{delta,cuadro:f});
        anteriores.set(key,{x,y});
      }
    }
    for(const [id,{cuadro,delta}] of maximos){
      picos.push({actor:actorNom,id,cuadro,delta});
      if(delta>umbralVelocidadPx)problemas.push({tipo:'pico_velocidad',severidad:'aviso',actor:actorNom,cuadro,t:cuadro/24,
        mensaje:actorNom+' · '+id+' · '+delta.toFixed(2)+' px/c en salida.'});
    }
    if (totalFrames >= 24 && movTotal < 0.15) {
      problemas.push({
        tipo: 'movimiento_congelado', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0,
        mensaje: actorNom + ': sin movimiento perceptible durante la toma.'
      });
    }
  }

  return {
    actores,picos,
    verificable:actores>0&&!problemas.some(p=>p.tipo==='sin_evidencia'),
    ok: actores>0&&problemas.length===0,
    criticos: problemas.filter(p => p.severidad === 'critico').length,
    avisos: problemas.filter(p => p.severidad === 'aviso').length,
    problemas
  };
}
