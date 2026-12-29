// Private voice input for the Home Hub.
// Records with the tablet's microphone, then turns speech into text in one of two places, never the cloud:
//   1. on the tablet itself: OpenAI Whisper (tiny.en or base.en) running as ONNX in WebAssembly via transformers.js.
//      The model is fetched once from huggingface.co and kept in the browser's cache; audio never leaves the page.
//   2. a speech-to-text server on the home network, when Settings → Voice has a URL (POST audio, get { text }).
// No DOM here beyond the Web Audio and media APIs, so app.js owns every button and toast. See VOICE.md for the choice.

const LIB_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0';
const MAX_SECONDS = 20;
const log = (...a) => { try { if (localStorage.getItem('homehub.debug')) console.debug('[homehub][voice]', ...a); } catch { /* ignore */ } };

/** Whether this browser can record at all. Fully Kiosk needs "Enable Microphone Access" on for this to be true in practice. */
export function voiceSupported() {
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder && (window.AudioContext || window.webkitAudioContext));
}

/** Pick a container the recorder supports. Android WebView and Chrome give webm/opus; Safari gives mp4. */
function pickMime() {
  const wanted = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', ''];
  for (const m of wanted) if (!m || MediaRecorder.isTypeSupported(m)) return m;
  return '';
}

/**
 * Start recording. Resolves to a handle with stop(): Promise<Blob>.
 * onLevel(0..1) is called a few times a second with the input loudness, for a meter.
 * The recording stops itself at MAX_SECONDS so a forgotten mic cannot run on.
 */
export async function startRecording({ onLevel, onAutoStop } = {}) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } });
  const mime = pickMime();
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  const chunks = [];
  rec.addEventListener('dataavailable', e => { if (e.data && e.data.size) chunks.push(e.data); });
  log('recording', rec.mimeType);

  // Loudness meter, so the person can see the mic is live.
  let ctx = null; let meterTimer = null;
  if (onLevel) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC();
      const src = ctx.createMediaStreamSource(stream); const an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);
      const buf = new Uint8Array(an.fftSize);
      meterTimer = setInterval(() => { an.getByteTimeDomainData(buf); let sum = 0; for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; } onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4)); }, 120);
    } catch (e) { log('meter unavailable', e); }
  }

  let stopped = null;
  const stop = () => {
    if (stopped) return stopped;
    stopped = new Promise(resolve => {
      rec.addEventListener('stop', () => {
        clearInterval(meterTimer); clearTimeout(autoTimer);
        stream.getTracks().forEach(t => t.stop());
        if (ctx) ctx.close().catch(() => {});
        const blob = new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' });
        log('recorded', blob.type, blob.size, 'bytes');
        resolve(blob);
      }, { once: true });
      if (rec.state !== 'inactive') rec.stop(); else rec.dispatchEvent(new Event('stop'));
    });
    return stopped;
  };
  const autoTimer = setTimeout(() => { log('auto stop'); if (onAutoStop) onAutoStop(); stop(); }, MAX_SECONDS * 1000);
  rec.start(250);
  return { stop, mimeType: rec.mimeType || mime, maxSeconds: MAX_SECONDS };
}

/** Decode any recorded blob to mono Float32 PCM at 16 kHz, which is what Whisper wants. */
export async function blobToPcm16k(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  let decoded;
  try { decoded = await ctx.decodeAudioData(await blob.arrayBuffer()); } finally { ctx.close().catch(() => {}); }
  const seconds = decoded.duration;
  const off = new OfflineAudioContext(1, Math.ceil(seconds * 16000), 16000);
  const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  log('pcm', seconds.toFixed(2), 's');
  return { pcm: out.getChannelData(0), seconds };
}

// ---------- On-device Whisper ----------

let lib = null; let pipe = null; let pipeRepo = null; let loading = null;

async function loadLib() {
  if (lib) return lib;
  lib = await import(/* @vite-ignore */ LIB_URL);
  // Keep everything in the browser: models cached by the Cache API, nothing written to the page's localStorage.
  lib.env.allowLocalModels = false; lib.env.useBrowserCache = true;
  return lib;
}

