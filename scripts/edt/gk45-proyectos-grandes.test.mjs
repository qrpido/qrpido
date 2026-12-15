import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { computeDependencyStatus } from '../../public/edt/v-edt-vivo-1/hierarchy.mjs';
import { computeProjectMapData, paginateMapNodes } from '../../public/edt/v-edt-vivo-1/maps.mjs';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { makeCuentaSync } from '../../functions-edt/server/cuenta-sync.mjs';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';

function makePaginatedDb(seed = {}) {
  const store = new Map(Object.entries(seed).map(([k, v]) => [k, structuredClone(v)]));

  const listDirect = (colPath) => {
    const prefix = colPath + '/';
    const rows = [];
    for (const [k, v] of store.entries()) {
      if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
        rows.push({ id: k.slice(prefix.length), exists: true, data: () => structuredClone(v) });
      }
    }
    return rows;
  };

  const makeQuery = (colPath, opts = {}) => ({
    _colPath: colPath,
    _opts: opts,
    orderBy(field, dir = 'asc') { return makeQuery(colPath, { ...opts, orderBy: field, dir }); },
    limit(n) { return makeQuery(colPath, { ...opts, limit: n }); },
    startAfter(doc) { return makeQuery(colPath, { ...opts, afterId: doc?.id ?? doc }); },
    where(field, op, val) { return makeQuery(colPath, { ...opts, where: [...(opts.where || []), { field, op, val }] }); },
    async get() {
      let rows = listDirect(colPath);
      for (const w of opts.where || []) {
        if (w.op === '==') rows = rows.filter(r => r.data()?.[w.field] === w.val);
      }
      if (opts.orderBy === '__name__') {
        rows.sort((a, b) => opts.dir === 'desc' ? b.id.localeCompare(a.id) : a.id.localeCompare(b.id));
      } else if (opts.orderBy) {
        rows.sort((a, b) => {
          const av = String(a.data()?.[opts.orderBy] ?? '');
          const bv = String(b.data()?.[opts.orderBy] ?? '');
          return opts.dir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
        });
      }
      if (opts.afterId !== undefined) {
        const idx = rows.findIndex(r => r.id === opts.afterId);
        rows = idx >= 0 ? rows.slice(idx + 1) : [];
      }
      if (Number.isInteger(opts.limit)) rows = rows.slice(0, opts.limit);
      return { docs: rows };
    }
  });

  const makeDocRef = (path) => ({
    id: path.split('/').pop(),
    path,
    collection: (sub) => makeColRef(`${path}/${sub}`),
    async get() {
      const has = store.has(path);
      return { exists: has, id: path.split('/').pop(), data: () => has ? structuredClone(store.get(path)) : undefined };
    }
  });

  const makeColRef = (path) => ({
    ...makeQuery(path),
    doc: (id) => makeDocRef(`${path}/${id}`)
  });

  return {
    store,
    collection: (name) => makeColRef(name),
    async runTransaction(fn) {
      const staged = new Map(store);
      const tx = {
        async get(refOrQuery) {
          if (refOrQuery && typeof refOrQuery.get === 'function' && refOrQuery._colPath) {
            return refOrQuery.get();
          }
          const has = staged.has(refOrQuery.path);
          return { exists: has, id: refOrQuery.id, data: () => has ? structuredClone(staged.get(refOrQuery.path)) : undefined };
        },
        create(ref, data) { staged.set(ref.path, structuredClone(data)); },
        set(ref, data) { staged.set(ref.path, structuredClone(data)); },
        update(ref, patch) { staged.set(ref.path, { ...(staged.get(ref.path) || {}), ...structuredClone(patch) }); },
        delete(ref) { staged.delete(ref.path); }
      };
      const out = await fn(tx);
      store.clear();
      for (const [k, v] of staged.entries()) store.set(k, v);
      return out;
    }
  };
}

const pad3 = n => String(n).padStart(3, '0');
const digest = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const stable = v => JSON.stringify(v);

