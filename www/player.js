/* Telegrf media player (v117).
 *
 * Plays the music and video files people send each other, right inside Telegrf. Everything plays from the
 * device it is on: nothing is streamed from a server, so playing costs nothing.
 *
 * Built for music and video people who send work back and forth:
 *   - a waveform you can tap to jump around (audio), a timeline (video)
 *   - loop a section (set A and B)
 *   - speed 0.5x to 2x
 *   - time-stamped notes: "🎵 song.mp3 · 1:32 — vocals too loud" goes into the chat, and tapping it opens the
 *     file at 1:32 on the other person's device
 *   - compare two versions (Mix 1 / Mix 2): switch at the same moment
 *   - every song and video from this call in one list, played in order
 *   - lock-screen and headphone controls where the device supports them
 *
 * window.TelegrfPlayer:
 *   init(bridge)   bridge: T, note(msg, kind), canNote() -> bool, sendNote(text) -> bool, save(item)
 *   add(item)      item: { id, name, type, who, size, url? , load?: () => Promise<url> } -> item
 *   isMedia(name, type) -> 'audio' | 'video' | ''
 *   open(id | name, atSeconds?)
 *   list() -> items
 */
(function () {
  'use strict';
  let B = null;
  const T = (s, ...a) => B ? B.T(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[i]);
  const items = [];
  let cur = null;          // the open player
  const AUDIO = /\.(mp3|m4a|aac|wav|wave|aif|aiff|flac|ogg|oga|opus|weba|caf|alac)$/i;
  const VIDEO = /\.(mp4|m4v|mov|webm|mkv|ogv|3gp|avi)$/i;

  function isMedia(name, type) {
    type = type || '';
    if (/^audio\//.test(type) || AUDIO.test(name || '')) return 'audio';
    if (/^video\//.test(type) || VIDEO.test(name || '')) return 'video';
    return '';
  }
  // what a browser needs to hear in canPlayType when the file came without a type
  function guessType(name, kind) {
    const e = (String(name).match(/\.([a-z0-9]+)$/i) || [])[1] || '';
    const map = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', wave: 'audio/wav', aif: 'audio/aiff', aiff: 'audio/aiff',
      flac: 'audio/flac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg; codecs=opus', weba: 'audio/webm', caf: 'audio/x-caf',
      mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', ogv: 'video/ogg', '3gp': 'video/3gpp', avi: 'video/x-msvideo' };
    return map[e.toLowerCase()] || (kind === 'video' ? 'video/mp4' : 'audio/mpeg');
  }
  const fmt = s => {
    if (!isFinite(s) || s < 0) s = 0;
    const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = Math.floor(s % 60);
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
  };
  const parseT = t => { const p = String(t).split(':').map(Number); return p.reduce((a, v) => a * 60 + v, 0); };

  function add(it) {
    const kind = isMedia(it.name, it.type); if (!kind) return null;
    const old = it.id && items.find(x => x.id === it.id); if (old) { Object.assign(old, it); return old; }
    const item = Object.assign({ id: 'm' + Math.random().toString(36).slice(2, 9), kind, at: Date.now() }, it, { kind });
    items.push(item);
    if (cur) renderList();
    return item;
  }
  function find(key) { return items.find(x => x.id === key) || items.slice().reverse().find(x => x.name === key) || null; }
  async function urlOf(item) {
    if (item.url) return item.url;
    if (item.load) { item.url = await item.load(); return item.url; }
    throw new Error('no-source');
  }
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = (label, cls, fn, title) => { const b = el('button', cls, label); b.type = 'button'; if (title) { b.title = title; b.setAttribute('aria-label', title); } b.addEventListener('click', fn); return b; };

  // ---------- the player screen ----------
  function build() {
    const wrap = el('div', 'mplayer'); wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', T('Player'));
    wrap.innerHTML = '<div class="mpbox"><header class="mphead"><div class="mptitle"><b></b><span></span></div></header>' +
      '<div class="mpstage"><video playsinline></video><div class="mpart" aria-hidden="true"><svg viewBox="0 0 24 24" width="54" height="54" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></div></div>' +
      '<canvas class="mpwave" height="96"></canvas><div class="mptime"><span class="mpnow">0:00</span><span class="mploopinfo"></span><span class="mpdur">0:00</span></div>' +
      '<div class="mpmain"></div><div class="mptools"></div><div class="mpcompare"></div><div class="mpnote"></div>' +
      '<div class="mplisthead"></div><ol class="mplist"></ol><p class="mpsmall"></p></div>';
    document.body.append(wrap);
    return wrap;
  }

  async function open(key, at) {
    const item = typeof key === 'object' ? key : find(key);
    if (!item) { B && B.note(T("That file isn't on this device. Ask them to send it again."), 'warn'); return; }
    if (!cur) setup();
    await load(item, at == null ? 0 : at, at != null);
  }

  function setup() {
    const root = build(), v = root.querySelector('video');
    cur = { root, v, item: null, other: null, a: null, b: null, loop: false, peaks: null, raf: 0, auto: true, rate: 1 };
    v.preload = 'metadata';
    const head = root.querySelector('.mphead');
    const bar = el('div', 'mpheadbtns');
    bar.append(btn(T('Save'), 'ghost mpsave', () => { if (cur.item && B) B.save(cur.item); }),
      btn('✕ ' + T('Close'), 'mpclose', close));
    head.append(bar);

    // big controls
    const main = root.querySelector('.mpmain');
    cur.prev = btn('⏮', 'mpbtn', () => step(-1), T('Previous'));
    const back = btn('−10', 'mpbtn mpskip', () => seek(v.currentTime - 10), T('Back 10 seconds'));
    cur.play = btn('▶', 'mpplay', toggle, T('Play'));
    const fwd = btn('+10', 'mpbtn mpskip', () => seek(v.currentTime + 10), T('Forward 10 seconds'));
    cur.next = btn('⏭', 'mpbtn', () => step(1), T('Next'));
    main.append(cur.prev, back, cur.play, fwd, cur.next);

    // speed + loop
    const tools = root.querySelector('.mptools');
    const sp = el('select', 'mpspeed'); sp.setAttribute('aria-label', T('Speed'));
    for (const r of [0.5, 0.75, 1, 1.25, 1.5, 2]) { const o = el('option', null, r + '×'); o.value = r; if (r === 1) o.selected = true; sp.append(o); }
    sp.addEventListener('change', () => { cur.rate = +sp.value; v.playbackRate = cur.rate; });
    cur.setA = btn(T('Set A'), 'ghost mpab', () => { cur.a = v.currentTime; if (cur.b != null && cur.b <= cur.a) cur.b = null; loopUI(); });
    cur.setB = btn(T('Set B'), 'ghost mpab', () => { if (cur.a == null) cur.a = 0; if (v.currentTime > cur.a + 0.3) { cur.b = v.currentTime; cur.loop = true; } loopUI(); });
    cur.loopBtn = btn(T('Loop'), 'ghost mploop', () => { if (cur.a == null || cur.b == null) { B && B.note(T('Tap Set A where the part starts, then Set B where it ends.')); return; } cur.loop = !cur.loop; loopUI(); });
    cur.clear = btn(T('Clear'), 'quiet mpclear', () => { cur.a = cur.b = null; cur.loop = false; loopUI(); });
    const spl = el('label', 'mpspl'); spl.append(el('span', null, T('Speed')), sp);
    tools.append(spl, cur.setA, cur.setB, cur.loopBtn, cur.clear);

    // compare two versions
    const cmp = root.querySelector('.mpcompare');
    cur.cmpSel = el('select', 'mpcmpsel'); cur.cmpSel.setAttribute('aria-label', T('Compare with'));
    cur.cmpSel.addEventListener('change', () => { cur.other = find(cur.cmpSel.value); compareUI(); });
    cur.swap = btn('', 'mpswap', swapVersion);
    const cl = el('label', 'mpcmpl'); cl.append(el('span', null, T('Compare with')), cur.cmpSel);
    cmp.append(cl, cur.swap);

    // time-stamped note
    const nt = root.querySelector('.mpnote');
    cur.noteIn = el('input', 'mpnotein'); cur.noteIn.type = 'text'; cur.noteIn.maxLength = 300; cur.noteIn.enterKeyHint = 'send';
    cur.noteBtn = btn('', 'mpnotebtn', sendNote);
    cur.noteIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); sendNote(); } });
    cur.noteIn.addEventListener('focus', () => { cur.noteAt = v.currentTime; noteUI(); });
    nt.append(cur.noteIn, cur.noteBtn);

    const lh = root.querySelector('.mplisthead');
    const ap = el('label', 'mpauto'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = true; cb.addEventListener('change', () => { cur.auto = cb.checked; });
    ap.append(cb, el('span', null, T('Play the next one')));
    lh.append(el('b', null, T('Music and videos')), ap);
    root.querySelector('.mpsmall').textContent = T('Plays from this device. Nothing is uploaded.');

    // waveform: tap or drag to jump
    const cv = root.querySelector('.mpwave');
    const jump = e => { const r = cv.getBoundingClientRect(); const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); if (isFinite(v.duration)) seek(x * v.duration); };
    let drag = false;
    cv.addEventListener('pointerdown', e => { drag = true; try { cv.setPointerCapture(e.pointerId); } catch (_) {} jump(e); });
    cv.addEventListener('pointermove', e => { if (drag) jump(e); });
    cv.addEventListener('pointerup', () => { drag = false; });
    cv.tabIndex = 0; cv.setAttribute('role', 'slider'); cv.setAttribute('aria-label', T('Position'));
    cv.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { seek(v.currentTime - 5); e.preventDefault(); } if (e.key === 'ArrowRight') { seek(v.currentTime + 5); e.preventDefault(); } });

    v.addEventListener('play', () => { playUI(); tick(); });
    v.addEventListener('pause', playUI);
    v.addEventListener('loadedmetadata', () => { draw(); timeUI(); });
    v.addEventListener('timeupdate', timeUI);
    v.addEventListener('ended', () => { if (cur.loop && cur.a != null && cur.b != null) { seek(cur.a); v.play().catch(() => {}); return; } if (cur.auto) step(1, true); });
    v.addEventListener('error', () => { if (cur && cur.item) cantPlay(cur.item); });
    root.addEventListener('keydown', e => {
      if (e.key === 'Escape') close();
      if (e.key === ' ' && !/input|select|textarea|button/i.test(e.target.tagName)) { e.preventDefault(); toggle(); }
    });
    window.addEventListener('resize', draw);
    document.documentElement.classList.add('mpopen');
  }

  async function load(item, at, play) {
    const v = cur.v;
    cur.item = item; cur.peaks = null; cur.a = cur.b = null; cur.loop = false;
    if (cur.other === item) cur.other = null;
    cur.root.classList.toggle('isvideo', item.kind === 'video');
    cur.root.querySelector('.mptitle b').textContent = item.name;
    cur.root.querySelector('.mptitle span').textContent = item.who || '';
    cur.root.querySelector('.mpstage').classList.remove('cant');
    let url;
    try { url = await urlOf(item); } catch (_) { cantPlay(item); renderList(); return; }
    const type = item.type || guessType(item.name, item.kind);
    if (v.canPlayType && v.canPlayType(type.split(';')[0]) === '' && !/quicktime|x-matroska|x-msvideo|aiff|x-caf/.test(type) && type !== 'audio/flac') { /* try anyway: the type can be wrong */ }
    v.src = url; v.playbackRate = cur.rate;
    const ready = new Promise(res => { const f = () => { v.removeEventListener('loadedmetadata', f); res(); }; v.addEventListener('loadedmetadata', f); setTimeout(res, 4000); });
    await ready;
    if (at) { try { v.currentTime = Math.min(at, isFinite(v.duration) ? Math.max(0, v.duration - 0.2) : at); } catch (_) {} }
    if (play || cur.wasPlaying) v.play().catch(() => {});
    cur.wasPlaying = false;
    renderList(); loopUI(); compareUI(); noteUI(); session(); draw();
    if (item.kind === 'audio') peaksOf(item, url).then(p => { if (cur && cur.item === item) { cur.peaks = p; draw(); } });
    try { cur.play.focus({ preventScroll: true }); } catch (_) {}
  }

  function cantPlay(item) {
    cur.root.querySelector('.mpstage').classList.add('cant');
    B && B.note(T("This device can't play {0}. Save it and open it in another app.", item.name), 'warn', 8000);
  }

  function close() {
    if (!cur) return;
    try { cur.v.pause(); cur.v.removeAttribute('src'); cur.v.load(); } catch (_) {}
    cancelAnimationFrame(cur.raf);
    window.removeEventListener('resize', draw);
    cur.root.remove(); cur = null;
    document.documentElement.classList.remove('mpopen');
    try { if (navigator.mediaSession) navigator.mediaSession.metadata = null; } catch (_) {}
  }

  const toggle = () => { if (!cur) return; if (cur.v.paused) cur.v.play().catch(() => {}); else cur.v.pause(); };
  function seek(t) {
    const v = cur.v; if (!isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.05)); timeUI(); draw();
  }
  function step(d, auto) {
    const list = items, i = list.indexOf(cur.item), n = list[i + d];
    if (!n) { if (!auto && d < 0) seek(0); return; }
    if (auto) cur.wasPlaying = true; else cur.wasPlaying = !cur.v.paused;
    load(n, 0, auto);
  }
  function tick() {
    cancelAnimationFrame(cur.raf);
    const loop = () => {
      if (!cur || cur.v.paused) return;
      const v = cur.v;
      if (cur.loop && cur.a != null && cur.b != null && v.currentTime >= cur.b) v.currentTime = cur.a;
      draw(); timeUI();
      cur.raf = requestAnimationFrame(loop);
    };
    cur.raf = requestAnimationFrame(loop);
  }

  // ---------- compare two versions ----------
  function swapVersion() {
    if (!cur.other) return;
    const t = cur.v.currentTime, playing = !cur.v.paused, from = cur.item, a = cur.a, b = cur.b, lp = cur.loop;
    cur.wasPlaying = playing;
    const to = cur.other; cur.other = from;
    load(to, t, playing).then(() => { cur.a = a; cur.b = b; cur.loop = lp; loopUI(); compareUI(); });
  }
  function compareUI() {
    const sel = cur.cmpSel, others = items.filter(x => x !== cur.item && x.kind === cur.item.kind);
    sel.textContent = '';
    const none = el('option', null, others.length ? T('Choose another version…') : (cur.item.kind === 'video' ? T('No other video files yet') : T('No other audio files yet'))); none.value = ''; sel.append(none);
    for (const x of others) { const o = el('option', null, x.name + (x.who ? ' · ' + x.who : '')); o.value = x.id; if (x === cur.other) o.selected = true; sel.append(o); }
    sel.disabled = !others.length;
    cur.swap.hidden = !cur.other;
    if (cur.other) cur.swap.textContent = T('Hear "{0}"', cur.other.name);
    cur.root.querySelector('.mpcompare').classList.toggle('on', !!cur.other);
  }

  // ---------- loop ----------
  function loopUI() {
    cur.setA.classList.toggle('on', cur.a != null);
    cur.setB.classList.toggle('on', cur.b != null);
    cur.loopBtn.classList.toggle('on', cur.loop);
    cur.loopBtn.setAttribute('aria-pressed', String(cur.loop));
    cur.clear.hidden = cur.a == null && cur.b == null;
    const info = cur.root.querySelector('.mploopinfo');
    info.textContent = cur.a != null && cur.b != null ? (cur.loop ? T('Looping {0} – {1}', fmt(cur.a), fmt(cur.b)) : T('A {0} · B {1}', fmt(cur.a), fmt(cur.b))) : cur.a != null ? T('A {0}', fmt(cur.a)) : '';
    draw();
  }

  // ---------- notes ----------
  function noteUI() {
    const can = B && B.canNote && B.canNote();
    cur.root.querySelector('.mpnote').hidden = !can;
    const t = cur.noteAt != null ? cur.noteAt : cur.v.currentTime;
    cur.noteIn.placeholder = T('Note at {0}…', fmt(t));
    cur.noteBtn.textContent = T('Send note');
  }
  function sendNote() {
    const text = cur.noteIn.value.trim();
    const t = cur.noteAt != null ? cur.noteAt : cur.v.currentTime;
    if (!text) { cur.noteIn.focus(); return; }
    const line = '🎵 ' + cur.item.name + ' · ' + fmt(t) + ' — ' + text;
    if (B && B.sendNote(line)) { cur.noteIn.value = ''; cur.noteAt = null; noteUI(); B.note(T('Note sent. Tapping it opens the file at {0}.', fmt(t))); }
  }

  // ---------- list ----------
  function renderList() {
    const ol = cur.root.querySelector('.mplist'); ol.textContent = '';
    items.forEach((x, i) => {
      const li = el('li', x === cur.item ? 'now' : '');
      const b = btn('', 'mpitem', () => { cur.wasPlaying = true; load(x, 0, true); });
      b.append(el('span', 'mpk', x.kind === 'video' ? '🎬' : '🎵'), el('span', 'mpn', x.name), el('span', 'mpw', x.who || ''));
      if (x === cur.item) b.setAttribute('aria-current', 'true');
      li.append(b); ol.append(li);
    });
    cur.prev.disabled = items.indexOf(cur.item) <= 0 && false;
    cur.next.disabled = items.indexOf(cur.item) >= items.length - 1;
    cur.root.querySelector('.mplisthead').hidden = items.length < 2;
    ol.hidden = items.length < 2;
  }

  // ---------- time + drawing ----------
  function playUI() {
    if (!cur) return;
    const p = !cur.v.paused;
    cur.play.textContent = p ? '❚❚' : '▶';
    cur.play.title = p ? T('Pause') : T('Play'); cur.play.setAttribute('aria-label', cur.play.title);
    try { if (navigator.mediaSession) navigator.mediaSession.playbackState = p ? 'playing' : 'paused'; } catch (_) {}
  }
  function timeUI() {
    if (!cur) return;
    const v = cur.v;
    cur.root.querySelector('.mpnow').textContent = fmt(v.currentTime);
    cur.root.querySelector('.mpdur').textContent = fmt(v.duration);
    const cv = cur.root.querySelector('.mpwave');
    cv.setAttribute('aria-valuetext', fmt(v.currentTime) + ' / ' + fmt(v.duration));
    if (cur.noteIn && document.activeElement !== cur.noteIn && !cur.noteIn.value) { cur.noteAt = null; cur.noteIn.placeholder = T('Note at {0}…', fmt(v.currentTime)); }
    if (v.paused) draw();
  }
  function draw() {
    if (!cur) return;
    const cv = cur.root.querySelector('.mpwave'), v = cur.v;
    const w = Math.max(10, cv.clientWidth), h = cur.item && cur.item.kind === 'video' ? 36 : 96, d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); cv.style.height = h + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h);
    const dur = v.duration, pos = isFinite(dur) && dur > 0 ? v.currentTime / dur : 0;
    const css = getComputedStyle(cur.root);
    const base = css.getPropertyValue('--mpwave').trim() || '#5b6476', done = css.getPropertyValue('--mpdone').trim() || '#F26A1C', loopc = css.getPropertyValue('--mploop').trim() || 'rgba(255,214,10,.22)';
    if (isFinite(dur) && dur > 0 && cur.a != null) {
      const x1 = cur.a / dur * w, x2 = (cur.b != null ? cur.b : cur.a) / dur * w;
      g.fillStyle = loopc; g.fillRect(x1, 0, Math.max(2, x2 - x1), h);
    }
    if (cur.peaks) {
      const p = cur.peaks, n = p.length, bw = w / n, mid = h / 2;
      for (let i = 0; i < n; i++) {
        const x = i * bw, a = Math.max(1, p[i] * (h * 0.46));
        g.fillStyle = (i + 0.5) / n <= pos ? done : base;
        g.fillRect(x + bw * 0.15, mid - a, Math.max(1, bw * 0.7), a * 2);
      }
    } else {
      const y = h / 2 - 3;
      g.fillStyle = base; g.fillRect(0, y, w, 6);
      g.fillStyle = done; g.fillRect(0, y, w * pos, 6);
    }
    g.fillStyle = done; g.fillRect(Math.min(w - 2, w * pos), 0, 2, h);
  }

  // the waveform: worked out on this device from the file itself (skipped for very large files)
  async function peaksOf(item, url) {
    if (item.peaks) return item.peaks;
    if (item.size && item.size > 120 * 1024 * 1024) return null;
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      const buf = await (await fetch(url)).arrayBuffer();
      const ac = new AC();
      const audio = await new Promise((res, rej) => { const p = ac.decodeAudioData(buf, res, rej); if (p && p.then) p.then(res, rej); });
      try { ac.close(); } catch (_) {}
      const ch = audio.getChannelData(0), n = 320, size = Math.floor(ch.length / n) || 1, out = new Array(n).fill(0);
      let max = 0.0001;
      for (let i = 0; i < n; i++) {
        let peak = 0; const s = i * size, e = Math.min(ch.length, s + size), stride = Math.max(1, Math.floor(size / 400));
        for (let j = s; j < e; j += stride) { const x = Math.abs(ch[j]); if (x > peak) peak = x; }
        out[i] = peak; if (peak > max) max = peak;
      }
      item.peaks = out.map(x => x / max);
      return item.peaks;
    } catch (_) { return null; }
  }

  // lock screen and headphone buttons, where the device supports them
  function session() {
    const ms = navigator.mediaSession; if (!ms || !window.MediaMetadata) return;
    try {
      ms.metadata = new MediaMetadata({ title: cur.item.name, artist: cur.item.who || 'Telegrf', album: 'Telegrf' });
      ms.setActionHandler('play', () => cur && cur.v.play());
      ms.setActionHandler('pause', () => cur && cur.v.pause());
      ms.setActionHandler('previoustrack', () => cur && step(-1));
      ms.setActionHandler('nexttrack', () => cur && step(1));
      ms.setActionHandler('seekbackward', () => cur && seek(cur.v.currentTime - 10));
      ms.setActionHandler('seekforward', () => cur && seek(cur.v.currentTime + 10));
    } catch (_) {}
  }

  window.TelegrfPlayer = {
    init(bridge) { B = bridge; },
    add, isMedia, open, list: () => items.slice(), parseTime: parseT, fmt,
    reset() { close(); items.length = 0; },
    isOpen: () => !!cur, current: () => cur && cur.item, _state: () => cur && { t: cur.v.currentTime, paused: cur.v.paused, rate: cur.v.playbackRate, a: cur.a, b: cur.b, loop: cur.loop, item: cur.item && cur.item.name, peaks: !!cur.peaks, other: cur.other && cur.other.name }
  };
})();
