/**
 * =============================================================================
 * PIRO STUDIO · ARQUITECTURA DE ESCALADO, VERIFICACION REAL Y PURGA SEGURA v1.5.1
 * =============================================================================
 * Modulo universal listo para integracion controlada en `core-db.js`,
 * `piro-fabrica.html` y `piro-editor.html` (NO modifica produccion ni 23a80a99).
 *
 * Cierre definitivo de los 10 controles pendientes de v1.4 (65/65):
 *   [Audio 1] `sustituirVocesGuionVerificadoPiro()` SIEMPRE descarta cualquier
 *             `datosBytes` preinyectado en el recibo y obliga a leer el archivo
 *             real via `adaptadorArtefactos.leerArtefacto` (0 atajos `lecturas: 0`).
 *   [Audio 2] Cada marca en `marcas_voz` exige tiempo numerico >= 0 y contenido
 *             util no vacio (`w` | `palabra` | `texto` | `visema` | `fonema`);
 *             rechaza `[{}]` o marcas huecas (`MARCAS_VOZ_VACIAS_O_INVALIDAS`).
 *   [Audio 3] Cada marca debe caer dentro de `[0, duracionReal]` del audio
 *             verificado (`MARCA_VOZ_FUERA_DE_DURACION`).
 *   [Audio 4] Decodificador nativo RIFF/WAV PCM en JS puro (`inspeccionarDuracionAudioRealPiro`)
 *             + soporte opcional `decodificarDuracion` en adaptador: rechaza
 *             binarios no decodificables y exige que la duracion declarada coincida
 *             con la real (`<= 0.15 s`, `DURACION_REAL_NO_COINCIDE`).
 *   [Audio 5] Al promover una escena a master (`es` o `_en`), reemplaza `visemas`
 *             (o `visemas_en`) con los del recibo o invalida/limpia los visemas
 *             antiguos del borrador para que nunca queden activos sobre el master.
 *   [Purga 1] Exige `bytesVerif === true` para CADA ruta exacta de `inventarioLocal`
 *             (un archivo extra verificado jamas compensa otro objetivo sin verificar).
 *   [Purga 2] Rechaza duplicados de ruta en `inventarioLocal` (`RUTAS_DUPLICADAS_EN_INVENTARIO_LOCAL`)
 *             y en `inventarioRemoto` (`RUTAS_DUPLICADAS_EN_INVENTARIO_REMOTO`).
 *   [Purga 3] Recalcula el checksum real del manifiesto sobre `ruta:bytes:sha256`
 *             ordenado de los archivos verificados y exige coincidencia exacta con
 *             `checksumManifest` y `registroRestauracion.checksumLeido` (no acepta
 *             un digest espejado arbitrario).
 *   [Purga 4] Reserva `listoParaPurgaLocal: true` EXCLUSIVAMENTE para el flujo
 *             verificado `verificarRespaldoYAutorizarPurgaDrivePiro()` mediante un
 *             sello interno no falsificable (`Symbol`), dejando la llamada directa
 *             `generarManifiestoArchivoDrivePiro()` como prechequeo (`false`).
 *   [Purga 5] Valida `rutaPaqueteManifest` con `sanearRutaRelativaSeguraPiro()`
 *             ANTES de invocar `adaptadorDrive.leerArchivo()`, abortando con 0
 *             lecturas al adaptador ante `../outside.json` o rutas inseguras.
 *
 * 100% JavaScript puro sin dependencias externas (Offline-First).
 * =============================================================================
 */

export const PIRO_ARQUITECTURA_PROD_VERSION = 'produccion-arquitectura-v1.5.1';

export const PIVOTES_MOLDE_UNIVERSAL_BIPEDO = [
  'pelvis', 'torso', 'cuello_base', 'cabeza_pivote', 'mandibula_bisagra',
  'hombroDel', 'codoDel', 'munecaDel',
  'hombroTras', 'codoTras', 'munecaTras',
  'caderaDel', 'rodillaDel', 'tobilloDel',
  'caderaTras', 'rodillaTras', 'tobilloTras'
];

const SELLO_VERIFICACION_DRIVE_INTERNO = Symbol('PIRO_SELLO_VERIFICACION_DRIVE_REAL');
const SHA256_HEX_RE = /^[a-f0-9]{64}$/i;
const ISO8601_RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/;
const CONTROL_CHARS_RE = /[\x00-\x1f\x7f]/;
const HABLANTE_VACIO_SET = { '': true, ninguno: true, ninguna: true, none: true, null: true, undefined: true };

const K_SHA256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

function clamp_(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function esNumeroEstricto_(val) {
  if (val === null || val === undefined || typeof val === 'boolean') return false;
  if (typeof val === 'string' && val.trim() === '') return false;
  const n = Number(val);
  return Number.isFinite(n);
}

function clonarProfundo_(obj) {
  if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
  return JSON.parse(JSON.stringify(obj));
}

function esSha256Valido_(str) {
  return typeof str === 'string' && SHA256_HEX_RE.test(str.trim());
}

export function esFechaIso8601RealPiro(str) {
  if (typeof str !== 'string') return false;
  const s = str.trim();
  const m = ISO8601_RE.exec(s);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const hh = Number(m[4]), mm = Number(m[5]), ss = Number(m[6]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return false;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || (check.getUTCMonth() + 1) !== mo || check.getUTCDate() !== d) return false;
  if (m[8] !== 'Z') {
    const tzh = Number(m[8].slice(1, 3)), tzm = Number(m[8].slice(4, 6));
    if (tzh > 23 || tzm > 59) return false;
  }
  return !Number.isNaN(Date.parse(s));
}

function textoAUint8_(str) {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(String(str));
  const s = String(str);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (next - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(out);
}

function uint8ATexto_(bytes) {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(bytes);
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return decodeURIComponent(escape(s));
}

function normalizarABytes_(entrada) {
  if (entrada === null || entrada === undefined) return null;
  if (entrada instanceof Uint8Array) return entrada;
  if (entrada instanceof ArrayBuffer) return new Uint8Array(entrada);
  if (ArrayBuffer.isView(entrada)) return new Uint8Array(entrada.buffer, entrada.byteOffset, entrada.byteLength);
  if (typeof entrada === 'string') return textoAUint8_(entrada);
  if (typeof entrada === 'object') {
    if (entrada.datosBytes !== undefined) return normalizarABytes_(entrada.datosBytes);
    if (entrada.bytesData !== undefined) return normalizarABytes_(entrada.bytesData);
    if (entrada.buffer !== undefined && (entrada.buffer instanceof ArrayBuffer || ArrayBuffer.isView(entrada.buffer))) {
      return normalizarABytes_(entrada.buffer);
    }
  }
  return null;
}

export function calcularSha256BytesPiro(entrada) {
  const data = normalizarABytes_(entrada);
  if (!data) throw new Error('SHA256_ENTRADA_INVALIDA: se requiere Uint8Array, ArrayBuffer o string.');
  const ml = data.length;
  const totalLen = Math.ceil((ml + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(data, 0);
  padded[ml] = 0x80;

  const bitLenHi = Math.floor((ml * 8) / 0x100000000) >>> 0;
  const bitLenLo = (ml * 8) >>> 0;
  const dv = new DataView(padded.buffer);
  dv.setUint32(totalLen - 8, bitLenHi, false);
  dv.setUint32(totalLen - 4, bitLenLo, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const W = new Uint32Array(64);

  for (let off = 0; off < totalLen; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const w15 = W[i - 15], w2 = W[i - 2];
      const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
      const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ ((~e) & g);
      const t1 = (h + S1 + ch + K_SHA256[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }

  const hex = function(n) { return ('00000000' + (n >>> 0).toString(16)).slice(-8); };
  return hex(h0) + hex(h1) + hex(h2) + hex(h3) + hex(h4) + hex(h5) + hex(h6) + hex(h7);
}

/**
 * Inspecciona el encabezado real de un archivo de audio (RIFF/WAV PCM nativo
 * en JS puro) para obtener su duracion exacta en segundos y validar que sea
 * decodificable y no este corrupto ni truncado.
 */
export function inspeccionarDuracionAudioRealPiro(entradaBytes, opts) {
  const o = opts || {};
  const data = normalizarABytes_(entradaBytes);
  if (!data || data.length === 0) {
    return { ok: false, motivo: 'AUDIO_BINARIO_VACIO' };
  }

  // Soporte de duracion medida externamente por decodificador de host si se provee
  if (esNumeroEstricto_(o.duracionDecodificadaSeg) && Number(o.duracionDecodificadaSeg) > 0) {
    return {
      ok: true,
      formato: String(o.formatoDecodificado || 'decodificado_host'),
      duracionSeg: Number(Number(o.duracionDecodificadaSeg).toFixed(4))
    };
  }

  // Parser nativo RIFF / WAVE (PCM / IEEE float)
  if (data.length >= 44 &&
      data[0] === 0x52 && data[1] === 0x49 && data[2] === 0x46 && data[3] === 0x46 && // "RIFF"
      data[8] === 0x57 && data[9] === 0x41 && data[10] === 0x56 && data[11] === 0x45) { // "WAVE"
    const dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
    let audioFormat = 0;
    let byteRate = 0;
    let blockAlign = 0;
    let sampleRate = 0;
    let numChannels = 0;
    let bitsPerSample = 0;
    let dataBytes = 0;
    let foundFmt = false;
    let foundData = false;

    let pos = 12;
    while (pos + 8 <= data.length) {
      const c0 = data[pos], c1 = data[pos + 1], c2 = data[pos + 2], c3 = data[pos + 3];
      const chunkSize = dv.getUint32(pos + 4, true);
      const bodyStart = pos + 8;
      if (bodyStart + chunkSize > data.length) {
        return { ok: false, motivo: 'WAV_CHUNK_TRUNCADO' };
      }
      // "fmt "
      if (c0 === 0x66 && c1 === 0x6d && c2 === 0x74 && c3 === 0x20) {
        if (chunkSize < 16) return { ok: false, motivo: 'WAV_FMT_INVALIDO' };
        audioFormat = dv.getUint16(bodyStart, true);
        numChannels = dv.getUint16(bodyStart + 2, true);
        sampleRate = dv.getUint32(bodyStart + 4, true);
        byteRate = dv.getUint32(bodyStart + 8, true);
        blockAlign = dv.getUint16(bodyStart + 12, true);
        bitsPerSample = dv.getUint16(bodyStart + 14, true);
        foundFmt = true;
      } else if (c0 === 0x64 && c1 === 0x61 && c2 === 0x74 && c3 === 0x61) { // "data"
        dataBytes = chunkSize;
        foundData = true;
      }
      pos = bodyStart + chunkSize + (chunkSize % 2);
    }

    if (!foundFmt || !foundData || sampleRate <= 0 || numChannels <= 0 || bitsPerSample <= 0) {
      return { ok: false, motivo: 'WAV_ENCABEZADO_INCOMPLETO' };
    }
    const esPcmValido = (audioFormat === 1) && (bitsPerSample === 8 || bitsPerSample === 16 || bitsPerSample === 24 || bitsPerSample === 32);
    const esFloatValido = (audioFormat === 3) && (bitsPerSample === 32 || bitsPerSample === 64);
    if (!esPcmValido && !esFloatValido) {
      return { ok: false, motivo: 'WAV_CODEC_NO_SOPORTADO (audioFormat=' + audioFormat + ', bits=' + bitsPerSample + ')' };
    }
    const expectedBlockAlign = numChannels * (bitsPerSample / 8);
    const expectedByteRate = sampleRate * expectedBlockAlign;
    if (blockAlign !== expectedBlockAlign || byteRate !== expectedByteRate) {
      return { ok: false, motivo: 'WAV_ENCABEZADO_INCONSISTENTE (blockAlign=' + blockAlign + ', byteRate=' + byteRate + ')' };
    }
    if (dataBytes <= 0 || (dataBytes % blockAlign) !== 0) {
      return { ok: false, motivo: 'WAV_MUESTRAS_INCOMPLETAS_O_VACIAS' };
    }
    const durSeg = dataBytes / expectedByteRate;
    return {
      ok: Number.isFinite(durSeg) && durSeg > 0,
      formato: audioFormat === 3 ? 'wav_ieee_float' : 'wav_pcm',
      audioFormat: audioFormat,
      sampleRate: sampleRate,
      numChannels: numChannels,
      bitsPerSample: bitsPerSample,
      blockAlign: blockAlign,
      dataBytes: dataBytes,
      duracionSeg: Number(durSeg.toFixed(4))
    };
  }

  return { ok: false, motivo: 'AUDIO_NO_DECODIFICABLE_O_FORMATO_NO_SOPORTADO' };
}

function serializarCanonico_(val) {
  if (val === null || val === undefined) return 'null';
  if (typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) {
    return '[' + val.map(serializarCanonico_).join(',') + ']';
  }
  const keys = Object.keys(val).sort();
  const partes = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (val[k] === undefined) continue;
    partes.push(JSON.stringify(k) + ':' + serializarCanonico_(val[k]));
  }
  return '{' + partes.join(',') + '}';
}

export function sanearRutaRelativaSeguraPiro(rutaRaw, campoNombre) {
  const campo = String(campoNombre || 'ruta');
  if (typeof rutaRaw !== 'string') {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): debe ser cadena de texto.');
  }
  if (CONTROL_CHARS_RE.test(rutaRaw)) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): contiene caracteres de control.');
  }
  const s = rutaRaw.trim();
  if (!s) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): ruta vacia.');
  }
  if (/^(?:\/|\\|[a-zA-Z]:|[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)/.test(s)) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): ruta absoluta o esquema no permitido ("' + s + '").');
  }
  const norm = s.replace(/\\/g, '/');
  const segs = norm.split('/');
  const limpios = [];
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    if (!seg || seg === '.' || seg === '..' || seg.indexOf('..') >= 0) {
      throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): segmento invalido o traversal ("' + s + '").');
    }
    limpios.push(seg);
  }
  return limpios.join('/');
}

