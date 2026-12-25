'use strict';

/**
 * Transcriptor dedicado de notas de voz WhatsApp usando Google Gemini Transcribe 1 (`gemini-transcribe-1`).
 * - Modelo ASR dedicado (sin prompt de chat ni LLM general), modo SMART y custom_vocabulary por comercio.
 * - Descarga segura desde hosts oficiales de Meta (anti-SSRF, max 2.5 MB, 0 Storage).
 * - Control de cuota atomico con liberacion garantizada en error/timeout.
 */

const { FieldValue: { increment: inc } } = require('firebase-admin/firestore');
const { leerSecretoBoveda } = require('../security/credentialsVault');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');
const { normalizarLimitesTenant } = require('../security/tenantGate');
const { version: GRAPH_VER } = require('./graph');

const TRANSCRIBE_MODEL_DEFAULT = 'gemini-transcribe-1';
const MAX_AUDIO_BYTES = 2.5 * 1024 * 1024;
const VOICE_RESERVE_TOKENS = 1500;
const ALLOWED_MEDIA_HOST_RE = /(^|\.)(fbsbx\.com|facebook\.com|whatsapp\.net|fbcdn\.net)$/i;

function esUrlMediaMetaValida(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    return u.protocol === 'https:' && ALLOWED_MEDIA_HOST_RE.test(u.hostname);
  } catch {
    return false;
  }
}

function normalizarMime(mime) {
  const clean = String(mime || 'audio/ogg').split(';')[0].trim().toLowerCase();
  if (/^audio\/(ogg|mpeg|mp3|mp4|aac|wav|webm|amr|opus|flac|aiff)$/.test(clean)) return clean;
  return 'audio/ogg';
}

function extraerVocabularioComercio(tenant = {}) {
  const terms = [];
  const seen = new Set();
  const push = (raw) => {
    const t = String(raw || '').trim().slice(0, 64);
    const k = t.toLowerCase();
    if (!t || t.length < 2 || seen.has(k)) return;
    seen.add(k);
    terms.push(t);
  };
  push(tenant.variables_negocio?.nombre_negocio);
  push(tenant.config?.nombre_comercial);
  if (Array.isArray(tenant.vocabulario_voz)) {
    for (const v of tenant.vocabulario_voz) push(v);
  }
  if (Array.isArray(tenant.playbooks)) {
    for (const pb of tenant.playbooks) {
      if (pb?.estado_auditoria === 'descartada') continue;
      if (Array.isArray(pb?.disparadores)) {
        for (const d of pb.disparadores.slice(0, 4)) push(d);
      }
    }
  }
  return terms.slice(0, 200);
}

async function descargarAudioMeta({ mediaId, metaToken, transport = fetch }) {
  const cleanId = String(mediaId || '').trim();
  if (!/^[A-Za-z0-9_-]{4,128}$/.test(cleanId) || !metaToken) {
    return { ok: false, error: 'MEDIA_ID_O_TOKEN_INVALIDO' };
  }
  const metaRes = await transport(`https://graph.facebook.com/${GRAPH_VER}/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${metaToken}` },
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
  });
  if (!metaRes.ok) return { ok: false, error: 'META_MEDIA_INFO_ERROR' };
  const info = await metaRes.json().catch(() => null);
  if (!info?.url || !esUrlMediaMetaValida(info.url)) {
    return { ok: false, error: 'META_MEDIA_URL_INVALIDA' };
  }
  if (Number(info.file_size || 0) > MAX_AUDIO_BYTES) {
    return { ok: false, error: 'AUDIO_DEMASIADO_GRANDE' };
  }
  const binRes = await transport(info.url, {
    method: 'GET',
    headers: { Authorization: `Bearer ${metaToken}` },
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
  });
  if (!binRes.ok) return { ok: false, error: 'META_MEDIA_DOWNLOAD_ERROR' };
  const buf = Buffer.from(await binRes.arrayBuffer());
  if (!buf.length || buf.length > MAX_AUDIO_BYTES) {
    return { ok: false, error: 'AUDIO_TAMANO_INVALIDO' };
  }
  return { ok: true, buffer: buf, mimeType: normalizarMime(info.mime_type) };
}

