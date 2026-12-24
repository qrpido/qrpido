import {
  CONFIG_MONETIZACION,
  leerEstadoMonetizacion,
  debeMostrarRecompensado,
  registrarSesionMonetizacion,
  marcarAnuncioVisto
} from '../core/monetizacion.mjs';

function conTimeout(promesa, ms) {
  return Promise.race([
    promesa,
    new Promise(resolve => setTimeout(() => resolve({ ok: true, bypass: 'timeout' }), ms))
  ]);
}

function abrirModalAnuncio({ tipo = 'recompensado', motivo = 'Exportar video gratis', duracionSeg = 5 } = {}) {
  return new Promise(resolve => {
    if (typeof document === 'undefined' || !document.body) {
      resolve({ ok: true, bypass: 'headless' });
      return;
    }
    const dlg = document.createElement('dialog');
    dlg.setAttribute('aria-label', tipo === 'recompensado' ? 'Anuncio recompensado' : 'Patrocinador PYRORIG');
    dlg.style.cssText = 'max-width:380px;width:92vw;border:1px solid rgba(255,255,255,.16);border-radius:16px;padding:18px;background:rgba(14,18,26,.96);color:#eaf2ff;box-shadow:0 20px 50px rgba(0,0,0,.6);backdrop-filter:blur(12px)';

    const badge = document.createElement('small');
    badge.textContent = tipo === 'recompensado' ? 'APOYA PYRORIG GRATIS' : 'PAUSA BREVE';
    badge.style.cssText = 'display:inline-block;padding:3px 8px;border-radius:999px;background:rgba(86,186,255,.15);color:#7fd0ff;font-size:11px;letter-spacing:.06em';

    const tit = document.createElement('h3');
    tit.textContent = motivo;
    tit.style.cssText = 'margin:10px 0 6px;font-size:17px';

    const desc = document.createElement('p');
    desc.textContent = tipo === 'recompensado'
      ? 'Completa esta breve pausa para desbloquear tu exportación en calidad de estudio sin costo.'
      : 'PYRORIG es 100% gratuito gracias a estas pausas cada 4 sesiones.';
    desc.style.cssText = 'margin:0 0 14px;font-size:13px;line-height:1.45;color:#b8c7dc';

    const barraWrap = document.createElement('div');
    barraWrap.style.cssText = 'height:6px;border-radius:999px;background:rgba(255,255,255,.1);overflow:hidden;margin-bottom:14px';
    const barra = document.createElement('div');
    barra.style.cssText = 'height:100%;width:0%;background:linear-gradient(90deg,#38bdf8,#818cf8);transition:width .2s linear';
    barraWrap.append(barra);

    const pie = document.createElement('div');
    pie.style.cssText = 'display:flex;justify-content:flex-end;gap:8px';

    const btnCancelar = document.createElement('button');
    btnCancelar.type = 'button';
    btnCancelar.textContent = 'Cancelar';
    btnCancelar.style.cssText = 'padding:8px 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:transparent;color:#cbd5e1;cursor:pointer';

    const btnOk = document.createElement('button');
    btnOk.type = 'button';
    btnOk.disabled = true;
    btnOk.textContent = `Espera ${duracionSeg} s…`;
    btnOk.style.cssText = 'padding:8px 14px;border-radius:10px;border:0;background:#38bdf8;color:#08111d;font-weight:700;cursor:pointer;opacity:.6';

    if (tipo === 'recompensado') pie.append(btnCancelar);
    pie.append(btnOk);
    dlg.append(badge, tit, desc, barraWrap, pie);
    document.body.append(dlg);

    let terminado = false;
    const cerrar = res => {
      if (terminado) return;
      terminado = true;
      clearInterval(timer);
      try { dlg.close(); } catch {}
      dlg.remove();
      resolve(res);
    };

    const inicio = Date.now();
    const totalMs = Math.max(1000, duracionSeg * 1000);
    const timer = setInterval(() => {
      const trans = Date.now() - inicio;
      const pct = Math.min(100, (trans / totalMs) * 100);
      barra.style.width = pct + '%';
      const resta = Math.max(0, Math.ceil((totalMs - trans) / 1000));
      if (resta <= 0) {
        clearInterval(timer);
        btnOk.disabled = false;
        btnOk.style.opacity = '1';
        btnOk.textContent = tipo === 'recompensado' ? 'Descargar video' : 'Continuar';
      } else {
        btnOk.textContent = `Espera ${resta} s…`;
      }
    }, 150);

    btnCancelar.onclick = () => cerrar({ ok: false, cancelado: true });
    btnOk.onclick = () => {
      marcarAnuncioVisto(tipo);
      cerrar({ ok: true, visto: true });
    };
    dlg.oncancel = e => {
      e.preventDefault();
      if (tipo === 'recompensado') cerrar({ ok: false, cancelado: true });
    };
    try { dlg.showModal(); } catch { cerrar({ ok: true, bypass: 'dialog_error' }); }
  });
}

export async function mostrarAnuncioRecompensado({ motivo = 'Exportar video WebM' } = {}) {
  const online = typeof navigator === 'undefined' ? false : navigator.onLine !== false;
  const estado = leerEstadoMonetizacion();
  if (!debeMostrarRecompensado({ online, pro: estado.pro })) {
    return { ok: true, bypass: estado.pro ? 'pro' : 'offline' };
  }
  const prov = globalThis.__PYRORIG_AD_PROVIDER__;
  if (prov && typeof prov.showRewarded === 'function') {
    const res = await conTimeout(prov.showRewarded({ motivo }).catch(() => ({ ok: true, bypass: 'error' })), CONFIG_MONETIZACION.timeoutProveedorMs);
    if (res?.ok && !res?.bypass) marcarAnuncioVisto('recompensado');
    return res?.ok ? res : { ok: false, cancelado: true };
  }
  return abrirModalAnuncio({ tipo: 'recompensado', motivo, duracionSeg: CONFIG_MONETIZACION.duracionRecompensadoSeg });
}

export function esModoEmbebido() {
  try {
    if (typeof window === 'undefined') return false;
    if (window.self !== window.top) return true;
    if (typeof location !== 'undefined' && new URLSearchParams(location.search || '').get('embed') === '1') return true;
    if (typeof document !== 'undefined' && document.documentElement?.dataset?.saEmbed === '1') return true;
  } catch {
    return true;
  }
  return false;
}

export async function verificarIntersticialSesion() {
  if (esModoEmbebido()) return { ok: true, omitido: true, motivo: 'embed' };
  const online = typeof navigator === 'undefined' ? false : navigator.onLine !== false;
  const { mostrar } = registrarSesionMonetizacion({ online });
  if (!mostrar) return { ok: true, omitido: true };
  const prov = globalThis.__PYRORIG_AD_PROVIDER__;
  if (prov && typeof prov.showInterstitial === 'function') {
    const res = await conTimeout(prov.showInterstitial().catch(() => ({ ok: true, bypass: 'error' })), CONFIG_MONETIZACION.timeoutProveedorMs);
    if (res?.ok && !res?.bypass) marcarAnuncioVisto('intersticial');
    return res;
  }
  return abrirModalAnuncio({ tipo: 'intersticial', motivo: 'PYRORIG Studio', duracionSeg: CONFIG_MONETIZACION.duracionIntersticialSeg });
}
