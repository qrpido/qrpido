import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crc]);
}

export function makeKatuIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size * 0.36;
  const rInner = size * 0.21;
  const rCore = size * 0.11;

  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d = Math.hypot(dx, dy);
      let r = 7, g = 9, b = 14, a = 255; // #07090e
      if ((d <= rOuter && d >= rInner) || d <= rCore) {
        r = 255; g = 107; b = 0; // #ff6b00
      } else if (d < rInner && d > rCore) {
        r = 16; g = 21; b = 33; // #101521
      }
      const o = row + 1 + x * 4;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; raw[o + 3] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

export function syncAndroidAssets(root = process.cwd()) {
  const pubEdt = path.join(root, 'public/edt/v-edt-vivo-1');
  const p192 = path.join(pubEdt, 'icon-192.png');
  const p512 = path.join(pubEdt, 'icon-512.png');
  const icon192 = makeKatuIconPng(192);
  fs.writeFileSync(p192, icon192);
  fs.writeFileSync(p512, makeKatuIconPng(512));

  const mipmap = path.join(root, 'android-edt/app/src/main/res/mipmap-xxxhdpi');
  fs.mkdirSync(mipmap, { recursive: true });
  fs.writeFileSync(path.join(mipmap, 'ic_launcher.png'), icon192);

  const assetsRoot = path.join(root, 'android-edt/app/src/main/assets');
  const assetsBundle = path.join(assetsRoot, 'edt/v-edt-vivo-1');
  fs.rmSync(assetsRoot, { recursive: true, force: true });
  fs.mkdirSync(assetsBundle, { recursive: true });

  fs.copyFileSync(path.join(root, 'public/edt.html'), path.join(assetsRoot, 'edt.html'));
  let count = 1;
  for (const name of fs.readdirSync(pubEdt)) {
    const src = path.join(pubEdt, name);
    if (!fs.statSync(src).isFile()) continue;
    fs.copyFileSync(src, path.join(assetsBundle, name));
    count++;
  }
  return { count, assetsRoot };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const out = syncAndroidAssets();
  console.log(`SYNC_ANDROID_ASSETS_OK (${out.count} archivos en ${out.assetsRoot})`);
}
