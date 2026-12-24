// GEOKATU · Embudo Interactivo Zero-Scroll, Misiones en Vivo y Hub General KATU (SA-10)
// Sin landing de scroll: todo son botones grandes, chips y modales deslizables (100dvh).
// Cero CDN, cero select nativo, cero alert/confirm/prompt, cero emojis UI, cero form nativo.

import {
  AGENTES_EXTERNOS,
  CIUDADES_RAPIDAS,
  BLUEPRINTS_PROYECTO,
  obtenerBlueprint,
  cargarEstadoOnboarding,
  guardarEstadoOnboarding,
  marcarMisionOnboarding,
  calcularProgresoOnboarding,
  construirPromptParaAgenteExterno,
  construirTablaInicialPorBlueprint,
  sincronizarMisionesEnTableroLocal,
  generarGuiaKatuDeterminista,
} from './katu-blueprints.mjs?v=sa10';

import {
  cargarContextoNegocioLocal,
  guardarContextoNegocioLocal,
} from './katu-bus.mjs?v=sa10';

import {
  aplicarContextoAPerfilWhatsApp,
  sincronizarConfigNube,
} from './katu-nube.mjs?v=sa10';

import {
  cargarInventarioWmsLocal,
} from './katu-wms.mjs?v=sa10';

const SVG_BP = {
  whatsapp: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  pos: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  tablas: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="9" x2="9" y2="21"/></svg>',
  pyrorig: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  topografia: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><polyline points="17 7 21 7 21 11"/></svg>',
  edt: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5"/></svg>',
  katu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  spark: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
};

async function copiarTextoSeguro(texto) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Fallback clasico
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = texto;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Monta el controlador del Embudo Zero-Scroll + Cinta de Mision en Vivo sobre la raiz /.
 */
