/* Telegrf on-device translation. Runs in a background worker so the app never freezes.
   Messages are translated right here on this device with Mozilla's Firefox Translations engine;
   the only things ever downloaded are the engine and language packs (dictionary/model files).
   No message text is sent anywhere. */
'use strict';

let base = '', fx = null, manifest = null, ready = null;
const engines = new Map();     // "es-en" -> { tr, used }
const loading = new Map();     // "es-en" -> Promise
const MAX_ENGINES = 3;         // each one holds ~30-60 MB of memory
const CACHE = 'cher-langpacks-v1';
const jobs = [];
let busy = false;

const post = m => self.postMessage(m);

async function cached(url) {
  let cache = null;
  try { cache = await caches.open(CACHE); const hit = await cache.match(url); if (hit) return { res: hit, fromCache: true }; } catch (_) { cache = null; }
  const res = await fetch(url);
  if (!res.ok) throw new Error('download ' + res.status);
  if (cache) { try { await cache.put(url, res.clone()); } catch (_) {} }
  return { res, fromCache: false };
}

async function init() {
  if (!ready) {
    ready = (async () => {
      importScripts('vendor/fxtranslate.js');
      let wasmBytes;
      try { wasmBytes = await (await fetch('vendor/fxtranslate.wasm')).arrayBuffer(); }
      catch (_) { wasmBytes = null; }
      if (!wasmBytes || wasmBytes.byteLength < 1000) wasmBytes = await (await cached(base + '/vendor/fxtranslate.wasm')).res.arrayBuffer();
      fx = await self.loadFxTranslate(wasmBytes);
      // The list of packs changes rarely; use a fresh copy when online, the saved one when not.
      try {
        const r = await fetch(base + '/tr/manifest', { cache: 'no-cache' });
        if (!r.ok) throw new Error('manifest ' + r.status);
        manifest = await r.json();
        try { const c = await caches.open(CACHE); await c.put(base + '/tr/manifest', new Response(JSON.stringify(manifest))); } catch (_) {}
      } catch (e) {
        try { const c = await caches.open(CACHE); const hit = await c.match(base + '/tr/manifest'); if (hit) manifest = await hit.json(); } catch (_) {}
        if (!manifest) throw e;
      }
    })();
    ready.catch(() => { ready = null; });
  }
  return ready;
}

// Which one-way packs are needed for src -> trg (directly, or through English).
function route(src, trg) {
  const p = manifest.pairs;
  if (p[src + '-' + trg]) return [src + '-' + trg];
  if (src !== 'en' && trg !== 'en' && p[src + '-en'] && p['en-' + trg]) return [src + '-en', 'en-' + trg];
  return null;
}

async function fetchFile(f, onBytes) {
  const url = base + '/tr/f/' + f.id + '.zst';
  const { res, fromCache } = await cached(url);
  let buf;
  if (!fromCache && res.body && f.size) {
    const reader = res.body.getReader(); const parts = []; let got = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.byteLength; onBytes(value.byteLength); }
    buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.byteLength; }
  } else {
    buf = new Uint8Array(await res.arrayBuffer()); onBytes(f.size || buf.byteLength);
  }
  try { return fx.verifyAndDecompress(buf, f.hash || null); }
  catch (e) { try { const c = await caches.open(CACHE); await c.delete(url); } catch (_) {} throw e; }
}

async function engine(pair) {
  const have = engines.get(pair);
  if (have) { have.used = Date.now(); return have.tr; }
  if (loading.has(pair)) return loading.get(pair);
  const p = (async () => {
    const files = manifest.pairs[pair].files;
    const list = ['model', 'vocab', 'srcvocab', 'trgvocab', 'lex'].filter(k => files[k]);
    const total = list.reduce((n, k) => n + (files[k].size || 0), 0);
    let done = 0, last = 0;
    const onBytes = n => {
      done += n;
      const now = Date.now();
      if (now - last > 250 || done >= total) { last = now; post({ t: 'progress', pair, done: Math.min(done, total), total }); }
    };
    const bytes = {};
    for (const k of list) bytes[k] = await fetchFile(files[k], onBytes);
    const src = bytes.vocab || bytes.srcvocab, trg = bytes.vocab || bytes.trgvocab;
    let tr;
    try { tr = new fx.Translator(bytes.model, src, trg, bytes.lex || null); }
    catch (_) { tr = new fx.Translator(bytes.model, src, trg, null); }   // a shortlist is only a speed-up
    // Keep memory in check on phones: drop the least recently used model.
    while (engines.size >= MAX_ENGINES) {
      let old = null; for (const [k, v] of engines) if (!old || v.used < old[1].used) old = [k, v];
      try { old[1].tr.free(); } catch (_) {}
      engines.delete(old[0]);
    }
    engines.set(pair, { tr, used: Date.now() });
    return tr;
  })();
  loading.set(pair, p);
  try { return await p; } finally { loading.delete(pair); }
}

async function run(job) {
  try {
    await init();
    const legs = route(job.from, job.to);
    if (!legs) { post({ t: 'result', id: job.id, error: 'unsupported' }); return; }
    const trs = [];
    for (const leg of legs) trs.push(await engine(leg));
    if (job.prepare) { post({ t: 'result', id: job.id, ok: true }); return; }
    let text = job.text;
    for (const tr of trs) text = tr.translate_long(text);
    post({ t: 'result', id: job.id, text });
  } catch (e) {
    post({ t: 'result', id: job.id, error: String(e && e.message || e) });
  }
}

async function drain() {
  if (busy) return; busy = true;
  try { while (jobs.length) await run(jobs.shift()); } finally { busy = false; }
}

self.onmessage = e => {
  const m = e.data || {};
  if (m.t === 'config') { base = String(m.base || '').replace(/\/+$/, ''); return; }
  if (m.t === 'translate' || m.t === 'prepare') { jobs.push({ id: m.id, from: m.from, to: m.to, text: m.text, prepare: m.t === 'prepare' }); drain(); }
  if (m.t === 'langs') { init().then(() => post({ t: 'langs', pairs: Object.keys(manifest.pairs) }), err => post({ t: 'langs', error: String(err) })); }
};