async function transcribirConGeminiTranscribe({
  apiKey,
  model = TRANSCRIBE_MODEL_DEFAULT,
  buffer,
  mimeType,
  customVocabulary = [],
  languageCodes = ['es-CO', 'es'],
  transport = fetch,
}) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const transcriptionConfig = {
    language_codes: languageCodes,
    mode: 'SMART',
  };
  if (Array.isArray(customVocabulary) && customVocabulary.length) {
    transcriptionConfig.custom_vocabulary = customVocabulary.slice(0, 1000);
  }

  const res = await transport(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: AbortSignal.timeout(9000),
    redirect: 'error',
    body: JSON.stringify({
      contents: [{
        role: 'user',
        parts: [{
          inline_data: {
            mime_type: mimeType,
            data: buffer.toString('base64'),
          },
        }],
      }],
      generationConfig: {
        audio_transcription_config: transcriptionConfig,
      },
    }),
  });

  if (!res.ok) throw new Error(`GEMINI_TRANSCRIBE_HTTP_${res.status}`);
  const data = await res.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const raw = parts
    .map((p) => (typeof p?.text === 'string' ? p.text : (p?.audio_transcription?.text || p?.audioTranscription?.text || '')))
    .join('');
  const usage = data?.usageMetadata || {};
  return {
    text: raw,
    model,
    incoming: Number(usage.promptTokenCount || 300),
    out: Number(usage.candidatesTokenCount || 30),
  };
}

async function transcribirNotaVoz({ db, tenant, comercioId, mediaId, mediaMime, key, nowMs = Date.now(), transport = fetch }) {
  if (!db || !comercioId || !mediaId) return { ok: false, reason: 'parametros_invalidos' };
  if (tenant?.capacidades?.notas_voz === false) return { ok: false, reason: 'notas_voz_deshabilitadas' };

  const metaToken = await leerSecretoBoveda({
    db, comercioId, item: 'meta_whatsapp', vaultKey: key(), soloScopeComercio: true,
  });
  if (!metaToken) return { ok: false, reason: 'falta_token_meta' };

  const apiKey = await leerSecretoBoveda({
    db, comercioId, item: 'gemini_ia', vaultKey: key(),
  });
  if (!apiKey) return { ok: false, reason: 'sin_clave_transcribe' };

  const cfg = (await db.doc('wa11_settings/global').get()).data() || {};
  const model = (typeof cfg.transcribeModel === 'string' && /^[A-Za-z0-9._-]{3,64}$/.test(cfg.transcribeModel.trim()))
    ? cfg.transcribeModel.trim()
    : TRANSCRIBE_MODEL_DEFAULT;

  const periodo = obtenerPeriodoMensual(nowMs);
  const usage = db.doc(`wa_telemetria_uso/${comercioId}_${periodo}`);
  const cap = normalizarLimitesTenant(tenant?.limites).tokens_mes ?? 1500000;
  const reserved = await db.runTransaction(async (tx) => {
    const d = (await tx.get(usage)).data() || {};
    if ((d.tokens_ia ?? d.tokens_totales_gemini ?? 0) + (d.reserva || 0) + VOICE_RESERVE_TOKENS > cap) {
      return false;
    }
    tx.set(usage, {
      periodo,
      comercioId,
      reserva: inc(VOICE_RESERVE_TOKENS),
      tokens_ia: d.tokens_ia ?? d.tokens_totales_gemini ?? 0,
    }, { merge: true });
    return true;
  });
  if (!reserved) return { ok: false, reason: 'limite_ia' };

  try {
    const media = await descargarAudioMeta({ mediaId, metaToken, transport });
    if (!media.ok) {
      await usage.set({ reserva: inc(-VOICE_RESERVE_TOKENS), errores_voz: inc(1) }, { merge: true });
      return { ok: false, reason: media.error };
    }
    const mimeType = normalizarMime(mediaMime || media.mimeType);
    const vocab = extraerVocabularioComercio(tenant);
    const out = await transcribirConGeminiTranscribe({
      apiKey,
      model,
      buffer: media.buffer,
      mimeType,
      customVocabulary: vocab,
      transport,
    });

    const clean = String(out.text || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 500);

    // Costo oficial Gemini Transcribe 1: $1.25/1M audio input + $7.50/1M text output (en micro-USD)
    const microUsd = Math.ceil((out.incoming * 1.25) + (out.out * 7.5));
    await usage.set({
      reserva: inc(-VOICE_RESERVE_TOKENS),
      tokens_ia: inc(out.incoming + out.out),
      costo_micro_usd: inc(microUsd),
      notas_voz_transcritas: inc(clean ? 1 : 0),
    }, { merge: true });

    if (!clean) return { ok: false, reason: 'audio_vacio' };
    return { ok: true, text: clean, model: out.model };
  } catch (err) {
    await usage.set({ reserva: inc(-VOICE_RESERVE_TOKENS), errores_voz: inc(1) }, { merge: true }).catch(() => {});
    return { ok: false, reason: String(err?.message || 'transcribe_error').slice(0, 80) };
  }
}

module.exports = {
  TRANSCRIBE_MODEL_DEFAULT,
  MAX_AUDIO_BYTES,
  esUrlMediaMetaValida,
  extraerVocabularioComercio,
  descargarAudioMeta,
  transcribirConGeminiTranscribe,
  transcribirNotaVoz,
};
