import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readBoundedEvents } from '../../functions-edt/server/contexto-ticket.mjs';

test('Blindaje costos: runtime.cjs acota memoria, concurrencia, timeout y maxInstances', () => {
  const rt = fs.readFileSync('functions-edt/runtime.cjs', 'utf8');
  assert.match(rt, /memory:'256MiB'/);
  assert.match(rt, /concurrency:10/);
  assert.match(rt, /timeoutSeconds:20/);
  assert.match(rt, /maxInstances:5/);
  assert.doesNotMatch(rt, /minInstances\s*:/);
});

test('Blindaje costos: readBoundedEvents filtra por ticket sin escanear toda la coleccion', async () => {
  let scannedAll = false, usedWhere = '', usedLimit = 0;
  const col = {
    where(f, op, v) {
      usedWhere = f + op + v;
      return {
        limit(n) { usedLimit = n; return { get: async () => ({ docs: [{ id: 'e1', data: () => ({ ticket: v }) }] }) }; }
      };
    },
    orderBy() { scannedAll = true; throw new Error('No debe escanear todo'); }
  };
  const docs = await readBoundedEvents(col, { ticketId: 'GK-41', maxDocs: 250 });
  assert.equal(scannedAll, false);
  assert.equal(usedWhere, 'ticket==GK-41');
  assert.equal(usedLimit, 250);
  assert.equal(docs.length, 1);
});

test('Blindaje costos: app.mjs omite auto-polling sin sync remota y frena tras 3 fallos', () => {
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /function hasRemoteAutoSync\(/);
  assert.match(app, /hydrateFailCount >= 3/);
});