/**
 * Load (or fetch, the first time) the Whisper pipeline for a model repo. onStatus(text, fraction|null) reports progress.
 * Single-threaded WebAssembly on purpose: GitHub Pages sends no cross-origin isolation headers, so threads are unavailable,
 * and WebGPU in Android WebView is not reliable enough to trust on a kiosk.
 */
export function loadModel(repo, onStatus) {
  if (pipe && pipeRepo === repo) return Promise.resolve(pipe);
  if (loading && pipeRepo === repo) return loading;
  pipeRepo = repo; pipe = null;
  loading = (async () => {
    const t = await loadLib();
    const files = {};
    const report = p => {
      if (!onStatus) return;
      if (p.status === 'progress' && p.file) { files[p.file] = { loaded: p.loaded || 0, total: p.total || 0 }; const tot = Object.values(files).reduce((a, f) => a + f.total, 0); const got = Object.values(files).reduce((a, f) => a + f.loaded, 0); if (tot) onStatus(`Downloading the speech model ${Math.round((got / tot) * 100)}%`, got / tot); }
      else if (p.status === 'initiate') onStatus('Downloading the speech model…', null);
      else if (p.status === 'ready') onStatus('Speech model ready', 1);
    };
    const started = Date.now();
    const p = await t.pipeline('automatic-speech-recognition', repo, { dtype: 'q8', device: 'wasm', progress_callback: report });
    log('model loaded', repo, `${Date.now() - started} ms`);
    pipe = p; loading = null;
    return p;
  })();
  loading.catch(() => { loading = null; pipeRepo = null; });
  return loading;
}

/** True when the model's files are already in the browser cache, so loading it needs no network. */
export async function modelCached(repo) {
  try {
    if (!('caches' in window)) return false;
    const c = await caches.open('transformers-cache');
    const keys = await c.keys();
    return keys.some(r => r.url.includes(`/${repo}/`) && /\.onnx(\?|$)/.test(r.url));
  } catch { return false; }
}

/** Drop the cached model files (both sizes), to free space or force a fresh download. */
export async function clearModelCache() {
  try { if ('caches' in window) await caches.delete('transformers-cache'); pipe = null; pipeRepo = null; } catch { /* ignore */ }
}

// ---------- Transcription ----------

/**
 * Speech to text. voice = settings.voice ({ model repo via modelRepo, serverUrl }).
 * A server URL wins when set; otherwise the on-device model is used (loading it first if needed).
 * Returns the raw text; app.js cleans and interprets it.
 */
export async function transcribe(blob, { serverUrl, modelRepo }, onStatus) {
  if (serverUrl) {
    onStatus && onStatus('Sending to your speech server…', null);
    const started = Date.now();
    const res = await fetch(serverUrl, { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'application/octet-stream' } });
    if (!res.ok) throw new Error(`Speech server replied ${res.status}`);
    const data = await res.json().catch(() => { throw new Error('Speech server did not return JSON'); });
    log('server transcribed', `${Date.now() - started} ms`);
    if (typeof data.text !== 'string') throw new Error('Speech server reply had no "text"');
    return data.text;
  }
  const asr = await loadModel(modelRepo, onStatus);
  onStatus && onStatus('Working out what you said…', null);
  const { pcm, seconds } = await blobToPcm16k(blob);
  if (seconds < 0.4) return '';
  const started = Date.now();
  const out = await asr(pcm, { chunk_length_s: 30, stride_length_s: 5 });
  log('transcribed', `${Date.now() - started} ms for ${seconds.toFixed(1)} s`);
  return (out && out.text) || '';
}

/** Fetch a short audio file and transcribe it: a way to check the model on a device with no microphone. Debug only. */
export async function transcribeUrl(url, voice, onStatus) {
  const res = await fetch(url); if (!res.ok) throw new Error(`Could not fetch ${url}`);
  return transcribe(await res.blob(), voice, onStatus);
}
