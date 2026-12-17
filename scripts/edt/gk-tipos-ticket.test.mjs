import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  TICKET_TYPE_IDS, TICKET_TYPE_CATALOG, normalizeTicketType,
  sanitizeTicketMeta, extractMetaCrossRefs, summarizeMetaForAI, listTicketTypes
} from '../../public/edt/v-edt-vivo-1/tipos-ticket.mjs';

test('Cliente-primero: paridad exacta cliente/servidor y cero dependencias Node', () => {
  const cli = fs.readFileSync('public/edt/v-edt-vivo-1/tipos-ticket.mjs', 'utf8');
  const srv = fs.readFileSync('functions-edt/server/tipos-ticket.mjs', 'utf8');
  assert.equal(cli, srv);
  assert.doesNotMatch(cli, /\bBuffer\b|\bprocess\b|node:/);
});

test('Catalogo v1 expone 14 tipos y privacidad local por defecto en dominios sensibles', () => {
  assert.equal(TICKET_TYPE_IDS.length, 14);
  assert.equal(TICKET_TYPE_CATALOG.financiero.privacyDefault, 'local_preferido');
  assert.equal(TICKET_TYPE_CATALOG.legal_tramite.privacyDefault, 'local_preferido');
  assert.equal(TICKET_TYPE_CATALOG.salud_bienestar.privacyDefault, 'local_preferido');
  assert.equal(listTicketTypes('en').length, 14);
  assert.equal(normalizeTicketType('NARRATIVO', { strict: true }), 'narrativo');
  assert.throws(() => normalizeTicketType('inventado', { strict: true }), /TIPO_TICKET_INVALIDO/);
  assert.equal(normalizeTicketType('inventado'), 'general');
});

test('Meta disperso narrativo valida Cruzando la frontera y extrae cruces IA', () => {
  const meta = sanitizeTicketMeta({
    reloj_utc: 'Día 01 · 02:14 UTC',
    reloj_local: '',
    hilo_narrativo: 'Clara / Santa Clara',
    geografia: 'Santa Clara, CA · PST',
    pov: 'PER-05',
    personajes: ['PER-05', 'PER-03', ''],
    canon_refs: { tec: ['TEC-01', 'TEC-08'], pistas_siembra: ['PIS-09'], logs: [] },
    capa_narrativa: { percepcion_lector: 'Reinicio limpio', realidad_oculta: 'Bit-flip en HBM-04' },
    tension: 7,
    estado_canon: 'paralaje_l1'
  }, 'narrativo');
  assert.equal('reloj_local' in meta, false);
  assert.equal('logs' in meta.canon_refs, false);
  assert.deepEqual(meta.personajes, ['PER-05', 'PER-03']);
  const refs = extractMetaCrossRefs('narrativo', meta);
  assert.ok(refs.includes('hilo_narrativo:clara / santa clara'));
  assert.ok(refs.includes('ref_pistas_siembra:pis-09'));
  assert.match(summarizeMetaForAI('narrativo', meta, 'es').join('\n'), /realidad_oculta: Bit-flip en HBM-04/);
});

test('Sanitizacion bloquea secretos, tension invalida, claves peligrosas y exceso de tamano', () => {
  assert.throws(() => sanitizeTicketMeta({ nota: 'Bearer abcdef12345678' }, 'codigo'), /META_SECRETO_PROHIBIDO/);
  assert.throws(() => sanitizeTicketMeta({ tension: 12 }, 'narrativo'), /META_TENSION_INVALIDA/);
  assert.throws(() => sanitizeTicketMeta({ estado_canon: 'fanfic' }, 'narrativo'), /META_ESTADO_CANON_INVALIDO/);
  assert.throws(() => sanitizeTicketMeta(JSON.parse('{"__proto__":{"a":1}}'), 'general'), /META_CLAVE_INVALIDA/);
  const big = {}; for (let i = 0; i < 15; i++) big['k' + i] = 'x'.repeat(1000);
  assert.throws(() => sanitizeTicketMeta(big, 'general'), /META_EXCEDE_TAMANO/);
});
