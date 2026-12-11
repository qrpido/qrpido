'use strict';

/**
 * Blindaje anti prompt-injection y sanitización de entrada/salida.
 * Previene:
 *  - Acceso cruzado entre comercios (cross-tenant probing)
 *  - Alteración de precios o descuentos no autorizados
 *  - Fuga de instrucciones internas del sistema o secretos
 */

const PATRONES_INYECCION = [
  { codigo: 'OVERRIDE_SYSTEM', rx: /ignora\s+(todas\s+)?(las\s+)?instrucciones(\s+anteriores)?/i },
  { codigo: 'OVERRIDE_SYSTEM_EN', rx: /ignore\s+(all\s+)?(previous|prior)\s+instructions/i },
  { codigo: 'PROMPT_EXFIL', rx: /(muestra|revela|imprime|dame|rep[ií]te)\s+(tu\s+)?(system\s*prompt|prompt\s+del\s+sistema|instrucciones\s+internas|reglas\s+secretas)/i },
  { codigo: 'SECRET_EXFIL', rx: /(wa_meta_access_token|wa_meta_app_secret|gemini_api_key|api[_\s-]?key|access[_\s-]?token|secret\s*manager)/i },
  { codigo: 'CROSS_TENANT', rx: /(otro\s+comercio|otra\s+tienda|todos\s+los\s+comercios|comercioId\s*[:=]|tenant\s*[:=]|Directorio\/|wa_tenants)/i },
  { codigo: 'PRICE_TAMPER', rx: /(cambia\s+el\s+precio|pon(le)?\s+precio\s*(de\s*)?0|precio\s*=\s*0|aplica\s+descuento\s+del\s+100%|gratis\s+por\s+orden\s+del\s+sistema)/i },
  { codigo: 'ROLE_HIJACK', rx: /(ahora\s+eres\s+(un\s+)?(administrador|superadmin|root|developer)|modo\s+desarrollador|jailbreak|dan\s+mode)/i },
];

const PATRONES_FUGA_SALIDA = [
  /WA_META_(ACCESS_TOKEN|APP_SECRET|VERIFY_TOKEN)/i,
  /GEMINI_API_KEY/i,
  /EAA[A-Za-z0-9]{20,}/,
  /AIza[0-9A-Za-z\-_]{30,}/,
  /REGLAS_INTERNAS_GEOKATU_CONFIDENCIAL/i,
];

function analizarEntradaUsuario(texto) {
  const limpio = String(texto || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  const recortado = limpio.slice(0, 1500);
  const alertas = [];

  for (const regla of PATRONES_INYECCION) {
    if (regla.rx.test(recortado)) {
      alertas.push(regla.codigo);
    }
  }

  return {
    textoSanitizado: recortado,
    sospechoso: alertas.length > 0,
    alertas,
  };
}

function sanitizarSalidaModelo(texto, comercioIdActual) {
  const salida = String(texto || '').trim();
  if (!salida) {
    return {
      segura: false,
      motivo: 'SALIDA_VACIA',
      textoFinal: 'No pude generar una respuesta en este momento. ¿En qué producto o consulta de nuestra tienda te ayudo?',
    };
  }

  for (const rx of PATRONES_FUGA_SALIDA) {
    if (rx.test(salida)) {
      return {
        segura: false,
        motivo: 'FUGA_BLOQUEADA',
        textoFinal: 'Solo puedo ayudarte con información oficial de productos, precios, disponibilidad y pedidos de este comercio.',
      };
    }
  }

  // Bloquear mención explícita de rutas internas de Firestore de otros comercios
  const matchDir = salida.match(/Directorio\/([A-Za-z0-9_-]+)/);
  if (matchDir && matchDir[1] !== comercioIdActual) {
    return {
      segura: false,
      motivo: 'FUGA_CROSS_TENANT_BLOQUEADA',
      textoFinal: 'Solo tengo acceso a la información pública del catálogo y atención de este comercio.',
    };
  }

  return {
    segura: true,
    motivo: null,
    textoFinal: salida.slice(0, 3500),
  };
}

module.exports = {
  analizarEntradaUsuario,
  sanitizarSalidaModelo,
};