function build501Tickets() {
  const tickets = [];
  for (let i = 1; i <= 501; i++) {
    const id = `T-${pad3(i)}`;
    let state = i <= 100 ? 'aprobado' : 'pendiente';
    let deps = [];
    // Cadena entre páginas: T-501 depende de T-201, que depende de T-041 (aprobada)
    if (i === 201) deps = ['T-041'];
    if (i === 501) deps = ['T-201'];
    // Ciclo explícito entre páginas: T-150 <-> T-350
    if (i === 150) deps = ['T-350'];
    if (i === 350) deps = ['T-150'];
    // Requisito ausente explícito: T-400 depende de T-999 (no existe)
    if (i === 400) deps = ['T-999'];
    tickets.push({
      id,
      title: `Tarea ${pad3(i)}`,
      goal: `Objetivo ${pad3(i)}`,
      mission: i <= 250 ? '01 · Núcleo' : '02 · Escala',
      state,
      deps,
      criteria: ['OK'],
      rev: 1
    });
  }
  return tickets;
}

test('GK-45: mapa paginado localiza T-041, T-201 y T-501, distingue ciclo de requisito ausente y filtrar no altera el % global', () => {
  const allTickets = build501Tickets();
  const depMap = computeDependencyStatus(allTickets);

  // 1) Dependencia entre páginas funciona: T-041 aprobada -> T-201 disponible -> T-501 bloqueada solo por pendiente
  assert.equal(depMap.get('T-041').isApproved, true);
  assert.equal(depMap.get('T-201').isAvailable, true);
  assert.deepEqual(depMap.get('T-201').missingDeps, []);
  assert.equal(depMap.get('T-501').isDepBlocked, true);
  assert.equal(depMap.get('T-501').blockReason, 'pending_dep');

  // 2) Ciclo vs requisito ausente claramente distinguidos y explicados
  const cyc150 = depMap.get('T-150');
  assert.equal(cyc150.hasCycle, true);
  assert.equal(cyc150.blockReason, 'cycle');
  assert.deepEqual(cyc150.cyclePath, ['T-150', 'T-350', 'T-150']);
  assert.match(cyc150.blockExplanation, /Ciclo de dependencias: T-150 → T-350 → T-150/);

  const miss400 = depMap.get('T-400');
  assert.equal(miss400.hasCycle, false);
  assert.equal(miss400.blockReason, 'missing_dep');
  assert.deepEqual(miss400.missingDeps, ['T-999']);
  assert.match(miss400.blockExplanation, /Requisito\(s\) ausente\(s\): T-999/);

  // 3) Paginación determinista de 40 nodos: T-041, T-201 y T-501 localizables por búsqueda o página
  const fullData = computeProjectMapData({ id: 'p-501' }, allTickets, depMap, { allTickets, page: 1, pageSize: 40 });
  assert.equal(fullData.globalTotal, 501);
  assert.equal(fullData.globalApproved, 100);
  const expectedPct = Math.round((100 / 501) * 100); // 20 %
  assert.equal(fullData.pct, expectedPct);
  assert.equal(fullData.pagination.totalPages, 13); // ceil(501 / 40)
  assert.equal(fullData.cycles.length, 2);
  assert.equal(fullData.missingDepTickets.length, 1);

  for (const targetId of ['T-041', 'T-201', 'T-501']) {
    const bySearch = paginateMapNodes(fullData.ordered, { search: targetId, pageSize: 40 });
    assert.equal(bySearch.items.some(t => t.id === targetId), true, `Localizable por búsqueda: ${targetId}`);
    const pageNum = paginateMapNodes(fullData.ordered, { page: null, selectedId: targetId, pageSize: 40 }).page;
    const byPage = paginateMapNodes(fullData.ordered, { page: pageNum, pageSize: 40 });
    assert.equal(byPage.items.some(t => t.id === targetId), true, `Localizable en página ${pageNum}: ${targetId}`);
  }

  // 4) Filtrar por aprobadas, disponibles o bloqueadas NO altera el porcentaje global (20 %)
  const onlyApproved = allTickets.filter(t => t.state === 'aprobado');
  const onlyBlocked = allTickets.filter(t => depMap.get(t.id)?.isDepBlocked);
  const onlyAvailable = allTickets.filter(t => depMap.get(t.id)?.isAvailable);

  for (const subset of [onlyApproved, onlyBlocked, onlyAvailable]) {
    const subData = computeProjectMapData({ id: 'p-501' }, subset, depMap, { allTickets, page: 1, pageSize: 40 });
    assert.equal(subData.pct, expectedPct, 'El porcentaje global permanece invariante al filtrar');
    assert.equal(subData.globalTotal, 501);
    assert.equal(subData.filteredTotal, subset.length);
  }
});

