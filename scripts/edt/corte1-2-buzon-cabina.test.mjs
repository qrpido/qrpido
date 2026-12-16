import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ejecutarAccionOwnerEdt } from '../../functions-edt/server/acciones-edt.mjs';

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
    async get() { const v = store.get(parts.join('/')); return { exists: v !== undefined, data: () => structuredClone(v) }; }
  });
  return {
    store,
    collection: n => ({ doc: id => ref([n, id]) }),
    set(k, v) { store.set(k, structuredClone(v)); },
    get(k) { return structuredClone(store.get(k)); },
    async runTransaction(fn) {
      return fn({
        async get(r) { const v = store.get(r._k); return { exists: v !== undefined, data: () => structuredClone(v) }; },
        create(r, v) { store.set(r._k, structuredClone(v)); },
        set(r, v) { store.set(r._k, structuredClone(v)); },
        update(r, p) { store.set(r._k, { ...store.get(r._k), ...structuredClone(p) }); }
      });
    }
  };
}

test('Corte 1+2: buzón adaptativo, bóveda AES-256-GCM write-only y compuerta de deploy 2-pasos', async () => {
  const db = makeDb();
  const roots = db.collection('edt_espacios');
  const env = { EDT_PUENTE_SECRET: 'm'.repeat(64) };
  const digest = s => crypto.createHash('sha256').update(s).digest('hex');
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });

    // GK-57-C4A · Recibo verificable del buzón
    if (url.startsWith('https://script.google.com/') &&
        opts?.body) {
      const request = JSON.parse(opts.body);

      if (request.action === 'sync_mailbox') {
        const receipt = {
          ok: true,
          written: true,
          projectId: request.projectId,
          requestHash: digest(opts.body)
        };

        return {
          ok: true,
          status: 200,
          async json() {
            return receipt;
          }
        };
      }
    }
    return { ok: true, status: 204, async json() { return { ok: true }; } };
  };

  db.set('edt_espacios/proj-demo', { schema: 1, ownerUid: 'uid-owner', name: 'Demo', goal: 'Test' });
  db.set('edt_espacios/proj-demo/tickets/GK-33', { id: 'GK-33', title: 'Inspector', mission: '01 · Vivo', state: 'pendiente', deps: [] });

  const ctx = { db, roots, uid: 'uid-owner', now: () => '2026-12-14T01:45:00Z', digest, stable: JSON.stringify, env, fetchImpl };

  // 1. Configurar cadencia adaptativa del buzón
  const cfg = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: { action: 'configurarBuzonEdt', projectId: 'proj-demo', folderName: 'GEOKATU_Buzon_Gemini', cadence: { activeSec: 45, idleMin: 10, sleepHours: 3 } }
  });
  assert.equal(cfg.ok, true);
  assert.deepEqual(cfg.mailbox.cadence, { activeSec: 45, idleMin: 10, sleepHours: 3 });

  // 2. Guardar secretos en bóveda write-only (jamás devuelve texto plano)
  const patVal = 'ghp_secretTokenValue1234567890ABCD';
  const savedVault = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: {
      action: 'configurarBovedaEdt',
      appsScriptUrl: 'https://script.google.com/macros/s/demo-exec/exec',
      appsScriptSecret: 'secreto-super-largo-1234',
      githubPat: patVal,
      githubRepo: 'qrpido/qrpido',
      githubWorkflow: 'deploy-hosting.yml'
    }
  });
  assert.equal(savedVault.ok, true);
  assert.equal(savedVault.vault.githubPat.configured, true);
  assert.equal(savedVault.vault.githubPat.source, 'vault');
  assert.equal(savedVault.vault.githubPat.hint, 'ABCD');
  assert.ok(!JSON.stringify(savedVault).includes(patVal));
  assert.ok(!JSON.stringify(db.get('edt_boveda_owner/uid-owner')).includes(patVal));

  // 3. Sincronizar buzón dispara webhook firmado server-to-server usando bóveda
  const sync = await ejecutarAccionOwnerEdt({ ...ctx, input: { action: 'sincronizarBuzonEdt', projectId: 'proj-demo' } });
  assert.equal(sync.ok, true);
  assert.equal(sync.remoteDispatched, true);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /^https:\/\/script\.google\.com\/macros\/s\/demo-exec\/exec\?sig=[a-f0-9]{64}$/);
  assert.ok(new URL(calls[0].url).searchParams.get('sig'));

  // 4. Deploy en vivo SIN preflight previo debe fallar con 409 PREFLIGHT_REQUERIDO
  await assert.rejects(
    () => ejecutarAccionOwnerEdt({
      ...ctx,
      input: { action: 'desplegarVivoEdt', projectId: 'proj-demo', ticketId: 'GK-33', ref: 'edt-vivo', soloValidar: false, confirmarProduccion: true }
    }),
    err => err.code === 'PREFLIGHT_REQUERIDO' && err.status === 409
  );

  // 5. Preflight (Paso 1) -> luego Deploy real (Paso 2) debe pasar usando PAT descifrado de la bóveda
  const pf = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: { action: 'desplegarVivoEdt', projectId: 'proj-demo', ticketId: 'GK-33', ref: 'edt-vivo', soloValidar: true }
  });
  assert.equal(pf.ok, true);
  const live = await ejecutarAccionOwnerEdt({
    ...ctx,
    input: { action: 'desplegarVivoEdt', projectId: 'proj-demo', ticketId: 'GK-33', ref: 'edt-vivo', soloValidar: false, confirmarProduccion: true }
  });
  assert.equal(live.ok, true);
  assert.equal(calls.at(-1).opts.headers.Authorization, 'Bearer ' + patVal);

  // 6. Revocar secretos limpia la bóveda inmediatamente
  const rev = await ejecutarAccionOwnerEdt({ ...ctx, input: { action: 'configurarBovedaEdt', clear: ['githubPat'] } });
  assert.equal(rev.vault.githubPat.configured, false);
});