function validarSegmentoIdentificadorSeguro_(raw, campoNombre) {
  const campo = String(campoNombre || 'id');
  if (typeof raw !== 'string') {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): debe ser cadena de texto.');
  }
  if (CONTROL_CHARS_RE.test(raw)) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): contiene caracteres de control.');
  }
  const s = raw.trim();
  if (!s) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): valor vacio.');
  }
  if (s.indexOf('..') >= 0 || s.indexOf('/') >= 0 || s.indexOf('\\') >= 0 || s.indexOf(':') >= 0) {
    throw new Error('RUTA_INSEGURA_DETECTADA (' + campo + '): "' + s + '"');
  }
  return s;
}

function esUrlAudioSegura_(urlRaw) {
  if (typeof urlRaw !== 'string') return false;
  if (CONTROL_CHARS_RE.test(urlRaw)) return false;
  const u = urlRaw.trim();
  if (!u) return false;
  if (/(^|[\\/])\.\.([\\/]|$)/.test(u)) return false;
  if (/^(https:\/\/|blob:|data:audio\/)/i.test(u)) return true;
  try {
    sanearRutaRelativaSeguraPiro(u, 'audio_url');
    return true;
  } catch (e) {
    return false;
  }
}

function extraerVoiceIdFicha_(ficha) {
  if (!ficha || typeof ficha !== 'object') return '';
  const idVoz = ficha.identidadVocal || {};
  const el = idVoz.vozMasterElevenLabs || idVoz.elevenlabs || {};
  return String(
    el.voice_id || el.voiceId ||
    idVoz.voice_id || idVoz.voiceId ||
    ficha.voice_id || ficha.voiceId || ficha.elevenlabsVoiceId || ''
  ).trim();
}

function extraerHablanteLimpiado_(obj, permitirActor) {
  if (!obj || typeof obj !== 'object') return { valor: '' };
  const candidatos = permitirActor
    ? [obj.personajeId, obj.personaje, obj.hablante, obj.actor]
    : [obj.personajeId, obj.personaje, obj.hablante];
  for (let i = 0; i < candidatos.length; i++) {
    if (candidatos[i] === undefined || candidatos[i] === null) continue;
    const s = String(candidatos[i]).trim();
    if (!HABLANTE_VACIO_SET[s.toLowerCase()]) return { valor: s };
  }
  return { valor: '' };
}

function normalizarIdiomaSufijo_(sufRaw) {
  const s = String(sufRaw || '').trim().toLowerCase();
  if (!s || s === 'es' || s === '_es') return { suf: '', codigo: 'es' };
  const limpio = s[0] === '_' ? s.slice(1) : s;
  if (!/^[a-z]{2}(?:-[a-z]{2})?$/.test(limpio)) {
    throw new Error('IDIOMA_SUFIJO_INVALIDO: "' + sufRaw + '"');
  }
  return { suf: '_' + limpio, codigo: limpio };
}

function validarMarcasVozRecibo_(marcasRaw, duracionMaxSeg, mapaPersonajes) {
  if (!Array.isArray(marcasRaw) || marcasRaw.length === 0) {
    return { ok: false, motivos: ['RECIBO_SIN_MARCAS_VOZ_MASTER'], hablantesDesconocidos: [] };
  }
  const motivos = [];
  const hablantesDesconocidos = [];
  const durMax = Number(duracionMaxSeg) || 0;

  for (let mi = 0; mi < marcasRaw.length; mi++) {
    const mk = marcasRaw[mi];
    if (!mk || typeof mk !== 'object') {
      motivos.push('MARCAS_VOZ_VACIAS_O_INVALIDAS (indice=' + mi + ')');
      continue;
    }
    const tRaw = mk.t !== undefined ? mk.t : (mk.t0 !== undefined ? mk.t0 : mk.tiempo);
    if (!esNumeroEstricto_(tRaw) || Number(tRaw) < 0) {
      motivos.push('MARCAS_VOZ_VACIAS_O_INVALIDAS (sin tiempo valido en indice=' + mi + ')');
      continue;
    }
    const tVal = Number(tRaw);
    const tFinVal = esNumeroEstricto_(mk.t1) ? Number(mk.t1) : tVal;
    const contenido = String(
      mk.w !== undefined ? mk.w : (
        mk.palabra !== undefined ? mk.palabra : (
          mk.texto !== undefined ? mk.texto : (
            mk.visema !== undefined ? mk.visema : (
              mk.fonema !== undefined ? mk.fonema : (mk.char !== undefined ? mk.char : '')
            )
          )
        )
      )
    ).trim();
    if (!contenido) {
      motivos.push('MARCAS_VOZ_VACIAS_O_INVALIDAS (sin contenido util en indice=' + mi + ')');
      continue;
    }
    if (durMax > 0 && (tVal > durMax + 0.05 || tFinVal > durMax + 0.05 || tFinVal < tVal)) {
      motivos.push('MARCA_VOZ_FUERA_DE_DURACION (indice=' + mi + ', t=' + tVal + 's > dur=' + durMax + 's)');
    }
    if (mapaPersonajes) {
      const pjMk = extraerHablanteLimpiado_(mk, true).valor;
      if (pjMk && (!Object.prototype.hasOwnProperty.call(mapaPersonajes, pjMk) || !mapaPersonajes[pjMk])) {
        hablantesDesconocidos.push({ hablante: pjMk, indiceMarca: mi });
      }
    }
  }

  if (hablantesDesconocidos.length > 0) {
    motivos.push('HABLANTE_DESCONOCIDO_EN_RECIBO (' + hablantesDesconocidos.map(function(x) { return x.hablante; }).join(',') + ')');
  }
  return {
    ok: motivos.length === 0,
    motivos: motivos,
    hablantesDesconocidos: hablantesDesconocidos
  };
}

