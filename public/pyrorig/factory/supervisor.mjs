// PYRORIG · Supervisor Automático de Calidad (audita fotograma a fotograma antes de exportar)
import { formatos } from '../core/escenas.mjs';
import { evaluarPoseOrganica } from './organico.mjs';

export function supervisarEscena(e, recursos, { pasoCuadros = 6 } = {}) {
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

    // Avisos estáticos de montaje / rostro / voz
    if (aud.textoSinVoz) {
      problemas.push({ tipo: 'audio_sin_voz', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0, mensaje: actorNom + ': tiene diálogo escrito sin pista de voz.' });
    }
    for (const a of (aud.avisosCara || [])) {
      problemas.push({ tipo: 'rostro', severidad: 'aviso', actor: actorNom, cuadro: 0, t: 0, mensaje: a });
    }
    if (!c.actor || !rec?.montaje) continue;

    // Verificación de encuadre básico en escena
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

      // 1. Foot locking: deslizamiento > 1.5 px en apoyo activo
      if (met.maxDeslizamientoPx > 1.5) {
        problemas.push({
          tipo: 'pie_deslizando', severidad: 'critico', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': pie deslizándose ' + met.maxDeslizamientoPx.toFixed(1) + ' px en cuadro ' + f + '.'
        });
      }

      // 2. Cambios extremos de volumen (squash fuera de rango seguro)
      const sy = met.squashRoot?.sy ?? 1;
      if (sy < 0.85 || sy > 1.18) {
        problemas.push({
          tipo: 'volumen_extremo', severidad: 'aviso', actor: actorNom, cuadro: f, t,
          mensaje: actorNom + ': cambio de volumen pronunciado (' + Math.round(sy * 100) + '%) en cuadro ' + f + '.'
        });
      }

      // 3. Seguimiento de actividad para detectar animación congelada
      const pCab = ev.pose.get(m.cabezaFacial ?? 'cabeza_1') || ev.pose.get(m.huesos[0]?.id);
      if (pCab && prevPos) movTotal += Math.hypot(pCab.x - prevPos.x, pCab.y - prevPos.y);
      if (pCab) prevPos = { x: pCab.x, y: pCab.y };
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