test('GK-45: tablero (abrirProyectoEdt), exportación (exportarProyectoEdt) y puente (readBoard / exportar_proyecto) devuelven T-041, T-201 y T-501', async () => {
  const pid = 'alta-80d94244437b2effcbb266dd8d7c1f9304651d9887a0ea7c';
  const uid = 'uid-owner-501';
  const seed = {
    [`edt_espacios/${pid}`]: { ownerUid: uid, memberUids: [], name: 'Escala 501', goal: 'Fronteras', schema: 1, revision: 1 },
    [`edt_portal_perfiles/${digest('cuenta-sync-v1:' + uid)}/identidad/edt`]: { uid, producto: 'edt', schema: 1 }
  };
  for (const t of build501Tickets()) seed[`edt_espacios/${pid}/tickets/${t.id}`] = t;

  const db = makePaginatedDb(seed);
  const roots = db.collection('edt_espacios');

  // 1) abrirProyectoEdt (cuenta-sync.mjs) -> devuelve los 501 tickets sin truncar en 250
  const handler = makeCuentaSync({
    db,
    enabled: true,
    entradaEdt: { projectId: 'geo-katu', appId: 'app-edt-test', verifyAppCheck: async () => ({ appId: 'app-edt-test' }) },
    verifyToken: async () => ({ uid, aud: 'geo-katu', email_verified: true }),
    now: () => '2026-12-14T20:00:00.000Z'
  });
  let openedBody = null;
  const res = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(b) { openedBody = b; return this; }
  };
  await handler({ method: 'POST', headers: { authorization: 'Bearer tok-valid-501', 'content-type': 'application/json', 'x-firebase-appcheck': 'ac-valid-501' }, rawBody: Buffer.from(JSON.stringify({ action: 'abrirProyectoEdt', projectId: pid })) }, res);
  assert.equal(res.code, 200);
  assert.equal(openedBody.tickets.length, 501);
  assert.equal(openedBody.truncated, false);
  const openIds = new Set(openedBody.tickets.map(t => t.id));
  assert.ok(openIds.has('T-041') && openIds.has('T-201') && openIds.has('T-501'));

  // 2) exportarProyectoEdt (acciones-edt.mjs) -> devuelve los 501 tickets sin truncar en 500
  const expOwner = await ejecutarAccionOwnerEdt({
    db, roots, uid, now: () => '2026-12-14T20:00:00.000Z', digest, stable, env: {},
    input: { action: 'exportarProyectoEdt', projectId: pid }
  });
  assert.equal(expOwner.ok, true);
  assert.equal(expOwner.plan.tickets.length, 501);
  const expIds = new Set(expOwner.plan.tickets.map(t => t.id));
  assert.ok(expIds.has('T-041') && expIds.has('T-201') && expIds.has('T-501'));

  // 3) Puente Drive (puente-orden.mjs): exportar_proyecto + board sin truncar en 200 ni 500
  const secret = 's'.repeat(40);
  const nowMs = Date.parse('2026-12-14T20:00:00.000Z');
  const bridge = makePuenteOrden({ db, enabled: true, secret, clock: () => nowMs });
  const payload = {
    protocol: 'EDT-BRIDGE/1',
    orderId: '22222222-2222-4222-8222-222222222245',
    op: 'exportar_proyecto',
    projectId: pid,
    payload: {}
  };
  const rawBody = JSON.stringify(payload);
  const nonce = '11111111-1111-4111-8111-111111111145';
  const sig = crypto.createHmac('sha256', secret).update(`${nowMs}.${nonce}.${rawBody}`).digest('hex');
  let bridgeBody = null;
  const bRes = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(b) { bridgeBody = b; return this; }
  };
  await bridge({
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-edt-ts': String(nowMs), 'x-edt-nonce': nonce, 'x-edt-sig': sig },
    rawBody: Buffer.from(rawBody),
    body: payload
  }, bRes);
  assert.equal(bRes.code, 200);
  assert.equal(bridgeBody.result.plan.tickets.length, 501);
  assert.equal(bridgeBody.board.tickets.length, 501, 'readBoard ya no trunca en 200');
  const bIds = new Set(bridgeBody.board.tickets.map(t => t.id));
  assert.ok(bIds.has('T-041') && bIds.has('T-201') && bIds.has('T-501'));
});