// -----------------------------------------------------------------------------
// PILAR 1 · IDENTIDAD VOCAL DUAL ATADA AL MOLDE (BORRADOR <-> ELEVENLABS)
// -----------------------------------------------------------------------------
export function crearIdentidadVocalPiro(cfg, fichaRaizOpt) {
  const c = cfg || {};
  const fr = fichaRaizOpt || {};
  const bor = c.vozBorrador || {};
  const el = c.vozMasterElevenLabs || c.elevenlabs || {};
  const vid = String(
    el.voice_id || el.voiceId || c.voice_id || c.voiceId || fr.voice_id || fr.voiceId || ''
  ).trim();

  return {
    idioma: String(c.idioma || fr.idioma || 'es-CO'),
    acentoRegional: String(c.acentoRegional || fr.acentoRegional || 'colombia_neutro'),
    vozBorrador: {
      proveedor: String(bor.proveedor || 'edge_tts_gratis'),
      vozId: String(bor.vozId || 'es-CO-SalomeNeural'),
      velocidad: esNumeroEstricto_(bor.velocidad) ? Number(bor.velocidad) : 1.0,
      tono: esNumeroEstricto_(bor.tono) ? Number(bor.tono) : 0
    },
    vozMasterElevenLabs: {
      proveedor: 'elevenlabs_api',
      voice_id: vid,
      model_id: String(el.model_id || el.modelId || 'eleven_multilingual_v2'),
      modo: String(el.modo || 'tts_con_timestamps'),
      with_timestamps: el.with_timestamps !== false,
      voice_settings: {
        stability: clamp_(esNumeroEstricto_(el.stability) ? Number(el.stability) : 0.42, 0, 1),
        similarity_boost: clamp_(esNumeroEstricto_(el.similarity_boost) ? Number(el.similarity_boost) : 0.80, 0, 1),
        style: clamp_(esNumeroEstricto_(el.style) ? Number(el.style) : 0.35, 0, 1),
        use_speaker_boost: el.use_speaker_boost !== false
      }
    }
  };
}

export function resolverVozPersonajePiro(fichaPersonaje, modo) {
  const f = fichaPersonaje || {};
  const idVoz = crearIdentidadVocalPiro(f.identidadVocal || {}, f);
  const esMaster = String(modo || 'borrador').trim().toLowerCase() === 'master';

  if (!esMaster) {
    return {
      modo: 'borrador',
      tipoPistaAuditor: 'voz_borrador_gratuita',
      personajeId: String(f.id || 'personaje'),
      proveedor: idVoz.vozBorrador.proveedor,
      vozId: idVoz.vozBorrador.vozId,
      velocidad: idVoz.vozBorrador.velocidad,
      tono: idVoz.vozBorrador.tono,
      listoParaMaster: Boolean(idVoz.vozMasterElevenLabs.voice_id)
    };
  }

  const el = idVoz.vozMasterElevenLabs;
  if (!el.voice_id) {
    throw new Error('FALTA_ELEVENLABS_VOICE_ID: el personaje "' + (f.id || 'sin_id') + '" no tiene voice_id asignado para master.');
  }
  return {
    modo: 'master',
    tipoPistaAuditor: el.modo === 'speech_to_speech' ? 'elevenlabs_s2s' : 'elevenlabs_actuada',
    personajeId: String(f.id || 'personaje'),
    proveedor: 'elevenlabs_api',
    voice_id: el.voice_id,
    model_id: el.model_id,
    with_timestamps: el.with_timestamps,
    voice_settings: Object.assign({}, el.voice_settings)
  };
}

export function auditarElencoVocesUnicasPiro(listaPersonajes) {
  const lista = Array.isArray(listaPersonajes) ? listaPersonajes : [];
  const mapaVoice = {};
  const faltantes = [];
  const duplicados = [];

  for (let i = 0; i < lista.length; i++) {
    const p = lista[i] || {};
    if (p.mudo === true) continue;
    const id = String(p.id || ('pj_' + i));
    const vid = extraerVoiceIdFicha_(p);
    if (!vid) {
      faltantes.push(id);
    } else if (mapaVoice[vid] && mapaVoice[vid] !== id) {
      duplicados.push({ voice_id: vid, personajes: [mapaVoice[vid], id] });
    } else {
      mapaVoice[vid] = id;
    }
  }

  return {
    ok: faltantes.length === 0 && duplicados.length === 0,
    totalPersonajesAuditados: lista.length,
    vocesUnicasAsignadas: Object.keys(mapaVoice).length,
    faltantesVoiceId: faltantes,
    colisionesVoiceId: duplicados
  };
}

/**
 * Validacion de formato + verificacion real de bytes, SHA-256, encabezado de
 * audio decodificable, coincidencia de duracion real (<= 0.15s) y validez de
 * marcas de voz dentro de la duracion real.
 */
export function validarReciboAudioMasterPiro(recibo, ctx) {
  const r = recibo || {};
  const c = ctx || {};
  const motivos = [];
  const tolDurSeg = esNumeroEstricto_(c.toleranciaDuracionSeg) ? Math.max(0.01, Number(c.toleranciaDuracionSeg)) : 0.15;

  const urlNueva = String(r.audio_url || '').trim();
  const urlBorrador = String(c.audioBorradorPrevio || '').trim();
  if (!esUrlAudioSegura_(urlNueva)) {
    motivos.push('AUDIO_URL_MASTER_INVALIDA_O_INSEGURA');
  } else if (urlBorrador && urlNueva === urlBorrador) {
    motivos.push('AUDIO_URL_REUTILIZA_BORRADOR');
  }

  const durRaw = r.duracion !== undefined ? r.duracion : r.duracionSeg;
  const durDeclValida = esNumeroEstricto_(durRaw) && Number(durRaw) > 0;
  if (!durDeclValida) {
    motivos.push('DURACION_MASTER_INVALIDA (' + String(durRaw) + ')');
  }

  const bytesRaw = r.bytes !== undefined ? r.bytes : r.tamanoBytes;
  if (!esNumeroEstricto_(bytesRaw) || Number(bytesRaw) <= 0 || !Number.isInteger(Number(bytesRaw))) {
    motivos.push('BYTES_MASTER_INVALIDOS (' + String(bytesRaw) + ')');
  }

  const sha = String(r.checksum || r.sha256 || '').trim().toLowerCase();
  if (!esSha256Valido_(sha)) {
    motivos.push('CHECKSUM_SHA256_MASTER_INVALIDO');
  }

  const vidRec = String(r.voice_id || r.voiceId || '').trim();
  const vidEsp = String(c.voiceIdEsperado || '').trim();
  if (!vidRec) {
    motivos.push('RECIBO_SIN_VOICE_ID');
  } else if (vidEsp && vidRec !== vidEsp) {
    motivos.push('RECIBO_VOICE_ID_NO_COINCIDE (recibido=' + vidRec + ', esperado=' + vidEsp + ')');
  }

  const idiomaEsp = String(c.idiomaCodigoEsperado || 'es').trim().toLowerCase();
  const idiomaRecRaw = r.idioma !== undefined ? r.idioma : r.idiomaSufijo;
  if (idiomaRecRaw !== undefined && String(idiomaRecRaw).trim() !== '') {
    const idRecClean = String(idiomaRecRaw).trim().toLowerCase().replace(/^_/, '').split('-')[0];
    if (idRecClean !== idiomaEsp) {
      motivos.push('RECIBO_IDIOMA_NO_COINCIDE (recibido=' + idRecClean + ', esperado=' + idiomaEsp + ')');
    }
  }

  // Verificacion real de bytes, SHA-256 y duracion real decodificada del audio
  const bytesBin = normalizarABytes_(r.datosBytes !== undefined ? r.datosBytes : r.bytesData);
  let bytesVerificadosRealmente = false;
  let bytesCalculados = null;
  let sha256Calculado = null;
  let duracionRealSeg = null;

  if (r._errorLecturaArtefacto) {
    motivos.push('ERROR_LECTURA_ARTEFACTO_MASTER (' + String(r._errorLecturaArtefacto) + ')');
  } else if (r._artefactoNoEncontrado === true) {
    motivos.push('ARTEFACTO_MASTER_NO_ENCONTRADO_O_VACIO');
  } else if (bytesBin) {
    bytesCalculados = bytesBin.length;
    sha256Calculado = calcularSha256BytesPiro(bytesBin);
    if (bytesCalculados <= 0) {
      motivos.push('ARTEFACTO_MASTER_VACIO_0_BYTES');
    } else {
      if (esNumeroEstricto_(bytesRaw) && bytesCalculados !== Number(bytesRaw)) {
        motivos.push('BYTES_REALES_NO_COINCIDEN (real=' + bytesCalculados + ', declarado=' + bytesRaw + ')');
      }
      if (esSha256Valido_(sha) && sha256Calculado !== sha) {
        motivos.push('SHA256_REAL_NO_COINCIDE');
      }
      const inspAudio = inspeccionarDuracionAudioRealPiro(bytesBin, {
        duracionDecodificadaSeg: r._duracionDecodificadaHost,
        formatoDecodificado: r._formatoDecodificadoHost
      });
      if (!inspAudio.ok) {
        motivos.push(inspAudio.motivo || 'AUDIO_NO_DECODIFICABLE');
      } else {
        duracionRealSeg = inspAudio.duracionSeg;
        if (durDeclValida && Math.abs(duracionRealSeg - Number(durRaw)) > tolDurSeg) {
          motivos.push('DURACION_REAL_NO_COINCIDE (real=' + duracionRealSeg + 's, declarada=' + Number(durRaw) + 's)');
        }
      }
    }
  } else if (c.exigirBytesReales !== false) {
    motivos.push('FALTA_VERIFICACION_REAL_BYTES_MASTER');
  }

  // Validar marcas_voz (tiempo >= 0, contenido no vacio, <= duracionReal/declarada, hablante conocido)
  const durRefMarcas = duracionRealSeg !== null ? duracionRealSeg : (durDeclValida ? Number(durRaw) : 0);
  let hablantesDesconocidosRecibo = [];
  if (c.exigirMarcasVozNuevas === true || Array.isArray(r.marcas_voz)) {
    const valMarcas = validarMarcasVozRecibo_(r.marcas_voz, durRefMarcas, c.mapaPersonajes);
    hablantesDesconocidosRecibo = valMarcas.hablantesDesconocidos;
    if (!valMarcas.ok) {
      for (let vi = 0; vi < valMarcas.motivos.length; vi++) {
        if (motivos.indexOf(valMarcas.motivos[vi]) === -1) motivos.push(valMarcas.motivos[vi]);
      }
    }
  }

  if (bytesBin && motivos.length === 0) {
    bytesVerificadosRealmente = true;
  }

  const durFinal = duracionRealSeg !== null ? duracionRealSeg : (durDeclValida ? Number(durRaw) : 0);

  return {
    ok: motivos.length === 0,
    formatoValido: motivos.filter(function(m) { return m !== 'FALTA_VERIFICACION_REAL_BYTES_MASTER'; }).length === 0,
    bytesVerificadosRealmente: bytesVerificadosRealmente,
    audio_url: urlNueva,
    duracion: durFinal,
    duracionRealSeg: duracionRealSeg,
    bytes: bytesCalculados !== null ? bytesCalculados : (esNumeroEstricto_(bytesRaw) ? Number(bytesRaw) : 0),
    checksum: sha256Calculado || sha,
    voice_id: vidRec,
    hablantesDesconocidosRecibo: hablantesDesconocidosRecibo,
    motivosFallo: motivos
  };
}

