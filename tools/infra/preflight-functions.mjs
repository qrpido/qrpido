#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

const root = fs.realpathSync(fileURLToPath(new URL('../../', import.meta.url)));
const registry = 'https://registry.npmjs.org';
const check = (ok, message) => { if (!ok) throw new Error(message); };
const stat = p => fs.lstatSync(p, {throwIfNoEntry: false});
function read(p) {
  check(stat(p)?.isFile(), 'Falta archivo regular: ' + path.relative(root, p));
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}
function input(args) {
  const choices = [];
  let project, cache, install = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--project' && project === undefined) project = args[++i];
    else if (args[i] === '--codebase') choices.push(args[++i]);
    else if (args[i] === '--offline-cache' && cache === undefined) cache = args[++i] || '';
    else if (args[i] === '--install' && !install) install = true;
    else throw new Error('Argumento no admitido: ' + args[i]);
  }
  check(project === 'geo-katu', 'Indica el proyecto efectivo explícito: --project geo-katu.');
  check(choices.length && choices.every(x => /^[a-z][a-z0-9_-]{0,62}$/.test(x ?? '')) &&
    new Set(choices).size === choices.length, 'Selecciona uno o más codebases exactos, sin duplicados ni comodines.');
  if (cache !== undefined) {
    check(install && path.isAbsolute(cache) && fs.realpathSync(cache) === cache &&
      stat(path.join(cache, '_cacache'))?.isDirectory(), 'La caché offline requiere --install y una ruta npm absoluta, regular y explícita.');
  }
  return {project, choices, install, cache};
}
function selection(choices) {
  const raw = read(path.join(root, 'firebase.json')).functions;
  const entries = Array.isArray(raw) ? raw : [raw];
  check(entries.length && entries.every(e => e && typeof e.source === 'string'), 'No se pudo identificar Functions en firebase.json.');
  const mapping = new Map();
  for (const {codebase = 'default', source} of entries) {
    check(/^[a-z][a-z0-9_-]{0,62}$/.test(codebase) && !mapping.has(codebase), 'Codebase ambiguo en firebase.json.');
    check(source.split('/').every(s => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(s)), 'Fuente de Functions no canónica.');
    const dir = path.join(root, source);
    check(![...mapping.values()].some(p => dir === p || dir.startsWith(p + path.sep) || p.startsWith(dir + path.sep)),
      'Dos codebases comparten o anidan carpetas.');
    mapping.set(codebase, dir);
  }
  return choices.map(name => {
    const dir = mapping.get(name);
    check(dir, 'Codebase no declarado: ' + name);
    check(stat(dir)?.isDirectory() && fs.realpathSync(dir) === dir, 'Carpeta ausente o enlazada: ' + name);
    return {name, dir};
  });
}
function locked({name, dir}) {
  const pkg = read(path.join(dir, 'package.json'));
  const lock = read(path.join(dir, 'package-lock.json'));
  check(!pkg.workspaces && !stat(path.join(dir, '.npmrc')) && !stat(path.join(dir, 'npm-shrinkwrap.json')),
    'Workspaces, .npmrc de proyecto o shrinkwrap fuera del contrato: ' + name);
  check(lock.lockfileVersion === 3 && lock.packages?.[''] && !lock.packages[''].workspaces,
    'Se requiere package-lock.json v3 autónomo: ' + name);
  const normalized = x => JSON.stringify(Object.entries(x ?? {}).sort(([a], [b]) => a.localeCompare(b)));
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    check(normalized(pkg[field]) === normalized(lock.packages[''][field]), 'Manifiesto y lock distintos (' + field + '): ' + name);
  }
  for (const [location, dep] of Object.entries(lock.packages)) {
    if (location === '') continue;
    check(location.split('/').every(s => s !== '.' && s !== '..' && /^[A-Za-z0-9@_][A-Za-z0-9@._-]*$/.test(s)) &&
      location.startsWith('node_modules/') && !dep.link &&
      typeof dep.resolved === 'string' && /^sha512-[A-Za-z0-9+/]{86}==$/.test(dep.integrity ?? ''),
      'El lock contiene un enlace, dependencia local o integridad no admitida: ' + name);
    const url = new URL(dep.resolved);
    check(url.origin === registry && !url.username && !url.password && !url.search && !url.hash && url.pathname.endsWith('.tgz'),
      'El lock usa un origen no autorizado: ' + name);
  }
  const major = String(pkg.engines?.node ?? '');
  check(/^\d{2}$/.test(major) && process.versions.node.split('.')[0] === major,
    'Ejecuta el preflight con Node ' + (major || 'declarado como major exacto') + ' para ' + name + '.');
  const current = stat(path.join(dir, 'node_modules'));
  check(!current || current.isDirectory(), 'node_modules no es un directorio regular: ' + name);
}
function installAll(entries, cache) {
  const stages = [];
  try {
    for (const entry of entries) {
      const tmp = fs.mkdtempSync(path.join(entry.dir, '.edt-npm-preflight-'));
      const stage = {...entry, tmp, oldMoved: false, promoted: false};
      stages.push(stage);
      for (const f of ['package.json', 'package-lock.json']) fs.copyFileSync(path.join(entry.dir, f), path.join(tmp, f));
      // Run in a copy, without inherited NPM settings, proxies, auth, lifecycle or git credentials.
      for (const f of ['.user-npmrc', '.global-npmrc']) fs.writeFileSync(path.join(tmp, f), '');
      if (cache) {
        const from = path.join(cache, '_cacache');
        fs.cpSync(from, path.join(tmp, '.cache', '_cacache'), {recursive: true, filter(p) {
          const s = stat(p);
          check(s?.isFile() || s?.isDirectory(), 'La caché offline contiene entradas no regulares.');
          return true;
        }});
      }
      const proc = spawnSync('npm', ['ci', ...(cache ? ['--offline'] : []), '--ignore-scripts', '--engine-strict', '--no-audit', '--no-fund', '--fetch-retries=0', '--fetch-timeout=15000', '--workspaces=false',
        '--userconfig=' + path.join(tmp, '.user-npmrc'), '--globalconfig=' + path.join(tmp, '.global-npmrc'), '--registry=' + registry, '--cache=' + path.join(tmp, '.cache')],
      {cwd: tmp, env: {PATH: path.dirname(process.execPath) + path.delimiter + (process.env.PATH ?? ''), HOME: tmp}, stdio: 'inherit'});
      check(!proc.error && proc.status === 0, 'npm ci no pudo reproducir la instalación de ' + entry.name + '.');
      for (const f of ['package.json', 'package-lock.json']) check(fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(entry.dir, f))),
        'Los manifiestos cambiaron durante el preflight: ' + entry.name);
      fs.mkdirSync(path.join(tmp, 'node_modules'), {recursive: true});
    }
    for (const s of stages) {
      const target = path.join(s.dir, 'node_modules');
      if (stat(target)) {
        check(stat(target).isDirectory(), 'node_modules cambió durante el preflight: ' + s.name);
        fs.renameSync(target, path.join(s.tmp, 'previous'));
        s.oldMoved = true;
      }
      fs.renameSync(path.join(s.tmp, 'node_modules'), target);
      s.promoted = true;
    }
  } catch (error) {
    for (const s of stages.reverse()) {
      try {
        const target = path.join(s.dir, 'node_modules');
        if (s.promoted) fs.renameSync(target, path.join(s.tmp, 'failed'));
        if (s.oldMoved) fs.renameSync(path.join(s.tmp, 'previous'), target);
      } catch {
        s.preserve = true;
        console.error('Recuperación manual del node_modules previo: ' + path.relative(root, s.tmp));
      }
    }
    throw error;
  } finally {
    for (const s of stages) if (!s.preserve) fs.rmSync(s.tmp, {recursive: true, force: true});
  }
}
try {
  const {project, choices, install, cache} = input(process.argv.slice(2));
  const entries = selection(choices);
  for (const entry of entries) locked(entry);
  if (install) installAll(entries, cache);
  console.log(JSON.stringify({project, mode: install ? 'instalacion_local' : 'inspeccion_sin_instalar',
    codebases: entries.map(e => ({codebase: e.name, source: path.relative(root, e.dir)})), deploy: false}));
} catch (error) {
  console.error('PREFLIGHT_ABORTADO: ' + error.message);
  process.exitCode = 1;
}
