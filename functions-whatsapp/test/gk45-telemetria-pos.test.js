'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { leerUsoPeriodo, formatearCsvResumen } = require('../src/telemetry/usageCounters');

test('Telemetría mínima expone los 5 indicadores por comercio y exporta CSV válido para Sheets', async () => {
  const store = new Map([
    [
      't_pereira_2026-12',
      {
        comercioId: 't_pereira',
        periodo: '2026-12',
        mensajes_entrantes: 120,
        turnos_capa0_cero_tokens: 78,
        turnos_transaccionales: 14,
        llamadas_ia: 19,
        tokens_ia: 9420,
        intervenciones_humanas: 9,
      },
    ],
  ]);
  const db = {
    collection: () => ({
      doc: (id) => ({
        get: async () => ({ exists: store.has(id), data: () => store.get(id) }),
      }),
    }),
  };

  const uso = await leerUsoPeriodo({ db, comercioId: 't_pereira', ahoraMs: Date.parse('2026-12-26T18:00:00Z') });
  assert.equal(uso.mensajes_entrantes, 120);
  assert.equal(uso.respuestas_deterministas, 92);
  assert.equal(uso.consultas_ia, 19);
  assert.equal(uso.tokens_consumidos, 9420);
  assert.equal(uso.intervenciones_humanas, 9);

  const csv = formatearCsvResumen([uso]);
  const lineas = csv.split('\n');
  assert.ok(
    lineas[0].startsWith('comercioId,periodo,mensajes_recibidos,respuestas_deterministas,consultas_ia,tokens_consumidos,intervenciones_humanas,lecturas_catalogo'),
  );
  assert.ok(lineas[1].startsWith('"t_pereira","2026-12",120,92,19,9420,9,'));
  const csvMin = formatearCsvResumen([uso], { incluirEficiencia: false }).split('\n');
  assert.equal(csvMin[1], '"t_pereira","2026-12",120,92,19,9420,9');
});

test('public/pos.js no tiene llamadas a alert(), confirm() ni prompt() y expone modales bloqueantes', () => {
  const pos = fs.readFileSync(path.join(process.cwd(), 'public/pos.js'), 'utf8');
  assert.ok(pos.includes('function notificarPos('));
  assert.ok(pos.includes('function confirmarAccionPos('));
  assert.ok(pos.includes('function pedirTextoPos('));
  assert.equal((pos.match(/\b(alert|confirm|prompt)\s*\(/g) || []).length, 0);
});

test('Todas las APIs HTTP autenticadas en index.js usan monitoreo App Check y waWebhook sigue independiente', () => {
  const idx = fs.readFileSync(path.join(process.cwd(), 'functions-whatsapp/index.js'), 'utf8');
  assert.ok(idx.includes("conMonitoreoAppCheck('waCredencialesApi'"));
  assert.ok(idx.includes("conMonitoreoAppCheck('waPlaybookGenerarApi'"));
  assert.ok(idx.includes("conMonitoreoAppCheck('waSimuladorApi'"));
  assert.ok(idx.includes('handler({ db, key, box, verify, verifyAppCheck })'));
  assert.ok(!idx.includes("conMonitoreoAppCheck('waWebhook'"));
});
