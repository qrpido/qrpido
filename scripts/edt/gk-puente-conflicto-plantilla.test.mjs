import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';

function extractTemplate() {
  const src = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  const start = src.indexOf('function appsScriptTemplate(bridgeId)');
  assert.ok(start > -1, 'appsScriptTemplate encontrada');
  const end = src.indexOf('\nfunction ', start + 10);
  const fnSrc = src.slice(start, end);
  return vm.runInNewContext(`(${fnSrc})('bridge-test-1')`);
}

function makeFolder(name) {
  const files = new Map();
  const folders = new Map();
  const folder = {
    name, files, folders,
    getFoldersByName(n) { const arr = folders.has(n) ? [folders.get(n)] : []; let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; },
    createFolder(n) { const sub = makeFolder(n); folders.set(n, sub); return sub; },
    getFiles() { const arr = [...files.values()]; let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; },
    getFilesByName(n) { const arr = files.has(n) ? [files.get(n)] : []; let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; },
    createFile(n, content) {
      const f = {
        _name: n, _content: String(content), _parent: folder,
        getName: () => f._name,
        getBlob: () => ({ getDataAsString: () => f._content }),
        setContent: c => { f._content = String(c); },
        getLastUpdated: () => new Date('2026-12-14T16:00:00Z'),
        moveTo: target => { f._parent.files.delete(f._name); f._parent = target; target.files.set(f._name, f); }
      };
      files.set(n, f);
      return f;
    }
  };
  return folder;
}

test('Plantilla Apps Script: guarda plan completo con proof/notes y evita sobrescribir ante edición simultánea', () => {
  const scriptCode = extractTemplate();
  const root = makeFolder('root');
  const propsStore = new Map([['EDT_PUENTE_SECRET', 'secreto-de-prueba-123456']]);
  const pid = 'alta-demo1234';
  const fname = `tablero_${pid}.json`;

  const fullPlan = {
    protocol: 'EDT/1', type: 'plan', exportedAt: '2026-12-14T16:00:00Z',
    projectId: pid, name: 'Demo', goal: 'G',
    tickets: [{ id: 'T-1', title: 'Uno', state: 'revision', mission: 'M1', proof: 'Evidencia real', notes: 'Nota real', criteria: ['OK'], deps: [], checks: [], files: [] }]
  };

  let onFetch = null; let httpStatus = 200;
  const sandbox = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => propsStore.get(k) || null, setProperty: (k, v) => propsStore.set(k, String(v)) }) },
    DriveApp: { getRootFolder: () => root, getFolderById: () => root },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      getUuid: () => 'uuid-test-1',
      computeHmacSha256Signature: (m, s) => [...crypto.createHmac('sha256', s).update(m).digest()],
      computeDigest: (_a, m) => [...crypto.createHash('sha256').update(m).digest()],
      DigestAlgorithm: { SHA_256: 'sha256' }
    },
    UrlFetchApp: { fetch: (_u, opts) => ({ getResponseCode: () => httpStatus,
      getContentText: () => onFetch(opts) }) }
  };
  vm.runInNewContext(scriptCode, sandbox);

  const buz = root.createFolder('GEOKATU_Buzon_Gemini');
  const entrada = buz.createFolder('entrada');
  const salida = buz.createFolder('salida');
  const recibos = salida.createFolder('recibos');

  // Caso 1: orden en entrada/ guarda plan completo con proof y notes
  entrada.createFile('orden1.json', JSON.stringify({ protocol: 'EDT-BRIDGE/1', orderId: 'o1', projectId: pid, op: 'importar_lote', payload: { tickets: fullPlan.tickets } }));
  onFetch = () => JSON.stringify({ ok: true, orderId:'o1', plan: fullPlan, board: { project: { id: pid }, tickets: [{ id: 'T-1' }] } });
  sandbox.procesarBuzonEdt();

  const saved = JSON.parse(salida.files.get(fname).getBlob().getDataAsString());
  assert.equal(saved.protocol, 'EDT/1');
  assert.equal(saved.tickets[0].proof, 'Evidencia real');
  assert.equal(saved.tickets[0].notes, 'Nota real');
  assert.ok(propsStore.get('HASH_' + fname));

  // Caso 2: edición simultánea en salida/ mientras corre otra orden en entrada/ -> NO sobrescribe y crea recibo de conflicto
  const concurrentEdit = JSON.stringify({ ...fullPlan, editedBy: 'Humano', tickets: [{ ...fullPlan.tickets[0], notes: 'EDICION_SIMULTANEA_NO_PISAR' }] }, null, 2);
  entrada.createFile('orden2.json', JSON.stringify({ protocol: 'EDT-BRIDGE/1', orderId: 'o2', projectId: pid, op: 'importar_lote', payload: { tickets: fullPlan.tickets } }));
  onFetch = () => {
    salida.files.get(fname).setContent(concurrentEdit);
    return JSON.stringify({ ok: true, orderId:'o2', plan: fullPlan });
  };
  sandbox.procesarBuzonEdt();

  const afterConflict = JSON.parse(salida.files.get(fname).getBlob().getDataAsString());
  assert.equal(afterConflict.tickets[0].notes, 'EDICION_SIMULTANEA_NO_PISAR');
  assert.ok(recibos.files.has('conflicto_' + fname), 'Debe crear recibo de conflicto');
});


