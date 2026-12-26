// GEOKATU · Experiencia Guiada Zero-Scroll 3 Tarjetas Tactiles y "Disena tu Agente de WhatsApp" (SA-12)
// Cero scroll vertical, tarjeta ajustada al contenido, 0 botones de ciudades, selectores tactiles de horario/pagos/dias,
// 3 fuentes de catalogo (Archivo / Enlace web / Pegar), revision Tinder 100% y gemelo digital con /reiniciar.
// Cero CDN, cero select nativo, cero alert/confirm/prompt, cero emojis UI, cero form nativo.

import {
  AGENTES_EXTERNOS,
  DIAS_SEMANA_WA,
  MEDIOS_PAGO_WA,
  MODALIDADES_ATENCION_WA,
  TONOS_VOZ_WA,
  BLUEPRINTS_PROYECTO,
  obtenerBlueprint,
  cargarEstadoOnboarding,
  guardarEstadoOnboarding,
  marcarMisionOnboarding,
  calcularProgresoOnboarding,
  validarPasoOnboarding,
  clasificarArchivoEntrenamiento,
  construirPayloadEstructuradoCmv,
  generarBancoRespuestasDesdeEncuesta,
  calcularProgresoRevisionWa,
  simularRespuestaGemeloDigital,
  construirPromptParaAgenteExterno,
  construirTablaInicialPorBlueprint,
  sincronizarMisionesEnTableroLocal,
  generarGuiaKatuDeterminista,
} from './katu-blueprints.mjs?v=sa12';

import {
  cargarContextoNegocioLocal,
  guardarContextoNegocioLocal,
} from './katu-bus.mjs?v=sa12';

import {
  WA_PERFIL_STORAGE_KEY,
  aplicarContextoAPerfilWhatsApp,
  sincronizarConfigNube,
} from './katu-nube.mjs?v=sa12';

import {
  cargarInventarioWmsLocal,
} from './katu-wms.mjs?v=sa12';
import { construirPaqueteEntrenamientoZip } from './katu-zip.mjs?v=v7';
import {
  CATALOGO_IMPORT_KEY,
  formatearCatalogoParaTexto,
  guardarSnapshotRollback,
  limpiarUrlComercial,
  obtenerOCrearSessionNonce,
  validarYAuditarJsonAgente,
} from './katu-json-guard.mjs?v=v7';

