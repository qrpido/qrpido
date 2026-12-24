// GEOKATU · Experiencia Guiada Zero-Scroll y "Diseña tu Agente de WhatsApp" (SA-11)
// Cero scroll vertical, texto de alto contraste, navegacion inferior + swipe libre,
// encuesta exigente + carga PDF/capturas/audios + revision Tinder 100% + gemelo digital /reiniciar.
// Cero CDN, cero select nativo, cero alert/confirm/prompt, cero emojis UI, cero form nativo.

import {
  AGENTES_EXTERNOS,
  CIUDADES_SUGERIDAS,
  TONOS_VOZ_WA,
  BLUEPRINTS_PROYECTO,
  obtenerBlueprint,
  cargarEstadoOnboarding,
  guardarEstadoOnboarding,
  marcarMisionOnboarding,
  calcularProgresoOnboarding,
  validarPasoOnboarding,
  clasificarArchivoEntrenamiento,
  generarBancoRespuestasDesdeEncuesta,
  calcularProgresoRevisionWa,
  simularRespuestaGemeloDigital,
  construirPromptParaAgenteExterno,
  construirTablaInicialPorBlueprint,
  sincronizarMisionesEnTableroLocal,
  generarGuiaKatuDeterminista,
} from './katu-blueprints.mjs?v=sa11';

import {
  cargarContextoNegocioLocal,
  guardarContextoNegocioLocal,
} from './katu-bus.mjs?v=sa11';

import {
  WA_PERFIL_STORAGE_KEY,
  aplicarContextoAPerfilWhatsApp,
  sincronizarConfigNube,
} from './katu-nube.mjs?v=sa11';

import {
  cargarInventarioWmsLocal,
} from './katu-wms.mjs?v=sa11';

const SVG_BP = {
  whatsapp: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  pos: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  tablas: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="9" x2="9" y2="21"/></svg>',
  pyrorig: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  topografia: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><polyline points="17 7 21 7 21 11"/></svg>',
  edt: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5"/></svg>',
  katu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  check: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
  spark: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  arrowL: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
  arrowR: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
  upload: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  refresh: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>',
};

