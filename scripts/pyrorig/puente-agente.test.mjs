import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { crearHandlersPuentePyrorig, firmarSolicitud } = require('../../functions/pyrorig-puente.cjs');

function crearMocks() {
  const cols = new Map();
  const getCol = (name) => { if (!cols.has(name)) cols.set(name, new Map()); return cols.get(name); };
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const docHandle = (colName, id) => ({
    _col: colName,
    _id: id,
    async get() {
      const m = getCol(colName);
      return m.has(id) ? { exists: true, id, data: () => clone(m.get(id)) } : { exists: false, id, data: () => undefined };
    },
    async set(data, opts) {
      const m = getCol(colName);
      const prev = opts?.merge && m.has(id) ? m.get(id) : {};
      m.set(id, clone({ ...prev, ...data }));
    },
    async update(data) {
      const m = getCol(colName);
      if (!m.has(id)) throw Error('NOT_FOUND');
      m.set(id, clone({ ...m.get(id), ...data }));
    },
    async create(data) {
      const m = getCol(colName);
      if (m.has(id)) throw Object.assign(new Error('ALREADY_EXISTS'), { code: 6 });
      m.set(id, clone(data));
    }
  });

  const db = {
    collection: (name) => ({ doc: (id) => docHandle(name, id) }),
    async runTransaction(fn) {
      const ops = [];
      const tx = {
        get: (ref) => ref.get(),
        update: (ref, data) => ops.push(() => ref.update(data)),
        set: (ref, data, opts) => ops.push(() => ref.set(data, opts))
      };
      const res = await fn(tx);
      for (const op of ops) await op();
      return res;
    }
  };

  const files = new Map();
  const bucket = {
    name: 'geo-katu.firebasestorage.app',
    file: (path) => ({
      async exists() { return [files.has(path)]; },
      async getMetadata() { return [files.get(path)?.meta || {}]; },
      async setMetadata(meta) { const f = files.get(path); if (f) f.meta = { ...f.meta, ...meta }; },
      async save(buf, opts) { files.set(path, { buf: Buffer.from(buf), meta: opts?.metadata || {} }); }
    })
  };

  return { db, bucket, cols, files };
}

function reqFirmada(agenteId, secret, bodyObj, ts, nonce) {
  const rawBody = JSON.stringify(bodyObj);
  const firma = firmarSolicitud(secret, String(ts), nonce, rawBody);
  return {
    method: 'POST',
    headers: {
      'x-pyrorig-agente': agenteId,
      'x-pyrorig-ts': String(ts),
      'x-pyrorig-nonce': nonce,
      'x-pyrorig-firma': firma
    },
    rawBody,
    body: bodyObj
  };
}

