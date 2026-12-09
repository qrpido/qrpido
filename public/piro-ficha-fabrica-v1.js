/**
 * =============================================================================
 * PIRO STUDIO · ADAPTADOR DE FICHA PARAMETRICA DE FABRICA v1.0
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Conecta la Encuesta 60 de `public/piro-fabrica.html` con
 * `public/piro-fabrica-plantilla-maestra-v1.1.1.js` SIN esconder logica de
 * validacion ni mapeo dentro del HTML, SIN recortes silenciosos (`clamp`) y
 * SIN mutar el personaje, `pivotes_json`, `molde_sha` ni certificaciones.
 * =============================================================================
 */

import {
  PIRO_FABRICA_PLANTILLA_VERSION,
  validarFichaPersonajeFabricaPiro,
  generarPaquetePromptsFabricaPiro
} from './piro-fabrica-plantilla-maestra-v1.1.1.js?v=399';

export const PIRO_FICHA_FABRICA_VERSION = 'ficha-fabrica-v1.0';

export const LAMINAS_PLANTILLA_MAESTRA_ORDEN = [
  { id: 'lamina1_turnaround_5_vistas', grupo: 'base', titulo: '1. Turnaround 5 vistas (2048x1152)' },
  { id: 'lamina2_despiece_modular_3_4', grupo: 'base', titulo: '2. Despiece 3/4 (2048x1152)' },
  { id: 'lamina3_manos_universal_3x2', grupo: 'base', titulo: '3. Manos 3x2 · 6 gestos (1536x1024)' },
  { id: 'lamina4_bocas_3_4_strip_3x1', grupo: 'base', titulo: '4. Bocas 3/4 · 3x1 (1536x512)' },
  { id: 'frente', grupo: '360', titulo: '5. Despiece 360° · Frente 0° (2048x1152)' },
  { id: 'perfil', grupo: '360', titulo: '6. Despiece 360° · Perfil 90° (2048x1152)' },
  { id: 'espalda_tres_cuartos', grupo: '360', titulo: '7. Despiece 360° · Espalda 3/4 135° (2048x1152)' },
  { id: 'espalda', grupo: '360', titulo: '8. Despiece 360° · Espalda 180° (2048x1152)' }
];

const NUM_ESTRICTO_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
const HEX_TOKEN_RE = /#[a-f0-9]{6}/gi;
const CONTROL_CHARS_STRIP_RE = /[\x00-\x1f\x7f]+/g;

function limpiarTextoSinControl_(v) {
  return String(v === null || v === undefined ? '' : v).replace(CONTROL_CHARS_STRIP_RE, ' ').trim();
}

function slugIdSeguro_(raw, def) {
  const s = limpiarTextoSinControl_(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);
  return s || (def || 'personaje');
}

function extraerHexes_(texto) {
  const m = String(texto || '').match(HEX_TOKEN_RE);
  return m ? m.map(function(h) { return h.toLowerCase(); }) : [];
}

function detectarBigoteEnTexto_(txtRaw) {
  const s = limpiarTextoSinControl_(txtRaw).toLowerCase();
  if (!s) return false;
  if (/^(ningun[ao]?|none|no|sin\b|n\/a|-)$/.test(s)) return false;
  if (/\b(sin\s+bigote|no\s+mustache|sin\s+vello|afeitado\s+limpio|clean\s+shaven)\b/.test(s)) return false;
  return /\b(bigote|mustache|moustache)\b/.test(s);
}

/**
 * Parsea un campo numerico proveniente de un formulario HTML de forma estricta
 * y SIN recortes silenciosos:
 *   - Vacio -> `undefined` (para que campos opcionales usen defecto y obligatorios fallen con FALTA_CAMPO_OBLIGATORIO).
 *   - Numero finito o cadena numerica decimal valida -> `number` exacto (si esta fuera de rango, la Plantilla lo rechaza).
 *   - Cualquier texto no numerico -> devuelve la cadena original para que la Plantilla lo rechace como CAMPO_NO_NUMERICO.
 */
export function parsearCampoNumericoFormularioPiro(raw) {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : String(raw);
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim();
  if (!s) return undefined;
  if (NUM_ESTRICTO_RE.test(s)) {
    const n = Number(s);
    return Number.isFinite(n) ? n : s;
  }
  return s;
}

/**
 * Prellena una ficha editable desde `datosEncuesta` + `personaje` sin mutar
 * ninguno de los objetos de origen ni aplicar `clamp` silencioso sobre `estatura_cm`.
 */
