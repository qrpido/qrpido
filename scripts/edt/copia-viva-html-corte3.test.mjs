import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HTML_BACKUP_TTL_MS,
  hashHtml,
  aplicarCopiaVivaHtml,
  purgarRespaldosHtml12h,
  restaurarCopiaVivaHtml
} from '../../functions-edt/server/copia-viva-html.mjs';

test('Corte 3 · Copia viva HTML: adición pura no crea respaldo 12h; reemplazo guarda hunks, restaura, purga tras 12h y bloquea pisado por hash', () => {
  const t0 = Date.parse('2026-12-16T03:00:00.000Z');
  const htmlV1 = [
    '<main>',
    '  <h1>GEOKATU</h1>',
    '  <p>Versión inicial</p>',
    '</main>'
  ].join('\n');

  // 1) Adición pura de un bloque nuevo -> permanece sin crear respaldo 12h
  const htmlV2 = [
    '<main>',
    '  <h1>GEOKATU</h1>',
    '  <p>Versión inicial</p>',
    '  <section id="nuevo">Bloque nuevo permanente</section>',
    '</main>'
  ].join('\n');

  const rAdd = aplicarCopiaVivaHtml({
    currentHtml: htmlV1,
    nextHtml: htmlV2,
    baseHash: hashHtml(htmlV1),
    author: 'Gemini',
    filePath: 'public/edt.html',
    now: t0,
    prevBackups: []
  });

  assert.equal(rAdd.changed, true);
  assert.equal(rAdd.pureAddition, true);
  assert.equal(rAdd.backup, null);
  assert.equal(rAdd.activeBackups.length, 0);

  // 2) Conflicto por hash desactualizado -> rechaza sin pisar
  assert.throws(
    () => aplicarCopiaVivaHtml({
      currentHtml: htmlV2,
      nextHtml: '<main>Pisado</main>',
      baseHash: hashHtml(htmlV1),
      author: 'Astra',
      filePath: 'public/edt.html',
      now: t0 + 1000,
      prevBackups: rAdd.activeBackups
    }),
    err => err.code === 'CONFLICTO_HASH_HTML' && err.status === 409
  );

  // 3) Reemplazo real de una línea previa -> crea respaldo 12h solo con el hunk reemplazado
  const htmlV3 = [
    '<main>',
    '  <h1>GEOKATU</h1>',
    '  <p>Versión editada por Astra</p>',
    '  <section id="nuevo">Bloque nuevo permanente</section>',
    '</main>'
  ].join('\n');

  const rRep = aplicarCopiaVivaHtml({
    currentHtml: htmlV2,
    nextHtml: htmlV3,
    baseHash: rAdd.hash,
    author: 'Astra',
    filePath: 'public/edt.html',
    now: t0 + 5000,
    prevBackups: rAdd.activeBackups
  });

  assert.equal(rRep.changed, true);
  assert.equal(rRep.pureAddition, false);
  assert.ok(rRep.backup);
  assert.equal(rRep.backup.hunks.length, 1);
  assert.deepEqual(rRep.backup.hunks[0].prevLines, ['  <p>Versión inicial</p>']);
  assert.deepEqual(rRep.backup.hunks[0].nextLines, ['  <p>Versión editada por Astra</p>']);

  // 4) Restauración dentro de las 12h devuelve exactamente htmlV2
  const restored = restaurarCopiaVivaHtml({
    backupId: rRep.backup.id,
    activeBackups: rRep.activeBackups,
    now: t0 + 60_000
  });
  assert.equal(restored.html, htmlV2);
  assert.equal(restored.hash, rAdd.hash);

  // 5) Pasadas 12h + 1ms se purga automáticamente y ya no se puede restaurar
  const after12h = t0 + 5000 + HTML_BACKUP_TTL_MS + 1;
  const purged = purgarRespaldosHtml12h(rRep.activeBackups, after12h);
  assert.equal(purged.active.length, 0);
  assert.deepEqual(purged.purgedIds, [rRep.backup.id]);
  assert.throws(
    () => restaurarCopiaVivaHtml({ backupId: rRep.backup.id, activeBackups: rRep.activeBackups, now: after12h }),
    err => err.code === 'RESPALDO_EXPIRADO_O_NO_ENCONTRADO'
  );
});
