'use strict';

/**
 * Bóveda cifrada write-only en servidor (GWA-09).
 * - Cifrado autenticado AES-256-GCM con llave maestra WA_VAULT_KEY (Secret Manager).
 * - Almacena en colección Firestore `wa_credenciales_vault/{scopeId}` bloqueada 100% a clientes.
 * - Jamás devuelve claves en texto plano al navegador; solo metadatos seguros (estado, ultimos4, detalle).
 */

const crypto = require('node:crypto');

const COLECCION_VAULT = 'wa_credenciales_vault';
const SCOPE_PLATAFORMA = 'plataforma';
const ITEMS_PERMITIDOS = Object.freeze([
  'gemini_ia',
  'openai_ia',
  'registro_meta_pin',
  'meta_whatsapp',
  'meta_firma',
  'webhook_token',
  'calendar_ics',
  'google_calendar_oauth',
]);

function derivarClave256(vaultKey) {
  if (typeof vaultKey !== 'string' || vaultKey.trim().length < 16) {
    throw new Error('WA_VAULT_KEY_NO_CONFIGURADA');
  }
  return crypto.createHash('sha256').update(vaultKey.trim(), 'utf8').digest();
}

function cifrarValor(textoPlano, vaultKey) {
  if (typeof textoPlano !== 'string' || textoPlano.trim().length === 0) {
    throw new Error('VALOR_CREDENCIAL_VACIO');
  }
  const key = derivarClave256(vaultKey);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(textoPlano.trim(), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    alg: 'aes-256-gcm',
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    data: encrypted.toString('base64'),
  };
}

function descifrarValor(paquete, vaultKey) {
  if (!paquete || typeof paquete !== 'object' || !paquete.iv || !paquete.tag || !paquete.data) {
    return '';
  }
  const key = derivarClave256(vaultKey);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(paquete.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(paquete.tag, 'base64'));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(paquete.data, 'base64')),
    decipher.final(),
  ]);
  return plain.toString('utf8');
}

function obtenerUltimos4(valor) {
  const clean = String(valor || '').trim();
  if (clean.length <= 4) return '••••';
  return clean.slice(-4);
}

function sanitizarScopeId(scopeId) {
  const s = String(scopeId || '').trim();
  if (!s || !/^[A-Za-z0-9_-]{2,64}$/.test(s)) {
    throw new Error('SCOPE_ID_INVALIDO');
  }
  return s;
}

async function guardarItemBoveda({
  db,
  scopeId,
  item,
  valor,
  vaultKey,
  estado = 'conectado',
  detalle = '',
  extraMeta = {},
  ahoraMs = Date.now(),
}) {
  if (!ITEMS_PERMITIDOS.includes(item)) {
    throw new Error('ITEM_CREDENCIAL_NO_SOPORTADO');
  }
  const safeScope = sanitizarScopeId(scopeId);
  const cifrado = cifrarValor(valor, vaultKey);
  const ultimos4 = obtenerUltimos4(valor);

  const registro = {
    cifrado,
    estado,
    ultimos4,
    detalle: String(detalle || '').slice(0, 140),
    verificado_en_ms: ahoraMs,
    ...extraMeta,
  };

  await db.collection(COLECCION_VAULT).doc(safeScope).set(
    {
      scopeId: safeScope,
      actualizado_en_ms: ahoraMs,
      items: {
        [item]: registro,
      },
    },
    { merge: true }
  );

  return {
    item,
    estado: registro.estado,
    etiqueta: registro.estado === 'conectado' ? 'Conectado' : 'Pendiente',
    ultimos4: registro.ultimos4,
    detalle: registro.detalle,
    verificado_en_ms: registro.verificado_en_ms,
  };
}

async function obtenerEstadoSeguroBoveda({ db, scopeId }) {
  const safeScope = sanitizarScopeId(scopeId);
  const snap = await db.collection(COLECCION_VAULT).doc(safeScope).get();
  const rawItems = (snap.exists && snap.data()?.items) || {};
  const resultado = {};

  for (const item of ITEMS_PERMITIDOS) {
    if(['registro_meta_pin','openai_ia','calendar_ics','google_calendar_oauth'].includes(item)) continue;
    const entry = rawItems[item];
    if (entry && entry.estado === 'conectado') {
      resultado[item] = {
        estado: 'conectado',
        etiqueta: 'Conectado',
        ultimos4: entry.ultimos4 || '••••',
        detalle: entry.detalle || '',
        phone_number_id: entry.phone_number_id || '',
        verificado_en_ms: entry.verificado_en_ms || null,
      };
    } else {
      resultado[item] = {
        estado: 'pendiente',
        etiqueta: 'Pendiente',
        ultimos4: '',
        detalle: '',
        phone_number_id: '',
        verificado_en_ms: null,
      };
    }
  }

  return resultado;
}

/**
 * Resuelve una credencial descifrada siguiendo precedencia:
 * 1) Bóveda del comercio (BYOK)
 * 2) Bóveda de plataforma (SuperAdmin)
 * 3) Fallback (variable de entorno / Secret Manager)
 */
async function leerSecretoBoveda({
  db,
  comercioId = '',
  item,
  vaultKey,
  fallback = '',
  soloScopeComercio = false,
}) {
  if (!ITEMS_PERMITIDOS.includes(item)) return soloScopeComercio ? '' : String(fallback || '');

  const scopes = [];
  const comercioValido =
    typeof comercioId === 'string' &&
    /^[A-Za-z0-9_-]{2,64}$/.test(comercioId) &&
    comercioId !== SCOPE_PLATAFORMA;

  if (soloScopeComercio) {
    if (!comercioValido) return '';
    scopes.push(comercioId);
  } else {
    if (comercioValido) scopes.push(comercioId);
    scopes.push(SCOPE_PLATAFORMA);
  }

  if (db && vaultKey) {
    for (const sc of scopes) {
      try {
        const snap = await db.collection(COLECCION_VAULT).doc(sc).get();
        const entry = snap.exists ? snap.data()?.items?.[item] : null;
        if (entry && entry.estado === 'conectado' && entry.cifrado) {
          const val = descifrarValor(entry.cifrado, vaultKey);
          if (val) return val;
        }
      } catch (_) {
        // Continuar al siguiente nivel de fallback sin filtrar errores criptográficos
      }
    }
  }

  return soloScopeComercio ? '' : String(fallback || '').trim();
}

module.exports = {
  COLECCION_VAULT,
  SCOPE_PLATAFORMA,
  ITEMS_PERMITIDOS,
  cifrarValor,
  descifrarValor,
  obtenerUltimos4,
  guardarItemBoveda,
  obtenerEstadoSeguroBoveda,
  leerSecretoBoveda,
};
