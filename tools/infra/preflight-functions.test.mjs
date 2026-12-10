import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawnSync} from 'node:child_process';

function fixture(t) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'functions-preflight-test-'));
  t.after(() => fs.rmSync(repo, {recursive: true, force: true}));
  const put = (p, data) => fs.writeFileSync(path.join(repo, p), JSON.stringify(data));
  for (const dir of ['tools/infra', 'fn', 'fn-edt']) fs.mkdirSync(path.join(repo, dir), {recursive: true});
  fs.copyFileSync(new URL('./preflight-functions.mjs', import.meta.url), path.join(repo, 'tools/infra/preflight-functions.mjs'));
  put('firebase.json', {functions: [{codebase: 'default', source: 'fn'}, {codebase: 'edt', source: 'fn-edt'}]});
  for (const dir of ['fn', 'fn-edt']) {
    const pkg = {name: dir, version: '0.0.0', engines: {node: process.versions.node.split('.')[0]},
      scripts: {postinstall: 'node -e "process.exit(99)"'}};
    put(dir + '/package.json', pkg);
    put(dir + '/package-lock.json', {name: dir, version: pkg.version, lockfileVersion: 3, packages: {'': pkg}});
    fs.mkdirSync(path.join(repo, dir, 'node_modules'));
    fs.writeFileSync(path.join(repo, dir, 'node_modules/sentinel'), dir);
  }
  const run = (...args) => spawnSync(process.execPath, [path.join(repo, 'tools/infra/preflight-functions.mjs'), ...args],
    {cwd: os.tmpdir(), encoding: 'utf8', env: {...process.env, npm_config_registry: 'https://deliberately.invalid'}});
  const exists = p => fs.existsSync(path.join(repo, p));
  const call = (...args) => run('--project', 'geo-katu', ...args);
  const cmdResult = res => JSON.parse(res.stdout.trim().split('\n').at(-1));
  return {repo, put, run, call, exists, cmdResult};
}
test('inspección de dos codebases no instala ni abandona raíz del script', t => {
  const {call, exists, cmdResult} = fixture(t);
  const res = call('--codebase', 'edt', '--codebase', 'default');
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(cmdResult(res).codebases.map(x => x.codebase), ['edt', 'default']);
  assert.equal(cmdResult(res).deploy, false);
  assert.ok(exists('fn/node_modules/sentinel') && exists('fn-edt/node_modules/sentinel'));
});
test('npm ci real solo reemplaza dependencias EDT; scripts no corren y lock no cambia', t => {
  const {repo, call, exists, cmdResult} = fixture(t);
  const lock = path.join(repo, 'fn-edt/package-lock.json');
  const before = fs.readFileSync(lock);
  const res = call('--codebase', 'edt', '--install');
  assert.equal(res.status, 0, res.stderr);
  assert.equal(cmdResult(res).mode, 'instalacion_local');
  assert.ok(exists('fn/node_modules/sentinel'));
  assert.ok(!exists('fn-edt/node_modules/sentinel'));
  assert.deepEqual(fs.readFileSync(lock), before);
});
test('instalación múltiple solicita dos codebases explícitos y los prepara', t => {
  const {call, exists} = fixture(t);
  const res = call('--codebase', 'edt', '--codebase', 'default', '--install');
  assert.equal(res.status, 0, res.stderr);
  assert.ok(!exists('fn/node_modules/sentinel') && !exists('fn-edt/node_modules/sentinel'));
});
test('falta de lock en segunda selección no toca ninguno', t => {
  const {repo, call, exists} = fixture(t);
  fs.unlinkSync(path.join(repo, 'fn/package-lock.json'));
  const res = call('--codebase', 'edt', '--codebase', 'default', '--install');
  assert.equal(res.status, 1);
  assert.match(res.stderr, /Falta archivo regular/);
  assert.ok(exists('fn/node_modules/sentinel') && exists('fn-edt/node_modules/sentinel'));
});
test('rechaza proyecto equivocado, selección ausente, desconocida, duplicada o comodín', t => {
  const {run, call, exists} = fixture(t);
  assert.equal(run('--project', 'qrpido-oficial', '--codebase', 'edt').status, 1);
  for (const args of [[], ['--codebase', '*'], ['--codebase', 'foo'], ['--codebase', 'edt', '--codebase', 'edt']])
    assert.equal(call(...args).status, 1);
  assert.ok(exists('fn/node_modules/sentinel') && exists('fn-edt/node_modules/sentinel'));
});
test('rechaza lock no sincronizado y fuentes de instalación no aprobadas', t => {
  const {repo, put, call, exists} = fixture(t);
  const pkg = JSON.parse(fs.readFileSync(path.join(repo, 'fn/package.json'), 'utf8'));
  put('fn/package-lock.json', {lockfileVersion: 3, packages: {'': {...pkg, dependencies: {x: '1'}}}});
  assert.match(call('--codebase', 'default', '--install').stderr, /Manifiesto y lock distintos/);
  put('fn/package-lock.json', {lockfileVersion: 3, packages: {'': pkg,
    'node_modules/x': {resolved: 'https://example.invalid/x.tgz', integrity: 'sha512-' + 'A'.repeat(86) + '=='}}});
  assert.match(call('--codebase', 'default', '--install').stderr, /origen no autorizado/);
  assert.ok(exists('fn/node_modules/sentinel'));
});
test('no sigue symlinks ni permite que dos codebases compartan carpeta', t => {
  const {repo, put, call} = fixture(t);
  put('firebase.json', {functions: [{source: 'fn'}, {codebase: 'edt', source: 'fn'}]});
  assert.match(call('--codebase', 'edt').stderr, /comparten o anidan/);
  fs.symlinkSync('fn', path.join(repo, 'as-alias'));
  put('firebase.json', {functions: [{codebase: 'edt', source: 'as-alias'}]});
  assert.match(call('--codebase', 'edt').stderr, /enlazada/);
});
test('caché offline explícita no usa red ni modifica la caché original', t => {
  const {repo, call, exists} = fixture(t);
  const cache = path.join(repo, 'cache');
  fs.mkdirSync(path.join(cache, '_cacache'), {recursive: true});
  const args = ['--codebase', 'edt', '--offline-cache', cache];
  assert.equal(call(...args).status, 1);
  assert.ok(exists('fn-edt/node_modules/sentinel'));
  const res = call(...args, '--install');
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(fs.readdirSync(cache), ['_cacache']);
  assert.deepEqual(fs.readdirSync(path.join(cache, '_cacache')), []);
  assert.ok(exists('fn/node_modules/sentinel'));
});