export function prellenarBorradorFichaDesdeEncuestaPiro(encuestaRaw, personajeRaw, estiloProyectoRaw) {
  const enc = (encuestaRaw && typeof encuestaRaw === 'object') ? encuestaRaw : {};
  const p = (personajeRaw && typeof personajeRaw === 'object') ? personajeRaw : {};

  const idBase = slugIdSeguro_(p.id || enc.nombre_personaje || p.nombre || 'personaje', 'personaje');
  const descPartes = [
    limpiarTextoSinControl_(enc.nombre_personaje || p.nombre),
    limpiarTextoSinControl_(enc.edad_aparente),
    limpiarTextoSinControl_(enc.especie),
    limpiarTextoSinControl_(enc.subespecie_raza || p.raza),
    limpiarTextoSinControl_(enc.contextura || p.contextura),
    limpiarTextoSinControl_(enc.tono_piel_pelaje),
    limpiarTextoSinControl_(enc.patron_manchas),
    limpiarTextoSinControl_(enc.forma_rostro),
    limpiarTextoSinControl_(enc.estilo_cabello),
    limpiarTextoSinControl_(enc.color_cabello),
    limpiarTextoSinControl_(enc.estilo_cejas),
    limpiarTextoSinControl_(enc.forma_ojos)
  ].filter(Boolean);

  const hexPal = extraerHexes_(enc.paleta_dominante);
  const hexPiel = extraerHexes_(enc.tono_piel_pelaje)[0] || hexPal[2] || '#e7a977';
  const hexTinta = extraerHexes_(enc.tipo_linea)[0] || '#09111f';
  const hexSup = extraerHexes_(enc.capa_exterior)[0] || extraerHexes_(enc.prenda_superior)[0] || hexPal[0] || '#d6971c';
  const hexInf = extraerHexes_(enc.prenda_inferior)[0] || hexPal[1] || '#3f4247';
  const hexCalz = extraerHexes_(enc.calzado)[0] || '#5c3320';

  const estRaw = limpiarTextoSinControl_(enc.estatura_cm);
  const alturaPrefill = estRaw !== '' ? estRaw : '175';

  const barbaTxt = limpiarTextoSinControl_([enc.barba_bigote, enc.color_barba].filter(Boolean).join(', '));
  const tieneBigote = detectarBigoteEnTexto_(barbaTxt);

  const supVest = limpiarTextoSinControl_([enc.capa_exterior, enc.prenda_superior].filter(Boolean).join(', '));
  const infVest = limpiarTextoSinControl_(enc.prenda_inferior);
  const calzVest = limpiarTextoSinControl_(enc.calzado);
  const estiloGraf = limpiarTextoSinControl_([enc.estilo_artistico || estiloProyectoRaw, enc.tipo_sombreado].filter(Boolean).join(', '));
  const manosDesc = limpiarTextoSinControl_(enc.guantes_manos);

  return {
    id: idBase,
    descripcionVisual: descPartes.join(', '),
    alturaCm: alturaPrefill,
    contextura: '1.00',
    escalaCabeza: '1.00',
    ratioTorsoPiernas: '0.48',
    anchoPunoMangaPx: '48',
    altoCabezaPx: '320',
    grosorTintaPx: '5',
    largoTalonPx: '26',
    largoPunteraPx: '68',
    paletaPlanaHex: {
      tinta: hexTinta,
      pielOPelaje: hexPiel,
      prendaSuperior: hexSup,
      prendaInferior: hexInf,
      calzado: hexCalz
    },
    vestuario: {
      superior: supVest,
      inferior: infVest,
      calzado: calzVest
    },
    velloFacial: {
      tieneBigote: tieneBigote,
      descripcion: tieneBigote ? barbaTxt : ''
    },
    estiloGrafico: estiloGraf,
    descripcionManos: manosDesc
  };
}

/**
 * Convierte un objeto de valores de formulario en la ficha estricta esperada
 * por `validarFichaPersonajeFabricaPiro()`. Nunca recorta ni silencia errores.
 */