export function crearControladorOnboardingKatu({
  onAplicarBlueprint = () => {},
  onAbrirModulo = () => {},
  onAviso = () => {},
  onDispararGoogleAuth = () => {},
  onEntrarLocal = () => {},
  estaAutenticado = () => false,
  obtenerUid = () => '',
  tieneProyectos = () => false,
} = {}) {
  let st = cargarEstadoOnboarding(globalThis.localStorage, obtenerUid());
  let previewBpId = '';
  let touchStartX = 0;

  let overlay = document.getElementById('katu-funnel-overlay');
  if (!overlay) {
    overlay = document.createElement('section');
    overlay.id = 'katu-funnel-overlay';
    overlay.className = 'kf-overlay';
    overlay.hidden = true;
    overlay.setAttribute('aria-label', 'Asistente inicial GEOKATU');
    document.body.append(overlay);
  }

  let missionBar = document.getElementById('katu-mission-bar');
  if (!missionBar) {
    missionBar = document.createElement('div');
    missionBar.id = 'katu-mission-bar';
    missionBar.className = 'kf-mission-bar';
    missionBar.hidden = true;
    document.body.append(missionBar);
  }

  function guardar(parcial = {}) {
    st = guardarEstadoOnboarding({ ...st, ...parcial }, globalThis.localStorage, obtenerUid());
    sincronizarMisionesEnTableroLocal(st);
    return st;
  }

  function aplicarEntornoYContinuarAPrueba(modo) {
    const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
    st = marcarMisionOnboarding(st, 'elegir_ruta');
    st = marcarMisionOnboarding(st, 'cuenta_perfil');
    st = marcarMisionOnboarding(st, 'entorno_listo');
    guardar({ modoConfig: modo, paso: 'probando_producto', omitido: false });

    // Guardar ADN en katu-bus + perfil WhatsApp + intento silencioso Firestore
    const ctxPrev = cargarContextoNegocioLocal();
    const ctxNuevo = guardarContextoNegocioLocal({
      ...ctxPrev,
      nombre: st.proyectoNombre || bp.titulo,
      nicho: st.proyectoCategoria || bp.nichoDefault,
      slogan: st.proyectoDetalle || ctxPrev.slogan,
      whatsapp: st.proyectoWhatsapp || ctxPrev.whatsapp,
      direccion: st.usuarioCiudad || ctxPrev.direccion,
    });
    aplicarContextoAPerfilWhatsApp(ctxNuevo);
    void sincronizarConfigNube({ ctx: ctxNuevo }).catch(() => {});

    // Aplicar perfil, modulos y tabla plantilla al proyecto activo del Shell
    const tablaExtra = construirTablaInicialPorBlueprint(bp.id);
    onAplicarBlueprint({ blueprint: bp, estado: st, tablaExtra });

    ocultarOverlay();
    renderMissionBar();

    // Llevar inmediatamente al producto que eligio probar
    onAbrirModulo(bp.moduloPrueba, { demo: bp.id === 'whatsapp' });
    onAviso(`Mision activa: ${bp.etiquetaPrueba}`);
  }

  function completarPagoYCelebrar() {
    st = marcarMisionOnboarding(st, 'elegir_ruta');
    st = marcarMisionOnboarding(st, 'cuenta_perfil');
    st = marcarMisionOnboarding(st, 'entorno_listo');
    st = marcarMisionOnboarding(st, 'prueba_producto');
    st = marcarMisionOnboarding(st, 'activar_plan');
    guardar({ pagado: true, completado: true, paso: 'celebracion' });
    missionBar.hidden = true;
    mostrarOverlay();
  }

  function mostrarOverlay() {
    overlay.hidden = false;
    document.documentElement.dataset.kfOpen = '1';
    renderOverlay();
  }

  function ocultarOverlay() {
    overlay.hidden = true;
    delete document.documentElement.dataset.kfOpen;
  }

  function renderMissionBar() {
    if (st.completado || st.omitido || st.paso !== 'probando_producto') {
      missionBar.hidden = true;
      return;
    }
    const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
    const prog = calcularProgresoOnboarding(st);
    missionBar.hidden = false;
    missionBar.replaceChildren();

    const left = document.createElement('div');
    left.className = 'kf-mb-info';
    const pct = document.createElement('span');
    pct.className = 'kf-mb-pct';
    pct.textContent = `${prog.porcentaje}%`;
    const txt = document.createElement('strong');
    txt.textContent = `Probando: ${bp.titulo}`;
    left.append(pct, txt);

    const actions = document.createElement('div');
    actions.className = 'kf-mb-actions';

    const btnPrompt = document.createElement('button');
    btnPrompt.type = 'button';
    btnPrompt.className = 'btn sm ghost';
    btnPrompt.textContent = 'Agente';
    btnPrompt.addEventListener('click', () => {
      guardar({ paso: 'modo_config', modoConfig: 'agente' });
      mostrarOverlay();
    });

    const btnDone = document.createElement('button');
    btnDone.type = 'button';
    btnDone.className = 'btn sm primary';
    btnDone.textContent = 'Activar plan';
    btnDone.addEventListener('click', () => {
      st = marcarMisionOnboarding(st, 'prueba_producto');
      guardar({ paso: 'activar_plan' });
      missionBar.hidden = true;
      mostrarOverlay();
    });

    actions.append(btnPrompt, btnDone);
    missionBar.append(left, actions);
  }

  function pasoAnterior() {
    const mapa = {
      registro: 'elegir',
      datos_personales: estaAutenticado() ? 'elegir' : 'registro',
      datos_proyecto: 'datos_personales',
      modo_config: 'datos_proyecto',
      activar_plan: 'probando_producto',
    };
    const prev = mapa[st.paso];
    if (!prev) return;
    if (prev === 'probando_producto') {
      ocultarOverlay();
      renderMissionBar();
      return;
    }
    guardar({ paso: prev });
    renderOverlay();
  }

  function renderOverlay() {
    overlay.replaceChildren();
    const prog = calcularProgresoOnboarding(st);
    const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');

    const shell = document.createElement('div');
    shell.className = 'kf-shell';

    // Topbar fija (sin scroll)
    const top = document.createElement('header');
    top.className = 'kf-top';

    const brand = document.createElement('div');
    brand.className = 'kf-brand';
    const bGeo = document.createElement('b');
    bGeo.className = 'geo';
    bGeo.textContent = 'GEO';
    const bSep = document.createElement('span');
    bSep.textContent = ' | ';
    const bKatu = document.createElement('b');
    bKatu.textContent = 'KATU';
    brand.append(bGeo, bSep, bKatu);

    const topRight = document.createElement('div');
    topRight.className = 'kf-top-right';

    if (st.paso !== 'elegir' && st.paso !== 'celebracion') {
      const btnPrev = document.createElement('button');
      btnPrev.type = 'button';
      btnPrev.className = 'btn sm ghost';
      btnPrev.textContent = 'Atras';
      btnPrev.addEventListener('click', pasoAnterior);
      topRight.append(btnPrev);
    }

    if (st.paso !== 'celebracion') {
      const btnLogin = document.createElement('button');
      btnLogin.type = 'button';
      btnLogin.className = 'btn sm ghost';
      btnLogin.textContent = estaAutenticado() ? 'Ir a mi espacio' : 'Ya tengo cuenta';
      btnLogin.addEventListener('click', () => {
        guardar({ omitido: true, esperandoAuth: false });
        ocultarOverlay();
        missionBar.hidden = true;
        if (estaAutenticado()) {
          onAbrirModulo('hub');
        }
      });
      topRight.append(btnLogin);
    }

    top.append(brand, topRight);
    shell.append(top);

    // Barra de progreso compacta
    const pWrap = document.createElement('div');
    pWrap.className = 'kf-progress-track';
    const pFill = document.createElement('div');
    pFill.className = 'kf-progress-fill';
    const pctVisual =
      st.paso === 'elegir'
        ? 15
        : st.paso === 'registro'
          ? 30
          : st.paso === 'datos_personales'
            ? 45
            : st.paso === 'datos_proyecto'
              ? 60
              : st.paso === 'modo_config'
                ? 72
                : st.paso === 'activar_plan'
                  ? 88
                  : 100;
    pFill.style.width = `${Math.max(pctVisual, prog.porcentaje)}%`;
    pWrap.append(pFill);
    shell.append(pWrap);

    // Escenario central Zero-Scroll (1 sola pantalla sin scroll vertical)
    const stage = document.createElement('div');
    stage.className = 'kf-stage';

    if (st.paso === 'elegir') {
      const intro = document.createElement('div');
      intro.className = 'kf-intro';
      const h1 = document.createElement('h1');
      h1.textContent = 'Crea y dirige tu proyecto con agentes';
      const sub = document.createElement('p');
      sub.textContent = 'Elige que quieres lanzar hoy. Todo funciona con botones, apps nativas y sin complicaciones.';
      intro.append(h1, sub);
      stage.append(intro);

      const grid = document.createElement('div');
      grid.className = 'kf-grid-6';
      for (const item of BLUEPRINTS_PROYECTO) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kf-bp-card' + (item.destacado ? ' is-star' : '');
        btn.dataset.blueprint = item.id;

        const rowTop = document.createElement('div');
        rowTop.className = 'kf-bp-head';
        const ico = document.createElement('span');
        ico.className = 'kf-bp-ico';
        ico.innerHTML = SVG_BP[item.icono] || SVG_BP.edt;
        const bdg = document.createElement('span');
        bdg.className = 'kf-bp-badge';
        bdg.textContent = item.badge;
        rowTop.append(ico, bdg);

        const t = document.createElement('strong');
        t.textContent = item.titulo;
        const g = document.createElement('small');
        g.textContent = item.gancho;

        btn.append(rowTop, t, g);
        btn.addEventListener('click', () => {
          previewBpId = item.id;
          renderOverlay();
        });
        grid.append(btn);
      }
      stage.append(grid);
    } else if (st.paso === 'registro') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = `Ruta elegida: ${bp.titulo}`;

      const h2 = document.createElement('h2');
      h2.textContent = 'Crea tu espacio en 1 toque';

      const p = document.createElement('p');
      p.textContent = 'Registrate con tu cuenta de Google para guardar tu avance en la nube, o prueba primero directo en este telefono.';

      const actions = document.createElement('div');
      actions.className = 'kf-stack';

      const btnGoogle = document.createElement('button');
      btnGoogle.type = 'button';
      btnGoogle.className = 'btn primary full';
      btnGoogle.textContent = 'Continuar con Google';
      btnGoogle.addEventListener('click', () => {
        guardar({ esperandoAuth: true, omitido: false });
        onDispararGoogleAuth();
      });

      const btnLocal = document.createElement('button');
      btnLocal.type = 'button';
      btnLocal.className = 'btn ghost full';
      btnLocal.textContent = 'Probar ahora en este dispositivo';
      btnLocal.addEventListener('click', () => {
        st = marcarMisionOnboarding(st, 'elegir_ruta');
        guardar({ esperandoAuth: false, paso: 'datos_personales' });
        onEntrarLocal();
        renderOverlay();
      });

      actions.append(btnGoogle, btnLocal);
      card.append(pill, h2, p, actions);
      stage.append(card);
    } else if (st.paso === 'datos_personales') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = 'Paso 1 de 2 · Sobre ti';

      const h2 = document.createElement('h2');
      h2.textContent = 'Como te llamamos?';

      const lblNom = document.createElement('label');
      lblNom.className = 'kf-field';
      const spNom = document.createElement('span');
      spNom.textContent = 'Tu nombre';
      const inNom = document.createElement('input');
      inNom.type = 'text';
      inNom.value = st.usuarioNombre;
      inNom.placeholder = 'Ej. Camila o Carlos';
      inNom.addEventListener('input', () => { st.usuarioNombre = inNom.value; });
      lblNom.append(spNom, inNom);

      const cityLbl = document.createElement('span');
      cityLbl.className = 'kf-label';
      cityLbl.textContent = 'Tu ciudad';
      const cityRow = document.createElement('div');
      cityRow.className = 'kf-chips';
      for (const c of CIUDADES_RAPIDAS) {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(st.usuarioCiudad === c));
        ch.textContent = c;
        ch.addEventListener('click', () => {
          st.usuarioCiudad = c;
          st.usuarioNombre = inNom.value.trim();
          guardar({ usuarioNombre: st.usuarioNombre, usuarioCiudad: c });
          renderOverlay();
        });
        cityRow.append(ch);
      }

      const btnNext = document.createElement('button');
      btnNext.type = 'button';
      btnNext.className = 'btn primary full';
      btnNext.textContent = 'Continuar';
      btnNext.addEventListener('click', () => {
        const nom = inNom.value.trim() || 'Creador';
        guardar({ usuarioNombre: nom, paso: 'datos_proyecto' });
        renderOverlay();
      });

      card.append(pill, h2, lblNom, cityLbl, cityRow, btnNext);
      stage.append(card);
    } else if (st.paso === 'datos_proyecto') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = `Paso 2 de 2 · ${bp.titulo}`;

      const h2 = document.createElement('h2');
      h2.textContent = 'Personaliza tu entorno';

      const fProj = document.createElement('label');
      fProj.className = 'kf-field';
      const spP = document.createElement('span');
      spP.textContent = bp.labelProyecto;
      const inProj = document.createElement('input');
      inProj.type = 'text';
      inProj.value = st.proyectoNombre;
      inProj.placeholder = bp.placeholderProyecto;
      inProj.addEventListener('input', () => { st.proyectoNombre = inProj.value; });
      fProj.append(spP, inProj);

      const fDet = document.createElement('label');
      fDet.className = 'kf-field';
      const spD = document.createElement('span');
      spD.textContent = bp.labelDetalle;
      const inDet = document.createElement('input');
      inDet.type = 'text';
      inDet.value = st.proyectoDetalle;
      inDet.placeholder = bp.placeholderDetalle;
      inDet.addEventListener('input', () => { st.proyectoDetalle = inDet.value; });
      fDet.append(spD, inDet);

      let inWa = null;
      if (bp.id === 'whatsapp' || bp.id === 'pos_catalogo') {
        const fWa = document.createElement('label');
        fWa.className = 'kf-field';
        const spW = document.createElement('span');
        spW.textContent = 'WhatsApp del negocio (opcional)';
        inWa = document.createElement('input');
        inWa.type = 'tel';
        inWa.value = st.proyectoWhatsapp;
        inWa.placeholder = '573001234567';
        inWa.addEventListener('input', () => { st.proyectoWhatsapp = inWa.value; });
        fWa.append(spW, inWa);
        card.append(pill, h2, fProj, fDet, fWa);
      } else {
        card.append(pill, h2, fProj, fDet);
      }

      const catLbl = document.createElement('span');
      catLbl.className = 'kf-label';
      catLbl.textContent = 'Enfoque';
      const catRow = document.createElement('div');
      catRow.className = 'kf-chips';
      const activaCat = st.proyectoCategoria || bp.opcionesChip[0];
      for (const opt of bp.opcionesChip) {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(activaCat === opt));
        ch.textContent = opt;
        ch.addEventListener('click', () => {
          guardar({
            proyectoNombre: inProj.value.trim(),
            proyectoDetalle: inDet.value.trim(),
            proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
            proyectoCategoria: opt,
          });
          renderOverlay();
        });
        catRow.append(ch);
      }

      const btnNext = document.createElement('button');
      btnNext.type = 'button';
      btnNext.className = 'btn primary full';
      btnNext.textContent = 'Siguiente: Configurar entorno';
      btnNext.addEventListener('click', () => {
        st = marcarMisionOnboarding(st, 'cuenta_perfil');
        guardar({
          proyectoNombre: inProj.value.trim() || bp.titulo,
          proyectoDetalle: inDet.value.trim() || bp.gancho,
          proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
          proyectoCategoria: st.proyectoCategoria || bp.opcionesChip[0],
          paso: 'modo_config',
        });
        renderOverlay();
      });

      card.append(catLbl, catRow, btnNext);
      stage.append(card);
    } else if (st.paso === 'modo_config') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = `Configurar ${st.proyectoNombre || bp.titulo}`;

      const h2 = document.createElement('h2');
      h2.textContent = 'Como prefieres armar tu entorno?';

      // Selector binario Agente IA vs Manual
      const modeRow = document.createElement('div');
      modeRow.className = 'kf-mode-grid';

      const btnAg = document.createElement('button');
      btnAg.type = 'button';
      btnAg.className = 'kf-mode-btn';
      btnAg.setAttribute('aria-pressed', String(st.modoConfig !== 'manual'));
      btnAg.innerHTML = '<strong>Con mi propio Agente IA</strong><small>Copia el prompt y abre Gemini, ChatGPT o Claude</small>';
      btnAg.addEventListener('click', () => {
        guardar({ modoConfig: 'agente' });
        renderOverlay();
      });

      const btnMan = document.createElement('button');
      btnMan.type = 'button';
      btnMan.className = 'kf-mode-btn';
      btnMan.setAttribute('aria-pressed', String(st.modoConfig === 'manual'));
      btnMan.innerHTML = '<strong>Manualmente en KATU</strong><small>Plantilla lista al instante y edicion guiada</small>';
      btnMan.addEventListener('click', () => {
        guardar({ modoConfig: 'manual' });
        renderOverlay();
      });

      modeRow.append(btnAg, btnMan);
      card.append(pill, h2, modeRow);

      if (st.modoConfig === 'manual') {
        const info = document.createElement('p');
        info.textContent = `Cargaremos tu plantilla lista de ${bp.titulo}, tus misiones en el tablero y te llevaremos directo a: ${bp.etiquetaPrueba}.`;
        const btnGo = document.createElement('button');
        btnGo.type = 'button';
        btnGo.className = 'btn primary full';
        btnGo.textContent = `${bp.etiquetaPrueba} ahora`;
        btnGo.addEventListener('click', () => aplicarEntornoYContinuarAPrueba('manual'));
        card.append(info, btnGo);
      } else {
        const agRow = document.createElement('div');
        agRow.className = 'kf-chips';
        for (const ag of AGENTES_EXTERNOS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip sa-mini-chip';
          b.setAttribute('aria-pressed', String(st.agenteExternoId === ag.id));
          b.textContent = ag.nombre;
          b.addEventListener('click', () => {
            guardar({ modoConfig: 'agente', agenteExternoId: ag.id });
            renderOverlay();
          });
          agRow.append(b);
        }

        const agenteSel = AGENTES_EXTERNOS.find((a) => a.id === st.agenteExternoId) || AGENTES_EXTERNOS[0];
        const promptTxt = construirPromptParaAgenteExterno(st);

        const pre = document.createElement('pre');
        pre.className = 'kf-prompt-box';
        pre.textContent = promptTxt;

        const rowActs = document.createElement('div');
        rowActs.className = 'kf-dual-acts';

        const btnCopy = document.createElement('button');
        btnCopy.type = 'button';
        btnCopy.className = 'btn ghost';
        btnCopy.textContent = 'Copiar prompt';
        btnCopy.addEventListener('click', async () => {
          const ok = await copiarTextoSeguro(promptTxt);
          onAviso(ok ? 'Prompt copiado. Pegalo en tu agente.' : 'Selecciona y copia el texto.');
        });

        const linkAg = document.createElement('a');
        linkAg.className = 'btn primary sa-link-btn';
        linkAg.href = agenteSel.url;
        linkAg.target = '_blank';
        linkAg.rel = 'noopener';
        linkAg.textContent = `Ir a ${agenteSel.nombre}`;
        linkAg.addEventListener('click', () => {
          void copiarTextoSeguro(promptTxt);
          onAviso(`Prompt copiado · abriendo ${agenteSel.nombre}.`);
        });

        rowActs.append(btnCopy, linkAg);

        const btnContinue = document.createElement('button');
        btnContinue.type = 'button';
        btnContinue.className = 'btn primary full';
        btnContinue.textContent = `Ya tengo listo · ${bp.etiquetaPrueba}`;
        btnContinue.addEventListener('click', () => aplicarEntornoYContinuarAPrueba('agente'));

        card.append(agRow, pre, rowActs, btnContinue);
      }

      stage.append(card);
    } else if (st.paso === 'activar_plan') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = `Ultimo paso · ${prog.porcentaje}% completado`;

      const h2 = document.createElement('h2');
      h2.textContent = 'Activa tu plan y desbloquea todo KATU';

      const p = document.createElement('p');
      p.textContent = `Ya probaste ${bp.titulo} para ${st.proyectoNombre || bp.titulo}. Activa tu suscripcion para dejarlo produciendo 24/7 con respaldo en la nube.`;

      const box = document.createElement('div');
      box.className = 'kf-price-box';
      box.innerHTML = [
        '<div><span>Instalacion y puesta en marcha</span><strong>$180.000 COP</strong></div>',
        '<div><span>Garantia real</span><strong>3 meses · Devolucion 60 dias</strong></div>',
        '<div><span>Recargas prepago</span><strong>$50.000 COP sin mensualidades</strong></div>',
      ].join('');

      const actions = document.createElement('div');
      actions.className = 'kf-stack';

      const linkPay = document.createElement('a');
      linkPay.className = 'btn primary full sa-link-btn';
      linkPay.href = '/pasarelas';
      linkPay.target = '_blank';
      linkPay.rel = 'noopener';
      linkPay.textContent = 'Pagar y activar suscripcion';

      const btnConfirm = document.createElement('button');
      btnConfirm.type = 'button';
      btnConfirm.className = 'btn ghost full';
      btnConfirm.textContent = 'Ya active / Finalizar misiones de inicio';
      btnConfirm.addEventListener('click', () => completarPagoYCelebrar());

      actions.append(linkPay, btnConfirm);
      card.append(pill, h2, p, box, actions);
      stage.append(card);
    } else if (st.paso === 'celebracion') {
      const card = document.createElement('div');
      card.className = 'kf-step-card is-celebration';

      const ico = document.createElement('div');
      ico.className = 'kf-cel-ico';
      ico.innerHTML = SVG_BP.spark;

      const pill = document.createElement('span');
      pill.className = 'kf-pill ok';
      pill.textContent = '100% · Todas las misiones de inicio completadas';

      const h2 = document.createElement('h2');
      h2.textContent = `Felicidades ${st.usuarioNombre || ''}! Mira lo que tienes`;

      const p = document.createElement('p');
      p.textContent = `Tu espacio "${st.proyectoNombre || bp.titulo}" quedo activo con sus herramientas y tu asistente KATU listo para ayudarte.`;

      const katuBox = document.createElement('div');
      katuBox.className = 'kf-katu-intro';
      const kIco = document.createElement('span');
      kIco.className = 'kf-bp-ico';
      kIco.innerHTML = SVG_BP.katu;
      const kTxt = document.createElement('div');
      kTxt.innerHTML = '<strong>Asistente KATU activado</strong><small>Te guia paso a paso, mide tu % de avance y mantiene tus modulos sincronizados.</small>';
      katuBox.append(kIco, kTxt);

      const modGrid = document.createElement('div');
      modGrid.className = 'kf-chips';
      const nombresMod = {
        whatsapp: 'Agente WhatsApp',
        pos: 'Caja POS',
        wms: 'WMS Bodega',
        catalogo: 'Catalogo',
        tablas: 'Tablas y Control',
        config: 'Config y Branding',
        pyrorig: 'PYRORIG Studio',
        topografia: 'Topografia',
        edt: 'Tablero Tickets',
        mapa: 'Mapa GEO',
      };
      for (const mId of bp.modulos) {
        if (mId === 'hub') continue;
        const ch = document.createElement('span');
        ch.className = 'kf-pill';
        ch.textContent = nombresMod[mId] || mId;
        modGrid.append(ch);
      }

      const btnGoHub = document.createElement('button');
      btnGoHub.type = 'button';
      btnGoHub.className = 'btn primary full';
      btnGoHub.textContent = 'Entrar a mi espacio general KATU';
      btnGoHub.addEventListener('click', () => {
        ocultarOverlay();
        onAbrirModulo('hub');
      });

      card.append(ico, pill, h2, p, katuBox, modGrid, btnGoHub);
      stage.append(card);
    }

    shell.append(stage);

    // Modal deslizable de detalle al tocar una de las 6 opciones en Paso 1
    if (st.paso === 'elegir' && previewBpId) {
      const pBp = obtenerBlueprint(previewBpId);
      const sheetBg = document.createElement('div');
      sheetBg.className = 'kf-sheet-bg';
      sheetBg.addEventListener('click', (ev) => {
        if (ev.target === sheetBg) {
          previewBpId = '';
          renderOverlay();
        }
      });

      const sheet = document.createElement('div');
      sheet.className = 'kf-sheet';
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');

      const handle = document.createElement('div');
      handle.className = 'kf-sheet-handle';

      const sHead = document.createElement('div');
      sHead.className = 'row-between';
      const sTitle = document.createElement('strong');
      sTitle.textContent = pBp.titulo;
      const sBadge = document.createElement('span');
      sBadge.className = 'kf-bp-badge';
      sBadge.textContent = pBp.badge;
      sHead.append(sTitle, sBadge);

      const sProm = document.createElement('p');
      sProm.className = 'kf-sheet-desc';
      sProm.textContent = pBp.promesa;

      const ul = document.createElement('ul');
      ul.className = 'kf-sheet-list';
      for (const bTxt of pBp.beneficios) {
        const li = document.createElement('li');
        li.textContent = bTxt;
        ul.append(li);
      }

      const price = document.createElement('small');
      price.className = 'kf-sheet-price';
      price.textContent = pBp.precioResumen;

      const sBtns = document.createElement('div');
      sBtns.className = 'kf-dual-acts';

      const btnOther = document.createElement('button');
      btnOther.type = 'button';
      btnOther.className = 'btn ghost';
      btnOther.textContent = 'Ver otra';
      btnOther.addEventListener('click', () => {
        previewBpId = '';
        renderOverlay();
      });

      const btnCont = document.createElement('button');
      btnCont.type = 'button';
      btnCont.className = 'btn primary';
      btnCont.textContent = 'Continuar';
      btnCont.addEventListener('click', () => {
        st = marcarMisionOnboarding({ ...st, blueprintId: pBp.id }, 'elegir_ruta');
        const nextPaso = estaAutenticado() ? 'datos_personales' : 'registro';
        previewBpId = '';
        guardar({ blueprintId: pBp.id, paso: nextPaso, omitido: false });
        renderOverlay();
      });

      sBtns.append(btnOther, btnCont);
      sheet.append(handle, sHead, sProm, ul, price, sBtns);
      sheetBg.append(sheet);
      shell.append(sheetBg);
    }

    // Gesto swipe horizontal para retroceder paso sin scroll
    shell.addEventListener(
      'touchstart',
      (ev) => {
        touchStartX = ev.changedTouches?.[0]?.clientX || 0;
      },
      { passive: true },
    );
    shell.addEventListener(
      'touchend',
      (ev) => {
        const dx = (ev.changedTouches?.[0]?.clientX || 0) - touchStartX;
        if (dx > 72 && st.paso !== 'elegir' && st.paso !== 'celebracion') {
          pasoAnterior();
        }
      },
      { passive: true },
    );

    overlay.append(shell);
  }

  return {
    evaluarInicioEnRaiz({ forzarAnonimo = false } = {}) {
      const uid = obtenerUid();
      st = cargarEstadoOnboarding(globalThis.localStorage, uid);
      const authOk = forzarAnonimo ? false : estaAutenticado();
      if (st.paso === 'probando_producto' && !st.completado && !st.omitido) {
        ocultarOverlay();
        renderMissionBar();
        return 'probando';
      }
      if (!authOk && !st.completado && !st.omitido) {
        mostrarOverlay();
        return 'embudo';
      }
      if (authOk && st.esperandoAuth) {
        guardar({ esperandoAuth: false, paso: 'datos_personales' });
        mostrarOverlay();
        return 'retomar_auth';
      }
      if (authOk && !tieneProyectos() && !st.completado && !st.omitido) {
        guardar({ paso: st.blueprintId ? 'datos_personales' : 'elegir', omitido: false });
        mostrarOverlay();
        return 'sin_proyectos';
      }
      ocultarOverlay();
      renderMissionBar();
      return st.completado ? 'hub' : 'normal';
    },
    alAutenticarUsuario({ sinProyectos = false } = {}) {
      const uid = obtenerUid();
      const stAnon = cargarEstadoOnboarding(globalThis.localStorage, '');
      st = cargarEstadoOnboarding(globalThis.localStorage, uid);
      if (stAnon.esperandoAuth && !st.completado) {
        st = guardar({
          ...stAnon,
          esperandoAuth: false,
          omitido: false,
          paso: 'datos_personales',
        });
        guardarEstadoOnboarding({ ...stAnon, esperandoAuth: false }, globalThis.localStorage, '');
        mostrarOverlay();
        return;
      }
      if (st.esperandoAuth && !st.completado) {
        guardar({ esperandoAuth: false, paso: 'datos_personales' });
        mostrarOverlay();
        return;
      }
      if (sinProyectos && !st.completado && !st.omitido) {
        guardar({ paso: st.blueprintId ? 'datos_personales' : 'elegir', omitido: false });
        mostrarOverlay();
      }
    },
    abrirFlujoGuiado({ paso = 'elegir', blueprintId = '' } = {}) {
      previewBpId = '';
      const parcial = { paso, omitido: false, completado: paso === 'celebracion' };
      if (blueprintId) {
        parcial.blueprintId = blueprintId;
        if (paso === 'elegir') previewBpId = blueprintId;
      }
      guardar(parcial);
      mostrarOverlay();
    },
    abrirPasoPago() {
      guardar({ paso: 'activar_plan', omitido: false });
      mostrarOverlay();
    },
    abrirPromptAgente() {
      guardar({ paso: 'modo_config', modoConfig: 'agente', omitido: false });
      mostrarOverlay();
    },
    ocultar() {
      ocultarOverlay();
    },
    obtenerEstado: () => cargarEstadoOnboarding(globalThis.localStorage, obtenerUid()),
  };
}

