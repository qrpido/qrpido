#!/usr/bin/env node
/**
 * Instalador idempotente GEOKATU GWA-12 Fusion (sobre 95e3146+).
 * No crea archivos .bak dentro del repositorio (respalda en /tmp).
 * Preserva 100% de SA-10, SA-12 Zero-Scroll, voiceTranscriber, calendarSync, interactive, agendaEngine y catalogoEngine.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();

function patchFirestoreRules() {
  const rulesPath = path.join(ROOT, 'firestore.rules');
  const snippetPath = path.join(ROOT, 'docs/gwa12/firestore.gwa12.rules.snippet');
  if (!fs.existsSync(rulesPath) || !fs.existsSync(snippetPath)) {
    throw new Error('No se encontro firestore.rules o docs/gwa12/firestore.gwa12.rules.snippet');
  }
  const current = fs.readFileSync(rulesPath, 'utf8');
  if (current.includes('BLOQUE ADITIVO GWA-12')) {
    console.log('[OK] firestore.rules ya contiene el bloque GWA-12.');
    return;
  }
  try { fs.writeFileSync('/tmp/firestore.rules.pre-gwa12.bak', current, 'utf8'); } catch {}
  const snippet = fs.readFileSync(snippetPath, 'utf8');
  const matchEnd = current.match(/\n\s*\}\s*\n\s*\}\s*$/);
  if (!matchEnd) {
    throw new Error('No se detecto cierre final de firestore.rules.');
  }
  const updated = current.slice(0, matchEnd.index) + '\n' + snippet.trimEnd() + '\n}\n}\n';
  fs.writeFileSync(rulesPath, updated, 'utf8');
  console.log('[OK] Bloque GWA-12 aplicado en firestore.rules (respaldo en /tmp).');
}

function patchIndexes() {
  const idxPath = path.join(ROOT, 'firestore.indexes.wa.json');
  if (!fs.existsSync(idxPath)) return;
  const data = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
  if (!Array.isArray(data.indexes)) data.indexes = [];

  const nuevos = [
    {
      collectionGroup: 'wa12_conciliacion_tickets',
      queryScope: 'COLLECTION',
      fields: [
        { fieldPath: 'comercioId', order: 'ASCENDING' },
        { fieldPath: 'creado_en_ms', order: 'DESCENDING' },
      ],
    },
    {
      collectionGroup: 'wa12_slot_locks',
      queryScope: 'COLLECTION',
      fields: [
        { fieldPath: 'comercioId', order: 'ASCENDING' },
        { fieldPath: 'fecha', order: 'ASCENDING' },
      ],
    },
  ];

  let added = 0;
  for (const idx of nuevos) {
    const key = JSON.stringify(idx);
    if (!data.indexes.some((x) => JSON.stringify(x) === key)) {
      data.indexes.push(idx);
      added += 1;
    }
  }
  fs.writeFileSync(idxPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  console.log(`[OK] firestore.indexes.wa.json actualizado (+${added} indices).`);
}

function patchWaPackageJson() {
  const pkgPath = path.join(ROOT, 'functions-whatsapp/package.json');
  if (!fs.existsSync(pkgPath)) return;
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.version = '0.12.0';
  pkg.scripts = pkg.scripts || {};
  pkg.scripts['test:v12'] = 'node --test test/v12.test.js';
  const extraChecks = [
    'src/v12/commercialEngine.js',
    'src/v12/edtConciliationBridge.js',
    'src/v12/retomaScheduler.js',
    'src/v12/buzzAndPatch.js',
    'src/v12/sandboxQa.js',
    'src/v12/index.js',
    '../public/wa-cmv/v12-addon.js',
  ];
  let checkCmd = String(pkg.scripts.check || '');
  for (const f of extraChecks) {
    if (!checkCmd.includes(f)) {
      checkCmd = checkCmd.replace(' && node -e ', ` && node --check ${f} && node -e `);
    }
  }
  pkg.scripts.check = checkCmd;
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log('[OK] functions-whatsapp/package.json actualizado a 0.12.0 conservando todos los checks de 95e3146.');
}

function patchCmvHtml() {
  const htmlPath = path.join(ROOT, 'public/geokatu-whatsapp-cmv.html');
  if (!fs.existsSync(htmlPath)) return;
  let html = fs.readFileSync(htmlPath, 'utf8');
  let changed = false;
  if (!html.includes('/wa-cmv/v12-addon.css')) {
    html = html.replace('</head>', '  <link rel="stylesheet" href="/wa-cmv/v12-addon.css?v=v12b">\n</head>');
    changed = true;
  }
  if (!html.includes('/wa-cmv/v12-addon.js')) {
    html = html.replace('</body>', '  <script src="/wa-cmv/v12-addon.js?v=v12b" defer></script>\n</body>');
    changed = true;
  }
  if (changed) {
    fs.writeFileSync(htmlPath, html, 'utf8');
    console.log('[OK] public/geokatu-whatsapp-cmv.html enlazado con v12-addon sin alterar SA-12 Zero-Scroll.');
  } else {
    console.log('[OK] public/geokatu-whatsapp-cmv.html ya estaba enlazado.');
  }
}

function runVerification() {
  console.log('\n--- Ejecutando check, test:v11 y test:v12 ---');
  execSync('npm run check', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
  execSync('npm run test:v11', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
  execSync('npm run test:v12', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
  console.log('\n[LISTO] Fusion GWA-12 sobre 95e3146 verificada 100% en verde.');
}

patchFirestoreRules();
patchIndexes();
patchWaPackageJson();
patchCmvHtml();
runVerification();