async function copiarTextoSeguro(texto) {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // Fallback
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

function guardarRespuestasEnPerfilWhatsAppLocal(st) {
  try {
    const raw = localStorage.getItem(WA_PERFIL_STORAGE_KEY);
    const prev = raw ? JSON.parse(raw) : {};
    const aprobadas = st.waRespuestas.filter((r) => r.estado === 'aprobada');
    const merged = {
      ...(prev && typeof prev === 'object' ? prev : {}),
      nombre_negocio: st.proyectoNombre || prev?.nombre_negocio || '',
      modo_operativo: st.waEncuesta?.tipoAtencion || 'comercio_ventas',
      encuesta_sa11: st.waEncuesta,
      archivos_referencia: st.waArchivos,
      playbooks: aprobadas.map((r) => ({
        id: r.id,
        titulo: r.contexto,
        ejemplo_cliente: r.preguntaCliente,
        respuesta: r.respuestaAgente,
        estado_auditoria: 'aprobado',
      })),
      auditoria_playbooks: {
        porcentaje: calcularProgresoRevisionWa(st.waRespuestas).porcentaje,
        aprobados: aprobadas.length,
        total: st.waRespuestas.length,
      },
      actualizado_desde_katu_ms: Date.now(),
    };
    localStorage.setItem(WA_PERFIL_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignorar cuota llena
  }
}

/**
 * Controlador principal del Onboarding Zero-Scroll y flujo "Diseña tu Agente de WhatsApp".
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
  let errorPaso = '';
  let generadorCargando = false;
  let editandoRespId = '';
  let touchStartX = 0;

  let overlay = document.getElementById('katu-funnel-overlay');
  if (!overlay) {
    overlay = document.createElement('section');
    overlay.id = 'katu-funnel-overlay';
    overlay.className = 'kf-overlay';
    overlay.hidden = true;
    overlay.setAttribute('aria-label', 'Asistente de inicio GEOKATU');
    document.body.append(overlay);
  }

  // SA-11: Eliminar cualquier barra flotante heredada (#katu-mission-bar) que tapaba botones y a KATU
  const oldBar = document.getElementById('katu-mission-bar');
  if (oldBar) oldBar.remove();

  function obtenerSecuenciaPasos() {
    const auth = estaAutenticado();
    if (st.blueprintId === 'whatsapp') {
      return [
        'elegir',
        ...(auth ? [] : ['registro']),
        'datos_personales',
        'datos_proyecto',
        'wa_encuesta_1',
        'wa_encuesta_2',
        'wa_encuesta_3',
        'wa_material',
        'wa_revision',
        'wa_gemelo',
        'activar_plan',
        'celebracion',
      ];
    }
    return [
      'elegir',
      ...(auth ? [] : ['registro']),
      'datos_personales',
      'datos_proyecto',
      'agente_pregunta',
      'activar_plan',
      'celebracion',
    ];
  }

  function guardar(parcial = {}) {
    st = guardarEstadoOnboarding({ ...st, ...parcial }, globalThis.localStorage, obtenerUid());
    sincronizarMisionesEnTableroLocal(st);
    return st;
  }

  function persistirContextoNegocio() {
    const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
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
    guardarRespuestasEnPerfilWhatsAppLocal(st);
    void sincronizarConfigNube({ ctx: ctxNuevo }).catch(() => {});

    const tablaExtra = construirTablaInicialPorBlueprint(bp.id);
    onAplicarBlueprint({ blueprint: bp, estado: st, tablaExtra });
  }

  function irAPaso(destino, { validarActual = false } = {}) {
    errorPaso = '';
    if (validarActual) {
      const v = validarPasoOnboarding(st.paso, st);
      if (!v.ok) {
        errorPaso = v.error;
        renderOverlay();
        return false;
      }
    }
    const seq = obtenerSecuenciaPasos();
    const idx = Math.max(0, seq.indexOf(destino));
    const maxIdx = Math.max(st.pasoMaximoIdx || 0, idx);
    guardar({ paso: destino, pasoMaximoIdx: maxIdx, omitido: false });
    renderOverlay();
    return true;
  }

  function pasoAnterior() {
    errorPaso = '';
    const seq = obtenerSecuenciaPasos();
    const cur = seq.indexOf(st.paso);
    if (cur <= 0) return;
    guardar({ paso: seq[cur - 1] });
    renderOverlay();
  }

  function pasoSiguienteSiYaAbierto() {
    const seq = obtenerSecuenciaPasos();
    const cur = seq.indexOf(st.paso);
    if (cur < 0 || cur >= seq.length - 1) return;
    if (cur < (st.pasoMaximoIdx || 0)) {
      irAPaso(seq[cur + 1], { validarActual: true });
    }
  }

  async function fabricarRespuestasConApiYLocal() {
    generadorCargando = true;
    errorPaso = '';
    renderOverlay();
    persistirContextoNegocio();

    let generadas = generarBancoRespuestasDesdeEncuesta(st);
    try {
      if (navigator.onLine) {
        const res = await fetch('/api/wa/playbook-generar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            perfil_encuesta: {
              nombre_negocio: st.proyectoNombre,
              actividad: st.proyectoCategoria,
              ciudad: st.usuarioCiudad,
              whatsapp: st.proyectoWhatsapp,
              ...st.waEncuesta,
              archivos: st.waArchivos,
            },
          }),
        });
        if (res.ok) {
          const json = await res.json().catch(() => null);
          if (Array.isArray(json?.playbooks) && json.playbooks.length > 0) {
            generadas = json.playbooks.slice(0, 12).map((p, i) => ({
              id: String(p.id || 'api_pb_' + (i + 1)),
              contexto: String(p.titulo || p.categoria || 'Respuesta ' + (i + 1)),
              preguntaCliente: String(p.ejemplo_cliente || p.pregunta || 'Consulta de cliente'),
              respuestaAgente: String(p.respuesta || p.texto || ''),
              estado: 'pendiente',
            }));
          }
        }
      }
    } catch {
      // Fallback determinista instantaneo
    }

    generadorCargando = false;
    st = marcarMisionOnboarding(st, 'elegir_ruta');
    st = marcarMisionOnboarding(st, 'cuenta_perfil');
    st = marcarMisionOnboarding(st, 'entorno_listo');
    guardar({
      waRespuestas: generadas,
      waRevisionIdx: 0,
      waSimulacion: [
        {
          rol: 'agente',
          texto: `Hola, soy el gemelo digital de ${st.proyectoNombre || 'tu negocio'}. Escribeme como si fueras un cliente real para probarme. Usa /reiniciar para empezar otra prueba.`,
        },
      ],
    });
    irAPaso('wa_revision');
  }

  function completarPagoYCelebrar() {
    st = marcarMisionOnboarding(st, 'elegir_ruta');
    st = marcarMisionOnboarding(st, 'cuenta_perfil');
    st = marcarMisionOnboarding(st, 'entorno_listo');
    st = marcarMisionOnboarding(st, 'prueba_producto');
    st = marcarMisionOnboarding(st, 'activar_plan');
    persistirContextoNegocio();
    guardar({ pagado: true, completado: true, paso: 'celebracion' });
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

  function crearBarraInferior({ mostrarAtras = true, textoSiguiente = 'Siguiente', onSiguiente = null, deshabilitarSig = false } = {}) {
    const nav = document.createElement('div');
    nav.className = 'kf-nav-bottom';

    const btnPrev = document.createElement('button');
    btnPrev.type = 'button';
    btnPrev.className = 'btn ghost kf-nav-btn';
    btnPrev.innerHTML = `${SVG_BP.arrowL}<span>Anterior</span>`;
    btnPrev.disabled = !mostrarAtras;
    btnPrev.addEventListener('click', pasoAnterior);

    const btnNext = document.createElement('button');
    btnNext.type = 'button';
    btnNext.className = 'btn primary kf-nav-btn';
    btnNext.innerHTML = `<span>${textoSiguiente}</span>${SVG_BP.arrowR}`;
    btnNext.disabled = Boolean(deshabilitarSig);
    if (typeof onSiguiente === 'function') {
      btnNext.addEventListener('click', onSiguiente);
    }

    nav.append(btnPrev, btnNext);
    return nav;
  }

  function renderOverlay() {
    overlay.replaceChildren();
    const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
    const seq = obtenerSecuenciaPasos();
    const idxPaso = Math.max(0, seq.indexOf(st.paso));
    const pctBarra = seq.length > 1 ? Math.round(((idxPaso + 1) / seq.length) * 100) : 100;

    const shell = document.createElement('div');
    shell.className = 'kf-shell';

    // Topbar limpia (SIN boton Atras perdido arriba)
    const top = document.createElement('header');
    top.className = 'kf-top';

    const brand = document.createElement('div');
    brand.className = 'kf-brand';
    brand.innerHTML = '<b class="geo">GEO</b><span> | </span><b>KATU</b>';

    const topRight = document.createElement('div');
    topRight.className = 'kf-top-right';

    if (st.paso !== 'celebracion') {
      const btnSkip = document.createElement('button');
      btnSkip.type = 'button';
      btnSkip.className = 'btn sm ghost';
      btnSkip.textContent = estaAutenticado() ? 'Ir a mi espacio' : 'Ya tengo cuenta';
      btnSkip.addEventListener('click', () => {
        guardar({ omitido: true, esperandoAuth: false });
        ocultarOverlay();
        if (estaAutenticado()) onAbrirModulo('hub');
      });
      topRight.append(btnSkip);
    }

    top.append(brand, topRight);
    shell.append(top);

    // Barra de progreso nitida
    const pWrap = document.createElement('div');
    pWrap.className = 'kf-progress-track';
    const pFill = document.createElement('div');
    pFill.className = 'kf-progress-fill';
    pFill.style.width = `${Math.max(8, pctBarra)}%`;
    pWrap.append(pFill);
    shell.append(pWrap);

    const stage = document.createElement('div');
    stage.className = 'kf-stage';

    // ------------------------------------------------------------------
    // PASO: ELEGIR PROYECTO (Portada honesta, mas respiro, alto contraste)
    // ------------------------------------------------------------------
    if (st.paso === 'elegir') {
      const intro = document.createElement('div');
      intro.className = 'kf-intro';
      const h1 = document.createElement('h1');
      h1.textContent = 'Organiza tus proyectos con tus agentes';
      const sub = document.createElement('p');
      sub.textContent = 'Toca una opcion para ver que incluye y empezar paso a paso.';
      intro.append(h1, sub);
      stage.append(intro);

      const grid = document.createElement('div');
      grid.className = 'kf-grid-6';
      for (const item of BLUEPRINTS_PROYECTO) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'kf-bp-card' + (item.destacado ? ' is-star' : '');
        btn.dataset.blueprint = item.id;
        btn.dataset.pngSlot = item.pngSlot;

        const rowTop = document.createElement('div');
        rowTop.className = 'kf-bp-head';
        const art = document.createElement('span');
        art.className = 'kf-bp-art kf-bp-ico';
        art.innerHTML = SVG_BP[item.icono] || SVG_BP.edt;
        const bdg = document.createElement('span');
        bdg.className = 'kf-bp-badge';
        bdg.textContent = item.badge;
        rowTop.append(art, bdg);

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
    }

    // ------------------------------------------------------------------
    // PASO: REGISTRO (solo anonimos)
    // ------------------------------------------------------------------
    else if (st.paso === 'registro') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = `<span class="kf-pill">${bp.titulo}</span><h2>Crea tu cuenta en 1 toque</h2><p>Inicia sesion con Google para guardar tu proyecto en la nube y activar tus herramientas sin volver a iniciar sesion despues.</p>`;

      const actions = document.createElement('div');
      actions.className = 'kf-stack';

      const btnGoogle = document.createElement('button');
      btnGoogle.type = 'button';
      btnGoogle.className = 'btn primary full kf-big-btn';
      btnGoogle.textContent = 'Continuar con Google';
      btnGoogle.addEventListener('click', () => {
        guardar({ esperandoAuth: true, omitido: false });
        onDispararGoogleAuth();
      });

      const btnLocal = document.createElement('button');
      btnLocal.type = 'button';
      btnLocal.className = 'btn ghost full';
      btnLocal.textContent = 'Probar ahora sin cuenta (en este telefono)';
      btnLocal.addEventListener('click', () => {
        st = marcarMisionOnboarding(st, 'elegir_ruta');
        guardar({ esperandoAuth: false });
        onEntrarLocal();
        irAPaso('datos_personales');
      });

      actions.append(btnGoogle, btnLocal);
      card.append(actions);
      stage.append(card, crearBarraInferior({ mostrarAtras: true, textoSiguiente: 'Probar local', onSiguiente: () => btnLocal.click() }));
    }

    // ------------------------------------------------------------------
    // PASO: DATOS PERSONALES (Abierto a cualquier ciudad y pais del mundo)
    // ------------------------------------------------------------------
    else if (st.paso === 'datos_personales') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = st.blueprintId === 'whatsapp' ? 'Disena tu Agente · Paso 1' : 'Paso 1 · Tus datos';

      const h2 = document.createElement('h2');
      h2.textContent = 'Cuentanos sobre ti';

      const fNom = document.createElement('label');
      fNom.className = 'kf-field';
      const spNom = document.createElement('span');
      spNom.textContent = 'Tu nombre (obligatorio)';
      const inNom = document.createElement('input');
      inNom.type = 'text';
      inNom.value = st.usuarioNombre;
      inNom.placeholder = 'Ej. Camila Rios';
      inNom.addEventListener('input', () => { st.usuarioNombre = inNom.value; });
      fNom.append(spNom, inNom);

      const fCiu = document.createElement('label');
      fCiu.className = 'kf-field';
      const spCiu = document.createElement('span');
      spCiu.textContent = 'Tu ciudad y pais (cualquier lugar del mundo)';
      const inCiu = document.createElement('input');
      inCiu.type = 'text';
      inCiu.value = st.usuarioCiudad;
      inCiu.placeholder = 'Ej. Guadalajara, Mexico o Pereira, Colombia';
      inCiu.addEventListener('input', () => { st.usuarioCiudad = inCiu.value; });
      fCiu.append(spCiu, inCiu);

      const sugLbl = document.createElement('span');
      sugLbl.className = 'kf-label-center';
      sugLbl.textContent = 'Sugerencias rapidas (o escribe la tuya arriba)';
      const cityRow = document.createElement('div');
      cityRow.className = 'kf-chips-center';
      for (const c of CIUDADES_SUGERIDAS) {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(st.usuarioCiudad.toLowerCase() === c.toLowerCase()));
        ch.textContent = c.split(',')[0];
        ch.addEventListener('click', () => {
          guardar({ usuarioNombre: inNom.value.trim(), usuarioCiudad: c });
          renderOverlay();
        });
        cityRow.append(ch);
      }

      card.append(pill, h2, fNom, fCiu, sugLbl, cityRow);
      if (errorPaso) {
        const errEl = document.createElement('p');
        errEl.className = 'kf-error';
        errEl.textContent = errorPaso;
        card.append(errEl);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Siguiente',
          onSiguiente: () => {
            guardar({ usuarioNombre: inNom.value.trim(), usuarioCiudad: inCiu.value.trim() });
            irAPaso('datos_proyecto', { validarActual: true });
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // PASO: DATOS DEL NEGOCIO (Actividad libre + WhatsApp obligatorio)
    // ------------------------------------------------------------------
    else if (st.paso === 'datos_proyecto') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = st.blueprintId === 'whatsapp' ? 'Disena tu Agente · Paso 2' : `Paso 2 · ${bp.titulo}`;

      const h2 = document.createElement('h2');
      h2.textContent = 'Datos de tu negocio';

      const fProj = document.createElement('label');
      fProj.className = 'kf-field';
      const spP = document.createElement('span');
      spP.textContent = `${bp.labelProyecto} (obligatorio)`;
      const inProj = document.createElement('input');
      inProj.type = 'text';
      inProj.value = st.proyectoNombre;
      inProj.placeholder = bp.placeholderProyecto;
      inProj.addEventListener('input', () => { st.proyectoNombre = inProj.value; });
      fProj.append(spP, inProj);

      const fAct = document.createElement('label');
      fAct.className = 'kf-field';
      const spA = document.createElement('span');
      spA.textContent = 'A que se dedica tu negocio? (escribe o elige)';
      const inAct = document.createElement('input');
      inAct.type = 'text';
      inAct.value = st.proyectoCategoria;
      inAct.placeholder = 'Ej. Guarderia de mascotas, Centro geriatrico, Cafe...';
      inAct.addEventListener('input', () => { st.proyectoCategoria = inAct.value; });
      fAct.append(spA, inAct);

      const catRow = document.createElement('div');
      catRow.className = 'kf-chips-center';
      for (const opt of bp.opcionesChip) {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(st.proyectoCategoria.toLowerCase() === opt.toLowerCase()));
        ch.textContent = opt;
        ch.addEventListener('click', () => {
          guardar({
            proyectoNombre: inProj.value.trim(),
            proyectoCategoria: opt,
            proyectoDetalle: inDet.value.trim(),
            proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
          });
          renderOverlay();
        });
        catRow.append(ch);
      }

      const fDet = document.createElement('label');
      fDet.className = 'kf-field';
      const spD = document.createElement('span');
      spD.textContent = `${bp.labelDetalle} (obligatorio)`;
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
        spW.textContent = 'WhatsApp del negocio (obligatorio, con indicativo)';
        inWa = document.createElement('input');
        inWa.type = 'tel';
        inWa.value = st.proyectoWhatsapp;
        inWa.placeholder = 'Ej. 573001234567 o 5215512345678';
        inWa.addEventListener('input', () => { st.proyectoWhatsapp = inWa.value; });
        fWa.append(spW, inWa);
        card.append(pill, h2, fProj, fAct, catRow, fDet, fWa);
      } else {
        card.append(pill, h2, fProj, fAct, catRow, fDet);
      }

      if (errorPaso) {
        const errEl = document.createElement('p');
        errEl.className = 'kf-error';
        errEl.textContent = errorPaso;
        card.append(errEl);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: bp.id === 'whatsapp' ? 'Empezar encuesta' : 'Siguiente',
          onSiguiente: () => {
            guardar({
              proyectoNombre: inProj.value.trim(),
              proyectoCategoria: inAct.value.trim(),
              proyectoDetalle: inDet.value.trim(),
              proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
            });
            const v = validarPasoOnboarding('datos_proyecto', st);
            if (!v.ok) {
              errorPaso = v.error;
              renderOverlay();
              return;
            }
            st = marcarMisionOnboarding(st, 'cuenta_perfil');
            persistirContextoNegocio();
            irAPaso(bp.id === 'whatsapp' ? 'wa_encuesta_1' : 'agente_pregunta');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO EXIGENTE WHATSAPP: ENCUESTA 1 DE 3 (Atencion y Catalogo/Precios)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_encuesta_1') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = '<span class="kf-pill">Disena tu Agente · Encuesta 1 de 3</span><h2>Que vendes o atiendes?</h2><p>Responde con detalle real: con esto tu agente sabra responderle a tus clientes sin inventar.</p>';

      const modeLbl = document.createElement('span');
      modeLbl.className = 'kf-label-center';
      modeLbl.textContent = 'Tipo principal de atencion';
      const modeRow = document.createElement('div');
      modeRow.className = 'kf-chips-center';
      for (const [val, txt] of [['comercio_ventas', 'Vendo productos / Pedidos'], ['citas_soporte', 'Agendo citas / Servicios']]) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip sa-mini-chip';
        b.setAttribute('aria-pressed', String(st.waEncuesta.tipoAtencion === val));
        b.textContent = txt;
        b.addEventListener('click', () => {
          guardar({ waEncuesta: { ...st.waEncuesta, tipoAtencion: val, catalogoServicios: taCat.value } });
          renderOverlay();
        });
        modeRow.append(b);
      }

      const fCat = document.createElement('label');
      fCat.className = 'kf-field';
      const spCat = document.createElement('span');
      spCat.textContent = 'Lista tus productos o servicios principales con precios (obligatorio)';
      const taCat = document.createElement('textarea');
      taCat.rows = 4;
      taCat.value = st.waEncuesta.catalogoServicios;
      taCat.placeholder = 'Ej. Guarderia dia completo $35.000, Bano perro mediano $40.000, Hotel noche $55.000...';
      taCat.addEventListener('input', () => { st.waEncuesta.catalogoServicios = taCat.value; });
      fCat.append(spCat, taCat);

      card.append(modeLbl, modeRow, fCat);
      if (errorPaso) {
        const e = document.createElement('p');
        e.className = 'kf-error';
        e.textContent = errorPaso;
        card.append(e);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Siguiente',
          onSiguiente: () => {
            guardar({ waEncuesta: { ...st.waEncuesta, catalogoServicios: taCat.value.trim() } });
            irAPaso('wa_encuesta_2', { validarActual: true });
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO WHATSAPP: ENCUESTA 2 DE 3 (Horarios, Entregas y Medios de Pago)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_encuesta_2') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = '<span class="kf-pill">Disena tu Agente · Encuesta 2 de 3</span><h2>Horarios y formas de pago</h2>';

      const fHor = document.createElement('label');
      fHor.className = 'kf-field';
      const spHor = document.createElement('span');
      spHor.textContent = 'Horario de atencion, direccion o cobertura de domicilios (obligatorio)';
      const taHor = document.createElement('textarea');
      taHor.rows = 3;
      taHor.value = st.waEncuesta.horariosEntregas;
      taHor.placeholder = 'Ej. Lunes a sabado 8am a 7pm. Domicilios en toda la ciudad desde $6.000.';
      taHor.addEventListener('input', () => { st.waEncuesta.horariosEntregas = taHor.value; });
      fHor.append(spHor, taHor);

      const fPag = document.createElement('label');
      fPag.className = 'kf-field';
      const spPag = document.createElement('span');
      spPag.textContent = 'Medios de pago que aceptas (obligatorio)';
      const inPag = document.createElement('input');
      inPag.type = 'text';
      inPag.value = st.waEncuesta.mediosPago;
      inPag.placeholder = 'Ej. Nequi, Bancolombia, tarjeta y efectivo contra entrega';
      inPag.addEventListener('input', () => { st.waEncuesta.mediosPago = inPag.value; });
      fPag.append(spPag, inPag);

      card.append(fHor, fPag);
      if (errorPaso) {
        const e = document.createElement('p');
        e.className = 'kf-error';
        e.textContent = errorPaso;
        card.append(e);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Siguiente',
          onSiguiente: () => {
            guardar({
              waEncuesta: {
                ...st.waEncuesta,
                horariosEntregas: taHor.value.trim(),
                mediosPago: inPag.value.trim(),
              },
            });
            irAPaso('wa_encuesta_3', { validarActual: true });
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO WHATSAPP: ENCUESTA 3 DE 3 (Dudas frecuentes, Reglas y Tono)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_encuesta_3') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = '<span class="kf-pill">Disena tu Agente · Encuesta 3 de 3</span><h2>Dudas frecuentes y tono</h2>';

      const fFaq = document.createElement('label');
      fFaq.className = 'kf-field';
      const spFaq = document.createElement('span');
      spFaq.textContent = 'Que te preguntan todos los dias tus clientes? (obligatorio)';
      const taFaq = document.createElement('textarea');
      taFaq.rows = 3;
      taFaq.value = st.waEncuesta.preguntasClientes;
      taFaq.placeholder = 'Ej. Si tienen parqueadero? Si aceptan mascotas grandes? Cuanto tarda el envio?';
      taFaq.addEventListener('input', () => { st.waEncuesta.preguntasClientes = taFaq.value; });
      fFaq.append(spFaq, taFaq);

      const fReg = document.createElement('label');
      fReg.className = 'kf-field';
      const spReg = document.createElement('span');
      spReg.textContent = 'Reglas, garantias o condiciones importantes (opcional)';
      const inReg = document.createElement('input');
      inReg.type = 'text';
      inReg.value = st.waEncuesta.reglasGarantia;
      inReg.placeholder = 'Ej. Reservas con 50% de anticipo. Garantia de 30 dias.';
      inReg.addEventListener('input', () => { st.waEncuesta.reglasGarantia = inReg.value; });
      fReg.append(spReg, inReg);

      const tLbl = document.createElement('span');
      tLbl.className = 'kf-label-center';
      tLbl.textContent = 'Como quieres que hable tu agente?';
      const tRow = document.createElement('div');
      tRow.className = 'kf-chips-center';
      for (const t of TONOS_VOZ_WA) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip sa-mini-chip';
        b.setAttribute('aria-pressed', String(st.waEncuesta.tonoVoz === t.id));
        b.textContent = t.titulo;
        b.addEventListener('click', () => {
          guardar({
            waEncuesta: {
              ...st.waEncuesta,
              preguntasClientes: taFaq.value,
              reglasGarantia: inReg.value,
              tonoVoz: t.id,
            },
          });
          renderOverlay();
        });
        tRow.append(b);
      }

      card.append(fFaq, fReg, tLbl, tRow);
      if (errorPaso) {
        const e = document.createElement('p');
        e.className = 'kf-error';
        e.textContent = errorPaso;
        card.append(e);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Subir material',
          onSiguiente: () => {
            guardar({
              waEncuesta: {
                ...st.waEncuesta,
                preguntasClientes: taFaq.value.trim(),
                reglasGarantia: inReg.value.trim(),
              },
            });
            irAPaso('wa_material', { validarActual: true });
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO WHATSAPP: SUBIR MATERIAL REAL (PDF, Capturas de chats, Audios — 0 Videos)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_material') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = '<span class="kf-pill">Disena tu Agente · Material real</span><h2>Sube informacion de tu negocio</h2><p>Opcional pero recomendado: adjunta PDFs de precios, capturas de chats reales o audios explicando como vendes. (No subas videos).</p>';

      const fileInp = document.createElement('input');
      fileInp.type = 'file';
      fileInp.multiple = true;
      fileInp.accept = '.pdf,image/*,audio/*';
      fileInp.hidden = true;
      fileInp.addEventListener('change', () => {
        const lista = Array.from(fileInp.files || []);
        const actuales = [...st.waArchivos];
        for (const f of lista) {
          const r = clasificarArchivoEntrenamiento(f);
          if (!r.valido) {
            errorPaso = r.error;
            continue;
          }
          errorPaso = '';
          actuales.push({ id: 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), nombre: r.nombre, tipo: r.tipo, tamanoKb: r.tamanoKb });
        }
        guardar({ waArchivos: actuales });
        fileInp.value = '';
        renderOverlay();
      });

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.className = 'btn ghost full kf-upload-btn';
      btnUp.innerHTML = `${SVG_BP.upload}<span>Adjuntar PDF, capturas o audios</span>`;
      btnUp.addEventListener('click', () => fileInp.click());

      const listBox = document.createElement('div');
      listBox.className = 'kf-file-list';
      if (!st.waArchivos.length) {
        const emp = document.createElement('small');
        emp.className = 'kf-muted-hi';
        emp.textContent = 'Sin archivos adjuntos aun. Ya podemos fabricar tu agente con la encuesta que llenaste.';
        listBox.append(emp);
      } else {
        for (const a of st.waArchivos) {
          const row = document.createElement('div');
          row.className = 'kf-file-item';
          const lbl = document.createElement('span');
          lbl.textContent = `[${a.tipo.toUpperCase()}] ${a.nombre} (${a.tamanoKb} KB)`;
          const rm = document.createElement('button');
          rm.type = 'button';
          rm.className = 'btn sm ghost';
          rm.textContent = 'Quitar';
          rm.addEventListener('click', () => {
            guardar({ waArchivos: st.waArchivos.filter((x) => x.id !== a.id) });
            renderOverlay();
          });
          row.append(lbl, rm);
          listBox.append(row);
        }
      }

      card.append(fileInp, btnUp, listBox);
      if (errorPaso) {
        const e = document.createElement('p');
        e.className = 'kf-error';
        e.textContent = errorPaso;
        card.append(e);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: generadorCargando ? 'Construyendo...' : 'Construir mi Agente',
          deshabilitarSig: generadorCargando,
          onSiguiente: () => void fabricarRespuestasConApiYLocal(),
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO WHATSAPP: REVISION EN CONTEXTO TIPO TINDER (Obligatoria al 100%)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_revision') {
      const progRev = calcularProgresoRevisionWa(st.waRespuestas);
      const list = st.waRespuestas;
      const idx = Math.min(Math.max(0, st.waRevisionIdx || 0), Math.max(0, list.length - 1));
      const actual = list[idx] || null;

      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const head = document.createElement('div');
      head.className = 'row-between';
      const pill = document.createElement('span');
      pill.className = 'kf-pill' + (progRev.completa ? ' ok' : '');
      pill.textContent = `Revision ${progRev.revisadas}/${progRev.total} (${progRev.porcentaje}%)`;
      const ctxTag = document.createElement('span');
      ctxTag.className = 'kf-bp-badge';
      ctxTag.textContent = actual ? actual.contexto : 'Listo';
      head.append(pill, ctxTag);
      card.append(head);

      if (actual) {
        const qBox = document.createElement('div');
        qBox.className = 'kf-chat-in';
        qBox.innerHTML = `<small>Si un cliente escribe:</small><strong>${actual.preguntaCliente}</strong>`;

        const aBox = document.createElement('div');
        aBox.className = 'kf-chat-out';

        if (editandoRespId === actual.id) {
          const taEdit = document.createElement('textarea');
          taEdit.rows = 4;
          taEdit.value = actual.respuestaAgente;
          const btnSaveEdit = document.createElement('button');
          btnSaveEdit.type = 'button';
          btnSaveEdit.className = 'btn sm primary full';
          btnSaveEdit.textContent = 'Guardar y aprobar respuesta';
          btnSaveEdit.addEventListener('click', () => {
            const nextList = list.map((r) =>
              r.id === actual.id ? { ...r, respuestaAgente: taEdit.value.trim() || r.respuestaAgente, estado: 'aprobada' } : r,
            );
            editandoRespId = '';
            const nextPend = nextList.findIndex((r) => r.estado === 'pendiente');
            guardar({ waRespuestas: nextList, waRevisionIdx: nextPend >= 0 ? nextPend : idx });
            guardarRespuestasEnPerfilWhatsAppLocal(st);
            renderOverlay();
          });
          aBox.append(taEdit, btnSaveEdit);
        } else {
          const lblR = document.createElement('small');
          lblR.textContent = 'Tu Agente respondera:';
          const txtR = document.createElement('p');
          txtR.textContent = actual.respuestaAgente;
          aBox.append(lblR, txtR);
        }

        const decideRow = document.createElement('div');
        decideRow.className = 'kf-tinder-acts';

        const avanzarA = (estadoNuevo) => {
          const nextList = list.map((r) => (r.id === actual.id ? { ...r, estado: estadoNuevo } : r));
          editandoRespId = '';
          const nextPend = nextList.findIndex((r, i) => i > idx && r.estado === 'pendiente');
          const anyPend = nextPend >= 0 ? nextPend : nextList.findIndex((r) => r.estado === 'pendiente');
          guardar({ waRespuestas: nextList, waRevisionIdx: anyPend >= 0 ? anyPend : idx });
          guardarRespuestasEnPerfilWhatsAppLocal(st);
          renderOverlay();
        };

        const bNo = document.createElement('button');
        bNo.type = 'button';
        bNo.className = 'btn sm ghost';
        bNo.textContent = 'Descartar';
        bNo.addEventListener('click', () => avanzarA('descartada'));

        const bEd = document.createElement('button');
        bEd.type = 'button';
        bEd.className = 'btn sm ghost';
        bEd.textContent = editandoRespId === actual.id ? 'Cancelar' : 'Editar';
        bEd.addEventListener('click', () => {
          editandoRespId = editandoRespId === actual.id ? '' : actual.id;
          renderOverlay();
        });

        const bOk = document.createElement('button');
        bOk.type = 'button';
        bOk.className = 'btn sm primary';
        bOk.textContent = 'Aprobar';
        bOk.addEventListener('click', () => avanzarA('aprobada'));

        decideRow.append(bNo, bEd, bOk);
        card.append(qBox, aBox, decideRow);
      }

      if (errorPaso) {
        const e = document.createElement('p');
        e.className = 'kf-error';
        e.textContent = errorPaso;
        card.append(e);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: progRev.completa ? 'Probar mi Gemelo' : `Faltan ${progRev.pendientes}`,
          onSiguiente: () => {
            if (!progRev.completa) {
              errorPaso = `Aprueba o descarta las ${progRev.pendientes} respuestas restantes para llegar al 100%.`;
              renderOverlay();
              return;
            }
            guardarRespuestasEnPerfilWhatsAppLocal(st);
            irAPaso('wa_gemelo');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // FLUJO WHATSAPP: PRUEBA GEMELO DIGITAL CON /reiniciar
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_gemelo') {
      const card = document.createElement('div');
      card.className = 'kf-step-card kf-twin-card';

      const head = document.createElement('div');
      head.className = 'row-between';
      const titleWrap = document.createElement('div');
      titleWrap.innerHTML = `<span class="kf-pill ok">Gemelo Digital · ${st.proyectoNombre}</span>`;
      const btnReset = document.createElement('button');
      btnReset.type = 'button';
      btnReset.className = 'btn sm ghost kf-reset-btn';
      btnReset.innerHTML = `${SVG_BP.refresh}<span>/reiniciar</span>`;
      btnReset.addEventListener('click', () => {
        const r = simularRespuestaGemeloDigital('/reiniciar', st);
        guardar({ waSimulacion: [{ rol: 'agente', texto: r.respuesta }] });
        renderOverlay();
      });
      head.append(titleWrap, btnReset);

      const feed = document.createElement('div');
      feed.className = 'kf-twin-feed';
      const msgs = st.waSimulacion.length
        ? st.waSimulacion
        : [{ rol: 'agente', texto: `Hola, soy el asistente de ${st.proyectoNombre}. Preguntame precios, horarios o haz un pedido de prueba.` }];
      for (const m of msgs) {
        const b = document.createElement('div');
        b.className = m.rol === 'cliente' ? 'kf-msg-cli' : 'kf-msg-bot';
        b.textContent = m.texto;
        feed.append(b);
      }

      const quickRow = document.createElement('div');
      quickRow.className = 'kf-chips-center';
      for (const sug of ['Precios?', 'Horario?', 'Medios de pago?', 'Quiero pedir']) {
        const qb = document.createElement('button');
        qb.type = 'button';
        qb.className = 'chip sa-mini-chip';
        qb.textContent = sug;
        qb.addEventListener('click', () => {
          const r = simularRespuestaGemeloDigital(sug, st);
          const next = r.reiniciado
            ? [{ rol: 'agente', texto: r.respuesta }]
            : [...msgs, { rol: 'cliente', texto: sug }, { rol: 'agente', texto: r.respuesta }];
          guardar({ waSimulacion: next });
          renderOverlay();
        });
        quickRow.append(qb);
      }

      const rowIn = document.createElement('div');
      rowIn.className = 'kf-twin-input';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.placeholder = 'Escribe como cliente (o /reiniciar)...';
      const enviar = () => {
        const txt = inp.value.trim();
        if (!txt) return;
        const r = simularRespuestaGemeloDigital(txt, st);
        const next = r.reiniciado
          ? [{ rol: 'agente', texto: r.respuesta }]
          : [...msgs, { rol: 'cliente', texto: txt }, { rol: 'agente', texto: r.respuesta }];
        guardar({ waSimulacion: next });
        renderOverlay();
      };
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') enviar();
      });
      const btnSend = document.createElement('button');
      btnSend.type = 'button';
      btnSend.className = 'btn sm primary';
      btnSend.textContent = 'Enviar';
      btnSend.addEventListener('click', enviar);
      rowIn.append(inp, btnSend);

      card.append(head, feed, quickRow, rowIn);
      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Activar mi Agente',
          onSiguiente: () => {
            st = marcarMisionOnboarding(st, 'prueba_producto');
            irAPaso('activar_plan');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // OTRAS RUTAS: MICRO-TARJETAS DE AGENTE IA PROPIO (SIN MURO DE TEXTO)
    // ------------------------------------------------------------------
    else if (st.paso === 'agente_pregunta') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = `Configurar ${st.proyectoNombre || bp.titulo}`;
      card.append(pill);

      if (!st.haUsadoAgente) {
        const h2 = document.createElement('h2');
        h2.textContent = 'Has usado alguna vez un agente de IA (como Gemini o ChatGPT)?';
        const row = document.createElement('div');
        row.className = 'kf-dual-acts';
        const bSi = document.createElement('button');
        bSi.type = 'button';
        bSi.className = 'btn primary';
        bSi.textContent = 'Si, he usado';
        bSi.addEventListener('click', () => { guardar({ haUsadoAgente: 'si' }); renderOverlay(); });
        const bNo = document.createElement('button');
        bNo.type = 'button';
        bNo.className = 'btn ghost';
        bNo.textContent = 'No, nunca';
        bNo.addEventListener('click', () => {
          guardar({ haUsadoAgente: 'no', usaAgenteHoy: 'no', modoConfig: 'manual' });
          persistirContextoNegocio();
          irAPaso('activar_plan');
        });
        row.append(bSi, bNo);
        card.append(h2, row);
      } else if (st.haUsadoAgente === 'si' && !st.usaAgenteHoy) {
        const h2 = document.createElement('h2');
        h2.textContent = 'Usas actualmente alguno?';
        const row = document.createElement('div');
        row.className = 'kf-dual-acts';
        const bSi = document.createElement('button');
        bSi.type = 'button';
        bSi.className = 'btn primary';
        bSi.textContent = 'Si, uso uno';
        bSi.addEventListener('click', () => { guardar({ usaAgenteHoy: 'si', modoConfig: 'agente' }); renderOverlay(); });
        const bNo = document.createElement('button');
        bNo.type = 'button';
        bNo.className = 'btn ghost';
        bNo.textContent = 'No por ahora';
        bNo.addEventListener('click', () => {
          guardar({ usaAgenteHoy: 'no', modoConfig: 'manual' });
          persistirContextoNegocio();
          irAPaso('activar_plan');
        });
        row.append(bSi, bNo);
        card.append(h2, row);
      } else {
        const h2 = document.createElement('h2');
        h2.textContent = 'Deseas terminar de configurar con tu agente?';
        const p = document.createElement('p');
        p.textContent = 'Copia la instruccion lista para tu proyecto, elige tu agente y pegala en su chat.';

        const agRow = document.createElement('div');
        agRow.className = 'kf-chips-center';
        for (const ag of AGENTES_EXTERNOS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip sa-mini-chip';
          b.setAttribute('aria-pressed', String(st.agenteExternoId === ag.id));
          b.textContent = ag.nombre;
          b.addEventListener('click', () => {
            guardar({ agenteExternoId: ag.id });
            renderOverlay();
          });
          agRow.append(b);
        }

        const agenteSel = AGENTES_EXTERNOS.find((a) => a.id === st.agenteExternoId) || AGENTES_EXTERNOS[0];
        const promptTxt = construirPromptParaAgenteExterno(st);

        const rowActs = document.createElement('div');
        rowActs.className = 'kf-dual-acts';

        const btnCopy = document.createElement('button');
        btnCopy.type = 'button';
        btnCopy.className = 'btn ghost';
        btnCopy.textContent = 'Copiar instruccion';
        btnCopy.addEventListener('click', async () => {
          const ok = await copiarTextoSeguro(promptTxt);
          onAviso(ok ? 'Instruccion copiada. Pegala en tu agente.' : 'No se pudo copiar.');
        });

        const linkAg = document.createElement('a');
        linkAg.className = 'btn primary sa-link-btn';
        linkAg.href = agenteSel.url;
        linkAg.target = '_blank';
        linkAg.rel = 'noopener';
        linkAg.textContent = `Ir a ${agenteSel.nombre} >`;
        linkAg.addEventListener('click', () => {
          void copiarTextoSeguro(promptTxt);
          onAviso(`Instruccion copiada · abriendo ${agenteSel.nombre}.`);
        });
        rowActs.append(btnCopy, linkAg);

        const btnMan = document.createElement('button');
        btnMan.type = 'button';
        btnMan.className = 'btn ghost full';
        btnMan.textContent = 'Continuar configuracion manual aqui';
        btnMan.addEventListener('click', () => {
          guardar({ modoConfig: 'manual' });
          persistirContextoNegocio();
          irAPaso('activar_plan');
        });

        card.append(h2, p, agRow, rowActs, btnMan);
      }

      stage.append(
        card,
        crearBarraInferior({
          mostrarAtras: true,
          textoSiguiente: 'Continuar',
          onSiguiente: () => {
            persistirContextoNegocio();
            irAPaso('activar_plan');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // PASO: PAGO Y CONEXION META
    // ------------------------------------------------------------------
    else if (st.paso === 'activar_plan') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill ok';
      pill.textContent = 'Paso final · Activacion';

      const h2 = document.createElement('h2');
      h2.textContent = 'Activa tu plan y ponlo a trabajar 24/7';

      const p = document.createElement('p');
      p.textContent =
        st.blueprintId === 'whatsapp'
          ? `Tu asistente de ${st.proyectoNombre} ya esta aprobado y probado. Al activar tu plan te guiamos paso a paso para conectar tu numero oficial de WhatsApp en Meta (con video y asistencia virtual).`
          : `Tu proyecto "${st.proyectoNombre || bp.titulo}" esta listo para operar con respaldo en la nube.`;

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
      linkPay.className = 'btn primary full sa-link-btn kf-big-btn';
      linkPay.href = '/pasarelas';
      linkPay.target = '_blank';
      linkPay.rel = 'noopener';
      linkPay.textContent = 'Pagar y activar suscripcion';

      const btnConfirm = document.createElement('button');
      btnConfirm.type = 'button';
      btnConfirm.className = 'btn ghost full';
      btnConfirm.textContent = 'Ya active / Entrar a mi espacio';
      btnConfirm.addEventListener('click', () => completarPagoYCelebrar());

      actions.append(linkPay, btnConfirm);
      card.append(pill, h2, p, box, actions);
      stage.append(card, crearBarraInferior({ mostrarAtras: true, textoSiguiente: 'Entrar', onSiguiente: () => completarPagoYCelebrar() }));
    }

    // ------------------------------------------------------------------
    // PASO: CELEBRACION 100% -> ESPACIO GENERAL
    // ------------------------------------------------------------------
    else if (st.paso === 'celebracion') {
      const card = document.createElement('div');
      card.className = 'kf-step-card is-celebration';

      const ico = document.createElement('div');
      ico.className = 'kf-cel-ico';
      ico.innerHTML = SVG_BP.spark;

      const pill = document.createElement('span');
      pill.className = 'kf-pill ok';
      pill.textContent = '100% · Registro completado';

      const h2 = document.createElement('h2');
      h2.textContent = `Felicidades ${st.usuarioNombre || ''}! Mira lo que tienes`;

      const p = document.createElement('p');
      p.textContent = `Tu proyecto "${st.proyectoNombre || bp.titulo}" quedo listo con tus herramientas y tu asistente KATU activo.`;

      const katuBox = document.createElement('div');
      katuBox.className = 'kf-katu-intro';
      katuBox.innerHTML = `<span class="kf-bp-ico">${SVG_BP.katu}</span><div><strong>Asistente KATU activado</strong><small>Te ayuda en cualquier momento con tus herramientas y pasos siguientes.</small></div>`;

      const btnGoHub = document.createElement('button');
      btnGoHub.type = 'button';
      btnGoHub.className = 'btn primary full kf-big-btn';
      btnGoHub.textContent = 'Entrar a mi espacio KATU';
      btnGoHub.addEventListener('click', () => {
        ocultarOverlay();
        onAbrirModulo('herramientas');
      });

      card.append(ico, pill, h2, p, katuBox, btnGoHub);
      stage.append(card);
    }

    shell.append(stage);

    // Modal CENTRADO al tocar una de las 6 opciones (tocar fuera lo cierra limpiamente)
    if (st.paso === 'elegir' && previewBpId) {
      const pBp = obtenerBlueprint(previewBpId);
      const modalBg = document.createElement('div');
      modalBg.className = 'kf-center-bg';
      modalBg.addEventListener('click', (ev) => {
        if (ev.target === modalBg) {
          previewBpId = '';
          renderOverlay();
        }
      });

      const modal = document.createElement('div');
      modal.className = 'kf-center-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');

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
        guardar({ blueprintId: pBp.id, haUsadoAgente: '', usaAgenteHoy: '', omitido: false });
        irAPaso(nextPaso);
      });

      sBtns.append(btnOther, btnCont);
      modal.append(sHead, sProm, ul, price, sBtns);
      modalBg.append(modal);
      shell.append(modalBg);
    }

    // Gesto swipe horizontal libre entre todas las tarjetas ya abiertas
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
        } else if (dx < -72 && st.paso !== 'elegir' && st.paso !== 'celebracion') {
          pasoSiguienteSiYaAbierto();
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
      errorPaso = '';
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
      guardar({ paso: 'agente_pregunta', haUsadoAgente: 'si', usaAgenteHoy: 'si', modoConfig: 'agente', omitido: false });
      mostrarOverlay();
    },
    ocultar() {
      ocultarOverlay();
    },
    obtenerEstado: () => cargarEstadoOnboarding(globalThis.localStorage, obtenerUid()),
  };
}

/**
 * Hub General KATU (tras completar 100% del registro).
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
  btnNew.textContent = 'Nuevo proyecto';
  btnNew.addEventListener('click', () => onAbrirFlujoGuiado({ paso: 'elegir' }));
  head.append(tg, btnNew);
  container.append(head);

  const body = document.createElement('div');
  body.className = 'sa-tablas-body kf-hub-body';

  const katuCard = document.createElement('section');
  katuCard.className = 'card kf-katu-card';
  katuCard.innerHTML = `<div class="kf-katu-head"><div class="kf-katu-av">${SVG_BP.katu}</div><div><strong>${guia.saludo}</strong><p>${guia.mensaje}</p></div></div>`;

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
  katuCard.append(kActs);
  body.append(katuCard);

  const secTools = document.createElement('section');
  secTools.className = 'card kf-hub-section';
  const tLbl = document.createElement('h3');
  tLbl.className = 'sa-wa-title';
  tLbl.textContent = 'Tus herramientas activas';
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

  container.append(body);
}
