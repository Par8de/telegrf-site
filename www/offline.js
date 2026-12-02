/* Telegrf offline walkie-talkie (v106).
 *
 * Push-to-talk voice clips between Telegrf phones near each other, with no internet, Wi-Fi network or cell
 * signal. The Android app's TelegrfNearby plugin finds nearby phones over Bluetooth and Wi-Fi and connects the
 * ones on the same channel; this file does the rest:
 *  - the channel: phones only connect to others with the same channel name (a short tag of it is advertised),
 *    and every clip is encrypted with a key made from the channel name (AES-GCM), so only phones on that
 *    channel can play it, even ones that pass it along;
 *  - clips are split into blocks (the plugin carries at most 32 KB at a time) and put back together;
 *  - every phone passes each block on to the other phones it's connected to (up to 4 hops), so a crew spread
 *    out in a line can reach further than one phone to another.
 * Block: [1 version][1 kind][1 hops left][8 clip id][2 part][2 parts][data...]
 */
(function () {
  'use strict';
  const PART = 30000, HEAD = 15, HOPS = 3, MAX_SECS = 60;
  let B = null;            // bridge from app.js: T, name(), setName(), note(), vibrate(), awake(), android
  let box = null, pill = null;
  let on = false, chan = '', key = null, peers = [], log = [], joinedAt = 0, tipTimer = 0, mode = 'bt';
  let rec = null, recStart = 0, recTimer = 0, stream = null, toggleMode = false, pressed = false;
  const seen = new Map();  // "id:part" -> time (blocks already handled, so relays don't loop)
  const parts = new Map(); // clip id -> { n, got: [], have, t }
  const playQ = []; let playing = false;
  const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch (_) { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const T = (s, ...a) => B ? B.T(s, ...a) : s.replace(/\{(\d)\}/g, (m, i) => a[i]);

  // ---------- transport: the Android plugin, or a stand-in for tests ----------
  const cap = window.Capacitor;
  function plugin() {
    if (window.__nearbyMock) return window.__nearbyMock;
    return {
      available: () => cap.nativePromise('TelegrfNearby', 'available', {}),
      start: o => cap.nativePromise('TelegrfNearby', 'start', o),
      stop: () => cap.nativePromise('TelegrfNearby', 'stop', {}),
      send: o => cap.nativePromise('TelegrfNearby', 'send', o),
      on: (ev, fn) => cap.addListener('TelegrfNearby', ev, fn)
    };
  }
  let listening = false;
  function listen() {
    if (listening) return; listening = true;
    const P = plugin();
    P.on('nearbyPeers', d => { peers = (d && d.peers) || []; render(); });
    P.on('nearbyData', d => { if (d && d.data) gotBlock(d.from, b64d(d.data)).catch(() => {}); });
    P.on('nearbyState', d => { if (d && d.state === 'error') { const m = String(d.error || ''); if (/wifi-aware-off/.test(m)) { B.note(T("Wi-Fi mode needs Wi-Fi switched on. It doesn't need to be connected to a network."), 'warn'); return; } B.note(/8034|8032|permission|MISSING_PERMISSION/i.test(m) ? T('Telegrf needs the Nearby devices permission to find phones around you. Allow it in your phone settings.') : /8036|8037|bluetooth/i.test(m) ? T("Couldn't start the offline walkie-talkie. Check that Bluetooth is on.") : T("Couldn't start the offline walkie-talkie. Check that Bluetooth, Wi-Fi and Location are on.") + (m ? ' (' + m.slice(0, 80) + ')' : ''), 'warn'); } });
  }

  // ---------- bytes ----------
  const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const b64d = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const hex = u8 => [...u8].map(x => x.toString(16).padStart(2, '0')).join('');
  const norm = c => c.trim().replace(/\s+/g, ' ').toLowerCase();

  async function channelKey(c) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey('raw', enc.encode(norm(c)), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: enc.encode('telegrf-walkie-v1'), iterations: 150000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function channelTag(c) {
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('telegrf-walkie-tag:' + norm(c))));
    return hex(h.subarray(0, 6));
  }
  // clip -> encrypted bytes: [12 iv][AES-GCM of: 2-byte header length, header JSON, audio]
  async function seal(head, audio) {
    const h = new TextEncoder().encode(JSON.stringify(head));
    const plain = new Uint8Array(2 + h.length + audio.length);
    plain[0] = h.length >> 8; plain[1] = h.length & 255; plain.set(h, 2); plain.set(audio, 2 + h.length);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
  }
  async function open(bytes) {
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, key, bytes.subarray(12)));
    const hl = (plain[0] << 8) | plain[1];
    return { head: JSON.parse(new TextDecoder().decode(plain.subarray(2, 2 + hl))), audio: plain.subarray(2 + hl) };
  }
  function blocks(id, bytes, hops) {
    const n = Math.max(1, Math.ceil(bytes.length / PART)), out = [];
    for (let i = 0; i < n; i++) {
      const body = bytes.subarray(i * PART, (i + 1) * PART), b = new Uint8Array(HEAD + body.length);
      b[0] = 1; b[1] = 1; b[2] = hops; b.set(id, 3); b[11] = i >> 8; b[12] = i & 255; b[13] = n >> 8; b[14] = n & 255; b.set(body, HEAD);
      out.push(b);
    }
    return out;
  }
  function prune() { const old = Date.now() - 5 * 60e3; for (const [k, t] of seen) if (t < old) seen.delete(k); for (const [k, p] of parts) if (p.t < old) parts.delete(k); }

  async function gotBlock(from, b) {
    if (!on || b.length < HEAD || b[0] !== 1 || b[1] !== 1) return;
    const id = hex(b.subarray(3, 11)), idx = (b[11] << 8) | b[12], n = (b[13] << 8) | b[14], k = id + ':' + idx;
    if (seen.has(k) || !n || idx >= n || n > 400) return;
    seen.set(k, Date.now()); prune();
    // pass it on to the other phones in range (they may be out of range of whoever sent it)
    if (b[2] > 0) {
      const to = peers.map(p => p.id).filter(x => x !== from);
      if (to.length) { const f = b.slice(); f[2] = b[2] - 1; plugin().send({ data: b64e(f), to }).catch(() => {}); }
    }
    let p = parts.get(id); if (!p) { p = { n, got: new Array(n), have: 0, t: Date.now() }; parts.set(id, p); }
    if (!p.got[idx]) { p.got[idx] = b.slice(HEAD); p.have++; }
    if (p.have < p.n) return;
    parts.delete(id);
    const all = new Uint8Array(p.got.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of p.got) { all.set(x, o); o += x.length; }
    let clip; try { clip = await open(all); } catch (_) { return; }   // not this channel's key
    const h = clip.head || {};
    addClip({ id, who: String(h.n || T('Someone')).slice(0, 30), mine: false, t: h.t || Date.now(), d: h.d || 0, blob: new Blob([clip.audio], { type: h.m || 'audio/webm' }) });
  }

  // ---------- talking ----------
  async function micStream() {
    if (stream && stream.getAudioTracks().some(t => t.readyState === 'live')) return stream;
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    return stream;
  }
  async function talkStart() {
    if (!on || rec) return;
    let s; try { s = await micStream(); } catch (_) { B.note(T('Telegrf needs the microphone to talk. Allow it in your phone settings.'), 'warn'); return; }
    const types = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm'];
    const mt = types.find(t => window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    const chunks = [];
    try { rec = new MediaRecorder(s, Object.assign({ audioBitsPerSecond: 24000 }, mt ? { mimeType: mt } : {})); } catch (_) { rec = new MediaRecorder(s); }
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const r = rec;
    rec.onstop = () => { const d = Date.now() - recStart; sendClip(new Blob(chunks, { type: r.mimeType || mt || 'audio/webm' }), d); };
    recStart = Date.now(); rec.start(250); B.vibrate(30); chirp(880);
    if (!pressed) toggleMode = true;   // the finger was lifted while the microphone was starting: tap again to send
    clearInterval(recTimer); recTimer = setInterval(() => { renderTalk(); if (Date.now() - recStart > MAX_SECS * 1000) talkStop(); }, 200);
    renderTalk();
  }
  function talkStop(cancel) {
    clearInterval(recTimer);
    const r = rec; rec = null; toggleMode = false;
    if (r) { if (cancel || Date.now() - recStart < 350) r.onstop = null; try { r.stop(); } catch (_) {} }
    renderTalk();
  }
  async function sendClip(blob, d) {
    if (!blob.size) return;
    const audio = new Uint8Array(await blob.arrayBuffer());
    const id = crypto.getRandomValues(new Uint8Array(8));
    const head = { n: B.name() || T('Someone'), t: Date.now(), d, m: blob.type };
    const bytes = await seal(head, audio);
    const bl = blocks(id, bytes, HOPS), sid = hex(id);
    bl.forEach((b, i) => seen.set(sid + ':' + i, Date.now()));
    addClip({ id: sid, who: T('You'), mine: true, t: head.t, d, blob, sent: peers.length });
    chirp(660);
    if (!peers.length) { B.note(T('Nobody on this channel is in range right now, so nobody heard that.'), 'warn'); return; }
    for (const b of bl) { try { await plugin().send({ data: b64e(b) }); } catch (_) {} }
  }

  // ---------- hearing ----------
  function addClip(c) {
    log.unshift(c); if (log.length > 40) log.pop();
    if (!c.mine) { B.vibrate([40, 60, 40]); playQ.push(c); playNext(); }
    renderLog();
  }
  function playNext() {
    if (playing || !playQ.length || rec) return;
    const c = playQ.shift(); playing = true; c.playing = true; renderLog();
    const a = new Audio(URL.createObjectURL(c.blob)); a.playsInline = true;
    const done = () => { playing = false; c.playing = false; c.heard = true; URL.revokeObjectURL(a.src); renderLog(); setTimeout(playNext, 250); };
    a.onended = done; a.onerror = done;
    a.play().catch(done);
  }
  function playOne(c) { if (rec) return; playQ.unshift(c); playNext(); }
  let actx = null;
  function chirp(f) {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, actx.currentTime); g.gain.exponentialRampToValueAtTime(0.15, actx.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + 0.14);
      o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + 0.16);
    } catch (_) {}
  }

  // ---------- on and off ----------
  async function start() {
    const c = box.querySelector('#ofchan').value.trim();
    if (!c) { box.querySelector('#ofchan').focus(); return; }
    const nm = box.querySelector('#ofname').value.trim();
    if (!nm) { box.querySelector('#ofname').focus(); B.note(T('Add your name so people know who is talking.'), 'warn'); return; }
    if (nm !== B.name()) B.setName(nm);
    const go = box.querySelector('#ofgo'); go.disabled = true;
    try {
      const av = await plugin().available().catch(() => ({ ok: true }));
      let md = (box.querySelector('input[name=ofmode]:checked') || {}).value === 'wifi' ? 'wifi' : 'bt';
      lsSet('cher-off-mode', md);
      if (md === 'wifi' && av && av.wifi === false) { md = 'bt'; B.note(T("This phone doesn't support Wi-Fi mode, so it's using Bluetooth. Everyone else on the channel needs Bluetooth too."), 'warn'); }
      if (md === 'bt' && av && av.ok === false) { B.note(T('The offline walkie-talkie needs Google Play services on this phone.'), 'warn'); return; }
      mode = md;
      key = await channelKey(c); chan = c; lsSet('cher-off-chan', c);
      listen(); peers = []; seen.clear(); parts.clear();
      await plugin().start({ tag: await channelTag(c), name: nm, mode });
      on = true; joinedAt = Date.now(); B.awake(true); render();
      clearInterval(tipTimer); tipTimer = setInterval(() => { if (!on) { clearInterval(tipTimer); return; } if (!peers.length) render(); }, 5000);
    } catch (e) {
      const m = String((e && (e.code || e.message)) || e);
      B.note(/no-wifi-aware/i.test(m) ? T("This phone doesn't support Wi-Fi mode. Pick Bluetooth instead.") : /permission/i.test(m) ? T('Telegrf needs the Nearby devices permission to find phones around you. Allow it in your phone settings.') : T("Couldn't start the offline walkie-talkie. Check that Bluetooth is on."), 'warn');
    } finally { go.disabled = false; }
  }
  async function stop() {
    talkStop(true); on = false; peers = []; playQ.length = 0; B.awake(false); clearInterval(tipTimer);
    try { await plugin().stop(); } catch (_) {}
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    render();
  }

  // ---------- the screen ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DOWN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
  const X = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  const MIC = '<svg viewBox="0 0 24 24" width="44" height="44" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
  function ensureBox() {
    if (box) return;
    box = document.createElement('div'); box.className = 'offbox'; box.id = 'offbox'; box.hidden = true;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'ofh');
    box.innerHTML = `
      <div class="ofhead"><h2 id="ofh">${esc(T('Offline walkie-talkie'))}</h2>
        <div class="xbtns"><button type="button" class="xbtn" id="ofmin" aria-label="${esc(T('Minimize'))}">${DOWN}<span>${esc(T('Minimize'))}</span></button><button type="button" class="xbtn xclose2" id="ofclose" aria-label="${esc(T('Close'))}">${X}<span>${esc(T('Close'))}</span></button></div></div>
      <div class="ofbody">
        <section class="ofsetup" id="ofsetup">
          <p class="oflead">${esc(T('Talk to Telegrf phones near you with no internet, Wi‑Fi or cell signal. Everyone on the same channel hears each other.'))}</p>
          <ul class="offacts">
            <li>${esc(T('Range is about 15 to 30 m (50 to 100 ft) from phone to phone with Bluetooth, less through walls. Wi-Fi mode may reach further.'))}</li>
            <li>${esc(T('Phones in between pass messages along, so a spread-out crew can reach further.'))}</li>
            <li>${esc(T('Keep Telegrf open on this screen to hear and talk. Bluetooth must be on.'))}</li>
          </ul>
          <label class="lbl" for="ofname">${esc(T('Your name'))}</label>
          <input id="ofname" class="ctinput" type="text" maxlength="30" autocomplete="nickname" placeholder="${esc(T('Your name'))}">
          <label class="lbl" for="ofchan">${esc(T('Channel'))}</label>
          <input id="ofchan" class="ctinput" type="text" maxlength="40" autocomplete="off" placeholder="${esc(T('For example: Crew 7'))}">
          <fieldset class="ofmode"><legend class="lbl">${esc(T('Connection'))}</legend>
            <label><input type="radio" name="ofmode" value="bt" checked> <span><b>${esc(T('Bluetooth'))}</b> ${esc(T('Works on every Android phone.'))}</span></label>
            <label><input type="radio" name="ofmode" value="wifi"> <span><b>${esc(T('Wi-Fi (test)'))}</b> ${esc(T('Can reach further, on phones that support Wi-Fi Aware. Wi-Fi must be on.'))}</span></label>
            <p class="hint">${esc(T('Everyone on the channel must pick the same connection.'))}</p>
          </fieldset>
          <p class="hint">${esc(T('Pick a channel name your crew agrees on. Only phones with the same channel name can connect and hear the messages, and they are encrypted with it.'))}</p>
          <button type="button" class="ofgo" id="ofgo">${esc(T('Join channel'))}</button>
        </section>
        <section class="ofrun" id="ofrun" hidden>
          <div class="ofstat"><div><b id="ofchanname"></b><span id="ofcount"></span></div><button type="button" class="link" id="ofleave">${esc(T('Leave channel'))}</button></div>
          <div class="ofpeers" id="ofpeers"></div>
          <p class="oftip" id="oftip" hidden>${esc(T('Not finding anyone? On every phone: use the exact same channel name, turn on Bluetooth, Wi-Fi and Location, keep Telegrf open on this screen, and stay within about 30 m (100 ft) to start.'))}</p>
          <button type="button" class="oftalk" id="oftalk" aria-label="${esc(T('Hold to talk'))}">${MIC}<span id="oftalkt"></span></button>
          <p class="ofhint" id="ofhint">${esc(T('Hold to talk, let go to send. Or tap once to start and again to send.'))}</p>
          <div class="oflog" id="oflog" aria-live="polite"></div>
        </section>
      </div>`;
    document.body.append(box);
    box.querySelector('#ofname').value = B.name() || '';
    box.querySelector('#ofchan').value = lsGet('cher-off-chan') || '';
    { const md = lsGet('cher-off-mode') === 'wifi' ? 'wifi' : 'bt'; const r = box.querySelector(`input[name=ofmode][value=${md}]`); if (r) r.checked = true; }
    box.querySelector('#ofgo').addEventListener('click', start);
    box.querySelector('#ofchan').addEventListener('keydown', e => { if (e.key === 'Enter') start(); });
    box.querySelector('#ofleave').addEventListener('click', stop);
    box.querySelector('#ofclose').addEventListener('click', () => { stop(); hide(); });
    box.querySelector('#ofmin').addEventListener('click', () => { if (on) minimize(); else hide(); });
    // hold to talk, or a quick tap to start and another to send (easier with gloves)
    const t = box.querySelector('#oftalk'); let downAt = 0;
    t.addEventListener('pointerdown', e => { e.preventDefault(); if (toggleMode) { talkStop(); return; } pressed = true; downAt = Date.now(); talkStart(); });
    const up = () => { pressed = false; if (!rec || toggleMode) return; if (Date.now() - downAt < 300) { toggleMode = true; renderTalk(); return; } talkStop(); };
    t.addEventListener('pointerup', up); t.addEventListener('pointercancel', () => { if (!toggleMode) talkStop(); });
    t.addEventListener('contextmenu', e => e.preventDefault());
    box.querySelector('#oflog').addEventListener('click', e => { const b = e.target.closest('[data-play]'); if (b) { const c = log.find(x => x.id === b.dataset.play); if (c) playOne(c); } });
  }
  function ensurePill() {
    if (pill) return;
    pill = document.createElement('div'); pill.className = 'docpill offpill'; pill.id = 'offpill'; pill.hidden = true;
    pill.innerHTML = `<button type="button" class="pillopen" id="offpillgo"><span id="offpilln"></span></button><button type="button" class="pillx" id="offpillx" aria-label="${esc(T('Close'))}">${X}</button>`;
    document.body.append(pill);
    pill.querySelector('#offpillgo').addEventListener('click', show);
    pill.querySelector('#offpillx').addEventListener('click', () => { stop(); pill.hidden = true; });
  }
  function show() { ensureBox(); ensurePill(); box.hidden = false; pill.hidden = true; render(); }
  function hide() { if (box) box.hidden = true; if (pill) pill.hidden = true; }
  function minimize() { box.hidden = true; ensurePill(); pill.hidden = false; render(); }
  function render() {
    if (!box) return;
    box.querySelector('#ofsetup').hidden = on; box.querySelector('#ofrun').hidden = !on;
    if (on) {
      box.querySelector('#ofchanname').textContent = T('Channel: {0}', chan) + ' · ' + (mode === 'wifi' ? T('Wi-Fi') : T('Bluetooth'));
      box.querySelector('#ofcount').textContent = peers.length ? (peers.length === 1 ? T('1 phone in range') : T('{0} phones in range', peers.length)) : T('Looking for phones nearby…');
      box.querySelector('#ofpeers').innerHTML = peers.map(p => `<span class="ofpeer">${esc(p.name || T('Someone'))}</span>`).join('');
      box.querySelector('#oftip').hidden = !!peers.length || Date.now() - joinedAt < 20000;
      renderTalk(); renderLog();
    }
    if (pill && !pill.hidden) pill.querySelector('#offpilln').textContent = T('Walkie-talkie') + ' · ' + chan + (peers.length ? ' · ' + peers.length : '');
  }
  function renderTalk() {
    if (!box) return;
    const t = box.querySelector('#oftalk'); t.classList.toggle('rec', !!rec);
    const s = rec ? Math.floor((Date.now() - recStart) / 1000) : 0;
    box.querySelector('#oftalkt').textContent = rec ? (toggleMode ? T('Tap to send') : T('Talking… {0}s', s)) : T('Hold to talk');
  }
  function renderLog() {
    if (!box) return;
    const tm = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    box.querySelector('#oflog').innerHTML = log.length ? log.map(c => `<div class="ofclip${c.mine ? ' mine' : ''}${c.playing ? ' playing' : ''}"><button type="button" class="ofplay" data-play="${c.id}" aria-label="${esc(T('Play'))}">▶</button><div><b>${esc(c.who)}</b><small>${tm(c.t)} · ${Math.max(1, Math.round(c.d / 1000))}s${c.mine ? ' · ' + (c.sent ? (c.sent === 1 ? T('sent to 1 phone') : T('sent to {0} phones', c.sent)) : T('nobody in range')) : ''}</small></div></div>`).join('')
      : `<p class="ofempty">${esc(T('Messages you send and receive show up here.'))}</p>`;
  }

  window.TelegrfOffline = {
    init(bridge) { B = bridge; },
    open: show,
    isOn: () => on,
    // for tests
    _debug: () => ({ on, chan, peers, log: log.map(c => ({ who: c.who, mine: c.mine, d: c.d, size: c.blob.size })), seen: seen.size }),
    _blocks: blocks, _channelTag: channelTag
  };
})();
