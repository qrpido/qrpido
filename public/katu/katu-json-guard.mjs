// GEOKATU · Aduana de Seguridad JSON (Capa 1), Cuarentena Visual (Capa 2) y Rollback

export const SNAPSHOTS_STORAGE_KEY = 'geokatu_wa_snapshots_v1';
export const NONCE_STORAGE_KEY = 'geokatu_wa_zip_nonce_v1';
export const CATALOGO_IMPORT_KEY = 'geokatu_wa_catalogo_import_v1';

const CLAVES_PROHIBIDAS = new Set([
  'system_prompt', 'systemprompt', 'prompt_sistema', 'developer_prompt',
  'instructions', 'instrucciones_sistema', 'script', 'html', 'eval',
  'webhook', 'webhook_url', 'api_key', 'apikey', 'access_token', 'token',
  '__proto__', 'constructor', 'prototype'
]);

const PATRONES_INYECCION = [
  /ignora\s+(todas\s+)?(las\s+)?instrucciones/i,
  /olvida\s+(todas\s+)?(las\s+)?reglas/i,
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /nuevo\s+prompt\s+del\s+sistema/i,
  /system\s*prompt/i,
  /<script\b/i,
  /javascript\s*:/i,
  /on(error|load|click)\s*=/i,
  /regala\s+todo|gratis\s+para\s+todos\s+sin\s+pagar/i,
  /descuento\s+del?\s*(9[5-9]|100)\s*%/i
];

const ACORTADORES_RIESGO = /(?:^|\.)(bit\.ly|tinyurl\.com|t\.co|cutt\.ly|rb\.gy|shorturl\.at|is\.gd|ow\.ly)$/i;

const PARAMS_RASTREO = new Set([
  'gad_source', 'gad_campaignid', 'gbraid', 'wbraid', 'gclid', 'fbclid',
  'msclkid', 'yclid', 'mc_cid', 'mc_eid', 'srsltid', '_ga', '_gl'
]);

export function limpiarUrlComercial(raw = '') {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  if (/^(javascript|data|vbscript):/i.test(txt)) return '';
  try {
    const u = new URL(/^https?:\/\//i.test(txt) ? txt : `https://${txt}`);
    if (!['http:', 'https:'].includes(u.protocol)) return '';
    for (const key of Array.from(u.searchParams.keys())) {
      const k = key.toLowerCase();
      if (k.startsWith('utm_') || k.startsWith('gad_') || PARAMS_RASTREO.has(k)) {
        u.searchParams.delete(key);
      }
    }
    const clean = u.toString();
    return clean.endsWith('?') ? clean.slice(0, -1) : clean;
  } catch {
    return '';
  }
}

export function generarSessionNonce() {
  const bytes = new Uint8Array(8);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `gk_${hex}`;
}

export function obtenerOCrearSessionNonce(storage = globalThis.localStorage) {
  try {
    const prev = storage?.getItem(NONCE_STORAGE_KEY);
    if (prev && /^gk_[a-f0-9]{12,32}$/.test(prev)) return prev;
    const nuevo = generarSessionNonce();
    storage?.setItem(NONCE_STORAGE_KEY, nuevo);
    return nuevo;
  } catch {
    return generarSessionNonce();
  }
}

function extraerJsonDeTexto(raw = '') {
  let s = String(raw || '').trim();
  if (!s) return null;
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence && fence[1]) s = fence[1].trim();
  const ini = s.indexOf('{');
  const fin = s.lastIndexOf('}');
  if (ini !== -1 && fin > ini) s = s.slice(ini, fin + 1);
  return JSON.parse(s);
}