/**
 * Renderiza el Hub General KATU (pagina mas general tras completar onboarding y pago).
 */
export function renderVistaHubKatu(container, {
  catalogoModulos = [],
  modulosActivos = [],
  uid = '',
  onAbrirModulo = () => {},
  onAbrirFlujoGuiado = () => {},
  onAbrirPago = () => {},
  onAbrirPromptAgente = () => {},
  onAviso = () => {},
} = {}) {
  if (!container) return;
  container.replaceChildren();

  let st = cargarEstadoOnboarding(globalThis.localStorage, uid);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const ctx = cargarContextoNegocioLocal();
  const inv = cargarInventarioWmsLocal();
  const prog = calcularProgresoOnboarding(st);
  const guia = generarGuiaKatuDeterminista({
    onboarding: st,
    contextoNegocio: ctx,
    totalSkusWms: inv.length,
  });

  // Cabecera del Hub
  const head = document.createElement('div');
  head.className = 'sa-stage-bar';
  const tg = document.createElement('div');
  tg.className = 'sa-stage-title';
  const h2 = document.createElement('strong');
  h2.textContent = `Inicio KATU · ${ctx.nombre || st.proyectoNombre || bp.titulo}`;
  const sm = document.createElement('small');
  sm.textContent = `${bp.titulo} · Progreso ${prog.porcentaje}%`;
  tg.append(h2, sm);

  const btnNew = document.createElement('button');
  btnNew.type = 'button';
  btnNew.className = 'btn sm ghost';
  btnNew.textContent = 'Nuevo flujo';
  btnNew.addEventListener('click', () => onAbrirFlujoGuiado({ paso: 'elegir' }));
  head.append(tg, btnNew);
  container.append(head);

  const body = document.createElement('div');
  body.className = 'sa-tablas-body kf-hub-body';

  // 1. Tarjeta Asistente KATU Determinista ($0)
  const katuCard = document.createElement('section');
  katuCard.className = 'card kf-katu-card';

  const kHead = document.createElement('div');
  kHead.className = 'kf-katu-head';
  const kAv = document.createElement('div');
  kAv.className = 'kf-katu-av';
  kAv.innerHTML = SVG_BP.katu;
  const kMeta = document.createElement('div');
  const kTitle = document.createElement('strong');
  kTitle.textContent = guia.saludo;
  const kMsg = document.createElement('p');
  kMsg.textContent = guia.mensaje;
  kMeta.append(kTitle, kMsg);
  kHead.append(kAv, kMeta);

  const kActs = document.createElement('div');
  kActs.className = 'sa-chips-row';
  for (const act of guia.accionesRapidas) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn sm primary';
    b.textContent = act.texto;
    b.addEventListener('click', () => {
      if (act.accion === 'abrir_pago') onAbrirPago();
      else if (act.accion === 'abrir_agente_externo') onAbrirPromptAgente();
      else onAbrirModulo(act.modulo);
    });
    kActs.append(b);
  }
  katuCard.append(kHead, kActs);
  body.append(katuCard);

  // 2. Cuadricula "Mira lo que tienes" (accesos directos en 1 toque)
  const secTools = document.createElement('section');
  secTools.className = 'card kf-hub-section';
  const tLbl = document.createElement('h3');
  tLbl.className = 'sa-wa-title';
  tLbl.textContent = 'Mira lo que tienes listo';
  secTools.append(tLbl);

  const grid = document.createElement('div');
  grid.className = 'kf-hub-grid';
  for (const mId of modulosActivos) {
    if (mId === 'hub') continue;
    const mod = catalogoModulos.find((m) => m.id === mId);
    if (!mod) continue;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'kf-hub-tile';
    const stT = document.createElement('strong');
    stT.textContent = mod.titulo;
    const smT = document.createElement('small');
    smT.textContent = mod.subtitulo;
    tile.append(stT, smT);
    tile.addEventListener('click', () => onAbrirModulo(mod.id));
    grid.append(tile);
  }
  secTools.append(grid);
  body.append(secTools);

  // 3. Misiones y % de avance del proyecto
  const secMis = document.createElement('section');
  secMis.className = 'card kf-hub-section';
  const mHead = document.createElement('div');
  mHead.className = 'row-between';
  const mTitle = document.createElement('h3');
  mTitle.className = 'sa-wa-title';
  mTitle.textContent = `Misiones del objetivo (${prog.completadas}/${prog.total})`;
  const mPct = document.createElement('strong');
  mPct.className = 'kf-hub-pct';
  mPct.textContent = `${prog.porcentaje}%`;
  mHead.append(mTitle, mPct);

  const mTrack = document.createElement('div');
  mTrack.className = 'sa-quota-track';
  const mFill = document.createElement('div');
  mFill.className = 'sa-quota-fill';
  mFill.style.width = `${Math.max(4, prog.porcentaje)}%`;
  mTrack.append(mFill);

  const mList = document.createElement('div');
  mList.className = 'kf-mission-list';
  for (const m of prog.lista) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'kf-mission-item' + (m.completada ? ' is-done' : '');
    const chk = document.createElement('span');
    chk.className = 'kf-mission-chk';
    chk.innerHTML = m.completada ? SVG_BP.check : '';
    const txt = document.createElement('span');
    txt.textContent = m.titulo;
    row.append(chk, txt);
    row.addEventListener('click', () => {
      if (!m.completada) {
        st = guardarEstadoOnboarding(marcarMisionOnboarding(st, m.id), globalThis.localStorage, uid);
        sincronizarMisionesEnTableroLocal(st);
        onAviso(`Mision completada: ${m.titulo}`);
        renderVistaHubKatu(container, {
          catalogoModulos,
          modulosActivos,
          uid,
          onAbrirModulo,
          onAbrirFlujoGuiado,
          onAbrirPago,
          onAbrirPromptAgente,
          onAviso,
        });
      } else if (m.modulo && m.modulo !== 'hub') {
        onAbrirModulo(m.modulo);
      }
    });
    mList.append(row);
  }
  secMis.append(mHead, mTrack, mList);
  body.append(secMis);

  container.append(body);
}
