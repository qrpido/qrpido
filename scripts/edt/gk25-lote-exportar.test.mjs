import { proyectarRiel } from '../../functions-edt/server/riel-privado.mjs';
import { buildModuleTree, computeDependencyStatus } from '../../public/edt/v-edt-vivo-1/hierarchy.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';
import { makePuenteLlaves } from '../../functions-edt/server/puente-llaves.mjs';
import { makePuenteOrden } from '../../functions-edt/server/puente-orden.mjs';

function makeDb() {
  const store = new Map();
  const ref = parts => ({
    id: parts.at(-1), _k: parts.join('/'),
    collection: n => ({
      doc: id => ref([...parts, n, id]),
      limit: () => ({
        async get() {
          const prefix = [...parts, n].join('/') + '/';
          const docs = [];
          for (const [k, v] of store.entries()) {
            if (k.startsWith(prefix) && !k.slice(prefix.length).includes('/')) {
              docs.push({ id: k.slice(prefix.length), data: () => structuredClone(v) });
            }
          }
          return { docs };
        }
      })
    }),
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; },
    async set(v) { store.set(parts.join('/'), structuredClone(v)); },
    async update(p) { store.set(parts.join('/'), { ...store.get(parts.join('/')), ...structuredClone(p) }); }
  });
  return {
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    get(k) { return structuredClone(store.get(k)); },
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
}

test('GK-25: importarLoteEdt (skip, update parcial, validación deps) y exportarProyectoEdt', async () => {
  const db = makeDb();
  const roots = db.collection('edt_espacios');
  db.set('edt_espacios/proj-pyro', { schema: 1, ownerUid: 'uid-owner', name: 'PYRORIG', goal: 'Animación 2D' });
  db.set('edt_espacios/proj-pyro/tickets/R15', { id: 'R15', title: 'Peso original', goal: 'Viejo', mission: 'Locomoción', state: 'activo', rev: 2, criteria: ['C1'], deps: [] });

  const ctx = { db, roots, uid: 'uid-owner', now: () => '2026-12-13T16:00:00Z' };

  // 1. Modo skip: omite R15 existente, crea R16A y detecta dep faltante Z99
  const r1 = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: {
      action: 'importarLoteEdt',
      projectId: 'proj-pyro',
      onDuplicate: 'skip',
      tickets: [
        { id: 'R15', title: 'No debe sobrescribir' },
        { id: 'R16A', title: 'Movimiento secundario', mission: 'Locomoción', deps: ['R15', 'Z99'], state: 'en_curso' }
      ]
    }
  });
  assert.equal(r1.created, 1);
  assert.equal(r1.skipped, 1);
  assert.equal(r1.missingDeps.length, 1);
  assert.equal(r1.missingDeps[0].missing, 'Z99');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').title, 'Peso original');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R16A').state, 'activo');

  // 2. Modo update parcial: actualiza título de R15 sin perder su goal ni mission
  const r2 = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: {
      action: 'importarLoteEdt',
      projectId: 'proj-pyro',
      onDuplicate: 'update',
      tickets: [{ id: 'R15', title: 'Transferencia de peso v2' }]
    }
  });
  assert.equal(r2.updated, 1);
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').title, 'Transferencia de peso v2');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').goal, 'Viejo');
  assert.equal(db.get('edt_espacios/proj-pyro/tickets/R15').rev, 3);

  // 3. Exportar proyecto completo EDT/1
  const exp = await ejecutarAccionOwnerEdt({ ...ctx, input: { action: 'exportarProyectoEdt', projectId: 'proj-pyro' } });
  assert.equal(exp.ok, true);
  assert.equal(exp.plan.protocol, 'EDT/1');
  assert.equal(exp.plan.tickets.length, 2);
});

test('GK-25: puente Drive importar_lote y exportar_proyecto con aislamiento por uid', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T16:00:00Z');
  const master = 'm'.repeat(64);
  db.set('edt_espacios/proj-1', { schema: 1, ownerUid: 'uid-A', name: 'PYRORIG', goal: 'Batch' });

  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-A' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const callJson = async (h, headers, body) => {
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'A' });
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', k.json.secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': k.json.bridgeId }, body);
  };

  const imp = await send({
    protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-1', op: 'importar_lote',
    payload: { tickets: [{ id: 'F01', title: 'Rig base', mission: 'Fábrica' }, { id: 'F02', title: 'Visemas', deps: ['F01'] }] }
  });
  assert.equal(imp.status, 200);
  assert.equal(imp.json.result.created, 2);

  const exp = await send({ protocol: 'EDT-BRIDGE/1', orderId: crypto.randomUUID(), projectId: 'proj-1', op: 'exportar_proyecto' });
  assert.equal(exp.status, 200);
  assert.equal(exp.json.result.plan.tickets.length, 2);
});

