// Abu Shahd & Aman — own voice service.
// Free Microsoft Edge neural voice: Hamed (ar-SA-HamedNeural) only.
// This platform is fully separate: no other platform is called, and no
// female voice is ever used as a fallback. On failure the caller gets an
// error and the page stays silent (or uses an explicitly male device voice).
import crypto from 'node:crypto';

export const HAMED_VOICE = 'ar-SA-HamedNeural';
const MAX_TEXT = 1500;
const cache = new Map(); // sha256(text|speed) -> Buffer, small in-memory cache

function escapeXml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function synthesizeHamed(text, speed) {
  const { MsEdgeTTS, OUTPUT_FORMAT } = await import('msedge-tts');

  // Behind an HTTP(S) proxy (some dev networks) the WebSocket needs a proxy
  // agent; on Vercel there is no proxy env and this is skipped.
  const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
  let agent;
  if (proxy) {
    try {
      const { HttpsProxyAgent } = await import('https-proxy-agent');
      agent = new HttpsProxyAgent(proxy);
    } catch {
      agent = undefined;
    }
  }

  const tts = new MsEdgeTTS({ agent, connectionTimeoutMs: 20000, synthesisTimeoutMs: 25000 });
  try {
    await tts.setMetadata(HAMED_VOICE, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(escapeXml(text), { rate: speed });
    const chunks = [];
    for await (const chunk of audioStream) chunks.push(chunk);
    const audio = Buffer.concat(chunks);
    if (!audio.length) throw new Error('tts_empty');
    return audio;
  } finally {
    try { tts.close(); } catch { /* already closed */ }
  }
}

/**
 * POST /api/tts  { text, speed? }  ->  audio/mpeg in Hamed's voice.
 * `sendJson(status, obj)` and `sendAudio(buffer)` are provided by app.mjs
 * so CORS handling stays in one place.
 */
export async function handleTts(body, sendJson, sendAudio) {
  if (body.voice !== undefined && body.voice !== null && body.voice !== '' && body.voice !== 'hamed')
    return sendJson(400, { error: 'الصوت المتاح هنا هو صوت حامد بس' });
  const text = String(body.text ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return sendJson(400, { error: 'مفيش نص يتقال' });
  if (text.length > MAX_TEXT) return sendJson(400, { error: 'النص طويل أوي على الصوت' });
  const speed = Math.min(1.5, Math.max(0.5, Number(body.speed) || 0.95));

  const key = crypto.createHash('sha256').update(`${speed}|${text}`).digest('hex');
  const hit = cache.get(key);
  if (hit) return sendAudio(hit, 'HIT');

  let audio;
  try {
    audio = await synthesizeHamed(text, speed);
  } catch {
    return sendJson(502, { error: 'الصوت مش متاح دلوقتي، الرد مكتوب قدامك' });
  }
  if (cache.size >= 50) cache.delete(cache.keys().next().value);
  cache.set(key, audio);
  return sendAudio(audio, 'MISS');
}
