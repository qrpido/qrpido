#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = process.cwd();
const htmlPath = path.join(ROOT, 'public/geokatu-whatsapp-cmv.html');

if (fs.existsSync(htmlPath)) {
  let html = fs.readFileSync(htmlPath, 'utf8');
  html = html.replace(/\/wa-cmv\/v12-addon\.css(\?v=[a-z0-9]+)?/g, '/wa-cmv/v12-addon.css?v=v12c');
  html = html.replace(/\/wa-cmv\/v12-addon\.js(\?v=[a-z0-9]+)?/g, '/wa-cmv/v12-addon.js?v=v12c');
  html = html.replace(/\.\/wa-cmv\/portal\.js(\?v=[a-z0-9]+)?/g, './wa-cmv/portal.js?v=v12c');
  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log('[OK] Cache-bust v12c aplicado en public/geokatu-whatsapp-cmv.html.');
}

execSync('npm run check', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
execSync('npm run test:v11', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
execSync('npm run test:v12', { cwd: path.join(ROOT, 'functions-whatsapp'), stdio: 'inherit' });
console.log('\n[LISTO] Parche GWA-12.1 verificado 100% en verde.');