test('GK-55: conserva módulos al reabrir y al reimportar', async () => {
  const db = makeDb();
  const roots = db.collection('edt_espacios');
  const uid = 'uid-owner';
  const projectId = 'proyecto-gk55';
  const copyId = 'copia-gk55';
  const base = 'edt_espacios/' + projectId;
  const context = { db, roots, uid, now: () => '2026-12-13T16:00:00Z' };
  const act = input => ejecutarAccionOwnerEdt({ ...context, input });
  const project = { schema: 1, ownerUid: uid, name: 'Prueba GK-55', goal: 'Verificar módulos' };
  db.set(base, project);
  db.set('edt_espacios/' + copyId, project);
  db.set(base + '/tickets/ANT', {
    id: 'ANT', title: 'Tarea antigua', criteria: ['Conservar'], deps: [], state: 'pendiente', rev: 1
  });

  const batch = await act({ action: 'importarLoteEdt', projectId, onDuplicate: 'skip', tickets: [
    { id: 'T1', title: '01 · Primera', mission: 'Inicio / Diagnóstico', criteria: ['Leer'], deps: [] },
    { id: 'T2', title: '02 · Segunda', mission: 'Inicio', criteria: ['Editar'], deps: ['T1'] }
  ] });
  assert.equal(batch.created, 2);
  await act({ action: 'actualizarTicketEdt', projectId, ticketId: 'T2', patch: { mission: 'Evidencia' } });

  async function reopen(id) {
    const snapshot = await roots.doc(id).collection('tickets').limit(251).get();
    const stored = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }));
    return proyectarRiel(stored, [], uid).tickets;
  }

  const reopened = await reopen(projectId);
  const byId = rows => Object.fromEntries(rows.map(row => [row.id, row.mission]));
  assert.deepEqual(byId(reopened), { T1: 'Inicio / Diagnóstico', T2: 'Evidencia', ANT: 'General' });
  const tree = buildModuleTree(reopened, computeDependencyStatus(reopened));
  assert.deepEqual(tree.map(node => node.name).sort(), ['Evidencia', 'General', 'Inicio']);
  const nested = tree.find(node => node.name === 'Inicio').children.find(node => node.name === 'Diagnóstico');
  assert.equal(nested.stats.total, 1);
  assert.equal(nested.stats.pct, 0);

  const exported = await act({ action: 'exportarProyectoEdt', projectId });
  const imported = await act({
    action: 'importarLoteEdt', projectId: copyId, onDuplicate: 'skip', tickets: exported.plan.tickets
  });
  assert.equal(imported.created, 3);
  const shape = rows => rows.map(({ id, title, mission, criteria, deps }) =>
    ({ id, title, mission, criteria, deps })).sort((a, b) => a.id.localeCompare(b.id));
  assert.deepEqual(shape(await reopen(copyId)), shape(reopened));
});

test('EDT: conservar evidencia durante importación parcial', async () => {
  const db=makeDb();
  const roots=db.collection('edt_espacios');
  const projectId='proj-pyro';
  const uid='uid-owner';
  const root='edt_espacios/'+projectId;
  const key=root+'/tickets/T01';
  db.set(root,{schema:1,ownerUid:uid,name:'QA',goal:'Prueba'});
  const run=input=>ejecutarAccionOwnerEdt({
    db,roots,uid,now:()=>new Date().toISOString(),
    input:{projectId,...input}
  });
  const lote=ticket=>run({
    action:'importarLoteEdt',
    onDuplicate:'update',
    tickets:[ticket]
  });
  await lote({id:'T01',title:'Prueba',proof:'A',notes:'Nota'});
  assert.equal(db.get(key).proof,'A');
  await lote({id:'T01',title:'Modificado'});
  assert.equal(db.get(key).proof,'A');
  assert.equal(db.get(key).notes,'Nota');
  await lote({id:'T01',proof:'B'});
  assert.equal(db.get(key).proof,'B');
  const exp=await run({action:'exportarProyectoEdt'});
  const t=exp.plan.tickets.find(x=>x.id==='T01');
  assert.equal(t.proof,'B');
  assert.equal(t.notes,'Nota');
});