export async function verificarReciboAudioMasterRealPiro(recibo, ctx, adaptador) {
  const r = recibo || {};
  const leerFn = (typeof adaptador === 'function')
    ? adaptador
    : (adaptador && (adaptador.leerArtefacto || adaptador.verificarArtefacto || adaptador.leerArchivo));
  const decodFn = adaptador && typeof adaptador.decodificarDuracion === 'function' ? adaptador.decodificarDuracion : null;

  if (typeof leerFn !== 'function') {
    return {
      ok: false,
      bytesVerificadosRealmente: false,
      motivosFallo: ['FALTA_ADAPTADOR_VERIFICACION_ARTEFACTO']
    };
  }
  const url = String(r.audio_url || '').trim();
  if (!esUrlAudioSegura_(url)) {
    return validarReciboAudioMasterPiro(r, Object.assign({}, ctx, { exigirBytesReales: true }));
  }
  let rawBytes = null;
  try {
    const resp = await leerFn(url, r, ctx);
    rawBytes = normalizarABytes_(resp);
  } catch (err) {
    return {
      ok: false,
      bytesVerificadosRealmente: false,
      audio_url: url,
      motivosFallo: ['ERROR_LECTURA_ARTEFACTO_MASTER: ' + String(err && err.message ? err.message : err)]
    };
  }
  if (!rawBytes || rawBytes.length === 0) {
    return {
      ok: false,
      bytesVerificadosRealmente: false,
      audio_url: url,
      motivosFallo: ['ARTEFACTO_MASTER_NO_ENCONTRADO_O_VACIO']
    };
  }
  const reciboReal = Object.assign({}, r, { datosBytes: rawBytes });
  if (decodFn) {
    try {
      const durExt = await decodFn(rawBytes, url, reciboReal);
      if (esNumeroEstricto_(durExt) && Number(durExt) > 0) {
        reciboReal._duracionDecodificadaHost = Number(durExt);
      }
    } catch (e) {
      // Si el decodificador externo falla, inspeccionarDuracionAudioRealPiro evaluara RIFF/WAV nativo
    }
  }
  return validarReciboAudioMasterPiro(reciboReal, Object.assign({}, ctx, { exigirBytesReales: true }));
}

