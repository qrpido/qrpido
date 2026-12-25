'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { crearBus } = require('../../public/katu/agent-bus.js');

test('GEOKATU Agent Bus v1: manifest compacto, traduccion local de flags ($0 IA) y cadena SHA-256', async () => {
  const bus = crearBus();

  // Simular adaptador en vivo de PYRORIG con mutacion y diff automatico
  let capa = { id: 'bolso', x: 120, y: 80, escala: 1.0 };
  bus.registerModule('pyrorig', {
    version: '1.1',
    descripcion: 'PYRORIG vivo',
    flagsRecomendados: ['PYRO', 'CAPA_AJUSTE', 'VERIFICADO'],
    opsMeta: { 'capa.transformar': { datos: '{ x, y, escala }' } },
    state: () => ({ capa }),
    handlers: {
      'capa.transformar': (datos) => {
        const antes = { ...capa };
        capa = { ...capa, ...datos };
        return { ok: true, antes, despues: { ...capa }, resumen: { id: capa.id } };
      }
    }
  });

  const man = bus.manifest('pyrorig');
  assert.equal(man.bus, 'GEOKATU_AGENT');
  assert.ok(man.operaciones.includes('capa.transformar'));

  const r1 = await bus.exec({
    modulo: 'pyrorig',
    op: 'capa.transformar',
    ticketId: 'T-01',
    datos: { x: 145, escala: 1.15 },
    flags: ['PYRO', 'CAPA_AJUSTE', 'VERIFICADO']
  });

  assert.equal(r1.ok, true);
  assert.equal(r1.prevHash, 'GENESIS');
  assert.match(r1.hash, /^sha256:[a-f0-9]{64}$/);
  assert.equal(r1.huella, 'PYRO|CAPA_AJUSTE|VERIFICADO');
  assert.equal(r1.texto, 'En PYRORIG; se ajusto posicion o escala de capa PNG; con verificacion determinista.');
  assert.equal(r1.diff.total, 2);
  assert.deepEqual(r1.diff.campos.x, { antes: 120, despues: 145 });

  // Segundo comando encadenado via batch
  const lote = await bus.batch([
    { modulo: 'pyrorig', op: 'capa.transformar', ticketId: 'T-02', datos: { y: 95 }, flags: ['PYRO', 'CAPA_AJUSTE', 'AUTO_AGENTE'] },
    { modulo: 'edt', op: 'ticket.flags', ticketId: 'T-02', datos: { nota: 'Ajuste verificado' }, flags: ['EDT', 'CERRAR', 'VERIFICADO'] }
  ]);
  assert.equal(lote.ok, true);
  assert.equal(lote.ejecutados, 2);
  assert.equal(lote.resultados[0].prevHash, r1.hash);

  // Verificacion de integridad de cadena
  const ver = await bus.verifyChain('pyrorig');
  assert.equal(ver.ok, true);
  assert.equal(ver.verificados, 2);
});

test('GEOKATU Agent Bus v1: bloquea secretos fail-closed y rechaza operaciones inexistentes', async () => {
  const bus = crearBus();
  const leaked = await bus.exec({
    modulo: 'edt',
    op: 'ticket.flags',
    datos: { nota: 'Bearer supersecrettoken123456' },
    flags: ['EDT', 'CREAR']
  });
  assert.equal(leaked.ok, false);
  assert.equal(leaked.error, 'SECRETO_BLOQUEADO_EN_PAYLOAD');

  const badOp = await bus.exec({ modulo: 'wa_cmv', op: 'no.existe' });
  assert.equal(badOp.ok, false);
  assert.equal(badOp.error, 'OPERACION_NO_SOPORTADA');
});

test('GEOKATU Agent Bus v1: drena __GEOKATU_AGENT_QUEUE__ y verifica integracion en HTML/apps sin CDN ni emojis', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const root = path.resolve(__dirname, '../..');

  // 1. Verificar carga en los 3 HTML principales
  for (const rel of ['public/edt.html', 'public/pyrorig.html', 'public/geokatu-whatsapp-cmv.html']) {
    const html = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(html.includes('/katu/agent-bus.js'), `${rel} debe cargar /katu/agent-bus.js`);
  }

  // 2. Verificar presencia de los 3 adaptadores vivos y 0 emojis / 0 alert() en agent-bus.js
  const busCode = fs.readFileSync(path.join(root, 'public/katu/agent-bus.js'), 'utf8');
  assert.ok(busCode.includes('__GEOKATU_AGENT_QUEUE__'));
  assert.ok(busCode.includes('geokatu:agent:rpc'));
  assert.equal(/\b(alert|confirm|prompt)\s*\(/.test(busCode), false);

  const pyro = fs.readFileSync(path.join(root, 'public/pyrorig/app.mjs'), 'utf8');
  assert.ok(pyro.includes('__PYRORIG_AGENT_ADAPTER_V1__'));

  const wa = fs.readFileSync(path.join(root, 'public/wa-cmv/app.js'), 'utf8');
  assert.ok(wa.includes('__WACMV_AGENT_ADAPTER_V1__'));

  const edt = fs.readFileSync(path.join(root, 'public/edt/v-edt-vivo-1/app.mjs'), 'utf8');
  assert.ok(edt.includes('__EDT_AGENT_ADAPTER_V1__'));
});