test('EDT: recuperación selectiva de evidencias Drive', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T16:00:00Z');
  const master = 'm'.repeat(64);
  db.set('edt_espacios/proj-1', { schema: 1, ownerUid: 'uid-A', name: 'PYRORIG', goal: 'Batch' });

  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-A' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const callJson = async (h, headers, body) => {
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'A' });
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', k.json.secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': k.json.bridgeId }, body);
  };


  const root='edt_espacios/proj-1/tickets/';
  const base={
    title:'Original',goal:'Conservar objetivo',
    mission:'Inspector',state:'revision',
    rev:4,notes:'Nota humana',
    criteria:['Verificar'],deps:[],checks:[]
  };

  db.set(root+'GK-33',{...base,id:'GK-33',proof:''});
  db.set(root+'GK-40',{...base,id:'GK-40',proof:'Evidencia humana'});

  const order=tickets=>({
    protocol:'EDT-BRIDGE/1',
    orderId:crypto.randomUUID(),
    projectId:'proj-1',
    op:'importar_lote',
    payload:{onDuplicate:'fill_missing_proof',tickets}
  });

  const request=order([
    {id:'GK-33',proof:'Informe Gemini'},
    {id:'GK-40',proof:'Intento de reemplazo'},
    {id:'GK-99',proof:'Ticket inexistente'}
  ]);

  const first=await send(request);
  assert.equal(first.status,200,JSON.stringify(first.json));
  assert.equal(first.json.result.updated,1);
  assert.equal(first.json.result.skipped,2);
  assert.equal(first.json.result.created,0);

  const recovered=db.get(root+'GK-33');
  assert.equal(recovered.proof,'Informe Gemini');
  assert.equal(recovered.rev,5);

  for(const field of ['title','goal','mission','state','notes',
    'criteria','deps','checks']){
    assert.deepEqual(recovered[field],base[field]);
  }

  assert.deepEqual(db.get(root+'GK-40'),{
    ...base,id:'GK-40',proof:'Evidencia humana'
  });
  assert.equal(db.get(root+'GK-99'),undefined);

  const replay=await send(request);
  assert.equal(replay.status,200);
  assert.deepEqual(db.get(root+'GK-33'),recovered);

  const repeat=await send(order(request.payload.tickets));
  assert.equal(repeat.status,200);
  assert.equal(repeat.json.result.updated,0);
  assert.deepEqual(db.get(root+'GK-33'),recovered);

  const invalid=await send(order([
    {id:'GK-33',proof:'Otra',state:'aprobado'}
  ]));
  assert.ok(invalid.status>=400);
  assert.deepEqual(db.get(root+'GK-33'),recovered);

  const empty=await send(order([{id:'GK-33',proof:'   '}]));
  assert.ok(empty.status>=400);
});


test('GK-57-C2: reintentos, aislamiento y contrato Drive', async () => {
  const db = makeDb();
  const now = Date.parse('2026-12-13T16:00:00Z');
  const master = 'm'.repeat(64);
  db.set('edt_espacios/proj-1', { schema: 1, ownerUid: 'uid-A', name: 'PYRORIG', goal: 'Batch' });

  const hLlaves = makePuenteLlaves({ db, masterSecret: master, enabled: true, clock: () => now, verifyIdToken: async () => ({ uid: 'uid-A' }) });
  const hOrden = makePuenteOrden({ db, secret: master, enabled: true, clock: () => now });

  const callJson = async (h, headers, body) => {
    let status = 0, json = null;
    await h(
      { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, rawBody: Buffer.from(JSON.stringify(body)) },
      { setHeader() {}, status(s) { status = s; return this; }, json(j) { json = j; return this; } }
    );
    return { status, json };
  };

  const k = await callJson(hLlaves, { authorization: 'Bearer tok-12345678901234567890' }, { op: 'crear', label: 'A' });
  const send = body => {
    const raw = JSON.stringify(body);
    const nonce = crypto.randomUUID();
    const sig = crypto.createHmac('sha256', k.json.secret).update(`${now}.${nonce}.${raw}`).digest('hex');
    return callJson(hOrden, { 'x-edt-ts': String(now), 'x-edt-nonce': nonce, 'x-edt-sig': sig, 'x-edt-bridge-id': k.json.bridgeId }, body);
  };


  const order=(payload)=>({
    protocol:'EDT-BRIDGE/1',
    orderId:crypto.randomUUID(),
    projectId:'proj-1',
    op:'importar_lote',
    payload
  });

  const req=order({
    onDuplicate:'update',
    tickets:[{
      id:'GK-57',
      title:'Transferencia Drive',
      proof:'Evidencia original',
      notes:'Nota original'
    }]
  });

  const first=await send(req);
  assert.equal(first.status,200);
  assert.equal(first.json.result.created,1);

  const key='edt_espacios/proj-1/tickets/GK-57';
  const before=structuredClone(db.get(key));

  const replay=await send(req);

  assert.equal(replay.status,200);
  assert.equal(replay.json.idempotentReplay,true);
  assert.equal(replay.json.plan.protocol,'EDT/1');
  assert.equal(replay.json.plan.projectId,'proj-1');

  const ticket=replay.json.plan.tickets.find(
    t=>t.id==='GK-57'
  );

  assert.equal(ticket.proof,'Evidencia original');
  assert.equal(ticket.notes,'Nota original');
  assert.deepEqual(db.get(key),before);

  const invalidMode=await send(order({
    onDuplicate:'modo_inexistente',
    tickets:[{id:'GK-57',proof:'Incorrecta'}]
  }));

  assert.equal(invalidMode.status,400);
  assert.deepEqual(db.get(key),before);

  const foreign=await send(order({
    onDuplicate:'update',
    plan:{
      projectId:'proj-2',
      tickets:[{id:'GK-57',proof:'Ajena'}]
    }
  }));

  assert.equal(foreign.status,400);
  assert.deepEqual(db.get(key),before);

  const compact=order({
    compact:true,
    onDuplicate:'skip',
    tickets:[{id:'GK-57',title:'Ignorar'}]
  });

  assert.equal((await send(compact)).status,200);

  const compactReplay=await send(compact);

  assert.equal(compactReplay.status,200);
  assert.equal(compactReplay.json.board,undefined);
  assert.equal(compactReplay.json.plan,undefined);

  db.set('edt_espacios/proj-1',{
    schema:1,
    ownerUid:'uid-B',
    name:'Acceso retirado',
    goal:'Prueba'
  });

  const denied=await send(req);
  assert.equal(denied.status,403);
  assert.equal(denied.json.plan,undefined);
  assert.equal(denied.json.board,undefined);
});