export function sustituirVocesGuionPiro(proyecto, personajesPorId, modoDestino, opts) {
  const o = opts || {};
  const modoNorm = String(modoDestino || 'master').trim().toLowerCase();
  const modo = (modoNorm === 'borrador') ? 'borrador' : 'master';
  const idInfo = normalizarIdiomaSufijo_(o.idiomaSufijo || '');
  const suf = idInfo.suf;
  const idiomaCod = idInfo.codigo;
  const audiosMasterMap = (o.audiosMasterGenerados && typeof o.audiosMasterGenerados === 'object') ? o.audiosMasterGenerados : null;
  const lanzarError = o.lanzarError !== false;
  const exigirBytesReales = o.exigirBytesReales !== false;

  const clon = clonarProfundo_(proyecto || {});
  const mapaPj = personajesPorId || {};
  const hablantesDesconocidos = [];
  const idsActivos = new Set();

  const registrarHablante = function(idRaw, ubicacion) {
    const id = String(idRaw || '').trim();
    if (!id || HABLANTE_VACIO_SET[id.toLowerCase()]) {
      hablantesDesconocidos.push({ hablante: '(vacio)', ubicacion: ubicacion });
      return null;
    }
    if (!Object.prototype.hasOwnProperty.call(mapaPj, id) || !mapaPj[id]) {
      hablantesDesconocidos.push({ hablante: id, ubicacion: ubicacion });
      return null;
    }
    idsActivos.add(id);
    return id;
  };

  if (clon.audio && Array.isArray(clon.audio.voces)) {
    for (let i = 0; i < clon.audio.voces.length; i++) {
      const v = clon.audio.voces[i] || {};
      registrarHablante(extraerHablanteLimpiado_(v, true).valor, 'audio.voces[' + i + ']');
    }
  }
  if (Array.isArray(clon.escenas)) {
    const kMarcas = 'marcas_voz' + suf;
    for (let ei = 0; ei < clon.escenas.length; ei++) {
      const esc = clon.escenas[ei] || {};
      const tieneDialogosNoVacios = Array.isArray(esc.dialogos) && esc.dialogos.length > 0;
      const hEsc = extraerHablanteLimpiado_(esc, true);
      const tieneContenidoVocalEsc = Boolean(
        hEsc.valor ||
        esc['audio_url' + suf] || (suf === '' && esc.audio_url) ||
        esc['texto' + suf] || (suf === '' && esc.texto)
      );

      if (!esc.sinDialogo && (hEsc.valor || (!tieneDialogosNoVacios && tieneContenidoVocalEsc))) {
        registrarHablante(hEsc.valor, 'escenas[' + ei + ']');
      }
      if (tieneDialogosNoVacios) {
        for (let di = 0; di < esc.dialogos.length; di++) {
          const dg = esc.dialogos[di] || {};
          registrarHablante(extraerHablanteLimpiado_(dg, true).valor || hEsc.valor, 'escenas[' + ei + '].dialogos[' + di + ']');
        }
      }
      const marcas = Array.isArray(esc[kMarcas]) ? esc[kMarcas] : (suf === '' && Array.isArray(esc.marcas_voz) ? esc.marcas_voz : null);
      if (marcas) {
        for (let mi = 0; mi < marcas.length; mi++) {
          const mk = marcas[mi] || {};
          const hMk = extraerHablanteLimpiado_(mk, true);
          if (hMk.valor || !hEsc.valor) {
            registrarHablante(hMk.valor || hEsc.valor, 'escenas[' + ei + '].' + kMarcas + '[' + mi + ']');
          }
        }
      }
    }
  }

  if (hablantesDesconocidos.length > 0) {
    const errMsg = 'HABLANTE_DESCONOCIDO_EN_GUION: ' + JSON.stringify(hablantesDesconocidos);
    if (lanzarError) throw new Error(errMsg);
    return {
      version: PIRO_ARQUITECTURA_PROD_VERSION,
      ok: false,
      error: errMsg,
      hablantesDesconocidos: hablantesDesconocidos,
      proyecto: clon,
      modoAplicado: modo,
      listoParaExportarMaster: false,
      pistasPlanificadas: 0,
      pistasConAudioMasterListo: 0,
      pistasPendientesSintesis: 0,
      recibosRechazados: []
    };
  }

  const fichasActivas = idsActivos.size
    ? Array.from(idsActivos).map(function(id) { return mapaPj[id]; })
    : Object.keys(mapaPj).map(function(k) { return mapaPj[k]; });
  const audVoces = auditarElencoVocesUnicasPiro(fichasActivas);
  if (modo === 'master' && !audVoces.ok) {
    const errMsg = 'AUDITORIA_VOCES_MASTER_FALLIDA: faltantes=[' + audVoces.faltantesVoiceId.join(',') + '] colisiones=' + JSON.stringify(audVoces.colisionesVoiceId);
    if (lanzarError) throw new Error(errMsg);
    return {
      version: PIRO_ARQUITECTURA_PROD_VERSION,
      ok: false,
      error: errMsg,
      auditoriaVoces: audVoces,
      proyecto: clon,
      modoAplicado: modo,
      listoParaExportarMaster: false,
      pistasPlanificadas: 0,
      pistasConAudioMasterListo: 0,
      pistasPendientesSintesis: 0,
      recibosRechazados: []
    };
  }

  let pistasPlanificadas = 0;
  let pistasConAudioMasterListo = 0;
  let pistasPendientesSintesis = 0;
  let pistasPendientesVerificacionBytes = 0;
  let escenasActualizadas = 0;
  const recibosRechazados = [];

  const buscarYValidarReciboMaster = function(clavesExactas, ctxVal, ubicacion) {
    if (!audiosMasterMap) return { encontrado: false, valido: false, soloFaltaBytes: false };
    for (let ci = 0; ci < clavesExactas.length; ci++) {
      const k = clavesExactas[ci];
      if (!k || !Object.prototype.hasOwnProperty.call(audiosMasterMap, k)) continue;
      const rawEntry = audiosMasterMap[k];
      if (!rawEntry || typeof rawEntry !== 'object') continue;
      const val = validarReciboAudioMasterPiro(rawEntry, Object.assign({}, ctxVal, {
        mapaPersonajes: mapaPj,
        exigirBytesReales: exigirBytesReales
      }));
      if (val.ok) {
        return { encontrado: true, valido: true, soloFaltaBytes: false, clave: k, entry: rawEntry, validado: val };
      }
      const soloFaltaBytes = (val.motivosFallo.length === 1 && val.motivosFallo[0] === 'FALTA_VERIFICACION_REAL_BYTES_MASTER');
      recibosRechazados.push({ ubicacion: ubicacion, clave: k, motivos: val.motivosFallo });
      return { encontrado: true, valido: false, soloFaltaBytes: soloFaltaBytes, clave: k, entry: rawEntry, validado: val };
    }
    return { encontrado: false, valido: false, soloFaltaBytes: false };
  };

  const aplicarSobrePista = function(item, pjId, res, clavesAudio, ubicacion) {
    pistasPlanificadas++;
    if (modo === 'borrador') {
      item.tipo = res.tipoPistaAuditor;
      item.proveedor = res.proveedor;
      item.voice_id = res.vozId;
      item.voiceId = res.vozId;
      item.estado_audio = 'audio_borrador';
      item.plan_sintesis = { modo: 'borrador', idioma: idiomaCod, personajeId: pjId, proveedor: res.proveedor, voice_id: res.vozId };
      return;
    }

    const urlBorrPrev = (item.estado_audio !== 'audio_master_listo') ? String(item.audio_url || '') : '';
    item.plan_sintesis = {
      modo: 'master',
      idioma: idiomaCod,
      personajeId: pjId,
      proveedor: 'elevenlabs_api',
      voice_id: res.voice_id,
      model_id: res.model_id,
      with_timestamps: res.with_timestamps,
      voice_settings: clonarProfundo_(res.voice_settings),
      audio_borrador_previo: urlBorrPrev
    };

    const rec = buscarYValidarReciboMaster(clavesAudio, {
      audioBorradorPrevio: urlBorrPrev,
      voiceIdEsperado: res.voice_id,
      idiomaCodigoEsperado: idiomaCod
    }, ubicacion);

    if (rec.valido) {
      item.tipo = res.tipoPistaAuditor;
      item.proveedor = 'elevenlabs_api';
      item.voice_id = res.voice_id;
      item.voiceId = res.voice_id;
      item.model_id = res.model_id;
      item.with_timestamps = res.with_timestamps;
      item.voice_settings = clonarProfundo_(res.voice_settings);
      item.audio_url = rec.validado.audio_url;
      item.duracionSeg = rec.validado.duracion;
      item.audio_bytes = rec.validado.bytes;
      item.audio_checksum = rec.validado.checksum;
      item.bytes_verificados_realmente = rec.validado.bytesVerificadosRealmente;
      item.estado_audio = 'audio_master_listo';
      // Reemplazar o limpiar visemas del borrador para que no sobrevivan desincronizados
      if (Array.isArray(rec.entry.visemas)) item.visemas = clonarProfundo_(rec.entry.visemas);
      else if (Array.isArray(item.visemas)) item.visemas = [];
      pistasConAudioMasterListo++;
    } else if (rec.soloFaltaBytes) {
      item.estado_audio = 'pendiente_verificacion_bytes_master';
      item.bytes_verificados_realmente = false;
      item.tipo = 'voz_borrador_gratuita';
      pistasPendientesVerificacionBytes++;
    } else {
      item.estado_audio = 'pendiente_sintesis_master';
      item.bytes_verificados_realmente = false;
      item.tipo = 'voz_borrador_gratuita';
      pistasPendientesSintesis++;
    }
  };

  if (clon.audio && Array.isArray(clon.audio.voces)) {
    for (let i = 0; i < clon.audio.voces.length; i++) {
      const v = clon.audio.voces[i];
      const pjId = extraerHablanteLimpiado_(v, true).valor;
      const res = resolverVozPersonajePiro(mapaPj[pjId], modo);
      const clavesV = suf
        ? [v.id ? (v.id + suf) : null, 'voz_' + i + suf, pjId + ':' + i + suf]
        : [v.id, 'voz_' + i, pjId + ':' + i];
      aplicarSobrePista(v, pjId, res, clavesV, 'audio.voces[' + i + ']');
    }
  }

  if (Array.isArray(clon.escenas)) {
    const kAudioUrl = 'audio_url' + suf;
    const kMarcas = 'marcas_voz' + suf;
    const kVisemas = 'visemas' + suf;
    const kDur = 'duracion' + suf;
    const kPlan = 'plan_sintesis' + suf;
    const kEstado = 'estado_audio' + suf;
    const kSha = 'audio_checksum' + suf;
    const kBytes = 'audio_bytes' + suf;
    const kVerif = 'bytes_verificados_realmente' + suf;

    for (let ei = 0; ei < clon.escenas.length; ei++) {
      const esc = clon.escenas[ei] || {};
      let tocoEscena = false;
      const tieneDialogosNoVacios = Array.isArray(esc.dialogos) && esc.dialogos.length > 0;
      const pjEsc = extraerHablanteLimpiado_(esc, true).valor;
      const escKey = String(esc.id || ('escena_' + ei));
      let escenaYaSintetizadaMaster = false;
      let resEscCache = null;

      if (!esc.sinDialogo && pjEsc && !tieneDialogosNoVacios) {
        const resEsc = resolverVozPersonajePiro(mapaPj[pjEsc], modo);
        resEscCache = resEsc;
        pistasPlanificadas++;
        if (modo === 'borrador') {
          esc[kPlan] = { modo: 'borrador', idioma: idiomaCod, personajeId: pjEsc, proveedor: resEsc.proveedor, voice_id: resEsc.vozId };
          esc[kEstado] = 'audio_borrador';
        } else {
          const urlBorrEsc = (esc[kEstado] !== 'audio_master_listo') ? String(esc[kAudioUrl] || '') : '';
          esc[kPlan] = {
            modo: 'master',
            idioma: idiomaCod,
            personajeId: pjEsc,
            proveedor: 'elevenlabs_api',
            voice_id: resEsc.voice_id,
            model_id: resEsc.model_id,
            with_timestamps: resEsc.with_timestamps,
            voice_settings: clonarProfundo_(resEsc.voice_settings),
            audio_borrador_previo: urlBorrEsc
          };
          const clavesEsc = suf ? [escKey + suf, 'escena_' + ei + suf] : [escKey, 'escena_' + ei];
          const exigirMarcas = esc.sinLipSync !== true;
          const recEsc = buscarYValidarReciboMaster(clavesEsc, {
            audioBorradorPrevio: urlBorrEsc,
            voiceIdEsperado: resEsc.voice_id,
            idiomaCodigoEsperado: idiomaCod,
            exigirMarcasVozNuevas: exigirMarcas
          }, 'escenas[' + ei + ']' + suf);

          if (recEsc.valido) {
            esc[kAudioUrl] = recEsc.validado.audio_url;
            esc[kDur] = recEsc.validado.duracion;
            esc[kSha] = recEsc.validado.checksum;
            esc[kBytes] = recEsc.validado.bytes;
            esc[kVerif] = recEsc.validado.bytesVerificadosRealmente;
            if (Array.isArray(recEsc.entry.marcas_voz)) {
              esc[kMarcas] = clonarProfundo_(recEsc.entry.marcas_voz);
            }
            // Reemplazar o limpiar visemas antiguos del borrador para evitar desincronizacion
            if (Array.isArray(recEsc.entry.visemas)) {
              esc[kVisemas] = clonarProfundo_(recEsc.entry.visemas);
            } else if (Array.isArray(esc[kVisemas]) || (suf === '' && Array.isArray(esc.visemas))) {
              esc[kVisemas] = [];
            }
            esc[kEstado] = 'audio_master_listo';
            escenaYaSintetizadaMaster = true;
            pistasConAudioMasterListo++;
          } else if (recEsc.soloFaltaBytes) {
            esc[kEstado] = 'pendiente_verificacion_bytes_master';
            esc[kVerif] = false;
            pistasPendientesVerificacionBytes++;
          } else {
            esc[kEstado] = 'pendiente_sintesis_master';
            esc[kVerif] = false;
            pistasPendientesSintesis++;
          }
        }
        tocoEscena = true;
      }

      if (tieneDialogosNoVacios) {
        for (let di = 0; di < esc.dialogos.length; di++) {
          const dg = esc.dialogos[di] || {};
          const pjDg = extraerHablanteLimpiado_(dg, true).valor || pjEsc;
          const resDg = resolverVozPersonajePiro(mapaPj[pjDg], modo);
          const clavesDg = suf
            ? [dg.id ? (dg.id + suf) : null, escKey + ':dialogo_' + di + suf]
            : [dg.id, escKey + ':dialogo_' + di];
          aplicarSobrePista(dg, pjDg, resDg, clavesDg, 'escenas[' + ei + '].dialogos[' + di + ']' + suf);
          tocoEscena = true;
        }
      }

      const marcas = Array.isArray(esc[kMarcas]) ? esc[kMarcas] : (suf === '' && Array.isArray(esc.marcas_voz) ? esc.marcas_voz : null);
      if (marcas) {
        for (let mi = 0; mi < marcas.length; mi++) {
          const mk = marcas[mi] || {};
          const pjMk = extraerHablanteLimpiado_(mk, true).valor || pjEsc;
          if (!pjMk || !mapaPj[pjMk]) continue;
          const resMk = (pjMk === pjEsc && resEscCache) ? resEscCache : resolverVozPersonajePiro(mapaPj[pjMk], modo);
          if (mk.sintesisIndependiente === true || (!pjEsc && !tieneDialogosNoVacios)) {
            const clavesMk = suf
              ? [mk.id ? (mk.id + suf) : null, escKey + ':marca_' + mi + suf]
              : [mk.id, escKey + ':marca_' + mi];
            aplicarSobrePista(mk, pjMk, resMk, clavesMk, 'escenas[' + ei + '].' + kMarcas + '[' + mi + ']');
          } else {
            mk.voice_id = modo === 'master' ? resMk.voice_id : resMk.vozId;
            mk.estado_audio = modo === 'borrador'
              ? 'audio_borrador'
              : (escenaYaSintetizadaMaster ? 'audio_master_listo' : esc[kEstado]);
          }
          tocoEscena = true;
        }
      }

      if (tocoEscena) escenasActualizadas++;
    }
  }

  const todosMastersListos = (modo === 'master') &&
    (pistasPlanificadas > 0) &&
    (pistasPendientesSintesis === 0) &&
    (pistasPendientesVerificacionBytes === 0) &&
    (recibosRechazados.length === 0);

  clon.modoAuditoria = (modo === 'borrador') ? 'borrador' : 'master';
  clon.estadoSintesisMaster = (modo === 'borrador')
    ? 'borrador'
    : (todosMastersListos
        ? 'audio_master_listo'
        : (pistasPendientesVerificacionBytes > 0 && pistasPendientesSintesis === 0
            ? 'pendiente_verificacion_bytes_master'
            : 'pendiente_sintesis_master'));

  return {
    version: PIRO_ARQUITECTURA_PROD_VERSION,
    ok: true,
    proyecto: clon,
    modoAplicado: modo,
    idiomaSufijo: suf,
    idiomaCodigo: idiomaCod,
    estadoSintesisMaster: clon.estadoSintesisMaster,
    listoParaExportarMaster: todosMastersListos,
    pistasPlanificadas: pistasPlanificadas,
    pistasSustituidas: pistasConAudioMasterListo,
    pistasConAudioMasterListo: pistasConAudioMasterListo,
    pistasPendientesSintesis: pistasPendientesSintesis,
    pistasPendientesVerificacionBytes: pistasPendientesVerificacionBytes,
    escenasActualizadas: escenasActualizadas,
    recibosRechazados: recibosRechazados,
    hablantesDesconocidos: [],
    auditoriaVoces: audVoces
  };
}