test('GK-57-C3: entrega confirmada y recuperación de fallos', () => {
  const scriptCode = extractTemplate();
  const root = makeFolder('root');
  const propsStore = new Map([['EDT_PUENTE_SECRET', 'secreto-de-prueba-123456']]);
  const pid = 'alta-demo1234';
  const fname = `tablero_${pid}.json`;

  const fullPlan = {
    protocol: 'EDT/1', type: 'plan', exportedAt: '2026-12-14T16:00:00Z',
    projectId: pid, name: 'Demo', goal: 'G',
    tickets: [{ id: 'T-1', title: 'Uno', state: 'revision', mission: 'M1', proof: 'Evidencia real', notes: 'Nota real', criteria: ['OK'], deps: [], checks: [], files: [] }]
  };

  let onFetch = null; let httpStatus = 200;
  const sandbox = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => propsStore.get(k) || null, setProperty: (k, v) => propsStore.set(k, String(v)) }) },
    DriveApp: { getRootFolder: () => root, getFolderById: () => root },
    MimeType: { PLAIN_TEXT: 'text/plain' },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: t => ({ setMimeType: () => t }) },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      getUuid: () => 'uuid-test-1',
      computeHmacSha256Signature: (m, s) => [...crypto.createHmac('sha256', s).update(m).digest()],
      computeDigest: (_a, m) => [...crypto.createHash('sha256').update(m).digest()],
      DigestAlgorithm: { SHA_256: 'sha256' }
    },
    UrlFetchApp: { fetch: (_u, opts) => ({ getResponseCode: () => httpStatus,
      getContentText: () => onFetch(opts) }) }
  };
  vm.runInNewContext(scriptCode, sandbox);

  const buz = root.createFolder('GEOKATU_Buzon_Gemini');
  const entrada = buz.createFolder('entrada');
  const salida = buz.createFolder('salida');
  const recibos = salida.createFolder('recibos');



  const order=id=>JSON.stringify({
    protocol:'EDT-BRIDGE/1',
    orderId:id,
    projectId:pid,
    op:'importar_lote',
    payload:{tickets:fullPlan.tickets}
  });

  const run=()=>sandbox.procesarBuzonEdt();

  entrada.createFile('pendiente.json',order('p1'));

  httpStatus=503;
  onFetch=()=>JSON.stringify({
    ok:false,error:'TEMPORAL'
  });

  run();

  assert.ok(entrada.files.has('pendiente.json'));
  assert.ok(!buz.folders.get('procesados')
    .files.has('pendiente.json'));

  httpStatus=200;
  onFetch=()=>'<html>Error temporal</html>';

  run();
  assert.ok(entrada.files.has('pendiente.json'));

  onFetch=()=>JSON.stringify({
    ok:true,orderId:'otra',plan:fullPlan
  });

  run();
  assert.ok(entrada.files.has('pendiente.json'));

  onFetch=()=>JSON.stringify({
    ok:true,orderId:'p1',plan:{
      ...fullPlan,projectId:'otro-proyecto'
    }
  });

  run();

  assert.ok(entrada.files.has('pendiente.json'));
  assert.ok(!salida.files.has('tablero_otro-proyecto.json'));

  onFetch=()=>JSON.stringify({
    ok:true,orderId:'p1',plan:fullPlan
  });

  run();

  assert.ok(!entrada.files.has('pendiente.json'));
  assert.ok(buz.folders.get('procesados')
    .files.has('pendiente.json'));

  entrada.createFile('invalida.json','{incorrecto');

  run();

  assert.ok(buz.folders.get('rechazados')
    .files.has('invalida.json'));

  entrada.createFile('rechazada.json',order('p2'));

  httpStatus=400;
  onFetch=()=>JSON.stringify({
    ok:false,error:'LOTE_INVALIDO'
  });

  run();

  assert.ok(buz.folders.get('rechazados')
    .files.has('rechazada.json'));

  httpStatus=200;

  entrada.createFile('red.json',order('p3'));
  entrada.createFile('sana.json',order('p4'));

  onFetch=opts=>{
    const req=JSON.parse(opts.payload);
    if(req.orderId==='p3')
      throw Error('SIN_CONEXION');
    return JSON.stringify({
      ok:true,orderId:req.orderId,plan:fullPlan
    });
  };

  run();

  assert.ok(entrada.files.has('red.json'));
  assert.ok(buz.folders.get('procesados')
    .files.has('sana.json'));
  assert.ok(recibos.files.has('error_entrada_red.json'));
});