test('GK-57-C4B: aislamiento y confirmación de Drive', async () => {
  const {sealSecret}=await import(
    '../../functions-edt/server/puente-llaves.mjs'
  );

  const db=makeDb();
  const roots=db.collection('edt_espacios');
  const uid='uid-owner';
  const projectId='proj-gk57';
  const root='edt_espacios/'+projectId;
  const master='m'.repeat(64);
  const previous='2026-12-10T10:00:00.000Z';

  db.set(root,{
    schema:1,
    ownerUid:uid,
    name:'Drive QA',
    goal:'Validación',
    mailbox:{lastSyncAt:previous,dirty:true}
  });

  let calls=0;
  let response=()=>null;
  let clock=Date.parse('2026-12-16T10:00:00Z');

  const run=()=>ejecutarAccionOwnerEdt({
    db,roots,uid,
    input:{action:'sincronizarBuzonEdt',projectId},
    now:()=>new Date(clock+=1000).toISOString(),
    env:{
      EDT_VAULT_MASTER_SECRET:master,
      EDT_APPSCRIPT_MAILBOX_URL:'https://global.invalid',
      EDT_APPSCRIPT_BRIDGE_SECRET:'x'.repeat(32)
    },
    fetchImpl:async(url,opts)=>{
      calls++;
      assert.ok(url.startsWith('https://script.google.com/'));
      return {
        ok:true,status:200,
        json:async()=>response(opts)
      };
    }
  });

  const missing=await run();

  assert.equal(missing.remoteDispatched,false);
  assert.equal(missing.remoteError,'BOVEDA_SIN_WEBHOOK');
  assert.equal(calls,0);
  assert.equal(db.get(root).mailbox.lastSyncAt,previous);

  db.set('edt_boveda_owner/'+uid,{
    appsScriptUrl:{
      enc:sealSecret('https://script.google.com/macros/s/demo/exec',master)
    },
    appsScriptSecret:{
      enc:sealSecret('s'.repeat(32),master)
    }
  });

  for(const value of [
    null,
    {ok:true},
    {ok:true,written:true,projectId:'otro'},
    {ok:true,written:true,projectId,requestHash:'incorrecto'},
    {ok:false,error:'CONFLICTO_EDICION_DRIVE'}
  ]){
    response=()=>value;
    const r=await run();
    assert.equal(r.remoteDispatched,false);
    assert.equal(db.get(root).mailbox.dirty,true);
    assert.equal(db.get(root).mailbox.lastSyncAt,previous);
  }

  response=opts=>({
    ok:true,written:true,projectId,
    requestHash:crypto.createHash('sha256')
      .update(opts.body,'utf8').digest('hex')
  });

  const success=await run();

  assert.equal(success.remoteDispatched,true);
  assert.equal(db.get(root).mailbox.dirty,false);
  assert.notEqual(db.get(root).mailbox.lastSyncAt,previous);

  const confirmed=db.get(root).mailbox.lastSyncAt;

  response=()=>{throw Error('Respuesta ilegible')};

  const failure=await run();

  assert.equal(failure.remoteDispatched,false);
  assert.equal(db.get(root).mailbox.lastSyncAt,confirmed);
  assert.equal(db.get(root).mailbox.dirty,true);
});