export function construirFichaDesdeFormularioPiro(formRaw) {
  const f = (formRaw && typeof formRaw === 'object' && !Array.isArray(formRaw)) ? formRaw : {};
  const palIn = (f.paletaPlanaHex && typeof f.paletaPlanaHex === 'object') ? f.paletaPlanaHex : {};
  const vestIn = (f.vestuario && typeof f.vestuario === 'object') ? f.vestuario : {};
  const vfIn = (f.velloFacial && typeof f.velloFacial === 'object') ? f.velloFacial : {};

  const out = {
    id: typeof f.id === 'string' ? f.id.trim() : f.id,
    descripcionVisual: typeof f.descripcionVisual === 'string' ? f.descripcionVisual.trim() : f.descripcionVisual,
    alturaCm: parsearCampoNumericoFormularioPiro(f.alturaCm),
    anchoPunoMangaPx: parsearCampoNumericoFormularioPiro(f.anchoPunoMangaPx),
    altoCabezaPx: parsearCampoNumericoFormularioPiro(f.altoCabezaPx),
    paletaPlanaHex: {
      tinta: typeof palIn.tinta === 'string' ? palIn.tinta.trim() : palIn.tinta,
      pielOPelaje: typeof palIn.pielOPelaje === 'string' ? palIn.pielOPelaje.trim() : palIn.pielOPelaje,
      prendaSuperior: typeof palIn.prendaSuperior === 'string' ? palIn.prendaSuperior.trim() : palIn.prendaSuperior,
      prendaInferior: typeof palIn.prendaInferior === 'string' ? palIn.prendaInferior.trim() : palIn.prendaInferior,
      calzado: typeof palIn.calzado === 'string' ? palIn.calzado.trim() : palIn.calzado
    }
  };

  const opcNum = ['contextura', 'escalaCabeza', 'ratioTorsoPiernas', 'grosorTintaPx', 'largoTalonPx', 'largoPunteraPx'];
  for (let i = 0; i < opcNum.length; i++) {
    const k = opcNum[i];
    const parsed = parsearCampoNumericoFormularioPiro(f[k]);
    if (parsed !== undefined) out[k] = parsed;
  }

  const vest = {};
  ['superior', 'inferior', 'calzado'].forEach(function(k) {
    if (typeof vestIn[k] === 'string' && vestIn[k].trim()) vest[k] = vestIn[k].trim();
    else if (vestIn[k] !== undefined && typeof vestIn[k] !== 'string') vest[k] = vestIn[k];
  });
  if (Object.keys(vest).length) out.vestuario = vest;

  const vf = { tieneBigote: vfIn.tieneBigote };
  if (typeof vfIn.descripcion === 'string' && vfIn.descripcion.trim()) vf.descripcion = vfIn.descripcion.trim();
  else if (vfIn.descripcion !== undefined && typeof vfIn.descripcion !== 'string') vf.descripcion = vfIn.descripcion;
  out.velloFacial = vf;

  if (typeof f.estiloGrafico === 'string' && f.estiloGrafico.trim()) out.estiloGrafico = f.estiloGrafico.trim();
  if (typeof f.descripcionManos === 'string' && f.descripcionManos.trim()) out.descripcionManos = f.descripcionManos.trim();
  if (f.chromaFondoHex !== undefined) out.chromaFondoHex = f.chromaFondoHex;

  return out;
}

/**
 * Valida la ficha con la Plantilla Maestra v1.1.1 y, solo si es 100% valida,
 * emite el paquete determinista completo (4 laminas base + 4 vistas 360°).
 */
export function evaluarYGenerarPaqueteFabricaPiro(ficha) {
  const val = validarFichaPersonajeFabricaPiro(ficha);
  if (!val.ok) {
    return {
      ok: false,
      versionPlantilla: PIRO_FABRICA_PLANTILLA_VERSION,
      versionAdaptador: PIRO_FICHA_FABRICA_VERSION,
      errores: val.errores.slice(),
      paquete: null,
      laminasLista: []
    };
  }
  const paquete = generarPaquetePromptsFabricaPiro(ficha);
  const laminasLista = LAMINAS_PLANTILLA_MAESTRA_ORDEN.map(function(def) {
    const obj = def.grupo === 'base'
      ? (paquete.laminas && paquete.laminas[def.id])
      : (paquete.laminasDespieceRestantes360 && paquete.laminasDespieceRestantes360[def.id]);
    return {
      id: def.id,
      grupo: def.grupo,
      titulo: def.titulo,
      resolucion: (obj && obj.resolucion) || '',
      referenciaObligatoria: obj ? obj.referenciaObligatoria : null,
      prompt: (obj && obj.prompt) || ''
    };
  });
  return {
    ok: true,
    versionPlantilla: PIRO_FABRICA_PLANTILLA_VERSION,
    versionAdaptador: PIRO_FICHA_FABRICA_VERSION,
    errores: [],
    paquete: paquete,
    laminasLista: laminasLista
  };
}
