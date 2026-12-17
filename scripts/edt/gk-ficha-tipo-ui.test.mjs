import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { collectProjectTypes, createTicketTypeForm, renderMetaCards } from '../../public/edt/v-edt-vivo-1/ficha-tipo-ui.mjs';
import { buildAiPrompt } from '../../public/edt/v-edt-vivo-1/annotator.mjs';

function mockEl(tag, props = {}, ...kids) {
  const ch = kids.flat().filter(Boolean);
  const node = {
    tag, props, children: ch,
    value: tag === 'select' ? (ch.find(c => c?.props?.selected)?.props?.value ?? '') : (props.value ?? ''),
    append(...n) { this.children.push(...n.flat().filter(Boolean)); },
    replaceChildren(...n) { this.children = n.flat().filter(Boolean); }
  };
  return node;
}
const textOf = n => typeof n === 'string' ? n : (n?.children ? n.children.map(textOf).join(' ') : '');

test('collectProjectTypes ordena por uso y omite general', () => {
  const out = collectProjectTypes([
    { ticketType: 'general' }, { ticketType: 'redes' },
    { ticketType: 'narrativo' }, { ticketType: 'narrativo' }
  ]);
  assert.deepEqual(out, ['narrativo', 'redes']);
});

test('createTicketTypeForm y renderMetaCards operan con 14 tipos y meta narrativo', () => {
  const tf = createTicketTypeForm({
    el: mockEl, lang: 'es', initialType: 'narrativo',
    initialMeta: { reloj_utc: 'Día 01 · 02:14 UTC', tension: 8, estado_canon: 'paralaje_l1', canon_refs: { tec: ['TEC-08'] } }
  });
  const val = tf.getValue();
  assert.equal(val.ticketType, 'narrativo');
  assert.equal(val.meta.estado_canon, 'paralaje_l1');
  assert.deepEqual(val.meta.canon_refs.tec, ['TEC-08']);
  let edited = null;
  const pane = renderMetaCards({ el: mockEl, lang: 'es', ticket: { id: 'L2-01', ...val }, onEdit: t => { edited = t.id; } });
  assert.match(textOf(pane), /Ficha: Narrativo \/ Libro · 4\/4/);
  assert.match(textOf(pane), /TEC-08/);
  pane.children[0].children[1].props.on.click();
  assert.equal(edited, 'L2-01');
});

test('buildAiPrompt inyecta ficha meta estructurada y omite bloque en general vacio', () => {
  const pNarr = buildAiPrompt({
    notes: [{ selector: '#sc', note: 'Ajustar reloj' }], ticketId: 'L2-01', ticketTitle: 'Escena 1',
    ticketType: 'narrativo', meta: { reloj_utc: 'Día 01 · 02:14 UTC', capa_narrativa: { realidad_oculta: 'Deriva en HBM-04' } }
  });
  assert.match(pNarr, /Tipo de ticket: Narrativo \/ Libro \(narrativo\)/);
  assert.match(pNarr, /capa_narrativa\.realidad_oculta: Deriva en HBM-04/);
  const pGen = buildAiPrompt({ notes: [{ selector: '#sc', note: 'Ok' }], ticketType: 'general', meta: {} });
  assert.doesNotMatch(pGen, /Tipo de ticket:/);
});

test('app.mjs cablea ficha-tipo-ui en modalNuevoTicket, modalEditarFicha, deck 4/4 y anotador', () => {
  const app = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.match(app, /from '\.\/ficha-tipo-ui\.mjs\?v=tt2'/);
  assert.doesNotMatch(fs.readFileSync('public/edt/v-edt-vivo-1/ficha-tipo-ui.mjs', 'utf8'), /el\('select'/);
  assert.match(app, /function modalEditarFicha\(cur\)/);
  assert.match(app, /renderMetaCards\(\{ el, lang, ticket: cur, onEdit: modalEditarFicha \}\)/);
  assert.match(app, /ticketType: activeTk\?\.ticketType \|\| 'general'/);
});
