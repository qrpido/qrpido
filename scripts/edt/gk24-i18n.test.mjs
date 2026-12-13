import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { setLang, t, tCount, stateLabel } from '../../public/edt/v-edt-vivo-1/i18n.mjs';

test('GK-24: i18n ES/EN, singular/plural y sin false literal en faceBox.append', () => {
  setLang('es');
  assert.equal(tCount(1, 'mission_one', 'mission_many'), '1 misión');
  assert.equal(tCount(42, 'mission_one', 'mission_many'), '42 misiones');
  assert.equal(stateLabel('en_revision'), 'Por revisar');

  setLang('en');
  assert.equal(tCount(1, 'mission_one', 'mission_many'), '1 mission');
  assert.equal(tCount(42, 'mission_one', 'mission_many'), '42 missions');
  assert.equal(t('hero_title'), 'From idea to delivery.');
  assert.equal(stateLabel('aprobado'), 'Approved');

  const appSrc = fs.readFileSync('public/edt/v-edt-vivo-1/app.mjs', 'utf8');
  assert.equal(appSrc.includes('faceBox.append(reviewBar'), false);
});
