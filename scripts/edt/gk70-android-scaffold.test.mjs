import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeKatuIconPng } from './sync-android-assets.mjs';

test('GK70/GK80 iconos PNG de PWA y launcher Android tienen firma PNG valida', () => {
  for (const p of [
    'public/edt/v-edt-vivo-1/icon-192.png',
    'public/edt/v-edt-vivo-1/icon-512.png',
    'android-edt/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png'
  ]) {
    const buf = fs.readFileSync(p);
    assert.deepEqual([...buf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.ok(buf.length > 200);
  }
  assert.ok(makeKatuIconPng(64).length > 100);
});

test('GK70/GK80 .gitignore protege google-services.json, keystores y assets generados', () => {
  const gi = fs.readFileSync('.gitignore', 'utf8');
  assert.match(gi, /android-edt\/app\/google-services\.json/);
  assert.match(gi, /android-edt\/app\/src\/main\/assets\//);
  assert.match(gi, /\*\.jks/);
  assert.match(gi, /\*\.keystore/);
});

test('GK70/GK80 Gradle, NearbyBridge, MainActivity y workflow CI cumplen contrato sin secretos', () => {
  const gradle = fs.readFileSync('android-edt/app/build.gradle.kts', 'utf8');
  assert.match(gradle, /applicationId = "com\.geokatu\.edt"/);
  assert.match(gradle, /applicationIdSuffix = "\.debug"/);
  assert.match(gradle, /play-services-nearby/);

  const bridge = fs.readFileSync('android-edt/app/src/main/java/com/geokatu/edt/NearbyBridge.kt', 'utf8');
  assert.match(bridge, /Strategy\.P2P_CLUSTER/);
  assert.match(bridge, /katu:p2p-packet/);
  assert.match(bridge, /fun shareApk\(\)/);
  assert.match(bridge, /fun openCloudMode\(\)/);

  const act = fs.readFileSync('android-edt/app/src/main/java/com/geokatu/edt/MainActivity.kt', 'utf8');
  assert.match(act, /WebViewAssetLoader/);
  assert.match(act, /application\/javascript/);
  assert.match(act, /addJavascriptInterface\(nearby, "KatuNearby"\)/);

  const wf = fs.readFileSync('.github/workflows/android-edt-apk.yml', 'utf8');
  assert.match(wf, /sync-android-assets\.mjs/);
  assert.match(wf, /signingReport/);
  assert.doesNotMatch(wf + gradle + bridge + act, /GOCSPX-|AIza[0-9A-Za-z_-]{30,}|ghp_/);

  const al = JSON.parse(fs.readFileSync('public/.well-known/assetlinks.json', 'utf8'));
  assert.equal(al.length, 2);
});
