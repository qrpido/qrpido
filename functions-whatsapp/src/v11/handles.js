'use strict';

const HANDLE_RE = /^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/;
const SEP_DOBLE_RE = /[-_]{2,}/;

const RESERVADOS = new Set([
  'activar', 'admin', 'agenda', 'api', 'app', 'assets', 'auth', 'ayuda',
  'blog', 'checkout', 'cmv', 'consola', 'contacto', 'cuenta', 'demo',
  'directorio', 'docs', 'edt', 'edt-api', 'favicon', 'ftp', 'geo',
  'geokatu', 'geokatu-whatsapp-admin', 'geokatu-whatsapp-cmv', 'health',
  'home', 'index', 'inicio', 'inventario', 'katu', 'kyc', 'legal',
  'login', 'logout', 'mail', 'manifest', 'mapatienda', 'metricas',
  'negocio', 'negocios', 'oauth', 'offline', 'oficina', 'oficinaempleado',
  'onboarding', 'onboarding-geokatu', 'pagos', 'panel', 'pasarelas',
  'perfil', 'planes', 'pos', 'precios', 'privacidad', 'pyrorig',
  'pyrorig-api', 'registro', 'robots', 'root', 'sitemap', 'soporte',
  'status', 'stock', 'superadmin', 'sw', 'terminal', 'terminos', 'test',
  'tienda', 'tiendas', 'topografia', 'tramites', 'wa-api', 'wa-cmv',
  'webhook', 'webhooks', 'whatsapp', 'wms', 'www',
]);

function limpiarBase(raw) {
  return String(raw || '').trim().replace(/^@+/, '').toLowerCase();
}

function sugerirHandle(raw) {
  const limpio = String(raw || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/[-_]{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 30)
    .replace(/[-_]+$/g, '');
  return limpio.length >= 3 ? limpio : '';
}

function validarHandle(raw) {
  const handle = limpiarBase(raw);
  const sugerencia = sugerirHandle(raw);
  if (!handle) {
    return { ok: false, error: 'HANDLE_VACIO', handle: '', sugerencia };
  }
  if (handle.length < 3 || handle.length > 30) {
    return { ok: false, error: 'LONGITUD_INVALIDA', handle, sugerencia };
  }
  if (!HANDLE_RE.test(handle) || SEP_DOBLE_RE.test(handle)) {
    return { ok: false, error: 'FORMATO_INVALIDO', handle, sugerencia };
  }
  if (RESERVADOS.has(handle)) {
    return { ok: false, error: 'HANDLE_RESERVADO', handle, sugerencia: '' };
  }
  return { ok: true, handle };
}

async function verificarDisponibilidadHandle(db, uid, rawHandle) {
  const v = validarHandle(rawHandle);
  if (!v.ok) {
    return {
      disponible: false,
      propio: false,
      handle: v.handle,
      motivo: v.error,
      sugerencia: v.sugerencia || '',
    };
  }
  const snap = await db.doc(`wa_handles/${v.handle}`).get();
  if (!snap.exists) {
    return {
      disponible: true,
      propio: false,
      handle: v.handle,
      ruta: `/${v.handle}`,
      url: `https://www.geokatu.com/${v.handle}`,
    };
  }
  const data = snap.data() || {};
  const propio = Boolean(uid && data.comercioId === uid);
  return {
    disponible: propio,
    propio,
    handle: v.handle,
    motivo: propio ? 'YA_ES_TUYO' : 'HANDLE_OCUPADO',
    ruta: `/${v.handle}`,
    url: `https://www.geokatu.com/${v.handle}`,
  };
}

async function reservarHandle(db, uid, rawHandle) {
  const v = validarHandle(rawHandle);
  if (!v.ok) {
    return { ok: false, status: 400, error: v.error, handle: v.handle, sugerencia: v.sugerencia || '' };
  }
  const handle = v.handle;
  const now = Date.now();

  return db.runTransaction(async (tx) => {
    const handleRef = db.doc(`wa_handles/${handle}`);
    const tenantRef = db.doc(`wa_tenants/${uid}`);

    const [handleSnap, tenantSnap] = await Promise.all([
      tx.get(handleRef),
      tx.get(tenantRef),
    ]);

    if (handleSnap.exists) {
      const hData = handleSnap.data() || {};
      if (hData.comercioId && hData.comercioId !== uid) {
        return { ok: false, status: 409, error: 'HANDLE_OCUPADO', handle };
      }
    }

    const tData = tenantSnap.exists ? (tenantSnap.data() || {}) : {};
    const prevHandle = typeof tData.handle === 'string' ? tData.handle.trim().toLowerCase() : '';
    let prevRef = null;
    let liberarPrev = false;

    if (prevHandle && prevHandle !== handle) {
      prevRef = db.doc(`wa_handles/${prevHandle}`);
      const prevSnap = await tx.get(prevRef);
      if (prevSnap.exists && (prevSnap.data() || {}).comercioId === uid) {
        liberarPrev = true;
      }
    }

    if (liberarPrev && prevRef) {
      tx.delete(prevRef);
    }

    const prevCreado = handleSnap.exists ? Number((handleSnap.data() || {}).creado_en_ms || now) : now;
    tx.set(
      handleRef,
      {
        handle,
        comercioId: uid,
        creado_en_ms: prevCreado,
        actualizado_en_ms: now,
      },
      { merge: true },
    );

    tx.set(
      tenantRef,
      {
        comercioId: uid,
        handle,
        actualizado_en_ms: now,
      },
      { merge: true },
    );

    return {
      ok: true,
      handle,
      anterior: liberarPrev ? prevHandle : null,
      ruta: `/${handle}`,
      url: `https://www.geokatu.com/${handle}`,
    };
  });
}

module.exports = {
  RESERVADOS,
  sugerirHandle,
  validarHandle,
  verificarDisponibilidadHandle,
  reservarHandle,
};
