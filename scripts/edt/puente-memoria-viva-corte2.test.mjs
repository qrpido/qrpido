import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createHash, createHmac, randomUUID } from 'node:crypto';

function extractAppsScriptSource() {
  const appSrc = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  const m = appSrc.match(/function appsScriptTemplate\([^)]*\)\s*\{[\s\S]*?return \[([\s\S]*?)\]\.join\('\\n'\);\s*\}/);
  assert.ok(m, 'No se encontró appsScriptTemplate en app.mjs');
  const lines = vm.runInNewContext(`[${m[1]}]`, {
    bridgeUrl: 'https://geokatu.com/edt-api/puente/orden',
    bridgeId: 'br_test',
    folderName: 'GEOKATU_Buzon_Gemini',
    folderId: ''
  });
  return lines.join('\n');
}

function makeDriveMock() {
  const makeFolder = name => {
    const files = new Map();
    const folders = new Map();
    const folder = {
      name,
      files,
      folders,
      getFoldersByName(n) {
        const hit = folders.get(n);
        let done = false;
        return { hasNext: () => !!hit && !done, next: () => { done = true; return hit; } };
      },
      createFolder(n) {
        const sub = makeFolder(n);
        folders.set(n, sub);
        return sub;
      },
      getFilesByName(n) {
        const hit = files.get(n);
        let done = false;
        return { hasNext: () => !!hit && !done, next: () => { done = true; return hit; } };
      },
      getFiles() {
        const arr = [...files.values()];
        let i = 0;
        return { hasNext: () => i < arr.length, next: () => arr[i++] };
      },
      createFile(n, content) {
        const fileObj = {
          _name: n,
          _content: String(content),
          _updated: new Date('2026-12-16T02:00:00.000Z'),
          getName: () => n,
          getBlob: () => ({ getDataAsString: () => fileObj._content }),
          setContent: c => { fileObj._content = String(c); },
          getLastUpdated: () => fileObj._updated,
          moveTo: dest => {
            files.delete(n);
            dest.files.set(n, fileObj);
          }
        };
        files.set(n, fileObj);
        return fileObj;
      }
    };
    return folder;
  };
  const root = makeFolder('ROOT');
  return {
    root,
    DriveApp: { getRootFolder: () => root, getFolderById: () => root }
  };
}

test('Corte 2 · UI muestra remoteError y plantilla Apps Script protege doPost y registra errores sin catch mudos', () => {
  const appSrc = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  // GK-57-C4A · Verificar el tratamiento del error
  const syncStart = appSrc.indexOf("action: 'sincronizarBuzonEdt'");
  const syncEnd = appSrc.indexOf('const saveCadBtn', syncStart);
  assert.ok(syncStart >= 0 && syncEnd > syncStart);
  const syncUi = appSrc.slice(syncStart, syncEnd);
  assert.ok(syncUi.includes('r.remoteError'),
    'La interfaz debe evaluar el error remoto');
  assert.ok(syncUi.includes('toast('),
    'La interfaz debe informar al usuario');
  assert.ok(
    syncUi.includes('String(r.remoteError)') ||
    (syncUi.includes('mb.pending') &&
     syncUi.includes('mb.conflict') &&
     syncUi.includes('mb.setup')),
    'Debe mostrar el error o su explicación traducida'
  );
  assert.ok(!appSrc.includes('catch (_) {}'), 'appsScriptTemplate no debe tener catch (_) {} mudos');

  const gsCode = extractAppsScriptSource();
  const { root, DriveApp } = makeDriveMock();
  const propsMap = new Map([['EDT_PUENTE_SECRET', 's'.repeat(64)]]);
  const sandbox = {
    DriveApp,
    MimeType: { PLAIN_TEXT: 'text/plain' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => propsMap.get(k) || null,
        setProperty: (k, v) => propsMap.set(k, String(v))
      })
    },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: txt => ({ txt, setMimeType() { return this; } })
    },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      DigestAlgorithm: { SHA_256: 'sha256' },
      getUuid: () => randomUUID(),
      computeHmacSha256Signature: (msg, secret) => [...createHmac('sha256', secret).update(msg).digest()],
      computeDigest: (_alg, msg) => [...createHash('sha256').update(msg).digest()]
    },
    UrlFetchApp: {
      fetch: () => ({ getContentText: () => '{"ok":true}' })
    }
  };
  vm.runInNewContext(gsCode, sandbox);

  // 1) doPost inicial crea salida/tablero_p1.json
  const payload1 = JSON.stringify({ action: 'sync_mailbox', projectId: 'p1', plan: { protocol: 'EDT/1', type: 'plan', projectId: 'p1', tickets: [{ id: 'T-1', title: 'Base' }] } });
  const sig1 = createHmac('sha256', 's'.repeat(64)).update(payload1).digest('hex');
  const res1 = JSON.parse(sandbox.doPost({ postData: { contents: payload1 }, parameter: { sig: sig1 } }).txt);
  assert.equal(res1.ok, true);
  // GK-57-C4B · Recibo emitido por la plantilla
  assert.equal(res1.written, true);
  assert.equal(res1.projectId, 'p1');
  assert.equal(
    res1.requestHash,
    createHash('sha256').update(payload1).digest('hex')
  );

  const buz = root.folders.get('GEOKATU_Buzon_Gemini');
  const salida = buz.folders.get('salida');
  const recibos = salida.folders.get('recibos');
  const tabFile = salida.files.get('tablero_p1.json');

  // 2) Un agente edita tablero_p1.json en Drive; un doPost posterior NO debe pisarlo
  tabFile.setContent(JSON.stringify({ projectId: 'p1', tickets: [{ id: 'T-1', title: 'Editado por agente' }] }));
  const payload2 = JSON.stringify({ action: 'sync_mailbox', projectId: 'p1', plan: { protocol: 'EDT/1', type: 'plan', projectId: 'p1', tickets: [{ id: 'T-1', title: 'Viejo Firestore' }] } });
  const sig2 = createHmac('sha256', 's'.repeat(64)).update(payload2).digest('hex');
  const res2 = JSON.parse(sandbox.doPost({ postData: { contents: payload2 }, parameter: { sig: sig2 } }).txt);
  assert.equal(res2.ok, false);
  assert.equal(res2.error, 'CONFLICTO_EDICION_DRIVE');
  assert.ok(tabFile.getBlob().getDataAsString().includes('Editado por agente'));
  assert.ok(recibos.files.has('conflicto_dopost_tablero_p1.json'));

  // 3) procesarBuzonEdt ante JSON truncado en salida/ registra error_sync_tablero_p1.json en recibos/
  tabFile.setContent('{"projectId":"p1","tickets":[{"id":"T-1"');
  sandbox.procesarBuzonEdt();
  assert.ok(recibos.files.has('error_sync_tablero_p1.json'));
});
