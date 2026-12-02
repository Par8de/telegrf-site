/* Telegrf on-device speech-to-text. Runs OpenAI's Whisper speech model inside this phone or computer, in a
   background worker so the app never freezes. The model is downloaded once (through telegrf.com) and kept;
   the sound of your voice never leaves the device. */
let cfg = {}, asr = null, loading = null;
const post = m => self.postMessage(m);
// Whisper's names for Telegrf's languages
const WL = { en: 'english', es: 'spanish', fr: 'french', 'zh-Hans': 'chinese', 'zh-Hant': 'chinese', pt: 'portuguese', nl: 'dutch', ru: 'russian', ja: 'japanese', de: 'german',
  it: 'italian', ar: 'arabic', hi: 'hindi', ko: 'korean', vi: 'vietnamese', uk: 'ukrainian', pl: 'polish', tr: 'turkish', id: 'indonesian', tl: 'tagalog', jam: 'english' };
function ready() {
  if (asr) return Promise.resolve(asr);
  if (loading) return loading;
  loading = (async () => {
    const T = await import(cfg.lib);
    T.env.allowLocalModels = false; T.env.useBrowserCache = true;
    if (cfg.models) T.env.remoteHost = cfg.models;
    if (cfg.ort) T.env.backends.onnx.wasm.wasmPaths = cfg.ort;
    if (cfg.threads) T.env.backends.onnx.wasm.numThreads = cfg.threads;
    const files = new Map();
    // The graphics chip is much faster where the browser allows it; otherwise the processor.
    let gpu = false;
    // (Not on iPhone/iPad: Safari's graphics-chip mode uses too much memory there and closes the page.)
    if (!cfg.noGpu) try { gpu = !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter()); } catch (_) {}
    const make = dev => T.pipeline('automatic-speech-recognition', cfg.model || 'Xenova/whisper-base', {
      dtype: dev === 'webgpu' ? { encoder_model: 'fp16', decoder_model_merged: 'q4' } : 'q8', device: dev,
      progress_callback: p => {
        if (p.status === 'progress' && p.file && p.total) { files.set(p.file, [p.loaded || 0, p.total]);
          let done = 0, total = 0; for (const [a, b] of files.values()) { done += a; total += b; }
          post({ t: 'progress', done, total }); }
      }
    });
    if (gpu) { try { asr = await make('webgpu'); } catch (_) { gpu = false; } }
    if (!asr) asr = await make('wasm');
    post({ t: 'ready', gpu });
    return asr;
  })().catch(e => { loading = null; throw e; });
  return loading;
}
let busy = Promise.resolve();
self.onmessage = e => {
  const m = e.data || {};
  if (m.t === 'config') { cfg = m; return; }
  if (m.t === 'prepare') { ready().catch(err => post({ t: 'error', error: String(err && err.message || err) })); return; }
  if (m.t === 'stt') {
    busy = busy.then(async () => {
      try {
        const a = await ready();
        const opts = { task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 };
        if (WL[m.lang]) opts.language = WL[m.lang];
        const out = await a(m.audio, opts);
        const text = String((Array.isArray(out) ? out.map(o => o.text).join(' ') : out && out.text) || '').replace(/\s+/g, ' ').trim();
        post({ t: 'result', id: m.id, text });
      } catch (err) { post({ t: 'result', id: m.id, error: String(err && err.message || err) }); }
    });
  }
};