/**
 * Promocion asincrona verificada: SIEMPRE descarta cualquier `datosBytes` /
 * `bytesData` preinyectado en el recibo y obliga a recuperar el archivo real
 * desde `adaptadorArtefactos.leerArtefacto(url)` (garantiza lecturas > 0).
 */
export async function sustituirVocesGuionVerificadoPiro(proyecto, personajesPorId, modoDestino, opts) {
  const o = opts || {};
  const modoNorm = String(modoDestino || 'master').trim().toLowerCase();
  if (modoNorm === 'borrador' || !o.audiosMasterGenerados || typeof o.audiosMasterGenerados !== 'object') {
    return sustituirVocesGuionPiro(proyecto, personajesPorId, modoDestino, o);
  }

  const adapt = o.adaptadorArtefactos || o.leerArtefacto || o.verificarArtefacto;
  const leerFn = (typeof adapt === 'function')
    ? adapt
    : (adapt && (adapt.leerArtefacto || adapt.verificarArtefacto || adapt.leerArchivo));
  const decodFn = adapt && typeof adapt.decodificarDuracion === 'function' ? adapt.decodificarDuracion : null;

  if (typeof leerFn !== 'function') {
    throw new Error('FALTA_ADAPTADOR_VERIFICACION_ARTEFACTO: se requiere adaptadorArtefactos.leerArtefacto(url) para promocion master verificada.');
  }

  const mapaEnriquecido = {};
  const keys = Object.keys(o.audiosMasterGenerados);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const rec = o.audiosMasterGenerados[k];
    if (!rec || typeof rec !== 'object') continue;
    const copia = Object.assign({}, rec);
    // Eliminar cualquier binario preinyectado: obligar siempre lectura real del adaptador!
    delete copia.datosBytes;
    delete copia.bytesData;

    if (esUrlAudioSegura_(copia.audio_url)) {
      try {
        const resp = await leerFn(String(copia.audio_url).trim(), copia, { clave: k });
        const bin = normalizarABytes_(resp);
        if (bin && bin.length > 0) {
          copia.datosBytes = bin;
          if (decodFn) {
            try {
              const durExt = await decodFn(bin, String(copia.audio_url).trim(), copia);
              if (esNumeroEstricto_(durExt) && Number(durExt) > 0) {
                copia._duracionDecodificadaHost = Number(durExt);
              }
            } catch (e) {}
          }
        } else {
          copia._artefactoNoEncontrado = true;
        }
      } catch (err) {
        copia._errorLecturaArtefacto = String(err && err.message ? err.message : err);
      }
    }
    mapaEnriquecido[k] = copia;
  }

  return sustituirVocesGuionPiro(proyecto, personajesPorId, modoDestino, Object.assign({}, o, {
    audiosMasterGenerados: mapaEnriquecido,
    exigirBytesReales: true
  }));
}

// -----------------------------------------------------------------------------
// PILAR 3 · MOLDE UNICO, SILUETAS INFINITAS
// -----------------------------------------------------------------------------
export function normalizarPerfilSiluetaPiro(raw) {
  const r = raw || {};
  const alturaCm = clamp_(Number(r.alturaCm) || 170, 95, 240);
  const escalaEscena = Number((alturaCm / 170).toFixed(4));
  const lienzoW = Number(r.lienzoWidth) || 1000;
  const lienzoH = Number(r.lienzoHeight) || 1600;
  const ySueloPx = Number(r.ySueloPx) || Math.round(lienzoH * 0.9125);

  const anchoPunoMangaPx = Number(r.anchoPunoMangaPx) || Math.round(44 * clamp_(Number(r.contextura) || 1, 0.72, 1.45));
  const altoCabezaPx = Number(r.altoCabezaPx) || Math.round(290 * clamp_(Number(r.escalaCabeza) || 1, 0.78, 1.38));
  const grosorTintaPx = clamp_(Number(r.grosorTintaPx) || 5, 2, 12);

  return {
    version: PIRO_ARQUITECTURA_PROD_VERSION,
    moldeBase: 'bipedo_universal_piro_v2',
    pivotesContrato: PIVOTES_MOLDE_UNIVERSAL_BIPEDO.slice(),
    dimensionesLienzo: { width: lienzoW, height: lienzoH, ySueloPx: ySueloPx },
    proporciones: {
      alturaCm: alturaCm,
      escalaEscenaRelativa: escalaEscena,
      contextura: clamp_(Number(r.contextura) || 1.0, 0.70, 1.50),
      escalaCabeza: clamp_(Number(r.escalaCabeza) || 1.0, 0.78, 1.40),
      ratioTorsoPiernas: clamp_(Number(r.ratioTorsoPiernas) || 0.48, 0.38, 0.58),
      anchoHombrosRatio: clamp_(Number(r.anchoHombrosRatio) || 1.0, 0.75, 1.40)
    },
    calibracionAnatomica: {
      anchoPunoMangaPx: anchoPunoMangaPx,
      altoCabezaPx: altoCabezaPx,
      altoManoObjetivoMinPx: Math.round(altoCabezaPx * 0.28),
      altoManoObjetivoMaxPx: Math.round(altoCabezaPx * 0.48),
      altoPunoObjetivoMinPx: Math.round(altoCabezaPx * 0.20),
      altoPunoObjetivoMaxPx: Math.round(altoCabezaPx * 0.36),
      grosorTintaPx: grosorTintaPx
    },
    identidadVisual: {
      estiloGrafico: String(r.estiloGrafico || 'animacion_adulta_2d_limpia'),
      vestuario: String(r.vestuario || 'base'),
      paleta: Object.assign({ tinta: '#09111f' }, r.paleta || {})
    }
  };
}

// -----------------------------------------------------------------------------
// PILAR 2 · ELENCOS EMPAQUETADOS POR PRODUCCION (LIVIANO LOCAL + PURGA SEGURA)
// -----------------------------------------------------------------------------
function sanearMapaRutas_(mapaRaw, prefijoCampo) {
  const out = {};
  if (!mapaRaw || typeof mapaRaw !== 'object') return out;
  const keys = Object.keys(mapaRaw);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    out[k] = sanearRutaRelativaSeguraPiro(mapaRaw[k], prefijoCampo + '.' + k);
  }
  return out;
}

function sanearListaActivosConRutas_(listaRaw, nombreLista) {
  if (!Array.isArray(listaRaw)) return [];
  return listaRaw.map(function(item, idx) {
    const cop = clonarProfundo_(item);
    if (typeof cop === 'string') {
      if (CONTROL_CHARS_RE.test(cop) || cop.indexOf('/') >= 0 || cop.indexOf('\\') >= 0 || cop.indexOf('..') >= 0) {
        return sanearRutaRelativaSeguraPiro(cop, nombreLista + '[' + idx + ']');
      }
      return cop;
    }
    if (cop && typeof cop === 'object') {
      if (cop.ruta !== undefined) cop.ruta = sanearRutaRelativaSeguraPiro(cop.ruta, nombreLista + '[' + idx + '].ruta');
      if (cop.rutaDrive !== undefined) cop.rutaDrive = sanearRutaRelativaSeguraPiro(cop.rutaDrive, nombreLista + '[' + idx + '].rutaDrive');
    }
    return cop;
  });
}

export function crearPaqueteProduccionPiro(cfg) {
  const c = cfg || {};
  const idRaw = c.produccionId !== undefined ? c.produccionId : 'prod_nueva';
  const idValidado = validarSegmentoIdentificadorSeguro_(String(idRaw), 'produccionId');
  const id = idValidado.toLowerCase().replace(/[^a-z0-9_-]+/g, '_');
  if (!id) throw new Error('RUTA_INSEGURA_DETECTADA (produccionId): vacio tras normalizacion.');

  const regRaw = c.regionCultura !== undefined ? c.regionCultura : 'CO';
  const regValidada = validarSegmentoIdentificadorSeguro_(String(regRaw), 'regionCultura');
  const region = regValidada.toUpperCase().replace(/[^A-Z0-9_-]+/g, '');
  if (!region) throw new Error('RUTA_INSEGURA_DETECTADA (regionCultura): vacio tras normalizacion.');

  const personajesNorm = (Array.isArray(c.personajes) ? c.personajes : []).map(function(p, idx) {
    const pjId = validarSegmentoIdentificadorSeguro_(String(p.id || ('pj_' + idx)), 'personajes[' + idx + '].id');
    return {
      id: pjId,
      nombre: String(p.nombre || pjId),
      rol: String(p.rol || 'principal'),
      mudo: Boolean(p.mudo),
      silueta: normalizarPerfilSiluetaPiro(p.silueta || p),
      identidadVocal: crearIdentidadVocalPiro(p.identidadVocal || {}, p),
      rutasActivosDrive: sanearMapaRutas_(p.rutasActivosDrive, 'personajes[' + idx + '].rutasActivosDrive')
    };
  });

  return {
    schema_version: '1.2',
    version: PIRO_ARQUITECTURA_PROD_VERSION,
    produccionId: id,
    titulo: String(c.titulo || id),
    regionCultura: region,
    idiomaPrincipal: String(c.idiomaPrincipal || 'es-CO'),
    formato: String(c.formato || '9:16'),
    estado: String(c.estado || 'activa_local'),
    aisladoDeOtrasProducciones: true,
    creadoEn: String(c.creadoEn || new Date().toISOString()),
    elenco: clonarProfundo_(personajesNorm),
    props: sanearListaActivosConRutas_(c.props, 'props'),
    fondos: sanearListaActivosConRutas_(c.fondos, 'fondos'),
    posesExtra: clonarProfundo_(c.posesExtra || {}),
    episodios: sanearListaActivosConRutas_(c.episodios, 'episodios'),
    historialHuellas: Array.isArray(c.historialHuellas) ? clonarProfundo_(c.historialHuellas) : []
  };
}

