/**
 * =============================================================================
 * PIRO STUDIO · AUDITOR DE RITMO, VARIEDAD, ELEVENLABS Y PUENTE EDT v1.5.1
 * =============================================================================
 * Modulo independiente de laboratorio y pre-exportacion para PIRO Editor
 * (NO modifica piro-compositor.js, piro-editor.html, piro-edt.html ni 23a80a99).
 *
 * Objetivo:
 *   Garantizar que cada pieza audiovisual creada en PIRO Studio supere con
 *   margen los filtros automaticos y revisiones humanas de YouTube contra
 *   "contenido repetitivo, inauténtico o producido en masa con plantilla",
 *   y engranarse directamente con el tablero de tickets (`piro-edt.html`)
 *   como un pulpo que genera ordenes autocontenidas sin perdida de contexto.
 *
 * Dimensiones auditadas (0-100):
 *   1. Ritmo Visual y Camara:
 *      - Duracion maxima de plano estatico sin cambio visual (encuadre, pose,
 *        expresion, prop, fondo o insercion grafica).
 *      - Diversidad de encuadres (prohibe monopolio > 72% de un solo plano).
 *      - Deteccion de bucles de animacion identicos consecutivos.
 *   2. Variedad Escenica y Actuacion:
 *      - Densidad de cambios reales de pose compuesta, expresion y utileria.
 *      - Presencia de inserciones graficas / cutaways / transiciones de plano.
 *   3. Autenticidad Vocal y Diseno Sonoro:
 *      - Rechaza TTS plano monocorde; premia voz humana o speech-to-speech
 *        actuado con pausas dramaticas y variacion prosodica.
 *      - Verifica capas de Foley/SFX sincronizadas y dinamica musical (cortes
 *        secos antes de remates, ducking; rechaza pista plana sin cortes).
 *   4. Originalidad Editorial y Huella Inter-Episodios:
 *      - Verifica estructura propia (gancho inicial, desarrollo, remate).
 *      - Calcula `huellaEpisodio` y la compara contra `historialEpisodiosPrevios`
 *        para bloquear clones de plantilla entre capitulos.
 *   5. Puente Directo a PIRO EDT (`generarTicketsEdtDesdeAuditoriaPiro`):
 *      - Traduce cada hallazgo en tickets autocontenidos con rango de cuadros,
 *        modulo destino, accion exacta y bloque listo para `+ EDT`.
 *
 * 100% JavaScript puro sin dependencias externas (Offline-First).
 * =============================================================================
 */

export const PIRO_AUDITOR_RITMO_VERSION = 'auditor-ritmo-variedad-v1.5.1';

export const REGLAS_RITMO_VARIEDAD_DEF = {
  corto_9_16: {
    perfil: 'corto_9_16',
    maxTramoEstaticoSeg: 5.0,
    maxMonopolioEncuadrePct: 72.0,
    minEncuadresDistintos: 2,
    minCambiosActuacionPorMin: 8.0,
    minEventosSfxPorMin: 4.0,
    maxSimilitudEpisodioPrevio: 0.72,
    puntajeMinimoAprobacion: 78
  },
  episodio_16_9: {
    perfil: 'episodio_16_9',
    maxTramoEstaticoSeg: 7.5,
    maxMonopolioEncuadrePct: 68.0,
    minEncuadresDistintos: 3,
    minCambiosActuacionPorMin: 6.0,
    minEventosSfxPorMin: 3.5,
    maxSimilitudEpisodioPrevio: 0.75,
    puntajeMinimoAprobacion: 78
  }
};