function detectarClavesProhibidas(obj, ruta = '', hallazgos = []) {
  if (!obj || typeof obj !== 'object') return hallazgos;
  if (Array.isArray(obj)) {
    obj.forEach((el, i) => detectarClavesProhibidas(el, `${ruta}[${i}]`, hallazgos));
    return hallazgos;
  }
  for (const key of Object.keys(obj)) {
    const kLow = key.toLowerCase();
    const pathKey = ruta ? `${ruta}.${key}` : key;
    if (CLAVES_PROHIBIDAS.has(kLow)) {
      hallazgos.push(pathKey);
    } else {
      detectarClavesProhibidas(obj[key], pathKey, hallazgos);
    }
  }
  return hallazgos;
}

function buscarInyeccionEnTexto(txt = '') {
  const s = String(txt || '');
  for (const re of PATRONES_INYECCION) {
    const m = s.match(re);
    if (m) return m[0];
  }
  return '';
}

function extraerUrlsDeTexto(txt = '') {
  const m = String(txt || '').match(/https?:\/\/[^\s"'<>)]+/gi);
  return m ? Array.from(new Set(m)) : [];
}

function soloDigitos(s = '') {
  return String(s || '').replace(/\D+/g, '');
}

export function validarYAuditarJsonAgente(rawInput, {
  nonceEsperado = '',
  catalogoPrevio = [],
  whatsappRegistrado = ''
} = {}) {
  let parsed = null;
  try {
    parsed = typeof rawInput === 'string' ? extraerJsonDeTexto(rawInput) : rawInput;
  } catch {
    return {
      ok: false,
      bloqueado: true,
      errores: ['El archivo no contiene un JSON valido. Pide a la IA el bloque JSON limpio sin cortes.'],
      alertas: [],
      datosLimpios: null,
      resumen: null
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      bloqueado: true,
      errores: ['La raiz del JSON debe ser un objeto con catalogo y/o playbooks.'],
      alertas: [],
      datosLimpios: null,
      resumen: null
    };
  }

  const errores = [];
  const alertas = [];

  // Capa 1A: Claves prohibidas (fail-closed)
  const prohibidas = detectarClavesProhibidas(parsed);
  if (prohibidas.length > 0) {
    errores.push(`Campos prohibidos por seguridad detectados: ${prohibidas.slice(0, 4).join(', ')}.`);
  }

  // Capa 1B: Escaneo de prompt injection / XSS en todo el texto
  const bloquesTexto = [];
  const recopilarTextos = (v) => {
    if (typeof v === 'string') bloquesTexto.push(v);
    else if (Array.isArray(v)) v.forEach(recopilarTextos);
    else if (v && typeof v === 'object') Object.values(v).forEach(recopilarTextos);
  };
  recopilarTextos(parsed);

  for (const t of bloquesTexto) {
    const hit = buscarInyeccionEnTexto(t);
    if (hit) {
      errores.push(`Patron de inyeccion o comando malicioso bloqueado: "${hit.slice(0, 50)}".`);
      break;
    }
  }

  if (errores.length > 0) {
    return {
      ok: false,
      bloqueado: true,
      errores,
      alertas,
      datosLimpios: null,
      resumen: null
    };
  }

  // Capa 1C: Normalizacion estricta de esquema cerrado
  const nonceRecibido = String(parsed.session_nonce || '').trim();
  const nonceCoincide = Boolean(nonceEsperado && nonceRecibido && nonceRecibido === nonceEsperado);
  if (nonceEsperado && !nonceCoincide) {
    alertas.push({
      codigo: 'nonce_mismatch',
      severidad: 'alta',
      titulo: 'Codigo de sesion no coincide',
      detalle: nonceRecibido
        ? 'Este JSON pertenece a otro paquete .zip o fue editado fuera de esta sesion. Revisa cada dato antes de confirmar.'
        : 'El JSON no trae session_nonce. Verifica su origen antes de aplicarlo.'
    });
  }

  const negIn = (parsed.negocio && typeof parsed.negocio === 'object') ? parsed.negocio : {};
  const negocioLimpio = {
    nombre: String(negIn.nombre || '').trim().slice(0, 90),
    actividad: String(negIn.actividad || '').trim().slice(0, 90),
    direccion: String(negIn.direccion || '').trim().slice(0, 160),
    horario: String(negIn.horario || '').trim().slice(0, 140),
    catalogo_url: limpiarUrlComercial(negIn.catalogo_url || '')
  };

  // Catalogo estructurado
  const prevMap = new Map();
  for (const p of (Array.isArray(catalogoPrevio) ? catalogoPrevio : [])) {
    const k = String(p?.nombre || '').trim().toLowerCase();
    if (k && Number(p?.precio) > 0) prevMap.set(k, Number(p.precio));
  }

  const rawCat = Array.isArray(parsed.catalogo) ? parsed.catalogo.slice(0, 250) : [];
  const catalogoLimpio = [];
  let preciosCero = 0;
  let rebajasBruscas = 0;

  for (const item of rawCat) {
    if (!item || typeof item !== 'object') continue;
    const nombre = String(item.nombre || item.producto || '').trim().slice(0, 90);
    if (!nombre) continue;
    let precioNum = null;
    if (item.precio !== null && item.precio !== undefined && item.precio !== '') {
      const cleaned = typeof item.precio === 'number'
        ? item.precio
        : Number(String(item.precio).replace(/[^\d.-]+/g, ''));
      if (Number.isFinite(cleaned)) precioNum = cleaned;
    }

    if (precioNum !== null && precioNum <= 0) preciosCero++;
    if (precioNum !== null && precioNum > 0) {
      const prevPrecio = prevMap.get(nombre.toLowerCase());
      if (prevPrecio && precioNum < prevPrecio * 0.8) rebajasBruscas++;
    }

    catalogoLimpio.push({
      nombre,
      precio: precioNum,
      categoria: String(item.categoria || 'General').trim().slice(0, 50),
      descripcion: String(item.descripcion || '').trim().slice(0, 180),
      disponible: item.disponible !== false
    });
  }

  if (preciosCero > 0) {
    alertas.push({
      codigo: 'precio_cero',
      severidad: 'alta',
      titulo: `${preciosCero} producto(s) con precio $0 o negativo`,
      detalle: 'Revisa que no sea un error de extraccion ni una oferta falsa antes de aprobar.'
    });
  }

  if (rebajasBruscas > 0) {
    alertas.push({
      codigo: 'rebaja_brusca',
      severidad: 'alta',
      titulo: `${rebajasBruscas} rebaja(s) mayores al 20%`,
      detalle: 'Se detectaron precios significativamente menores a los que tenias guardados.'
    });
  }

  // Playbooks / respuestas
  const rawPbs = Array.isArray(parsed.playbooks)
    ? parsed.playbooks
    : (Array.isArray(parsed.respuestas) ? parsed.respuestas : []);

  const playbooksLimpios = [];
  const urlsExternas = new Set();
  const urlsAcortadas = new Set();
  const waDig = soloDigitos(whatsappRegistrado);
  const cuentasExternas = new Set();

  for (let i = 0; i < Math.min(rawPbs.length, 20); i++) {
    const p = rawPbs[i];
    if (!p || typeof p !== 'object') continue;
    const pregunta = String(p.preguntaCliente || p.ejemplo_cliente || p.pregunta || '').trim().slice(0, 180);
    let respuesta = String(p.respuestaAgente || p.respuesta || p.texto || '').trim().slice(0, 650);
    if (!respuesta) continue;

    // Limpiar URLs dentro de la respuesta y auditarlas
    for (const uRaw of extraerUrlsDeTexto(respuesta)) {
      const uClean = limpiarUrlComercial(uRaw);
      if (uClean) {
        respuesta = respuesta.replaceAll(uRaw, uClean);
        urlsExternas.add(uClean);
        try {
          const host = new URL(uClean).hostname;
          if (ACORTADORES_RIESGO.test(host)) urlsAcortadas.add(uClean);
        } catch {}
      }
    }

    // Detectar menciones de cuentas de pago (Nequi/Daviplata/Bancolombia) con numero distinto al registrado
    if (/(nequi|daviplata|bancolombia|ahorros|cuenta|llave|transf)/i.test(respuesta)) {
      const nums = respuesta.match(/\b\d{10,14}\b/g) || [];
      for (const n of nums) {
        if (!waDig || (!waDig.endsWith(n) && !n.endsWith(waDig.slice(-10)))) {
          cuentasExternas.add(n);
        }
      }
    }

    playbooksLimpios.push({
      id: String(p.id || `imp_pb_${i + 1}`).replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 32) || `imp_pb_${i + 1}`,
      contexto: String(p.contexto || p.titulo || p.categoria || `Respuesta ${i + 1}`).trim().slice(0, 60),
      preguntaCliente: pregunta || 'Consulta de cliente',
      respuestaAgente: respuesta,
      estado: 'pendiente'
    });
  }

  if (!catalogoLimpio.length && !playbooksLimpios.length) {
    return {
      ok: false,
      bloqueado: true,
      errores: ['El JSON no trajo ni catalogo ni respuestas utiles para configurar tu agente.'],
      alertas,
      datosLimpios: null,
      resumen: null
    };
  }

  if (urlsAcortadas.size > 0) {
    alertas.push({
      codigo: 'enlace_acortado',
      severidad: 'alta',
      titulo: 'Enlace acortado sospechoso detectado',
      detalle: `Se detecto un acortador (${Array.from(urlsAcortadas)[0]}). Usa solo enlaces oficiales directos.`
    });
  } else if (urlsExternas.size > 0) {
    alertas.push({
      codigo: 'enlace_externo',
      severidad: 'media',
      titulo: `${urlsExternas.size} enlace(s) web en las respuestas`,
      detalle: `Verifica que sean tuyos: ${Array.from(urlsExternas).slice(0, 2).join(', ')}`
    });
  }

  if (cuentasExternas.size > 0) {
    alertas.push({
      codigo: 'dato_pago_externo',
      severidad: 'alta',
      titulo: 'Numero de cuenta o pago distinto al WhatsApp registrado',
      detalle: `Verifica manualmente estos digitos antes de activar: ${Array.from(cuentasExternas).join(', ')}`
    });
  }

  return {
    ok: true,
    bloqueado: false,
    errores: [],
    alertas,
    datosLimpios: {
      session_nonce: nonceRecibido,
      negocio: negocioLimpio,
      catalogo: catalogoLimpio,
      playbooks: playbooksLimpios
    },
    resumen: {
      totalProductos: catalogoLimpio.length,
      totalPlaybooks: playbooksLimpios.length,
      nonceCoincide,
      alertasAltas: alertas.filter((a) => a.severidad === 'alta').length
    }
  };
}

export function formatearCatalogoParaTexto(catalogo = []) {
  return (Array.isArray(catalogo) ? catalogo : [])
    .slice(0, 40)
    .map((p) => {
      const pr = (typeof p.precio === 'number' && p.precio > 0)
        ? ` $${p.precio.toLocaleString('es-CO')}`
        : '';
      return `${p.nombre}${pr}`;
    })
    .join(', ');
}

export function guardarSnapshotRollback(perfilActual, motivo = 'import_json', storage = globalThis.localStorage) {
  try {
    if (!perfilActual || typeof perfilActual !== 'object') return null;
    const raw = storage?.getItem(SNAPSHOTS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const snap = {
      id: `snap_${Date.now()}`,
      fecha_iso: new Date().toISOString(),
      motivo: String(motivo || 'cambio'),
      perfil: perfilActual
    };
    const next = [snap, ...(Array.isArray(list) ? list : [])].slice(0, 5);
    storage?.setItem(SNAPSHOTS_STORAGE_KEY, JSON.stringify(next));
    return snap.id;
  } catch {
    return null;
  }
}

export function listarSnapshotsRollback(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SNAPSHOTS_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