export function calcularHuellaPaquetePiro(pq) {
  const p = pq || {};
  const elencoOrdenado = (Array.isArray(p.elenco) ? p.elenco : []).slice().sort(function(a, b) {
    const ia = String((a && a.id) || ''), ib = String((b && b.id) || '');
    return ia < ib ? -1 : (ia > ib ? 1 : 0);
  });
  const canon = serializarCanonico_({
    schema_version: p.schema_version || '1.2',
    produccionId: p.produccionId || '',
    titulo: p.titulo || '',
    regionCultura: p.regionCultura || '',
    idiomaPrincipal: p.idiomaPrincipal || '',
    formato: p.formato || '',
    elenco: elencoOrdenado,
    props: p.props || [],
    fondos: p.fondos || [],
    posesExtra: p.posesExtra || {},
    episodios: p.episodios || [],
    historialHuellas: p.historialHuellas || []
  });
  return calcularSha256BytesPiro(canon);
}

/**
 * Evalua la compuerta de archivo en Drive.
 * Politica de seguridad v1.5:
 *   - La llamada directa (`generarManifiestoArchivoDrivePiro`) actua como
 *     prechequeo sincronico y SIEMPRE devuelve `listoParaPurgaLocal: false`
 *     (`REQUIERE_VERIFICACION_REMOTA_ACTIVA`), impidiendo que un llamador
 *     autorice purga local con objetos fabricados en memoria.
 *   - La autorizacion `listoParaPurgaLocal: true` se emite EXCLUSIVAMENTE desde
 *     `verificarRespaldoYAutorizarPurgaDrivePiro()` tras leer cada archivo real
 *     de `inventarioLocal` desde Drive (sin rutas duplicadas y verificando
 *     bytes reales para cada ruta exacta), recalcular el checksum SHA-256 real
 *     del manifiesto sobre los archivos verificados y restaurar/parsear el
 *     paquete desde una ruta segura verificada.
 */
export function generarManifiestoArchivoDrivePiro(paquete, respaldoOpt) {
  const pq = paquete || {};
  const r = respaldoOpt || {};
  const regLimpia = validarSegmentoIdentificadorSeguro_(String(pq.regionCultura || 'GEN'), 'regionCultura');
  const idLimpio = validarSegmentoIdentificadorSeguro_(String(pq.produccionId || 'prod'), 'produccionId');
  const carpetaRaiz = 'PIRO_Studio_Archivo/' + regLimpia + '/' + idLimpio;
  const audVoces = auditarElencoVocesUnicasPiro(pq.elenco || []);
  const huellaActual = calcularHuellaPaquetePiro(pq);

  const motivosBloqueoPurga = [];
  const provieneDeVerificadorActivo = Boolean(r[SELLO_VERIFICACION_DRIVE_INTERNO] === true);
  if (!provieneDeVerificadorActivo) {
    motivosBloqueoPurga.push('REQUIERE_VERIFICACION_REMOTA_ACTIVA');
  }

  const driveFolderId = String(r.driveFolderId || '').trim();
  if (!driveFolderId || CONTROL_CHARS_RE.test(driveFolderId) || driveFolderId.indexOf('..') >= 0 || driveFolderId.indexOf('/') >= 0 || driveFolderId.indexOf('\\') >= 0) {
    motivosBloqueoPurga.push('FALTA_DRIVE_FOLDER_ID_VALIDO');
  }

  const checksumManifest = String(r.checksumManifest || '').trim().toLowerCase();
  const checksumValido = esSha256Valido_(checksumManifest);
  if (!checksumValido) {
    motivosBloqueoPurga.push('FALTA_CHECKSUM_SHA256_MANIFIESTO');
  }

  const huellaVerif = String(r.huellaPaqueteVerificada || '').trim().toLowerCase();
  const huellaCoincide = Boolean(huellaVerif) && (huellaVerif === huellaActual);
  if (!huellaVerif) {
    motivosBloqueoPurga.push('FALTA_HUELLA_PAQUETE_VERIFICADA');
  } else if (!huellaCoincide) {
    motivosBloqueoPurga.push('PAQUETE_MODIFICADO_DESPUES_DEL_RESPALDO');
  }

  // 1. Inventario local OBLIGATORIO, no vacio, sin rutas duplicadas y con integridad completa
  const invLocal = Array.isArray(r.inventarioLocal) ? r.inventarioLocal : null;
  const mapaLocal = {};
  let archivosLocalesValidos = 0;
  let archivosLocalesCorruptos = 0;
  let rutasDuplicadasLocales = 0;

  if (!invLocal || invLocal.length === 0) {
    motivosBloqueoPurga.push('INVENTARIO_LOCAL_VACIO_O_FALTANTE');
  } else {
    for (let li = 0; li < invLocal.length; li++) {
      const loc = invLocal[li] || {};
      let rutaLoc = null;
      try {
        rutaLoc = sanearRutaRelativaSeguraPiro(loc.ruta, 'inventarioLocal[' + li + '].ruta');
      } catch (e) {
        archivosLocalesCorruptos++;
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(mapaLocal, rutaLoc)) {
        rutasDuplicadasLocales++;
        continue;
      }
      const shaOk = esSha256Valido_(loc.sha256);
      const bytesOk = esNumeroEstricto_(loc.bytes) && Number(loc.bytes) > 0 && Number.isInteger(Number(loc.bytes));
      if (!shaOk || !bytesOk) {
        archivosLocalesCorruptos++;
        continue;
      }
      mapaLocal[rutaLoc] = { sha256: String(loc.sha256).trim().toLowerCase(), bytes: Number(loc.bytes) };
      archivosLocalesValidos++;
    }
    if (rutasDuplicadasLocales > 0) {
      motivosBloqueoPurga.push('RUTAS_DUPLICADAS_EN_INVENTARIO_LOCAL (' + rutasDuplicadasLocales + ')');
    }
    if (archivosLocalesCorruptos > 0) {
      motivosBloqueoPurga.push('INVENTARIO_LOCAL_SIN_INTEGRIDAD (' + archivosLocalesCorruptos + ')');
    }
  }

  // 2. Inventario remoto sin duplicados y verificado archivo por archivo
  const invRemoto = Array.isArray(r.inventarioRemoto) ? r.inventarioRemoto : [];
  const mapaRemoto = {};
  let archivosRemotosValidos = 0;
  let rutasInsegurasRemotas = 0;
  let rutasDuplicadasRemotas = 0;
  let archivosRemotosCorruptos = 0;

  for (let i = 0; i < invRemoto.length; i++) {
    const it = invRemoto[i] || {};
    let rutaSeg = null;
    try {
      rutaSeg = sanearRutaRelativaSeguraPiro(it.ruta, 'inventarioRemoto[' + i + '].ruta');
    } catch (e) {
      rutasInsegurasRemotas++;
      continue;
    }
    if (Object.prototype.hasOwnProperty.call(mapaRemoto, rutaSeg)) {
      rutasDuplicadasRemotas++;
      continue;
    }
    const shaDecl = String(it.sha256 || '').trim().toLowerCase();
    const shaOk = esSha256Valido_(shaDecl);
    const bytesOk = esNumeroEstricto_(it.bytes) && Number(it.bytes) > 0 && Number.isInteger(Number(it.bytes));
    if (!shaOk || !bytesOk) {
      archivosRemotosCorruptos++;
      continue;
    }
    const binRem = normalizarABytes_(it.datosBytes !== undefined ? it.datosBytes : it.bytesData);
    let bytesVerif = false;
    if (binRem) {
      const shaReal = calcularSha256BytesPiro(binRem);
      if (binRem.length !== Number(it.bytes) || shaReal !== shaDecl) {
        archivosRemotosCorruptos++;
        continue;
      }
      bytesVerif = true;
    }
    mapaRemoto[rutaSeg] = { sha256: shaDecl, bytes: Number(it.bytes), bytesVerif: bytesVerif };
    archivosRemotosValidos++;
  }

  if (rutasInsegurasRemotas > 0) motivosBloqueoPurga.push('RUTAS_INSEGURAS_EN_INVENTARIO_REMOTO (' + rutasInsegurasRemotas + ')');
  if (rutasDuplicadasRemotas > 0) motivosBloqueoPurga.push('RUTAS_DUPLICADAS_EN_INVENTARIO_REMOTO (' + rutasDuplicadasRemotas + ')');
  if (archivosRemotosCorruptos > 0) motivosBloqueoPurga.push('ARCHIVOS_REMOTOS_SIN_INTEGRIDAD (' + archivosRemotosCorruptos + ')');

  // Verificar coincidencia 1:1 y bytesVerif === true para CADA ruta exacta de inventarioLocal!
  let faltantesEnRemoto = 0;
  let discrepanciasShaLocalRemoto = 0;
  let objetivosSinBytesVerificados = 0;
  const lineasManifVerificadas = [];
  const clavesLocales = Object.keys(mapaLocal).sort();

  for (let li = 0; li < clavesLocales.length; li++) {
    const rutaLoc = clavesLocales[li];
    const loc = mapaLocal[rutaLoc];
    const rem = mapaRemoto[rutaLoc];
    if (!rem) {
      faltantesEnRemoto++;
    } else {
      if (rem.sha256 !== loc.sha256 || rem.bytes !== loc.bytes) {
        discrepanciasShaLocalRemoto++;
      }
      if (!rem.bytesVerif) {
        objetivosSinBytesVerificados++;
      } else {
        lineasManifVerificadas.push(rutaLoc + ':' + rem.bytes + ':' + rem.sha256);
      }
    }
  }

  if (faltantesEnRemoto > 0) motivosBloqueoPurga.push('ARCHIVOS_LOCALES_FALTANTES_EN_DRIVE (' + faltantesEnRemoto + ')');
  if (discrepanciasShaLocalRemoto > 0) motivosBloqueoPurga.push('DISCREPANCIA_SHA_O_BYTES_LOCAL_VS_DRIVE (' + discrepanciasShaLocalRemoto + ')');
  if (objetivosSinBytesVerificados > 0) motivosBloqueoPurga.push('OBJETIVOS_LOCALES_SIN_BYTES_VERIFICADOS (' + objetivosSinBytesVerificados + ')');

  const esperados = clavesLocales.length;
  const inventarioCompleto = (esperados > 0) &&
    (rutasDuplicadasLocales === 0) &&
    (archivosLocalesCorruptos === 0) &&
    (faltantesEnRemoto === 0) &&
    (discrepanciasShaLocalRemoto === 0) &&
    (objetivosSinBytesVerificados === 0);
  if (!inventarioCompleto) {
    motivosBloqueoPurga.push('INVENTARIO_REMOTO_NO_VERIFICADO_O_INCOMPLETO');
  }

  // Recalcular digest real del manifiesto a partir de los archivos verificados de inventarioLocal
  const checksumCalculadoSobreVerificados = (inventarioCompleto && lineasManifVerificadas.length === esperados)
    ? calcularSha256BytesPiro(lineasManifVerificadas.join('\n'))
    : '';
  const checksumManifiestoCoincide = Boolean(checksumCalculadoSobreVerificados) && (checksumManifest === checksumCalculadoSobreVerificados);
  if (inventarioCompleto && checksumValido && !checksumManifiestoCoincide) {
    motivosBloqueoPurga.push('CHECKSUM_MANIFIESTO_NO_COINCIDE_CON_BYTES_VERIFICADOS');
  }

  // 3. Registro de restauracion real (ISO-8601 estricta + checksum recalculado + paquete restaurado verificado)
  const regRest = (r.registroRestauracion && typeof r.registroRestauracion === 'object') ? r.registroRestauracion : null;
  const fechaIsoValida = Boolean(regRest && esFechaIso8601RealPiro(regRest.ejecutadaEn));
  const restHuellaDeclOk = Boolean(regRest && String(regRest.huellaRestaurada || '').trim().toLowerCase() === huellaActual);
  const restChecksumOk = Boolean(
    regRest &&
    checksumManifiestoCoincide &&
    String(regRest.checksumLeido || '').trim().toLowerCase() === checksumCalculadoSobreVerificados
  );
  const restConteoOk = Boolean(
    regRest &&
    esNumeroEstricto_(regRest.archivosCoincidentes) &&
    Number(regRest.archivosCoincidentes) === esperados &&
    esperados > 0
  );

  let paqueteRestauradoVerificado = false;
  if (regRest && (regRest.paqueteRestaurado || regRest.paqueteRestauradoJson)) {
    try {
      const objRest = regRest.paqueteRestaurado
        ? regRest.paqueteRestaurado
        : JSON.parse(typeof regRest.paqueteRestauradoJson === 'string'
            ? regRest.paqueteRestauradoJson
            : uint8ATexto_(normalizarABytes_(regRest.paqueteRestauradoJson)));
      if (objRest && typeof objRest === 'object') {
        paqueteRestauradoVerificado = (calcularHuellaPaquetePiro(objRest) === huellaActual);
      }
    } catch (e) {
      paqueteRestauradoVerificado = false;
    }
  }

  const restauracionVerificada = fechaIsoValida && restHuellaDeclOk && restChecksumOk && restConteoOk && paqueteRestauradoVerificado;
  if (!fechaIsoValida) motivosBloqueoPurga.push('FECHA_ISO8601_RESTAURACION_INVALIDA');
  if (!restauracionVerificada) motivosBloqueoPurga.push('FALTA_REGISTRO_VERIFICABLE_DE_RESTAURACION');

  if (!audVoces.ok && (pq.elenco || []).length > 0 && r.exigirVocesMaster !== false) {
    motivosBloqueoPurga.push('AUDITORIA_VOCES_INCOMPLETA');
  }

  return {
    version: PIRO_ARQUITECTURA_PROD_VERSION,
    produccionId: pq.produccionId,
    titulo: pq.titulo,
    huellaPaquete: huellaActual,
    carpetaDestinoDrive: carpetaRaiz,
    estructuraCarpetas: [
      carpetaRaiz + '/01_elenco_moldes',
      carpetaRaiz + '/02_props_y_manos',
      carpetaRaiz + '/03_fondos_25d',
      carpetaRaiz + '/04_guiones_y_huellas',
      carpetaRaiz + '/05_masters_exportados'
    ],
    resumenContenido: {
      personajes: (pq.elenco || []).length,
      props: (pq.props || []).length,
      fondos: (pq.fondos || []).length,
      episodios: (pq.episodios || []).length,
      huellasGuardadas: (pq.historialHuellas || []).length,
      auditoriaVocesMasterOk: audVoces.ok
    },
    verificacionIntegridad: {
      provieneDeVerificadorActivo: provieneDeVerificadorActivo,
      driveFolderId: driveFolderId || null,
      checksumSha256Valido: checksumValido,
      checksumManifiestoCoincide: checksumManifiestoCoincide,
      huellaPaqueteCoincide: huellaCoincide,
      archivosLocalesValidos: archivosLocalesValidos,
      rutasDuplicadasLocales: rutasDuplicadasLocales,
      archivosRemotosValidos: archivosRemotosValidos,
      rutasDuplicadasRemotas: rutasDuplicadasRemotas,
      faltantesEnRemoto: faltantesEnRemoto,
      discrepanciasShaLocalRemoto: discrepanciasShaLocalRemoto,
      objetivosSinBytesVerificados: objetivosSinBytesVerificados,
      inventarioCompleto: inventarioCompleto,
      fechaRestauracionIsoValida: fechaIsoValida,
      paqueteRestauradoVerificado: paqueteRestauradoVerificado,
      restauracionVerificada: restauracionVerificada
    },
    motivosBloqueoPurga: motivosBloqueoPurga,
    listoParaPurgaLocal: motivosBloqueoPurga.length === 0
  };
}

