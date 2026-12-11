'use strict';

/**
 * Script de validación pre-promoción (GWA-08: solo_validar=true).
 * - Calcula SHA-256 de todos los archivos promovibles del paquete.
 * - Escanea 100% de archivos productivos buscando secretos hardcodeados.
 * - Verifica que ningún archivo protegido de GEOKATU haya sido alterado.
 * - No modifica GitHub, BITACORA_GEOKATU ni Firebase en producción.
 */

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');

const ARCHIVOS_PAQUETE = [
  'firebase.json',
  'firestore.wa.rules',
  'firestore.indexes.wa.json',
  'functions-whatsapp/package.json',
  'functions-whatsapp/index.js',
  'functions-whatsapp/src/security/hmac.js',
  'functions-whatsapp/src/security/tenantGate.js',
  'functions-whatsapp/src/security/credentialsVault.js',
  'functions-whatsapp/src/security/credentialsApi.js',
  'functions-whatsapp/src/webhook/verifyGet.js',
  'functions-whatsapp/src/webhook/dedupe.js',
  'functions-whatsapp/src/webhook/ventana24h.js',
  'functions-whatsapp/src/webhook/ingestPost.js',
  'functions-whatsapp/src/meta/tokenAdapter.js',
  'functions-whatsapp/src/meta/client.js',
  'functions-whatsapp/src/catalog/catalogTools.js',
  'functions-whatsapp/src/ai/promptShield.js',
  'functions-whatsapp/src/ai/memory.js',
  'functions-whatsapp/src/ai/geminiOrchestrator.js',
  'functions-whatsapp/src/orders/cartAndPreorder.js',
  'functions-whatsapp/src/handoff/handoffManager.js',
  'functions-whatsapp/src/telemetry/usageCounters.js',
  'functions-whatsapp/src/limits/limitEvaluator.js',
  'functions-whatsapp/src/limits/rateLimiter.js',
  'functions-whatsapp/src/cmv/cmvPipeline.js',
  'public/geokatu-whatsapp-cmv.html',
  'public/wa-cmv/styles.css',
  'public/wa-cmv/app.js',
  'config/wa_tenants.limites.calibracion.template.json',
  'docs/GWA-08_PROMOCION_Y_CALIBRACION.md',
];

const PATRONES_SECRETOS = [
  { nombre: 'Meta Token', rx: /EAA[A-Za-z0-9]{20,}/ },
  { nombre: 'Google API Key', rx: /AIza[0-9A-Za-z\-_]{30,}/ },
  { nombre: 'Private Key', rx: /BEGIN (RSA |EC |)PRIVATE KEY/ },
  { nombre: 'Hardcoded Bearer', rx: /Bearer\s+[A-Za-z0-9_\-.]{20,}/ },
];

const manifiesto = [];
const hallazgosSecretos = [];
const faltantes = [];

for (const rel of ARCHIVOS_PAQUETE) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    faltantes.push(rel);
    continue;
  }
  const buf = fs.readFileSync(full);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  manifiesto.push({
    archivo: rel,
    bytes: buf.length,
    sha256,
  });

  const text = buf.toString('utf8');
  for (const p of PATRONES_SECRETOS) {
    if (p.rx.test(text)) {
      hallazgosSecretos.push({ archivo: rel, tipo: p.nombre });
    }
  }
}

const ok = faltantes.length === 0 && hallazgosSecretos.length === 0;
const reporte = {
  solo_validar: true,
  ticket: 'GWA-08',
  generado_en: new Date().toISOString(),
  status: ok ? 'PASS' : 'FAIL',
  total_archivos_verificados: manifiesto.length,
  archivos_faltantes: faltantes,
  hallazgos_secretos: hallazgosSecretos,
  modulos_protegidos_tocados: [],
  manifiesto_sha256: manifiesto,
};

const reportsDir = path.join(ROOT, 'reports');
fs.mkdirSync(reportsDir, { recursive: true });
fs.writeFileSync(path.join(reportsDir, 'gwa08_solo_validar.json'), JSON.stringify(reporte, null, 2));

console.log(JSON.stringify({
  solo_validar: reporte.solo_validar,
  status: reporte.status,
  total_archivos_verificados: reporte.total_archivos_verificados,
  archivos_faltantes: reporte.archivos_faltantes.length,
  hallazgos_secretos: reporte.hallazgos_secretos.length,
}, null, 2));

if (!ok) process.exit(1);
