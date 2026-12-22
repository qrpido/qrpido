import {busVocal,conectarVoz} from './mezcla.mjs';
// Muxer WebM (EBML/Matroska) puro zero-CDN + exportador determinista WebCodecs (24 FPS reales)
const TE = new TextEncoder();

function cat(parts) {
  let len = 0;
  for (const p of parts) len += p.byteLength;
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.byteLength; }
  return out;
}

function vint(n) {
  if (n < 0x7f) return new Uint8Array([0x80 | n]);
  if (n < 0x3fff) return new Uint8Array([0x40 | (n >> 8), n & 0xff]);
  if (n < 0x1fffff) return new Uint8Array([0x20 | (n >> 16), (n >> 8) & 0xff, n & 0xff]);
  if (n < 0x0fffffff) return new Uint8Array([0x10 | (n >>> 24), (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
  const b = new Uint8Array(8);
  new DataView(b.buffer).setBigUint64(0, 0x0100000000000000n | BigInt(n));
  return b;
}

function uInt(n) {
  if (!n) return new Uint8Array([0]);
  const bytes = [];
  let v = Math.floor(n);
  while (v > 0) { bytes.unshift(v & 0xff); v = Math.floor(v / 256); }
  return new Uint8Array(bytes);
}

function f64(n) {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, n, false);
  return b;
}

function el(id, data) {
  const payload = Array.isArray(data) ? cat(data) : data;
  return cat([new Uint8Array(id), vint(payload.byteLength), payload]);
}

function simpleBlock(trackNum, relTimeMs, isKey, data) {
  const hdr = new Uint8Array(4);
  hdr[0] = 0x80 | trackNum;
  const rt = Math.max(-32768, Math.min(32767, Math.round(relTimeMs)));
  new DataView(hdr.buffer).setInt16(1, rt, false);
  hdr[3] = isKey ? 0x80 : 0x00;
  return el([0xa3], [hdr, data]);
}

function opusHead(channels = 2, sampleRate = 48000, preSkip = 312) {
  const b = new Uint8Array(19);
  b.set([0x4f, 0x70, 0x75, 0x73, 0x48, 0x65, 0x61, 0x64], 0);
  const dv = new DataView(b.buffer);
  b[8] = 1;
  b[9] = channels;
  dv.setUint16(10, preSkip, true);
  dv.setUint32(12, sampleRate, true);
  dv.setInt16(16, 0, true);
  b[18] = 0;
  return b;
}

export function muxerWebm({ width, height, fps = 24, duracionMs, codecVideo = 'V_VP8', videoChunks = [], audio = null }) {
  const todos = [];
  for (const c of videoChunks) {
    todos.push({ track: 1, timeMs: Math.max(0, Math.round(c.timeMs)), key: Boolean(c.key), data: c.data });
  }
  if (audio?.chunks?.length) {
    for (const c of audio.chunks) {
      // El vaciado de Opus puede devolver un paquete de relleno en el límite.
      if (duracionMs > 0 && c.timeMs >= duracionMs) continue;
      todos.push({ track: 2, timeMs: Math.max(0, Math.round(c.timeMs)), key: true, data: c.data });
    }
  }
  todos.sort((a, b) => a.timeMs - b.timeMs || a.track - b.track);

  const ebmlHeader = el([0x1a, 0x45, 0xdf, 0xa3], [
    el([0x42, 0x86], uInt(1)),
    el([0x42, 0xf7], uInt(1)),
    el([0x42, 0xf2], uInt(4)),
    el([0x42, 0xf3], uInt(8)),
    el([0x42, 0x82], TE.encode('webm')),
    el([0x42, 0x87], uInt(4)),
    el([0x42, 0x85], uInt(2))
  ]);

  const pasoMs = Math.round(1000 / Math.max(1, fps));
  const durFinal = Number(duracionMs)>0 ? Number(duracionMs) :
    todos.reduce((fin,c)=>Math.max(fin,c.timeMs+(c.track===1?pasoMs:20)),0);
  const info = el([0x15, 0x49, 0xa9, 0x66], [
    el([0x2a, 0xd7, 0xb1], uInt(1000000)),
    el([0x4d, 0x80], TE.encode('PYRORIG-v59')),
    el([0x57, 0x41], TE.encode('PYRORIG-v59')),
    el([0x44, 0x89], f64(durFinal))
  ]);

  const trackEntries = [
    el([0xae], [
      el([0xd7], uInt(1)),
      el([0x73, 0xc5], uInt(1)),
      el([0x83], uInt(1)),
      el([0x86], TE.encode(codecVideo)),
      el([0x23, 0xe3, 0x83], uInt(Math.round(1e9 / Math.max(1, fps)))),
      el([0xe0], [el([0xb0], uInt(width)), el([0xba], uInt(height))])
    ])
  ];

  if (audio?.chunks?.length) {
    const ch = audio.channels || 2;
    const sr = audio.sampleRate || 48000;
    const priv = audio.codecPrivate?.byteLength >= 19 ? audio.codecPrivate : opusHead(ch, sr);
    trackEntries.push(el([0xae], [
      el([0xd7], uInt(2)),
      el([0x73, 0xc5], uInt(2)),
      el([0x83], uInt(2)),
      el([0x86], TE.encode('A_OPUS')),
      el([0x63, 0xa2], priv),
      el([0x56, 0xaa], uInt(6500000)),
      el([0x56, 0xbb], uInt(80000000)),
      el([0xe1], [el([0xb5], f64(sr)), el([0x9f], uInt(ch))])
    ]));
  }

  const tracks = el([0x16, 0x54, 0xae, 0x6b], trackEntries);
  const clusters = [];
  let clusterTime = 0;
  let blocks = [];
  const flush = () => {
    if (!blocks.length) return;
    clusters.push(el([0x1f, 0x43, 0xb6, 0x75], [el([0xe7], uInt(clusterTime)), ...blocks]));
    blocks = [];
  };

  for (const item of todos) {
    const nuevo = !blocks.length || (item.track === 1 && item.key && item.timeMs > clusterTime) || (item.timeMs - clusterTime > 30000);
    if (nuevo) { flush(); clusterTime = item.timeMs; }
    blocks.push(simpleBlock(item.track, item.timeMs - clusterTime, item.key, item.data));
  }
  flush();

  let segSize = info.byteLength + tracks.byteLength;
  for (const cl of clusters) segSize += cl.byteLength;
  const segHead = cat([new Uint8Array([0x18, 0x53, 0x80, 0x67]), vint(segSize)]);
  const mimeCodec = codecVideo === 'V_VP9' ? 'vp9' : 'vp8';
  const mime = audio?.chunks?.length ? `video/webm;codecs=${mimeCodec},opus` : `video/webm;codecs=${mimeCodec}`;
  return {
    blob: new Blob([ebmlHeader, segHead, info, tracks, ...clusters], { type: mime }),
    mime,
    frames: videoChunks.length,
    clusters: clusters.length
  };
}

async function codificarAudioOpus(buffers, durSec) {
  if (!buffers?.length) return null;
  if (typeof globalThis.AudioEncoder !== 'function' || typeof globalThis.AudioData !== 'function') return { fallo: true };
  const Off = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (typeof Off !== 'function') return { fallo: true };
  const sampleRate = 48000, channels = 2;
  const cfg = { codec: 'opus', sampleRate, numberOfChannels: channels, bitrate: 128000 };
  const sup = await AudioEncoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
  if (!sup?.supported) return { fallo: true };

  const totalFrames = Math.max(1, Math.ceil(durSec * sampleRate));
  const offCtx = new Off(channels, totalFrames, sampleRate);
  const bus=busVocal(offCtx,offCtx.destination);
  for (const item of buffers) {
    if (!item?.buffer) continue;
    const src = offCtx.createBufferSource();
    src.buffer = item.buffer;
    conectarVoz(offCtx,src,bus,item.ganancia);
    const ini = Math.max(0, Number(item.inicio) || 0);
    const dur = Math.min(item.buffer.duration, Number(item.durSec) || item.buffer.duration);
    if (ini < durSec && dur > 0.005) src.start(ini, 0, Math.min(dur, durSec - ini));
  }
  const rendered = await offCtx.startRendering();
  const chunks = [];
  let codecPrivate = null, err = null;
  const enc = new AudioEncoder({
    output(chunk, meta) {
      if (!codecPrivate && meta?.decoderConfig?.description) {
        const d = meta.decoderConfig.description;
        codecPrivate = d instanceof ArrayBuffer
          ? new Uint8Array(d.slice(0))
          : new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
      }
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      chunks.push({ timeMs: Math.round(chunk.timestamp / 1000), data: buf });
    },
    error(e) { err = e; }
  });
  enc.configure(cfg);
  const step = 960;
  const ch0 = rendered.getChannelData(0);
  const ch1 = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : ch0;
  for (let off = 0; off < rendered.length; off += step) {
    if (err) throw err;
    const len = Math.min(step, rendered.length - off);
    const planar = new Float32Array(len * channels);
    planar.set(ch0.subarray(off, off + len), 0);
    planar.set(ch1.subarray(off, off + len), len);
    const ad = new AudioData({
      format: 'f32-planar', sampleRate, numberOfFrames: len, numberOfChannels: channels,
      timestamp: Math.round((off / sampleRate) * 1_000_000), data: planar
    });
    try { enc.encode(ad); } finally { ad.close(); }
  }
  await enc.flush();
  enc.close();
  if (err) throw err;
  return { chunks, sampleRate, channels, codecPrivate };
}

export async function exportarWebmDeterminista({ canvas, durSec, fps = 24, buffers = [], pintar, onProgreso, signal }) {
  if (typeof globalThis.VideoEncoder !== 'function' || typeof globalThis.VideoFrame !== 'function') return null;
  const w = Math.max(2, canvas.width & ~1), h = Math.max(2, canvas.height & ~1);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;

  const bitrate = Math.round(Math.max(2_000_000, Math.min(6_000_000, w * h * 3.8)));
  const candidatos = [
    { codec: 'vp8', codecId: 'V_VP8', cfg: { codec: 'vp8', width: w, height: h, bitrate, framerate: fps } },
    { codec: 'vp09.00.10.08', codecId: 'V_VP9', cfg: { codec: 'vp09.00.10.08', width: w, height: h, bitrate, framerate: fps } }
  ];
  let elegido = null;
  for (const c of candidatos) {
    const s = await VideoEncoder.isConfigSupported(c.cfg).catch(() => ({ supported: false }));
    if (s?.supported) { elegido = c; break; }
  }
  if (!elegido) return null;

  let audioRes = null;
  if (buffers?.length) {
    audioRes = await codificarAudioOpus(buffers, durSec).catch(() => ({ fallo: true }));
    if (audioRes?.fallo) return null;
  }

  const videoChunks = [];
  let encErr = null;
  const vEnc = new VideoEncoder({
    output(chunk) {
      const buf = new Uint8Array(chunk.byteLength);
      chunk.copyTo(buf);
      videoChunks.push({ timeMs: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key', data: buf });
    },
    error(e) { encErr = e; }
  });
  vEnc.configure(elegido.cfg);

  const totalFrames = Math.max(1, Math.round(durSec * fps));
  const frameDurUs = Math.round(1_000_000 / fps);
  const keyCada = Math.max(1, fps * 2);

  try {
    for (let i = 0; i < totalFrames; i++) {
      if (signal?.aborted) throw new DOMException('Exportación cancelada', 'AbortError');
      if (encErr) throw encErr;
      const tSec = Math.min(durSec, i / fps);
      const infoExtra = pintar(tSec, i);
      const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1_000_000) / fps), duration: frameDurUs });
      try {
        while (vEnc.encodeQueueSize > 6) {
          if (signal?.aborted) throw new DOMException('Exportación cancelada', 'AbortError');
          await new Promise(r => setTimeout(r, 8));
        }
        vEnc.encode(vf, { keyFrame: i % keyCada === 0 });
      } finally {
        vf.close();
      }
      onProgreso?.(tSec, durSec, infoExtra);
      if (i % 4 === 0) await new Promise(r => setTimeout(r, 0));
    }
    await vEnc.flush();
    if (encErr) throw encErr;
  } finally {
    try { if (vEnc.state !== 'closed') vEnc.close(); } catch {}
  }

  if (!videoChunks.length) return null;
  const out = muxerWebm({
    width: w, height: h, fps, duracionMs: Math.round(durSec * 1000),
    codecVideo: elegido.codecId, videoChunks, audio: audioRes
  });
  return { ...out, fps, modo: 'webcodecs' };
}