/**
 * Verificacion asincrona real contra Google Drive (o adaptador inyectado en lab):
 *   1. Valida `rutaPaqueteManifest` con `sanearRutaRelativaSeguraPiro()` ANTES de
 *      tocar el adaptador (aborta con 0 lecturas si la ruta es insegura).
 *   2. Detecta duplicados o rutas inseguras en `inventarioLocal` antes de leer.
 *   3. Lee cada archivo de `inventarioLocal` via `adaptadorDrive.leerArchivo()`,
 *      recalcula bytes + SHA-256 reales y verifica cada objetivo exacto.
 *   4. Recupera y parsea el paquete desde Drive y emite el sello interno no
 *      falsificable para `generarManifiestoArchivoDrivePiro()`.
 */
export async function verificarRespaldoYAutorizarPurgaDrivePiro(paquete, respaldoCfg, adaptadorDrive) {
  const cfg = respaldoCfg || {};
  if (!adaptadorDrive || typeof adaptadorDrive.leerArchivo !== 'function') {
    throw new Error('FALTA_ADAPTADOR_DRIVE: se requiere adaptadorDrive.leerArchivo(driveFolderId, ruta).');
  }
  const driveFolderId = String(cfg.driveFolderId || '').trim();
  const invLocal = Array.isArray(cfg.inventarioLocal) ? cfg.inventarioLocal : [];

  // Validar rutaPaqueteManifest ANTES de realizar cualquier lectura al adaptador!
  const rutaManifRaw = cfg.rutaPaqueteManifest !== undefined ? cfg.rutaPaqueteManifest : '04_guiones_y_huellas/paquete_manifest.json';
  const rutaManif = sanearRutaRelativaSeguraPiro(String(rutaManifRaw), 'rutaPaqueteManifest');

  // Validar inventarioLocal antes de leer
  const vistasLocal = new Set();
  const rutasLocalValidas = [];
  for (let i = 0; i < invLocal.length; i++) {
    const loc = invLocal[i] || {};
    const rutaSeg = sanearRutaRelativaSeguraPiro(loc.ruta, 'inventarioLocal[' + i + '].ruta');
    if (vistasLocal.has(rutaSeg)) {
      throw new Error('RUTAS_DUPLICADAS_EN_INVENTARIO_LOCAL: "' + rutaSeg + '"');
    }
    vistasLocal.add(rutaSeg);
    rutasLocalValidas.push(rutaSeg);
  }

  const invRemotoReal = [];
  const lineasManif = [];
  for (let i = 0; i < rutasLocalValidas.length; i++) {
    const rutaSeg = rutasLocalValidas[i];
    try {
      const resp = await adaptadorDrive.leerArchivo(driveFolderId, rutaSeg);
      const bin = normalizarABytes_(resp);
      if (!bin || bin.length === 0) continue;
      const shaReal = calcularSha256BytesPiro(bin);
      invRemotoReal.push({ ruta: rutaSeg, bytes: bin.length, sha256: shaReal, datosBytes: bin });
      lineasManif.push(rutaSeg + ':' + bin.length + ':' + shaReal);
    } catch (e) {
      // Archivo ausente o ilegible en Drive: quedara detectado como faltante
    }
  }
  lineasManif.sort();
  const checksumCalculado = lineasManif.length > 0 ? calcularSha256BytesPiro(lineasManif.join('\n')) : '';

  let paqueteRestauradoJson = null;
  let huellaRestaurada = '';
  try {
    const respPq = await adaptadorDrive.leerArchivo(driveFolderId, rutaManif);
    const binPq = normalizarABytes_(respPq);
    if (binPq && binPq.length > 0) {
      paqueteRestauradoJson = uint8ATexto_(binPq);
      huellaRestaurada = calcularHuellaPaquetePiro(JSON.parse(paqueteRestauradoJson));
    }
  } catch (e) {
    paqueteRestauradoJson = null;
  }

  const optsVerificados = {
    driveFolderId: driveFolderId,
    checksumManifest: cfg.checksumManifest || checksumCalculado,
    huellaPaqueteVerificada: huellaRestaurada,
    inventarioLocal: invLocal,
    inventarioRemoto: invRemotoReal,
    exigirVocesMaster: cfg.exigirVocesMaster,
    registroRestauracion: {
      ejecutadaEn: cfg.ejecutadaEn || new Date().toISOString(),
      huellaRestaurada: huellaRestaurada,
      checksumLeido: checksumCalculado,
      archivosCoincidentes: invRemotoReal.length,
      paqueteRestauradoJson: paqueteRestauradoJson
    }
  };
  optsVerificados[SELLO_VERIFICACION_DRIVE_INTERNO] = true;

  return generarManifiestoArchivoDrivePiro(paquete, optsVerificados);
}
