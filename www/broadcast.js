/* Telegrf Broadcast mode (v107).
 *
 * Turns a camera (Showtime) or a video call into a TV-style show: name bars, banners (Breaking News, Special
 * Report...), a news ticker, closed captions, a show name and logo, a LIVE badge and clock, layouts for interviews,
 * a teleprompter only the host sees, and recording with the graphics in the video.
 *
 * Everything is drawn onto one canvas. Its video is what Showtime viewers receive (so they see the graphics live)
 * and what gets recorded. All graphics are original designs: no real network's look or logo.
 *
 * window.TelegrfBroadcast:
 *   init(bridge)                 bridge: T, name(), isBiz(), note(), save(blob, name), captions(on, onLine) -> stop,
 *                                callRecord(on) (calls: ask everyone first), callRecState() -> 'off'|'asking'|'on'
 *   start({ where, shape, sources, onClose }) -> session { canvas, track, stop(), panel(), ... }
 *     where: 'active' | 'call'; shape: 'v' (9:16) | 'h' (16:9); sources(): [{ id, stream, name, me }]
 */
(function () {
  'use strict';
  let B = null, cur = null;
  const T = (s, ...a) => B ? B.T(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[i]);
  const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (_) { return d; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };

  // ---------- the look ----------
  const THEMES = {
    red: { a: '#d7263d', a2: '#8f1022', ink: '#fff' },
    blue: { a: '#1f6feb', a2: '#0b3b8c', ink: '#fff' },
    gold: { a: '#f2b705', a2: '#a87c00', ink: '#16130a' },
    green: { a: '#12a150', a2: '#0a5e2f', ink: '#fff' },
    purple: { a: '#7c3aed', a2: '#4a1d96', ink: '#fff' },
    slate: { a: '#e5e7eb', a2: '#9ca3af', ink: '#111827' }
  };
  const BANNERS = [['breaking', 'Breaking News'], ['special', 'Special Report'], ['live', 'Live'], ['developing', 'Developing Story'], ['update', 'Update'], ['weather', 'Weather Alert']];
  const DARK = 'rgba(12,15,22,.92)';

  // settings people keep between shows (the show's name, logo, theme, ticker lines, script...)
  function loadS() {
    let s = {}; try { s = JSON.parse(lsGet('cher-bc', '{}')) || {}; } catch (_) {}
    return Object.assign({ show: '', logo: '', theme: 'red', names: true, captions: false, live: true, clock: true, ticker: false, tickerText: '', tickerSpeed: 2, titles: {}, script: '', promptSize: 34, promptSpeed: 2, watermark: true }, s);
  }
  function fixS(s) { if (!THEMES[s.theme]) s.theme = 'red'; return s; }
  function saveS(s) {
    const keep = Object.assign({}, s); delete keep.banner; delete keep.capLines;
    try { localStorage.setItem('cher-bc', JSON.stringify(keep)); } catch (_) { delete keep.logo; lsSet('cher-bc', JSON.stringify(keep)); }
  }

  // ---------- drawing ----------
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function fitText(g, s, max) {
    if (g.measureText(s).width <= max) return s;
    let lo = 0, hi = s.length; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (g.measureText(s.slice(0, m) + '…').width <= max) lo = m; else hi = m - 1; }
    return s.slice(0, lo) + '…';
  }
  function wrap(g, s, max, lines) {
    const words = String(s).split(/\s+/), out = []; let line = '';
    for (const w of words) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
    if (line) out.push(line);
    return out.slice(-lines);
  }
  const ease = t => t >= 1 ? 1 : 1 - Math.pow(1 - Math.max(0, t), 3);
  function cover(g, v, x, y, w, h, topBias) {
    const vw = v.videoWidth, vh = v.videoHeight; if (!vw || !vh) return false;
    const s = Math.max(w / vw, h / vh), dw = vw * s, dh = vh * s;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    g.drawImage(v, x + (w - dw) / 2, y + (h - dh) * (topBias ? 0.3 : 0.5), dw, dh);
    g.restore(); return true;
  }

  function Session(opts) {
    const S = fixS(loadS());
    S.banner = null; S.capLines = []; S.layout = 'auto';
    if (B.isBiz && !B.isBiz()) S.watermark = true;
    const where = opts.where;
    let shape = opts.shape === 'h' ? 'h' : 'v', W = 0, H = 0, u = 1;
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { alpha: false });
    const vids = new Map();       // stream -> <video>
    const shown = new Map();      // source id -> time its name bar appeared
    let logoImg = null, tickX = 0, lastT = performance.now(), loop = 0, track = null, stream = null, rec = null, capStop = null;
    let bannerAt = 0, prompt = null;
    function setShape(sh) { shape = sh; W = sh === 'h' ? 1280 : 720; H = sh === 'h' ? 720 : 1280; cv.width = W; cv.height = H; u = Math.min(W, H) / 720; }
    setShape(shape);
    function loadLogo() { logoImg = null; if (!S.logo) return; const i = new Image(); i.onload = () => { logoImg = i; }; i.src = S.logo; }
    loadLogo();
    function vidFor(s) {
      let v = vids.get(s);
      if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.autoplay = true; v.srcObject = s; v.play().catch(() => {}); vids.set(s, v); }
      return v;
    }
    function people() {
      const list = (opts.sources() || []).filter(p => p && p.stream);
      for (const v of vids.keys()) if (!list.some(p => p.stream === v)) { const el = vids.get(v); el.srcObject = null; vids.delete(v); }
      return list;
    }
    function tiles(list) {
      const n = list.length; if (!n) return [];
      let lay = S.layout; if (lay === 'auto') lay = n === 1 ? 'solo' : 'side';
      if (lay === 'solo' || n === 1) return [[list[0], 0, 0, W, H]];
      if (lay === 'pip') {
        const main = [list[0], 0, 0, W, H], bw = Math.round(W * (shape === 'h' ? 0.28 : 0.4)), bh = Math.round(bw * (shape === 'h' ? 9 / 16 : 4 / 3));
        return [main, [list[1], W - bw - 24 * u, 90 * u, bw, bh, true]];
      }
      if (lay === 'side' && n <= 3) {
        if (shape === 'h') { const w = W / n; return list.map((p, i) => [p, i * w, 0, w, H]); }
        const h = H / n; return list.map((p, i) => [p, 0, i * h, W, h]);
      }
      const cols = shape === 'h' ? Math.ceil(Math.sqrt(n)) : (n <= 2 ? 1 : 2), rows = Math.ceil(n / cols), w = W / cols, h = H / rows;
      return list.map((p, i) => [p, (i % cols) * w, Math.floor(i / cols) * h, w, h]);
    }

    function draw() {
      const now = performance.now(), dt = Math.min(100, now - lastT); lastT = now;
      const th = THEMES[S.theme] || THEMES.red;
      g.fillStyle = '#0b0e13'; g.fillRect(0, 0, W, H);
      const list = people(), ts = tiles(list);
      // people
      for (const [p, x, y, w, h, inset] of ts) {
        if (inset) { g.fillStyle = '#000'; rr(g, x - 3 * u, y - 3 * u, w + 6 * u, h + 6 * u, 10 * u); g.fill(); }
        const vt = p.stream.getVideoTracks().find(t => t.readyState === 'live' && t.enabled);
        let ok = false; if (vt) ok = cover(g, vidFor(p.stream), x, y, w, h, h > w);
        if (!ok) {
          g.fillStyle = '#1a2030'; g.fillRect(x, y, w, h);
          g.fillStyle = '#c5cad3'; g.font = `700 ${Math.round(Math.min(w, h) * 0.18)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillText((p.name || '?').trim().charAt(0).toUpperCase(), x + w / 2, y + h / 2); g.textAlign = 'left';
        }
        if (inset) { g.strokeStyle = th.a; g.lineWidth = 3 * u; g.strokeRect(x, y, w, h); }
        if (ts.length > 1 && !inset) { g.fillStyle = '#0b0e13'; g.fillRect(x + w - 2 * u, y, 4 * u, h); g.fillRect(x, y + h - 2 * u, w, 4 * u); }
      }
      // the stack along the bottom: ticker, banner, captions
      let bottom = H;
      const tickH = 54 * u;
      if (S.ticker && S.tickerText.trim()) { drawTicker(th, bottom - tickH, tickH, dt); bottom -= tickH; }
      if (S.banner) { const bh = drawBanner(th, bottom, now); bottom -= bh; }
      // name bars, inside each person's picture, above the bottom stack
      if (S.names) for (const [p, x, y, w, h, inset] of ts) {
        if (!shown.has(p.id)) shown.set(p.id, now);
        const t = ease((now - shown.get(p.id)) / 500);
        const tileBottom = Math.min(y + h, bottom) - (inset ? 10 * u : 22 * u);
        drawName(th, p, x + (inset ? 10 * u : 24 * u), tileBottom, (inset ? w - 20 * u : Math.min(w - 48 * u, 620 * u)), inset ? 0.7 : (ts.length > 2 ? 0.8 : 1), t);
      }
      if (S.captions && S.capLines.length) drawCaptions(bottom - (S.names && ts.some(t2 => t2[2] + t2[4] >= bottom - 1) ? 120 * u : 16 * u));
      // the top corners: show name / logo, LIVE and the time
      drawTop(th, now);
      if (S.watermark) {
        g.font = `600 ${Math.round(15 * u)}px system-ui, sans-serif`; g.textBaseline = 'alphabetic';
        const s = 'Made with Telegrf', w2 = g.measureText(s).width;
        g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, W - w2 - 30 * u, bottom - 34 * u, w2 + 18 * u, 24 * u, 6 * u); g.fill();
        g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText(s, W - w2 - 21 * u, bottom - 17 * u);
      }
      if (rec) { g.fillStyle = '#e5484d'; g.beginPath(); g.arc(W - 14 * u, H - 14 * u, 0.1, 0, 7); g.fill(); }
    }
    function drawTop(th, now) {
      const pad = 22 * u; let x = pad;
      g.textBaseline = 'middle';
      if (logoImg || S.show.trim()) {
        const h = 54 * u; let w = 0;
        g.font = `800 ${Math.round(24 * u)}px system-ui, sans-serif`;
        const name = fitText(g, S.show.trim().toUpperCase(), W * 0.45), tw = name ? g.measureText(name).width : 0;
        const lw = logoImg ? h - 12 * u : 0;
        w = (lw ? lw + 12 * u : 0) + (tw ? tw + 24 * u : 0) + (lw && !tw ? 12 * u : 0);
        g.fillStyle = DARK; rr(g, x, pad, w, h, 10 * u); g.fill();
        g.fillStyle = th.a; g.fillRect(x, pad + h - 5 * u, w, 5 * u);
        let cx = x + 10 * u;
        if (logoImg) { const s = Math.min(lw / logoImg.naturalWidth, lw / logoImg.naturalHeight), iw = logoImg.naturalWidth * s, ih = logoImg.naturalHeight * s; g.drawImage(logoImg, cx + (lw - iw) / 2, pad + 6 * u + (lw - ih) / 2 - 2 * u, iw, ih); cx += lw + 12 * u; }
        if (tw) { g.fillStyle = '#fff'; g.fillText(name, cx + (lw ? 0 : 2 * u), pad + h / 2 - 2 * u); }
      }
      let rx = W - pad;
      if (S.clock) {
        const d = new Date(), s = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        g.font = `700 ${Math.round(22 * u)}px system-ui, sans-serif`; const w = g.measureText(s).width + 24 * u, h = 44 * u;
        g.fillStyle = DARK; rr(g, rx - w, pad + 5 * u, w, h, 8 * u); g.fill(); g.fillStyle = '#fff'; g.fillText(s, rx - w + 12 * u, pad + 5 * u + h / 2); rx -= w + 10 * u;
      }
      if (S.live) {
        g.font = `800 ${Math.round(22 * u)}px system-ui, sans-serif`; const s = T('LIVE'), w = g.measureText(s).width + 50 * u, h = 44 * u;
        g.fillStyle = '#e5484d'; rr(g, rx - w, pad + 5 * u, w, h, 8 * u); g.fill();
        const on = Math.floor(now / 600) % 2 === 0; g.fillStyle = on ? '#fff' : 'rgba(255,255,255,.45)'; g.beginPath(); g.arc(rx - w + 18 * u, pad + 5 * u + h / 2, 6 * u, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.fillText(s, rx - w + 32 * u, pad + 5 * u + h / 2);
      }
      g.textBaseline = 'alphabetic';
    }
    function drawName(th, p, x, base, maxW, k, t) {
      const nm = (p.name || '').trim() || T('Guest'), title = (S.titles[p.id] || S.titles[p.me ? 'me' : p.id] || '').trim();
      const nh = 50 * u * k, tH = title ? 34 * u * k : 0, y = base - nh - tH;
      g.save(); g.globalAlpha = t; g.translate(-(1 - t) * 60 * u, 0);
      g.font = `800 ${Math.round(28 * u * k)}px system-ui, sans-serif`;
      const n2 = fitText(g, nm, maxW - 34 * u * k), nw = Math.min(maxW, g.measureText(n2).width + 34 * u * k);
      g.font = `600 ${Math.round(19 * u * k)}px system-ui, sans-serif`;
      const t2 = title ? fitText(g, title.toUpperCase(), maxW - 28 * u * k) : '', tw = title ? Math.min(maxW, Math.max(nw, g.measureText(t2).width + 28 * u * k)) : 0;
      g.fillStyle = th.a; g.fillRect(x, y, nw, nh); g.fillStyle = th.a2; g.fillRect(x, y, 7 * u * k, nh);
      g.fillStyle = th.ink; g.textBaseline = 'middle'; g.font = `800 ${Math.round(28 * u * k)}px system-ui, sans-serif`; g.fillText(n2, x + 20 * u * k, y + nh / 2 + 1);
      if (title) { g.fillStyle = DARK; g.fillRect(x, y + nh, tw, tH); g.fillStyle = '#fff'; g.font = `600 ${Math.round(19 * u * k)}px system-ui, sans-serif`; g.fillText(t2, x + 20 * u * k, y + nh + tH / 2 + 1); }
      g.restore(); g.textBaseline = 'alphabetic';
    }
    function drawBanner(th, bottom, now) {
      const b = S.banner, t = ease((now - bannerAt) / 450);
      const labelH = 46 * u, lineH = b.text ? 52 * u : 0, h = labelH + lineH;
      const y = bottom - h * t;
      g.save(); g.beginPath(); g.rect(0, bottom - h, W, h); g.clip();
      g.font = `900 ${Math.round(26 * u)}px system-ui, sans-serif`; g.textBaseline = 'middle';
      const lbl = b.label.toUpperCase(), lw = g.measureText(lbl).width + 44 * u;
      g.fillStyle = b.kind === 'breaking' || b.kind === 'weather' ? '#e5484d' : th.a; g.fillRect(0, y, lw, labelH);
      const flash = b.kind === 'breaking' && Math.floor(now / 700) % 2 === 0;
      g.fillStyle = flash ? 'rgba(255,255,255,.18)' : 'rgba(0,0,0,0)'; g.fillRect(0, y, lw, labelH);
      g.fillStyle = (b.kind === 'breaking' || b.kind === 'weather') ? '#fff' : th.ink; g.fillText(lbl, 22 * u, y + labelH / 2 + 1);
      if (b.text) {
        g.fillStyle = 'rgba(255,255,255,.96)'; g.fillRect(0, y + labelH, W, lineH);
        g.fillStyle = '#0f1420'; g.font = `800 ${Math.round(28 * u)}px system-ui, sans-serif`;
        g.fillText(fitText(g, b.text, W - 44 * u), 22 * u, y + labelH + lineH / 2 + 1);
      }
      g.restore(); g.textBaseline = 'alphabetic';
      return h * t;
    }
    function drawTicker(th, y, h, dt) {
      g.fillStyle = DARK; g.fillRect(0, y, W, h);
      g.font = `800 ${Math.round(22 * u)}px system-ui, sans-serif`; g.textBaseline = 'middle';
      const label = (S.show.trim() || T('Latest')).toUpperCase(), lw = Math.min(W * 0.35, g.measureText(label).width + 36 * u);
      const items = S.tickerText.split('\n').map(s => s.trim()).filter(Boolean), text = items.join('     •     ') + '     •     ';
      g.font = `600 ${Math.round(24 * u)}px system-ui, sans-serif`;
      const tw = Math.max(1, g.measureText(text).width);
      tickX -= dt * 0.06 * u * (0.5 + S.tickerSpeed * 0.6); if (tickX < -tw) tickX += tw;
      g.save(); g.beginPath(); g.rect(lw, y, W - lw, h); g.clip(); g.fillStyle = '#fff';
      for (let x = lw + 16 * u + tickX; x < W; x += tw) g.fillText(text, x, y + h / 2 + 1);
      g.restore();
      g.fillStyle = th.a; g.fillRect(0, y, lw, h); g.fillStyle = th.ink; g.font = `800 ${Math.round(22 * u)}px system-ui, sans-serif`;
      g.fillText(fitText(g, label, lw - 30 * u), 16 * u, y + h / 2 + 1);
      g.textBaseline = 'alphabetic';
    }
    function drawCaptions(base) {
      const now = Date.now(); S.capLines = S.capLines.filter(c => now - c.t < 7000); if (!S.capLines.length) return;
      g.font = `600 ${Math.round(30 * u)}px system-ui, sans-serif`; g.textBaseline = 'middle';
      const maxW = W - 80 * u, all = S.capLines.map(c => c.who ? c.who + ': ' + c.text : c.text).join(' ');
      const lines = wrap(g, all, maxW, 2), lh = 42 * u, h = lines.length * lh + 16 * u;
      const w = Math.max(...lines.map(l => g.measureText(l).width)) + 32 * u;
      g.fillStyle = 'rgba(0,0,0,.78)'; g.fillRect((W - w) / 2, base - h, w, h);
      g.fillStyle = '#fff'; g.textAlign = 'center';
      lines.forEach((l, i) => g.fillText(l, W / 2, base - h + 8 * u + lh * i + lh / 2));
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    }

    // ---------- run ----------
    loop = setInterval(draw, 33); draw();
    try { stream = cv.captureStream(30); track = stream.getVideoTracks()[0]; } catch (_) {}

    const ses = {
      where, canvas: cv, track, S,
      get shape() { return shape; },
      setShape(sh) { setShape(sh); draw(); },
      setBanner(kind, label, text) { if (!kind) { S.banner = null; } else { S.banner = { kind, label, text: (text || '').trim() }; bannerAt = performance.now(); } },
      set(k, v) { S[k] = v; if (k === 'logo') loadLogo(); if (k === 'names') shown.clear(); if (k === 'captions') captionsOn(v); saveS(S); },
      caption(text, who) { if (!text) return; S.capLines.push({ text: String(text).trim(), who: who || '', t: Date.now() }); while (S.capLines.length > 3) S.capLines.shift(); },
      people, recording: () => !!rec || (where === 'call' && B.callRecState && B.callRecState() !== 'off'),
      stop() {
        clearInterval(loop); captionsOn(false); recStop(); promptClose();
        for (const v of vids.values()) v.srcObject = null; vids.clear();
        try { track && track.stop(); } catch (_) {}
        panelClose(); if (panel) { panel.remove(); panel = null; }
        for (const [ev, fn] of handlers) document.removeEventListener(ev, fn);
      }
    };
    function captionsOn(on) {
      if (capStop) { try { capStop(); } catch (_) {} capStop = null; }
      if (on && B.captions) capStop = B.captions(true, (text, who) => ses.caption(text, who), where);
    }
    if (S.captions) captionsOn(true);

    // ---------- recording ----------
    function recStart(audioTracks) {
      if (rec) return;
      const ms = new MediaStream([...(track ? [track.clone()] : []), ...(audioTracks || []).map(t => t.clone())]);
      const types = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
      const type = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (_) { return false; } }) || '';
      let mr; try { mr = new MediaRecorder(ms, type ? { mimeType: type, videoBitsPerSecond: 3500000 } : undefined); } catch (_) { B.note(T("This device can't record video."), 'warn'); return; }
      const chunks = [], at = Date.now();
      mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      mr.onstop = () => {
        ms.getTracks().forEach(t => t.stop());
        const mt = (mr.mimeType || type || 'video/webm').split(';')[0], blob = new Blob(chunks, { type: mt }); if (!blob.size) return;
        const d = new Date(at), pad = n => String(n).padStart(2, '0');
        const base = (S.show.trim() || 'Telegrf broadcast').replace(/[\\/:*?"<>|]+/g, ' ').slice(0, 40);
        B.save(blob, base + ' ' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + '-' + pad(d.getMinutes()) + (/mp4/.test(mt) ? '.mp4' : '.webm'));
      };
      mr.start(1000); rec = { mr, at };
      renderPanel();
    }
    function recStop() { const r = rec; rec = null; if (r) { try { r.mr.stop(); } catch (_) {} } renderPanel(); }
    ses.recStart = recStart; ses.recStop = recStop; ses.recAt = () => rec ? rec.at : 0;

    // ---------- the controls ----------
    let panel = null, tab = 'graphics', recTimer = 0;
    const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    function panelOpen() {
      if (!panel) buildPanel();
      panel.hidden = false; renderPanel();
      clearInterval(recTimer); recTimer = setInterval(renderRec, 1000);
    }
    function panelClose() { if (panel) panel.hidden = true; clearInterval(recTimer); }
    function buildPanel() {
      panel = document.createElement('div'); panel.className = 'bcpanel'; panel.hidden = true;
      panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', T('Broadcast controls'));
      panel.innerHTML = `
        <div class="bchead"><b>${esc(T('Broadcast controls'))}</b><button type="button" class="bcrec" id="bcrec"></button><button type="button" class="bcdone" id="bcdone">${esc(T('Done'))}</button></div>
        <div class="bctabs" role="tablist">
          ${[['graphics', T('Graphics')], ['names', T('Names')], ['ticker', T('Ticker')], ['prompter', T('Prompter')], ['look', T('Look')]].map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${esc(l)}</button>`).join('')}
        </div>
        <div class="bcbody" id="bcbody"></div>`;
      document.body.append(panel);
      panel.querySelector('#bcdone').addEventListener('click', panelClose);
      panel.querySelector('#bcrec').addEventListener('click', recPressed);
      panel.querySelector('.bctabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tab = b.dataset.tab; renderPanel(); } });
    }
    function recPressed() {
      if (where === 'call') { B.callRecord(!(B.callRecState && B.callRecState() !== 'off')); setTimeout(renderPanel, 300); return; }
      if (rec) recStop(); else recStart(opts.audio ? opts.audio() : []);
    }
    function renderRec() {
      if (!panel || panel.hidden) return;
      const b = panel.querySelector('#bcrec'), cs = where === 'call' && B.callRecState ? B.callRecState() : (rec ? 'on' : 'off');
      const at = where === 'call' ? (B.callRecAt ? B.callRecAt() : 0) : (rec ? rec.at : 0);
      if (cs === 'on') { const s = Math.floor((Date.now() - at) / 1000); b.textContent = T('Stop') + ' · ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); b.classList.add('on'); }
      else if (cs === 'asking') { b.textContent = T('Asking…'); b.classList.add('on'); }
      else { b.textContent = '● ' + T('Record'); b.classList.remove('on'); }
    }
    const tog = (k, label) => `<label class="bctog"><input type="checkbox" data-set="${k}"${S[k] ? ' checked' : ''}><span>${esc(label)}</span></label>`;
    function renderPanel() {
      if (!panel || panel.hidden) return;
      renderRec();
      panel.querySelectorAll('.bctabs [data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false'));
      const body = panel.querySelector('#bcbody'); let h = '';
      if (tab === 'graphics') {
        h += `<p class="bchint">${esc(T('Everything you change shows on screen right away. There is no save button.'))}</p><p class="bclbl">${esc(T('Banner'))}</p><div class="bcgrid">` + BANNERS.map(([k, l]) => `<button type="button" class="bcbtn${S.banner && S.banner.kind === k ? ' on' : ''}" data-banner="${k}">${esc(T(l))}</button>`).join('') +
          `<button type="button" class="bcbtn${S.banner && S.banner.kind === 'custom' ? ' on' : ''}" data-banner="custom">${esc(T('Custom…'))}</button></div>
          <input type="text" class="bcin" id="bchead" maxlength="90" placeholder="${esc(T('Headline under the banner (optional)'))}" value="${esc(S.banner ? S.banner.text : lsGet('cher-bc-head', ''))}">
          <input type="text" class="bcin" id="bccustom" maxlength="30" placeholder="${esc(T('Your own banner words'))}" value="${esc(lsGet('cher-bc-custom', ''))}"${S.banner && S.banner.kind === 'custom' ? '' : ' hidden'}>
          <button type="button" class="bcclear" id="bcclear"${S.banner ? '' : ' disabled'}>${esc(T('Take banner off'))}</button>
          <p class="bclbl">${esc(T('On screen'))}</p>
          ${tog('names', T('Name bars'))}${tog('captions', T('Closed captions'))}${tog('live', T('LIVE badge'))}${tog('clock', T('Clock'))}
          ${B.isBiz && B.isBiz() ? tog('watermark', T('“Made with Telegrf” mark')) : ''}`;
      } else if (tab === 'names') {
        const ps = people();
        h += `<p class="bchint">${esc(T('Each person\'s name comes from their Telegrf profile. Add a title like Reporter, Host or Guest.'))}</p>` +
          ps.map(p => `<div class="bcperson"><b>${esc(p.name || T('Guest'))}${p.me ? ' (' + esc(T('you')) + ')' : ''}</b><input type="text" class="bcin" maxlength="40" data-title="${p.me ? 'me' : esc(p.id)}" placeholder="${esc(T('Title, for example: Reporter'))}" value="${esc(S.titles[p.me ? 'me' : p.id] || '')}"></div>`).join('') + tog('names', T('Show name bars'));
      } else if (tab === 'ticker') {
        h += tog('ticker', T('Show the ticker')) + `<p class="bclbl">${esc(T('Headlines, one per line'))}</p><textarea class="bcin bcta" id="bctick" rows="5" maxlength="1500" placeholder="${esc(T('City council votes tonight\nSchool closings update\nWeekend forecast: sunny'))}">${esc(S.tickerText)}</textarea>
          <p class="bclbl">${esc(T('Speed'))}</p><input type="range" min="0" max="4" step="1" value="${S.tickerSpeed}" data-num="tickerSpeed">`;
      } else if (tab === 'prompter') {
        h += `<p class="bchint">${esc(T('Only you see the teleprompter. It scrolls over your screen while you read; your viewers and the recording never show it.'))}</p>
          <textarea class="bcin bcta" id="bcscript" rows="7" maxlength="20000" placeholder="${esc(T('Paste or type your script here'))}">${esc(S.script)}</textarea>
          <p class="bclbl">${esc(T('Text size'))}</p><input type="range" min="22" max="60" step="2" value="${S.promptSize}" data-num="promptSize">
          <p class="bclbl">${esc(T('Scroll speed'))}</p><input type="range" min="0" max="6" step="1" value="${S.promptSpeed}" data-num="promptSpeed">
          <button type="button" class="bcgo" id="bcprompt">${esc(prompt ? T('Hide teleprompter') : T('Start teleprompter'))}</button>`;
      } else {
        const n = people().length;
        h += `<p class="bclbl">${esc(T('Show name'))}</p><input type="text" class="bcin" id="bcshow" maxlength="40" placeholder="${esc(T('For example: The Morning Report'))}" value="${esc(S.show)}">
          <p class="bclbl">${esc(T('Logo'))}</p><div class="bcrow"><label class="bcbtn">${esc(S.logo ? T('Change logo') : T('Add a logo'))}<input type="file" id="bclogo" accept="image/*" hidden></label>${S.logo ? `<button type="button" class="bcbtn" id="bclogox">${esc(T('Remove'))}</button>` : ''}</div>
          <p class="bclbl">${esc(T('Colors'))}</p><div class="bcrow">${Object.keys(THEMES).map(k => `<button type="button" class="bcsw${S.theme === k ? ' on' : ''}" data-theme="${k}" style="--sw:${THEMES[k].a}" aria-label="${esc(k)}"></button>`).join('')}</div>
          ${n > 1 ? `<p class="bclbl">${esc(T('Layout'))}</p><div class="bcgrid">${[['auto', T('Everyone')], ['solo', T('Just one')], ['pip', T('Guest in a box')], ['grid', T('Grid')]].map(([k, l]) => `<button type="button" class="bcbtn${S.layout === k ? ' on' : ''}" data-layout="${k}">${esc(l)}</button>`).join('')}</div>` : ''}
          <p class="bclbl">${esc(T('Shape'))}</p><div class="bcgrid"><button type="button" class="bcbtn${shape === 'v' ? ' on' : ''}" data-shape="v">${esc(T('Tall (for phones)'))}</button><button type="button" class="bcbtn${shape === 'h' ? ' on' : ''}" data-shape="h">${esc(T('Wide (for computers and TV)'))}</button></div>`;
      }
      body.innerHTML = h;
    }
    // a small "On screen now" line under what you typed, so it's clear it took
    function showSaved(inp, now) {
      let m = inp.nextElementSibling; if (!m || !m.classList || !m.classList.contains('bcsaved')) { m = document.createElement('p'); m.className = 'bcsaved'; inp.after(m); }
      const empty = !inp.value.trim();
      m.textContent = inp.id === 'bchead' && !S.banner ? T('Pick a banner above to put this headline on screen.') : empty ? '' : (inp.id === 'bcscript' ? T('Saved') : '✓ ' + T('On screen now'));
      m.classList.toggle('warn', inp.id === 'bchead' && !S.banner);
    }
    function headHint() { const h = panel && panel.querySelector('#bchead'); if (h && h.value.trim()) showSaved(h); }
    const handlers = [];
    const on = (ev, fn) => { document.addEventListener(ev, fn); handlers.push([ev, fn]); };
    function bindPanel() {
      on('click', e => {
        if (!panel || panel.hidden || !panel.contains(e.target)) return;
        const t = e.target.closest('[data-banner],[data-theme],[data-layout],[data-shape],#bcclear,#bcprompt,#bclogox');
        if (!t || !panel.contains(t) || t.matches('input, textarea')) return;
        if (t.dataset.banner) {
          const k = t.dataset.banner, head = (panel.querySelector('#bchead') || {}).value || '';
          if (k === 'custom') { const c = panel.querySelector('#bccustom'); const v = (c.value || '').trim(); if (!v) { c.hidden = false; c.focus(); return; } ses.setBanner('custom', v, head); }
          else ses.setBanner(k, T(BANNERS.find(b => b[0] === k)[1]), head);
        } else if (t.id === 'bcclear') ses.setBanner(null);
        else if (t.dataset.theme) { if (THEMES[t.dataset.theme]) ses.set('theme', t.dataset.theme); }
        else if (t.dataset.layout) S.layout = t.dataset.layout;
        else if (t.dataset.shape) { if (opts.onShape) opts.onShape(t.dataset.shape); else ses.setShape(t.dataset.shape); }
        else if (t.id === 'bcprompt') { if (prompt) promptClose(); else { promptOpen(); panelClose(); } }
        else if (t.id === 'bclogox') ses.set('logo', '');
        renderPanel(); headHint();
      });
      on('input', e => {
        if (!panel || panel.hidden || !panel.contains(e.target)) return;
        const t = e.target;
        if (t.dataset.set) { ses.set(t.dataset.set, t.checked); return; }
        if (t.dataset.num) { ses.set(t.dataset.num, +t.value); return; }
        if (t.matches('.bcin')) showSaved(t);
        if (t.dataset.title != null) { S.titles[t.dataset.title] = t.value; saveS(S); return; }
        if (t.id === 'bctick') { ses.set('tickerText', t.value); if (t.value.trim() && !S.ticker) { ses.set('ticker', true); const c = panel.querySelector('[data-set=ticker]'); if (c) c.checked = true; } }
        else if (t.id === 'bcscript') { ses.set('script', t.value); if (prompt) promptText(); }
        else if (t.id === 'bcshow') ses.set('show', t.value);
        else if (t.id === 'bchead') { lsSet('cher-bc-head', t.value); if (S.banner) S.banner.text = t.value.trim(); }
        else if (t.id === 'bccustom') { lsSet('cher-bc-custom', t.value); const v = t.value.trim(); if (v) { if (S.banner && S.banner.kind === 'custom') S.banner.label = v; else { ses.setBanner('custom', v, (panel.querySelector('#bchead') || {}).value || ''); panel.querySelectorAll('[data-banner]').forEach(b => b.classList.toggle('on', b.dataset.banner === 'custom')); const cl = panel.querySelector('#bcclear'); if (cl) cl.disabled = false; } } }
        if (t.id === 'bchead') headHint();
      });
      on('keydown', e => {
        if (!panel || panel.hidden || !panel.contains(e.target)) return;
        if (e.key === 'Enter' && e.target.matches('input.bcin')) { e.preventDefault(); e.target.blur(); showSaved(e.target, true); }
      });
      on('change', async e => {
        if (!panel || !panel.contains(e.target) || e.target.id !== 'bclogo') return;
        const f = e.target.files && e.target.files[0]; if (!f) return;
        try { ses.set('logo', await shrink(f, 256)); } catch (_) { B.note(T("Couldn't use that picture. Try a different photo."), 'warn'); }
        renderPanel();
      });
    }
    bindPanel();
    ses.panel = panelOpen; ses.panelClose = panelClose;

    // ---------- teleprompter (only on this screen) ----------
    function promptOpen() {
      if (prompt) return;
      const el = document.createElement('div'); el.className = 'bcprompt';
      el.innerHTML = `<div class="bcptext" id="bcptext"></div><div class="bcpbar"><button type="button" id="bcpplay"></button><button type="button" id="bcpslow" aria-label="${esc(T('Slower'))}">−</button><button type="button" id="bcpfast" aria-label="${esc(T('Faster'))}">+</button><button type="button" id="bcptop">${esc(T('Back to top'))}</button><button type="button" id="bcpclose">${esc(T('Close'))}</button></div>`;
      document.body.append(el);
      prompt = { el, y: 0, run: true, last: performance.now() };
      promptText();
      el.querySelector('#bcpplay').addEventListener('click', () => { prompt.run = !prompt.run; promptBar(); });
      el.querySelector('#bcptext').addEventListener('click', () => { prompt.run = !prompt.run; promptBar(); });
      el.querySelector('#bcpslow').addEventListener('click', () => { ses.set('promptSpeed', Math.max(0, S.promptSpeed - 1)); });
      el.querySelector('#bcpfast').addEventListener('click', () => { ses.set('promptSpeed', Math.min(6, S.promptSpeed + 1)); });
      el.querySelector('#bcptop').addEventListener('click', () => { prompt.y = 0; prompt.el.querySelector('#bcptext').scrollTop = 0; });
      el.querySelector('#bcpclose').addEventListener('click', promptClose);
      const step = () => {
        if (!prompt) return;
        const now = performance.now(), dt = now - prompt.last; prompt.last = now;
        const tx = prompt.el.querySelector('#bcptext');
        if (prompt.run && S.promptSpeed > 0) { prompt.y += dt * 0.012 * S.promptSpeed * (S.promptSize / 34); tx.scrollTop = prompt.y; if (tx.scrollTop + tx.clientHeight >= tx.scrollHeight - 1) prompt.y = tx.scrollTop; }
        prompt.raf = requestAnimationFrame(step);
      };
      prompt.raf = requestAnimationFrame(step);
      promptBar();
    }
    function promptText() {
      if (!prompt) return; const tx = prompt.el.querySelector('#bcptext');
      tx.style.fontSize = S.promptSize + 'px';
      tx.textContent = S.script.trim() || T('Add your script in Broadcast controls, Prompter.');
    }
    function promptBar() { if (prompt) prompt.el.querySelector('#bcpplay').textContent = prompt.run ? T('Pause') : T('Play'); }
    function promptClose() { if (!prompt) return; cancelAnimationFrame(prompt.raf); prompt.el.remove(); prompt = null; renderPanel(); }
    ses.promptOpen = promptOpen; ses.promptClose = promptClose; ses.prompting = () => !!prompt;
    return ses;
  }

  async function shrink(file, max) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    } finally { URL.revokeObjectURL(url); }
  }

  window.TelegrfBroadcast = {
    init(bridge) { B = bridge; },
    ok: () => !!HTMLCanvasElement.prototype.captureStream,
    start(opts) { if (cur) cur.stop(); cur = Session(opts); return cur; },
    stop() { if (cur) { cur.stop(); cur = null; } },
    current: () => cur
  };
})();
