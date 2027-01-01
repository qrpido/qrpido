import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

function runSwSim({ failMjs = false, htmlForMjs = false }) {
  const listeners = {};
  const old = 'edt-sovereign-anterior';
  let skipped = false, deleted = false;
  const cache = { async put() {} };
  const caches = {
    async open() { return cache; },
    async keys() { return [old]; },
    async delete(k) { deleted ||= k === old; }
  };
  const fetch = async url => {
    if (failMjs && url.includes('.mjs')) throw new Error('sin red');
    if (htmlForMjs && url.includes('.mjs')) {
      return { ok: true, status: 200, redirected: false, headers: new Headers({ 'content-type': 'text/html' }), clone: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }) };
    }
    return { ok: true, status: 200, redirected: false, headers: new Headers({ 'content-type': 'application/javascript' }), clone: () => ({ arrayBuffer: async () => new ArrayBuffer(0) }) };
  };
  const self = { addEventListener(k, f) { listeners[k] = f; }, skipWaiting() { skipped = true; }, clients: { claim() {} } };
  vm.runInNewContext(fs.readFileSync('public/edt/sw-edt.js', 'utf8'), { self, caches, fetch, URL, Headers, Response });
  const trigger = name => { let p; listeners[name]({ waitUntil(v) { p = v; } }); return p; };
  return { trigger, state: () => ({ skipped, deleted }) };
}

test('SW P0: rechaza instalacion si falla un .mjs y conserva cache anterior', async () => {
  const sim = runSwSim({ failMjs: true });
  await assert.rejects(() => sim.trigger('install'));
  assert.equal(sim.state().skipped, false);
  assert.equal(sim.state().deleted, false);
});

test('SW P0: rechaza instalacion si un .mjs responde HTML', async () => {
  const sim = runSwSim({ htmlForMjs: true });
  await assert.rejects(() => sim.trigger('install'));
  assert.equal(sim.state().skipped, false);
});
