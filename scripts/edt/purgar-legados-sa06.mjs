// Purga definitiva y auditable de archivos legados en public/ (SA-06)
// Protege explicitamente: pyrorig.html, public/pyrorig/*, index.html, geo.html, edt.html, wms.html, pos.*, negocio.*, wa-cmv/*
import fs from 'node:fs';
import path from 'node:path';

const PROTEGIDOS = new Set([
  'public/index.html',
  'public/geo.html',
  'public/edt.html',
  'public/wms.html',
  'public/pyrorig.html',
  'public/pos.html',
  'public/pos.js',
  'public/negocio.html',
  'public/oficinaempleado.html',
  'public/agenda.html',
  'public/kyc.html',
  'public/pasarelas.html',
  'public/topografia.html',
  'public/tramites.html',
  'public/geokatu-whatsapp-cmv.html',
  'public/geokatu-whatsapp-admin.html',
]);

const GRUPOS = {
  A: [
    'public/oficina.html',
    'public/oficina.js',
    'public/gestion-negocio.html',
    'public/stock.html',
    'public/stock.css',
    'public/inventario.html',
    'public/inventario.js',
    'public/inventario.css',
    'public/mapatienda.html',
    'public/mapatienda.css',
  ],
  B: [
    'public/qrpido.html',
    'public/posven.html',
    'public/posven.js',
    'public/facturaven.html',
    'public/factura.html',
    'public/tento.html',
    'public/inyector.html',
    'public/pulso.html',
    'public/acceso.html',
    'public/planeador.html',
    'public/flota-operativa.html',
    'public/transporte.html',
    'public/boveda-conductor.html',
    'public/boveda-usuario.html',
    'public/inmobiliaria.html',
    'public/inmueble.html',
    'public/moderacion.html',
    'public/terminal.html',
    'public/terminal-shell.js',
    'public/edt-studio',
  ],
  C: [
    'public/piro-fabrica.html',
    'public/piro-editor.html',
    'public/piro-compositor.js',
    'public/piro-contenido.html',
    'public/piro-estudio-png.html',
    'public/piro-edt.html',
    'public/piro-shell.html',
    'public/piro-certificador-v3.js',
    'public/piro-manos-expresivas-v1.4.2.js',
    'public/piro-lab',
  ],
};

function medirRuta(p) {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (st.isFile()) return st.size;
  let total = 0;
  for (const name of fs.readdirSync(p)) {
    total += medirRuta(path.join(p, name));
  }
  return total;
}

const args = new Set(process.argv.slice(2));
const ejecutar = args.has('--ejecutar');
const incluirC = args.has('--incluir-c');
const gruposActivos = incluirC ? ['A', 'B', 'C'] : ['A', 'B'];

let bytesLiberados = 0;
let borrados = 0;

for (const g of gruposActivos) {
  console.log(`\n=== Grupo ${g} ===`);
  for (const target of GRUPOS[g]) {
    if (PROTEGIDOS.has(target) || target.startsWith('public/pyrorig')) {
      throw new Error('Abortado: intento sobre ruta protegida ' + target);
    }
    if (!fs.existsSync(target)) {
      console.log(`  [omitido] ${target} (ya no existe)`);
      continue;
    }
    const bytes = medirRuta(target);
    bytesLiberados += bytes;
    borrados += 1;
    if (ejecutar) {
      fs.rmSync(target, { recursive: true, force: true });
      console.log(`  [ELIMINADO] ${target} (${(bytes / 1024).toFixed(1)} KB)`);
    } else {
      console.log(`  [simulacion] ${target} (${(bytes / 1024).toFixed(1)} KB)`);
    }
  }
}

console.log(
  `\nResumen (${ejecutar ? 'EJECUTADO' : 'SIMULACION'}): ${borrados} elementos · ${(bytesLiberados / (1024 * 1024)).toFixed(2)} MB liberados.`,
);