test('Corte C · Puente Multi-Agente PYRORIG: emisión, HMAC, replay, aislamiento, scopes, locks, 409, Storage y revocación', async () => {
  const { db, bucket, cols, files } = crearMocks();
  let reloj = 1766000000000;
  const h = crearHandlersPuentePyrorig({ db, bucket, now: () => reloj });

  await db.collection('pyrorig_proyectos').doc('pry_a').set({
    ownerUid: 'u_owner', ownerEmail: 'dueno@geokatu.com', nombre: 'Proyecto A',
    idea: 'Base', meta: { tipo: 'prueba', formato: '9:16' }, elenco: [], escenas: [], piezasRef: [],
    miembros: {}, correosAcceso: ['dueno@geokatu.com'], agentes: {}, rev: 1
  });
  await db.collection('pyrorig_proyectos').doc('pry_b').set({
    ownerUid: 'u_otro', ownerEmail: 'otro@geokatu.com', nombre: 'Proyecto B',
    idea: 'Privado', elenco: [], escenas: [], piezasRef: [], agentes: {}, rev: 1
  });

  // 1. No-dueño bloqueado; dueño emite 2 agentes sin exponer secreto en pyrorig_proyectos
  await assert.rejects(() => h.gestionarAgente({ uid: 'u_intruso', proyectoId: 'pry_a', accion: 'crear', nombre: 'Mal', scopes: ['guion'] }), /Solo el dueño/);
  const ag1 = await h.gestionarAgente({ uid: 'u_owner', email: 'dueno@geokatu.com', proyectoId: 'pry_a', accion: 'crear', nombre: 'Ini', scopes: ['guion', 'piezas'] });
  const ag2 = await h.gestionarAgente({ uid: 'u_owner', email: 'dueno@geokatu.com', proyectoId: 'pry_a', accion: 'crear', nombre: 'Dot', scopes: ['guion', 'escenas'] });
  assert.equal(ag1.secret.length, 64);
  const proyDoc = cols.get('pyrorig_proyectos').get('pry_a');
  assert.equal(proyDoc.agentes[ag1.agenteId].secret, undefined);
  assert.equal(proyDoc.rev, 3);

  // 2. Firma inválida, ventana expirada y replay rechazados
  const malaFirma = reqFirmada(ag1.agenteId, '0'.repeat(64), { proyectoId: 'pry_a', op: 'leer_proyecto' }, reloj, 'nonce_0001');
  assert.equal((await h.manejarSolicitudAgente(malaFirma)).status, 401);

  const expirada = reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_a', op: 'leer_proyecto' }, reloj - 400000, 'nonce_0002');
  assert.equal((await h.manejarSolicitudAgente(expirada)).json.code, 'VENTANA_EXPIRADA');

  const okLeer = reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_a', op: 'leer_proyecto' }, reloj, 'nonce_0003');
  const rLeer = await h.manejarSolicitudAgente(okLeer);
  assert.equal(rLeer.status, 200);
  assert.equal(rLeer.json.proyecto.rev, 3);
  const replay = await h.manejarSolicitudAgente(okLeer);
  assert.equal(replay.json.code, 'REPLAY_DETECTADO');

  // 3. Aislamiento entre proyectos
  const ajeno = reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_b', op: 'leer_proyecto' }, reloj, 'nonce_0004');
  assert.equal((await h.manejarSolicitudAgente(ajeno)).status, 403);

  // 4. Scopes: Ini no puede tocar escenas ni Dot subir piezas
  const sinScope = reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_a', op: 'aplicar_cambios', expectedRev: 3, escenas: [] }, reloj, 'nonce_0005');
  assert.equal((await h.manejarSolicitudAgente(sinScope)).json.code, 'SCOPE_DENEGADO');

  // 5. Reserva multi-agente (Ini reserva guion -> Dot recibe 409 -> Ini guarda y libera -> Dot puede reservar)
  const rLock1 = await h.manejarSolicitudAgente(reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_a', op: 'reservar', recurso: 'guion', ttlSeg: 120 }, reloj, 'nonce_0006'));
  assert.equal(rLock1.status, 200);
  const rLockChoque = await h.manejarSolicitudAgente(reqFirmada(ag2.agenteId, ag2.secret, { proyectoId: 'pry_a', op: 'reservar', recurso: 'guion' }, reloj, 'nonce_0007'));
  assert.equal(rLockChoque.status, 409);
  assert.equal(rLockChoque.json.code, 'RECURSO_RESERVADO');

  const rGuion = await h.manejarSolicitudAgente(reqFirmada(ag1.agenteId, ag1.secret, {
    proyectoId: 'pry_a', op: 'aplicar_cambios', expectedRev: 3, idea: 'Guion por Ini', liberarRecursos: ['guion']
  }, reloj, 'nonce_0008'));
  assert.equal(rGuion.status, 200);
  assert.equal(rGuion.json.rev, 4);
  assert.equal(rGuion.json.actualizadoPor, 'agente:Ini');

  // 6. Conflicto optimista (expectedRev vieja -> 409 CONFLICTO_REV)
  const rStale = await h.manejarSolicitudAgente(reqFirmada(ag2.agenteId, ag2.secret, {
    proyectoId: 'pry_a', op: 'aplicar_cambios', expectedRev: 3, idea: 'Pisar'
  }, reloj, 'nonce_0009'));
  assert.equal(rStale.status, 409);
  assert.equal(rStale.json.code, 'CONFLICTO_REV');

  // 7. Subir pieza PNG deduplicada a Storage + rechazo MIME
  const pngB64 = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 1]).toString('base64');
  const rBadMime = await h.manejarSolicitudAgente(reqFirmada(ag1.agenteId, ag1.secret, {
    proyectoId: 'pry_a', op: 'subir_pieza', mime: 'text/html', dataBase64: pngB64
  }, reloj, 'nonce_0010'));
  assert.equal(rBadMime.status, 400);

  const rPng = await h.manejarSolicitudAgente(reqFirmada(ag1.agenteId, ag1.secret, {
    proyectoId: 'pry_a', op: 'subir_pieza', nombre: 'fondo.png', mime: 'image/png', dataBase64: pngB64, expectedRev: 4, w: 1080, h: 1920
  }, reloj, 'nonce_0011'));
  assert.equal(rPng.status, 200);
  assert.equal(rPng.json.rev, 5);
  assert.equal(files.size, 1);
  assert.match(rPng.json.pieza.url, /firebasestorage\.googleapis\.com/);

  // 8. Revocación inmediata
  await h.gestionarAgente({ uid: 'u_owner', email: 'dueno@geokatu.com', proyectoId: 'pry_a', accion: 'revocar', agenteId: ag1.agenteId });
  const trasRev = await h.manejarSolicitudAgente(reqFirmada(ag1.agenteId, ag1.secret, { proyectoId: 'pry_a', op: 'leer_proyecto' }, reloj, 'nonce_0012'));
  assert.equal(trasRev.status, 401);
  assert.equal(trasRev.json.code, 'AGENTE_REVOCADO_O_INVALIDO');
});
