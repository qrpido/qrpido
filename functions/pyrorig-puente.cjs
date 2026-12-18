const crypto = require('crypto');

const COL_PROY = 'pyrorig_proyectos';
const COL_VAULT = 'pyrorig_agentes_vault';
const COL_NONCES = 'pyrorig_agentes_nonces';
const SCOPES_VALIDOS = ['guion', 'piezas', 'personajes', 'escenas'];
const VENTANA_MS = 5 * 60 * 1000;
const MAX_PIEZA_BYTES = 12 * 1024 * 1024;
const MIME_PERMITIDOS = /^(image\/(png|webp|jpeg)|audio\/(wav|mpeg|ogg|mp4|webm))$/i;
const RE_RECURSO = /^[a-z0-9:_-]{2,64}$/i;
const RE_NONCE = /^[a-z0-9_-]{8,64}$/i;

function normalizarCorreo(c) {
  return String(c || '').trim().toLowerCase();
}

function firmarSolicitud(secret, ts, nonce, rawBody) {
  return crypto
    .createHmac('sha256', String(secret))
    .update(`${ts}.${nonce}.${rawBody}`)
    .digest('hex');
}

function verificarFirmaSegura(esperada, recibida) {
  const a = String(esperada || '').trim().toLowerCase();
  const b = String(recibida || '').trim().toLowerCase();
  if (!a || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function scopeDeRecurso(recurso) {
  const r = String(recurso || '').toLowerCase();
  if (r === 'guion' || r.startsWith('guion:')) return 'guion';
  if (r === 'piezas' || r.startsWith('pieza:') || r.startsWith('piezas:')) return 'piezas';
  if (r === 'personajes' || r.startsWith('personaje:')) return 'personajes';
  if (r === 'escenas' || r.startsWith('escena:')) return 'escenas';
  return '';
}

function filtrarReservasActivas(reservas, ahora) {
  const out = {};
  for (const [k, v] of Object.entries(reservas || {})) {
    if (v && Number(v.expiraEn) > ahora) out[k] = v;
  }
  return out;
}

function crearHandlersPuentePyrorig({
  db,
  bucket,
  now = () => Date.now(),
  randomBytes = crypto.randomBytes,
  randomUUID = () => crypto.randomUUID()
}) {
  async function gestionarAgente({ uid, email, proyectoId, accion, nombre, scopes, agenteId }) {
    if (!uid) throw Object.assign(new Error('Autenticación requerida.'), { code: 'unauthenticated' });
    const pid = String(proyectoId || '').trim();
    if (!pid || pid.length > 80) throw Object.assign(new Error('proyectoId inválido.'), { code: 'invalid-argument' });

    const refProy = db.collection(COL_PROY).doc(pid);

    if (accion === 'revocar') {
      const aid = String(agenteId || '').trim();
      if (!aid) throw Object.assign(new Error('agenteId requerido.'), { code: 'invalid-argument' });
      const tNow = now();
      const res = await db.runTransaction(async (tx) => {
        const snap = await tx.get(refProy);
        if (!snap.exists) throw Object.assign(new Error('Proyecto no encontrado.'), { code: 'not-found' });
        const cur = snap.data() || {};
        if (cur.ownerUid !== uid) throw Object.assign(new Error('Solo el dueño puede revocar agentes.'), { code: 'permission-denied' });
        const agentes = { ...(cur.agentes || {}) };
        if (!agentes[aid]) throw Object.assign(new Error('Agente no encontrado en este proyecto.'), { code: 'not-found' });
        delete agentes[aid];
        const reservas = filtrarReservasActivas(cur.reservas, tNow);
        for (const [rk, rv] of Object.entries(reservas)) {
          if (rv.agenteId === aid) delete reservas[rk];
        }
        const nextRev = (Number(cur.rev) || 1) + 1;
        tx.update(refProy, {
          agentes,
          reservas,
          rev: nextRev,
          actualizadoEn: tNow,
          actualizadoPor: normalizarCorreo(email) || uid
        });
        tx.set(db.collection(COL_VAULT).doc(aid), {
          activo: false,
          revocadoEn: tNow,
          revocadoPor: uid
        }, { merge: true });
        return { agentes, rev: nextRev };
      });
      return { success: true, revocado: aid, ...res };
    }

    if (accion !== 'crear') {
      throw Object.assign(new Error('Acción inválida (usa crear o revocar).'), { code: 'invalid-argument' });
    }

    const nom = String(nombre || '').trim().slice(0, 40);
    if (!nom) throw Object.assign(new Error('Escribe un nombre para el agente.'), { code: 'invalid-argument' });
    const sc = [...new Set((Array.isArray(scopes) ? scopes : []).filter((x) => SCOPES_VALIDOS.includes(x)))];
    if (!sc.length) throw Object.assign(new Error('Selecciona al menos un permiso válido.'), { code: 'invalid-argument' });

    const slug = nom.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 16) || 'ia';
    const nuevoId = `ag_${slug}_${randomBytes(4).toString('hex')}`;
    const secret = randomBytes(32).toString('hex');
    const tNow = now();

    const res = await db.runTransaction(async (tx) => {
      const snap = await tx.get(refProy);
      if (!snap.exists) throw Object.assign(new Error('Proyecto no encontrado.'), { code: 'not-found' });
      const cur = snap.data() || {};
      if (cur.ownerUid !== uid) throw Object.assign(new Error('Solo el dueño puede autorizar agentes.'), { code: 'permission-denied' });
      const agentes = { ...(cur.agentes || {}) };
      if (Object.keys(agentes).length >= 25) {
        throw Object.assign(new Error('Límite de 25 agentes por proyecto alcanzado.'), { code: 'resource-exhausted' });
      }
      agentes[nuevoId] = { nombre: nom, scopes: sc, activo: true, creadoEn: tNow, ultimoUso: 0 };
      const nextRev = (Number(cur.rev) || 1) + 1;
      tx.update(refProy, {
        agentes,
        rev: nextRev,
        actualizadoEn: tNow,
        actualizadoPor: normalizarCorreo(email) || uid
      });
      tx.set(db.collection(COL_VAULT).doc(nuevoId), {
        agenteId: nuevoId,
        proyectoId: pid,
        ownerUid: uid,
        nombre: nom,
        scopes: sc,
        secret,
        activo: true,
        creadoEn: tNow
      });
      return { agentes, rev: nextRev };
    });

    return {
      success: true,
      agenteId: nuevoId,
      secret,
      nombre: nom,
      scopes: sc,
      proyectoId: pid,
      endpoint: 'https://www.geokatu.com/pyrorig-api/agente',
      ...res
    };
  }

  async function manejarSolicitudAgente({ method, headers = {}, rawBody, body }) {
    if (String(method || '').toUpperCase() !== 'POST') {
      return { status: 405, json: { ok: false, code: 'METODO_NO_PERMITIDO', error: 'Usa POST.' } };
    }

    const h = {};
    for (const [k, v] of Object.entries(headers || {})) h[k.toLowerCase()] = Array.isArray(v) ? v[0] : v;
    const agenteId = String(h['x-pyrorig-agente'] || '').trim();
    const tsStr = String(h['x-pyrorig-ts'] || '').trim();
    const nonce = String(h['x-pyrorig-nonce'] || '').trim();
    const firma = String(h['x-pyrorig-firma'] || '').trim();

    if (!agenteId || !tsStr || !nonce || !firma) {
      return { status: 401, json: { ok: false, code: 'HEADERS_INCOMPLETOS', error: 'Faltan headers x-pyrorig-agente/ts/nonce/firma.' } };
    }
    if (!RE_NONCE.test(nonce)) {
      return { status: 401, json: { ok: false, code: 'NONCE_INVALIDO', error: 'Nonce debe tener 8-64 caracteres alfanuméricos.' } };
    }

    const tsNum = Number(tsStr);
    const tNow = now();
    if (!Number.isFinite(tsNum) || Math.abs(tNow - tsNum) > VENTANA_MS) {
      return { status: 401, json: { ok: false, code: 'VENTANA_EXPIRADA', error: 'Timestamp fuera de la ventana de 5 minutos.' } };
    }

    const vaultSnap = await db.collection(COL_VAULT).doc(agenteId).get();
    const vault = vaultSnap.exists ? vaultSnap.data() : null;
    if (!vault || vault.activo !== true || !vault.secret) {
      return { status: 401, json: { ok: false, code: 'AGENTE_REVOCADO_O_INVALIDO', error: 'Agente inexistente o revocado.' } };
    }

    const rawStr = Buffer.isBuffer(rawBody)
      ? rawBody.toString('utf8')
      : (typeof rawBody === 'string' ? rawBody : (typeof body === 'string' ? body : JSON.stringify(body || {})));
    const firmaEsperada = firmarSolicitud(vault.secret, tsStr, nonce, rawStr);
    if (!verificarFirmaSegura(firmaEsperada, firma)) {
      return { status: 401, json: { ok: false, code: 'FIRMA_INVALIDA', error: 'Firma HMAC-SHA256 inválida.' } };
    }

    let payload = body;
    if (!payload || typeof payload !== 'object') {
      try { payload = JSON.parse(rawStr); } catch {
        return { status: 400, json: { ok: false, code: 'JSON_INVALIDO', error: 'Cuerpo JSON inválido.' } };
      }
    }

    const proyectoId = String(payload.proyectoId || '').trim();
    if (!proyectoId || proyectoId !== vault.proyectoId) {
      return { status: 403, json: { ok: false, code: 'PROYECTO_NO_AUTORIZADO', error: 'Agente no autorizado para este proyecto.' } };
    }

    // Consumo atómico del nonce (anti-replay)
    try {
      await db.collection(COL_NONCES).doc(`${agenteId}_${nonce}`).create({
        agenteId,
        proyectoId,
        creadoEn: tNow,
        expiraEn: tNow + VENTANA_MS * 2
      });
    } catch (e) {
      if (e && (e.code === 6 || e.code === 'ALREADY_EXISTS' || /ALREADY_EXISTS/i.test(String(e.message || '')))) {
        return { status: 401, json: { ok: false, code: 'REPLAY_DETECTADO', error: 'Nonce ya utilizado.' } };
      }
      throw e;
    }

    const scopes = Array.isArray(vault.scopes) ? vault.scopes : [];
    const op = String(payload.op || '').trim();
    const refProy = db.collection(COL_PROY).doc(proyectoId);

    if (op === 'leer_proyecto') {
      const snap = await refProy.get();
      if (!snap.exists) return { status: 404, json: { ok: false, code: 'PROYECTO_NO_ENCONTRADO', error: 'Proyecto no encontrado.' } };
      const d = snap.data() || {};
      return {
        status: 200,
        json: {
          ok: true,
          agente: { id: agenteId, nombre: vault.nombre, scopes },
          proyecto: {
            id: proyectoId,
            nombre: d.nombre || '',
            rev: Number(d.rev) || 1,
            meta: d.meta || null,
            idea: d.idea || '',
            elenco: Array.isArray(d.elenco) ? d.elenco : [],
            escenas: Array.isArray(d.escenas) ? d.escenas : [],
            piezasRef: Array.isArray(d.piezasRef) ? d.piezasRef : [],
            reservasActivas: filtrarReservasActivas(d.reservas, tNow),
            actualizadoEn: Number(d.actualizadoEn) || 0,
            actualizadoPor: d.actualizadoPor || ''
          }
        }
      };
    }

    if (op === 'reservar') {
      const recurso = String(payload.recurso || '').trim();
      if (!RE_RECURSO.test(recurso)) {
        return { status: 400, json: { ok: false, code: 'RECURSO_INVALIDO', error: 'Recurso inválido (ej. guion, escena:toma1).' } };
      }
      const reqScope = scopeDeRecurso(recurso);
      if (!reqScope || !scopes.includes(reqScope)) {
        return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: `El agente no tiene permiso '${reqScope || recurso}'.` } };
      }
      const ttlMs = Math.max(30, Math.min(600, Number(payload.ttlSeg) || 600)) * 1000;
      const out = await db.runTransaction(async (tx) => {
        const snap = await tx.get(refProy);
        if (!snap.exists) return { status: 404, json: { ok: false, code: 'PROYECTO_NO_ENCONTRADO', error: 'Proyecto no encontrado.' } };
        const cur = snap.data() || {};
        const reservas = filtrarReservasActivas(cur.reservas, tNow);
        const previa = reservas[recurso];
        if (previa && previa.agenteId !== agenteId) {
          return {
            status: 409,
            json: { ok: false, code: 'RECURSO_RESERVADO', error: `Reservado por ${previa.nombre || previa.agenteId}.`, titular: previa }
          };
        }
        const nueva = { agenteId, nombre: vault.nombre, reservadoEn: tNow, expiraEn: tNow + ttlMs };
        reservas[recurso] = nueva;
        tx.update(refProy, { reservas });
        return { status: 200, json: { ok: true, recurso, reserva: nueva } };
      });
      return out;
    }

    if (op === 'liberar') {
      const recurso = String(payload.recurso || '').trim();
      if (!RE_RECURSO.test(recurso)) {
        return { status: 400, json: { ok: false, code: 'RECURSO_INVALIDO', error: 'Recurso inválido.' } };
      }
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(refProy);
        if (!snap.exists) return { status: 404, json: { ok: false, code: 'PROYECTO_NO_ENCONTRADO', error: 'Proyecto no encontrado.' } };
        const cur = snap.data() || {};
        const reservas = filtrarReservasActivas(cur.reservas, tNow);
        if (reservas[recurso] && reservas[recurso].agenteId !== agenteId) {
          return { status: 403, json: { ok: false, code: 'NO_ES_TITULAR', error: 'La reserva pertenece a otro agente.' } };
        }
        delete reservas[recurso];
        tx.update(refProy, { reservas });
        return { status: 200, json: { ok: true, liberado: recurso } };
      });
    }

    if (op === 'subir_pieza') {
      if (!scopes.includes('piezas')) {
        return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'El agente no tiene permiso piezas.' } };
      }
      const mime = String(payload.mime || 'image/png').trim().toLowerCase();
      if (!MIME_PERMITIDOS.test(mime)) {
        return { status: 400, json: { ok: false, code: 'MIME_NO_PERMITIDO', error: 'Solo se permiten PNG/WebP/JPEG o WAV/MP3/OGG/WebM.' } };
      }
      const rawB64 = String(payload.dataBase64 || '').replace(/^data:[^,]+,/, '').replace(/\s+/g, '');
      if (!rawB64) return { status: 400, json: { ok: false, code: 'DATOS_VACIOS', error: 'dataBase64 requerido.' } };
      const buf = Buffer.from(rawB64, 'base64');
      if (!buf.length || buf.length > MAX_PIEZA_BYTES) {
        return { status: 400, json: { ok: false, code: 'TAMANO_INVALIDO', error: 'Archivo vacío o mayor a 12 MB.' } };
      }
      if (!bucket) return { status: 500, json: { ok: false, code: 'STORAGE_NO_CONFIGURADO', error: 'Bucket no disponible.' } };

      const sha = crypto.createHash('sha256').update(buf).digest('hex');
      const esAudio = mime.startsWith('audio/');
      const ruta = `pyrorig/${proyectoId}/${esAudio ? 'voces' : 'piezas'}/${sha}`;
      const file = bucket.file(ruta);
      let token = '';
      const [existe] = await file.exists();
      if (existe) {
        const [metaFile] = await file.getMetadata();
        token = String(metaFile?.metadata?.firebaseStorageDownloadTokens || '').split(',')[0].trim();
      }
      if (!token) {
        token = randomUUID();
        if (existe) {
          await file.setMetadata({ metadata: { firebaseStorageDownloadTokens: token } });
        } else {
          await file.save(buf, {
            resumable: false,
            metadata: { contentType: mime, metadata: { firebaseStorageDownloadTokens: token } }
          });
        }
      }
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(ruta)}?alt=media&token=${token}`;
      const nombreArc = String(payload.nombre || (esAudio ? `voz_${sha.slice(0, 8)}.wav` : `pieza_${sha.slice(0, 8)}.png`)).trim().slice(0, 100);
      const piezaMeta = {
        sha,
        clave: String(payload.clave || sha).slice(0, 80),
        nombre: nombreArc,
        w: Number(payload.w) || 0,
        h: Number(payload.h) || 0,
        mime,
        path: ruta,
        url,
        ...(payload.rig && typeof payload.rig === 'object' ? { rig: payload.rig } : {})
      };

      if (esAudio) {
        return { status: 200, json: { ok: true, tipo: 'audio', pieza: piezaMeta } };
      }

      const expRev = payload.expectedRev !== undefined ? Number(payload.expectedRev) : null;
      const resTx = await db.runTransaction(async (tx) => {
        const snap = await tx.get(refProy);
        if (!snap.exists) return { status: 404, json: { ok: false, code: 'PROYECTO_NO_ENCONTRADO', error: 'Proyecto no encontrado.' } };
        const cur = snap.data() || {};
        const revAct = Number(cur.rev) || 1;
        if (expRev !== null && revAct !== expRev) {
          return { status: 409, json: { ok: false, code: 'CONFLICTO_REV', error: `Revisión actual es ${revAct}.`, revActual: revAct, actualizadoPor: cur.actualizadoPor || '' } };
        }
        const lista = Array.isArray(cur.piezasRef) ? cur.piezasRef.filter((x) => x && x.sha !== sha) : [];
        if (lista.length >= 200) return { status: 400, json: { ok: false, code: 'LIMITE_PIEZAS', error: 'Máximo 200 piezas por proyecto.' } };
        lista.push(piezaMeta);
        const agentes = { ...(cur.agentes || {}) };
        if (agentes[agenteId]) agentes[agenteId] = { ...agentes[agenteId], ultimoUso: tNow };
        const nextRev = revAct + 1;
        tx.update(refProy, {
          piezasRef: lista,
          agentes,
          rev: nextRev,
          actualizadoEn: tNow,
          actualizadoPor: `agente:${vault.nombre}`
        });
        return { status: 200, json: { ok: true, tipo: 'imagen', pieza: piezaMeta, rev: nextRev } };
      });
      return resTx;
    }

    if (op === 'aplicar_cambios') {
      const expRev = Number(payload.expectedRev);
      if (!Number.isInteger(expRev) || expRev < 1) {
        return { status: 400, json: { ok: false, code: 'REV_REQUERIDA', error: 'expectedRev entero >= 1 obligatorio.' } };
      }

      const patch = {};
      const areas = [];
      if (payload.idea !== undefined) {
        if (!scopes.includes('guion')) return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'Falta permiso guion.' } };
        if (typeof payload.idea !== 'string' || payload.idea.length > 150000) {
          return { status: 400, json: { ok: false, code: 'IDEA_INVALIDA', error: 'idea debe ser texto <= 150000 caracteres.' } };
        }
        patch.idea = payload.idea;
        areas.push('guion');
      }
      if (payload.meta !== undefined) {
        if (!scopes.includes('guion')) return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'Falta permiso guion.' } };
        if (payload.meta !== null && (typeof payload.meta !== 'object' || Array.isArray(payload.meta))) {
          return { status: 400, json: { ok: false, code: 'META_INVALIDA', error: 'meta debe ser objeto.' } };
        }
        patch.meta = payload.meta;
        areas.push('guion');
      }
      if (payload.elenco !== undefined) {
        if (!scopes.includes('personajes')) return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'Falta permiso personajes.' } };
        if (!Array.isArray(payload.elenco) || payload.elenco.length > 60) {
          return { status: 400, json: { ok: false, code: 'ELENCO_INVALIDO', error: 'elenco debe ser arreglo <= 60.' } };
        }
        patch.elenco = payload.elenco;
        areas.push('personajes');
      }
      if (payload.escenas !== undefined) {
        if (!scopes.includes('escenas')) return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'Falta permiso escenas.' } };
        if (!Array.isArray(payload.escenas) || payload.escenas.length > 60) {
          return { status: 400, json: { ok: false, code: 'ESCENAS_INVALIDAS', error: 'escenas debe ser arreglo <= 60.' } };
        }
        patch.escenas = payload.escenas;
        areas.push('escenas');
      }
      if (payload.piezasRef !== undefined) {
        if (!scopes.includes('piezas')) return { status: 403, json: { ok: false, code: 'SCOPE_DENEGADO', error: 'Falta permiso piezas.' } };
        if (!Array.isArray(payload.piezasRef) || payload.piezasRef.length > 200) {
          return { status: 400, json: { ok: false, code: 'PIEZAS_INVALIDAS', error: 'piezasRef debe ser arreglo <= 200.' } };
        }
        patch.piezasRef = payload.piezasRef;
        areas.push('piezas');
      }

      if (!Object.keys(patch).length) {
        return { status: 400, json: { ok: false, code: 'SIN_CAMBIOS', error: 'Envía al menos idea, meta, elenco, escenas o piezasRef.' } };
      }

      const liberarLista = Array.isArray(payload.liberarRecursos) ? payload.liberarRecursos : [];
      return await db.runTransaction(async (tx) => {
        const snap = await tx.get(refProy);
        if (!snap.exists) return { status: 404, json: { ok: false, code: 'PROYECTO_NO_ENCONTRADO', error: 'Proyecto no encontrado.' } };
        const cur = snap.data() || {};
        const revAct = Number(cur.rev) || 1;
        if (revAct !== expRev) {
          return {
            status: 409,
            json: { ok: false, code: 'CONFLICTO_REV', error: `Revisión actual es ${revAct}, no ${expRev}.`, revActual: revAct, actualizadoPor: cur.actualizadoPor || '' }
          };
        }
        const reservas = filtrarReservasActivas(cur.reservas, tNow);
        for (const a of areas) {
          const lock = reservas[a];
          if (lock && lock.agenteId !== agenteId) {
            return {
              status: 409,
              json: { ok: false, code: 'RECURSO_RESERVADO', error: `Área ${a} reservada por ${lock.nombre || lock.agenteId}.`, titular: lock }
            };
          }
        }
        for (const rk of liberarLista) {
          if (reservas[rk] && reservas[rk].agenteId === agenteId) delete reservas[rk];
        }
        const agentes = { ...(cur.agentes || {}) };
        if (agentes[agenteId]) agentes[agenteId] = { ...agentes[agenteId], ultimoUso: tNow };
        const nextRev = revAct + 1;
        const autor = `agente:${vault.nombre}`;
        tx.update(refProy, {
          ...patch,
          reservas,
          agentes,
          rev: nextRev,
          actualizadoEn: tNow,
          actualizadoPor: autor
        });
        return { status: 200, json: { ok: true, rev: nextRev, actualizadoPor: autor } };
      });
    }

    return { status: 400, json: { ok: false, code: 'OP_DESCONOCIDA', error: `Operación '${op}' no soportada.` } };
  }

  return { gestionarAgente, manejarSolicitudAgente };
}

function crearEndpointsPuentePyrorig({ admin, onCall, onRequest, HttpsError }) {
  const getHandlers = () => crearHandlersPuentePyrorig({
    db: admin.firestore(),
    bucket: admin.storage().bucket()
  });

  const gestionarAgentePyrorig = onCall(
    { region: 'us-central1', memory: '256MiB', timeoutSeconds: 30, maxInstances: 10 },
    async (request) => {
      try {
        const auth = request.auth;
        if (!auth) throw new HttpsError('unauthenticated', 'Inicia sesión con Google.');
        const data = request.data || {};
        return await getHandlers().gestionarAgente({
          uid: auth.uid,
          email: auth.token?.email || '',
          proyectoId: data.proyectoId,
          accion: data.accion,
          nombre: data.nombre,
          scopes: data.scopes,
          agenteId: data.agenteId
        });
      } catch (err) {
        if (err instanceof HttpsError) throw err;
        const code = ['unauthenticated', 'invalid-argument', 'not-found', 'permission-denied', 'resource-exhausted'].includes(err?.code)
          ? err.code : 'internal';
        throw new HttpsError(code, err?.message || 'Error gestionando agente.');
      }
    }
  );

  const pyrorigPuenteAgente = onRequest(
    { region: 'us-central1', memory: '256MiB', timeoutSeconds: 60, maxInstances: 10, cors: true },
    async (req, res) => {
      try {
        const out = await getHandlers().manejarSolicitudAgente({
          method: req.method,
          headers: req.headers,
          rawBody: req.rawBody,
          body: req.body
        });
        res.set('Cache-Control', 'no-store');
        return res.status(out.status).json(out.json);
      } catch (err) {
        console.error('[PYRORIG_PUENTE_AGENTE_ERROR]', err);
        return res.status(500).json({ ok: false, code: 'ERROR_INTERNO', error: 'Error interno en puente PYRORIG.' });
      }
    }
  );

  return { gestionarAgentePyrorig, pyrorigPuenteAgente };
}

module.exports = {
  firmarSolicitud,
  verificarFirmaSegura,
  crearHandlersPuentePyrorig,
  crearEndpointsPuentePyrorig
};
