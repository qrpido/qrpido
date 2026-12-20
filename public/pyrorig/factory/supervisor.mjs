// PYRORIG · Supervisor Automático de Calidad (audita fotograma a fotograma antes de exportar)
import { formatos } from '../core/escenas.mjs';
import { evaluarPoseOrganica } from './organico.mjs';
import { cadena, analizarTrayectoriaExtremo } from './anatomia.mjs';

export function supervisarEscena(e, recursos, { pasoCuadros = 6, umbralVelocidadPx = 25 } = {}) {
  const problemas = [];
  const [w, h] = formatos[e?.formato] || [1280, 720];
  const dur = Math.max(1, Number(e?.duracion) || 6);
  const totalFrames = Math.max(1, Math.round(dur * 24));
  const paso = Math.max(1, Math.min(24, Math.floor(pasoCuadros)));

  const capas = (e?.capas || []).filter(c => c.visible && recursos?.has?.(c));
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
    let prevPos = null;
    for (let f = 0; f < totalFrames; f += paso) {
      const t = f / 24;
      const ev = evaluarPoseOrganica(m, rec.w, rec.h, t, { adn: rec.adn });
      const met = ev.metricas;

      if (met.maxDeslizamientoPx > 1.5) {
        problemas.push({
          tipo: 'pie_deslizando', severidad: 'critico', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': pie deslizándose ' + met.maxDeslizamientoPx.toFixed(1) + ' px en cuadro ' + f + '.'
        });
      }

      const sy = met.squashRoot?.sy ?? 1;
      if (sy < 0.85 || sy > 1.18) {
        problemas.push({
          tipo: 'volumen_extremo', severidad: 'aviso', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': cambio de volumen pronunciado (' + Math.round(sy * 100) + '%) en cuadro ' + f + '.'
        });
      }

      // Verificar inversión de rama respecto a flexiones anatómicas guardadas (FA-02)
      if (m.flexiones) {
        for (const [extId, sent] of Object.entries(m.flexiones)) {
          if (!sent) continue;
          const trio = cadena(m, extId);
          if (!trio) continue;
          const pA = ev.pose.get(trio[0].id), pB = ev.pose.get(trio[1].id), pC = ev.pose.get(trio[2].id);
          if (!pA || !pB || !pC) continue;
          const a1 = Math.atan2(pB.y - pA.y, pB.x - pA.x);
          const a2 = Math.atan2(pC.y - pB.y, pC.x - pB.x);
          const sFlex = Math.sin(a2 - a1);
          if (Math.abs(sFlex) >= 0.08 && sent * sFlex < 0) {
            problemas.push({
              tipo: 'rama_invertida', severidad: 'critico', actor: actorNom, cuadro: f, t,
              mensaje: actorNom + ': flexión invertida en ' + extId.replaceAll('_', ' ') + ' (cuadro ' + f + ').'
            });
          }
        }
      }

      const pCab = ev.pose.get(m.cabezaFacial ?? 'cabeza_1') || ev.pose.get(m.huesos[0]?.id);
      if (pCab && prevPos) movTotal += Math.hypot(pCab.x - prevPos.x, pCab.y - prevPos.y);
      if (pCab) prevPos = { x: pCab.x, y: pCab.y };
    }

    // Verificar picos bruscos de muñecas/extremos relativos al hombro/cadera (FA-01 / FA-03)
    for (const b of m.huesos) {
      if (!/^brazo_\d+_muneca$/i.test(b.id) || !cadena(m, b.id)) continue;
      const tr = analizarTrayectoriaExtremo(m, rec.w, rec.h, b.id, { umbralPx: umbralVelocidadPx });
      const picoMayor = tr.picos.find(p => p.superaUmbral);
      if (picoMayor) {
        problemas.push({
          tipo: 'pico_velocidad', severidad: 'aviso', actor: actorNom, cuadro: picoMayor.cuadro, t: picoMayor.cuadro / 24,
          mensaje: actorNom + ': pico brusco en ' + b.id.replaceAll('_', ' ') + ' (' + picoMayor.deltaRelativoPx + ' px/c en cuadro ' + picoMayor.cuadro + ').'
        });
      }
    }

    if (totalFrames >= 24 && movTotal < 0.15) {
      problemas.push({
        tipo: 'movimiento_congelado', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0,
        mensaje: actorNom + ': sin movimiento perceptible durante la toma.'
      });
    }
  }

  return {
    ok: !problemas.some(p => p.severidad === 'critico'),
    criticos: problemas.filter(p => p.severidad === 'critico').length,
    avisos: problemas.filter(p => p.severidad === 'aviso').length,
    problemas
  };
}
