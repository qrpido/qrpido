import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { panelDrive61 } from '../../public/edt/v-edt-vivo-1/drive61.mjs';

function mkDoc() {
  return {
    createElement: tag => ({
      tag, isConnected: true, children: [], attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; },
      append(...kids) { this.children.push(...kids); }
    })
  };
}

test('GK62 UI sin projectId mantiene exactamente 4 nodos y 0 red al montar', () => {
  const calls = [];
  const box = panelDrive61({
    lang: 'es', uid: 'u1', currentUid: () => 'u1', permitido: () => true,
    api: async p => { calls.push(p); return { ok: true, state: 'off', connected: false }; },
    doc: mkDoc()
  });
  assert.equal(box.children.length, 4);
  assert.equal(calls.length, 0);
});

test('GK62 UI flujo activar -> subir -> conflicto -> leer y conciliar con onRefresh', async () => {
  const calls = [];
  let refreshes = 0;
  let nextClash = false;
  const box = panelDrive61({
    lang: 'es', uid: 'u1', currentUid: () => 'u1', permitido: () => true,
    projectId: 'proj_1', onRefresh: () => { refreshes++; },
    api: async p => {
      calls.push(p);
      if (p.op === 'activar_escritor') return { ok: true, writer: 'drive61', policyRev: 2 };
      if (p.op === 'escribir_tablero') {
        if (nextClash) throw Object.assign(new Error('CONFLICTO_DRIVE'), { code: 'CONFLICTO_DRIVE', status: 409 });
        return { ok: true, written: true, ticketsCount: 5, sha256: 'abcdef1234567890' };
      }
      if (p.op === 'leer_y_conciliar') {
        return { ok: true, found: true, applied: true, created: 1, updated: 2, conflicts: [{ ticketId: 'T1', field: 'notes' }] };
      }
      return { ok: true };
    },
    doc: mkDoc()
  });
  assert.equal(calls.length, 0);
  const msg = box.children[2];
  const [actBtn, pushBtn, pullBtn] = box.children[4].children;

  await actBtn.onclick();
  assert.match(msg.textContent, /Drive OAuth activo/);

  await pushBtn.onclick();
  assert.match(msg.textContent, /Drive confirmó 5 tareas/);
  assert.equal(refreshes, 1);

  nextClash = true;
  await pushBtn.onclick();
  assert.match(msg.textContent, /cambios externos en Drive/);
  assert.equal(refreshes, 1);

  await pullBtn.onclick();
  assert.match(msg.textContent, /1 nuevas · 2 actualizadas · 1 conflictos protegidos/);
  assert.equal(refreshes, 2);
  assert.equal(calls.at(-1).apply, true);
});

test('GK62 UI revocar exige doble toque inline y respeta modo local/sesion', async () => {
  const calls = [];
  let allowed = true;
  const box = panelDrive61({
    lang: 'es', uid: 'u1', currentUid: () => 'u1', permitido: () => allowed,
    projectId: 'proj_1',
    api: async p => { calls.push(p); return { ok: true, state: 'off', connected: false }; },
    doc: mkDoc()
  });
  const msg = box.children[2];
  const revBtn = box.children[4].children[3];

  await revBtn.onclick();
  assert.equal(calls.length, 0);
  assert.match(revBtn.textContent, /Confirmar/);

  await revBtn.onclick();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { action: 'drive61', op: 'revocar' });
  assert.match(msg.textContent, /revocado/);

  allowed = false;
  await revBtn.onclick();
  assert.equal(calls.length, 1);
});

test('GK62 app.mjs cablea drive61.mjs?v=gk62c3 con projectId, onRefresh y provider drive61', () => {
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /from '\.\/drive61\.mjs\?v=gk62c3'/);
  assert.match(app, /projectId:spaceId\(\)/);
  assert.match(app, /mb\.provider==='drive'\|\|mb\.provider==='drive61'/);
});