const SVG_BP = {
  whatsapp: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
  pos: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>',
  tablas: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="9" x2="9" y2="21"/></svg>',
  pyrorig: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  topografia: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 17l6-6 4 4 8-8"/><polyline points="17 7 21 7 21 11"/></svg>',
  edt: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m3 8 9-5 9 5-9 5zm0 4 9 5 9-5"/></svg>',
  katu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>',
  spark: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>',
  arrowL: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
  arrowR: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>',
  upload: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
  pin: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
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
    const payload = construirPayloadEstructuradoCmv(st);
    const merged = {
      ...(prev && typeof prev === 'object' ? prev : {}),
      nombre_negocio: st.proyectoNombre || prev?.nombre_negocio || '',
      modo_operativo: st.waEncuesta?.tipoAtencion || 'comercio_ventas',
      encuesta_sa12: payload,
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
    if (prev && typeof prev === 'object' && Object.keys(prev).length) {
      guardarSnapshotRollback(prev, 'actualizacion_onboarding');
    }
    try {
      const catRaw = localStorage.getItem(CATALOGO_IMPORT_KEY);
      if (catRaw) merged.catalogo_estructurado = JSON.parse(catRaw);
    } catch {}
    localStorage.setItem(WA_PERFIL_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // Ignorar cuota llena
  }
}

import {planes} from './planes.mjs';
import {api,nodo,panel,boton} from './comercio.mjs';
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
  let gpsCargando = false;
  let editandoRespId = '';
  let touchStartX = 0;
  const archivosBinarios = new Map();
  let cuarentenaJson = null;
  let mostrarPegarJson = false;
  let jsonPegadoTexto = '';
  let zipCargando = false;
  let zipDescargadoInfo = null;
  try {
    const savedZip = sessionStorage.getItem('geokatu_last_zip_info');
    if (savedZip) zipDescargadoInfo = JSON.parse(savedZip);
  } catch {}

  function construirPromptIaParaZip(filename = 'geokatu_paquete.zip') {
    return [
      `Te adjunto el archivo ${filename} de mi negocio en GEOKATU.`,
      '1. Descomprime el ZIP y lee obligatoriamente INSTRUCCIONES_IA.md, negocio_base.json, catalogo_notas_y_enlaces.txt y todos los archivos de la carpeta adjuntos/ (escucha los audios completos).',
      '2. Primero valida si la direccion fisica esta clara y si falta algun dato clave (precios, productos, horarios o pagos). Si falta algo o hay dudas, preguntamelo antes de generar la salida.',
      '3. Cuando todo este completo, entregame el archivo descargable geokatu_agente.json siguiendo exactamente el esquema y el session_nonce de INSTRUCCIONES_IA.md.'
    ].join('\n');
  }

  function ajustarHoraMinutos(hhmm = '08:00', deltaMin = 30) {
    const parts = String(hhmm || '08:00').split(':');
    let total = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
    total = (total + deltaMin + 1440) % 1440;
    const h = String(Math.floor(total / 60)).padStart(2, '0');
    const m = String(total % 60).padStart(2, '0');
    return `${h}:${m}`;
  }
  let grabandoVoz = false;
  let mediaRecorder = null;
  let mediaStream = null;
  let audioChunks = [];
  let speechRec = null;
  let transcripcionEnVivo = '';
  let grabTimer = null;
  let grabSegundos = 0;

  function detenerGrabacionVoz() {
    grabandoVoz = false;
    if (grabTimer) { clearInterval(grabTimer); grabTimer = null; }
    try { if (speechRec) speechRec.stop(); } catch {}
    speechRec = null;
    try {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
    } catch {}
    if (mediaStream) {
      try { mediaStream.getTracks().forEach((t) => t.stop()); } catch {}
      mediaStream = null;
    }
  }

  async function iniciarGrabacionVoz() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      errorPaso = 'Tu navegador no permite grabar audio directo aqui. Sube un audio desde tus archivos.';
      renderOverlay();
      return;
    }
    try {
      errorPaso = '';
      transcripcionEnVivo = '';
      grabSegundos = 0;
      audioChunks = [];
      mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimePref = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find((m) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      mediaRecorder = mimePref ? new MediaRecorder(mediaStream, { mimeType: mimePref }) : new MediaRecorder(mediaStream);

      mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunks.push(ev.data);
      };

      mediaRecorder.onstop = () => {
        const tipoReal = mediaRecorder?.mimeType || 'audio/webm';
        const ext = tipoReal.includes('ogg') ? 'ogg' : tipoReal.includes('mp4') ? 'm4a' : 'webm';
        const blob = new Blob(audioChunks, { type: tipoReal.split(';')[0] });
        const fileName = `nota_voz_${new Date().toISOString().slice(11, 19).replace(/:/g, '')}.${ext}`;
        const file = new File([blob], fileName, { type: blob.type });
        const id = 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
        const objectUrl = URL.createObjectURL(blob);
        const txt = transcripcionEnVivo.trim();
        archivosBinarios.set(id, { file, objectUrl, transcripcion: txt });
        const actuales = [...st.waArchivos, {
          id,
          nombre: fileName,
          tipo: 'audio',
          tamanoKb: Math.max(1, Math.round(blob.size / 1024)),
          transcripcion: txt
        }];
        guardar({ waArchivos: actuales });
        if (txt) {
          const prevTxt = String(st.waEncuesta.catalogoServicios || '').trim();
          const unido = prevTxt ? `${prevTxt}\n[Voz]: ${txt}` : txt;
          guardar({ waEncuesta: { ...st.waEncuesta, catalogoServicios: unido.slice(0, 3500) } });
        }
        onAviso(txt ? 'Audio guardado con transcripcion.' : 'Audio guardado. Puedes escucharlo o empacarlo en el ZIP.');
        renderOverlay();
      };

      mediaRecorder.start(250);
      grabandoVoz = true;
      grabTimer = setInterval(() => {
        grabSegundos++;
        const el = overlay.querySelector('[data-grab-timer]');
        if (el) el.textContent = `Grabando ${grabSegundos}s...`;
        if (grabSegundos >= 120) detenerGrabacionVoz();
      }, 1000);

      const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SR) {
        try {
          speechRec = new SR();
          speechRec.lang = 'es-CO';
          speechRec.continuous = true;
          speechRec.interimResults = true;
          let finalTxt = '';
          speechRec.onresult = (ev) => {
            let interim = '';
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const seg = ev.results[i][0]?.transcript || '';
              if (ev.results[i].isFinal) finalTxt += seg + ' ';
              else interim += seg;
            }
            transcripcionEnVivo = (finalTxt + interim).trim();
            const box = overlay.querySelector('[data-live-transcript]');
            if (box) box.textContent = transcripcionEnVivo || 'Escuchando tu voz...';
          };
          speechRec.onerror = () => {};
          speechRec.start();
        } catch {}
      }

      renderOverlay();
    } catch {
      detenerGrabacionVoz();
      errorPaso = 'Permite el acceso al microfono en el navegador para grabar y transcribir.';
      renderOverlay();
    }
  }

  function procesarEntradaJson(rawTexto) {
    let catalogoPrevio = [];
    try {
      const prevRaw = localStorage.getItem(CATALOGO_IMPORT_KEY);
      if (prevRaw) catalogoPrevio = JSON.parse(prevRaw);
    } catch {}
    const nonceEsperado = obtenerOCrearSessionNonce();
    const audit = validarYAuditarJsonAgente(rawTexto, {
      nonceEsperado,
      catalogoPrevio,
      whatsappRegistrado: st.proyectoWhatsapp
    });
    if(audit.ok && !audit.resumen?.nonceCoincide){
      audit.bloqueado=true;
      audit.errores=['El archivo no corresponde al paquete actual. Exporta el ZIP de nuevo y usa ese código de sesión.'];
    }
    cuarentenaJson = audit;
    mostrarPegarJson = false;
    errorPaso = '';
    renderOverlay();
  }

  function confirmarAplicacionCuarentena() {
    if (!cuarentenaJson || !cuarentenaJson.ok || cuarentenaJson.bloqueado) return;
    const d = cuarentenaJson.datosLimpios;
    try {
      localStorage.setItem(CATALOGO_IMPORT_KEY, JSON.stringify(d.catalogo || []));
    } catch {}

    const patch = {};
    if (d.negocio?.nombre) patch.proyectoNombre = d.negocio.nombre;
    if (d.negocio?.actividad) patch.proyectoCategoria = d.negocio.actividad;
    if (d.negocio?.direccion) patch.proyectoDireccion = d.negocio.direccion;

    const encNext = { ...st.waEncuesta };
    if (d.negocio?.catalogo_url) encNext.catalogoUrl = d.negocio.catalogo_url;
    if (Array.isArray(d.catalogo) && d.catalogo.length) {
      encNext.catalogoServicios = formatearCatalogoParaTexto(d.catalogo);
    }
    patch.waEncuesta = encNext;

    const respuestas = (Array.isArray(d.playbooks) && d.playbooks.length)
      ? d.playbooks
      : generarBancoRespuestasDesdeEncuesta({ ...st, ...patch });

    st = marcarMisionOnboarding(st, 'elegir_ruta');
    st = marcarMisionOnboarding(st, 'cuenta_perfil');
    st = marcarMisionOnboarding(st, 'entorno_listo');
    guardar({
      ...patch,
      waRespuestas: respuestas,
      waRevisionIdx: 0,
      waSimulacion: [
        {
          rol: 'agente',
          texto: `Hola, soy el gemelo digital de ${patch.proyectoNombre || st.proyectoNombre || 'tu negocio'}. Escribeme como un cliente real para probarme o pulsa /reiniciar.`
        }
      ]
    });
    persistirContextoNegocio();
    guardarRespuestasEnPerfilWhatsAppLocal(st);
    cuarentenaJson = null;
    onAviso('JSON validado e importado. Revisa y aprueba las respuestas antes de activar.');
    irAPaso('wa_revision');
  }

  let overlay = document.getElementById('katu-funnel-overlay');
  if (!overlay) {
    overlay = document.createElement('section');
    overlay.id = 'katu-funnel-overlay';
    overlay.className = 'kf-overlay';
    overlay.hidden = true;
    overlay.setAttribute('aria-label', 'Asistente de inicio GEOKATU');
    document.body.append(overlay);
  }

  const oldBar = document.getElementById('katu-mission-bar');
  if (oldBar) oldBar.remove();

  function obtenerSecuenciaPasos() {
    const auth = estaAutenticado();
    if (st.blueprintId === 'whatsapp') {
      return [
        'elegir',
        ...(auth ? [] : ['registro']),
        'wa_negocio',
        'wa_reglas',
        'wa_catalogo',
        'wa_revision',
        'wa_gemelo',
        'activar_plan',
        'celebracion',
      ];
    }
    return [
      'elegir',
      ...(auth ? [] : ['registro']),
      'wa_negocio',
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
      direccion: st.proyectoDireccion || ctxPrev.direccion,
      horario24h: Boolean(st.waEncuesta?.horario24h),
      horaInicio: st.waEncuesta?.horaAbre || ctxPrev.horaInicio,
      horaFin: st.waEncuesta?.horaCierra || ctxPrev.horaFin,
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
    const v = validarPasoOnboarding('wa_catalogo', st);
    if (!v.ok) {
      errorPaso = v.error;
      renderOverlay();
      return;
    }
    generadorCargando = true;
    errorPaso = '';
    renderOverlay();
    persistirContextoNegocio();

    const payloadCmv = construirPayloadEstructuradoCmv(st);
    let generadas = generarBancoRespuestasDesdeEncuesta(st);

    try {
      if (navigator.onLine) {
        const res = await fetch('/api/wa/playbook-generar', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ perfil_encuesta: payloadCmv }),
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
      // Fallback determinista limpio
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
          texto: `Hola, soy el gemelo digital de ${st.proyectoNombre || 'tu negocio'}. Escribeme como un cliente real para probarme o pulsa /reiniciar.`,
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
    if (st.paso === 'datos_proyecto') st.paso = 'wa_negocio';
    if (!seq.includes(st.paso)) st.paso = seq[0] || 'elegir';
    const idxPaso = Math.max(0, seq.indexOf(st.paso));
    const pctBarra = seq.length > 1 ? Math.round(((idxPaso + 1) / seq.length) * 100) : 100;

    const shell = document.createElement('div');
    shell.className = st.paso === 'elegir' ? 'kf-shell is-landing' : 'kf-shell';

    const top = document.createElement('header');
    top.className = 'kf-top';
    const brand = document.createElement('div');
    brand.className = 'kf-brand';
    brand.innerHTML = '<svg class="kf-brand-iso" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +'<defs><linearGradient id="gkSeedBolt_kf" x1="20" y1="10" x2="38" y2="44" gradientUnits="userSpaceOnUse">' +'<stop offset="0%" stop-color="#ff943d"/><stop offset="100%" stop-color="#ff7a1a"/></linearGradient></defs>' +'<path d="M24 4.2C14.8 10.6 10.4 18.6 10.4 26.2c0 6.8 3.6 12.2 9.4 15.6l4.6-15.4h-7.4L26.2 6.1A19 19 0 0 0 24 4.2Z" fill="#f5f7fb"/>' +'<path d="M28.2 7.5L23.6 21.6H31L21.8 42.1c.7.4 1.5.7 2.2 1 9.2-3.4 13.6-9.4 13.6-16.9 0-7.2-3.5-13.8-9.4-18.7Z" fill="url(#gkSeedBolt_kf)"/>' +'</svg><span><b class="geo">GEO</b><svg class="kf-brand-bolt" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.2 2 5 13.2h6.1L9.8 22 19 10.8h-6.1L13.2 2Z"/></svg><b>KATU</b></span>';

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
    // __KATU_PORTADA_V5__ · PORTADA COMERCIAL APROBADA v5 (100dvh, cero scroll)
    // ------------------------------------------------------------------
    if (st.paso === 'elegir') {
      const intro = document.createElement('div');
      intro.className = 'kf-v5-intro';
      intro.innerHTML =
        '<h1>Tu WhatsApp atiende 24/7</h1>' +
        '<p>Prueba el agente <span class="gk-hi">gratis</span> con tu catálogo antes de conectar tu número.</p>';
      stage.append(intro);

      const hero = document.createElement('section');
      hero.className = 'kf-v5-hero';
      hero.setAttribute('aria-label', 'Agente WhatsApp 24/7');

      const badges = document.createElement('div');
      badges.className = 'kf-v5-badges';
      badges.innerHTML =
        '<span class="gk-pill-live"><span class="gk-live-dot" aria-hidden="true"></span>Prueba sin pago</span>' +
        '<span class="gk-pill-price">Desde $' + planes.base.cop.toLocaleString('es-CO') + '/mes</span>';

      const head = document.createElement('div');
      head.className = 'kf-v5-head';
      head.innerHTML =
        '<svg class="kf-v5-wa-ico" viewBox="0 0 48 48" fill="none" aria-hidden="true">' +
          '<path d="M24 4C12.95 4 4 12.78 4 23.62c0 3.74 1.07 7.24 2.93 10.22L4.2 44l10.52-2.68A20.2 20.2 0 0 0 24 43.24c11.05 0 20-8.78 20-19.62S35.05 4 24 4Z" fill="#25D366"/>' +
          '<path d="M33.34 28.43c-.51-.26-3.01-1.48-3.48-1.65-.47-.17-.81-.26-1.15.26-.34.51-1.32 1.65-1.62 1.99-.3.34-.6.38-1.11.13-.51-.26-2.16-.79-4.12-2.52-1.52-1.35-2.55-3.02-2.85-3.53-.3-.51-.03-.79.23-1.04.23-.23.51-.6.77-.9.26-.3.34-.51.51-.85.17-.34.09-.64-.04-.9-.13-.26-1.15-2.76-1.58-3.78-.41-.99-.84-.86-1.15-.87h-.98c-.34 0-.9.13-1.37.64-.47.51-1.79 1.75-1.79 4.26s1.83 4.94 2.09 5.28c.26.34 3.61 5.5 8.74 7.71 1.22.53 2.17.84 2.92 1.08 1.23.39 2.34.33 3.22.2.98-.15 3.01-1.23 3.44-2.42.43-1.19.43-2.21.3-2.42-.13-.21-.47-.34-.98-.6Z" fill="#FFFFFF"/>' +
        '</svg>' +
        '<h2>De la consulta al pedido</h2>';

      const copy = document.createElement('p');
      copy.className = 'kf-v5-copy';
      copy.textContent = 'El agente responde con tus precios y recibe pedidos. Tú confirmas la venta en caja.';
      const chips = document.createElement('div');
      chips.className = 'kf-v5-chips';
      chips.innerHTML =
        '<span class="kf-v5-chip">Responde dudas</span>' +
        '<span class="kf-v5-chip">Agenda citas</span>' +
        '<span class="kf-v5-chip">Toma pedidos</span>';

      const btnCta = document.createElement('button');
      btnCta.type = 'button';
      btnCta.className = 'kf-v5-cta';
      btnCta.dataset.blueprint = 'whatsapp';
      btnCta.innerHTML =
        '<span>Crear mi agente</span>' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>';
      btnCta.addEventListener('click', () => {
        st = marcarMisionOnboarding({ ...st, blueprintId: 'whatsapp' }, 'elegir_ruta');
        const nextPaso = estaAutenticado() ? 'wa_negocio' : 'registro';
        previewBpId = '';
        guardar({ blueprintId: 'whatsapp', haUsadoAgente: '', usaAgenteHoy: '', omitido: false });
        irAPaso(nextPaso);
      });

      const muestra=nodo('button','Ver una conversación','gk-ver-demo');
      muestra.type='button';
      muestra.onclick=()=>{
        const d=panel('Prueba el mostrador');
        const respuesta=nodo('p','Ejemplo · Café Semilla, Pereira. Elige una pregunta.');
        respuesta.style.cssText='padding:15px;background:#203b35;border-radius:16px;color:white';
        d.append(respuesta);
        for(const [q,a] of [
          ['¿Están abiertos?','Hoy atendemos de 8 a. m. a 6 p. m. Tenemos café y pan recién horneado. ¿Qué te gustaría pedir?'],
          ['¿Hay croissants?','Se agotaron. Tenemos pan de queso, almojábanas y tostadas. ¿Cuál te gustaría?'],
          ['Dos cafés','2 cafés a $4.000 cada uno. Total $8.000. ¿Los recoges o te los enviamos?']
        ])d.append(boton(q,()=>{respuesta.textContent=a}));
        d.append(document.createElement('br'),boton('Probar con mi negocio',()=>{d.close();btnCta.click()}));
      };
      const comparar=nodo('button','Ver planes','gk-ver-demo');
      comparar.type='button';
      comparar.onclick=()=>{
        const d=panel('Planes mensuales');
        d.append(nodo('p','Valores en COP. Incluyen agente de WhatsApp, catálogo, POS e inventario. El mapa requiere verificación y tu permiso.'));
        for(const [id,plan] of Object.entries(planes)){
          const b=nodo('button','','gk-plan');
          b.type='button';b.setAttribute('aria-pressed',String(id===st.preferidoGK));
          b.append(nodo('strong',plan.nombre+' · $'+plan.cop.toLocaleString('es-CO')+'/mes'),
            nodo('small',({base:'Configúralo tú',crecimiento:'Con acompañamiento',escala:'Para catálogos amplios'})[id]+' · '+plan.productos+' productos'));
          b.onclick=()=>{guardar({preferidoGK:id});d.close();btnCta.click()};
          d.append(b);
        }
        d.append(nodo('p','Elige un plan para iniciar la prueba. Solo se activa tras verificar el pago.'));
      };
      const enlaces=nodo('div','','gk-enlaces');enlaces.append(muestra,comparar);
      hero.append(badges, head, copy, chips, btnCta, enlaces);
      stage.append(hero);

      const suite = document.createElement('div');
      suite.className = 'kf-v5-suite';
      const suiteLabel = document.createElement('div');
      suiteLabel.className = 'kf-v5-suite-label';
      suiteLabel.textContent = 'Herramientas incluidas según tu plan';

      const dock = document.createElement('div');
      dock.className = 'kf-v5-dock';
      const itemsDock = [
        {
          id: 'pos',
          bp: 'pos_catalogo',
          titulo: 'Caja POS',
          sub: 'Cobra offline',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"/><line x1="2" y1="10" x2="22" y2="10"/></svg>'
        },
        {
          id: 'wms',
          bp: 'pos_catalogo',
          titulo: 'Bodega',
          sub: 'Stock y precios',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/></svg>'
        },
        {
          id: 'tablas',
          bp: 'finanzas',
          titulo: 'Cierre diario',
          sub: 'Cuentas claras',
          svg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="13" y2="17"/></svg>'
        }
      ];

      for (const item of itemsDock) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kf-v5-dock-item';
        b.innerHTML =
          '<span class="kf-v5-dock-ico">' + item.svg + '</span>' +
          '<strong>' + item.titulo + '</strong>' +
          '<small>' + item.sub + '</small>';
        b.addEventListener('click', () => {
          if (estaAutenticado()) {
            guardar({ omitido: true, esperandoAuth: false });
            ocultarOverlay();
            onAbrirModulo(item.id);
          } else {
            previewBpId = item.bp;
            renderOverlay();
          }
        });
        dock.append(b);
      }

      suite.append(suiteLabel, dock);
      stage.append(suite);
    }

    // ------------------------------------------------------------------
    // REGISTRO (solo anonimos)
    // ------------------------------------------------------------------
    else if (st.paso === 'registro') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = `<span class="kf-pill">${bp.titulo}</span><h2>Prueba con tu negocio</h2><p>Usa Google para solicitar un plan o prueba en este teléfono sin cuenta. La simulación no envía mensajes a clientes.</p>`;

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
        irAPaso('wa_negocio');
      });

      actions.append(btnGoogle);
      card.append(actions);
      stage.append(card, crearBarraInferior({ mostrarAtras: true, textoSiguiente: 'Probar local', onSiguiente: () => btnLocal.click() }));
    }

    // ------------------------------------------------------------------
    // TARJETA 1 DE 3 · TU NEGOCIO Y UBICACION (0 botones de ciudades, 1 fila tipo atencion, GPS + direccion exacta)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_negocio') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';

      const pill = document.createElement('span');
      pill.className = 'kf-pill';
      pill.textContent = st.blueprintId === 'whatsapp' ? 'Tarjeta 1 de 3 · Tu Negocio' : `Paso 1 · ${bp.titulo}`;

      const h2 = document.createElement('h2');
      h2.textContent = st.blueprintId === 'whatsapp' ? 'Tu negocio y ubicacion' : 'Datos de tu proyecto';
      card.append(pill, h2);

      // Tipo de atencion en UNA sola fila (solo WhatsApp)
      if (st.blueprintId === 'whatsapp') {
        const seg2 = document.createElement('div');
        seg2.className = 'kf-seg-row';
        for (const [val, txt] of [['comercio_ventas', 'Vendo productos'], ['citas_soporte', 'Agendo citas']]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'kf-seg-btn';
          b.setAttribute('aria-pressed', String(st.waEncuesta.tipoAtencion === val));
          b.textContent = txt;
          b.addEventListener('click', () => {
            guardar({
              proyectoNombre: inNom.value.trim(),
              proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
              proyectoDireccion: inDir ? inDir.value.trim() : st.proyectoDireccion,
              waEncuesta: { ...st.waEncuesta, tipoAtencion: val },
            });
            renderOverlay();
          });
          seg2.append(b);
        }
        card.append(seg2);
      }

      // Nombre + WhatsApp en rejilla compacta
      const fNom = document.createElement('label');
      fNom.className = 'kf-field';
      const spNom = document.createElement('span');
      spNom.textContent = bp.labelProyecto;
      const inNom = document.createElement('input');
      inNom.type = 'text';
      inNom.value = st.proyectoNombre;
      inNom.placeholder = bp.placeholderProyecto;
      inNom.addEventListener('input', () => { st.proyectoNombre = inNom.value; });
      fNom.append(spNom, inNom);

      let inWa = null;
      let inDir = null;

      if (bp.id === 'whatsapp' || bp.id === 'pos_catalogo') {
        const fWa = document.createElement('label');
        fWa.className = 'kf-field';
        const spWa = document.createElement('span');
        spWa.textContent = 'WhatsApp del negocio (con indicativo)';
        inWa = document.createElement('input');
        inWa.type = 'tel';
        inWa.value = st.proyectoWhatsapp;
        inWa.placeholder = 'Ej. 573001234567';
        inWa.addEventListener('input', () => { st.proyectoWhatsapp = inWa.value; });
        fWa.append(spWa, inWa);

        const fDir = document.createElement('div');
        fDir.className = 'kf-field';
        const spDir = document.createElement('span');
        spDir.textContent = 'Direccion exacta del negocio';
        const dirRow = document.createElement('div');
        dirRow.className = 'kf-input-action';
        inDir = document.createElement('input');
        inDir.type = 'text';
        inDir.value = st.proyectoDireccion;
        inDir.placeholder = 'Ej. Cra 14 # 12-40, Pinares, Pereira';
        inDir.addEventListener('input', () => { st.proyectoDireccion = inDir.value; });

        const btnGps = document.createElement('button');
        btnGps.type = 'button';
        btnGps.className = 'btn sm ghost kf-gps-btn';
        btnGps.disabled = gpsCargando;
        btnGps.innerHTML = `${SVG_BP.pin}<span>${gpsCargando ? '...' : 'GPS'}</span>`;
        btnGps.addEventListener('click', () => {
          if (!navigator.geolocation) {
            errorPaso = 'GPS no disponible. Escribe la direccion exacta.';
            renderOverlay();
            return;
          }
          gpsCargando = true;
          renderOverlay();
          navigator.geolocation.getCurrentPosition(
            async (pos) => {
              const lat = pos.coords.latitude.toFixed(5);
              const lon = pos.coords.longitude.toFixed(5);
              const coord = `${lat}, ${lon}`;
              let dirLegible = '';
              if (navigator.onLine) {
                try {
                  const ctrl = new AbortController();
                  const tId = setTimeout(() => ctrl.abort(), 4500);
                  const resp = await fetch(
                    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lon}&accept-language=es`,
                    { signal: ctrl.signal, headers: { Accept: 'application/json' } }
                  );
                  clearTimeout(tId);
                  if (resp.ok) {
                    const data = await resp.json();
                    const a = data?.address || {};
                    const via = [a.road, a.house_number].filter(Boolean).join(' ');
                    const zona = a.neighbourhood || a.suburb || a.quarter || '';
                    const ciudad = a.city || a.town || a.village || a.municipality || '';
                    const depto = a.state || '';
                    dirLegible = [via, zona, ciudad, depto].filter(Boolean).join(', ')
                      || String(data?.display_name || '').split(',').slice(0, 3).join(',').trim();
                  }
                } catch {}
              }
              gpsCargando = false;
              const finalDir = dirLegible || `Ubicacion GPS: ${coord}`;
              guardar({
                proyectoNombre: inNom.value.trim(),
                proyectoWhatsapp: inWa.value,
                proyectoDireccion: finalDir,
              });
              onAviso(dirLegible ? 'Direccion fisica detectada por GPS.' : 'GPS capturado sin internet. Completa tu direccion exacta.');
              renderOverlay();
            },
            () => {
              gpsCargando = false;
              errorPaso = 'No se pudo leer el GPS. Escribe tu direccion exacta.';
              renderOverlay();
            },
            { timeout: 6000 },
          );
        });
        dirRow.append(inDir, btnGps);
        fDir.append(spDir, dirRow);
        card.append(fNom, fWa, fDir);
      } else {
        card.append(fNom);
      }

      // Actividad en chips centrados + campo libre solo si toca "Otra"
      const actLbl = document.createElement('span');
      actLbl.className = 'kf-label-center';
      actLbl.textContent = 'A que se dedica?';
      const catRow = document.createElement('div');
      catRow.className = 'kf-chips-center';
      const esPersonalizada =
        st.proyectoCategoriaOtra ||
        (st.proyectoCategoria && !bp.opcionesChip.includes(st.proyectoCategoria));

      for (const opt of bp.opcionesChip) {
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        const sel = opt === 'Otra' ? esPersonalizada : (!esPersonalizada && st.proyectoCategoria === opt);
        ch.setAttribute('aria-pressed', String(sel));
        ch.textContent = opt;
        ch.addEventListener('click', () => {
          guardar({
            proyectoNombre: inNom.value.trim(),
            proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
            proyectoDireccion: inDir ? inDir.value.trim() : st.proyectoDireccion,
            proyectoCategoriaOtra: opt === 'Otra',
            proyectoCategoria: opt === 'Otra' ? (esPersonalizada ? st.proyectoCategoria : '') : opt,
          });
          renderOverlay();
        });
        catRow.append(ch);
      }
      card.append(actLbl, catRow);

      let inOtra = null;
      if (esPersonalizada) {
        const fOtra = document.createElement('label');
        fOtra.className = 'kf-field';
        inOtra = document.createElement('input');
        inOtra.type = 'text';
        inOtra.value = st.proyectoCategoria;
        inOtra.placeholder = 'Escribe tu actividad (ej. Guarderia de mascotas, Centro geriatrico)';
        inOtra.addEventListener('input', () => { st.proyectoCategoria = inOtra.value; });
        fOtra.append(inOtra);
        card.append(fOtra);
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
          textoSiguiente: st.blueprintId === 'whatsapp' ? 'Horario y Pagos' : 'Siguiente',
          onSiguiente: () => {
            guardar({
              proyectoNombre: inNom.value.trim(),
              proyectoWhatsapp: inWa ? inWa.value : st.proyectoWhatsapp,
              proyectoDireccion: inDir ? inDir.value.trim() : st.proyectoDireccion,
              proyectoCategoria: inOtra ? inOtra.value.trim() : st.proyectoCategoria,
            });
            const v = validarPasoOnboarding('wa_negocio', st);
            if (!v.ok) {
              errorPaso = v.error;
              renderOverlay();
              return;
            }
            st = marcarMisionOnboarding(st, 'cuenta_perfil');
            persistirContextoNegocio();
            irAPaso(st.blueprintId === 'whatsapp' ? 'wa_reglas' : 'agente_pregunta');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // TARJETA 2 DE 3 · HORARIO, PAGOS Y MODALIDAD (100% TACTIL, CERO ESCRIBIR)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_reglas') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.innerHTML = '<span class="kf-pill">Tarjeta 2 de 3 · Operacion</span><h2>Horario, pagos y tono</h2>';

      // 1. Dias de la semana en 1 fila de 7 botones
      const dLbl = document.createElement('span');
      dLbl.className = 'kf-label-center';
      dLbl.textContent = 'Dias de atencion';
      const dRow = document.createElement('div');
      dRow.className = 'kf-days-row';
      for (const d of DIAS_SEMANA_WA) {
        const active = st.waEncuesta.dias.includes(d.id);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kf-day-btn';
        b.setAttribute('aria-pressed', String(active));
        b.setAttribute('aria-label', d.nombre);
        b.textContent = d.id;
        b.addEventListener('click', () => {
          const next = active
            ? st.waEncuesta.dias.filter((x) => x !== d.id)
            : [...st.waEncuesta.dias, d.id];
          guardar({ waEncuesta: { ...st.waEncuesta, dias: next } });
          renderOverlay();
        });
        dRow.append(b);
      }

      // 2. Selector visual de hora Abre / Cierra / 24h en 1 fila
      const hRow = document.createElement('div');
      hRow.className = 'kf-time-row';
      const crearStepperHora = (prop, defVal, etiqueta) => {
        const wrap = document.createElement('div');
        wrap.className = 'kf-time-stepper' + (st.waEncuesta.horario24h ? ' is-disabled' : '');
        wrap.setAttribute('aria-label', etiqueta);

        const bMenos = document.createElement('button');
        bMenos.type = 'button';
        bMenos.className = 'kf-time-btn';
        bMenos.textContent = '-';
        bMenos.disabled = st.waEncuesta.horario24h;
        bMenos.setAttribute('aria-label', 'Restar 30 minutos');

        const val = document.createElement('strong');
        val.className = 'kf-time-val';
        val.textContent = st.waEncuesta[prop] || defVal;

        const bMas = document.createElement('button');
        bMas.type = 'button';
        bMas.className = 'kf-time-btn';
        bMas.textContent = '+';
        bMas.disabled = st.waEncuesta.horario24h;
        bMas.setAttribute('aria-label', 'Sumar 30 minutos');

        bMenos.addEventListener('click', () => {
          const next = ajustarHoraMinutos(st.waEncuesta[prop] || defVal, -30);
          guardar({ waEncuesta: { ...st.waEncuesta, [prop]: next } });
          renderOverlay();
        });
        bMas.addEventListener('click', () => {
          const next = ajustarHoraMinutos(st.waEncuesta[prop] || defVal, 30);
          guardar({ waEncuesta: { ...st.waEncuesta, [prop]: next } });
          renderOverlay();
        });

        wrap.append(bMenos, val, bMas);
        return wrap;
      };

      const inAbre = crearStepperHora('horaAbre', '08:00', 'Hora de apertura');
      const inCierra = crearStepperHora('horaCierra', '18:00', 'Hora de cierre');

      const btn24 = document.createElement('button');
      btn24.type = 'button';
      btn24.className = 'kf-seg-btn';
      btn24.setAttribute('aria-pressed', String(st.waEncuesta.horario24h));
      btn24.textContent = '24h';
      btn24.addEventListener('click', () => {
        guardar({ waEncuesta: { ...st.waEncuesta, horario24h: !st.waEncuesta.horario24h } });
        renderOverlay();
      });
      hRow.append(inAbre, inCierra, btn24);

      // 3. Medios de pago multi-seleccion
      const pLbl = document.createElement('span');
      pLbl.className = 'kf-label-center';
      pLbl.textContent = 'Medios de pago que aceptas';
      const pRow = document.createElement('div');
      pRow.className = 'kf-chips-center';
      for (const mp of MEDIOS_PAGO_WA) {
        const active = st.waEncuesta.mediosPago.includes(mp);
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(active));
        ch.textContent = mp;
        ch.addEventListener('click', () => {
          const next = active
            ? st.waEncuesta.mediosPago.filter((x) => x !== mp)
            : [...st.waEncuesta.mediosPago, mp];
          guardar({ waEncuesta: { ...st.waEncuesta, mediosPago: next } });
          renderOverlay();
        });
        pRow.append(ch);
      }

      // 4. Modalidad / Entregas multi-seleccion
      const mLbl = document.createElement('span');
      mLbl.className = 'kf-label-center';
      mLbl.textContent = 'Como entregas o atiendes';
      const mRow = document.createElement('div');
      mRow.className = 'kf-chips-center';
      for (const mod of MODALIDADES_ATENCION_WA) {
        const active = st.waEncuesta.modalidades.includes(mod);
        const ch = document.createElement('button');
        ch.type = 'button';
        ch.className = 'chip sa-mini-chip';
        ch.setAttribute('aria-pressed', String(active));
        ch.textContent = mod;
        ch.addEventListener('click', () => {
          const next = active
            ? st.waEncuesta.modalidades.filter((x) => x !== mod)
            : [...st.waEncuesta.modalidades, mod];
          guardar({ waEncuesta: { ...st.waEncuesta, modalidades: next } });
          renderOverlay();
        });
        mRow.append(ch);
      }

      // 5. Tono de voz en 1 fila de 3 botones
      const tLbl = document.createElement('span');
      tLbl.className = 'kf-label-center';
      tLbl.textContent = 'Tono de tu agente';
      const tRow = document.createElement('div');
      tRow.className = 'kf-seg-row-3';
      for (const t of TONOS_VOZ_WA) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'kf-seg-btn';
        b.setAttribute('aria-pressed', String(st.waEncuesta.tonoVoz === t.id));
        b.textContent = t.titulo;
        b.addEventListener('click', () => {
          guardar({ waEncuesta: { ...st.waEncuesta, tonoVoz: t.id } });
          renderOverlay();
        });
        tRow.append(b);
      }

      card.append(dLbl, dRow, hRow, pLbl, pRow, mLbl, mRow, tLbl, tRow);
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
          textoSiguiente: 'Mi Catalogo',
          onSiguiente: () => irAPaso('wa_catalogo', { validarActual: true }),
        }),
      );
    }

    // ------------------------------------------------------------------
    // TARJETA 3 DE 3 · TU CATALOGO (3 pestanas en 1 fila: Subir archivo | Enlace web | Pegar lista)
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_catalogo') {
      const card = document.createElement('div');
      card.className = 'kf-step-card kf-cat-card';

      // Vista de Cuarentena de Seguridad (Capa 1 + Capa 2) al importar JSON
      if (cuarentenaJson) {
        const q = cuarentenaJson;
        const badgeCls = q.bloqueado ? 'kf-q-badge is-block' : (q.resumen?.alertasAltas ? 'kf-q-badge is-warn' : 'kf-q-badge is-ok');
        const badgeTxt = q.bloqueado
          ? 'Bloqueado por Aduana de Seguridad'
          : (q.resumen?.alertasAltas ? 'Cuarentena · Requiere tu confirmacion' : 'JSON verificado por Aduana');

        card.innerHTML =
          `<span class="${badgeCls}">${badgeTxt}</span>` +
          `<h2>${q.bloqueado ? 'Archivo rechazado' : 'Revision de seguridad antes de aplicar'}</h2>`;

        if (q.bloqueado) {
          const ul = document.createElement('ul');
          ul.className = 'kf-q-list';
          for (const err of (q.errores || [])) {
            const li = document.createElement('li');
            li.className = 'is-high';
            li.textContent = err;
            ul.append(li);
          }
          const btnBackQ = document.createElement('button');
          btnBackQ.type = 'button';
          btnBackQ.className = 'btn ghost full';
          btnBackQ.textContent = 'Descartar archivo y volver';
          btnBackQ.addEventListener('click', () => { cuarentenaJson = null; renderOverlay(); });
          card.append(ul, btnBackQ);
        } else {
          const meta = document.createElement('p');
          meta.className = 'kf-muted-hi';
          meta.textContent =
            `${q.resumen.totalProductos} producto(s) · ${q.resumen.totalPlaybooks} respuesta(s) · ` +
            (q.resumen.nonceCoincide ? 'Código de sesión coincidente.' : 'Origen externo: revisa alertas.');
          card.append(meta);

          const ul = document.createElement('ul');
          ul.className = 'kf-q-list';
          if (!q.alertas.length) {
            const li = document.createElement('li');
            li.className = 'is-ok';
            li.textContent = 'Sin precios en $0, sin enlaces sospechosos y sin cuentas de pago ajenas.';
            ul.append(li);
          } else {
            for (const al of q.alertas) {
              const li = document.createElement('li');
              li.className = al.severidad === 'alta' ? 'is-high' : 'is-med';
              const stg = document.createElement('strong');
              stg.textContent = al.titulo;
              const det = document.createElement('small');
              det.textContent = al.detalle;
              li.append(stg, det);
              ul.append(li);
            }
          }
          card.append(ul);

          const qActs = document.createElement('div');
          qActs.className = 'kf-q-actions';
          const btnCancel = document.createElement('button');
          btnCancel.type = 'button';
          btnCancel.className = 'btn ghost';
          btnCancel.textContent = 'Cancelar';
          btnCancel.addEventListener('click', () => { cuarentenaJson = null; renderOverlay(); });

          const btnConfirm = document.createElement('button');
          btnConfirm.type = 'button';
          btnConfirm.className = 'btn primary';
          btnConfirm.textContent = 'Confirmar e ir a Revision';
          btnConfirm.addEventListener('click', confirmarAplicacionCuarentena);
          qActs.append(btnCancel, btnConfirm);
          card.append(qActs);
        }

        stage.append(card, crearBarraInferior({ mostrarAtras: true, textoSiguiente: 'Cancelar', onSiguiente: () => { cuarentenaJson = null; renderOverlay(); } }));
      } else {
        card.innerHTML = '<span class="kf-pill">Tarjeta 3 de 3 · Tu Catalogo</span><h2>Entrega tus productos o servicios</h2><p>Acumula archivos, notas de voz, enlace o texto; luego descarga el paquete .zip para tu IA o procesa por API.</p>';

        const tab = st.waEncuesta.fuenteTab || 'archivo';
        const tabsRow = document.createElement('div');
        tabsRow.className = 'kf-seg-row-3';
        for (const [id, lbl] of [['archivo', 'Archivos y voz'], ['enlace', 'Enlace web'], ['pegar', 'Pegar lista']]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'kf-seg-btn';
          b.setAttribute('aria-pressed', String(tab === id));
          b.textContent = lbl;
          b.addEventListener('click', () => {
            guardar({ waEncuesta: { ...st.waEncuesta, fuenteTab: id } });
            renderOverlay();
          });
          tabsRow.append(b);
        }
        card.append(tabsRow);

        if (tab === 'archivo') {
          // Sin accept restrictivo para que Android abra Documentos / Descargas / Carpetas (ZIP, PDF, audios, fotos)
          const fileInp = document.createElement('input');
          fileInp.type = 'file';
          fileInp.multiple = true;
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
              const id = 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
              const objectUrl = r.tipo === 'audio' ? URL.createObjectURL(f) : '';
              archivosBinarios.set(id, { file: f, objectUrl, transcripcion: '' });
              actuales.push({
                id,
                nombre: r.nombre,
                tipo: r.tipo,
                tamanoKb: r.tamanoKb,
                transcripcion: ''
              });
            }
            guardar({ waArchivos: actuales });
            fileInp.value = '';
            renderOverlay();
          });

          const rowPick = document.createElement('div');
          rowPick.className = 'kf-pick-row';

          const btnUp = document.createElement('button');
          btnUp.type = 'button';
          btnUp.className = 'btn ghost kf-upload-btn';
          btnUp.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/></svg><span>Documentos / ZIP</span>';
          btnUp.addEventListener('click', () => fileInp.click());

          const btnMic = document.createElement('button');
          btnMic.type = 'button';
          btnMic.className = grabandoVoz ? 'btn primary kf-upload-btn' : 'btn ghost kf-upload-btn';
          btnMic.innerHTML = grabandoVoz
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/></svg><span data-grab-timer>Detener (' + grabSegundos + 's)</span>'
            : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="22"/></svg><span>Grabar voz</span>';
          btnMic.addEventListener('click', () => {
            if (grabandoVoz) detenerGrabacionVoz();
            else void iniciarGrabacionVoz();
          });

          rowPick.append(btnUp, btnMic);
          card.append(fileInp, rowPick);

          if (grabandoVoz) {
            const liveBox = document.createElement('div');
            liveBox.className = 'kf-live-transcript';
            liveBox.setAttribute('data-live-transcript', '1');
            liveBox.textContent = transcripcionEnVivo || 'Habla claro (productos, precios, reglas)...';
            card.append(liveBox);
          }

          const listBox = document.createElement('div');
          listBox.className = 'kf-file-list';
          if (!st.waArchivos.length) {
            const emp = document.createElement('small');
            emp.className = 'kf-muted-hi';
            emp.textContent = 'Sube PDFs, fotos, audios o archivos .zip desde Carpetas/Descargas, o graba tu voz con transcripcion.';
            listBox.append(emp);
          } else {
            for (const a of st.waArchivos) {
              const rec = archivosBinarios.get(a.id);
              const row = document.createElement('div');
              row.className = 'kf-file-item-wrap';

              const topR = document.createElement('div');
              topR.className = 'kf-file-item';
              const lbl = document.createElement('span');
              lbl.textContent = `[${a.tipo.toUpperCase()}] ${a.nombre} (${a.tamanoKb} KB)`;
              const rm = document.createElement('button');
              rm.type = 'button';
              rm.className = 'btn sm ghost';
              rm.textContent = 'Quitar';
              rm.addEventListener('click', () => {
                if (rec?.objectUrl) { try { URL.revokeObjectURL(rec.objectUrl); } catch {} }
                archivosBinarios.delete(a.id);
                guardar({ waArchivos: st.waArchivos.filter((x) => x.id !== a.id) });
                renderOverlay();
              });
              topR.append(lbl, rm);
              row.append(topR);

              if (a.tipo === 'audio' && rec?.objectUrl) {
                const audioEl = document.createElement('audio');
                audioEl.controls = true;
                audioEl.preload = 'metadata';
                audioEl.className = 'kf-audio-player';
                audioEl.src = rec.objectUrl;
                audioEl.addEventListener('loadedmetadata', () => {
                  if (audioEl.duration === Infinity || Number.isNaN(audioEl.duration)) {
                    audioEl.currentTime = 1e101;
                    const onFix = () => {
                      audioEl.removeEventListener('timeupdate', onFix);
                      audioEl.currentTime = 0;
                    };
                    audioEl.addEventListener('timeupdate', onFix);
                  }
                });
                row.append(audioEl);
              }
              const trTxt = rec?.transcripcion || a.transcripcion || '';
              if (trTxt) {
                const trEl = document.createElement('small');
                trEl.className = 'kf-audio-transcript';
                trEl.textContent = `Transcripcion: ${trTxt}`;
                row.append(trEl);
              }
              listBox.append(row);
            }
          }
          card.append(listBox);
        } else if (tab === 'enlace') {
          const fUrl = document.createElement('label');
          fUrl.className = 'kf-field';
          const spU = document.createElement('span');
          spU.textContent = 'Enlace de tu catalogo web (limpiamos rastreadores automaticamente)';
          const inUrl = document.createElement('input');
          inUrl.type = 'url';
          inUrl.value = st.waEncuesta.catalogoUrl;
          inUrl.placeholder = 'https://minegocio.com/catalogo';
          inUrl.addEventListener('input', () => {
            st.waEncuesta.catalogoUrl = inUrl.value.trim();
          });
          inUrl.addEventListener('change', () => {
            const clean = limpiarUrlComercial(inUrl.value.trim()) || inUrl.value.trim();
            inUrl.value = clean;
            guardar({ waEncuesta: { ...st.waEncuesta, catalogoUrl: clean } });
          });
          fUrl.append(spU, inUrl);
          card.append(fUrl);
        } else {
          const fTxt = document.createElement('label');
          fTxt.className = 'kf-field';
          const spT = document.createElement('span');
          spT.textContent = 'Copia y pega tu lista de productos o servicios';
          const ta = document.createElement('textarea');
          ta.rows = 4;
          ta.value = st.waEncuesta.catalogoServicios;
          ta.placeholder = 'Ej. Corte clasico $25.000, Barba $15.000, Combo completo $35.000...';
          ta.addEventListener('input', () => {
            st.waEncuesta.catalogoServicios = ta.value;
          });
          ta.addEventListener('change', () => {
            guardar({ waEncuesta: { ...st.waEncuesta, catalogoServicios: ta.value.trim() } });
          });
          fTxt.append(spT, ta);

          const btnPaste = document.createElement('button');
          btnPaste.type = 'button';
          btnPaste.className = 'btn sm ghost full';
          btnPaste.textContent = 'Pegar desde el portapapeles';
          btnPaste.addEventListener('click', async () => {
            try {
              const clip = await navigator.clipboard.readText();
              if (clip) {
                guardar({ waEncuesta: { ...st.waEncuesta, catalogoServicios: clip.trim().slice(0, 3500) } });
                renderOverlay();
              }
            } catch {
              onAviso('Manten presionado dentro del cuadro y toca Pegar.');
            }
          });
          card.append(fTxt, btnPaste);
        }

        // Puente ZIP -> Chat IA -> JSON protegido (siempre visible en Tarjeta 3)
        const bridge = document.createElement('div');
        bridge.className = 'kf-ia-bridge';

        const nArch = st.waArchivos.length;
        const nUrl = st.waEncuesta.catalogoUrl ? 1 : 0;
        const nTxt = (st.waEncuesta.catalogoServicios || '').trim().length > 0 ? 1 : 0;
        const bHead = document.createElement('div');
        bHead.className = 'kf-ia-bridge-head';
        bHead.innerHTML =
          `<strong>Puente IA gratuito (.zip → .json)</strong>` +
          `<small>${nArch} archivo(s) · ${nUrl ? '1 enlace' : '0 enlaces'} · ${nTxt ? 'texto listo' : 'sin texto'}</small>`;

        const bBtns = document.createElement('div');
        bBtns.className = 'kf-pick-row';

        const btnZip = document.createElement('button');
        btnZip.type = 'button';
        btnZip.className = 'btn sm ghost';
        btnZip.disabled = zipCargando;
        btnZip.textContent = zipCargando ? 'Empaquetando...' : 'Descargar .zip para IA';
        btnZip.addEventListener('click', async () => {
          if (grabandoVoz) detenerGrabacionVoz();
          const v = validarPasoOnboarding('wa_catalogo', st);
          if (!v.ok) {
            errorPaso = v.error;
            renderOverlay();
            return;
          }
          zipCargando = true;
          errorPaso = '';
          renderOverlay();
          try {
            const nonce = obtenerOCrearSessionNonce();
            const payloadCmv = construirPayloadEstructuradoCmv(st);
            const urlLimpia = limpiarUrlComercial(st.waEncuesta.catalogoUrl || '');
            const pack = await construirPaqueteEntrenamientoZip({
              payloadCmv,
              urlLimpia,
              listaTexto: st.waEncuesta.catalogoServicios || '',
              archivosMeta: st.waArchivos,
              archivosBinarios,
              sessionNonce: nonce
            });
            const a = document.createElement('a');
            const urlObj = URL.createObjectURL(pack.blob);
            a.href = urlObj;
            a.download = pack.filename;
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => { try { URL.revokeObjectURL(urlObj); } catch {} }, 4000);
            zipDescargadoInfo = {
              filename: pack.filename,
              tamanoKb: pack.tamanoKb,
              prompt: construirPromptIaParaZip(pack.filename)
            };
            try { sessionStorage.setItem('geokatu_last_zip_info', JSON.stringify(zipDescargadoInfo)); } catch {}
            const copiado = await copiarTextoSeguro(zipDescargadoInfo.prompt);
            onAviso(copiado
              ? `ZIP ${pack.filename} descargado e instruccion copiada. Pegala en Gemini o ChatGPT junto al ZIP.`
              : `ZIP ${pack.filename} descargado. Toca "Copiar instruccion para la IA" antes de enviarlo.`);
          } catch {
            errorPaso = 'No se pudo generar el archivo .zip. Revisa tus adjuntos e intenta de nuevo.';
          } finally {
            zipCargando = false;
            renderOverlay();
          }
        });

        const jsonInp = document.createElement('input');
        jsonInp.type = 'file';
        jsonInp.hidden = true;
        jsonInp.addEventListener('change', async () => {
          const f = jsonInp.files?.[0];
          jsonInp.value = '';
          if (!f) return;
          if (!/.json$|.txt$/i.test(f.name) && f.type && !/json|text/i.test(f.type)) {
            errorPaso = 'Selecciona el archivo .json entregado por la IA.';
            renderOverlay();
            return;
          }
          try {
            const txt = await f.text();
            procesarEntradaJson(txt);
          } catch {
            errorPaso = 'No se pudo leer el archivo JSON.';
            renderOverlay();
          }
        });

        const btnJson = document.createElement('button');
        btnJson.type = 'button';
        btnJson.className = 'btn sm primary';
        btnJson.textContent = 'Importar .json de IA';
        btnJson.addEventListener('click', () => jsonInp.click());

        bBtns.append(btnZip, btnJson);
        bridge.append(bHead, jsonInp, bBtns);

        if (zipDescargadoInfo) {
          const ctaBox = document.createElement('div');
          ctaBox.className = 'kf-zip-cta';
          ctaBox.innerHTML =
            '<strong>Siguiente paso obligatorio (no envies el ZIP sin texto):</strong>' +
            '<ol>' +
              '<li>Abre Gemini o ChatGPT y adjunta <b>' + zipDescargadoInfo.filename + '</b>.</li>' +
              '<li>Pega la instruccion (boton abajo) y responde si la IA te pide aclarar direccion o precios.</li>' +
              '<li>Vuelve aqui y toca <b>Importar .json de IA</b>.</li>' +
            '</ol>';
          const btnCopyPrompt = document.createElement('button');
          btnCopyPrompt.type = 'button';
          btnCopyPrompt.className = 'btn sm primary full';
          btnCopyPrompt.textContent = 'Copiar instruccion para la IA';
          btnCopyPrompt.addEventListener('click', async () => {
            const ok = await copiarTextoSeguro(zipDescargadoInfo.prompt);
            onAviso(ok ? 'Instruccion copiada. Pegala en el chat junto al archivo .zip.' : 'No se pudo copiar automaticamente.');
          });
          ctaBox.append(btnCopyPrompt);
          bridge.append(ctaBox);
        }

        const btnPasteJsonToggle = document.createElement('button');
        btnPasteJsonToggle.type = 'button';
        btnPasteJsonToggle.className = 'kf-link-inline';
        btnPasteJsonToggle.textContent = mostrarPegarJson ? 'Ocultar cuadro de pegado JSON' : 'La IA te dio texto JSON? Pegalo aqui';
        btnPasteJsonToggle.addEventListener('click', () => {
          mostrarPegarJson = !mostrarPegarJson;
          renderOverlay();
        });
        bridge.append(btnPasteJsonToggle);

        if (mostrarPegarJson) {
          const pjWrap = document.createElement('div');
          pjWrap.className = 'kf-stack';
          const pjTa = document.createElement('textarea');
          pjTa.rows = 3;
          pjTa.placeholder = 'Pega aqui el bloque JSON generado por Gemini o ChatGPT...';
          pjTa.value = jsonPegadoTexto;
          pjTa.addEventListener('input', () => { jsonPegadoTexto = pjTa.value; });
          const pjBtn = document.createElement('button');
          pjBtn.type = 'button';
          pjBtn.className = 'btn sm primary full';
          pjBtn.textContent = 'Auditar y validar JSON pegado';
          pjBtn.addEventListener('click', () => procesarEntradaJson(jsonPegadoTexto));
          pjWrap.append(pjTa, pjBtn);
          bridge.append(pjWrap);
        }

        card.append(bridge);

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
            textoSiguiente: generadorCargando ? 'Generando...' : 'Procesar con API',
            deshabilitarSig: generadorCargando,
            onSiguiente: () => {
              if (grabandoVoz) detenerGrabacionVoz();
              void fabricarRespuestasConApiYLocal();
            }
          })
        );
      }
    }

    // ------------------------------------------------------------------
    // REVISION EN CONTEXTO TIPO TINDER (100% obligatoria)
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
          btnSaveEdit.textContent = 'Guardar y aprobar';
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
          textoSiguiente: progRev.completa ? 'Probar Gemelo' : `Faltan ${progRev.pendientes}`,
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
    // GEMELO DIGITAL CON /reiniciar
    // ------------------------------------------------------------------
    else if (st.paso === 'wa_gemelo') {
      const card = document.createElement('div');
      card.className = 'kf-step-card kf-twin-card';

      const head = document.createElement('div');
      head.className = 'row-between';
      const titleWrap = document.createElement('div');
      titleWrap.innerHTML = `<span class="kf-pill ok">Gemelo · ${st.proyectoNombre}</span>`;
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
        : [{ rol: 'agente', texto: `Hola, soy el asistente de ${st.proyectoNombre}. Preguntame precios, horario o haz un pedido.` }];
      for (const m of msgs) {
        const b = document.createElement('div');
        b.className = m.rol === 'cliente' ? 'kf-msg-cli' : 'kf-msg-bot';
        b.textContent = m.texto;
        feed.append(b);
      }

      const quickRow = document.createElement('div');
      quickRow.className = 'kf-chips-center';
      for (const sug of ['Precios?', 'Horario?', 'Pagos?', 'Quiero pedir']) {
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
      inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') enviar(); });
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
          textoSiguiente: 'Elegir mi plan',
          onSiguiente: () => {
            st = marcarMisionOnboarding(st, 'prueba_producto');
            irAPaso('activar_plan');
          },
        }),
      );
    }

    // ------------------------------------------------------------------
    // OTRAS RUTAS: MICRO-TARJETAS DE AGENTE IA PROPIO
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
        h2.textContent = 'Has usado alguna vez un agente de IA (Gemini, ChatGPT)?';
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
        p.textContent = 'Copia la instruccion, elige tu agente y pegala en su chat.';

        const agRow = document.createElement('div');
        agRow.className = 'kf-chips-center';
        for (const ag of AGENTES_EXTERNOS) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'chip sa-mini-chip';
          b.setAttribute('aria-pressed', String(st.agenteExternoId === ag.id));
          b.textContent = ag.nombre;
          b.addEventListener('click', () => { guardar({ agenteExternoId: ag.id }); renderOverlay(); });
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
          onAviso(ok ? 'Instruccion copiada.' : 'No se pudo copiar.');
        });

        const linkAg = document.createElement('a');
        linkAg.className = 'btn primary sa-link-btn';
        linkAg.href = agenteSel.url;
        linkAg.target = '_blank';
        linkAg.rel = 'noopener';
        linkAg.textContent = `Ir a ${agenteSel.nombre} >`;
        linkAg.addEventListener('click', () => { void copiarTextoSeguro(promptTxt); });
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
          onSiguiente: () => { persistirContextoNegocio(); irAPaso('activar_plan'); },
        }),
      );
    }

    // ------------------------------------------------------------------
    // PAGO Y CONEXION META
    // ------------------------------------------------------------------
    else if (st.paso === 'activar_plan') {
      const card = document.createElement('div');
      card.className = 'kf-step-card';
      card.classList.add('gk-planes');
      card.append(nodo('h2','Elige tu plan'),nodo('p','Mensualidad en pesos colombianos. La solicitud no genera un cobro.'));
      let elegido=Object.hasOwn(planes,st.preferidoGK)?st.preferidoGK:'base';
      const opciones=[];
      const detalles=['Configúralo tú','Con acompañamiento','Para catálogos amplios'];
      for(const [id,plan] of Object.entries(planes)){
        const b=nodo('button','','gk-plan');
        b.type='button';
        b.append(nodo('strong',plan.nombre+' · $'+plan.cop.toLocaleString('es-CO')+'/mes'),nodo('small',detalles[opciones.length]+' · '+plan.productos+' productos'));
        b.setAttribute('aria-pressed',String(id===elegido));
        b.onclick=()=>{elegido=id;guardar({preferidoGK:id});aviso.textContent='';opciones.forEach(o=>o.setAttribute('aria-pressed',String(o===b)))};
        opciones.push(b);card.append(b);
      }
      const geo=nodo('input','');geo.type='checkbox';
      const label=nodo('label',' Publicar mi negocio verificado en el mapa');label.prepend(geo);
      const aviso=nodo('p','');aviso.setAttribute('role','status');
      async function consultar(solicitar){
        if(!estaAutenticado()){onDispararGoogleAuth();aviso.textContent='Inicia sesión y vuelve a intentarlo.';return}
        const cuenta=obtenerUid(),seleccion=elegido;
        aviso.textContent='Consultando el estado de tu plan…';
        try{
          const r=await api({accion:solicitar?'solicitar':'canal',plan:seleccion,publicar:geo.checked},cuenta);
          if(cuenta!==obtenerUid()||seleccion!==elegido||!card.isConnected)return;
          if(r.activa&&r.plan===seleccion){completarPagoYCelebrar();return}
          aviso.textContent=(r.activa?'Sigue vigente '+planes[r.plan].nombre+'. ':'')+
            (r.solicitado===seleccion?'Solicitud recibida. Falta verificar el pago de '+planes[seleccion].nombre+'.':'Aún no hay una solicitud para este plan.');
        }catch{aviso.textContent='No se pudo confirmar el estado. Revisa la conexión y pulsa Verificar activación.'}
      }
      card.append(label,aviso,boton('Solicitar plan',()=>consultar(true)),boton('Verificar activación',()=>consultar(false)));
      stage.append(card,crearBarraInferior({mostrarAtras:true,textoSiguiente:'Guardar y salir',onSiguiente:()=>{persistirContextoNegocio();ocultarOverlay()}}));
    }

    // ------------------------------------------------------------------
    // CELEBRACION 100%
    // ------------------------------------------------------------------
    else if (st.paso === 'celebracion') {
      const card = document.createElement('div');
      card.className = 'kf-step-card is-celebration';
      card.append(nodo('h2','Tu espacio GEOKATU'),nodo('p','Revisa la conexión de tu número y aprueba las respuestas antes de encender el agente.'));
      const lista=nodo('div','','gk-pasos');lista.setAttribute('role','status');
      async function revisar(){
        lista.textContent='Verificando tu comercio…';
        try{
          const id=obtenerUid(),r=await api({accion:'canal'},id);
          if(id!==obtenerUid()||!card.isConnected)return;
          lista.replaceChildren();
          for(const [ok,nombre] of [[r.activa,'Pago verificado'],[r.vinculado,'Línea verificada en Meta'],[r.revision,'Respuestas revisadas'],[r.disponible,'Canal habilitado'],[r.catalogo,'Pedidos de catálogo'],[r.publico,'Visible en el mapa']]){
            const fila=nodo('p',nombre);fila.append(nodo('strong',ok?'Listo':nombre==='Visible en el mapa'&&!r.consentimiento?'Opcional':'Pendiente',ok?'listo':''));
            lista.append(fila);
          }
        }catch{lista.textContent='No se pudo verificar el estado. Revisa tu conexión.'}
      }
      card.append(lista,boton('Actualizar estado',revisar));void revisar();
      const wa=nodo('a','Configurar WhatsApp','btn primary full');wa.href='/geokatu-whatsapp-cmv';card.append(wa);
      const btnGoHub = document.createElement('button');
      btnGoHub.type = 'button';
      btnGoHub.className = 'btn primary full kf-big-btn';
      btnGoHub.textContent = 'Abrir mis herramientas';
      btnGoHub.addEventListener('click', () => {
        ocultarOverlay();
        onAbrirModulo('herramientas');
      });
      card.append(btnGoHub);
      stage.append(card);
    }

    shell.append(stage);

    // Modal CENTRADO al tocar una de las 6 opciones
    if (st.paso === 'elegir' && previewBpId) {
      const pBp = obtenerBlueprint(previewBpId);
      const modalBg = document.createElement('div');
      modalBg.className = 'kf-center-bg';
      modalBg.addEventListener('click', (ev) => {
        if (ev.target === modalBg) { previewBpId = ''; renderOverlay(); }
      });

      const modal = document.createElement('div');
      modal.className = 'kf-center-modal';
      modal.setAttribute('role', 'dialog');
      modal.setAttribute('aria-modal', 'true');
      modal.innerHTML = `<div class="row-between"><strong>${pBp.titulo}</strong><span class="kf-bp-badge">${pBp.badge}</span></div><p class="kf-sheet-desc">${pBp.promesa}</p>`;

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
      btnOther.addEventListener('click', () => { previewBpId = ''; renderOverlay(); });

      const btnCont = document.createElement('button');
      btnCont.type = 'button';
      btnCont.className = 'btn primary';
      btnCont.textContent = 'Continuar';
      btnCont.addEventListener('click', () => {
        st = marcarMisionOnboarding({ ...st, blueprintId: pBp.id }, 'elegir_ruta');
        const nextPaso = estaAutenticado() ? 'wa_negocio' : 'registro';
        previewBpId = '';
        guardar({ blueprintId: pBp.id, haUsadoAgente: '', usaAgenteHoy: '', omitido: false });
        irAPaso(nextPaso);
      });
      sBtns.append(btnOther, btnCont);
      modal.append(ul, price, sBtns);
      modalBg.append(modal);
      shell.append(modalBg);
    }

    shell.addEventListener('touchstart', (ev) => { touchStartX = ev.changedTouches?.[0]?.clientX || 0; }, { passive: true });
    shell.addEventListener(
      'touchend',
      (ev) => {
        const dx = (ev.changedTouches?.[0]?.clientX || 0) - touchStartX;
        if (dx > 72 && st.paso !== 'elegir' && st.paso !== 'celebracion') pasoAnterior();
        else if (dx < -72 && st.paso !== 'elegir' && st.paso !== 'celebracion') pasoSiguienteSiYaAbierto();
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
        guardar({ esperandoAuth: false, paso: 'wa_negocio' });
        mostrarOverlay();
        return 'retomar_auth';
      }
      if (authOk && !tieneProyectos() && !st.completado && !st.omitido) {
        guardar({ paso: st.blueprintId ? 'wa_negocio' : 'elegir', omitido: false });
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
        st = guardar({ ...stAnon, esperandoAuth: false, omitido: false, paso: 'wa_negocio' });
        guardarEstadoOnboarding({ ...stAnon, esperandoAuth: false }, globalThis.localStorage, '');
        mostrarOverlay();
        return;
      }
      if (st.esperandoAuth && !st.completado) {
        guardar({ esperandoAuth: false, paso: 'wa_negocio' });
        mostrarOverlay();
        return;
      }
      if (sinProyectos && !st.completado && !st.omitido) {
        guardar({ paso: st.blueprintId ? 'wa_negocio' : 'elegir', omitido: false });
        mostrarOverlay();
      } else {
        ocultarOverlay();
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
    ocultar() { ocultarOverlay(); },
    obtenerEstado: () => cargarEstadoOnboarding(globalThis.localStorage, obtenerUid()),
  };
}

export function renderVistaHubKatu(container, {
  catalogoModulos = [],
  modulosActivos = [],
  uid = '',
  onAbrirModulo = () => {},
  onAbrirFlujoGuiado = () => {},
  onAbrirPago = () => {},
  onAbrirPromptAgente = () => {},
} = {}) {
  if (!container) return;
  container.replaceChildren();

  const st = cargarEstadoOnboarding(globalThis.localStorage, uid);
  const bp = obtenerBlueprint(st.blueprintId || 'whatsapp');
  const ctx = cargarContextoNegocioLocal();
  const inv = cargarInventarioWmsLocal();
  const prog = calcularProgresoOnboarding(st);
  const guia = generarGuiaKatuDeterminista({ onboarding: st, contextoNegocio: ctx, totalSkusWms: inv.length });

  const head = document.createElement('div');
  head.className = 'sa-stage-bar';
  const tg = document.createElement('div');
  tg.className = 'sa-stage-title';
  tg.innerHTML = `<strong>Inicio · ${ctx.nombre || st.proyectoNombre || bp.titulo}</strong><small>${bp.titulo} · Progreso ${prog.porcentaje}%</small>`;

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
  secTools.innerHTML = '<h3 class="sa-wa-title">Tus herramientas activas</h3>';

  const grid = document.createElement('div');
  grid.className = 'kf-hub-grid';
  for (const mId of modulosActivos) {
    if (mId === 'hub') continue;
    const mod = catalogoModulos.find((m) => m.id === mId);
    if (!mod) continue;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'kf-hub-tile';
    tile.innerHTML = `<strong>${mod.titulo}</strong><small>${mod.subtitulo}</small>`;
    tile.addEventListener('click', () => onAbrirModulo(mod.id));
    grid.append(tile);
  }
  secTools.append(grid);
  body.append(secTools);
  container.append(body);
}