function clamp_(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function esNumeroEstricto_(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return false;
  if (typeof val === 'string' && val.trim() === '') return false;
  const n = Number(val);
  return Number.isFinite(n);
}

function hashFnv1a_(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return ('00000000' + (h >>> 0).toString(16)).slice(-8);
}

function tokenizarTexto_(txt) {
  return String(txt || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter(function(w) { return w.length >= 3; });
}

function jaccardSets_(arrA, arrB) {
  const a = new Set(arrA || []);
  const b = new Set(arrB || []);
  if (!a.size && !b.size) return 0;
  let inter = 0;
  a.forEach(function(v) { if (b.has(v)) inter++; });
  const union = a.size + b.size - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Similitud sensible al ORDEN de secuencia de planos (combina coincidencia
 * posicional y transiciones/bigramas consecutivos para que permutar planos
 * despues de una intro compartida NO de un falso 100%).
 */
function similitudSecuenciaOrdenada_(seqA, seqB) {
  const a = Array.isArray(seqA) ? seqA : [];
  const b = Array.isArray(seqB) ? seqB : [];
  if (!a.length && !b.length) return 0;
  if (!a.length || !b.length) return 0;
  const maxLen = Math.max(a.length, b.length);
  const minLen = Math.min(a.length, b.length);
  let posHits = 0;
  for (let i = 0; i < minLen; i++) {
    if (a[i] === b[i]) posHits++;
  }
  const simPos = posHits / maxLen;
  if (a.length < 2 || b.length < 2) return simPos;
  const bigA = [], bigB = [];
  for (let i = 0; i + 1 < a.length; i++) bigA.push(a[i] + '>>' + a[i + 1]);
  for (let i = 0; i + 1 < b.length; i++) bigB.push(b[i] + '>>' + b[i + 1]);
  const simBig = jaccardSets_(bigA, bigB);
  return simPos * 0.55 + simBig * 0.45;
}

/**
 * Normaliza la linea de tiempo de PIRO Editor (acepta escaleta de planos,
 * pistas separadas de camara/actuacion/audio/graficos o JSON de proyecto).
 */
export function normalizarLineaTiempoEditorPiro(raw) {
  const src = raw || {};
  const fps = Math.max(1, Number(src.fps) || 24);
  const formato = String(src.formato || src.aspecto || '16:9');
  const es169Explicito = formato.indexOf('16:9') >= 0 || formato.indexOf('16_9') >= 0;
  const es916Explicito = formato.indexOf('9:16') >= 0 || formato.indexOf('9_16') >= 0;
  const perfilAuto = es916Explicito
    ? 'corto_9_16'
    : (es169Explicito ? 'episodio_16_9' : (Number(src.duracionTotalSeg) <= 62 ? 'corto_9_16' : 'episodio_16_9'));
  const perfil = REGLAS_RITMO_VARIEDAD_DEF[src.perfilFormato]
    ? src.perfilFormato
    : perfilAuto;

  // Normalizar bloques visuales (planos / clips de escena)
  const rawPlanos = Array.isArray(src.planos)
    ? src.planos
    : (Array.isArray(src.escaleta) ? src.escaleta : []);

  let tCursor = 0;
  const planos = [];
  for (let i = 0; i < rawPlanos.length; i++) {
    const p = rawPlanos[i] || {};
    const t0 = Number.isFinite(Number(p.t0))
      ? Number(p.t0)
      : (Number.isFinite(Number(p.cuadro_inicio)) ? Number(p.cuadro_inicio) / fps : tCursor);
    let dur = Number(p.duracionSeg || p.duracion_seg);
    if (!Number.isFinite(dur) || dur <= 0) {
      if (Number.isFinite(Number(p.t1))) dur = Math.max(0.04, Number(p.t1) - t0);
      else if (Number.isFinite(Number(p.cuadro_fin)) && Number.isFinite(Number(p.cuadro_inicio))) {
        dur = Math.max(1, Number(p.cuadro_fin) - Number(p.cuadro_inicio) + 1) / fps;
      } else {
        dur = 2.0;
      }
    }
    const t1 = Number((t0 + dur).toFixed(4));
    tCursor = Math.max(tCursor, t1);

    const poses = Array.isArray(p.poses)
      ? p.poses.map(String)
      : (p.secuenciaId ? [String(p.secuenciaId)] : (p.poseId ? [String(p.poseId)] : ['estatica']));

    planos.push({
      idx: i,
      id: String(p.id || ('plano_' + (i + 1))),
      t0: Number(t0.toFixed(4)),
      t1: t1,
      dur: Number(dur.toFixed(4)),
      f0: Math.round(t0 * fps),
      f1: Math.max(Math.round(t0 * fps), Math.round(t1 * fps) - 1),
      personaje: String(p.personaje || 'ninguno'),
      vista: String(p.vista || '3_4'),
      encuadre: String(p.encuadre || p.encuadre_camara || 'plano_medio'),
      fondoId: String(p.fondoId || p.escenarioId || 'fondo_base'),
      zona25D: String(p.zona25D || 'zona_01'),
      secuenciaId: String(p.secuenciaId || ''),
      poses: poses,
      expresiones: Array.isArray(p.expresiones) ? p.expresiones.map(String) : [String(p.expresion || 'neutro')],
      props: Array.isArray(p.props) ? p.props.map(String) : (p.prop ? [String(p.prop)] : []),
      tieneInsertoGrafico: Boolean(p.tieneInsertoGrafico || p.cutaway || p.encuadre === 'inserto_grafico'),
      camaraMovimiento: String(p.camaraMovimiento || 'fija'), // 'fija' | 'paneo' | 'zoom_suave' | 'corte'
      esLoopReciclado: Boolean(p.esLoopReciclado)
    });
  }

  const duracionTotalSeg = Number.isFinite(Number(src.duracionTotalSeg)) && Number(src.duracionTotalSeg) > 0
    ? Number(src.duracionTotalSeg)
    : Number(tCursor.toFixed(4));

  // Normalizar pistas de audio (voz, musica, sfx)
  const audioRaw = src.audio || {};
  const pistasVoz = Array.isArray(audioRaw.voces) ? audioRaw.voces : [];
  const pistasMusica = Array.isArray(audioRaw.musica) ? audioRaw.musica : [];
  const eventosSfx = Array.isArray(audioRaw.sfx) ? audioRaw.sfx : [];

  // Normalizar estructura editorial
  const edRaw = src.editorial || {};
  const editorial = {
    episodioId: String(src.episodioId || edRaw.episodioId || 'ep_sin_id'),
    serieId: String(src.serieId || edRaw.serieId || 'piro_serie'),
    titulo: String(src.titulo || edRaw.titulo || ''),
    tema: String(edRaw.tema || src.tema || ''),
    guionTexto: String(edRaw.guionTexto || src.guionTexto || ''),
    tieneGanchoInicial: edRaw.tieneGanchoInicial !== false && Boolean(edRaw.gancho || edRaw.tieneGanchoInicial),
    tieneDesarrollo: edRaw.tieneDesarrollo !== false && Boolean(edRaw.desarrollo || edRaw.tieneDesarrollo || planos.length >= 2),
    tieneRematePropio: edRaw.tieneRematePropio !== false && Boolean(edRaw.remate || edRaw.tieneRematePropio),
    introDuracionSeg: Number(edRaw.introDuracionSeg) || 0
  };

  return {
    version: PIRO_AUDITOR_RITMO_VERSION,
    fps: fps,
    formato: formato,
    perfil: perfil,
    duracionTotalSeg: duracionTotalSeg,
    planos: planos,
    audio: {
      voces: pistasVoz,
      musica: pistasMusica,
      sfx: eventosSfx
    },
    editorial: editorial
  };
}

/**
 * Construye una huella determinista del episodio para detectar plantillas
 * clonadas o repeticion excesiva entre entregas consecutivas.
 */
export function calcularHuellaEpisodioPiro(timelineNorm) {
  const tl = timelineNorm.version === PIRO_AUDITOR_RITMO_VERSION
    ? timelineNorm
    : normalizarLineaTiempoEditorPiro(timelineNorm);

  const firmaPlanos = tl.planos.map(function(p) {
    return [p.encuadre, p.vista, p.fondoId, p.secuenciaId || p.poses.join('+')].join(':');
  });
  const firmaIntro5s = tl.planos
    .filter(function(p) { return p.t0 < 5.0; })
    .map(function(p) { return p.encuadre + ':' + p.fondoId + ':' + p.personaje; })
    .join('|');

  const idsMusica = tl.audio.musica.map(function(m) { return String(m.trackId || m.id || 'pista'); });
  const tokensGuion = tokenizarTexto_(tl.editorial.titulo + ' ' + tl.editorial.tema + ' ' + tl.editorial.guionTexto);
  const ngramas3 = [];
  for (let i = 0; i + 2 < tokensGuion.length; i++) {
    ngramas3.push(tokensGuion[i] + '_' + tokensGuion[i + 1] + '_' + tokensGuion[i + 2]);
  }

  return {
    episodioId: tl.editorial.episodioId,
    serieId: tl.editorial.serieId,
    hashEstructura: hashFnv1a_(firmaPlanos.join('->')),
    hashIntro5s: hashFnv1a_(firmaIntro5s),
    firmaPlanos: firmaPlanos,
    idsMusica: idsMusica,
    ngramasGuion: Array.from(new Set(ngramas3)).slice(0, 120)
  };
}

/**
 * Ejecuta la auditoria completa de Ritmo, Variedad y Cumplimiento Editorial
 * sobre un proyecto de PIRO Editor.
 */
export function auditarRitmoYVariedadEditorPiro(proyectoRaw, opts) {
  const o = opts || {};
  const tl = normalizarLineaTiempoEditorPiro(proyectoRaw);
  const reglas = Object.assign({}, REGLAS_RITMO_VARIEDAD_DEF[tl.perfil], o.reglas || {});
  const historial = Array.isArray(o.historialEpisodiosPrevios) ? o.historialEpisodiosPrevios : [];

  const hallazgos = [];
  const agregarHallazgo = function(severidad, codigo, dimension, t0, t1, mensaje, solucionSugerida, moduloDestino) {
    hallazgos.push({
      severidad: severidad, // 'bloqueante' | 'alerta'
      codigo: codigo,
      dimension: dimension,
      t0: Number((t0 || 0).toFixed(2)),
      t1: Number((t1 || 0).toFixed(2)),
      f0: Math.round((t0 || 0) * tl.fps),
      f1: Math.max(Math.round((t0 || 0) * tl.fps), Math.round((t1 || 0) * tl.fps) - 1),
      mensaje: mensaje,
      solucionSugerida: solucionSugerida,
      moduloDestino: moduloDestino || 'piro-editor.html'
    });
  };

  const dur = Math.max(0.1, tl.duracionTotalSeg);

  // =========================================================================
  // 1. RITMO VISUAL Y DINAMICA DE CAMARA
  // =========================================================================
  let scoreRitmo = 100;
  if (!tl.planos.length) {
    scoreRitmo = 0;
    agregarHallazgo(
      'bloqueante', 'LINEA_TIEMPO_SIN_PLANOS', 'ritmo_visual', 0, dur,
      'La linea de tiempo no contiene ningun plano visual.',
      'Agregar al menos 2 planos con encuadres y poses distintas en PIRO Editor.',
      'piro-editor.html'
    );
  }

  // 1a. Tramos estaticos sin cambio visual > maxTramoEstaticoSeg
  let maxTramoEstatico = 0;
  let estadoPrev = null;
  let tramoIni = 0;
  let tramoAcum = 0;

  for (let i = 0; i < tl.planos.length; i++) {
    const p = tl.planos[i];
    const posesUnicasPlano = new Set(p.poses.filter(Boolean));
    const expsUnicasPlano = new Set(p.expresiones.filter(Boolean));
    const tieneVariacionInterna = (posesUnicasPlano.size >= 2) || (expsUnicasPlano.size >= 2) || p.tieneInsertoGrafico || (p.camaraMovimiento !== 'fija' && p.camaraMovimiento !== 'ninguno');
    const posesCanon = Array.from(posesUnicasPlano).sort().join(',');
    const expsCanon = Array.from(expsUnicasPlano).sort().join(',');
    const propsCanon = Array.from(new Set(p.props.filter(Boolean))).sort().join(',');
    const firmaEstado = [p.personaje, p.vista, p.encuadre, p.fondoId, p.zona25D, posesCanon, expsCanon, propsCanon].join('|');

    if (tieneVariacionInterna) {
      // Evaluar si un solo plano sin corte de camara dura demasiado aun con poses
      if (p.dur > reglas.maxTramoEstaticoSeg * 1.45) {
        scoreRitmo -= 14;
        agregarHallazgo(
          'alerta', 'PLANO_UNICO_MUY_LARGO', 'ritmo_visual', p.t0, p.t1,
          'El plano "' + p.id + '" dura ' + p.dur.toFixed(1) + 's sin cambio de encuadre ni insercion.',
          'Insertar un corte a Primer Plano HD, contraplano o grafico en pantalla a mitad del plano.',
          'piro-editor.html'
        );
      }
      estadoPrev = firmaEstado;
      tramoIni = p.t1;
      tramoAcum = 0;
      continue;
    }

    if (firmaEstado === estadoPrev) {
      tramoAcum += p.dur;
    } else {
      estadoPrev = firmaEstado;
      tramoIni = p.t0;
      tramoAcum = p.dur;
    }

    if (tramoAcum > maxTramoEstatico) maxTramoEstatico = tramoAcum;
    if (tramoAcum > reglas.maxTramoEstaticoSeg) {
      scoreRitmo -= 26;
      agregarHallazgo(
        'bloqueante', 'TRAMO_ESTATICO_EXCEDIDO', 'ritmo_visual', tramoIni, p.t1,
        'Tramo estatico de ' + tramoAcum.toFixed(1) + 's sin cambio de plano, pose ni insercion (maximo permitido: ' + reglas.maxTramoEstaticoSeg + 's).',
        'Dividir el tramo con corte a Primer Plano de Perfil HD, cambio de pose compuesta o inserto grafico.',
        'piro-editor.html'
      );
      tramoIni = p.t1;
      tramoAcum = 0;
    }
  }

  // 1b. Monopolio de un solo encuadre
  const durPorEncuadre = {};
  for (let i = 0; i < tl.planos.length; i++) {
    const p = tl.planos[i];
    durPorEncuadre[p.encuadre] = (durPorEncuadre[p.encuadre] || 0) + p.dur;
  }
  const encuadresUnicos = Object.keys(durPorEncuadre);
  let encuadreDominante = 'ninguno';
  let maxMonopolioPct = 0;
  for (let i = 0; i < encuadresUnicos.length; i++) {
    const k = encuadresUnicos[i];
    const pct = (durPorEncuadre[k] * 100) / dur;
    if (pct > maxMonopolioPct) {
      maxMonopolioPct = pct;
      encuadreDominante = k;
    }
  }
  if (dur >= 8.0 && encuadresUnicos.length < reglas.minEncuadresDistintos) {
    scoreRitmo -= 22;
    agregarHallazgo(
      'bloqueante', 'ENCUADRES_INSUFICIENTES', 'ritmo_visual', 0, dur,
      'Solo se usa ' + encuadresUnicos.length + ' encuadre (' + encuadreDominante + '); se requieren al menos ' + reglas.minEncuadresDistintos + ' encuadres distintos.',
      'Alternar entre plano_medio, primer_plano HD, plano_entero o inserto_grafico.',
      'piro-editor.html'
    );
  }
  if (dur >= 8.0 && maxMonopolioPct > reglas.maxMonopolioEncuadrePct) {
    scoreRitmo -= 18;
    agregarHallazgo(
      'bloqueante', 'MONOPOLIO_ENCUADRE', 'ritmo_visual', 0, dur,
      'El encuadre "' + encuadreDominante + '" ocupa el ' + maxMonopolioPct.toFixed(1) + '% del video (limite ' + reglas.maxMonopolioEncuadrePct + '%).',
      'Redistribuir al menos ' + Math.ceil(maxMonopolioPct - reglas.maxMonopolioEncuadrePct + 8) + '% del metraje hacia Primer Plano HD o cutaways.',
      'piro-editor.html'
    );
  }

  // 1c. Deteccion de bucles identicos consecutivos
  let buclesRepetidos = 0;
  for (let i = 1; i < tl.planos.length; i++) {
    const a = tl.planos[i - 1], b = tl.planos[i];
    const mismaFirma = (a.personaje === b.personaje && a.encuadre === b.encuadre && a.fondoId === b.fondoId && a.poses.join(',') === b.poses.join(','));
    if (mismaFirma || b.esLoopReciclado) {
      buclesRepetidos++;
      scoreRitmo -= 18;
      agregarHallazgo(
        'bloqueante', 'BUCLE_ANIMACION_REPETIDO', 'ritmo_visual', b.t0, b.t1,
        'El plano "' + b.id + '" repite exactamente el mismo ciclo visual que el plano anterior ("' + a.id + '").',
        'Variar la secuencia compuesta, cambiar a Primer Plano HD o intercalar un inserto visual.',
        'piro-compositor.js'
      );
    }
  }
  scoreRitmo = clamp_(Math.round(scoreRitmo), 0, 100);

  // =========================================================================
  // 2. VARIEDAD ESCENICA, ACTUACION E INSERCIONES
  // =========================================================================
  let scoreVariedad = 100;
  let totalEventosActuacion = 0;
  let totalInserciones = 0;
  const fondosUsados = new Set();

  let prevPoseGlobal = '';
  let prevExpGlobal = '';
  for (let i = 0; i < tl.planos.length; i++) {
    const p = tl.planos[i];
    fondosUsados.add(p.fondoId + '|' + p.zona25D);
    // Contar unicamente transiciones reales y valores unicos (evita inflar variedad repitiendo el mismo valor)
    const posesUnicas = Array.from(new Set(p.poses.filter(Boolean)));
    const expsUnicas = Array.from(new Set(p.expresiones.filter(Boolean)));
    const propsUnicos = Array.from(new Set(p.props.filter(Boolean)));
    let cambiosPose = 0;
    for (let pi = 0; pi < posesUnicas.length; pi++) {
      if (posesUnicas[pi] !== prevPoseGlobal) { cambiosPose++; prevPoseGlobal = posesUnicas[pi]; }
    }
    let cambiosExp = 0;
    for (let ei = 0; ei < expsUnicas.length; ei++) {
      if (expsUnicas[ei] !== prevExpGlobal) { cambiosExp++; prevExpGlobal = expsUnicas[ei]; }
    }
    totalEventosActuacion += cambiosPose + cambiosExp + (propsUnicos.length > 0 ? 1 : 0);
    if (p.tieneInsertoGrafico) totalInserciones++;
  }
  const cambiosActuacionPorMin = (totalEventosActuacion * 60) / dur;
  if (dur >= 8.0 && cambiosActuacionPorMin < reglas.minCambiosActuacionPorMin) {
    scoreVariedad -= 24;
    agregarHallazgo(
      'alerta', 'BAJA_DENSIDAD_ACTUACION', 'variedad_escenica', 0, dur,
      'Densidad de gestos/expresiones baja (' + cambiosActuacionPorMin.toFixed(1) + '/min vs. minimo ' + reglas.minCambiosActuacionPorMin + '/min).',
      'Activar secuencias compuestas (anticipacion, enfasis, remate picaro) y cambios de visema/cejas en cada frase.',
      'piro-actuacion-compuesta-v1.2.js'
    );
  }
  if (dur >= 15.0 && totalInserciones === 0 && fondosUsados.size < 2) {
    scoreVariedad -= 22;
    agregarHallazgo(
      'alerta', 'SIN_INSERTOS_NI_CAMBIO_ESCENA', 'variedad_escenica', 0, dur,
      'Video de ' + dur.toFixed(1) + 's sobre un unico fondo sin inserciones graficas ni cambio de zona 2.5D.',
      'Agregar al menos 1-2 graficos en pantalla, recortes de noticia (cutaways) o cambio a zona_02.',
      'piro-editor.html'
    );
  }
  scoreVariedad = clamp_(Math.round(scoreVariedad), 0, 100);

  // =========================================================================
  // 3. AUTENTICIDAD VOCAL Y DISENO SONORO (FILTRO ANTI-SPAM TTS)
  // =========================================================================
  let scoreAudio = 100;
  const voces = tl.audio.voces;
  const musica = tl.audio.musica;
  const sfx = tl.audio.sfx;

  const modoRaw = String(o.modoAuditoria || (proyectoRaw && proyectoRaw.modoAuditoria) || 'master').trim().toLowerCase();
  const modoAuditoria = (modoRaw === 'borrador') ? 'borrador' : 'master';
  let durVozTotal = 0;
  let durTtsPlano = 0;
  let durVozActuada = 0;
  let durVozBorrador = 0;
  let pausasDramaticas = 0;
  const tramosTtsPlano = [];
  const tramosVozBorrador = [];
  const voiceIdPorPersonaje = {};
  const personajePorVoiceId = {};
  const colisionesVoiceId = [];
  let vocesRecortadasParcialmente = 0;
  let vocesTotalmenteFueraDeRango = 0;
  let vocesDuracionCero = 0;
  let vocesMasterSinPersonaje = 0;
  let vocesMasterSinVoiceId = 0;

  for (let i = 0; i < voces.length; i++) {
    const v = voces[i] || {};
    const rawT0 = v.t0;
    const rawT1 = v.t1;
    const rawDur = v.duracionSeg;
    const t0Invalido = (rawT0 !== undefined && !esNumeroEstricto_(rawT0));
    const t1Invalido = (rawT1 !== undefined && !esNumeroEstricto_(rawT1));
    const durInvalido = (rawDur !== undefined && !esNumeroEstricto_(rawDur));
    const t0Val = esNumeroEstricto_(rawT0) ? Number(rawT0) : 0;
    const t1Val = esNumeroEstricto_(rawT1)
      ? Number(rawT1)
      : (esNumeroEstricto_(rawDur) ? (t0Val + Number(rawDur)) : t0Val);

    const durExplicitamenteNegativa = (rawDur !== undefined) && !durInvalido && (Number(rawDur) < -0.001);
    const durExplicitamenteCero = (rawDur !== undefined) && !durInvalido && (Math.abs(Number(rawDur)) <= 0.001);
    const esDuracionCero = !t0Invalido && !t1Invalido && !durInvalido && !durExplicitamenteNegativa &&
      (t0Val >= -0.001 && t0Val <= dur + 0.001) &&
      (durExplicitamenteCero || Math.abs(t1Val - t0Val) <= 0.001);
    const sinSolapeConClip = !esDuracionCero && (durExplicitamenteNegativa || (t1Val <= 0.001) || (t0Val >= dur - 0.001) || (t1Val < t0Val) || t0Invalido || t1Invalido || durInvalido);
    const recorteParcial = !esDuracionCero && !sinSolapeConClip && (t0Val < -0.001 || t1Val > dur + 0.05);

    const vT0 = clamp_(t0Val, 0, dur);
    const vT1 = (sinSolapeConClip || esDuracionCero) ? vT0 : clamp_(t1Val, vT0, dur);
    const dV = (sinSolapeConClip || esDuracionCero) ? 0 : Math.max(0, vT1 - vT0);

    if (esDuracionCero) {
      vocesDuracionCero++;
      scoreAudio -= 22;
      agregarHallazgo(
        'bloqueante', 'VOZ_DURACION_CERO', 'autenticidad_audio', vT0, vT0,
        'La pista de voz #' + (i + 1) + ' tiene duracion 0.00s en ' + vT0.toFixed(2) + 's (pista vacia o sin duracion real).',
        'Eliminar la pista vacia o asignar t1/duracionSeg > 0 antes de exportar.',
        'piro-editor.html'
      );
    } else if (sinSolapeConClip) {
      vocesTotalmenteFueraDeRango++;
      scoreAudio -= 25;
      agregarHallazgo(
        'bloqueante', 'VOZ_TOTALMENTE_FUERA_DE_RANGO', 'autenticidad_audio', vT0, vT1,
        'La pista de voz #' + (i + 1) + ' (' + t0Val.toFixed(2) + 's-' + t1Val.toFixed(2) + 's) queda totalmente fuera o tiene rango invalido respecto al clip (0.00s-' + dur.toFixed(2) + 's).',
        'Eliminar la pista huerfana o reubicar su rango real dentro de 0.00s-' + dur.toFixed(2) + 's.',
        'piro-editor.html'
      );
    } else if (recorteParcial) {
      vocesRecortadasParcialmente++;
      scoreAudio -= 10;
      agregarHallazgo(
        'alerta', 'VOZ_RECORTADA_PARCIALMENTE', 'autenticidad_audio', vT0, vT1,
        'La pista de voz #' + (i + 1) + ' (' + t0Val.toFixed(2) + 's-' + t1Val.toFixed(2) + 's) sobresale del clip y se recorto al tramo util ' + vT0.toFixed(2) + 's-' + vT1.toFixed(2) + 's.',
        'Ajustar la duracion de la escena o recortar la pista de voz para que termine antes de ' + dur.toFixed(2) + 's.',
        'piro-editor.html'
      );
    }

    const tipoV = String(v.tipo || 'tts_neural').trim().toLowerCase();
    const esAliasElevenLabs = (
      tipoV === 'elevenlabs_actuada' ||
      tipoV === 'elevenlabs_s2s' ||
      tipoV === 'elevenlabs_tts' ||
      tipoV === 'elevenlabs'
    );
    durVozTotal += dV;

    if (tipoV === 'voz_borrador_gratuita') {
      durVozBorrador += dV;
      tramosVozBorrador.push({ t0: vT0, t1: Math.max(vT0, vT1), dur: dV });
    } else if (tipoV === 'tts_plano' || (tipoV === 'tts_neural' && v.prosodiaPlana === true)) {
      durTtsPlano += dV;
      tramosTtsPlano.push({ t0: vT0, t1: Math.max(vT0, vT1), dur: dV });
    } else if (tipoV === 'voz_humana' || tipoV === 'voz_s2s_actuada' || esAliasElevenLabs) {
      durVozActuada += dV;
    }

    // Validar identidad vocal obligatoria en pistas de master (acepta snake_case voice_id y alias elevenlabs_tts)
    const pj = String(v.personaje || v.personajeId || '').trim();
    const vid = String(v.voice_id || v.voiceId || v.elevenlabsVoiceId || '').trim();
    const esPistaPagadaMaster = (
      esAliasElevenLabs ||
      tipoV === 'voz_s2s_actuada' ||
      String(v.proveedor || '').trim().toLowerCase().indexOf('elevenlabs') >= 0
    );

    if (modoAuditoria === 'master' && dV > 0 && tipoV !== 'voz_borrador_gratuita') {
      if (!pj) {
        vocesMasterSinPersonaje++;
        scoreAudio -= 20;
        agregarHallazgo(
          'bloqueante', 'VOZ_MASTER_SIN_PERSONAJE', 'autenticidad_audio', vT0, vT1,
          'La pista de voz master #' + (i + 1) + ' (' + vT0.toFixed(2) + 's-' + vT1.toFixed(2) + 's) no declara personaje/personajeId.',
          'Asignar el personajeId de Fabrica a cada pista vocal antes de exportar master.',
          'piro-editor.html'
        );
      }
      if (esPistaPagadaMaster && !vid) {
        vocesMasterSinVoiceId++;
        scoreAudio -= 24;
        agregarHallazgo(
          'bloqueante', 'VOZ_MASTER_SIN_VOICE_ID', 'autenticidad_audio', vT0, vT1,
          'La pista pagada de master #' + (i + 1) + ' (personaje "' + (pj || 'sin_id') + '") no declara voice_id de ElevenLabs.',
          'Vincular el voice_id unico del molde en piro-fabrica.html antes de renderizar master.',
          'piro-fabrica.html'
        );
      }
    }

    if (pj && vid) {
      if (personajePorVoiceId[vid] && personajePorVoiceId[vid] !== pj) {
        colisionesVoiceId.push({ voiceId: vid, personajes: [personajePorVoiceId[vid], pj], t0: vT0, t1: vT1 });
      } else {
        personajePorVoiceId[vid] = pj;
      }
      voiceIdPorPersonaje[pj] = vid;
    }

    if (i > 0) {
      const prevEnd = esNumeroEstricto_(voces[i - 1].t1)
        ? Number(voces[i - 1].t1)
        : ((esNumeroEstricto_(voces[i - 1].t0) ? Number(voces[i - 1].t0) : 0) + (esNumeroEstricto_(voces[i - 1].duracionSeg) ? Number(voces[i - 1].duracionSeg) : 0));
      const gap = vT0 - prevEnd;
      if (gap >= 0.35 && gap <= 2.5) pausasDramaticas++;
    }
  }

  if (tramosVozBorrador.length > 0 && modoAuditoria === 'master') {
    scoreAudio -= 40;
    for (let bi = 0; bi < tramosVozBorrador.length; bi++) {
      const trB = tramosVozBorrador[bi];
      agregarHallazgo(
        'bloqueante', 'VOZ_BORRADOR_EN_MASTER', 'autenticidad_audio', trB.t0, trB.t1,
        'Pista de voz gratuita de borrador activa en exportacion master (' + trB.t0.toFixed(2) + 's-' + trB.t1.toFixed(2) + 's).',
        'Sustituir automaticamente por el voice_id de ElevenLabs asignado al molde del personaje antes de exportar.',
        'piro-editor.html'
      );
    }
  }

  if (colisionesVoiceId.length > 0 && modoAuditoria === 'master') {
    scoreAudio -= 28;
    const col0 = colisionesVoiceId[0];
    agregarHallazgo(
      'bloqueante', 'VOICE_ID_DUPLICADO_EN_ELENCO', 'autenticidad_audio', col0.t0, col0.t1,
      'Dos personajes (' + col0.personajes.join(' y ') + ') comparten el mismo ElevenLabs voice_id "' + col0.voiceId + '".',
      'Asignar un voice_id unico a cada personaje en su ficha de Fabrica para diferenciar el elenco.',
      'piro-fabrica.html'
    );
  }

  if (tramosTtsPlano.length > 0) {
    scoreAudio -= 45;
    for (let ti = 0; ti < tramosTtsPlano.length; ti++) {
      const tr = tramosTtsPlano[ti];
      agregarHallazgo(
        'bloqueante', 'VOZ_TTS_PLANA_DETECTADA', 'autenticidad_audio', tr.t0, tr.t1,
        'Tramo de ' + tr.dur.toFixed(1) + 's de voz TTS plana/monocorde entre ' + tr.t0.toFixed(2) + 's y ' + tr.t1.toFixed(2) + 's (alto riesgo de desmonetizacion por contenido automatizado).',
        'Reemplazar este segmento exacto por ElevenLabs actuado (con marcas de pausa/expresividad o Speech-to-Speech) o voz humana.',
        'piro-editor.html'
      );
    }
  } else if (durVozTotal <= 0 && dur >= 10.0 && !(proyectoRaw && proyectoRaw.audio && proyectoRaw.audio.sinDialogoIntencional)) {
    scoreAudio -= 26;
    agregarHallazgo(
      'bloqueante', 'SIN_PISTA_VOZ', 'autenticidad_audio', 0, dur,
      'El video de ' + dur.toFixed(1) + 's no contiene ninguna pista de voz ni declara sinDialogoIntencional=true.',
      'Agregar locucion de borrador o ElevenLabs actuado, o marcar audio.sinDialogoIntencional=true si es una escena muda.',
      'piro-editor.html'
    );
  } else if (durVozTotal > 0 && durVozActuada === 0 && durVozBorrador === 0 && pausasDramaticas === 0 && dur >= 10.0) {
    scoreAudio -= 20;
    agregarHallazgo(
      'alerta', 'VOZ_SINTETICA_SIN_PAUSAS_ACTUADAS', 'autenticidad_audio', 0, dur,
      'La locucion usa solo TTS neural continuo sin pausas dramaticas ni actuacion.',
      'Activar voz ElevenLabs con variacion prosodica o Speech-to-Speech e insertar pausas de 0.4-1.0s antes de los remates.',
      'piro-editor.html'
    );
  }

  // Filtrar SFX validos dentro de [0, dur] rechazando null, '', undefined y booleanos!
  const sfxValidosSet = new Set();
  let sfxFueraDeRango = 0;
  for (let si = 0; si < sfx.length; si++) {
    const ev = sfx[si] || {};
    const rawT = (ev.t !== undefined) ? ev.t : ev.t0;
    if (!esNumeroEstricto_(rawT)) {
      sfxFueraDeRango++;
      continue;
    }
    const tEv = Number(rawT);
    if (tEv < 0 || tEv > dur) {
      sfxFueraDeRango++;
      continue;
    }
    const claveEv = String(ev.tipo || ev.id || 'sfx') + '@' + tEv.toFixed(2);
    sfxValidosSet.add(claveEv);
  }
  const sfxValidosCount = sfxValidosSet.size;
  if (sfxFueraDeRango > 0) {
    scoreAudio -= 8;
    agregarHallazgo(
      'alerta', 'SFX_FUERA_DE_RANGO', 'autenticidad_audio', 0, dur,
      'Se descartaron ' + sfxFueraDeRango + ' evento(s) SFX con tiempo invalido o fuera de 0.00s-' + dur.toFixed(2) + 's.',
      'Alinear todos los tiempos de Foley dentro de la duracion real de la linea de tiempo.',
      'piro-editor.html'
    );
  }

  const sfxPorMin = (sfxValidosCount * 60) / dur;
  if (dur >= 8.0 && sfxPorMin < reglas.minEventosSfxPorMin) {
    scoreAudio -= 18;
    agregarHallazgo(
      'alerta', 'DISENO_SONORO_POBRE', 'autenticidad_audio', 0, dur,
      'Pocos efectos de sonido validos sincronizados (' + sfxValidosCount + ' eventos; minimo sugerido ' + reglas.minEventosSfxPorMin + '/min).',
      'Anadir Foley sincronizado en impactos (hit-stop), pasos al suelo, estelas (smear) y transiciones.',
      'piro-editor.html'
    );
  }

  // Verificar si la musica es un unico loop plano sin cortes ni ducking
  if (musica.length === 1 && dur >= 12.0) {
    const m0 = musica[0] || {};
    const dM = Number(m0.duracionSeg) || dur;
    if (dM >= dur * 0.92 && !m0.tieneCortesODucking) {
      scoreAudio -= 16;
      agregarHallazgo(
        'alerta', 'PISTA_MUSICAL_PLANA_SIN_CORTES', 'autenticidad_audio', 0, dur,
        'Una sola pista musical suena continua de principio a fin sin ducking ni cortes dramaticos.',
        'Aplicar ducking bajo dialogos y cortar la musica en seco 0.3s antes del remate comico o giro.',
        'piro-editor.html'
      );
    }
  }
  scoreAudio = clamp_(Math.round(scoreAudio), 0, 100);

  // =========================================================================
  // 4. ORIGINALIDAD EDITORIAL Y ANTI-CLONACION INTER-EPISODIOS
  // =========================================================================
  let scoreEditorial = 100;
  const ed = tl.editorial;
  if (!ed.tieneGanchoInicial) {
    scoreEditorial -= 18;
    agregarHallazgo(
      'alerta', 'FALTA_GANCHO_INICIAL', 'originalidad_editorial', 0, Math.min(5, dur),
      'El episodio no declara un gancho visual/narrativo propio en los primeros 5 segundos.',
      'Abrir con una accion o frase de impacto unica antes de cualquier cortinilla.',
      'piro-editor.html'
    );
  }
  if (!ed.tieneRematePropio) {
    scoreEditorial -= 16;
    agregarHallazgo(
      'alerta', 'FALTA_REMATE_PROPIO', 'originalidad_editorial', Math.max(0, dur - 4), dur,
      'El cierre carece de remate narrativo o giro propio.',
      'Cerrar con un remate expresivo en Primer Plano HD o corte comico.',
      'piro-editor.html'
    );
  }
  if (ed.introDuracionSeg > 4.5 && dur <= 65) {
    scoreEditorial -= 15;
    agregarHallazgo(
      'alerta', 'INTRO_REPETITIVA_LARGA', 'originalidad_editorial', 0, ed.introDuracionSeg,
      'La intro fija dura ' + ed.introDuracionSeg.toFixed(1) + 's; en formatos cortos dispara senal de repeticion.',
      'Reducir la cortinilla fija a <= 2.0s o entrar directo en escena.',
      'piro-editor.html'
    );
  }

  const huella = calcularHuellaEpisodioPiro(tl);
  let maxSimilitudPrev = 0;
  let maxSimOrdenPlanos = 0;
  let maxSimGuion = 0;
  let episodioMasParecido = null;

  for (let i = 0; i < historial.length; i++) {
    const prev = historial[i] || {};
    if (prev.episodioId && prev.episodioId === huella.episodioId) continue;
    const simPlanos = similitudSecuenciaOrdenada_(huella.firmaPlanos, prev.firmaPlanos);
    const simGuion = jaccardSets_(huella.ngramasGuion, prev.ngramasGuion);
    const mismaIntro = (huella.hashIntro5s && prev.hashIntro5s && huella.hashIntro5s === prev.hashIntro5s) ? 1 : 0;
    const mismaMusica = jaccardSets_(huella.idsMusica, prev.idsMusica);
    // Peso reforzado al orden real de planos (0.55) + guion (0.25) + intro 5s (0.12) + musica (0.08)
    const simGlobal = simPlanos * 0.55 + simGuion * 0.25 + mismaIntro * 0.12 + mismaMusica * 0.08;
    if (simGlobal > maxSimilitudPrev) {
      maxSimilitudPrev = simGlobal;
      maxSimOrdenPlanos = simPlanos;
      maxSimGuion = simGuion;
      episodioMasParecido = prev.episodioId || ('ep_prev_' + i);
    }
  }

  if (maxSimilitudPrev > reglas.maxSimilitudEpisodioPrevio) {
    scoreEditorial -= 42;
    agregarHallazgo(
      'bloqueante', 'CLON_PLANTILLA_EPISODIO_PREVIO', 'originalidad_editorial', 0, dur,
      'Similitud estructural del ' + (maxSimilitudPrev * 100).toFixed(1) + '% contra "' + episodioMasParecido + '" (limite ' + (reglas.maxSimilitudEpisodioPrevio * 100).toFixed(0) + '%). Riesgo alto de baneo por plantilla repetitiva.',
      'Cambiar el orden de encuadres, el gancho de los primeros 5s, el escenario/zona y la musica de fondo.',
      'piro-editor.html'
    );
  }
  scoreEditorial = clamp_(Math.round(scoreEditorial), 0, 100);

  // =========================================================================
  // 5. PUNTAJE GLOBAL Y VEREDICTO
  // =========================================================================
  const puntajeGlobal = Math.round(
    scoreRitmo * 0.32 +
    scoreVariedad * 0.23 +
    scoreAudio * 0.25 +
    scoreEditorial * 0.20
  );
  const bloqueantes = hallazgos.filter(function(h) { return h.severidad === 'bloqueante'; });
  const alertas = hallazgos.filter(function(h) { return h.severidad === 'alerta'; });
  const ok = (bloqueantes.length === 0) && (puntajeGlobal >= reglas.puntajeMinimoAprobacion);

  return {
    version: PIRO_AUDITOR_RITMO_VERSION,
    ok: ok,
    veredicto: ok ? 'APROBADO_PARA_EXPORTAR' : 'BLOQUEADO_RIESGO_REPETICION',
    episodioId: tl.editorial.episodioId,
    perfil: tl.perfil,
    duracionTotalSeg: tl.duracionTotalSeg,
    puntajeGlobal: puntajeGlobal,
    puntajeMinimoRequerido: reglas.puntajeMinimoAprobacion,
    subpuntajes: {
      ritmoVisual: scoreRitmo,
      variedadEscenica: scoreVariedad,
      autenticidadAudio: scoreAudio,
      originalidadEditorial: scoreEditorial
    },
    metricas: {
      maxTramoEstaticoSeg: Number(maxTramoEstatico.toFixed(2)),
      encuadresDistintos: encuadresUnicos.length,
      encuadreDominante: encuadreDominante,
      maxMonopolioEncuadrePct: Number(maxMonopolioPct.toFixed(1)),
      buclesRepetidos: buclesRepetidos,
      cambiosActuacionPorMin: Number(cambiosActuacionPorMin.toFixed(1)),
      insercionesGraficas: totalInserciones,
      sfxValidos: sfxValidosCount,
      sfxFueraDeRango: sfxFueraDeRango,
      sfxPorMin: Number(sfxPorMin.toFixed(1)),
      durTtsPlanoSeg: Number(durTtsPlano.toFixed(2)),
      modoAuditoria: modoAuditoria,
      durVozBorradorSeg: Number(durVozBorrador.toFixed(2)),
      vocesRecortadasParcialmente: vocesRecortadasParcialmente,
      vocesTotalmenteFueraDeRango: vocesTotalmenteFueraDeRango,
      vocesDuracionCero: vocesDuracionCero,
      vocesFueraDeRango: vocesRecortadasParcialmente + vocesTotalmenteFueraDeRango,
      vocesMasterSinPersonaje: vocesMasterSinPersonaje,
      vocesMasterSinVoiceId: vocesMasterSinVoiceId,
      similitudOrdenPlanosPct: Number((maxSimOrdenPlanos * 100).toFixed(1)),
      similitudGuionPct: Number((maxSimGuion * 100).toFixed(1)),
      similitudEditorialGlobalPct: Number((maxSimilitudPrev * 100).toFixed(1)),
      maxSimilitudEpisodioPrevioPct: Number((maxSimilitudPrev * 100).toFixed(1)),
      episodioMasParecido: episodioMasParecido
    },
    totalBloqueantes: bloqueantes.length,
    totalAlertas: alertas.length,
    hallazgos: hallazgos,
    huellaEpisodio: huella
  };
}

/**
 * Conector "Pulpo" para PIRO EDT (`piro-edt.html`):
 * Convierte los hallazgos de `auditarRitmoYVariedadEditorPiro()` en tickets
 * individuales autocontenidos + un bloque Markdown listo para pegar en `+ EDT`.
 */
export function generarTicketsEdtDesdeAuditoriaPiro(auditoria, ctxOpt) {
  const aud = auditoria || {};
  const ctx = ctxOpt || {};
  const misionNum = Number(ctx.misionNumero) || 9;
  const prefijo = String(ctx.prefijoTicket || (misionNum + '.'));
  const ramaRef = String(ctx.ramaReferencia || '23a80a99');
  const lista = Array.isArray(aud.hallazgos) ? aud.hallazgos : [];

  const tickets = [];
  const lineasMd = [
    '## Misión ' + misionNum + '. Corrección de Ritmo, Variedad y Anti-Repetición (' + (aud.episodioId || 'episodio') + ')',
    ''
  ];

  for (let i = 0; i < lista.length; i++) {
    const h = lista[i];
    const codigoTk = prefijo + (i + 1);
    const titulo = '[' + h.severidad.toUpperCase() + '] ' + h.codigo + ' (' + h.t0.toFixed(2) + 's–' + h.t1.toFixed(2) + 's · f' + h.f0 + '–f' + h.f1 + ')';
    const instrucciones = [
      'Episodio: ' + (aud.episodioId || 'episodio') + ' | Módulo objetivo: ' + h.moduloDestino + ' | Rama base intacta: ' + ramaRef,
      'Diagnóstico (' + h.dimension + '): ' + h.mensaje,
      'Rango exacto: ' + h.t0.toFixed(2) + 's a ' + h.t1.toFixed(2) + 's (cuadros ' + h.f0 + ' a ' + h.f1 + ').',
      'Acción quirúrgica requerida: ' + h.solucionSugerida,
      'Criterio de cierre: re-ejecutar auditarRitmoYVariedadEditorPiro() y confirmar que el código "' + h.codigo + '" desaparece y puntajeGlobal >= ' + (aud.puntajeMinimoRequerido || 78) + '.'
    ].join('\n');

    tickets.push({
      codigo: codigoTk,
      severidad: h.severidad,
      dimension: h.dimension,
      moduloDestino: h.moduloDestino,
      titulo: titulo,
      rangoSeg: { t0: h.t0, t1: h.t1 },
      rangoCuadros: { f0: h.f0, f1: h.f1 },
      instrucciones: instrucciones
    });

    lineasMd.push('- [ ] ' + codigoTk + ' ' + titulo);
    lineasMd.push(instrucciones);
    lineasMd.push('');
  }

  return {
    version: PIRO_AUDITOR_RITMO_VERSION,
    episodioId: aud.episodioId || 'episodio',
    requiereAccion: tickets.length > 0,
    totalTickets: tickets.length,
    tickets: tickets,
    bloqueMarkdownEdt: tickets.length
      ? lineasMd.join('\n')
      : '## Misión ' + misionNum + '. Auditoría de Ritmo y Variedad APROBADA (' + aud.puntajeGlobal + '/100 · 0 hallazgos)\n'
  };
}

/**
 * Genera una plantilla completa de Misión EDT de extremo a extremo ("pulpo")
 * para producir un episodio nuevo de principio a fin con contexto completo
 * para el agente y compuerta obligatoria de Ritmo y Variedad antes de exportar.
 */
export function construirPlantillaMisionEdtPiro(cfg) {
  const c = cfg || {};
  const epId = String(c.episodioId || 'ep_001');
  const titulo = String(c.titulo || 'Episodio Piloto');
  const formato = String(c.formato || '16:9');
  const personajes = Array.isArray(c.personajes) && c.personajes.length ? c.personajes.join(', ') : 'Mara, Nico';
  const rama = String(c.ramaReferencia || '23a80a99');

  const pasos = [
    {
      codigo: '1.1',
      fase: 'Guion y Escaleta Variada',
      titulo: 'Estructurar guion y escaleta con gancho inicial (<5s), cambios de plano cada <=6s y remate propio',
      detalle: 'Episodio: ' + epId + ' ("' + titulo + '") | Formato: ' + formato + ' | Personajes: ' + personajes + '.\nDefinir gancho en primeros 5s, alternar plano_medio, primer_plano HD, plano_entero e inserto_grafico, y cerrar con remate original.'
    },
    {
      codigo: '1.2',
      fase: 'Fabrica y Rigs Estandarizados',
      titulo: 'Verificar moldes, uniones de codos/cadera, anclaje al suelo y manos de agarre 3 capas',
      detalle: 'Confirmar que todos los personajes activos cumplen piro_fase3_estandar_calidad_v2.2.json y piro_frente1_cadera_suelo_contrato_v1.2.json sin modificar produccion (' + rama + ').'
    },
    {
      codigo: '1.3',
      fase: 'Voz Actuada y Diseno Sonoro',
      titulo: 'Grabar voz humana / speech-to-speech actuado y sincronizar Foley + cortes musicales',
      detalle: 'Prohibido TTS plano monocorde. Incluir pausas dramaticas (0.4-1.0s), SFX en impactos/pasos/estelas y corte seco de musica antes del remate.'
    },
    {
      codigo: '1.4',
      fase: 'Compuerta Auditor Ritmo y Variedad',
      titulo: 'Ejecutar auditarRitmoYVariedadEditorPiro() y resolver cualquier hallazgo antes de exportar',
      detalle: 'Correr auditarRitmoYVariedadEditorPiro() comparando contra historialEpisodiosPrevios. Exigir ok === true (0 bloqueantes, puntajeGlobal >= 78). Si falla, ingestar tickets generados por generarTicketsEdtDesdeAuditoriaPiro().'
    },
    {
      codigo: '1.5',
      fase: 'Exportacion Final y Registro de Huella',
      titulo: 'Renderizar master 24fps y guardar huellaEpisodio en historial local para futuros capitulos',
      detalle: 'Exportar video final solo tras compuerta 1.4 en verde y persistir huellaEpisodio en IndexedDB/LocalStorage.'
    }
  ];

  const md = ['## Misión Producción · ' + titulo + ' (' + epId + ' · ' + formato + ')', ''];
  pasos.forEach(function(p) {
    md.push('- [ ] ' + p.codigo + ' [' + p.fase + '] ' + p.titulo);
    md.push(p.detalle);
    md.push('');
  });

  return {
    version: PIRO_AUDITOR_RITMO_VERSION,
    episodioId: epId,
    titulo: titulo,
    formato: formato,
    pasos: pasos,
    bloqueMarkdownEdt: md.join('\n')
  };
}
